import type {
  MonthlyRepeatBy,
  MonthWeekOrdinal,
  RepeatConfig,
  RepeatEndCountMode,
  RepeatEndType,
  RepeatPreset,
  RepeatUnit,
} from '../types/repeat';
import { WEEKDAY_OPTIONS } from '../types/reminder';
import {
  addCalendarDays,
  diffCalendarDays,
  getDaysInMonth,
  getExpoWeekday,
  getWeekStartKey,
  parseDateKeyParts,
  parseValidDate,
  toLocalDateKey,
} from './dateUtils';

const VALID_UNITS = new Set<RepeatUnit>(['day', 'week', 'month', 'year']);
const VALID_MONTHLY_BY = new Set<MonthlyRepeatBy>(['day_of_month', 'nth_weekday']);
const VALID_END_TYPES = new Set<RepeatEndType>(['never', 'on_date', 'after_count']);
const VALID_END_COUNT_MODES = new Set<RepeatEndCountMode>(['scheduled', 'completions']);
const VALID_ORDINALS = new Set<MonthWeekOrdinal>([1, 2, 3, 4, -1]);
const MAX_GENERATED_OCCURRENCES = 3650;

export const DEFAULT_WEEKEND_DAYS: number[] = [1, 7]; // Sunday & Saturday

/**
 * Normalizes a list of weekend day numbers (1=Sun..7=Sat).
 */
export function normalizeWeekendDays(days?: number[]): number[] {
  const valid = Array.from(
    new Set((days ?? []).filter((d) => Number.isInteger(d) && d >= 1 && d <= 7)),
  ).sort((a, b) => a - b);
  // Ensure at least 1 weekday remains if user tries to select all 7
  if (valid.length >= 7) return DEFAULT_WEEKEND_DAYS;
  return valid;
}

/**
 * Returns the weekday numbers (1..7) that are NOT in `weekendDays`.
 */
export function getWeekdayDaysFromWeekends(
  weekendDays: number[] = DEFAULT_WEEKEND_DAYS,
): number[] {
  const weekendSet = new Set(normalizeWeekendDays(weekendDays));
  return [1, 2, 3, 4, 5, 6, 7].filter((d) => !weekendSet.has(d));
}

export interface GoalScheduleInput {
  isRecurring: boolean;
  createdAt: string;
  completedDates?: string[];
  skippedDates?: string[];
  repeatConfig?: RepeatConfig;
}

export interface GoalRepeatStats {
  config: RepeatConfig;
  effectiveEndDateKey: string | null;
  isBeforeStart: boolean;
  isScheduledToday: boolean;
  isCompletedToday: boolean;
  isSkippedToday: boolean;
  hasEnded: boolean;
  isActiveToday: boolean;
  completionTargetCount: number | null;
  completionsTowardTarget: number;
  nextScheduledDateKey: string | null;
  currentGoalStreak: number;
  bestGoalStreak: number;
  scheduledSoFarCount: number;
  completedScheduledCount: number;
  skippedScheduledCount: number;
  adherencePercent: number;
}

/**
 * Returns the 1st..4th (or -1 for last) weekday ordinal of `dateKey` within its month.
 */
export function getWeekdayOrdinalInMonth(dateKey: string): MonthWeekOrdinal {
  const parts = parseDateKeyParts(dateKey);
  if (!parts) return 1;
  const daysInMonth = getDaysInMonth(parts.year, parts.monthIndex);
  if (parts.day + 7 > daysInMonth) {
    // Use 4th if <= 28 and 4th occurrence, or -1 if it's the last occurrence and > 21
    const nth = Math.ceil(parts.day / 7);
    return nth >= 5 ? -1 : (nth as MonthWeekOrdinal);
  }
  const nth = Math.ceil(parts.day / 7);
  return Math.min(4, Math.max(1, nth)) as MonthWeekOrdinal;
}

export function isLastWeekdayOfMonth(dateKey: string): boolean {
  const parts = parseDateKeyParts(dateKey);
  if (!parts) return false;
  return parts.day + 7 > getDaysInMonth(parts.year, parts.monthIndex);
}

export function formatMonthOrdinalLabel(ordinal: MonthWeekOrdinal): string {
  switch (ordinal) {
    case 1:
      return '1st';
    case 2:
      return '2nd';
    case 3:
      return '3rd';
    case 4:
      return '4th';
    case -1:
      return 'last';
  }
}

export function getWeekdayFullLabel(weekday: number): string {
  switch (weekday) {
    case 1:
      return 'Sunday';
    case 2:
      return 'Monday';
    case 3:
      return 'Tuesday';
    case 4:
      return 'Wednesday';
    case 5:
      return 'Thursday';
    case 6:
      return 'Friday';
    case 7:
      return 'Saturday';
    default:
      return 'Day';
  }
}

/**
 * Creates a clean default RepeatConfig ("Every day • Never ends") anchored to `anchorDate`.
 */
export function createDefaultRepeatConfig(anchorDate: Date = new Date()): RepeatConfig {
  const startDateKey = toLocalDateKey(anchorDate);
  const parts = parseDateKeyParts(startDateKey);
  const weekday = getExpoWeekday(startDateKey);

  return {
    interval: 1,
    unit: 'day',
    startDateKey,
    weekdays: [weekday],
    monthlyBy: 'day_of_month',
    monthDay: parts?.day ?? 1,
    monthWeekday: weekday,
    monthWeekOrdinal: getWeekdayOrdinalInMonth(startDateKey),
    endType: 'never',
  };
}

/**
 * Validates and normalizes an arbitrary partial RepeatConfig.
 */
export function normalizeRepeatConfig(
  raw?: Partial<RepeatConfig> | null,
  fallbackAnchorDate: Date = new Date(),
): RepeatConfig {
  const fallbackKey = toLocalDateKey(fallbackAnchorDate);
  const startDateKey =
    typeof raw?.startDateKey === 'string' && parseDateKeyParts(raw.startDateKey)
      ? raw.startDateKey
      : fallbackKey;
  const startParts = parseDateKeyParts(startDateKey)!;
  const startWeekday = getExpoWeekday(startDateKey);

  const unit: RepeatUnit =
    typeof raw?.unit === 'string' && VALID_UNITS.has(raw.unit as RepeatUnit)
      ? (raw.unit as RepeatUnit)
      : 'day';

  const interval =
    typeof raw?.interval === 'number' && Number.isFinite(raw.interval)
      ? Math.max(1, Math.min(999, Math.floor(raw.interval)))
      : 1;

  const cleanedWeekdays = Array.isArray(raw?.weekdays)
    ? Array.from(
        new Set(
          raw.weekdays.filter(
            (d): d is number => typeof d === 'number' && Number.isInteger(d) && d >= 1 && d <= 7,
          ),
        ),
      ).sort((a, b) => a - b)
    : [];
  const weekdays = cleanedWeekdays.length > 0 ? cleanedWeekdays : [startWeekday];

  const monthlyBy: MonthlyRepeatBy =
    typeof raw?.monthlyBy === 'string' && VALID_MONTHLY_BY.has(raw.monthlyBy as MonthlyRepeatBy)
      ? (raw.monthlyBy as MonthlyRepeatBy)
      : 'day_of_month';

  const monthDay =
    typeof raw?.monthDay === 'number' &&
    Number.isInteger(raw.monthDay) &&
    (raw.monthDay === -1 || (raw.monthDay >= 1 && raw.monthDay <= 31))
      ? raw.monthDay
      : startParts.day;

  const monthWeekday =
    typeof raw?.monthWeekday === 'number' &&
    Number.isInteger(raw.monthWeekday) &&
    raw.monthWeekday >= 1 &&
    raw.monthWeekday <= 7
      ? raw.monthWeekday
      : startWeekday;

  const monthWeekOrdinal: MonthWeekOrdinal =
    typeof raw?.monthWeekOrdinal === 'number' &&
    VALID_ORDINALS.has(raw.monthWeekOrdinal as MonthWeekOrdinal)
      ? (raw.monthWeekOrdinal as MonthWeekOrdinal)
      : getWeekdayOrdinalInMonth(startDateKey);

  const endType: RepeatEndType =
    typeof raw?.endType === 'string' && VALID_END_TYPES.has(raw.endType as RepeatEndType)
      ? (raw.endType as RepeatEndType)
      : 'never';

  let endDateKey: string | undefined;
  if (endType === 'on_date') {
    const candidate =
      typeof raw?.endDateKey === 'string' && parseDateKeyParts(raw.endDateKey)
        ? raw.endDateKey
        : addCalendarDays(startDateKey, 30);
    endDateKey = candidate < startDateKey ? startDateKey : candidate;
  }

  let endAfterCount: number | undefined;
  let endCountMode: RepeatEndCountMode | undefined;
  if (endType === 'after_count') {
    endAfterCount =
      typeof raw?.endAfterCount === 'number' && Number.isFinite(raw.endAfterCount)
        ? Math.max(1, Math.min(9999, Math.floor(raw.endAfterCount)))
        : 10;
    endCountMode =
      typeof raw?.endCountMode === 'string' &&
      VALID_END_COUNT_MODES.has(raw.endCountMode as RepeatEndCountMode)
        ? (raw.endCountMode as RepeatEndCountMode)
        : 'scheduled';
  }

  return {
    interval,
    unit,
    startDateKey,
    weekdays,
    monthlyBy,
    monthDay,
    monthWeekday,
    monthWeekOrdinal,
    endType,
    ...(endDateKey ? { endDateKey } : {}),
    ...(endAfterCount !== undefined ? { endAfterCount } : {}),
    ...(endCountMode ? { endCountMode } : {}),
  };
}

/**
 * Resolves a goal's RepeatConfig, falling back to Daily Forever for legacy recurring goals.
 */
export function resolveGoalRepeatConfig(
  goal: Pick<GoalScheduleInput, 'isRecurring' | 'createdAt' | 'repeatConfig'>,
): RepeatConfig | null {
  if (!goal.isRecurring) return null;
  const created = parseValidDate(goal.createdAt) ?? new Date();
  if (!goal.repeatConfig) {
    return createDefaultRepeatConfig(created);
  }
  return normalizeRepeatConfig(goal.repeatConfig, created);
}

/**
 * Checks whether `targetDateKey` matches the repeating rule pattern (ignoring end bounds).
 */
export function matchesRepeatPattern(
  config: RepeatConfig,
  targetDateKey: string,
): boolean {
  if (targetDateKey < config.startDateKey) return false;

  const startParts = parseDateKeyParts(config.startDateKey);
  const targetParts = parseDateKeyParts(targetDateKey);
  if (!startParts || !targetParts) return false;

  const interval = Math.max(1, config.interval);

  switch (config.unit) {
    case 'day': {
      const diff = diffCalendarDays(config.startDateKey, targetDateKey);
      return diff >= 0 && diff % interval === 0;
    }

    case 'week': {
      const startWeekKey = getWeekStartKey(config.startDateKey);
      const targetWeekKey = getWeekStartKey(targetDateKey);
      const diffWeeks = Math.round(diffCalendarDays(startWeekKey, targetWeekKey) / 7);
      if (diffWeeks < 0 || diffWeeks % interval !== 0) return false;
      const weekdays =
        config.weekdays && config.weekdays.length > 0
          ? config.weekdays
          : [getExpoWeekday(config.startDateKey)];
      return weekdays.includes(getExpoWeekday(targetDateKey));
    }

    case 'month': {
      const diffMonths =
        (targetParts.year - startParts.year) * 12 +
        (targetParts.monthIndex - startParts.monthIndex);
      if (diffMonths < 0 || diffMonths % interval !== 0) return false;

      if (config.monthlyBy === 'nth_weekday') {
        const targetWeekday = config.monthWeekday ?? getExpoWeekday(config.startDateKey);
        if (getExpoWeekday(targetDateKey) !== targetWeekday) return false;

        const ordinal = config.monthWeekOrdinal ?? getWeekdayOrdinalInMonth(config.startDateKey);
        if (ordinal === -1) {
          return isLastWeekdayOfMonth(targetDateKey);
        }
        return Math.ceil(targetParts.day / 7) === ordinal;
      }

      // Default: 'day_of_month'
      const targetDay = config.monthDay ?? startParts.day;
      if (targetDay === -1) {
        return targetParts.day === getDaysInMonth(targetParts.year, targetParts.monthIndex);
      }
      return targetParts.day === targetDay;
    }

    case 'year': {
      const diffYears = targetParts.year - startParts.year;
      if (diffYears < 0 || diffYears % interval !== 0) return false;
      return (
        targetParts.monthIndex === startParts.monthIndex &&
        targetParts.day === startParts.day
      );
    }
  }
}

function buildDateKey(year: number, monthIndex: number, day: number): string {
  return `${year}-${String(monthIndex + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

/**
 * Generates scheduled date keys starting from `fromDateKey` (clamped to `config.startDateKey`)
 * up to `maxCount` items and optionally `maxDateKey`. Ignores `completions` end mode since
 * completion-based endings depend on runtime user logs.
 */
export function generatePatternOccurrenceKeys(
  config: RepeatConfig,
  options: {
    fromDateKey?: string;
    maxDateKey?: string;
    maxCount?: number;
  } = {},
): string[] {
  const startParts = parseDateKeyParts(config.startDateKey);
  if (!startParts) return [];

  const fromKey =
    options.fromDateKey && options.fromDateKey > config.startDateKey
      ? options.fromDateKey
      : config.startDateKey;
  const maxCount = Math.min(
    MAX_GENERATED_OCCURRENCES,
    options.maxCount ?? MAX_GENERATED_OCCURRENCES,
  );
  const maxDateKey = options.maxDateKey;
  if (maxDateKey && fromKey > maxDateKey) return [];

  const interval = Math.max(1, config.interval);
  const results: string[] = [];

  if (config.unit === 'day') {
    const diff = diffCalendarDays(config.startDateKey, fromKey);
    const stepOffset = diff <= 0 ? 0 : Math.ceil(diff / interval) * interval;
    let cursor = addCalendarDays(config.startDateKey, stepOffset);

    while (results.length < maxCount && (!maxDateKey || cursor <= maxDateKey)) {
      results.push(cursor);
      cursor = addCalendarDays(cursor, interval);
    }
    return results;
  }

  if (config.unit === 'week') {
    const weekdays = Array.from(
      new Set(
        config.weekdays && config.weekdays.length > 0
          ? config.weekdays
          : [getExpoWeekday(config.startDateKey)],
      ),
    ).sort((a, b) => a - b);

    const startWeekKey = getWeekStartKey(config.startDateKey);
    const fromWeekKey = getWeekStartKey(fromKey);
    const diffWeeks = Math.max(
      0,
      Math.round(diffCalendarDays(startWeekKey, fromWeekKey) / 7),
    );
    const weekSteps = Math.floor(diffWeeks / interval) * interval;
    let weekStart = addCalendarDays(startWeekKey, weekSteps * 7);

    // Safety cap: 5000 weeks (~96 years)
    for (let guard = 0; guard < 5000 && results.length < maxCount; guard++) {
      if (maxDateKey && weekStart > maxDateKey) break;

      for (const expoWeekday of weekdays) {
        const candidate = addCalendarDays(weekStart, expoWeekday - 1);
        if (candidate < fromKey) continue;
        if (maxDateKey && candidate > maxDateKey) return results;
        results.push(candidate);
        if (results.length >= maxCount) return results;
      }

      weekStart = addCalendarDays(weekStart, interval * 7);
    }
    return results;
  }

  if (config.unit === 'month') {
    const fromParts = parseDateKeyParts(fromKey)!;
    const diffMonths = Math.max(
      0,
      (fromParts.year - startParts.year) * 12 +
        (fromParts.monthIndex - startParts.monthIndex),
    );
    let monthOffset = Math.floor(diffMonths / interval) * interval;

    for (let guard = 0; guard < 1200 && results.length < maxCount; guard++) {
      const totalMonths = startParts.year * 12 + startParts.monthIndex + monthOffset;
      const year = Math.floor(totalMonths / 12);
      const monthIndex = totalMonths % 12;
      const daysInMonth = getDaysInMonth(year, monthIndex);

      let candidate: string | null = null;
      if (config.monthlyBy === 'nth_weekday') {
        const targetWeekday = config.monthWeekday ?? getExpoWeekday(config.startDateKey);
        const ordinal =
          config.monthWeekOrdinal ?? getWeekdayOrdinalInMonth(config.startDateKey);
        const firstWeekday = getExpoWeekday(buildDateKey(year, monthIndex, 1));
        const firstMatchDay = 1 + ((targetWeekday - firstWeekday + 7) % 7);

        if (ordinal === -1) {
          let lastMatch = firstMatchDay;
          while (lastMatch + 7 <= daysInMonth) {
            lastMatch += 7;
          }
          candidate = buildDateKey(year, monthIndex, lastMatch);
        } else {
          const day = firstMatchDay + (ordinal - 1) * 7;
          if (day <= daysInMonth) {
            candidate = buildDateKey(year, monthIndex, day);
          }
        }
      } else {
        const targetDay = config.monthDay ?? startParts.day;
        if (targetDay === -1) {
          candidate = buildDateKey(year, monthIndex, daysInMonth);
        } else if (targetDay <= daysInMonth) {
          candidate = buildDateKey(year, monthIndex, targetDay);
        }
      }

      if (candidate) {
        if (maxDateKey && candidate > maxDateKey) break;
        if (candidate >= fromKey) {
          results.push(candidate);
        }
      }

      if (maxDateKey && buildDateKey(year, monthIndex, daysInMonth) > maxDateKey) {
        break;
      }
      monthOffset += interval;
    }
    return results;
  }

  // 'year'
  const fromParts = parseDateKeyParts(fromKey)!;
  const diffYears = Math.max(0, fromParts.year - startParts.year);
  let yearOffset = Math.floor(diffYears / interval) * interval;

  for (let guard = 0; guard < 200 && results.length < maxCount; guard++) {
    const year = startParts.year + yearOffset;
    const daysInMonth = getDaysInMonth(year, startParts.monthIndex);
    if (startParts.day <= daysInMonth) {
      const candidate = buildDateKey(year, startParts.monthIndex, startParts.day);
      if (maxDateKey && candidate > maxDateKey) break;
      if (candidate >= fromKey) {
        results.push(candidate);
      }
    }
    if (maxDateKey && buildDateKey(year, 11, 31) > maxDateKey) break;
    yearOffset += interval;
  }
  return results;
}

/**
 * Returns the inclusive calendar end date key when the repeat schedule ends on a fixed date
 * or after N scheduled occurrences; returns null for 'never' or completion-based ending.
 */
export function computeEffectiveEndDateKey(config: RepeatConfig): string | null {
  if (config.endType === 'never') return null;

  if (config.endType === 'on_date') {
    if (!config.endDateKey) return null;
    return config.endDateKey < config.startDateKey
      ? config.startDateKey
      : config.endDateKey;
  }

  if (config.endType === 'after_count') {
    if ((config.endCountMode ?? 'scheduled') !== 'scheduled') {
      return null;
    }
    const count = Math.max(1, config.endAfterCount ?? 1);
    const occurrences = generatePatternOccurrenceKeys(config, {
      fromDateKey: config.startDateKey,
      maxCount: count,
    });
    return occurrences.length > 0 ? occurrences[occurrences.length - 1] : null;
  }

  return null;
}

/**
 * Checks whether `dateKey` is a scheduled occurrence under `config` (respecting start and
 * calendar-based end bounds).
 */
export function isDateKeyScheduled(
  config: RepeatConfig,
  dateKey: string,
  precomputedEndKey?: string | null,
): boolean {
  if (dateKey < config.startDateKey) return false;
  const effectiveEnd =
    precomputedEndKey !== undefined
      ? precomputedEndKey
      : computeEffectiveEndDateKey(config);
  if (effectiveEnd && dateKey > effectiveEnd) return false;
  return matchesRepeatPattern(config, dateKey);
}

/**
 * Returns up to `limit` upcoming scheduled date keys from `fromDateKey` (inclusive by default).
 */
export function getUpcomingScheduledDateKeys(
  config: RepeatConfig,
  fromDateKey: string,
  limit: number,
  inclusive = true,
): string[] {
  const effectiveEnd = computeEffectiveEndDateKey(config);
  const startFrom = inclusive ? fromDateKey : addCalendarDays(fromDateKey, 1);
  if (effectiveEnd && startFrom > effectiveEnd) return [];

  return generatePatternOccurrenceKeys(config, {
    fromDateKey: startFrom,
    maxDateKey: effectiveEnd ?? undefined,
    maxCount: limit,
  });
}

/**
 * Collects unique local YYYY-MM-DD keys from `completedDates`.
 */
export function getGoalCompletedDateKeySet(completedDates?: string[]): Set<string> {
  const keys = new Set<string>();
  if (!completedDates) return keys;
  for (const iso of completedDates) {
    const parsed = parseValidDate(iso);
    if (parsed) {
      keys.add(toLocalDateKey(parsed));
    }
  }
  return keys;
}

/**
 * Computes full schedule status, per-goal scheduled streak, and adherence analytics.
 */
export function computeGoalRepeatStats(
  goal: GoalScheduleInput,
  todayKey: string = toLocalDateKey(new Date()),
): GoalRepeatStats | null {
  const config = resolveGoalRepeatConfig(goal);
  if (!config) return null;

  const completedKeySet = getGoalCompletedDateKeySet(goal.completedDates);
  const skippedKeySet = new Set(
    (goal.skippedDates ?? []).filter((d) => Boolean(parseDateKeyParts(d))),
  );

  const isCompletedToday = completedKeySet.has(todayKey);
  const isSkippedToday = skippedKeySet.has(todayKey);
  const isBeforeStart = todayKey < config.startDateKey;

  const effectiveEndDateKey = computeEffectiveEndDateKey(config);

  // Check completion-count ending mode
  const isCompletionCountEnd =
    config.endType === 'after_count' && config.endCountMode === 'completions';
  const completionTargetCount = isCompletionCountEnd
    ? Math.max(1, config.endAfterCount ?? 1)
    : null;

  let completionsTowardTarget = 0;
  let lastTargetCompletionKey: string | null = null;
  if (isCompletionCountEnd) {
    const sortedOnOrAfterStart = Array.from(completedKeySet)
      .filter((k) => k >= config.startDateKey)
      .sort();
    completionsTowardTarget = sortedOnOrAfterStart.length;
    if (
      completionTargetCount !== null &&
      completionsTowardTarget >= completionTargetCount
    ) {
      lastTargetCompletionKey =
        sortedOnOrAfterStart[completionTargetCount - 1] ?? null;
    }
  }

  const reachedCompletionLimitBeforeToday = Boolean(
    isCompletionCountEnd &&
      completionTargetCount !== null &&
      completionsTowardTarget >= completionTargetCount &&
      lastTargetCompletionKey !== null &&
      lastTargetCompletionKey < todayKey,
  );

  const reachedCompletionLimitToday = Boolean(
    isCompletionCountEnd &&
      completionTargetCount !== null &&
      completionsTowardTarget >= completionTargetCount,
  );

  const hasCalendarEnded = Boolean(
    effectiveEndDateKey && todayKey > effectiveEndDateKey,
  );

  const hasEnded = hasCalendarEnded || reachedCompletionLimitToday;

  const isScheduledToday =
    !isBeforeStart &&
    !hasCalendarEnded &&
    !reachedCompletionLimitBeforeToday &&
    isDateKeyScheduled(config, todayKey, effectiveEndDateKey);

  // Active on Dashboard today if scheduled today OR already completed today (even early or hitting final target today)
  const isActiveToday =
    (isScheduledToday && !isSkippedToday) || isCompletedToday;

  // Next scheduled date
  let nextScheduledDateKey: string | null = null;
  if (!hasEnded) {
    const nextList = getUpcomingScheduledDateKeys(
      config,
      todayKey,
      1,
      !isCompletedToday && !isSkippedToday,
    );
    nextScheduledDateKey = nextList[0] ?? null;
  }

  // Generate scheduled occurrences from startDateKey up to min(todayKey, effectiveEndDateKey)
  const upperBoundKey =
    effectiveEndDateKey && effectiveEndDateKey < todayKey
      ? effectiveEndDateKey
      : todayKey;

  const scheduledUpToToday =
    config.startDateKey <= upperBoundKey
      ? generatePatternOccurrenceKeys(config, {
          fromDateKey: config.startDateKey,
          maxDateKey: upperBoundKey,
        })
      : [];

  let scheduledSoFarCount = 0;
  let completedScheduledCount = 0;
  let skippedScheduledCount = 0;
  let bestGoalStreak = 0;
  let runningStreak = 0;

  for (const occKey of scheduledUpToToday) {
    const isCompleted = completedKeySet.has(occKey);
    const isSkipped = !isCompleted && skippedKeySet.has(occKey);

    if (isSkipped) {
      skippedScheduledCount += 1;
      // Skipped days preserve streak without incrementing
      continue;
    }

    // If today is scheduled and pending, don't count it as a missed adherence failure yet unless completed
    const isTodayPending = occKey === todayKey && !isCompleted;
    if (!isTodayPending) {
      scheduledSoFarCount += 1;
    }

    if (isCompleted) {
      completedScheduledCount += 1;
      runningStreak += 1;
      if (runningStreak > bestGoalStreak) {
        bestGoalStreak = runningStreak;
      }
    } else if (!isTodayPending) {
      runningStreak = 0;
    }
  }

  const currentGoalStreak = runningStreak;
  const adherencePercent =
    scheduledSoFarCount > 0
      ? Math.round((completedScheduledCount / scheduledSoFarCount) * 100)
      : 0;

  return {
    config,
    effectiveEndDateKey,
    isBeforeStart,
    isScheduledToday,
    isCompletedToday,
    isSkippedToday,
    hasEnded,
    isActiveToday,
    completionTargetCount,
    completionsTowardTarget,
    nextScheduledDateKey,
    currentGoalStreak,
    bestGoalStreak,
    scheduledSoFarCount,
    completedScheduledCount,
    skippedScheduledCount,
    adherencePercent,
  };
}

function formatShortDateKey(dateKey: string): string {
  const parts = parseDateKeyParts(dateKey);
  if (!parts) return dateKey;
  const d = new Date(parts.year, parts.monthIndex, parts.day, 12, 0, 0, 0);
  const sameYear = parts.year === new Date().getFullYear();
  return d.toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    ...(sameYear ? {} : { year: 'numeric' }),
  });
}

function formatWeekdaysShort(
  weekdays?: number[],
  weekendDays: number[] = DEFAULT_WEEKEND_DAYS,
): string {
  const unique = Array.from(
    new Set((weekdays ?? []).filter((d) => d >= 1 && d <= 7)),
  ).sort((a, b) => a - b);

  if (unique.length === 0) return '';
  if (unique.length === 7) return 'Every day';

  const normalizedWeekends = normalizeWeekendDays(weekendDays);
  const normalizedWeekdays = getWeekdayDaysFromWeekends(normalizedWeekends);

  const joined = unique.join(',');
  if (normalizedWeekdays.length > 0 && joined === normalizedWeekdays.join(',')) {
    return 'Weekdays';
  }
  if (normalizedWeekends.length > 0 && joined === normalizedWeekends.join(',')) {
    return 'Weekends';
  }

  return unique
    .map((d) => WEEKDAY_OPTIONS.find((opt) => opt.value === d)?.shortLabel ?? '')
    .filter(Boolean)
    .join(', ');
}

function formatOrdinalNumber(n: number): string {
  const mod100 = n % 100;
  if (mod100 >= 11 && mod100 <= 13) return `${n}th`;
  switch (n % 10) {
    case 1:
      return `${n}st`;
    case 2:
      return `${n}nd`;
    case 3:
      return `${n}rd`;
    default:
      return `${n}th`;
  }
}

/**
 * Formats a human-readable Google Calendar-style repeat rule summary.
 */
export function formatRepeatSummary(
  config: RepeatConfig,
  weekendDays: number[] = DEFAULT_WEEKEND_DAYS,
): string {
  const interval = Math.max(1, config.interval);
  let base = '';

  if (config.unit === 'day') {
    base = interval === 1 ? 'Every day' : `Every ${interval} days`;
  } else if (config.unit === 'week') {
    const daysLabel = formatWeekdaysShort(config.weekdays, weekendDays);
    if (interval === 1) {
      if (daysLabel === 'Every day') {
        base = 'Every day';
      } else if (daysLabel === 'Weekdays' || daysLabel === 'Weekends') {
        base = `Weekly • ${daysLabel}`;
      } else {
        base = daysLabel ? `Weekly on ${daysLabel}` : 'Every week';
      }
    } else {
      base = daysLabel
        ? `Every ${interval} weeks on ${daysLabel}`
        : `Every ${interval} weeks`;
    }
  } else if (config.unit === 'month') {
    const prefix = interval === 1 ? 'Monthly' : `Every ${interval} months`;
    if (config.monthlyBy === 'nth_weekday') {
      const ord = formatMonthOrdinalLabel(config.monthWeekOrdinal ?? 1);
      const dayName = getWeekdayFullLabel(config.monthWeekday ?? 1);
      base = `${prefix} on the ${ord} ${dayName}`;
    } else if (config.monthDay === -1) {
      base = `${prefix} on the last day`;
    } else {
      const dayNum = config.monthDay ?? 1;
      base = `${prefix} on day ${dayNum}`;
    }
  } else {
    const startParts = parseDateKeyParts(config.startDateKey);
    const dateLabel = startParts
      ? new Date(startParts.year, startParts.monthIndex, startParts.day, 12).toLocaleDateString(
          undefined,
          { month: 'short', day: 'numeric' },
        )
      : '';
    base =
      interval === 1
        ? dateLabel
          ? `Yearly on ${dateLabel}`
          : 'Every year'
        : dateLabel
          ? `Every ${interval} years on ${dateLabel}`
          : `Every ${interval} years`;
  }

  if (config.endType === 'on_date' && config.endDateKey) {
    return `${base} • Until ${formatShortDateKey(config.endDateKey)}`;
  }

  if (config.endType === 'after_count' && config.endAfterCount) {
    const count = config.endAfterCount;
    const suffix =
      config.endCountMode === 'completions'
        ? `${count} ${count === 1 ? 'completion' : 'completions'}`
        : `${count} ${count === 1 ? 'time' : 'times'}`;
    return `${base} • ${suffix}`;
  }

  return base;
}

/**
 * Formats a short badge string for goal cards and dashboard chips.
 */
export function formatRepeatCompact(
  config: RepeatConfig,
  weekendDays: number[] = DEFAULT_WEEKEND_DAYS,
): string {
  const interval = Math.max(1, config.interval);
  if (config.unit === 'day') {
    return interval === 1 ? 'Daily' : `Every ${interval}d`;
  }
  if (config.unit === 'week') {
    const daysLabel = formatWeekdaysShort(config.weekdays, weekendDays);
    if (interval === 1) {
      if (daysLabel === 'Every day') return 'Daily';
      return daysLabel || 'Weekly';
    }
    return daysLabel ? `${interval}w • ${daysLabel}` : `Every ${interval}w`;
  }
  if (config.unit === 'month') {
    const prefix = interval === 1 ? 'Monthly' : `Every ${interval}mo`;
    if (config.monthlyBy === 'nth_weekday') {
      const ord = formatMonthOrdinalLabel(config.monthWeekOrdinal ?? 1);
      const dayShort =
        WEEKDAY_OPTIONS.find((w) => w.value === (config.monthWeekday ?? 1))
          ?.shortLabel ?? 'Day';
      return `${prefix} • ${ord} ${dayShort}`;
    }
    if (config.monthDay === -1) return `${prefix} • Last day`;
    return `${prefix} • ${formatOrdinalNumber(config.monthDay ?? 1)}`;
  }
  return interval === 1 ? 'Yearly' : `Every ${interval}y`;
}

export const REPEAT_QUICK_PRESETS: RepeatPreset[] = [
  {
    id: 'daily',
    label: 'Every Day',
    buildConfig: (startDateKey, anchorDate) => ({
      ...createDefaultRepeatConfig(anchorDate),
      startDateKey,
      interval: 1,
      unit: 'day',
      endType: 'never',
    }),
  },
  {
    id: 'weekdays',
    label: 'Weekdays',
    buildConfig: (startDateKey, anchorDate) => ({
      ...createDefaultRepeatConfig(anchorDate),
      startDateKey,
      interval: 1,
      unit: 'week',
      weekdays: [2, 3, 4, 5, 6],
      endType: 'never',
    }),
  },
  {
    id: 'every_2_days',
    label: 'Every 2 Days',
    buildConfig: (startDateKey, anchorDate) => ({
      ...createDefaultRepeatConfig(anchorDate),
      startDateKey,
      interval: 2,
      unit: 'day',
      endType: 'never',
    }),
  },
  {
    id: 'weekly',
    label: 'Weekly',
    buildConfig: (startDateKey, anchorDate) => ({
      ...createDefaultRepeatConfig(anchorDate),
      startDateKey,
      interval: 1,
      unit: 'week',
      weekdays: [getExpoWeekday(startDateKey)],
      endType: 'never',
    }),
  },
  {
    id: 'monthly',
    label: 'Monthly',
    buildConfig: (startDateKey, anchorDate) => {
      const parts = parseDateKeyParts(startDateKey);
      return {
        ...createDefaultRepeatConfig(anchorDate),
        startDateKey,
        interval: 1,
        unit: 'month',
        monthlyBy: 'day_of_month',
        monthDay: parts?.day ?? 1,
        endType: 'never',
      };
    },
  },
];
