import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  canRememberFolder,
  filterLibraryTracks,
  libraryFileForQueue,
  LibraryFolderStore,
  libraryFolderStore as defaultStore,
  LibraryListing,
  LibraryTrack,
  listLibraryAudio,
  pickLibraryFolder,
  restoreFolderAccess,
} from '../lib/libraryFolder';

export type LibraryFolderPhase = 'unsupported' | 'empty' | 'prompt' | 'denied' | 'ready' | 'loading';

export interface UseLibraryFolderOptions {
  store?: LibraryFolderStore;
  picker?: Window['showDirectoryPicker'];
  supported?: boolean;
}

export function useLibraryFolder({
  store = defaultStore,
  picker,
  supported,
}: UseLibraryFolderOptions = {}) {
  const [available] = useState(() => {
    if (supported != null) return supported;
    return canRememberFolder(
      picker ?? (typeof window !== 'undefined' ? window.showDirectoryPicker : undefined)
    );
  });
  const [phase, setPhase] = useState<LibraryFolderPhase>(available ? 'loading' : 'unsupported');
  const [folderName, setFolderName] = useState<string | null>(null);
  const [listing, setListing] = useState<LibraryListing>({ tracks: [], skipped: 0, truncated: false });
  const [filter, setFilter] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleRef = useRef<FileSystemDirectoryHandle | null>(null);
  const storeRef = useRef(store);
  storeRef.current = store;

  const applyListing = useCallback(async (handle: FileSystemDirectoryHandle) => {
    const next = await listLibraryAudio(handle);
    setListing(next);
    setPhase('ready');
  }, []);

  useEffect(() => {
    if (!available) return;
    let cancelled = false;

    void (async () => {
      const remembered = await storeRef.current.get();
      if (cancelled) return;
      if (!remembered) {
        setPhase('empty');
        return;
      }

      handleRef.current = remembered.handle;
      setFolderName(remembered.name);

      const access = await restoreFolderAccess(remembered.handle);
      if (cancelled) return;
      if (!access.ready) {
        setPhase(access.state === 'denied' ? 'denied' : 'prompt');
        return;
      }

      try {
        await applyListing(remembered.handle);
      } catch (cause) {
        if (cancelled) return;
        setError(cause instanceof Error ? cause.message : 'Could not read that folder.');
        setPhase('prompt');
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [available, applyListing, store]);

  const pickFolder = useCallback(async () => {
    if (!available || busy) return;
    setBusy(true);
    setError(null);
    try {
      const result = await pickLibraryFolder(picker ?? window.showDirectoryPicker);
      if (result.status === 'cancelled') return;
      if (result.status !== 'picked' || !result.handle) {
        setError(result.error ?? 'This browser cannot remember a music folder.');
        return;
      }

      handleRef.current = result.handle;
      setListing({ tracks: [], skipped: 0, truncated: false });
      setFolderName(result.handle.name);
      const remembered = await storeRef.current.remember(result.handle);
      if (!remembered) {
        setError('This folder is available in this tab, but the browser could not remember it.');
      }
      try {
        await applyListing(result.handle);
      } catch (cause) {
        setListing({ tracks: [], skipped: 0, truncated: false });
        setPhase('empty');
        throw cause;
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not open that folder.');
    } finally {
      setBusy(false);
    }
  }, [available, busy, picker, applyListing]);

  const reopenFolder = useCallback(async () => {
    const handle = handleRef.current;
    if (!handle || busy) return;
    setBusy(true);
    setError(null);
    try {
      const access = await restoreFolderAccess(handle, { request: true });
      if (!access.ready) {
        setPhase(access.state === 'denied' ? 'denied' : 'prompt');
        setError(
          access.state === 'denied'
            ? 'This browser denied access to the remembered folder.'
            : 'Still waiting for folder permission.'
        );
        return;
      }
      setFolderName(handle.name);
      await applyListing(handle);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not re-open that folder.');
      setPhase('prompt');
    } finally {
      setBusy(false);
    }
  }, [applyListing, busy]);

  const forgetFolder = useCallback(async () => {
    handleRef.current = null;
    setFolderName(null);
    setListing({ tracks: [], skipped: 0, truncated: false });
    setFilter('');
    setError(null);
    setPhase(available ? 'empty' : 'unsupported');
    await storeRef.current.forget();
  }, [available]);

  const matchingTracks = useMemo(
    () => filterLibraryTracks(listing.tracks, filter),
    [filter, listing.tracks]
  );

  const filesToAdd = useCallback(
    (): File[] => matchingTracks.map((track: LibraryTrack) => libraryFileForQueue(track)),
    [matchingTracks]
  );

  return {
    available,
    phase,
    folderName,
    listing,
    matchingTracks,
    filter,
    setFilter,
    busy,
    error,
    pickFolder,
    reopenFolder,
    forgetFolder,
    filesToAdd,
  };
}
