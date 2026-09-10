import { IDBFactory } from 'fake-indexeddb';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  canRememberFolder,
  filterLibraryTracks,
  LIBRARY_FOLDER_ID,
  libraryFileForQueue,
  LibraryFolderStore,
  listLibraryAudio,
  MAX_LIBRARY_TRACKS,
  pickLibraryFolder,
  restoreFolderAccess,
} from './libraryFolder';

function audioFile(name: string, type = 'audio/mpeg'): File {
  return new File(['sound'], name, { type });
}

function fileHandle(file: File): FileSystemFileHandle {
  return {
    kind: 'file',
    name: file.name,
    getFile: async () => file,
    isSameEntry: async () => false,
  } as unknown as FileSystemFileHandle;
}

function directoryHandle(
  name: string,
  children: Record<string, FileSystemFileHandle | FileSystemDirectoryHandle>,
  permission: { current: PermissionState } = { current: 'granted' }
): FileSystemDirectoryHandle {
  return {
    kind: 'directory',
    name,
    isSameEntry: async () => false,
    queryPermission: async () => permission.current,
    requestPermission: async () => {
      if (permission.current === 'denied') return 'denied';
      permission.current = 'granted';
      return 'granted';
    },
    async *entries() {
      for (const [childName, child] of Object.entries(children)) {
        yield [childName, child] as [string, FileSystemHandle];
      }
    },
  } as unknown as FileSystemDirectoryHandle;
}

describe('canRememberFolder', () => {
  it('reports when a directory picker is missing', () => {
    expect(canRememberFolder(undefined)).toBe(false);
    expect(canRememberFolder(() => Promise.reject(new Error('no')))).toBe(true);
  });
});

describe('restoreFolderAccess', () => {
  it('is ready when the stored handle already has permission', async () => {
    const handle = directoryHandle('Music', {}, { current: 'granted' });
    await expect(restoreFolderAccess(handle)).resolves.toEqual({ state: 'granted', ready: true });
  });

  it('needs a user gesture when permission is prompt', async () => {
    const handle = directoryHandle('Music', {}, { current: 'prompt' });
    await expect(restoreFolderAccess(handle)).resolves.toEqual({ state: 'prompt', ready: false });
  });

  it('reopens the folder after requestPermission from a gesture', async () => {
    const permission = { current: 'prompt' as PermissionState };
    const handle = directoryHandle('Music', {}, permission);

    await expect(restoreFolderAccess(handle, { request: true })).resolves.toEqual({
      state: 'granted',
      ready: true,
    });
    expect(permission.current).toBe('granted');
  });

  it('stays closed when the browser denies the handle', async () => {
    const handle = directoryHandle('Music', {}, { current: 'denied' });
    await expect(restoreFolderAccess(handle, { request: true })).resolves.toEqual({
      state: 'denied',
      ready: false,
    });
  });

  it('treats a handle without permission methods as already granted', async () => {
    const handle = { kind: 'directory', name: 'Music' } as FileSystemDirectoryHandle;
    await expect(restoreFolderAccess(handle)).resolves.toEqual({ state: 'granted', ready: true });
  });
});

describe('LibraryFolderStore', () => {
  let store: LibraryFolderStore;

  beforeEach(() => {
    store = new LibraryFolderStore(new IDBFactory());
  });

  it('persists folder identity so a later visit can load it', async () => {
    const factory = new IDBFactory();
    const writer = new LibraryFolderStore(factory);
    const handle = { kind: 'directory', name: 'Music' } as FileSystemDirectoryHandle;

    const remembered = await writer.remember(handle);
    expect(remembered?.id).toBe(LIBRARY_FOLDER_ID);
    expect(remembered?.name).toBe('Music');

    const reader = new LibraryFolderStore(factory);
    const restored = await reader.get();
    expect(restored?.id).toBe(LIBRARY_FOLDER_ID);
    expect(restored?.name).toBe('Music');
    expect(restored?.handle.name).toBe('Music');
    expect(restored?.handle.kind).toBe('directory');
  });

  it('keeps the live handle in this tab so permission methods still work', async () => {
    const handle = directoryHandle('Music', {
      'track.flac': fileHandle(audioFile('track.flac', 'audio/flac')),
    });

    await store.remember(handle);
    const restored = await store.get();
    expect(restored?.handle).toBe(handle);
    await expect(restoreFolderAccess(restored!.handle)).resolves.toEqual({
      state: 'granted',
      ready: true,
    });
  });

  it('replaces the previous folder when a new one is remembered', async () => {
    await store.remember(directoryHandle('Old', {}));
    await store.remember(directoryHandle('New', {}));

    const restored = await store.get();
    expect(restored?.name).toBe('New');
  });

  it('forgets the stored handle', async () => {
    await store.remember(directoryHandle('Music', {}));
    await store.forget();
    await expect(store.get()).resolves.toBeNull();
  });
});

describe('listLibraryAudio', () => {
  it('keeps audio in the folder and one album subfolder, skipping other files', async () => {
    const listing = await listLibraryAudio(
      directoryHandle('Music', {
        'song.wav': fileHandle(audioFile('song.wav', 'audio/wav')),
        'notes.txt': fileHandle(new File(['x'], 'notes.txt', { type: 'text/plain' })),
        Album: directoryHandle('Album', {
          'live.flac': fileHandle(audioFile('live.flac', 'audio/flac')),
          cover: fileHandle(new File(['png'], 'cover.png', { type: 'image/png' })),
        }),
        Nested: directoryHandle('Nested', {
          Deep: directoryHandle('Deep', {
            'too-deep.mp3': fileHandle(audioFile('too-deep.mp3')),
          }),
        }),
        '.hidden.mp3': fileHandle(audioFile('.hidden.mp3')),
      })
    );

    expect(listing.tracks.map((track) => track.relativePath)).toEqual(['Album/live.flac', 'song.wav']);
    expect(listing.skipped).toBe(2);
    expect(listing.truncated).toBe(false);
  });

  it('skips an unreadable file and still lists the rest', async () => {
    const listing = await listLibraryAudio(
      directoryHandle('Music', {
        'locked.flac': {
          kind: 'file',
          name: 'locked.flac',
          getFile: async () => {
            throw new DOMException('Permission denied', 'NotAllowedError');
          },
          isSameEntry: async () => false,
        } as unknown as FileSystemFileHandle,
        'ok.wav': fileHandle(audioFile('ok.wav', 'audio/wav')),
      })
    );

    expect(listing.tracks.map((track) => track.relativePath)).toEqual(['ok.wav']);
    expect(listing.skipped).toBe(1);
  });

  it('accepts containers the browser leaves without a MIME type', async () => {
    const listing = await listLibraryAudio(
      directoryHandle('Music', {
        'concert.m4a': fileHandle(new File(['x'], 'concert.m4a', { type: '' })),
      })
    );

    expect(listing.tracks).toHaveLength(1);
    expect(listing.tracks[0].file.name).toBe('concert.m4a');
  });
});

describe('filterLibraryTracks', () => {
  const tracks = [
    { relativePath: 'song.wav', file: audioFile('song.wav', 'audio/wav') },
    { relativePath: 'Album/live.flac', file: audioFile('live.flac', 'audio/flac') },
  ];

  it('filters by relative path, case-insensitively', () => {
    expect(filterLibraryTracks(tracks, 'ALBUM').map((track) => track.relativePath)).toEqual([
      'Album/live.flac',
    ]);
    expect(filterLibraryTracks(tracks, '  ')).toEqual(tracks);
  });
});

describe('libraryFileForQueue', () => {
  it('keeps album folders in the queued filename', () => {
    const file = audioFile('live.flac', 'audio/flac');
    const queued = libraryFileForQueue({ relativePath: 'Album/live.flac', file });
    expect(queued.name).toBe('Album – live.flac');
    expect(queued.type).toBe('audio/flac');
  });
});

describe('pickLibraryFolder', () => {
  it('returns unsupported when the picker is missing', async () => {
    await expect(pickLibraryFolder(undefined)).resolves.toEqual({ status: 'unsupported' });
  });

  it('returns the handle from showDirectoryPicker', async () => {
    const handle = directoryHandle('Music', {});
    const picker = vi.fn(async () => handle);

    await expect(
      pickLibraryFolder(picker as unknown as Window['showDirectoryPicker'])
    ).resolves.toEqual({ status: 'picked', handle });
    expect(picker).toHaveBeenCalledWith({
      id: 'audioupscaler-library',
      mode: 'read',
      startIn: 'music',
    });
  });

  it('treats a dismissed picker as cancelled', async () => {
    const picker = vi.fn(async () => {
      throw new DOMException('The user aborted a request.', 'AbortError');
    });

    await expect(
      pickLibraryFolder(picker as unknown as Window['showDirectoryPicker'])
    ).resolves.toEqual({ status: 'cancelled' });
  });
});

describe('MAX_LIBRARY_TRACKS', () => {
  it('is a finite scan cap so huge libraries cannot stall the tab', () => {
    expect(MAX_LIBRARY_TRACKS).toBeGreaterThan(0);
    expect(MAX_LIBRARY_TRACKS).toBeLessThanOrEqual(2000);
  });
});
