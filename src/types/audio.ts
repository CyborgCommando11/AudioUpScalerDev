export type CodecId = 'flac' | 'alac' | 'wav' | 'aac' | 'opus' | 'mp3';

export type LayoutId = 'stereo' | '5.1' | '7.1';

export type UpmixPresetId = 'direct' | 'matrix' | 'cinematic';

export type BitDepth = 16 | 24 | 32;

export interface ProcessingOptions {
  codec: CodecId;
  layout: LayoutId;
  sampleRate: number;
  bitDepth: BitDepth;
  bitrateKbps: number;
  preset: UpmixPresetId;
  lfeCrossoverHz: number;
  surroundDelayMs: number;
  surroundLevel: number;
  centerLevel: number;
  lfeLevel: number;
  normalize: boolean;
  targetLufs: number;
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
}

export interface AudioAnalysis {
  durationSeconds: number;
  sampleRate: number;
  channels: number;
  peaks: number[];
  peakDbfs: number;
  rmsDbfs: number;
}

export interface JobResult {
  blob: Blob;
  filename: string;
  url: string;
  peaks: number[];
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
  options: ProcessingOptions;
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
}

export type HistoryDraft = Omit<HistoryEntry, 'id' | 'processed_at'> & {
  processed_at?: string;
};
