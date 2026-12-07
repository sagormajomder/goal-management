import type { GoalReminder } from './reminder';
import type { RepeatConfig } from './repeat';
import type { CategoryIconType } from '../utils/categoryAppearance';

export const CLOUD_SYNC_FORMAT_ID = 'goal-management-cloud-sync';
export const CLOUD_SYNC_SCHEMA_VERSION = 1;
export const CLOUD_SYNC_FILENAME = 'goal-management-sync-v1.json';

export type GoalPriority = 'low' | 'medium' | 'high';

export interface SyncCategoryRecord {
  id: string;
  label: string;
  icon: string;
  iconType?: CategoryIconType;
  color: string;
  isCustom?: boolean;
  updatedAt: string;
}

export interface SyncGoalRecord {
  id: string;
  title: string;
  description: string;
  completed: boolean;
  priority: GoalPriority;
  category: string;
  createdAt: string;
  updatedAt: string;
  isRecurring: boolean;
  hasRecurringHistory?: boolean;
  repeatConfig?: RepeatConfig;
  skippedDates?: string[];
  completedDates: string[];
  reminders?: GoalReminder[];
  completionAddedAt?: Record<string, string>;
  completionTombstones?: Record<string, string>;
  skipAddedAt?: Record<string, string>;
  skipTombstones?: Record<string, string>;
}

export interface SyncTombstones {
  goals: Record<string, string>;
  categories: Record<string, string>;
}

export interface SyncDataPayload {
  goals: SyncGoalRecord[];
  categories: SyncCategoryRecord[];
  tombstones: SyncTombstones;
  longestStreak: number;
  weekendDays: number[];
  weekendDaysUpdatedAt: string;
}

export interface SyncEnvelopeV1 {
  format: typeof CLOUD_SYNC_FORMAT_ID;
  schemaVersion: typeof CLOUD_SYNC_SCHEMA_VERSION;
  appVersion: string;
  revision: number;
  updatedAt: string;
  lastModifiedByDeviceId: string;
  data: SyncDataPayload;
}

export interface GoogleUserProfile {
  id: string;
  email: string;
  name: string | null;
  photo: string | null;
  grantedScopes: string[];
}

export type CloudSyncStatus =
  | 'signed_out'
  | 'idle'
  | 'syncing'
  | 'offline_pending'
  | 'paused_remote_deleted'
  | 'scope_missing'
  | 'error';

export type FirstLoginConflictChoice =
  | 'merge'
  | 'use_cloud'
  | 'keep_local';

export interface CloudBackupSummary {
  goalsCount: number;
  recurringCount: number;
  customCategoriesCount: number;
  longestStreak: number;
  updatedAt: string;
  totalCompletions: number;
}

export interface PendingSyncConflict {
  reason: 'first_login_local_modified' | 'account_switched';
  previousAccountEmail?: string | null;
  incomingUser: GoogleUserProfile;
  localSummary: CloudBackupSummary;
  cloudSummary: CloudBackupSummary;
  remoteEnvelope: SyncEnvelopeV1;
  remoteEtag: string;
}
