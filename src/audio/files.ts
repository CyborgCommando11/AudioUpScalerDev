const AUDIO_EXTENSIONS = /\.(mp3|wav|flac|m4a|aac|ogg|opus|wma|aiff?|alac|mp4|mka|webm)$/i;

/**
 * Accepts anything the browser labels as audio plus the container extensions
 * FFmpeg can decode but browsers often report with an empty MIME type.
 */
export function isAudioFile(file: { name: string; type: string }): boolean {
  return file.type.startsWith('audio/') || AUDIO_EXTENSIONS.test(file.name);
}
