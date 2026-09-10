import { IDBFactory } from 'fake-indexeddb';
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { LibraryFolder } from './LibraryFolder';
import { LibraryFolderStore } from '../lib/libraryFolder';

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

function renderLibrary(options: {
  onFiles?: (files: File[]) => void;
  handle?: FileSystemDirectoryHandle;
  picker?: Window['showDirectoryPicker'];
  supported?: boolean;
  store?: LibraryFolderStore;
}) {
  const store = options.store ?? new LibraryFolderStore(new IDBFactory());
  const onFiles = vi.fn<(files: File[]) => void>(options.onFiles);
  const picker =
    options.picker ??
    (options.handle
      ? (async () => options.handle!) as Window['showDirectoryPicker']
      : undefined);

  const view = render(
    <LibraryFolder
      onFiles={onFiles}
      store={store}
      picker={picker}
      supported={options.supported ?? true}
    />
  );

  return { ...view, onFiles, store };
}

describe('LibraryFolder', () => {
  it('hides itself when File System Access is missing', () => {
    renderLibrary({ supported: false });
    expect(screen.queryByText('Music folder')).not.toBeInTheDocument();
  });

  it('lets the user pick a folder and add filtered audio to the queue', async () => {
    const handle = directoryHandle('Music', {
      'song.wav': fileHandle(audioFile('song.wav', 'audio/wav')),
      'notes.txt': fileHandle(new File(['x'], 'notes.txt', { type: 'text/plain' })),
      Album: directoryHandle('Album', {
        'live.flac': fileHandle(audioFile('live.flac', 'audio/flac')),
      }),
    });

    const { onFiles } = renderLibrary({ handle });

    fireEvent.click(await screen.findByRole('button', { name: 'Choose music folder' }));

    expect(await screen.findByText('song.wav')).toBeInTheDocument();
    expect(screen.getByText('Album/live.flac')).toBeInTheDocument();
    expect(screen.getByText(/skipped 1 non-audio/)).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Filter remembered folder tracks'), {
      target: { value: 'album' },
    });

    expect(screen.queryByText('song.wav')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Add 1 to queue' }));

    expect(onFiles).toHaveBeenCalledTimes(1);
    const added = onFiles.mock.calls[0][0] as File[];
    expect(added.map((file) => file.name)).toEqual(['Album – live.flac']);
  });

  it('restores a remembered folder that still has permission', async () => {
    const store = new LibraryFolderStore(new IDBFactory());
    const handle = directoryHandle('Music', {
      'keep.mp3': fileHandle(audioFile('keep.mp3')),
    });
    await store.remember(handle);

    renderLibrary({ store, supported: true });

    expect(await screen.findByText('keep.mp3')).toBeInTheDocument();
    expect(screen.getByText('Music')).toBeInTheDocument();
  });

  it('asks for a click when the stored handle needs permission', async () => {
    const store = new LibraryFolderStore(new IDBFactory());
    const permission = { current: 'prompt' as PermissionState };
    const handle = directoryHandle(
      'Music',
      { 'keep.mp3': fileHandle(audioFile('keep.mp3')) },
      permission
    );
    await store.remember(handle);

    renderLibrary({ store });

    fireEvent.click(await screen.findByRole('button', { name: 'Re-open Music' }));

    expect(await screen.findByText('keep.mp3')).toBeInTheDocument();
    expect(permission.current).toBe('granted');
  });

  it('forgets the stored handle', async () => {
    const store = new LibraryFolderStore(new IDBFactory());
    await store.remember(
      directoryHandle('Music', { 'keep.mp3': fileHandle(audioFile('keep.mp3')) })
    );

    renderLibrary({ store });
    expect(await screen.findByText('keep.mp3')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Forget' }));

    expect(await screen.findByRole('button', { name: 'Choose music folder' })).toBeInTheDocument();
    await waitFor(async () => {
      expect(await store.get()).toBeNull();
    });
  });
});
