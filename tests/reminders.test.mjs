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
let reminderFormatting;
let repeatSchedule;

before(() => {
  buildDir = mkdtempSync(join(tmpdir(), 'goal-reminder-tests-'));
  execFileSync(
    join(projectRoot, 'node_modules', '.bin', 'tsc'),
    [
      join(projectRoot, 'src', 'types', 'reminder.ts'),
      join(projectRoot, 'src', 'types', 'repeat.ts'),
      join(projectRoot, 'src', 'utils', 'dateUtils.ts'),
      join(projectRoot, 'src', 'utils', 'repeatSchedule.ts'),
      join(projectRoot, 'src', 'utils', 'reminderFormatting.ts'),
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
  reminderFormatting = require(join(buildDir, 'utils', 'reminderFormatting.js'));
});

after(() => {
  if (buildDir) {
    rmSync(buildDir, { recursive: true, force: true });
  }
});

describe('monthly 1-31 auto-fallback', () => {
  it('clamps day 31 to Feb 28 in non-leap year, Feb 29 in leap year, and Apr 30', () => {
    const febNonLeap = reminderFormatting.resolveMonthlyTriggerDate(2026, 1, 31, 9, 0);
    assert.equal(febNonLeap.getFullYear(), 2026);
    assert.equal(febNonLeap.getMonth(), 1);
    assert.equal(febNonLeap.getDate(), 28);

    const febLeap = reminderFormatting.resolveMonthlyTriggerDate(2028, 1, 31, 9, 0);
    assert.equal(febLeap.getFullYear(), 2028);
    assert.equal(febLeap.getMonth(), 1);
    assert.equal(febLeap.getDate(), 29);

    const apr30 = reminderFormatting.resolveMonthlyTriggerDate(2026, 3, 31, 9, 0);
    assert.equal(apr30.getFullYear(), 2026);
    assert.equal(apr30.getMonth(), 3);
    assert.equal(apr30.getDate(), 30);

    const may31 = reminderFormatting.resolveMonthlyTriggerDate(2026, 4, 31, 9, 0);
    assert.equal(may31.getFullYear(), 2026);
    assert.equal(may31.getMonth(), 4);
    assert.equal(may31.getDate(), 31);
  });

  it('generates upcoming fallback dates across year boundaries for day 30', () => {
    const now = new Date(2026, 11, 15, 8, 0, 0, 0); // Dec 15, 2026
    const upcoming = reminderFormatting.getUpcomingMonthlyTriggerDates(30, 9, 0, 4, now);
    assert.deepEqual(
      upcoming.map((d) => `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`),
      ['2026-12-30', '2027-1-30', '2027-2-28', '2027-3-30'],
    );
  });
});

describe('distinct reminders & deduplication', () => {
  it('treats identical schedules as duplicates regardless of id, note, or weekday order', () => {
    const existing = [
      {
        id: 'rem_1',
        enabled: true,
        frequency: 'weekly',
        weekdays: [2, 4, 6],
        hour: 9,
        minute: 0,
        note: 'First note',
      },
      {
        id: 'rem_2',
        enabled: true,
        frequency: 'daily',
        hour: 18,
        minute: 30,
      },
    ];

    assert.equal(
      reminderFormatting.isDuplicateReminder(
        {
          id: 'rem_new',
          enabled: true,
          frequency: 'weekly',
          weekdays: [6, 2, 4],
          hour: 9,
          minute: 0,
          note: 'Different note',
        },
        existing,
      ),
      true,
    );

    // Editing the same reminder ID should NOT flag itself as a duplicate
    assert.equal(
      reminderFormatting.isDuplicateReminder(
        {
          id: 'rem_1',
          enabled: true,
          frequency: 'weekly',
          weekdays: [2, 4, 6],
          hour: 9,
          minute: 0,
        },
        existing,
        'rem_1',
      ),
      false,
    );

    // Weekly with all 7 days selected is equivalent to Daily at the same time
    assert.equal(
      reminderFormatting.isDuplicateReminder(
        {
          id: 'rem_7days',
          enabled: true,
          frequency: 'weekly',
          weekdays: [1, 2, 3, 4, 5, 6, 7],
          hour: 18,
          minute: 30,
        },
        existing,
      ),
      true,
    );
  });

  it('distinguishes Repeat-matched reminders by offsetDays and time', () => {
    const existing = [
      {
        id: 'rem_on_day',
        enabled: true,
        frequency: 'daily',
        matchRepeatSchedule: true,
        offsetDays: 0,
        hour: 9,
        minute: 0,
      },
    ];

    assert.equal(
      reminderFormatting.isDuplicateReminder(
        {
          id: 'rem_1d',
          enabled: true,
          frequency: 'daily',
          matchRepeatSchedule: true,
          offsetDays: 1,
          hour: 9,
          minute: 0,
        },
        existing,
      ),
      false,
    );

    assert.equal(
      reminderFormatting.isDuplicateReminder(
        {
          id: 'rem_dup',
          enabled: true,
          frequency: 'daily',
          matchRepeatSchedule: true,
          offsetDays: 0,
          hour: 9,
          minute: 0,
        },
        existing,
      ),
      true,
    );
  });

  it('auto-suggests a distinct non-duplicate reminder when adding multiple', () => {
    const now = new Date(2026, 11, 6, 10, 0, 0, 0);
    const list = [];
    for (let i = 0; i < 4; i++) {
      const next = reminderFormatting.createDistinctDefaultReminder(true, list, now);
      assert.equal(reminderFormatting.isDuplicateReminder(next, list), false);
      list.push(next);
    }
    assert.equal(list.length, 4);
  });
});

describe('relative day offsets on Repeat schedules', () => {
  it('computes 1 day before and 1 week before accurately across occurrences', () => {
    const monthlyCfg = repeatSchedule.normalizeRepeatConfig({
      interval: 1,
      unit: 'month',
      startDateKey: '2026-12-01',
      monthlyBy: 'day_of_month',
      monthDay: 15,
      endType: 'never',
    });
    const now = new Date(2026, 11, 6, 10, 0, 0, 0); // Dec 6, 2026

    const oneWeekBefore = reminderFormatting.getNextReminderDate(
      {
        id: 'r1',
        enabled: true,
        frequency: 'daily',
        matchRepeatSchedule: true,
        offsetDays: 7,
        hour: 9,
        minute: 0,
      },
      now,
      { repeatConfig: monthlyCfg },
    );
    assert.ok(oneWeekBefore);
    assert.equal(
      `${oneWeekBefore.getFullYear()}-${oneWeekBefore.getMonth() + 1}-${oneWeekBefore.getDate()}`,
      '2026-12-8',
    );

    const oneDayBefore = reminderFormatting.getNextReminderDate(
      {
        id: 'r2',
        enabled: true,
        frequency: 'daily',
        matchRepeatSchedule: true,
        offsetDays: 1,
        hour: 18,
        minute: 0,
      },
      now,
      { repeatConfig: monthlyCfg },
    );
    assert.ok(oneDayBefore);
    assert.equal(
      `${oneDayBefore.getFullYear()}-${oneDayBefore.getMonth() + 1}-${oneDayBefore.getDate()}`,
      '2026-12-14',
    );
  });
});

describe('legacy single-reminder migration', () => {
  it('migrates legacy goal.reminder to deduplicated reminders[] with stable id', () => {
    const migrated = reminderFormatting.normalizeGoalReminders({
      reminder: {
        enabled: true,
        frequency: 'monthly',
        monthDay: 28,
        hour: 9,
        minute: 0,
        note: '  Pay rent  ',
      },
    });
    assert.equal(migrated.length, 1);
    assert.ok(migrated[0].id);
    assert.equal(migrated[0].monthDay, 28);
    assert.equal(migrated[0].note, 'Pay rent');
  });
});
