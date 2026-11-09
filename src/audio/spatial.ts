import {
  LayoutId,
  LfeSlope,
  ProcessingOptions,
  SpatialSnapshotId,
  UpmixPresetId,
} from '../types/audio';
import { layoutHasLfe } from './codecs';

export const SPATIAL_KEYS = [
  'lfeCrossoverHz',
  'surroundDelayMs',
  'surroundLevel',
  'centerLevel',
  'lfeLevel',
  'frontWidth',
  'centerExtract',
  'rearLevel',
  'sideLevel',
  'rearDelayMs',
  'sideDelayMs',
  'surroundHpfHz',
  'surroundLpfHz',
  'frontHpfHz',
  'surroundPhaseInvert',
  'surroundEchoMix',
  'surroundEchoMs',
  'surroundEchoDecay',
  'lfeSlope',
] as const;

export type SpatialKey = (typeof SPATIAL_KEYS)[number];

export type SpatialSettings = Pick<ProcessingOptions, SpatialKey>;

export interface SpatialSnapshot {
  id: SpatialSnapshotId;
  label: string;
  description: string;
  settings: SpatialSettings;
}

export const SPATIAL_JSON_KIND = 'audioupscaler.spatial.v1';

/** Formats a coefficient without trailing zeroes so filter strings stay readable. */
export function coef(value: number): string {
  return String(Math.round(value * 10000) / 10000);
}

/**
 * Joins weighted channel terms so inverted gains do not emit `--`.
 * A positive term is emitted first: FFmpeg `pan` rejects `c1=-c0+c1`.
 * `[[0.6, 'c0'], [-0.6, 'c1']]` → `0.6*c0-0.6*c1`.
 */
export function formatSum(terms: Array<readonly [number, string]>): string {
  const usable = terms.filter(([gain]) => Math.abs(gain) >= 0.00005);
  if (usable.length === 0) return '0';

  const pivot = usable.find(([gain]) => gain > 0) ?? usable[0];
  const ordered = [pivot, ...usable.filter((term) => term !== pivot)];
  const parts: string[] = [];

  for (const [gain, name] of ordered) {
    const mag = Math.abs(gain);
    const body = Math.abs(mag - 1) < 0.00005 ? name : `${coef(mag)}*${name}`;
    if (parts.length === 0) {
      // Leading minus is only safe as `-1*c0`, never `-c0`.
      parts.push(gain < 0 ? `-${Math.abs(mag - 1) < 0.00005 ? `1*${name}` : body}` : body);
    } else {
      parts.push(gain < 0 ? `-${body}` : `+${body}`);
    }
  }

  return parts.join('');
}

export interface StereoGains {
  c0: number;
  c1: number;
}

/**
 * Front-pair gains after width and centre-extract.
 * extract=0, width=1 leaves FL=c0 / FR=c1 (phantom centre).
 * extract=1 removes the mid from the fronts so FC is the dedicated centre.
 */
export function frontGains(spatial: Pick<SpatialSettings, 'frontWidth' | 'centerExtract'>): {
  fl: StereoGains;
  fr: StereoGains;
} {
  const extract = Math.min(1, Math.max(0, spatial.centerExtract));
  const width = spatial.frontWidth;
  const mid = (1 - extract) * 0.5;
  const side = width * 0.5;
  return {
    fl: { c0: mid + side, c1: mid - side },
    fr: { c0: mid - side, c1: mid + side },
  };
}

export function midGains(level: number): StereoGains {
  return { c0: level / 2, c1: level / 2 };
}

export function differenceGains(level: number, invert: boolean): { left: StereoGains; right: StereoGains } {
  const gain = invert ? -level : level;
  return {
    left: { c0: gain, c1: -gain },
    right: { c0: -gain, c1: gain },
  };
}

export function formatStereo(gains: StereoGains): string {
  return formatSum([
    [gains.c0, 'c0'],
    [gains.c1, 'c1'],
  ]);
}

export function isIdentityFront(spatial: Pick<SpatialSettings, 'frontWidth' | 'centerExtract'>): boolean {
  const { fl, fr } = frontGains(spatial);
  return (
    Math.abs(fl.c0 - 1) < 0.0001 &&
    Math.abs(fl.c1) < 0.0001 &&
    Math.abs(fr.c0) < 0.0001 &&
    Math.abs(fr.c1 - 1) < 0.0001
  );
}

export function frontPanFilter(spatial: Pick<SpatialSettings, 'frontWidth' | 'centerExtract'>): string {
  if (isIdentityFront(spatial)) return 'pan=stereo|c0=c0|c1=c1';
  const { fl, fr } = frontGains(spatial);
  return `pan=stereo|c0=${formatStereo(fl)}|c1=${formatStereo(fr)}`;
}

export function lfePoles(slope: LfeSlope): number {
  return Math.max(1, Math.round(slope / 6));
}

/** One-pole, default biquad, or a cascaded pair of biquads for 24 dB/oct. */
export function lfeLowpassChain(hz: number, slope: LfeSlope): string {
  const freq = Math.round(hz);
  const poles = Math.min(2, lfePoles(slope));
  const stages = slope >= 24 ? 2 : 1;
  return Array.from({ length: stages }, () => `lowpass=f=${freq}:poles=${poles}`).join(',');
}

export function surroundEchoFilter(spatial: SpatialSettings): string | null {
  const delay = Math.round(spatial.surroundEchoMs);
  const mix = spatial.surroundEchoMix;
  if (delay <= 0 || mix <= 0) return null;
  return `aecho=${coef(mix)}:1:${delay}:${coef(spatial.surroundEchoDecay)}`;
}

export const SPATIAL_LIMITS: Record<
  Exclude<SpatialKey, 'surroundPhaseInvert' | 'lfeSlope'>,
  { min: number; max: number }
> = {
  lfeCrossoverHz: { min: 40, max: 250 },
  surroundDelayMs: { min: 0, max: 60 },
  surroundLevel: { min: 0, max: 1.5 },
  centerLevel: { min: 0, max: 1.5 },
  lfeLevel: { min: 0, max: 1.5 },
  frontWidth: { min: 0, max: 1 },
  centerExtract: { min: 0, max: 1 },
  rearLevel: { min: 0, max: 1.5 },
  sideLevel: { min: 0, max: 1.5 },
  rearDelayMs: { min: 0, max: 80 },
  sideDelayMs: { min: 0, max: 80 },
  surroundHpfHz: { min: 20, max: 400 },
  surroundLpfHz: { min: 0, max: 12000 },
  frontHpfHz: { min: 0, max: 250 },
  surroundEchoMix: { min: 0, max: 1 },
  surroundEchoMs: { min: 0, max: 200 },
  surroundEchoDecay: { min: 0, max: 0.9 },
};

function clampNumber(value: number, min: number, max: number, fallback: number): number {
  if (!Number.isFinite(value)) return fallback;
  return Math.min(max, Math.max(min, value));
}

export const BASE_SPATIAL: SpatialSettings = {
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
};

function spatial(patch: Partial<SpatialSettings>): SpatialSettings {
  const settings = { ...BASE_SPATIAL, ...patch };
  settings.surroundLevel = coefNumber((settings.rearLevel + settings.sideLevel) / 2);
  settings.surroundDelayMs = settings.rearDelayMs;
  return settings;
}

function coefNumber(value: number): number {
  return Math.round(value * 10000) / 10000;
}

export const SPATIAL_SNAPSHOTS: Record<SpatialSnapshotId, SpatialSnapshot> = {
  film: {
    id: 'film',
    label: 'Film',
    description: 'Balanced cinematic defaults: modest LFE, 18 ms rear / 9 ms side delay.',
    settings: spatial({}),
  },
  music: {
    id: 'music',
    label: 'Music',
    description: 'Wider sides, longer delay, a lighter LFE so the mix stays musical.',
    settings: spatial({
      centerLevel: 0.55,
      lfeLevel: 0.5,
      lfeCrossoverHz: 90,
      rearLevel: 0.7,
      sideLevel: 0.8,
      rearDelayMs: 22,
      sideDelayMs: 14,
      surroundHpfHz: 140,
    }),
  },
  night: {
    id: 'night',
    label: 'Night',
    description: 'Ducked surrounds and LFE, a touch of echo so late listening stays quiet.',
    settings: spatial({
      centerLevel: 0.85,
      lfeLevel: 0.35,
      rearLevel: 0.32,
      sideLevel: 0.28,
      rearDelayMs: 16,
      sideDelayMs: 8,
      surroundEchoMs: 40,
      surroundEchoDecay: 0.25,
      surroundEchoMix: 0.35,
    }),
  },
  dialogue: {
    id: 'dialogue',
    label: 'Dialogue',
    description: 'Centre-forward with extracted mid and conservative surrounds.',
    settings: spatial({
      centerLevel: 1,
      centerExtract: 0.4,
      frontWidth: 0.85,
      lfeLevel: 0.3,
      rearLevel: 0.22,
      sideLevel: 0.2,
      rearDelayMs: 12,
      sideDelayMs: 6,
      frontHpfHz: 80,
    }),
  },
  club: {
    id: 'club',
    label: 'Club',
    description: 'Heavier LFE, hotter surrounds, shorter delays.',
    settings: spatial({
      centerLevel: 0.6,
      lfeLevel: 1.1,
      lfeCrossoverHz: 90,
      lfeSlope: 24,
      rearLevel: 0.85,
      sideLevel: 0.9,
      rearDelayMs: 12,
      sideDelayMs: 6,
      surroundHpfHz: 80,
    }),
  },
};

export const SPATIAL_SNAPSHOT_ORDER: SpatialSnapshotId[] = [
  'film',
  'music',
  'night',
  'dialogue',
  'club',
];

/** Knobs the linear `pan` matrix can honour. Delay / crossovers / echo need a branched graph. */
export const MATRIX_SPATIAL_KEYS: SpatialKey[] = [
  'centerLevel',
  'surroundLevel',
  'rearLevel',
  'sideLevel',
  'lfeLevel',
  'frontWidth',
  'centerExtract',
  'surroundPhaseInvert',
];

/** In-phase downmix-safe pan. Polarity invert would comb on a later stereo fold. */
export const ITU_SPATIAL_KEYS: SpatialKey[] = [
  'centerLevel',
  'surroundLevel',
  'rearLevel',
  'sideLevel',
  'lfeLevel',
  'frontWidth',
  'centerExtract',
];

export const DIRECT_SPATIAL_KEYS: SpatialKey[] = ['centerLevel'];

export const BASS_DIRECT_SPATIAL_KEYS: SpatialKey[] = [
  'centerLevel',
  'lfeLevel',
  'lfeCrossoverHz',
  'lfeSlope',
];

export const CINEMATIC_SPATIAL_KEYS: SpatialKey[] = [...SPATIAL_KEYS];

export const PASSTHROUGH_SPATIAL_KEYS: SpatialKey[] = [];

const ENGINE_SPATIAL_KEYS: Record<UpmixPresetId, readonly SpatialKey[]> = {
  direct: DIRECT_SPATIAL_KEYS,
  matrix: MATRIX_SPATIAL_KEYS,
  cinematic: CINEMATIC_SPATIAL_KEYS,
  dialogue: CINEMATIC_SPATIAL_KEYS,
  music: CINEMATIC_SPATIAL_KEYS,
  ambient: CINEMATIC_SPATIAL_KEYS,
  bassDirect: BASS_DIRECT_SPATIAL_KEYS,
  itu: ITU_SPATIAL_KEYS,
  passthrough: PASSTHROUGH_SPATIAL_KEYS,
  custom: CINEMATIC_SPATIAL_KEYS,
};

export function engineSpatialKeys(preset: UpmixPresetId): readonly SpatialKey[] {
  return ENGINE_SPATIAL_KEYS[preset];
}

export function spatialControlEnabled(
  key: SpatialKey,
  preset: UpmixPresetId,
  layout: LayoutId
): boolean {
  if (layout === 'stereo') return false;
  if ((key === 'sideLevel' || key === 'sideDelayMs') && layout !== '7.1') return false;
  if ((key === 'lfeLevel' || key === 'lfeCrossoverHz' || key === 'lfeSlope') && !layoutHasLfe(layout)) {
    return false;
  }
  return engineSpatialKeys(preset).includes(key);
}

const ENGINE_HINTS: Record<UpmixPresetId, string> = {
  direct:
    'Direct copy only uses the centre level. Surrounds are duplicates of the fronts; LFE stays silent. Use Bass-managed Direct when you want a crossover-fed LFE.',
  matrix:
    'Matrix honours width, extract, levels and polarity in the pan chain. Delay, crossovers and echo need a branched engine.',
  cinematic:
    'Cinematic applies delay, crossovers, front high-pass, LFE slope and surround echo on top of the shared mix desk.',
  dialogue:
    'Dialogue / Night boosts the centre, ducks the surrounds, caps the LFE low-pass and compresses FC. Mix-desk knobs still apply.',
  music:
    'Music / Concert weakens the centre, keeps the fronts wide, adds hall echo on the surrounds and keeps LFE quiet.',
  ambient:
    'Decorrelated ambient adds a 10 ms Haas delay on the fronts plus mild phasing and echo on the surrounds.',
  bassDirect:
    'Bass-managed Direct copies the fronts into the surrounds like Direct, but the LFE is the mid signal through the crossover.',
  itu: 'Downmix-safe uses in-phase surrounds so a later stereo fold does not comb. Delay, echo and polarity stay off.',
  passthrough:
    'Passthrough remix skips the stereo fold and lets FFmpeg remap the source layout to the target. Mix-desk knobs do not apply.',
  custom:
    'Custom is the cinematic graph with every spatial control unlocked — the mix is yours.',
};

export function engineHint(preset: UpmixPresetId): string {
  return ENGINE_HINTS[preset];
}

/** How a branched (`filter_complex`) engine colours the shared mix desk. */
export interface EngineBranchStyle {
  centerMul: number;
  surroundMul: number;
  lfeMul: number;
  /** Caps the LFE corner; `null` uses the desk value. */
  lfeCapHz: number | null;
  /** Overrides LFE slope; `null` uses the desk value. */
  lfeSlope: LfeSlope | null;
  compressCenter: boolean;
  /** Haas delay in ms applied to FR only. 0 disables. */
  haasMs: number;
  surroundPhaser: boolean;
  /** Forced surround `aecho` when the desk echo is off. */
  hallEcho: string | null;
  copyFrontsToSurrounds: boolean;
  skipDelay: boolean;
  skipTone: boolean;
  frontWidthBoost: number;
  centerExtractMul: number;
}

const CINEMATIC_STYLE: EngineBranchStyle = {
  centerMul: 1,
  surroundMul: 1,
  lfeMul: 1,
  lfeCapHz: null,
  lfeSlope: null,
  compressCenter: false,
  haasMs: 0,
  surroundPhaser: false,
  hallEcho: null,
  copyFrontsToSurrounds: false,
  skipDelay: false,
  skipTone: false,
  frontWidthBoost: 0,
  centerExtractMul: 1,
};

const BRANCH_STYLES: Partial<Record<UpmixPresetId, EngineBranchStyle>> = {
  cinematic: CINEMATIC_STYLE,
  custom: CINEMATIC_STYLE,
  dialogue: {
    ...CINEMATIC_STYLE,
    centerMul: 1.25,
    surroundMul: 0.45,
    lfeCapHz: 80,
    lfeSlope: 24,
    compressCenter: true,
  },
  music: {
    ...CINEMATIC_STYLE,
    centerMul: 0.65,
    surroundMul: 1.1,
    lfeMul: 0.15,
    hallEcho: 'aecho=0.8:0.7:70:0.35',
    frontWidthBoost: 0.15,
    centerExtractMul: 0.4,
  },
  ambient: {
    ...CINEMATIC_STYLE,
    haasMs: 10,
    surroundPhaser: true,
    hallEcho: 'aecho=0.8:0.45:35:0.3',
  },
  bassDirect: {
    ...CINEMATIC_STYLE,
    copyFrontsToSurrounds: true,
    skipDelay: true,
    skipTone: true,
  },
};

export function engineBranchStyle(preset: UpmixPresetId): EngineBranchStyle | null {
  return BRANCH_STYLES[preset] ?? null;
}

export type EngineGraphKind = 'pan' | 'passthrough' | 'branched';

export function engineGraphKind(preset: UpmixPresetId): EngineGraphKind {
  if (preset === 'passthrough') return 'passthrough';
  if (preset === 'direct' || preset === 'matrix' || preset === 'itu') return 'pan';
  return 'branched';
}

/** √2/2 — in-phase downmix coefficient so a later stereo fold does not comb. */
export const ITU_DOWNMIX = Math.SQRT1_2;

export function pickSpatial(options: ProcessingOptions): SpatialSettings {
  const picked = { ...BASE_SPATIAL };
  for (const key of SPATIAL_KEYS) {
    const value = options[key];
    if (value !== undefined) (picked as Record<string, unknown>)[key] = value;
  }
  return picked;
}

export function clampSpatialPatch(input: Partial<SpatialSettings>): Partial<SpatialSettings> {
  const patch: Partial<SpatialSettings> = {};

  for (const key of SPATIAL_KEYS) {
    const value = input[key];
    if (value === undefined) continue;
    if (key === 'surroundPhaseInvert') {
      if (typeof value === 'boolean') patch.surroundPhaseInvert = value;
      continue;
    }
    if (key === 'lfeSlope') {
      if (value === 6 || value === 12 || value === 24) patch.lfeSlope = value;
      continue;
    }
    if (typeof value !== 'number') continue;
    const limits = SPATIAL_LIMITS[key];
    patch[key] = clampNumber(value, limits.min, limits.max, BASE_SPATIAL[key] as number) as never;
  }

  return patch;
}

export function snapshotPatch(id: SpatialSnapshotId): Partial<ProcessingOptions> {
  return { ...SPATIAL_SNAPSHOTS[id].settings, spatialSnapshotId: id };
}

export function engineSpatialResetPatch(preset: UpmixPresetId): Partial<ProcessingOptions> {
  const patch: Partial<ProcessingOptions> = { spatialSnapshotId: null };
  for (const key of engineSpatialKeys(preset)) {
    (patch as Record<string, unknown>)[key] = BASE_SPATIAL[key];
  }
  return patch;
}

export function allSpatialResetPatch(): Partial<ProcessingOptions> {
  return { ...BASE_SPATIAL, spatialSnapshotId: 'film' };
}

export function matchingSnapshotId(options: ProcessingOptions): SpatialSnapshotId | null {
  const current = pickSpatial(options);
  for (const id of SPATIAL_SNAPSHOT_ORDER) {
    const snapshot = SPATIAL_SNAPSHOTS[id].settings;
    const same = SPATIAL_KEYS.every((key) => current[key] === snapshot[key]);
    if (same) return id;
  }
  return null;
}

export function exportSpatialJson(options: ProcessingOptions, name?: string): string {
  return `${JSON.stringify(
    {
      kind: SPATIAL_JSON_KIND,
      name: name ?? options.spatialSnapshotId ?? 'custom',
      spatial: pickSpatial(options),
    },
    null,
    2
  )}\n`;
}

export function parseSpatialJson(raw: string): Partial<ProcessingOptions> {
  const parsed = JSON.parse(raw) as {
    kind?: unknown;
    spatial?: Partial<SpatialSettings>;
  };

  if (
    parsed.kind !== SPATIAL_JSON_KIND ||
    !parsed.spatial ||
    typeof parsed.spatial !== 'object' ||
    Array.isArray(parsed.spatial) ||
    Object.keys(parsed.spatial).length === 0
  ) {
    throw new Error('Not an AudioUpScaler spatial snapshot file.');
  }

  const spatial = clampSpatialPatch(parsed.spatial);
  const rawSpatial = parsed.spatial;

  if (typeof rawSpatial.rearLevel !== 'number' && typeof rawSpatial.surroundLevel === 'number') {
    spatial.rearLevel = spatial.surroundLevel;
    spatial.sideLevel = spatial.surroundLevel;
  }
  if (typeof rawSpatial.sideLevel !== 'number' && typeof rawSpatial.surroundLevel === 'number') {
    spatial.sideLevel = spatial.surroundLevel;
  }
  if (typeof rawSpatial.rearDelayMs !== 'number' && typeof rawSpatial.surroundDelayMs === 'number') {
    spatial.rearDelayMs = spatial.surroundDelayMs;
  }
  if (typeof rawSpatial.sideDelayMs !== 'number' && typeof rawSpatial.surroundDelayMs === 'number') {
    spatial.sideDelayMs = clampNumber(
      (spatial.surroundDelayMs ?? BASE_SPATIAL.surroundDelayMs) / 2,
      0,
      80,
      BASE_SPATIAL.sideDelayMs
    );
  }

  return {
    ...spatial,
    spatialSnapshotId: matchingSnapshotId({ ...BASE_SPATIAL, ...spatial } as ProcessingOptions),
  };
}
