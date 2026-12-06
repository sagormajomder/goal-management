export function parseValidDate(isoString: string): Date | null {
  const date = new Date(isoString);
  return Number.isNaN(date.getTime()) ? null : date;
}

/**
 * Returns the latest valid Date from a list of ISO date strings, or null if none are valid.
 */
export function getLatestValidDate(
  isoStrings?: ReadonlyArray<string>,
): Date | null {
  if (!isoStrings || isoStrings.length === 0) return null;
  let latest: Date | null = null;
  for (const iso of isoStrings) {
    const parsed = parseValidDate(iso);
    if (parsed && (!latest || parsed.getTime() > latest.getTime())) {
      latest = parsed;
    }
  }
  return latest;
}

/**
 * Returns local calendar date string in YYYY-MM-DD format.
 */
export function toLocalDateKey(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function getMonthKey(year: number, monthIndex: number): string {
  return `${year}-${String(monthIndex + 1).padStart(2, '0')}`;
}

/**
 * Returns the Sunday (00:00 local time) of the week containing `date`.
 */
export function getWeekStart(date: Date): Date {
  const dayOfWeek = date.getDay(); // 0 = Sunday .. 6 = Saturday
  return new Date(
    date.getFullYear(),
    date.getMonth(),
    date.getDate() - dayOfWeek,
  );
}

export function getWeekKey(date: Date): string {
  return toLocalDateKey(getWeekStart(date));
}

export function formatWeekRange(weekStart: Date): string {
  const weekEnd = new Date(
    weekStart.getFullYear(),
    weekStart.getMonth(),
    weekStart.getDate() + 6,
  );

  const sameYear = weekStart.getFullYear() === weekEnd.getFullYear();
  const sameMonth = sameYear && weekStart.getMonth() === weekEnd.getMonth();

  if (sameMonth) {
    const monthName = weekStart.toLocaleDateString(undefined, {
      month: 'short',
    });
    return `${monthName} ${weekStart.getDate()} – ${weekEnd.getDate()}, ${weekStart.getFullYear()}`;
  }

  if (sameYear) {
    const startPart = weekStart.toLocaleDateString(undefined, {
      month: 'short',
      day: 'numeric',
    });
    const endPart = weekEnd.toLocaleDateString(undefined, {
      month: 'short',
      day: 'numeric',
    });
    return `${startPart} – ${endPart}, ${weekStart.getFullYear()}`;
  }

  const startFull = weekStart.toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
  const endFull = weekEnd.toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
  return `${startFull} – ${endFull}`;
}

export function formatMonthYear(year: number, monthIndex: number): string {
  return new Date(year, monthIndex, 1).toLocaleDateString(undefined, {
    month: 'long',
    year: 'numeric',
  });
}

/**
 * Collects unique local YYYY-MM-DD completion date keys across a list of goals.
 */
export function collectCompletedDateKeys(
  goals: ReadonlyArray<{ completedDates?: string[] }>,
): Set<string> {
  const keys = new Set<string>();
  for (const goal of goals) {
    if (!goal.completedDates) continue;
    for (const dateStr of goal.completedDates) {
      const parsed = parseValidDate(dateStr);
      if (parsed) {
        keys.add(toLocalDateKey(parsed));
      }
    }
  }
  return keys;
}

export interface DateKeyParts {
  year: number;
  monthIndex: number; // 0..11
  day: number; // 1..31
}

const MS_PER_DAY = 86_400_000;

/**
 * Validates and parses a YYYY-MM-DD calendar key into numeric components.
 */
export function parseDateKeyParts(dateKey: string): DateKeyParts | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateKey);
  if (!match) return null;

  const year = Number(match[1]);
  const monthIndex = Number(match[2]) - 1;
  const day = Number(match[3]);
  const check = new Date(year, monthIndex, day);

  if (
    check.getFullYear() !== year ||
    check.getMonth() !== monthIndex ||
    check.getDate() !== day
  ) {
    return null;
  }

  return { year, monthIndex, day };
}

/**
 * Converts a YYYY-MM-DD key to a local Date at the specified hour (defaults to 12:00 noon
 * to avoid DST/UTC boundary drift).
 */
export function dateKeyToLocalDate(
  dateKey: string,
  hour = 12,
  minute = 0,
): Date | null {
  const parts = parseDateKeyParts(dateKey);
  if (!parts) return null;
  return new Date(parts.year, parts.monthIndex, parts.day, hour, minute, 0, 0);
}

/**
 * Returns the number of calendar days in a given (year, monthIndex).
 */
export function getDaysInMonth(year: number, monthIndex: number): number {
  return new Date(year, monthIndex + 1, 0).getDate();
}

/**
 * Computes exact signed calendar day difference (target - start), immune to DST shifts.
 */
export function diffCalendarDays(startKey: string, targetKey: string): number {
  const start = parseDateKeyParts(startKey);
  const target = parseDateKeyParts(targetKey);
  if (!start || !target) return 0;

  const startUtc = Date.UTC(start.year, start.monthIndex, start.day);
  const targetUtc = Date.UTC(target.year, target.monthIndex, target.day);
  return Math.round((targetUtc - startUtc) / MS_PER_DAY);
}

/**
 * Adds `days` calendar days to a YYYY-MM-DD key and returns the resulting key.
 */
export function addCalendarDays(dateKey: string, days: number): string {
  const parts = parseDateKeyParts(dateKey);
  if (!parts) return dateKey;
  const next = new Date(parts.year, parts.monthIndex, parts.day + days, 12, 0, 0, 0);
  return toLocalDateKey(next);
}

/**
 * Returns the local Sunday (00:00) dateKey for the week containing `dateKey`.
 */
export function getWeekStartKey(dateKey: string): string {
  const local = dateKeyToLocalDate(dateKey, 12, 0);
  if (!local) return dateKey;
  return toLocalDateKey(getWeekStart(local));
}

/**
 * Returns JS weekday 0..6 (Sun..Sat) or Expo weekday 1..7 (Sun..Sat) for a dateKey.
 */
export function getExpoWeekday(dateKey: string): number {
  const parts = parseDateKeyParts(dateKey);
  if (!parts) return 1;
  return new Date(parts.year, parts.monthIndex, parts.day, 12, 0, 0, 0).getDay() + 1;
}

/**
 * Computes the longest consecutive calendar day streak across a set of YYYY-MM-DD keys.
 */
export function computeLongestStreakFromDateKeys(dateKeys: ReadonlySet<string>): number {
  if (dateKeys.size === 0) return 0;

  const sortedDayNumbers = Array.from(dateKeys)
    .map((key) => {
      const parts = parseDateKeyParts(key);
      if (!parts) return null;
      return Math.round(Date.UTC(parts.year, parts.monthIndex, parts.day) / MS_PER_DAY);
    })
    .filter((num): num is number => num !== null)
    .sort((a, b) => a - b);

  if (sortedDayNumbers.length === 0) return 0;

  let best = 1;
  let current = 1;
  for (let i = 1; i < sortedDayNumbers.length; i++) {
    if (sortedDayNumbers[i] === sortedDayNumbers[i - 1] + 1) {
      current += 1;
      if (current > best) best = current;
    } else if (sortedDayNumbers[i] !== sortedDayNumbers[i - 1]) {
      current = 1;
    }
  }

  return best;
}
