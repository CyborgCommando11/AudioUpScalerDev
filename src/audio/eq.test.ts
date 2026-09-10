import { describe, expect, it } from 'vitest';
import { DEFAULT_OPTIONS } from './codecs';
import {
  buildEqFilterChain,
  eqIsAvailable,
  parseHouseCurve,
  clampEqPatch,
} from './eq';

describe('house curve', () => {
  it('parses a REW-style table and a simple freq/gain list', () => {
    const rew = parseHouseCurve(`* Measurement
Freq(Hz) SPL(dB) Phase
80 3.0 0
1000 -1.5 12
8000 2
`);
    expect(rew).toEqual([
      { hz: 80, gainDb: 3 },
      { hz: 1000, gainDb: -1.5 },
      { hz: 8000, gainDb: 2 },
    ]);

    const simple = parseHouseCurve('120 4\n4000 -2');
    expect(simple[0]).toEqual({ hz: 120, gainDb: 4 });
  });

  it('rejects a file with no numeric pairs', () => {
    expect(() => parseHouseCurve('# comment\nFreq SPL')).toThrow(/No frequency/i);
  });

  it('builds three equalizer bands and an imported firequalizer curve', () => {
    const filters = buildEqFilterChain({
      ...DEFAULT_OPTIONS,
      eqEnabled: true,
      eqLowDb: 3,
      eqMidDb: 0,
      eqHighDb: -2,
      eqCurve: [
        { hz: 60, gainDb: 1 },
        { hz: 2000, gainDb: -1 },
      ],
    });

    expect(filters).toContain('equalizer=f=80:t=q:w=0.7:g=3');
    expect(filters).toContain('equalizer=f=8000:t=q:w=0.7:g=-2');
    expect(filters.some((part) => part.startsWith('firequalizer=gain_entry='))).toBe(true);
    expect(filters.join(',')).not.toContain('equalizer=f=1000');
  });

  it('emits nothing when EQ is off or the wasm core lacks the filter', () => {
    expect(buildEqFilterChain({ ...DEFAULT_OPTIONS, eqEnabled: true, eqLowDb: 3 })).not.toEqual([]);
    expect(
      buildEqFilterChain({ ...DEFAULT_OPTIONS, eqEnabled: true, eqLowDb: 3 }, ['loudnorm'])
    ).toEqual([]);
    expect(eqIsAvailable(null)).toBe(true);
    expect(eqIsAvailable(['volume'])).toBe(false);
    expect(eqIsAvailable(['equalizer'])).toBe(true);
  });

  it('clamps gains and stores a normalised curve as a patch', () => {
    const patch = clampEqPatch({
      eqEnabled: true,
      eqLowDb: 40,
      eqCurve: [{ hz: 80, gainDb: 3 }],
    });
    expect(patch.eqEnabled).toBe(true);
    expect(patch.eqLowDb).toBe(18);
    expect(patch.eqCurve).toEqual([{ hz: 80, gainDb: 3 }]);
  });
});
