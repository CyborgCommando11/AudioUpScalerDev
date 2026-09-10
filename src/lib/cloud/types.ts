export type CloudKind = 'none' | 'hosted' | 'byo' | 'local';

export type CloudSyncStatus = 'idle' | 'uploading' | 'synced' | 'error' | 'unavailable';

export interface SupabaseCredentials {
  url: string;
  anonKey: string;
  source: 'env' | 'byo';
}

export interface CloudQuota {
  usedBytes: number;
  limitBytes: number;
}

export interface CloudObject {
  queueUseId: string;
  fileIdentity: string;
  storagePath: string;
  filename: string;
  mimeType: string;
  byteSize: number;
  codec?: string | null;
  layout?: string | null;
  sampleRate?: number | null;
  createdAt: string;
}

export interface CloudUploadInput {
  queueUseId: string;
  fileIdentity: string;
  filename: string;
  /** Rendered audio as an ArrayBuffer — never a Blob, matching IndexedDB rules. */
  data: ArrayBuffer;
  mimeType: string;
  codec?: string;
  layout?: string;
  sampleRate?: number;
  previewSeconds: number;
  entitled: boolean;
}

export type CloudDenyReason =
  | 'unpaid'
  | 'preview'
  | 'missing-identity'
  | 'missing-audio'
  | 'unauthenticated'
  | 'not-configured'
  | 'quota'
  | 'rls'
  | 'failed';

export type CloudAllowReason = 'paid';

export type CloudUploadDecision =
  | { allowed: true; reason: CloudAllowReason }
  | { allowed: false; reason: CloudDenyReason };

export interface CloudUploadResult {
  ok: boolean;
  reason?: CloudDenyReason | string;
  object?: CloudObject;
}

export const HOSTED_QUOTA_BYTES = 1 * 1024 * 1024 * 1024;
export const BYO_QUOTA_BYTES = 5 * 1024 * 1024 * 1024;
export const LOCAL_QUOTA_BYTES = 256 * 1024 * 1024;

export const RENDERS_BUCKET = 'renders';
export const USER_LIBRARY_TABLE = 'user_library';

export const BYO_STORAGE_KEY = 'audio-upscaler.supabase.byo.v1';
export const LOCAL_CLOUD_KEY = 'audio-upscaler.cloud.local.v1';
export const LOCAL_USER_KEY = 'audio-upscaler.cloud.local-user.v1';
