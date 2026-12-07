import Ionicons from '@expo/vector-icons/Ionicons';
import React, { useMemo } from 'react';
import {
  ActivityIndicator,
  Image,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { useCloudSync } from '../context/CloudSyncContext';
import { useNotification } from '../context/NotificationContext';
import { useTheme } from '../context/ThemeContext';
import { getContrastTextColor } from '../utils/categoryAppearance';
import { AppTheme } from './Theme';
import { ToggleSwitch } from './ToggleSwitch';

export const GoogleLogoSvg: React.FC<{ size?: number }> = ({ size = 18 }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24">
    <Path
      fill="#4285F4"
      d="M23.49 12.27c0-.79-.07-1.54-.21-2.27H12v4.51h6.44a5.5 5.5 0 0 1-2.39 3.61v3h3.86c2.26-2.08 3.58-5.15 3.58-8.85Z"
    />
    <Path
      fill="#34A853"
      d="M12 24c3.24 0 5.95-1.07 7.93-2.9l-3.86-3c-1.07.72-2.44 1.15-4.07 1.15-3.13 0-5.78-2.11-6.73-4.96H1.28v3.09A12 12 0 0 0 12 24Z"
    />
    <Path
      fill="#FBBC05"
      d="M5.27 14.29A7.2 7.2 0 0 1 4.9 12c0-.79.14-1.56.37-2.29V6.62H1.28A12 12 0 0 0 0 12c0 1.94.46 3.77 1.28 5.38l3.99-3.09Z"
    />
    <Path
      fill="#EA4335"
      d="M12 4.75c1.76 0 3.34.61 4.58 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.28 6.62l3.99 3.09c.95-2.85 3.6-4.96 6.73-4.96Z"
    />
  </Svg>
);

function formatRelativeTime(isoString: string | null): string {
  if (!isoString) return 'Not synced yet';
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return 'Not synced yet';
  const diffSec = Math.max(0, Math.floor((Date.now() - date.getTime()) / 1000));
  if (diffSec < 60) return 'Synced just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `Synced ${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `Synced ${diffHr}h ago`;
  return `Synced ${date.toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
  })}`;
}

export const GoogleSyncCard: React.FC = () => {
  const { theme, isDark } = useTheme();
  const styles = useMemo(() => createStyles(theme, isDark), [theme, isDark]);
  const { showNotification } = useNotification();
  const {
    supported,
    user,
    status,
    autoSyncEnabled,
    lastSyncedAt,
    lastError,
    hasPendingChanges,
    busy,
    signInWithGoogle,
    grantDriveAccess,
    toggleAutoSync,
    syncNow,
    reEnableAfterRemoteDelete,
    deleteCloudBackupData,
    signOutGoogle,
  } = useCloudSync();

  const warningTextColor = getContrastTextColor(theme.colors.warning);

  const handleConfirmDeleteCloudData = () => {
    showNotification({
      title: 'Delete Cloud Data & Disconnect?',
      message:
        'This permanently deletes your cloud backup stored in Google Drive App Data, signs out of Google, and disconnects your account from this app. Your local goals on this phone will stay untouched.',
      variant: 'danger',
      icon: 'trash-outline',
      actions: [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete & Disconnect',
          style: 'destructive',
          onPress: () => deleteCloudBackupData(),
        },
      ],
    });
  };

  const handleConfirmSignOut = () => {
    showNotification({
      title: 'Sign Out of Google',
      message:
        'Your goals can remain safely on this phone for offline use, or you can clear local data from this device.',
      variant: 'warning',
      icon: 'log-out-outline',
      actions: [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Keep Local & Sign Out',
          style: 'primary',
          onPress: () => signOutGoogle({ clearLocalData: false }),
        },
        {
          text: 'Clear Local & Sign Out',
          style: 'destructive',
          onPress: () => signOutGoogle({ clearLocalData: true }),
        },
      ],
    });
  };

  if (!supported) {
    return (
      <View style={styles.card}>
        <View style={styles.signedOutHeader}>
          <View style={styles.cloudIconWrap}>
            <Ionicons
              name="cloud-outline"
              size={20}
              color={theme.colors.primaryGlow}
            />
          </View>
          <View style={styles.textCol}>
            <View style={styles.titleRow}>
              <Text style={styles.title}>Cloud Backup & Sync</Text>
              <View style={styles.optionalBadge}>
                <Text style={styles.optionalBadgeText}>Guest • Mobile Sync</Text>
              </View>
            </View>
            <Text style={styles.subtitle}>
              You are using Guest Mode (offline). Google Drive auto-sync is available on Android and iOS—use JSON Export & Import below on web.
            </Text>
          </View>
        </View>
      </View>
    );
  }

  if (!user) {
    return (
      <View style={styles.card}>
        <View style={styles.signedOutHeader}>
          <View style={styles.cloudIconWrap}>
            <Ionicons
              name="cloud-outline"
              size={20}
              color={theme.colors.primaryGlow}
            />
          </View>
          <View style={styles.textCol}>
            <View style={styles.titleRow}>
              <Text style={styles.title}>Google Cloud Sync</Text>
              <View style={styles.optionalBadge}>
                <Text style={styles.optionalBadgeText}>Guest • Offline</Text>
              </View>
            </View>
            <Text style={styles.subtitle}>
              Currently using Guest Mode offline on this device. Sign in with Google to back up automatically and sync across devices.
            </Text>
          </View>
        </View>

        <View style={styles.privacyNoteRow}>
          <Ionicons
            name="shield-checkmark-outline"
            size={15}
            color={theme.colors.successGlow}
          />
          <Text style={styles.privacyNoteText}>
            Private app storage only — we cannot view your other Drive files.
          </Text>
        </View>

        <Pressable
          onPress={signInWithGoogle}
          disabled={busy}
          accessibilityRole="button"
          accessibilityLabel="Continue with Google for optional cloud backup"
          style={({ pressed }) => [
            styles.googleBtn,
            busy && { opacity: 0.65 },
            pressed && { opacity: 0.88, transform: [{ scale: 0.99 }] },
          ]}
        >
          {busy ? (
            <ActivityIndicator size="small" color="#0f172a" />
          ) : (
            <GoogleLogoSvg size={18} />
          )}
          <Text style={styles.googleBtnText}>
            {busy ? 'Connecting to Google...' : 'Continue with Google'}
          </Text>
        </Pressable>
      </View>
    );
  }

  const initials = (user.name || user.email || 'G')
    .trim()
    .charAt(0)
    .toUpperCase();

  let statusLabel = lastSyncedAt
    ? `Backed up • ${formatRelativeTime(lastSyncedAt)}`
    : 'Connected • Ready to sync';
  let statusColor = theme.colors.successGlow;
  let statusIcon: keyof typeof Ionicons.glyphMap = 'cloud-done-outline';

  if (status === 'syncing') {
    statusLabel = 'Syncing changes to Google Drive...';
    statusColor = theme.colors.secondaryGlow;
    statusIcon = 'sync-outline';
  } else if (status === 'offline_pending' || hasPendingChanges) {
    statusLabel = 'Saved locally — will sync when online';
    statusColor = theme.colors.warning;
    statusIcon = 'cloud-upload-outline';
  } else if (status === 'scope_missing') {
    statusLabel = 'Google Drive permission needed to sync';
    statusColor = theme.colors.warning;
    statusIcon = 'alert-circle-outline';
  } else if (status === 'paused_remote_deleted') {
    statusLabel = 'Sync paused — cloud backup was deleted';
    statusColor = theme.colors.warning;
    statusIcon = 'pause-circle-outline';
  } else if (status === 'error') {
    statusLabel = lastError || 'Sync failed — tap Sync Now to retry';
    statusColor = theme.colors.dangerGlow;
    statusIcon = 'cloud-offline-outline';
  } else if (!autoSyncEnabled) {
    statusLabel = lastSyncedAt
      ? `Auto-sync off • ${formatRelativeTime(lastSyncedAt)}`
      : 'Auto-sync off';
    statusColor = theme.colors.textSecondary;
    statusIcon = 'pause-circle-outline';
  }

  return (
    <View style={styles.card}>
      {/* User Profile Header */}
      <View style={styles.profileRow}>
        {user.photo ? (
          <Image source={{ uri: user.photo }} style={styles.avatarImage} />
        ) : (
          <View style={styles.avatarFallback}>
            <Text style={styles.avatarInitials}>{initials}</Text>
          </View>
        )}
        <View style={styles.profileMeta}>
          <Text style={styles.profileName} numberOfLines={1}>
            {user.name || 'Google Account'}
          </Text>
          <Text style={styles.profileEmail} numberOfLines={1}>
            {user.email}
          </Text>
        </View>
        <Pressable
          onPress={handleConfirmSignOut}
          disabled={busy}
          hitSlop={6}
          style={({ pressed }) => [
            styles.signOutChip,
            pressed && { opacity: 0.75 },
          ]}
        >
          <Ionicons
            name="log-out-outline"
            size={13}
            color={theme.colors.textSecondary}
          />
          <Text style={styles.signOutChipText}>Sign out</Text>
        </Pressable>
      </View>

      {/* Live Sync Status Banner */}
      <View
        style={[
          styles.statusPill,
          {
            borderColor: `${statusColor}45`,
            backgroundColor: `${statusColor}14`,
          },
        ]}
      >
        <Ionicons name={statusIcon} size={15} color={statusColor} />
        <Text style={[styles.statusText, { color: statusColor }]} numberOfLines={2}>
          {statusLabel}
        </Text>
      </View>

      {/* Missing Scope Recovery */}
      {status === 'scope_missing' && (
        <Pressable
          onPress={grantDriveAccess}
          disabled={busy}
          style={({ pressed }) => [
            styles.warningActionBtn,
            pressed && { opacity: 0.85 },
          ]}
        >
          <Ionicons name="key-outline" size={15} color={warningTextColor} />
          <Text style={[styles.warningActionText, { color: warningTextColor }]}>
            Grant Drive Access
          </Text>
        </Pressable>
      )}

      {/* Remote Deletion Recovery */}
      {status === 'paused_remote_deleted' && (
        <Pressable
          onPress={reEnableAfterRemoteDelete}
          disabled={busy}
          style={({ pressed }) => [
            styles.warningActionBtn,
            pressed && { opacity: 0.85 },
          ]}
        >
          <Ionicons
            name="cloud-upload-outline"
            size={15}
            color={warningTextColor}
          />
          <Text style={[styles.warningActionText, { color: warningTextColor }]}>
            Upload Fresh Backup & Resume
          </Text>
        </Pressable>
      )}

      {/* Auto-Sync Toggle Row */}
      <View style={styles.rowDivider} />
      <View style={styles.settingRow}>
        <View style={styles.settingTextCol}>
          <Text style={styles.settingTitle}>Auto-Sync</Text>
          <Text style={styles.settingSubtitle}>
            Automatically back up and merge changes across your devices
          </Text>
        </View>
        <ToggleSwitch
          value={autoSyncEnabled}
          onValueChange={() => toggleAutoSync(!autoSyncEnabled)}
          accessibilityLabel="Toggle Google Drive auto-sync"
        />
      </View>

      {/* Action Buttons: Sync Now + Delete Cloud Backup */}
      <View style={styles.actionsRow}>
        <Pressable
          onPress={syncNow}
          disabled={busy || status === 'syncing'}
          style={({ pressed }) => [
            styles.syncNowBtn,
            (busy || status === 'syncing') && { opacity: 0.6 },
            pressed && { opacity: 0.85 },
          ]}
        >
          {status === 'syncing' ? (
            <ActivityIndicator size="small" color={theme.colors.primaryGlow} />
          ) : (
            <Ionicons
              name="sync-outline"
              size={15}
              color={theme.colors.primaryGlow}
            />
          )}
          <Text style={styles.syncNowText}>Sync Now</Text>
        </Pressable>

        <Pressable
          onPress={handleConfirmDeleteCloudData}
          disabled={busy}
          style={({ pressed }) => [
            styles.deleteCloudBtn,
            busy && { opacity: 0.6 },
            pressed && { opacity: 0.85 },
          ]}
        >
          <Ionicons
            name="trash-outline"
            size={15}
            color={theme.colors.danger}
          />
          <Text style={styles.deleteCloudText}>Delete Backup</Text>
        </Pressable>
      </View>
    </View>
  );
};

const createStyles = (theme: AppTheme, isDark: boolean) =>
  StyleSheet.create({
    card: {
      backgroundColor: theme.colors.card,
      borderRadius: theme.radius.lg,
      borderWidth: 1,
      borderColor: theme.colors.borderGlow,
      padding: 15,
      gap: 12,
      ...theme.shadows.subtle,
    },
    signedOutHeader: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: 12,
    },
    cloudIconWrap: {
      width: 40,
      height: 40,
      borderRadius: theme.radius.md,
      backgroundColor: `${theme.colors.primary}18`,
      borderWidth: 1,
      borderColor: theme.colors.borderGlow,
      alignItems: 'center',
      justifyContent: 'center',
      marginTop: 2,
    },
    textCol: {
      flex: 1,
      gap: 4,
    },
    titleRow: {
      flexDirection: 'row',
      alignItems: 'center',
      flexWrap: 'wrap',
      gap: 8,
    },
    title: {
      fontSize: theme.fonts.size.md,
      fontWeight: theme.fonts.weight.bold,
      color: theme.colors.text,
    },
    optionalBadge: {
      paddingHorizontal: 8,
      paddingVertical: 2,
      borderRadius: theme.radius.round,
      backgroundColor: theme.colors.surfaceSubtle,
      borderWidth: 1,
      borderColor: theme.colors.border,
    },
    optionalBadgeText: {
      fontSize: 10,
      fontWeight: theme.fonts.weight.semibold,
      color: theme.colors.textMuted,
    },
    subtitle: {
      fontSize: theme.fonts.size.xs,
      color: theme.colors.textSecondary,
      lineHeight: 17,
    },
    privacyNoteRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      paddingHorizontal: 10,
      paddingVertical: 8,
      borderRadius: theme.radius.md,
      backgroundColor: theme.colors.surfaceSubtle,
      borderWidth: 1,
      borderColor: theme.colors.border,
    },
    privacyNoteText: {
      flex: 1,
      fontSize: 11,
      color: theme.colors.textSecondary,
      lineHeight: 15,
    },
    googleBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 10,
      backgroundColor: isDark ? '#ffffff' : '#f8fafc',
      borderWidth: 1,
      borderColor: isDark ? '#e2e8f0' : '#cbd5e1',
      borderRadius: theme.radius.md,
      paddingVertical: 11,
      paddingHorizontal: 14,
      shadowColor: '#0f172a',
      shadowOffset: { width: 0, height: 1 },
      shadowOpacity: isDark ? 0.2 : 0.06,
      shadowRadius: 3,
      elevation: 2,
    },
    googleBtnText: {
      fontSize: theme.fonts.size.sm,
      fontWeight: theme.fonts.weight.bold,
      color: '#0f172a',
    },
    profileRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
    },
    avatarImage: {
      width: 42,
      height: 42,
      borderRadius: 21,
      borderWidth: 1,
      borderColor: theme.colors.borderGlow,
    },
    avatarFallback: {
      width: 42,
      height: 42,
      borderRadius: 21,
      backgroundColor: theme.colors.primary,
      alignItems: 'center',
      justifyContent: 'center',
    },
    avatarInitials: {
      fontSize: theme.fonts.size.md,
      fontWeight: theme.fonts.weight.bold,
      color: theme.colors.onPrimary,
    },
    profileMeta: {
      flex: 1,
      minWidth: 0,
    },
    profileName: {
      fontSize: theme.fonts.size.sm,
      fontWeight: theme.fonts.weight.bold,
      color: theme.colors.text,
    },
    profileEmail: {
      fontSize: theme.fonts.size.xs,
      color: theme.colors.textSecondary,
      marginTop: 1,
    },
    signOutChip: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      paddingHorizontal: 10,
      paddingVertical: 6,
      borderRadius: theme.radius.sm,
      borderWidth: 1,
      borderColor: theme.colors.border,
      backgroundColor: theme.colors.surfaceSubtle,
    },
    signOutChipText: {
      fontSize: 11,
      fontWeight: theme.fonts.weight.semibold,
      color: theme.colors.textSecondary,
    },
    statusPill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      paddingHorizontal: 10,
      paddingVertical: 8,
      borderRadius: theme.radius.md,
      borderWidth: 1,
    },
    statusText: {
      flex: 1,
      fontSize: 11.5,
      fontWeight: theme.fonts.weight.semibold,
      lineHeight: 16,
    },
    warningActionBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      paddingVertical: 10,
      borderRadius: theme.radius.md,
      backgroundColor: theme.colors.warning,
    },
    warningActionText: {
      fontSize: theme.fonts.size.xs,
      fontWeight: theme.fonts.weight.bold,
    },
    rowDivider: {
      height: 1,
      backgroundColor: theme.colors.border,
    },
    settingRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 12,
    },
    settingTextCol: {
      flex: 1,
    },
    settingTitle: {
      fontSize: theme.fonts.size.sm,
      fontWeight: theme.fonts.weight.semibold,
      color: theme.colors.text,
    },
    settingSubtitle: {
      fontSize: 11,
      color: theme.colors.textMuted,
      marginTop: 2,
      lineHeight: 16,
    },
    actionsRow: {
      flexDirection: 'row',
      gap: 8,
    },
    syncNowBtn: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      paddingVertical: 9,
      borderRadius: theme.radius.md,
      borderWidth: 1,
      borderColor: `${theme.colors.primaryGlow}55`,
      backgroundColor: `${theme.colors.primary}12`,
    },
    syncNowText: {
      fontSize: theme.fonts.size.xs,
      fontWeight: theme.fonts.weight.bold,
      color: theme.colors.primaryGlow,
    },
    deleteCloudBtn: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      paddingVertical: 9,
      borderRadius: theme.radius.md,
      borderWidth: 1,
      borderColor: `${theme.colors.danger}45`,
      backgroundColor: `${theme.colors.danger}10`,
    },
    deleteCloudText: {
      fontSize: theme.fonts.size.xs,
      fontWeight: theme.fonts.weight.bold,
      color: theme.colors.danger,
    },
  });
