import { SupabaseClient } from '@supabase/supabase-js';
import { HistoryDraft, HistoryEntry } from '../types/audio';
import { getSupabase } from './supabase';

export type HistoryMode = 'cloud' | 'local';

export interface HistoryStore {
  readonly mode: HistoryMode;
  list(limit?: number): Promise<HistoryEntry[]>;
  add(draft: HistoryDraft): Promise<HistoryEntry>;
  remove(id: string): Promise<void>;
  clear(): Promise<void>;
}

export const LOCAL_HISTORY_KEY = 'audio-upscaler.history.v1';
const LOCAL_HISTORY_LIMIT = 50;
const TABLE = 'processing_history';

function newId(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) return crypto.randomUUID();
  return `local-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export class LocalHistoryStore implements HistoryStore {
  readonly mode = 'local' as const;

  constructor(private readonly storage: Storage = window.localStorage) {}

  private read(): HistoryEntry[] {
    try {
      const raw = this.storage.getItem(LOCAL_HISTORY_KEY);
      if (!raw) return [];
      const parsed: unknown = JSON.parse(raw);
      return Array.isArray(parsed) ? (parsed as HistoryEntry[]) : [];
    } catch {
      return [];
    }
  }

  private write(entries: HistoryEntry[]): void {
    try {
      this.storage.setItem(
        LOCAL_HISTORY_KEY,
        JSON.stringify(entries.slice(0, LOCAL_HISTORY_LIMIT))
      );
    } catch {
      // A full or unavailable quota must not break processing.
    }
  }

  async list(limit = 10): Promise<HistoryEntry[]> {
    return this.read()
      .sort((a, b) => Date.parse(b.processed_at) - Date.parse(a.processed_at))
      .slice(0, limit);
  }

  async add(draft: HistoryDraft): Promise<HistoryEntry> {
    const entry: HistoryEntry = {
      ...draft,
      id: newId(),
      processed_at: draft.processed_at ?? new Date().toISOString(),
    };
    this.write([entry, ...this.read()]);
    return entry;
  }

  async remove(id: string): Promise<void> {
    this.write(this.read().filter((entry) => entry.id !== id));
  }

  async clear(): Promise<void> {
    this.write([]);
  }
}

export class SupabaseHistoryStore implements HistoryStore {
  readonly mode = 'cloud' as const;

  constructor(private readonly client: SupabaseClient) {}

  async list(limit = 10): Promise<HistoryEntry[]> {
    const { data, error } = await this.client
      .from(TABLE)
      .select('*')
      .order('processed_at', { ascending: false })
      .limit(limit);

    if (error) throw new Error(error.message);
    return (data ?? []) as HistoryEntry[];
  }

  async add(draft: HistoryDraft): Promise<HistoryEntry> {
    const { data, error } = await this.client.from(TABLE).insert(draft).select().single();

    if (error) throw new Error(error.message);
    return data as HistoryEntry;
  }

  async remove(id: string): Promise<void> {
    const { error } = await this.client.from(TABLE).delete().eq('id', id);
    if (error) throw new Error(error.message);
  }

  async clear(): Promise<void> {
    const { error } = await this.client.from(TABLE).delete().neq('id', newId());
    if (error) throw new Error(error.message);
  }
}

/**
 * Uses Supabase when it is configured and reachable, and transparently drops
 * back to local storage when a request fails so history is never lost.
 */
export class ResilientHistoryStore implements HistoryStore {
  private active: HistoryStore;

  constructor(
    private readonly primary: HistoryStore | null,
    private readonly fallback: HistoryStore = new LocalHistoryStore(),
    private readonly onDegraded?: (reason: string) => void
  ) {
    this.active = primary ?? fallback;
  }

  get mode(): HistoryMode {
    return this.active.mode;
  }

  private degrade(error: unknown): void {
    if (this.active === this.fallback) return;
    this.active = this.fallback;
    this.onDegraded?.(error instanceof Error ? error.message : 'Cloud history unavailable');
  }

  private async withFallback<T>(run: (store: HistoryStore) => Promise<T>): Promise<T> {
    try {
      return await run(this.active);
    } catch (error) {
      this.degrade(error);
      return run(this.fallback);
    }
  }

  list(limit = 10): Promise<HistoryEntry[]> {
    return this.withFallback((store) => store.list(limit));
  }

  add(draft: HistoryDraft): Promise<HistoryEntry> {
    return this.withFallback((store) => store.add(draft));
  }

  remove(id: string): Promise<void> {
    return this.withFallback((store) => store.remove(id));
  }

  clear(): Promise<void> {
    return this.withFallback((store) => store.clear());
  }

  /** Exposed for tests and diagnostics. */
  get usingPrimary(): boolean {
    return this.active === this.primary;
  }
}

export function createHistoryStore(
  onDegraded?: (reason: string) => void,
  client: SupabaseClient | null = getSupabase()
): HistoryStore {
  return new ResilientHistoryStore(
    client ? new SupabaseHistoryStore(client) : null,
    new LocalHistoryStore(),
    onDegraded
  );
}
