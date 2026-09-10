import { SupabaseClient } from '@supabase/supabase-js';
import { assertOwnedPath, cloudObjectPath } from './paths';
import {
  CloudObject,
  CloudQuota,
  LOCAL_USER_KEY,
  RENDERS_BUCKET,
  USER_LIBRARY_TABLE,
} from './types';

export interface CloudBackend {
  readonly kind: 'supabase' | 'memory' | 'local';
  currentUserId(): Promise<string | null>;
  list(userId: string): Promise<CloudObject[]>;
  upload(userId: string, object: CloudObject, data: ArrayBuffer): Promise<CloudObject>;
  remove(userId: string, queueUseId: string): Promise<void>;
  quota(userId: string, limitBytes: number): Promise<CloudQuota>;
}

function nowIso(): string {
  return new Date().toISOString();
}

function newLocalUserId(storage: Storage): string {
  try {
    const existing = storage.getItem(LOCAL_USER_KEY);
    if (existing) return existing;
  } catch {
    // fall through
  }
  const id =
    typeof crypto !== 'undefined' && 'randomUUID' in crypto
      ? `local-${crypto.randomUUID()}`
      : `local-${Date.now().toString(36)}`;
  try {
    storage.setItem(LOCAL_USER_KEY, id);
  } catch {
    // ignore
  }
  return id;
}

/**
 * In-memory Storage stand-in used by unit tests. Enforces the same
 * `{user_id}/{queue_use_id}/file` ownership rule as the SQL RLS policies.
 */
export class MemoryCloudBackend implements CloudBackend {
  readonly kind = 'memory' as const;
  private readonly objects = new Map<string, { object: CloudObject; data: ArrayBuffer }>();

  constructor(private readonly userId: string | null) {}

  async currentUserId(): Promise<string | null> {
    return this.userId;
  }

  async list(userId: string): Promise<CloudObject[]> {
    return [...this.objects.values()]
      .map((row) => row.object)
      .filter((object) => object.storagePath.startsWith(`${userId}/`))
      .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
  }

  async upload(userId: string, object: CloudObject, data: ArrayBuffer): Promise<CloudObject> {
    const path = object.storagePath || cloudObjectPath(userId, object.queueUseId, object.filename);
    assertOwnedPath(path, userId);
    const stored: CloudObject = { ...object, storagePath: path, createdAt: object.createdAt || nowIso() };
    this.objects.set(`${userId}:${object.queueUseId}`, { object: stored, data });
    return stored;
  }

  async remove(userId: string, queueUseId: string): Promise<void> {
    this.objects.delete(`${userId}:${queueUseId}`);
  }

  async quota(userId: string, limitBytes: number): Promise<CloudQuota> {
    const usedBytes = (await this.list(userId)).reduce((sum, object) => sum + object.byteSize, 0);
    return { usedBytes, limitBytes };
  }
}

function promisify<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('IndexedDB request failed'));
  });
}

const LOCAL_DB = 'audio-upscaler-cloud';
const LOCAL_DB_VERSION = 1;
const LOCAL_STORE = 'library';

interface LocalRow extends CloudObject {
  data: ArrayBuffer;
}

/**
 * Browser-local stand-in so Save to my cloud is not a dead button when no
 * Supabase project is configured. Stores ArrayBuffers, never Blobs.
 */
export class IndexedDbCloudBackend implements CloudBackend {
  readonly kind = 'local' as const;
  private connection: Promise<IDBDatabase> | null = null;

  constructor(
    private readonly factory: IDBFactory | undefined = typeof indexedDB === 'undefined'
      ? undefined
      : indexedDB,
    private readonly storage: Storage | null = typeof window === 'undefined' ? null : window.localStorage
  ) {}

  async currentUserId(): Promise<string | null> {
    if (!this.storage) return 'local-anonymous';
    return newLocalUserId(this.storage);
  }

  private open(): Promise<IDBDatabase> | null {
    if (!this.factory) return null;
    if (this.connection) return this.connection;
    this.connection = new Promise((resolve, reject) => {
      const request = this.factory!.open(LOCAL_DB, LOCAL_DB_VERSION);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(LOCAL_STORE)) {
          db.createObjectStore(LOCAL_STORE, { keyPath: 'id' });
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error ?? new Error('Could not open local cloud store'));
    });
    return this.connection;
  }

  private rowId(userId: string, queueUseId: string): string {
    return `${userId}:${queueUseId}`;
  }

  async list(userId: string): Promise<CloudObject[]> {
    const db = await this.open();
    if (!db) return [];
    try {
      const tx = db.transaction(LOCAL_STORE, 'readonly');
      const rows = (await promisify(tx.objectStore(LOCAL_STORE).getAll())) as LocalRow[];
      return rows
        .filter((row) => row.storagePath.startsWith(`${userId}/`))
        .map((row) => ({
          queueUseId: row.queueUseId,
          fileIdentity: row.fileIdentity,
          storagePath: row.storagePath,
          filename: row.filename,
          mimeType: row.mimeType,
          byteSize: row.byteSize,
          codec: row.codec,
          layout: row.layout,
          sampleRate: row.sampleRate,
          createdAt: row.createdAt,
        }))
        .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
    } catch {
      return [];
    }
  }

  async upload(userId: string, object: CloudObject, data: ArrayBuffer): Promise<CloudObject> {
    const db = await this.open();
    if (!db) throw new Error('Local cloud storage is not available in this browser.');
    const path = object.storagePath || cloudObjectPath(userId, object.queueUseId, object.filename);
    assertOwnedPath(path, userId);
    const stored: CloudObject = { ...object, storagePath: path, createdAt: object.createdAt || nowIso() };
    const row: LocalRow & { id: string } = {
      id: this.rowId(userId, object.queueUseId),
      ...stored,
      data,
    };
    const tx = db.transaction(LOCAL_STORE, 'readwrite');
    await promisify(tx.objectStore(LOCAL_STORE).put(row));
    return stored;
  }

  async remove(userId: string, queueUseId: string): Promise<void> {
    const db = await this.open();
    if (!db) return;
    try {
      const tx = db.transaction(LOCAL_STORE, 'readwrite');
      await promisify(tx.objectStore(LOCAL_STORE).delete(this.rowId(userId, queueUseId)));
    } catch {
      // Deleting a missing row is fine.
    }
  }

  async quota(userId: string, limitBytes: number): Promise<CloudQuota> {
    const usedBytes = (await this.list(userId)).reduce((sum, object) => sum + object.byteSize, 0);
    return { usedBytes, limitBytes };
  }
}

interface LibraryRow {
  queue_use_id: string;
  file_identity: string;
  storage_path: string;
  filename: string;
  mime_type: string | null;
  byte_size: number;
  codec: string | null;
  layout: string | null;
  sample_rate: number | null;
  created_at: string;
}

function fromRow(row: LibraryRow): CloudObject {
  return {
    queueUseId: row.queue_use_id,
    fileIdentity: row.file_identity,
    storagePath: row.storage_path,
    filename: row.filename,
    mimeType: row.mime_type ?? 'application/octet-stream',
    byteSize: row.byte_size,
    codec: row.codec,
    layout: row.layout,
    sampleRate: row.sample_rate,
    createdAt: row.created_at,
  };
}

export class SupabaseCloudBackend implements CloudBackend {
  readonly kind = 'supabase' as const;

  constructor(private readonly client: SupabaseClient) {}

  async currentUserId(): Promise<string | null> {
    const { data } = await this.client.auth.getUser();
    return data.user?.id ?? null;
  }

  async list(userId: string): Promise<CloudObject[]> {
    const { data, error } = await this.client
      .from(USER_LIBRARY_TABLE)
      .select(
        'queue_use_id, file_identity, storage_path, filename, mime_type, byte_size, codec, layout, sample_rate, created_at'
      )
      .eq('user_id', userId)
      .order('created_at', { ascending: false });

    if (error) throw new Error(error.message);
    return ((data ?? []) as LibraryRow[]).map(fromRow);
  }

  async upload(userId: string, object: CloudObject, data: ArrayBuffer): Promise<CloudObject> {
    const path = object.storagePath || cloudObjectPath(userId, object.queueUseId, object.filename);
    assertOwnedPath(path, userId);

    const { error: storageError } = await this.client.storage.from(RENDERS_BUCKET).upload(path, data, {
      upsert: true,
      contentType: object.mimeType || 'application/octet-stream',
    });
    if (storageError) throw new Error(storageError.message);

    const row = {
      user_id: userId,
      queue_use_id: object.queueUseId,
      file_identity: object.fileIdentity,
      storage_path: path,
      filename: object.filename,
      mime_type: object.mimeType,
      byte_size: object.byteSize,
      codec: object.codec ?? null,
      layout: object.layout ?? null,
      sample_rate: object.sampleRate ?? null,
    };

    const { data: saved, error } = await this.client
      .from(USER_LIBRARY_TABLE)
      .upsert(row, { onConflict: 'user_id,queue_use_id' })
      .select(
        'queue_use_id, file_identity, storage_path, filename, mime_type, byte_size, codec, layout, sample_rate, created_at'
      )
      .single();

    if (error) throw new Error(error.message);
    return fromRow(saved as LibraryRow);
  }

  async remove(userId: string, queueUseId: string): Promise<void> {
    const { data, error } = await this.client
      .from(USER_LIBRARY_TABLE)
      .select('storage_path')
      .eq('user_id', userId)
      .eq('queue_use_id', queueUseId)
      .maybeSingle();
    if (error) throw new Error(error.message);

    const path = (data as { storage_path?: string } | null)?.storage_path;
    if (path) {
      assertOwnedPath(path, userId);
      await this.client.storage.from(RENDERS_BUCKET).remove([path]);
    }

    const { error: deleteError } = await this.client
      .from(USER_LIBRARY_TABLE)
      .delete()
      .eq('user_id', userId)
      .eq('queue_use_id', queueUseId);
    if (deleteError) throw new Error(deleteError.message);
  }

  async quota(userId: string, limitBytes: number): Promise<CloudQuota> {
    const { data, error } = await this.client
      .from(USER_LIBRARY_TABLE)
      .select('byte_size')
      .eq('user_id', userId);
    if (error) throw new Error(error.message);
    const usedBytes = ((data ?? []) as Array<{ byte_size: number }>).reduce(
      (sum, row) => sum + (row.byte_size || 0),
      0
    );
    return { usedBytes, limitBytes };
  }
}
