import { FFmpeg } from '@ffmpeg/ffmpeg';
import { toBlobURL } from '@ffmpeg/util';
import { ProcessingOptions } from '../types/audio';
import { buildOutputFilename, CODECS } from './codecs';
import {
  buildFFmpegArgs,
  parseEncoderList,
  parseTimeFromLog,
  simplifyOptions,
} from './command';

const CDN_BASE = 'https://unpkg.com/@ffmpeg/core@0.12.6/dist/esm/';

/**
 * Core files are copied into `public/ffmpeg` by `scripts/setup-ffmpeg-core.mjs`
 * so the app works offline; the CDN requires VITE_ALLOW_CORE_CDN=true.
 */
function localCoreBase(): string {
  return new URL(`${import.meta.env.BASE_URL ?? '/'}ffmpeg/`, window.location.href).href;
}

/** ffmpeg.wasm rejects with bare strings, which lose their message when re-thrown. */
function toError(value: unknown, fallback: string): Error {
  if (value instanceof Error) return value;
  if (typeof value === 'string' && value.length > 0) return new Error(value);
  return new Error(fallback);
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

/** FFmpeg ran but rejected the job; the core itself is still healthy. */
export class EncodeError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'EncodeError';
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
      let ffmpeg: FFmpeg;
      let source: 'local' | 'cdn' = 'local';

      try {
        ffmpeg = await this.createInstance(localCoreBase());
      } catch (localError) {
        if (import.meta.env.VITE_ALLOW_CORE_CDN !== "true" || !navigator.onLine) throw new Error("Local FFmpeg core unavailable. Reinstall dependencies and rebuild the offline assets.");
        try {
          ffmpeg = await this.createInstance(CDN_BASE);
          source = 'cdn';
        } catch {
          throw toError(localError, 'Failed to load the FFmpeg core');
        }
      }

      this.ffmpeg = ffmpeg;

      // Probed before the engine is announced as ready so a render can never
      // run an `-encoders` command concurrently with an encode.
      const encoders = await this.probeEncoders(ffmpeg);
      this.setInfo({ state: 'ready', source, encoders });

      return ffmpeg;
    })();

    try {
      return await this.loadPromise;
    } catch (error) {
      this.loadPromise = null;
      this.setInfo({
        state: 'error',
        error: toError(error, 'Failed to load the FFmpeg core').message,
      });
      throw error;
    }
  }

  /**
   * The core script is handed over as a blob URL because Vite's dev client
   * rewrites root-relative dynamic imports inside the ffmpeg worker, which
   * would otherwise request the public asset with an `?import` query.
   */
  private async createInstance(base: string): Promise<FFmpeg> {
    const coreURL = await toBlobURL(new URL('ffmpeg-core.js', base).href, 'text/javascript');
    const wasmURL = new URL('ffmpeg-core.wasm', base).href;

    const ffmpeg = new FFmpeg();
    ffmpeg.on('log', ({ message }) => this.pushLog(message));

    await ffmpeg.load({ coreURL, wasmURL });
    return ffmpeg;
  }

  /** Asks the loaded core which encoders it was compiled with. */
  private async probeEncoders(ffmpeg: FFmpeg): Promise<string[] | null> {
    const captured: string[] = [];
    this.activeLogHandler = (line) => captured.push(line);

    try {
      await ffmpeg.exec(['-hide_banner', '-encoders']);
      const encoders = parseEncoderList(captured.join('\n'));
      return encoders.length > 0 ? encoders : null;
    } catch {
      // Capability probing is best-effort: fall back to the static codec table.
      return null;
    } finally {
      this.activeLogHandler = null;
    }
  }

  private dispose(): void {
    try {
      this.ffmpeg?.terminate();
    } catch {
      // Already gone.
    }
    this.ffmpeg = null;
    this.loadPromise = null;
    this.setInfo({ state: 'idle', source: null });
  }

  cancel(): void {
    if (!this.running) return;
    this.cancelled = true;
    this.dispose();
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
      if (code !== 0) throw new EncodeError(this.describeFailure(code));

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
      if (error instanceof EncodeError) throw error;

      // A WebAssembly trap leaves the core unusable, so drop it and let the
      // next render start from a freshly loaded instance.
      this.dispose();
      throw new Error(
        `${toError(error, 'FFmpeg crashed while rendering this file').message}. The engine has been reloaded.`
      );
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

