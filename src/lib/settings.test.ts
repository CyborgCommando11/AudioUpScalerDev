import { beforeEach, describe, expect, it } from 'vitest';
import { loadSettings, normaliseSettings, saveSettings, SETTINGS_KEY } from './settings';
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
      lfeSlope: 24,
    });

    expect(merged.lfeCrossoverHz).toBe(250);
    expect(merged.surroundDelayMs).toBe(0);
    expect(merged.surroundLevel).toBe(1.5);
    expect(merged.targetLufs).toBe(-8);
    expect(merged.frontWidth).toBe(1);
    expect(merged.surroundEchoMs).toBe(0);
    expect(merged.lfeSlope).toBe(24);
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
