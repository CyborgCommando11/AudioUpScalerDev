import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildFFmpegArgs } from './command';
import { DEFAULT_OPTIONS } from './codecs';
import { ProcessingOptions } from '../types/audio';

/**
 * Signal-level qualification for the generated upmix graphs. These fixtures
 * verify routing, polarity, crossover separation and the configured rear/side
 * delay relationship; they do not claim subjective surround quality.
 */
function hasFFmpeg(): boolean {
  try {
    execFileSync('ffmpeg', ['-version'], { stdio: 'ignore' });
    execFileSync('ffprobe', ['-version'], { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
}

const base = (patch: Partial<ProcessingOptions> = {}): ProcessingOptions => ({
  ...DEFAULT_OPTIONS,
  codec: 'wav',
  layout: '7.1',
  sampleRate: 48000,
  bitDepth: 32,
  previewSeconds: 0,
  normalize: false,
  ...patch,
});

function rms(samples: Float32Array): number {
  let sum = 0;
  for (const sample of samples) sum += sample * sample;
  return Math.sqrt(sum / Math.max(1, samples.length));
}

function correlation(a: Float32Array, b: Float32Array): number {
  const length = Math.min(a.length, b.length);
  let dot = 0;
  let aa = 0;
  let bb = 0;
  for (let i = 0; i < length; i += 1) {
    dot += a[i] * b[i];
    aa += a[i] * a[i];
    bb += b[i] * b[i];
  }
  return dot / Math.sqrt(Math.max(Number.EPSILON, aa * bb));
}

function firstAudibleSample(samples: Float32Array, threshold = 0.02): number {
  for (let i = 0; i < samples.length; i += 1) {
    if (Math.abs(samples[i]) >= threshold) return i;
  }
  return -1;
}

describe.runIf(hasFFmpeg())('upmix channel-isolation fixtures (real FFmpeg)', () => {
  let workDir: string;
  const sources = new Map<string, string>();

  beforeAll(() => {
    workDir = mkdtempSync(join(tmpdir(), 'upscaler-channel-fixtures-'));
    const fixtures: Record<string, [string, string]> = {
      left: ['sin(2*PI*440*t)', '0'],
      right: ['0', 'sin(2*PI*440*t)'],
      mono: ['sin(2*PI*440*t)', 'sin(2*PI*440*t)'],
      antiphase: ['sin(2*PI*440*t)', '-sin(2*PI*440*t)'],
      low: ['sin(2*PI*60*t)', '0'],
      high: ['sin(2*PI*1000*t)', '0'],
    };

    for (const [name, [left, right]] of Object.entries(fixtures)) {
      const path = join(workDir, `${name}.wav`);
      execFileSync(
        'ffmpeg',
        [
          '-hide_banner',
          '-loglevel',
          'error',
          '-y',
          '-f',
          'lavfi',
          '-i',
          `aevalsrc=${left}|${right}:s=48000:d=1`,
          '-c:a',
          'pcm_s16le',
          path,
        ],
        { stdio: 'pipe' }
      );
      sources.set(name, path);
    }
  });

  afterAll(() => rmSync(workDir, { recursive: true, force: true }));

  function render(sourceName: string, options: ProcessingOptions, suffix: string): string {
    const source = sources.get(sourceName);
    if (!source) throw new Error(`Unknown channel fixture: ${sourceName}`);
    const output = join(workDir, `${sourceName}-${suffix}.wav`);
    execFileSync('ffmpeg', buildFFmpegArgs(source, output, options), { stdio: 'pipe' });
    return output;
  }

  function channel(output: string, name: string): Float32Array {
    const raw = execFileSync('ffmpeg', [
      '-hide_banner',
      '-loglevel',
      'error',
      '-i',
      output,
      '-af',
      `pan=mono|c0=${name}`,
      '-f',
      'f32le',
      '-acodec',
      'pcm_f32le',
      '-',
    ]);
    const alignedLength = raw.length - (raw.length % 4);
    const samples = new Float32Array(alignedLength / 4);
    for (let offset = 0; offset < alignedLength; offset += 4) {
      samples[offset / 4] = raw.readFloatLE(offset);
    }
    return samples;
  }

  it('routes a left-only signal without leaking into the right front channel', () => {
    const output = render('left', base({ preset: 'matrix' }), 'matrix');
    const fl = channel(output, 'FL');
    const fr = channel(output, 'FR');
    const bl = channel(output, 'BL');
    const br = channel(output, 'BR');

    expect(rms(fl)).toBeGreaterThan(0.6);
    expect(rms(fr)).toBeLessThan(0.00001);
    expect(rms(channel(output, 'FC'))).toBeGreaterThan(0.2);
    expect(rms(bl)).toBeGreaterThan(0.3);
    expect(correlation(bl, br)).toBeLessThan(-0.999);
  });

  it('routes a right-only signal without leaking into the left front channel', () => {
    const output = render('right', base({ preset: 'matrix' }), 'matrix');
    expect(rms(channel(output, 'FL'))).toBeLessThan(0.00001);
    expect(rms(channel(output, 'FR'))).toBeGreaterThan(0.6);
    expect(rms(channel(output, 'FC'))).toBeGreaterThan(0.2);
  });

  it('places an in-phase mono signal in the centre without feeding the difference surrounds', () => {
    const output = render('mono', base({ preset: 'matrix' }), 'matrix');
    expect(rms(channel(output, 'FC'))).toBeGreaterThan(0.45);
    for (const name of ['BL', 'BR', 'SL', 'SR']) {
      expect(rms(channel(output, name))).toBeLessThan(0.00001);
    }
  });

  it('rejects the centre and sum-derived LFE for a polarity-inverted signal', () => {
    const output = render('antiphase', base({ preset: 'matrix' }), 'matrix');
    expect(rms(channel(output, 'FC'))).toBeLessThan(0.00001);
    expect(rms(channel(output, 'LFE'))).toBeLessThan(0.00001);
    expect(rms(channel(output, 'BL'))).toBeGreaterThan(0.7);
    expect(rms(channel(output, 'SL'))).toBeGreaterThan(0.7);
  });

  it('separates low-frequency energy into LFE and high-frequency energy into surrounds', () => {
    const options = base({ preset: 'cinematic', lfeCrossoverHz: 110 });
    const low = render('low', options, 'cinematic');
    const high = render('high', options, 'cinematic');

    const lowLfe = rms(channel(low, 'LFE'));
    const highLfe = rms(channel(high, 'LFE'));
    const lowSurround = rms(channel(low, 'BL'));
    const highSurround = rms(channel(high, 'BL'));

    expect(lowLfe).toBeGreaterThan(highLfe * 10);
    expect(highSurround).toBeGreaterThan(lowSurround * 2);
  });

  it('places the rear pair 9 ms later than the side pair in the cinematic graph', () => {
    const output = render('left', base({ preset: 'cinematic', surroundDelayMs: 18 }), 'cinematic');
    const rearOnset = firstAudibleSample(channel(output, 'BL'));
    const sideOnset = firstAudibleSample(channel(output, 'SL'));

    expect(rearOnset).toBeGreaterThan(sideOnset);
    expect(rearOnset - sideOnset).toBeGreaterThanOrEqual(408);
    expect(rearOnset - sideOnset).toBeLessThanOrEqual(456);
  });
});