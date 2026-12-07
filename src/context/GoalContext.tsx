import React, { createContext, useCallback, useContext, useState, useEffect, useRef } from 'react';
import { AppState, Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Notifications from 'expo-notifications';
import {
  collectCompletedDateKeys,
  computeLongestStreakFromDateKeys,
  dateKeyToLocalDate,
  parseDateKeyParts,
  parseValidDate,
  toLocalDateKey,
} from '../utils/dateUtils';
import {
  CategoryIconType,
  isEmojiIcon,
  normalizeHexColor,
} from '../utils/categoryAppearance';
import { GoalReminder } from '../types/reminder';
import { RepeatConfig } from '../types/repeat';
import { normalizeGoalReminders } from '../utils/reminderFormatting';
import {
  computeGoalRepeatStats,
  createDefaultRepeatConfig,
  DEFAULT_WEEKEND_DAYS,
  normalizeRepeatConfig,
  normalizeWeekendDays,
} from '../utils/repeatSchedule';
import type { GoalBackupPayload } from '../utils/dataBackup';
import { createDefaultGoals } from '../data/defaultGoals';
import {
  SyncCategoryRecord,
  SyncDataPayload,
  SyncGoalRecord,
  SyncTombstones,
} from '../types/sync';
import { getClockAdjustedNow } from '../utils/googleDriveSync';
import {
  cancelGoalNotificationsAsync,
  collectAllGoalNotificationIds,
  ensureNotificationPermissionsAsync,
  getExactAlarmPermissionStatusAsync,
  getNotificationPermissionStatusAsync,
  reconcileAllGoalRemindersAsync,
  scheduleGoalNotificationsAsync,
  ScheduleGoalResult,
  setupNotificationChannelAsync,
} from '../utils/reminderNotifications';

export interface Category {
  id: string;
  label: string;
  icon: string; // Ionicons name or emoji character
  iconType?: CategoryIconType;
  color: string; // Hex color code
  isCustom?: boolean;
  updatedAt?: string;
}

export interface Goal {
  id: string;
  title: string;
  description: string;
  completed: boolean; // For standard: toggled. For repeat: dynamically calculated as "completed today"
  priority: 'low' | 'medium' | 'high';
  category: string; // ID of the Category
  createdAt: string;
  updatedAt?: string;
  isRecurring: boolean; // Kept for storage & backup backwards compatibility (labeled "Repeat" in UI)
  hasRecurringHistory?: boolean;
  repeatConfig?: RepeatConfig;
  skippedDates?: string[]; // YYYY-MM-DD local date keys for skipped repeat occurrences
  completedDates: string[]; // ISO timestamps of completions
  reminders?: GoalReminder[];
  reminder?: GoalReminder; // Legacy single reminder field (auto-migrated on load)
  completionAddedAt?: Record<string, string>;
  completionTombstones?: Record<string, string>;
  skipAddedAt?: Record<string, string>;
  skipTombstones?: Record<string, string>;
}

export interface GoalMutationResult {
  goal: Goal;
  notificationStatus?: ScheduleGoalResult;
}

export type ImportDataMode = 'merge' | 'replace';

export interface ImportDataResult {
  goalsAdded: number;
  goalsSkipped: number;
  categoriesAdded: number;
  totalGoals: number;
  remindersScheduled: number;
  permissionDenied?: boolean;
}

interface GoalContextType {
  goals: Goal[];
  categories: Category[];
  weekendDays: number[];
  currentDateKey: string;
  currentStreak: number;
  longestStreak: number;
  loading: boolean;
  setWeekendDays: (days: number[]) => Promise<void>;
  addGoal: (
    title: string,
    description: string,
    priority: Goal['priority'],
    categoryId: string,
    isRecurring: boolean,
    reminders?: GoalReminder[],
    repeatConfig?: RepeatConfig,
  ) => Promise<GoalMutationResult>;
  editGoal: (
    id: string,
    title: string,
    description: string,
    priority: Goal['priority'],
    categoryId: string,
    isRecurring: boolean,
    reminders?: GoalReminder[],
    repeatConfig?: RepeatConfig,
  ) => Promise<GoalMutationResult | undefined>;
  deleteGoal: (id: string) => Promise<void>;
  toggleComplete: (id: string) => Promise<void>;
  setGoalCompletionForDate: (
    id: string,
    dateKey: string,
    completed: boolean,
  ) => Promise<void>;
  toggleGoalSkipDate: (id: string, dateKey: string) => Promise<void>;
  deleteRecurringCompletion: (id: string, completionIndex: number) => Promise<void>;
  addCategory: (
    label: string,
    icon: string,
    color: string,
    iconType?: CategoryIconType
  ) => Promise<Category>;
  editCategory: (
    id: string,
    label: string,
    icon: string,
    color: string,
    iconType?: CategoryIconType
  ) => Promise<Category | undefined>;
  deleteCategory: (id: string) => Promise<void>;
  importBackupData: (
    payload: GoalBackupPayload,
    mode: ImportDataMode,
  ) => Promise<ImportDataResult>;
  syncGoalReminders: (forceRescheduleAll?: boolean) => Promise<void>;
  localMutationVersion: number;
  hasUserModifiedLocalData: boolean;
  getSyncDataPayload: () => SyncDataPayload;
  applySyncedPayload: (
    payload: SyncDataPayload,
    options?: { markAsUserModified?: boolean },
  ) => Promise<void>;
  clearAllLocalDataForSignOut: () => Promise<void>;
}

const GoalContext = createContext<GoalContextType | undefined>(undefined);

const GOALS_STORAGE_KEY = '@goals_app_data_v2'; // Version 2 database key
const CATEGORIES_STORAGE_KEY = '@categories_app_data';
const STREAK_STORAGE_KEY = '@longest_streak_val_v2';
const DEFAULT_GOALS_SEEDED_KEY = '@default_goals_seeded_v1';
const INSTALL_DATE_KEY = '@app_install_date_v1';
const WEEKEND_DAYS_STORAGE_KEY = '@weekend_days_v1';
const SYNC_TOMBSTONES_KEY = '@sync_tombstones_v1';
const WEEKEND_UPDATED_AT_KEY = '@weekend_days_updated_at_v1';
const USER_MODIFIED_LOCAL_DATA_KEY = '@user_modified_local_data_v1';

// Get local date string YYYY-MM-DD safely
const getLocalDateString = (isoString?: string): string | null => {
  if (!isoString) return toLocalDateKey(new Date());
  const parsed = parseValidDate(isoString);
  return parsed ? toLocalDateKey(parsed) : null;
};

const safeParseArray = <T,>(raw: string | null): T[] | null => {
  if (raw === null) return null;
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as T[]) : null;
  } catch {
    return null;
  }
};

const createUniqueId = (prefix = ''): string =>
  `${prefix}${Date.now().toString(36)}_${Math.random().toString(36).substring(2, 7)}`;

const refreshRecurringGoalsForDate = (list: Goal[], dateKey: string): Goal[] =>
  list.map((goal) => {
    if (!goal.isRecurring) return goal;
    const doneOnDate = Boolean(
      goal.completedDates?.some((d) => getLocalDateString(d) === dateKey),
    );
    return goal.completed === doneOnDate ? goal : { ...goal, completed: doneOnDate };
  });

const DEFAULT_CATEGORIES: Category[] = [
  { id: 'personal', label: 'Personal', icon: 'person-outline', color: '#a855f7' },
  { id: 'work', label: 'Work', icon: 'briefcase-outline', color: '#3b82f6' },
  { id: 'health', label: 'Health', icon: 'heart-outline', color: '#10b981' },
  { id: 'finance', label: 'Finance', icon: 'cash-outline', color: '#eab308' },
];

export const GoalProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [goals, setGoals] = useState<Goal[]>([]);
  const [categories, setCategories] = useState<Category[]>(DEFAULT_CATEGORIES);
  const [weekendDays, setWeekendDaysState] = useState<number[]>(DEFAULT_WEEKEND_DAYS);
  const [currentDateKey, setCurrentDateKey] = useState<string>(() =>
    toLocalDateKey(new Date()),
  );
  const [currentStreak, setCurrentStreak] = useState<number>(0);
  const [longestStreak, setLongestStreak] = useState<number>(0);
  const [loading, setLoading] = useState<boolean>(true);
  const [localMutationVersion, setLocalMutationVersion] = useState<number>(0);
  const [hasUserModifiedLocalData, setHasUserModifiedLocalData] = useState<boolean>(false);
  const longestStreakRef = useRef<number>(0);
  const lastSyncedDateRef = useRef<string>(toLocalDateKey(new Date()));
  const lastReconcileAtRef = useRef<number>(0);
  const notificationGrantedRef = useRef<boolean | null>(null);
  const exactAlarmGrantedRef = useRef<boolean | null>(null);
  const inFlightToggleIdsRef = useRef<Set<string>>(new Set());
  const goalsRef = useRef<Goal[]>([]);
  const categoriesRef = useRef<Category[]>(DEFAULT_CATEGORIES);
  const weekendDaysRef = useRef<number[]>(DEFAULT_WEEKEND_DAYS);
  const weekendDaysUpdatedAtRef = useRef<string>(new Date(0).toISOString());
  const tombstonesRef = useRef<SyncTombstones>({ goals: {}, categories: {} });
  const hasUserModifiedRef = useRef<boolean>(false);

  useEffect(() => {
    goalsRef.current = goals;
  }, [goals]);

  useEffect(() => {
    categoriesRef.current = categories;
  }, [categories]);

  const markUserMutation = async () => {
    if (!hasUserModifiedRef.current) {
      hasUserModifiedRef.current = true;
      setHasUserModifiedLocalData(true);
      await AsyncStorage.setItem(USER_MODIFIED_LOCAL_DATA_KEY, 'true').catch(() => {});
    }
    setLocalMutationVersion((v) => v + 1);
  };

  const persistTombstones = async (next: SyncTombstones) => {
    tombstonesRef.current = next;
    await AsyncStorage.setItem(SYNC_TOMBSTONES_KEY, JSON.stringify(next));
  };

  const getCategoryLabel = (categoryId: string) =>
    categoriesRef.current.find(c => c.id === categoryId)?.label ?? 'Personal';

  const runReminderReconciliation = async (
    candidateGoals: Goal[],
    forceRescheduleAll = false,
  ) => {
    try {
      const { updatedGoals, changed } = await reconcileAllGoalRemindersAsync({
        goals: candidateGoals,
        getCategoryLabel,
        forceRescheduleAll,
      });
      if (changed) {
        goalsRef.current = updatedGoals;
        setGoals(updatedGoals);
        await AsyncStorage.setItem(GOALS_STORAGE_KEY, JSON.stringify(updatedGoals));
      }
      lastReconcileAtRef.current = Date.now();
    } catch (error) {
      console.warn('Reminder reconciliation skipped:', error);
    }
  };

  // Load database items on mount
  useEffect(() => {
    const loadData = async () => {
      try {
        setupNotificationChannelAsync().catch(() => {});
        const [
          storedGoals,
          storedCategories,
          storedLongest,
          hasSeededDefaults,
          storedInstallDate,
          storedWeekendDays,
          storedTombstones,
          storedWeekendUpdatedAt,
          storedUserModified,
        ] = await Promise.all([
          AsyncStorage.getItem(GOALS_STORAGE_KEY),
          AsyncStorage.getItem(CATEGORIES_STORAGE_KEY),
          AsyncStorage.getItem(STREAK_STORAGE_KEY),
          AsyncStorage.getItem(DEFAULT_GOALS_SEEDED_KEY),
          AsyncStorage.getItem(INSTALL_DATE_KEY),
          AsyncStorage.getItem(WEEKEND_DAYS_STORAGE_KEY),
          AsyncStorage.getItem(SYNC_TOMBSTONES_KEY),
          AsyncStorage.getItem(WEEKEND_UPDATED_AT_KEY),
          AsyncStorage.getItem(USER_MODIFIED_LOCAL_DATA_KEY),
        ]);

        if (storedTombstones) {
          try {
            const parsedTombs = JSON.parse(storedTombstones) as Partial<SyncTombstones>;
            tombstonesRef.current = {
              goals: parsedTombs?.goals ?? {},
              categories: parsedTombs?.categories ?? {},
            };
          } catch {
            tombstonesRef.current = { goals: {}, categories: {} };
          }
        }

        if (storedWeekendUpdatedAt && parseValidDate(storedWeekendUpdatedAt)) {
          weekendDaysUpdatedAtRef.current = storedWeekendUpdatedAt;
        }

        const parsedWeekendDays = safeParseArray<number>(storedWeekendDays);
        if (parsedWeekendDays !== null) {
          const normalizedW = normalizeWeekendDays(parsedWeekendDays);
          weekendDaysRef.current = normalizedW;
          setWeekendDaysState(normalizedW);
        }

        const parsedCategories = safeParseArray<Category>(storedCategories);
        if (parsedCategories && parsedCategories.length > 0) {
          setCategories(parsedCategories);
          categoriesRef.current = parsedCategories;
        }

        let loadedGoals: Goal[] = [];
        const todayStr = toLocalDateKey(new Date());
        lastSyncedDateRef.current = todayStr;
        setCurrentDateKey(todayStr);
        const parsedGoals = safeParseArray<Goal>(storedGoals);

        if (parsedGoals !== null) {
          // For recurring goals, dynamically evaluate if completed today & migrate legacy single reminders
          let migrated = false;
          const normalizedGoals = parsedGoals.map((g) => {
            const hasLegacyReminder = Boolean(g.reminder);
            const normalizedReminders = normalizeGoalReminders(g);
            if (hasLegacyReminder) {
              migrated = true;
            }
            const { reminder: _legacy, ...rest } = g;
            return {
              ...rest,
              updatedAt: g.updatedAt || g.createdAt || new Date().toISOString(),
              ...(normalizedReminders.length > 0 ? { reminders: normalizedReminders } : {}),
            };
          });
          loadedGoals = refreshRecurringGoalsForDate(normalizedGoals, todayStr);
          goalsRef.current = loadedGoals;
          setGoals(loadedGoals);

          // Upgrade guard: existing users upgrading from pre-sync versions with real goals/completions count as user-modified
          const inferredModified =
            storedUserModified === 'true' ||
            loadedGoals.some(
              (g) =>
                !g.id.startsWith('starter_') ||
                g.completed ||
                (g.completedDates?.length ?? 0) > 0,
            ) ||
            Boolean(parsedCategories?.some((c) => c.isCustom));
          hasUserModifiedRef.current = inferredModified;
          setHasUserModifiedLocalData(inferredModified);

          const writes: [string, string][] = [];
          if (migrated) {
            writes.push([GOALS_STORAGE_KEY, JSON.stringify(loadedGoals)]);
          }
          if (hasSeededDefaults !== 'true') {
            writes.push([DEFAULT_GOALS_SEEDED_KEY, 'true']);
          }
          if (inferredModified && storedUserModified !== 'true') {
            writes.push([USER_MODIFIED_LOCAL_DATA_KEY, 'true']);
          }
          if (writes.length > 0) {
            await AsyncStorage.multiSet(writes);
          }
        } else if (storedGoals === null && hasSeededDefaults !== 'true') {
          // First-time install: seed starter one-time & recurring goals dated to install day
          const installDate = storedInstallDate ? new Date(storedInstallDate) : new Date();
          const validInstallDate = Number.isNaN(installDate.getTime())
            ? new Date()
            : installDate;
          loadedGoals = createDefaultGoals(validInstallDate).map((g) => ({
            ...g,
            updatedAt: g.createdAt,
          }));
          goalsRef.current = loadedGoals;
          setGoals(loadedGoals);
          hasUserModifiedRef.current = false;
          setHasUserModifiedLocalData(false);

          await AsyncStorage.multiSet([
            [GOALS_STORAGE_KEY, JSON.stringify(loadedGoals)],
            [DEFAULT_GOALS_SEEDED_KEY, 'true'],
            [INSTALL_DATE_KEY, validInstallDate.toISOString()],
          ]);
        }

        const parsedLongest = storedLongest ? parseInt(storedLongest, 10) : 0;
        const safeLongest = Number.isFinite(parsedLongest) ? parsedLongest : 0;
        if (safeLongest > 0) {
          longestStreakRef.current = safeLongest;
          setLongestStreak(safeLongest);
        }

        calculateStreak(loadedGoals, safeLongest);

        const [notifStatus, exactStatus] = await Promise.all([
          getNotificationPermissionStatusAsync(),
          getExactAlarmPermissionStatusAsync(),
        ]);
        notificationGrantedRef.current = notifStatus.granted;
        exactAlarmGrantedRef.current = exactStatus.granted;
        runReminderReconciliation(loadedGoals).catch(() => {});
      } catch (error) {
        console.error('Failed to load data:', error);
      } finally {
        setLoading(false);
      }
    };

    loadData();
  }, []);

  // Refresh recurring goal daily status, streaks & rolling reminders on app foreground
  useEffect(() => {
    const subscription = AppState.addEventListener('change', async (nextState) => {
      if (nextState !== 'active') return;
      const todayStr = toLocalDateKey(new Date());
      let activeGoals = goalsRef.current;

      if (todayStr !== lastSyncedDateRef.current) {
        lastSyncedDateRef.current = todayStr;
        setCurrentDateKey(todayStr);
        const refreshedGoals = refreshRecurringGoalsForDate(goalsRef.current, todayStr);
        goalsRef.current = refreshedGoals;
        setGoals(refreshedGoals);
        calculateStreak(refreshedGoals, longestStreakRef.current);
        activeGoals = refreshedGoals;
      }

      const [notifStatus, exactStatus] = await Promise.all([
        getNotificationPermissionStatusAsync(),
        getExactAlarmPermissionStatusAsync(),
      ]);
      const newlyGrantedNotif =
        notificationGrantedRef.current === false && notifStatus.granted === true;
      const newlyGrantedExact =
        exactAlarmGrantedRef.current === false && exactStatus.granted === true;
      notificationGrantedRef.current = notifStatus.granted;
      exactAlarmGrantedRef.current = exactStatus.granted;

      const elapsed = Date.now() - lastReconcileAtRef.current;
      if (newlyGrantedNotif || newlyGrantedExact || elapsed > 30_000) {
        runReminderReconciliation(activeGoals, newlyGrantedExact).catch(() => {});
      }
    });

    return () => subscription.remove();
  }, []);

  // Keep currentDateKey & recurring status synced if the app stays open across midnight
  useEffect(() => {
    let timerId: ReturnType<typeof setTimeout> | null = null;
    const scheduleNextMidnightSync = () => {
      const now = new Date();
      const nextMidnight = new Date(
        now.getFullYear(),
        now.getMonth(),
        now.getDate() + 1,
        0,
        0,
        1,
        0,
      );
      const delayMs = Math.max(1000, nextMidnight.getTime() - now.getTime());
      timerId = setTimeout(() => {
        const todayStr = toLocalDateKey(new Date());
        if (todayStr !== lastSyncedDateRef.current) {
          lastSyncedDateRef.current = todayStr;
          setCurrentDateKey(todayStr);
          const refreshedGoals = refreshRecurringGoalsForDate(goalsRef.current, todayStr);
          goalsRef.current = refreshedGoals;
          setGoals(refreshedGoals);
          calculateStreak(refreshedGoals, longestStreakRef.current);
        }
        scheduleNextMidnightSync();
      }, delayMs);
    };
    scheduleNextMidnightSync();
    return () => {
      if (timerId) clearTimeout(timerId);
    };
  }, []);

  // Replenish rolling horizon schedules after a reminder notification fires in foreground
  useEffect(() => {
    if (Platform.OS === 'web') return;
    const subscription = Notifications.addNotificationReceivedListener((notification) => {
      const data = notification.request.content.data as Record<string, unknown> | undefined;
      if (data?.type !== 'goal-reminder') return;
      if (Date.now() - lastReconcileAtRef.current < 5_000) return;
      runReminderReconciliation(goalsRef.current).catch(() => {});
    });
    return () => subscription.remove();
  }, []);

  // Keep currentDateKey & recurring status synced if the app stays open across midnight
  useEffect(() => {
    let timerId: ReturnType<typeof setTimeout> | null = null;
    const scheduleNextMidnightSync = () => {
      const now = new Date();
      const nextMidnight = new Date(
        now.getFullYear(),
        now.getMonth(),
        now.getDate() + 1,
        0,
        0,
        1,
        0,
      );
      const delayMs = Math.max(1000, nextMidnight.getTime() - now.getTime());
      timerId = setTimeout(() => {
        const todayStr = toLocalDateKey(new Date());
        if (todayStr !== lastSyncedDateRef.current) {
          lastSyncedDateRef.current = todayStr;
          setCurrentDateKey(todayStr);
          const refreshedGoals = refreshRecurringGoalsForDate(goalsRef.current, todayStr);
          goalsRef.current = refreshedGoals;
          setGoals(refreshedGoals);
          calculateStreak(refreshedGoals, longestStreakRef.current);
        }
        scheduleNextMidnightSync();
      }, delayMs);
    };
    scheduleNextMidnightSync();
    return () => {
      if (timerId) clearTimeout(timerId);
    };
  }, []);

  // Compute timezone-safe streak based on completion calendar dates
  const calculateStreak = (allGoals: Goal[], currentMaxLongest: number) => {
    const completedDates = collectCompletedDateKeys(allGoals);

    if (completedDates.size === 0) {
      setCurrentStreak(0);
      return;
    }

    const historicalBest = computeLongestStreakFromDateKeys(completedDates);
    const todayStr = toLocalDateKey(new Date());
    
    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);
    const yesterdayStr = toLocalDateKey(yesterday);

    const hasCompletedToday = completedDates.has(todayStr);
    const hasCompletedYesterday = completedDates.has(yesterdayStr);

    let streakCount = 0;
    if (hasCompletedToday || hasCompletedYesterday) {
      const checkDate = new Date();

      if (!hasCompletedToday && hasCompletedYesterday) {
        checkDate.setDate(checkDate.getDate() - 1);
      }

      while (true) {
        const checkStr = toLocalDateKey(checkDate);
        if (completedDates.has(checkStr)) {
          streakCount++;
          checkDate.setDate(checkDate.getDate() - 1);
        } else {
          break;
        }
      }
    }

    setCurrentStreak(streakCount);

    const bestMax = Math.max(currentMaxLongest, longestStreakRef.current);
    const candidateLongest = Math.max(streakCount, historicalBest);
    if (candidateLongest > bestMax) {
      longestStreakRef.current = candidateLongest;
      setLongestStreak(candidateLongest);
      AsyncStorage.setItem(STREAK_STORAGE_KEY, candidateLongest.toString()).catch(() => {});
    }
  };

  const updateGoalsState = async (newGoals: Goal[]) => {
    goalsRef.current = newGoals;
    setGoals(newGoals);
    await AsyncStorage.setItem(GOALS_STORAGE_KEY, JSON.stringify(newGoals));
    calculateStreak(newGoals, longestStreakRef.current);
  };

  const sanitizeReminders = (
    reminders?: GoalReminder[],
    isRecurring = false,
  ): GoalReminder[] => {
    const normalized = normalizeGoalReminders({ reminders });
    if (isRecurring) return normalized;
    return normalized.map((rem) =>
      rem.matchRepeatSchedule
        ? { ...rem, matchRepeatSchedule: false, offsetDays: undefined }
        : rem,
    );
  };

  const syncOneTimeGoalReminder = async (goal: Goal): Promise<Goal> => {
    if (goal.isRecurring) return goal;
    const reminders = normalizeGoalReminders(goal);
    if (reminders.length === 0) return goal;

    const existingIds = collectAllGoalNotificationIds(goal);

    if (goal.completed && existingIds.length > 0) {
      await cancelGoalNotificationsAsync(existingIds);
      return {
        ...goal,
        reminders: reminders.map((r) => ({ ...r, notificationIds: [] })),
      };
    }

    if (!goal.completed) {
      await cancelGoalNotificationsAsync(existingIds);
      const result = await scheduleGoalNotificationsAsync(
        { ...goal, reminders },
        getCategoryLabel(goal.category),
        { skipPermissionPrompt: true },
      );
      return {
        ...goal,
        reminders: result.reminders,
      };
    }

    return goal;
  };

  const syncGoalReminderAfterProgressChange = async (goal: Goal): Promise<Goal> => {
    if (!goal.isRecurring) {
      return syncOneTimeGoalReminder(goal);
    }

    const reminders = normalizeGoalReminders(goal);
    if (reminders.length === 0) return goal;

    const todayStr = toLocalDateKey(new Date());
    const stats = computeGoalRepeatStats(goal, todayStr);
    const shouldPause = Boolean(stats?.hasEnded);
    const existingIds = collectAllGoalNotificationIds(goal);

    if (shouldPause && existingIds.length > 0) {
      await cancelGoalNotificationsAsync(existingIds);
      return {
        ...goal,
        reminders: reminders.map((r) => ({ ...r, notificationIds: [] })),
      };
    }

    if (!shouldPause && existingIds.length === 0) {
      const result = await scheduleGoalNotificationsAsync(
        { ...goal, reminders },
        getCategoryLabel(goal.category),
        { skipPermissionPrompt: true },
      );
      return {
        ...goal,
        reminders: result.reminders,
      };
    }

    return goal;
  };

  const addGoal = async (
    title: string,
    description: string,
    priority: Goal['priority'],
    categoryId: string,
    isRecurring: boolean,
    reminders?: GoalReminder[],
    repeatConfig?: RepeatConfig,
  ): Promise<GoalMutationResult> => {
    const now = new Date();
    const nowIso = getClockAdjustedNow().toISOString();
    const resolvedRepeatConfig = isRecurring
      ? normalizeRepeatConfig(repeatConfig ?? createDefaultRepeatConfig(now), now)
      : undefined;

    const cleanReminders = sanitizeReminders(reminders, isRecurring);
    const baseGoal: Goal = {
      id: createUniqueId(),
      title: title.trim(),
      description: description.trim(),
      completed: false,
      priority,
      category: categoryId,
      createdAt: now.toISOString(),
      updatedAt: nowIso,
      isRecurring,
      hasRecurringHistory: isRecurring,
      ...(resolvedRepeatConfig ? { repeatConfig: resolvedRepeatConfig } : {}),
      completedDates: [],
      ...(cleanReminders.length > 0 ? { reminders: cleanReminders } : {}),
    };

    let notificationStatus: ScheduleGoalResult | undefined;
    let finalGoal = baseGoal;

    if (cleanReminders.length > 0) {
      notificationStatus = await scheduleGoalNotificationsAsync(
        baseGoal,
        getCategoryLabel(categoryId),
      );
      finalGoal = {
        ...baseGoal,
        reminders: notificationStatus.reminders,
      };
    }

    const updatedGoals = [...goalsRef.current, finalGoal];
    await updateGoalsState(updatedGoals);
    await markUserMutation();
    return { goal: finalGoal, notificationStatus };
  };

  const editGoal = async (
    id: string,
    title: string,
    description: string,
    priority: Goal['priority'],
    categoryId: string,
    isRecurring: boolean,
    reminders?: GoalReminder[],
    repeatConfig?: RepeatConfig,
  ): Promise<GoalMutationResult | undefined> => {
    const existingGoal = goalsRef.current.find(goal => goal.id === id);
    if (!existingGoal) return undefined;

    await cancelGoalNotificationsAsync(collectAllGoalNotificationIds(existingGoal));

    const nowIso = getClockAdjustedNow().toISOString();
    const wasRecurring = existingGoal.isRecurring;
    let completedDates = existingGoal.completedDates || [];
    const hasRecurringHistory = Boolean(
      existingGoal.hasRecurringHistory ||
        wasRecurring ||
        isRecurring ||
        completedDates.length > 1,
    );

    if (!wasRecurring && isRecurring) {
      // Converted standard to repeat: preserve existing completion timestamps
      completedDates =
        existingGoal.completed && completedDates.length === 0
          ? [new Date().toISOString()]
          : completedDates;
    }

    const todayStr = getLocalDateString();
    const doneToday = isRecurring
      ? completedDates.some(d => getLocalDateString(d) === todayStr)
      : existingGoal.completed;

    const anchorDate = parseValidDate(existingGoal.createdAt) ?? new Date();
    const resolvedRepeatConfig = isRecurring
      ? normalizeRepeatConfig(
          repeatConfig ?? existingGoal.repeatConfig ?? createDefaultRepeatConfig(anchorDate),
          anchorDate,
        )
      : existingGoal.repeatConfig;

    const cleanReminders = sanitizeReminders(reminders, isRecurring);
    const { reminder: _legacy, ...existingRest } = existingGoal;
    let updatedGoal: Goal = {
      ...existingRest,
      title: title.trim(),
      description: description.trim(),
      priority,
      category: categoryId,
      updatedAt: nowIso,
      isRecurring,
      hasRecurringHistory,
      ...(resolvedRepeatConfig ? { repeatConfig: resolvedRepeatConfig } : {}),
      completedDates,
      completed: doneToday,
      ...(cleanReminders.length > 0 ? { reminders: cleanReminders } : { reminders: [] }),
    };

    let notificationStatus: ScheduleGoalResult | undefined;
    if (cleanReminders.length > 0) {
      notificationStatus = await scheduleGoalNotificationsAsync(
        updatedGoal,
        getCategoryLabel(categoryId),
      );
      updatedGoal = {
        ...updatedGoal,
        reminders: notificationStatus.reminders,
      };
    }

    const updatedGoals = goalsRef.current.map(goal => (goal.id === id ? updatedGoal : goal));
    await updateGoalsState(updatedGoals);
    await markUserMutation();
    return { goal: updatedGoal, notificationStatus };
  };

  const deleteGoal = async (id: string) => {
    const target = goalsRef.current.find(goal => goal.id === id);
    if (target) {
      const ids = collectAllGoalNotificationIds(target);
      if (ids.length > 0) {
        await cancelGoalNotificationsAsync(ids);
      }
    }
    const nowIso = getClockAdjustedNow().toISOString();
    await persistTombstones({
      ...tombstonesRef.current,
      goals: {
        ...tombstonesRef.current.goals,
        [id]: nowIso,
      },
    });
    const updatedGoals = goalsRef.current.filter(goal => goal.id !== id);
    await updateGoalsState(updatedGoals);
    await markUserMutation();
  };

  const toggleComplete = async (id: string) => {
    if (inFlightToggleIdsRef.current.has(id)) return;
    const todayStr = getLocalDateString();
    const targetGoal = goalsRef.current.find(g => g.id === id);
    if (!targetGoal) return;

    inFlightToggleIdsRef.current.add(id);
    try {
      const nowIso = getClockAdjustedNow().toISOString();
      let updatedTarget: Goal | null = null;

      const updatedGoals = goalsRef.current.map(goal => {
        if (goal.id === id) {
          let completedDates = goal.completedDates || [];
          let skippedDates = goal.skippedDates;
          let nextCompleted = !goal.completed;
          const nextCompletionAddedAt = { ...(goal.completionAddedAt ?? {}) };
          const nextCompletionTombstones = { ...(goal.completionTombstones ?? {}) };
          const nextSkipAddedAt = { ...(goal.skipAddedAt ?? {}) };
          const nextSkipTombstones = { ...(goal.skipTombstones ?? {}) };

          if (goal.isRecurring) {
            if (goal.completed) {
              // Uncomplete today: remove today's entries
              completedDates = completedDates.filter(d => getLocalDateString(d) !== todayStr);
              nextCompleted = false;
              if (todayStr) {
                delete nextCompletionAddedAt[todayStr];
                nextCompletionTombstones[todayStr] = nowIso;
              }
            } else {
              // Complete today: add current timestamp and clear any skip for today
              completedDates = [...completedDates, new Date().toISOString()];
              if (todayStr) {
                nextCompletionAddedAt[todayStr] = nowIso;
                delete nextCompletionTombstones[todayStr];
                if (skippedDates?.includes(todayStr)) {
                  skippedDates = skippedDates.filter(d => d !== todayStr);
                  delete nextSkipAddedAt[todayStr];
                  nextSkipTombstones[todayStr] = nowIso;
                }
              }
              nextCompleted = true;
            }
          } else if (goal.hasRecurringHistory || completedDates.length > 1) {
            // Converted back to standard from repeat: preserve past history
            if (nextCompleted) {
              completedDates = [...completedDates, new Date().toISOString()];
              if (todayStr) {
                nextCompletionAddedAt[todayStr] = nowIso;
                delete nextCompletionTombstones[todayStr];
              }
            } else {
              completedDates = completedDates.filter(d => getLocalDateString(d) !== todayStr);
              if (todayStr) {
                delete nextCompletionAddedAt[todayStr];
                nextCompletionTombstones[todayStr] = nowIso;
              }
            }
          } else {
            // Pure standard goals
            completedDates = nextCompleted ? [new Date().toISOString()] : [];
            if (todayStr) {
              if (nextCompleted) {
                nextCompletionAddedAt[todayStr] = nowIso;
                delete nextCompletionTombstones[todayStr];
              } else {
                for (const prevIso of goal.completedDates ?? []) {
                  const prevKey = getLocalDateString(prevIso);
                  if (prevKey) {
                    delete nextCompletionAddedAt[prevKey];
                    nextCompletionTombstones[prevKey] = nowIso;
                  }
                }
              }
            }
          }

          updatedTarget = {
            ...goal,
            updatedAt: nowIso,
            completed: nextCompleted,
            completedDates,
            ...(skippedDates ? { skippedDates } : {}),
            completionAddedAt: nextCompletionAddedAt,
            completionTombstones: nextCompletionTombstones,
            skipAddedAt: nextSkipAddedAt,
            skipTombstones: nextSkipTombstones,
          };
          return updatedTarget;
        }
        return goal;
      });

      if (updatedTarget) {
        const syncedGoal = await syncGoalReminderAfterProgressChange(updatedTarget as Goal);
        if (syncedGoal !== updatedTarget) {
          await updateGoalsState(
            updatedGoals.map(g => (g.id === id ? syncedGoal : g)),
          );
          await markUserMutation();
          return;
        }
      }

      await updateGoalsState(updatedGoals);
      await markUserMutation();
    } finally {
      inFlightToggleIdsRef.current.delete(id);
    }
  };

  // Mark or unmark any past/current local dateKey (YYYY-MM-DD) for a Repeat goal
  const setGoalCompletionForDate = async (
    id: string,
    dateKey: string,
    completed: boolean,
  ) => {
    if (!parseDateKeyParts(dateKey)) return;
    const todayStr = toLocalDateKey(new Date());
    if (dateKey > todayStr) return;

    const targetGoal = goalsRef.current.find(g => g.id === id);
    if (!targetGoal) return;

    const nowIso = getClockAdjustedNow().toISOString();
    let updatedTarget: Goal | null = null;
    const updatedGoals = goalsRef.current.map(goal => {
      if (goal.id !== id) return goal;

      const prevDates = goal.completedDates || [];
      let nextDates: string[];
      let nextSkipped = goal.skippedDates;
      const nextCompletionAddedAt = { ...(goal.completionAddedAt ?? {}) };
      const nextCompletionTombstones = { ...(goal.completionTombstones ?? {}) };
      const nextSkipAddedAt = { ...(goal.skipAddedAt ?? {}) };
      const nextSkipTombstones = { ...(goal.skipTombstones ?? {}) };

      if (completed) {
        const alreadyHasDate = prevDates.some(d => getLocalDateString(d) === dateKey);
        if (alreadyHasDate) {
          nextDates = prevDates;
        } else {
          const timestamp =
            dateKey === todayStr
              ? new Date().toISOString()
              : (dateKeyToLocalDate(dateKey, 12, 0)?.toISOString() ?? new Date().toISOString());
          nextDates = [...prevDates, timestamp];
        }
        nextCompletionAddedAt[dateKey] = nowIso;
        delete nextCompletionTombstones[dateKey];
        if (nextSkipped?.includes(dateKey)) {
          nextSkipped = nextSkipped.filter(d => d !== dateKey);
          delete nextSkipAddedAt[dateKey];
          nextSkipTombstones[dateKey] = nowIso;
        }
      } else {
        nextDates = prevDates.filter(d => getLocalDateString(d) !== dateKey);
        delete nextCompletionAddedAt[dateKey];
        nextCompletionTombstones[dateKey] = nowIso;
      }

      const doneToday = goal.isRecurring
        ? nextDates.some(d => getLocalDateString(d) === todayStr)
        : goal.hasRecurringHistory && dateKey === todayStr
          ? completed
          : goal.completed;

      updatedTarget = {
        ...goal,
        updatedAt: nowIso,
        completedDates: nextDates,
        completed: doneToday,
        ...(nextSkipped ? { skippedDates: nextSkipped } : {}),
        completionAddedAt: nextCompletionAddedAt,
        completionTombstones: nextCompletionTombstones,
        skipAddedAt: nextSkipAddedAt,
        skipTombstones: nextSkipTombstones,
      };
      return updatedTarget;
    });

    if (updatedTarget) {
      const syncedGoal = await syncGoalReminderAfterProgressChange(updatedTarget as Goal);
      if (syncedGoal !== updatedTarget) {
        await updateGoalsState(
          updatedGoals.map(g => (g.id === id ? syncedGoal : g)),
        );
        await markUserMutation();
        return;
      }
    }

    await updateGoalsState(updatedGoals);
    await markUserMutation();
  };

  // Toggle skipped/rest status for a past or today scheduled dateKey
  const toggleGoalSkipDate = async (id: string, dateKey: string) => {
    if (!parseDateKeyParts(dateKey)) return;
    const todayStr = toLocalDateKey(new Date());
    if (dateKey > todayStr) return;

    const targetGoal = goalsRef.current.find(g => g.id === id);
    if (!targetGoal) return;

    const nowIso = getClockAdjustedNow().toISOString();
    let updatedTarget: Goal | null = null;
    const updatedGoals = goalsRef.current.map(goal => {
      if (goal.id !== id) return goal;
      const existingSkipped = goal.skippedDates ?? [];
      const isCurrentlySkipped = existingSkipped.includes(dateKey);
      const nextSkipAddedAt = { ...(goal.skipAddedAt ?? {}) };
      const nextSkipTombstones = { ...(goal.skipTombstones ?? {}) };
      const nextCompletionAddedAt = { ...(goal.completionAddedAt ?? {}) };
      const nextCompletionTombstones = { ...(goal.completionTombstones ?? {}) };

      if (isCurrentlySkipped) {
        delete nextSkipAddedAt[dateKey];
        nextSkipTombstones[dateKey] = nowIso;
        updatedTarget = {
          ...goal,
          updatedAt: nowIso,
          skippedDates: existingSkipped.filter(d => d !== dateKey),
          skipAddedAt: nextSkipAddedAt,
          skipTombstones: nextSkipTombstones,
        };
        return updatedTarget;
      }

      // Skipping a day removes any completion logged on that date
      const nextCompletedDates = (goal.completedDates ?? []).filter(
        d => getLocalDateString(d) !== dateKey,
      );
      if ((goal.completedDates ?? []).some(d => getLocalDateString(d) === dateKey)) {
        delete nextCompletionAddedAt[dateKey];
        nextCompletionTombstones[dateKey] = nowIso;
      }
      nextSkipAddedAt[dateKey] = nowIso;
      delete nextSkipTombstones[dateKey];

      const doneToday = goal.isRecurring
        ? nextCompletedDates.some(d => getLocalDateString(d) === todayStr)
        : goal.completed;

      updatedTarget = {
        ...goal,
        updatedAt: nowIso,
        completedDates: nextCompletedDates,
        completed: doneToday,
        skippedDates: [...existingSkipped, dateKey].sort(),
        completionAddedAt: nextCompletionAddedAt,
        completionTombstones: nextCompletionTombstones,
        skipAddedAt: nextSkipAddedAt,
        skipTombstones: nextSkipTombstones,
      };
      return updatedTarget;
    });

    if (updatedTarget) {
      const syncedGoal = await syncGoalReminderAfterProgressChange(updatedTarget as Goal);
      if (syncedGoal !== updatedTarget) {
        await updateGoalsState(
          updatedGoals.map(g => (g.id === id ? syncedGoal : g)),
        );
        await markUserMutation();
        return;
      }
    }

    await updateGoalsState(updatedGoals);
    await markUserMutation();
  };

  // Delete specific completion event
  const deleteRecurringCompletion = async (id: string, completionIndex: number) => {
    const todayStr = getLocalDateString();
    const previousGoal = goalsRef.current.find(goal => goal.id === id);
    if (!previousGoal) return;

    const nowIso = getClockAdjustedNow().toISOString();
    let updatedTarget: Goal | null = null;

    const updatedGoals = goalsRef.current.map(goal => {
      if (goal.id === id) {
        const prevDates = goal.completedDates || [];
        const deletedItem = prevDates[completionIndex];
        const deletedDateKey = deletedItem ? getLocalDateString(deletedItem) : null;
        const deletedWasToday = deletedDateKey ? deletedDateKey === todayStr : false;
        const completedDates = prevDates.filter((_, idx) => idx !== completionIndex);
        const nextCompletionAddedAt = { ...(goal.completionAddedAt ?? {}) };
        const nextCompletionTombstones = { ...(goal.completionTombstones ?? {}) };

        if (
          deletedDateKey &&
          !completedDates.some(d => getLocalDateString(d) === deletedDateKey)
        ) {
          delete nextCompletionAddedAt[deletedDateKey];
          nextCompletionTombstones[deletedDateKey] = nowIso;
        }

        const doneToday = goal.isRecurring
          ? completedDates.some(d => getLocalDateString(d) === todayStr)
          : goal.hasRecurringHistory
            ? deletedWasToday
              ? completedDates.some(d => getLocalDateString(d) === todayStr)
              : goal.completed
            : completedDates.length > 0;

        updatedTarget = {
          ...goal,
          updatedAt: nowIso,
          completedDates,
          completed: doneToday,
          completionAddedAt: nextCompletionAddedAt,
          completionTombstones: nextCompletionTombstones,
        };
        return updatedTarget;
      }
      return goal;
    });

    if (updatedTarget) {
      const target = updatedTarget as Goal;
      if (target.isRecurring || target.completed !== previousGoal.completed) {
        const syncedGoal = await syncGoalReminderAfterProgressChange(target);
        if (syncedGoal !== target) {
          await updateGoalsState(
            updatedGoals.map(g => (g.id === id ? syncedGoal : g)),
          );
          await markUserMutation();
          return;
        }
      }
    }

    await updateGoalsState(updatedGoals);
    await markUserMutation();
  };

  // Custom Categories CRUD
  const addCategory = async (
    label: string,
    icon: string,
    color: string,
    iconType?: CategoryIconType
  ): Promise<Category> => {
    const resolvedIconType: CategoryIconType =
      iconType ?? (isEmojiIcon(icon) ? 'emoji' : 'ionicon');
    const normalizedColor = normalizeHexColor(color) ?? color;
    const nowIso = getClockAdjustedNow().toISOString();

    const newCategory: Category = {
      id: createUniqueId('cat_'),
      label: label.trim(),
      icon,
      iconType: resolvedIconType,
      color: normalizedColor,
      isCustom: true,
      updatedAt: nowIso,
    };

    const updatedCategories = [...categoriesRef.current, newCategory];
    categoriesRef.current = updatedCategories;
    setCategories(updatedCategories);
    await AsyncStorage.setItem(CATEGORIES_STORAGE_KEY, JSON.stringify(updatedCategories));
    await markUserMutation();
    return newCategory;
  };

  const editCategory = async (
    id: string,
    label: string,
    icon: string,
    color: string,
    iconType?: CategoryIconType
  ): Promise<Category | undefined> => {
    const existing = categoriesRef.current.find(c => c.id === id);
    if (!existing || !existing.isCustom) return undefined;

    const resolvedIconType: CategoryIconType =
      iconType ?? (isEmojiIcon(icon) ? 'emoji' : 'ionicon');
    const normalizedColor = normalizeHexColor(color) ?? color;
    const nowIso = getClockAdjustedNow().toISOString();

    const updatedCategory: Category = {
      ...existing,
      label: label.trim(),
      icon,
      iconType: resolvedIconType,
      color: normalizedColor,
      updatedAt: nowIso,
    };

    const updatedCategories = categoriesRef.current.map(c =>
      c.id === id ? updatedCategory : c
    );
    categoriesRef.current = updatedCategories;
    setCategories(updatedCategories);
    await AsyncStorage.setItem(CATEGORIES_STORAGE_KEY, JSON.stringify(updatedCategories));
    await markUserMutation();
    return updatedCategory;
  };

  const deleteCategory = async (id: string) => {
    // Restrict deleting default categories
    if (!categoriesRef.current.find(c => c.id === id)?.isCustom) return;

    const nowIso = getClockAdjustedNow().toISOString();
    await persistTombstones({
      ...tombstonesRef.current,
      categories: {
        ...tombstonesRef.current.categories,
        [id]: nowIso,
      },
    });

    const updatedCategories = categoriesRef.current.filter(c => c.id !== id);
    categoriesRef.current = updatedCategories;
    setCategories(updatedCategories);
    await AsyncStorage.setItem(CATEGORIES_STORAGE_KEY, JSON.stringify(updatedCategories));

    // Update goals that utilized this deleted category to fallback to 'personal'
    const updatedGoals = goalsRef.current.map(goal => 
      goal.category === id
        ? { ...goal, category: 'personal', updatedAt: nowIso }
        : goal
    );
    await updateGoalsState(updatedGoals);
    await markUserMutation();
  };

  const importBackupData = async (
    payload: GoalBackupPayload,
    mode: ImportDataMode,
  ): Promise<ImportDataResult> => {
    const nowIso = getClockAdjustedNow().toISOString();
    const importedCategories = payload.data.categories.map((c) => ({
      ...c,
      updatedAt: c.updatedAt || nowIso,
    }));
    const importedGoals = payload.data.goals.map((g) => ({
      ...g,
      updatedAt: g.updatedAt || nowIso,
    }));
    const importedLongest = Math.max(0, payload.data.longestStreak || 0);
    const currentCategories = categoriesRef.current;
    const currentGoals = goalsRef.current;

    let nextCategories: Category[];
    let categoriesAdded = 0;

    if (mode === 'replace') {
      const customImported = importedCategories.filter(
        (c) => c.isCustom && !DEFAULT_CATEGORIES.some((d) => d.id === c.id),
      );
      nextCategories = [...DEFAULT_CATEGORIES, ...customImported];
      categoriesAdded = customImported.length;
    } else {
      const existingIds = new Set(currentCategories.map((c) => c.id));
      const newCustom = importedCategories.filter(
        (c) => c.isCustom && !existingIds.has(c.id),
      );
      nextCategories = [...currentCategories, ...newCustom];
      categoriesAdded = newCustom.length;
    }

    const validCategoryIds = new Set(nextCategories.map((c) => c.id));
    const categoryLabelById = new Map(
      nextCategories.map((c) => [c.id, c.label]),
    );

    if (mode === 'replace') {
      await Promise.all(
        currentGoals.map((g) => cancelGoalNotificationsAsync(collectAllGoalNotificationIds(g))),
      );

      // Record tombstones for replaced goals/custom categories so cloud sync propagates replacements
      const nextGoalIds = new Set(importedGoals.map((g) => g.id));
      const nextCatIds = new Set(nextCategories.map((c) => c.id));
      const nextGoalTombs = { ...tombstonesRef.current.goals };
      const nextCatTombs = { ...tombstonesRef.current.categories };
      for (const oldGoal of currentGoals) {
        if (!nextGoalIds.has(oldGoal.id)) {
          nextGoalTombs[oldGoal.id] = nowIso;
        }
      }
      for (const oldCat of currentCategories) {
        if (oldCat.isCustom && !nextCatIds.has(oldCat.id)) {
          nextCatTombs[oldCat.id] = nowIso;
        }
      }
      for (const g of importedGoals) {
        delete nextGoalTombs[g.id];
      }
      for (const c of nextCategories) {
        delete nextCatTombs[c.id];
      }
      await persistTombstones({ goals: nextGoalTombs, categories: nextCatTombs });
    }

    const scheduleImportedGoal = async (rawGoal: Goal): Promise<{
      goal: Goal;
      scheduledCount: number;
    }> => {
      const safeCategory = validCategoryIds.has(rawGoal.category)
        ? rawGoal.category
        : 'personal';
      const normalizedReminders = sanitizeReminders(
        normalizeGoalReminders(rawGoal),
        rawGoal.isRecurring,
      );
      const { reminder: _legacy, ...rawRest } = rawGoal;
      const baseGoal: Goal = {
        ...rawRest,
        category: safeCategory,
        ...(normalizedReminders.length > 0 ? { reminders: normalizedReminders } : {}),
      };

      if (normalizedReminders.length > 0 && (baseGoal.isRecurring || !baseGoal.completed)) {
        const result = await scheduleGoalNotificationsAsync(
          baseGoal,
          categoryLabelById.get(safeCategory) ?? 'Personal',
          { skipPermissionPrompt: true },
        );
        return {
          goal: {
            ...baseGoal,
            reminders: result.reminders,
          },
          scheduledCount: result.reminders.filter((r) => (r.notificationIds?.length ?? 0) > 0).length,
        };
      }

      return { goal: baseGoal, scheduledCount: 0 };
    };

    const ensureImportPermissionOnce = async (candidates: Goal[]): Promise<boolean> => {
      const hasAnyActiveReminders = candidates.some(
        (g) =>
          normalizeGoalReminders(g).length > 0 &&
          (g.isRecurring || !g.completed),
      );
      if (!hasAnyActiveReminders) return false;
      const perm = await ensureNotificationPermissionsAsync();
      notificationGrantedRef.current = perm.granted;
      return !perm.granted && !perm.unsupportedWeb;
    };

    let nextGoals: Goal[];
    let goalsAdded = 0;
    let goalsSkipped = 0;
    let remindersScheduled = 0;
    let permissionDenied = false;

    if (mode === 'replace') {
      permissionDenied = await ensureImportPermissionOnce(importedGoals);
      const scheduledEntries = await Promise.all(
        importedGoals.map((g) => scheduleImportedGoal(g)),
      );
      nextGoals = scheduledEntries.map((entry) => {
        remindersScheduled += entry.scheduledCount;
        return entry.goal;
      });
      goalsAdded = nextGoals.length;
    } else {
      const existingGoalIds = new Set(currentGoals.map((g) => g.id));
      const goalsToAdd: Goal[] = [];
      for (const item of importedGoals) {
        if (existingGoalIds.has(item.id)) {
          goalsSkipped++;
        } else {
          existingGoalIds.add(item.id);
          goalsToAdd.push(item);
        }
      }
      permissionDenied = await ensureImportPermissionOnce(goalsToAdd);
      const scheduledEntries = await Promise.all(
        goalsToAdd.map((g) => scheduleImportedGoal(g)),
      );
      const preparedNewGoals = scheduledEntries.map((entry) => {
        remindersScheduled += entry.scheduledCount;
        return entry.goal;
      });
      nextGoals = [...currentGoals, ...preparedNewGoals];
      goalsAdded = preparedNewGoals.length;
    }

    categoriesRef.current = nextCategories;
    goalsRef.current = nextGoals;
    setCategories(nextCategories);
    setGoals(nextGoals);

    const nextLongest =
      mode === 'replace'
        ? importedLongest
        : Math.max(longestStreakRef.current, importedLongest);
    longestStreakRef.current = nextLongest;
    setLongestStreak(nextLongest);

    const nextWeekendDays =
      mode === 'replace' && payload.data.weekendDays
        ? normalizeWeekendDays(payload.data.weekendDays)
        : undefined;
    if (nextWeekendDays) {
      weekendDaysRef.current = nextWeekendDays;
      weekendDaysUpdatedAtRef.current = nowIso;
      setWeekendDaysState(nextWeekendDays);
    }

    await AsyncStorage.multiSet([
      [CATEGORIES_STORAGE_KEY, JSON.stringify(nextCategories)],
      [GOALS_STORAGE_KEY, JSON.stringify(nextGoals)],
      [STREAK_STORAGE_KEY, nextLongest.toString()],
      [DEFAULT_GOALS_SEEDED_KEY, 'true'],
      ...(nextWeekendDays
        ? [
            [WEEKEND_DAYS_STORAGE_KEY, JSON.stringify(nextWeekendDays)] as [string, string],
            [WEEKEND_UPDATED_AT_KEY, nowIso] as [string, string],
          ]
        : []),
    ]);

    calculateStreak(nextGoals, nextLongest);
    await markUserMutation();

    return {
      goalsAdded,
      goalsSkipped,
      categoriesAdded,
      totalGoals: nextGoals.length,
      remindersScheduled,
      ...(permissionDenied ? { permissionDenied: true } : {}),
    };
  };

  const syncGoalReminders = async (forceRescheduleAll = false) => {
    const [notifStatus, exactStatus] = await Promise.all([
      getNotificationPermissionStatusAsync(),
      getExactAlarmPermissionStatusAsync(),
    ]);
    notificationGrantedRef.current = notifStatus.granted;
    exactAlarmGrantedRef.current = exactStatus.granted;
    await runReminderReconciliation(goalsRef.current, forceRescheduleAll);
  };

  const setWeekendDays = async (days: number[]) => {
    const normalized = normalizeWeekendDays(days);
    const nowIso = getClockAdjustedNow().toISOString();
    weekendDaysRef.current = normalized;
    weekendDaysUpdatedAtRef.current = nowIso;
    setWeekendDaysState(normalized);
    await AsyncStorage.multiSet([
      [WEEKEND_DAYS_STORAGE_KEY, JSON.stringify(normalized)],
      [WEEKEND_UPDATED_AT_KEY, nowIso],
    ]);
    await markUserMutation();
  };

  const getSyncDataPayload = useCallback((): SyncDataPayload => {
    const fallbackIso = getClockAdjustedNow().toISOString();
    const syncGoals: SyncGoalRecord[] = goalsRef.current.map((g) => ({
      ...g,
      updatedAt: g.updatedAt || g.createdAt || fallbackIso,
    }));
    const syncCategories: SyncCategoryRecord[] = categoriesRef.current.map((c) => ({
      ...c,
      updatedAt: c.updatedAt || fallbackIso,
    }));
    return {
      goals: syncGoals,
      categories: syncCategories,
      tombstones: {
        goals: { ...(tombstonesRef.current.goals ?? {}) },
        categories: { ...(tombstonesRef.current.categories ?? {}) },
      },
      longestStreak: longestStreakRef.current,
      weekendDays: [...weekendDaysRef.current],
      weekendDaysUpdatedAt: weekendDaysUpdatedAtRef.current,
    };
  }, []);

  const applySyncedPayload = useCallback(
    async (
      payload: SyncDataPayload,
      options?: { markAsUserModified?: boolean },
    ) => {
      const todayStr = toLocalDateKey(new Date());
      const prevGoalsById = new Map(goalsRef.current.map((g) => [g.id, g]));
      const nextGoalIds = new Set(payload.goals.map((g) => g.id));

      // Cancel notifications for goals removed by remote sync
      await Promise.all(
        goalsRef.current
          .filter((oldG) => !nextGoalIds.has(oldG.id))
          .map((oldG) => cancelGoalNotificationsAsync(collectAllGoalNotificationIds(oldG))),
      );

      // Ensure built-in default categories are always present alongside synced categories
      const syncedCustomOrDefault = payload.categories;
      const byCatId = new Map<string, Category>();
      for (const def of DEFAULT_CATEGORIES) {
        byCatId.set(def.id, def);
      }
      for (const cat of syncedCustomOrDefault) {
        byCatId.set(cat.id, cat);
      }
      const nextCategories = Array.from(byCatId.values());

      // Preserve existing local notificationIds when a goal's reminders & schedule did not change
      const stripReminderIdsForCompare = (rems?: GoalReminder[]) =>
        JSON.stringify(
          (rems ?? []).map(({ notificationIds: _ids, ...rest }) => rest),
        );

      const preparedGoals: Goal[] = refreshRecurringGoalsForDate(
        payload.goals.map((incoming) => {
          const prev = prevGoalsById.get(incoming.id);
          if (
            prev &&
            stripReminderIdsForCompare(prev.reminders) ===
              stripReminderIdsForCompare(incoming.reminders) &&
            prev.isRecurring === incoming.isRecurring &&
            (prev.isRecurring || prev.completed === incoming.completed) &&
            JSON.stringify(prev.repeatConfig) ===
              JSON.stringify(incoming.repeatConfig)
          ) {
            return {
              ...incoming,
              ...(prev.reminders ? { reminders: prev.reminders } : {}),
            };
          }
          return incoming;
        }),
        todayStr,
      );

      const normalizedWeekend = normalizeWeekendDays(payload.weekendDays);
      const safeWeekend =
        normalizedWeekend.length > 0
          ? normalizedWeekend
          : [...DEFAULT_WEEKEND_DAYS];

      categoriesRef.current = nextCategories;
      goalsRef.current = preparedGoals;
      weekendDaysRef.current = safeWeekend;
      weekendDaysUpdatedAtRef.current = payload.weekendDaysUpdatedAt;
      tombstonesRef.current = payload.tombstones;

      setCategories(nextCategories);
      setGoals(preparedGoals);
      setWeekendDaysState(safeWeekend);

      const nextLongest = Math.max(0, payload.longestStreak || 0);
      longestStreakRef.current = nextLongest;
      setLongestStreak(nextLongest);

      const writes: [string, string][] = [
        [CATEGORIES_STORAGE_KEY, JSON.stringify(nextCategories)],
        [GOALS_STORAGE_KEY, JSON.stringify(preparedGoals)],
        [STREAK_STORAGE_KEY, nextLongest.toString()],
        [WEEKEND_DAYS_STORAGE_KEY, JSON.stringify(safeWeekend)],
        [WEEKEND_UPDATED_AT_KEY, payload.weekendDaysUpdatedAt],
        [SYNC_TOMBSTONES_KEY, JSON.stringify(payload.tombstones)],
        [DEFAULT_GOALS_SEEDED_KEY, 'true'],
      ];

      if (options?.markAsUserModified !== undefined) {
        hasUserModifiedRef.current = options.markAsUserModified;
        setHasUserModifiedLocalData(options.markAsUserModified);
        writes.push([
          USER_MODIFIED_LOCAL_DATA_KEY,
          options.markAsUserModified ? 'true' : 'false',
        ]);
      }

      await AsyncStorage.multiSet(writes);
      calculateStreak(preparedGoals, nextLongest);
      await runReminderReconciliation(preparedGoals);
    },
    [],
  );

  const clearAllLocalDataForSignOut = useCallback(async () => {
    await Promise.all(
      goalsRef.current.map((g) =>
        cancelGoalNotificationsAsync(collectAllGoalNotificationIds(g)),
      ),
    );
    const freshGoals: Goal[] = [];
    const freshCategories = [...DEFAULT_CATEGORIES];
    const freshTombstones: SyncTombstones = { goals: {}, categories: {} };
    const resetIso = new Date(0).toISOString();

    goalsRef.current = freshGoals;
    categoriesRef.current = freshCategories;
    longestStreakRef.current = 0;
    weekendDaysRef.current = [...DEFAULT_WEEKEND_DAYS];
    weekendDaysUpdatedAtRef.current = resetIso;
    tombstonesRef.current = freshTombstones;
    hasUserModifiedRef.current = false;

    setGoals(freshGoals);
    setCategories(freshCategories);
    setCurrentStreak(0);
    setLongestStreak(0);
    setWeekendDaysState([...DEFAULT_WEEKEND_DAYS]);
    setHasUserModifiedLocalData(false);

    await AsyncStorage.multiSet([
      [GOALS_STORAGE_KEY, JSON.stringify(freshGoals)],
      [CATEGORIES_STORAGE_KEY, JSON.stringify(freshCategories)],
      [STREAK_STORAGE_KEY, '0'],
      [WEEKEND_DAYS_STORAGE_KEY, JSON.stringify(DEFAULT_WEEKEND_DAYS)],
      [WEEKEND_UPDATED_AT_KEY, resetIso],
      [SYNC_TOMBSTONES_KEY, JSON.stringify(freshTombstones)],
      [USER_MODIFIED_LOCAL_DATA_KEY, 'false'],
      [DEFAULT_GOALS_SEEDED_KEY, 'true'],
    ]);
  }, []);

  return (
    <GoalContext.Provider value={{
      goals,
      categories,
      weekendDays,
      currentDateKey,
      currentStreak,
      longestStreak,
      loading,
      setWeekendDays,
      addGoal,
      editGoal,
      deleteGoal,
      toggleComplete,
      setGoalCompletionForDate,
      toggleGoalSkipDate,
      deleteRecurringCompletion,
      addCategory,
      editCategory,
      deleteCategory,
      importBackupData,
      syncGoalReminders,
      localMutationVersion,
      hasUserModifiedLocalData,
      getSyncDataPayload,
      applySyncedPayload,
      clearAllLocalDataForSignOut,
    }}>
      {children}
    </GoalContext.Provider>
  );
};

export const useGoals = () => {
  const context = useContext(GoalContext);
  if (context === undefined) {
    throw new Error('useGoals must be used within a GoalProvider');
  }
  return context;
};
