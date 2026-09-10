export interface FolderFile {
  filename: string;
  data: ArrayBuffer | Uint8Array;
  mimeType?: string;
}

export type FolderSaveStatus = 'saved' | 'cancelled' | 'unsupported' | 'failed';

export interface FolderSaveResult {
  status: FolderSaveStatus;
  count: number;
  error?: string;
}

export function canSaveToFolder(
  picker: unknown = typeof window !== 'undefined' ? window.showDirectoryPicker : undefined
): boolean {
  return typeof picker === 'function';
}

export function sanitiseDownloadName(filename: string): string {
  const base = filename.split(/[/\\]/).pop() ?? filename;
  const cleaned = [...base]
    .map((char) => {
      const code = char.charCodeAt(0);
      if (code < 32 || '<>:"|?*'.includes(char)) return '_';
      return char;
    })
    .join('')
    .trim();
  return cleaned || 'audio.bin';
}

/** Existing download fallback when the directory picker is missing or cancelled. */
export function downloadBuffer(
  data: ArrayBuffer | Uint8Array,
  filename: string,
  mimeType = 'application/octet-stream'
): void {
  const blob = new Blob([data], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = sanitiseDownloadName(filename);
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function downloadAll(files: FolderFile[], staggerMs = 350): void {
  files.forEach((file, index) => {
    window.setTimeout(
      () => downloadBuffer(file.data, file.filename, file.mimeType),
      index * staggerMs
    );
  });
}

async function writeFile(
  directory: FileSystemDirectoryHandle,
  file: FolderFile
): Promise<void> {
  const handle = await directory.getFileHandle(sanitiseDownloadName(file.filename), {
    create: true,
  });
  const writable = await handle.createWritable();
  try {
    await writable.write(file.data);
  } finally {
    await writable.close();
  }
}

/**
 * Writes completed renders into a user-picked folder. Audio never leaves the
 * device. Falls back to sequential downloads when File System Access is absent.
 */
export async function saveToFolder(
  files: FolderFile[],
  picker: Window['showDirectoryPicker'] | undefined = typeof window !== 'undefined'
    ? window.showDirectoryPicker
    : undefined
): Promise<FolderSaveResult> {
  if (files.length === 0) return { status: 'saved', count: 0 };
  if (typeof picker !== 'function') {
    downloadAll(files);
    return { status: 'unsupported', count: files.length };
  }

  let directory: FileSystemDirectoryHandle;
  try {
    directory = await picker.call(window, {
      id: 'audioupscaler-renders',
      mode: 'readwrite',
      startIn: 'music',
    });
  } catch (error) {
    const name = error instanceof DOMException ? error.name : '';
    if (name === 'AbortError' || name === 'NotAllowedError') {
      return { status: 'cancelled', count: 0 };
    }
    downloadAll(files);
    return {
      status: 'failed',
      count: files.length,
      error: error instanceof Error ? error.message : 'Could not open that folder.',
    };
  }

  try {
    for (const file of files) {
      await writeFile(directory, file);
    }
    return { status: 'saved', count: files.length };
  } catch (error) {
    return {
      status: 'failed',
      count: 0,
      error: error instanceof Error ? error.message : 'Could not write into that folder.',
    };
  }
}

export async function arrayBufferOf(blob: Blob): Promise<ArrayBuffer> {
  return blob.arrayBuffer();
}
