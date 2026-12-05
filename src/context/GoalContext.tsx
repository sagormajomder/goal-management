import React, { createContext, useContext, useState, useEffect, useRef } from 'react';
import { AppState } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { parseValidDate, toLocalDateKey } from '../utils/dateUtils';
import {
  CategoryIconType,
  isEmojiIcon,
  normalizeHexColor,
} from '../utils/categoryAppearance';
import { GoalReminder } from '../types/reminder';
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
  logRecurringCompletion: (id: string, timestamp?: string) => Promise<void>;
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

  useEffect(() => {
    goalsRef.current = goals;
  }, [goals]);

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
          loadedGoals = parsedGoals.map(g => {
            if (g.isRecurring) {
              const doneToday = g.completedDates?.some(d => getLocalDateString(d) === todayStr);
              return { ...g, completed: !!doneToday };
            }
            return g;
          });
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
      const refreshedGoals = goalsRef.current.map((g) => {
        if (!g.isRecurring) return g;
        const doneToday = Boolean(
          g.completedDates?.some((d) => getLocalDateString(d) === todayStr),
        );
        return { ...g, completed: doneToday };
      });
      setGoals(refreshedGoals);
      calculateStreak(refreshedGoals, longestStreakRef.current);
    });

    return () => subscription.remove();
  }, []);

  // Compute timezone-safe streak based on completion calendar dates
  const calculateStreak = (allGoals: Goal[], currentMaxLongest: number) => {
    const completedDates = new Set<string>();
    
    allGoals.forEach(g => {
      if (g.completedDates) {
        g.completedDates.forEach(d => {
          const dateKey = getLocalDateString(d);
          if (dateKey) completedDates.add(dateKey);
        });
      }
    });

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
    setGoals(newGoals);
    await AsyncStorage.setItem(GOALS_STORAGE_KEY, JSON.stringify(newGoals));
    calculateStreak(newGoals, longestStreakRef.current);
  };

  const getCategoryLabel = (categoryId: string) =>
    categories.find(c => c.id === categoryId)?.label ?? 'Personal';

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

    const updatedGoals = [...goals, finalGoal];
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
    const existingGoal = goals.find(goal => goal.id === id);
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

    const updatedGoals = goals.map(goal => (goal.id === id ? updatedGoal : goal));
    await updateGoalsState(updatedGoals);
    return { goal: updatedGoal, notificationStatus };
  };

  const deleteGoal = async (id: string) => {
    const target = goals.find(goal => goal.id === id);
    if (target?.reminder?.notificationIds?.length) {
      await cancelGoalNotificationsAsync(target.reminder.notificationIds);
    }
    const updatedGoals = goals.filter(goal => goal.id !== id);
    await updateGoalsState(updatedGoals);
  };

  const toggleComplete = async (id: string) => {
    const todayStr = getLocalDateString();
    const targetGoal = goals.find(g => g.id === id);
    if (!targetGoal) return;

    let updatedTarget: Goal | null = null;

    const updatedGoals = goals.map(goal => {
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
      const resolvedGoal = updatedTarget as Goal;
      if (resolvedGoal.completed && resolvedGoal.reminder?.notificationIds?.length) {
        await cancelGoalNotificationsAsync(resolvedGoal.reminder.notificationIds);
        const clearedGoal: Goal = {
          ...resolvedGoal,
          reminder: {
            ...resolvedGoal.reminder,
            notificationIds: [],
          },
        };
        await updateGoalsState(
          updatedGoals.map(g => (g.id === id ? clearedGoal : g)),
        );
        return;
      }

      if (!resolvedGoal.completed && resolvedGoal.reminder?.enabled) {
        await cancelGoalNotificationsAsync(resolvedGoal.reminder.notificationIds);
        const result = await scheduleGoalNotificationsAsync(
          resolvedGoal,
          getCategoryLabel(resolvedGoal.category),
        );
        const rescheduledGoal: Goal = {
          ...resolvedGoal,
          reminder: {
            ...resolvedGoal.reminder,
            notificationIds: result.notificationIds,
          },
        };
        await updateGoalsState(
          updatedGoals.map(g => (g.id === id ? rescheduledGoal : g)),
        );
        return;
      }
    }

    await updateGoalsState(updatedGoals);
  };

  // Add multiple completion instances for recurring tasks
  const logRecurringCompletion = async (id: string, timestamp?: string) => {
    const logTime = timestamp || new Date().toISOString();
    const todayStr = getLocalDateString();

    const updatedGoals = goals.map(goal => {
      if (goal.id === id && goal.isRecurring) {
        const completedDates = [...(goal.completedDates || []), logTime];
        const doneToday = completedDates.some(d => getLocalDateString(d) === todayStr);
        return {
          ...goal,
          completedDates,
          completed: doneToday
        };
      }
      return goal;
    });

    await updateGoalsState(updatedGoals);
  };

  // Delete specific completion event
  const deleteRecurringCompletion = async (id: string, completionIndex: number) => {
    const todayStr = getLocalDateString();

    const updatedGoals = goals.map(goal => {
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

        return {
          ...goal,
          completedDates,
          completed: doneToday
        };
      }
      return goal;
    });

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

    const updatedCategories = [...categories, newCategory];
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
    const existing = categories.find(c => c.id === id);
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

    const updatedCategories = categories.map(c =>
      c.id === id ? updatedCategory : c
    );
    setCategories(updatedCategories);
    await AsyncStorage.setItem(CATEGORIES_STORAGE_KEY, JSON.stringify(updatedCategories));
    return updatedCategory;
  };

  const deleteCategory = async (id: string) => {
    // Restrict deleting default categories
    if (!categories.find(c => c.id === id)?.isCustom) return;

    const updatedCategories = categories.filter(c => c.id !== id);
    setCategories(updatedCategories);
    await AsyncStorage.setItem(CATEGORIES_STORAGE_KEY, JSON.stringify(updatedCategories));

    // Update goals that utilized this deleted category to fallback to 'personal'
    const updatedGoals = goals.map(goal => 
      goal.category === id ? { ...goal, category: 'personal' } : goal
    );
    await updateGoalsState(updatedGoals);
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
      logRecurringCompletion,
      deleteRecurringCompletion,
      addCategory,
      editCategory,
      deleteCategory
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
