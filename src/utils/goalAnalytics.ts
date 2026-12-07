import type { RepeatConfig } from '../types/repeat';
import {
  addCalendarDays,
  dateKeyToLocalDate,
  formatWeekRange,
  getDaysInMonth,
  getExpoWeekday,
  getWeekStart,
  parseDateKeyParts,
  parseValidDate,
  toLocalDateKey,
} from './dateUtils';
import {
  computeEffectiveEndDateKey,
  generatePatternOccurrenceKeys,
} from './repeatSchedule';

export type AnalyticsBarPeriod = 'week' | 'month' | 'quarter' | 'year';

export interface PeriodBarDatum {
  key: string;
  shortLabel: string;
  rangeLabel: string;
  startKey: string;
  endKey: string;
  completionCount: number;
  uniqueDaysCompleted: number;
  scheduledCount: number;
  completedScheduledCount: number;
  skippedCount: number;
  adherencePercent: number | null;
  isCurrent: boolean;
}

export interface PeriodBarSeries {
  period: AnalyticsBarPeriod;
  windowLabel: string;
  bars: PeriodBarDatum[];
  totalCompletionsInWindow: number;
  averageCompletions: number;
  averageAdherence: number | null;
  canGoPrev: boolean;
  canGoNext: boolean;
}

export interface HeatmapCell {
  dateKey: string;
  count: number;
  status: 'completed' | 'skipped' | 'missed' | 'scheduled' | 'idle';
  isToday: boolean;
  isFuture: boolean;
}

export interface HeatmapWeekColumn {
  weekStartKey: string;
  monthLabel?: string;
  cells: HeatmapCell[];
}

export interface HeatmapData {
  columns: HeatmapWeekColumn[];
  totalCompletions: number;
  activeDays: number;
}

export interface WeekdayRhythmDatum {
  expoWeekday: number; // 1 = Sun .. 7 = Sat
  shortLabel: string;
  completionCount: number;
  scheduledCount: number;
  completedScheduledCount: number;
  adherencePercent: number | null;
}

export interface WeekdayRhythmSummary {
  days: WeekdayRhythmDatum[];
  bestDayLabel: string | null;
  weakestDayLabel: string | null;
}

export interface BreakdownSlice {
  key: 'completed' | 'skipped' | 'missed';
  label: string;
  count: number;
  percent: number;
}

export interface CumulativePacePoint {
  key: string;
  label: string;
  cumulativeCount: number;
  periodCount: number;
}

const SHORT_MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

const WEEKDAY_SHORT_LABELS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function buildDateKey(year: number, monthIndex: number, day: number): string {
  return `${year}-${pad2(monthIndex + 1)}-${pad2(day)}`;
}

/**
 * Counts completion timestamps grouped by local YYYY-MM-DD calendar key.
 */
export function buildCompletionCountByDate(
  completedDates: ReadonlyArray<string>,
): {
  countsByDate: Map<string, number>;
  earliestDateKey: string | null;
} {
  const countsByDate = new Map<string, number>();
  let earliestDateKey: string | null = null;

  for (const iso of completedDates) {
    const parsed = parseValidDate(iso);
    if (!parsed) continue;
    const key = toLocalDateKey(parsed);
    countsByDate.set(key, (countsByDate.get(key) ?? 0) + 1);
    if (!earliestDateKey || key < earliestDateKey) {
      earliestDateKey = key;
    }
  }

  return { countsByDate, earliestDateKey };
}

function computePeriodBucketMetrics(params: {
  key: string;
  shortLabel: string;
  rangeLabel: string;
  startKey: string;
  endKey: string;
  isCurrent: boolean;
  todayKey: string;
  countsByDate: Map<string, number>;
  skippedSet: ReadonlySet<string>;
  repeatConfig?: RepeatConfig | null;
  effectiveEndDateKey: string | null;
}): PeriodBarDatum {
  const {
    key,
    shortLabel,
    rangeLabel,
    startKey,
    endKey,
    isCurrent,
    todayKey,
    countsByDate,
    skippedSet,
    repeatConfig,
    effectiveEndDateKey,
  } = params;

  let completionCount = 0;
  let uniqueDaysCompleted = 0;

  for (const [dateKey, count] of countsByDate.entries()) {
    if (dateKey >= startKey && dateKey <= endKey) {
      completionCount += count;
      uniqueDaysCompleted += 1;
    }
  }

  let scheduledCount = 0;
  let completedScheduledCount = 0;
  let skippedCount = 0;
  let adherencePercent: number | null = null;

  if (repeatConfig) {
    const clampedEnd =
      effectiveEndDateKey && effectiveEndDateKey < endKey
        ? effectiveEndDateKey
        : endKey;
    const upperBound = clampedEnd < todayKey ? clampedEnd : todayKey;
    const lowerBound =
      repeatConfig.startDateKey > startKey ? repeatConfig.startDateKey : startKey;

    if (lowerBound <= upperBound) {
      const occurrences = generatePatternOccurrenceKeys(repeatConfig, {
        fromDateKey: lowerBound,
        maxDateKey: upperBound,
      });

      for (const occKey of occurrences) {
        const done = countsByDate.has(occKey);
        const skipped = !done && skippedSet.has(occKey);
        if (skipped) {
          skippedCount += 1;
          continue;
        }
        const isTodayPending = occKey === todayKey && !done;
        if (!isTodayPending) {
          scheduledCount += 1;
        }
        if (done) {
          completedScheduledCount += 1;
        }
      }
    }

    adherencePercent =
      scheduledCount > 0
        ? Math.round((completedScheduledCount / scheduledCount) * 100)
        : null;
  }

  return {
    key,
    shortLabel,
    rangeLabel,
    startKey,
    endKey,
    completionCount,
    uniqueDaysCompleted,
    scheduledCount,
    completedScheduledCount,
    skippedCount,
    adherencePercent,
    isCurrent,
  };
}

/**
 * Builds a Period-over-Period bar chart series where each bar represents one full
 * Week, Month, Quarter, or Year, and carries total completions for that period.
 */
export function buildCompletionBarSeries(params: {
  completedDates: ReadonlyArray<string>;
  period: AnalyticsBarPeriod;
  pageOffset?: number; // 0 = latest window, 1 = previous window, etc.
  repeatConfig?: RepeatConfig | null;
  skippedDates?: ReadonlyArray<string>;
  createdAt?: string;
  now?: Date;
}): PeriodBarSeries {
  const now = params.now ?? new Date();
  const todayKey = toLocalDateKey(now);
  const pageOffset = Math.max(0, Math.floor(params.pageOffset ?? 0));

  const { countsByDate, earliestDateKey } = buildCompletionCountByDate(
    params.completedDates,
  );
  const skippedSet = new Set(params.skippedDates ?? []);
  const effectiveEndDateKey = params.repeatConfig
    ? computeEffectiveEndDateKey(params.repeatConfig)
    : null;

  const parsedCreated = params.createdAt ? parseValidDate(params.createdAt) : null;
  const createdKey = parsedCreated ? toLocalDateKey(parsedCreated) : todayKey;
  const anchorMinKey = [
    createdKey,
    earliestDateKey,
    params.repeatConfig?.startDateKey,
  ]
    .filter((k): k is string => Boolean(k))
    .sort()[0] ?? todayKey;

  const bars: PeriodBarDatum[] = [];
  let windowLabel = '';
  let canGoPrev = false;

  if (params.period === 'week') {
    const WINDOW_SIZE = 6;
    const currentWeekStart = getWeekStart(now);
    const currentWeekStartKey = toLocalDateKey(currentWeekStart);

    const endWindowStartKey = addCalendarDays(
      currentWeekStartKey,
      -pageOffset * WINDOW_SIZE * 7,
    );

    for (let i = WINDOW_SIZE - 1; i >= 0; i--) {
      const startKey = addCalendarDays(endWindowStartKey, -i * 7);
      const endKey = addCalendarDays(startKey, 6);
      const isCurrent = startKey === currentWeekStartKey;
      const startDate = dateKeyToLocalDate(startKey, 12, 0)!;
      const shortLabel = isCurrent
        ? 'This Wk'
        : `${SHORT_MONTHS[startDate.getMonth()]} ${startDate.getDate()}`;
      const rangeLabel = isCurrent
        ? `This Week (${formatWeekRange(startDate)})`
        : formatWeekRange(startDate);

      bars.push(
        computePeriodBucketMetrics({
          key: startKey,
          shortLabel,
          rangeLabel,
          startKey,
          endKey,
          isCurrent,
          todayKey,
          countsByDate,
          skippedSet,
          repeatConfig: params.repeatConfig,
          effectiveEndDateKey,
        }),
      );
    }

    const firstDate = dateKeyToLocalDate(bars[0].startKey, 12, 0)!;
    const lastEndDate = dateKeyToLocalDate(bars[bars.length - 1].endKey, 12, 0)!;
    const sameYear = firstDate.getFullYear() === lastEndDate.getFullYear();
    windowLabel = sameYear
      ? `${SHORT_MONTHS[firstDate.getMonth()]} ${firstDate.getDate()} – ${SHORT_MONTHS[lastEndDate.getMonth()]} ${lastEndDate.getDate()}, ${lastEndDate.getFullYear()}`
      : `${SHORT_MONTHS[firstDate.getMonth()]} ${firstDate.getDate()}, ${firstDate.getFullYear()} – ${SHORT_MONTHS[lastEndDate.getMonth()]} ${lastEndDate.getDate()}, ${lastEndDate.getFullYear()}`;
    canGoPrev = bars[0].startKey > anchorMinKey;
  } else if (params.period === 'month') {
    const WINDOW_SIZE = 6;
    const currentMonthTotal = now.getFullYear() * 12 + now.getMonth();
    const endMonthTotal = currentMonthTotal - pageOffset * WINDOW_SIZE;

    for (let i = WINDOW_SIZE - 1; i >= 0; i--) {
      const totalMonths = endMonthTotal - i;
      const year = Math.floor(totalMonths / 12);
      const monthIndex = ((totalMonths % 12) + 12) % 12;
      const daysInMonth = getDaysInMonth(year, monthIndex);
      const startKey = buildDateKey(year, monthIndex, 1);
      const endKey = buildDateKey(year, monthIndex, daysInMonth);
      const isCurrent = totalMonths === currentMonthTotal;
      const shortLabel =
        monthIndex === 0 || i === WINDOW_SIZE - 1
          ? `${SHORT_MONTHS[monthIndex]} '${String(year).slice(-2)}`
          : SHORT_MONTHS[monthIndex];
      const rangeLabel = new Date(year, monthIndex, 1).toLocaleDateString(
        undefined,
        { month: 'long', year: 'numeric' },
      );

      bars.push(
        computePeriodBucketMetrics({
          key: `${year}-${pad2(monthIndex + 1)}`,
          shortLabel,
          rangeLabel,
          startKey,
          endKey,
          isCurrent,
          todayKey,
          countsByDate,
          skippedSet,
          repeatConfig: params.repeatConfig,
          effectiveEndDateKey,
        }),
      );
    }

    const firstParts = parseDateKeyParts(bars[0].startKey)!;
    const lastParts = parseDateKeyParts(bars[bars.length - 1].startKey)!;
    windowLabel =
      firstParts.year === lastParts.year
        ? `${SHORT_MONTHS[firstParts.monthIndex]} – ${SHORT_MONTHS[lastParts.monthIndex]} ${lastParts.year}`
        : `${SHORT_MONTHS[firstParts.monthIndex]} ${firstParts.year} – ${SHORT_MONTHS[lastParts.monthIndex]} ${lastParts.year}`;
    canGoPrev = bars[0].startKey > anchorMinKey;
  } else if (params.period === 'quarter') {
    const WINDOW_SIZE = 4;
    const currentQuarterIndex = Math.floor(now.getMonth() / 3); // 0..3
    const currentQuarterTotal = now.getFullYear() * 4 + currentQuarterIndex;
    const endQuarterTotal = currentQuarterTotal - pageOffset * WINDOW_SIZE;

    for (let i = WINDOW_SIZE - 1; i >= 0; i--) {
      const totalQ = endQuarterTotal - i;
      const year = Math.floor(totalQ / 4);
      const qIndex = ((totalQ % 4) + 4) % 4; // 0..3
      const startMonth = qIndex * 3;
      const endMonth = startMonth + 2;
      const endMonthDays = getDaysInMonth(year, endMonth);
      const startKey = buildDateKey(year, startMonth, 1);
      const endKey = buildDateKey(year, endMonth, endMonthDays);
      const isCurrent = totalQ === currentQuarterTotal;
      const qNumber = qIndex + 1;

      bars.push(
        computePeriodBucketMetrics({
          key: `${year}-Q${qNumber}`,
          shortLabel: `Q${qNumber} '${String(year).slice(-2)}`,
          rangeLabel: `Q${qNumber} ${year} (${SHORT_MONTHS[startMonth]} – ${SHORT_MONTHS[endMonth]})`,
          startKey,
          endKey,
          isCurrent,
          todayKey,
          countsByDate,
          skippedSet,
          repeatConfig: params.repeatConfig,
          effectiveEndDateKey,
        }),
      );
    }

    windowLabel = `${bars[0].shortLabel} – ${bars[bars.length - 1].shortLabel}`;
    canGoPrev = bars[0].startKey > anchorMinKey;
  } else {
    // 'year': 1 bar per calendar year
    const WINDOW_SIZE = 5;
    const currentYear = now.getFullYear();
    const minParts = parseDateKeyParts(anchorMinKey);
    const earliestYear = Math.min(currentYear, minParts?.year ?? currentYear);

    const endYear = currentYear - pageOffset * WINDOW_SIZE;
    const startYear = Math.max(earliestYear, endYear - WINDOW_SIZE + 1);

    for (let year = startYear; year <= endYear; year++) {
      const startKey = buildDateKey(year, 0, 1);
      const endKey = buildDateKey(year, 11, 31);
      const isCurrent = year === currentYear;

      bars.push(
        computePeriodBucketMetrics({
          key: String(year),
          shortLabel: String(year),
          rangeLabel: isCurrent ? `${year} (Year to Date)` : String(year),
          startKey,
          endKey,
          isCurrent,
          todayKey,
          countsByDate,
          skippedSet,
          repeatConfig: params.repeatConfig,
          effectiveEndDateKey,
        }),
      );
    }

    windowLabel =
      bars.length === 1
        ? String(bars[0].shortLabel)
        : `${bars[0].shortLabel} – ${bars[bars.length - 1].shortLabel}`;
    canGoPrev = startYear > earliestYear;
  }

  const totalCompletionsInWindow = bars.reduce(
    (sum, b) => sum + b.completionCount,
    0,
  );
  const averageCompletions =
    bars.length > 0
      ? Math.round((totalCompletionsInWindow / bars.length) * 10) / 10
      : 0;

  const adherenceBars = bars.filter((b) => b.adherencePercent !== null);
  const averageAdherence =
    adherenceBars.length > 0
      ? Math.round(
          adherenceBars.reduce((sum, b) => sum + (b.adherencePercent ?? 0), 0) /
            adherenceBars.length,
        )
      : null;

  return {
    period: params.period,
    windowLabel,
    bars,
    totalCompletionsInWindow,
    averageCompletions,
    averageAdherence,
    canGoPrev,
    canGoNext: pageOffset > 0,
  };
}

/**
 * Builds a GitHub-style weekly contribution heatmap ending on the current week.
 */
export function buildHeatmapData(params: {
  completedDates: ReadonlyArray<string>;
  weeksCount?: number;
  repeatConfig?: RepeatConfig | null;
  skippedDates?: ReadonlyArray<string>;
  now?: Date;
}): HeatmapData {
  const now = params.now ?? new Date();
  const todayKey = toLocalDateKey(now);
  const weeksCount = Math.max(12, Math.min(52, params.weeksCount ?? 26));
  const { countsByDate } = buildCompletionCountByDate(params.completedDates);
  const skippedSet = new Set(params.skippedDates ?? []);
  const effectiveEndDateKey = params.repeatConfig
    ? computeEffectiveEndDateKey(params.repeatConfig)
    : null;

  const currentWeekStart = getWeekStart(now);
  const currentWeekStartKey = toLocalDateKey(currentWeekStart);
  const firstWeekStartKey = addCalendarDays(
    currentWeekStartKey,
    -(weeksCount - 1) * 7,
  );
  const finalDayKey = addCalendarDays(currentWeekStartKey, 6);

  const scheduledSet = new Set<string>();
  if (params.repeatConfig) {
    const clampedEnd =
      effectiveEndDateKey && effectiveEndDateKey < finalDayKey
        ? effectiveEndDateKey
        : finalDayKey;
    if (params.repeatConfig.startDateKey <= clampedEnd) {
      const occs = generatePatternOccurrenceKeys(params.repeatConfig, {
        fromDateKey:
          params.repeatConfig.startDateKey > firstWeekStartKey
            ? params.repeatConfig.startDateKey
            : firstWeekStartKey,
        maxDateKey: clampedEnd,
      });
      for (const k of occs) scheduledSet.add(k);
    }
  }

  const columns: HeatmapWeekColumn[] = [];
  let totalCompletions = 0;
  let activeDays = 0;
  let lastLabeledMonth = -1;

  for (let w = 0; w < weeksCount; w++) {
    const weekStartKey = addCalendarDays(firstWeekStartKey, w * 7);
    const cells: HeatmapCell[] = [];
    let weekMonthLabel: string | undefined;

    for (let d = 0; d < 7; d++) {
      const dateKey = addCalendarDays(weekStartKey, d);
      const parts = parseDateKeyParts(dateKey);
      if (parts && (parts.day <= 7 || w === 0) && parts.monthIndex !== lastLabeledMonth) {
        if (d === 0 || parts.day === 1) {
          weekMonthLabel = SHORT_MONTHS[parts.monthIndex];
          lastLabeledMonth = parts.monthIndex;
        }
      }

      const count = countsByDate.get(dateKey) ?? 0;
      const isToday = dateKey === todayKey;
      const isFuture = dateKey > todayKey;
      const isScheduled = scheduledSet.has(dateKey);
      const isSkipped = count === 0 && skippedSet.has(dateKey);

      let status: HeatmapCell['status'] = 'idle';
      if (count > 0) {
        status = 'completed';
        totalCompletions += count;
        activeDays += 1;
      } else if (isSkipped) {
        status = 'skipped';
      } else if (isFuture && isScheduled) {
        status = 'scheduled';
      } else if (!isFuture && !isToday && isScheduled) {
        status = 'missed';
      }

      cells.push({
        dateKey,
        count,
        status,
        isToday,
        isFuture,
      });
    }

    columns.push({
      weekStartKey,
      ...(weekMonthLabel ? { monthLabel: weekMonthLabel } : {}),
      cells,
    });
  }

  return { columns, totalCompletions, activeDays };
}

/**
 * Computes Sun–Sat weekday consistency and highlights strongest / weakest weekdays.
 */
export function buildWeekdayRhythm(params: {
  completedDates: ReadonlyArray<string>;
  repeatConfig?: RepeatConfig | null;
  skippedDates?: ReadonlyArray<string>;
  now?: Date;
}): WeekdayRhythmSummary {
  const now = params.now ?? new Date();
  const todayKey = toLocalDateKey(now);
  const { countsByDate } = buildCompletionCountByDate(params.completedDates);
  const skippedSet = new Set(params.skippedDates ?? []);

  const countsByWeekday = new Array<number>(7).fill(0);
  const scheduledByWeekday = new Array<number>(7).fill(0);
  const completedScheduledByWeekday = new Array<number>(7).fill(0);

  for (const [dateKey, count] of countsByDate.entries()) {
    const idx = getExpoWeekday(dateKey) - 1;
    if (idx >= 0 && idx < 7) {
      countsByWeekday[idx] += count;
    }
  }

  if (params.repeatConfig) {
    const effectiveEnd = computeEffectiveEndDateKey(params.repeatConfig);
    const upperBound =
      effectiveEnd && effectiveEnd < todayKey ? effectiveEnd : todayKey;
    if (params.repeatConfig.startDateKey <= upperBound) {
      const occs = generatePatternOccurrenceKeys(params.repeatConfig, {
        fromDateKey: params.repeatConfig.startDateKey,
        maxDateKey: upperBound,
      });

      for (const occKey of occs) {
        const done = countsByDate.has(occKey);
        if (!done && skippedSet.has(occKey)) continue;
        if (occKey === todayKey && !done) continue;
        const idx = getExpoWeekday(occKey) - 1;
        if (idx >= 0 && idx < 7) {
          scheduledByWeekday[idx] += 1;
          if (done) completedScheduledByWeekday[idx] += 1;
        }
      }
    }
  }

  const days: WeekdayRhythmDatum[] = WEEKDAY_SHORT_LABELS.map((shortLabel, idx) => {
    const scheduledCount = scheduledByWeekday[idx];
    const completedScheduledCount = completedScheduledByWeekday[idx];
    const adherencePercent =
      params.repeatConfig && scheduledCount > 0
        ? Math.round((completedScheduledCount / scheduledCount) * 100)
        : null;
    return {
      expoWeekday: idx + 1,
      shortLabel,
      completionCount: countsByWeekday[idx],
      scheduledCount,
      completedScheduledCount,
      adherencePercent,
    };
  });

  const scored = days.filter((d) =>
    params.repeatConfig ? d.scheduledCount > 0 : d.completionCount > 0,
  );

  let bestDayLabel: string | null = null;
  let weakestDayLabel: string | null = null;

  if (scored.length >= 2) {
    const sorted = [...scored].sort((a, b) => {
      if (params.repeatConfig) {
        return (b.adherencePercent ?? 0) - (a.adherencePercent ?? 0);
      }
      return b.completionCount - a.completionCount;
    });
    const best = sorted[0];
    const worst = sorted[sorted.length - 1];
    const bestScore = params.repeatConfig
      ? (best.adherencePercent ?? 0)
      : best.completionCount;
    const worstScore = params.repeatConfig
      ? (worst.adherencePercent ?? 0)
      : worst.completionCount;
    if (bestScore > worstScore) {
      bestDayLabel = params.repeatConfig
        ? `${best.shortLabel} (${best.adherencePercent}%)`
        : `${best.shortLabel} (${best.completionCount}x)`;
      weakestDayLabel = params.repeatConfig
        ? `${worst.shortLabel} (${worst.adherencePercent}%)`
        : `${worst.shortLabel} (${worst.completionCount}x)`;
    }
  }

  return { days, bestDayLabel, weakestDayLabel };
}

/**
 * Computes Completed vs Skipped vs Missed breakdown across scheduled occurrences up to today.
 */
export function buildAdherenceBreakdown(params: {
  completedDates: ReadonlyArray<string>;
  repeatConfig: RepeatConfig;
  skippedDates?: ReadonlyArray<string>;
  now?: Date;
}): BreakdownSlice[] {
  const now = params.now ?? new Date();
  const todayKey = toLocalDateKey(now);
  const { countsByDate } = buildCompletionCountByDate(params.completedDates);
  const skippedSet = new Set(params.skippedDates ?? []);
  const effectiveEnd = computeEffectiveEndDateKey(params.repeatConfig);
  const upperBound =
    effectiveEnd && effectiveEnd < todayKey ? effectiveEnd : todayKey;

  let completed = 0;
  let skipped = 0;
  let missed = 0;

  if (params.repeatConfig.startDateKey <= upperBound) {
    const occs = generatePatternOccurrenceKeys(params.repeatConfig, {
      fromDateKey: params.repeatConfig.startDateKey,
      maxDateKey: upperBound,
    });
    for (const occKey of occs) {
      if (countsByDate.has(occKey)) {
        completed += 1;
      } else if (skippedSet.has(occKey)) {
        skipped += 1;
      } else if (occKey !== todayKey) {
        missed += 1;
      }
    }
  }

  const total = completed + skipped + missed;
  const pct = (val: number) => (total > 0 ? Math.round((val / total) * 100) : 0);

  return [
    { key: 'completed', label: 'Completed', count: completed, percent: pct(completed) },
    { key: 'skipped', label: 'Skipped', count: skipped, percent: pct(skipped) },
    { key: 'missed', label: 'Missed', count: missed, percent: pct(missed) },
  ];
}

/**
 * Builds a 6-month cumulative completions curve for the Pace / Trend view.
 */
export function buildCumulativePaceSeries(params: {
  completedDates: ReadonlyArray<string>;
  monthsCount?: number;
  now?: Date;
}): CumulativePacePoint[] {
  const now = params.now ?? new Date();
  const monthsCount = Math.max(3, Math.min(12, params.monthsCount ?? 6));
  const { countsByDate } = buildCompletionCountByDate(params.completedDates);

  const currentMonthTotal = now.getFullYear() * 12 + now.getMonth();
  const firstMonthTotal = currentMonthTotal - (monthsCount - 1);
  const firstYear = Math.floor(firstMonthTotal / 12);
  const firstMonth = ((firstMonthTotal % 12) + 12) % 12;
  const firstStartKey = buildDateKey(firstYear, firstMonth, 1);

  // Seed cumulative count with all completions prior to the visible window
  let runningTotal = 0;
  for (const [dateKey, count] of countsByDate.entries()) {
    if (dateKey < firstStartKey) {
      runningTotal += count;
    }
  }

  const points: CumulativePacePoint[] = [];
  for (let i = 0; i < monthsCount; i++) {
    const totalM = firstMonthTotal + i;
    const year = Math.floor(totalM / 12);
    const monthIndex = ((totalM % 12) + 12) % 12;
    const daysInMonth = getDaysInMonth(year, monthIndex);
    const startKey = buildDateKey(year, monthIndex, 1);
    const endKey = buildDateKey(year, monthIndex, daysInMonth);

    let periodCount = 0;
    for (const [dateKey, count] of countsByDate.entries()) {
      if (dateKey >= startKey && dateKey <= endKey) {
        periodCount += count;
      }
    }
    runningTotal += periodCount;

    points.push({
      key: `${year}-${pad2(monthIndex + 1)}`,
      label: SHORT_MONTHS[monthIndex],
      cumulativeCount: runningTotal,
      periodCount,
    });
  }

  return points;
}
