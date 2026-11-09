import { CodecId, LayoutId, ProcessingOptions, SourceStreamInfo } from '../types/audio';
import {
  CODECS,
  LAYOUTS,
  layoutHasBackCenter,
  layoutHasLfe,
  layoutHasRears,
  layoutHasSides,
  resolveEncoder,
} from './codecs';
import { buildEqFilterChain } from './eq';
import {
  differenceGains,
  engineBranchStyle,
  engineGraphKind,
  formatStereo,
  frontGains,
  frontPanFilter,
  isIdentityFront,
  ITU_DOWNMIX,
  lfeLowpassChain,
  midGains,
  pickSpatial,
  surroundEchoFilter,
  type EngineBranchStyle,
} from './spatial';

export interface FilterGraph {
  /** `af` is a linear chain, `filter_complex` needs an explicit output label. */
  kind: 'af' | 'filter_complex';
  value: string;
  outLabel?: string;
}

const OUT_LABEL = '[aout]';

function loudnormFilter(options: ProcessingOptions): string | null {
  if (!options.normalize) return null;
  return `loudnorm=I=${options.targetLufs}:TP=-1.5:LRA=11`;
}

function chain(parts: Array<string | null | undefined | false>): string {
  return parts.filter((part): part is string => Boolean(part)).join(',');
}

function delayFilter(ms: number): string {
  const delay = Math.max(0, Math.round(ms));
  return `adelay=${delay}|${delay}:all=1`;
}

function volumeFilter(gain: number): string {
  return `volume=${String(Math.round(gain * 10000) / 10000)}`;
}

function panFronts(
  spatial: ReturnType<typeof pickSpatial>,
  copyFronts: boolean
): { fl: string; fr: string } {
  if (copyFronts || isIdentityFront(spatial)) return { fl: 'c0', fr: 'c1' };
  const { fl, fr } = frontGains(spatial);
  return { fl: formatStereo(fl), fr: formatStereo(fr) };
}

function ituPanMatrix(layout: LayoutId, options: ProcessingOptions): string {
  const spatial = pickSpatial(options);
  const fronts = panFronts(spatial, false);
  const rear = Math.round(ITU_DOWNMIX * spatial.rearLevel * 10000) / 10000;
  const side = Math.round(ITU_DOWNMIX * spatial.sideLevel * 10000) / 10000;

  const channels: string[] = [
    `FL=${fronts.fl}`,
    `FR=${fronts.fr}`,
    `FC=${formatStereo(midGains(spatial.centerLevel * ITU_DOWNMIX))}`,
  ];

  if (layoutHasLfe(layout)) {
    channels.push(`LFE=${formatStereo(midGains(spatial.lfeLevel))}`);
  }
  if (layoutHasRears(layout)) {
    channels.push(`BL=${rear}*c0`, `BR=${rear}*c1`);
  }
  if (layoutHasBackCenter(layout)) {
    // A single back channel carries ambience, so it is the L−R difference.
    // Summing L+R there would just clone the centre behind the listener.
    channels.push(
      `BC=${formatStereo(differenceGains(spatial.rearLevel * ITU_DOWNMIX, false).left)}`
    );
  }
  if (layoutHasSides(layout)) {
    channels.push(`SL=${side}*c0`, `SR=${side}*c1`);
  }

  return `pan=${LAYOUTS[layout].ffmpegLayout}|${channels.join('|')}`;
}

function panMatrix(layout: LayoutId, options: ProcessingOptions): string {
  if (options.preset === 'itu') return ituPanMatrix(layout, options);

  const spatial = pickSpatial(options);
  const silentLfe = options.preset === 'direct';
  const invert = spatial.surroundPhaseInvert && options.preset !== 'direct';
  const rear = differenceGains(spatial.rearLevel, invert);
  const side = differenceGains(spatial.sideLevel, invert);
  const fronts = panFronts(spatial, options.preset === 'direct');

  const channels: string[] = [
    `FL=${fronts.fl}`,
    `FR=${fronts.fr}`,
    `FC=${formatStereo(midGains(spatial.centerLevel))}`,
  ];

  if (layoutHasLfe(layout)) {
    channels.push(silentLfe ? 'LFE=0*c0' : `LFE=${formatStereo(midGains(spatial.lfeLevel))}`);
  }

  if (layoutHasRears(layout)) {
    if (options.preset === 'direct') {
      channels.push('BL=c0', 'BR=c1');
    } else {
      channels.push(`BL=${formatStereo(rear.left)}`, `BR=${formatStereo(rear.right)}`);
    }
  }

  if (layoutHasBackCenter(layout)) {
    channels.push(
      options.preset === 'direct'
        ? 'BC=0.5*c0+0.5*c1'
        : `BC=${formatStereo(rear.left)}`
    );
  }

  if (layoutHasSides(layout)) {
    if (options.preset === 'direct') {
      channels.push('SL=c0', 'SR=c1');
    } else {
      channels.push(`SL=${formatStereo(side.left)}`, `SR=${formatStereo(side.right)}`);
    }
  }

  return `pan=${LAYOUTS[layout].ffmpegLayout}|${channels.join('|')}`;
}

function surroundDecorrelation(invert: boolean): string {
  const pair = differenceGains(1, invert);
  return `pan=stereo|c0=${formatStereo(pair.left)}|c1=${formatStereo(pair.right)}`;
}

function surroundTone(
  spatial: ReturnType<typeof pickSpatial>,
  style: EngineBranchStyle
): string {
  if (style.skipTone) return '';
  const hpf = Math.round(spatial.surroundHpfHz);
  const lpf = Math.round(spatial.surroundLpfHz);
  const userEcho = surroundEchoFilter(spatial);
  return chain([
    hpf > 0 ? `highpass=f=${hpf}` : null,
    lpf > 0 ? `lowpass=f=${lpf}` : null,
    style.surroundPhaser
      ? 'aphaser=in_gain=0.4:out_gain=0.74:delay=3:decay=0.4:speed=0.5:type=t'
      : null,
    userEcho ?? style.hallEcho,
  ]);
}

function centerCompressor(): string {
  return 'acompressor=threshold=0.125:ratio=2:attack=20:release=250:makeup=1.5';
}

function joinSurround(layout: LayoutId): string {
  if (layout === '7.1') {
    return (
      `[front][center][lfe][back][side]join=inputs=5:channel_layout=7.1:` +
      `map=0.0-FL|0.1-FR|1.0-FC|2.0-LFE|3.0-BL|3.1-BR|4.0-SL|4.1-SR${OUT_LABEL}`
    );
  }
  if (layout === '5.1') {
    return (
      `[front][center][lfe][back]join=inputs=4:channel_layout=5.1:` +
      `map=0.0-FL|0.1-FR|1.0-FC|2.0-LFE|3.0-BL|3.1-BR${OUT_LABEL}`
    );
  }
  if (layout === '5.0') {
    return (
      `[front][center][back]join=inputs=3:channel_layout=5.0:` +
      `map=0.0-FL|0.1-FR|1.0-FC|2.0-BL|2.1-BR${OUT_LABEL}`
    );
  }
  return (
    `[front][center][back]join=inputs=3:channel_layout=4.0:` +
    `map=0.0-FL|0.1-FR|1.0-FC|2.0-BC${OUT_LABEL}`
  );
}

function branchedGraph(
  layout: LayoutId,
  options: ProcessingOptions,
  availableFilters?: string[] | null
): string {
  const spatial = pickSpatial(options);
  const style = engineBranchStyle(options.preset) ?? engineBranchStyle('cinematic')!;
  const withLfe = layoutHasLfe(layout);
  const withSides = layoutHasSides(layout);
  const monoBack = layoutHasBackCenter(layout);
  const frontHpf = style.copyFrontsToSurrounds ? 0 : Math.round(spatial.frontHpfHz);
  const centerLevel = spatial.centerLevel * style.centerMul;
  const lfeLevel = spatial.lfeLevel * style.lfeMul;
  const rearLevel = spatial.rearLevel * style.surroundMul;
  const sideLevel = spatial.sideLevel * style.surroundMul;
  const lfeHz =
    style.lfeCapHz == null
      ? spatial.lfeCrossoverHz
      : Math.min(spatial.lfeCrossoverHz, style.lfeCapHz);
  const lfeSlope = style.lfeSlope ?? spatial.lfeSlope;
  const frontSpatial = {
    ...spatial,
    frontWidth: Math.min(1, spatial.frontWidth + style.frontWidthBoost),
    centerExtract: spatial.centerExtract * style.centerExtractMul,
  };

  const head = ['aformat=channel_layouts=stereo'];
  const loudnorm = loudnormFilter(options);
  if (loudnorm) head.push(loudnorm);
  head.push(...buildEqFilterChain(options, availableFilters));

  const front = chain([
    style.copyFrontsToSurrounds ? 'pan=stereo|c0=c0|c1=c1' : frontPanFilter(frontSpatial),
    frontHpf > 0 ? `highpass=f=${frontHpf}` : null,
    style.haasMs > 0 ? `adelay=0|${Math.round(style.haasMs)}` : null,
  ]);

  const surround = style.copyFrontsToSurrounds
    ? ''
    : chain([
        surroundDecorrelation(spatial.surroundPhaseInvert),
        surroundTone(spatial, style),
      ]);

  const center = chain([
    `pan=mono|c0=${formatStereo(midGains(centerLevel))}`,
    style.compressCenter ? centerCompressor() : null,
  ]);

  const lfe = `pan=mono|c0=${formatStereo(midGains(lfeLevel))},${lfeLowpassChain(lfeHz, lfeSlope)}`;
  const rearDelay = style.skipDelay ? 0 : spatial.rearDelayMs;
  const sideDelay = style.skipDelay ? 0 : spatial.sideDelayMs;

  if (style.copyFrontsToSurrounds) {
    const srcSplits = withLfe ? 3 : 2;
    const srcLabels = withLfe ? '[fr][ce][lf]' : '[fr][ce]';
    const frontSplits = withSides ? 3 : 2;
    const backLabel = monoBack ? '[backsrc]' : '[back]';
    const steps = [
      `[0:a]${head.join(',')}[src]`,
      `[src]asplit=${srcSplits}${srcLabels}`,
      `[fr]${front}[frontsrc]`,
      `[frontsrc]asplit=${frontSplits}[front]${backLabel}${withSides ? '[side]' : ''}`,
      `[ce]${center}[center]`,
    ];
    if (withLfe) steps.push(`[lf]${lfe}[lfe]`);
    if (monoBack) {
      steps.push(`[backsrc]pan=mono|c0=0.5*c0+0.5*c1[back]`);
    }
    steps.push(joinSurround(layout));
    return steps.join(';');
  }

  const srcSplits = withLfe ? 4 : 3;
  const srcLabels = withLfe ? '[fr][ce][lf][su]' : '[fr][ce][su]';
  const steps = [
    `[0:a]${head.join(',')}[src]`,
    `[src]asplit=${srcSplits}${srcLabels}`,
    `[fr]${front}[front]`,
    `[ce]${center}[center]`,
  ];
  if (withLfe) steps.push(`[lf]${lfe}[lfe]`);
  steps.push(`[su]${surround}[surround]`);

  if (withSides) {
    steps.push(
      `[surround]asplit=2[surb][surs]`,
      `[surb]${chain([volumeFilter(rearLevel), delayFilter(rearDelay)])}[back]`,
      `[surs]${chain([volumeFilter(sideLevel), delayFilter(sideDelay)])}[side]`
    );
  } else if (monoBack) {
    steps.push(
      `[surround]${chain([
        'pan=mono|c0=0.5*c0+0.5*c1',
        volumeFilter(rearLevel),
        delayFilter(rearDelay),
      ])}[back]`
    );
  } else {
    steps.push(`[surround]${chain([volumeFilter(rearLevel), delayFilter(rearDelay)])}[back]`);
  }

  steps.push(joinSurround(layout));
  return steps.join(';');
}

function passthroughGraph(
  options: ProcessingOptions,
  availableFilters?: string[] | null
): string {
  const parts = [`aformat=channel_layouts=${LAYOUTS[options.layout].ffmpegLayout}`];
  const loudnorm = loudnormFilter(options);
  if (loudnorm) parts.push(loudnorm);
  parts.push(...buildEqFilterChain(options, availableFilters));
  return parts.join(',');
}

export function buildFilterGraph(
  options: ProcessingOptions,
  availableFilters?: string[] | null
): FilterGraph {
  const loudnorm = loudnormFilter(options);

  if (options.layout === 'stereo') {
    const chain = ['aformat=channel_layouts=stereo'];
    if (loudnorm) chain.push(loudnorm);
    chain.push(...buildEqFilterChain(options, availableFilters));
    return { kind: 'af', value: chain.join(',') };
  }

  const kind = engineGraphKind(options.preset);

  if (kind === 'branched') {
    return {
      kind: 'filter_complex',
      value: branchedGraph(options.layout, options, availableFilters),
      outLabel: OUT_LABEL,
    };
  }

  if (kind === 'passthrough') {
    return { kind: 'af', value: passthroughGraph(options, availableFilters) };
  }

  const chain = ['aformat=channel_layouts=stereo'];
  if (loudnorm) chain.push(loudnorm);
  chain.push(...buildEqFilterChain(options, availableFilters));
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

export interface EncodeMaps {
  /**
   * Map an attached picture from the source. Only set this when FFmpeg has
   * already reported a video stream — a missing stream fails the encode.
   */
  copyCover?: boolean;
  /**
   * Filters this core reported. Passing them keeps the house curve out of the
   * graph on a build with no `equalizer` / `firequalizer`, which would
   * otherwise fail the encode. Omitting them assumes everything is present.
   */
  availableFilters?: string[] | null;
}

/** FLAC, ALAC/M4A, AAC and MP3 can carry tags; WAV has no standard cover slot. */
export function codecSupportsTags(codec: CodecId): boolean {
  return codec === 'flac' || codec === 'alac' || codec === 'aac' || codec === 'mp3';
}

/** Cover art is copied with `-c:v copy` into FLAC and M4A. MP3 pics are deferred. */
export function codecSupportsCover(codec: CodecId): boolean {
  return codec === 'flac' || codec === 'alac' || codec === 'aac';
}

export function buildFFmpegArgs(
  inputName: string,
  outputName: string,
  options: ProcessingOptions,
  maps: EncodeMaps = {}
): string[] {
  const graph = buildFilterGraph(options, maps.availableFilters);
  const args = ['-hide_banner', '-y', '-i', inputName];

  if (graph.kind === 'filter_complex') {
    args.push('-filter_complex', graph.value, '-map', graph.outLabel as string);
  } else {
    args.push('-af', graph.value, '-map', '0:a:0');
  }

  const copyCover = Boolean(maps.copyCover) && codecSupportsCover(options.codec);
  if (copyCover) {
    args.push('-map', '0:v:0', '-c:v', 'copy', '-disposition:v:0', 'attached_pic');
  }

  if (codecSupportsTags(options.codec)) {
    args.push('-map_metadata', '0');
    if (options.codec === 'mp3') args.push('-id3v2_version', '3');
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
  return engineGraphKind(options.preset) === 'branched'
    ? { ...options, preset: 'matrix' }
    : options;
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

/** True when FFmpeg listed a video / attached-picture stream on the input. */
export function parseAttachedPic(line: string): boolean {
  return /Stream #\d+:\d+[^:]*: Video:/i.test(line);
}

/** Combines audio stream facts with a cover-art flag from a block of logs. */
export function sourceStreamFromLogs(lines: readonly string[]): SourceStreamInfo | null {
  let stream: SourceStreamInfo | null = null;
  let hasCover = false;

  for (const line of lines) {
    stream ??= parseSourceStream(line);
    if (parseAttachedPic(line)) hasCover = true;
  }

  if (!stream) return null;
  return hasCover ? { ...stream, hasCover: true } : stream;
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

const FILTER_PATTERN = /^\s*[A-Z.|]{2,6}\s+([a-z][a-z0-9_]+)\s+/;

/** Extracts filter names from the table printed by `ffmpeg -filters`. */
export function parseFilterList(output: string): string[] {
  const filters = new Set<string>();
  let inTable = false;

  for (const rawLine of output.split('\n')) {
    const line = rawLine.replace(/\r/g, '');
    if (!inTable) {
      if (line.includes('Filters:') || line.startsWith(' ...')) {
        inTable = line.startsWith(' ...') || line.includes('Filters:');
      }
      if (FILTER_PATTERN.test(line)) inTable = true;
      if (!inTable) continue;
    }
    const match = FILTER_PATTERN.exec(line);
    if (match) filters.add(match[1]);
  }

  return [...filters];
}
