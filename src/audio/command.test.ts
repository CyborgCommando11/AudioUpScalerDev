import { describe, expect, it } from 'vitest';
import {
  buildFFmpegArgs,
  buildFilterGraph,
  parseAttachedPic,
  parseDurationFromLog,
  parseEncoderList,
  parseFilterList,
  parseSourceStream,
  parseTimeFromLog,
  simplifyOptions,
  sourceStreamFromLogs,
} from './command';
import { DEFAULT_OPTIONS } from './codecs';
import { ProcessingOptions } from '../types/audio';

const base = (patch: Partial<ProcessingOptions> = {}): ProcessingOptions => ({
  ...DEFAULT_OPTIONS,
  ...patch,
});

describe('buildFilterGraph', () => {
  it('builds a multi-branch graph for the cinematic preset', () => {
    const graph = buildFilterGraph(base({ preset: 'cinematic', layout: '7.1' }));

    expect(graph.kind).toBe('filter_complex');
    expect(graph.outLabel).toBe('[aout]');
    expect(graph.value).toContain('asplit=4');
    expect(graph.value).toContain('lowpass=f=110');
    expect(graph.value).toContain('join=inputs=5:channel_layout=7.1');
  });

  it('uses independent rear and side delays instead of hardcoding half', () => {
    const graph = buildFilterGraph(
      base({ preset: 'cinematic', rearDelayMs: 20, sideDelayMs: 10, surroundDelayMs: 20 })
    );

    expect(graph.value).toContain('adelay=20|20:all=1[back]');
    expect(graph.value).toContain('adelay=10|10:all=1[side]');
  });

  it('defaults to 18 ms rear and 9 ms side delay', () => {
    const graph = buildFilterGraph(base({ preset: 'cinematic' }));

    expect(graph.value).toContain('adelay=18|18:all=1[back]');
    expect(graph.value).toContain('adelay=9|9:all=1[side]');
  });

  it('drops the side branch for a 5.1 target', () => {
    const graph = buildFilterGraph(base({ preset: 'cinematic', layout: '5.1' }));

    expect(graph.value).toContain('join=inputs=4:channel_layout=5.1');
    expect(graph.value).not.toContain('[side]');
  });

  it('builds a 5.0 graph without LFE or sides', () => {
    const graph = buildFilterGraph(base({ preset: 'cinematic', layout: '5.0' }));

    expect(graph.value).toContain('join=inputs=3:channel_layout=5.0');
    expect(graph.value).toContain('map=0.0-FL|0.1-FR|1.0-FC|2.0-BL|2.1-BR');
    expect(graph.value).not.toContain('LFE');
    expect(graph.value).not.toContain('[side]');
    expect(graph.value).toContain('asplit=3[fr][ce][su]');
  });

  it('builds a 4.0 graph with a mono back-centre and no LFE', () => {
    const graph = buildFilterGraph(base({ preset: 'cinematic', layout: '4.0' }));

    expect(graph.value).toContain('join=inputs=3:channel_layout=4.0');
    expect(graph.value).toContain('map=0.0-FL|0.1-FR|1.0-FC|2.0-BC');
    expect(graph.value).toContain('pan=mono|c0=0.5*c0+0.5*c1');
    expect(graph.value).not.toContain('LFE');
    expect(graph.value).not.toContain('[side]');
  });

  it('inserts the house curve after the stereo fold', () => {
    const graph = buildFilterGraph(
      base({ preset: 'matrix', layout: '5.0', eqEnabled: true, eqLowDb: 2, eqHighDb: -1 })
    );

    expect(graph.value).toContain('equalizer=f=80:t=q:w=0.7:g=2');
    expect(graph.value).toContain('equalizer=f=8000:t=q:w=0.7:g=-1');
    expect(graph.value).toContain('pan=5.0|');
    expect(graph.value).not.toContain('LFE=');
  });

  it('uses a single pan matrix for the matrix preset', () => {
    const graph = buildFilterGraph(base({ preset: 'matrix', layout: '7.1' }));

    expect(graph.kind).toBe('af');
    expect(graph.value).toContain('pan=7.1|');
    expect(graph.value).toContain('BL=0.6*c0-0.6*c1');
    expect(graph.value).toContain('SR=0.6*c1-0.6*c0');
  });

  it('lets the matrix pan use independent side level, extract and polarity', () => {
    const graph = buildFilterGraph(
      base({
        preset: 'matrix',
        layout: '7.1',
        rearLevel: 0.4,
        sideLevel: 0.8,
        centerExtract: 1,
        frontWidth: 1,
        surroundPhaseInvert: true,
      })
    );

    expect(graph.kind).toBe('af');
    expect(graph.value).toContain('FL=0.5*c0-0.5*c1');
    expect(graph.value).toContain('BL=0.4*c1-0.4*c0');
    expect(graph.value).toContain('SL=0.8*c1-0.8*c0');
    expect(graph.value).not.toContain('aecho=');
    expect(graph.value).not.toContain('adelay=');
  });

  it('duplicates the front pair for the direct preset and leaves the LFE silent', () => {
    const graph = buildFilterGraph(base({ preset: 'direct', layout: '7.1' }));

    expect(graph.value).toContain('BL=c0');
    expect(graph.value).toContain('SR=c1');
    expect(graph.value).toContain('LFE=0*c0');
  });

  it('skips upmixing entirely for a stereo target', () => {
    const graph = buildFilterGraph(base({ layout: 'stereo' }));

    expect(graph.kind).toBe('af');
    expect(graph.value).toBe('aformat=channel_layouts=stereo');
  });

  it('applies independent rear and side levels and delays', () => {
    const graph = buildFilterGraph(
      base({ preset: 'cinematic', rearLevel: 0.4, sideLevel: 0.9, rearDelayMs: 30, sideDelayMs: 5 })
    );

    expect(graph.value).toContain('volume=0.4,adelay=30|30:all=1[back]');
    expect(graph.value).toContain('volume=0.9,adelay=5|5:all=1[side]');
  });

  it('can invert surround polarity, add echo, and split LFE / surround filters', () => {
    const graph = buildFilterGraph(
      base({
        preset: 'cinematic',
        surroundPhaseInvert: true,
        surroundEchoMs: 50,
        surroundHpfHz: 180,
        surroundLpfHz: 8000,
        frontHpfHz: 90,
        lfeSlope: 24,
        lfeCrossoverHz: 100,
      })
    );

    expect(graph.value).toContain('c0=c1-c0');
    expect(graph.value).toContain('aecho=0.88:1:50:0.4');
    expect(graph.value).toContain('highpass=f=180');
    expect(graph.value).toContain('lowpass=f=8000');
    expect(graph.value).toContain('highpass=f=90');
    expect(graph.value.match(/lowpass=f=100:poles=2/g)?.length).toBe(2);
  });

  it('inserts loudnorm before the upmix when normalising', () => {
    const graph = buildFilterGraph(base({ preset: 'matrix', normalize: true, targetLufs: -16 }));

    expect(graph.value).toContain('loudnorm=I=-16:TP=-1.5:LRA=11');
    expect(graph.value.indexOf('loudnorm')).toBeLessThan(graph.value.indexOf('pan='));
  });

  it('hot-centres dialogue with compression, ducked surrounds and a stronger LFE low-pass', () => {
    const graph = buildFilterGraph(base({ preset: 'dialogue', layout: '7.1' }));

    expect(graph.kind).toBe('filter_complex');
    expect(graph.value).toContain('acompressor=threshold=0.125:ratio=2:attack=20:release=250:makeup=1.5');
    expect(graph.value).toContain('volume=0.27,adelay=18|18:all=1[back]');
    expect(graph.value).toContain('volume=0.27,adelay=9|9:all=1[side]');
    expect(graph.value.match(/lowpass=f=80:poles=2/g)?.length).toBe(2);
    expect(graph.value).toContain('c0=0.4375*c0+0.4375*c1');
  });

  it('widens music with hall echo, a weaker centre and little LFE', () => {
    const graph = buildFilterGraph(base({ preset: 'music', layout: '5.1' }));

    expect(graph.kind).toBe('filter_complex');
    expect(graph.value).toContain('aecho=0.8:0.7:70:0.35');
    expect(graph.value).toContain('c0=0.2275*c0+0.2275*c1[center]');
    expect(graph.value).toContain('c0=0.06*c0+0.06*c1,lowpass=f=110');
    expect(graph.value).toContain('join=inputs=4:channel_layout=5.1');
  });

  it('decorrelates ambient with a Haas delay, phaser and mild echo', () => {
    const graph = buildFilterGraph(base({ preset: 'ambient', layout: '7.1' }));

    expect(graph.kind).toBe('filter_complex');
    expect(graph.value).toContain('adelay=0|10');
    expect(graph.value).toContain(
      'aphaser=in_gain=0.4:out_gain=0.74:delay=3:decay=0.4:speed=0.5:type=t'
    );
    expect(graph.value).toContain('aecho=0.8:0.45:35:0.3');
  });

  it('copies the fronts for bass-managed Direct and low-passes a real LFE', () => {
    const graph = buildFilterGraph(
      base({ preset: 'bassDirect', layout: '7.1', frontWidth: 0.4, centerExtract: 0.5 })
    );

    expect(graph.kind).toBe('filter_complex');
    expect(graph.value).toContain('pan=stereo|c0=c0|c1=c1');
    expect(graph.value).toContain('asplit=3[fr][ce][lf]');
    expect(graph.value).toContain('asplit=3[front][back][side]');
    expect(graph.value).toContain('lowpass=f=110');
    expect(graph.value).not.toContain('LFE=0');
    expect(graph.value).not.toContain('adelay=');
    expect(graph.value).not.toContain('aecho=');
  });

  it('uses in-phase downmix-safe coefficients without a stereo-fold comb', () => {
    const graph = buildFilterGraph(
      base({ preset: 'itu', layout: '7.1', surroundPhaseInvert: true, rearDelayMs: 40 })
    );

    expect(graph.kind).toBe('af');
    expect(graph.value).toContain('aformat=channel_layouts=stereo');
    expect(graph.value).toContain('BL=0.4243*c0');
    expect(graph.value).toContain('BR=0.4243*c1');
    expect(graph.value).toContain('SL=0.4243*c0');
    expect(graph.value).toContain('SR=0.4243*c1');
    expect(graph.value).not.toContain('c0-');
    expect(graph.value).not.toContain('adelay=');
  });

  it('skips the stereo fold for passthrough remix', () => {
    const graph = buildFilterGraph(base({ preset: 'passthrough', layout: '7.1' }));

    expect(graph.kind).toBe('af');
    expect(graph.value).toBe('aformat=channel_layouts=7.1');
    expect(graph.value).not.toContain('channel_layouts=stereo');
  });

  it('treats custom as the cinematic graph with the full desk', () => {
    const cinematic = buildFilterGraph(base({ preset: 'cinematic', layout: '7.1' }));
    const custom = buildFilterGraph(base({ preset: 'custom', layout: '7.1' }));

    expect(custom.kind).toBe('filter_complex');
    expect(custom.value).toBe(cinematic.value);
  });
});

describe('probed filters reach the encode', () => {
  const withEq = base({ preset: 'matrix', layout: '5.1', eqEnabled: true, eqLowDb: 4 });

  it('keeps the house curve out of the graph when the core lacks equalizer', () => {
    const graph = buildFilterGraph(withEq, ['aformat', 'pan', 'volume']);
    expect(graph.value).not.toContain('equalizer');
  });

  it('emits it when the core reported the filter', () => {
    const graph = buildFilterGraph(withEq, ['aformat', 'pan', 'equalizer']);
    expect(graph.value).toContain('equalizer=f=80');
  });

  it('threads the probe through the argument list, not just the graph', () => {
    const args = buildFFmpegArgs('in.wav', 'out.flac', withEq, {
      availableFilters: ['aformat', 'pan'],
    });
    expect(args.join(' ')).not.toContain('equalizer');
  });

  it('drops it from the branched graph too', () => {
    const branched = buildFilterGraph(
      base({ preset: 'cinematic', layout: '7.1', eqEnabled: true, eqHighDb: -3 }),
      ['asplit', 'join', 'pan']
    );
    expect(branched.value).not.toContain('equalizer');
  });
});

describe('mono back channel', () => {
  it('carries the surround difference on 4.0, not a second centre', () => {
    for (const preset of ['matrix', 'itu'] as const) {
      const graph = buildFilterGraph(base({ preset, layout: '4.0' }));
      const bc = /BC=([^|,]+)/.exec(graph.value)?.[1] ?? '';
      expect(bc).toMatch(/-/);
      expect(bc).not.toMatch(/^0?\.?\d*\*c0\+0?\.?\d*\*c1$/);
    }
  });
});

describe('buildFFmpegArgs', () => {
  it('maps the complex graph output and sets the encoder for FLAC', () => {
    const args = buildFFmpegArgs('in.mp3', 'out.flac', base());

    expect(args).toContain('-filter_complex');
    expect(args.slice(args.indexOf('-map'))).toContain('[aout]');
    expect(args.join(' ')).toContain('-c:a flac -compression_level 8 -sample_fmt s32');
    expect(args.join(' ')).toContain('-ar 96000');
    expect(args.join(' ')).toContain('-ac 8');
    expect(args[args.length - 1]).toBe('out.flac');
  });

  it('selects only the first audio stream when using a linear chain', () => {
    const args = buildFFmpegArgs('in.mp3', 'out.flac', base({ preset: 'matrix' }));

    expect(args).toContain('-af');
    expect(args.slice(args.indexOf('-map'))).toContain('0:a:0');
  });

  it('picks the PCM encoder that matches the requested bit depth', () => {
    expect(buildFFmpegArgs('a', 'b.wav', base({ codec: 'wav', bitDepth: 24 }))).toContain(
      'pcm_s24le'
    );
    expect(buildFFmpegArgs('a', 'b.wav', base({ codec: 'wav', bitDepth: 32 }))).toContain(
      'pcm_s32le'
    );
    expect(buildFFmpegArgs('a', 'b.wav', base({ codec: 'wav', bitDepth: 16 }))).toContain(
      'pcm_s16le'
    );
  });

  it('uses planar sample formats for ALAC', () => {
    expect(buildFFmpegArgs('a', 'b.m4a', base({ codec: 'alac', layout: '5.1' }))).toContain('s32p');
  });

  it('limits the encode to the preview length only when one is set', () => {
    const preview = buildFFmpegArgs('a', 'b.flac', base({ previewSeconds: 30 }));
    const full = buildFFmpegArgs('a', 'b.flac', base({ previewSeconds: 0 }));

    expect(preview.join(' ')).toContain('-t 30');
    expect(full).not.toContain('-t');
  });

  it('passes the target bitrate for lossy encoders', () => {
    const args = buildFFmpegArgs('a', 'b.m4a', base({ codec: 'aac', bitrateKbps: 512 }));
    expect(args.join(' ')).toContain('-c:a aac -b:a 512k');
  });

  it('copies source tags into FLAC and ALAC', () => {
    expect(buildFFmpegArgs('a', 'b.flac', base()).join(' ')).toContain('-map_metadata 0');
    expect(
      buildFFmpegArgs('a', 'b.m4a', base({ codec: 'alac', layout: '5.1' })).join(' ')
    ).toContain('-map_metadata 0');
    expect(buildFFmpegArgs('a', 'b.wav', base({ codec: 'wav' })).join(' ')).not.toContain(
      '-map_metadata'
    );
  });

  it('maps attached cover art only when asked and the codec can carry it', () => {
    const withCover = buildFFmpegArgs('a', 'b.flac', base(), { copyCover: true }).join(' ');
    expect(withCover).toContain('-map 0:v:0');
    expect(withCover).toContain('-c:v copy');
    expect(withCover).toContain('-disposition:v:0 attached_pic');

    expect(buildFFmpegArgs('a', 'b.flac', base(), { copyCover: false }).join(' ')).not.toContain(
      '0:v:0'
    );
    expect(
      buildFFmpegArgs('a', 'b.wav', base({ codec: 'wav' }), { copyCover: true }).join(' ')
    ).not.toContain('0:v:0');
  });
});

describe('simplifyOptions', () => {
  it('downgrades branched engines to the single-pass matrix', () => {
    expect(simplifyOptions(base({ preset: 'cinematic' })).preset).toBe('matrix');
    expect(simplifyOptions(base({ preset: 'dialogue' })).preset).toBe('matrix');
    expect(simplifyOptions(base({ preset: 'bassDirect' })).preset).toBe('matrix');
    expect(simplifyOptions(base({ preset: 'custom' })).preset).toBe('matrix');
  });

  it('returns the same object when there is nothing to simplify', () => {
    const options = base({ preset: 'matrix' });
    expect(simplifyOptions(options)).toBe(options);
    expect(simplifyOptions(base({ preset: 'itu' })).preset).toBe('itu');
    expect(simplifyOptions(base({ preset: 'passthrough' })).preset).toBe('passthrough');
  });
});

describe('parseTimeFromLog', () => {
  it('reads the elapsed media time from a progress line', () => {
    expect(parseTimeFromLog('size=  512kB time=00:01:23.45 bitrate=1536.0kbits/s')).toBeCloseTo(
      83.45
    );
  });

  it('handles hours and padded output', () => {
    expect(parseTimeFromLog('time=01:00:00.00')).toBe(3600);
  });

  it('returns null for unrelated lines', () => {
    expect(parseTimeFromLog('Press [q] to stop')).toBeNull();
  });
});

describe('parseDurationFromLog', () => {
  it('reads the input Duration banner', () => {
    expect(
      parseDurationFromLog('  Duration: 00:03:45.12, start: 0.023220, bitrate: 320 kb/s')
    ).toBeCloseTo(225.12, 5);
  });

  it('ignores unknown durations', () => {
    expect(parseDurationFromLog('  Duration: N/A, start: 0.000000, bitrate: N/A')).toBeNull();
  });

  it('returns null for unrelated lines', () => {
    expect(parseDurationFromLog('Stream #0:0: Audio: flac, 44100 Hz, stereo')).toBeNull();
  });
});

describe('parseSourceStream', () => {
  it('reads codec, rate, layout and bitrate from an input stream line', () => {
    expect(
      parseSourceStream('  Stream #0:0: Audio: mp3, 44100 Hz, stereo, fltp, 320 kb/s')
    ).toEqual({ codec: 'mp3', sampleRate: 44100, layout: 'stereo', bitrateKbps: 320 });
  });

  it('handles decorated codec names and missing bitrates', () => {
    expect(
      parseSourceStream(
        '  Stream #0:0(und): Audio: aac (LC) (mp4a / 0x6134706D), 48000 Hz, 5.1, fltp'
      )
    ).toEqual({ codec: 'aac', sampleRate: 48000, layout: '5.1', bitrateKbps: null });
  });

  it('ignores video stream lines', () => {
    expect(parseSourceStream('  Stream #0:1: Video: mjpeg, yuvj420p(pc), 500x500')).toBeNull();
  });

  it('flags an attached picture from a video stream line', () => {
    expect(parseAttachedPic('  Stream #0:1: Video: mjpeg, yuvj420p(pc), 500x500')).toBe(true);
    expect(parseAttachedPic('  Stream #0:0: Audio: flac, 44100 Hz, stereo')).toBe(false);
  });

  it('combines audio facts with a cover flag from a log block', () => {
    const stream = sourceStreamFromLogs([
      '  Stream #0:0: Audio: flac, 44100 Hz, stereo, s16, 800 kb/s',
      '  Stream #0:1: Video: mjpeg, yuvj420p(pc), 500x500',
    ]);
    expect(stream).toEqual({
      codec: 'flac',
      sampleRate: 44100,
      layout: 'stereo',
      bitrateKbps: 800,
      hasCover: true,
    });
  });
});

describe('parseEncoderList', () => {
  const output = [
    'Encoders:',
    ' V..... = Video',
    ' A..... = Audio',
    ' ------',
    ' A....D flac                 FLAC (Free Lossless Audio Codec)',
    ' A....D alac                 ALAC (Apple Lossless Audio Codec)',
    ' A..X.. libmp3lame           libmp3lame MP3 (codec mp3)',
    ' V....D libx264              libx264 H.264',
  ].join('\n');

  it('collects every encoder name after the table header', () => {
    expect(parseEncoderList(output)).toEqual(['flac', 'alac', 'libmp3lame', 'libx264']);
  });

  it('returns nothing when the output is not an encoder table', () => {
    expect(parseEncoderList('ffmpeg version 6.0\nbuilt with emcc')).toEqual([]);
  });
});

describe('parseFilterList', () => {
  it('reads filter names from an ffmpeg -filters table', () => {
    const output = [
      'Filters:',
      '  T. = Timeline support',
      '  ... aecho             Add echoing to the audio',
      ' T.C equalizer          Apply two-pole peaking equalization',
      ' T.C firequalizer       Finite Impulse Response Equalizer',
      ' ..C volume             Change input volume',
    ].join('\n');

    expect(parseFilterList(output)).toEqual(['aecho', 'equalizer', 'firequalizer', 'volume']);
  });
});
