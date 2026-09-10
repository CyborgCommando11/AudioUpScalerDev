import { canPersistRenderBytes } from './memoryPolicy';

export interface RenderMetadata {
  id: string;
  filename: string;
  mimeType: string;
  bytes: number;
  createdAt: number;
}

export interface StoredRender extends RenderMetadata {
  blob: Blob;
}

export interface RenderInput {
  id: string;
  filename: string;
  blob: Blob;
  /** Exact output buffer when already available, avoiding a Blob-to-buffer copy. */
  data?: ArrayBuffer;
  createdAt?: number;
}

/**
 * Audio is held as an ArrayBuffer rather than a Blob. Blob support in
 * IndexedDB has historically been patchy across browsers, and buffers survive
 * structured cloning everywhere.
 */
interface RenderRow extends RenderMetadata {
  data: ArrayBuffer;
}

const DB_NAME = 'audio-upscaler';
const DB_VERSION = 1;
const STORE = 'renders';

/** Roughly a dozen high resolution surround renders. */
export const DEFAULT_RENDER_BUDGET_BYTES = 512 * 1024 * 1024;

export const LARGE_RENDER_SESSION_NOTICE =
  'Large render available this session; download it before closing this tab.';

/**
 * Ids to drop so the stored renders fit the budget, oldest first. The newest
 * render is always kept, even on its own it exceeds the budget.
 */
export function selectEvictions(
  records: Array<{ id: string; bytes: number; createdAt: number }>,
  maxBytes = DEFAULT_RENDER_BUDGET_BYTES
): string[] {
  const newestFirst = [...records].sort((a, b) => b.createdAt - a.createdAt);
  const evicted: string[] = [];
  let kept = 0;

  newestFirst.forEach((record, index) => {
    if (index === 0 || kept + record.bytes <= maxBytes) {
      kept += record.bytes;
      return;
    }
    evicted.push(record.id);
  });

  return evicted;
}

function promisify<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('IndexedDB request failed'));
  });
}

/**
 * Keeps rendered audio on disk so history entries stay downloadable after a
 * reload. Every method degrades to a no-op when IndexedDB is unavailable,
 * which keeps private browsing and storage-quota failures non-fatal.
 */
export class RenderStore {
  private connection: Promise<IDBDatabase> | null = null;

  constructor(
    private readonly factory: IDBFactory | undefined = typeof indexedDB === 'undefined'
      ? undefined
      : indexedDB,
    private readonly budgetBytes = DEFAULT_RENDER_BUDGET_BYTES
  ) {}

  get isAvailable(): boolean {
    return Boolean(this.factory);
  }

  private open(): Promise<IDBDatabase> {
    if (!this.factory) return Promise.reject(new Error('IndexedDB is unavailable'));
    if (this.connection) return this.connection;

    this.connection = new Promise((resolve, reject) => {
      const request = this.factory!.open(DB_NAME, DB_VERSION);

      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(STORE)) {
          db.createObjectStore(STORE, { keyPath: 'id' }).createIndex('createdAt', 'createdAt');
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error ?? new Error('Could not open IndexedDB'));
    });

    return this.connection;
  }

  private async transact<T>(
    mode: IDBTransactionMode,
    run: (store: IDBObjectStore) => Promise<T>
  ): Promise<T | null> {
    try {
      const db = await this.open();
      return await run(db.transaction(STORE, mode).objectStore(STORE));
    } catch {
      return null;
    }
  }

  async put({
    id,
    filename,
    blob,
    data,
    createdAt = Date.now(),
  }: RenderInput): Promise<boolean> {
    if (!canPersistRenderBytes(blob.size)) return false;

    const row: RenderRow = {
      id,
      filename,
      mimeType: blob.type,
      bytes: blob.size,
      createdAt,
      data: data ?? (await blob.arrayBuffer()),
    };

    const stored = await this.transact('readwrite', async (store) => {
      await promisify(store.put(row));
      return true;
    });

    if (stored) await this.prune();
    return stored ?? false;
  }

  async get(id: string): Promise<StoredRender | null> {
    const row = await this.transact('readonly', (store) =>
      promisify<RenderRow | undefined>(store.get(id))
    );
    if (!row) return null;

    const { data, ...metadata } = row;
    return { ...metadata, blob: new Blob([data], { type: row.mimeType }) };
  }

  async list(): Promise<RenderMetadata[]> {
    const rows = await this.transact('readonly', (store) =>
      promisify<RenderRow[]>(store.getAll())
    );

    return (rows ?? []).map(({ id, filename, mimeType, bytes, createdAt }) => ({
      id,
      filename,
      mimeType,
      bytes,
      createdAt,
    }));
  }

  async ids(): Promise<Set<string>> {
    return new Set((await this.list()).map((record) => record.id));
  }

  async remove(id: string): Promise<void> {
    await this.transact('readwrite', (store) => promisify(store.delete(id)));
  }

  async clear(): Promise<void> {
    await this.transact('readwrite', (store) => promisify(store.clear()));
  }

  /** Drops the oldest renders until the stored total fits the budget. */
  async prune(): Promise<string[]> {
    const evicted = selectEvictions(await this.list(), this.budgetBytes);
    for (const id of evicted) await this.remove(id);
    return evicted;
  }
}
