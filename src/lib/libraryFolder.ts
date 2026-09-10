import { isAudioFile } from '../audio/files';

export const LIBRARY_FOLDER_ID = 'music';
export const LIBRARY_SCAN_DEPTH = 1;
export const MAX_LIBRARY_TRACKS = 500;

const DB_NAME = 'audio-upscaler-library';
const DB_VERSION = 1;
const STORE = 'folders';

export type FolderPickStatus = 'picked' | 'cancelled' | 'unsupported' | 'failed';

export interface FolderPickResult {
  status: FolderPickStatus;
  handle?: FileSystemDirectoryHandle;
  error?: string;
}

export interface LibraryFolderRecord {
  id: string;
  name: string;
  rememberedAt: number;
  handle: FileSystemDirectoryHandle;
}

export interface LibraryTrack {
  relativePath: string;
  file: File;
}

export interface LibraryListing {
  tracks: LibraryTrack[];
  skipped: number;
  truncated: boolean;
}

function promisify<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('IndexedDB request failed'));
  });
}

export function canRememberFolder(
  picker: unknown = typeof window !== 'undefined' ? window.showDirectoryPicker : undefined
): boolean {
  return typeof picker === 'function';
}

export async function queryHandlePermission(
  handle: FileSystemHandle,
  mode: 'read' | 'readwrite' = 'read'
): Promise<PermissionState> {
  if (typeof handle.queryPermission !== 'function') return 'granted';
  try {
    return await handle.queryPermission({ mode });
  } catch {
    return 'prompt';
  }
}

export async function requestHandlePermission(
  handle: FileSystemHandle,
  mode: 'read' | 'readwrite' = 'read'
): Promise<PermissionState> {
  if (typeof handle.requestPermission !== 'function') return 'granted';
  try {
    return await handle.requestPermission({ mode });
  } catch {
    return 'denied';
  }
}

/**
 * Chrome persists directory handles in IndexedDB, but a later visit still
 * needs queryPermission / requestPermission (the latter from a user gesture)
 * before entries() is allowed again.
 */
export async function restoreFolderAccess(
  handle: FileSystemHandle,
  options: { request?: boolean } = {}
): Promise<{ state: PermissionState; ready: boolean }> {
  const queried = await queryHandlePermission(handle);
  if (queried === 'granted') return { state: 'granted', ready: true };
  if (queried === 'denied') return { state: 'denied', ready: false };
  if (!options.request) return { state: 'prompt', ready: false };

  const next = await requestHandlePermission(handle);
  return { state: next, ready: next === 'granted' };
}

export async function pickLibraryFolder(
  picker: Window['showDirectoryPicker'] | undefined = typeof window !== 'undefined'
    ? window.showDirectoryPicker
    : undefined
): Promise<FolderPickResult> {
  if (typeof picker !== 'function') return { status: 'unsupported' };

  try {
    const handle = await picker.call(window, {
      id: 'audioupscaler-library',
      mode: 'read',
      startIn: 'music',
    });
    return { status: 'picked', handle };
  } catch (error) {
    const name = error instanceof DOMException ? error.name : '';
    if (name === 'AbortError' || name === 'NotAllowedError') {
      return { status: 'cancelled' };
    }
    return {
      status: 'failed',
      error: error instanceof Error ? error.message : 'Could not open that folder.',
    };
  }
}

function shouldSkipName(name: string): boolean {
  return name.startsWith('.') || name === 'node_modules';
}

async function collectTracks(
  directory: FileSystemDirectoryHandle,
  prefix: string,
  depth: number,
  listing: LibraryListing
): Promise<void> {
  if (listing.truncated) return;

  for await (const [name, entry] of directory.entries()) {
    if (listing.truncated) return;
    if (shouldSkipName(name)) continue;

    if (entry.kind === 'file') {
      let file: File;
      try {
        file = await (entry as FileSystemFileHandle).getFile();
      } catch {
        listing.skipped += 1;
        continue;
      }
      if (!isAudioFile(file)) {
        listing.skipped += 1;
        continue;
      }
      if (listing.tracks.length >= MAX_LIBRARY_TRACKS) {
        listing.truncated = true;
        return;
      }
      listing.tracks.push({
        relativePath: prefix ? `${prefix}/${name}` : name,
        file,
      });
      continue;
    }

    if (entry.kind === 'directory' && depth < LIBRARY_SCAN_DEPTH) {
      await collectTracks(entry as FileSystemDirectoryHandle, prefix ? `${prefix}/${name}` : name, depth + 1, listing);
    }
  }
}

/** Root of the folder plus one album / artist subfolder level. */
export async function listLibraryAudio(
  directory: FileSystemDirectoryHandle
): Promise<LibraryListing> {
  const listing: LibraryListing = { tracks: [], skipped: 0, truncated: false };
  await collectTracks(directory, '', 0, listing);
  listing.tracks.sort((a, b) => a.relativePath.localeCompare(b.relativePath));
  return listing;
}

export function filterLibraryTracks(tracks: LibraryTrack[], query: string): LibraryTrack[] {
  const needle = query.trim().toLowerCase();
  if (!needle) return tracks;
  return tracks.filter((track) => track.relativePath.toLowerCase().includes(needle));
}

/**
 * Queue display names keep the album folder so two `01.flac` files do not
 * collide on download or save-to-folder. `sanitiseDownloadName` still strips
 * remaining path separators.
 */
export function libraryFileForQueue(track: LibraryTrack): File {
  const name = track.relativePath.includes('/')
    ? track.relativePath.replace(/\//g, ' – ')
    : track.file.name;
  return new File([track.file], name, {
    type: track.file.type,
    lastModified: track.file.lastModified,
  });
}

/**
 * Remembers one music-library directory handle so a later visit can reopen it
 * without the full picker. Audio bytes are not stored here — only the handle.
 */
export class LibraryFolderStore {
  private connection: Promise<IDBDatabase> | null = null;
  /** Live handle for this tab. IndexedDB structured clone drops methods; Chrome does not. */
  private session: LibraryFolderRecord | null = null;

  constructor(
    private readonly factory: IDBFactory | undefined = typeof indexedDB === 'undefined'
      ? undefined
      : indexedDB
  ) {}

  get isAvailable(): boolean {
    return Boolean(this.factory);
  }

  private open(): Promise<IDBDatabase> {
    if (!this.factory) return Promise.reject(new Error('IndexedDB is unavailable'));
    if (this.connection) return this.connection;

    this.connection = new Promise((resolve, reject) => {
      const request = this.factory!.open(DB_NAME, DB_VERSION);

      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(STORE)) {
          db.createObjectStore(STORE, { keyPath: 'id' });
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => {
        this.connection = null;
        reject(request.error ?? new Error('Could not open IndexedDB'));
      };
    });

    return this.connection;
  }

  private async transact<T>(
    mode: IDBTransactionMode,
    run: (store: IDBObjectStore) => Promise<T>
  ): Promise<T | null> {
    try {
      const db = await this.open();
      return await run(db.transaction(STORE, mode).objectStore(STORE));
    } catch {
      return null;
    }
  }

  async remember(handle: FileSystemDirectoryHandle): Promise<LibraryFolderRecord | null> {
    const row: LibraryFolderRecord = {
      id: LIBRARY_FOLDER_ID,
      name: handle.name,
      rememberedAt: Date.now(),
      handle,
    };

    const stored = await this.transact('readwrite', async (store) => {
      await promisify(store.put(row));
      return row;
    });

    this.session = row;
    return stored ? row : null;
  }

  async get(): Promise<LibraryFolderRecord | null> {
    if (this.session) return this.session;

    const stored =
      (await this.transact('readonly', (store) =>
        promisify<LibraryFolderRecord | undefined>(store.get(LIBRARY_FOLDER_ID))
      )) ?? null;

    this.session = stored;
    return stored;
  }

  async forget(): Promise<void> {
    this.session = null;
    await this.transact('readwrite', (store) => promisify(store.delete(LIBRARY_FOLDER_ID)));
  }
}

export const libraryFolderStore = new LibraryFolderStore();
