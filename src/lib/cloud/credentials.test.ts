import { describe, expect, it } from 'vitest';
import {
  clearByoCredentials,
  hostedCredentials,
  loadByoCredentials,
  normaliseProjectUrl,
  projectRefFrom,
  saveByoCredentials,
  sqlEditorUrlFor,
  validateAnonKey,
  validateSupabaseCredentials,
  validateSupabaseUrl,
} from './credentials';
import { createSupabaseFromCredentials } from './connection';
import { BYO_STORAGE_KEY } from './types';

export const TEST_ANON_JWT =
  'eyJhbGciOiJub25lIn0.eyJyb2xlIjoiYW5vbiIsImlzcyI6InN1cGFiYXNlIn0.c2ln';

const SERVICE_JWT =
  'eyJhbGciOiJub25lIn0.eyJyb2xlIjoic2VydmljZV9yb2xlIiwiaXNzIjoic3VwYWJhc2UifQ.c2ln';

describe('validateSupabaseUrl', () => {
  it('requires a value', () => {
    expect(validateSupabaseUrl('')).toMatch(/required/i);
    expect(validateSupabaseUrl('   ')).toMatch(/required/i);
  });

  it('rejects a non-URL', () => {
    expect(validateSupabaseUrl('not a url')).toMatch(/valid project URL/i);
  });

  it('rejects http for hosted projects', () => {
    expect(validateSupabaseUrl('http://abcd.supabase.co')).toMatch(/HTTPS/i);
  });

  it('accepts https hosted and http localhost', () => {
    expect(validateSupabaseUrl('https://abcd.supabase.co')).toBeUndefined();
    expect(validateSupabaseUrl('http://127.0.0.1:54321')).toBeUndefined();
    expect(validateSupabaseUrl('http://localhost:54321')).toBeUndefined();
  });
});

describe('normaliseProjectUrl', () => {
  it('expands a bare project ref', () => {
    expect(normaliseProjectUrl('abc123')).toBe('https://abc123.supabase.co');
  });

  it('trims whitespace and trailing slashes', () => {
    expect(normaliseProjectUrl('  https://abcd.supabase.co///  ')).toBe(
      'https://abcd.supabase.co'
    );
    expect(normaliseProjectUrl(' abc123/ ')).toBe('https://abc123.supabase.co');
  });

  it('adds the scheme to a bare host and drops any path', () => {
    expect(normaliseProjectUrl('abcd.supabase.co')).toBe('https://abcd.supabase.co');
    expect(normaliseProjectUrl('https://abcd.supabase.co/rest/v1')).toBe(
      'https://abcd.supabase.co'
    );
  });

  it('recovers the API URL from a pasted dashboard link', () => {
    expect(normaliseProjectUrl('https://supabase.com/dashboard/project/abc123/settings/api')).toBe(
      'https://abc123.supabase.co'
    );
  });

  it('keeps a local project on http', () => {
    expect(normaliseProjectUrl('localhost:54321')).toBe('http://localhost:54321');
    expect(normaliseProjectUrl('http://127.0.0.1:54321/')).toBe('http://127.0.0.1:54321');
  });

  it('leaves nonsense alone so validation can explain it', () => {
    expect(normaliseProjectUrl('not-a-url')).toBe('not-a-url');
    expect(validateSupabaseUrl('not-a-url')).toMatch(/valid project URL/i);
  });
});

describe('project ref helpers', () => {
  it('reads the ref out of a hosted URL', () => {
    expect(projectRefFrom('abc123')).toBe('abc123');
    expect(projectRefFrom('https://abc123.supabase.co')).toBe('abc123');
    expect(projectRefFrom('http://localhost:54321')).toBeNull();
  });

  it('deep links to that project’s SQL editor', () => {
    expect(sqlEditorUrlFor('abc123')).toBe(
      'https://supabase.com/dashboard/project/abc123/sql/new'
    );
    expect(sqlEditorUrlFor('http://localhost:54321')).toBeNull();
  });
});

describe('validateAnonKey', () => {
  it('requires a long key without spaces', () => {
    expect(validateAnonKey('')).toMatch(/required/i);
    expect(validateAnonKey('short')).toMatch(/too short/i);
    expect(validateAnonKey('eyJhbGciOiJub25lIn0 eyJyb2xlIjoiYW5vbiJ9 c2ln')).toMatch(/spaces/i);
  });

  it('rejects a service role JWT', () => {
    expect(validateAnonKey(SERVICE_JWT)).toMatch(/service role/i);
  });

  it('accepts an anon JWT and a publishable key', () => {
    expect(validateAnonKey(TEST_ANON_JWT)).toBeUndefined();
    expect(validateAnonKey('sb_publishable_abcdefghijklmnopqrstuvwxyz')).toBeUndefined();
  });
});

describe('validateSupabaseCredentials', () => {
  it('is ok only when both fields pass', () => {
    expect(validateSupabaseCredentials('https://abcd.supabase.co', TEST_ANON_JWT).ok).toBe(true);
    expect(validateSupabaseCredentials('', TEST_ANON_JWT).ok).toBe(false);
    expect(validateSupabaseCredentials('https://abcd.supabase.co', '').ok).toBe(false);
  });
});

describe('BYO persistence', () => {
  it('round-trips valid credentials and refuses invalid ones', () => {
    const stored = saveByoCredentials({
      url: 'https://abcd.supabase.co',
      anonKey: TEST_ANON_JWT,
    });
    expect(stored.source).toBe('byo');
    expect(loadByoCredentials()?.url).toBe('https://abcd.supabase.co');
    expect(window.localStorage.getItem(BYO_STORAGE_KEY)).toContain('abcd.supabase.co');

    clearByoCredentials();
    expect(loadByoCredentials()).toBeNull();

    expect(() =>
      saveByoCredentials({ url: 'not-a-url', anonKey: TEST_ANON_JWT })
    ).toThrow(/valid project URL/i);
  });

  it('creates a Supabase client from BYO credentials', () => {
    const client = createSupabaseFromCredentials({
      url: 'https://abcd.supabase.co',
      anonKey: TEST_ANON_JWT,
      source: 'byo',
    });
    expect(client).toBeTruthy();
    expect(typeof client.auth.getSession).toBe('function');
    expect(typeof client.storage.from).toBe('function');
  });

  it('ignores hosted env when URL or key is missing', () => {
    expect(hostedCredentials({ VITE_SUPABASE_URL: '', VITE_SUPABASE_ANON_KEY: TEST_ANON_JWT })).toBeNull();
    expect(
      hostedCredentials({
        VITE_SUPABASE_URL: 'https://abcd.supabase.co',
        VITE_SUPABASE_ANON_KEY: TEST_ANON_JWT,
      })
    ).toEqual({
      url: 'https://abcd.supabase.co',
      anonKey: TEST_ANON_JWT,
      source: 'env',
    });
  });
});
