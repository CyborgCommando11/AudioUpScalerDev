import { ProcessingOptions } from '../types/audio';
import { DEFAULT_OPTIONS } from '../audio/codecs';
import { applySettingsPatch, settingsPatch } from './settings';

export const SETTINGS_URL_KIND = 'audioupscaler.settings.v1';

export const SETTINGS_HASH_KEY = 's';

/**
 * Encodes UTF-8 JSON as URL-safe base64 so a settings recipe can live in the
 * hash. Audio bytes are never included.
 */
export function encodeJsonHash(value: unknown): string {
  const json = JSON.stringify(value);
  const bytes = new TextEncoder().encode(json);
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

export function decodeJsonHash(token: string): unknown {
  const padded = token.replace(/-/g, '+').replace(/_/g, '/');
  const pad = padded.length % 4 === 0 ? '' : '='.repeat(4 - (padded.length % 4));
  const binary = atob(padded + pad);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index);
  }
  return JSON.parse(new TextDecoder().decode(bytes));
}

export function encodeSettingsToken(options: ProcessingOptions): string {
  const patch = settingsPatch(options);
  return encodeJsonHash({
    k: SETTINGS_URL_KIND,
    ...patch,
  });
}

export function parseSettingsToken(token: string): Partial<ProcessingOptions> | null {
  try {
    const parsed = decodeJsonHash(token);
    if (!parsed || typeof parsed !== 'object') return null;
    const body = parsed as Record<string, unknown>;
    if (body.k !== SETTINGS_URL_KIND && body.kind !== SETTINGS_URL_KIND) return null;
    const rest = { ...body };
    delete rest.k;
    delete rest.kind;
    return rest as Partial<ProcessingOptions>;
  } catch {
    return null;
  }
}

function tokenFromHash(hash: string): string | null {
  const raw = hash.startsWith('#') ? hash.slice(1) : hash;
  if (!raw) return null;

  const params = new URLSearchParams(raw.includes('=') ? raw : `s=${raw}`);
  return params.get(SETTINGS_HASH_KEY) ?? params.get('settings');
}

function tokenFromSearch(search: string): string | null {
  const params = new URLSearchParams(search.startsWith('?') ? search.slice(1) : search);
  return params.get(SETTINGS_HASH_KEY) ?? params.get('settings');
}

/**
 * Reads a settings recipe from the hash (preferred) or query string.
 * Returns a patch to apply onto the defaults — never onto stale local settings
 * — so a shared URL is a complete recipe.
 */
export function parseSettingsFromLocation(location: {
  hash: string;
  search: string;
}): Partial<ProcessingOptions> | null {
  const hashToken = tokenFromHash(location.hash);
  const fromHash = hashToken ? parseSettingsToken(hashToken) : null;
  if (fromHash) return fromHash;

  // A hash used for something else (`#privacy`) must not swallow `?s=`.
  const searchToken = tokenFromSearch(location.search);
  return searchToken ? parseSettingsToken(searchToken) : null;
}

export function settingsFromLocation(
  location: { hash: string; search: string },
  fallback: ProcessingOptions = DEFAULT_OPTIONS
): ProcessingOptions {
  const patch = parseSettingsFromLocation(location);
  return patch ? applySettingsPatch(DEFAULT_OPTIONS, patch) : fallback;
}

export function buildShareUrl(
  options: ProcessingOptions,
  location: Pick<Location, 'origin' | 'pathname'> = window.location
): string {
  return `${location.origin}${location.pathname}#${SETTINGS_HASH_KEY}=${encodeSettingsToken(options)}`;
}
