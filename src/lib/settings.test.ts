import { beforeEach, describe, expect, it } from 'vitest';
import {
  applySettingsPatch,
  effectiveJobOptions,
  loadSettings,
  normaliseSettings,
  saveSettings,
  SETTINGS_KEY,
  settingsPatch,
} from './settings';
import { DEFAULT_OPTIONS } from '../audio/codecs';

describe('normaliseSettings', () => {
  it('falls back to the defaults for anything that is not an object', () => {
    expect(normaliseSettings(null)).toEqual(DEFAULT_OPTIONS);
    expect(normaliseSettings('nonsense')).toEqual(DEFAULT_OPTIONS);
  });

  it('keeps recognised values', () => {
    const merged = normaliseSettings({ codec: 'wav', layout: '5.1', sampleRate: 48000 });

    expect(merged.codec).toBe('wav');
    expect(merged.layout).toBe('5.1');
    expect(merged.sampleRate).toBe(48000);
  });

  it('keeps 4.0 / 5.0 layouts and a house-curve patch', () => {
    const merged = normaliseSettings({
      layout: '4.0',
      eqEnabled: true,
      eqLowDb: 3,
      eqCurve: [{ hz: 80, gainDb: 2 }],
    });
    expect(merged.layout).toBe('4.0');
    expect(merged.eqEnabled).toBe(true);
    expect(merged.eqLowDb).toBe(3);
    expect(merged.eqCurve).toEqual([{ hz: 80, gainDb: 2 }]);
    expect(normaliseSettings({ layout: '5.0' }).layout).toBe('5.0');
  });

  it('discards values this build no longer supports', () => {
    const merged = normaliseSettings({ codec: 'dts', layout: '22.2', sampleRate: 1 });

    expect(merged.codec).toBe(DEFAULT_OPTIONS.codec);
    expect(merged.layout).toBe(DEFAULT_OPTIONS.layout);
    expect(merged.sampleRate).toBe(DEFAULT_OPTIONS.sampleRate);
  });

  it('keeps a supported preview length and rejects an arbitrary one', () => {
    expect(normaliseSettings({ previewSeconds: 30 }).previewSeconds).toBe(30);
    expect(normaliseSettings({ previewSeconds: 7 }).previewSeconds).toBe(
      DEFAULT_OPTIONS.previewSeconds
    );
  });

  it('clamps numeric controls into their usable range', () => {
    const merged = normaliseSettings({
      lfeCrossoverHz: 5000,
      surroundDelayMs: -12,
      surroundLevel: 99,
      targetLufs: 0,
      frontWidth: 4,
      surroundEchoMs: -3,
      surroundEchoMix: 4,
      lfeSlope: 24,
      rearLevel: 9,
      sideDelayMs: 400,
      surroundHpfHz: 1,
    });

    expect(merged.lfeCrossoverHz).toBe(250);
    expect(merged.surroundDelayMs).toBe(0);
    expect(merged.surroundLevel).toBe(1.5);
    expect(merged.targetLufs).toBe(-8);
    expect(merged.frontWidth).toBe(1);
    expect(merged.surroundEchoMs).toBe(0);
    expect(merged.lfeSlope).toBe(24);
    expect(merged.rearLevel).toBe(1.5);
    expect(merged.sideDelayMs).toBe(80);
    expect(merged.surroundHpfHz).toBe(20);
    expect(merged.surroundEchoMix).toBe(1);
  });

  it('fills independent rear/side knobs from a legacy surround delay', () => {
    const merged = normaliseSettings({ surroundDelayMs: 20, surroundLevel: 0.4 });

    expect(merged.rearDelayMs).toBe(20);
    expect(merged.sideDelayMs).toBe(10);
    expect(merged.rearLevel).toBe(0.4);
    expect(merged.sideLevel).toBe(0.4);
  });

  it('keeps new upmix engines and discards unknown ones', () => {
    expect(normaliseSettings({ preset: 'dialogue' }).preset).toBe('dialogue');
    expect(normaliseSettings({ preset: 'bassDirect' }).preset).toBe('bassDirect');
    expect(normaliseSettings({ preset: 'passthrough' }).preset).toBe('passthrough');
    expect(normaliseSettings({ preset: 'neural' }).preset).toBe(DEFAULT_OPTIONS.preset);
    expect(normaliseSettings({ preset: 'toString' as never }).preset).toBe(DEFAULT_OPTIONS.preset);
    expect(normaliseSettings({ codec: 'constructor' as never }).codec).toBe(DEFAULT_OPTIONS.codec);
  });

  it('infers the snapshot id when persisted settings omit it', () => {
    const merged = normaliseSettings({
      centerLevel: DEFAULT_OPTIONS.centerLevel,
      rearLevel: DEFAULT_OPTIONS.rearLevel,
    });
    expect(merged.spatialSnapshotId).toBe('film');

    const custom = normaliseSettings({ centerLevel: 1.1, rearLevel: 0.2 });
    expect(custom.spatialSnapshotId).toBeNull();
  });
});

describe('loadSettings / saveSettings', () => {
  beforeEach(() => window.localStorage.clear());

  it('round-trips through localStorage', () => {
    const options = { ...DEFAULT_OPTIONS, codec: 'wav' as const, bitDepth: 32 as const };

    saveSettings(options);
    expect(loadSettings()).toEqual(options);
  });

  it('returns the defaults when storage holds invalid JSON', () => {
    window.localStorage.setItem(SETTINGS_KEY, '{oops');
    expect(loadSettings()).toEqual(DEFAULT_OPTIONS);
  });
});

describe('settingsPatch', () => {
  it('omits fields that still match the defaults', () => {
    expect(settingsPatch(DEFAULT_OPTIONS)).toEqual({});
    expect(settingsPatch({ ...DEFAULT_OPTIONS, codec: 'wav', preset: 'dialogue' })).toEqual({
      codec: 'wav',
      preset: 'dialogue',
    });
  });
});

describe('applySettingsPatch', () => {
  it('merges a patch onto current settings without dropping other fields', () => {
    const next = applySettingsPatch(
      { ...DEFAULT_OPTIONS, codec: 'wav' },
      { preset: 'music', layout: '5.1' }
    );

    expect(next.codec).toBe('wav');
    expect(next.preset).toBe('music');
    expect(next.layout).toBe('5.1');
  });
});

describe('effectiveJobOptions', () => {
  it('returns the batch settings when there is no override', () => {
    expect(effectiveJobOptions(DEFAULT_OPTIONS)).toBe(DEFAULT_OPTIONS);
    expect(effectiveJobOptions(DEFAULT_OPTIONS, {})).toBe(DEFAULT_OPTIONS);
    expect(effectiveJobOptions(DEFAULT_OPTIONS, null)).toBe(DEFAULT_OPTIONS);
  });

  it('applies a per-job patch on top of the batch desk', () => {
    const next = effectiveJobOptions(DEFAULT_OPTIONS, { preset: 'dialogue', codec: 'wav' });
    expect(next.preset).toBe('dialogue');
    expect(next.codec).toBe('wav');
    expect(next.layout).toBe(DEFAULT_OPTIONS.layout);
  });
});
