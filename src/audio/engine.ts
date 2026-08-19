import { FFmpeg } from '@ffmpeg/ffmpeg';
import { ProcessingOptions } from '../types/audio';
import { buildOutputFilename, CODECS } from './codecs';
import {
  buildFFmpegArgs,
  parseEncoderList,
  parseTimeFromLog,
  simplifyOptions,
} from './command';

const CDN_BASE = 'https://unpkg.com/@ffmpeg/core@0.12.6/dist/esm';

/**
 * Core files are copied into `public/ffmpeg` by `scripts/setup-ffmpeg-core.mjs`
 * so the app works offline; the CDN is only a fallback.
 */
function localCoreUrls(): { coreURL: string; wasmURL: string } {
  const base = `${import.meta.env.BASE_URL ?? '/'}ffmpeg/`.replace(/\/{2,}/g, '/');
  return { coreURL: `${base}ffmpeg-core.js`, wasmURL: `${base}ffmpeg-core.wasm` };
}

async function isReachable(url: string): Promise<boolean> {
  try {
    const response = await fetch(url, { method: 'HEAD' });
    return response.ok;
  } catch {
    return false;
  }
}

export type EngineState = 'idle' | 'loading' | 'ready' | 'error';

export interface EngineInfo {
  state: EngineState;
  source: 'local' | 'cdn' | null;
  encoders: string[] | null;
  error?: string;
}

export interface RunOptions {
  durationSeconds?: number;
  onProgress?: (progress: number) => void;
  onLog?: (line: string) => void;
}

export interface RunResult {
  data: Uint8Array;
  filename: string;
  mimeType: string;
  elapsedMs: number;
  /** Set when the cinematic graph was unavailable and the matrix fallback ran. */
  fellBackToMatrix: boolean;
}

export class CancelledError extends Error {
  constructor() {
    super('Processing cancelled');
    this.name = 'CancelledError';
  }
}

const MAX_LOG_LINES = 400;

class AudioEngine {
  private ffmpeg: FFmpeg | null = null;
  private loadPromise: Promise<FFmpeg> | null = null;
  private info: EngineInfo = { state: 'idle', source: null, encoders: null };
  private listeners = new Set<(info: EngineInfo) => void>();
  private logLines: string[] = [];
  private activeLogHandler: ((line: string) => void) | null = null;
  private cancelled = false;
  private running = false;

  subscribe(listener: (info: EngineInfo) => void): () => void {
    this.listeners.add(listener);
    listener(this.info);
    return () => this.listeners.delete(listener);
  }

  getInfo(): EngineInfo {
    return this.info;
  }

  getRecentLogs(): string[] {
    return [...this.logLines];
  }

  private setInfo(patch: Partial<EngineInfo>): void {
    this.info = { ...this.info, ...patch };
    this.listeners.forEach((listener) => listener(this.info));
  }

  private pushLog(line: string): void {
    this.logLines.push(line);
    if (this.logLines.length > MAX_LOG_LINES) this.logLines.shift();
    this.activeLogHandler?.(line);
  }

  async load(): Promise<FFmpeg> {
    if (this.ffmpeg) return this.ffmpeg;
    if (this.loadPromise) return this.loadPromise;

    this.setInfo({ state: 'loading', error: undefined });

    this.loadPromise = (async () => {
      const local = localCoreUrls();
      const useLocal = await isReachable(local.coreURL);
      const urls = useLocal
        ? local
        : { coreURL: `${CDN_BASE}/ffmpeg-core.js`, wasmURL: `${CDN_BASE}/ffmpeg-core.wasm` };

      const ffmpeg = new FFmpeg();
      ffmpeg.on('log', ({ message }) => this.pushLog(message));

      await ffmpeg.load(urls);

      this.ffmpeg = ffmpeg;
      this.setInfo({ state: 'ready', source: useLocal ? 'local' : 'cdn' });

      void this.probeEncoders();
      return ffmpeg;
    })();

    try {
      return await this.loadPromise;
    } catch (error) {
      this.loadPromise = null;
      this.setInfo({
        state: 'error',
        error: error instanceof Error ? error.message : 'Failed to load the FFmpeg core',
      });
      throw error;
    }
  }

  /** Asks the loaded core which encoders it was compiled with. */
  private async probeEncoders(): Promise<void> {
    if (!this.ffmpeg || this.running) return;

    const captured: string[] = [];
    const previous = this.activeLogHandler;
    this.activeLogHandler = (line) => {
      captured.push(line);
      previous?.(line);
    };

    try {
      await this.ffmpeg.exec(['-hide_banner', '-encoders']);
      const encoders = parseEncoderList(captured.join('\n'));
      if (encoders.length > 0) this.setInfo({ encoders });
    } catch {
      // Capability probing is best-effort: keep the static codec table.
    } finally {
      this.activeLogHandler = previous;
    }
  }

  cancel(): void {
    if (!this.running) return;
    this.cancelled = true;
    this.ffmpeg?.terminate();
    this.ffmpeg = null;
    this.loadPromise = null;
    this.setInfo({ state: 'idle', source: null });
  }

  async run(
    file: File,
    options: ProcessingOptions,
    { durationSeconds, onProgress, onLog }: RunOptions = {}
  ): Promise<RunResult> {
    const ffmpeg = await this.load();
    const startedAt = performance.now();

    this.cancelled = false;
    this.running = true;

    const inputName = `input_${Date.now()}${extensionOf(file.name)}`;
    const filename = buildOutputFilename(file.name, options);
    const outputName = `out_${Date.now()}${CODECS[options.codec].extension}`;

    this.activeLogHandler = (line) => {
      onLog?.(line);
      if (!durationSeconds || durationSeconds <= 0) return;
      const time = parseTimeFromLog(line);
      if (time === null) return;
      onProgress?.(Math.min(99, Math.round((time / durationSeconds) * 100)));
    };

    const progressHandler = ({ progress }: { progress: number }) => {
      if (durationSeconds && durationSeconds > 0) return;
      onProgress?.(Math.min(99, Math.max(0, Math.round(progress * 100))));
    };
    ffmpeg.on('progress', progressHandler);

    try {
      await ffmpeg.writeFile(inputName, new Uint8Array(await file.arrayBuffer()));

      let fellBackToMatrix = false;
      let code = await ffmpeg.exec(buildFFmpegArgs(inputName, outputName, options));

      if (code !== 0 && !this.cancelled) {
        const fallback = simplifyOptions(options);
        if (fallback !== options) {
          fellBackToMatrix = true;
          code = await ffmpeg.exec(buildFFmpegArgs(inputName, outputName, fallback));
        }
      }

      if (this.cancelled) throw new CancelledError();
      if (code !== 0) throw new Error(this.describeFailure(code));

      const data = await ffmpeg.readFile(outputName);
      if (typeof data === 'string') throw new Error('FFmpeg returned text instead of audio data');

      await ffmpeg.deleteFile(inputName).catch(() => undefined);
      await ffmpeg.deleteFile(outputName).catch(() => undefined);

      onProgress?.(100);

      return {
        data,
        filename,
        mimeType: CODECS[options.codec].mimeType,
        elapsedMs: Math.round(performance.now() - startedAt),
        fellBackToMatrix,
      };
    } catch (error) {
      if (this.cancelled) throw new CancelledError();
      throw error;
    } finally {
      this.running = false;
      this.activeLogHandler = null;
      try {
        ffmpeg.off('progress', progressHandler);
      } catch {
        // The instance is already terminated after a cancel.
      }
    }
  }

  private describeFailure(code: number): string {
    const relevant = this.logLines
      .filter((line) => /error|invalid|unable|not found|failed|no such/i.test(line))
      .slice(-3);

    return relevant.length > 0
      ? `FFmpeg exited with code ${code}: ${relevant.join(' | ')}`
      : `FFmpeg exited with code ${code}`;
  }
}

function extensionOf(filename: string): string {
  const match = /\.[^./\\]+$/.exec(filename);
  return match ? match[0].toLowerCase() : '.bin';
}

export const audioEngine = new AudioEngine();
