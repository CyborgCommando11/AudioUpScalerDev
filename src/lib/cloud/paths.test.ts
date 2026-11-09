import { describe, expect, it } from 'vitest';
import { assertOwnedPath, cloudObjectPath, parseCloudPath, pathBelongsToUser, sanitizeFilename } from './paths';

describe('RLS-shaped cloud paths', () => {
  const userId = '11111111-2222-3333-4444-555555555555';

  it('puts user_id first so Storage RLS can match auth.uid()', () => {
    const path = cloudObjectPath(userId, 'use-abc', 'track 7.1.flac');
    expect(path).toBe(`${userId}/use-abc/track_7.1.flac`);
    expect(pathBelongsToUser(path, userId)).toBe(true);
    expect(pathBelongsToUser(path, 'other-user')).toBe(false);
    expect(parseCloudPath(path)).toEqual({
      userId,
      queueUseId: 'use-abc',
      filename: 'track_7.1.flac',
    });
  });

  it('strips path separators from filenames', () => {
    expect(sanitizeFilename('../../secret.wav')).toBe('secret.wav');
    expect(sanitizeFilename('a\\b/c.flac')).toBe('c.flac');
  });

  it('throws when a write path is not owned by the caller', () => {
    expect(() => assertOwnedPath(`${userId}/use-1/a.flac`, 'someone-else')).toThrow(/RLS/i);
    expect(() => assertOwnedPath(`${userId}/use-1/a.flac`, userId)).not.toThrow();
  });

  it('refuses to build a path without identity', () => {
    expect(() => cloudObjectPath('', 'use-1', 'a.flac')).toThrow(/user_id/i);
  });
});
