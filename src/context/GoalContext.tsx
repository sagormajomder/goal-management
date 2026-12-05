import React, { createContext, useContext, useState, useEffect, useRef } from 'react';
import { AppState } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  collectCompletedDateKeys,
  parseValidDate,
  toLocalDateKey,
} from '../utils/dateUtils';
import {
  CategoryIconType,
  isEmojiIcon,
  normalizeHexColor,
} from '../utils/categoryAppearance';
import { GoalReminder } from '../types/reminder';
import type { GoalBackupPayload } from '../utils/dataBackup';
import { createDefaultGoals } from '../data/defaultGoals';
import {
  cancelGoalNotificationsAsync,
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
  completed: boolean; // For standard: toggled. For recurring: dynamically calculated as "completed today"
  priority: 'low' | 'medium' | 'high';
  category: string; // ID of the Category
  createdAt: string;
  isRecurring: boolean;
  hasRecurringHistory?: boolean;
  completedDates: string[]; // ISO timestamps of completions
  reminder?: GoalReminder;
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
}

interface GoalContextType {
  goals: Goal[];
  categories: Category[];
  currentStreak: number;
  longestStreak: number;
  loading: boolean;
  addGoal: (
    title: string,
    description: string,
    priority: Goal['priority'],
    categoryId: string,
    isRecurring: boolean,
    reminder?: GoalReminder,
  ) => Promise<GoalMutationResult>;
  editGoal: (
    id: string,
    title: string,
    description: string,
    priority: Goal['priority'],
    categoryId: string,
    isRecurring: boolean,
    reminder?: GoalReminder,
  ) => Promise<GoalMutationResult | undefined>;
  deleteGoal: (id: string) => Promise<void>;
  toggleComplete: (id: string) => Promise<void>;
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
}

const GoalContext = createContext<GoalContextType | undefined>(undefined);

const GOALS_STORAGE_KEY = '@goals_app_data_v2'; // Version 2 database key
const CATEGORIES_STORAGE_KEY = '@categories_app_data';
const STREAK_STORAGE_KEY = '@longest_streak_val_v2';
const DEFAULT_GOALS_SEEDED_KEY = '@default_goals_seeded_v1';
const INSTALL_DATE_KEY = '@app_install_date_v1';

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
  const [currentStreak, setCurrentStreak] = useState<number>(0);
  const [longestStreak, setLongestStreak] = useState<number>(0);
  const [loading, setLoading] = useState<boolean>(true);
  const longestStreakRef = useRef<number>(0);
  const lastSyncedDateRef = useRef<string>(toLocalDateKey(new Date()));
  const goalsRef = useRef<Goal[]>([]);
  const categoriesRef = useRef<Category[]>(DEFAULT_CATEGORIES);

  useEffect(() => {
    goalsRef.current = goals;
  }, [goals]);

  useEffect(() => {
    categoriesRef.current = categories;
  }, [categories]);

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
        ] = await Promise.all([
          AsyncStorage.getItem(GOALS_STORAGE_KEY),
          AsyncStorage.getItem(CATEGORIES_STORAGE_KEY),
          AsyncStorage.getItem(STREAK_STORAGE_KEY),
          AsyncStorage.getItem(DEFAULT_GOALS_SEEDED_KEY),
          AsyncStorage.getItem(INSTALL_DATE_KEY),
        ]);

        const parsedCategories = safeParseArray<Category>(storedCategories);
        if (parsedCategories && parsedCategories.length > 0) {
          setCategories(parsedCategories);
        }

        let loadedGoals: Goal[] = [];
        const todayStr = toLocalDateKey(new Date());
        lastSyncedDateRef.current = todayStr;
        const parsedGoals = safeParseArray<Goal>(storedGoals);

        if (parsedGoals !== null) {
          // For recurring goals, dynamically evaluate if completed today
          loadedGoals = refreshRecurringGoalsForDate(parsedGoals, todayStr);
          goalsRef.current = loadedGoals;
          setGoals(loadedGoals);

          if (hasSeededDefaults !== 'true') {
            await AsyncStorage.setItem(DEFAULT_GOALS_SEEDED_KEY, 'true');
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
      } catch (error) {
        console.error('Failed to load data:', error);
      } finally {
        setLoading(false);
      }
    };

    loadData();
  }, []);

  // Refresh recurring goal daily status & streaks when app resumes on a new calendar day
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (nextState) => {
      if (nextState !== 'active') return;
      const todayStr = toLocalDateKey(new Date());
      if (todayStr === lastSyncedDateRef.current) return;

      lastSyncedDateRef.current = todayStr;
      const refreshedGoals = refreshRecurringGoalsForDate(goalsRef.current, todayStr);
      goalsRef.current = refreshedGoals;
      setGoals(refreshedGoals);
      calculateStreak(refreshedGoals, longestStreakRef.current);
    });

    return () => subscription.remove();
  }, []);

  // Compute timezone-safe streak based on completion calendar dates
  const calculateStreak = (allGoals: Goal[], currentMaxLongest: number) => {
    const completedDates = collectCompletedDateKeys(allGoals);

    if (completedDates.size === 0) {
      setCurrentStreak(0);
      return;
    }

    const todayStr = toLocalDateKey(new Date());
    
    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);
    const yesterdayStr = toLocalDateKey(yesterday);

    const hasCompletedToday = completedDates.has(todayStr);
    const hasCompletedYesterday = completedDates.has(yesterdayStr);

    if (!hasCompletedToday && !hasCompletedYesterday) {
      setCurrentStreak(0);
      return;
    }

    let streakCount = 0;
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

    setCurrentStreak(streakCount);

    const bestMax = Math.max(currentMaxLongest, longestStreakRef.current);
    if (streakCount > bestMax) {
      longestStreakRef.current = streakCount;
      setLongestStreak(streakCount);
      AsyncStorage.setItem(STREAK_STORAGE_KEY, streakCount.toString()).catch(() => {});
    }
  };

  const updateGoalsState = async (newGoals: Goal[]) => {
    goalsRef.current = newGoals;
    setGoals(newGoals);
    await AsyncStorage.setItem(GOALS_STORAGE_KEY, JSON.stringify(newGoals));
    calculateStreak(newGoals, longestStreakRef.current);
  };

  const getCategoryLabel = (categoryId: string) =>
    categoriesRef.current.find(c => c.id === categoryId)?.label ?? 'Personal';

  const syncOneTimeGoalReminder = async (goal: Goal): Promise<Goal> => {
    if (goal.isRecurring) return goal;

    if (goal.completed && goal.reminder?.notificationIds?.length) {
      await cancelGoalNotificationsAsync(goal.reminder.notificationIds);
      return {
        ...goal,
        reminder: {
          ...goal.reminder,
          notificationIds: [],
        },
      };
    }

    if (!goal.completed && goal.reminder?.enabled) {
      await cancelGoalNotificationsAsync(goal.reminder.notificationIds);
      const result = await scheduleGoalNotificationsAsync(
        goal,
        getCategoryLabel(goal.category),
      );
      return {
        ...goal,
        reminder: {
          ...goal.reminder,
          notificationIds: result.notificationIds,
        },
      };
    }

    return goal;
  };

  const sanitizeReminder = (reminder?: GoalReminder): GoalReminder | undefined => {
    if (!reminder || !reminder.enabled) return undefined;
    return {
      ...reminder,
      enabled: true,
      note: reminder.note?.trim() || undefined,
      notificationIds: reminder.notificationIds ?? [],
    };
  };

  const addGoal = async (
    title: string,
    description: string,
    priority: Goal['priority'],
    categoryId: string,
    isRecurring: boolean,
    reminder?: GoalReminder,
  ): Promise<GoalMutationResult> => {
    const baseGoal: Goal = {
      id: createUniqueId(),
      title: title.trim(),
      description: description.trim(),
      completed: false,
      priority,
      category: categoryId,
      createdAt: new Date().toISOString(),
      isRecurring,
      hasRecurringHistory: isRecurring,
      completedDates: [],
      reminder: sanitizeReminder(reminder),
    };

    let notificationStatus: ScheduleGoalResult | undefined;
    let finalGoal = baseGoal;

    if (baseGoal.reminder?.enabled) {
      notificationStatus = await scheduleGoalNotificationsAsync(
        baseGoal,
        getCategoryLabel(categoryId),
      );
      finalGoal = {
        ...baseGoal,
        reminder: {
          ...baseGoal.reminder,
          notificationIds: notificationStatus.notificationIds,
        },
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
    reminder?: GoalReminder,
  ): Promise<GoalMutationResult | undefined> => {
    const existingGoal = goalsRef.current.find(goal => goal.id === id);
    if (!existingGoal) return undefined;

    await cancelGoalNotificationsAsync(existingGoal.reminder?.notificationIds);

    const wasRecurring = existingGoal.isRecurring;
    let completedDates = existingGoal.completedDates || [];
    const hasRecurringHistory = Boolean(
      existingGoal.hasRecurringHistory ||
        wasRecurring ||
        isRecurring ||
        completedDates.length > 1,
    );

    if (!wasRecurring && isRecurring) {
      // Converted standard to recurring: preserve existing completion timestamps
      completedDates =
        existingGoal.completed && completedDates.length === 0
          ? [new Date().toISOString()]
          : completedDates;
    }

    const todayStr = getLocalDateString();
    const doneToday = isRecurring
      ? completedDates.some(d => getLocalDateString(d) === todayStr)
      : existingGoal.completed;

    const cleanReminder = sanitizeReminder(reminder);
    let updatedGoal: Goal = {
      ...existingGoal,
      title: title.trim(),
      description: description.trim(),
      priority,
      category: categoryId,
      isRecurring,
      hasRecurringHistory,
      completedDates,
      completed: doneToday,
      reminder: cleanReminder,
    };

    let notificationStatus: ScheduleGoalResult | undefined;
    if (updatedGoal.reminder?.enabled) {
      notificationStatus = await scheduleGoalNotificationsAsync(
        updatedGoal,
        getCategoryLabel(categoryId),
      );
      updatedGoal = {
        ...updatedGoal,
        reminder: {
          ...updatedGoal.reminder,
          notificationIds: notificationStatus.notificationIds,
        },
      };
    }

    const updatedGoals = goalsRef.current.map(goal => (goal.id === id ? updatedGoal : goal));
    await updateGoalsState(updatedGoals);
    return { goal: updatedGoal, notificationStatus };
  };

  const deleteGoal = async (id: string) => {
    const target = goalsRef.current.find(goal => goal.id === id);
    if (target?.reminder?.notificationIds?.length) {
      await cancelGoalNotificationsAsync(target.reminder.notificationIds);
    }
    const updatedGoals = goalsRef.current.filter(goal => goal.id !== id);
    await updateGoalsState(updatedGoals);
  };

  const toggleComplete = async (id: string) => {
    const todayStr = getLocalDateString();
    const targetGoal = goalsRef.current.find(g => g.id === id);
    if (!targetGoal) return;

    let updatedTarget: Goal | null = null;

    const updatedGoals = goalsRef.current.map(goal => {
      if (goal.id === id) {
        let completedDates = goal.completedDates || [];
        let nextCompleted = !goal.completed;

        if (goal.isRecurring) {
          if (goal.completed) {
            // Uncomplete today: remove today's entries
            completedDates = completedDates.filter(d => getLocalDateString(d) !== todayStr);
            nextCompleted = false;
          } else {
            // Complete today: add current timestamp
            completedDates = [...completedDates, new Date().toISOString()];
            nextCompleted = true;
          }
        } else if (goal.hasRecurringHistory || completedDates.length > 1) {
          // Converted back to standard from recurring: preserve past history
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
        };
        return updatedTarget;
      }
      return goal;
    });

    // For one-time goals, cancel pending notifications when completed and reschedule if reopened
    if (updatedTarget && !(updatedTarget as Goal).isRecurring) {
      const syncedGoal = await syncOneTimeGoalReminder(updatedTarget as Goal);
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

    if (
      updatedTarget &&
      !(updatedTarget as Goal).isRecurring &&
      (updatedTarget as Goal).completed !== previousGoal.completed
    ) {
      const syncedGoal = await syncOneTimeGoalReminder(updatedTarget as Goal);
      if (syncedGoal !== updatedTarget) {
        await updateGoalsState(
          updatedGoals.map(g => (g.id === id ? syncedGoal : g)),
        );
        return;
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
        currentGoals.map((g) => cancelGoalNotificationsAsync(g.reminder?.notificationIds)),
      );
    }

    const scheduleImportedGoal = async (rawGoal: Goal): Promise<{
      goal: Goal;
      scheduled: boolean;
    }> => {
      const safeCategory = validCategoryIds.has(rawGoal.category)
        ? rawGoal.category
        : 'personal';
      const baseGoal: Goal = {
        ...rawGoal,
        category: safeCategory,
      };

      if (baseGoal.reminder?.enabled && (baseGoal.isRecurring || !baseGoal.completed)) {
        const result = await scheduleGoalNotificationsAsync(
          baseGoal,
          categoryLabelById.get(safeCategory) ?? 'Personal',
        );
        return {
          goal: {
            ...baseGoal,
            reminder: {
              ...baseGoal.reminder,
              notificationIds: result.notificationIds,
            },
          },
          scheduled: result.notificationIds.length > 0,
        };
      }

      return { goal: baseGoal, scheduled: false };
    };

    let nextGoals: Goal[];
    let goalsAdded = 0;
    let goalsSkipped = 0;
    let remindersScheduled = 0;

    if (mode === 'replace') {
      const scheduledEntries = await Promise.all(
        importedGoals.map((g) => scheduleImportedGoal(g)),
      );
      nextGoals = scheduledEntries.map((entry) => {
        if (entry.scheduled) remindersScheduled++;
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
      const scheduledEntries = await Promise.all(
        goalsToAdd.map((g) => scheduleImportedGoal(g)),
      );
      const preparedNewGoals = scheduledEntries.map((entry) => {
        if (entry.scheduled) remindersScheduled++;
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

    await AsyncStorage.multiSet([
      [CATEGORIES_STORAGE_KEY, JSON.stringify(nextCategories)],
      [GOALS_STORAGE_KEY, JSON.stringify(nextGoals)],
      [STREAK_STORAGE_KEY, nextLongest.toString()],
      [DEFAULT_GOALS_SEEDED_KEY, 'true'],
    ]);

    calculateStreak(nextGoals, nextLongest);

    return {
      goalsAdded,
      goalsSkipped,
      categoriesAdded,
      totalGoals: nextGoals.length,
      remindersScheduled,
    };
  };

  return (
    <GoalContext.Provider value={{
      goals,
      categories,
      currentStreak,
      longestStreak,
      loading,
      addGoal,
      editGoal,
      deleteGoal,
      toggleComplete,
      deleteRecurringCompletion,
      addCategory,
      editCategory,
      deleteCategory,
      importBackupData,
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
