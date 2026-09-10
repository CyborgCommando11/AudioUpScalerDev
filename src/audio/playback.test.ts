import { describe, expect, it } from 'vitest';
import {
  azimuthToXyz,
  canPlayDiscrete,
  previewFoldHint,
  resolvePreviewFold,
  stereoFoldGains,
} from './playback';

describe('surround preview', () => {
  it('places −30° slightly left and in front of the listener', () => {
    const fl = azimuthToXyz(-30);
    const fr = azimuthToXyz(30);

    expect(fl.x).toBeLessThan(0);
    expect(fr.x).toBeGreaterThan(0);
    expect(fl.z).toBeLessThan(0);
    expect(fr.z).toBeLessThan(0);
  });

  it('folds ITU-style without out-of-phase surrounds', () => {
    expect(stereoFoldGains('FL')).toEqual({ left: 1, right: 0 });
    expect(stereoFoldGains('FC').left).toBeCloseTo(Math.SQRT1_2);
    expect(stereoFoldGains('FC').right).toBeCloseTo(Math.SQRT1_2);
    expect(stereoFoldGains('BL').right).toBe(0);
    expect(stereoFoldGains('LFE')).toEqual({ left: 0.5, right: 0.5 });
    expect(stereoFoldGains('BC').left).toBeCloseTo(Math.SQRT1_2);
    expect(stereoFoldGains('BC').right).toBeCloseTo(Math.SQRT1_2);
  });

  it('uses discrete output when the OS device has enough channels', () => {
    expect(canPlayDiscrete(8, '7.1')).toBe(true);
    expect(canPlayDiscrete(2, '5.1')).toBe(false);
    expect(resolvePreviewFold('auto', '7.1', 8)).toBe('discrete');
    expect(resolvePreviewFold('auto', '5.1', 2)).toBe('hrtf');
    expect(resolvePreviewFold('headphones', '7.1', 8)).toBe('hrtf');
    expect(resolvePreviewFold('speakers', '5.1', 2)).toBe('fold');
    expect(resolvePreviewFold('auto', 'stereo', 2)).toBe('passthrough');
    expect(canPlayDiscrete(4, '4.0')).toBe(true);
    expect(canPlayDiscrete(4, '5.0')).toBe(false);
  });

  it('documents the headphone fold', () => {
    expect(previewFoldHint('hrtf', '5.1')).toMatch(/HRTF/i);
    expect(previewFoldHint('fold', '5.1')).toMatch(/ITU-R BS\.775/);
  });
});
