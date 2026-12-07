import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const projectRoot = resolve(import.meta.dirname, '..');

let buildDir;
let goalAnalytics;
let repeatSchedule;

before(() => {
  buildDir = mkdtempSync(join(tmpdir(), 'goal-analytics-tests-'));
  execFileSync(
    join(projectRoot, 'node_modules', '.bin', 'tsc'),
    [
      join(projectRoot, 'src', 'types', 'reminder.ts'),
      join(projectRoot, 'src', 'types', 'repeat.ts'),
      join(projectRoot, 'src', 'utils', 'dateUtils.ts'),
      join(projectRoot, 'src', 'utils', 'repeatSchedule.ts'),
      join(projectRoot, 'src', 'utils', 'goalAnalytics.ts'),
      '--outDir',
      buildDir,
      '--module',
      'commonjs',
      '--target',
      'es2022',
      '--esModuleInterop',
      '--strict',
      '--skipLibCheck',
      '--ignoreConfig',
    ],
    { cwd: buildDir, stdio: 'pipe' },
  );

  repeatSchedule = require(join(buildDir, 'utils', 'repeatSchedule.js'));
  goalAnalytics = require(join(buildDir, 'utils', 'goalAnalytics.js'));
});

after(() => {
  if (buildDir) {
    rmSync(buildDir, { recursive: true, force: true });
  }
});

describe('goalAnalytics period bar series', () => {
  const sampleDates = [
    '2025-11-15T12:00:00.000Z',
    '2026-01-10T12:00:00.000Z',
    '2026-10-05T12:00:00.000Z',
    '2026-10-12T12:00:00.000Z',
    '2026-11-03T12:00:00.000Z',
    '2026-12-01T12:00:00.000Z',
    '2026-12-02T12:00:00.000Z',
    '2026-12-07T08:00:00.000Z',
  ];
  const now = new Date(2026, 11, 7, 12, 0, 0, 0); // Mon Dec 7, 2026

  it('produces 1 bar per week with accurate completion totals and pagination', () => {
    const series = goalAnalytics.buildCompletionBarSeries({
      completedDates: sampleDates,
      period: 'week',
      pageOffset: 0,
      createdAt: '2025-11-01T00:00:00.000Z',
      now,
    });

    assert.equal(series.bars.length, 6);
    assert.equal(series.bars[5].isCurrent, true);
    assert.equal(series.bars[5].shortLabel, 'This Wk');
    assert.equal(series.bars[5].completionCount, 1); // Dec 7
    assert.equal(series.bars[4].completionCount, 2); // Nov 29 - Dec 5 (Dec 1, Dec 2)
    assert.equal(series.canGoPrev, true);
    assert.equal(series.canGoNext, false);

    const prevSeries = goalAnalytics.buildCompletionBarSeries({
      completedDates: sampleDates,
      period: 'week',
      pageOffset: 1,
      createdAt: '2025-11-01T00:00:00.000Z',
      now,
    });
    assert.equal(prevSeries.canGoNext, true);
  });

  it('produces 1 bar per month with total completions per month', () => {
    const series = goalAnalytics.buildCompletionBarSeries({
      completedDates: sampleDates,
      period: 'month',
      pageOffset: 0,
      createdAt: '2025-11-01T00:00:00.000Z',
      now,
    });

    assert.equal(series.bars.length, 6); // Jul..Dec 2026
    const oct = series.bars.find((b) => b.key === '2026-10');
    const nov = series.bars.find((b) => b.key === '2026-11');
    const dec = series.bars.find((b) => b.key === '2026-12');
    assert.equal(oct.completionCount, 2);
    assert.equal(nov.completionCount, 1);
    assert.equal(dec.completionCount, 3);
    assert.equal(dec.isCurrent, true);
  });

  it('produces 1 bar per quarter across 4 quarters', () => {
    const series = goalAnalytics.buildCompletionBarSeries({
      completedDates: sampleDates,
      period: 'quarter',
      pageOffset: 0,
      createdAt: '2025-11-01T00:00:00.000Z',
      now,
    });

    assert.equal(series.bars.length, 4); // Q1..Q4 2026
    assert.equal(series.bars[0].key, '2026-Q1');
    assert.equal(series.bars[0].completionCount, 1); // Jan 10
    assert.equal(series.bars[3].key, '2026-Q4');
    assert.equal(series.bars[3].completionCount, 6); // Oct(2) + Nov(1) + Dec(3)
    assert.equal(series.bars[3].isCurrent, true);
  });

  it('produces 1 bar per year from earliest relevant year to current year', () => {
    const series = goalAnalytics.buildCompletionBarSeries({
      completedDates: sampleDates,
      period: 'year',
      pageOffset: 0,
      createdAt: '2025-11-01T00:00:00.000Z',
      now,
    });

    assert.equal(series.bars.length, 2); // 2025, 2026
    assert.equal(series.bars[0].key, '2025');
    assert.equal(series.bars[0].completionCount, 1);
    assert.equal(series.bars[1].key, '2026');
    assert.equal(series.bars[1].completionCount, 7);
    assert.equal(series.bars[1].isCurrent, true);
  });

  it('computes adherence percent per period respecting repeatConfig and skipped dates', () => {
    const cfg = repeatSchedule.normalizeRepeatConfig({
      interval: 1,
      unit: 'day',
      startDateKey: '2026-12-01',
      endType: 'never',
    });

    const series = goalAnalytics.buildCompletionBarSeries({
      completedDates: [
        '2026-12-01T12:00:00.000Z',
        '2026-12-02T12:00:00.000Z',
        '2026-12-04T12:00:00.000Z',
      ],
      skippedDates: ['2026-12-03'],
      repeatConfig: cfg,
      period: 'month',
      createdAt: '2026-12-01T00:00:00.000Z',
      now, // Dec 7 (today pending -> not counted missed)
    });

    const dec = series.bars.find((b) => b.key === '2026-12');
    // Dec 1..6 = 6 days, Dec 3 skipped -> 5 scheduled for adherence; completed = 3 -> 60%
    assert.equal(dec.scheduledCount, 5);
    assert.equal(dec.completedScheduledCount, 3);
    assert.equal(dec.skippedCount, 1);
    assert.equal(dec.adherencePercent, 60);
  });
});

describe('goalAnalytics insights (heatmap, weekday, breakdown, pace)', () => {
  it('builds heatmap cells and weekday rhythm accurately', () => {
    const now = new Date(2026, 11, 7, 12, 0, 0, 0); // Monday
    const completed = [
      new Date(2026, 11, 7, 9, 0, 0).toISOString(), // Mon
      new Date(2026, 11, 7, 18, 0, 0).toISOString(), // Mon (2x)
      new Date(2026, 11, 0, 12, 0, 0).toISOString(), // Nov 30 (Mon)
      new Date(2026, 11, 2, 12, 0, 0).toISOString(), // Wed
    ];

    const heatmap = goalAnalytics.buildHeatmapData({
      completedDates: completed,
      weeksCount: 26,
      now,
    });
    assert.equal(heatmap.columns.length, 26);
    assert.equal(heatmap.totalCompletions, 4);
    assert.equal(heatmap.activeDays, 3);

    const rhythm = goalAnalytics.buildWeekdayRhythm({
      completedDates: completed,
      now,
    });
    const mon = rhythm.days.find((d) => d.shortLabel === 'Mon');
    const wed = rhythm.days.find((d) => d.shortLabel === 'Wed');
    assert.equal(mon.completionCount, 3);
    assert.equal(wed.completionCount, 1);
    assert.equal(rhythm.bestDayLabel, 'Mon (3x)');
  });
});
