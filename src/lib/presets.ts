import { ProcessingOptions } from '../types/audio';
import { DEFAULT_OPTIONS } from '../audio/codecs';
import { applySettingsPatch, normaliseSettings } from './settings';

export const PRESETS_KEY = 'audio-upscaler.presets.v1';

export const PRESET_JSON_KIND = 'audioupscaler.preset.v1';

export const MAX_PRESET_NAME = 48;

export const MAX_PRESETS = 40;

export interface UserPreset {
  id: string;
  name: string;
  createdAt: number;
  updatedAt: number;
  /** Full recipe: engine, spatial desk, codec, layout, rate. Applied as a patch. */
  options: ProcessingOptions;
}

function newId(): string {
  return `p-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

export function sanitisePresetName(name: string): string {
  return name.replace(/\s+/g, ' ').trim().slice(0, MAX_PRESET_NAME);
}

export function createPreset(name: string, options: ProcessingOptions, now = Date.now()): UserPreset {
  const trimmed = sanitisePresetName(name);
  if (!trimmed) throw new Error('Give this recipe a name.');

  return {
    id: newId(),
    name: trimmed,
    createdAt: now,
    updatedAt: now,
    options: normaliseSettings(options),
  };
}

export function renamePreset(preset: UserPreset, name: string, now = Date.now()): UserPreset {
  const trimmed = sanitisePresetName(name);
  if (!trimmed) throw new Error('Give this recipe a name.');
  return { ...preset, name: trimmed, updatedAt: now };
}

export function replacePresetOptions(
  preset: UserPreset,
  options: ProcessingOptions,
  now = Date.now()
): UserPreset {
  return { ...preset, options: normaliseSettings(options), updatedAt: now };
}

export function upsertPreset(presets: UserPreset[], next: UserPreset): UserPreset[] {
  const index = presets.findIndex((preset) => preset.id === next.id);
  if (index === -1) {
    return [next, ...presets].slice(0, MAX_PRESETS);
  }
  const copy = [...presets];
  copy[index] = next;
  return copy;
}

export function removePreset(presets: UserPreset[], id: string): UserPreset[] {
  return presets.filter((preset) => preset.id !== id);
}

/** The recipe is applied as one patch so slider ticks cannot clobber it. */
export function presetApplyPatch(preset: UserPreset): ProcessingOptions {
  return normaliseSettings(preset.options);
}

export function parsePresetJson(raw: string): UserPreset {
  const parsed = JSON.parse(raw) as {
    kind?: unknown;
    name?: unknown;
    options?: unknown;
  };

  if (parsed.kind !== PRESET_JSON_KIND || !parsed.options || typeof parsed.options !== 'object') {
    throw new Error('Not an AudioUpScaler recipe file.');
  }

  const name = typeof parsed.name === 'string' ? parsed.name : 'Imported';
  return createPreset(name, applySettingsPatch(DEFAULT_OPTIONS, parsed.options as Partial<ProcessingOptions>));
}

export function exportPresetJson(preset: UserPreset): string {
  return `${JSON.stringify(
    {
      kind: PRESET_JSON_KIND,
      name: preset.name,
      options: preset.options,
    },
    null,
    2
  )}\n`;
}

function isPreset(value: unknown): value is UserPreset {
  if (!value || typeof value !== 'object') return false;
  const row = value as Partial<UserPreset>;
  return (
    typeof row.id === 'string' &&
    typeof row.name === 'string' &&
    typeof row.createdAt === 'number' &&
    typeof row.updatedAt === 'number' &&
    Boolean(row.options) &&
    typeof row.options === 'object'
  );
}

export function loadPresets(storage: Storage = window.localStorage): UserPreset[] {
  try {
    const raw = storage.getItem(PRESETS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(isPreset).map((preset) => ({
      ...preset,
      name: sanitisePresetName(preset.name) || 'Untitled',
      options: normaliseSettings(preset.options),
    }));
  } catch {
    return [];
  }
}

export function savePresets(presets: UserPreset[], storage: Storage = window.localStorage): void {
  try {
    storage.setItem(PRESETS_KEY, JSON.stringify(presets.slice(0, MAX_PRESETS)));
  } catch {
    // Recipes are a convenience, never a hard requirement.
  }
}
