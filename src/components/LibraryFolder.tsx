import { FolderOpen, Library, Plus, RotateCcw, Trash2 } from 'lucide-react';
import { LibraryFolderStore } from '../lib/libraryFolder';
import { useLibraryFolder } from '../hooks/useLibraryFolder';

interface LibraryFolderProps {
  onFiles: (files: File[]) => void;
  disabled?: boolean;
  store?: LibraryFolderStore;
  picker?: Window['showDirectoryPicker'];
  supported?: boolean;
}

export function LibraryFolder({
  onFiles,
  disabled = false,
  store,
  picker,
  supported,
}: LibraryFolderProps) {
  const library = useLibraryFolder({ store, picker, supported });

  if (!library.available || library.phase === 'unsupported') return null;

  const addMatching = () => {
    const files = library.filesToAdd();
    if (files.length > 0) onFiles(files);
  };

  return (
    <div className="mt-5 rounded-2xl border border-white/10 bg-white/[0.03] px-4 py-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-100">
            <Library className="h-4 w-4 text-cyan-300" />
            Music folder
          </h3>
          <p className="mt-1 max-w-xl text-xs leading-relaxed text-slate-500">
            Remember a library directory in this browser. A later visit can re-open it without the
            full picker when permission is still granted. Audio never leaves the device.
          </p>
        </div>

        {library.folderName && (
          <span className="chip border-cyan-400/25 bg-cyan-400/10 text-cyan-100">
            <FolderOpen className="h-3.5 w-3.5" />
            {library.folderName}
          </span>
        )}
      </div>

      {library.phase === 'loading' && (
        <p className="mt-3 text-xs text-slate-500">Looking for a remembered folder…</p>
      )}

      {library.phase === 'empty' && (
        <button
          type="button"
          disabled={disabled || library.busy}
          onClick={() => void library.pickFolder()}
          className="mt-4 flex items-center gap-2 rounded-xl border border-white/15 px-4 py-2.5 text-sm font-medium text-slate-200 transition-colors hover:border-cyan-400/40 hover:text-white disabled:opacity-40"
        >
          <FolderOpen className="h-4 w-4" />
          Choose music folder
        </button>
      )}

      {(library.phase === 'prompt' || library.phase === 'denied') && (
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <p className="w-full text-xs text-slate-400">
            {library.phase === 'denied'
              ? `Access to “${library.folderName ?? 'Music'}” was denied. Choose the folder again, or forget it.`
              : `Remembered “${library.folderName ?? 'Music'}”. This browser needs a click to re-open it.`}
          </p>
          {library.phase === 'prompt' && (
            <button
              type="button"
              disabled={disabled || library.busy}
              onClick={() => void library.reopenFolder()}
              className="flex items-center gap-2 rounded-xl bg-cyan-400/90 px-4 py-2 text-sm font-semibold text-slate-950 transition-colors hover:bg-cyan-300 disabled:opacity-40"
            >
              <RotateCcw className="h-4 w-4" />
              Re-open {library.folderName ?? 'folder'}
            </button>
          )}
          <button
            type="button"
            disabled={disabled || library.busy}
            onClick={() => void library.pickFolder()}
            className="flex items-center gap-2 rounded-xl border border-white/15 px-4 py-2 text-sm font-medium text-slate-200 transition-colors hover:border-white/30 disabled:opacity-40"
          >
            <FolderOpen className="h-4 w-4" />
            Choose a different folder
          </button>
          <button
            type="button"
            disabled={library.busy}
            onClick={() => void library.forgetFolder()}
            className="flex items-center gap-2 rounded-xl border border-white/10 px-4 py-2 text-sm font-medium text-slate-400 transition-colors hover:border-rose-400/40 hover:text-rose-200 disabled:opacity-40"
          >
            <Trash2 className="h-4 w-4" />
            Forget
          </button>
        </div>
      )}

      {library.phase === 'ready' && (
        <div className="mt-4 space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="search"
              value={library.filter}
              onChange={(event) => library.setFilter(event.target.value)}
              placeholder="Filter tracks…"
              aria-label="Filter remembered folder tracks"
              disabled={disabled}
              className="min-w-[12rem] flex-1 rounded-xl border border-white/10 bg-surface-800 px-3 py-2 text-sm text-slate-100 placeholder:text-slate-500"
            />
            <button
              type="button"
              disabled={disabled || library.busy || library.matchingTracks.length === 0}
              onClick={addMatching}
              className="flex items-center gap-2 rounded-xl bg-cyan-400/90 px-4 py-2 text-sm font-semibold text-slate-950 transition-colors hover:bg-cyan-300 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <Plus className="h-4 w-4" />
              Add {library.matchingTracks.length} to queue
            </button>
            <button
              type="button"
              disabled={disabled || library.busy}
              onClick={() => void library.pickFolder()}
              className="rounded-xl border border-white/15 px-3 py-2 text-sm text-slate-300 transition-colors hover:border-white/30"
            >
              Change
            </button>
            <button
              type="button"
              disabled={library.busy}
              onClick={() => void library.forgetFolder()}
              className="rounded-xl border border-white/10 px-3 py-2 text-sm text-slate-400 transition-colors hover:border-rose-400/40 hover:text-rose-200"
            >
              Forget
            </button>
          </div>

          <p className="text-xs text-slate-500">
            {library.listing.tracks.length} audio file
            {library.listing.tracks.length === 1 ? '' : 's'} in this folder and one album level
            {library.listing.skipped > 0
              ? ` · skipped ${library.listing.skipped} non-audio`
              : ''}
            {library.listing.truncated ? ' · showing the first 500' : ''}
          </p>

          {library.matchingTracks.length === 0 ? (
            <p className="text-xs text-slate-500">No tracks match that filter.</p>
          ) : (
            <ul className="scrollbar-thin max-h-48 space-y-1 overflow-y-auto text-xs text-slate-300">
              {library.matchingTracks.map((track) => (
                <li key={track.relativePath} className="truncate rounded-lg px-2 py-1 hover:bg-white/5">
                  {track.relativePath}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {library.error && <p className="mt-3 text-xs text-amber-300/90">{library.error}</p>}
    </div>
  );
}
