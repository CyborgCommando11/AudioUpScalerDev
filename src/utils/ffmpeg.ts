import { FFmpeg } from '@ffmpeg/ffmpeg';
import { toBlobURL } from '@ffmpeg/util';
import { ProcessingOptions } from '../types/audio';

let ffmpegInstance: FFmpeg | null = null;

export async function loadFFmpeg(onProgress?: (progress: number) => void): Promise<FFmpeg> {
  if (ffmpegInstance && ffmpegInstance.loaded) {
    return ffmpegInstance;
  }

  const ffmpeg = new FFmpeg();

  ffmpeg.on('log', ({ message }) => {
    console.log(message);
  });

  ffmpeg.on('progress', ({ progress }) => {
    if (onProgress) {
      onProgress(Math.round(progress * 100));
    }
  });

  const baseURL = 'https://unpkg.com/@ffmpeg/core@0.12.6/dist/umd';

  await ffmpeg.load({
    coreURL: await toBlobURL(`${baseURL}/ffmpeg-core.js`, 'text/javascript'),
    wasmURL: await toBlobURL(`${baseURL}/ffmpeg-core.wasm`, 'application/wasm'),
  });

  ffmpegInstance = ffmpeg;
  return ffmpeg;
}

export async function processAudioFile(
  file: File,
  options: ProcessingOptions,
  onProgress?: (progress: number) => void
): Promise<{ blob: Blob; filename: string }> {
  const ffmpeg = await loadFFmpeg(onProgress);

  const inputName = 'input' + getFileExtension(file.name);
  const outputExt = getOutputExtension(options.codec);
  const outputName = `output_7.1_${options.bitrate}_${options.sampleRate}${outputExt}`;

  const fileData = await file.arrayBuffer();
  await ffmpeg.writeFile(inputName, new Uint8Array(fileData));

  const args = buildFFmpegArgs(inputName, outputName, options);

  await ffmpeg.exec(args);

  const data = await ffmpeg.readFile(outputName);
  const blob = new Blob([data], { type: getMimeType(options.codec) });

  await ffmpeg.deleteFile(inputName);
  await ffmpeg.deleteFile(outputName);

  return { blob, filename: outputName };
}

function buildFFmpegArgs(
  inputName: string,
  outputName: string,
  options: ProcessingOptions
): string[] {
  const args = ['-i', inputName];

  args.push('-filter_complex', 'pan=7.1|FL=FL|FR=FR|FC=FC|LFE=LFE|BL=FL|BR=FR|SL=FL|SR=FR');

  args.push('-ar', options.sampleRate);

  switch (options.codec) {
    case 'flac':
      args.push('-c:a', 'flac', '-compression_level', '12');
      break;
    case 'alac':
      args.push('-c:a', 'alac');
      break;
    case 'wav':
      args.push('-c:a', 'pcm_s24le');
      break;
  }

  args.push('-ac', '8');

  if (options.codec === 'flac') {
    args.push('-sample_fmt', 's32');
  }

  args.push(outputName);

  return args;
}

function getFileExtension(filename: string): string {
  const match = filename.match(/\.[^.]+$/);
  return match ? match[0] : '.mp3';
}

function getOutputExtension(codec: string): string {
  switch (codec) {
    case 'flac':
      return '.flac';
    case 'alac':
      return '.m4a';
    case 'wav':
      return '.wav';
    default:
      return '.flac';
  }
}

function getMimeType(codec: string): string {
  switch (codec) {
    case 'flac':
      return 'audio/flac';
    case 'alac':
      return 'audio/mp4';
    case 'wav':
      return 'audio/wav';
    default:
      return 'audio/flac';
  }
}
