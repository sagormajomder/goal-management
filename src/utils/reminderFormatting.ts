import { GoalReminder, WEEKDAY_OPTIONS } from '../types/reminder';
import type { RepeatConfig } from '../types/repeat';
import { toLocalDateKey } from './dateUtils';
import {
  DEFAULT_WEEKEND_DAYS,
  formatRepeatCompact,
  getUpcomingScheduledDateKeys,
  getWeekdayDaysFromWeekends,
  normalizeWeekendDays,
} from './repeatSchedule';

/**
 * Formats 24-hour time as a clean 12-hour string like "9:05 AM".
 */
export function formatTime12h(hour: number, minute: number): string {
  const safeHour = Math.max(0, Math.min(23, Math.floor(hour)));
  const safeMinute = Math.max(0, Math.min(59, Math.floor(minute)));
  const period = safeHour >= 12 ? 'PM' : 'AM';
  const hour12 = safeHour % 12 === 0 ? 12 : safeHour % 12;
  const minStr = String(safeMinute).padStart(2, '0');
  return `${hour12}:${minStr} ${period}`;
}

/**
 * Parses a YYYY-MM-DD key into a local Date at the specified hour/minute.
 */
export function buildLocalDateTime(
  dateKey: string,
  hour: number,
  minute: number,
): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateKey);
  if (!match) return null;

  const year = Number(match[1]);
  const monthIndex = Number(match[2]) - 1;
  const day = Number(match[3]);

  const date = new Date(year, monthIndex, day, hour, minute, 0, 0);
  if (
    date.getFullYear() !== year ||
    date.getMonth() !== monthIndex ||
    date.getDate() !== day
  ) {
    return null;
  }
  return date;
}

/**
 * Adds `days` calendar days to a YYYY-MM-DD dateKey and returns the new dateKey.
 */
export function shiftDateKey(dateKey: string, days: number): string {
  const base = buildLocalDateTime(dateKey, 12, 0) ?? new Date();
  const next = new Date(
    base.getFullYear(),
    base.getMonth(),
    base.getDate() + days,
  );
  return toLocalDateKey(next);
}

/**
 * Formats a YYYY-MM-DD key relative to today (Today, Tomorrow, or short date).
 */
export function formatDateKeyLabel(
  dateKey: string,
  now: Date = new Date(),
): string {
  const todayKey = toLocalDateKey(now);
  const tomorrowKey = toLocalDateKey(
    new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1),
  );

  if (dateKey === todayKey) return 'Today';
  if (dateKey === tomorrowKey) return 'Tomorrow';

  const parsed = buildLocalDateTime(dateKey, 12, 0);
  if (!parsed) return dateKey;

  const sameYear = parsed.getFullYear() === now.getFullYear();
  return parsed.toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    ...(sameYear ? {} : { year: 'numeric' }),
  });
}

/**
 * Formats an ordinal day number like 1 -> "1st", 2 -> "2nd", 15 -> "15th".
 */
export function formatOrdinalDay(day: number): string {
  const mod100 = day % 100;
  if (mod100 >= 11 && mod100 <= 13) return `${day}th`;
  switch (day % 10) {
    case 1:
      return `${day}st`;
    case 2:
      return `${day}nd`;
    case 3:
      return `${day}rd`;
    default:
      return `${day}th`;
  }
}

/**
 * Formats selected weekdays (1..7) concisely.
 */
export function formatWeekdaysLabel(
  weekdays?: number[],
  weekendDays: number[] = DEFAULT_WEEKEND_DAYS,
): string {
  const uniqueSorted = Array.from(
    new Set((weekdays ?? []).filter((d) => d >= 1 && d <= 7)),
  ).sort((a, b) => a - b);

  if (uniqueSorted.length === 0) return 'No days selected';
  if (uniqueSorted.length === 7) return 'Every day';

  const normalizedWeekends = normalizeWeekendDays(weekendDays);
  const normalizedWeekdays = getWeekdayDaysFromWeekends(normalizedWeekends);

  const key = uniqueSorted.join(',');
  if (normalizedWeekdays.length > 0 && key === normalizedWeekdays.join(',')) {
    return 'Weekdays';
  }
  if (normalizedWeekends.length > 0 && key === normalizedWeekends.join(',')) {
    return 'Weekends';
  }

  return uniqueSorted
    .map(
      (day) =>
        WEEKDAY_OPTIONS.find((opt) => opt.value === day)?.shortLabel ?? '',
    )
    .filter(Boolean)
    .join(', ');
}

/**
 * Returns true if the reminder is a one-time schedule whose target time has passed.
 */
export function isReminderExpired(
  reminder?: GoalReminder,
  now: Date = new Date(),
): boolean {
  if (!reminder?.enabled || reminder.frequency !== 'once') return false;
  if (!reminder.dateKey) return true;
  const target = buildLocalDateTime(
    reminder.dateKey,
    reminder.hour,
    reminder.minute,
  );
  if (!target) return true;
  return target.getTime() <= now.getTime();
}

/**
 * Computes the next upcoming Date when this reminder will fire, or null if none.
 */
export function getNextReminderDate(
  reminder?: GoalReminder,
  now: Date = new Date(),
  repeatContext?: {
    repeatConfig?: RepeatConfig | null;
    hasEnded?: boolean;
  },
): Date | null {
  if (!reminder?.enabled) return null;
  if (repeatContext?.hasEnded) return null;

  const { frequency, hour, minute } = reminder;

  if (reminder.matchRepeatSchedule && repeatContext?.repeatConfig) {
    const todayKey = toLocalDateKey(now);
    const upcomingKeys = getUpcomingScheduledDateKeys(
      repeatContext.repeatConfig,
      todayKey,
      5,
      true,
    );
    for (const key of upcomingKeys) {
      const candidate = buildLocalDateTime(key, hour, minute);
      if (candidate && candidate.getTime() > now.getTime()) {
        return candidate;
      }
    }
    return null;
  }

  if (frequency === 'once') {
    if (!reminder.dateKey) return null;
    const target = buildLocalDateTime(reminder.dateKey, hour, minute);
    if (!target || target.getTime() <= now.getTime()) return null;
    return target;
  }

  if (frequency === 'daily') {
    const candidate = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate(),
      hour,
      minute,
      0,
      0,
    );
    if (candidate.getTime() <= now.getTime()) {
      candidate.setDate(candidate.getDate() + 1);
    }
    return candidate;
  }

  if (frequency === 'weekly') {
    const days = Array.from(
      new Set((reminder.weekdays ?? []).filter((d) => d >= 1 && d <= 7)),
    );
    if (days.length === 0) return null;

    for (let offset = 0; offset <= 7; offset++) {
      const candidate = new Date(
        now.getFullYear(),
        now.getMonth(),
        now.getDate() + offset,
        hour,
        minute,
        0,
        0,
      );
      const expoWeekday = candidate.getDay() + 1; // JS 0..6 -> Expo 1..7
      if (days.includes(expoWeekday) && candidate.getTime() > now.getTime()) {
        return candidate;
      }
    }
    return null;
  }

  if (frequency === 'monthly') {
    const targetDay = Math.max(1, Math.min(28, reminder.monthDay ?? 1));
    const thisMonthCandidate = new Date(
      now.getFullYear(),
      now.getMonth(),
      targetDay,
      hour,
      minute,
      0,
      0,
    );
    if (thisMonthCandidate.getTime() > now.getTime()) {
      return thisMonthCandidate;
    }
    return new Date(
      now.getFullYear(),
      now.getMonth() + 1,
      targetDay,
      hour,
      minute,
      0,
      0,
    );
  }

  return null;
}

/**
 * Returns a concise human-readable summary such as "Daily at 9:00 AM" or "Tomorrow, 6:00 PM".
 */
export function formatReminderSummary(
  reminder?: GoalReminder,
  now: Date = new Date(),
  repeatConfig?: RepeatConfig | null,
  weekendDays: number[] = DEFAULT_WEEKEND_DAYS,
): string {
  if (!reminder?.enabled) return 'Off';

  const timeStr = formatTime12h(reminder.hour, reminder.minute);

  if (reminder.matchRepeatSchedule) {
    if (repeatConfig) {
      return `${formatRepeatCompact(repeatConfig, weekendDays)} at ${timeStr}`;
    }
    return `Matches Repeat at ${timeStr}`;
  }

  switch (reminder.frequency) {
    case 'once': {
      const dateLabel = reminder.dateKey
        ? formatDateKeyLabel(reminder.dateKey, now)
        : 'Pick date';
      return `${dateLabel}, ${timeStr}`;
    }
    case 'daily':
      return `Daily at ${timeStr}`;
    case 'weekly': {
      const daysLabel = formatWeekdaysLabel(reminder.weekdays, weekendDays);
      if (daysLabel === 'Every day') return `Daily at ${timeStr}`;
      return `${daysLabel} at ${timeStr}`;
    }
    case 'monthly': {
      const dayNum = Math.max(1, Math.min(28, reminder.monthDay ?? 1));
      return `Monthly (${formatOrdinalDay(dayNum)}) at ${timeStr}`;
    }
    default:
      return timeStr;
  }
}

/**
 * Formats a compact badge string for goal list cards.
 */
export function formatReminderCompact(
  reminder?: GoalReminder,
  now: Date = new Date(),
  repeatConfig?: RepeatConfig | null,
  weekendDays: number[] = DEFAULT_WEEKEND_DAYS,
): string {
  if (!reminder?.enabled) return '';
  const timeStr = formatTime12h(reminder.hour, reminder.minute);

  if (reminder.matchRepeatSchedule) {
    if (repeatConfig) {
      return `${formatRepeatCompact(repeatConfig, weekendDays)} • ${timeStr}`;
    }
    return `Repeat • ${timeStr}`;
  }

  switch (reminder.frequency) {
    case 'once': {
      const dateLabel = reminder.dateKey
        ? formatDateKeyLabel(reminder.dateKey, now)
        : '';
      return dateLabel ? `${dateLabel} • ${timeStr}` : timeStr;
    }
    case 'daily':
      return `Daily • ${timeStr}`;
    case 'weekly': {
      const daysLabel = formatWeekdaysLabel(reminder.weekdays, weekendDays);
      return `${daysLabel} • ${timeStr}`;
    }
    case 'monthly': {
      const dayNum = Math.max(1, Math.min(28, reminder.monthDay ?? 1));
      return `${formatOrdinalDay(dayNum)} monthly • ${timeStr}`;
    }
  }
}

/**
 * Produces smart default reminder settings based on whether the goal is recurring.
 */
export function createDefaultReminder(
  isRecurring: boolean,
  now: Date = new Date(),
): GoalReminder {
  const tomorrow = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate() + 1,
  );
  const currentMonthDay = Math.min(28, now.getDate());
  const defaultWeekdays = [2, 4, 6]; // Mon, Wed, Fri

  if (isRecurring) {
    return {
      enabled: false,
      frequency: 'daily',
      matchRepeatSchedule: true,
      hour: 9,
      minute: 0,
      dateKey: toLocalDateKey(tomorrow),
      weekdays: defaultWeekdays,
      monthDay: currentMonthDay,
      note: '',
    };
  }

  // For one-time goals: if before 5 PM, default to Today at 6:00 PM; otherwise Tomorrow at 9:00 AM
  const canSuggestEveningToday = now.getHours() < 17;
  return {
    enabled: false,
    frequency: 'once',
    hour: canSuggestEveningToday ? 18 : 9,
    minute: 0,
    dateKey: toLocalDateKey(canSuggestEveningToday ? now : tomorrow),
    weekdays: defaultWeekdays,
    monthDay: currentMonthDay,
    note: '',
  };
}
