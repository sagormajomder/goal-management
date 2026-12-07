import {
  CLOUD_SYNC_FILENAME,
  SyncEnvelopeV1,
} from '../types/sync';
import { getFreshGoogleAccessTokenAsync } from './googleAuth';
import { parseAndValidateSyncEnvelope } from './syncMergeEngine';

const DRIVE_FILES_API = 'https://www.googleapis.com/drive/v3/files';
const DRIVE_UPLOAD_API = 'https://www.googleapis.com/upload/drive/v3/files';

export interface DriveFileMeta {
  id: string;
  name: string;
  modifiedTime?: string;
  md5Checksum?: string;
  headRevisionId?: string;
  etag?: string;
}

export class DriveApiError extends Error {
  status: number;
  code?: string;

  constructor(message: string, status: number, code?: string) {
    super(message);
    this.name = 'DriveApiError';
    this.status = status;
    this.code = code;
  }
}

let latestClockOffsetMs = 0;

export function getServerClockOffsetMs(): number {
  return latestClockOffsetMs;
}

export function getClockAdjustedNow(): Date {
  return new Date(Date.now() + latestClockOffsetMs);
}

function updateClockOffsetFromResponse(response: Response): void {
  const dateHeader = response.headers.get('date');
  if (!dateHeader) return;
  const serverMs = Date.parse(dateHeader);
  if (!Number.isNaN(serverMs)) {
    const diff = serverMs - Date.now();
    // Ignore tiny jitter under 15 seconds; compensate meaningful skew
    latestClockOffsetMs = Math.abs(diff) > 15_000 ? diff : 0;
  }
}

function extractStrongEtag(response: Response): string | undefined {
  const raw = response.headers.get('etag')?.trim();
  if (!raw || raw.startsWith('W/') || raw.startsWith('w/')) {
    return undefined;
  }
  return raw;
}

async function fetchWithGoogleAuth(
  url: string,
  init: RequestInit = {},
  retryOnUnauthorized = true,
): Promise<Response> {
  const token = await getFreshGoogleAccessTokenAsync(false);
  const headers = new Headers(init.headers);
  headers.set('Authorization', `Bearer ${token}`);

  const response = await fetch(url, { ...init, headers });
  updateClockOffsetFromResponse(response);

  // Refresh cached Android OAuth token on 401 or stale-scope 403 once before failing
  if (
    (response.status === 401 || response.status === 403) &&
    retryOnUnauthorized
  ) {
    const freshToken = await getFreshGoogleAccessTokenAsync(true);
    const retryHeaders = new Headers(init.headers);
    retryHeaders.set('Authorization', `Bearer ${freshToken}`);
    const retryResponse = await fetch(url, { ...init, headers: retryHeaders });
    updateClockOffsetFromResponse(retryResponse);
    return retryResponse;
  }

  return response;
}

async function parseDriveError(response: Response): Promise<DriveApiError> {
  let message = `Google Drive request failed (${response.status})`;
  let code: string | undefined;
  try {
    const json = (await response.json()) as {
      error?: { message?: string; status?: string };
    };
    if (json?.error?.message) {
      message = json.error.message;
    }
    if (json?.error?.status) {
      code = json.error.status;
    }
  } catch {
    // Fallback to HTTP status message
  }
  return new DriveApiError(message, response.status, code);
}

export async function listAppDataSyncFilesAsync(): Promise<DriveFileMeta[]> {
  const query = encodeURIComponent(
    `name='${CLOUD_SYNC_FILENAME}' and trashed=false`,
  );
  const fields = encodeURIComponent(
    'files(id,name,modifiedTime,md5Checksum,headRevisionId)',
  );
  const url = `${DRIVE_FILES_API}?spaces=appDataFolder&q=${query}&orderBy=modifiedTime%20desc&fields=${fields}`;

  const response = await fetchWithGoogleAuth(url, { method: 'GET' });
  if (!response.ok) {
    throw await parseDriveError(response);
  }

  const json = (await response.json()) as { files?: DriveFileMeta[] };
  return Array.isArray(json.files) ? json.files : [];
}

export async function getSyncFileMetadataAsync(
  fileId: string,
): Promise<DriveFileMeta> {
  const fields = encodeURIComponent(
    'id,name,modifiedTime,md5Checksum,headRevisionId',
  );
  const url = `${DRIVE_FILES_API}/${encodeURIComponent(fileId)}?fields=${fields}`;
  const response = await fetchWithGoogleAuth(url, { method: 'GET' });
  if (!response.ok) {
    throw await parseDriveError(response);
  }
  const meta = (await response.json()) as DriveFileMeta;
  const etag = extractStrongEtag(response);
  return {
    ...meta,
    ...(etag ? { etag } : {}),
  };
}

export async function downloadSyncEnvelopeAsync(fileId: string): Promise<{
  envelope: SyncEnvelopeV1;
  meta: DriveFileMeta;
}> {
  const meta = await getSyncFileMetadataAsync(fileId);
  const mediaUrl = `${DRIVE_FILES_API}/${encodeURIComponent(fileId)}?alt=media`;
  const response = await fetchWithGoogleAuth(mediaUrl, { method: 'GET' });
  if (!response.ok) {
    throw await parseDriveError(response);
  }

  const rawText = await response.text();
  const envelope = parseAndValidateSyncEnvelope(rawText);
  if (!envelope) {
    throw new DriveApiError(
      'Cloud sync file format is invalid or corrupted.',
      422,
      'INVALID_SYNC_PAYLOAD',
    );
  }

  const mediaEtag = extractStrongEtag(response) ?? meta.etag;
  return {
    envelope,
    meta: {
      ...meta,
      ...(mediaEtag ? { etag: mediaEtag } : {}),
    },
  };
}

function buildMultipartBody(
  metadata: Record<string, unknown>,
  jsonContent: string,
  boundary: string,
): string {
  return [
    `--${boundary}`,
    'Content-Type: application/json; charset=UTF-8',
    '',
    JSON.stringify(metadata),
    `--${boundary}`,
    'Content-Type: application/json; charset=UTF-8',
    '',
    jsonContent,
    `--${boundary}--`,
    '',
  ].join('\r\n');
}

export async function uploadSyncEnvelopeAsync(params: {
  envelope: SyncEnvelopeV1;
  existingFileId?: string | null;
  ifMatchEtag?: string | null;
}): Promise<DriveFileMeta> {
  const boundary = `gm_sync_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
  const jsonContent = JSON.stringify(params.envelope);

  const isUpdate = Boolean(params.existingFileId);
  const url = isUpdate
    ? `${DRIVE_UPLOAD_API}/${encodeURIComponent(params.existingFileId!)}?uploadType=multipart&fields=id,name,modifiedTime,md5Checksum,headRevisionId`
    : `${DRIVE_UPLOAD_API}?uploadType=multipart&fields=id,name,modifiedTime,md5Checksum,headRevisionId`;

  const metadata = isUpdate
    ? {
        name: CLOUD_SYNC_FILENAME,
        mimeType: 'application/json',
      }
    : {
        name: CLOUD_SYNC_FILENAME,
        parents: ['appDataFolder'],
        mimeType: 'application/json',
      };

  const headers: Record<string, string> = {
    'Content-Type': `multipart/related; boundary=${boundary}`,
  };
  const validStrongEtag =
    params.ifMatchEtag &&
    !params.ifMatchEtag.startsWith('W/') &&
    !params.ifMatchEtag.startsWith('w/')
      ? params.ifMatchEtag
      : undefined;
  if (isUpdate && validStrongEtag) {
    headers['If-Match'] = validStrongEtag;
  }

  const response = await fetchWithGoogleAuth(url, {
    method: isUpdate ? 'PATCH' : 'POST',
    headers,
    body: buildMultipartBody(metadata, jsonContent, boundary),
  });

  if (!response.ok) {
    throw await parseDriveError(response);
  }

  const meta = (await response.json()) as DriveFileMeta;
  const etag = extractStrongEtag(response);
  return {
    ...meta,
    ...(etag ? { etag } : {}),
  };
}

export async function deleteAllAppDataSyncFilesAsync(): Promise<number> {
  const url = `${DRIVE_FILES_API}?spaces=appDataFolder&fields=files(id,name)`;
  const listResponse = await fetchWithGoogleAuth(url, { method: 'GET' });
  if (!listResponse.ok) {
    throw await parseDriveError(listResponse);
  }

  const json = (await listResponse.json()) as { files?: { id: string }[] };
  const files = Array.isArray(json.files) ? json.files : [];

  let deletedCount = 0;
  for (const file of files) {
    if (!file.id) continue;
    const delUrl = `${DRIVE_FILES_API}/${encodeURIComponent(file.id)}`;
    const delResponse = await fetchWithGoogleAuth(delUrl, { method: 'DELETE' });
    if (delResponse.ok || delResponse.status === 404) {
      deletedCount += 1;
    } else {
      throw await parseDriveError(delResponse);
    }
  }
  return deletedCount;
}
