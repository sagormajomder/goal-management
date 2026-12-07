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
let syncMergeEngine;

before(() => {
  buildDir = mkdtempSync(join(tmpdir(), 'goal-sync-tests-'));
  execFileSync(
    join(projectRoot, 'node_modules', '.bin', 'tsc'),
    [
      join(projectRoot, 'src', 'types', 'reminder.ts'),
      join(projectRoot, 'src', 'types', 'repeat.ts'),
      join(projectRoot, 'src', 'types', 'sync.ts'),
      join(projectRoot, 'src', 'utils', 'categoryAppearance.ts'),
      join(projectRoot, 'src', 'utils', 'dateUtils.ts'),
      join(projectRoot, 'src', 'utils', 'repeatSchedule.ts'),
      join(projectRoot, 'src', 'utils', 'reminderFormatting.ts'),
      join(projectRoot, 'src', 'utils', 'syncMergeEngine.ts'),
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

  syncMergeEngine = require(join(buildDir, 'utils', 'syncMergeEngine.js'));
});

after(() => {
  if (buildDir) {
    rmSync(buildDir, { recursive: true, force: true });
  }
});

function makeBasePayload(overrides = {}) {
  return {
    goals: [],
    categories: [
      { id: 'personal', label: 'Personal', icon: 'person-outline', color: '#a855f7', updatedAt: '2026-12-01T00:00:00.000Z' },
    ],
    tombstones: { goals: {}, categories: {} },
    longestStreak: 0,
    weekendDays: [1, 7],
    weekendDaysUpdatedAt: '2026-12-01T00:00:00.000Z',
    ...overrides,
  };
}

describe('syncMergeEngine concurrent & conflict scenarios', () => {
  const now = new Date(2026, 11, 7, 12, 0, 0, 0);

  it('merges concurrent edits across 2 devices on distinct goals and distinct completion dates', () => {
    const dayDec5 = new Date(2026, 11, 5, 10, 0, 0).toISOString();
    const dayDec7 = new Date(2026, 11, 7, 9, 0, 0).toISOString();

    const phoneA = makeBasePayload({
      goals: [
        {
          id: 'g_habit',
          title: 'Workout (Updated on A)',
          description: '',
          completed: true,
          priority: 'high',
          category: 'personal',
          createdAt: '2026-12-01T08:00:00.000Z',
          updatedAt: '2026-12-07T10:05:00.000Z',
          isRecurring: true,
          completedDates: [dayDec7],
          completionAddedAt: { '2026-12-07': '2026-12-07T09:00:00.000Z' },
        },
        {
          id: 'g_only_a',
          title: 'Goal from Phone A',
          description: '',
          completed: false,
          priority: 'medium',
          category: 'personal',
          createdAt: '2026-12-07T08:00:00.000Z',
          updatedAt: '2026-12-07T08:00:00.000Z',
          isRecurring: false,
          completedDates: [],
        },
      ],
      longestStreak: 3,
    });

    const phoneB = makeBasePayload({
      goals: [
        {
          id: 'g_habit',
          title: 'Workout',
          description: '',
          completed: false,
          priority: 'medium',
          category: 'personal',
          createdAt: '2026-12-01T08:00:00.000Z',
          updatedAt: '2026-12-07T10:00:00.000Z',
          isRecurring: true,
          completedDates: [dayDec5],
          completionAddedAt: { '2026-12-05': '2026-12-07T10:00:00.000Z' },
        },
        {
          id: 'g_only_b',
          title: 'Goal from Phone B',
          description: '',
          completed: false,
          priority: 'low',
          category: 'personal',
          createdAt: '2026-12-07T09:00:00.000Z',
          updatedAt: '2026-12-07T09:00:00.000Z',
          isRecurring: false,
          completedDates: [],
        },
      ],
      longestStreak: 5,
    });

    const merged = syncMergeEngine.mergeSyncDataPayloads({
      local: phoneA,
      remote: phoneB,
      localHasUserModifications: true,
      now,
    });

    assert.equal(merged.goals.length, 3);
    const habit = merged.goals.find((g) => g.id === 'g_habit');
    assert.equal(habit.title, 'Workout (Updated on A)');
    assert.equal(habit.priority, 'high');
    // Both Dec 5 (from B) and Dec 7 (from A) must survive!
    assert.equal(habit.completedDates.length, 2);
    assert.equal(habit.completed, true);
    assert.equal(merged.longestStreak, 5);
  });

  it('respects goal deletion tombstones and prevents zombie resurrection', () => {
    const phoneA = makeBasePayload({
      goals: [],
      tombstones: {
        goals: { g_deleted: '2026-12-07T11:00:00.000Z' },
        categories: {},
      },
    });

    const phoneB = makeBasePayload({
      goals: [
        {
          id: 'g_deleted',
          title: 'Old Goal',
          description: '',
          completed: false,
          priority: 'medium',
          category: 'personal',
          createdAt: '2026-12-01T00:00:00.000Z',
          updatedAt: '2026-12-05T00:00:00.000Z',
          isRecurring: false,
          completedDates: [],
        },
      ],
    });

    const merged = syncMergeEngine.mergeSyncDataPayloads({
      local: phoneB,
      remote: phoneA,
      localHasUserModifications: true,
      now,
    });

    assert.equal(merged.goals.length, 0);
    assert.ok(merged.tombstones.goals.g_deleted);
  });

  it('handles completion deletion tombstone vs backfill-after-delete accurately', () => {
    const dec1Noon = new Date(2026, 11, 1, 12, 0, 0).toISOString();

    // Phone A deleted Dec 1 at 10:00
    const phoneA = makeBasePayload({
      goals: [
        {
          id: 'g1',
          title: 'Read',
          description: '',
          completed: false,
          priority: 'medium',
          category: 'personal',
          createdAt: '2026-12-01T00:00:00.000Z',
          updatedAt: '2026-12-07T10:00:00.000Z',
          isRecurring: true,
          completedDates: [],
          completionTombstones: { '2026-12-01': '2026-12-07T10:00:00.000Z' },
        },
      ],
    });

    // Phone B still has stale Dec 1 logged earlier at 09:00 -> deletion at 10:00 must win
    const phoneBStale = makeBasePayload({
      goals: [
        {
          id: 'g1',
          title: 'Read',
          description: '',
          completed: false,
          priority: 'medium',
          category: 'personal',
          createdAt: '2026-12-01T00:00:00.000Z',
          updatedAt: '2026-12-07T09:00:00.000Z',
          isRecurring: true,
          completedDates: [dec1Noon],
          completionAddedAt: { '2026-12-01': '2026-12-07T09:00:00.000Z' },
        },
      ],
    });

    const mergedDeleted = syncMergeEngine.mergeSyncDataPayloads({
      local: phoneBStale,
      remote: phoneA,
      localHasUserModifications: true,
      now,
    });
    assert.equal(mergedDeleted.goals[0].completedDates.length, 0);

    // Now Phone B backfills Dec 1 AFTER deletion (at 11:30) -> re-completion must win!
    const phoneBReadded = makeBasePayload({
      goals: [
        {
          id: 'g1',
          title: 'Read',
          description: '',
          completed: false,
          priority: 'medium',
          category: 'personal',
          createdAt: '2026-12-01T00:00:00.000Z',
          updatedAt: '2026-12-07T11:30:00.000Z',
          isRecurring: true,
          completedDates: [dec1Noon],
          completionAddedAt: { '2026-12-01': '2026-12-07T11:30:00.000Z' },
        },
      ],
    });

    const mergedReadded = syncMergeEngine.mergeSyncDataPayloads({
      local: phoneBReadded,
      remote: phoneA,
      localHasUserModifications: true,
      now,
    });
    assert.equal(mergedReadded.goals[0].completedDates.length, 1);
  });

  it('prevents untouched starter_* goals on fresh install from resurrecting cloud-deleted starter goals', () => {
    const freshLocal = makeBasePayload({
      goals: [
        {
          id: 'starter_meal_prep',
          title: 'Organize Healthy Meal Plan',
          description: '',
          completed: false,
          priority: 'low',
          category: 'health',
          createdAt: '2026-12-07T12:00:00.000Z',
          updatedAt: '2026-12-07T12:00:00.000Z',
          isRecurring: false,
          completedDates: [],
        },
      ],
    });

    const cloudWithDeletedStarter = makeBasePayload({
      goals: [
        {
          id: 'custom_1',
          title: 'My Real Cloud Goal',
          description: '',
          completed: false,
          priority: 'high',
          category: 'work',
          createdAt: '2026-11-01T00:00:00.000Z',
          updatedAt: '2026-11-15T00:00:00.000Z',
          isRecurring: false,
          completedDates: [],
        },
      ],
      tombstones: {
        goals: { starter_meal_prep: '2026-11-02T00:00:00.000Z' },
        categories: {},
      },
    });

    const merged = syncMergeEngine.mergeSyncDataPayloads({
      local: freshLocal,
      remote: cloudWithDeletedStarter,
      localHasUserModifications: false,
      now,
    });

    assert.equal(merged.goals.length, 1);
    assert.equal(merged.goals[0].id, 'custom_1');
  });

  it('falls back to personal category when a custom category was deleted on another device', () => {
    const localWithCatGoal = makeBasePayload({
      goals: [
        {
          id: 'g_cat',
          title: 'Study',
          description: '',
          completed: false,
          priority: 'medium',
          category: 'cat_deleted',
          createdAt: '2026-12-07T10:00:00.000Z',
          updatedAt: '2026-12-07T10:00:00.000Z',
          isRecurring: false,
          completedDates: [],
        },
      ],
      categories: [
        {
          id: 'cat_deleted',
          label: 'Study',
          icon: 'book-outline',
          color: '#3b82f6',
          isCustom: true,
          updatedAt: '2026-12-01T00:00:00.000Z',
        },
      ],
    });

    const remoteDeletedCat = makeBasePayload({
      goals: [],
      categories: [],
      tombstones: {
        goals: {},
        categories: { cat_deleted: '2026-12-06T00:00:00.000Z' },
      },
    });

    const merged = syncMergeEngine.mergeSyncDataPayloads({
      local: localWithCatGoal,
      remote: remoteDeletedCat,
      localHasUserModifications: true,
      now,
    });

    assert.equal(merged.categories.length, 0);
    assert.equal(merged.goals[0].category, 'personal');
  });

  it('strips ephemeral notificationIds when creating sync envelopes', () => {
    const env = syncMergeEngine.createSyncEnvelope({
      data: makeBasePayload({
        goals: [
          {
            id: 'g1',
            title: 'Test',
            description: '',
            completed: false,
            priority: 'high',
            category: 'personal',
            createdAt: '2026-12-07T00:00:00.000Z',
            updatedAt: '2026-12-07T00:00:00.000Z',
            isRecurring: false,
            completedDates: [],
            reminders: [
              {
                id: 'r1',
                enabled: true,
                frequency: 'daily',
                hour: 9,
                minute: 0,
                notificationIds: ['android-id-123', 'android-id-456'],
              },
            ],
          },
        ],
      }),
      appVersion: '2.1.1',
      deviceId: 'dev_1',
      revision: 1,
      now,
    });

    assert.deepEqual(env.data.goals[0].reminders[0].notificationIds, []);
    const parsed = syncMergeEngine.parseAndValidateSyncEnvelope(JSON.stringify(env));
    assert.ok(parsed);
    assert.equal(parsed.data.goals[0].title, 'Test');
  });
});
