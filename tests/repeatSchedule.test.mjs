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
let dateUtils;
let repeatSchedule;

before(() => {
  buildDir = mkdtempSync(join(tmpdir(), 'goal-repeat-tests-'));
  execFileSync(
    join(projectRoot, 'node_modules', '.bin', 'tsc'),
    [
      join(projectRoot, 'src', 'types', 'reminder.ts'),
      join(projectRoot, 'src', 'types', 'repeat.ts'),
      join(projectRoot, 'src', 'utils', 'dateUtils.ts'),
      join(projectRoot, 'src', 'utils', 'repeatSchedule.ts'),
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

  dateUtils = require(join(buildDir, 'utils', 'dateUtils.js'));
  repeatSchedule = require(join(buildDir, 'utils', 'repeatSchedule.js'));
});

after(() => {
  if (buildDir) {
    rmSync(buildDir, { recursive: true, force: true });
  }
});

describe('dateUtils', () => {
  it('computes calendar day differences accurately across DST transitions', () => {
    assert.equal(dateUtils.diffCalendarDays('2026-03-07', '2026-03-09'), 2);
    assert.equal(dateUtils.diffCalendarDays('2026-10-31', '2026-11-03'), 3);
    assert.equal(dateUtils.addCalendarDays('2026-02-28', 1), '2026-03-01');
  });

  it('computes longest streak across backfilled date keys', () => {
    const keys = new Set([
      '2026-11-01',
      '2026-11-02',
      '2026-11-03',
      '2026-11-04',
      '2026-11-10',
      '2026-11-11',
    ]);
    assert.equal(dateUtils.computeLongestStreakFromDateKeys(keys), 4);
  });
});

describe('repeatSchedule patterns', () => {
  it('handles every N days (every 3 days)', () => {
    const cfg = repeatSchedule.normalizeRepeatConfig({
      interval: 3,
      unit: 'day',
      startDateKey: '2026-12-01',
      endType: 'never',
    });

    assert.equal(repeatSchedule.isDateKeyScheduled(cfg, '2026-11-30'), false);
    assert.equal(repeatSchedule.isDateKeyScheduled(cfg, '2026-12-01'), true);
    assert.equal(repeatSchedule.isDateKeyScheduled(cfg, '2026-12-02'), false);
    assert.equal(repeatSchedule.isDateKeyScheduled(cfg, '2026-12-04'), true);
    assert.deepEqual(
      repeatSchedule.getUpcomingScheduledDateKeys(cfg, '2026-12-01', 4, true),
      ['2026-12-01', '2026-12-04', '2026-12-07', '2026-12-10'],
    );
  });

  it('handles every 2 weeks on Mon & Thu', () => {
    // 2026-12-07 is Monday (expo weekday 2), 2026-12-10 is Thursday (expo weekday 5)
    const cfg = repeatSchedule.normalizeRepeatConfig({
      interval: 2,
      unit: 'week',
      startDateKey: '2026-12-07',
      weekdays: [2, 5],
      endType: 'never',
    });

    assert.equal(repeatSchedule.isDateKeyScheduled(cfg, '2026-12-07'), true);
    assert.equal(repeatSchedule.isDateKeyScheduled(cfg, '2026-12-10'), true);
    // Next week (Dec 14-20) should be skipped
    assert.equal(repeatSchedule.isDateKeyScheduled(cfg, '2026-12-14'), false);
    assert.equal(repeatSchedule.isDateKeyScheduled(cfg, '2026-12-17'), false);
    // Week +2 (Dec 21, Dec 24) should match
    assert.equal(repeatSchedule.isDateKeyScheduled(cfg, '2026-12-21'), true);
    assert.equal(repeatSchedule.isDateKeyScheduled(cfg, '2026-12-24'), true);
  });

  it('handles monthly day 31 skipping short months and last day of month', () => {
    const day31Cfg = repeatSchedule.normalizeRepeatConfig({
      interval: 1,
      unit: 'month',
      startDateKey: '2026-01-31',
      monthlyBy: 'day_of_month',
      monthDay: 31,
      endType: 'never',
    });
    assert.deepEqual(
      repeatSchedule.getUpcomingScheduledDateKeys(day31Cfg, '2026-01-31', 4, true),
      ['2026-01-31', '2026-03-31', '2026-05-31', '2026-07-31'],
    );

    const lastDayCfg = repeatSchedule.normalizeRepeatConfig({
      interval: 1,
      unit: 'month',
      startDateKey: '2026-01-31',
      monthlyBy: 'day_of_month',
      monthDay: -1,
      endType: 'never',
    });
    assert.deepEqual(
      repeatSchedule.getUpcomingScheduledDateKeys(lastDayCfg, '2026-01-31', 4, true),
      ['2026-01-31', '2026-02-28', '2026-03-31', '2026-04-30'],
    );
  });

  it('handles monthly nth weekday including last weekday', () => {
    // 2nd Tuesday (expo weekday 3) every 2 months starting Jan 2026
    const secondTue = repeatSchedule.normalizeRepeatConfig({
      interval: 2,
      unit: 'month',
      startDateKey: '2026-01-01',
      monthlyBy: 'nth_weekday',
      monthWeekday: 3,
      monthWeekOrdinal: 2,
      endType: 'never',
    });
    assert.deepEqual(
      repeatSchedule.getUpcomingScheduledDateKeys(secondTue, '2026-01-01', 3, true),
      ['2026-01-13', '2026-03-10', '2026-05-12'],
    );

    // Last Sunday (expo weekday 1, ordinal -1) monthly
    const lastSun = repeatSchedule.normalizeRepeatConfig({
      interval: 1,
      unit: 'month',
      startDateKey: '2026-01-01',
      monthlyBy: 'nth_weekday',
      monthWeekday: 1,
      monthWeekOrdinal: -1,
      endType: 'never',
    });
    assert.deepEqual(
      repeatSchedule.getUpcomingScheduledDateKeys(lastSun, '2026-01-01', 3, true),
      ['2026-01-25', '2026-02-22', '2026-03-29'],
    );
  });

  it('handles yearly repeats including Feb 29 leap year', () => {
    const leapCfg = repeatSchedule.normalizeRepeatConfig({
      interval: 1,
      unit: 'year',
      startDateKey: '2024-02-29',
      endType: 'never',
    });
    assert.deepEqual(
      repeatSchedule.getUpcomingScheduledDateKeys(leapCfg, '2024-02-29', 3, true),
      ['2024-02-29', '2028-02-29', '2032-02-29'],
    );
  });
});

describe('repeatSchedule end modes & goal stats', () => {
  it('computes effective end date for scheduled occurrences count', () => {
    const cfg = repeatSchedule.normalizeRepeatConfig({
      interval: 2,
      unit: 'day',
      startDateKey: '2026-12-01',
      endType: 'after_count',
      endCountMode: 'scheduled',
      endAfterCount: 4,
    });
    assert.equal(repeatSchedule.computeEffectiveEndDateKey(cfg), '2026-12-07');
    assert.equal(repeatSchedule.isDateKeyScheduled(cfg, '2026-12-07'), true);
    assert.equal(repeatSchedule.isDateKeyScheduled(cfg, '2026-12-09'), false);
  });

  it('tracks after N completions independently of missed calendar days', () => {
    const cfg = repeatSchedule.normalizeRepeatConfig({
      interval: 1,
      unit: 'day',
      startDateKey: '2026-12-01',
      endType: 'after_count',
      endCountMode: 'completions',
      endAfterCount: 3,
    });

    // Only 2 completions so far -> still active on Dec 6
    const activeStats = repeatSchedule.computeGoalRepeatStats(
      {
        isRecurring: true,
        createdAt: '2026-12-01T12:00:00.000Z',
        repeatConfig: cfg,
        completedDates: [
          '2026-12-01T12:00:00.000Z',
          '2026-12-04T12:00:00.000Z',
        ],
      },
      '2026-12-06',
    );
    assert.equal(activeStats.hasEnded, false);
    assert.equal(activeStats.isActiveToday, true);
    assert.equal(activeStats.completionsTowardTarget, 2);
    assert.equal(activeStats.completionTargetCount, 3);

    // 3rd completion achieved today -> marked ended, but kept active today so dashboard shows completed
    const finishedTodayStats = repeatSchedule.computeGoalRepeatStats(
      {
        isRecurring: true,
        createdAt: '2026-12-01T12:00:00.000Z',
        repeatConfig: cfg,
        completedDates: [
          '2026-12-01T12:00:00.000Z',
          '2026-12-04T12:00:00.000Z',
          '2026-12-06T12:00:00.000Z',
        ],
      },
      '2026-12-06',
    );
    assert.equal(finishedTodayStats.hasEnded, true);
    assert.equal(finishedTodayStats.isActiveToday, true);

    // Next day -> no longer scheduled or active
    const nextDayStats = repeatSchedule.computeGoalRepeatStats(
      {
        isRecurring: true,
        createdAt: '2026-12-01T12:00:00.000Z',
        repeatConfig: cfg,
        completedDates: [
          '2026-12-01T12:00:00.000Z',
          '2026-12-04T12:00:00.000Z',
          '2026-12-06T12:00:00.000Z',
        ],
      },
      '2026-12-07',
    );
    assert.equal(nextDayStats.hasEnded, true);
    assert.equal(nextDayStats.isActiveToday, false);
    assert.equal(nextDayStats.nextScheduledDateKey, null);
  });

  it('computes per-goal scheduled streak preserving skipped days and adherence', () => {
    // Every 2 days starting Dec 1: Dec 1, Dec 3, Dec 5, Dec 7
    const cfg = repeatSchedule.normalizeRepeatConfig({
      interval: 2,
      unit: 'day',
      startDateKey: '2026-12-01',
      endType: 'never',
    });

    const stats = repeatSchedule.computeGoalRepeatStats(
      {
        isRecurring: true,
        createdAt: '2026-12-01T12:00:00.000Z',
        repeatConfig: cfg,
        completedDates: [
          '2026-12-01T12:00:00.000Z',
          '2026-12-05T12:00:00.000Z',
        ],
        skippedDates: ['2026-12-03'],
      },
      '2026-12-07',
    );

    // Dec 1 (done), Dec 3 (skipped -> preserved), Dec 5 (done), Dec 7 (today pending -> not counted missed)
    assert.equal(stats.currentGoalStreak, 2);
    assert.equal(stats.bestGoalStreak, 2);
    assert.equal(stats.scheduledSoFarCount, 2);
    assert.equal(stats.completedScheduledCount, 2);
    assert.equal(stats.skippedScheduledCount, 1);
    assert.equal(stats.adherencePercent, 100);
    assert.equal(stats.isScheduledToday, true);
  });

  it('formats human-readable summaries cleanly', () => {
    const summary = repeatSchedule.formatRepeatSummary({
      interval: 2,
      unit: 'week',
      startDateKey: '2026-12-07',
      weekdays: [2, 4, 6],
      endType: 'after_count',
      endAfterCount: 8,
      endCountMode: 'completions',
    });
    assert.equal(summary, 'Every 2 weeks on Mon, Wed, Fri • 8 completions');
  });

  it('supports custom country weekend days (e.g. Fri & Sat in Bangladesh)', () => {
    const bdWeekends = [6, 7]; // Fri (6), Sat (7)
    assert.deepEqual(
      repeatSchedule.getWeekdayDaysFromWeekends(bdWeekends),
      [1, 2, 3, 4, 5], // Sun..Thu
    );

    const weekdaySummary = repeatSchedule.formatRepeatSummary(
      {
        interval: 1,
        unit: 'week',
        startDateKey: '2026-12-06',
        weekdays: [1, 2, 3, 4, 5],
        endType: 'never',
      },
      bdWeekends,
    );
    assert.equal(weekdaySummary, 'Weekly • Weekdays');

    const weekendSummary = repeatSchedule.formatRepeatSummary(
      {
        interval: 1,
        unit: 'week',
        startDateKey: '2026-12-06',
        weekdays: [6, 7],
        endType: 'never',
      },
      bdWeekends,
    );
    assert.equal(weekendSummary, 'Weekly • Weekends');

    const friOnlySummary = repeatSchedule.formatRepeatCompact(
      {
        interval: 1,
        unit: 'week',
        startDateKey: '2026-12-06',
        weekdays: [6],
        endType: 'never',
      },
      [6],
    );
    assert.equal(friOnlySummary, 'Weekends');
  });
});
