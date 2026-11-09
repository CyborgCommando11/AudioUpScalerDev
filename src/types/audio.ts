export type CodecId = 'flac' | 'alac' | 'wav' | 'aac' | 'mp3';

export type LayoutId = 'stereo' | '4.0' | '5.0' | '5.1' | '7.1';

export interface EqCurvePoint {
  hz: number;
  gainDb: number;
}

export type UpmixPresetId =
  | 'direct'
  | 'matrix'
  | 'cinematic'
  | 'dialogue'
  | 'music'
  | 'ambient'
  | 'bassDirect'
  | 'itu'
  | 'passthrough'
  | 'custom';

export type BitDepth = 16 | 24 | 32;

export type LfeSlope = 6 | 12 | 24;

export type SpatialSnapshotId = 'film' | 'music' | 'night' | 'dialogue' | 'club';

export interface ProcessingOptions {
  codec: CodecId;
  layout: LayoutId;
  sampleRate: number;
  bitDepth: BitDepth;
  bitrateKbps: number;
  preset: UpmixPresetId;
  /** Render only the first N seconds; 0 renders the whole file. */
  previewSeconds: number;
  lfeCrossoverHz: number;
  surroundDelayMs: number;
  surroundLevel: number;
  centerLevel: number;
  lfeLevel: number;
  /** 1 keeps the stereo width; 0 collapses the fronts to mid. */
  frontWidth: number;
  /** 0 leaves the mid in the fronts; 1 pulls it into the centre. */
  centerExtract: number;
  rearLevel: number;
  sideLevel: number;
  rearDelayMs: number;
  sideDelayMs: number;
  surroundHpfHz: number;
  /** 0 disables the surround low-pass. */
  surroundLpfHz: number;
  /** 0 disables the optional front high-pass. */
  frontHpfHz: number;
  surroundPhaseInvert: boolean;
  /** Wet mix for surround `aecho`. Echo is skipped when this or the delay is 0. */
  surroundEchoMix: number;
  /** 0 disables `aecho` on the surrounds. */
  surroundEchoMs: number;
  surroundEchoDecay: number;
  lfeSlope: LfeSlope;
  /** Set when a named snapshot was applied and no spatial slider has been moved since. */
  spatialSnapshotId?: SpatialSnapshotId | null;
  normalize: boolean;
  targetLufs: number;
  /** When false the house curve is omitted from the graph. */
  eqEnabled: boolean;
  eqLowHz: number;
  eqLowDb: number;
  eqLowQ: number;
  eqMidHz: number;
  eqMidDb: number;
  eqMidQ: number;
  eqHighHz: number;
  eqHighDb: number;
  eqHighQ: number;
  /** Optional imported REW / text house curve. Null means no imported points. */
  eqCurve: EqCurvePoint[] | null;
}

export type JobStatus =
  | 'queued'
  | 'analyzing'
  | 'loading'
  | 'processing'
  | 'complete'
  | 'error'
  | 'cancelled';

export interface SourceStreamInfo {
  codec: string;
  sampleRate: number;
  layout: string;
  bitrateKbps: number | null;
  /** True when FFmpeg reported an attached picture / video stream on the source. */
  hasCover?: boolean;
}

export interface AudioAnalysis {
  durationSeconds: number;
  /** Decode rate, not the file's rate: the Web Audio API resamples on decode. */
  sampleRate: number;
  channels: number;
  peaks: number[];
  /** Peak amplitude per channel, in the file's channel order. */
  channelPeaks: number[];
  peakDbfs: number;
  rmsDbfs: number;
  /**
   * True when `peaks` come from a leading prefix rather than the whole file.
   * `durationSeconds` is still the full title when a header or FFmpeg probe
   * supplied it.
   */
  waveformPartial?: boolean;
}

export interface JobResult {
  blob: Blob;
  /** Exact FFmpeg output buffer, reused for IndexedDB without re-reading the Blob. */
  data?: ArrayBuffer;
  filename: string;
  url: string;
  peaks: number[];
  /** Peak amplitude of each rendered channel, used by the surround meter. */
  channelPeaks: number[];
  elapsedMs: number;
}

export interface Job {
  id: string;
  file: File;
  name: string;
  size: number;
  status: JobStatus;
  progress: number;
  message: string;
  analysis?: AudioAnalysis;
  source?: SourceStreamInfo;
  result?: JobResult;
  error?: string;
  /** Non-fatal user-visible note, e.g. waveform skipped for a large file. */
  notice?: string;
  options: ProcessingOptions;
  /**
   * Patch applied over the batch settings for this track only.
   * Omitted / empty means the job follows the desk.
   */
  optionsOverride?: Partial<ProcessingOptions> | null;
  /**
   * Stable id for this enqueue. Restored from IndexedDB with the source
   * bytes; a cleared then re-queued file gets a new one.
   */
  queueUseId: string;
  /**
   * SHA-256(source bytes || settings_canonical). Missing until the hash
   * worker finishes — downloads stay locked until it is present.
   */
  fileIdentity?: string;
}

export interface HistoryEntry {
  id: string;
  original_filename: string;
  output_filename: string;
  codec: string;
  bitrate: string;
  sample_rate: string;
  channels: string;
  file_size: number;
  processed_at: string;
  preset?: string | null;
  bit_depth?: number | null;
  source_size?: number | null;
  duration_seconds?: number | null;
  normalized?: boolean | null;
  queue_use_id?: string | null;
  file_identity?: string | null;
  entitled?: boolean | null;
}

export type HistoryDraft = Omit<HistoryEntry, 'id' | 'processed_at'> & {
  processed_at?: string;
};
