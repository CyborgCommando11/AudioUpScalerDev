import { describe, expect, it } from 'vitest';
import { DEFAULT_OPTIONS } from '../audio/codecs';
import {
  buildShareUrl,
  encodeJsonHash,
  encodeSettingsToken,
  parseSettingsFromLocation,
  parseSettingsToken,
  SETTINGS_URL_KIND,
  settingsFromLocation,
} from './shareUrl';

describe('shareable settings URLs', () => {
  it('round-trips a compact recipe through a hash token', () => {
    const options = { ...DEFAULT_OPTIONS, codec: 'wav' as const, preset: 'dialogue' as const };
    const token = encodeSettingsToken(options);
    const patch = parseSettingsToken(token);

    expect(patch).toEqual({ codec: 'wav', preset: 'dialogue' });
    expect(settingsFromLocation({ hash: `#s=${token}`, search: '' })).toEqual(options);
  });

  it('ignores a token that is not a settings recipe', () => {
    expect(parseSettingsToken('%%%')).toBeNull();
    expect(
      parseSettingsFromLocation({
        hash: '#s=' + btoa('{"k":"other"}').replace(/=+$/g, ''),
        search: '',
      })
    ).toBeNull();
  });

  it('reads the token from a query string as well as the hash', () => {
    const token = encodeSettingsToken({ ...DEFAULT_OPTIONS, layout: '5.1' });
    const fromQuery = parseSettingsFromLocation({ hash: '', search: `?s=${token}` });
    expect(fromQuery).toEqual({ layout: '5.1' });
  });

  it('still reads a query token when the hash is the privacy anchor', () => {
    const token = encodeSettingsToken({ ...DEFAULT_OPTIONS, layout: '5.1' });
    expect(parseSettingsFromLocation({ hash: '#privacy', search: `?s=${token}` })).toEqual({
      layout: '5.1',
    });
  });

  it('builds a hash URL that contains no audio bytes', () => {
    const url = buildShareUrl(DEFAULT_OPTIONS, {
      origin: 'https://example.test',
      pathname: '/',
    });

    expect(url).toMatch(/^https:\/\/example\.test\/#s=/);
    expect(url).not.toMatch(/audio|blob|wav|flac/i);
  });

  it('applies a share URL onto the defaults, not leftover local settings', () => {
    const leftover = { ...DEFAULT_OPTIONS, codec: 'wav' as const };
    const token = encodeSettingsToken({ ...DEFAULT_OPTIONS, preset: 'music' });
    const applied = settingsFromLocation({ hash: `#s=${token}`, search: '' }, leftover);

    expect(applied.preset).toBe('music');
    expect(applied.codec).toBe(DEFAULT_OPTIONS.codec);
  });

  it('accepts a full options payload in the hash, not only a compact diff', () => {
    const token = encodeJsonHash({
      k: SETTINGS_URL_KIND,
      codec: 'wav',
      layout: '5.1',
      preset: 'dialogue',
      previewSeconds: 15,
      sampleRate: 48000,
    });
    const applied = settingsFromLocation({ hash: `#s=${token}`, search: '' });
    expect(applied.codec).toBe('wav');
    expect(applied.layout).toBe('5.1');
    expect(applied.preset).toBe('dialogue');
    expect(applied.previewSeconds).toBe(15);
  });

  it('rejects inherited Object keys as engine or codec ids', () => {
    const token = encodeJsonHash({
      k: SETTINGS_URL_KIND,
      preset: 'toString',
      codec: 'constructor',
    });
    const applied = settingsFromLocation({ hash: `#s=${token}`, search: '' });
    expect(applied.preset).toBe(DEFAULT_OPTIONS.preset);
    expect(applied.codec).toBe(DEFAULT_OPTIONS.codec);
  });
});
