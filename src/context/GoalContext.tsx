import React, { createContext, useContext, useState, useEffect } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  CategoryIconType,
  isEmojiIcon,
  normalizeHexColor,
} from '../utils/categoryAppearance';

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
}

interface GoalContextType {
  goals: Goal[];
  categories: Category[];
  currentStreak: number;
  longestStreak: number;
  loading: boolean;
  addGoal: (title: string, description: string, priority: Goal['priority'], categoryId: string, isRecurring: boolean) => Promise<void>;
  editGoal: (id: string, title: string, description: string, priority: Goal['priority'], categoryId: string, isRecurring: boolean) => Promise<void>;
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
  deleteCategory: (id: string) => Promise<void>;
}

const GoalContext = createContext<GoalContextType | undefined>(undefined);

const GOALS_STORAGE_KEY = '@goals_app_data_v2'; // Version 2 database key
const CATEGORIES_STORAGE_KEY = '@categories_app_data';
const STREAK_STORAGE_KEY = '@longest_streak_val_v2';

// Get local date string YYYY-MM-DD
const getLocalDateString = (isoString?: string) => {
  const date = isoString ? new Date(isoString) : new Date();
  const offset = date.getTimezoneOffset();
  const localDate = new Date(date.getTime() - (offset * 60 * 1000));
  return localDate.toISOString().split('T')[0];
};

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

  // Load database items on mount
  useEffect(() => {
    const loadData = async () => {
      try {
        const storedGoals = await AsyncStorage.getItem(GOALS_STORAGE_KEY);
        const storedCategories = await AsyncStorage.getItem(CATEGORIES_STORAGE_KEY);
        const storedLongest = await AsyncStorage.getItem(STREAK_STORAGE_KEY);

        let loadedCategories: Category[] = DEFAULT_CATEGORIES;
        if (storedCategories) {
          loadedCategories = JSON.parse(storedCategories);
          setCategories(loadedCategories);
        }

        let loadedGoals: Goal[] = [];
        const todayStr = getLocalDateString();
        
        if (storedGoals) {
          loadedGoals = JSON.parse(storedGoals);
          // For recurring goals, dynamically evaluate if completed today
          loadedGoals = loadedGoals.map(g => {
            if (g.isRecurring) {
              const doneToday = g.completedDates?.some(d => getLocalDateString(d) === todayStr);
              return { ...g, completed: !!doneToday };
            }
            return g;
          });
          setGoals(loadedGoals);
        }

        if (storedLongest) {
          setLongestStreak(parseInt(storedLongest, 10));
        }

        calculateStreak(loadedGoals, storedLongest ? parseInt(storedLongest, 10) : 0);
      } catch (error) {
        console.error('Failed to load data:', error);
      } finally {
        setLoading(false);
      }
    };

    loadData();
  }, []);

  // Compute timezone-safe streak based on completion calendar dates
  const calculateStreak = (allGoals: Goal[], currentMaxLongest: number) => {
    const completedDates = new Set<string>();
    
    allGoals.forEach(g => {
      if (g.completedDates) {
        g.completedDates.forEach(d => {
          completedDates.add(getLocalDateString(d));
        });
      }
    });

    if (completedDates.size === 0) {
      setCurrentStreak(0);
      return;
    }

    const todayStr = getLocalDateString();
    
    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);
    const yesterdayStr = getLocalDateString(yesterday.toISOString());

    const hasCompletedToday = completedDates.has(todayStr);
    const hasCompletedYesterday = completedDates.has(yesterdayStr);

    if (!hasCompletedToday && !hasCompletedYesterday) {
      setCurrentStreak(0);
      return;
    }

    let streakCount = 0;
    let checkDate = new Date();
    
    if (!hasCompletedToday && hasCompletedYesterday) {
      checkDate.setDate(checkDate.getDate() - 1);
    }

    while (true) {
      const checkStr = getLocalDateString(checkDate.toISOString());
      if (completedDates.has(checkStr)) {
        streakCount++;
        checkDate.setDate(checkDate.getDate() - 1);
      } else {
        break;
      }
    }

    setCurrentStreak(streakCount);

    if (streakCount > currentMaxLongest) {
      setLongestStreak(streakCount);
      AsyncStorage.setItem(STREAK_STORAGE_KEY, streakCount.toString());
    }
  };

  const updateGoalsState = async (newGoals: Goal[]) => {
    setGoals(newGoals);
    await AsyncStorage.setItem(GOALS_STORAGE_KEY, JSON.stringify(newGoals));
    calculateStreak(newGoals, longestStreak);
  };

  const addGoal = async (
    title: string,
    description: string,
    priority: Goal['priority'],
    categoryId: string,
    isRecurring: boolean
  ) => {
    const newGoal: Goal = {
      id: Math.random().toString(36).substring(2, 9),
      title: title.trim(),
      description: description.trim(),
      completed: false,
      priority,
      category: categoryId,
      createdAt: new Date().toISOString(),
      isRecurring,
      hasRecurringHistory: isRecurring,
      completedDates: []
    };

    const updatedGoals = [...goals, newGoal];
    await updateGoalsState(updatedGoals);
  };

  const editGoal = async (
    id: string,
    title: string,
    description: string,
    priority: Goal['priority'],
    categoryId: string,
    isRecurring: boolean
  ) => {
    const updatedGoals = goals.map(goal => {
      if (goal.id === id) {
        const wasRecurring = goal.isRecurring;
        let completedDates = goal.completedDates || [];
        const hasRecurringHistory = Boolean(
          goal.hasRecurringHistory ||
            wasRecurring ||
            isRecurring ||
            completedDates.length > 1
        );

        if (!wasRecurring && isRecurring) {
          // Converted standard to recurring: preserve existing completion timestamps
          completedDates =
            goal.completed && completedDates.length === 0
              ? [new Date().toISOString()]
              : completedDates;
        }
        // When converting recurring -> standard, preserve full completedDates history

        const todayStr = getLocalDateString();
        const doneToday = isRecurring 
          ? completedDates.some(d => getLocalDateString(d) === todayStr)
          : goal.completed;

        return {
          ...goal,
          title: title.trim(),
          description: description.trim(),
          priority,
          category: categoryId,
          isRecurring,
          hasRecurringHistory,
          completedDates,
          completed: doneToday
        };
      }
      return goal;
    });
    
    await updateGoalsState(updatedGoals);
  };

  const deleteGoal = async (id: string) => {
    const updatedGoals = goals.filter(goal => goal.id !== id);
    await updateGoalsState(updatedGoals);
  };

  const toggleComplete = async (id: string) => {
    const todayStr = getLocalDateString();
    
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

        return {
          ...goal,
          completed: nextCompleted,
          completedDates
        };
      }
      return goal;
    });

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
      id: `cat_${Math.random().toString(36).substring(2, 9)}`,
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
