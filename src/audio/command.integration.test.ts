import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildFFmpegArgs } from './command';
import { DEFAULT_OPTIONS } from './codecs';
import { ProcessingOptions } from '../types/audio';
import { buildStemArgs, stemSpecs } from './stems';

/**
 * Runs the generated argument lists through a real FFmpeg binary so filter
 * graph mistakes are caught without a browser. Skipped where FFmpeg is absent.
 */
function hasFFmpeg(): boolean {
  try {
    execFileSync('ffmpeg', ['-version'], { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
}

interface ProbedStream {
  codec_name: string;
  channels: number;
  channel_layout?: string;
  sample_rate: string;
}

const base = (patch: Partial<ProcessingOptions> = {}): ProcessingOptions => ({
  ...DEFAULT_OPTIONS,
  ...patch,
});

describe.runIf(hasFFmpeg())('generated FFmpeg commands (real binary)', () => {
  let workDir: string;
  let input: string;

  beforeAll(() => {
    workDir = mkdtempSync(join(tmpdir(), 'upscaler-'));
    input = join(workDir, 'source.wav');

    execFileSync(
      'ffmpeg',
      [
        '-hide_banner',
        '-y',
        '-f',
        'lavfi',
        '-i',
        'sine=frequency=440:duration=2:sample_rate=44100',
        '-f',
        'lavfi',
        '-i',
        'sine=frequency=660:duration=2:sample_rate=44100',
        '-filter_complex',
        '[0:a][1:a]join=inputs=2:channel_layout=stereo[a]',
        '-map',
        '[a]',
        '-c:a',
        'pcm_s16le',
        input,
      ],
      { stdio: 'pipe' }
    );
  });

  afterAll(() => rmSync(workDir, { recursive: true, force: true }));

  function encode(name: string, options: ProcessingOptions): ProbedStream {
    const output = join(workDir, name);
    execFileSync('ffmpeg', buildFFmpegArgs(input, output, options), { stdio: 'pipe' });

    const probe = execFileSync('ffprobe', [
      '-v',
      'error',
      '-select_streams',
      'a:0',
      '-show_entries',
      'stream=codec_name,channels,channel_layout,sample_rate',
      '-of',
      'json',
      output,
    ]).toString();

    return JSON.parse(probe).streams[0] as ProbedStream;
  }

  it('renders cinematic 7.1 FLAC at 96 kHz', () => {
    const stream = encode('cinematic.flac', base());

    expect(stream.codec_name).toBe('flac');
    expect(stream.channels).toBe(8);
    expect(stream.channel_layout).toBe('7.1');
    expect(stream.sample_rate).toBe('96000');
  });

  it('renders a cinematic 7.1 desk with extra filters when aecho is available', () => {
    let filters = '';
    try {
      filters = execFileSync('ffmpeg', ['-hide_banner', '-filters'], { encoding: 'utf8' });
    } catch {
      return;
    }
    if (!filters.includes('aecho')) return;

    const stream = encode(
      'cinematic-desk.flac',
      base({
        surroundEchoMs: 40,
        surroundEchoMix: 0.3,
        surroundEchoDecay: 0.4,
        surroundLpfHz: 8000,
        frontHpfHz: 80,
        surroundPhaseInvert: true,
        sideDelayMs: 11,
        lfeSlope: 24,
        centerExtract: 0.3,
        previewSeconds: 1,
      })
    );

    expect(stream.channels).toBe(8);
    expect(stream.channel_layout).toBe('7.1');
    expect(stream.sample_rate).toBe('96000');
  });

  it('renders matrix 5.1 FLAC at 48 kHz / 16-bit', () => {
    const stream = encode(
      'matrix.flac',
      base({ preset: 'matrix', layout: '5.1', sampleRate: 48000, bitDepth: 16 })
    );

    expect(stream.channels).toBe(6);
    expect(stream.channel_layout).toBe('5.1');
    expect(stream.sample_rate).toBe('48000');
  });

  it('renders direct 7.1 24-bit WAV', () => {
    const stream = encode(
      'direct.wav',
      base({ codec: 'wav', preset: 'direct', bitDepth: 24, sampleRate: 48000 })
    );

    expect(stream.codec_name).toBe('pcm_s24le');
    expect(stream.channels).toBe(8);
  });

  it('renders 5.1 ALAC', () => {
    const stream = encode('alac.m4a', base({ codec: 'alac', layout: '5.1', sampleRate: 48000 }));

    expect(stream.codec_name).toBe('alac');
    expect(stream.channels).toBe(6);
  });

  it('renders 7.1 AAC', () => {
    const stream = encode('surround.m4a', base({ codec: 'aac', sampleRate: 48000 }));

    expect(stream.codec_name).toBe('aac');
    expect(stream.channels).toBe(8);
  });

  it('renders only the requested preview length', () => {
    const output = join(workDir, 'preview.flac');
    execFileSync('ffmpeg', buildFFmpegArgs(input, output, base({ previewSeconds: 1 })), {
      stdio: 'pipe',
    });

    const duration = Number(
      execFileSync('ffprobe', [
        '-v', 'error',
        '-show_entries', 'format=duration',
        '-of', 'default=noprint_wrappers=1:nokey=1',
        output,
      ]).toString()
    );

    // The fixture is two seconds long.
    expect(duration).toBeGreaterThan(0.9);
    expect(duration).toBeLessThan(1.2);
  });

  it('renders Dialogue / Night 7.1 with a compressed centre', () => {
    const stream = encode(
      'dialogue.flac',
      base({ preset: 'dialogue', previewSeconds: 1, sampleRate: 48000 })
    );

    expect(stream.codec_name).toBe('flac');
    expect(stream.channels).toBe(8);
    expect(stream.channel_layout).toBe('7.1');
    expect(stream.sample_rate).toBe('48000');
  });

  it('renders Music / Concert 5.1', () => {
    const stream = encode(
      'music.flac',
      base({ preset: 'music', layout: '5.1', previewSeconds: 1, sampleRate: 48000 })
    );

    expect(stream.channels).toBe(6);
    expect(stream.channel_layout).toBe('5.1');
  });

  it('renders cinematic 4.0 without an LFE', () => {
    const stream = encode(
      'four.flac',
      base({ layout: '4.0', previewSeconds: 1, sampleRate: 48000 })
    );

    expect(stream.channels).toBe(4);
    expect(stream.channel_layout).toBe('4.0');
  });

  it('renders matrix 5.0 without an LFE', () => {
    const stream = encode(
      'five.flac',
      base({ preset: 'matrix', layout: '5.0', previewSeconds: 1, sampleRate: 48000 })
    );

    expect(stream.channels).toBe(5);
    expect(stream.channel_layout).toBe('5.0');
  });

  it('renders a 3-band house curve when equalizer is available', () => {
    let filters = '';
    try {
      filters = execFileSync('ffmpeg', ['-hide_banner', '-filters'], { encoding: 'utf8' });
    } catch {
      return;
    }
    if (!filters.includes('equalizer')) return;

    const stream = encode(
      'eq.flac',
      base({
        layout: '5.0',
        preset: 'matrix',
        previewSeconds: 1,
        sampleRate: 48000,
        eqEnabled: true,
        eqLowDb: 2,
        eqHighDb: -1,
      })
    );

    expect(stream.channels).toBe(5);
    expect(stream.channel_layout).toBe('5.0');
  });

  it('renders bass-managed Direct 7.1 WAV', () => {
    const stream = encode(
      'bass-direct.wav',
      base({
        codec: 'wav',
        preset: 'bassDirect',
        bitDepth: 24,
        sampleRate: 48000,
        previewSeconds: 1,
      })
    );

    expect(stream.codec_name).toBe('pcm_s24le');
    expect(stream.channels).toBe(8);
    expect(stream.channel_layout).toBe('7.1');
  });

  it('renders downmix-safe 5.1', () => {
    const stream = encode(
      'itu.flac',
      base({ preset: 'itu', layout: '5.1', sampleRate: 48000, previewSeconds: 1 })
    );

    expect(stream.channels).toBe(6);
    expect(stream.channel_layout).toBe('5.1');
  });

  it('renders passthrough remix 7.1 without folding to stereo first', () => {
    const args = buildFFmpegArgs(
      input,
      join(workDir, 'passthrough.flac'),
      base({ preset: 'passthrough', previewSeconds: 1 })
    );
    expect(args.join(' ')).toContain('aformat=channel_layouts=7.1');
    expect(args.join(' ')).not.toContain('channel_layouts=stereo');

    const stream = encode(
      'passthrough.flac',
      base({ preset: 'passthrough', previewSeconds: 1, sampleRate: 48000 })
    );

    expect(stream.channels).toBe(8);
    expect(stream.channel_layout).toBe('7.1');
  });

  it('renders decorrelated ambient 7.1 when aphase is available', () => {
    let filters = '';
    try {
      filters = execFileSync('ffmpeg', ['-hide_banner', '-filters'], { encoding: 'utf8' });
    } catch {
      return;
    }
    if (!filters.includes('aphaser')) return;

    const stream = encode(
      'ambient.flac',
      base({ preset: 'ambient', previewSeconds: 1, sampleRate: 48000 })
    );

    expect(stream.channels).toBe(8);
    expect(stream.channel_layout).toBe('7.1');
  });

  it('renders normalised stereo MP3 at the requested rate', () => {
    const stream = encode(
      'normalised.mp3',
      base({ codec: 'mp3', layout: 'stereo', sampleRate: 44100, normalize: true })
    );

    expect(stream.codec_name).toBe('mp3');
    expect(stream.channels).toBe(2);
    expect(stream.sample_rate).toBe('44100');
  });

  it('keeps the centre channel quieter than the fronts in a matrix render', () => {
    const output = join(workDir, 'levels.wav');
    execFileSync(
      'ffmpeg',
      buildFFmpegArgs(
        input,
        output,
        base({ codec: 'wav', preset: 'matrix', bitDepth: 16, sampleRate: 48000 })
      ),
      { stdio: 'pipe' }
    );

    // astats prints a peak level for every channel on stderr.
    const stats = spawnSync('ffmpeg', [
      '-hide_banner',
      '-i',
      output,
      '-af',
      'astats=metadata=1',
      '-f',
      'null',
      '-',
    ])
      .stderr.toString()
      .split('\n');

    const peaks = stats
      .filter((line) => line.includes('Peak level dB'))
      .map((line) => Number(line.split(':')[1]));

    // FL, FR, FC, LFE, BL, BR, SL, SR followed by the overall summary.
    expect(peaks.length).toBeGreaterThanOrEqual(8);
    expect(peaks[2]).toBeLessThan(peaks[0]);
  });

  it('renders a custom matrix desk with width, extract and polarity', () => {
    const stream = encode(
      'custom-matrix.wav',
      base({
        codec: 'wav',
        preset: 'matrix',
        frontWidth: 0.6,
        centerExtract: 0.4,
        rearLevel: 0.3,
        surroundPhaseInvert: true,
        bitDepth: 16,
        sampleRate: 48000,
        previewSeconds: 1,
      })
    );

    expect(stream.codec_name).toBe('pcm_s16le');
    expect(stream.channels).toBe(8);
    expect(stream.channel_layout).toBe('7.1');
  });

  it('copies title and album tags into a FLAC render', () => {
    const tagged = join(workDir, 'tagged.flac');
    execFileSync(
      'ffmpeg',
      [
        '-hide_banner',
        '-y',
        '-i',
        input,
        '-c:a',
        'flac',
        '-metadata',
        'title=Night Drive',
        '-metadata',
        'album=Local Mixes',
        tagged,
      ],
      { stdio: 'pipe' }
    );

    const output = join(workDir, 'tagged-out.flac');
    execFileSync(
      'ffmpeg',
      buildFFmpegArgs(tagged, output, base({ previewSeconds: 1, sampleRate: 48000 })),
      { stdio: 'pipe' }
    );

    const probe = execFileSync('ffprobe', [
      '-v',
      'error',
      '-show_entries',
      'format_tags=title,album',
      '-of',
      'json',
      output,
    ]).toString();

    const tags = JSON.parse(probe).format?.tags ?? {};
    expect(String(tags.title ?? tags.TITLE)).toMatch(/Night Drive/i);
    expect(String(tags.album ?? tags.ALBUM)).toMatch(/Local Mixes/i);
  });

  it('copies attached cover art into a FLAC render', () => {
    const cover = join(workDir, 'cover.jpg');
    const withArt = join(workDir, 'art-src.flac');
    execFileSync(
      'ffmpeg',
      [
        '-hide_banner',
        '-y',
        '-f',
        'lavfi',
        '-i',
        'color=c=red:s=32x32:d=1',
        '-frames:v',
        '1',
        cover,
      ],
      { stdio: 'pipe' }
    );
    execFileSync(
      'ffmpeg',
      [
        '-hide_banner',
        '-y',
        '-i',
        input,
        '-i',
        cover,
        '-map',
        '0:a',
        '-map',
        '1:v',
        '-c:a',
        'flac',
        '-c:v',
        'mjpeg',
        '-disposition:v',
        'attached_pic',
        withArt,
      ],
      { stdio: 'pipe' }
    );

    const output = join(workDir, 'art-out.flac');
    execFileSync(
      'ffmpeg',
      buildFFmpegArgs(withArt, output, base({ previewSeconds: 1, sampleRate: 48000 }), {
        copyCover: true,
      }),
      { stdio: 'pipe' }
    );

    const probe = execFileSync('ffprobe', [
      '-v',
      'error',
      '-show_entries',
      'stream=codec_type,codec_name,disposition',
      '-of',
      'json',
      output,
    ]).toString();
    const streams = JSON.parse(probe).streams as Array<{
      codec_type: string;
      codec_name: string;
      disposition?: { attached_pic?: number };
    }>;
    expect(streams.some((stream) => stream.codec_type === 'video')).toBe(true);
  });

  it('splits a 5.1 render into six mono WAV stems', () => {
    const surround = join(workDir, 'stems-src.wav');
    execFileSync(
      'ffmpeg',
      buildFFmpegArgs(
        input,
        surround,
        base({
          codec: 'wav',
          layout: '5.1',
          bitDepth: 24,
          sampleRate: 48000,
          preset: 'matrix',
          previewSeconds: 1,
        })
      ),
      { stdio: 'pipe' }
    );

    const stems = stemSpecs('stems-src.wav', '5.1');
    execFileSync('ffmpeg', buildStemArgs(surround, '5.1', stems), {
      cwd: workDir,
      stdio: 'pipe',
    });

    for (const stem of stems) {
      const path = join(workDir, stem.outputName);
      const probe = execFileSync('ffprobe', [
        '-v',
        'error',
        '-select_streams',
        'a:0',
        '-show_entries',
        'stream=codec_name,channels',
        '-of',
        'json',
        path,
      ]).toString();
      const stream = JSON.parse(probe).streams[0] as { codec_name: string; channels: number };
      expect(stream.channels).toBe(1);
      expect(stream.codec_name).toBe('pcm_s24le');
    }
  });
});
