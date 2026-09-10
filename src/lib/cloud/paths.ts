import { RENDERS_BUCKET } from './types';

const MAX_FILENAME = 180;

/**
 * First path segment is `user_id` so Storage RLS can be
 * `(storage.foldername(name))[1] = auth.uid()::text`.
 */
export function sanitizeFilename(name: string): string {
  const base = name.split(/[/\\]/).pop()?.trim() || 'render';
  const cleaned = base.replace(/[^A-Za-z0-9._-]+/g, '_').replace(/_+/g, '_');
  const trimmed = cleaned.replace(/^[._]+/, '').slice(0, MAX_FILENAME);
  return trimmed || 'render';
}

export function cloudObjectPath(userId: string, queueUseId: string, filename: string): string {
  if (!userId || !queueUseId) {
    throw new Error('Cloud object paths require user_id and queue_use_id.');
  }
  return `${userId}/${queueUseId}/${sanitizeFilename(filename)}`;
}

export function pathBelongsToUser(path: string, userId: string): boolean {
  if (!userId || !path) return false;
  const owner = path.split('/')[0];
  return owner === userId;
}

export function parseCloudPath(
  path: string
): { userId: string; queueUseId: string; filename: string } | null {
  const parts = path.split('/').filter(Boolean);
  if (parts.length < 3) return null;
  const [userId, queueUseId, ...rest] = parts;
  const filename = rest.join('/');
  if (!userId || !queueUseId || !filename) return null;
  return { userId, queueUseId, filename };
}

export function assertOwnedPath(path: string, userId: string): void {
  if (!pathBelongsToUser(path, userId)) {
    throw new Error('RLS: object path is not owned by this user.');
  }
}

export function rendersBucket(): string {
  return RENDERS_BUCKET;
}
