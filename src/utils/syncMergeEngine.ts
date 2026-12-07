import type { GoalReminder } from '../types/reminder';
import {
  CLOUD_SYNC_FORMAT_ID,
  CLOUD_SYNC_SCHEMA_VERSION,
  CloudBackupSummary,
  SyncCategoryRecord,
  SyncDataPayload,
  SyncEnvelopeV1,
  SyncGoalRecord,
  SyncTombstones,
} from '../types/sync';
import {
  isEmojiIcon,
  normalizeHexColor,
} from './categoryAppearance';
import {
  collectCompletedDateKeys,
  computeLongestStreakFromDateKeys,
  parseDateKeyParts,
  parseValidDate,
  toLocalDateKey,
} from './dateUtils';
import { normalizeGoalReminders } from './reminderFormatting';
import {
  DEFAULT_WEEKEND_DAYS,
  normalizeRepeatConfig,
  normalizeWeekendDays,
} from './repeatSchedule';

const BUILTIN_CATEGORY_IDS = new Set(['personal', 'work', 'health', 'finance']);
const TOMBSTONE_RETENTION_MS = 90 * 24 * 60 * 60 * 1000;

export function maxIsoTimestamp(
  a?: string | null,
  b?: string | null,
): string | null {
  const da = a ? parseValidDate(a) : null;
  const db = b ? parseValidDate(b) : null;
  if (!da && !db) return null;
  if (da && !db) return da.toISOString();
  if (!da && db) return db.toISOString();
  return da!.getTime() >= db!.getTime() ? da!.toISOString() : db!.toISOString();
}

function isIsoStrictlyNewer(
  candidate?: string | null,
  baseline?: string | null,
): boolean {
  if (!candidate) return false;
  const dc = parseValidDate(candidate);
  if (!dc) return false;
  if (!baseline) return true;
  const db = parseValidDate(baseline);
  if (!db) return true;
  return dc.getTime() > db.getTime();
}

function stripNotificationIds(
  reminders?: GoalReminder[],
  isRecurring = false,
): GoalReminder[] | undefined {
  const normalized = normalizeGoalReminders({ reminders }).map((r) => {
    const cleaned = isRecurring
      ? r
      : { ...r, matchRepeatSchedule: false, offsetDays: undefined };
    return {
      ...cleaned,
      notificationIds: [],
    };
  });
  return normalized.length > 0 ? normalized : undefined;
}

function pruneRecordTimestamps(
  record: Record<string, string> | undefined,
  cutoffMs: number,
): Record<string, string> | undefined {
  if (!record) return undefined;
  const next: Record<string, string> = {};
  let count = 0;
  for (const [key, iso] of Object.entries(record)) {
    const parsed = parseValidDate(iso);
    if (parsed && parsed.getTime() >= cutoffMs) {
      next[key] = parsed.toISOString();
      count++;
    }
  }
  return count > 0 ? next : undefined;
}

function mergeDateActionMap(
  a?: Record<string, string>,
  b?: Record<string, string>,
): Record<string, string> {
  const merged: Record<string, string> = {};
  for (const src of [a, b]) {
    if (!src) continue;
    for (const [dateKey, iso] of Object.entries(src)) {
      if (!parseDateKeyParts(dateKey)) continue;
      const best = maxIsoTimestamp(merged[dateKey], iso);
      if (best) merged[dateKey] = best;
    }
  }
  return merged;
}

function dedupeTimestampsForDateKeys(
  timestamps: ReadonlyArray<string>,
): Map<string, string[]> {
  const byDate = new Map<string, string[]>();
  const seenExact = new Set<string>();

  const valid = timestamps
    .map((raw) => {
      const parsed = parseValidDate(raw);
      return parsed ? parsed.toISOString() : null;
    })
    .filter((iso): iso is string => Boolean(iso))
    .sort();

  for (const iso of valid) {
    const parsed = parseValidDate(iso)!;
    const dateKey = toLocalDateKey(parsed);
    const dedupeKey = `${dateKey}|${iso}`;
    if (seenExact.has(dedupeKey)) continue;
    seenExact.add(dedupeKey);
    const existing = byDate.get(dateKey);
    if (existing) {
      existing.push(iso);
    } else {
      byDate.set(dateKey, [iso]);
    }
  }

  return byDate;
}

function mergeSingleGoal(
  localGoal: SyncGoalRecord,
  remoteGoal: SyncGoalRecord,
  validCategoryIds: ReadonlySet<string>,
  todayKey: string,
  nowMs: number,
): SyncGoalRecord {
  const localNewer =
    parseValidDate(localGoal.updatedAt)?.getTime() ?? 0;
  const remoteNewer =
    parseValidDate(remoteGoal.updatedAt)?.getTime() ?? 0;
  const winner = remoteNewer > localNewer ? remoteGoal : localGoal;
  const mergedUpdatedAt =
    maxIsoTimestamp(localGoal.updatedAt, remoteGoal.updatedAt) ??
    new Date(nowMs).toISOString();

  // Merge completion additions vs completion removals per calendar dateKey
  const mergedCompletionAddedAt = mergeDateActionMap(
    localGoal.completionAddedAt,
    remoteGoal.completionAddedAt,
  );
  const mergedCompletionTombstones = mergeDateActionMap(
    localGoal.completionTombstones,
    remoteGoal.completionTombstones,
  );

  const localDatesMap = dedupeTimestampsForDateKeys(localGoal.completedDates);
  const remoteDatesMap = dedupeTimestampsForDateKeys(remoteGoal.completedDates);

  // Backfill implicit addedAt for legacy records lacking completionAddedAt
  for (const [dateKey, list] of localDatesMap.entries()) {
    if (!mergedCompletionAddedAt[dateKey]) {
      mergedCompletionAddedAt[dateKey] =
        maxIsoTimestamp(localGoal.updatedAt, list[list.length - 1]) ??
        localGoal.updatedAt;
    }
  }
  for (const [dateKey, list] of remoteDatesMap.entries()) {
    if (!mergedCompletionAddedAt[dateKey]) {
      mergedCompletionAddedAt[dateKey] =
        maxIsoTimestamp(remoteGoal.updatedAt, list[list.length - 1]) ??
        remoteGoal.updatedAt;
    }
  }

  const allCompletionDateKeys = new Set<string>([
    ...localDatesMap.keys(),
    ...remoteDatesMap.keys(),
  ]);

  const mergedCompletedDates: string[] = [];
  const finalCompletionAddedAt: Record<string, string> = {};
  const finalCompletionTombstones: Record<string, string> = {
    ...mergedCompletionTombstones,
  };

  for (const dateKey of Array.from(allCompletionDateKeys).sort()) {
    const addedAt = mergedCompletionAddedAt[dateKey] ?? null;
    const removedAt = mergedCompletionTombstones[dateKey] ?? null;

    if (removedAt && (!addedAt || isIsoStrictlyNewer(removedAt, addedAt))) {
      // Deletion is strictly newer than addition -> drop date
      continue;
    }

    if (addedAt) {
      finalCompletionAddedAt[dateKey] = addedAt;
    }
    if (removedAt && addedAt && !isIsoStrictlyNewer(removedAt, addedAt)) {
      delete finalCompletionTombstones[dateKey];
    }

    const combinedForDay = Array.from(
      new Set([
        ...(localDatesMap.get(dateKey) ?? []),
        ...(remoteDatesMap.get(dateKey) ?? []),
      ]),
    ).sort();
    mergedCompletedDates.push(...combinedForDay);
  }

  // Merge skippedDates vs skipTombstones
  const mergedSkipAddedAt = mergeDateActionMap(
    localGoal.skipAddedAt,
    remoteGoal.skipAddedAt,
  );
  const mergedSkipTombstones = mergeDateActionMap(
    localGoal.skipTombstones,
    remoteGoal.skipTombstones,
  );

  for (const dateKey of localGoal.skippedDates ?? []) {
    if (parseDateKeyParts(dateKey) && !mergedSkipAddedAt[dateKey]) {
      mergedSkipAddedAt[dateKey] = localGoal.updatedAt;
    }
  }
  for (const dateKey of remoteGoal.skippedDates ?? []) {
    if (parseDateKeyParts(dateKey) && !mergedSkipAddedAt[dateKey]) {
      mergedSkipAddedAt[dateKey] = remoteGoal.updatedAt;
    }
  }

  const allSkipKeys = new Set<string>([
    ...(localGoal.skippedDates ?? []),
    ...(remoteGoal.skippedDates ?? []),
  ]);
  const mergedSkippedDates: string[] = [];
  const finalSkipAddedAt: Record<string, string> = {};
  const finalSkipTombstones: Record<string, string> = {
    ...mergedSkipTombstones,
  };

  for (const dateKey of Array.from(allSkipKeys).sort()) {
    if (!parseDateKeyParts(dateKey)) continue;
    const addedAt = mergedSkipAddedAt[dateKey] ?? null;
    const removedAt = mergedSkipTombstones[dateKey] ?? null;

    if (removedAt && (!addedAt || isIsoStrictlyNewer(removedAt, addedAt))) {
      continue;
    }
    // Completion on the same day overrides skip
    if (mergedCompletedDates.some((iso) => toLocalDateKey(parseValidDate(iso)!) === dateKey)) {
      continue;
    }

    mergedSkippedDates.push(dateKey);
    if (addedAt) finalSkipAddedAt[dateKey] = addedAt;
    if (removedAt && addedAt && !isIsoStrictlyNewer(removedAt, addedAt)) {
      delete finalSkipTombstones[dateKey];
    }
  }

  const safeCategory = validCategoryIds.has(winner.category)
    ? winner.category
    : 'personal';

  const isRecurring = winner.isRecurring;
  const hasRecurringHistory = Boolean(
    localGoal.hasRecurringHistory ||
      remoteGoal.hasRecurringHistory ||
      isRecurring ||
      mergedCompletedDates.length > 1,
  );

  let completed = winner.completed;
  if (isRecurring) {
    completed = mergedCompletedDates.some((iso) => {
      const parsed = parseValidDate(iso);
      return parsed ? toLocalDateKey(parsed) === todayKey : false;
    });
  } else if (!hasRecurringHistory) {
    // Standard one-time goal: align completedDates with winner's completed status
    if (!winner.completed) {
      mergedCompletedDates.length = 0;
    } else if (mergedCompletedDates.length === 0) {
      mergedCompletedDates.push(mergedUpdatedAt);
    }
  }

  const cutoffMs = nowMs - TOMBSTONE_RETENTION_MS;
  const prunedCompletionTombs = pruneRecordTimestamps(
    finalCompletionTombstones,
    cutoffMs,
  );
  const prunedSkipTombs = pruneRecordTimestamps(finalSkipTombstones, cutoffMs);
  const cleanedReminders = stripNotificationIds(winner.reminders, isRecurring);

  return {
    id: winner.id,
    title: winner.title,
    description: winner.description,
    completed,
    priority: winner.priority,
    category: safeCategory,
    createdAt:
      parseValidDate(localGoal.createdAt)?.toISOString() ??
      parseValidDate(remoteGoal.createdAt)?.toISOString() ??
      winner.createdAt,
    updatedAt: mergedUpdatedAt,
    isRecurring,
    hasRecurringHistory,
    ...(winner.repeatConfig
      ? {
          repeatConfig: normalizeRepeatConfig(
            winner.repeatConfig,
            parseValidDate(winner.createdAt) ?? new Date(nowMs),
          ),
        }
      : {}),
    ...(mergedSkippedDates.length > 0 ? { skippedDates: mergedSkippedDates } : {}),
    completedDates: mergedCompletedDates.sort(),
    ...(cleanedReminders ? { reminders: cleanedReminders } : {}),
    ...(Object.keys(finalCompletionAddedAt).length > 0
      ? { completionAddedAt: finalCompletionAddedAt }
      : {}),
    ...(prunedCompletionTombs
      ? { completionTombstones: prunedCompletionTombs }
      : {}),
    ...(Object.keys(finalSkipAddedAt).length > 0
      ? { skipAddedAt: finalSkipAddedAt }
      : {}),
    ...(prunedSkipTombs ? { skipTombstones: prunedSkipTombs } : {}),
  };
}

/**
 * Deterministic bidirectional merge between local and remote sync payloads.
 * Handles entity tombstones, per-date completion/skip tombstones, deleted category fallback,
 * untouched starter_* goal protection, and longestStreak max preservation.
 */
export function mergeSyncDataPayloads(params: {
  local: SyncDataPayload;
  remote: SyncDataPayload;
  localHasUserModifications: boolean;
  now?: Date;
}): SyncDataPayload {
  const now = params.now ?? new Date();
  const nowMs = now.getTime();
  const todayKey = toLocalDateKey(now);
  const cutoffMs = nowMs - TOMBSTONE_RETENTION_MS;

  // 1. Merge category tombstones
  const mergedCatTombstones: Record<string, string> = {};
  const allCatTombIds = new Set([
    ...Object.keys(params.local.tombstones.categories ?? {}),
    ...Object.keys(params.remote.tombstones.categories ?? {}),
  ]);
  for (const catId of allCatTombIds) {
    if (BUILTIN_CATEGORY_IDS.has(catId)) continue;
    const latest = maxIsoTimestamp(
      params.local.tombstones.categories?.[catId],
      params.remote.tombstones.categories?.[catId],
    );
    if (latest) mergedCatTombstones[catId] = latest;
  }

  // 2. Merge categories
  const localCatMap = new Map(params.local.categories.map((c) => [c.id, c]));
  const remoteCatMap = new Map(params.remote.categories.map((c) => [c.id, c]));
  const allCatIds = new Set([...localCatMap.keys(), ...remoteCatMap.keys()]);

  const mergedCategories: SyncCategoryRecord[] = [];
  for (const catId of allCatIds) {
    const localCat = localCatMap.get(catId);
    const remoteCat = remoteCatMap.get(catId);
    const tombAt = mergedCatTombstones[catId];

    let candidate: SyncCategoryRecord | undefined;
    if (localCat && remoteCat) {
      const lt = parseValidDate(localCat.updatedAt)?.getTime() ?? 0;
      const rt = parseValidDate(remoteCat.updatedAt)?.getTime() ?? 0;
      candidate = rt > lt ? remoteCat : localCat;
    } else {
      candidate = localCat ?? remoteCat;
    }
    if (!candidate) continue;

    if (
      !BUILTIN_CATEGORY_IDS.has(catId) &&
      tombAt &&
      !isIsoStrictlyNewer(candidate.updatedAt, tombAt)
    ) {
      continue;
    }

    if (tombAt && isIsoStrictlyNewer(candidate.updatedAt, tombAt)) {
      delete mergedCatTombstones[catId];
    }

    mergedCategories.push({
      ...candidate,
      color: normalizeHexColor(candidate.color) ?? '#a855f7',
      iconType:
        candidate.iconType ?? (isEmojiIcon(candidate.icon) ? 'emoji' : 'ionicon'),
    });
  }

  const validCategoryIds = new Set<string>([
    ...BUILTIN_CATEGORY_IDS,
    ...mergedCategories.map((c) => c.id),
  ]);

  // 3. Merge goal tombstones
  const mergedGoalTombstones: Record<string, string> = {};
  const allGoalTombIds = new Set([
    ...Object.keys(params.local.tombstones.goals ?? {}),
    ...Object.keys(params.remote.tombstones.goals ?? {}),
  ]);
  for (const goalId of allGoalTombIds) {
    const latest = maxIsoTimestamp(
      params.local.tombstones.goals?.[goalId],
      params.remote.tombstones.goals?.[goalId],
    );
    if (latest) mergedGoalTombstones[goalId] = latest;
  }

  // 4. Merge goals
  const localGoalMap = new Map(params.local.goals.map((g) => [g.id, g]));
  const remoteGoalMap = new Map(params.remote.goals.map((g) => [g.id, g]));
  const allGoalIds = new Set([...localGoalMap.keys(), ...remoteGoalMap.keys()]);

  const mergedGoals: SyncGoalRecord[] = [];
  for (const goalId of allGoalIds) {
    let localGoal = localGoalMap.get(goalId);
    const remoteGoal = remoteGoalMap.get(goalId);
    const tombAt = mergedGoalTombstones[goalId];

    // Prevent untouched fresh-install starter_* goals from resurrecting/overwriting cloud starter state
    if (
      !params.localHasUserModifications &&
      goalId.startsWith('starter_') &&
      (remoteGoal !== undefined || tombAt !== undefined)
    ) {
      localGoal = undefined;
    }

    if (localGoal && remoteGoal) {
      const latestGoalUpdate = maxIsoTimestamp(
        localGoal.updatedAt,
        remoteGoal.updatedAt,
      );
      if (tombAt && !isIsoStrictlyNewer(latestGoalUpdate, tombAt)) {
        continue;
      }
      if (tombAt && isIsoStrictlyNewer(latestGoalUpdate, tombAt)) {
        delete mergedGoalTombstones[goalId];
      }
      mergedGoals.push(
        mergeSingleGoal(localGoal, remoteGoal, validCategoryIds, todayKey, nowMs),
      );
    } else {
      const single = localGoal ?? remoteGoal;
      if (!single) continue;
      if (tombAt && !isIsoStrictlyNewer(single.updatedAt, tombAt)) {
        continue;
      }
      if (tombAt && isIsoStrictlyNewer(single.updatedAt, tombAt)) {
        delete mergedGoalTombstones[goalId];
      }
      const safeCategory = validCategoryIds.has(single.category)
        ? single.category
        : 'personal';
      const cleanedReminders = stripNotificationIds(
        single.reminders,
        single.isRecurring,
      );
      const completed = single.isRecurring
        ? single.completedDates.some((iso) => {
            const p = parseValidDate(iso);
            return p ? toLocalDateKey(p) === todayKey : false;
          })
        : single.completed;

      mergedGoals.push({
        ...single,
        category: safeCategory,
        completed,
        ...(cleanedReminders ? { reminders: cleanedReminders } : { reminders: undefined }),
      });
    }
  }

  // 5. Weekend days LWW
  const localWeekendMs =
    parseValidDate(params.local.weekendDaysUpdatedAt)?.getTime() ?? 0;
  const remoteWeekendMs =
    parseValidDate(params.remote.weekendDaysUpdatedAt)?.getTime() ?? 0;
  const useRemoteWeekend = remoteWeekendMs > localWeekendMs;
  const weekendDays = normalizeWeekendDays(
    useRemoteWeekend ? params.remote.weekendDays : params.local.weekendDays,
  );
  const weekendDaysUpdatedAt =
    maxIsoTimestamp(
      params.local.weekendDaysUpdatedAt,
      params.remote.weekendDaysUpdatedAt,
    ) ?? now.toISOString();

  // 6. Longest streak = max of local, remote, and merged historical best
  const mergedDateKeys = collectCompletedDateKeys(mergedGoals);
  const historicalBest = computeLongestStreakFromDateKeys(mergedDateKeys);
  const longestStreak = Math.max(
    0,
    params.local.longestStreak || 0,
    params.remote.longestStreak || 0,
    historicalBest,
  );

  // 7. Prune expired tombstones
  const prunedTombstones: SyncTombstones = {
    goals: pruneRecordTimestamps(mergedGoalTombstones, cutoffMs) ?? {},
    categories: pruneRecordTimestamps(mergedCatTombstones, cutoffMs) ?? {},
  };

  return {
    goals: mergedGoals,
    categories: mergedCategories,
    tombstones: prunedTombstones,
    longestStreak,
    weekendDays:
      weekendDays.length > 0 ? weekendDays : [...DEFAULT_WEEKEND_DAYS],
    weekendDaysUpdatedAt,
  };
}

/**
 * Strips ephemeral notification IDs and packages a normalized SyncEnvelopeV1.
 */
export function createSyncEnvelope(params: {
  data: SyncDataPayload;
  appVersion: string;
  deviceId: string;
  revision: number;
  now?: Date;
}): SyncEnvelopeV1 {
  const nowIso = (params.now ?? new Date()).toISOString();
  const sanitizedGoals: SyncGoalRecord[] = params.data.goals.map((g) => {
    const cleanedReminders = stripNotificationIds(g.reminders, g.isRecurring);
    return {
      ...g,
      updatedAt: g.updatedAt || g.createdAt || nowIso,
      ...(cleanedReminders ? { reminders: cleanedReminders } : { reminders: [] }),
    };
  });

  return {
    format: CLOUD_SYNC_FORMAT_ID,
    schemaVersion: CLOUD_SYNC_SCHEMA_VERSION,
    appVersion: params.appVersion,
    revision: Math.max(1, Math.floor(params.revision)),
    updatedAt: nowIso,
    lastModifiedByDeviceId: params.deviceId,
    data: {
      ...params.data,
      goals: sanitizedGoals,
    },
  };
}

export function parseAndValidateSyncEnvelope(
  rawText: string,
): SyncEnvelopeV1 | null {
  try {
    const parsed = JSON.parse(rawText) as Partial<SyncEnvelopeV1> | null;
    if (
      !parsed ||
      typeof parsed !== 'object' ||
      parsed.format !== CLOUD_SYNC_FORMAT_ID ||
      parsed.schemaVersion !== CLOUD_SYNC_SCHEMA_VERSION ||
      !parsed.data ||
      !Array.isArray(parsed.data.goals) ||
      !Array.isArray(parsed.data.categories)
    ) {
      return null;
    }

    const fallbackIso =
      typeof parsed.updatedAt === 'string' && parseValidDate(parsed.updatedAt)
        ? parsed.updatedAt
        : new Date().toISOString();

    const categories: SyncCategoryRecord[] = parsed.data.categories
      .filter((c): c is SyncCategoryRecord =>
        Boolean(c && typeof c.id === 'string' && typeof c.label === 'string'),
      )
      .map((c) => ({
        ...c,
        color: normalizeHexColor(c.color) ?? '#a855f7',
        iconType: c.iconType ?? (isEmojiIcon(c.icon) ? 'emoji' : 'ionicon'),
        updatedAt:
          typeof c.updatedAt === 'string' && parseValidDate(c.updatedAt)
            ? c.updatedAt
            : fallbackIso,
      }));

    const validCatIds = new Set([
      ...BUILTIN_CATEGORY_IDS,
      ...categories.map((c) => c.id),
    ]);

    const goals: SyncGoalRecord[] = parsed.data.goals
      .filter((g): g is SyncGoalRecord =>
        Boolean(g && typeof g.id === 'string' && typeof g.title === 'string'),
      )
      .map((g) => ({
        ...g,
        category: validCatIds.has(g.category) ? g.category : 'personal',
        completedDates: Array.isArray(g.completedDates)
          ? g.completedDates.filter((d) => Boolean(parseValidDate(d)))
          : [],
        updatedAt:
          typeof g.updatedAt === 'string' && parseValidDate(g.updatedAt)
            ? g.updatedAt
            : typeof g.createdAt === 'string' && parseValidDate(g.createdAt)
              ? g.createdAt
              : fallbackIso,
        reminders: stripNotificationIds(g.reminders, Boolean(g.isRecurring)),
      }));

    return {
      format: CLOUD_SYNC_FORMAT_ID,
      schemaVersion: CLOUD_SYNC_SCHEMA_VERSION,
      appVersion:
        typeof parsed.appVersion === 'string' ? parsed.appVersion : 'Unknown',
      revision:
        typeof parsed.revision === 'number' && parsed.revision > 0
          ? parsed.revision
          : 1,
      updatedAt: fallbackIso,
      lastModifiedByDeviceId:
        typeof parsed.lastModifiedByDeviceId === 'string'
          ? parsed.lastModifiedByDeviceId
          : 'unknown',
      data: {
        goals,
        categories,
        tombstones: {
          goals: parsed.data.tombstones?.goals ?? {},
          categories: parsed.data.tombstones?.categories ?? {},
        },
        longestStreak: Math.max(0, Number(parsed.data.longestStreak) || 0),
        weekendDays: normalizeWeekendDays(parsed.data.weekendDays),
        weekendDaysUpdatedAt:
          typeof parsed.data.weekendDaysUpdatedAt === 'string' &&
          parseValidDate(parsed.data.weekendDaysUpdatedAt)
            ? parsed.data.weekendDaysUpdatedAt
            : fallbackIso,
      },
    };
  } catch {
    return null;
  }
}

export function summarizeSyncPayload(
  data: SyncDataPayload,
  updatedAt: string,
): CloudBackupSummary {
  const totalCompletions = data.goals.reduce(
    (sum, g) => sum + (g.completedDates?.length ?? 0),
    0,
  );
  return {
    goalsCount: data.goals.length,
    recurringCount: data.goals.filter((g) => g.isRecurring).length,
    customCategoriesCount: data.categories.filter((c) => c.isCustom).length,
    longestStreak: data.longestStreak,
    updatedAt,
    totalCompletions,
  };
}

/**
 * Computes a fast deterministic fingerprint for change detection (ignores ephemeral fields).
 */
export function computeSyncPayloadHash(data: SyncDataPayload): string {
  const normalized = JSON.stringify({
    goals: [...data.goals]
      .sort((a, b) => a.id.localeCompare(b.id))
      .map((g) => ({
        ...g,
        reminders: stripNotificationIds(g.reminders, g.isRecurring) ?? [],
      })),
    categories: [...data.categories].sort((a, b) => a.id.localeCompare(b.id)),
    tombstones: data.tombstones,
    longestStreak: data.longestStreak,
    weekendDays: data.weekendDays,
    weekendDaysUpdatedAt: data.weekendDaysUpdatedAt,
  });

  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < normalized.length; i++) {
    const ch = normalized.charCodeAt(i);
    h1 ^= ch;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= ch + (i & 255);
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  return `${(h1 >>> 0).toString(16)}_${(h2 >>> 0).toString(16)}`;
}
