import { GoalReminder, WEEKDAY_OPTIONS } from '../types/reminder';
import type { RepeatConfig } from '../types/repeat';
import { addCalendarDays, getDaysInMonth, toLocalDateKey } from './dateUtils';
import {
  DEFAULT_WEEKEND_DAYS,
  formatRepeatCompact,
  getUpcomingScheduledDateKeys,
  getWeekdayDaysFromWeekends,
  normalizeWeekendDays,
} from './repeatSchedule';

/**
 * Generates a unique client-side identifier for a reminder item.
 */
export function createReminderId(): string {
  return `rem_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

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
  return addCalendarDays(dateKey, days);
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
 * Formats a day-offset value (e.g., 0 -> "On day", 1 -> "1 day before", 7 -> "1 week before").
 */
export function formatOffsetLabel(offsetDays?: number, emptyForZero = false): string {
  const safe = Math.max(0, Math.floor(offsetDays ?? 0));
  if (safe === 0) return emptyForZero ? '' : 'On day';
  if (safe % 7 === 0) {
    const weeks = safe / 7;
    return weeks === 1 ? '1 week before' : `${weeks} weeks before`;
  }
  return safe === 1 ? '1 day before' : `${safe} days before`;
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
 * Resolves a preferred day of month (1..31) in a specific (year, monthIndex),
 * falling back to the last day of that month when the month has fewer days.
 */
export function resolveMonthlyTriggerDate(
  year: number,
  monthIndex: number,
  preferredDay: number,
  hour: number,
  minute: number,
): Date {
  const safeYear = Math.floor(year + Math.floor(monthIndex / 12));
  const safeMonthIndex = ((monthIndex % 12) + 12) % 12;
  const daysInMonth = getDaysInMonth(safeYear, safeMonthIndex);
  const clampedDay = Math.max(1, Math.min(31, Math.floor(preferredDay)));
  const effectiveDay = Math.min(clampedDay, daysInMonth);
  return new Date(safeYear, safeMonthIndex, effectiveDay, hour, minute, 0, 0);
}

/**
 * Computes the next `count` upcoming monthly trigger Dates for a 1..31 preferred day,
 * automatically falling back to month end in shorter months (e.g., Feb 28/29, Apr 30).
 */
export function getUpcomingMonthlyTriggerDates(
  preferredDay: number,
  hour: number,
  minute: number,
  count: number,
  now: Date = new Date(),
): Date[] {
  const results: Date[] = [];
  if (count <= 0) return results;

  let monthOffset = 0;
  const baseYear = now.getFullYear();
  const baseMonth = now.getMonth();

  while (results.length < count && monthOffset < count + 24) {
    const candidate = resolveMonthlyTriggerDate(
      baseYear,
      baseMonth + monthOffset,
      preferredDay,
      hour,
      minute,
    );
    if (candidate.getTime() > now.getTime()) {
      results.push(candidate);
    }
    monthOffset += 1;
  }

  return results;
}

/**
 * Returns true if the reminder is a one-time schedule whose target time has passed.
 */
export function isReminderExpired(
  reminder?: GoalReminder,
  now: Date = new Date(),
): boolean {
  if (!reminder?.enabled || reminder.matchRepeatSchedule || reminder.frequency !== 'once') {
    return false;
  }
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
 * Computes upcoming trigger Dates for a Repeat-matched reminder (honoring `offsetDays`).
 */
export function getUpcomingRepeatReminderDates(
  reminder: GoalReminder,
  repeatConfig: RepeatConfig,
  limit: number,
  now: Date = new Date(),
): Date[] {
  const offsetDays = Math.max(0, Math.floor(reminder.offsetDays ?? 0));
  const todayKey = toLocalDateKey(now);
  // Request extra occurrences in case early shifted dates (due to offsetDays) are already in the past
  const lookaheadCount = Math.max(limit * 2 + 8, limit + offsetDays + 8);
  const upcomingKeys = getUpcomingScheduledDateKeys(
    repeatConfig,
    todayKey,
    lookaheadCount,
    true,
  );

  const results: Date[] = [];
  const seenTimes = new Set<number>();

  for (const occKey of upcomingKeys) {
    const targetKey = offsetDays > 0 ? addCalendarDays(occKey, -offsetDays) : occKey;
    const candidate = buildLocalDateTime(targetKey, reminder.hour, reminder.minute);
    if (!candidate || candidate.getTime() <= now.getTime()) continue;
    const ts = candidate.getTime();
    if (seenTimes.has(ts)) continue;
    seenTimes.add(ts);
    results.push(candidate);
    if (results.length >= limit) break;
  }

  return results;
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
    const upcoming = getUpcomingRepeatReminderDates(
      reminder,
      repeatContext.repeatConfig,
      1,
      now,
    );
    return upcoming[0] ?? null;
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
    const upcoming = getUpcomingMonthlyTriggerDates(
      reminder.monthDay ?? 1,
      hour,
      minute,
      1,
      now,
    );
    return upcoming[0] ?? null;
  }

  return null;
}

/**
 * Returns a canonical schedule signature used to detect and prevent duplicate reminders.
 */
export function getReminderSignature(
  reminder: Pick<
    GoalReminder,
    | 'frequency'
    | 'hour'
    | 'minute'
    | 'dateKey'
    | 'weekdays'
    | 'monthDay'
    | 'matchRepeatSchedule'
    | 'offsetDays'
  >,
): string {
  const safeHour = Math.max(0, Math.min(23, Math.floor(reminder.hour)));
  const safeMinute = Math.max(0, Math.min(59, Math.floor(reminder.minute)));
  const hhmm = `${String(safeHour).padStart(2, '0')}:${String(safeMinute).padStart(2, '0')}`;

  if (reminder.matchRepeatSchedule) {
    const offset = Math.max(0, Math.floor(reminder.offsetDays ?? 0));
    return `repeat|offset=${offset}|${hhmm}`;
  }

  switch (reminder.frequency) {
    case 'once':
      return `once|${reminder.dateKey ?? ''}|${hhmm}`;
    case 'daily':
      return `daily|${hhmm}`;
    case 'weekly': {
      const uniqueDays = Array.from(
        new Set((reminder.weekdays ?? []).filter((d) => d >= 1 && d <= 7)),
      ).sort((a, b) => a - b);
      if (uniqueDays.length === 7) {
        return `daily|${hhmm}`;
      }
      return `weekly|${uniqueDays.join(',')}|${hhmm}`;
    }
    case 'monthly': {
      const day = Math.max(1, Math.min(31, Math.floor(reminder.monthDay ?? 1)));
      return `monthly|${day}|${hhmm}`;
    }
  }
}

/**
 * Returns true if `candidate` matches the schedule of another enabled reminder in `existing`.
 */
export function isDuplicateReminder(
  candidate: GoalReminder,
  existing: ReadonlyArray<GoalReminder>,
  ignoreId?: string,
): boolean {
  const targetSig = getReminderSignature(candidate);
  return existing.some(
    (item) =>
      item.enabled &&
      item.id !== ignoreId &&
      getReminderSignature(item) === targetSig,
  );
}

/**
 * Deduplicates a list of reminders by canonical schedule signature while preserving order.
 */
export function deduplicateReminders(
  reminders: ReadonlyArray<GoalReminder>,
): GoalReminder[] {
  const seen = new Set<string>();
  const result: GoalReminder[] = [];
  for (const item of reminders) {
    if (!item.enabled) continue;
    const sig = getReminderSignature(item);
    if (seen.has(sig)) continue;
    seen.add(sig);
    result.push(item);
  }
  return result;
}

/**
 * Normalizes a goal's reminders from either `reminders[]` or legacy single `reminder`.
 */
export function normalizeGoalReminders(goal: {
  reminders?: GoalReminder[];
  reminder?: GoalReminder;
}): GoalReminder[] {
  const rawList: GoalReminder[] = Array.isArray(goal.reminders)
    ? goal.reminders
    : goal.reminder?.enabled
      ? [goal.reminder]
      : [];

  const normalized: GoalReminder[] = [];
  for (const item of rawList) {
    if (!item || !item.enabled) continue;
    const monthDay =
      typeof item.monthDay === 'number' && Number.isInteger(item.monthDay)
        ? Math.max(1, Math.min(31, item.monthDay))
        : undefined;
    const offsetDays =
      typeof item.offsetDays === 'number' && Number.isFinite(item.offsetDays)
        ? Math.max(0, Math.min(365, Math.floor(item.offsetDays)))
        : undefined;

    normalized.push({
      ...item,
      id: item.id?.trim() || createReminderId(),
      enabled: true,
      hour: Math.max(0, Math.min(23, Math.floor(item.hour ?? 9))),
      minute: Math.max(0, Math.min(59, Math.floor(item.minute ?? 0))),
      ...(monthDay !== undefined ? { monthDay } : {}),
      ...(offsetDays && item.matchRepeatSchedule ? { offsetDays } : {}),
      note: item.note?.trim() || undefined,
      notificationIds: Array.isArray(item.notificationIds)
        ? item.notificationIds
        : [],
    });
  }

  return deduplicateReminders(normalized);
}

/**
 * Returns a concise human-readable summary such as "Daily at 9:00 AM" or "1 day before • Repeat at 9:00 AM".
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
    const offsetStr = formatOffsetLabel(reminder.offsetDays, true);
    const repeatLabel = repeatConfig
      ? formatRepeatCompact(repeatConfig, weekendDays)
      : 'Repeat';
    return offsetStr
      ? `${offsetStr} • ${repeatLabel} at ${timeStr}`
      : `${repeatLabel} at ${timeStr}`;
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
      const dayNum = Math.max(1, Math.min(31, reminder.monthDay ?? 1));
      return `Monthly (${formatOrdinalDay(dayNum)}) at ${timeStr}`;
    }
    default:
      return timeStr;
  }
}

/**
 * Formats a compact badge string for a single reminder.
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
    const offsetStr = formatOffsetLabel(reminder.offsetDays, true);
    const repeatLabel = repeatConfig
      ? formatRepeatCompact(repeatConfig, weekendDays)
      : 'Repeat';
    return offsetStr
      ? `${offsetStr} • ${timeStr}`
      : `${repeatLabel} • ${timeStr}`;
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
      const dayNum = Math.max(1, Math.min(31, reminder.monthDay ?? 1));
      return `${formatOrdinalDay(dayNum)} monthly • ${timeStr}`;
    }
  }
}

/**
 * Formats a compact multi-reminder summary badge for goal cards (e.g., "Daily • 9:00 AM +2").
 */
export function formatRemindersBadgeSummary(
  reminders: ReadonlyArray<GoalReminder>,
  now: Date = new Date(),
  repeatConfig?: RepeatConfig | null,
  weekendDays: number[] = DEFAULT_WEEKEND_DAYS,
): string {
  const active = reminders.filter((r) => r.enabled);
  if (active.length === 0) return '';

  // Prefer the soonest upcoming reminder for the badge label
  const sorted = [...active].sort((a, b) => {
    const nextA = getNextReminderDate(a, now, { repeatConfig })?.getTime() ?? Number.MAX_SAFE_INTEGER;
    const nextB = getNextReminderDate(b, now, { repeatConfig })?.getTime() ?? Number.MAX_SAFE_INTEGER;
    return nextA - nextB;
  });

  const primary = formatReminderCompact(sorted[0], now, repeatConfig, weekendDays);
  if (active.length === 1) return primary;
  return `${primary} +${active.length - 1}`;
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
  const currentMonthDay = Math.max(1, Math.min(31, now.getDate()));
  const defaultWeekdays = [2, 4, 6]; // Mon, Wed, Fri

  if (isRecurring) {
    return {
      id: createReminderId(),
      enabled: true,
      frequency: 'daily',
      matchRepeatSchedule: true,
      offsetDays: 0,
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
    id: createReminderId(),
    enabled: true,
    frequency: 'once',
    offsetDays: 0,
    hour: canSuggestEveningToday ? 18 : 9,
    minute: 0,
    dateKey: toLocalDateKey(canSuggestEveningToday ? now : tomorrow),
    weekdays: defaultWeekdays,
    monthDay: currentMonthDay,
    note: '',
  };
}

/**
 * Creates a new enabled reminder preset that does not duplicate any item in `existingReminders`.
 */
export function createDistinctDefaultReminder(
  isRecurring: boolean,
  existingReminders: ReadonlyArray<GoalReminder>,
  now: Date = new Date(),
): GoalReminder {
  const base = createDefaultReminder(isRecurring, now);
  if (!isDuplicateReminder(base, existingReminders)) {
    return base;
  }

  if (isRecurring && base.matchRepeatSchedule) {
    // Try popular offsets (1 day before, 2 days before, 1 week before) before changing clock hour
    for (const offsetDays of [1, 2, 7, 3, 14]) {
      const candidate: GoalReminder = { ...base, offsetDays };
      if (!isDuplicateReminder(candidate, existingReminders)) {
        return candidate;
      }
    }
  }

  // For one-time goals with an existing future reminder, try 1/2/7 days before the latest future date
  if (!isRecurring) {
    const todayKey = toLocalDateKey(now);
    const futureOnce = existingReminders
      .filter((r) => r.enabled && !r.matchRepeatSchedule && r.frequency === 'once' && r.dateKey)
      .sort((a, b) => (b.dateKey ?? '').localeCompare(a.dateKey ?? ''))[0];

    if (futureOnce?.dateKey) {
      for (const offset of [1, 2, 7]) {
        const candidateKey = addCalendarDays(futureOnce.dateKey, -offset);
        if (candidateKey < todayKey) continue;
        const candidate: GoalReminder = {
          ...base,
          frequency: 'once',
          dateKey: candidateKey,
          hour: futureOnce.hour,
          minute: futureOnce.minute,
        };
        if (
          !isReminderExpired(candidate, now) &&
          !isDuplicateReminder(candidate, existingReminders)
        ) {
          return candidate;
        }
      }
    }
  }

  // Fallback: step clock hours, then minutes, to guarantee a non-duplicate default
  const candidateHours = [9, 18, 12, 20, 8, 21, 10, 14, 16, 7, 11, 13, 15, 17, 19, 22];
  for (const hour of candidateHours) {
    const candidate: GoalReminder = { ...base, hour, minute: 0 };
    if (
      (candidate.frequency !== 'once' || !isReminderExpired(candidate, now)) &&
      !isDuplicateReminder(candidate, existingReminders)
    ) {
      return candidate;
    }
  }

  for (let deltaMin = 5; deltaMin < 180; deltaMin += 5) {
    const totalMins = (base.hour * 60 + base.minute + deltaMin) % (24 * 60);
    const candidate: GoalReminder = {
      ...base,
      hour: Math.floor(totalMins / 60),
      minute: totalMins % 60,
    };
    if (
      (candidate.frequency !== 'once' || !isReminderExpired(candidate, now)) &&
      !isDuplicateReminder(candidate, existingReminders)
    ) {
      return candidate;
    }
  }

  return base;
}
