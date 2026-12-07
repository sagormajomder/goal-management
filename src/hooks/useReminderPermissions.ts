import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Linking, Platform } from 'react-native';
import { useGoals } from '../context/GoalContext';
import { useNotification } from '../context/NotificationContext';
import {
  BatteryOptimizationStatus,
  ensureNotificationPermissionsAsync,
  ExactAlarmStatus,
  getBatteryOptimizationStatusAsync,
  getExactAlarmPermissionStatusAsync,
  getNotificationPermissionStatusAsync,
  openBatteryOptimizationSettingsAsync,
  openExactAlarmSettingsAsync,
  PermissionCheckResult,
} from '../utils/reminderNotifications';

/**
 * Tracks live OS notification and Android exact-alarm permissions, refreshing
 * automatically on app foreground and resyncing goal reminders when granted.
 */
export function useReminderPermissions() {
  const { syncGoalReminders } = useGoals();
  const { showNotification } = useNotification();

  const [notificationPermission, setNotificationPermission] =
    useState<PermissionCheckResult | null>(null);
  const [exactAlarmStatus, setExactAlarmStatus] =
    useState<ExactAlarmStatus | null>(null);
  const [batteryStatus, setBatteryStatus] =
    useState<BatteryOptimizationStatus | null>(null);
  const [requestingNotification, setRequestingNotification] = useState(false);

  const mountedRef = useRef(true);

  const refreshPermissions = useCallback(async () => {
    if (Platform.OS === 'web') {
      if (mountedRef.current) {
        setNotificationPermission({
          granted: false,
          canAskAgain: false,
          unsupportedWeb: true,
        });
        setExactAlarmStatus({
          granted: true,
          supported: false,
          nativeModuleAvailable: false,
        });
        setBatteryStatus({
          unrestricted: true,
          supported: false,
          nativeModuleAvailable: false,
        });
      }
      return;
    }

    const [notif, exact, battery] = await Promise.all([
      getNotificationPermissionStatusAsync(),
      getExactAlarmPermissionStatusAsync(),
      getBatteryOptimizationStatusAsync(),
    ]);

    if (!mountedRef.current) return;
    setNotificationPermission(notif);
    setExactAlarmStatus(exact);
    setBatteryStatus(battery);
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    refreshPermissions();

    if (Platform.OS === 'web') {
      return () => {
        mountedRef.current = false;
      };
    }

    const sub = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') {
        refreshPermissions();
      }
    });

    return () => {
      mountedRef.current = false;
      sub.remove();
    };
  }, [refreshPermissions]);

  const requestNotificationPermission =
    useCallback(async (): Promise<PermissionCheckResult> => {
      if (Platform.OS === 'web') {
        return { granted: false, canAskAgain: false, unsupportedWeb: true };
      }
      if (requestingNotification) {
        return (
          notificationPermission ?? {
            granted: false,
            canAskAgain: true,
          }
        );
      }

      if (notificationPermission && !notificationPermission.canAskAgain) {
        try {
          await Linking.openSettings();
        } catch {
          showNotification({
            title: 'Cannot Open Settings',
            message:
              'Please open your device settings manually and enable notifications for Goal Management.',
            variant: 'warning',
            icon: 'settings-outline',
          });
        }
        return notificationPermission;
      }

      setRequestingNotification(true);
      try {
        const result = await ensureNotificationPermissionsAsync();
        if (mountedRef.current) {
          setNotificationPermission(result);
        }
        if (result.granted) {
          syncGoalReminders().catch(() => {});
        }
        return result;
      } finally {
        if (mountedRef.current) {
          setRequestingNotification(false);
        }
      }
    }, [
      notificationPermission,
      requestingNotification,
      showNotification,
      syncGoalReminders,
    ]);

  const requestExactAlarmPermission = useCallback(async (): Promise<boolean> => {
    if (Platform.OS !== 'android') return false;
    const opened = await openExactAlarmSettingsAsync();
    if (!opened) {
      showNotification({
        title: 'Cannot Open Settings',
        message:
          'Please open your device settings manually and allow "Alarms & reminders" for Goal Management.',
        variant: 'warning',
        icon: 'alarm-outline',
      });
    }
    return opened;
  }, [showNotification]);

  const openBatterySettings = useCallback(async (): Promise<boolean> => {
    if (Platform.OS !== 'android') return false;
    const opened = await openBatteryOptimizationSettingsAsync();
    if (!opened) {
      showNotification({
        title: 'Cannot Open Battery Settings',
        message:
          'Open Android Settings → Apps → Goal Management → Battery and select Unrestricted.',
        variant: 'info',
        icon: 'battery-charging-outline',
      });
    }
    return opened;
  }, [showNotification]);

  const missingNotification =
    notificationPermission !== null &&
    !notificationPermission.granted &&
    !notificationPermission.unsupportedWeb;

  const missingExactAlarm =
    exactAlarmStatus !== null &&
    exactAlarmStatus.supported &&
    exactAlarmStatus.nativeModuleAvailable &&
    !exactAlarmStatus.granted;

  return {
    notificationPermission,
    exactAlarmStatus,
    batteryStatus,
    missingNotification,
    missingExactAlarm,
    hasAnyMissingPermission: missingNotification || missingExactAlarm,
    requestingNotification,
    refreshPermissions,
    requestNotificationPermission,
    requestExactAlarmPermission,
    openBatterySettings,
  };
}
