import { useCallback, useEffect, useRef, useState } from 'react';
import { Headphones, Pause, Play, RotateCcw, Speaker } from 'lucide-react';
import { Waveform } from './Waveform';
import { formatDuration } from '../audio/format';
import { LayoutId } from '../types/audio';
import { shouldPreloadAudio } from '../lib/memoryPolicy';
import {
  connectPreviewGraph,
  previewFoldHint,
  PreviewFold,
  resolvePreviewFold,
  ResolvedPreview,
} from '../audio/playback';

type Source = 'original' | 'processed' | 'alternate';

interface ComparePlayerProps {
  originalUrl: string;
  processedUrl: string;
  originalPeaks: number[];
  processedPeaks: number[];
  originalBytes?: number;
  processedBytes?: number;
  processedLabel?: string;
  alternateUrl?: string;
  alternatePeaks?: number[];
  alternateBytes?: number;
  alternateLabel?: string;
  layout?: LayoutId;
  alternateLayout?: LayoutId;
}

function AudioContextCtor(): typeof AudioContext | null {
  const ctor =
    window.AudioContext ??
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  return ctor ?? null;
}

export function ComparePlayer({
  originalUrl,
  processedUrl,
  originalPeaks,
  processedPeaks,
  originalBytes = 0,
  processedBytes = 0,
  processedLabel = 'Processed',
  alternateUrl,
  alternatePeaks = [],
  alternateBytes = 0,
  alternateLabel = 'Snapshot B',
  layout = 'stereo',
  alternateLayout,
}: ComparePlayerProps) {
  const audioRef = useRef<HTMLAudioElement>(null);
  const ctxRef = useRef<AudioContext | null>(null);
  const graphRef = useRef<{ disconnect: () => void; source: AudioBufferSourceNode } | null>(null);
  const buffersRef = useRef<Map<string, AudioBuffer>>(new Map());
  const startedAtRef = useRef(0);
  const offsetRef = useRef(0);
  const usingGraphRef = useRef(false);
  const rafRef = useRef(0);
  const durationRef = useRef(0);
  const foldRef = useRef<PreviewFold>('auto');
  const playGenRef = useRef(0);

  const [source, setSource] = useState<Source>('processed');
  const [isPlaying, setIsPlaying] = useState(false);
  const [position, setPosition] = useState(0);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [fold, setFold] = useState<PreviewFold>('auto');
  const [resolved, setResolved] = useState<ResolvedPreview>('passthrough');
  const [maxChannels, setMaxChannels] = useState(2);

  foldRef.current = fold;

  const layoutFor = useCallback(
    (next: Source): LayoutId =>
      next === 'alternate' && alternateLayout ? alternateLayout : layout,
    [alternateLayout, layout]
  );

  const selected: Source = source === 'alternate' && !alternateUrl ? 'processed' : source;
  const playbackLayout = layoutFor(selected);
  const surround = playbackLayout === '5.1' || playbackLayout === '7.1';

  const sources: Record<Source, { url: string; peaks: number[]; bytes: number; label: string }> = {
    original: { url: originalUrl, peaks: originalPeaks, bytes: originalBytes, label: 'Original' },
    processed: {
      url: processedUrl,
      peaks: processedPeaks,
      bytes: processedBytes,
      label: processedLabel,
    },
    alternate: {
      url: alternateUrl ?? '',
      peaks: alternatePeaks,
      bytes: alternateBytes,
      label: alternateLabel,
    },
  };

  const active = sources[selected];
  const url = active.url;
  const peaks = active.peaks;
  const useGraph = surround && selected !== 'original';

  const stopGraph = useCallback(() => {
    const graph = graphRef.current;
    if (!graph) return;
    graph.source.onended = null;
    try {
      graph.source.stop();
    } catch {
      // Already stopped.
    }
    graph.disconnect();
    graphRef.current = null;
    usingGraphRef.current = false;
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
  }, []);

  const ensureContext = useCallback(async (): Promise<AudioContext | null> => {
    const Ctor = AudioContextCtor();
    if (!Ctor) return null;
    if (!ctxRef.current) ctxRef.current = new Ctor();
    if (ctxRef.current.state === 'suspended') await ctxRef.current.resume();
    setMaxChannels(ctxRef.current.destination.maxChannelCount || 2);
    return ctxRef.current;
  }, []);

  const tickGraph = useCallback(() => {
    const ctx = ctxRef.current;
    if (!ctx || !usingGraphRef.current) return;
    const elapsed = ctx.currentTime - startedAtRef.current + offsetRef.current;
    const total = durationRef.current > 0 ? durationRef.current : elapsed;
    setCurrentTime(elapsed);
    if (total > 0) setPosition(Math.min(1, elapsed / total));
    rafRef.current = requestAnimationFrame(tickGraph);
  }, []);

  const playGraph = useCallback(
    async (nextUrl: string, at: number, nextFold: PreviewFold, nextLayout: LayoutId, gen: number) => {
      const ctx = await ensureContext();
      if (!ctx) throw new Error('Web Audio is unavailable in this browser.');
      if (playGenRef.current !== gen) return;

      let buffer = buffersRef.current.get(nextUrl);
      if (!buffer) {
        const data = await (await fetch(nextUrl)).arrayBuffer();
        if (playGenRef.current !== gen) return;
        buffer = await ctx.decodeAudioData(data.slice(0));
        if (playGenRef.current !== gen) return;
        buffersRef.current.set(nextUrl, buffer);
      }

      if (playGenRef.current !== gen) return;
      stopGraph();
      const mode = resolvePreviewFold(nextFold, nextLayout, ctx.destination.maxChannelCount || 2);
      setResolved(mode);
      durationRef.current = buffer.duration;
      setDuration(buffer.duration);

      const node = ctx.createBufferSource();
      node.buffer = buffer;
      const { disconnect } = connectPreviewGraph(
        ctx,
        node,
        buffer.numberOfChannels,
        nextLayout,
        mode
      );
      const offset = Math.min(Math.max(0, at), Math.max(0, buffer.duration - 0.05));
      offsetRef.current = offset;
      startedAtRef.current = ctx.currentTime;
      usingGraphRef.current = true;
      node.onended = () => {
        if (graphRef.current?.source !== node) return;
        disconnect();
        graphRef.current = null;
        usingGraphRef.current = false;
        setIsPlaying(false);
        setPosition(0);
        setCurrentTime(0);
      };
      node.start(0, offset);
      graphRef.current = { disconnect, source: node };
      rafRef.current = requestAnimationFrame(tickGraph);
    },
    [ensureContext, stopGraph, tickGraph]
  );

  const playhead = useCallback(() => {
    if (usingGraphRef.current && ctxRef.current) {
      return ctxRef.current.currentTime - startedAtRef.current + offsetRef.current;
    }
    return audioRef.current?.currentTime ?? 0;
  }, []);

  const switchSource = useCallback(
    (next: Source) => {
      const audio = audioRef.current;
      if (!audio || next === source) return;
      if (next === 'alternate' && !alternateUrl) return;

      const time = playhead();
      const wasPlaying = isPlaying;
      const nextUrl =
        next === 'original' ? originalUrl : next === 'alternate' ? alternateUrl : processedUrl;
      const nextLayout = layoutFor(next);
      const nextUsesGraph = (nextLayout === '5.1' || nextLayout === '7.1') && next !== 'original';

      playGenRef.current += 1;
      const gen = playGenRef.current;
      stopGraph();

      setSource(next);
      if (nextUrl) audio.src = nextUrl;
      audio.currentTime = time;
      offsetRef.current = time;

      if (!wasPlaying) {
        if (!audio.paused) audio.pause();
        return;
      }

      if (nextUsesGraph && nextUrl) {
        audio.pause();
        void playGraph(nextUrl, time, foldRef.current, nextLayout, gen).catch(() => {
          if (playGenRef.current !== gen) return;
          stopGraph();
          setError('This browser cannot decode the surround render for headphone preview.');
          void audio.play().catch(() => setError('Playback failed'));
        });
      } else {
        if (wasPlaying) void audio.play().catch(() => setError('Playback failed'));
      }
    },
    [
      alternateUrl,
      isPlaying,
      layoutFor,
      originalUrl,
      playGraph,
      playhead,
      processedUrl,
      source,
      stopGraph,
    ]
  );

  useEffect(() => {
    if (source === 'alternate' && !alternateUrl) setSource('processed');
  }, [alternateUrl, source]);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;

    const onTime = () => {
      if (usingGraphRef.current) return;
      setCurrentTime(audio.currentTime);
      if (audio.duration > 0) setPosition(audio.currentTime / audio.duration);
    };
    const onLoaded = () => {
      if (!usingGraphRef.current) {
        durationRef.current = audio.duration;
        setDuration(audio.duration);
      }
    };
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

  useEffect(
    () => () => {
      playGenRef.current += 1;
      stopGraph();
      void ctxRef.current?.close();
    },
    [stopGraph]
  );

  useEffect(() => {
    if (!surround) return;
    const Ctor = AudioContextCtor();
    if (!Ctor) {
      setResolved(resolvePreviewFold(fold, playbackLayout, 2));
      return;
    }
    try {
      const probe = new Ctor();
      setMaxChannels(probe.destination.maxChannelCount || 2);
      setResolved(resolvePreviewFold(fold, playbackLayout, probe.destination.maxChannelCount || 2));
      void probe.close();
    } catch {
      setResolved(resolvePreviewFold(fold, playbackLayout, 2));
    }
  }, [fold, playbackLayout, surround]);

  const toggle = () => {
    const audio = audioRef.current;
    if (!audio) return;

    if (isPlaying) {
      playGenRef.current += 1;
      if (usingGraphRef.current) {
        offsetRef.current = playhead();
        stopGraph();
        audio.currentTime = offsetRef.current;
      } else if (!audio.paused) {
        audio.pause();
      }
      setIsPlaying(false);
      return;
    }

    const startAt = playhead();
    if (useGraph) {
      if (!audio.paused) audio.pause();
      const gen = (playGenRef.current += 1);
      void playGraph(url, startAt, foldRef.current, playbackLayout, gen)
        .then(() => {
          if (playGenRef.current !== gen) return;
          setError(null);
          setIsPlaying(true);
        })
        .catch(() => {
          if (playGenRef.current !== gen) return;
          stopGraph();
          void audio
            .play()
            .then(() => {
              setError(
                'Web Audio could not decode this render; playing the browser downmix instead.'
              );
              setIsPlaying(true);
            })
            .catch(() => setError('Playback was blocked by the browser.'));
        });
      return;
    }

    void audio
      .play()
      .then(() => {
        setError(null);
        setIsPlaying(true);
      })
      .catch(() => setError('Playback was blocked by the browser.'));
  };

  const restart = () => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.currentTime = 0;
    setPosition(0);
    setCurrentTime(0);
    offsetRef.current = 0;
    if (usingGraphRef.current && isPlaying) {
      const gen = (playGenRef.current += 1);
      void playGraph(url, 0, foldRef.current, playbackLayout, gen).catch(() => undefined);
    }
  };

  const changeFold = (next: PreviewFold) => {
    if (next === fold) return;
    const time = playhead();
    foldRef.current = next;
    setFold(next);
    offsetRef.current = time;
    if (isPlaying && useGraph) {
      const gen = (playGenRef.current += 1);
      void playGraph(url, time, next, playbackLayout, gen).catch(() => undefined);
    }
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
              aria-pressed={selected === option}
              onClick={() => switchSource(option)}
              className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                selected === option
                  ? 'bg-white text-slate-900'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {surround && (
        <div className="mb-3 flex flex-col gap-2">
          <div
            className="flex flex-wrap rounded-full border border-white/10 bg-white/[0.04] p-1"
            role="group"
            aria-label="Preview fold"
          >
            {(
              [
                ['auto', 'Auto'],
                ['headphones', 'Headphones'],
                ['speakers', 'Speakers'],
              ] as Array<[PreviewFold, string]>
            ).map(([option, label]) => (
              <button
                key={option}
                type="button"
                aria-pressed={fold === option}
                onClick={() => changeFold(option)}
                className={`flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-semibold transition-colors ${
                  fold === option
                    ? 'bg-white text-slate-900'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {option === 'headphones' ? (
                  <Headphones className="h-3 w-3" />
                ) : option === 'speakers' ? (
                  <Speaker className="h-3 w-3" />
                ) : null}
                {label}
              </button>
            ))}
          </div>
          <p className="text-[11px] leading-relaxed text-slate-500">
            {previewFoldHint(resolved, playbackLayout)}
            {maxChannels >= 6
              ? ` This device reports ${maxChannels} output channels.`
              : ' This device reports a stereo output.'}
          </p>
        </div>
      )}

      <Waveform
        peaks={peaks}
        position={position}
        height={48}
        gradient={selected === 'original' ? ['#64748b', '#94a3b8'] : ['#22d3ee', '#a78bfa']}
      />

      {error && <p className="mt-2 text-xs text-amber-300">{error}</p>}

      <audio
        ref={audioRef}
        src={url}
        preload={shouldPreloadAudio(active.bytes) ? 'metadata' : 'none'}
        className="hidden"
      />
    </div>
  );
}
