import { GRANT_TTL_MS } from './config';
import { entitlementKey } from './identity';

export type EntitlementStatus = 'pending' | 'paid' | 'failed' | 'consumed';

export type ExportDenyReason =
  | 'missing-identity'
  | 'unpaid'
  | 'offline'
  | 'unauthenticated'
  | 'consumed'
  | 'mismatch';

/** `free` is only ever returned while `VITE_PAYMENTS_ENABLED` is off. */
export type ExportAllowReason = 'paid' | 'cached' | 'dev' | 'free';

export type ExportDecision =
  | { allowed: true; reason: ExportAllowReason }
  | { allowed: false; reason: ExportDenyReason };

export interface CachedGrant {
  queueUseId: string;
  fileIdentity: string;
  expiresAt: number;
  source: 'server' | 'dev';
  signature: string;
}

export interface ServerEntitlement {
  allowed: boolean;
  status?: EntitlementStatus;
  fileIdentity?: string;
  queueUseId?: string;
  grant?: CachedGrant | null;
}

export interface ExportDecisionInput {
  queueUseId?: string;
  fileIdentity?: string;
  server?: ServerEntitlement | null;
  cached?: CachedGrant | null;
  online: boolean;
  authenticated: boolean;
  paymentsConfigured: boolean;
  devUnlockEnabled: boolean;
  now?: number;
}

export const ENTITLEMENT_CACHE_KEY = 'audio-upscaler.entitlements.v1';

export function grantMatches(
  grant: CachedGrant,
  queueUseId: string,
  fileIdentity: string
): boolean {
  return grant.queueUseId === queueUseId && grant.fileIdentity === fileIdentity;
}

export function isGrantFresh(grant: CachedGrant, now = Date.now()): boolean {
  return Number.isFinite(grant.expiresAt) && grant.expiresAt > now;
}

function usableCache(
  grant: CachedGrant | null | undefined,
  queueUseId: string,
  fileIdentity: string,
  devUnlockEnabled: boolean,
  now: number
): CachedGrant | null {
  if (!grant) return null;
  if (!grantMatches(grant, queueUseId, fileIdentity)) return null;
  if (!isGrantFresh(grant, now)) return null;
  if (grant.source === 'dev' && !devUnlockEnabled) return null;
  if (grant.source !== 'server' && grant.source !== 'dev') return null;
  return grant;
}

/**
 * Fail closed. There is no account-wide premium boolean. A cached grant for
 * one queue_use_id must not unlock a newly queued file with the same
 * file_identity.
 */
export function decideCanExport(input: ExportDecisionInput): ExportDecision {
  const now = input.now ?? Date.now();
  const queueUseId = input.queueUseId?.trim();
  const fileIdentity = input.fileIdentity?.trim();

  if (!queueUseId || !fileIdentity) {
    return { allowed: false, reason: 'missing-identity' };
  }

  const cached = usableCache(
    input.cached,
    queueUseId,
    fileIdentity,
    input.devUnlockEnabled,
    now
  );

  if (input.online && input.paymentsConfigured) {
    if (!input.authenticated) {
      return { allowed: false, reason: 'unauthenticated' };
    }
    if (input.server) {
      if (input.server.status === 'consumed') {
        return { allowed: false, reason: 'consumed' };
      }
      const serverIdentity = input.server.fileIdentity ?? fileIdentity;
      if (serverIdentity !== fileIdentity) {
        return { allowed: false, reason: 'mismatch' };
      }
      if (input.server.allowed && input.server.status === 'paid') {
        return { allowed: true, reason: 'paid' };
      }
      if (input.server.allowed) {
        return { allowed: true, reason: 'paid' };
      }
      return { allowed: false, reason: 'unpaid' };
    }
  }

  if (cached) {
    return { allowed: true, reason: cached.source === 'dev' ? 'dev' : 'cached' };
  }

  if (!input.online && input.paymentsConfigured) {
    return { allowed: false, reason: 'offline' };
  }

  return { allowed: false, reason: 'unpaid' };
}

export function buildDevGrant(
  queueUseId: string,
  fileIdentity: string,
  now = Date.now(),
  ttlMs = GRANT_TTL_MS
): CachedGrant {
  return {
    queueUseId,
    fileIdentity,
    expiresAt: now + ttlMs,
    source: 'dev',
    signature: `dev:${queueUseId}:${fileIdentity}:${now + ttlMs}`,
  };
}

export function buildServerGrant(
  queueUseId: string,
  fileIdentity: string,
  signature: string,
  expiresAt: number
): CachedGrant {
  return {
    queueUseId,
    fileIdentity,
    expiresAt,
    source: 'server',
    signature,
  };
}

export function readGrantCache(storage: Storage): CachedGrant[] {
  try {
    const raw = storage.getItem(ENTITLEMENT_CACHE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(isCachedGrant);
  } catch {
    return [];
  }
}

export function writeGrantCache(storage: Storage, grants: CachedGrant[]): void {
  try {
    storage.setItem(ENTITLEMENT_CACHE_KEY, JSON.stringify(grants));
  } catch {
    // Quota failures must not unlock anything or break processing.
  }
}

export function upsertGrant(storage: Storage, grant: CachedGrant): CachedGrant[] {
  const next = readGrantCache(storage).filter(
    (entry) => entitlementKey(entry.queueUseId, entry.fileIdentity) !== entitlementKey(grant.queueUseId, grant.fileIdentity)
  );
  next.push(grant);
  writeGrantCache(storage, next);
  return next;
}

export function findGrant(
  grants: CachedGrant[],
  queueUseId: string,
  fileIdentity: string
): CachedGrant | null {
  return grants.find((grant) => grantMatches(grant, queueUseId, fileIdentity)) ?? null;
}

function isCachedGrant(value: unknown): value is CachedGrant {
  if (!value || typeof value !== 'object') return false;
  const grant = value as CachedGrant;
  return (
    typeof grant.queueUseId === 'string' &&
    typeof grant.fileIdentity === 'string' &&
    typeof grant.expiresAt === 'number' &&
    (grant.source === 'server' || grant.source === 'dev') &&
    typeof grant.signature === 'string'
  );
}
