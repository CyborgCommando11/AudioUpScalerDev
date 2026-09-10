import { LayoutId, ProcessingOptions, SourceStreamInfo } from '../types/audio';
import { CODECS, LAYOUTS, resolveEncoder } from './codecs';
import { lfePoles } from './spatial';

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

function frontPan(options: ProcessingOptions): string {
  const width = options.frontWidth;
  const extract = options.centerExtract;
  const self = width + (1 - width) / 2 - extract / 4;
  const cross = (1 - width) / 2 - extract / 4;

  if (Math.abs(self - 1) < 0.0001 && Math.abs(cross) < 0.0001) {
    return 'pan=stereo|c0=c0|c1=c1';
  }

  return `pan=stereo|c0=${coef(self)}*c0+${coef(cross)}*c1|c1=${coef(cross)}*c0+${coef(self)}*c1`;
}

function chain(parts: Array<string | null | undefined | false>): string {
  return parts.filter((part): part is string => Boolean(part)).join(',');
}

function lfeFilter(options: ProcessingOptions): string {
  const freq = Math.round(options.lfeCrossoverHz);
  const poles = Math.min(2, lfePoles(options.lfeSlope));
  const stages = options.lfeSlope >= 24 ? 2 : 1;
  return Array.from({ length: stages }, () => `lowpass=f=${freq}:poles=${poles}`).join(',');
}

function surroundDecorrelation(options: ProcessingOptions): string {
  const sign = options.surroundPhaseInvert ? -1 : 1;
  return `pan=stereo|c0=${coef(sign)}*c0+${coef(-sign)}*c1|c1=${coef(-sign)}*c0+${coef(sign)}*c1`;
}

function surroundTone(options: ProcessingOptions): string {
  const hpf = Math.round(options.surroundHpfHz);
  const lpf = Math.round(options.surroundLpfHz);
  const echo = Math.round(options.surroundEchoMs);
  return chain([
    hpf > 0 ? `highpass=f=${hpf}` : null,
    lpf > 0 ? `lowpass=f=${lpf}` : null,
    echo > 0
      ? `aecho=0.8:0.88:${echo}:${coef(options.surroundEchoDecay)}`
      : null,
  ]);
}

function panMatrix(layout: LayoutId, options: ProcessingOptions): string {
  const center = coef(options.centerLevel / 2);
  const lfe = coef(options.lfeLevel / 2);
  const silentLfe = options.preset === 'direct';
  const width = options.frontWidth;
  const self = coef(width + (1 - width) / 2);
  const cross = coef((1 - width) / 2);
  const sign = options.surroundPhaseInvert && options.preset !== 'direct' ? -1 : 1;
  const signed = coef(sign * options.surroundLevel);
  const side = coef(sign * options.sideLevel);

  const channels: string[] = [
    width >= 0.999 ? 'FL=c0' : `FL=${self}*c0+${cross}*c1`,
    width >= 0.999 ? 'FR=c1' : `FR=${cross}*c0+${self}*c1`,
    `FC=${center}*c0+${center}*c1`,
    silentLfe ? 'LFE=0*c0' : `LFE=${lfe}*c0+${lfe}*c1`,
  ];

  const [backLeft, backRight] =
    options.preset === 'direct'
      ? ['BL=c0', 'BR=c1']
      : [
          `BL=${signed}*c0-${signed}*c1`,
          `BR=${signed}*c1-${signed}*c0`,
        ];

  channels.push(backLeft, backRight);

  if (layout === '7.1') {
    channels.push(
      options.preset === 'direct'
        ? 'SL=c0'
        : `SL=${side}*c0-${side}*c1`,
      options.preset === 'direct'
        ? 'SR=c1'
        : `SR=${side}*c1-${side}*c0`
    );
  }

  return `pan=${LAYOUTS[layout].ffmpegLayout}|${channels.join('|')}`;
}

function cinematicGraph(layout: LayoutId, options: ProcessingOptions): string {
  const center = coef(options.centerLevel / 2);
  const lfeGain = coef(options.lfeLevel / 2);
  const backDelay = Math.max(0, Math.round(options.rearDelayMs));
  const sideDelay = Math.max(0, Math.round(options.sideDelayMs));
  const isFullSurround = layout === '7.1';
  const frontHpf = Math.round(options.frontHpfHz);

  const head = ['aformat=channel_layouts=stereo'];
  const loudnorm = loudnormFilter(options);
  if (loudnorm) head.push(loudnorm);

  const front = chain([frontPan(options), frontHpf > 0 ? `highpass=f=${frontHpf}` : null]);
  const surround = chain([surroundDecorrelation(options), surroundTone(options)]);

  const steps = [
    `[0:a]${head.join(',')}[src]`,
    `[src]asplit=4[fr][ce][lf][su]`,
    `[fr]${front}[front]`,
    `[ce]pan=mono|c0=${center}*c0+${center}*c1[center]`,
    `[lf]pan=mono|c0=${lfeGain}*c0+${lfeGain}*c1,${lfeFilter(options)}[lfe]`,
    `[su]${surround}[surround]`,
  ];

  if (isFullSurround) {
    steps.push(
      `[surround]asplit=2[surb][surs]`,
      `[surb]${chain([`volume=${coef(options.rearLevel)}`, `adelay=${backDelay}|${backDelay}:all=1`])}[back]`,
      `[surs]${chain([`volume=${coef(options.sideLevel)}`, `adelay=${sideDelay}|${sideDelay}:all=1`])}[side]`,
      `[front][center][lfe][back][side]join=inputs=5:channel_layout=7.1:` +
        `map=0.0-FL|0.1-FR|1.0-FC|2.0-LFE|3.0-BL|3.1-BR|4.0-SL|4.1-SR${OUT_LABEL}`
    );
  } else {
    steps.push(
      `[surround]${chain([`volume=${coef(options.rearLevel)}`, `adelay=${backDelay}|${backDelay}:all=1`])}[back]`,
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
