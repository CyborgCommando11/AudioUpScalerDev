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

/**
 * `abcdefgh` style project refs, as printed in the Supabase dashboard. Only
 * letters and digits: a bare word with punctuation is a typo, not a ref.
 */
const BARE_PROJECT_REF = /^[a-z0-9]{4,}$/i;
const LOCAL_HOST = /^(localhost|127\.0\.0\.1)(:\d+)?$/;
const DASHBOARD_PROJECT = /^\/(?:dashboard\/)?project\/([a-z0-9-]+)/i;

/**
 * Accepts what people actually paste: a bare project ref, a host with no
 * scheme, a URL with a trailing slash or a path, or the dashboard link they
 * were already looking at. Anything unrecognised is returned trimmed so
 * `validateSupabaseUrl` can explain it.
 */
export function normaliseProjectUrl(raw: string): string {
  const value = trim(raw).replace(/\/+$/, '');
  if (!value) return '';

  if (/^[a-z][a-z0-9+.-]*:\/\//i.test(value)) {
    let parsed: URL;
    try {
      parsed = new URL(value);
    } catch {
      return value;
    }
    const dashboard = parsed.hostname.endsWith('supabase.com')
      ? DASHBOARD_PROJECT.exec(parsed.pathname)
      : null;
    if (dashboard) return `https://${dashboard[1]}.supabase.co`;
    return parsed.origin;
  }

  if (LOCAL_HOST.test(value)) return `http://${value}`;

  if (value.includes('.') || value.includes('/') || value.includes(':')) {
    try {
      return normaliseProjectUrl(`https://${value}`);
    } catch {
      return value;
    }
  }

  if (BARE_PROJECT_REF.test(value)) return `https://${value}.supabase.co`;
  return value;
}

/** The ref Supabase uses in dashboard links, when the URL is a hosted one. */
export function projectRefFrom(rawUrl: string): string | null {
  const url = normaliseProjectUrl(rawUrl);
  if (!url) return null;
  try {
    const { hostname } = new URL(url);
    if (!hostname.endsWith('.supabase.co') && !hostname.endsWith('.supabase.in')) return null;
    const ref = hostname.split('.')[0];
    return ref && ref !== 'www' ? ref : null;
  } catch {
    return null;
  }
}

/** Deep link straight to a blank query in that project's SQL editor. */
export function sqlEditorUrlFor(rawUrl: string): string | null {
  const ref = projectRefFrom(rawUrl);
  return ref ? `https://supabase.com/dashboard/project/${ref}/sql/new` : null;
}

export function validateSupabaseUrl(raw: string): string | undefined {
  const url = normaliseProjectUrl(raw);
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
  if (parsed.hostname.endsWith('supabase.com')) {
    return 'That is the dashboard, not the API URL. Paste the project ref or https://<ref>.supabase.co';
  }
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
    url: normaliseProjectUrl(url),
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
