import { AppState, Platform } from 'react-native';
import {
  GoogleSignin,
  statusCodes,
  type User,
} from '@react-native-google-signin/google-signin';
import type { GoogleUserProfile } from '../types/sync';

export const GOOGLE_DRIVE_APPDATA_SCOPE =
  'https://www.googleapis.com/auth/drive.appdata';

let isConfigured = false;
let tokenOperationQueue: Promise<unknown> = Promise.resolve();
let inFlightAccessTokenPromise: Promise<string> | null = null;
let inFlightForceRefreshPromise: Promise<string> | null = null;
let inFlightInteractiveAuthPromise: Promise<GoogleSignInOutcome> | null = null;

export type GoogleSignInOutcome =
  | { status: 'success'; user: GoogleUserProfile; hasDriveScope: boolean }
  | { status: 'cancelled' }
  | { status: 'unsupported'; message: string }
  | { status: 'error'; message: string };

export function isGoogleAuthSupported(): boolean {
  return Platform.OS === 'android' || Platform.OS === 'ios';
}

export function configureGoogleSignIn(): void {
  if (isConfigured || !isGoogleAuthSupported()) return;

  const webClientId = process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID?.trim();
  const iosClientId = process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID?.trim();

  try {
    GoogleSignin.configure({
      scopes: [GOOGLE_DRIVE_APPDATA_SCOPE],
      offlineAccess: false,
      ...(webClientId ? { webClientId } : {}),
      ...(iosClientId ? { iosClientId } : {}),
    });
    isConfigured = true;
  } catch (error) {
    console.warn('GoogleSignin.configure skipped:', error);
  }
}

function mapGoogleUser(raw: User): GoogleUserProfile {
  return {
    id: raw.user.id,
    email: raw.user.email,
    name: raw.user.name,
    photo: raw.user.photo,
    grantedScopes: Array.isArray(raw.scopes) ? raw.scopes : [],
  };
}

export function hasDriveAppDataScope(
  user: Pick<GoogleUserProfile, 'grantedScopes'> | null | undefined,
): boolean {
  if (!user) return false;
  return user.grantedScopes.some(
    (scope) => scope.trim().toLowerCase() === GOOGLE_DRIVE_APPDATA_SCOPE,
  );
}

function formatSignInErrorMessage(error: unknown): string {
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code?: unknown }).code)
      : '';
  const msg =
    error instanceof Error
      ? error.message
      : typeof error === 'string'
        ? error
        : 'Unknown Google Sign-In error';

  if (code === statusCodes.PLAY_SERVICES_NOT_AVAILABLE) {
    return 'Google Play Services is not available or needs updating on this device.';
  }
  if (code === statusCodes.IN_PROGRESS) {
    return 'A Google Sign-In request is already in progress.';
  }
  if (
    msg.includes('DEVELOPER_ERROR') ||
    code === '10'
  ) {
    return 'Google Sign-In configuration error (OAuth Client / SHA-1 mismatch). Please check Google Cloud Console setup.';
  }
  if (msg.includes('TurboModuleRegistry') || msg.includes('RNGoogleSignin')) {
    return 'Google Sign-In native module is not present in this build. Rebuild the app using expo run:android or EAS Build.';
  }
  return msg;
}

export async function signInWithGoogleAsync(): Promise<GoogleSignInOutcome> {
  if (!isGoogleAuthSupported()) {
    return {
      status: 'unsupported',
      message: 'Google Drive backup sync is available on Android and iOS devices.',
    };
  }

  if (inFlightInteractiveAuthPromise) {
    return inFlightInteractiveAuthPromise;
  }

  const authPromise = (async (): Promise<GoogleSignInOutcome> => {
    configureGoogleSignIn();

    try {
      if (Platform.OS === 'android') {
        await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
      }

      const response = await GoogleSignin.signIn();
      if (response.type === 'cancelled') {
        return { status: 'cancelled' };
      }

      let profile = mapGoogleUser(response.data);

      // If user unchecked Drive scope during granular OAuth consent, explicitly prompt for it
      if (!hasDriveAppDataScope(profile)) {
        try {
          const scopeResult = await GoogleSignin.addScopes({
            scopes: [GOOGLE_DRIVE_APPDATA_SCOPE],
          });
          if (scopeResult && scopeResult.type === 'success') {
            profile = mapGoogleUser(scopeResult.data);
          }
        } catch (scopeError) {
          const scopeMsg =
            scopeError instanceof Error ? scopeError.message : String(scopeError);
          const scopeCode =
            typeof scopeError === 'object' &&
            scopeError !== null &&
            'code' in scopeError
              ? String((scopeError as { code?: unknown }).code)
              : '';
          // If user cancelled or skipped the Drive scope prompt, stay signed in with scope_missing recovery
          if (
            scopeCode === statusCodes.SIGN_IN_CANCELLED ||
            scopeMsg.includes('Failed to add scopes')
          ) {
            return {
              status: 'success',
              user: profile,
              hasDriveScope: false,
            };
          }
          throw scopeError;
        }
      }

      return {
        status: 'success',
        user: profile,
        hasDriveScope: hasDriveAppDataScope(profile),
      };
    } catch (error) {
      const code =
        typeof error === 'object' && error !== null && 'code' in error
          ? String((error as { code?: unknown }).code)
          : '';
      if (code === statusCodes.SIGN_IN_CANCELLED) {
        return { status: 'cancelled' };
      }
      return {
        status: 'error',
        message: formatSignInErrorMessage(error),
      };
    }
  })().finally(() => {
    if (inFlightInteractiveAuthPromise === authPromise) {
      inFlightInteractiveAuthPromise = null;
    }
  });

  inFlightInteractiveAuthPromise = authPromise;
  return authPromise;
}

export async function requestDriveScopeAgainAsync(): Promise<GoogleSignInOutcome> {
  if (!isGoogleAuthSupported()) {
    return {
      status: 'unsupported',
      message: 'Google Drive backup sync is available on Android and iOS devices.',
    };
  }

  if (inFlightInteractiveAuthPromise) {
    return inFlightInteractiveAuthPromise;
  }

  const scopePromise = (async (): Promise<GoogleSignInOutcome> => {
    configureGoogleSignIn();
    try {
      const scopeResult = await GoogleSignin.addScopes({
        scopes: [GOOGLE_DRIVE_APPDATA_SCOPE],
      });
      if (!scopeResult || scopeResult.type === 'cancelled') {
        return { status: 'cancelled' };
      }
      const profile = mapGoogleUser(scopeResult.data);
      return {
        status: 'success',
        user: profile,
        hasDriveScope: hasDriveAppDataScope(profile),
      };
    } catch (error) {
      return {
        status: 'error',
        message: formatSignInErrorMessage(error),
      };
    }
  })().finally(() => {
    if (inFlightInteractiveAuthPromise === scopePromise) {
      inFlightInteractiveAuthPromise = null;
    }
  });

  inFlightInteractiveAuthPromise = scopePromise;
  return scopePromise;
}

export async function restoreGoogleSessionSilentlyAsync(): Promise<{
  user: GoogleUserProfile | null;
  hasDriveScope: boolean;
}> {
  if (!isGoogleAuthSupported()) {
    return { user: null, hasDriveScope: false };
  }

  configureGoogleSignIn();

  try {
    const current = GoogleSignin.getCurrentUser();
    if (current) {
      const profile = mapGoogleUser(current);
      if (hasDriveAppDataScope(profile)) {
        return { user: profile, hasDriveScope: true };
      }
    }

    if (!GoogleSignin.hasPreviousSignIn()) {
      if (current) {
        const profile = mapGoogleUser(current);
        return { user: profile, hasDriveScope: hasDriveAppDataScope(profile) };
      }
      return { user: null, hasDriveScope: false };
    }

    const silentResult = await GoogleSignin.signInSilently();
    if (silentResult.type === 'success') {
      const profile = mapGoogleUser(silentResult.data);
      return {
        user: profile,
        hasDriveScope: hasDriveAppDataScope(profile),
      };
    }

    if (current) {
      const profile = mapGoogleUser(current);
      return { user: profile, hasDriveScope: hasDriveAppDataScope(profile) };
    }

    return { user: null, hasDriveScope: false };
  } catch {
    const fallback = GoogleSignin.getCurrentUser();
    if (fallback) {
      const profile = mapGoogleUser(fallback);
      return { user: profile, hasDriveScope: hasDriveAppDataScope(profile) };
    }
    return { user: null, hasDriveScope: false };
  }
}

function enqueueTokenOperation<T>(task: () => Promise<T>): Promise<T> {
  const next = tokenOperationQueue.then(task, task);
  tokenOperationQueue = next.then(
    () => undefined,
    () => undefined,
  );
  return next;
}

async function waitForForegroundActivityAsync(): Promise<void> {
  if (!AppState || AppState.currentState === 'active') {
    await new Promise((resolve) => setTimeout(resolve, 350));
    return;
  }

  await new Promise<void>((resolve) => {
    let settled = false;
    let settleTimer: ReturnType<typeof setTimeout> | null = null;
    const subscription = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active' && !settled) {
        settled = true;
        clearTimeout(timeoutId);
        subscription.remove();
        settleTimer = setTimeout(resolve, 250);
      }
    });

    const timeoutId = setTimeout(() => {
      if (!settled) {
        settled = true;
        subscription.remove();
        if (settleTimer) clearTimeout(settleTimer);
        resolve();
      }
    }, 2500);
  });
}

async function getTokensWithForegroundRetry() {
  try {
    return await GoogleSignin.getTokens();
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    // Right after returning from Google's sign-in Activity, currentActivity can momentarily be resuming
    if (
      msg.toLowerCase().includes('foreground') ||
      msg.toLowerCase().includes('activity')
    ) {
      await waitForForegroundActivityAsync();
      return GoogleSignin.getTokens();
    }
    throw err;
  }
}

async function fetchAccessTokenInternal(forceRefresh: boolean): Promise<string> {
  const initial = await getTokensWithForegroundRetry();
  if (!forceRefresh && initial.accessToken) {
    return initial.accessToken;
  }

  if (initial.accessToken) {
    await GoogleSignin.clearCachedAccessToken(initial.accessToken).catch(
      () => {},
    );
  }

  const refreshed = await getTokensWithForegroundRetry();
  if (!refreshed.accessToken) {
    throw new Error('Could not obtain a valid Google Drive access token.');
  }
  return refreshed.accessToken;
}

export async function getFreshGoogleAccessTokenAsync(
  forceRefresh = false,
): Promise<string> {
  if (!isGoogleAuthSupported()) {
    throw new Error('Google Sign-In is unsupported on this platform.');
  }
  configureGoogleSignIn();

  if (forceRefresh) {
    if (inFlightForceRefreshPromise) {
      return inFlightForceRefreshPromise;
    }
    const refreshPromise = enqueueTokenOperation(() =>
      fetchAccessTokenInternal(true),
    ).finally(() => {
      if (inFlightForceRefreshPromise === refreshPromise) {
        inFlightForceRefreshPromise = null;
      }
    });
    inFlightForceRefreshPromise = refreshPromise;
    return refreshPromise;
  }

  if (inFlightAccessTokenPromise) {
    return inFlightAccessTokenPromise;
  }
  if (inFlightForceRefreshPromise) {
    return inFlightForceRefreshPromise;
  }

  const tokenPromise = enqueueTokenOperation(() =>
    fetchAccessTokenInternal(false),
  ).finally(() => {
    if (inFlightAccessTokenPromise === tokenPromise) {
      inFlightAccessTokenPromise = null;
    }
  });
  inFlightAccessTokenPromise = tokenPromise;
  return tokenPromise;
}

export async function signOutGoogleAsync(revoke = false): Promise<void> {
  if (!isGoogleAuthSupported()) return;
  configureGoogleSignIn();

  inFlightAccessTokenPromise = null;
  inFlightForceRefreshPromise = null;
  await tokenOperationQueue.catch(() => {});

  try {
    if (revoke) {
      await GoogleSignin.revokeAccess().catch(() => {});
    }
    await GoogleSignin.signOut();
  } catch (error) {
    console.warn('Google sign-out warning:', error);
  }
}
