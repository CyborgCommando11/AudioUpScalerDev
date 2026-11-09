import { beforeEach, describe, expect, it } from 'vitest';
import { DEFAULT_OPTIONS } from '../audio/codecs';
import {
  createPreset,
  exportPresetJson,
  loadPresets,
  parsePresetJson,
  PRESETS_KEY,
  presetApplyPatch,
  removePreset,
  savePresets,
  upsertPreset,
} from './presets';

describe('user presets', () => {
  beforeEach(() => window.localStorage.clear());

  it('creates a named recipe from the current options', () => {
    const preset = createPreset('Night mix', { ...DEFAULT_OPTIONS, preset: 'dialogue' }, 10);

    expect(preset.name).toBe('Night mix');
    expect(preset.options.preset).toBe('dialogue');
    expect(presetApplyPatch(preset).codec).toBe(DEFAULT_OPTIONS.codec);
  });

  it('rejects a blank name', () => {
    expect(() => createPreset('   ', DEFAULT_OPTIONS)).toThrow(/name/i);
  });

  it('round-trips through localStorage', () => {
    const preset = createPreset('Club', { ...DEFAULT_OPTIONS, layout: '5.1' });
    savePresets([preset]);

    const loaded = loadPresets();
    expect(loaded).toHaveLength(1);
    expect(loaded[0]?.name).toBe('Club');
    expect(loaded[0]?.options.layout).toBe('5.1');
  });

  it('returns nothing when storage holds invalid JSON', () => {
    window.localStorage.setItem(PRESETS_KEY, '{oops');
    expect(loadPresets()).toEqual([]);
  });

  it('upserts by id and removes by id', () => {
    const first = createPreset('A', DEFAULT_OPTIONS);
    const second = createPreset('B', DEFAULT_OPTIONS);
    let list = upsertPreset([], first);
    list = upsertPreset(list, second);
    list = upsertPreset(list, { ...first, name: 'A2' });

    expect(list.map((preset) => preset.name)).toEqual(['B', 'A2']);
    expect(removePreset(list, first.id).map((preset) => preset.name)).toEqual(['B']);
  });

  it('exports and parses a recipe file', () => {
    const preset = createPreset('Hall', { ...DEFAULT_OPTIONS, preset: 'music' });
    const json = exportPresetJson(preset);
    const parsed = parsePresetJson(json);

    expect(parsed.name).toBe('Hall');
    expect(parsed.options.preset).toBe('music');
  });

  it('rejects a spatial snapshot file as a recipe', () => {
    expect(() =>
      parsePresetJson(JSON.stringify({ kind: 'audioupscaler.spatial.v1', spatial: {} }))
    ).toThrow(/recipe/i);
  });
});
