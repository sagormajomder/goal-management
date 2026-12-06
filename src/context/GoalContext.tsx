import React, { createContext, useContext, useState, useEffect, useRef } from 'react';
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
}

export interface Goal {
  id: string;
  title: string;
  description: string;
  completed: boolean; // For standard: toggled. For repeat: dynamically calculated as "completed today"
  priority: 'low' | 'medium' | 'high';
  category: string; // ID of the Category
  createdAt: string;
  isRecurring: boolean; // Kept for storage & backup backwards compatibility (labeled "Repeat" in UI)
  hasRecurringHistory?: boolean;
  repeatConfig?: RepeatConfig;
  skippedDates?: string[]; // YYYY-MM-DD local date keys for skipped repeat occurrences
  completedDates: string[]; // ISO timestamps of completions
  reminders?: GoalReminder[];
  reminder?: GoalReminder; // Legacy single reminder field (auto-migrated on load)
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
}

const GoalContext = createContext<GoalContextType | undefined>(undefined);

const GOALS_STORAGE_KEY = '@goals_app_data_v2'; // Version 2 database key
const CATEGORIES_STORAGE_KEY = '@categories_app_data';
const STREAK_STORAGE_KEY = '@longest_streak_val_v2';
const DEFAULT_GOALS_SEEDED_KEY = '@default_goals_seeded_v1';
const INSTALL_DATE_KEY = '@app_install_date_v1';
const WEEKEND_DAYS_STORAGE_KEY = '@weekend_days_v1';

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
  const longestStreakRef = useRef<number>(0);
  const lastSyncedDateRef = useRef<string>(toLocalDateKey(new Date()));
  const lastReconcileAtRef = useRef<number>(0);
  const notificationGrantedRef = useRef<boolean | null>(null);
  const exactAlarmGrantedRef = useRef<boolean | null>(null);
  const inFlightToggleIdsRef = useRef<Set<string>>(new Set());
  const goalsRef = useRef<Goal[]>([]);
  const categoriesRef = useRef<Category[]>(DEFAULT_CATEGORIES);

  useEffect(() => {
    goalsRef.current = goals;
  }, [goals]);

  useEffect(() => {
    categoriesRef.current = categories;
  }, [categories]);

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
        ] = await Promise.all([
          AsyncStorage.getItem(GOALS_STORAGE_KEY),
          AsyncStorage.getItem(CATEGORIES_STORAGE_KEY),
          AsyncStorage.getItem(STREAK_STORAGE_KEY),
          AsyncStorage.getItem(DEFAULT_GOALS_SEEDED_KEY),
          AsyncStorage.getItem(INSTALL_DATE_KEY),
          AsyncStorage.getItem(WEEKEND_DAYS_STORAGE_KEY),
        ]);

        const parsedWeekendDays = safeParseArray<number>(storedWeekendDays);
        if (parsedWeekendDays !== null) {
          setWeekendDaysState(normalizeWeekendDays(parsedWeekendDays));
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
              ...(normalizedReminders.length > 0 ? { reminders: normalizedReminders } : {}),
            };
          });
          loadedGoals = refreshRecurringGoalsForDate(normalizedGoals, todayStr);
          goalsRef.current = loadedGoals;
          setGoals(loadedGoals);

          const writes: [string, string][] = [];
          if (migrated) {
            writes.push([GOALS_STORAGE_KEY, JSON.stringify(loadedGoals)]);
          }
          if (hasSeededDefaults !== 'true') {
            writes.push([DEFAULT_GOALS_SEEDED_KEY, 'true']);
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
          loadedGoals = createDefaultGoals(validInstallDate);
          goalsRef.current = loadedGoals;
          setGoals(loadedGoals);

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
    const updatedGoals = goalsRef.current.filter(goal => goal.id !== id);
    await updateGoalsState(updatedGoals);
  };

  const toggleComplete = async (id: string) => {
    if (inFlightToggleIdsRef.current.has(id)) return;
    const todayStr = getLocalDateString();
    const targetGoal = goalsRef.current.find(g => g.id === id);
    if (!targetGoal) return;

    inFlightToggleIdsRef.current.add(id);
    try {
      let updatedTarget: Goal | null = null;

      const updatedGoals = goalsRef.current.map(goal => {
        if (goal.id === id) {
          let completedDates = goal.completedDates || [];
          let skippedDates = goal.skippedDates;
          let nextCompleted = !goal.completed;

          if (goal.isRecurring) {
            if (goal.completed) {
              // Uncomplete today: remove today's entries
              completedDates = completedDates.filter(d => getLocalDateString(d) !== todayStr);
              nextCompleted = false;
            } else {
              // Complete today: add current timestamp and clear any skip for today
              completedDates = [...completedDates, new Date().toISOString()];
              if (todayStr && skippedDates?.includes(todayStr)) {
                skippedDates = skippedDates.filter(d => d !== todayStr);
              }
              nextCompleted = true;
            }
          } else if (goal.hasRecurringHistory || completedDates.length > 1) {
            // Converted back to standard from repeat: preserve past history
            if (nextCompleted) {
              completedDates = [...completedDates, new Date().toISOString()];
            } else {
              completedDates = completedDates.filter(d => getLocalDateString(d) !== todayStr);
            }
          } else {
            // Pure standard goals
            completedDates = nextCompleted ? [new Date().toISOString()] : [];
          }

          updatedTarget = {
            ...goal,
            completed: nextCompleted,
            completedDates,
            ...(skippedDates ? { skippedDates } : {}),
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
          return;
        }
      }

      await updateGoalsState(updatedGoals);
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

    let updatedTarget: Goal | null = null;
    const updatedGoals = goalsRef.current.map(goal => {
      if (goal.id !== id) return goal;

      const prevDates = goal.completedDates || [];
      let nextDates: string[];
      let nextSkipped = goal.skippedDates;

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
        if (nextSkipped?.includes(dateKey)) {
          nextSkipped = nextSkipped.filter(d => d !== dateKey);
        }
      } else {
        nextDates = prevDates.filter(d => getLocalDateString(d) !== dateKey);
      }

      const doneToday = goal.isRecurring
        ? nextDates.some(d => getLocalDateString(d) === todayStr)
        : goal.hasRecurringHistory && dateKey === todayStr
          ? completed
          : goal.completed;

      updatedTarget = {
        ...goal,
        completedDates: nextDates,
        completed: doneToday,
        ...(nextSkipped ? { skippedDates: nextSkipped } : {}),
      };
      return updatedTarget;
    });

    if (updatedTarget) {
      const syncedGoal = await syncGoalReminderAfterProgressChange(updatedTarget as Goal);
      if (syncedGoal !== updatedTarget) {
        await updateGoalsState(
          updatedGoals.map(g => (g.id === id ? syncedGoal : g)),
        );
        return;
      }
    }

    await updateGoalsState(updatedGoals);
  };

  // Toggle skipped/rest status for a past or today scheduled dateKey
  const toggleGoalSkipDate = async (id: string, dateKey: string) => {
    if (!parseDateKeyParts(dateKey)) return;
    const todayStr = toLocalDateKey(new Date());
    if (dateKey > todayStr) return;

    const targetGoal = goalsRef.current.find(g => g.id === id);
    if (!targetGoal) return;

    let updatedTarget: Goal | null = null;
    const updatedGoals = goalsRef.current.map(goal => {
      if (goal.id !== id) return goal;
      const existingSkipped = goal.skippedDates ?? [];
      const isCurrentlySkipped = existingSkipped.includes(dateKey);

      if (isCurrentlySkipped) {
        updatedTarget = {
          ...goal,
          skippedDates: existingSkipped.filter(d => d !== dateKey),
        };
        return updatedTarget;
      }

      // Skipping a day removes any completion logged on that date
      const nextCompletedDates = (goal.completedDates ?? []).filter(
        d => getLocalDateString(d) !== dateKey,
      );
      const doneToday = goal.isRecurring
        ? nextCompletedDates.some(d => getLocalDateString(d) === todayStr)
        : goal.completed;

      updatedTarget = {
        ...goal,
        completedDates: nextCompletedDates,
        completed: doneToday,
        skippedDates: [...existingSkipped, dateKey].sort(),
      };
      return updatedTarget;
    });

    if (updatedTarget) {
      const syncedGoal = await syncGoalReminderAfterProgressChange(updatedTarget as Goal);
      if (syncedGoal !== updatedTarget) {
        await updateGoalsState(
          updatedGoals.map(g => (g.id === id ? syncedGoal : g)),
        );
        return;
      }
    }

    await updateGoalsState(updatedGoals);
  };

  // Delete specific completion event
  const deleteRecurringCompletion = async (id: string, completionIndex: number) => {
    const todayStr = getLocalDateString();
    const previousGoal = goalsRef.current.find(goal => goal.id === id);
    if (!previousGoal) return;

    let updatedTarget: Goal | null = null;

    const updatedGoals = goalsRef.current.map(goal => {
      if (goal.id === id) {
        const prevDates = goal.completedDates || [];
        const deletedItem = prevDates[completionIndex];
        const deletedWasToday = deletedItem
          ? getLocalDateString(deletedItem) === todayStr
          : false;
        const completedDates = prevDates.filter((_, idx) => idx !== completionIndex);
        const doneToday = goal.isRecurring
          ? completedDates.some(d => getLocalDateString(d) === todayStr)
          : goal.hasRecurringHistory
            ? deletedWasToday
              ? completedDates.some(d => getLocalDateString(d) === todayStr)
              : goal.completed
            : completedDates.length > 0;

        updatedTarget = {
          ...goal,
          completedDates,
          completed: doneToday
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
          return;
        }
      }
    }

    await updateGoalsState(updatedGoals);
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

    const newCategory: Category = {
      id: createUniqueId('cat_'),
      label: label.trim(),
      icon,
      iconType: resolvedIconType,
      color: normalizedColor,
      isCustom: true,
    };

    const updatedCategories = [...categoriesRef.current, newCategory];
    categoriesRef.current = updatedCategories;
    setCategories(updatedCategories);
    await AsyncStorage.setItem(CATEGORIES_STORAGE_KEY, JSON.stringify(updatedCategories));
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

    const updatedCategory: Category = {
      ...existing,
      label: label.trim(),
      icon,
      iconType: resolvedIconType,
      color: normalizedColor,
    };

    const updatedCategories = categoriesRef.current.map(c =>
      c.id === id ? updatedCategory : c
    );
    categoriesRef.current = updatedCategories;
    setCategories(updatedCategories);
    await AsyncStorage.setItem(CATEGORIES_STORAGE_KEY, JSON.stringify(updatedCategories));
    return updatedCategory;
  };

  const deleteCategory = async (id: string) => {
    // Restrict deleting default categories
    if (!categoriesRef.current.find(c => c.id === id)?.isCustom) return;

    const updatedCategories = categoriesRef.current.filter(c => c.id !== id);
    categoriesRef.current = updatedCategories;
    setCategories(updatedCategories);
    await AsyncStorage.setItem(CATEGORIES_STORAGE_KEY, JSON.stringify(updatedCategories));

    // Update goals that utilized this deleted category to fallback to 'personal'
    const updatedGoals = goalsRef.current.map(goal => 
      goal.category === id ? { ...goal, category: 'personal' } : goal
    );
    await updateGoalsState(updatedGoals);
  };

  const importBackupData = async (
    payload: GoalBackupPayload,
    mode: ImportDataMode,
  ): Promise<ImportDataResult> => {
    const importedCategories = payload.data.categories;
    const importedGoals = payload.data.goals;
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
      setWeekendDaysState(nextWeekendDays);
    }

    await AsyncStorage.multiSet([
      [CATEGORIES_STORAGE_KEY, JSON.stringify(nextCategories)],
      [GOALS_STORAGE_KEY, JSON.stringify(nextGoals)],
      [STREAK_STORAGE_KEY, nextLongest.toString()],
      [DEFAULT_GOALS_SEEDED_KEY, 'true'],
      ...(nextWeekendDays
        ? [[WEEKEND_DAYS_STORAGE_KEY, JSON.stringify(nextWeekendDays)] as [string, string]]
        : []),
    ]);

    calculateStreak(nextGoals, nextLongest);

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
    setWeekendDaysState(normalized);
    await AsyncStorage.setItem(WEEKEND_DAYS_STORAGE_KEY, JSON.stringify(normalized));
  };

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
