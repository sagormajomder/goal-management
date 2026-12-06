export type ReminderFrequency = 'once' | 'daily' | 'weekly' | 'monthly';

/**
 * Weekday numbers match expo-notifications WeeklyTriggerInput:
 * 1 = Sunday, 2 = Monday, ..., 7 = Saturday
 */
export interface GoalReminder {
  enabled: boolean;
  frequency: ReminderFrequency;
  hour: number; // 0-23
  minute: number; // 0-59
  dateKey?: string; // YYYY-MM-DD local date for 'once'
  weekdays?: number[]; // 1..7 for 'weekly'
  monthDay?: number; // 1..28 for 'monthly'
  matchRepeatSchedule?: boolean; // When true on Repeat goals, fires on RepeatConfig dates
  note?: string; // Optional custom reminder body text
  notificationIds?: string[]; // Active OS scheduled notification IDs
}

export interface WeekdayOption {
  value: number; // 1..7
  shortLabel: string;
  letter: string;
}

export const WEEKDAY_OPTIONS: WeekdayOption[] = [
  { value: 1, shortLabel: 'Sun', letter: 'S' },
  { value: 2, shortLabel: 'Mon', letter: 'M' },
  { value: 3, shortLabel: 'Tue', letter: 'T' },
  { value: 4, shortLabel: 'Wed', letter: 'W' },
  { value: 5, shortLabel: 'Thu', letter: 'T' },
  { value: 6, shortLabel: 'Fri', letter: 'F' },
  { value: 7, shortLabel: 'Sat', letter: 'S' },
];

export const REMINDER_FREQUENCIES: {
  value: ReminderFrequency;
  label: string;
  description: string;
}[] = [
  { value: 'once', label: 'Once', description: 'Single date & time' },
  { value: 'daily', label: 'Daily', description: 'Every day' },
  { value: 'weekly', label: 'Weekly', description: 'Specific days' },
  { value: 'monthly', label: 'Monthly', description: 'Monthly date' },
];
