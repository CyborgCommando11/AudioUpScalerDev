import { ProcessingOptions } from '../types/audio';
import {
  CODECS,
  DEFAULT_OPTIONS,
  LAYOUTS,
  PREVIEW_LENGTHS,
  SAMPLE_RATES,
} from '../audio/codecs';

export const SETTINGS_KEY = 'audio-upscaler.settings.v1';

function clamp(value: number, min: number, max: number, fallback: number): number {
  if (!Number.isFinite(value)) return fallback;
  return Math.min(max, Math.max(min, value));
}

/**
 * Merges persisted settings over the defaults, discarding anything that is not
 * a value this build still supports.
 */
export function normaliseSettings(raw: unknown): ProcessingOptions {
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_OPTIONS };

  const input = raw as Partial<ProcessingOptions>;
  const merged: ProcessingOptions = { ...DEFAULT_OPTIONS };

  if (input.codec && input.codec in CODECS) merged.codec = input.codec;
  if (input.layout && input.layout in LAYOUTS) merged.layout = input.layout;
  if (input.preset && ['direct', 'matrix', 'cinematic'].includes(input.preset)) {
    merged.preset = input.preset;
  }
  if (typeof input.sampleRate === 'number' && SAMPLE_RATES.includes(input.sampleRate as never)) {
    merged.sampleRate = input.sampleRate;
  }
  if (input.bitDepth === 16 || input.bitDepth === 24 || input.bitDepth === 32) {
    merged.bitDepth = input.bitDepth;
  }
  if (
    typeof input.previewSeconds === 'number' &&
    PREVIEW_LENGTHS.includes(input.previewSeconds as never)
  ) {
    merged.previewSeconds = input.previewSeconds;
  }
  if (typeof input.bitrateKbps === 'number') {
    merged.bitrateKbps = clamp(input.bitrateKbps, 64, 1024, DEFAULT_OPTIONS.bitrateKbps);
  }
  if (typeof input.lfeCrossoverHz === 'number') {
    merged.lfeCrossoverHz = clamp(input.lfeCrossoverHz, 40, 250, DEFAULT_OPTIONS.lfeCrossoverHz);
  }
  if (typeof input.surroundDelayMs === 'number') {
    merged.surroundDelayMs = clamp(input.surroundDelayMs, 0, 60, DEFAULT_OPTIONS.surroundDelayMs);
  }
  if (typeof input.surroundLevel === 'number') {
    merged.surroundLevel = clamp(input.surroundLevel, 0, 1.5, DEFAULT_OPTIONS.surroundLevel);
  }
  if (typeof input.centerLevel === 'number') {
    merged.centerLevel = clamp(input.centerLevel, 0, 1.5, DEFAULT_OPTIONS.centerLevel);
  }
  if (typeof input.lfeLevel === 'number') {
    merged.lfeLevel = clamp(input.lfeLevel, 0, 1.5, DEFAULT_OPTIONS.lfeLevel);
  }
  if (typeof input.frontWidth === 'number') {
    merged.frontWidth = clamp(input.frontWidth, 0, 1, DEFAULT_OPTIONS.frontWidth);
  }
  if (typeof input.centerExtract === 'number') {
    merged.centerExtract = clamp(input.centerExtract, 0, 1, DEFAULT_OPTIONS.centerExtract);
  }
  if (typeof input.rearLevel === 'number') {
    merged.rearLevel = clamp(input.rearLevel, 0, 1.5, DEFAULT_OPTIONS.rearLevel);
  }
  if (typeof input.sideLevel === 'number') {
    merged.sideLevel = clamp(input.sideLevel, 0, 1.5, DEFAULT_OPTIONS.sideLevel);
  }
  if (typeof input.rearDelayMs === 'number') {
    merged.rearDelayMs = clamp(input.rearDelayMs, 0, 80, DEFAULT_OPTIONS.rearDelayMs);
  }
  if (typeof input.sideDelayMs === 'number') {
    merged.sideDelayMs = clamp(input.sideDelayMs, 0, 80, DEFAULT_OPTIONS.sideDelayMs);
  }
  if (typeof input.surroundHpfHz === 'number') {
    merged.surroundHpfHz = clamp(input.surroundHpfHz, 20, 400, DEFAULT_OPTIONS.surroundHpfHz);
  }
  if (typeof input.surroundLpfHz === 'number') {
    merged.surroundLpfHz = clamp(input.surroundLpfHz, 0, 12000, DEFAULT_OPTIONS.surroundLpfHz);
  }
  if (typeof input.frontHpfHz === 'number') {
    merged.frontHpfHz = clamp(input.frontHpfHz, 0, 250, DEFAULT_OPTIONS.frontHpfHz);
  }
  if (typeof input.surroundPhaseInvert === 'boolean') {
    merged.surroundPhaseInvert = input.surroundPhaseInvert;
  }
  if (typeof input.surroundEchoMs === 'number') {
    merged.surroundEchoMs = clamp(input.surroundEchoMs, 0, 200, DEFAULT_OPTIONS.surroundEchoMs);
  }
  if (typeof input.surroundEchoDecay === 'number') {
    merged.surroundEchoDecay = clamp(
      input.surroundEchoDecay,
      0,
      0.9,
      DEFAULT_OPTIONS.surroundEchoDecay
    );
  }
  if (input.lfeSlope === 6 || input.lfeSlope === 12 || input.lfeSlope === 24) {
    merged.lfeSlope = input.lfeSlope;
  }
  if (input.spatialSnapshotId === null) {
    merged.spatialSnapshotId = null;
  } else if (
    input.spatialSnapshotId === 'film' ||
    input.spatialSnapshotId === 'music' ||
    input.spatialSnapshotId === 'night' ||
    input.spatialSnapshotId === 'dialogue' ||
    input.spatialSnapshotId === 'club'
  ) {
    merged.spatialSnapshotId = input.spatialSnapshotId;
  }
  if (typeof input.normalize === 'boolean') merged.normalize = input.normalize;
  if (typeof input.targetLufs === 'number') {
    merged.targetLufs = clamp(input.targetLufs, -30, -8, DEFAULT_OPTIONS.targetLufs);
  }

  return merged;
}

export function loadSettings(storage: Storage = window.localStorage): ProcessingOptions {
  try {
    const raw = storage.getItem(SETTINGS_KEY);
    return normaliseSettings(raw ? JSON.parse(raw) : null);
  } catch {
    return { ...DEFAULT_OPTIONS };
  }
}

export function saveSettings(
  options: ProcessingOptions,
  storage: Storage = window.localStorage
): void {
  try {
    storage.setItem(SETTINGS_KEY, JSON.stringify(options));
  } catch {
    // Persisting preferences is a convenience, never a hard requirement.
  }
}
