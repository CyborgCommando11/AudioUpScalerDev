import { describe, expect, it } from 'vitest';
import { decideCloudUpload } from './gates';

const ids = { queueUseId: 'use-1', fileIdentity: 'hash-1', byteLength: 2048 };

describe('decideCloudUpload', () => {
  it('refuses an unpaid upload', () => {
    expect(
      decideCloudUpload({
        ...ids,
        entitled: false,
        previewSeconds: 0,
        authenticated: true,
        configured: true,
      })
    ).toEqual({ allowed: false, reason: 'unpaid' });
  });

  it('allows a paid full render', () => {
    expect(
      decideCloudUpload({
        ...ids,
        entitled: true,
        previewSeconds: 0,
        authenticated: true,
        configured: true,
      })
    ).toEqual({ allowed: true, reason: 'paid' });
  });

  it('never allows preview bytes even when the file is paid', () => {
    expect(
      decideCloudUpload({
        ...ids,
        entitled: true,
        previewSeconds: 30,
        authenticated: true,
        configured: true,
      })
    ).toEqual({ allowed: false, reason: 'preview' });
  });

  it('fails closed without identity, auth, audio, or a configured backend', () => {
    expect(
      decideCloudUpload({
        entitled: true,
        previewSeconds: 0,
        authenticated: true,
        configured: true,
        byteLength: 2048,
      })
    ).toEqual({ allowed: false, reason: 'missing-identity' });

    expect(
      decideCloudUpload({
        ...ids,
        entitled: true,
        previewSeconds: 0,
        authenticated: false,
        configured: true,
      })
    ).toEqual({ allowed: false, reason: 'unauthenticated' });

    expect(
      decideCloudUpload({
        ...ids,
        entitled: true,
        previewSeconds: 0,
        authenticated: true,
        configured: false,
      })
    ).toEqual({ allowed: false, reason: 'not-configured' });

    expect(
      decideCloudUpload({
        ...ids,
        entitled: true,
        previewSeconds: 0,
        authenticated: true,
        configured: true,
        byteLength: 0,
      })
    ).toEqual({ allowed: false, reason: 'missing-audio' });
  });

  it('drops the paid and preview refusals once payments are disabled', () => {
    expect(
      decideCloudUpload({
        ...ids,
        entitled: false,
        previewSeconds: 30,
        authenticated: true,
        configured: true,
        paymentsEnabled: false,
      })
    ).toEqual({ allowed: true, reason: 'paid' });
  });

  it('still requires ownership and audio with payments disabled', () => {
    expect(
      decideCloudUpload({
        ...ids,
        entitled: true,
        previewSeconds: 0,
        authenticated: false,
        configured: true,
        paymentsEnabled: false,
      })
    ).toEqual({ allowed: false, reason: 'unauthenticated' });

    expect(
      decideCloudUpload({
        ...ids,
        byteLength: 0,
        entitled: true,
        previewSeconds: 0,
        authenticated: true,
        configured: true,
        paymentsEnabled: false,
      })
    ).toEqual({ allowed: false, reason: 'missing-audio' });
  });
});
