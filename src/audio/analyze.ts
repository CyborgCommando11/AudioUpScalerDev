import { AudioAnalysis } from '../types/audio';

const SILENCE_DB = -120;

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

/**
 * Decodes audio in the browser for waveform and loudness display. Returns
 * `null` when the browser cannot decode the format, which never blocks
 * processing since FFmpeg decodes far more formats than the Web Audio API.
 */
export async function analyseAudio(
  source: Blob,
  buckets = 240
): Promise<AudioAnalysis | null> {
  try {
    const arrayBuffer = await source.arrayBuffer();
    const buffer = await getAudioContext().decodeAudioData(arrayBuffer);
    return summarise(buffer, buckets);
  } catch {
    return null;
  }
}
