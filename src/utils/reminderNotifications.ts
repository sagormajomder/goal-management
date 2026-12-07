import { Linking, NativeModules, Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import type { Goal } from '../context/GoalContext';
import type { GoalReminder } from '../types/reminder';
import { toLocalDateKey } from './dateUtils';
import {
  buildLocalDateTime,
  formatOffsetLabel,
  getUpcomingMonthlyTriggerDates,
  getUpcomingRepeatReminderDates,
  normalizeGoalReminders,
} from './reminderFormatting';
import { computeGoalRepeatStats } from './repeatSchedule';

export const GOAL_REMINDER_CHANNEL_ID = 'goal-reminders-v2';
const LEGACY_GOAL_REMINDER_CHANNEL_ID = 'goal-reminders';

const DEFAULT_ANDROID_HORIZON = 18;
const IOS_SAFE_TOTAL_NOTIFICATIONS = 54;
const MONTHLY_FALLBACK_HORIZON = 6;

interface ExactAlarmNativeModule {
  canScheduleExactAlarms?: () => Promise<boolean>;
  openExactAlarmSettings?: () => Promise<boolean>;
  isIgnoringBatteryOptimizations?: () => Promise<boolean>;
  openBatteryOptimizationSettings?: () => Promise<boolean>;
}

const GoalExactAlarm: ExactAlarmNativeModule | undefined =
  NativeModules.GoalExactAlarm;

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
    // Remove legacy channel if present so devices don't keep an auto-silenced channel
    await Notifications.deleteNotificationChannelAsync(
      LEGACY_GOAL_REMINDER_CHANNEL_ID,
    ).catch(() => {});

    await Notifications.setNotificationChannelAsync(GOAL_REMINDER_CHANNEL_ID, {
      name: 'Goal Reminders',
      description: 'Scheduled reminders for your goals and repeat habits',
      importance: Notifications.AndroidImportance.HIGH,
      audioAttributes: {
        usage: Notifications.AndroidAudioUsage.NOTIFICATION,
        contentType: Notifications.AndroidAudioContentType.SONIFICATION,
      },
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

export interface ExactAlarmStatus {
  granted: boolean;
  supported: boolean;
  nativeModuleAvailable: boolean;
}

export interface BatteryOptimizationStatus {
  unrestricted: boolean;
  supported: boolean;
  nativeModuleAvailable: boolean;
}

/**
 * Checks whether Android has exempted the app from battery optimizations ("Unrestricted").
 */
export async function getBatteryOptimizationStatusAsync(): Promise<BatteryOptimizationStatus> {
  if (Platform.OS !== 'android') {
    return { unrestricted: true, supported: false, nativeModuleAvailable: false };
  }

  const sdkInt =
    typeof Platform.Version === 'number'
      ? Platform.Version
      : parseInt(String(Platform.Version), 10) || 0;

  if (sdkInt < 23) {
    return { unrestricted: true, supported: false, nativeModuleAvailable: true };
  }

  if (!GoalExactAlarm?.isIgnoringBatteryOptimizations) {
    return { unrestricted: false, supported: true, nativeModuleAvailable: false };
  }

  try {
    const unrestricted = await GoalExactAlarm.isIgnoringBatteryOptimizations();
    return {
      unrestricted: Boolean(unrestricted),
      supported: true,
      nativeModuleAvailable: true,
    };
  } catch {
    return { unrestricted: false, supported: true, nativeModuleAvailable: true };
  }
}

/**
 * Opens Android App Info / Battery settings so the user can choose "Unrestricted".
 */
export async function openBatteryOptimizationSettingsAsync(): Promise<boolean> {
  if (Platform.OS !== 'android') return false;
  try {
    if (GoalExactAlarm?.openBatteryOptimizationSettings) {
      return await GoalExactAlarm.openBatteryOptimizationSettings();
    }
    await Linking.openSettings();
    return true;
  } catch {
    return false;
  }
}

/**
 * Checks whether Android 12+ exact alarms (`SCHEDULE_EXACT_ALARM`) are allowed.
 */
export async function getExactAlarmPermissionStatusAsync(): Promise<ExactAlarmStatus> {
  if (Platform.OS !== 'android') {
    return { granted: true, supported: false, nativeModuleAvailable: false };
  }

  const sdkInt =
    typeof Platform.Version === 'number'
      ? Platform.Version
      : parseInt(String(Platform.Version), 10) || 0;

  if (sdkInt < 31) {
    return { granted: true, supported: false, nativeModuleAvailable: true };
  }

  if (!GoalExactAlarm?.canScheduleExactAlarms) {
    return { granted: true, supported: true, nativeModuleAvailable: false };
  }

  try {
    const allowed = await GoalExactAlarm.canScheduleExactAlarms();
    return {
      granted: Boolean(allowed),
      supported: true,
      nativeModuleAvailable: true,
    };
  } catch {
    return { granted: false, supported: true, nativeModuleAvailable: true };
  }
}

/**
 * Opens the Android "Alarms & reminders" permission screen for this app.
 */
export async function openExactAlarmSettingsAsync(): Promise<boolean> {
  if (Platform.OS !== 'android') return false;
  try {
    if (GoalExactAlarm?.openExactAlarmSettings) {
      return await GoalExactAlarm.openExactAlarmSettings();
    }
    await Linking.openSettings();
    return true;
  } catch {
    return false;
  }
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
 * Collects every OS notification ID stored across a goal's reminders (plus legacy single reminder).
 */
export function collectAllGoalNotificationIds(
  goal: Pick<Goal, 'reminders' | 'reminder'>,
): string[] {
  const ids = new Set<string>();
  if (Array.isArray(goal.reminders)) {
    for (const rem of goal.reminders) {
      for (const id of rem.notificationIds ?? []) {
        if (id) ids.add(id);
      }
    }
  }
  for (const id of goal.reminder?.notificationIds ?? []) {
    if (id) ids.add(id);
  }
  return Array.from(ids);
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
  reminders: GoalReminder[];
  notificationIds: string[];
  permissionDenied?: boolean;
  unsupportedWeb?: boolean;
  skippedPastDate?: boolean;
}

function buildLeadTimePrefix(offsetDays?: number): string {
  const safe = Math.max(0, Math.floor(offsetDays ?? 0));
  if (safe === 0) return '';
  if (safe === 1) return 'Tomorrow: ';
  if (safe % 7 === 0) {
    const weeks = safe / 7;
    return weeks === 1 ? 'In 1 week: ' : `In ${weeks} weeks: `;
  }
  return `In ${safe} days: `;
}

function buildNotificationContent(
  goal: Goal,
  reminder: GoalReminder,
  categoryLabel: string,
): Notifications.NotificationContentInput {
  const customNote = reminder.note?.trim();
  const priorityLabel = goal.priority.toUpperCase();
  const prefix = goal.priority === 'high' ? '🔥' : goal.isRecurring ? '🔄' : '⏰';
  const offsetDays = reminder.matchRepeatSchedule
    ? Math.max(0, Math.floor(reminder.offsetDays ?? 0))
    : 0;
  const leadPrefix = buildLeadTimePrefix(offsetDays);

  let body: string;
  if (customNote) {
    body = offsetDays > 0 ? `${formatOffsetLabel(offsetDays)} — ${customNote}` : customNote;
  } else if (goal.isRecurring) {
    const baseText = goal.description
      ? `${goal.description.slice(0, 100)} — Keep your streak alive!`
      : 'Keep your streak alive! Tap to log today’s progress.';
    body = leadPrefix ? `${leadPrefix}${baseText}` : baseText;
  } else {
    const baseText = goal.description
      ? goal.description.slice(0, 130)
      : 'Time to make progress on this goal. Tap to view details.';
    body = leadPrefix ? `${leadPrefix}${baseText}` : baseText;
  }

  return {
    title: `${prefix} ${goal.title}`,
    subtitle: `${categoryLabel} • ${priorityLabel} Priority`,
    body,
    sound: true,
    data: {
      goalId: goal.id,
      reminderId: reminder.id,
      type: 'goal-reminder',
    },
    ...(Platform.OS === 'android'
      ? {
          color: '#06b6d4',
          priority: Notifications.AndroidNotificationPriority.HIGH,
        }
      : {
          interruptionLevel:
            goal.priority === 'high' ? 'timeSensitive' : 'active',
        }),
  };
}

function isRollingHorizonReminder(
  reminder: GoalReminder,
  isRecurring: boolean,
  repeatStats: ReturnType<typeof computeGoalRepeatStats>,
  todayKey: string,
): boolean {
  if (!reminder.enabled) return false;
  if (isRecurring && reminder.matchRepeatSchedule && repeatStats) {
    const cfg = repeatStats.config;
    const offsetDays = Math.max(0, Math.floor(reminder.offsetDays ?? 0));
    const canUseNativeInfiniteTrigger =
      offsetDays === 0 &&
      cfg.interval === 1 &&
      cfg.endType === 'never' &&
      cfg.startDateKey <= todayKey &&
      (cfg.unit === 'day' ||
        cfg.unit === 'week' ||
        (cfg.unit === 'month' &&
          cfg.monthlyBy !== 'nth_weekday' &&
          (cfg.monthDay ?? 1) >= 1 &&
          (cfg.monthDay ?? 1) <= 28));
    return !canUseNativeInfiniteTrigger;
  }
  return reminder.frequency === 'monthly' && (reminder.monthDay ?? 1) >= 29;
}

async function scheduleSingleReminderAsync(
  goal: Goal,
  reminder: GoalReminder,
  categoryLabel: string,
  repeatStats: ReturnType<typeof computeGoalRepeatStats>,
  horizonLimit: number,
  now: Date,
): Promise<{ notificationIds: string[]; skippedPastDate?: boolean }> {
  const todayKey = toLocalDateKey(now);
  const content = buildNotificationContent(goal, reminder, categoryLabel);
  const channelId =
    Platform.OS === 'android' ? GOAL_REMINDER_CHANNEL_ID : undefined;
  const androidDelivery =
    Platform.OS === 'android' ? { delivery: 'alarmClock' as const } : {};
  const scheduledIds: string[] = [];

  try {
    // Repeat schedule-synced reminders (with optional offsetDays)
    if (goal.isRecurring && reminder.matchRepeatSchedule && repeatStats) {
      const cfg = repeatStats.config;
      const offsetDays = Math.max(0, Math.floor(reminder.offsetDays ?? 0));
      const canUseNativeInfiniteTrigger =
        offsetDays === 0 &&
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
              ...androidDelivery,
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
                ...androidDelivery,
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
              ...androidDelivery,
            },
          });
          scheduledIds.push(id);
          return { notificationIds: scheduledIds };
        }
      }

      // Rolling horizon DATE triggers for offsets, custom intervals, nth-weekday, yearly, or end bounds
      const upcomingDates = getUpcomingRepeatReminderDates(
        reminder,
        cfg,
        horizonLimit,
        now,
      );
      for (const targetDate of upcomingDates) {
        const id = await Notifications.scheduleNotificationAsync({
          content,
          trigger: {
            type: Notifications.SchedulableTriggerInputTypes.DATE,
            date: targetDate,
            ...(channelId ? { channelId } : {}),
            ...androidDelivery,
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

      if (!targetDate || targetDate.getTime() <= now.getTime()) {
        return { notificationIds: [], skippedPastDate: true };
      }

      const id = await Notifications.scheduleNotificationAsync({
        content,
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.DATE,
          date: targetDate,
          ...(channelId ? { channelId } : {}),
          ...androidDelivery,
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
          ...androidDelivery,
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
            ...androidDelivery,
          },
        });
        scheduledIds.push(id);
      }
    } else if (reminder.frequency === 'monthly') {
      const targetDay = Math.max(1, Math.min(31, Math.floor(reminder.monthDay ?? 1)));
      if (targetDay <= 28) {
        const id = await Notifications.scheduleNotificationAsync({
          content,
          trigger: {
            type: Notifications.SchedulableTriggerInputTypes.MONTHLY,
            day: targetDay,
            hour: reminder.hour,
            minute: reminder.minute,
            ...(channelId ? { channelId } : {}),
            ...androidDelivery,
          },
        });
        scheduledIds.push(id);
      } else {
        // Schedule concrete DATE triggers for 29th–31st so shorter months (e.g. Feb 28/29, Apr 30) auto-fallback cleanly
        const fallbackCount = Math.min(horizonLimit, MONTHLY_FALLBACK_HORIZON);
        const upcomingDates = getUpcomingMonthlyTriggerDates(
          targetDay,
          reminder.hour,
          reminder.minute,
          fallbackCount,
          now,
        );
        for (const targetDate of upcomingDates) {
          const id = await Notifications.scheduleNotificationAsync({
            content,
            trigger: {
              type: Notifications.SchedulableTriggerInputTypes.DATE,
              date: targetDate,
              ...(channelId ? { channelId } : {}),
              ...androidDelivery,
            },
          });
          scheduledIds.push(id);
        }
      }
    }
  } catch (error) {
    await cancelGoalNotificationsAsync(scheduledIds);
    throw error;
  }

  return { notificationIds: scheduledIds };
}

/**
 * Schedules OS local notifications for all enabled reminders on a goal.
 * Automatically skips scheduling for completed one-time goals or ended Repeat goals.
 */
export async function scheduleGoalNotificationsAsync(
  goal: Goal,
  categoryLabel: string,
  options?: {
    perReminderHorizon?: number;
    skipPermissionPrompt?: boolean;
  },
): Promise<ScheduleGoalResult> {
  const normalizedReminders = normalizeGoalReminders(goal);
  if (normalizedReminders.length === 0) {
    return { reminders: [], notificationIds: [] };
  }

  // Do not schedule reminders for already-completed one-time goals
  if (!goal.isRecurring && goal.completed) {
    return {
      reminders: normalizedReminders.map((r) => ({ ...r, notificationIds: [] })),
      notificationIds: [],
    };
  }

  const now = new Date();
  const todayKey = toLocalDateKey(now);
  const repeatStats = goal.isRecurring
    ? computeGoalRepeatStats(goal, todayKey)
    : null;

  // Do not schedule reminders for ended Repeat goals
  if (repeatStats?.hasEnded) {
    return {
      reminders: normalizedReminders.map((r) => ({ ...r, notificationIds: [] })),
      notificationIds: [],
    };
  }

  if (Platform.OS === 'web') {
    return {
      reminders: normalizedReminders.map((r) => ({ ...r, notificationIds: [] })),
      notificationIds: [],
      unsupportedWeb: true,
    };
  }

  const permission = options?.skipPermissionPrompt
    ? await getNotificationPermissionStatusAsync()
    : await ensureNotificationPermissionsAsync();
  if (!permission.granted) {
    return {
      reminders: normalizedReminders.map((r) => ({ ...r, notificationIds: [] })),
      notificationIds: [],
      permissionDenied: true,
    };
  }

  const defaultHorizon =
    Platform.OS === 'ios' ? 8 : DEFAULT_ANDROID_HORIZON;
  const horizonLimit = Math.max(2, options?.perReminderHorizon ?? defaultHorizon);

  const updatedReminders: GoalReminder[] = [];
  const allScheduledIds: string[] = [];
  let anySkippedPast = false;

  try {
    for (const rem of normalizedReminders) {
      const res = await scheduleSingleReminderAsync(
        goal,
        rem,
        categoryLabel,
        repeatStats,
        horizonLimit,
        now,
      );
      if (res.skippedPastDate) anySkippedPast = true;
      allScheduledIds.push(...res.notificationIds);
      updatedReminders.push({
        ...rem,
        notificationIds: res.notificationIds,
      });
    }
  } catch (error) {
    await cancelGoalNotificationsAsync(allScheduledIds);
    throw error;
  }

  return {
    reminders: updatedReminders,
    notificationIds: allScheduledIds,
    ...(anySkippedPast && allScheduledIds.length === 0 ? { skippedPastDate: true } : {}),
  };
}

/**
 * Reconciles OS scheduled notifications against all persisted goals:
 * - Tops up rolling horizon schedules (Repeat-matched offsets & Monthly 29th–31st fallbacks)
 * - Reschedules missing OS triggers (e.g., after exact alarm permission is newly granted)
 * - Cleans up orphaned goal-reminder notifications in the OS queue
 */
export async function reconcileAllGoalRemindersAsync(params: {
  goals: Goal[];
  getCategoryLabel: (categoryId: string) => string;
  forceRescheduleAll?: boolean;
}): Promise<{ updatedGoals: Goal[]; changed: boolean }> {
  if (Platform.OS === 'web') {
    return { updatedGoals: params.goals, changed: false };
  }

  const permission = await getNotificationPermissionStatusAsync();
  if (!permission.granted) {
    return { updatedGoals: params.goals, changed: false };
  }

  await setupNotificationChannelAsync();

  let scheduledRequests: Notifications.NotificationRequest[] = [];
  try {
    scheduledRequests = await Notifications.getAllScheduledNotificationsAsync();
  } catch {
    return { updatedGoals: params.goals, changed: false };
  }

  const scheduledRequestsById = new Map(
    scheduledRequests.map((req) => [req.identifier, req]),
  );
  const scheduledIdsSet = new Set(scheduledRequestsById.keys());
  const now = new Date();
  const todayKey = toLocalDateKey(now);

  // Count total rolling reminders to respect iOS's 64-notification ceiling
  let totalRollingReminders = 0;
  for (const goal of params.goals) {
    const reminders = normalizeGoalReminders(goal);
    if (reminders.length === 0) continue;
    if (!goal.isRecurring && goal.completed) continue;
    const stats = goal.isRecurring ? computeGoalRepeatStats(goal, todayKey) : null;
    if (stats?.hasEnded) continue;
    for (const rem of reminders) {
      if (isRollingHorizonReminder(rem, goal.isRecurring, stats, todayKey)) {
        totalRollingReminders += 1;
      }
    }
  }

  const perReminderHorizon =
    Platform.OS === 'ios'
      ? Math.max(2, Math.min(16, Math.floor(IOS_SAFE_TOTAL_NOTIFICATIONS / Math.max(1, totalRollingReminders))))
      : DEFAULT_ANDROID_HORIZON;

  let changed = false;
  const activeGoalIds = new Set<string>();
  const validScheduledIds = new Set<string>();
  const updatedGoals: Goal[] = [];

  for (const goal of params.goals) {
    const reminders = normalizeGoalReminders(goal);
    const hasStoredLegacy = Boolean(goal.reminder);

    if (reminders.length === 0) {
      const legacyIds = collectAllGoalNotificationIds(goal);
      if (legacyIds.length > 0) {
        await cancelGoalNotificationsAsync(legacyIds);
        changed = true;
      }
      if (hasStoredLegacy || (goal.reminders && goal.reminders.length > 0)) {
        const { reminder: _legacy, ...rest } = goal;
        updatedGoals.push({ ...rest, reminders: [] });
        changed = true;
      } else {
        updatedGoals.push(goal);
      }
      continue;
    }

    const repeatStats = goal.isRecurring
      ? computeGoalRepeatStats(goal, todayKey)
      : null;
    const shouldBePaused =
      (!goal.isRecurring && goal.completed) || Boolean(repeatStats?.hasEnded);

    if (shouldBePaused) {
      const allIds = collectAllGoalNotificationIds(goal);
      if (allIds.length > 0) {
        await cancelGoalNotificationsAsync(allIds);
        changed = true;
      }
      const clearedReminders = reminders.map((r) => ({ ...r, notificationIds: [] }));
      const { reminder: _legacy, ...rest } = goal;
      updatedGoals.push({ ...rest, reminders: clearedReminders });
      continue;
    }

    activeGoalIds.add(goal.id);

    // Determine whether this goal needs rescheduling
    let needsReschedule = Boolean(params.forceRescheduleAll || hasStoredLegacy);

    if (!needsReschedule) {
      for (const rem of reminders) {
        const storedIds = rem.notificationIds ?? [];
        const hasOutdatedChannel =
          Platform.OS === 'android' &&
          storedIds.some((id) => {
            const trigger = scheduledRequestsById.get(id)?.trigger;
            return (
              trigger &&
              typeof trigger === 'object' &&
              'channelId' in trigger &&
              trigger.channelId !== GOAL_REMINDER_CHANNEL_ID
            );
          });
        if (hasOutdatedChannel) {
          needsReschedule = true;
          break;
        }
        const liveCount = storedIds.filter((id) => scheduledIdsSet.has(id)).length;
        const isRolling = isRollingHorizonReminder(
          rem,
          goal.isRecurring,
          repeatStats,
          todayKey,
        );

        if (isRolling) {
          const targetHorizon =
            rem.frequency === 'monthly' && !rem.matchRepeatSchedule
              ? Math.min(perReminderHorizon, MONTHLY_FALLBACK_HORIZON)
              : perReminderHorizon;
          const expectedAvailable =
            rem.matchRepeatSchedule && repeatStats
              ? getUpcomingRepeatReminderDates(
                  rem,
                  repeatStats.config,
                  targetHorizon,
                  now,
                ).length
              : getUpcomingMonthlyTriggerDates(
                  rem.monthDay ?? 1,
                  rem.hour,
                  rem.minute,
                  targetHorizon,
                  now,
                ).length;
          const minRequired =
            expectedAvailable === 0
              ? 0
              : Math.min(expectedAvailable, Math.max(1, Math.floor(targetHorizon / 2)));
          if (liveCount < minRequired) {
            needsReschedule = true;
            break;
          }
        } else if (rem.frequency === 'once') {
          const target = rem.dateKey
            ? buildLocalDateTime(rem.dateKey, rem.hour, rem.minute)
            : null;
          if (target && target.getTime() > now.getTime() && liveCount === 0) {
            needsReschedule = true;
            break;
          }
        } else {
          const expectedCount = rem.matchRepeatSchedule
            ? repeatStats?.config.unit === 'week'
              ? Math.max(1, new Set((repeatStats.config.weekdays ?? []).filter((d) => d >= 1 && d <= 7)).size)
              : 1
            : rem.frequency === 'weekly'
              ? Math.max(1, new Set((rem.weekdays ?? []).filter((d) => d >= 1 && d <= 7)).size)
              : 1;
          if (liveCount < expectedCount) {
            needsReschedule = true;
            break;
          }
        }
      }
    }

    if (needsReschedule) {
      await cancelGoalNotificationsAsync(collectAllGoalNotificationIds(goal));
      const res = await scheduleGoalNotificationsAsync(
        { ...goal, reminders },
        params.getCategoryLabel(goal.category),
        { perReminderHorizon, skipPermissionPrompt: true },
      );
      for (const id of res.notificationIds) validScheduledIds.add(id);
      const { reminder: _legacy, ...rest } = goal;
      updatedGoals.push({ ...rest, reminders: res.reminders });
      changed = true;
    } else {
      for (const rem of reminders) {
        for (const id of rem.notificationIds ?? []) {
          validScheduledIds.add(id);
        }
      }
      updatedGoals.push(goal);
    }
  }

  // Cancel any orphaned goal-reminder OS notifications no longer tracked by any active goal
  const orphanIds: string[] = [];
  for (const req of scheduledRequests) {
    const data = req.content?.data as Record<string, unknown> | undefined;
    if (data?.type === 'goal-reminder') {
      const goalId = typeof data.goalId === 'string' ? data.goalId : '';
      if (!activeGoalIds.has(goalId) || !validScheduledIds.has(req.identifier)) {
        orphanIds.push(req.identifier);
      }
    }
  }
  if (orphanIds.length > 0) {
    await cancelGoalNotificationsAsync(orphanIds);
  }

  return { updatedGoals, changed };
}
