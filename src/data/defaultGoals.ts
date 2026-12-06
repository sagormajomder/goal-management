import type { Goal } from '../context/GoalContext';
import type { RepeatConfig } from '../types/repeat';
import { createDefaultRepeatConfig } from '../utils/repeatSchedule';

interface DefaultGoalTemplate {
  id: string;
  title: string;
  description: string;
  priority: Goal['priority'];
  category: string;
  isRecurring: boolean;
  weekdaysOnly?: boolean;
}

const DEFAULT_GOAL_TEMPLATES: DefaultGoalTemplate[] = [
  {
    id: 'starter_hydrate_daily',
    title: 'Drink 8 Glasses of Water',
    description:
      'Stay hydrated throughout the day—one glass in the morning, before meals, and after exercise.',
    priority: 'high',
    category: 'health',
    isRecurring: true,
  },
  {
    id: 'starter_set_priorities',
    title: 'Plan Your Weekly Top 3 Goals',
    description:
      'Explore your goals list, fine-tune priorities, and set a reminder that matches your routine.',
    priority: 'high',
    category: 'personal',
    isRecurring: false,
  },
  {
    id: 'starter_deep_focus',
    title: '30-Min Deep Focus Session',
    description:
      'Silence distractions and dedicate 30 uninterrupted minutes to your highest-impact task.',
    priority: 'medium',
    category: 'work',
    isRecurring: true,
    weekdaysOnly: true,
  },
  {
    id: 'starter_monthly_budget',
    title: 'Review Monthly Budget & Savings',
    description:
      'Audit recurring expenses and set a realistic savings milestone for this month.',
    priority: 'medium',
    category: 'finance',
    isRecurring: false,
  },
  {
    id: 'starter_daily_reading',
    title: 'Read 15 Pages Before Bed',
    description:
      'Build a calm evening habit and keep your daily learning streak growing.',
    priority: 'low',
    category: 'personal',
    isRecurring: true,
  },
  {
    id: 'starter_meal_prep',
    title: 'Organize Healthy Meal Plan',
    description:
      'Pick 3 quick nutritious meals and prepare a clean grocery checklist for busy weekdays.',
    priority: 'low',
    category: 'health',
    isRecurring: false,
  },
];

/**
 * Generates starter one-time and repeat goals stamped with the user's first-install date.
 */
export function createDefaultGoals(installDate: Date = new Date()): Goal[] {
  const createdAt = installDate.toISOString();

  return DEFAULT_GOAL_TEMPLATES.map((template) => {
    let repeatConfig: RepeatConfig | undefined;
    if (template.isRecurring) {
      const base = createDefaultRepeatConfig(installDate);
      repeatConfig = template.weekdaysOnly
        ? {
            ...base,
            interval: 1,
            unit: 'week',
            weekdays: [2, 3, 4, 5, 6],
          }
        : base;
    }

    return {
      id: template.id,
      title: template.title,
      description: template.description,
      completed: false,
      priority: template.priority,
      category: template.category,
      createdAt,
      isRecurring: template.isRecurring,
      hasRecurringHistory: template.isRecurring,
      ...(repeatConfig ? { repeatConfig } : {}),
      completedDates: [],
    };
  });
}
