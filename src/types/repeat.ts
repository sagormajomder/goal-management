export type RepeatUnit = 'day' | 'week' | 'month' | 'year';

export type MonthlyRepeatBy = 'day_of_month' | 'nth_weekday';

export type RepeatEndType = 'never' | 'on_date' | 'after_count';

/**
 * When `endType === 'after_count'`:
 * - 'scheduled': Ends after N scheduled calendar occurrences (Google Calendar style).
 * - 'completions': Ends once the user has completed the goal N times (from startDateKey).
 */
export type RepeatEndCountMode = 'scheduled' | 'completions';

/**
 * 1..4 for 1st–4th weekday of the month, or -1 for the last weekday of the month.
 */
export type MonthWeekOrdinal = 1 | 2 | 3 | 4 | -1;

/**
 * Google Calendar-style repeat configuration for Repeat goals.
 * Weekday numbers match WEEKDAY_OPTIONS / expo-notifications:
 * 1 = Sunday, 2 = Monday, ..., 7 = Saturday
 */
export interface RepeatConfig {
  interval: number; // >= 1 (e.g., 1 = every, 2 = every 2, 3 = every 3)
  unit: RepeatUnit;
  startDateKey: string; // YYYY-MM-DD local anchor date
  weekdays?: number[]; // 1..7 when unit === 'week'
  monthlyBy?: MonthlyRepeatBy; // when unit === 'month'
  monthDay?: number; // 1..31, or -1 for last day of month (when monthlyBy === 'day_of_month')
  monthWeekday?: number; // 1..7 when monthlyBy === 'nth_weekday'
  monthWeekOrdinal?: MonthWeekOrdinal; // 1..4 or -1 when monthlyBy === 'nth_weekday'
  endType: RepeatEndType;
  endDateKey?: string; // YYYY-MM-DD inclusive when endType === 'on_date'
  endAfterCount?: number; // >= 1 when endType === 'after_count'
  endCountMode?: RepeatEndCountMode; // defaults to 'scheduled'
}

export interface RepeatPreset {
  id: string;
  label: string;
  buildConfig: (startDateKey: string, anchorDate: Date) => RepeatConfig;
}
