export function parseValidDate(isoString: string): Date | null {
  const date = new Date(isoString);
  return Number.isNaN(date.getTime()) ? null : date;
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
