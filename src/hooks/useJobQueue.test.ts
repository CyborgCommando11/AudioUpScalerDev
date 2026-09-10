import { IDBFactory } from 'fake-indexeddb';
import { act, renderHook, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { placeholderAnalysis } from '../audio/analyze';
import { DEFAULT_OPTIONS } from '../audio/codecs';
import { QueueStore } from '../lib/queueStore';
import { useJobQueue } from './useJobQueue';

vi.mock('../audio/engine', async () => {
  const actual = await vi.importActual<typeof import('../audio/engine')>('../audio/engine');
  return {
    ...actual,
    audioEngine: {
      ...actual.audioEngine,
      probe: vi.fn().mockResolvedValue(null),
      load: vi.fn().mockResolvedValue(undefined),
      run: vi.fn(),
      cancel: vi.fn(),
    },
  };
});

describe('useJobQueue', () => {
  it('queues a file immediately without waiting for analysis', async () => {
    const store = new QueueStore(new IDBFactory());
    const { result } = renderHook(() =>
      useJobQueue({ options: { ...DEFAULT_OPTIONS }, store })
    );

    act(() => {
      result.current.addFiles([new File(['sound'], 'picked.wav', { type: 'audio/wav' })]);
    });

    expect(result.current.jobs).toHaveLength(1);
    expect(result.current.jobs[0]?.name).toBe('picked.wav');
    expect(result.current.jobs[0]?.status).toBe('queued');
    expect(result.current.pendingCount).toBe(1);
    expect(result.current.jobs[0]?.queueUseId).toBeTruthy();
  });

  it('assigns a new queue_use_id when the same file is queued again', () => {
    const store = new QueueStore(new IDBFactory());
    const { result } = renderHook(() =>
      useJobQueue({ options: { ...DEFAULT_OPTIONS }, store })
    );
    const file = new File(['sound'], 'picked.wav', { type: 'audio/wav' });

    act(() => {
      result.current.addFiles([file]);
    });
    const first = result.current.jobs[0]?.queueUseId as string;

    act(() => {
      result.current.removeJob(result.current.jobs[0]!.id);
    });
    act(() => {
      result.current.addFiles([file]);
    });

    expect(result.current.jobs[0]?.queueUseId).toBeTruthy();
    expect(result.current.jobs[0]?.queueUseId).not.toBe(first);
  });

  it('restores persisted sources as File objects on boot', async () => {
    const store = new QueueStore(new IDBFactory());
    const file = new File([new Uint8Array([4, 5, 6])], 'library.flac', { type: 'audio/flac' });

    await store.put({
      id: 'restored-1',
      file,
      status: 'queued',
      message: 'Waiting in queue',
      options: { ...DEFAULT_OPTIONS },
      queueUseId: 'use-restored-1',
    });

    const { result } = renderHook(() =>
      useJobQueue({ options: { ...DEFAULT_OPTIONS }, store })
    );

    await waitFor(() => expect(result.current.jobs).toHaveLength(1));

    expect(result.current.jobs[0]?.id).toBe('restored-1');
    expect(result.current.jobs[0]?.queueUseId).toBe('use-restored-1');
    expect(result.current.jobs[0]?.file).toBeInstanceOf(File);
    expect(result.current.jobs[0]?.file.name).toBe('library.flac');
    expect(result.current.jobs[0]?.file.type).toBe('audio/flac');
    expect(await result.current.jobs[0]?.file.arrayBuffer()).toEqual(await file.arrayBuffer());
  });

  it('stores a per-job override on a queued file', () => {
    const store = new QueueStore(new IDBFactory());
    const { result } = renderHook(() =>
      useJobQueue({ options: { ...DEFAULT_OPTIONS, preset: 'cinematic' }, store })
    );

    act(() => {
      result.current.addFiles([new File(['sound'], 'picked.wav', { type: 'audio/wav' })]);
    });

    const id = result.current.jobs[0]?.id as string;
    act(() => {
      result.current.setJobOverride(id, { preset: 'dialogue' });
    });

    expect(result.current.jobs[0]?.optionsOverride).toEqual({ preset: 'dialogue' });

    act(() => {
      result.current.setJobOverride(id, { layout: '4.0' });
    });
    expect(result.current.jobs[0]?.optionsOverride).toEqual({ preset: 'dialogue', layout: '4.0' });
  });

  it('does not resurrect a job that was removed while persist was in flight', async () => {
    const store = new QueueStore(new IDBFactory());
    const inner = store.put.bind(store);
    let release: () => void = () => undefined;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    store.put = async (input) => {
      await gate;
      return inner(input);
    };

    const { result } = renderHook(() =>
      useJobQueue({ options: { ...DEFAULT_OPTIONS }, store })
    );

    act(() => {
      result.current.addFiles([new File(['sound'], 'slow.wav', { type: 'audio/wav' })]);
    });
    const id = result.current.jobs[0]?.id as string;

    act(() => {
      result.current.removeJob(id);
    });
    release();

    await waitFor(() => expect(result.current.jobs).toHaveLength(0));
    await expect(store.restore()).resolves.toEqual([]);
  });

  /**
   * The audio a queued two-minute track would actually encode. This is the
   * same `encodeOptionsForJob` decision the render takes, so it shows whether
   * the payment flag reaches the encode without booting the wasm engine.
   */
  async function plannedSecondsFor(paymentsEnabled: boolean, entitled: boolean) {
    const store = new QueueStore(new IDBFactory());
    await store.put({
      id: 'seeded',
      file: new File(['sound'], 'long.wav', { type: 'audio/wav' }),
      status: 'queued',
      message: 'Waiting in queue',
      options: { ...DEFAULT_OPTIONS, previewSeconds: 0 },
      analysis: { ...placeholderAnalysis(120) },
    });

    const { result } = renderHook(() =>
      useJobQueue({
        options: { ...DEFAULT_OPTIONS, previewSeconds: 0 },
        store,
        isEntitled: () => entitled,
        paymentsEnabled,
      })
    );

    await waitFor(() => expect(result.current.jobs).toHaveLength(1));
    return result.current.plannedDurationSeconds;
  }

  it('plans a full-length encode when payments are disabled', async () => {
    await expect(plannedSecondsFor(false, false)).resolves.toBe(120);
  });

  it('plans a capped preview for an unpaid job when payments are enabled', async () => {
    await expect(plannedSecondsFor(true, false)).resolves.toBe(30);
  });

  it('plans a full-length encode for a paid job when payments are enabled', async () => {
    await expect(plannedSecondsFor(true, true)).resolves.toBe(120);
  });
});
