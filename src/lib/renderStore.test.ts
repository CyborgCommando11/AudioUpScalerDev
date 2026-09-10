import { IDBFactory } from 'fake-indexeddb';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DESKTOP_RENDER_PERSIST_BYTES } from './memoryPolicy';
import {
  DEFAULT_RENDER_BUDGET_BYTES,
  RenderMetadata,
  RenderStore,
  selectEvictions,
} from './renderStore';

const meta = (id: string, bytes: number, createdAt: number): RenderMetadata => ({
  id,
  filename: `${id}.flac`,
  mimeType: 'audio/flac',
  bytes,
  createdAt,
});

describe('selectEvictions', () => {
  it('keeps everything that fits the budget', () => {
    expect(selectEvictions([meta('a', 10, 1), meta('b', 10, 2)], 100)).toEqual([]);
  });

  it('drops the oldest renders first', () => {
    const records = [meta('old', 60, 1), meta('mid', 60, 2), meta('new', 60, 3)];
    expect(selectEvictions(records, 150)).toEqual(['old']);
  });

  it('always keeps the newest render even when it alone exceeds the budget', () => {
    const records = [meta('old', 10, 1), meta('huge', 999, 2)];
    expect(selectEvictions(records, 100)).toEqual(['old']);
  });

  it('handles an empty store', () => {
    expect(selectEvictions([], 100)).toEqual([]);
  });

  it('defaults to a sensible budget', () => {
    const records = [meta('a', DEFAULT_RENDER_BUDGET_BYTES, 2), meta('b', 1024, 1)];
    expect(selectEvictions(records)).toEqual(['b']);
  });
});

describe('RenderStore', () => {
  let store: RenderStore;

  const record = (id: string, size = 16, createdAt = Date.now()) => ({
    id,
    filename: `${id}.flac`,
    blob: new Blob(['x'.repeat(size)], { type: 'audio/flac' }),
    createdAt,
  });

  beforeEach(() => {
    // A fresh factory per test keeps the databases isolated.
    store = new RenderStore(new IDBFactory());
  });

  it('round-trips a render with its bytes and type intact', async () => {
    await store.put(record('one', 32));

    const stored = await store.get('one');
    expect(stored?.filename).toBe('one.flac');
    expect(stored?.bytes).toBe(32);
    expect(stored?.blob.type).toBe('audio/flac');
    expect(await stored?.blob.text()).toBe('x'.repeat(32));
  });

  it('reuses an exact output ArrayBuffer without reading the Blob', async () => {
    const data = new Uint8Array([1, 2, 3]).buffer;
    const blob = new Blob([data], { type: 'audio/flac' });
    const read = vi.spyOn(blob, 'arrayBuffer');

    expect(
      await store.put({ id: 'exact', filename: 'exact.flac', blob, data })
    ).toBe(true);
    expect(read).not.toHaveBeenCalled();
    expect(new Uint8Array((await store.get('exact'))!.blob.size)).toHaveLength(3);
  });

  it('skips a render above the adaptive per-file cap before reading it', async () => {
    const blob = new Blob(['tiny'], { type: 'audio/wav' });
    Object.defineProperty(blob, 'size', { value: DESKTOP_RENDER_PERSIST_BYTES + 1 });
    const read = vi.spyOn(blob, 'arrayBuffer');

    expect(await store.put({ id: 'huge', filename: 'huge.wav', blob })).toBe(false);
    expect(read).not.toHaveBeenCalled();
  });

  it('returns null for a render it does not hold', async () => {
    expect(await store.get('missing')).toBeNull();
  });

  it('lists metadata without the audio', async () => {
    await store.put(record('one', 8));
    await store.put(record('two', 16));

    const listed = await store.list();
    expect(listed.map((entry) => entry.id).sort()).toEqual(['one', 'two']);
    expect(listed[0]).not.toHaveProperty('blob');
  });

  it('reports the ids it holds', async () => {
    await store.put(record('one'));
    expect(await store.ids()).toEqual(new Set(['one']));
  });

  it('removes a single render and clears the rest', async () => {
    await store.put(record('one'));
    await store.put(record('two'));

    await store.remove('one');
    expect(await store.ids()).toEqual(new Set(['two']));

    await store.clear();
    expect(await store.list()).toEqual([]);
  });

  it('evicts the oldest renders once the budget is exceeded', async () => {
    const budgeted = new RenderStore(new IDBFactory(), 100);

    await budgeted.put(record('old', 60, 1));
    await budgeted.put(record('new', 60, 2));

    expect(await budgeted.ids()).toEqual(new Set(['new']));
  });

  it('degrades to a no-op when IndexedDB is unavailable', async () => {
    const unavailable = new RenderStore(undefined);

    expect(unavailable.isAvailable).toBe(false);
    expect(await unavailable.put(record('one'))).toBe(false);
    expect(await unavailable.get('one')).toBeNull();
    expect(await unavailable.list()).toEqual([]);
    await expect(unavailable.clear()).resolves.toBeUndefined();
  });
});
