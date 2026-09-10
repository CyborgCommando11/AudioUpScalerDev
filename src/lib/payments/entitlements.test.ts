import { describe, expect, it } from 'vitest';
import { envFlag, isPaymentsDevUnlock, isPaymentsEnabled } from './config';
import {
  buildDevGrant,
  buildServerGrant,
  decideCanExport,
  findGrant,
  grantMatches,
  readGrantCache,
  upsertGrant,
} from './entitlements';
import {
  encodeOptionsForJob,
  jobIsEntitled,
  jobNeedsFullEncode,
  paidJobs,
  unpaidJobs,
} from './gates';
import { buildOutputFilename, DEFAULT_OPTIONS } from '../../audio/codecs';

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
      paidJobs(
        jobs,
        (queueUseId, fileIdentity) => entitled.has(`${queueUseId}::${fileIdentity}`),
        true
      )
    ).toEqual([jobs[0]]);
    expect(jobIsEntitled(jobs[1], () => false, true)).toBe(false);
  });

  it('exports everything once the gate is switched off', () => {
    const jobs = [
      { queueUseId: 'use-a', fileIdentity: 'hash-a' },
      { queueUseId: 'use-b', fileIdentity: undefined },
    ];
    expect(paidJobs(jobs, () => false, false)).toEqual(jobs);
    expect(unpaidJobs(jobs, () => false, false)).toEqual([]);
    expect(jobIsEntitled(jobs[1], () => false, false)).toBe(true);
  });
});

describe('encodeOptionsForJob', () => {
  it('caps an unpaid Full encode to a 30s preview', () => {
    const unpaid = encodeOptionsForJob({ ...DEFAULT_OPTIONS, previewSeconds: 0 }, false, true);
    expect(unpaid.previewSeconds).toBe(30);
    const paid = encodeOptionsForJob({ ...DEFAULT_OPTIONS, previewSeconds: 15 }, true, true);
    expect(paid.previewSeconds).toBe(0);
  });

  it('encodes full length with the gate off and no entitlement', () => {
    const full = encodeOptionsForJob({ ...DEFAULT_OPTIONS, previewSeconds: 0 }, false, false);
    expect(full.previewSeconds).toBe(0);
    expect(buildOutputFilename('track.wav', full)).not.toMatch(/preview/);
  });

  it('still honours a preview length the user picked themselves', () => {
    const chosen = encodeOptionsForJob({ ...DEFAULT_OPTIONS, previewSeconds: 30 }, false, false);
    expect(chosen.previewSeconds).toBe(30);
  });
});

describe('jobNeedsFullEncode', () => {
  const preview = {
    options: { ...DEFAULT_OPTIONS, previewSeconds: 30 },
    result: { blob: new Blob(['x']) },
  } as Parameters<typeof jobNeedsFullEncode>[0];

  it('asks a paid preview to re-encode while the gate is on', () => {
    expect(jobNeedsFullEncode(preview, true, true)).toBe(true);
  });

  it('never asks for a second pass while the gate is off', () => {
    expect(jobNeedsFullEncode(preview, true, false)).toBe(false);
  });
});

describe('stale entitlement state', () => {
  it('is ignored entirely once payments are disabled', () => {
    const storage = window.localStorage;
    storage.clear();
    upsertGrant(storage, buildDevGrant('use-old', 'hash-old', 1000));
    // A grant left over from a paywalled build must not decide anything now.
    expect(jobIsEntitled({ queueUseId: 'use-old', fileIdentity: 'hash-old' }, () => false, false)).toBe(
      true
    );
    expect(jobIsEntitled({ queueUseId: 'use-new', fileIdentity: 'hash-new' }, () => false, false)).toBe(
      true
    );
    expect(readGrantCache(storage)).toHaveLength(1);
  });
});

describe('payments master switch', () => {
  it('defaults off so a fresh clone can download', () => {
    expect(isPaymentsEnabled({})).toBe(false);
    expect(isPaymentsEnabled({ VITE_PAYMENTS_ENABLED: undefined })).toBe(false);
    expect(isPaymentsEnabled({ VITE_PAYMENTS_ENABLED: 'false' })).toBe(false);
  });

  it('turns the per-file gate back on with one variable', () => {
    expect(isPaymentsEnabled({ VITE_PAYMENTS_ENABLED: 'true' })).toBe(true);
    expect(isPaymentsEnabled({ VITE_PAYMENTS_ENABLED: '1' })).toBe(true);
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
