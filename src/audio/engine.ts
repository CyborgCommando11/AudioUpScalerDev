import { FFmpeg } from '@ffmpeg/ffmpeg';
import { toBlobURL } from '@ffmpeg/util';
import { LayoutId, ProcessingOptions } from '../types/audio';
import { agentLog, agentMemory } from '../lib/agentDebug';
import { buildOutputFilename, CODECS } from './codecs';
import { SourceProbe } from './analyze';
import {
  buildFFmpegArgs,
  codecSupportsCover,
  parseDurationFromLog,
  parseEncoderList,
  parseFilterList,
  parseTimeFromLog,
  simplifyOptions,
  sourceStreamFromLogs,
} from './command';
import { buildSingleStemArgs, buildStemArgs, StemSpec, stemSpecs } from './stems';

const CDN_BASE = 'https://unpkg.com/@ffmpeg/core@0.12.6/dist/esm/';

/**
 * Core files are copied into `public/ffmpeg` by `scripts/setup-ffmpeg-core.mjs`
 * so the app works offline; the CDN is only a fallback.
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

/** Ordinary non-zero exits must not reload the core; a WASM trap must. */
export function isWasmTrap(error: unknown): boolean {
  if (error instanceof WebAssembly.RuntimeError) return true;
  if (error instanceof Error && error.name === 'RuntimeError') return true;
  const message = toError(error, '').message.toLowerCase();
  return (
    message.includes('unreachable') ||
    message.includes('wasm') ||
    message.includes('runtimeerror') ||
    message.includes('out of bounds')
  );
}

export type EngineState = 'idle' | 'loading' | 'ready' | 'error';

export interface EngineInfo {
  state: EngineState;
  source: 'local' | 'cdn' | null;
  encoders: string[] | null;
  filters: string[] | null;
  error?: string;
}

export interface RunOptions {
  durationSeconds?: number;
  /** Copy attached art when the source has a video stream and the codec allows it. */
  copyCover?: boolean;
  onProgress?: (progress: number) => void;
  onLog?: (line: string) => void;
}

export interface RunResult {
  data: Uint8Array;
  filename: string;
  mimeType: string;
  elapsedMs: number;
  /** Set when a branched graph was unavailable and the matrix fallback ran. */
  fellBackToMatrix: boolean;
}

export interface StemExport {
  channel: string;
  filename: string;
  data: Uint8Array;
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

/** Enough of a container for FFmpeg to print Duration without copying the whole track. */
const PROBE_PREFIX_BYTES = 8 * 1024 * 1024;

class AudioEngine {
  private ffmpeg: FFmpeg | null = null;
  private loadPromise: Promise<FFmpeg> | null = null;
  private info: EngineInfo = { state: 'idle', source: null, encoders: null, filters: null };
  private listeners = new Set<(info: EngineInfo) => void>();
  private logLines: string[] = [];
  private activeLogHandler: ((line: string) => void) | null = null;
  private cancelled = false;
  private running = false;
  private runTickets = 0;
  private opChain: Promise<void> = Promise.resolve();

  private enqueueOp<T>(work: () => Promise<T>): Promise<T> {
    const next = this.opChain.then(work, work);
    this.opChain = next.then(
      () => undefined,
      () => undefined
    );
    return next;
  }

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
      const filters = await this.probeFilters(ffmpeg);
      this.setInfo({ state: 'ready', source, encoders, filters });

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

  /** Asks the loaded core which filters it was compiled with. */
  private async probeFilters(ffmpeg: FFmpeg): Promise<string[] | null> {
    const captured: string[] = [];
    this.activeLogHandler = (line) => captured.push(line);

    try {
      await ffmpeg.exec(['-hide_banner', '-filters']);
      const filters = parseFilterList(captured.join('\n'));
      return filters.length > 0 ? filters : null;
    } catch {
      return null;
    } finally {
      this.activeLogHandler = null;
    }
  }

  /**
   * Cheap `ffmpeg -i` metadata read. Ordinary non-zero exit codes are expected
   * (no output file) and must not reload the core. Serialized with `run` /
   * `exportStems` so overlapping `exec` cannot poison the wasm instance.
   */
  async probe(file: File): Promise<SourceProbe | null> {
    if (this.info.state !== 'ready' && !this.ffmpeg && !this.loadPromise) return null;
    return this.enqueueOp(() => this.probeLocked(file));
  }

  private async probeLocked(file: File): Promise<SourceProbe | null> {
    let ffmpeg: FFmpeg;
    try {
      ffmpeg = await this.load();
    } catch {
      return null;
    }

    const inputName = `probe_${Date.now()}${extensionOf(file.name)}`;
    const captured: string[] = [];
    const previous = this.activeLogHandler;
    this.activeLogHandler = (line) => captured.push(line);

    try {
      const prefix = new Uint8Array(
        await file.slice(0, Math.min(file.size, PROBE_PREFIX_BYTES)).arrayBuffer()
      );
      await ffmpeg.writeFile(inputName, prefix);

      try {
        await ffmpeg.exec(['-hide_banner', '-i', inputName]);
      } catch (error) {
        if (isWasmTrap(error)) {
          this.dispose();
          return null;
        }
        // `-i` with no output exits non-zero; the banner is still in the logs.
      }

      await ffmpeg.deleteFile(inputName).catch(() => undefined);

      let durationSeconds: number | null = null;
      for (const line of captured) {
        durationSeconds ??= parseDurationFromLog(line);
      }
      const stream = sourceStreamFromLogs(captured);

      if (durationSeconds == null && stream == null) return null;
      return { durationSeconds, stream };
    } catch (error) {
      if (isWasmTrap(error)) this.dispose();
      return null;
    } finally {
      this.activeLogHandler = previous;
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
    if (!this.running && this.runTickets === 0) return;
    this.cancelled = true;
    this.dispose();
  }

  async run(
    file: File,
    options: ProcessingOptions,
    maps: RunOptions = {}
  ): Promise<RunResult> {
    this.cancelled = false;
    this.runTickets += 1;
    try {
      return await this.enqueueOp(() => this.runLocked(file, options, maps));
    } finally {
      this.runTickets -= 1;
    }
  }

  private async runLocked(
    file: File,
    options: ProcessingOptions,
    { durationSeconds, copyCover, onProgress, onLog }: RunOptions = {}
  ): Promise<RunResult> {
    if (this.cancelled) throw new CancelledError();

    const ffmpeg = await this.load();
    if (this.cancelled) throw new CancelledError();
    const startedAt = performance.now();

    this.running = true;

    const inputName = `input_${Date.now()}${extensionOf(file.name)}`;
    const filename = buildOutputFilename(file.name, options);
    const outputName = `out_${Date.now()}${CODECS[options.codec].extension}`;
    const wantCover = Boolean(copyCover) && codecSupportsCover(options.codec);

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
      let cover = wantCover;
      const availableFilters = this.info.filters;
      let code = await ffmpeg.exec(
        buildFFmpegArgs(inputName, outputName, options, { copyCover: cover, availableFilters })
      );

      if (code !== 0 && cover && !this.cancelled) {
        cover = false;
        code = await ffmpeg.exec(
          buildFFmpegArgs(inputName, outputName, options, { copyCover: false, availableFilters })
        );
      }

      if (code !== 0 && !this.cancelled) {
        const fallback = simplifyOptions(options);
        if (fallback !== options) {
          fellBackToMatrix = true;
          code = await ffmpeg.exec(
            buildFFmpegArgs(inputName, outputName, fallback, { copyCover: cover, availableFilters })
          );
        }
      }

      if (this.cancelled) throw new CancelledError();
      if (code !== 0) throw new EncodeError(this.describeFailure(code));

      // #region agent log
      agentLog({
        hypothesisId: 'A,B',
        location: 'src/audio/engine.ts:386',
        message: 'FFmpeg exec returned successfully',
        data: { code, outputName, ...agentMemory() },
      });
      // #endregion
      const data = await ffmpeg.readFile(outputName);
      if (typeof data === 'string') throw new Error('FFmpeg returned text instead of audio data');
      // #region agent log
      agentLog({
        hypothesisId: 'B',
        location: 'src/audio/engine.ts:397',
        message: 'FFmpeg output read completed',
        data: { outputBytes: data.byteLength, ...agentMemory() },
      });
      // #endregion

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

      if (isWasmTrap(error)) {
        this.dispose();
        throw new Error(
          `${toError(error, 'FFmpeg crashed while rendering this file').message}. The engine has been reloaded.`
        );
      }

      throw toError(error, 'FFmpeg crashed while rendering this file');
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

  /**
   * Splits a completed surround render into mono WAVs for a DAW. Stored as
   * `Uint8Array`s (the same ArrayBuffer constraint as IndexedDB renders).
   */
  async exportStems(
    data: Uint8Array,
    filename: string,
    layout: LayoutId
  ): Promise<StemExport[]> {
    return this.enqueueOp(() => this.exportStemsLocked(data, filename, layout));
  }

  private async exportStemsLocked(
    data: Uint8Array,
    filename: string,
    layout: LayoutId
  ): Promise<StemExport[]> {
    const stems = stemSpecs(filename, layout);
    const ffmpeg = await this.load();
    this.running = true;

    const inputName = `stems_in_${Date.now()}${extensionOf(filename)}`;
    const cleanup = async () => {
      await ffmpeg.deleteFile(inputName).catch(() => undefined);
      for (const stem of stems) {
        await ffmpeg.deleteFile(stem.outputName).catch(() => undefined);
      }
    };

    try {
      await ffmpeg.writeFile(inputName, data);

      let code = await ffmpeg.exec(buildStemArgs(inputName, layout, stems));
      if (code !== 0) {
        code = await this.exportStemsOneByOne(ffmpeg, inputName, stems);
      }
      if (code !== 0) throw new EncodeError(this.describeFailure(code));

      const files: StemExport[] = [];
      for (const stem of stems) {
        const bytes = await ffmpeg.readFile(stem.outputName);
        if (typeof bytes === 'string') {
          throw new Error(`FFmpeg returned text instead of audio data for ${stem.channel}`);
        }
        files.push({ channel: stem.channel, filename: stem.filename, data: bytes });
        await ffmpeg.deleteFile(stem.outputName).catch(() => undefined);
      }

      await ffmpeg.deleteFile(inputName).catch(() => undefined);
      return files;
    } catch (error) {
      await cleanup();
      if (error instanceof EncodeError) throw error;
      if (isWasmTrap(error)) {
        this.dispose();
        throw new Error(
          `${toError(error, 'FFmpeg crashed while exporting stems').message}. The engine has been reloaded.`
        );
      }
      throw toError(error, 'FFmpeg crashed while exporting stems');
    } finally {
      this.running = false;
    }
  }

  private async exportStemsOneByOne(
    ffmpeg: FFmpeg,
    inputName: string,
    stems: StemSpec[]
  ): Promise<number> {
    for (const stem of stems) {
      const code = await ffmpeg.exec(buildSingleStemArgs(inputName, stem.outputName, stem.index));
      if (code !== 0) return code;
    }
    return 0;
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

/** `requestIdleCallback` with a timeout fallback for browsers that lack it. */
export function scheduleIdleWork(work: () => void, timeoutMs = 1500): () => void {
  const idle = globalThis.requestIdleCallback;
  if (typeof idle === 'function') {
    const id = idle(() => work(), { timeout: timeoutMs });
    return () => globalThis.cancelIdleCallback(id);
  }

  const id = globalThis.setTimeout(work, timeoutMs);
  return () => globalThis.clearTimeout(id);
}

/**
 * Fetch and probe the FFmpeg core after first paint so the first add / Process
 * is not a cold 32 MB WASM download. Failures stay on EngineBadge.
 */
export function warmEngineWhenIdle(engine: { load: () => Promise<unknown> } = audioEngine): () => void {
  return scheduleIdleWork(() => {
    void engine.load().catch(() => undefined);
  });
}
