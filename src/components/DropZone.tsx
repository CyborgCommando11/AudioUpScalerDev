import { useCallback, useEffect, useRef, useState, type MouseEvent } from 'react';
import { FileAudio, UploadCloud } from 'lucide-react';
import { isAudioFile } from '../audio/files';

interface DropZoneProps {
  onFiles: (files: File[]) => void;
  disabled?: boolean;
}

export function DropZone({ onFiles, disabled = false }: DropZoneProps) {
  const [isDragging, setIsDragging] = useState(false);
  const [rejected, setRejected] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  const accept = useCallback(
    (files: FileList | null) => {
      if (!files || files.length === 0) return;

      const all = Array.from(files);
      const audio = all.filter(isAudioFile);

      setRejected(all.length - audio.length);
      if (audio.length > 0) onFiles(audio);
    },
    [onFiles]
  );

  useEffect(() => {
    const preventNavigation = (event: DragEvent) => {
      event.preventDefault();
    };

    window.addEventListener('dragover', preventNavigation);
    window.addEventListener('drop', preventNavigation);
    return () => {
      window.removeEventListener('dragover', preventNavigation);
      window.removeEventListener('drop', preventNavigation);
    };
  }, []);

  const openPicker = useCallback(
    (event: MouseEvent<HTMLButtonElement>) => {
      event.preventDefault();
      event.stopPropagation();
      if (!disabled) inputRef.current?.click();
    },
    [disabled]
  );

  return (
    <div>
      <button
        type="button"
        disabled={disabled}
        aria-label="Add audio files. Press Enter or Space to browse, or drop files here."
        onClick={openPicker}
        onDragOver={(event) => {
          event.preventDefault();
          if (!disabled) setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={(event) => {
          event.preventDefault();
          event.stopPropagation();
          setIsDragging(false);
          if (!disabled) accept(event.dataTransfer.files);
        }}
        className={`group relative flex w-full cursor-pointer flex-col items-center justify-center gap-3 rounded-2xl border-2 border-dashed px-6 py-12 text-center transition-all ${
          disabled
            ? 'cursor-not-allowed border-white/10 bg-white/[0.02] opacity-60'
            : isDragging
              ? 'border-cyan-400 bg-cyan-400/10 shadow-[0_0_40px_-12px_rgba(34,211,238,0.6)]'
              : 'border-white/15 bg-white/[0.03] hover:border-cyan-400/50 hover:bg-white/[0.06]'
        }`}
      >
        <div className="relative">
          {isDragging && (
            <span className="absolute inset-0 animate-pulse-ring rounded-full bg-cyan-400/30" />
          )}
          <div className="relative flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-cyan-500/20 to-violet-500/20 ring-1 ring-white/10">
            {isDragging ? (
              <FileAudio className="h-7 w-7 text-cyan-300" />
            ) : (
              <UploadCloud className="h-7 w-7 text-slate-300 transition-colors group-hover:text-cyan-300" />
            )}
          </div>
        </div>

        <div>
          <p className="text-base font-semibold text-slate-100">
            {isDragging ? 'Drop to add to the queue' : 'Drop audio files here'}
          </p>
          <p className="mt-1 text-sm text-slate-400">
            or <span className="font-medium text-cyan-300">browse your library</span> — keyboard
            Enter / Space opens the picker. MP3, WAV, FLAC, M4A, OGG, Opus and more
          </p>
        </div>
      </button>

      <input
        ref={inputRef}
        type="file"
        className="hidden"
        accept="audio/*,.flac,.m4a,.opus,.wma,.aiff"
        multiple
        disabled={disabled}
        tabIndex={-1}
        aria-hidden
        onClick={(event) => event.stopPropagation()}
        onChange={(event) => {
          event.stopPropagation();
          accept(event.target.files);
          event.target.value = '';
        }}
      />

      {rejected > 0 && (
        <p className="mt-2 text-xs text-amber-300/90">
          Skipped {rejected} file{rejected === 1 ? '' : 's'} that {rejected === 1 ? 'is' : 'are'} not
          audio.
        </p>
      )}
    </div>
  );
}
