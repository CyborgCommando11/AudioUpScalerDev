import { describe, expect, it } from 'vitest';
import {
  computeChannelPeaks,
  computePeaks,
  computeRms,
  scalePeaks,
  summarise,
  toDbfs,
} from './analyze';

function ramp(length: number, amplitude = 1): Float32Array {
  return Float32Array.from({ length }, (_, index) => (index / (length - 1)) * amplitude);
}

describe('computePeaks', () => {
  it('returns one normalised peak per bucket', () => {
    const peaks = computePeaks([ramp(100)], 10);

    expect(peaks).toHaveLength(10);
    expect(peaks[0]).toBeLessThan(peaks[9]);
    expect(peaks[9]).toBeCloseTo(1, 5);
  });

  it('takes the loudest channel so hard-panned transients stay visible', () => {
    const quiet = new Float32Array([0.1, 0.1, 0.1, 0.1]);
    const loud = new Float32Array([0, 0, 0.9, 0]);

    const peaks = computePeaks([quiet, loud], 4);
    [0.1, 0.1, 0.9, 0.1].forEach((expected, index) =>
      expect(peaks[index]).toBeCloseTo(expected, 6)
    );
  });

  it('uses absolute values so negative excursions count', () => {
    expect(computePeaks([new Float32Array([-0.8, 0.2])], 1)[0]).toBeCloseTo(0.8, 6);
  });

  it('clamps above full scale', () => {
    expect(computePeaks([new Float32Array([1.5])], 1)).toEqual([1]);
  });

  it('handles empty input and invalid bucket counts', () => {
    expect(computePeaks([], 10)).toEqual([]);
    expect(computePeaks([new Float32Array([1])], 0)).toEqual([]);
  });

  it('never produces an empty bucket when there are more buckets than samples', () => {
    const peaks = computePeaks([new Float32Array([1, 1, 1])], 8);

    expect(peaks).toHaveLength(8);
    expect(peaks.every((peak) => peak === 1)).toBe(true);
  });
});

describe('scalePeaks', () => {
  it('lifts quiet material so the loudest bar fills the display', () => {
    expect(scalePeaks([0.05, 0.1, 0.025])).toEqual([0.5, 1, 0.25]);
  });

  it('leaves material that already peaks at full scale alone', () => {
    const peaks = [0.2, 1, 0.5];
    expect(scalePeaks(peaks)).toBe(peaks);
  });

  it('leaves silence alone instead of amplifying noise', () => {
    const peaks = [0, 0.0005, 0];
    expect(scalePeaks(peaks)).toBe(peaks);
  });

  it('can be disabled to show absolute levels', () => {
    const peaks = [0.05, 0.1];
    expect(scalePeaks(peaks, false)).toBe(peaks);
  });
});

describe('computeChannelPeaks', () => {
  it('measures each channel separately', () => {
    const peaks = computeChannelPeaks([
      new Float32Array([0.2, -0.5]),
      new Float32Array([0.9, 0.1]),
      new Float32Array([0, 0]),
    ]);

    [0.5, 0.9, 0].forEach((expected, index) => expect(peaks[index]).toBeCloseTo(expected, 6));
  });

  it('clamps above full scale and handles no channels', () => {
    expect(computeChannelPeaks([new Float32Array([1.4])])).toEqual([1]);
    expect(computeChannelPeaks([])).toEqual([]);
  });
});

describe('computeRms', () => {
  it('measures the root mean square of a constant signal', () => {
    expect(computeRms([new Float32Array([0.5, -0.5, 0.5, -0.5])])).toBeCloseTo(0.5, 6);
  });

  it('returns zero for silence and empty input', () => {
    expect(computeRms([new Float32Array([0, 0])])).toBe(0);
    expect(computeRms([])).toBe(0);
  });
});

describe('toDbfs', () => {
  it('maps full scale to 0 dBFS', () => {
    expect(toDbfs(1)).toBeCloseTo(0, 6);
  });

  it('maps half scale to about -6 dBFS', () => {
    expect(toDbfs(0.5)).toBeCloseTo(-6.02, 1);
  });

  it('floors silence instead of returning -Infinity', () => {
    expect(toDbfs(0)).toBe(-120);
  });
});

describe('summarise', () => {
  it('reports duration, channels and levels from a decoded buffer', () => {
    const channels = [new Float32Array([0, 0.5, -1, 0.25])];
    const buffer = {
      duration: 4,
      sampleRate: 48000,
      numberOfChannels: 1,
      getChannelData: (index: number) => channels[index],
    } as unknown as AudioBuffer;

    const summary = summarise(buffer, 4);

    expect(summary).toMatchObject({ durationSeconds: 4, sampleRate: 48000, channels: 1 });
    [0, 0.5, 1, 0.25].forEach((expected, index) =>
      expect(summary.peaks[index]).toBeCloseTo(expected, 6)
    );
    expect(summary.peakDbfs).toBeCloseTo(0, 5);
    expect(summary.rmsDbfs).toBeLessThan(0);
  });
});
