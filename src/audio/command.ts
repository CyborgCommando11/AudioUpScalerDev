import { LayoutId, ProcessingOptions, SourceStreamInfo } from '../types/audio';
import { CODECS, LAYOUTS, resolveEncoder } from './codecs';

export interface FilterGraph {
  /** `af` is a linear chain, `filter_complex` needs an explicit output label. */
  kind: 'af' | 'filter_complex';
  value: string;
  outLabel?: string;
}

const OUT_LABEL = '[aout]';

/** Formats a coefficient without trailing zeroes so filter strings stay readable. */
function coef(value: number): string {
  return String(Math.round(value * 10000) / 10000);
}

function loudnormFilter(options: ProcessingOptions): string | null {
  if (!options.normalize) return null;
  return `loudnorm=I=${options.targetLufs}:TP=-1.5:LRA=11`;
}

function panMatrix(layout: LayoutId, options: ProcessingOptions): string {
  const center = coef(options.centerLevel / 2);
  const surround = coef(options.surroundLevel);
  const lfe = coef(options.lfeLevel / 2);
  const silentLfe = options.preset === 'direct';

  const channels: string[] = [
    'FL=c0',
    'FR=c1',
    `FC=${center}*c0+${center}*c1`,
    silentLfe ? 'LFE=0*c0' : `LFE=${lfe}*c0+${lfe}*c1`,
  ];

  const [backLeft, backRight] =
    options.preset === 'direct'
      ? ['BL=c0', 'BR=c1']
      : [
          `BL=${surround}*c0-${surround}*c1`,
          `BR=${surround}*c1-${surround}*c0`,
        ];

  channels.push(backLeft, backRight);

  if (layout === '7.1') {
    channels.push(
      options.preset === 'direct'
        ? 'SL=c0'
        : `SL=${surround}*c0-${surround}*c1`,
      options.preset === 'direct'
        ? 'SR=c1'
        : `SR=${surround}*c1-${surround}*c0`
    );
  }

  return `pan=${LAYOUTS[layout].ffmpegLayout}|${channels.join('|')}`;
}

function cinematicGraph(layout: LayoutId, options: ProcessingOptions): string {
  const center = coef(options.centerLevel / 2);
  const lfeGain = coef(options.lfeLevel / 2);
  const surround = coef(options.surroundLevel);
  const crossover = Math.round(options.lfeCrossoverHz);
  const backDelay = Math.max(0, Math.round(options.surroundDelayMs));
  const sideDelay = Math.max(0, Math.round(options.surroundDelayMs / 2));
  const isFullSurround = layout === '7.1';

  const head = ['aformat=channel_layouts=stereo'];
  const loudnorm = loudnormFilter(options);
  if (loudnorm) head.push(loudnorm);

  const steps = [
    `[0:a]${head.join(',')}[src]`,
    `[src]asplit=4[fr][ce][lf][su]`,
    `[fr]pan=stereo|c0=c0|c1=c1[front]`,
    `[ce]pan=mono|c0=${center}*c0+${center}*c1[center]`,
    `[lf]pan=mono|c0=${lfeGain}*c0+${lfeGain}*c1,lowpass=f=${crossover}[lfe]`,
    `[su]pan=stereo|c0=${surround}*c0-${surround}*c1|c1=${surround}*c1-${surround}*c0,highpass=f=${crossover}[surround]`,
  ];

  if (isFullSurround) {
    steps.push(
      `[surround]asplit=2[surb][surs]`,
      `[surb]adelay=${backDelay}|${backDelay}:all=1[back]`,
      `[surs]adelay=${sideDelay}|${sideDelay}:all=1[side]`,
      `[front][center][lfe][back][side]join=inputs=5:channel_layout=7.1:` +
        `map=0.0-FL|0.1-FR|1.0-FC|2.0-LFE|3.0-BL|3.1-BR|4.0-SL|4.1-SR${OUT_LABEL}`
    );
  } else {
    steps.push(
      `[surround]adelay=${backDelay}|${backDelay}:all=1[back]`,
      `[front][center][lfe][back]join=inputs=4:channel_layout=5.1:` +
        `map=0.0-FL|0.1-FR|1.0-FC|2.0-LFE|3.0-BL|3.1-BR${OUT_LABEL}`
    );
  }

  return steps.join(';');
}

export function buildFilterGraph(options: ProcessingOptions): FilterGraph {
  const loudnorm = loudnormFilter(options);

  if (options.layout === 'stereo') {
    const chain = ['aformat=channel_layouts=stereo'];
    if (loudnorm) chain.push(loudnorm);
    return { kind: 'af', value: chain.join(',') };
  }

  if (options.preset === 'cinematic') {
    return {
      kind: 'filter_complex',
      value: cinematicGraph(options.layout, options),
      outLabel: OUT_LABEL,
    };
  }

  const chain = ['aformat=channel_layouts=stereo'];
  if (loudnorm) chain.push(loudnorm);
  chain.push(panMatrix(options.layout, options));

  return { kind: 'af', value: chain.join(',') };
}

function encoderArgs(options: ProcessingOptions): string[] {
  const codec = CODECS[options.codec];

  switch (options.codec) {
    case 'flac':
      return [
        '-c:a',
        'flac',
        '-compression_level',
        '8',
        '-sample_fmt',
        options.bitDepth >= 24 ? 's32' : 's16',
      ];
    case 'alac':
      return ['-c:a', 'alac', '-sample_fmt', options.bitDepth >= 24 ? 's32p' : 's16p'];
    case 'wav':
      return ['-c:a', resolveEncoder(options)];
    case 'aac':
      return ['-c:a', 'aac', '-b:a', `${options.bitrateKbps}k`];
    case 'mp3':
      return ['-c:a', 'libmp3lame', '-b:a', `${options.bitrateKbps}k`];
    default:
      return ['-c:a', codec.encoder];
  }
}

export function buildFFmpegArgs(
  inputName: string,
  outputName: string,
  options: ProcessingOptions
): string[] {
  const graph = buildFilterGraph(options);
  const args = ['-hide_banner', '-y', '-i', inputName];

  if (graph.kind === 'filter_complex') {
    args.push('-filter_complex', graph.value, '-map', graph.outLabel as string);
  } else {
    args.push('-af', graph.value, '-map', '0:a:0');
  }

  args.push(...encoderArgs(options));
  args.push('-ar', String(options.sampleRate));
  args.push('-ac', String(LAYOUTS[options.layout].channels));

  if (options.previewSeconds > 0) args.push('-t', String(options.previewSeconds));

  args.push(outputName);

  return args;
}

/**
 * Options that avoid the multi-branch filter graph, used as a retry when a
 * build of FFmpeg lacks the `join`/`asplit` filters.
 */
export function simplifyOptions(options: ProcessingOptions): ProcessingOptions {
  return options.preset === 'cinematic' ? { ...options, preset: 'matrix' } : options;
}

const CLOCK_PATTERN = /(\d+):(\d{2}):(\d{2}(?:\.\d+)?)/;
const TIME_PATTERN = new RegExp(`time=\\s*${CLOCK_PATTERN.source}`);
const DURATION_PATTERN = new RegExp(`Duration:\\s*${CLOCK_PATTERN.source}`);

function parseClock(hours: string, minutes: string, seconds: string): number | null {
  const value = Number(hours) * 3600 + Number(minutes) * 60 + Number(seconds);
  return Number.isFinite(value) ? value : null;
}

/** Reads the `time=HH:MM:SS.ms` marker FFmpeg prints on its progress lines. */
export function parseTimeFromLog(line: string): number | null {
  const match = TIME_PATTERN.exec(line);
  if (!match) return null;
  return parseClock(match[1], match[2], match[3]);
}

/** Reads `Duration: HH:MM:SS.ms` from FFmpeg's input probe / banner. */
export function parseDurationFromLog(line: string): number | null {
  if (/Duration:\s*N\/A/i.test(line)) return null;
  const match = DURATION_PATTERN.exec(line);
  if (!match) return null;
  return parseClock(match[1], match[2], match[3]);
}

const STREAM_PATTERN =
  /Stream #\d+:\d+[^:]*: Audio: ([^,(\s]+)[^,]*, (\d+) Hz, ([^,]+)(?:.*?, (\d+) kb\/s)?/;

/** Reads the source audio properties FFmpeg reports while opening the input. */
export function parseSourceStream(line: string): SourceStreamInfo | null {
  const match = STREAM_PATTERN.exec(line);
  if (!match) return null;

  const [, codec, sampleRate, layout, bitrate] = match;
  return {
    codec,
    sampleRate: Number(sampleRate),
    layout: layout.trim(),
    bitrateKbps: bitrate ? Number(bitrate) : null,
  };
}

const ENCODER_PATTERN = /^\s*[A-Z.]{6}\s+(\S+)\s+/;

/** Extracts encoder names from the table printed by `ffmpeg -encoders`. */
export function parseEncoderList(output: string): string[] {
  const encoders = new Set<string>();
  let inTable = false;

  for (const rawLine of output.split('\n')) {
    const line = rawLine.replace(/\r/g, '');
    if (!inTable) {
      if (line.startsWith(' ------')) inTable = true;
      continue;
    }
    const match = ENCODER_PATTERN.exec(line);
    if (match) encoders.add(match[1]);
  }

  return [...encoders];
}
