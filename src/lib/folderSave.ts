export interface FolderFile {
  filename: string;
  data: ArrayBuffer | Uint8Array;
  mimeType?: string;
}

export type FolderSaveStatus = 'saved' | 'cancelled' | 'unsupported' | 'failed';

export type FolderPickStatus = 'picked' | 'cancelled' | 'unsupported' | 'failed';

export interface FolderPickResult {
  status: FolderPickStatus;
  directory?: FileSystemDirectoryHandle;
  error?: string;
}

export interface FolderSaveResult {
  status: FolderSaveStatus;
  count: number;
  remaining?: FolderFile[];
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

export function uniqueDownloadName(filename: string, used: Set<string>): string {
  const safe = sanitiseDownloadName(filename);
  const keyOf = (name: string) => name.toLowerCase();
  if (!used.has(keyOf(safe))) {
    used.add(keyOf(safe));
    return safe;
  }

  const dot = safe.lastIndexOf('.');
  const stem = dot > 0 ? safe.slice(0, dot) : safe;
  const ext = dot > 0 ? safe.slice(dot) : '';
  let n = 2;
  let next = `${stem} (${n})${ext}`;
  while (used.has(keyOf(next))) {
    n += 1;
    next = `${stem} (${n})${ext}`;
  }
  used.add(keyOf(next));
  return next;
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
  file: FolderFile,
  used: Set<string>
): Promise<void> {
  const handle = await directory.getFileHandle(uniqueDownloadName(file.filename, used), {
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
 * Opens the directory picker during a user gesture. Callers that need to
 * prepare buffers first should pick, then write, so the picker is not lost.
 */
export async function pickSaveFolder(
  picker: Window['showDirectoryPicker'] | undefined = typeof window !== 'undefined'
    ? window.showDirectoryPicker
    : undefined
): Promise<FolderPickResult> {
  if (typeof picker !== 'function') return { status: 'unsupported' };

  try {
    const directory = await picker.call(window, {
      id: 'audioupscaler-renders',
      mode: 'readwrite',
      startIn: 'music',
    });
    return { status: 'picked', directory };
  } catch (error) {
    const name = error instanceof DOMException ? error.name : '';
    if (name === 'AbortError' || name === 'NotAllowedError') {
      return { status: 'cancelled' };
    }
    return {
      status: 'failed',
      error: error instanceof Error ? error.message : 'Could not open that folder.',
    };
  }
}

export async function writeFilesToFolder(
  directory: FileSystemDirectoryHandle,
  files: FolderFile[]
): Promise<{ count: number; remaining: FolderFile[]; error?: string }> {
  const used = new Set<string>();
  let count = 0;
  try {
    for (let index = 0; index < files.length; index += 1) {
      const file = files[index];
      await writeFile(directory, file, used);
      count += 1;
    }
    return { count, remaining: [] };
  } catch (error) {
    return {
      count,
      remaining: files.slice(count),
      error: error instanceof Error ? error.message : 'Could not write into that folder.',
    };
  }
}

/**
 * Writes completed renders into a user-picked folder. Audio never leaves the
 * device. Falls back to sequential downloads when File System Access is absent.
 * Does not download on a failed picker (callers download `remaining` instead).
 */
export async function saveToFolder(
  files: FolderFile[],
  picker: Window['showDirectoryPicker'] | undefined = typeof window !== 'undefined'
    ? window.showDirectoryPicker
    : undefined
): Promise<FolderSaveResult> {
  if (files.length === 0) return { status: 'saved', count: 0, remaining: [] };

  const picked = await pickSaveFolder(picker);
  if (picked.status === 'unsupported') {
    downloadAll(files);
    return { status: 'unsupported', count: files.length, remaining: [] };
  }
  if (picked.status === 'cancelled') {
    return { status: 'cancelled', count: 0, remaining: files };
  }
  if (picked.status !== 'picked' || !picked.directory) {
    return {
      status: 'failed',
      count: 0,
      remaining: files,
      error: picked.error ?? 'Could not open that folder.',
    };
  }

  const written = await writeFilesToFolder(picked.directory, files);
  if (written.remaining.length === 0) {
    return { status: 'saved', count: written.count, remaining: [] };
  }
  return {
    status: 'failed',
    count: written.count,
    remaining: written.remaining,
    error: written.error,
  };
}

export async function arrayBufferOf(blob: Blob): Promise<ArrayBuffer> {
  return blob.arrayBuffer();
}
