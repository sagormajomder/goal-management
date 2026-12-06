import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import type { Goal } from '../context/GoalContext';
import { toLocalDateKey } from './dateUtils';
import {
  computeGoalRepeatStats,
  getUpcomingScheduledDateKeys,
} from './repeatSchedule';
import { buildLocalDateTime } from './reminderFormatting';

export const GOAL_REMINDER_CHANNEL_ID = 'goal-reminders';

let isHandlerConfigured = false;
let isChannelConfigured = false;

/**
 * Configures foreground presentation so scheduled reminders always surface
 * as system banners/lists with sound even while the app is active.
 */
export function configureNotificationHandler(): void {
  if (isHandlerConfigured || Platform.OS === 'web') return;

  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
    }),
  });
  isHandlerConfigured = true;
}

/**
 * Creates the Android notification channel for goal reminders.
 */
export async function setupNotificationChannelAsync(): Promise<void> {
  if (Platform.OS !== 'android' || isChannelConfigured) return;

  try {
    await Notifications.setNotificationChannelAsync(GOAL_REMINDER_CHANNEL_ID, {
      name: 'Goal Reminders',
      description: 'Scheduled reminders for your goals and daily habits',
      importance: Notifications.AndroidImportance.HIGH,
      vibrationPattern: [0, 250, 200, 250],
      lightColor: '#06b6d4',
      enableVibrate: true,
      enableLights: true,
    });
    isChannelConfigured = true;
  } catch (error) {
    console.warn('Failed to set up notification channel:', error);
  }
}

export interface PermissionCheckResult {
  granted: boolean;
  canAskAgain: boolean;
  unsupportedWeb?: boolean;
}

/**
 * Checks and requests local notification permissions from the OS.
 */
export async function ensureNotificationPermissionsAsync(): Promise<PermissionCheckResult> {
  if (Platform.OS === 'web') {
    return { granted: false, canAskAgain: false, unsupportedWeb: true };
  }

  try {
    await setupNotificationChannelAsync();
    const existing = await Notifications.getPermissionsAsync();
    if (existing.granted) {
      return { granted: true, canAskAgain: existing.canAskAgain };
    }

    const requested = await Notifications.requestPermissionsAsync({
      ios: {
        allowAlert: true,
        allowBadge: true,
        allowSound: true,
      },
    });

    return {
      granted: requested.granted,
      canAskAgain: requested.canAskAgain,
    };
  } catch (error) {
    console.warn('Failed to request notification permissions:', error);
    return { granted: false, canAskAgain: false };
  }
}

/**
 * Returns the current OS notification permission status without prompting.
 */
export async function getNotificationPermissionStatusAsync(): Promise<PermissionCheckResult> {
  if (Platform.OS === 'web') {
    return { granted: false, canAskAgain: false, unsupportedWeb: true };
  }

  try {
    const status = await Notifications.getPermissionsAsync();
    return {
      granted: status.granted,
      canAskAgain: status.canAskAgain,
    };
  } catch {
    return { granted: false, canAskAgain: false };
  }
}

/**
 * Cancels an array of previously scheduled notification identifiers.
 */
export async function cancelGoalNotificationsAsync(
  notificationIds?: string[],
): Promise<void> {
  if (Platform.OS === 'web' || !notificationIds || notificationIds.length === 0) {
    return;
  }

  await Promise.all(
    notificationIds.map(async (id) => {
      try {
        await Notifications.cancelScheduledNotificationAsync(id);
      } catch {
        // Ignore IDs that have already fired or been removed
      }
    }),
  );
}

export interface ScheduleGoalResult {
  notificationIds: string[];
  permissionDenied?: boolean;
  unsupportedWeb?: boolean;
  skippedPastDate?: boolean;
}

function buildNotificationContent(
  goal: Goal,
  categoryLabel: string,
): Notifications.NotificationContentInput {
  const customNote = goal.reminder?.note?.trim();
  const priorityLabel = goal.priority.toUpperCase();
  const prefix = goal.priority === 'high' ? '🔥' : goal.isRecurring ? '🔄' : '⏰';

  let body: string;
  if (customNote) {
    body = customNote;
  } else if (goal.isRecurring) {
    body = goal.description
      ? `${goal.description.slice(0, 110)} — Keep your streak alive!`
      : 'Keep your streak alive! Tap to log today’s progress.';
  } else {
    body = goal.description
      ? goal.description.slice(0, 140)
      : 'Time to make progress on this goal. Tap to view details.';
  }

  return {
    title: `${prefix} ${goal.title}`,
    subtitle: `${categoryLabel} • ${priorityLabel} Priority`,
    body,
    sound: true,
    data: {
      goalId: goal.id,
      type: 'goal-reminder',
    },
    ...(Platform.OS === 'android'
      ? {
          color: '#06b6d4',
          priority:
            goal.priority === 'high'
              ? Notifications.AndroidNotificationPriority.HIGH
              : Notifications.AndroidNotificationPriority.DEFAULT,
        }
      : {
          interruptionLevel:
            goal.priority === 'high' ? 'timeSensitive' : 'active',
        }),
  };
}

const MAX_HORIZON_NOTIFICATIONS_PER_GOAL = 24;

/**
 * Schedules OS local notifications for a goal's reminder configuration.
 * Automatically skips scheduling for completed one-time goals or ended Repeat goals.
 */
export async function scheduleGoalNotificationsAsync(
  goal: Goal,
  categoryLabel: string,
): Promise<ScheduleGoalResult> {
  const reminder = goal.reminder;

  if (!reminder?.enabled) {
    return { notificationIds: [] };
  }

  // Do not schedule reminders for already-completed one-time goals
  if (!goal.isRecurring && goal.completed) {
    return { notificationIds: [] };
  }

  const now = new Date();
  const todayKey = toLocalDateKey(now);
  const repeatStats = goal.isRecurring
    ? computeGoalRepeatStats(goal, todayKey)
    : null;

  // Do not schedule reminders for ended Repeat goals
  if (repeatStats?.hasEnded) {
    return { notificationIds: [] };
  }

  if (Platform.OS === 'web') {
    return { notificationIds: [], unsupportedWeb: true };
  }

  const permission = await ensureNotificationPermissionsAsync();
  if (!permission.granted) {
    return { notificationIds: [], permissionDenied: true };
  }

  const content = buildNotificationContent(goal, categoryLabel);
  const channelId =
    Platform.OS === 'android' ? GOAL_REMINDER_CHANNEL_ID : undefined;
  const scheduledIds: string[] = [];

  try {
    // Repeat schedule-synced reminders
    if (goal.isRecurring && reminder.matchRepeatSchedule && repeatStats) {
      const cfg = repeatStats.config;
      const canUseNativeInfiniteTrigger =
        cfg.interval === 1 &&
        cfg.endType === 'never' &&
        cfg.startDateKey <= todayKey &&
        (cfg.unit === 'day' ||
          cfg.unit === 'week' ||
          (cfg.unit === 'month' &&
            cfg.monthlyBy !== 'nth_weekday' &&
            (cfg.monthDay ?? 1) >= 1 &&
            (cfg.monthDay ?? 1) <= 28));

      if (canUseNativeInfiniteTrigger) {
        if (cfg.unit === 'day') {
          const id = await Notifications.scheduleNotificationAsync({
            content,
            trigger: {
              type: Notifications.SchedulableTriggerInputTypes.DAILY,
              hour: reminder.hour,
              minute: reminder.minute,
              ...(channelId ? { channelId } : {}),
            },
          });
          scheduledIds.push(id);
          return { notificationIds: scheduledIds };
        }

        if (cfg.unit === 'week') {
          const weekdays = Array.from(
            new Set((cfg.weekdays ?? []).filter((d) => d >= 1 && d <= 7)),
          );
          for (const weekday of weekdays) {
            const id = await Notifications.scheduleNotificationAsync({
              content,
              trigger: {
                type: Notifications.SchedulableTriggerInputTypes.WEEKLY,
                weekday,
                hour: reminder.hour,
                minute: reminder.minute,
                ...(channelId ? { channelId } : {}),
              },
            });
            scheduledIds.push(id);
          }
          return { notificationIds: scheduledIds };
        }

        if (cfg.unit === 'month') {
          const safeDay = Math.max(1, Math.min(28, cfg.monthDay ?? 1));
          const id = await Notifications.scheduleNotificationAsync({
            content,
            trigger: {
              type: Notifications.SchedulableTriggerInputTypes.MONTHLY,
              day: safeDay,
              hour: reminder.hour,
              minute: reminder.minute,
              ...(channelId ? { channelId } : {}),
            },
          });
          scheduledIds.push(id);
          return { notificationIds: scheduledIds };
        }
      }

      // Rolling horizon DATE triggers for custom intervals, nth-weekday, yearly, or end bounds
      const upcomingKeys = getUpcomingScheduledDateKeys(
        cfg,
        todayKey,
        MAX_HORIZON_NOTIFICATIONS_PER_GOAL + 2,
        true,
      );
      for (const dateKey of upcomingKeys) {
        if (scheduledIds.length >= MAX_HORIZON_NOTIFICATIONS_PER_GOAL) break;
        const targetDate = buildLocalDateTime(
          dateKey,
          reminder.hour,
          reminder.minute,
        );
        if (!targetDate || targetDate.getTime() <= now.getTime()) continue;
        const id = await Notifications.scheduleNotificationAsync({
          content,
          trigger: {
            type: Notifications.SchedulableTriggerInputTypes.DATE,
            date: targetDate,
            ...(channelId ? { channelId } : {}),
          },
        });
        scheduledIds.push(id);
      }

      return { notificationIds: scheduledIds };
    }

    if (reminder.frequency === 'once') {
      const targetDate = reminder.dateKey
        ? buildLocalDateTime(reminder.dateKey, reminder.hour, reminder.minute)
        : null;

      if (!targetDate || targetDate.getTime() <= Date.now()) {
        return { notificationIds: [], skippedPastDate: true };
      }

      const id = await Notifications.scheduleNotificationAsync({
        content,
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.DATE,
          date: targetDate,
          ...(channelId ? { channelId } : {}),
        },
      });
      scheduledIds.push(id);
    } else if (reminder.frequency === 'daily') {
      const id = await Notifications.scheduleNotificationAsync({
        content,
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.DAILY,
          hour: reminder.hour,
          minute: reminder.minute,
          ...(channelId ? { channelId } : {}),
        },
      });
      scheduledIds.push(id);
    } else if (reminder.frequency === 'weekly') {
      const weekdays = Array.from(
        new Set((reminder.weekdays ?? []).filter((d) => d >= 1 && d <= 7)),
      );

      for (const weekday of weekdays) {
        const id = await Notifications.scheduleNotificationAsync({
          content,
          trigger: {
            type: Notifications.SchedulableTriggerInputTypes.WEEKLY,
            weekday,
            hour: reminder.hour,
            minute: reminder.minute,
            ...(channelId ? { channelId } : {}),
          },
        });
        scheduledIds.push(id);
      }
    } else if (reminder.frequency === 'monthly') {
      const safeDay = Math.max(1, Math.min(28, reminder.monthDay ?? 1));
      const id = await Notifications.scheduleNotificationAsync({
        content,
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.MONTHLY,
          day: safeDay,
          hour: reminder.hour,
          minute: reminder.minute,
          ...(channelId ? { channelId } : {}),
        },
      });
      scheduledIds.push(id);
    }
  } catch (error) {
    // Clean up any partial notifications if multi-day weekly scheduling failed midway
    await cancelGoalNotificationsAsync(scheduledIds);
    throw error;
  }

  return { notificationIds: scheduledIds };
}
