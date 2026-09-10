import { IDBFactory } from 'fake-indexeddb';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_OPTIONS } from '../audio/codecs';
import {
  canPersistSource,
  fileFromQueueRecord,
  jobFromQueueRecord,
  MAX_PERSISTED_SOURCE_BYTES,
  QueueStore,
} from './queueStore';
import { ProcessingOptions } from '../types/audio';

const options: ProcessingOptions = { ...DEFAULT_OPTIONS };

function audioFile(name: string, size = 32): File {
  return new File([new Uint8Array(size).fill(9)], name, { type: 'audio/wav' });
}

describe('canPersistSource', () => {
  it('rejects empty and oversize sources', () => {
    expect(canPersistSource(0)).toBe(false);
    expect(canPersistSource(MAX_PERSISTED_SOURCE_BYTES)).toBe(true);
    expect(canPersistSource(MAX_PERSISTED_SOURCE_BYTES + 1)).toBe(false);
  });
});

describe('jobFromQueueRecord', () => {
  it('recreates a File from the stored buffer and name', () => {
    const data = new Uint8Array([1, 2, 3]).buffer;
    const job = jobFromQueueRecord({
      id: 'q1',
      name: 'library.flac',
      mimeType: 'audio/flac',
      bytes: 3,
      createdAt: 10,
      status: 'queued',
      message: 'Waiting in queue',
      options,
      queueUseId: 'use-library-1',
      data,
    });

    expect(job.file).toBeInstanceOf(File);
    expect(job.file.name).toBe('library.flac');
    expect(job.file.type).toBe('audio/flac');
    expect(job.size).toBe(3);
    expect(job.queueUseId).toBe('use-library-1');
  });

  it('returns interrupted renders to the queue', () => {
    const data = new ArrayBuffer(1);
    const job = jobFromQueueRecord({
      id: 'q2',
      name: 'a.wav',
      mimeType: 'audio/wav',
      bytes: 1,
      createdAt: 1,
      status: 'processing',
      message: 'Rendering channels',
      options,
      data,
    });

    expect(job.status).toBe('queued');
    expect(job.message).toBe('Waiting in queue');
  });

  it('fills missing spatial fields from the current defaults', () => {
    const data = new ArrayBuffer(1);
    const job = jobFromQueueRecord({
      id: 'q3',
      name: 'old.wav',
      mimeType: 'audio/wav',
      bytes: 1,
      createdAt: 1,
      status: 'queued',
      message: 'Waiting in queue',
      options: { codec: 'wav', layout: '5.1' } as ProcessingOptions,
      data,
    });

    expect(job.options.codec).toBe('wav');
    expect(job.options.rearDelayMs).toBe(DEFAULT_OPTIONS.rearDelayMs);
    expect(job.options.sideDelayMs).toBe(DEFAULT_OPTIONS.sideDelayMs);
    expect(job.options.surroundEchoMix).toBe(DEFAULT_OPTIONS.surroundEchoMix);
  });
});

describe('QueueStore', () => {
  let store: QueueStore;

  beforeEach(() => {
    store = new QueueStore(new IDBFactory());
  });

  it('round-trips source bytes so a File can be rebuilt', async () => {
    const file = audioFile('track.wav', 48);
    await store.put({
      id: 'one',
      file,
      status: 'queued',
      message: 'Waiting in queue',
      options,
    });

    const row = await store.get('one');
    expect(row?.name).toBe('track.wav');
    expect(row?.bytes).toBe(48);
    expect(row?.data.byteLength).toBe(48);

    const restored = fileFromQueueRecord(row!);
    expect(restored.name).toBe('track.wav');
    expect(new Uint8Array(await restored.arrayBuffer())).toEqual(
      new Uint8Array(await file.arrayBuffer())
    );
    expect(row?.queueUseId).toBeTruthy();
  });

  it('restores queued jobs and skips completed ones', async () => {
    await store.put({
      id: 'alive',
      file: audioFile('alive.wav'),
      status: 'queued',
      message: 'Waiting in queue',
      options,
    });
    await store.put({
      id: 'done',
      file: audioFile('done.wav'),
      status: 'complete',
      message: 'Complete',
      options,
    });

    const jobs = await store.restore();
    expect(jobs.map((job) => job.id)).toEqual(['alive']);
    expect(jobs[0].file.name).toBe('alive.wav');
  });

  it('does not wipe options when a metadata patch omits them', async () => {
    await store.put({
      id: 'one',
      file: audioFile('track.wav', 16),
      status: 'queued',
      message: 'Waiting in queue',
      options,
    });

    await store.updateMeta('one', {
      notice: 'Waveform skipped',
      options: undefined,
      status: undefined,
    });

    const row = await store.get('one');
    expect(row?.options).toEqual(options);
    expect(row?.status).toBe('queued');
    expect(row?.notice).toBe('Waveform skipped');
  });

  it('updates analysis metadata without dropping the audio', async () => {
    await store.put({
      id: 'one',
      file: audioFile('track.wav', 16),
      status: 'queued',
      message: 'Waiting in queue',
      options,
    });

    await store.updateMeta('one', {
      notice: 'Waveform skipped',
      analysis: {
        durationSeconds: 12,
        sampleRate: 0,
        channels: 0,
        peaks: [],
        channelPeaks: [],
        peakDbfs: -120,
        rmsDbfs: -120,
        waveformPartial: true,
      },
    });

    const row = await store.get('one');
    expect(row?.notice).toBe('Waveform skipped');
    expect(row?.analysis?.durationSeconds).toBe(12);
    expect(row?.data.byteLength).toBe(16);
  });

  it('persists the failure reason so a refresh can show it', async () => {
    await store.put({
      id: 'one',
      file: audioFile('track.wav', 16),
      status: 'error',
      message: 'Failed',
      error: 'FFmpeg exited with code 1',
      options,
    });

    const jobs = await store.restore();
    expect(jobs[0]?.error).toBe('FFmpeg exited with code 1');
  });

  it('evicts the oldest sources once the budget is exceeded', async () => {
    const budgeted = new QueueStore(new IDBFactory(), 80);

    await budgeted.put({
      id: 'old',
      file: audioFile('old.wav', 50),
      status: 'queued',
      message: 'Waiting in queue',
      options,
      createdAt: 1,
    });
    const second = await budgeted.put({
      id: 'new',
      file: audioFile('new.wav', 50),
      status: 'queued',
      message: 'Waiting in queue',
      options,
      createdAt: 2,
    });

    expect(second.stored).toBe(true);
    expect(second.evicted).toEqual(['old']);
    expect((await budgeted.restore()).map((job) => job.id)).toEqual(['new']);
  });

  it('refuses to persist a source over the per-file cap', async () => {
    const huge = audioFile('huge.wav', 8);
    Object.defineProperty(huge, 'size', { value: MAX_PERSISTED_SOURCE_BYTES + 1 });
    const read = vi.spyOn(huge, 'arrayBuffer');

    expect(
      await store.put({
        id: 'huge',
        file: huge,
        status: 'queued',
        message: 'Waiting in queue',
        options,
      })
    ).toEqual({ stored: false, evicted: [] });
    expect(read).not.toHaveBeenCalled();
    expect(await store.restore()).toEqual([]);
  });

  it('keeps an arrayBuffer failure non-fatal', async () => {
    const unreadable = audioFile('unreadable.wav');
    vi.spyOn(unreadable, 'arrayBuffer').mockRejectedValue(new Error('allocation failed'));

    await expect(
      store.put({
        id: 'unreadable',
        file: unreadable,
        status: 'queued',
        message: 'Waiting in queue',
        options,
      })
    ).resolves.toEqual({ stored: false, evicted: [] });
  });

  it('degrades to a no-op when IndexedDB is unavailable', async () => {
    const unavailable = new QueueStore(undefined);

    expect(unavailable.isAvailable).toBe(false);
    expect(
      await unavailable.put({
        id: 'one',
        file: audioFile('a.wav'),
        status: 'queued',
        message: 'Waiting in queue',
        options,
      })
    ).toEqual({ stored: false, evicted: [] });
    expect(await unavailable.restore()).toEqual([]);
    await expect(unavailable.clear()).resolves.toBeUndefined();
  });
});
