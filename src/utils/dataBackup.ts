import { Platform } from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import { Directory, File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import type { Category, Goal } from '../context/GoalContext';
import type { ThemePreference } from '../context/ThemeContext';
import type { GoalReminder, ReminderFrequency } from '../types/reminder';
import type { RepeatConfig } from '../types/repeat';
import {
  CategoryIconType,
  isEmojiIcon,
  normalizeHexColor,
} from './categoryAppearance';
import { parseDateKeyParts, parseValidDate, toLocalDateKey } from './dateUtils';
import { createReminderId, normalizeGoalReminders } from './reminderFormatting';
import {
  DEFAULT_WEEKEND_DAYS,
  normalizeRepeatConfig,
  normalizeWeekendDays,
} from './repeatSchedule';

export const BACKUP_FORMAT_ID = 'goal-management-backup';
export const BACKUP_SCHEMA_VERSION = 2;

const VALID_PRIORITIES = new Set<Goal['priority']>(['low', 'medium', 'high']);
const VALID_FREQUENCIES = new Set<ReminderFrequency>([
  'once',
  'daily',
  'weekly',
  'monthly',
]);
const BUILTIN_CATEGORY_IDS = new Set(['personal', 'work', 'health', 'finance']);

export interface GoalBackupPayload {
  format: typeof BACKUP_FORMAT_ID;
  schemaVersion: number;
  appVersion: string;
  exportedAt: string;
  data: {
    goals: Goal[];
    categories: Category[];
    longestStreak: number;
    themePreference?: ThemePreference;
    weekendDays?: number[];
  };
}

export interface BackupSummary {
  goalsCount: number;
  recurringCount: number;
  customCategoriesCount: number;
  longestStreak: number;
  exportedAt: string;
  appVersion: string;
  hasThemePreference: boolean;
}

export type ParseBackupResult =
  | {
      ok: true;
      payload: GoalBackupPayload;
      summary: BackupSummary;
    }
  | {
      ok: false;
      error: string;
    };

export type ExportDeviceResult =
  | { status: 'saved'; filename: string; locationLabel: string }
  | { status: 'cancelled' };

export type ShareBackupResult =
  | { status: 'shared'; filename: string }
  | { status: 'downloaded'; filename: string }
  | { status: 'unavailable' };

export type PickBackupFileResult =
  | { status: 'cancelled' }
  | { status: 'error'; error: string }
  | {
      status: 'ready';
      filename: string;
      payload: GoalBackupPayload;
      summary: BackupSummary;
    };

function padTwo(n: number): string {
  return String(n).padStart(2, '0');
}

export function getBackupFilename(date: Date = new Date(), withTime = false): string {
  const dateKey = toLocalDateKey(date);
  if (!withTime) {
    return `goal-management-backup-${dateKey}.json`;
  }
  const hh = padTwo(date.getHours());
  const mm = padTwo(date.getMinutes());
  const ss = padTwo(date.getSeconds());
  return `goal-management-backup-${dateKey}-${hh}${mm}${ss}.json`;
}

function stripEphemeralReminderFields(reminder?: GoalReminder): GoalReminder | undefined {
  if (!reminder || !reminder.enabled) return undefined;
  return {
    id: reminder.id || createReminderId(),
    enabled: true,
    frequency: reminder.frequency,
    hour: reminder.hour,
    minute: reminder.minute,
    ...(reminder.dateKey ? { dateKey: reminder.dateKey } : {}),
    ...(reminder.weekdays?.length ? { weekdays: [...reminder.weekdays] } : {}),
    ...(typeof reminder.monthDay === 'number'
      ? { monthDay: Math.max(1, Math.min(31, reminder.monthDay)) }
      : {}),
    ...(reminder.matchRepeatSchedule ? { matchRepeatSchedule: true } : {}),
    ...(reminder.matchRepeatSchedule && typeof reminder.offsetDays === 'number' && reminder.offsetDays > 0
      ? { offsetDays: Math.floor(reminder.offsetDays) }
      : {}),
    ...(reminder.note?.trim() ? { note: reminder.note.trim() } : {}),
  };
}

export function createBackupPayload(params: {
  goals: Goal[];
  categories: Category[];
  longestStreak: number;
  appVersion: string;
  themePreference?: ThemePreference;
  weekendDays?: number[];
}): string {
  const sanitizedGoals: Goal[] = params.goals.map((goal) => {
    const cleanReminders = normalizeGoalReminders(goal)
      .map((rem) => stripEphemeralReminderFields(rem))
      .filter((rem): rem is GoalReminder => Boolean(rem));
    const { reminder: _legacyReminder, ...restGoal } = goal;
    return {
      ...restGoal,
      ...(cleanReminders.length > 0 ? { reminders: cleanReminders } : { reminders: [] }),
    };
  });

  const payload: GoalBackupPayload = {
    format: BACKUP_FORMAT_ID,
    schemaVersion: BACKUP_SCHEMA_VERSION,
    appVersion: params.appVersion,
    exportedAt: new Date().toISOString(),
    data: {
      goals: sanitizedGoals,
      categories: params.categories,
      longestStreak: Math.max(0, Math.floor(params.longestStreak)),
      ...(params.themePreference ? { themePreference: params.themePreference } : {}),
      ...(params.weekendDays ? { weekendDays: normalizeWeekendDays(params.weekendDays) } : {}),
    },
  };

  return JSON.stringify(payload, null, 2);
}

function sanitizeCategory(raw: unknown): Category | null {
  if (!raw || typeof raw !== 'object') return null;
  const item = raw as Record<string, unknown>;
  const id = typeof item.id === 'string' ? item.id.trim() : '';
  const label = typeof item.label === 'string' ? item.label.trim() : '';
  if (!id || !label) return null;

  const icon =
    typeof item.icon === 'string' && item.icon.trim()
      ? item.icon.trim()
      : 'pricetag-outline';
  const iconType: CategoryIconType =
    item.iconType === 'emoji' || item.iconType === 'ionicon'
      ? item.iconType
      : isEmojiIcon(icon)
        ? 'emoji'
        : 'ionicon';
  const rawColor = typeof item.color === 'string' ? item.color : '#a855f7';
  const color = normalizeHexColor(rawColor) ?? '#a855f7';
  const isCustom =
    typeof item.isCustom === 'boolean'
      ? item.isCustom
      : !BUILTIN_CATEGORY_IDS.has(id);

  return {
    id,
    label,
    icon,
    iconType,
    color,
    isCustom,
  };
}

function sanitizeReminder(raw: unknown): GoalReminder | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const item = raw as Record<string, unknown>;
  if (item.enabled !== true) return undefined;

  const id =
    typeof item.id === 'string' && item.id.trim()
      ? item.id.trim()
      : createReminderId();

  const frequency =
    typeof item.frequency === 'string' &&
    VALID_FREQUENCIES.has(item.frequency as ReminderFrequency)
      ? (item.frequency as ReminderFrequency)
      : 'daily';

  const hour =
    typeof item.hour === 'number' &&
    Number.isInteger(item.hour) &&
    item.hour >= 0 &&
    item.hour <= 23
      ? item.hour
      : 9;
  const minute =
    typeof item.minute === 'number' &&
    Number.isInteger(item.minute) &&
    item.minute >= 0 &&
    item.minute <= 59
      ? item.minute
      : 0;

  const dateKey =
    typeof item.dateKey === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(item.dateKey)
      ? item.dateKey
      : undefined;

  const weekdays = Array.isArray(item.weekdays)
    ? Array.from(
        new Set(
          item.weekdays.filter(
            (d): d is number =>
              typeof d === 'number' && Number.isInteger(d) && d >= 1 && d <= 7,
          ),
        ),
      )
    : undefined;

  const monthDay =
    typeof item.monthDay === 'number' &&
    Number.isInteger(item.monthDay) &&
    item.monthDay >= 1 &&
    item.monthDay <= 31
      ? item.monthDay
      : undefined;

  const matchRepeatSchedule = item.matchRepeatSchedule === true ? true : undefined;

  const offsetDays =
    matchRepeatSchedule &&
    typeof item.offsetDays === 'number' &&
    Number.isInteger(item.offsetDays) &&
    item.offsetDays > 0 &&
    item.offsetDays <= 365
      ? item.offsetDays
      : undefined;

  const note =
    typeof item.note === 'string' && item.note.trim()
      ? item.note.trim()
      : undefined;

  return {
    id,
    enabled: true,
    frequency,
    hour,
    minute,
    ...(dateKey ? { dateKey } : {}),
    ...(weekdays?.length ? { weekdays } : {}),
    ...(monthDay !== undefined ? { monthDay } : {}),
    ...(matchRepeatSchedule ? { matchRepeatSchedule } : {}),
    ...(offsetDays !== undefined ? { offsetDays } : {}),
    ...(note ? { note } : {}),
    notificationIds: [],
  };
}

function sanitizeGoal(
  raw: unknown,
  validCategoryIds: Set<string>,
): Goal | null {
  if (!raw || typeof raw !== 'object') return null;
  const item = raw as Record<string, unknown>;
  const id = typeof item.id === 'string' ? item.id.trim() : '';
  const title = typeof item.title === 'string' ? item.title.trim() : '';
  if (!id || !title) return null;

  const description =
    typeof item.description === 'string' ? item.description.trim() : '';
  const priority: Goal['priority'] =
    typeof item.priority === 'string' &&
    VALID_PRIORITIES.has(item.priority as Goal['priority'])
      ? (item.priority as Goal['priority'])
      : 'medium';

  const rawCategory =
    typeof item.category === 'string' ? item.category.trim() : 'personal';
  const category = validCategoryIds.has(rawCategory) ? rawCategory : 'personal';

  const parsedCreated =
    typeof item.createdAt === 'string' ? parseValidDate(item.createdAt) : null;
  const createdAt = parsedCreated
    ? parsedCreated.toISOString()
    : new Date().toISOString();

  const isRecurring = Boolean(item.isRecurring);
  const completedDates = Array.isArray(item.completedDates)
    ? item.completedDates
        .filter((d): d is string => typeof d === 'string' && parseValidDate(d) !== null)
        .map((d) => parseValidDate(d)!.toISOString())
    : [];

  const todayKey = toLocalDateKey(new Date());
  const completed = isRecurring
    ? completedDates.some((d) => toLocalDateKey(parseValidDate(d)!) === todayKey)
    : Boolean(item.completed);

  const hasRecurringHistory = Boolean(
    item.hasRecurringHistory || isRecurring || completedDates.length > 1,
  );

  const repeatConfig =
    isRecurring && item.repeatConfig && typeof item.repeatConfig === 'object'
      ? normalizeRepeatConfig(
          item.repeatConfig as Partial<RepeatConfig>,
          parsedCreated ?? new Date(),
        )
      : undefined;

  const skippedDates = Array.isArray(item.skippedDates)
    ? Array.from(
        new Set(
          item.skippedDates.filter(
            (d): d is string => typeof d === 'string' && parseDateKeyParts(d) !== null,
          ),
        ),
      ).sort()
    : undefined;

  const rawRemindersList = Array.isArray(item.reminders)
    ? item.reminders
        .map((r) => sanitizeReminder(r))
        .filter((r): r is GoalReminder => Boolean(r))
    : [];
  const legacyReminder = sanitizeReminder(item.reminder);
  const reminders = normalizeGoalReminders({
    reminders:
      rawRemindersList.length > 0
        ? rawRemindersList
        : legacyReminder
          ? [legacyReminder]
          : [],
  }).map((r) => (isRecurring ? r : { ...r, matchRepeatSchedule: false, offsetDays: undefined }));

  return {
    id,
    title,
    description,
    completed,
    priority,
    category,
    createdAt,
    isRecurring,
    hasRecurringHistory,
    completedDates,
    ...(repeatConfig ? { repeatConfig } : {}),
    ...(skippedDates?.length ? { skippedDates } : {}),
    ...(reminders.length > 0 ? { reminders } : {}),
  };
}

export function parseAndValidateBackup(rawText: string): ParseBackupResult {
  const cleaned = rawText.replace(/^\uFEFF/, '').trim();
  if (!cleaned) {
    return { ok: false, error: 'The selected backup file is empty.' };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(cleaned);
  } catch {
    return {
      ok: false,
      error: 'Invalid JSON format. Please select a valid Goal Management backup file.',
    };
  }

  if (!parsed || typeof parsed !== 'object') {
    return {
      ok: false,
      error: 'Backup file structure is invalid.',
    };
  }

  const root = parsed as Record<string, unknown>;
  if (root.format !== BACKUP_FORMAT_ID) {
    return {
      ok: false,
      error: 'This file is not a Goal Management backup.',
    };
  }

  if (
    typeof root.schemaVersion !== 'number' ||
    root.schemaVersion < 1 ||
    root.schemaVersion > BACKUP_SCHEMA_VERSION
  ) {
    return {
      ok: false,
      error:
        'This backup was created with an unsupported app version. Please update Goal Management and try again.',
    };
  }

  const data = root.data as Record<string, unknown> | undefined;
  if (!data || typeof data !== 'object' || !Array.isArray(data.goals)) {
    return {
      ok: false,
      error: 'Backup file is missing goals data.',
    };
  }

  const rawCategories = Array.isArray(data.categories) ? data.categories : [];
  const seenCategoryIds = new Set<string>();
  const categories: Category[] = [];
  for (const rawCat of rawCategories) {
    const cleanCat = sanitizeCategory(rawCat);
    if (cleanCat && !seenCategoryIds.has(cleanCat.id)) {
      seenCategoryIds.add(cleanCat.id);
      categories.push(cleanCat);
    }
  }

  const validCategoryIds = new Set<string>([
    ...BUILTIN_CATEGORY_IDS,
    ...categories.map((c) => c.id),
  ]);

  const seenGoalIds = new Set<string>();
  const goals: Goal[] = [];
  for (const rawGoal of data.goals) {
    const cleanGoal = sanitizeGoal(rawGoal, validCategoryIds);
    if (cleanGoal && !seenGoalIds.has(cleanGoal.id)) {
      seenGoalIds.add(cleanGoal.id);
      goals.push(cleanGoal);
    }
  }

  const longestStreak =
    typeof data.longestStreak === 'number' && Number.isFinite(data.longestStreak)
      ? Math.max(0, Math.floor(data.longestStreak))
      : 0;

  const themePreference =
    data.themePreference === 'system' ||
    data.themePreference === 'light' ||
    data.themePreference === 'dark'
      ? data.themePreference
      : undefined;

  const weekendDays = Array.isArray(data.weekendDays)
    ? normalizeWeekendDays(
        data.weekendDays.filter(
          (d): d is number => typeof d === 'number' && Number.isInteger(d),
        ),
      )
    : undefined;

  const exportedAt =
    typeof root.exportedAt === 'string' && parseValidDate(root.exportedAt)
      ? parseValidDate(root.exportedAt)!.toISOString()
      : new Date().toISOString();

  const appVersion =
    typeof root.appVersion === 'string' && root.appVersion.trim()
      ? root.appVersion.trim()
      : 'Unknown';

  const payload: GoalBackupPayload = {
    format: BACKUP_FORMAT_ID,
    schemaVersion: root.schemaVersion,
    appVersion,
    exportedAt,
    data: {
      goals,
      categories,
      longestStreak,
      ...(themePreference ? { themePreference } : {}),
      ...(weekendDays ? { weekendDays } : { weekendDays: DEFAULT_WEEKEND_DAYS }),
    },
  };

  const summary: BackupSummary = {
    goalsCount: goals.length,
    recurringCount: goals.filter((g) => g.isRecurring).length,
    customCategoriesCount: categories.filter((c) => c.isCustom).length,
    longestStreak,
    exportedAt,
    appVersion,
    hasThemePreference: Boolean(themePreference),
  };

  return { ok: true, payload, summary };
}

function triggerWebDownload(jsonContent: string, filename: string): void {
  const blob = new Blob([jsonContent], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function isPickerCancellationError(error: unknown): boolean {
  const message =
    error instanceof Error ? error.message.toLowerCase() : String(error).toLowerCase();
  return (
    message.includes('cancel') ||
    message.includes('abort') ||
    message.includes('user did not select')
  );
}

export async function exportBackupToDeviceAsync(
  jsonContent: string,
  filename: string,
): Promise<ExportDeviceResult> {
  if (Platform.OS === 'web') {
    triggerWebDownload(jsonContent, filename);
    return { status: 'saved', filename, locationLabel: 'Downloads' };
  }

  let directory: Directory;
  try {
    directory = await Directory.pickDirectoryAsync();
  } catch (error) {
    if (isPickerCancellationError(error)) {
      return { status: 'cancelled' };
    }
    throw error;
  }

  let targetFilename = filename;
  try {
    const existingNames = new Set(directory.list().map((entry) => entry.name));
    if (existingNames.has(targetFilename)) {
      targetFilename = getBackupFilename(new Date(), true);
    }
  } catch {
    // Some SAF providers may restrict listing; fallback to timestamped name if needed
  }

  let outputFile: File;
  try {
    outputFile = directory.createFile(targetFilename, 'application/json');
  } catch {
    targetFilename = getBackupFilename(new Date(), true);
    outputFile = directory.createFile(targetFilename, 'application/json');
  }

  await outputFile.write(jsonContent, { encoding: 'utf8' });

  return {
    status: 'saved',
    filename: targetFilename,
    locationLabel: directory.name || 'Selected folder',
  };
}

export async function shareBackupToAppsAsync(
  jsonContent: string,
  filename: string,
): Promise<ShareBackupResult> {
  if (Platform.OS === 'web') {
    const nav = typeof navigator !== 'undefined' ? navigator : undefined;
    if (nav && typeof nav.share === 'function' && typeof globalThis.File === 'function') {
      try {
        const webFile = new globalThis.File([jsonContent], filename, {
          type: 'application/json',
        });
        if (!nav.canShare || nav.canShare({ files: [webFile] })) {
          await nav.share({
            title: 'Goal Management Backup',
            text: 'My Goal Management backup file',
            files: [webFile],
          });
          return { status: 'shared', filename };
        }
      } catch (error) {
        if (isPickerCancellationError(error)) {
          return { status: 'shared', filename };
        }
      }
    }

    triggerWebDownload(jsonContent, filename);
    return { status: 'downloaded', filename };
  }

  const available = await Sharing.isAvailableAsync();
  if (!available) {
    return { status: 'unavailable' };
  }

  const cacheFile = new File(Paths.cache, filename);
  cacheFile.create({ intermediates: true, overwrite: true });
  await cacheFile.write(jsonContent, { encoding: 'utf8' });

  await Sharing.shareAsync(cacheFile.uri, {
    mimeType: 'application/json',
    dialogTitle: 'Share Goal Management Backup',
    UTI: 'public.json',
  });

  return { status: 'shared', filename };
}

export async function pickBackupFileAsync(): Promise<PickBackupFileResult> {
  const result = await DocumentPicker.getDocumentAsync({
    type: ['application/json', 'text/plain', '*/*'],
    copyToCacheDirectory: true,
    multiple: false,
  });

  if (result.canceled || !result.assets?.length) {
    return { status: 'cancelled' };
  }

  const asset = result.assets[0];
  let rawText = '';

  if (Platform.OS === 'web') {
    if (asset.file) {
      rawText = await asset.file.text();
    } else {
      const response = await fetch(asset.uri);
      rawText = await response.text();
    }
  } else {
    const pickedFile = new File(asset.uri);
    rawText = await pickedFile.text();
  }

  const parsed = parseAndValidateBackup(rawText);
  if (!parsed.ok) {
    return { status: 'error', error: parsed.error };
  }

  return {
    status: 'ready',
    filename: asset.name || 'backup.json',
    payload: parsed.payload,
    summary: parsed.summary,
  };
}
