import { ProcessingOptions } from '../../types/audio';

export interface ProductSettings {
  codec: string;
  layout: string;
  sampleRate: number;
  preset: string;
}

/**
 * The four knobs that define a distinct paid product. Spatial fine-tuning,
 * loudness, bit depth and bitrate ride along and do not mint a new identity.
 */
export function settingsCanonical(settings: ProductSettings): string {
  return `${settings.codec}|${settings.layout}|${settings.sampleRate}|${settings.preset}`;
}

export function productSettingsOf(
  options: Pick<ProcessingOptions, 'codec' | 'layout' | 'sampleRate' | 'preset'>
): ProductSettings {
  return {
    codec: options.codec,
    layout: options.layout,
    sampleRate: options.sampleRate,
    preset: options.preset,
  };
}

function bytesToHex(bytes: Uint8Array): string {
  let hex = '';
  for (let index = 0; index < bytes.length; index += 1) {
    hex += bytes[index].toString(16).padStart(2, '0');
  }
  return hex;
}

/**
 * `file_identity = SHA-256(source_bytes || "\n" || settings_canonical)`.
 * Uses the raw source ArrayBuffer, never the filename, MIME type, or job id.
 */
export async function hashFileIdentity(
  sourceBytes: ArrayBuffer,
  canonical: string
): Promise<string> {
  const suffix = new TextEncoder().encode(`\n${canonical}`);
  const combined = new Uint8Array(sourceBytes.byteLength + suffix.byteLength);
  combined.set(new Uint8Array(sourceBytes), 0);
  combined.set(suffix, sourceBytes.byteLength);
  const digest = await crypto.subtle.digest('SHA-256', combined);
  return bytesToHex(new Uint8Array(digest));
}

/**
 * Same hash as `hashFileIdentity`, off the UI thread so a library track does
 * not stall React. Falls back to the current thread when Workers are missing
 * (tests, private-mode quirks).
 */
export async function hashFileIdentityOffThread(
  sourceBytes: ArrayBuffer,
  canonical: string
): Promise<string> {
  const useWorker =
    typeof Worker === 'function' &&
    typeof window !== 'undefined' &&
    import.meta.env.MODE !== 'test';
  if (!useWorker) {
    return hashFileIdentity(sourceBytes, canonical);
  }

  try {
    return await new Promise<string>((resolve, reject) => {
      const blob = new Blob([IDENTITY_WORKER_SOURCE], { type: 'text/javascript' });
      const url = URL.createObjectURL(blob);
      const worker = new Worker(url);
      const timer = window.setTimeout(() => {
        worker.terminate();
        URL.revokeObjectURL(url);
        reject(new Error('Identity hash timed out'));
      }, 60_000);

      worker.onmessage = (event: MessageEvent<string>) => {
        window.clearTimeout(timer);
        worker.terminate();
        URL.revokeObjectURL(url);
        resolve(event.data);
      };
      worker.onerror = () => {
        window.clearTimeout(timer);
        worker.terminate();
        URL.revokeObjectURL(url);
        reject(new Error('Identity hash worker failed'));
      };
      worker.postMessage({ bytes: sourceBytes, canonical });
    });
  } catch {
    return hashFileIdentity(sourceBytes, canonical);
  }
}

export function newQueueUseId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `use-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`;
}

export function entitlementKey(queueUseId: string, fileIdentity: string): string {
  return `${queueUseId}::${fileIdentity}`;
}

const IDENTITY_WORKER_SOURCE = `
self.onmessage = async (event) => {
  const bytes = event.data.bytes;
  const canonical = event.data.canonical;
  const suffix = new TextEncoder().encode('\\n' + canonical);
  const combined = new Uint8Array(bytes.byteLength + suffix.byteLength);
  combined.set(new Uint8Array(bytes), 0);
  combined.set(suffix, bytes.byteLength);
  const digest = await crypto.subtle.digest('SHA-256', combined);
  const hex = Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
  self.postMessage(hex);
};
`;
