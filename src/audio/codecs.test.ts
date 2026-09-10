import { describe, expect, it } from 'vitest';
import {
  autoRepairOptions,
  buildOutputFilename,
  CODECS,
  DEFAULT_OPTIONS,
  effectiveBitrateKbps,
  estimateOutputBytes,
  formatSampleRate,
  isUpmixPresetId,
  isCodecId,
  isLayoutId,
  losslessBitrateKbps,
  renderedSeconds,
  resolveEncoder,
  UPMIX_PRESET_ORDER,
  UPMIX_PRESETS,
  validateOptions,
} from './codecs';
import { ProcessingOptions } from '../types/audio';

const base = (patch: Partial<ProcessingOptions> = {}): ProcessingOptions => ({
  ...DEFAULT_OPTIONS,
  ...patch,
});

describe('validateOptions', () => {
  it('accepts the default 7.1 FLAC preset', () => {
    expect(validateOptions(base())).toEqual([]);
  });

  it('rejects 7.1 for ALAC and offers 5.1 instead', () => {
    const issues = validateOptions(base({ codec: 'alac', layout: '7.1' }));
    const layoutIssue = issues.find((issue) => issue.field === 'layout');

    expect(layoutIssue?.level).toBe('error');
    expect(layoutIssue?.fix).toEqual({ layout: '5.1' });
  });

  it('rejects surround layouts for MP3', () => {
    const issues = validateOptions(base({ codec: 'mp3', layout: '5.1' }));
    expect(issues.find((issue) => issue.field === 'layout')?.fix).toEqual({ layout: 'stereo' });
  });

  it('rejects sample rates an encoder cannot accept', () => {
    const issues = validateOptions(base({ codec: 'aac', sampleRate: 192000 }));
    const rateIssue = issues.find((issue) => issue.field === 'sampleRate');

    expect(rateIssue?.level).toBe('error');
    expect(rateIssue?.fix).toEqual({ sampleRate: 96000 });
  });

  it('caps MP3 at 48 kHz', () => {
    const issues = validateOptions(base({ codec: 'mp3', layout: 'stereo', sampleRate: 192000 }));
    expect(issues.find((issue) => issue.field === 'sampleRate')?.fix).toEqual({
      sampleRate: 48000,
    });
  });

  it('rejects 32-bit FLAC and suggests the deepest supported format', () => {
    const issues = validateOptions(base({ codec: 'flac', bitDepth: 32 }));
    expect(issues.find((issue) => issue.field === 'bitDepth')?.fix).toEqual({ bitDepth: 24 });
  });

  it('warns when a lossy bitrate is spread too thin across channels', () => {
    const issues = validateOptions(base({ codec: 'aac', layout: '7.1', bitrateKbps: 128 }));
    const warning = issues.find((issue) => issue.field === 'bitrateKbps');

    expect(warning?.level).toBe('warning');
    expect(warning?.fix).toBeUndefined();
  });

  it('checks the PCM encoder that matches the chosen bit depth', () => {
    const available = ['pcm_s16le', 'pcm_s24le'];

    expect(validateOptions(base({ codec: 'wav', bitDepth: 24 }), available)).toEqual([]);
    expect(
      validateOptions(base({ codec: 'wav', bitDepth: 32 }), available).map((issue) => issue.field)
    ).toContain('codec');
  });

  it('flags encoders missing from the running FFmpeg build', () => {
    const issues = validateOptions(base({ codec: 'alac', layout: '5.1' }), [
      'flac',
      'aac',
      'pcm_s24le',
    ]);
    const codecIssue = issues.find((issue) => issue.field === 'codec');

    expect(codecIssue?.level).toBe('error');
    expect(codecIssue?.fix).toEqual({ codec: 'flac' });
  });

  it('notes that upmix presets do nothing for a stereo target', () => {
    const issues = validateOptions(base({ layout: 'stereo', preset: 'cinematic' }));
    expect(issues).toHaveLength(1);
    expect(issues[0]).toMatchObject({ level: 'warning', field: 'preset' });
  });

  it('accepts 4.0 and 5.0 on FLAC and ALAC', () => {
    expect(validateOptions(base({ layout: '4.0' }))).toEqual([]);
    expect(validateOptions(base({ codec: 'alac', layout: '5.0', sampleRate: 48000 }))).toEqual([]);
    expect(CODECS.alac.layouts).toEqual(['stereo', '4.0', '5.0', '5.1']);
  });

  it('disables EQ when the probed core lacks equalizer', () => {
    const issues = validateOptions(base({ eqEnabled: true, eqLowDb: 3 }), null, ['volume']);
    const eq = issues.find((issue) => issue.field === 'eqEnabled');
    expect(eq?.level).toBe('error');
    expect(eq?.fix).toEqual({ eqEnabled: false });
  });
});

describe('autoRepairOptions', () => {
  it('resolves several conflicts at once', () => {
    const repaired = autoRepairOptions(
      base({ codec: 'mp3', layout: '7.1', sampleRate: 192000, bitDepth: 32 })
    );

    expect(validateOptions(repaired).filter((issue) => issue.level === 'error')).toEqual([]);
    expect(repaired.layout).toBe('stereo');
    expect(repaired.sampleRate).toBe(48000);
  });

  it('leaves valid options untouched', () => {
    const options = base();
    expect(autoRepairOptions(options)).toEqual(options);
  });

  it('swaps to an available encoder when the chosen one is missing', () => {
    const repaired = autoRepairOptions(base({ codec: 'flac' }), ['pcm_s24le', 'aac']);
    expect(CODECS[repaired.codec].encoder).toMatch(/pcm|aac/);
  });
});

describe('resolveEncoder', () => {
  it('maps each PCM bit depth to its own encoder', () => {
    expect(resolveEncoder(base({ codec: 'wav', bitDepth: 16 }))).toBe('pcm_s16le');
    expect(resolveEncoder(base({ codec: 'wav', bitDepth: 24 }))).toBe('pcm_s24le');
    expect(resolveEncoder(base({ codec: 'wav', bitDepth: 32 }))).toBe('pcm_s32le');
  });

  it('uses the declared encoder for every other codec', () => {
    expect(resolveEncoder(base({ codec: 'mp3' }))).toBe('libmp3lame');
    expect(resolveEncoder(base({ codec: 'alac' }))).toBe('alac');
  });
});

describe('bitrate and size estimates', () => {
  it('computes the uncompressed rate of a 7.1 24-bit 96 kHz stream', () => {
    expect(losslessBitrateKbps(base())).toBe(18432);
  });

  it('uses the target bitrate for lossy codecs', () => {
    expect(effectiveBitrateKbps(base({ codec: 'aac', bitrateKbps: 512 }))).toBe(512);
  });

  it('applies a compression ratio to lossless estimates', () => {
    const flac = estimateOutputBytes(base({ codec: 'flac' }), 60);
    const wav = estimateOutputBytes(base({ codec: 'wav' }), 60);

    expect(flac).toBeLessThan(wav);
    expect(wav).toBe(Math.round((18432 * 1000 * 60) / 8));
  });

  it('returns zero for an unknown duration', () => {
    expect(estimateOutputBytes(base(), 0)).toBe(0);
  });
});

describe('buildOutputFilename', () => {
  it('describes the render in the filename', () => {
    expect(buildOutputFilename('My Track.mp3', base())).toBe('My Track_7.1_96kHz_24bit.flac');
  });

  it('uses the bitrate for lossy codecs and keeps the right extension', () => {
    expect(
      buildOutputFilename('song.wav', base({ codec: 'aac', layout: '5.1', sampleRate: 48000 }))
    ).toBe('song_5.1_48kHz_320kbps.m4a');
  });

  it('marks a preview render so it is not mistaken for the full file', () => {
    expect(buildOutputFilename('My Track.mp3', base({ previewSeconds: 30 }))).toBe(
      'My Track_7.1_96kHz_24bit_preview30s.flac'
    );
  });

  it('sanitises unsafe characters and empty stems', () => {
    expect(buildOutputFilename('../../etc/passwd.mp3', base())).not.toContain('/');
    expect(buildOutputFilename('.mp3', base())).toContain('audio');
  });
});

describe('renderedSeconds', () => {
  it('returns the whole file when no preview limit is set', () => {
    expect(renderedSeconds(base(), 240)).toBe(240);
  });

  it('clips to the preview length', () => {
    expect(renderedSeconds(base({ previewSeconds: 30 }), 240)).toBe(30);
  });

  it('never reports more audio than the file holds', () => {
    expect(renderedSeconds(base({ previewSeconds: 60 }), 12)).toBe(12);
  });
});

describe('formatSampleRate', () => {
  it('keeps one decimal only when needed', () => {
    expect(formatSampleRate(48000)).toBe('48 kHz');
    expect(formatSampleRate(44100)).toBe('44.1 kHz');
  });
});

describe('upmix preset catalog', () => {
  it('lists every engine id in order without trademarked names', () => {
    expect(UPMIX_PRESET_ORDER).toEqual([
      'direct',
      'matrix',
      'cinematic',
      'dialogue',
      'music',
      'ambient',
      'bassDirect',
      'itu',
      'passthrough',
      'custom',
    ]);
    expect(Object.keys(UPMIX_PRESETS)).toEqual(UPMIX_PRESET_ORDER);

    const branded = /dolby|dts|neural|pro logic/i;
    for (const id of UPMIX_PRESET_ORDER) {
      const preset = UPMIX_PRESETS[id];
      expect(isUpmixPresetId(id)).toBe(true);
      expect(preset.description).toMatch(/this engine uses/i);
      expect(preset.label).not.toMatch(branded);
      expect(preset.description).not.toMatch(branded);
    }
  });

  it('rejects unknown preset ids', () => {
    expect(isUpmixPresetId('neural')).toBe(false);
    expect(isUpmixPresetId('direct')).toBe(true);
    expect(isUpmixPresetId('toString')).toBe(false);
    expect(isUpmixPresetId('constructor')).toBe(false);
    expect(isCodecId('toString')).toBe(false);
    expect(isLayoutId('constructor')).toBe(false);
  });
});
