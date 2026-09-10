import { useCallback, useEffect, useRef, useState } from 'react';
import { Pause, Play, RotateCcw } from 'lucide-react';
import { Waveform } from './Waveform';
import { formatDuration } from '../audio/format';

type Source = 'original' | 'processed' | 'alternate';

interface ComparePlayerProps {
  originalUrl: string;
  processedUrl: string;
  originalPeaks: number[];
  processedPeaks: number[];
  processedLabel?: string;
  alternateUrl?: string;
  alternatePeaks?: number[];
  alternateLabel?: string;
}

export function ComparePlayer({
  originalUrl,
  processedUrl,
  originalPeaks,
  processedPeaks,
  processedLabel = 'Processed',
  alternateUrl,
  alternatePeaks = [],
  alternateLabel = 'Snapshot B',
}: ComparePlayerProps) {
  const audioRef = useRef<HTMLAudioElement>(null);
  const [source, setSource] = useState<Source>('processed');
  const [isPlaying, setIsPlaying] = useState(false);
  const [position, setPosition] = useState(0);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [error, setError] = useState<string | null>(null);

  const sources: Record<Source, { url: string; peaks: number[]; label: string }> = {
    original: { url: originalUrl, peaks: originalPeaks, label: 'Original' },
    processed: { url: processedUrl, peaks: processedPeaks, label: processedLabel },
    alternate: { url: alternateUrl ?? '', peaks: alternatePeaks, label: alternateLabel },
  };

  const active = sources[source === 'alternate' && !alternateUrl ? 'processed' : source];
  const url = active.url;
  const peaks = active.peaks;

  /** Switches stems without losing the playhead, so A/B stays aligned. */
  const switchSource = useCallback(
    (next: Source) => {
      const audio = audioRef.current;
      if (!audio || next === source) return;
      if (next === 'alternate' && !alternateUrl) return;

      const time = audio.currentTime;
      const wasPlaying = !audio.paused;
      const nextUrl =
        next === 'original' ? originalUrl : next === 'alternate' ? alternateUrl : processedUrl;

      setSource(next);
      if (nextUrl) audio.src = nextUrl;
      audio.currentTime = time;
      if (wasPlaying) void audio.play().catch(() => setError('Playback failed'));
    },
    [alternateUrl, originalUrl, processedUrl, source]
  );

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;

    const onTime = () => {
      setCurrentTime(audio.currentTime);
      if (audio.duration > 0) setPosition(audio.currentTime / audio.duration);
    };
    const onLoaded = () => setDuration(audio.duration);
    const onEnded = () => {
      setIsPlaying(false);
      setPosition(0);
    };
    const onError = () => setError('This browser cannot play the encoded format directly.');

    audio.addEventListener('timeupdate', onTime);
    audio.addEventListener('loadedmetadata', onLoaded);
    audio.addEventListener('ended', onEnded);
    audio.addEventListener('error', onError);

    return () => {
      audio.removeEventListener('timeupdate', onTime);
      audio.removeEventListener('loadedmetadata', onLoaded);
      audio.removeEventListener('ended', onEnded);
      audio.removeEventListener('error', onError);
    };
  }, []);

  const toggle = () => {
    const audio = audioRef.current;
    if (!audio) return;

    if (audio.paused) {
      void audio
        .play()
        .then(() => {
          setError(null);
          setIsPlaying(true);
        })
        .catch(() => setError('Playback was blocked by the browser.'));
    } else {
      audio.pause();
      setIsPlaying(false);
    }
  };

  const restart = () => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.currentTime = 0;
    setPosition(0);
  };

  return (
    <div className="rounded-xl border border-white/10 bg-black/25 p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={toggle}
            aria-label={isPlaying ? 'Pause preview' : 'Play preview'}
            className="flex h-10 w-10 items-center justify-center rounded-full bg-gradient-to-br from-cyan-400 to-violet-500 text-slate-950 transition-transform hover:scale-105"
          >
            {isPlaying ? <Pause className="h-4 w-4" /> : <Play className="ml-0.5 h-4 w-4" />}
          </button>
          <button
            type="button"
            onClick={restart}
            aria-label="Restart preview"
            className="flex h-9 w-9 items-center justify-center rounded-full border border-white/10 text-slate-400 transition-colors hover:border-white/30 hover:text-slate-200"
          >
            <RotateCcw className="h-4 w-4" />
          </button>
          <span className="ml-1 font-mono text-xs text-slate-400">
            {formatDuration(currentTime)} / {formatDuration(duration)}
          </span>
        </div>

        <div
          className="flex rounded-full border border-white/10 bg-white/[0.04] p-1"
          role="group"
          aria-label="Compare source"
        >
          {(
            [
              ['original', 'Original'],
              ['processed', processedLabel],
              ...(alternateUrl ? ([['alternate', alternateLabel]] as const) : []),
            ] as Array<[Source, string]>
          ).map(([option, label]) => (
            <button
              key={option}
              type="button"
              aria-pressed={source === option}
              onClick={() => switchSource(option)}
              className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                source === option
                  ? 'bg-white text-slate-900'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <Waveform
        peaks={peaks}
        position={position}
        height={48}
        gradient={source === 'original' ? ['#64748b', '#94a3b8'] : ['#22d3ee', '#a78bfa']}
      />

      {error && <p className="mt-2 text-xs text-amber-300">{error}</p>}

      <audio ref={audioRef} src={url} preload="metadata" className="hidden" />
    </div>
  );
}
