import { describe, expect, it } from 'vitest';
import { buildSingleStemArgs, buildStemArgs, layoutHasStems, stemSpecs } from './stems';

describe('channel stems', () => {
  it('names one mono WAV per 5.1 / 7.1 channel', () => {
    const five = stemSpecs('album/track.flac', '5.1');
    expect(five.map((stem) => stem.channel)).toEqual(['FL', 'FR', 'FC', 'LFE', 'BL', 'BR']);
    expect(five[0]?.filename).toBe('album_track_FL.wav');
    expect(layoutHasStems('5.1')).toBe(true);
    expect(layoutHasStems('4.0')).toBe(true);
    expect(layoutHasStems('5.0')).toBe(true);
    expect(layoutHasStems('stereo')).toBe(false);

    const seven = stemSpecs('song.wav', '7.1');
    expect(seven).toHaveLength(8);
    expect(seven.map((stem) => stem.channel)).toContain('SL');
  });

  it('builds a channelsplit graph that maps every labelled output', () => {
    const stems = stemSpecs('mix.flac', '5.1');
    const args = buildStemArgs('in.flac', '5.1', stems).join(' ');

    expect(args).toContain('channelsplit=channel_layout=5.1[FL][FR][FC][LFE][BL][BR]');
    expect(args).toContain('-map [FL]');
    expect(args).toContain('-map [BR]');
    expect(args).toContain('pcm_s24le');
    expect(args).not.toContain('-ar');
    expect(args).not.toContain('blob');
  });

  it('falls back to a one-channel pan when multi-output is unavailable', () => {
    const args = buildSingleStemArgs('in.flac', 'stem_2_FC.wav', 2).join(' ');
    expect(args).toContain('pan=mono|c0=c2');
    expect(args).toContain('stem_2_FC.wav');
    expect(args).not.toContain('-ar');
  });
});
