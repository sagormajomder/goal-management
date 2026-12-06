export type ReminderFrequency = 'once' | 'daily' | 'weekly' | 'monthly';

export const MAX_REMINDERS_PER_GOAL = 10;

/**
 * Weekday numbers match expo-notifications WeeklyTriggerInput:
 * 1 = Sunday, 2 = Monday, ..., 7 = Saturday
 */
export interface GoalReminder {
  id: string;
  enabled: boolean;
  frequency: ReminderFrequency;
  hour: number; // 0-23
  minute: number; // 0-59
  dateKey?: string; // YYYY-MM-DD local date for 'once'
  weekdays?: number[]; // 1..7 for 'weekly'
  monthDay?: number; // 1..31 for 'monthly' (auto-adjusts to month end in shorter months)
  matchRepeatSchedule?: boolean; // When true on Repeat goals, fires on RepeatConfig dates
  offsetDays?: number; // 0 = on scheduled day, 1 = 1 day before, 7 = 1 week before, etc.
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
  { value: 'monthly', label: 'Monthly', description: '1st–31st (auto-adjusts)' },
];

export interface ReminderOffsetPreset {
  days: number;
  label: string;
  shortLabel: string;
}

export const REMINDER_OFFSET_PRESETS: ReminderOffsetPreset[] = [
  { days: 0, label: 'On day', shortLabel: 'On day' },
  { days: 1, label: '1 day before', shortLabel: '1d before' },
  { days: 2, label: '2 days before', shortLabel: '2d before' },
  { days: 3, label: '3 days before', shortLabel: '3d before' },
  { days: 7, label: '1 week before', shortLabel: '1w before' },
  { days: 14, label: '2 weeks before', shortLabel: '2w before' },
];
