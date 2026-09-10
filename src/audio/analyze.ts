import { AudioAnalysis, SourceStreamInfo } from '../types/audio';

const SILENCE_DB = -120;

/** Leading bytes decoded for the waveform. Enough for ~15–30s of typical library files. */
export const WAVEFORM_PREFIX_BYTES = 3 * 1024 * 1024;

/** Files at or above this size skip Web Audio decode entirely. */
export const WAVEFORM_SKIP_BYTES = 80 * 1024 * 1024;

export const LARGE_FILE_NOTICE =
  'Waveform skipped — this file is too large to decode safely in the tab. It is still queued and will process normally.';

/** Conservative ceiling for a post-render Web Audio decode on mobile browsers. */
export const OUTPUT_DECODE_BUDGET_BYTES = 64 * 1024 * 1024;

/**
 * Web Audio must hold planar Float32 PCM plus decoder/output bookkeeping.
 * The 25% allowance is deliberately explicit; encoded file size is irrelevant.
 */
export const OUTPUT_DECODE_OVERHEAD_FACTOR = 1.25;

export const LARGE_RENDER_METER_NOTICE =
  'Channel meter skipped for this large render to protect browser memory. The complete file is still available.';

export function predictedDecodedBytes(
  durationSeconds: number,
  sampleRate: number,
  channels: number
): number {
  if (durationSeconds <= 0 || sampleRate <= 0 || channels <= 0) {
    return Number.POSITIVE_INFINITY;
  }
  const float32PcmBytes = durationSeconds * sampleRate * channels * Float32Array.BYTES_PER_ELEMENT;
  return Math.ceil(float32PcmBytes * OUTPUT_DECODE_OVERHEAD_FACTOR);
}

export function canFullDecodeOutput(
  durationSeconds: number,
  sampleRate: number,
  channels: number,
  budgetBytes = OUTPUT_DECODE_BUDGET_BYTES
): boolean {
  return predictedDecodedBytes(durationSeconds, sampleRate, channels) <= budgetBytes;
}

export function toDbfs(amplitude: number): number {
  if (amplitude <= 0) return SILENCE_DB;
  return Math.max(SILENCE_DB, 20 * Math.log10(amplitude));
}

/**
 * Reduces channel data to `buckets` normalised peak values for waveform drawing.
 * Peaks are taken across all channels so a hard-panned transient stays visible.
 */
export function computePeaks(channels: Float32Array[], buckets: number): number[] {
  if (buckets <= 0 || channels.length === 0 || channels[0].length === 0) return [];

  const length = channels[0].length;
  const peaks = new Array<number>(buckets).fill(0);
  const samplesPerBucket = length / buckets;

  for (let bucket = 0; bucket < buckets; bucket += 1) {
    const start = Math.floor(bucket * samplesPerBucket);
    const end = Math.min(length, Math.max(start + 1, Math.floor((bucket + 1) * samplesPerBucket)));

    let peak = 0;
    for (const channel of channels) {
      for (let index = start; index < end; index += 1) {
        const value = Math.abs(channel[index]);
        if (value > peak) peak = value;
      }
    }
    peaks[bucket] = Math.min(1, peak);
  }

  return peaks;
}

/**
 * Scales peaks so the loudest bar fills the display. Quiet material would
 * otherwise draw as an unreadable flat line.
 */
export function scalePeaks(peaks: number[], normalise = true): number[] {
  if (!normalise || peaks.length === 0) return peaks;

  const loudest = peaks.reduce((max, peak) => Math.max(max, peak), 0);
  if (loudest <= 0.001 || loudest >= 0.999) return peaks;

  return peaks.map((peak) => Math.min(1, peak / loudest));
}

/** Peak amplitude of each channel, in the file's own channel order. */
export function computeChannelPeaks(channels: Float32Array[]): number[] {
  return channels.map((channel) => {
    let peak = 0;
    for (let index = 0; index < channel.length; index += 1) {
      const value = Math.abs(channel[index]);
      if (value > peak) peak = value;
    }
    return Math.min(1, peak);
  });
}

export function computeRms(channels: Float32Array[]): number {
  if (channels.length === 0 || channels[0].length === 0) return 0;

  let sum = 0;
  let count = 0;

  for (const channel of channels) {
    for (let index = 0; index < channel.length; index += 1) {
      sum += channel[index] * channel[index];
      count += 1;
    }
  }

  return count === 0 ? 0 : Math.sqrt(sum / count);
}

let sharedContext: AudioContext | null = null;

function getAudioContext(): AudioContext {
  if (!sharedContext) {
    const Ctor =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    sharedContext = new Ctor();
  }
  return sharedContext;
}

/** Test hook so each case can install its own fake `AudioContext`. */
export function resetSharedAudioContext(): void {
  if (sharedContext) {
    try {
      void sharedContext.close();
    } catch {
      // jsdom fakes often have no close().
    }
  }
  sharedContext = null;
}

export function extractChannels(buffer: AudioBuffer): Float32Array[] {
  return Array.from({ length: buffer.numberOfChannels }, (_, index) =>
    buffer.getChannelData(index)
  );
}

export function summarise(buffer: AudioBuffer, buckets = 240): AudioAnalysis {
  const channels = extractChannels(buffer);
  const peaks = computePeaks(channels, buckets);

  return {
    durationSeconds: buffer.duration,
    // The decode rate, which the Web Audio API resamples to the output device.
    // The true file rate comes from FFmpeg's own report of the stream.
    sampleRate: buffer.sampleRate,
    channels: buffer.numberOfChannels,
    peaks,
    channelPeaks: computeChannelPeaks(channels),
    peakDbfs: toDbfs(peaks.reduce((max, value) => Math.max(max, value), 0)),
    rmsDbfs: toDbfs(computeRms(channels)),
  };
}

export type AnalysisPlan = { kind: 'skip'; notice: string } | { kind: 'prefix'; maxBytes: number };

export function planAnalysis(fileBytes: number): AnalysisPlan {
  if (fileBytes >= WAVEFORM_SKIP_BYTES) {
    return { kind: 'skip', notice: LARGE_FILE_NOTICE };
  }
  return { kind: 'prefix', maxBytes: WAVEFORM_PREFIX_BYTES };
}

export function shouldSkipWaveform(fileBytes: number): boolean {
  return planAnalysis(fileBytes).kind === 'skip';
}

/** First `maxBytes` of the blob, or the whole blob when it already fits. */
export function prefixBlob(source: Blob, maxBytes = WAVEFORM_PREFIX_BYTES): Blob {
  if (source.size <= maxBytes) return source;
  return source.slice(0, maxBytes);
}

function ascii(buffer: ArrayBuffer, offset: number, length: number): string {
  if (offset + length > buffer.byteLength) return '';
  return String.fromCharCode(...new Uint8Array(buffer, offset, length));
}

export function parseWavDuration(buffer: ArrayBuffer): number | null {
  if (buffer.byteLength < 44) return null;
  if (ascii(buffer, 0, 4) !== 'RIFF' || ascii(buffer, 8, 4) !== 'WAVE') return null;

  const view = new DataView(buffer);
  let offset = 12;
  let byteRate = 0;
  let dataSize = 0;

  while (offset + 8 <= view.byteLength) {
    const id = ascii(buffer, offset, 4);
    const size = view.getUint32(offset + 4, true);
    if (id === 'fmt ' && size >= 16 && offset + 8 + 16 <= view.byteLength) {
      byteRate = view.getUint32(offset + 16, true);
    } else if (id === 'data') {
      dataSize = size;
      break;
    }
    const stepped = 8 + size + (size % 2);
    if (stepped <= 0) break;
    offset += stepped;
  }

  if (byteRate <= 0 || dataSize <= 0) return null;
  return dataSize / byteRate;
}

export function parseFlacDuration(buffer: ArrayBuffer): number | null {
  if (buffer.byteLength < 42) return null;
  if (ascii(buffer, 0, 4) !== 'fLaC') return null;

  const view = new DataView(buffer);
  const header = view.getUint32(4, false);
  const type = (header >>> 24) & 0x7f;
  const length = header & 0xffffff;
  if (type !== 0 || length < 34) return null;

  const packed = view.getBigUint64(18, false);
  const sampleRate = Number(packed >> 44n);
  const totalSamples = Number(packed & 0xfffffffffn);
  if (sampleRate <= 0 || totalSamples <= 0) return null;
  return totalSamples / sampleRate;
}

/** Duration from a WAV or FLAC header. Safe to call on a truncated prefix. */
export function parseContainerDuration(buffer: ArrayBuffer): number | null {
  return parseWavDuration(buffer) ?? parseFlacDuration(buffer);
}

export async function readHeaderDuration(source: Blob): Promise<number | null> {
  const headBytes = Math.min(source.size, 64 * 1024);
  if (headBytes < 12) return null;

  try {
    return parseContainerDuration(await source.slice(0, headBytes).arrayBuffer());
  } catch {
    return null;
  }
}

export function placeholderAnalysis(durationSeconds: number): AudioAnalysis {
  return {
    durationSeconds,
    sampleRate: 0,
    channels: 0,
    peaks: [],
    channelPeaks: [],
    peakDbfs: SILENCE_DB,
    rmsDbfs: SILENCE_DB,
    waveformPartial: true,
  };
}

/**
 * Decodes a leading prefix for waveform and loudness display. Returns `null`
 * when the browser cannot decode the format, which never blocks processing
 * since FFmpeg decodes far more formats than the Web Audio API.
 *
 * Never reads the whole file into memory: only `maxBytes` (default 3 MB) are
 * sliced from the blob. Full-file duration, when known, should be attached by
 * the caller from a container header or an FFmpeg probe.
 */
export async function analyseAudio(
  source: Blob,
  buckets = 240,
  options: { maxBytes?: number } = {}
): Promise<AudioAnalysis | null> {
  const maxBytes = options.maxBytes ?? WAVEFORM_PREFIX_BYTES;

  try {
    const slice = prefixBlob(source, maxBytes);
    const arrayBuffer = await slice.arrayBuffer();
    const headerDuration = parseContainerDuration(arrayBuffer);
    const decodedWholeFile = source.size <= maxBytes;
    const buffer = await getAudioContext().decodeAudioData(arrayBuffer.slice(0));
    const summary = summarise(buffer, buckets);

    return {
      ...summary,
      durationSeconds: headerDuration ?? (decodedWholeFile ? summary.durationSeconds : 0),
      waveformPartial: !decodedWholeFile,
    };
  } catch {
    return null;
  }
}

export function sourceMayCarryCover(file: { name: string; type?: string }): boolean {
  return (
    /\.(flac|mp3|m4a|mp4|aac|alac|ogg|opus|aiff|aif|wma)$/i.test(file.name) ||
    /flac|mpeg|mp4|m4a|aac|ogg|aiff/i.test(file.type ?? '')
  );
}

export interface SourceInspect {
  analysis?: AudioAnalysis;
  notice?: string;
  source?: SourceStreamInfo;
}

export interface SourceProbe {
  durationSeconds: number | null;
  stream: SourceStreamInfo | null;
}

/**
 * Cheap add-path inspection: skip or prefix-decode the waveform, and fill
 * duration from a WAV/FLAC header or an optional FFmpeg probe. Does not
 * `decodeAudioData` the entire file.
 */
export async function inspectSource(
  file: File,
  probe?: (file: File) => Promise<SourceProbe | null>
): Promise<SourceInspect> {
  const plan = planAnalysis(file.size);
  const headerDuration = await readHeaderDuration(file);

  const probed = async (): Promise<SourceProbe | null> => {
    if (!probe) return null;
    try {
      return await probe(file);
    } catch {
      return null;
    }
  };

  if (plan.kind === 'skip') {
    const fromProbe =
      headerDuration == null || sourceMayCarryCover(file) ? await probed() : null;
    const duration = headerDuration ?? fromProbe?.durationSeconds ?? null;

    return {
      notice: plan.notice,
      analysis: duration != null && duration > 0 ? placeholderAnalysis(duration) : undefined,
      source: fromProbe?.stream ?? undefined,
    };
  }

  const analysis = await analyseAudio(file, 240, { maxBytes: plan.maxBytes });
  if (analysis) {
    let source: SourceStreamInfo | undefined;
    const needsProbe =
      headerDuration == null && analysis.durationSeconds <= 0
        ? true
        : sourceMayCarryCover(file);
    if (headerDuration != null) {
      analysis.durationSeconds = headerDuration;
    }
    if (needsProbe) {
      const fromProbe = await probed();
      if (fromProbe?.durationSeconds && analysis.durationSeconds <= 0) {
        analysis.durationSeconds = fromProbe.durationSeconds;
      }
      source = fromProbe?.stream ?? undefined;
    }
    return { analysis, source };
  }

  const fromProbe = await probed();
  return {
    analysis:
      fromProbe?.durationSeconds != null && fromProbe.durationSeconds > 0
        ? placeholderAnalysis(fromProbe.durationSeconds)
        : headerDuration != null && headerDuration > 0
          ? placeholderAnalysis(headerDuration)
          : undefined,
    source: fromProbe?.stream ?? undefined,
  };
}
