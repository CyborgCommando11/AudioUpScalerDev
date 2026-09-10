import { describe, expect, it } from 'vitest';
import { envFlag, isPaymentsDevUnlock } from './config';
import {
  buildDevGrant,
  buildServerGrant,
  decideCanExport,
  findGrant,
  grantMatches,
  readGrantCache,
  upsertGrant,
} from './entitlements';
import { encodeOptionsForJob, jobIsEntitled, paidJobs } from './gates';
import { DEFAULT_OPTIONS } from '../../audio/codecs';

const paidServer = {
  allowed: true,
  status: 'paid' as const,
  fileIdentity: 'hash-a',
  queueUseId: 'use-a',
};

describe('decideCanExport', () => {
  it('fails closed when identity is missing', () => {
    expect(
      decideCanExport({
        online: true,
        authenticated: true,
        paymentsConfigured: true,
        devUnlockEnabled: false,
      })
    ).toEqual({ allowed: false, reason: 'missing-identity' });
  });

  it('fails closed when the row is not paid', () => {
    expect(
      decideCanExport({
        queueUseId: 'use-a',
        fileIdentity: 'hash-a',
        server: { allowed: false, status: 'pending', fileIdentity: 'hash-a' },
        online: true,
        authenticated: true,
        paymentsConfigured: true,
        devUnlockEnabled: false,
      })
    ).toEqual({ allowed: false, reason: 'unpaid' });
  });

  it('allows a server-verified paid row', () => {
    expect(
      decideCanExport({
        queueUseId: 'use-a',
        fileIdentity: 'hash-a',
        server: paidServer,
        online: true,
        authenticated: true,
        paymentsConfigured: true,
        devUnlockEnabled: false,
      })
    ).toEqual({ allowed: true, reason: 'paid' });
  });

  it('does not let one paid identity unlock another file in the batch', () => {
    expect(
      decideCanExport({
        queueUseId: 'use-b',
        fileIdentity: 'hash-b',
        server: { allowed: false, status: 'pending', fileIdentity: 'hash-b' },
        cached: buildServerGrant('use-a', 'hash-a', 'sig', Date.now() + 60_000),
        online: true,
        authenticated: true,
        paymentsConfigured: true,
        devUnlockEnabled: false,
      })
    ).toEqual({ allowed: false, reason: 'unpaid' });
  });

  it('rejects a cached grant that belongs to a different queue_use_id', () => {
    const cached = buildServerGrant('use-old', 'hash-a', 'sig', Date.now() + 60_000);
    expect(grantMatches(cached, 'use-new', 'hash-a')).toBe(false);
    expect(
      decideCanExport({
        queueUseId: 'use-new',
        fileIdentity: 'hash-a',
        cached,
        online: false,
        authenticated: true,
        paymentsConfigured: true,
        devUnlockEnabled: false,
      })
    ).toEqual({ allowed: false, reason: 'offline' });
  });

  it('honours a fresh signed cache while offline', () => {
    const cached = buildServerGrant('use-a', 'hash-a', 'sig', Date.now() + 60_000);
    expect(
      decideCanExport({
        queueUseId: 'use-a',
        fileIdentity: 'hash-a',
        cached,
        online: false,
        authenticated: true,
        paymentsConfigured: true,
        devUnlockEnabled: false,
      })
    ).toEqual({ allowed: true, reason: 'cached' });
  });

  it('fails closed when offline with no cache', () => {
    expect(
      decideCanExport({
        queueUseId: 'use-a',
        fileIdentity: 'hash-a',
        online: false,
        authenticated: true,
        paymentsConfigured: true,
        devUnlockEnabled: false,
      })
    ).toEqual({ allowed: false, reason: 'offline' });
  });

  it('fails closed when auth is missing and payments are configured', () => {
    expect(
      decideCanExport({
        queueUseId: 'use-a',
        fileIdentity: 'hash-a',
        cached: buildServerGrant('use-a', 'hash-a', 'sig', Date.now() + 60_000),
        online: true,
        authenticated: false,
        paymentsConfigured: true,
        devUnlockEnabled: false,
      })
    ).toEqual({ allowed: false, reason: 'unauthenticated' });
  });

  it('rejects an expired cache', () => {
    expect(
      decideCanExport({
        queueUseId: 'use-a',
        fileIdentity: 'hash-a',
        cached: buildServerGrant('use-a', 'hash-a', 'sig', Date.now() - 10),
        online: false,
        authenticated: true,
        paymentsConfigured: true,
        devUnlockEnabled: false,
      })
    ).toEqual({ allowed: false, reason: 'offline' });
  });

  it('ignores leftover dev grants when the flag is off', () => {
    expect(
      decideCanExport({
        queueUseId: 'use-a',
        fileIdentity: 'hash-a',
        cached: buildDevGrant('use-a', 'hash-a'),
        online: false,
        authenticated: false,
        paymentsConfigured: false,
        devUnlockEnabled: false,
      })
    ).toEqual({ allowed: false, reason: 'unpaid' });
  });

  it('allows a dev grant only when the explicit flag is on', () => {
    expect(
      decideCanExport({
        queueUseId: 'use-a',
        fileIdentity: 'hash-a',
        cached: buildDevGrant('use-a', 'hash-a'),
        online: false,
        authenticated: false,
        paymentsConfigured: false,
        devUnlockEnabled: true,
      })
    ).toEqual({ allowed: true, reason: 'dev' });
  });

  it('fails closed on a consumed row', () => {
    expect(
      decideCanExport({
        queueUseId: 'use-a',
        fileIdentity: 'hash-a',
        server: { allowed: false, status: 'consumed', fileIdentity: 'hash-a' },
        online: true,
        authenticated: true,
        paymentsConfigured: true,
        devUnlockEnabled: false,
      })
    ).toEqual({ allowed: false, reason: 'consumed' });
  });

  it('fails closed when the paid identity does not match current settings', () => {
    expect(
      decideCanExport({
        queueUseId: 'use-a',
        fileIdentity: 'hash-new',
        server: { allowed: true, status: 'paid', fileIdentity: 'hash-old' },
        online: true,
        authenticated: true,
        paymentsConfigured: true,
        devUnlockEnabled: false,
      })
    ).toEqual({ allowed: false, reason: 'mismatch' });
  });
});

describe('paidJobs', () => {
  it('keeps only the files that have their own entitlement', () => {
    const entitled = new Set(['use-a::hash-a']);
    const jobs = [
      { queueUseId: 'use-a', fileIdentity: 'hash-a' },
      { queueUseId: 'use-b', fileIdentity: 'hash-b' },
    ];
    expect(
      paidJobs(jobs, (queueUseId, fileIdentity) => entitled.has(`${queueUseId}::${fileIdentity}`))
    ).toEqual([jobs[0]]);
    expect(jobIsEntitled(jobs[1], () => false)).toBe(false);
  });
});

describe('encodeOptionsForJob', () => {
  it('caps an unpaid Full encode to a 30s preview', () => {
    const unpaid = encodeOptionsForJob({ ...DEFAULT_OPTIONS, previewSeconds: 0 }, false);
    expect(unpaid.previewSeconds).toBe(30);
    const paid = encodeOptionsForJob({ ...DEFAULT_OPTIONS, previewSeconds: 15 }, true);
    expect(paid.previewSeconds).toBe(0);
  });
});

describe('dev unlock flag', () => {
  it('defaults off so production fails closed', () => {
    expect(envFlag(undefined)).toBe(false);
    expect(envFlag('')).toBe(false);
    expect(isPaymentsDevUnlock({ VITE_PAYMENTS_DEV_UNLOCK: undefined })).toBe(false);
    expect(isPaymentsDevUnlock({ VITE_PAYMENTS_DEV_UNLOCK: 'true' })).toBe(true);
  });
});

describe('grant cache', () => {
  it('stores a grant keyed by queue_use_id and file_identity', () => {
    const storage = window.localStorage;
    const grant = buildDevGrant('use-a', 'hash-a');
    upsertGrant(storage, grant);
    expect(findGrant(readGrantCache(storage), 'use-a', 'hash-a')?.queueUseId).toBe('use-a');
    expect(findGrant(readGrantCache(storage), 'use-new', 'hash-a')).toBeNull();
  });
});
