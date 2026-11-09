import { describe, expect, it } from 'vitest';
import {
  connectByo,
  connectLocal,
  disconnectCloud,
  getCloudConnection,
  getHostedSupabase,
  getSupabase,
  quotaLimitFor,
} from './connection';
import { BYO_QUOTA_BYTES, LOCAL_QUOTA_BYTES } from './types';

const TEST_ANON_JWT =
  'eyJhbGciOiJub25lIn0.eyJyb2xlIjoiYW5vbiIsImlzcyI6InN1cGFiYXNlIn0.c2ln';

describe('cloud connection', () => {
  it('starts disconnected when no env or BYO is present', () => {
    expect(getCloudConnection().kind).toBe('none');
    expect(getSupabase()).toBeNull();
  });

  it('creates a BYO client from pasted credentials', () => {
    const connection = connectByo('https://abcd.supabase.co', TEST_ANON_JWT);
    expect(connection.kind).toBe('byo');
    expect(connection.client).toBeTruthy();
    expect(getSupabase()).toBe(connection.client);
    expect(quotaLimitFor('byo')).toBe(BYO_QUOTA_BYTES);
  });

  it('switches to the local stand-in without a Supabase client', () => {
    connectLocal();
    expect(getCloudConnection()).toEqual({ kind: 'local', client: null, credentials: null });
    expect(getSupabase()).toBeNull();
    expect(getHostedSupabase()).toBeNull();
    expect(quotaLimitFor('local')).toBe(LOCAL_QUOTA_BYTES);
  });

  it('keeps payments on the hosted client when My Cloud is BYO or local', () => {
    connectByo('https://abcd.supabase.co', TEST_ANON_JWT);
    expect(getSupabase()).toBeTruthy();
    expect(getHostedSupabase()).toBeNull();
    connectLocal();
    expect(getSupabase()).toBeNull();
    expect(getHostedSupabase()).toBeNull();
  });

  it('disconnects back to none when hosted env is absent', () => {
    connectByo('https://abcd.supabase.co', TEST_ANON_JWT);
    disconnectCloud();
    expect(getCloudConnection().kind).toBe('none');
  });
});
