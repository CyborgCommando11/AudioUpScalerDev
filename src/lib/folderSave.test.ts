import { describe, expect, it, vi } from 'vitest';
import { canSaveToFolder, sanitiseDownloadName, saveToFolder, uniqueDownloadName } from './folderSave';

describe('folder save', () => {
  it('reports when a directory picker is missing', () => {
    expect(canSaveToFolder(undefined)).toBe(false);
    expect(canSaveToFolder(() => Promise.reject(new Error('no')))).toBe(true);
  });

  it('strips path separators from download names', () => {
    expect(sanitiseDownloadName('../../x<>.wav')).toBe('x__.wav');
    expect(sanitiseDownloadName('album/track.flac')).toBe('track.flac');
  });

  it('disambiguates colliding download names', () => {
    const used = new Set<string>();
    expect(uniqueDownloadName('Album – live.flac', used)).toBe('Album – live.flac');
    expect(uniqueDownloadName('Album – live.flac', used)).toBe('Album – live (2).flac');
    expect(uniqueDownloadName('Album – live.flac', used)).toBe('Album – live (3).flac');
  });

  it('writes each file into the picked directory', async () => {
    const writes: Array<{ name: string; bytes: number }> = [];
    const picker = vi.fn(async () => ({
      getFileHandle: async (name: string) => ({
        createWritable: async () => ({
          write: async (data: BufferSource) => {
            const size = data instanceof ArrayBuffer ? data.byteLength : data.byteLength;
            writes.push({ name, bytes: size });
          },
          close: async () => undefined,
        }),
      }),
    }));

    const result = await saveToFolder(
      [{ filename: 'a.flac', data: new Uint8Array([1, 2, 3]) }],
      picker as unknown as Window['showDirectoryPicker']
    );

    expect(result).toEqual({ status: 'saved', count: 1, remaining: [] });
    expect(writes).toEqual([{ name: 'a.flac', bytes: 3 }]);
  });

  it('treats a dismissed picker as cancelled', async () => {
    const picker = vi.fn(async () => {
      const error = new DOMException('The user aborted a request.', 'AbortError');
      throw error;
    });

    const result = await saveToFolder(
      [{ filename: 'a.flac', data: new ArrayBuffer(1) }],
      picker as unknown as Window['showDirectoryPicker']
    );

    expect(result.status).toBe('cancelled');
    expect(result.count).toBe(0);
  });

  it('does not download when the picker throws a non-abort error', async () => {
    const picker = vi.fn(async () => {
      throw new Error('security error');
    });

    const result = await saveToFolder(
      [{ filename: 'a.flac', data: new ArrayBuffer(1) }],
      picker as unknown as Window['showDirectoryPicker']
    );

    expect(result.status).toBe('failed');
    expect(result.count).toBe(0);
    expect(result.remaining).toHaveLength(1);
  });
});
