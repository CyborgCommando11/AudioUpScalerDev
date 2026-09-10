import { SupabaseClient } from '@supabase/supabase-js';
import { CheckoutLineItem, checkoutIdempotencyKey } from './checkout';
import { GRANT_TTL_MS, isPaymentsBackendConfigured, isPaymentsDevUnlock } from './config';
import {
  buildDevGrant,
  buildServerGrant,
  decideCanExport,
  ExportDecision,
  findGrant,
  readGrantCache,
  ServerEntitlement,
  upsertGrant,
} from './entitlements';
import { entitlementKey } from './identity';
import { getSupabase } from '../supabase';

const CAN_EXPORT_TIMEOUT_MS = 4000;

export interface EntitlementClientOptions {
  storage?: Storage;
  supabase?: SupabaseClient | null;
  isOnline?: () => boolean;
  now?: () => number;
  devUnlockEnabled?: boolean;
  paymentsConfigured?: boolean;
}

async function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('timed out')), ms);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (error) => {
        clearTimeout(timer);
        reject(error);
      }
    );
  });
}

function onlineNow(): boolean {
  return typeof navigator === 'undefined' ? true : navigator.onLine;
}

function storageOf(): Storage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

/**
 * Client façade around can-export + the signed cache. Every path that cannot
 * prove a per-file paid row returns deny.
 */
export class EntitlementClient {
  private readonly storage: Storage | null;
  private supabase: SupabaseClient | null;
  private readonly isOnline: () => boolean;
  private readonly now: () => number;
  private readonly devUnlockEnabled: boolean;
  private readonly paymentsConfigured: boolean;
  private userId: string | null = null;
  private entitled = new Set<string>();

  constructor(options: EntitlementClientOptions = {}) {
    this.storage = options.storage ?? storageOf();
    this.supabase = options.supabase === undefined ? getSupabase() : options.supabase;
    this.isOnline = options.isOnline ?? onlineNow;
    this.now = options.now ?? Date.now;
    this.devUnlockEnabled = options.devUnlockEnabled ?? isPaymentsDevUnlock();
    this.paymentsConfigured = options.paymentsConfigured ?? isPaymentsBackendConfigured();
    this.hydrateFromCache();
  }

  get isDevUnlockEnabled(): boolean {
    return this.devUnlockEnabled;
  }

  get isBackendConfigured(): boolean {
    return this.paymentsConfigured;
  }

  get currentUserId(): string | null {
    return this.userId;
  }

  setSupabase(client: SupabaseClient | null): void {
    this.supabase = client;
  }

  isEntitled(queueUseId: string, fileIdentity: string): boolean {
    return this.entitled.has(entitlementKey(queueUseId, fileIdentity));
  }

  setSessionUser(userId: string | null): void {
    this.userId = userId;
    this.entitled.clear();
    this.hydrateFromCache();
  }

  grantDevUnlock(queueUseId: string, fileIdentity: string): ExportDecision {
    if (!this.devUnlockEnabled) {
      return { allowed: false, reason: 'unpaid' };
    }
    if (!queueUseId || !fileIdentity) {
      return { allowed: false, reason: 'missing-identity' };
    }
    const grant = buildDevGrant(queueUseId, fileIdentity, this.now());
    if (this.storage) upsertGrant(this.storage, grant);
    this.entitled.add(entitlementKey(queueUseId, fileIdentity));
    return { allowed: true, reason: 'dev' };
  }

  async canExport(queueUseId: string, fileIdentity: string): Promise<ExportDecision> {
    const cached = this.storage
      ? findGrant(readGrantCache(this.storage), queueUseId, fileIdentity)
      : null;
    const online = this.isOnline();

    let server: ServerEntitlement | null = null;
    if (online && this.paymentsConfigured && this.userId && this.supabase) {
      try {
        server = await withTimeout(this.queryServer(queueUseId, fileIdentity), CAN_EXPORT_TIMEOUT_MS);
      } catch {
        server = null;
      }
    }

    const decision = decideCanExport({
      queueUseId,
      fileIdentity,
      server,
      cached,
      online,
      authenticated: Boolean(this.userId),
      paymentsConfigured: this.paymentsConfigured,
      devUnlockEnabled: this.devUnlockEnabled,
      now: this.now(),
    });

    this.applyDecision(queueUseId, fileIdentity, decision, server);
    return decision;
  }

  async refresh(ids: Array<{ queueUseId: string; fileIdentity: string }>): Promise<void> {
    for (const id of ids) {
      if (!id.queueUseId || !id.fileIdentity) continue;
      await this.canExport(id.queueUseId, id.fileIdentity);
    }
  }

  async createCheckoutSession(items: CheckoutLineItem[]): Promise<{ url: string } | { error: string }> {
    if (items.length === 0) return { error: 'Nothing to purchase.' };
    if (!this.paymentsConfigured || !this.supabase) {
      return { error: 'Payments are not configured. Preview stays free.' };
    }
    if (!this.userId) {
      return { error: 'Sign in to pay for this file.' };
    }

    const idempotencyKey = checkoutIdempotencyKey(this.userId, items.map((item) => item.queue_use_id));

    try {
      const { data, error } = await this.supabase.functions.invoke('create-checkout-session', {
        body: { items, idempotency_key: idempotencyKey },
      });
      if (error) return { error: error.message };
      const url = (data as { url?: string } | null)?.url;
      if (!url) return { error: 'Checkout did not return a URL.' };
      return { url };
    } catch (error) {
      return { error: error instanceof Error ? error.message : 'Checkout failed.' };
    }
  }

  private applyDecision(
    queueUseId: string,
    fileIdentity: string,
    decision: ExportDecision,
    server: ServerEntitlement | null
  ): void {
    const key = entitlementKey(queueUseId, fileIdentity);
    if (decision.allowed) {
      this.entitled.add(key);
      if (server?.grant && this.storage) upsertGrant(this.storage, server.grant);
      else if (decision.reason === 'paid' && this.storage) {
        upsertGrant(
          this.storage,
          buildServerGrant(queueUseId, fileIdentity, `server:${queueUseId}`, this.now() + GRANT_TTL_MS)
        );
      }
      return;
    }
    this.entitled.delete(key);
  }

  private hydrateFromCache(): void {
    if (!this.storage) return;
    const now = this.now();
    for (const grant of readGrantCache(this.storage)) {
      if (grant.source === 'dev' && !this.devUnlockEnabled) continue;
      if (grant.source === 'server' && !this.userId) continue;
      if (grant.expiresAt <= now) continue;
      this.entitled.add(entitlementKey(grant.queueUseId, grant.fileIdentity));
    }
  }

  private async queryServer(
    queueUseId: string,
    fileIdentity: string
  ): Promise<ServerEntitlement> {
    if (!this.supabase) return { allowed: false };

    try {
      const { data, error } = await this.supabase.functions.invoke('can-export', {
        body: { queue_use_id: queueUseId, file_identity: fileIdentity },
      });
      if (!error && data && typeof data === 'object') {
        const payload = data as {
          allowed?: boolean;
          status?: ServerEntitlement['status'];
          grant?: {
            queue_use_id?: string;
            file_identity?: string;
            expires_at?: string | number;
            signature?: string;
          } | null;
        };
        if (typeof payload.allowed === 'boolean') {
          const grant = payload.grant?.signature
            ? buildServerGrant(
                payload.grant.queue_use_id ?? queueUseId,
                payload.grant.file_identity ?? fileIdentity,
                payload.grant.signature,
                typeof payload.grant.expires_at === 'number'
                  ? payload.grant.expires_at
                  : Date.parse(String(payload.grant.expires_at ?? '')) || this.now() + GRANT_TTL_MS
              )
            : null;
          return {
            allowed: payload.allowed,
            status: payload.status,
            fileIdentity: payload.grant?.file_identity ?? fileIdentity,
            queueUseId,
            grant,
          };
        }
      }
    } catch {
      // Fall through to a table read.
    }

    const { data, error } = await this.supabase
      .from('entitlements')
      .select('status, file_identity, queue_use_id')
      .eq('queue_use_id', queueUseId)
      .maybeSingle();

    if (error || !data) return { allowed: false, status: 'failed' };

    const row = data as { status: string; file_identity: string; queue_use_id: string };
    return {
      allowed: row.status === 'paid' && row.file_identity === fileIdentity,
      status: row.status as ServerEntitlement['status'],
      fileIdentity: row.file_identity,
      queueUseId: row.queue_use_id,
    };
  }
}
