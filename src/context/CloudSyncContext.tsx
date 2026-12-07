import AsyncStorage from '@react-native-async-storage/async-storage';
import NetInfo from '@react-native-community/netinfo';
import Constants from 'expo-constants';
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { AppState, Platform } from 'react-native';
import {
  CloudSyncStatus,
  FirstLoginConflictChoice,
  GoogleUserProfile,
  PendingSyncConflict,
  SyncEnvelopeV1,
} from '../types/sync';
import {
  hasDriveAppDataScope,
  isGoogleAuthSupported,
  requestDriveScopeAgainAsync,
  restoreGoogleSessionSilentlyAsync,
  signInWithGoogleAsync,
  signOutGoogleAsync,
} from '../utils/googleAuth';
import {
  deleteAllAppDataSyncFilesAsync,
  downloadSyncEnvelopeAsync,
  DriveApiError,
  getClockAdjustedNow,
  listAppDataSyncFilesAsync,
  uploadSyncEnvelopeAsync,
} from '../utils/googleDriveSync';
import {
  computeSyncPayloadHash,
  createSyncEnvelope,
  mergeSyncDataPayloads,
  summarizeSyncPayload,
} from '../utils/syncMergeEngine';
import { setAppAccessModeAsync } from '../utils/onboardingStorage';
import { useGoals } from './GoalContext';
import { useNotification } from './NotificationContext';

const CLOUD_SYNC_META_KEY = '@cloud_sync_meta_v1';
const DEBOUNCE_PUSH_MS = 2500;
const FOREGROUND_THROTTLE_MS = 20_000;
const ACTIVE_POLL_INTERVAL_MS = 120_000;
const MAX_CONFLICT_RETRIES = 3;

interface PersistedSyncMeta {
  deviceId: string;
  autoSyncEnabled: boolean;
  lastSyncedGoogleUserId: string | null;
  lastSyncedEmail: string | null;
  lastSyncedAt: string | null;
  lastSyncedFileId: string | null;
  lastSyncedEtag: string | null;
  lastSyncedMd5: string | null;
  lastSyncedHash: string | null;
  lastSyncedRevision: number;
  hadSyncedBefore: boolean;
  pendingDirty: boolean;
  pausedByRemoteDeletion: boolean;
}

function createDeviceId(): string {
  return `dev_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

function createDefaultMeta(): PersistedSyncMeta {
  return {
    deviceId: createDeviceId(),
    autoSyncEnabled: true,
    lastSyncedGoogleUserId: null,
    lastSyncedEmail: null,
    lastSyncedAt: null,
    lastSyncedFileId: null,
    lastSyncedEtag: null,
    lastSyncedMd5: null,
    lastSyncedHash: null,
    lastSyncedRevision: 0,
    hadSyncedBefore: false,
    pendingDirty: false,
    pausedByRemoteDeletion: false,
  };
}

function isInsufficientDrivePermissionError(err: unknown): boolean {
  if (!(err instanceof DriveApiError)) return false;
  if (err.status !== 401 && err.status !== 403) return false;
  const msg = err.message.toLowerCase();
  const code = (err.code ?? '').toLowerCase();
  return (
    msg.includes('insufficient') ||
    msg.includes('permission') ||
    msg.includes('scope') ||
    code.includes('permission_denied')
  );
}

function isNetworkOfflineError(err: unknown): boolean {
  if (err instanceof TypeError) return true;
  const msg =
    err instanceof Error ? err.message.toLowerCase() : String(err).toLowerCase();
  return (
    msg.includes('network request failed') ||
    msg.includes('network error') ||
    msg.includes('failed to fetch') ||
    msg.includes('timed out') ||
    msg.includes('timeout')
  );
}

interface CloudSyncContextValue {
  supported: boolean;
  user: GoogleUserProfile | null;
  status: CloudSyncStatus;
  autoSyncEnabled: boolean;
  lastSyncedAt: string | null;
  lastError: string | null;
  hasPendingChanges: boolean;
  busy: boolean;
  sessionChecked: boolean;
  pendingConflict: PendingSyncConflict | null;
  signInWithGoogle: () => Promise<boolean>;
  grantDriveAccess: () => Promise<void>;
  toggleAutoSync: (enabled: boolean) => Promise<void>;
  syncNow: () => Promise<void>;
  reEnableAfterRemoteDelete: () => Promise<void>;
  deleteCloudBackupData: () => Promise<void>;
  signOutGoogle: (options?: { clearLocalData?: boolean }) => Promise<void>;
  resolvePendingConflict: (choice: FirstLoginConflictChoice) => Promise<void>;
  dismissPendingConflict: () => Promise<void>;
}

const CloudSyncContext = createContext<CloudSyncContextValue | undefined>(
  undefined,
);

export const CloudSyncProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const {
    loading: goalsLoading,
    localMutationVersion,
    hasUserModifiedLocalData,
    getSyncDataPayload,
    applySyncedPayload,
    clearAllLocalDataForSignOut,
  } = useGoals();
  const { showToast, showNotification } = useNotification();

  const supported = isGoogleAuthSupported();
  const appVersion = Constants.expoConfig?.version ?? '2.1.1';

  const [user, setUser] = useState<GoogleUserProfile | null>(null);
  const [status, setStatus] = useState<CloudSyncStatus>('signed_out');
  const [autoSyncEnabled, setAutoSyncEnabled] = useState<boolean>(true);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [lastError, setLastError] = useState<string | null>(null);
  const [hasPendingChanges, setHasPendingChanges] = useState<boolean>(false);
  const [busy, setBusy] = useState<boolean>(false);
  const [sessionChecked, setSessionChecked] = useState<boolean>(false);
  const [pendingConflict, setPendingConflict] =
    useState<PendingSyncConflict | null>(null);
  const [metaLoaded, setMetaLoaded] = useState<boolean>(false);

  const metaRef = useRef<PersistedSyncMeta>(createDefaultMeta());
  const userRef = useRef<GoogleUserProfile | null>(null);
  const statusRef = useRef<CloudSyncStatus>('signed_out');
  const busyRef = useRef<boolean>(false);
  const syncInFlightRef = useRef<Promise<void> | null>(null);
  const resyncRequestedRef = useRef<boolean>(false);
  const lastSyncCheckMsRef = useRef<number>(0);
  const debounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const seenMutationVersionRef = useRef<number>(0);
  const pendingConflictRef = useRef<PendingSyncConflict | null>(null);
  const hasUserModifiedRef = useRef<boolean>(hasUserModifiedLocalData);
  const initializedRef = useRef<boolean>(false);

  useEffect(() => {
    hasUserModifiedRef.current = hasUserModifiedLocalData;
  }, [hasUserModifiedLocalData]);

  useEffect(() => {
    userRef.current = user;
  }, [user]);

  useEffect(() => {
    statusRef.current = status;
  }, [status]);

  useEffect(() => {
    pendingConflictRef.current = pendingConflict;
  }, [pendingConflict]);

  const persistMeta = useCallback(async (patch: Partial<PersistedSyncMeta>) => {
    const next: PersistedSyncMeta = {
      ...metaRef.current,
      ...patch,
    };
    metaRef.current = next;
    setAutoSyncEnabled(next.autoSyncEnabled);
    setLastSyncedAt(next.lastSyncedAt);
    setHasPendingChanges(next.pendingDirty);
    await AsyncStorage.setItem(CLOUD_SYNC_META_KEY, JSON.stringify(next)).catch(
      () => {},
    );
    return next;
  }, []);

  const isDeviceOnline = useCallback(async (): Promise<boolean> => {
    if (Platform.OS === 'web') {
      return typeof navigator !== 'undefined' ? navigator.onLine : true;
    }
    try {
      const state = await NetInfo.fetch();
      return Boolean(state.isConnected && state.isInternetReachable !== false);
    } catch {
      return true;
    }
  }, []);

  const uploadWithOptimisticConcurrency = useCallback(
    async (params: {
      startingFileId: string | null;
      startingEtag: string | null;
      startingRevision: number;
      forceLocalOnly?: boolean;
      overrideRemoteEnvelope?: SyncEnvelopeV1;
    }) => {
      let currentFileId = params.startingFileId;
      let currentEtag = params.startingEtag;
      let currentRevision = params.startingRevision;
      let latestRemote = params.overrideRemoteEnvelope ?? null;

      for (let attempt = 0; attempt < MAX_CONFLICT_RETRIES; attempt++) {
        const localPayload = getSyncDataPayload();
        const mergedPayload =
          !params.forceLocalOnly && latestRemote
            ? mergeSyncDataPayloads({
                local: localPayload,
                remote: latestRemote.data,
                localHasUserModifications: true,
                now: getClockAdjustedNow(),
              })
            : localPayload;

        if (!params.forceLocalOnly && latestRemote) {
          await applySyncedPayload(mergedPayload, {
            markAsUserModified: true,
          });
        }

        const nextRev = Math.max(currentRevision, latestRemote?.revision ?? 0) + 1;
        const envelope = createSyncEnvelope({
          data: mergedPayload,
          appVersion,
          deviceId: metaRef.current.deviceId,
          revision: nextRev,
          now: getClockAdjustedNow(),
        });

        try {
          const uploadedMeta = await uploadSyncEnvelopeAsync({
            envelope,
            existingFileId: currentFileId,
            ifMatchEtag: currentEtag,
          });

          const hash = computeSyncPayloadHash(mergedPayload);
          await persistMeta({
            lastSyncedFileId: uploadedMeta.id,
            lastSyncedEtag: uploadedMeta.etag ?? null,
            lastSyncedMd5: uploadedMeta.md5Checksum ?? null,
            lastSyncedHash: hash,
            lastSyncedRevision: nextRev,
            lastSyncedAt: envelope.updatedAt,
            hadSyncedBefore: true,
            pendingDirty: false,
            pausedByRemoteDeletion: false,
          });
          return;
        } catch (err) {
          if (
            err instanceof DriveApiError &&
            err.status === 412 &&
            currentFileId &&
            attempt < MAX_CONFLICT_RETRIES - 1
          ) {
            // Another device updated Drive concurrently (or If-Match ETag was stale/rejected): pull, merge, and retry
            const downloaded = await downloadSyncEnvelopeAsync(currentFileId);
            const noRemoteChange =
              downloaded.envelope.revision === currentRevision &&
              downloaded.meta.etag === currentEtag;
            latestRemote = downloaded.envelope;
            currentEtag = noRemoteChange ? null : (downloaded.meta.etag ?? null);
            currentRevision = downloaded.envelope.revision;
            continue;
          }
          throw err;
        }
      }
    },
    [appVersion, applySyncedPayload, getSyncDataPayload, persistMeta],
  );

  const completeInitialLoginWithUser = useCallback(
    async (loggedInUser: GoogleUserProfile) => {
      setUser(loggedInUser);
      userRef.current = loggedInUser;
      await setAppAccessModeAsync('google').catch(() => {});

      if (!hasDriveAppDataScope(loggedInUser)) {
        setStatus('scope_missing');
        showNotification({
          title: 'Google Drive Permission Needed',
          message:
            'Please allow Google Drive app data access so your goals can be backed up privately.',
          variant: 'warning',
          icon: 'cloud-offline-outline',
        });
        return;
      }

      const online = await isDeviceOnline();
      if (!online) {
        await persistMeta({
          autoSyncEnabled: true,
          lastSyncedGoogleUserId: loggedInUser.id,
          lastSyncedEmail: loggedInUser.email,
          pendingDirty: true,
          pausedByRemoteDeletion: false,
        });
        setLastError(null);
        setStatus('offline_pending');
        showToast({
          title: 'Signed In Offline',
          message: 'Your goals will sync automatically when you are back online.',
          variant: 'info',
          icon: 'cloud-upload-outline',
        });
        return;
      }

      setStatus('syncing');
      setLastError(null);
      lastSyncCheckMsRef.current = Date.now();

      try {
        const files = await listAppDataSyncFilesAsync();
        const primaryFile = files[0] ?? null;
        lastSyncCheckMsRef.current = Date.now();

        if (!primaryFile) {
          await uploadWithOptimisticConcurrency({
            startingFileId: null,
            startingEtag: null,
            startingRevision: 0,
          });
          await persistMeta({
            autoSyncEnabled: true,
            lastSyncedGoogleUserId: loggedInUser.id,
            lastSyncedEmail: loggedInUser.email,
            pausedByRemoteDeletion: false,
          });
          setStatus('idle');
          showToast({
            title: 'Google Drive Backup Ready',
            message: `Auto-sync enabled for ${loggedInUser.email}.`,
            variant: 'success',
            icon: 'cloud-done-outline',
          });
          return;
        }

        const { envelope: remoteEnvelope, meta: dlMeta } =
          await downloadSyncEnvelopeAsync(primaryFile.id);

        const localModified = hasUserModifiedRef.current;
        const switchedDifferentAccount = Boolean(
          metaRef.current.lastSyncedGoogleUserId &&
            metaRef.current.lastSyncedGoogleUserId !== loggedInUser.id &&
            localModified,
        );

        // Fresh install (only untouched starter_* goals) -> auto-restore cleanly without duplicate starter goals
        if (!localModified && !switchedDifferentAccount) {
          const merged = mergeSyncDataPayloads({
            local: getSyncDataPayload(),
            remote: remoteEnvelope.data,
            localHasUserModifications: false,
            now: getClockAdjustedNow(),
          });
          const remoteHasRealData =
            merged.goals.some(
              (g) =>
                !g.id.startsWith('starter_') ||
                g.completed ||
                g.completedDates.length > 0,
            ) || merged.categories.some((c) => c.isCustom);

          await applySyncedPayload(merged, {
            markAsUserModified: remoteHasRealData,
          });

          await persistMeta({
            autoSyncEnabled: true,
            lastSyncedGoogleUserId: loggedInUser.id,
            lastSyncedEmail: loggedInUser.email,
            lastSyncedFileId: dlMeta.id,
            lastSyncedEtag: dlMeta.etag ?? null,
            lastSyncedMd5: dlMeta.md5Checksum ?? null,
            lastSyncedHash: computeSyncPayloadHash(merged),
            lastSyncedRevision: remoteEnvelope.revision,
            lastSyncedAt: remoteEnvelope.updatedAt,
            hadSyncedBefore: true,
            pendingDirty: false,
            pausedByRemoteDeletion: false,
          });
          setStatus('idle');
          showToast({
            title: 'Cloud Data Restored',
            message: `Synced ${merged.goals.length} goals from Google Drive.`,
            variant: 'success',
            icon: 'cloud-download-outline',
          });
          return;
        }

        // User has local goals/changes AND cloud backup exists -> ask explicitly
        const localPayload = getSyncDataPayload();
        setPendingConflict({
          reason: switchedDifferentAccount
            ? 'account_switched'
            : 'first_login_local_modified',
          previousAccountEmail: metaRef.current.lastSyncedEmail,
          incomingUser: loggedInUser,
          localSummary: summarizeSyncPayload(
            localPayload,
            new Date().toISOString(),
          ),
          cloudSummary: summarizeSyncPayload(
            remoteEnvelope.data,
            remoteEnvelope.updatedAt,
          ),
          remoteEnvelope,
          remoteEtag: dlMeta.etag ?? '',
        });
        setStatus('idle');
      } catch (err) {
        if (isInsufficientDrivePermissionError(err)) {
          setLastError(null);
          setStatus('scope_missing');
          showNotification({
            title: 'Google Drive Permission Needed',
            message:
              'Please allow Google Drive app data access so your goals can be backed up privately.',
            variant: 'warning',
            icon: 'cloud-offline-outline',
          });
          return;
        }

        const stillOnline = await isDeviceOnline();
        if (!stillOnline || isNetworkOfflineError(err)) {
          await persistMeta({
            autoSyncEnabled: true,
            lastSyncedGoogleUserId: loggedInUser.id,
            lastSyncedEmail: loggedInUser.email,
            pendingDirty: true,
            pausedByRemoteDeletion: false,
          });
          setLastError(null);
          setStatus('offline_pending');
          showToast({
            title: 'Signed In (Sync Pending)',
            message: 'Connection interrupted. Will sync automatically when online.',
            variant: 'info',
            icon: 'cloud-upload-outline',
          });
          return;
        }

        throw err;
      }
    },
    [
      applySyncedPayload,
      getSyncDataPayload,
      isDeviceOnline,
      persistMeta,
      showNotification,
      showToast,
      uploadWithOptimisticConcurrency,
    ],
  );

  const performSyncInternal = useCallback(
    async (options?: { manual?: boolean }) => {
      const currentUser = userRef.current;
      if (!currentUser || pendingConflictRef.current) return;

      if (!hasDriveAppDataScope(currentUser)) {
        setStatus('scope_missing');
        return;
      }

      if (!options?.manual && !metaRef.current.autoSyncEnabled) {
        return;
      }

      const online = await isDeviceOnline();
      if (!online) {
        setStatus(metaRef.current.pendingDirty ? 'offline_pending' : 'idle');
        if (options?.manual) {
          setLastError('You are offline. Changes are saved locally.');
        }
        return;
      }

      // If initial login sync hasn't completed yet (e.g. offline login), run full initial restore/conflict flow
      if (!metaRef.current.hadSyncedBefore && !metaRef.current.pausedByRemoteDeletion) {
        try {
          await completeInitialLoginWithUser(currentUser);
        } catch (err) {
          const msg =
            err instanceof Error ? err.message : 'Google Drive sync failed.';
          setLastError(msg);
          setStatus(metaRef.current.pendingDirty ? 'offline_pending' : 'error');
        }
        return;
      }

      setStatus('syncing');
      setLastError(null);
      lastSyncCheckMsRef.current = Date.now();

      try {
        const files = await listAppDataSyncFilesAsync();
        const primaryFile = files[0] ?? null;
        lastSyncCheckMsRef.current = Date.now();

        if (!primaryFile) {
          // If cloud backup previously existed and disappeared, do NOT silently re-upload unless user confirms
          if (metaRef.current.hadSyncedBefore && !options?.manual) {
            await persistMeta({
              autoSyncEnabled: false,
              pausedByRemoteDeletion: true,
              lastSyncedFileId: null,
              lastSyncedEtag: null,
              lastSyncedMd5: null,
            });
            setStatus('paused_remote_deleted');
            showToast({
              title: 'Cloud Backup Removed',
              message:
                'Drive backup was deleted. Auto-sync paused so local data stays safe.',
              variant: 'warning',
              icon: 'cloud-offline-outline',
            });
            return;
          }

          await uploadWithOptimisticConcurrency({
            startingFileId: null,
            startingEtag: null,
            startingRevision: metaRef.current.lastSyncedRevision,
          });
          setStatus('idle');
          return;
        }

        const localPayload = getSyncDataPayload();
        const localHash = computeSyncPayloadHash(localPayload);
        const localChanged =
          metaRef.current.pendingDirty ||
          metaRef.current.lastSyncedHash === null ||
          localHash !== metaRef.current.lastSyncedHash;
        const remoteChanged =
          !metaRef.current.lastSyncedMd5 ||
          (primaryFile.md5Checksum
            ? primaryFile.md5Checksum !== metaRef.current.lastSyncedMd5
            : true);

        if (!localChanged && !remoteChanged) {
          await persistMeta({
            lastSyncedFileId: primaryFile.id,
            lastSyncedAt: metaRef.current.lastSyncedAt ?? new Date().toISOString(),
            pendingDirty: false,
          });
          setStatus('idle');
          return;
        }

        if (!localChanged && remoteChanged) {
          const { envelope, meta: dlMeta } = await downloadSyncEnvelopeAsync(
            primaryFile.id,
          );
          await applySyncedPayload(envelope.data, {
            markAsUserModified:
              envelope.data.goals.some(
                (g) =>
                  !g.id.startsWith('starter_') ||
                  g.completed ||
                  g.completedDates.length > 0,
              ) || hasUserModifiedRef.current,
          });
          const syncedHash = computeSyncPayloadHash(envelope.data);
          await persistMeta({
            lastSyncedFileId: dlMeta.id,
            lastSyncedEtag: dlMeta.etag ?? null,
            lastSyncedMd5: dlMeta.md5Checksum ?? null,
            lastSyncedHash: syncedHash,
            lastSyncedRevision: envelope.revision,
            lastSyncedAt: envelope.updatedAt,
            hadSyncedBefore: true,
            pendingDirty: false,
            pausedByRemoteDeletion: false,
          });
          setStatus('idle');
          return;
        }

        if (localChanged && !remoteChanged) {
          await uploadWithOptimisticConcurrency({
            startingFileId: primaryFile.id,
            startingEtag: metaRef.current.lastSyncedEtag,
            startingRevision: metaRef.current.lastSyncedRevision,
          });
          setStatus('idle');
          return;
        }

        // Both local and remote changed: pull, deterministic merge, and push with If-Match
        const { envelope, meta: dlMeta } = await downloadSyncEnvelopeAsync(
          primaryFile.id,
        );
        await uploadWithOptimisticConcurrency({
          startingFileId: dlMeta.id,
          startingEtag: dlMeta.etag ?? null,
          startingRevision: envelope.revision,
          overrideRemoteEnvelope: envelope,
        });
        setStatus('idle');
      } catch (err) {
        const msg =
          err instanceof Error ? err.message : 'Google Drive sync failed.';
        setLastError(msg);
        if (isInsufficientDrivePermissionError(err)) {
          setStatus('scope_missing');
        } else {
          setStatus(metaRef.current.pendingDirty ? 'offline_pending' : 'error');
        }
      }
    },
    [
      applySyncedPayload,
      completeInitialLoginWithUser,
      getSyncDataPayload,
      isDeviceOnline,
      persistMeta,
      showToast,
      uploadWithOptimisticConcurrency,
    ],
  );

  const drainPendingResyncs = useCallback(async () => {
    while (resyncRequestedRef.current) {
      resyncRequestedRef.current = false;
      if (
        !userRef.current ||
        pendingConflictRef.current ||
        metaRef.current.pausedByRemoteDeletion ||
        !metaRef.current.autoSyncEnabled
      ) {
        break;
      }
      await performSyncInternal();
    }
  }, [performSyncInternal]);

  const runExclusiveSyncStep = useCallback(
    async (
      task: () => Promise<void>,
      options?: { drainResync?: boolean },
    ) => {
      while (syncInFlightRef.current) {
        await syncInFlightRef.current.catch(() => {});
      }

      let promise: Promise<void> | null = null;
      promise = (async () => {
        try {
          await task();
          if (options?.drainResync) {
            await drainPendingResyncs();
          }
        } finally {
          if (syncInFlightRef.current === promise) {
            syncInFlightRef.current = null;
          }
        }
      })();

      syncInFlightRef.current = promise;
      return promise;
    },
    [drainPendingResyncs],
  );

  const runSynced = useCallback(
    async (options?: { manual?: boolean }) => {
      if (syncInFlightRef.current) {
        resyncRequestedRef.current = true;
        return syncInFlightRef.current;
      }

      let promise: Promise<void> | null = null;
      promise = (async () => {
        try {
          await performSyncInternal(options);
          await drainPendingResyncs();
        } finally {
          if (syncInFlightRef.current === promise) {
            syncInFlightRef.current = null;
          }
        }
      })();

      syncInFlightRef.current = promise;
      return promise;
    },
    [drainPendingResyncs, performSyncInternal],
  );

  // Load persisted sync metadata & silently restore Google session after GoalContext loads
  useEffect(() => {
    if (goalsLoading || initializedRef.current) return;
    initializedRef.current = true;
    let mounted = true;

    const init = async () => {
      try {
        const raw = await AsyncStorage.getItem(CLOUD_SYNC_META_KEY);
        if (raw) {
          const parsed = JSON.parse(raw) as Partial<PersistedSyncMeta>;
          const merged: PersistedSyncMeta = {
            ...createDefaultMeta(),
            ...parsed,
            deviceId: parsed.deviceId || createDeviceId(),
          };
          metaRef.current = merged;
          if (mounted) {
            setAutoSyncEnabled(merged.autoSyncEnabled);
            setLastSyncedAt(merged.lastSyncedAt);
            setHasPendingChanges(merged.pendingDirty);
          }
        } else {
          await AsyncStorage.setItem(
            CLOUD_SYNC_META_KEY,
            JSON.stringify(metaRef.current),
          );
        }
      } catch {
        // Ignore corrupt meta
      }

      if (mounted) setMetaLoaded(true);

      if (!supported) {
        if (mounted) {
          setStatus('signed_out');
          setSessionChecked(true);
        }
        return;
      }

      const restored = await restoreGoogleSessionSilentlyAsync();
      if (!mounted) return;

      if (!restored.user) {
        setUser(null);
        setStatus('signed_out');
        setSessionChecked(true);
        return;
      }

      setUser(restored.user);
      userRef.current = restored.user;
      await setAppAccessModeAsync('google').catch(() => {});
      if (mounted) setSessionChecked(true);

      if (!restored.hasDriveScope) {
        setStatus('scope_missing');
        return;
      }

      if (metaRef.current.pausedByRemoteDeletion) {
        setStatus('paused_remote_deleted');
        return;
      }

      setStatus(metaRef.current.pendingDirty ? 'offline_pending' : 'idle');

      if (metaRef.current.autoSyncEnabled) {
        runSynced().catch(() => {});
      }
    };

    init();
    return () => {
      mounted = false;
    };
  }, [goalsLoading, runSynced, supported]);

  // Debounced auto-push on local GoalContext mutations
  useEffect(() => {
    if (!metaLoaded || goalsLoading) return;
    if (localMutationVersion <= seenMutationVersionRef.current) return;
    seenMutationVersionRef.current = localMutationVersion;

    if (!userRef.current) return;

    persistMeta({ pendingDirty: true }).catch(() => {});

    if (
      !metaRef.current.autoSyncEnabled ||
      metaRef.current.pausedByRemoteDeletion ||
      pendingConflictRef.current
    ) {
      return;
    }

    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
    }

    debounceTimerRef.current = setTimeout(() => {
      debounceTimerRef.current = null;
      runSynced().catch(() => {});
    }, DEBOUNCE_PUSH_MS);
  }, [goalsLoading, localMutationVersion, metaLoaded, persistMeta, runSynced]);

  // Foreground pull & periodic active poll + network reconnect flush
  useEffect(() => {
    if (!metaLoaded || !supported) return;

    const appSub = AppState.addEventListener('change', (nextState) => {
      if (nextState !== 'active') return;
      if (!userRef.current || !metaRef.current.autoSyncEnabled) return;
      if (
        busyRef.current ||
        syncInFlightRef.current ||
        metaRef.current.pausedByRemoteDeletion ||
        pendingConflictRef.current
      ) {
        return;
      }
      const elapsed = Date.now() - lastSyncCheckMsRef.current;
      if (metaRef.current.pendingDirty || elapsed >= FOREGROUND_THROTTLE_MS) {
        runSynced().catch(() => {});
      }
    });

    const netSub = NetInfo.addEventListener((state) => {
      if (!state.isConnected || state.isInternetReachable === false) return;
      if (!userRef.current || !metaRef.current.autoSyncEnabled) return;
      if (
        busyRef.current ||
        syncInFlightRef.current ||
        metaRef.current.pausedByRemoteDeletion ||
        pendingConflictRef.current
      ) {
        return;
      }
      if (
        metaRef.current.pendingDirty ||
        statusRef.current === 'offline_pending' ||
        statusRef.current === 'error'
      ) {
        runSynced().catch(() => {});
      }
    });

    const pollId = setInterval(() => {
      if (AppState.currentState !== 'active') return;
      if (!userRef.current || !metaRef.current.autoSyncEnabled) return;
      if (
        busyRef.current ||
        syncInFlightRef.current ||
        metaRef.current.pausedByRemoteDeletion ||
        pendingConflictRef.current
      ) {
        return;
      }
      runSynced().catch(() => {});
    }, ACTIVE_POLL_INTERVAL_MS);

    return () => {
      appSub.remove();
      netSub();
      clearInterval(pollId);
    };
  }, [metaLoaded, runSynced, supported]);

  const signInWithGoogle = useCallback(async (): Promise<boolean> => {
    if (busyRef.current) return false;
    busyRef.current = true;
    setBusy(true);
    setLastError(null);
    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }
    try {
      while (syncInFlightRef.current) {
        await syncInFlightRef.current.catch(() => {});
      }
      const outcome = await signInWithGoogleAsync();
      if (outcome.status === 'cancelled') return false;
      if (outcome.status === 'unsupported' || outcome.status === 'error') {
        showNotification({
          title: 'Google Sign-In Unavailable',
          message: outcome.message,
          variant: 'warning',
          icon: 'logo-google',
        });
        setLastError(outcome.message);
        return false;
      }
      await runExclusiveSyncStep(
        () => completeInitialLoginWithUser(outcome.user),
        { drainResync: true },
      );
      return true;
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Could not complete Google Sign-In.';
      setLastError(msg);
      setStatus('error');
      showNotification({
        title: 'Sync Setup Failed',
        message: msg,
        variant: 'danger',
        icon: 'alert-circle-outline',
      });
      return Boolean(userRef.current);
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }, [completeInitialLoginWithUser, runExclusiveSyncStep, showNotification]);

  const grantDriveAccess = useCallback(async () => {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    setLastError(null);
    try {
      while (syncInFlightRef.current) {
        await syncInFlightRef.current.catch(() => {});
      }
      const outcome = await requestDriveScopeAgainAsync();
      if (outcome.status === 'cancelled') return;
      if (outcome.status !== 'success') {
        showNotification({
          title: 'Permission Failed',
          message: outcome.message,
          variant: 'warning',
          icon: 'cloud-offline-outline',
        });
        return;
      }
      await runExclusiveSyncStep(
        () => completeInitialLoginWithUser(outcome.user),
        { drainResync: true },
      );
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Failed to verify Google Drive permission.';
      setLastError(msg);
      setStatus('error');
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }, [completeInitialLoginWithUser, runExclusiveSyncStep, showNotification]);

  const resolvePendingConflict = useCallback(
    async (choice: FirstLoginConflictChoice) => {
      const conflict = pendingConflictRef.current;
      if (!conflict || busyRef.current) return;
      busyRef.current = true;
      setBusy(true);
      setStatus('syncing');
      setLastError(null);

      try {
        await runExclusiveSyncStep(
          async () => {
            const files = await listAppDataSyncFilesAsync();
            const fileId = files[0]?.id ?? metaRef.current.lastSyncedFileId;

            if (choice === 'use_cloud') {
              await applySyncedPayload(conflict.remoteEnvelope.data, {
                markAsUserModified: true,
              });
              await persistMeta({
                autoSyncEnabled: true,
                lastSyncedGoogleUserId: conflict.incomingUser.id,
                lastSyncedEmail: conflict.incomingUser.email,
                lastSyncedFileId: fileId ?? null,
                lastSyncedEtag: conflict.remoteEtag || null,
                lastSyncedMd5: files[0]?.md5Checksum ?? null,
                lastSyncedHash: computeSyncPayloadHash(conflict.remoteEnvelope.data),
                lastSyncedRevision: conflict.remoteEnvelope.revision,
                lastSyncedAt: conflict.remoteEnvelope.updatedAt,
                hadSyncedBefore: true,
                pendingDirty: false,
                pausedByRemoteDeletion: false,
              });
              showToast({
                title: 'Cloud Backup Applied',
                message: 'Restored your goals from Google Drive.',
                variant: 'success',
                icon: 'cloud-download-outline',
              });
            } else if (choice === 'keep_local') {
              await uploadWithOptimisticConcurrency({
                startingFileId: fileId ?? null,
                startingEtag: conflict.remoteEtag || null,
                startingRevision: conflict.remoteEnvelope.revision,
                forceLocalOnly: true,
              });
              await persistMeta({
                autoSyncEnabled: true,
                lastSyncedGoogleUserId: conflict.incomingUser.id,
                lastSyncedEmail: conflict.incomingUser.email,
                pausedByRemoteDeletion: false,
              });
              showToast({
                title: 'Local Data Backed Up',
                message: 'Google Drive updated with your current device data.',
                variant: 'success',
                icon: 'cloud-upload-outline',
              });
            } else {
              // 'merge'
              await uploadWithOptimisticConcurrency({
                startingFileId: fileId ?? null,
                startingEtag: conflict.remoteEtag || null,
                startingRevision: conflict.remoteEnvelope.revision,
                overrideRemoteEnvelope: conflict.remoteEnvelope,
              });
              await persistMeta({
                autoSyncEnabled: true,
                lastSyncedGoogleUserId: conflict.incomingUser.id,
                lastSyncedEmail: conflict.incomingUser.email,
                pausedByRemoteDeletion: false,
              });
              showToast({
                title: 'Local & Cloud Merged',
                message: 'All goals, streaks, and progress combined safely.',
                variant: 'success',
                icon: 'checkmark-circle-outline',
              });
            }

            setPendingConflict(null);
            pendingConflictRef.current = null;
            setStatus('idle');
          },
          { drainResync: true },
        );
      } catch (err) {
        const msg =
          err instanceof Error ? err.message : 'Failed to resolve sync choice.';
        setLastError(msg);
        setStatus('error');
        showNotification({
          title: 'Sync Failed',
          message: msg,
          variant: 'danger',
          icon: 'alert-circle-outline',
        });
      } finally {
        busyRef.current = false;
        setBusy(false);
      }
    },
    [
      applySyncedPayload,
      persistMeta,
      runExclusiveSyncStep,
      showNotification,
      showToast,
      uploadWithOptimisticConcurrency,
    ],
  );

  const dismissPendingConflict = useCallback(async () => {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    resyncRequestedRef.current = false;
    try {
      while (syncInFlightRef.current) {
        await syncInFlightRef.current.catch(() => {});
      }
      setPendingConflict(null);
      pendingConflictRef.current = null;
      await signOutGoogleAsync(false);
      setUser(null);
      userRef.current = null;
      setStatus('signed_out');
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }, []);

  const toggleAutoSync = useCallback(
    async (enabled: boolean) => {
      await persistMeta({
        autoSyncEnabled: enabled,
        ...(enabled ? { pausedByRemoteDeletion: false } : {}),
      });
      if (enabled && userRef.current) {
        await runSynced({ manual: true });
      }
    },
    [persistMeta, runSynced],
  );

  const syncNow = useCallback(async () => {
    if (!userRef.current || busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    try {
      await runSynced({ manual: true });
      if (statusRef.current === 'idle') {
        showToast({
          title: 'Sync Complete',
          message: 'Your goals are up to date with Google Drive.',
          variant: 'success',
          icon: 'cloud-done-outline',
        });
      }
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }, [runSynced, showToast]);

  const reEnableAfterRemoteDelete = useCallback(async () => {
    if (!userRef.current || busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    try {
      await persistMeta({
        autoSyncEnabled: true,
        pausedByRemoteDeletion: false,
        hadSyncedBefore: false,
        pendingDirty: true,
      });
      await runSynced({ manual: true });
      if (statusRef.current === 'idle') {
        showToast({
          title: 'Auto-Sync Resumed',
          message: 'Uploaded a fresh backup to Google Drive.',
          variant: 'success',
          icon: 'cloud-upload-outline',
        });
      }
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }, [persistMeta, runSynced, showToast]);

  const disconnectGoogleSessionState = useCallback(
    async (options: { revoke: boolean }) => {
      await signOutGoogleAsync(options.revoke);
      await setAppAccessModeAsync('guest').catch(() => {});
      setUser(null);
      userRef.current = null;
      setPendingConflict(null);
      pendingConflictRef.current = null;
      setLastError(null);
      setStatus('signed_out');
    },
    [],
  );

  const deleteCloudBackupData = useCallback(async () => {
    if (!userRef.current || busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    setLastError(null);
    resyncRequestedRef.current = false;
    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }
    try {
      await runExclusiveSyncStep(async () => {
        await deleteAllAppDataSyncFilesAsync();
        await disconnectGoogleSessionState({ revoke: true });
        await persistMeta({
          autoSyncEnabled: false,
          lastSyncedGoogleUserId: null,
          lastSyncedEmail: null,
          hadSyncedBefore: false,
          lastSyncedFileId: null,
          lastSyncedEtag: null,
          lastSyncedMd5: null,
          lastSyncedHash: null,
          lastSyncedRevision: 0,
          lastSyncedAt: null,
          pendingDirty: false,
          pausedByRemoteDeletion: false,
        });
      });
      showToast({
        title: 'Cloud Data Deleted & Disconnected',
        message:
          'Google Drive backup deleted and your Google account has been signed out. Local data remains safe offline.',
        variant: 'info',
        icon: 'trash-outline',
      });
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Failed to delete Google Drive data.';
      setLastError(msg);
      showNotification({
        title: 'Cloud Delete Failed',
        message: msg,
        variant: 'danger',
        icon: 'alert-circle-outline',
      });
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }, [
    disconnectGoogleSessionState,
    persistMeta,
    runExclusiveSyncStep,
    showNotification,
    showToast,
  ]);

  const signOutGoogle = useCallback(
    async (options?: { clearLocalData?: boolean }) => {
      if (busyRef.current) return;
      busyRef.current = true;
      setBusy(true);
      resyncRequestedRef.current = false;
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
        debounceTimerRef.current = null;
      }
      try {
        while (syncInFlightRef.current) {
          await syncInFlightRef.current.catch(() => {});
        }
        await disconnectGoogleSessionState({ revoke: false });

        if (options?.clearLocalData) {
          await clearAllLocalDataForSignOut();
          await persistMeta({
            lastSyncedGoogleUserId: null,
            lastSyncedEmail: null,
            lastSyncedFileId: null,
            lastSyncedEtag: null,
            lastSyncedMd5: null,
            lastSyncedHash: null,
            lastSyncedAt: null,
            lastSyncedRevision: 0,
            hadSyncedBefore: false,
            pendingDirty: false,
            pausedByRemoteDeletion: false,
          });
        }

        showToast({
          title: 'Switched to Guest Mode',
          message: options?.clearLocalData
            ? 'Signed out and cleared local goals on this device.'
            : 'Signed out. Your local goals remain safely offline on this device.',
          variant: 'info',
          icon: 'log-out-outline',
        });
      } finally {
        busyRef.current = false;
        setBusy(false);
      }
    },
    [clearAllLocalDataForSignOut, disconnectGoogleSessionState, persistMeta, showToast],
  );

  const value = useMemo<CloudSyncContextValue>(
    () => ({
      supported,
      user,
      status,
      autoSyncEnabled,
      lastSyncedAt,
      lastError,
      hasPendingChanges,
      busy,
      sessionChecked,
      pendingConflict,
      signInWithGoogle,
      grantDriveAccess,
      toggleAutoSync,
      syncNow,
      reEnableAfterRemoteDelete,
      deleteCloudBackupData,
      signOutGoogle,
      resolvePendingConflict,
      dismissPendingConflict,
    }),
    [
      supported,
      user,
      status,
      autoSyncEnabled,
      lastSyncedAt,
      lastError,
      hasPendingChanges,
      busy,
      sessionChecked,
      pendingConflict,
      signInWithGoogle,
      grantDriveAccess,
      toggleAutoSync,
      syncNow,
      reEnableAfterRemoteDelete,
      deleteCloudBackupData,
      signOutGoogle,
      resolvePendingConflict,
      dismissPendingConflict,
    ],
  );

  return (
    <CloudSyncContext.Provider value={value}>
      {children}
    </CloudSyncContext.Provider>
  );
};

export function useCloudSync(): CloudSyncContextValue {
  const ctx = useContext(CloudSyncContext);
  if (!ctx) {
    throw new Error('useCloudSync must be used within a CloudSyncProvider');
  }
  return ctx;
}
