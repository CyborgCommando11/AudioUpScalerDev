import { IDBFactory } from 'fake-indexeddb';
import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { placeholderAnalysis, resetSharedAudioContext } from '../audio/analyze';
import { DEFAULT_OPTIONS } from '../audio/codecs';
import { audioEngine } from '../audio/engine';
import { QueueStore } from '../lib/queueStore';
import {
  COMPLETION_PERSIST_FAILED_NOTICE,
  exactArrayBuffer,
  useJobQueue,
} from './useJobQueue';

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

afterEach(() => {
  vi.unstubAllGlobals();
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

  it('keeps a large mobile source queued without reading the full File', async () => {
    vi.stubGlobal('navigator', { ...navigator, userAgent: 'Mozilla/5.0 Android Mobile' });
    const file = new File(['header'], 'mobile-large.wav', { type: 'audio/wav' });
    Object.defineProperty(file, 'size', { value: 33 * 1024 * 1024 });
    const read = vi.spyOn(file, 'arrayBuffer');
    const { result, unmount } = renderHook(() =>
      useJobQueue({
        options: { ...DEFAULT_OPTIONS },
        store: new QueueStore(new IDBFactory()),
        paymentsEnabled: false,
      })
    );

    act(() => result.current.addFiles([file]));

    await waitFor(() => expect(result.current.jobs[0]?.notice).toContain('keep this tab open'));
    expect(result.current.jobs[0]?.status).toBe('queued');
    expect(read).not.toHaveBeenCalled();
    unmount();
  });

  it('does not hash or fully read a source when payments are off', async () => {
    vi.mocked(audioEngine.probe).mockClear();
    const file = new File([new Uint8Array(4 * 1024 * 1024)], 'free.wav', { type: 'audio/wav' });
    const read = vi.spyOn(file, 'arrayBuffer');
    const { result } = renderHook(() =>
      useJobQueue({
        options: { ...DEFAULT_OPTIONS },
        store: new QueueStore(undefined),
        paymentsEnabled: false,
      })
    );

    act(() => result.current.addFiles([file]));

    await waitFor(() => expect(audioEngine.probe).toHaveBeenCalled());
    expect(read).not.toHaveBeenCalled();
    expect(result.current.jobs[0]?.status).toBe('queued');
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

describe('render finalization', () => {
  const decodeAudioData = vi.fn(async () => {
    const channels = Array.from({ length: 8 }, () => new Float32Array([0.1, 0.5]));
    return {
      duration: 10,
      sampleRate: 96_000,
      numberOfChannels: 8,
      getChannelData: (index: number) => channels[index],
    } as unknown as AudioBuffer;
  });

  afterEach(() => {
    vi.mocked(audioEngine.run).mockReset();
    decodeAudioData.mockClear();
    resetSharedAudioContext();
    vi.unstubAllGlobals();
  });

  function installDecoder(): void {
    vi.stubGlobal(
      'AudioContext',
      class FakeAudioContext {
        decodeAudioData = decodeAudioData;
        close() {
          return Promise.resolve();
        }
      }
    );
  }

  async function restoredQueue(
    durationSeconds: number,
    onCompleted?: () => void | string | Promise<void | string>
  ) {
    const store = new QueueStore(new IDBFactory());
    await store.put({
      id: `render-${durationSeconds}`,
      file: new File(['source'], 'source.flac', { type: 'audio/flac' }),
      status: 'queued',
      message: 'Waiting in queue',
      options: { ...DEFAULT_OPTIONS, previewSeconds: 0 },
      analysis: placeholderAnalysis(durationSeconds),
      source: { codec: 'flac', sampleRate: 48_000, layout: 'stereo', bitrateKbps: null },
      queueUseId: `use-${durationSeconds}`,
    });

    const hook = renderHook(() =>
      useJobQueue({
        options: { ...DEFAULT_OPTIONS, previewSeconds: 0 },
        store,
        onCompleted,
        paymentsEnabled: false,
      })
    );
    await waitFor(() => expect(hook.result.current.jobs).toHaveLength(1));
    return hook;
  }

  it('skips full decoding for a large 8-channel 96 kHz output and still completes', async () => {
    installDecoder();
    vi.mocked(audioEngine.run).mockImplementation(async (_file, _options, maps) => {
      maps?.onProgress?.(100);
      return {
        data: new Uint8Array([1, 2, 3, 4]),
        filename: 'large_7.1_96kHz_24bit.flac',
        mimeType: 'audio/flac',
        elapsedMs: 5000,
        fellBackToMatrix: false,
      };
    });
    const hook = await restoredQueue(60);

    act(() => {
      void hook.result.current.processQueue();
    });
    await waitFor(() => expect(hook.result.current.jobs[0]?.status).toBe('complete'));

    const job = hook.result.current.jobs[0];
    expect(decodeAudioData).not.toHaveBeenCalled();
    expect(job?.result?.blob.size).toBe(4);
    expect(job?.result?.url).toMatch(/^blob:/);
    expect(job?.result?.channelPeaks).toEqual([]);
    expect(job?.notice).toMatch(/Channel meter skipped/);
  });

  it('keeps full channel analysis for a small output', async () => {
    installDecoder();
    vi.mocked(audioEngine.run).mockResolvedValue({
      data: new Uint8Array([1, 2, 3, 4]),
      filename: 'small_7.1_96kHz_24bit.flac',
      mimeType: 'audio/flac',
      elapsedMs: 1000,
      fellBackToMatrix: false,
    });
    const hook = await restoredQueue(10);

    act(() => {
      void hook.result.current.processQueue();
    });
    await waitFor(() => expect(hook.result.current.jobs[0]?.status).toBe('complete'));

    expect(decodeAudioData).toHaveBeenCalledTimes(1);
    expect(hook.result.current.jobs[0]?.result?.channelPeaks).toHaveLength(8);
    expect(hook.result.current.jobs[0]?.notice).toBeUndefined();
  });

  it('retains Complete and download bytes when completion persistence rejects', async () => {
    installDecoder();
    vi.mocked(audioEngine.run).mockResolvedValue({
      data: new Uint8Array([9, 8, 7]),
      filename: 'kept.flac',
      mimeType: 'audio/flac',
      elapsedMs: 1000,
      fellBackToMatrix: false,
    });
    const hook = await restoredQueue(60, async () => {
      throw new Error('quota exceeded');
    });

    act(() => {
      void hook.result.current.processQueue();
    });
    await waitFor(() =>
      expect(hook.result.current.jobs[0]?.notice).toContain(
        COMPLETION_PERSIST_FAILED_NOTICE
      )
    );

    expect(hook.result.current.jobs[0]?.status).toBe('complete');
    expect(await hook.result.current.jobs[0]?.result?.blob.arrayBuffer()).toEqual(
      new Uint8Array([9, 8, 7]).buffer
    );
  });

  it('keeps a large render downloadable when completion persistence is skipped', async () => {
    installDecoder();
    vi.mocked(audioEngine.run).mockResolvedValue({
      data: new Uint8Array([7, 6, 5]),
      filename: 'session-only.wav',
      mimeType: 'audio/wav',
      elapsedMs: 1000,
      fellBackToMatrix: false,
    });
    const hook = await restoredQueue(
      60,
      async () => 'Large render available this session; download it before closing this tab.'
    );

    act(() => {
      void hook.result.current.processQueue();
    });
    await waitFor(() =>
      expect(hook.result.current.jobs[0]?.notice).toContain('download it before closing this tab')
    );

    expect(hook.result.current.jobs[0]?.status).toBe('complete');
    expect(hook.result.current.jobs[0]?.result?.url).toMatch(/^blob:/);
  });

  it('reuses exact buffers and copies offset views only', () => {
    const exact = new Uint8Array([1, 2, 3]);
    expect(exactArrayBuffer(exact)).toBe(exact.buffer);

    const pooled = new Uint8Array(new Uint8Array([0, 4, 5, 0]).buffer, 1, 2);
    const copied = exactArrayBuffer(pooled);
    expect(copied).not.toBe(pooled.buffer);
    expect(new Uint8Array(copied)).toEqual(new Uint8Array([4, 5]));
  });
});
