import { CloudBackend } from './backend';
import { decideCloudUploadFromJob } from './gates';
import { cloudObjectPath } from './paths';
import {
  CloudObject,
  CloudQuota,
  CloudSyncStatus,
  CloudUploadDecision,
  CloudUploadInput,
  CloudUploadResult,
} from './types';

export interface CloudLibraryOptions {
  userId: string | null;
  configured: boolean;
  /** Mirrors `VITE_PAYMENTS_ENABLED`; off drops the paid/preview refusals. */
  paymentsEnabled?: boolean;
}

/**
 * Client façade around a Storage backend. Every unpaid / preview path
 * returns deny before any bytes are sent.
 */
export class CloudLibrary {
  private readonly objects = new Map<string, CloudObject>();
  private readonly statuses = new Map<string, CloudSyncStatus>();

  constructor(
    private backend: CloudBackend | null,
    private options: CloudLibraryOptions
  ) {}

  configure(backend: CloudBackend | null, options: CloudLibraryOptions): void {
    const identityChanged = this.options.userId !== options.userId || this.backend !== backend;
    this.backend = backend;
    this.options = options;
    if (identityChanged) {
      this.objects.clear();
      this.statuses.clear();
    }
  }

  get configured(): boolean {
    return this.options.configured && Boolean(this.backend);
  }

  get userId(): string | null {
    return this.options.userId;
  }

  statusFor(queueUseId: string): CloudSyncStatus {
    if (!this.configured) return 'unavailable';
    return this.statuses.get(queueUseId) ?? (this.objects.has(queueUseId) ? 'synced' : 'idle');
  }

  objectFor(queueUseId: string): CloudObject | undefined {
    return this.objects.get(queueUseId);
  }

  decide(input: CloudUploadInput): CloudUploadDecision {
    return decideCloudUploadFromJob(input, {
      authenticated: Boolean(this.options.userId),
      configured: this.configured,
      paymentsEnabled: this.options.paymentsEnabled ?? true,
    });
  }

  async refresh(): Promise<CloudObject[]> {
    if (!this.backend || !this.options.userId) {
      this.objects.clear();
      this.statuses.clear();
      return [];
    }
    const listed = await this.backend.list(this.options.userId);
    this.objects.clear();
    this.statuses.clear();
    for (const object of listed) {
      this.objects.set(object.queueUseId, object);
      this.statuses.set(object.queueUseId, 'synced');
    }
    return listed;
  }

  async quota(limitBytes: number): Promise<CloudQuota> {
    if (!this.backend || !this.options.userId) {
      return { usedBytes: 0, limitBytes };
    }
    return this.backend.quota(this.options.userId, limitBytes);
  }

  async upload(input: CloudUploadInput, limitBytes: number): Promise<CloudUploadResult> {
    const decision = this.decide(input);
    if (!decision.allowed) {
      return { ok: false, reason: decision.reason };
    }
    if (!this.backend || !this.options.userId) {
      return { ok: false, reason: 'not-configured' };
    }

    const used = await this.backend.quota(this.options.userId, limitBytes);
    const existing = this.objects.get(input.queueUseId);
    const nextUsed = used.usedBytes - (existing?.byteSize ?? 0) + input.data.byteLength;
    if (nextUsed > limitBytes) {
      this.statuses.set(input.queueUseId, 'error');
      return { ok: false, reason: 'quota' };
    }

    this.statuses.set(input.queueUseId, 'uploading');
    try {
      const object: CloudObject = {
        queueUseId: input.queueUseId,
        fileIdentity: input.fileIdentity,
        storagePath: cloudObjectPath(this.options.userId, input.queueUseId, input.filename),
        filename: input.filename,
        mimeType: input.mimeType,
        byteSize: input.data.byteLength,
        codec: input.codec,
        layout: input.layout,
        sampleRate: input.sampleRate,
        createdAt: new Date().toISOString(),
      };
      const saved = await this.backend.upload(this.options.userId, object, input.data);
      this.objects.set(input.queueUseId, saved);
      this.statuses.set(input.queueUseId, 'synced');
      return { ok: true, object: saved };
    } catch (error) {
      this.statuses.set(input.queueUseId, 'error');
      const message = error instanceof Error ? error.message : 'failed';
      const reason = message.startsWith('RLS:') ? 'rls' : message;
      return { ok: false, reason };
    }
  }

  async remove(queueUseId: string): Promise<{ ok: boolean; reason?: string }> {
    if (!this.backend || !this.options.userId) {
      return { ok: false, reason: 'not-configured' };
    }
    try {
      await this.backend.remove(this.options.userId, queueUseId);
      this.objects.delete(queueUseId);
      this.statuses.set(queueUseId, 'idle');
      return { ok: true };
    } catch (error) {
      return { ok: false, reason: error instanceof Error ? error.message : 'failed' };
    }
  }
}
