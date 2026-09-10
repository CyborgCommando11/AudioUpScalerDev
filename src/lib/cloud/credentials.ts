import { BYO_STORAGE_KEY, LOCAL_CLOUD_KEY, SupabaseCredentials } from './types';

export interface CredentialErrors {
  url?: string;
  anonKey?: string;
}

export interface CredentialValidation {
  ok: boolean;
  url: string;
  anonKey: string;
  errors: CredentialErrors;
}

function trim(value: string): string {
  return value.trim();
}

function decodeJwtPayload(token: string): Record<string, unknown> | null {
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  try {
    const padded = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const json = atob(padded);
    const parsed: unknown = JSON.parse(json);
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

export function validateSupabaseUrl(raw: string): string | undefined {
  const url = trim(raw);
  if (!url) return 'Project URL is required.';

  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return 'Enter a valid project URL, for example https://abcd.supabase.co';
  }

  const local = parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1';
  if (parsed.protocol === 'http:' && !local) {
    return 'Use HTTPS for hosted Supabase projects.';
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return 'URL must start with https://';
  }
  if (!parsed.hostname) return 'Enter a valid project URL.';
  return undefined;
}

export function validateAnonKey(raw: string): string | undefined {
  const key = trim(raw);
  if (!key) return 'Anon key is required.';
  if (/\s/.test(key)) return 'Anon key cannot contain spaces.';
  if (key.length < 20) return 'That key looks too short to be a Supabase anon key.';

  const payload = decodeJwtPayload(key);
  if (payload) {
    const role = typeof payload.role === 'string' ? payload.role : '';
    if (role === 'service_role') {
      return 'Paste the anon (public) key, never the service role key.';
    }
    if (role && role !== 'anon' && role !== 'authenticated') {
      return 'Paste the anon (public) key from Project Settings → API.';
    }
    return undefined;
  }

  if (key.startsWith('sb_secret') || key.toLowerCase().includes('service_role')) {
    return 'Paste the anon (public) key, never the service role key.';
  }
  if (key.startsWith('sb_publishable') || key.startsWith('sb_')) return undefined;

  return 'Paste the anon (public) JWT or publishable key from Project Settings → API.';
}

export function validateSupabaseCredentials(url: string, anonKey: string): CredentialValidation {
  const errors: CredentialErrors = {};
  const urlError = validateSupabaseUrl(url);
  const keyError = validateAnonKey(anonKey);
  if (urlError) errors.url = urlError;
  if (keyError) errors.anonKey = keyError;
  return {
    ok: !urlError && !keyError,
    url: trim(url),
    anonKey: trim(anonKey),
    errors,
  };
}

export interface HostedEnv {
  VITE_SUPABASE_URL?: string;
  VITE_SUPABASE_ANON_KEY?: string;
}

function readHostedEnv(env?: HostedEnv): HostedEnv {
  if (env) return env;
  const meta = import.meta.env as HostedEnv;
  return meta;
}

export function hostedCredentials(env?: HostedEnv): SupabaseCredentials | null {
  const values = readHostedEnv(env);
  const url = values.VITE_SUPABASE_URL?.trim() ?? '';
  const anonKey = values.VITE_SUPABASE_ANON_KEY?.trim() ?? '';
  if (!url || !anonKey) return null;
  const check = validateSupabaseCredentials(url, anonKey);
  if (!check.ok) return null;
  return { url: check.url, anonKey: check.anonKey, source: 'env' };
}

export function loadByoCredentials(storage: Storage = window.localStorage): SupabaseCredentials | null {
  try {
    const raw = storage.getItem(BYO_STORAGE_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return null;
    const record = parsed as { url?: unknown; anonKey?: unknown };
    if (typeof record.url !== 'string' || typeof record.anonKey !== 'string') return null;
    const check = validateSupabaseCredentials(record.url, record.anonKey);
    if (!check.ok) return null;
    return { url: check.url, anonKey: check.anonKey, source: 'byo' };
  } catch {
    return null;
  }
}

export function saveByoCredentials(
  credentials: Pick<SupabaseCredentials, 'url' | 'anonKey'>,
  storage: Storage = window.localStorage
): SupabaseCredentials {
  const check = validateSupabaseCredentials(credentials.url, credentials.anonKey);
  if (!check.ok) {
    throw new Error(check.errors.url ?? check.errors.anonKey ?? 'Invalid Supabase credentials.');
  }
  const stored: SupabaseCredentials = { url: check.url, anonKey: check.anonKey, source: 'byo' };
  storage.setItem(BYO_STORAGE_KEY, JSON.stringify(stored));
  return stored;
}

export function clearByoCredentials(storage: Storage = window.localStorage): void {
  try {
    storage.removeItem(BYO_STORAGE_KEY);
  } catch {
    // Clearing is a convenience; ignore quota / private-mode failures.
  }
}

export function isLocalCloudEnabled(storage: Storage = window.localStorage): boolean {
  try {
    return storage.getItem(LOCAL_CLOUD_KEY) === '1';
  } catch {
    return false;
  }
}

export function setLocalCloudEnabled(enabled: boolean, storage: Storage = window.localStorage): void {
  try {
    if (enabled) storage.setItem(LOCAL_CLOUD_KEY, '1');
    else storage.removeItem(LOCAL_CLOUD_KEY);
  } catch {
    // Same as other preference writes — never block the app.
  }
}
