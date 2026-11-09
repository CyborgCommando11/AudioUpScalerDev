import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  analyseAudio,
  canFullDecodeOutput,
  computeChannelPeaks,
  computePeaks,
  computeRms,
  inspectSource,
  LARGE_FILE_NOTICE,
  OUTPUT_DECODE_BUDGET_BYTES,
  OUTPUT_DECODE_OVERHEAD_FACTOR,
  parseContainerDuration,
  parseFlacDuration,
  parseWavDuration,
  planAnalysis,
  predictedDecodedBytes,
  prefixBlob,
  resetSharedAudioContext,
  scalePeaks,
  shouldSkipWaveform,
  sourceMayCarryCover,
  summarise,
  toDbfs,
  WAVEFORM_PREFIX_BYTES,
  WAVEFORM_SKIP_BYTES,
} from './analyze';

function ramp(length: number, amplitude = 1): Float32Array {
  return Float32Array.from({ length }, (_, index) => (index / (length - 1)) * amplitude);
}

describe('computePeaks', () => {
  it('returns one normalised peak per bucket', () => {
    const peaks = computePeaks([ramp(100)], 10);

    expect(peaks).toHaveLength(10);
    expect(peaks[0]).toBeLessThan(peaks[9]);
    expect(peaks[9]).toBeCloseTo(1, 5);
  });

  it('takes the loudest channel so hard-panned transients stay visible', () => {
    const quiet = new Float32Array([0.1, 0.1, 0.1, 0.1]);
    const loud = new Float32Array([0, 0, 0.9, 0]);

    const peaks = computePeaks([quiet, loud], 4);
    [0.1, 0.1, 0.9, 0.1].forEach((expected, index) =>
      expect(peaks[index]).toBeCloseTo(expected, 6)
    );
  });

  it('uses absolute values so negative excursions count', () => {
    expect(computePeaks([new Float32Array([-0.8, 0.2])], 1)[0]).toBeCloseTo(0.8, 6);
  });

  it('clamps above full scale', () => {
    expect(computePeaks([new Float32Array([1.5])], 1)).toEqual([1]);
  });

  it('handles empty input and invalid bucket counts', () => {
    expect(computePeaks([], 10)).toEqual([]);
    expect(computePeaks([new Float32Array([1])], 0)).toEqual([]);
  });

  it('never produces an empty bucket when there are more buckets than samples', () => {
    const peaks = computePeaks([new Float32Array([1, 1, 1])], 8);

    expect(peaks).toHaveLength(8);
    expect(peaks.every((peak) => peak === 1)).toBe(true);
  });
});

describe('scalePeaks', () => {
  it('lifts quiet material so the loudest bar fills the display', () => {
    expect(scalePeaks([0.05, 0.1, 0.025])).toEqual([0.5, 1, 0.25]);
  });

  it('leaves material that already peaks at full scale alone', () => {
    const peaks = [0.2, 1, 0.5];
    expect(scalePeaks(peaks)).toBe(peaks);
  });

  it('leaves silence alone instead of amplifying noise', () => {
    const peaks = [0, 0.0005, 0];
    expect(scalePeaks(peaks)).toBe(peaks);
  });

  it('can be disabled to show absolute levels', () => {
    const peaks = [0.05, 0.1];
    expect(scalePeaks(peaks, false)).toBe(peaks);
  });
});

describe('computeChannelPeaks', () => {
  it('measures each channel separately', () => {
    const peaks = computeChannelPeaks([
      new Float32Array([0.2, -0.5]),
      new Float32Array([0.9, 0.1]),
      new Float32Array([0, 0]),
    ]);

    [0.5, 0.9, 0].forEach((expected, index) => expect(peaks[index]).toBeCloseTo(expected, 6));
  });

  it('clamps above full scale and handles no channels', () => {
    expect(computeChannelPeaks([new Float32Array([1.4])])).toEqual([1]);
    expect(computeChannelPeaks([])).toEqual([]);
  });
});

describe('computeRms', () => {
  it('measures the root mean square of a constant signal', () => {
    expect(computeRms([new Float32Array([0.5, -0.5, 0.5, -0.5])])).toBeCloseTo(0.5, 6);
  });

  it('returns zero for silence and empty input', () => {
    expect(computeRms([new Float32Array([0, 0])])).toBe(0);
    expect(computeRms([])).toBe(0);
  });
});

describe('toDbfs', () => {
  it('maps full scale to 0 dBFS', () => {
    expect(toDbfs(1)).toBeCloseTo(0, 6);
  });

  it('maps half scale to about -6 dBFS', () => {
    expect(toDbfs(0.5)).toBeCloseTo(-6.02, 1);
  });

  it('floors silence instead of returning -Infinity', () => {
    expect(toDbfs(0)).toBe(-120);
  });
});

describe('summarise', () => {
  it('reports duration, channels and levels from a decoded buffer', () => {
    const channels = [new Float32Array([0, 0.5, -1, 0.25])];
    const buffer = {
      duration: 4,
      sampleRate: 48000,
      numberOfChannels: 1,
      getChannelData: (index: number) => channels[index],
    } as unknown as AudioBuffer;

    const summary = summarise(buffer, 4);

    expect(summary).toMatchObject({ durationSeconds: 4, sampleRate: 48000, channels: 1 });
    [0, 0.5, 1, 0.25].forEach((expected, index) =>
      expect(summary.peaks[index]).toBeCloseTo(expected, 6)
    );
    expect(summary.peakDbfs).toBeCloseTo(0, 5);
    expect(summary.rmsDbfs).toBeLessThan(0);
  });
});

function writeAscii(view: DataView, offset: number, text: string): void {
  for (let index = 0; index < text.length; index += 1) {
    view.setUint8(offset + index, text.charCodeAt(index));
  }
}

function makeWavHeader(durationSeconds: number, sampleRate = 8000, channels = 1): ArrayBuffer {
  const dataSize = durationSeconds * sampleRate * channels * 2;
  const buffer = new ArrayBuffer(44);
  const view = new DataView(buffer);
  writeAscii(view, 0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeAscii(view, 8, 'WAVE');
  writeAscii(view, 12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, channels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * channels * 2, true);
  view.setUint16(32, channels * 2, true);
  view.setUint16(34, 16, true);
  writeAscii(view, 36, 'data');
  view.setUint32(40, dataSize, true);
  return buffer;
}

function makeWav(durationSeconds: number, sampleRate = 8000, channels = 1): ArrayBuffer {
  const header = new Uint8Array(makeWavHeader(durationSeconds, sampleRate, channels));
  const frames = durationSeconds * sampleRate * channels;
  const body = new Uint8Array(frames * 2);
  const combined = new Uint8Array(header.length + body.length);
  combined.set(header);
  combined.set(body, header.length);
  return combined.buffer;
}

function makeFlacHeader(totalSamples: number, sampleRate: number): ArrayBuffer {
  const buffer = new ArrayBuffer(42);
  const view = new DataView(buffer);
  writeAscii(view, 0, 'fLaC');
  view.setUint32(4, 0x80000022, false);
  view.setUint16(8, 4096, false);
  view.setUint16(10, 4096, false);
  const packed =
    (BigInt(sampleRate) << 44n) | (0n << 41n) | (15n << 36n) | BigInt(totalSamples);
  view.setBigUint64(18, packed, false);
  return buffer;
}

const fakeBuffer = {
  duration: 0.4,
  sampleRate: 48000,
  numberOfChannels: 1,
  getChannelData: () => new Float32Array(8).fill(0.5),
} as unknown as AudioBuffer;

describe('container duration', () => {
  it('reads a WAV data chunk against its byte rate', () => {
    expect(parseWavDuration(makeWav(2.5))).toBeCloseTo(2.5, 5);
  });

  it('reads FLAC STREAMINFO total samples', () => {
    expect(parseFlacDuration(makeFlacHeader(96000, 48000))).toBeCloseTo(2, 5);
  });

  it('returns null for unrelated bytes', () => {
    expect(parseContainerDuration(new Uint8Array([1, 2, 3, 4]).buffer)).toBeNull();
  });
});

describe('analysis plan', () => {
  it('prefix-decodes ordinary library files', () => {
    expect(planAnalysis(12 * 1024 * 1024)).toEqual({
      kind: 'prefix',
      maxBytes: WAVEFORM_PREFIX_BYTES,
    });
    expect(shouldSkipWaveform(12 * 1024 * 1024)).toBe(false);
  });

  it('skips Web Audio decode once the byte budget is reached', () => {
    expect(planAnalysis(WAVEFORM_SKIP_BYTES)).toEqual({
      kind: 'skip',
      notice: LARGE_FILE_NOTICE,
    });
    expect(shouldSkipWaveform(WAVEFORM_SKIP_BYTES)).toBe(true);
  });

  it('slices only the leading prefix of a large blob', () => {
    const source = new Blob([new Uint8Array(WAVEFORM_PREFIX_BYTES + 512)]);
    expect(prefixBlob(source).size).toBe(WAVEFORM_PREFIX_BYTES);
    expect(prefixBlob(new Blob(['abc']), 16).size).toBe(3);
  });
});

describe('post-render decode budget', () => {
  it('predicts planar Float32 PCM plus explicit decoder overhead', () => {
    const rawBytes = 60 * 96_000 * 8 * Float32Array.BYTES_PER_ELEMENT;

    expect(predictedDecodedBytes(60, 96_000, 8)).toBe(
      rawBytes * OUTPUT_DECODE_OVERHEAD_FACTOR
    );
    expect(rawBytes / 1024 / 1024).toBeCloseTo(175.78, 2);
  });

  it('full-decodes only outputs within the 64 MiB mobile-safe budget', () => {
    expect(OUTPUT_DECODE_BUDGET_BYTES).toBe(64 * 1024 * 1024);
    expect(canFullDecodeOutput(15, 96_000, 8)).toBe(true);
    expect(canFullDecodeOutput(60, 96_000, 8)).toBe(false);
    expect(canFullDecodeOutput(0, 96_000, 8)).toBe(false);
  });
});

describe('analyseAudio', () => {
  const decodeAudioData = vi.fn<(data: ArrayBuffer) => Promise<AudioBuffer>>(async () => fakeBuffer);

  afterEach(() => {
    resetSharedAudioContext();
    vi.unstubAllGlobals();
    decodeAudioData.mockClear();
  });

  function installDecoder(): void {
    resetSharedAudioContext();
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

  it('decodes only a prefix so a library track cannot OOM the tab', async () => {
    installDecoder();
    const payload = new Uint8Array(WAVEFORM_PREFIX_BYTES + 4096).fill(7);
    const file = new File([payload], 'album.wav', { type: 'audio/wav' });

    const analysis = await analyseAudio(file);

    expect(analysis?.waveformPartial).toBe(true);
    expect(decodeAudioData).toHaveBeenCalledTimes(1);
    const decoded = decodeAudioData.mock.calls[0][0];
    expect(decoded.byteLength).toBe(WAVEFORM_PREFIX_BYTES);
  });

  it('keeps full-file duration from a WAV header even when only a prefix is decoded', async () => {
    installDecoder();
    const file = new File(
      [makeWavHeader(4, 8000), new Uint8Array(WAVEFORM_PREFIX_BYTES)],
      'long.wav',
      { type: 'audio/wav' }
    );

    const analysis = await analyseAudio(file);

    expect(file.size).toBeGreaterThan(WAVEFORM_PREFIX_BYTES);
    expect(analysis?.durationSeconds).toBeCloseTo(4, 5);
    expect(analysis?.waveformPartial).toBe(true);
  });
});

describe('inspectSource', () => {
  const decodeAudioData = vi.fn(async () => fakeBuffer);

  afterEach(() => {
    resetSharedAudioContext();
    vi.unstubAllGlobals();
    decodeAudioData.mockClear();
  });

  it('skips decodeAudioData for files over the tab budget and still reports a notice', async () => {
    resetSharedAudioContext();
    vi.stubGlobal(
      'AudioContext',
      class FakeAudioContext {
        decodeAudioData = decodeAudioData;
        close() {
          return Promise.resolve();
        }
      }
    );

    const file = new File(['RIFF'], 'concert.wav', { type: 'audio/wav' });
    Object.defineProperty(file, 'size', { value: WAVEFORM_SKIP_BYTES });
    const probe = vi.fn().mockResolvedValue({
      durationSeconds: 412,
      stream: { codec: 'flac', sampleRate: 96000, layout: 'stereo', bitrateKbps: null },
    });

    const inspected = await inspectSource(file, probe);

    expect(decodeAudioData).not.toHaveBeenCalled();
    expect(inspected.notice).toBe(LARGE_FILE_NOTICE);
    expect(inspected.analysis?.durationSeconds).toBe(412);
    expect(inspected.analysis?.peaks).toEqual([]);
    expect(probe).toHaveBeenCalledTimes(1);
  });

  it('does not block when the probe rejects', async () => {
    const file = new File(['not-audio'], 'odd.m4a', { type: 'audio/mp4' });
    Object.defineProperty(file, 'size', { value: WAVEFORM_SKIP_BYTES });

    const inspected = await inspectSource(file, async () => {
      throw new Error('engine cold');
    });

    expect(inspected.notice).toBe(LARGE_FILE_NOTICE);
    expect(inspected.analysis).toBeUndefined();
  });

  it('probes containers that may carry cover art even when a header duration exists', async () => {
    expect(sourceMayCarryCover({ name: 'album.flac', type: 'audio/flac' })).toBe(true);
    expect(sourceMayCarryCover({ name: 'scratch.wav', type: 'audio/wav' })).toBe(false);

    const probe = vi.fn().mockResolvedValue({
      durationSeconds: 12,
      stream: {
        codec: 'flac',
        sampleRate: 44100,
        layout: 'stereo',
        bitrateKbps: null,
        hasCover: true,
      },
    });

    const file = new File(['fLaC'], 'album.flac', { type: 'audio/flac' });
    Object.defineProperty(file, 'size', { value: WAVEFORM_SKIP_BYTES });
    const inspected = await inspectSource(file, probe);

    expect(probe).toHaveBeenCalledTimes(1);
    expect(inspected.source?.hasCover).toBe(true);
  });
});
