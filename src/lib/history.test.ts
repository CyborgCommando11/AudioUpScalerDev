import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  HistoryStore,
  LocalHistoryStore,
  LOCAL_HISTORY_KEY,
  ResilientHistoryStore,
} from './history';
import { HistoryDraft } from '../types/audio';

const draft = (name: string): HistoryDraft => ({
  original_filename: name,
  output_filename: `${name}.flac`,
  codec: 'FLAC',
  bitrate: '18432k',
  sample_rate: '96000',
  channels: '7.1 Surround',
  file_size: 1024,
});

describe('LocalHistoryStore', () => {
  let store: LocalHistoryStore;

  beforeEach(() => {
    window.localStorage.clear();
    store = new LocalHistoryStore();
  });

  it('stores entries and returns the newest first', async () => {
    await store.add({ ...draft('first'), processed_at: '2024-01-01T00:00:00.000Z' });
    await store.add({ ...draft('second'), processed_at: '2024-02-01T00:00:00.000Z' });

    const entries = await store.list();
    expect(entries.map((entry) => entry.original_filename)).toEqual(['second', 'first']);
  });

  it('assigns an id and timestamp when none is supplied', async () => {
    const entry = await store.add(draft('track'));

    expect(entry.id).toBeTruthy();
    expect(Number.isNaN(Date.parse(entry.processed_at))).toBe(false);
  });

  it('honours the requested limit', async () => {
    for (let index = 0; index < 5; index += 1) await store.add(draft(`track-${index}`));
    expect(await store.list(2)).toHaveLength(2);
  });

  it('removes a single entry and clears everything', async () => {
    const entry = await store.add(draft('one'));
    await store.add(draft('two'));

    await store.remove(entry.id);
    expect(await store.list()).toHaveLength(1);

    await store.clear();
    expect(await store.list()).toEqual([]);
  });

  it('recovers from corrupted storage instead of throwing', async () => {
    window.localStorage.setItem(LOCAL_HISTORY_KEY, 'not json');
    expect(await store.list()).toEqual([]);
  });
});

describe('ResilientHistoryStore', () => {
  function failingStore(): HistoryStore {
    return {
      mode: 'cloud',
      list: vi.fn().mockRejectedValue(new Error('network down')),
      add: vi.fn().mockRejectedValue(new Error('network down')),
      remove: vi.fn().mockRejectedValue(new Error('network down')),
      clear: vi.fn().mockRejectedValue(new Error('network down')),
    };
  }

  beforeEach(() => window.localStorage.clear());

  it('uses local storage when no cloud store is configured', () => {
    expect(new ResilientHistoryStore(null).mode).toBe('local');
  });

  it('falls back to local storage and reports why when the cloud fails', async () => {
    const onDegraded = vi.fn();
    const store = new ResilientHistoryStore(failingStore(), new LocalHistoryStore(), onDegraded);

    expect(store.mode).toBe('cloud');

    const entry = await store.add(draft('resilient'));

    expect(entry.original_filename).toBe('resilient');
    expect(store.mode).toBe('local');
    expect(onDegraded).toHaveBeenCalledWith('network down');
  });

  it('stops calling the cloud store once it has degraded', async () => {
    const primary = failingStore();
    const store = new ResilientHistoryStore(primary, new LocalHistoryStore());

    await store.list();
    await store.list();

    expect(primary.list).toHaveBeenCalledTimes(1);
  });

  it('keeps using the cloud store while it succeeds', async () => {
    const primary: HistoryStore = {
      mode: 'cloud',
      list: vi.fn().mockResolvedValue([]),
      add: vi.fn(),
      remove: vi.fn(),
      clear: vi.fn(),
    };
    const store = new ResilientHistoryStore(primary, new LocalHistoryStore());

    await store.list();
    await store.list();

    expect(primary.list).toHaveBeenCalledTimes(2);
    expect(store.mode).toBe('cloud');
  });
});
