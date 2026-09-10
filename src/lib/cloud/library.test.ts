import { describe, expect, it } from 'vitest';
import { MemoryCloudBackend } from './backend';
import { CloudLibrary } from './library';
import { cloudObjectPath } from './paths';
import { CloudUploadInput, HOSTED_QUOTA_BYTES } from './types';

const USER = 'user-aaa';
const OTHER = 'user-bbb';

function paidInput(patch: Partial<CloudUploadInput> = {}): CloudUploadInput {
  const data = new Uint8Array([1, 2, 3, 4]).buffer;
  return {
    queueUseId: 'use-1',
    fileIdentity: 'hash-1',
    filename: 'track.flac',
    data,
    mimeType: 'audio/flac',
    previewSeconds: 0,
    entitled: true,
    ...patch,
  };
}

describe('CloudLibrary', () => {
  it('refuses unpaid audio before any backend write', async () => {
    const backend = new MemoryCloudBackend(USER);
    const library = new CloudLibrary(backend, { userId: USER, configured: true });
    const result = await library.upload({ ...paidInput(), entitled: false }, HOSTED_QUOTA_BYTES);
    expect(result.ok).toBe(false);
    expect(result.reason).toBe('unpaid');
    expect(await backend.list(USER)).toEqual([]);
  });

  it('uploads a paid full render under an RLS-shaped path', async () => {
    const backend = new MemoryCloudBackend(USER);
    const library = new CloudLibrary(backend, { userId: USER, configured: true });
    const result = await library.upload(paidInput(), HOSTED_QUOTA_BYTES);

    expect(result.ok).toBe(true);
    expect(result.object?.storagePath).toBe(cloudObjectPath(USER, 'use-1', 'track.flac'));
    expect(library.statusFor('use-1')).toBe('synced');
    expect((await library.quota(HOSTED_QUOTA_BYTES)).usedBytes).toBe(4);
  });

  it('does not upload preview bytes', async () => {
    const backend = new MemoryCloudBackend(USER);
    const library = new CloudLibrary(backend, { userId: USER, configured: true });
    const result = await library.upload({ ...paidInput(), previewSeconds: 30 }, HOSTED_QUOTA_BYTES);
    expect(result).toEqual({ ok: false, reason: 'preview' });
  });

  it('enforces RLS-shaped ownership on the memory backend', async () => {
    const backend = new MemoryCloudBackend(USER);
    await expect(
      backend.upload(
        OTHER,
        {
          queueUseId: 'use-x',
          fileIdentity: 'hash-x',
          storagePath: cloudObjectPath(USER, 'use-x', 'stolen.flac'),
          filename: 'stolen.flac',
          mimeType: 'audio/flac',
          byteSize: 4,
          createdAt: new Date().toISOString(),
        },
        new Uint8Array([9, 9, 9, 9]).buffer
      )
    ).rejects.toThrow(/RLS/i);

    const library = new CloudLibrary(backend, { userId: USER, configured: true });
    await library.upload(paidInput(), HOSTED_QUOTA_BYTES);
    expect(await backend.list(OTHER)).toEqual([]);
    expect(await backend.list(USER)).toHaveLength(1);
  });

  it('refuses an upload that would exceed quota', async () => {
    const backend = new MemoryCloudBackend(USER);
    const library = new CloudLibrary(backend, { userId: USER, configured: true });
    const result = await library.upload(paidInput(), 2);
    expect(result).toEqual({ ok: false, reason: 'quota' });
  });

  it('clears a previous user\'s sync status on refresh', async () => {
    const first = new MemoryCloudBackend(USER);
    const library = new CloudLibrary(first, { userId: USER, configured: true });
    await library.upload(paidInput(), HOSTED_QUOTA_BYTES);
    expect(library.statusFor('use-1')).toBe('synced');

    const second = new MemoryCloudBackend(OTHER);
    library.configure(second, { userId: OTHER, configured: true });
    await library.refresh();
    expect(library.statusFor('use-1')).toBe('idle');
    expect(library.objectFor('use-1')).toBeUndefined();
  });

  it('removes a synced object', async () => {
    const backend = new MemoryCloudBackend(USER);
    const library = new CloudLibrary(backend, { userId: USER, configured: true });
    await library.upload(paidInput(), HOSTED_QUOTA_BYTES);
    await library.remove('use-1');
    expect(library.statusFor('use-1')).toBe('idle');
    expect(await backend.list(USER)).toEqual([]);
  });
});
