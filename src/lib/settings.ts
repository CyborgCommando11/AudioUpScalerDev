import { ProcessingOptions } from '../types/audio';
import {
  DEFAULT_OPTIONS,
  isCodecId,
  isLayoutId,
  isUpmixPresetId,
  PREVIEW_LENGTHS,
  SAMPLE_RATES,
} from '../audio/codecs';
import { BASE_SPATIAL, clampSpatialPatch, matchingSnapshotId } from '../audio/spatial';
import { clampEqPatch } from '../audio/eq';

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

  if (isCodecId(input.codec)) merged.codec = input.codec;
  if (isLayoutId(input.layout)) merged.layout = input.layout;
  if (isUpmixPresetId(input.preset)) merged.preset = input.preset;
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

  const spatial = clampSpatialPatch(input);
  Object.assign(merged, spatial);

  // Older settings only stored a single surround level / delay. Fill the
  // independent rear/side knobs so a refresh does not jump back to defaults.
  if (typeof input.rearLevel !== 'number' && typeof input.surroundLevel === 'number') {
    merged.rearLevel = merged.surroundLevel;
  }
  if (typeof input.sideLevel !== 'number' && typeof input.surroundLevel === 'number') {
    merged.sideLevel = merged.surroundLevel;
  }
  if (typeof input.rearDelayMs !== 'number' && typeof input.surroundDelayMs === 'number') {
    merged.rearDelayMs = merged.surroundDelayMs;
  }
  if (typeof input.sideDelayMs !== 'number' && typeof input.surroundDelayMs === 'number') {
    merged.sideDelayMs = clamp(merged.surroundDelayMs / 2, 0, 80, BASE_SPATIAL.sideDelayMs);
  }
  Object.assign(merged, clampEqPatch(input));

  if (typeof input.normalize === 'boolean') merged.normalize = input.normalize;
  if (typeof input.targetLufs === 'number') {
    merged.targetLufs = clamp(input.targetLufs, -30, -8, DEFAULT_OPTIONS.targetLufs);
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
  } else {
    merged.spatialSnapshotId = matchingSnapshotId(merged);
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

const SETTINGS_KEYS = Object.keys(DEFAULT_OPTIONS) as Array<keyof ProcessingOptions>;

/**
 * Fields that differ from `baseline`. Used for share URLs and compact recipes
 * so an all-defaults payload stays tiny.
 */
export function settingsPatch(
  options: ProcessingOptions,
  baseline: ProcessingOptions = DEFAULT_OPTIONS
): Partial<ProcessingOptions> {
  const patch: Partial<ProcessingOptions> = {};
  for (const key of SETTINGS_KEYS) {
    if (options[key] !== baseline[key]) {
      (patch as Record<string, unknown>)[key] = options[key];
    }
  }
  return patch;
}

/** Merges a patch onto current settings and re-validates against this build. */
export function applySettingsPatch(
  current: ProcessingOptions,
  patch: Partial<ProcessingOptions>
): ProcessingOptions {
  return normaliseSettings({ ...current, ...patch });
}

/**
 * Batch desk plus an optional per-job override. An empty override follows the
 * desk so two jobs in the same tick still share one settings object.
 */
export function effectiveJobOptions(
  batch: ProcessingOptions,
  override?: Partial<ProcessingOptions> | null
): ProcessingOptions {
  if (!override) return batch;
  const keys = Object.keys(override);
  if (keys.length === 0) return batch;
  return applySettingsPatch(batch, override);
}
