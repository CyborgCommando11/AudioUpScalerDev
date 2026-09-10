import { createClient, SupabaseClient } from '@supabase/supabase-js';
import {
  clearByoCredentials,
  hostedCredentials,
  isLocalCloudEnabled,
  loadByoCredentials,
  saveByoCredentials,
  setLocalCloudEnabled,
  validateSupabaseCredentials,
} from './credentials';
import { BYO_QUOTA_BYTES, CloudKind, HOSTED_QUOTA_BYTES, LOCAL_QUOTA_BYTES, SupabaseCredentials } from './types';

export interface CloudConnection {
  kind: CloudKind;
  client: SupabaseClient | null;
  credentials: SupabaseCredentials | null;
}

type Listener = (connection: CloudConnection) => void;

const clients = new Map<string, SupabaseClient>();
const listeners = new Set<Listener>();
let current: CloudConnection = { kind: 'none', client: null, credentials: null };
let hydrated = false;

function clientKey(credentials: SupabaseCredentials): string {
  return `${credentials.source}:${credentials.url}:${credentials.anonKey}`;
}

export function createSupabaseFromCredentials(credentials: SupabaseCredentials): SupabaseClient {
  const key = clientKey(credentials);
  const existing = clients.get(key);
  if (existing) return existing;
  const client = createClient(credentials.url, credentials.anonKey, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      storageKey: `audio-upscaler.auth.${credentials.source}.${encodeURIComponent(credentials.url)}`,
    },
  });
  clients.set(key, client);
  return client;
}

/** Hosted app project only — never the BYO or “this browser” My Cloud client. */
export function getHostedSupabase(): SupabaseClient | null {
  const hosted = hostedCredentials();
  if (!hosted) return null;
  return createSupabaseFromCredentials(hosted);
}

export function quotaLimitFor(kind: CloudKind): number {
  if (kind === 'hosted') return HOSTED_QUOTA_BYTES;
  if (kind === 'byo') return BYO_QUOTA_BYTES;
  if (kind === 'local') return LOCAL_QUOTA_BYTES;
  return 0;
}

function storageOf(): Storage | null {
  try {
    return typeof window === 'undefined' ? null : window.localStorage;
  } catch {
    return null;
  }
}

export function resolveCloudConnection(storage: Storage | null = storageOf()): CloudConnection {
  const byo = storage ? loadByoCredentials(storage) : null;
  if (byo) {
    return { kind: 'byo', client: createSupabaseFromCredentials(byo), credentials: byo };
  }
  if (storage && isLocalCloudEnabled(storage)) {
    return { kind: 'local', client: null, credentials: null };
  }
  const hosted = hostedCredentials();
  if (hosted) {
    return { kind: 'hosted', client: createSupabaseFromCredentials(hosted), credentials: hosted };
  }
  return { kind: 'none', client: null, credentials: null };
}

function publish(next: CloudConnection): CloudConnection {
  current = next;
  hydrated = true;
  for (const listener of listeners) listener(current);
  return current;
}

export function getCloudConnection(): CloudConnection {
  if (!hydrated) {
    current = resolveCloudConnection();
    hydrated = true;
  }
  return current;
}

export function getSupabase(): SupabaseClient | null {
  return getCloudConnection().client;
}

export function isSupabaseConfigured(): boolean {
  return getSupabase() !== null;
}

export function subscribeCloud(listener: Listener): () => void {
  listeners.add(listener);
  listener(getCloudConnection());
  return () => {
    listeners.delete(listener);
  };
}

export function connectByo(url: string, anonKey: string, storage: Storage | null = storageOf()): CloudConnection {
  const check = validateSupabaseCredentials(url, anonKey);
  if (!check.ok) {
    throw new Error(check.errors.url ?? check.errors.anonKey ?? 'Invalid Supabase credentials.');
  }
  if (!storage) throw new Error('localStorage is not available.');
  setLocalCloudEnabled(false, storage);
  const credentials = saveByoCredentials({ url: check.url, anonKey: check.anonKey }, storage);
  return publish({
    kind: 'byo',
    client: createSupabaseFromCredentials(credentials),
    credentials,
  });
}

export function connectLocal(storage: Storage | null = storageOf()): CloudConnection {
  if (!storage) throw new Error('localStorage is not available.');
  clearByoCredentials(storage);
  setLocalCloudEnabled(true, storage);
  return publish({ kind: 'local', client: null, credentials: null });
}

export function connectHosted(storage: Storage | null = storageOf()): CloudConnection {
  if (storage) {
    clearByoCredentials(storage);
    setLocalCloudEnabled(false, storage);
  }
  const hosted = hostedCredentials();
  if (!hosted) {
    return publish({ kind: 'none', client: null, credentials: null });
  }
  return publish({
    kind: 'hosted',
    client: createSupabaseFromCredentials(hosted),
    credentials: hosted,
  });
}

export function disconnectCloud(storage: Storage | null = storageOf()): CloudConnection {
  if (storage) {
    clearByoCredentials(storage);
    setLocalCloudEnabled(false, storage);
  }
  const hosted = hostedCredentials();
  if (hosted) {
    return publish({
      kind: 'hosted',
      client: createSupabaseFromCredentials(hosted),
      credentials: hosted,
    });
  }
  return publish({ kind: 'none', client: null, credentials: null });
}

/** Test helper — drop module state after localStorage.clear(). */
export function resetCloudConnectionForTests(): void {
  clients.clear();
  hydrated = false;
  current = { kind: 'none', client: null, credentials: null };
}
