import { EqCurvePoint, ProcessingOptions } from '../types/audio';

export const EQ_FILTER = 'equalizer';
export const FIREQ_FILTER = 'firequalizer';

export const EQ_GAIN_MIN = -18;
export const EQ_GAIN_MAX = 18;
export const EQ_Q_MIN = 0.1;
export const EQ_Q_MAX = 10;
export const EQ_HZ_MIN = 20;
export const EQ_HZ_MAX = 20_000;
export const EQ_CURVE_MAX_POINTS = 32;

const DEFAULT_LOW_HZ = 80;
const DEFAULT_MID_HZ = 1000;
const DEFAULT_HIGH_HZ = 8000;
const DEFAULT_LOW_Q = 0.7;
const DEFAULT_MID_Q = 1;
const DEFAULT_HIGH_Q = 0.7;

export function hasEqualizerFilter(filters?: string[] | null): boolean {
  return Boolean(filters?.includes(EQ_FILTER));
}

export function hasFirequalizerFilter(filters?: string[] | null): boolean {
  return Boolean(filters?.includes(FIREQ_FILTER));
}

export function eqIsAvailable(filters?: string[] | null): boolean {
  if (filters == null) return true;
  return hasEqualizerFilter(filters);
}

function clampNumber(value: number, min: number, max: number, fallback: number): number {
  if (!Number.isFinite(value)) return fallback;
  return Math.min(max, Math.max(min, value));
}

function roundEq(value: number, digits = 2): number {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

export function clampEqBand(
  hz: number,
  gainDb: number,
  q: number,
  defaults: { hz: number; q: number }
): { hz: number; gainDb: number; q: number } {
  return {
    hz: clampNumber(hz, EQ_HZ_MIN, EQ_HZ_MAX, defaults.hz),
    gainDb: clampNumber(gainDb, EQ_GAIN_MIN, EQ_GAIN_MAX, 0),
    q: clampNumber(q, EQ_Q_MIN, EQ_Q_MAX, defaults.q),
  };
}

export function normaliseEqCurve(value: unknown): EqCurvePoint[] | null {
  if (!Array.isArray(value)) return null;
  const points: EqCurvePoint[] = [];
  for (const entry of value) {
    if (!entry || typeof entry !== 'object') continue;
    const row = entry as { hz?: unknown; freq?: unknown; gainDb?: unknown; gain?: unknown };
    const hz = typeof row.hz === 'number' ? row.hz : typeof row.freq === 'number' ? row.freq : NaN;
    const gainDb =
      typeof row.gainDb === 'number' ? row.gainDb : typeof row.gain === 'number' ? row.gain : NaN;
    if (!Number.isFinite(hz) || !Number.isFinite(gainDb)) continue;
    if (hz < EQ_HZ_MIN || hz > EQ_HZ_MAX) continue;
    points.push({
      hz: roundEq(hz, 3),
      gainDb: roundEq(clampNumber(gainDb, EQ_GAIN_MIN, EQ_GAIN_MAX, 0)),
    });
  }
  if (points.length === 0) return null;
  points.sort((a, b) => a.hz - b.hz);
  return downsampleCurve(points, EQ_CURVE_MAX_POINTS);
}

function downsampleCurve(points: EqCurvePoint[], max: number): EqCurvePoint[] {
  if (points.length <= max) return points;
  const picked: EqCurvePoint[] = [];
  const last = points.length - 1;
  for (let index = 0; index < max; index += 1) {
    const source = Math.round((index * last) / (max - 1));
    const point = points[source];
    if (point && picked[picked.length - 1]?.hz !== point.hz) picked.push(point);
  }
  return picked;
}

/**
 * Parses a simple `freq gain` table or a REW-style export
 * (`Freq(Hz) SPL(dB) [Phase]`). Comment lines (`*`, `#`, `;`) are ignored.
 */
export function parseHouseCurve(text: string): EqCurvePoint[] {
  const points: EqCurvePoint[] = [];

  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || /^[*#;/%]/.test(line)) continue;
    if (/^freq/i.test(line) || /^spl/i.test(line)) continue;

    const cells = line.split(/[,;\t ]+/).filter(Boolean);
    if (cells.length < 2) continue;
    const hz = Number(cells[0]);
    const gainDb = Number(cells[1]);
    if (!Number.isFinite(hz) || !Number.isFinite(gainDb)) continue;
    if (hz < EQ_HZ_MIN || hz > EQ_HZ_MAX) continue;
    points.push({
      hz: roundEq(hz, 3),
      gainDb: roundEq(clampNumber(gainDb, EQ_GAIN_MIN, EQ_GAIN_MAX, 0)),
    });
  }

  const normalised = normaliseEqCurve(points);
  if (!normalised) {
    throw new Error('No frequency / gain pairs found. Use lines like “80 3” or a REW Freq/SPL table.');
  }
  return normalised;
}

function equalizerFilter(hz: number, q: number, gainDb: number): string {
  return `equalizer=f=${roundEq(hz, 3)}:t=q:w=${roundEq(q, 3)}:g=${roundEq(gainDb)}`;
}

function firequalizerFilter(points: EqCurvePoint[]): string {
  const entries = points.map((point) => `entry(${roundEq(point.hz, 3)},${roundEq(point.gainDb)})`);
  return `firequalizer=gain_entry='${entries.join(';')}'`;
}

export function buildEqFilterChain(
  options: ProcessingOptions,
  availableFilters?: string[] | null
): string[] {
  if (!options.eqEnabled) return [];
  if (availableFilters && !hasEqualizerFilter(availableFilters) && !hasFirequalizerFilter(availableFilters)) {
    return [];
  }

  const filters: string[] = [];
  const low = clampEqBand(options.eqLowHz, options.eqLowDb, options.eqLowQ, {
    hz: DEFAULT_LOW_HZ,
    q: DEFAULT_LOW_Q,
  });
  const mid = clampEqBand(options.eqMidHz, options.eqMidDb, options.eqMidQ, {
    hz: DEFAULT_MID_HZ,
    q: DEFAULT_MID_Q,
  });
  const high = clampEqBand(options.eqHighHz, options.eqHighDb, options.eqHighQ, {
    hz: DEFAULT_HIGH_HZ,
    q: DEFAULT_HIGH_Q,
  });

  const canEqualizer = !availableFilters || hasEqualizerFilter(availableFilters);
  if (canEqualizer) {
    if (low.gainDb !== 0) filters.push(equalizerFilter(low.hz, low.q, low.gainDb));
    if (mid.gainDb !== 0) filters.push(equalizerFilter(mid.hz, mid.q, mid.gainDb));
    if (high.gainDb !== 0) filters.push(equalizerFilter(high.hz, high.q, high.gainDb));
  }

  const curve = normaliseEqCurve(options.eqCurve);
  if (curve && curve.length > 0) {
    if (!availableFilters || hasFirequalizerFilter(availableFilters)) {
      filters.push(firequalizerFilter(curve));
    } else if (canEqualizer) {
      for (const point of downsampleCurve(curve, 12)) {
        if (point.gainDb !== 0) filters.push(equalizerFilter(point.hz, 1, point.gainDb));
      }
    }
  }

  return filters;
}

export function clampEqPatch(input: Partial<ProcessingOptions>): Partial<ProcessingOptions> {
  const patch: Partial<ProcessingOptions> = {};
  if (typeof input.eqEnabled === 'boolean') patch.eqEnabled = input.eqEnabled;

  if (typeof input.eqLowHz === 'number' || typeof input.eqLowDb === 'number' || typeof input.eqLowQ === 'number') {
    const band = clampEqBand(
      typeof input.eqLowHz === 'number' ? input.eqLowHz : DEFAULT_LOW_HZ,
      typeof input.eqLowDb === 'number' ? input.eqLowDb : 0,
      typeof input.eqLowQ === 'number' ? input.eqLowQ : DEFAULT_LOW_Q,
      { hz: DEFAULT_LOW_HZ, q: DEFAULT_LOW_Q }
    );
    if (typeof input.eqLowHz === 'number') patch.eqLowHz = band.hz;
    if (typeof input.eqLowDb === 'number') patch.eqLowDb = band.gainDb;
    if (typeof input.eqLowQ === 'number') patch.eqLowQ = band.q;
  }

  if (typeof input.eqMidHz === 'number' || typeof input.eqMidDb === 'number' || typeof input.eqMidQ === 'number') {
    const band = clampEqBand(
      typeof input.eqMidHz === 'number' ? input.eqMidHz : DEFAULT_MID_HZ,
      typeof input.eqMidDb === 'number' ? input.eqMidDb : 0,
      typeof input.eqMidQ === 'number' ? input.eqMidQ : DEFAULT_MID_Q,
      { hz: DEFAULT_MID_HZ, q: DEFAULT_MID_Q }
    );
    if (typeof input.eqMidHz === 'number') patch.eqMidHz = band.hz;
    if (typeof input.eqMidDb === 'number') patch.eqMidDb = band.gainDb;
    if (typeof input.eqMidQ === 'number') patch.eqMidQ = band.q;
  }

  if (typeof input.eqHighHz === 'number' || typeof input.eqHighDb === 'number' || typeof input.eqHighQ === 'number') {
    const band = clampEqBand(
      typeof input.eqHighHz === 'number' ? input.eqHighHz : DEFAULT_HIGH_HZ,
      typeof input.eqHighDb === 'number' ? input.eqHighDb : 0,
      typeof input.eqHighQ === 'number' ? input.eqHighQ : DEFAULT_HIGH_Q,
      { hz: DEFAULT_HIGH_HZ, q: DEFAULT_HIGH_Q }
    );
    if (typeof input.eqHighHz === 'number') patch.eqHighHz = band.hz;
    if (typeof input.eqHighDb === 'number') patch.eqHighDb = band.gainDb;
    if (typeof input.eqHighQ === 'number') patch.eqHighQ = band.q;
  }

  if ('eqCurve' in input) {
    patch.eqCurve = normaliseEqCurve(input.eqCurve);
  }

  return patch;
}
