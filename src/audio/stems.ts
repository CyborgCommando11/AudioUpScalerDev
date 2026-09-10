import { LayoutId } from '../types/audio';
import { LAYOUTS } from './codecs';

export interface StemSpec {
  channel: string;
  /** Safe filename for a DAW session, e.g. `track_FL.wav`. */
  filename: string;
  /** Name written into the FFmpeg virtual filesystem. */
  outputName: string;
  index: number;
}

function stemBase(sourceName: string): string {
  const stem = sourceName.replace(/\.[^./\\]+$/, '') || 'audio';
  return stem.replace(/[^\w\-. ]+/g, '_').trim().slice(0, 64) || 'audio';
}

export function stemSpecs(sourceName: string, layout: LayoutId): StemSpec[] {
  const base = stemBase(sourceName);
  return LAYOUTS[layout].channelNames.map((channel, index) => ({
    channel,
    filename: `${base}_${channel}.wav`,
    outputName: `stem_${index}_${channel}.wav`,
    index,
  }));
}

/**
 * Splits a rendered surround file into one mono WAV per channel.
 * Uses `channelsplit` so the bytes match the encoded order, not a downmix.
 */
export function buildStemArgs(inputName: string, layout: LayoutId, stems: StemSpec[]): string[] {
  const names = LAYOUTS[layout].channelNames;
  const labels = names.map((channel) => `[${channel}]`).join('');
  const args = [
    '-hide_banner',
    '-y',
    '-i',
    inputName,
    '-filter_complex',
    `channelsplit=channel_layout=${LAYOUTS[layout].ffmpegLayout}${labels}`,
  ];

  for (const stem of stems) {
    args.push('-map', `[${stem.channel}]`, '-c:a', 'pcm_s24le', stem.outputName);
  }

  return args;
}

/** One-channel fallback when a build cannot emit several outputs in one exec. */
export function buildSingleStemArgs(
  inputName: string,
  outputName: string,
  channelIndex: number
): string[] {
  return [
    '-hide_banner',
    '-y',
    '-i',
    inputName,
    '-af',
    `pan=mono|c0=c${channelIndex}`,
    '-c:a',
    'pcm_s24le',
    '-ac',
    '1',
    outputName,
  ];
}

export function layoutHasStems(layout: LayoutId): boolean {
  return layout === '4.0' || layout === '5.0' || layout === '5.1' || layout === '7.1';
}
