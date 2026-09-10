import { DEFAULT_OPTIONS } from '../audio/codecs';
import {
  canPersistSourceBytes,
  DESKTOP_SOURCE_PERSIST_BYTES,
} from './memoryPolicy';
import { newQueueUseId } from './payments/identity';
import { AudioAnalysis, Job, JobStatus, ProcessingOptions, SourceStreamInfo } from '../types/audio';
import { selectEvictions } from './renderStore';

export interface QueueSourceMeta {
  id: string;
  name: string;
  mimeType: string;
  bytes: number;
  createdAt: number;
}

export interface QueueSourceRecord extends QueueSourceMeta {
  status: JobStatus;
  message: string;
  notice?: string;
  error?: string;
  options: ProcessingOptions;
  optionsOverride?: Partial<ProcessingOptions> | null;
  analysis?: AudioAnalysis;
  source?: SourceStreamInfo;
  queueUseId?: string;
  fileIdentity?: string;
  data: ArrayBuffer;
}

export interface QueueSourceInput {
  id: string;
  file: File;
  status: JobStatus;
  message: string;
  notice?: string;
  error?: string;
  options: ProcessingOptions;
  optionsOverride?: Partial<ProcessingOptions> | null;
  analysis?: AudioAnalysis;
  source?: SourceStreamInfo;
  queueUseId?: string;
  fileIdentity?: string;
  createdAt?: number;
}

export interface QueuePutResult {
  stored: boolean;
  evicted: string[];
}

const DB_NAME = 'audio-upscaler-queue';
const DB_VERSION = 1;
const STORE = 'sources';

/**
 * Shared with the 512 MB render store: enough for several library tracks
 * without pushing the tab toward the combined quota wall.
 */
export const DEFAULT_QUEUE_BUDGET_BYTES = 256 * 1024 * 1024;

/** A single source larger than this is queued in-memory only. */
export const MAX_PERSISTED_SOURCE_BYTES = DESKTOP_SOURCE_PERSIST_BYTES;

export const QUEUE_SKIP_PERSIST_NOTICE =
  'Large file queued for this session; keep this tab open.';

export const QUEUE_PERSIST_FAILED_NOTICE =
  'This file could not be saved for the next visit. It is queued for this session only.';

export const QUEUE_EVICTED_NOTICE =
  'This track was dropped from saved-queue storage to stay under the 256 MB cap. It remains queued for this session only.';

function promisify<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('IndexedDB request failed'));
  });
}

const IN_FLIGHT: JobStatus[] = ['analyzing', 'loading', 'processing'];

export function fileFromQueueRecord(record: QueueSourceRecord): File {
  return new File([record.data], record.name, {
    type: record.mimeType,
    lastModified: record.createdAt,
  });
}

export function jobFromQueueRecord(record: QueueSourceRecord): Job {
  const interrupted = IN_FLIGHT.includes(record.status);

  return {
    id: record.id,
    file: fileFromQueueRecord(record),
    name: record.name,
    size: record.bytes,
    status: interrupted ? 'queued' : record.status,
    progress: 0,
    message: interrupted ? 'Waiting in queue' : record.message,
    notice: record.notice,
    error: record.error,
    analysis: record.analysis,
    source: record.source,
    options: record.options ? { ...DEFAULT_OPTIONS, ...record.options } : { ...DEFAULT_OPTIONS },
    optionsOverride: record.optionsOverride ?? undefined,
    queueUseId: record.queueUseId || newQueueUseId(),
    fileIdentity: record.fileIdentity,
  };
}

export function canPersistSource(bytes: number): boolean {
  return canPersistSourceBytes(bytes);
}

/**
 * Keeps queued source audio on disk so a crash or refresh can restore the
 * batch. Audio is stored as ArrayBuffer — the same constraint as RenderStore.
 */
export class QueueStore {
  private connection: Promise<IDBDatabase> | null = null;

  constructor(
    private readonly factory: IDBFactory | undefined = typeof indexedDB === 'undefined'
      ? undefined
      : indexedDB,
    private readonly budgetBytes = DEFAULT_QUEUE_BUDGET_BYTES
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
      request.onerror = () => {
        this.connection = null;
        reject(request.error ?? new Error('Could not open IndexedDB'));
      };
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
    file,
    status,
    message,
    notice,
    error,
    options,
    optionsOverride,
    analysis,
    source,
    queueUseId,
    fileIdentity,
    createdAt = Date.now(),
  }: QueueSourceInput): Promise<QueuePutResult> {
    if (!canPersistSource(file.size)) return { stored: false, evicted: [] };

    try {
      await this.open();
    } catch {
      return { stored: false, evicted: [] };
    }

    let row: QueueSourceRecord;
    try {
      row = {
        id,
        name: file.name,
        mimeType: file.type,
        bytes: file.size,
        createdAt,
        status,
        message,
        notice,
        error,
        options,
        optionsOverride,
        analysis,
        source,
        queueUseId: queueUseId || newQueueUseId(),
        fileIdentity,
        data: await file.arrayBuffer(),
      };
    } catch {
      return { stored: false, evicted: [] };
    }

    const stored = await this.transact('readwrite', async (store) => {
      await promisify(store.put(row));
      return true;
    });

    const evicted = stored ? await this.prune() : [];
    return { stored: Boolean(stored), evicted };
  }

  async get(id: string): Promise<QueueSourceRecord | null> {
    return (
      (await this.transact('readonly', (store) =>
        promisify<QueueSourceRecord | undefined>(store.get(id))
      )) ?? null
    );
  }

  async list(): Promise<QueueSourceMeta[]> {
    const rows = await this.transact('readonly', (store) =>
      promisify<QueueSourceRecord[]>(store.getAll())
    );

    return (rows ?? []).map(({ id, name, mimeType, bytes, createdAt }) => ({
      id,
      name,
      mimeType,
      bytes,
      createdAt,
    }));
  }

  async restore(): Promise<Job[]> {
    const rows = await this.transact('readonly', (store) =>
      promisify<QueueSourceRecord[]>(store.getAll())
    );

    return (rows ?? [])
      .filter((row) => row.status !== 'complete')
      .sort((a, b) => a.createdAt - b.createdAt)
      .map(jobFromQueueRecord);
  }

  async updateMeta(
    id: string,
    patch: Partial<
      Pick<
        QueueSourceRecord,
        | 'status'
        | 'message'
        | 'notice'
        | 'error'
        | 'analysis'
        | 'source'
        | 'options'
        | 'optionsOverride'
        | 'queueUseId'
        | 'fileIdentity'
      >
    >
  ): Promise<void> {
    await this.transact('readwrite', async (store) => {
      const row = await promisify<QueueSourceRecord | undefined>(store.get(id));
      if (!row) return;
      const next: QueueSourceRecord = { ...row };
      for (const key of Object.keys(patch) as Array<keyof typeof patch>) {
        const value = patch[key];
        if (value !== undefined) Object.assign(next, { [key]: value });
      }
      await promisify(store.put(next));
    });
  }

  async remove(id: string): Promise<void> {
    await this.transact('readwrite', (store) => promisify(store.delete(id)));
  }

  async clear(): Promise<void> {
    await this.transact('readwrite', (store) => promisify(store.clear()));
  }

  async prune(): Promise<string[]> {
    const evicted = selectEvictions(await this.list(), this.budgetBytes);
    for (const id of evicted) await this.remove(id);
    return evicted;
  }
}

export const queueStore = new QueueStore();
