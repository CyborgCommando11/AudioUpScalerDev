import {
  BitDepth,
  CodecId,
  LayoutId,
  ProcessingOptions,
  UpmixPresetId,
} from '../types/audio';
import { EQ_FILTER, hasEqualizerFilter } from './eq';

export interface CodecSpec {
  id: CodecId;
  label: string;
  shortLabel: string;
  description: string;
  lossless: boolean;
  /** Value passed to ffmpeg `-c:a`. */
  encoder: string;
  extension: string;
  mimeType: string;
  layouts: LayoutId[];
  /** `null` means the encoder accepts any sample rate we offer. */
  sampleRates: number[] | null;
  bitDepths: BitDepth[] | null;
  bitratesKbps: number[] | null;
}

export interface LayoutSpec {
  id: LayoutId;
  label: string;
  channels: number;
  /** FFmpeg channel layout name. */
  ffmpegLayout: string;
  channelNames: string[];
}

export interface UpmixPresetSpec {
  id: UpmixPresetId;
  label: string;
  description: string;
  /** Whether the preset uses per-channel crossover/delay controls. */
  usesAdvancedControls: boolean;
}

export const SAMPLE_RATES = [44100, 48000, 88200, 96000, 176400, 192000] as const;

export const CODECS: Record<CodecId, CodecSpec> = {
  flac: {
    id: 'flac',
    label: 'FLAC — Free Lossless Audio Codec',
    shortLabel: 'FLAC',
    description: 'Lossless with the best compression. Ideal archival format.',
    lossless: true,
    encoder: 'flac',
    extension: '.flac',
    mimeType: 'audio/flac',
    layouts: ['stereo', '4.0', '5.0', '5.1', '7.1'],
    sampleRates: null,
    bitDepths: [16, 24],
    bitratesKbps: null,
  },
  alac: {
    id: 'alac',
    label: 'ALAC — Apple Lossless',
    shortLabel: 'ALAC',
    description: 'Lossless for the Apple ecosystem. Limited to 5.1 surround.',
    lossless: true,
    encoder: 'alac',
    extension: '.m4a',
    mimeType: 'audio/mp4',
    // The ffmpeg ALAC encoder only advertises mono/stereo/3.0/4.0/5.0/5.1/6.1/7.1(wide).
    layouts: ['stereo', '4.0', '5.0', '5.1'],
    sampleRates: null,
    bitDepths: [16, 24],
    bitratesKbps: null,
  },
  wav: {
    id: 'wav',
    label: 'WAV — Uncompressed PCM',
    shortLabel: 'WAV',
    description: 'Uncompressed studio master. Largest files, zero decode cost.',
    lossless: true,
    encoder: 'pcm_s24le',
    extension: '.wav',
    mimeType: 'audio/wav',
    layouts: ['stereo', '4.0', '5.0', '5.1', '7.1'],
    sampleRates: null,
    bitDepths: [16, 24, 32],
    bitratesKbps: null,
  },
  aac: {
    id: 'aac',
    label: 'AAC — Advanced Audio Coding',
    shortLabel: 'AAC',
    description: 'Lossy but surround-capable. Plays almost everywhere.',
    lossless: false,
    encoder: 'aac',
    extension: '.m4a',
    mimeType: 'audio/mp4',
    layouts: ['stereo', '4.0', '5.0', '5.1', '7.1'],
    sampleRates: [44100, 48000, 88200, 96000],
    bitDepths: null,
    bitratesKbps: [128, 192, 256, 320, 512, 768],
  },
  mp3: {
    id: 'mp3',
    label: 'MP3 — Universal lossy',
    shortLabel: 'MP3',
    description: 'Maximum compatibility. Stereo only, 48 kHz ceiling.',
    lossless: false,
    encoder: 'libmp3lame',
    extension: '.mp3',
    mimeType: 'audio/mpeg',
    layouts: ['stereo'],
    sampleRates: [44100, 48000],
    bitDepths: null,
    bitratesKbps: [128, 192, 256, 320],
  },
};

export const CODEC_ORDER: CodecId[] = ['flac', 'alac', 'wav', 'aac', 'mp3'];

export const LAYOUTS: Record<LayoutId, LayoutSpec> = {
  stereo: {
    id: 'stereo',
    label: 'Stereo (2.0)',
    channels: 2,
    ffmpegLayout: 'stereo',
    channelNames: ['FL', 'FR'],
  },
  '4.0': {
    id: '4.0',
    label: '4.0 Surround',
    channels: 4,
    ffmpegLayout: '4.0',
    channelNames: ['FL', 'FR', 'FC', 'BC'],
  },
  '5.0': {
    id: '5.0',
    label: '5.0 Surround',
    channels: 5,
    ffmpegLayout: '5.0',
    channelNames: ['FL', 'FR', 'FC', 'BL', 'BR'],
  },
  '5.1': {
    id: '5.1',
    label: '5.1 Surround',
    channels: 6,
    ffmpegLayout: '5.1',
    channelNames: ['FL', 'FR', 'FC', 'LFE', 'BL', 'BR'],
  },
  '7.1': {
    id: '7.1',
    label: '7.1 Surround',
    channels: 8,
    ffmpegLayout: '7.1',
    channelNames: ['FL', 'FR', 'FC', 'LFE', 'BL', 'BR', 'SL', 'SR'],
  },
};

export const LAYOUT_ORDER: LayoutId[] = ['stereo', '4.0', '5.0', '5.1', '7.1'];

export function layoutHasLfe(layout: LayoutId): boolean {
  return layout === '5.1' || layout === '7.1';
}

export function layoutHasSides(layout: LayoutId): boolean {
  return layout === '7.1';
}

export function layoutHasRears(layout: LayoutId): boolean {
  return layout === '5.0' || layout === '5.1' || layout === '7.1';
}

export function layoutHasBackCenter(layout: LayoutId): boolean {
  return layout === '4.0';
}

export const UPMIX_PRESETS: Record<UpmixPresetId, UpmixPresetSpec> = {
  direct: {
    id: 'direct',
    label: 'Direct copy',
    description:
      'This engine uses a front-pair copy into every surround. Loud and wide, but fully correlated, with a silent LFE.',
    usesAdvancedControls: false,
  },
  matrix: {
    id: 'matrix',
    label: 'Matrix decode',
    description:
      'This engine uses a single pan matrix for width, extract, levels and polarity. Delay, crossovers and echo stay on branched graphs.',
    usesAdvancedControls: true,
  },
  cinematic: {
    id: 'cinematic',
    label: 'Cinematic',
    description:
      'This engine uses the full mix desk: independent delays, crossovers, front high-pass, LFE slope and surround echo.',
    usesAdvancedControls: true,
  },
  dialogue: {
    id: 'dialogue',
    label: 'Dialogue / Night',
    description:
      'This engine uses a hotter centre, ducked surrounds, a stronger LFE low-pass and light compression on FC.',
    usesAdvancedControls: true,
  },
  music: {
    id: 'music',
    label: 'Music / Concert',
    description:
      'This engine uses a weaker centre, wider fronts, hall echo on the surrounds and little LFE.',
    usesAdvancedControls: true,
  },
  ambient: {
    id: 'ambient',
    label: 'Decorrelated ambient',
    description:
      'This engine uses a small L/R Haas delay plus mild phasing and echo so the surrounds do not collapse in a room.',
    usesAdvancedControls: true,
  },
  bassDirect: {
    id: 'bassDirect',
    label: 'Bass-managed Direct',
    description:
      'This engine uses a Direct front-pair copy but writes a real LFE through the crossover instead of silence.',
    usesAdvancedControls: true,
  },
  itu: {
    id: 'itu',
    label: 'Downmix-safe',
    description:
      'This engine uses in-phase coefficients that fold back to stereo without combing. No delays or polarity tricks.',
    usesAdvancedControls: true,
  },
  passthrough: {
    id: 'passthrough',
    label: 'Passthrough remix',
    description:
      'This engine uses the source surround field as-is: it skips the stereo fold when the input is already 5.1 or 7.1.',
    usesAdvancedControls: false,
  },
  custom: {
    id: 'custom',
    label: 'Custom',
    description:
      'This engine uses the cinematic graph with every spatial control unlocked for a user-owned mix.',
    usesAdvancedControls: true,
  },
};

export const UPMIX_PRESET_ORDER: UpmixPresetId[] = [
  'direct',
  'matrix',
  'cinematic',
  'dialogue',
  'music',
  'ambient',
  'bassDirect',
  'itu',
  'passthrough',
  'custom',
];

export function isCodecId(value: unknown): value is CodecId {
  return typeof value === 'string' && Object.prototype.hasOwnProperty.call(CODECS, value);
}

export function isLayoutId(value: unknown): value is LayoutId {
  return typeof value === 'string' && Object.prototype.hasOwnProperty.call(LAYOUTS, value);
}

export function isUpmixPresetId(value: unknown): value is UpmixPresetId {
  return typeof value === 'string' && Object.prototype.hasOwnProperty.call(UPMIX_PRESETS, value);
}

export const PREVIEW_LENGTHS = [0, 15, 30, 60] as const;

export const DEFAULT_OPTIONS: ProcessingOptions = {
  codec: 'flac',
  layout: '7.1',
  sampleRate: 96000,
  bitDepth: 24,
  bitrateKbps: 320,
  preset: 'cinematic',
  previewSeconds: 0,
  lfeCrossoverHz: 110,
  surroundDelayMs: 18,
  surroundLevel: 0.6,
  centerLevel: 0.7,
  lfeLevel: 0.8,
  frontWidth: 1,
  centerExtract: 0,
  rearLevel: 0.6,
  sideLevel: 0.6,
  rearDelayMs: 18,
  sideDelayMs: 9,
  surroundHpfHz: 110,
  surroundLpfHz: 0,
  frontHpfHz: 0,
  surroundPhaseInvert: false,
  surroundEchoMix: 0.88,
  surroundEchoMs: 0,
  surroundEchoDecay: 0.4,
  lfeSlope: 12,
  spatialSnapshotId: 'film',
  normalize: false,
  targetLufs: -14,
  eqEnabled: false,
  eqLowHz: 80,
  eqLowDb: 0,
  eqLowQ: 0.7,
  eqMidHz: 1000,
  eqMidDb: 0,
  eqMidQ: 1,
  eqHighHz: 8000,
  eqHighDb: 0,
  eqHighQ: 0.7,
  eqCurve: null,
};

/**
 * The FFmpeg encoder a specific selection resolves to. Only PCM varies, since
 * each bit depth is a separate encoder.
 */
export function resolveEncoder(options: ProcessingOptions): string {
  if (options.codec !== 'wav') return CODECS[options.codec].encoder;
  return options.bitDepth === 32
    ? 'pcm_s32le'
    : options.bitDepth === 24
      ? 'pcm_s24le'
      : 'pcm_s16le';
}

export type IssueLevel = 'error' | 'warning';

export interface OptionIssue {
  level: IssueLevel;
  field: keyof ProcessingOptions;
  message: string;
  /** Patch that resolves the issue, offered as a one-click fix in the UI. */
  fix?: Partial<ProcessingOptions>;
  fixLabel?: string;
}

function nearestValue(values: readonly number[], target: number): number {
  return values.reduce((best, value) =>
    Math.abs(value - target) < Math.abs(best - target) ? value : best
  );
}

/**
 * Highest value in `values` that does not exceed `target`, falling back to the
 * closest available value when everything on offer is larger.
 */
function bestFit(values: readonly number[], target: number): number {
  const atOrBelow = values.filter((value) => value <= target);
  return atOrBelow.length > 0 ? Math.max(...atOrBelow) : nearestValue(values, target);
}

export function validateOptions(
  options: ProcessingOptions,
  availableEncoders?: string[] | null,
  availableFilters?: string[] | null
): OptionIssue[] {
  const codec = CODECS[options.codec];
  const issues: OptionIssue[] = [];

  if (availableEncoders && !availableEncoders.includes(resolveEncoder(options))) {
    const fallback =
      CODEC_ORDER.map((id) => CODECS[id]).find(
        (candidate) =>
          availableEncoders.includes(candidate.encoder) &&
          candidate.layouts.includes(options.layout)
      ) ?? CODECS.wav;

    issues.push({
      level: 'error',
      field: 'codec',
      message: `The ${codec.shortLabel} encoder is not compiled into this FFmpeg build.`,
      fix: { codec: fallback.id },
      fixLabel: `Use ${fallback.shortLabel}`,
    });
  }

  if (!codec.layouts.includes(options.layout)) {
    const bestLayout = [...codec.layouts].sort(
      (a, b) => LAYOUTS[b].channels - LAYOUTS[a].channels
    )[0];

    issues.push({
      level: 'error',
      field: 'layout',
      message: `${codec.shortLabel} cannot carry a ${LAYOUTS[options.layout].label} stream. Its widest layout is ${LAYOUTS[bestLayout].label}.`,
      fix: { layout: bestLayout },
      fixLabel: `Switch to ${LAYOUTS[bestLayout].label}`,
    });
  }

  if (codec.sampleRates && !codec.sampleRates.includes(options.sampleRate)) {
    const suggestion = bestFit(codec.sampleRates, options.sampleRate);
    issues.push({
      level: 'error',
      field: 'sampleRate',
      message: `${codec.shortLabel} does not accept ${formatSampleRate(options.sampleRate)}.`,
      fix: { sampleRate: suggestion },
      fixLabel: `Use ${formatSampleRate(suggestion)}`,
    });
  }

  if (codec.bitDepths && !codec.bitDepths.includes(options.bitDepth)) {
    const suggestion = bestFit(codec.bitDepths, options.bitDepth) as BitDepth;
    issues.push({
      level: 'error',
      field: 'bitDepth',
      message: `${codec.shortLabel} does not support ${options.bitDepth}-bit samples.`,
      fix: { bitDepth: suggestion },
      fixLabel: `Use ${suggestion}-bit`,
    });
  }

  if (!codec.lossless) {
    const perChannel = options.bitrateKbps / LAYOUTS[options.layout].channels;
    if (perChannel < 48) {
      issues.push({
        level: 'warning',
        field: 'bitrateKbps',
        message: `${options.bitrateKbps} kbps across ${LAYOUTS[options.layout].channels} channels is only ${Math.round(perChannel)} kbps per channel; artefacts are likely.`,
      });
    }
  }

  if (options.layout === 'stereo' && options.preset !== 'direct') {
    issues.push({
      level: 'warning',
      field: 'preset',
      message: 'Upmix presets are inactive for a stereo target; the source is transcoded as-is.',
    });
  }

  if (
    !layoutHasLfe(options.layout) &&
    options.layout !== 'stereo' &&
    options.preset === 'bassDirect'
  ) {
    issues.push({
      level: 'warning',
      field: 'preset',
      message: `${LAYOUTS[options.layout].label} has no LFE channel, so Bass-managed Direct cannot write a sub feed.`,
    });
  }

  if (options.eqEnabled && availableFilters && !hasEqualizerFilter(availableFilters)) {
    issues.push({
      level: 'error',
      field: 'eqEnabled',
      message: `This FFmpeg build does not include the ${EQ_FILTER} filter, so the house curve cannot run.`,
      fix: { eqEnabled: false },
      fixLabel: 'Turn EQ off',
    });
  }

  return issues;
}

/** Applies every available fix so the options become encodable. */
export function autoRepairOptions(
  options: ProcessingOptions,
  availableEncoders?: string[] | null,
  availableFilters?: string[] | null
): ProcessingOptions {
  let repaired = { ...options };

  for (let pass = 0; pass < 5; pass += 1) {
    const errors = validateOptions(repaired, availableEncoders, availableFilters).filter(
      (issue) => issue.level === 'error' && issue.fix
    );
    if (errors.length === 0) break;
    repaired = errors.reduce((acc, issue) => ({ ...acc, ...issue.fix }), repaired);
  }

  return repaired;
}

/** Uncompressed bitrate of the encoded stream, in kbps. */
export function losslessBitrateKbps(options: ProcessingOptions): number {
  const channels = LAYOUTS[options.layout].channels;
  return Math.round((options.sampleRate * options.bitDepth * channels) / 1000);
}

export function effectiveBitrateKbps(options: ProcessingOptions): number {
  return CODECS[options.codec].lossless
    ? losslessBitrateKbps(options)
    : options.bitrateKbps;
}

/**
 * Rough output size prediction. Lossless codecs are scaled by a typical
 * compression ratio; lossy codecs follow their target bitrate directly.
 */
export function estimateOutputBytes(
  options: ProcessingOptions,
  durationSeconds: number
): number {
  if (durationSeconds <= 0) return 0;

  const codec = CODECS[options.codec];
  const rawKbps = effectiveBitrateKbps(options);
  const compression = codec.id === 'flac' ? 0.6 : codec.id === 'alac' ? 0.65 : 1;

  return Math.round((rawKbps * 1000 * durationSeconds * compression) / 8);
}

export function formatSampleRate(sampleRate: number): string {
  const khz = sampleRate / 1000;
  return `${Number.isInteger(khz) ? khz : khz.toFixed(1)} kHz`;
}

/** Seconds a render will actually cover, given the preview limit. */
export function renderedSeconds(
  options: ProcessingOptions,
  durationSeconds: number
): number {
  if (options.previewSeconds <= 0) return durationSeconds;
  return Math.min(durationSeconds, options.previewSeconds);
}

export function buildOutputFilename(
  sourceName: string,
  options: ProcessingOptions
): string {
  const stem = sourceName.replace(/\.[^./\\]+$/, '') || 'audio';
  const safeStem = stem.replace(/[^\w\-. ]+/g, '_').trim().slice(0, 64) || 'audio';
  const layout = options.layout === 'stereo' ? '2.0' : options.layout;
  const rate = `${Math.round(options.sampleRate / 100) / 10}kHz`;
  const depth = CODECS[options.codec].lossless
    ? `${options.bitDepth}bit`
    : `${options.bitrateKbps}kbps`;
  const preview = options.previewSeconds > 0 ? `_preview${options.previewSeconds}s` : '';

  return `${safeStem}_${layout}_${rate}_${depth}${preview}${CODECS[options.codec].extension}`;
}
