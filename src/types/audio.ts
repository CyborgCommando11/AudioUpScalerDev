export interface AudioFile {
  id: string;
  name: string;
  size: number;
  file: File;
}

export interface ProcessingOptions {
  codec: 'flac' | 'alac' | 'wav';
  bitrate: string;
  sampleRate: string;
  channels: '7.1';
}

export interface ProcessingStatus {
  status: 'idle' | 'loading' | 'processing' | 'complete' | 'error';
  progress: number;
  message: string;
  outputUrl?: string;
  outputName?: string;
}

export interface ProcessingHistory {
  id: string;
  original_filename: string;
  output_filename: string;
  codec: string;
  bitrate: string;
  sample_rate: string;
  channels: string;
  processed_at: string;
  file_size: number;
}
