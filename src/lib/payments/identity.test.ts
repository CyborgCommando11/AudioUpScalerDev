import { describe, expect, it } from 'vitest';
import { DEFAULT_OPTIONS } from '../../audio/codecs';
import {
  entitlementKey,
  hashFileIdentity,
  newQueueUseId,
  productSettingsOf,
  settingsCanonical,
} from './identity';

describe('settingsCanonical', () => {
  it('joins the four product knobs', () => {
    expect(settingsCanonical({ codec: 'flac', layout: '7.1', sampleRate: 96000, preset: 'cinematic' })).toBe(
      'flac|7.1|96000|cinematic'
    );
  });

  it('changes when codec, layout, rate or preset changes', () => {
    const base = productSettingsOf(DEFAULT_OPTIONS);
    expect(settingsCanonical({ ...base, codec: 'wav' })).not.toBe(settingsCanonical(base));
    expect(settingsCanonical({ ...base, layout: '5.1' })).not.toBe(settingsCanonical(base));
    expect(settingsCanonical({ ...base, sampleRate: 48000 })).not.toBe(settingsCanonical(base));
    expect(settingsCanonical({ ...base, preset: 'dialogue' })).not.toBe(settingsCanonical(base));
  });

  it('ignores spatial and loudness knobs that are not part of the product', () => {
    const quiet = { ...DEFAULT_OPTIONS, surroundLevel: 0.1, targetLufs: -20 };
    const loud = { ...DEFAULT_OPTIONS, surroundLevel: 0.9, targetLufs: -12 };
    expect(settingsCanonical(productSettingsOf(quiet))).toBe(settingsCanonical(productSettingsOf(loud)));
  });
});

describe('hashFileIdentity', () => {
  it('is stable for the same bytes and settings', async () => {
    const bytes = new Uint8Array([1, 2, 3, 4]).buffer;
    const canonical = 'flac|7.1|96000|cinematic';
    expect(await hashFileIdentity(bytes, canonical)).toBe(await hashFileIdentity(bytes, canonical));
  });

  it('changes when the source bytes change', async () => {
    const canonical = 'flac|7.1|96000|cinematic';
    const left = await hashFileIdentity(new Uint8Array([1, 2, 3]).buffer, canonical);
    const right = await hashFileIdentity(new Uint8Array([1, 2, 4]).buffer, canonical);
    expect(left).not.toBe(right);
  });

  it('changes when the product settings change', async () => {
    const bytes = new Uint8Array([9, 8, 7]).buffer;
    const left = await hashFileIdentity(bytes, 'flac|7.1|96000|cinematic');
    const right = await hashFileIdentity(bytes, 'wav|7.1|96000|cinematic');
    expect(left).not.toBe(right);
    expect(left).toMatch(/^[0-9a-f]{64}$/);
  });
});

describe('newQueueUseId', () => {
  it('mints a distinct id per enqueue', () => {
    const first = newQueueUseId();
    const second = newQueueUseId();
    expect(first).toBeTruthy();
    expect(first).not.toBe(second);
    expect(entitlementKey(first, 'abc')).toBe(`${first}::abc`);
  });
});
