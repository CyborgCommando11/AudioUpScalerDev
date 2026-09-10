import { describe, expect, it } from 'vitest';
import { EntitlementClient } from './client';

describe('EntitlementClient', () => {
  it('keeps downloads locked when nothing is configured', async () => {
    const client = new EntitlementClient({
      storage: window.localStorage,
      supabase: null,
      paymentsConfigured: false,
      devUnlockEnabled: false,
      isOnline: () => true,
    });

    const decision = await client.canExport('use-a', 'hash-a');
    expect(decision.allowed).toBe(false);
    expect(client.isEntitled('use-a', 'hash-a')).toBe(false);
  });

  it('unlocks only the file that received a dev grant', async () => {
    const client = new EntitlementClient({
      storage: window.localStorage,
      supabase: null,
      paymentsConfigured: false,
      devUnlockEnabled: true,
      isOnline: () => false,
    });

    expect(client.grantDevUnlock('use-a', 'hash-a')).toEqual({ allowed: true, reason: 'dev' });
    expect(client.isEntitled('use-a', 'hash-a')).toBe(true);
    expect(client.isEntitled('use-b', 'hash-b')).toBe(false);

    const other = await client.canExport('use-b', 'hash-a');
    expect(other.allowed).toBe(false);
  });

  it('refuses a dev grant when the flag is off', () => {
    const client = new EntitlementClient({
      storage: window.localStorage,
      supabase: null,
      paymentsConfigured: false,
      devUnlockEnabled: false,
    });

    expect(client.grantDevUnlock('use-a', 'hash-a').allowed).toBe(false);
    expect(client.isEntitled('use-a', 'hash-a')).toBe(false);
  });
});
