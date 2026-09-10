import { Job, ProcessingOptions } from '../../types/audio';
import { UNPAID_PREVIEW_SECONDS } from './config';

export interface EntitlementIds {
  queueUseId?: string;
  fileIdentity?: string;
}

export function isPreviewCapped(options: ProcessingOptions): boolean {
  return options.previewSeconds > 0;
}

/**
 * Unpaid jobs stay preview-capped. A "Full" setting (0) still encodes a
 * 30-second audition until that file is paid. Paid jobs encode end to end.
 */
export function encodeOptionsForJob(
  options: ProcessingOptions,
  entitled: boolean
): ProcessingOptions {
  if (entitled) return { ...options, previewSeconds: 0 };
  if (options.previewSeconds > 0) return options;
  return { ...options, previewSeconds: UNPAID_PREVIEW_SECONDS };
}

export function hasEntitlementIds(
  job: EntitlementIds
): job is { queueUseId: string; fileIdentity: string } {
  return Boolean(job.queueUseId && job.fileIdentity);
}

export function jobIsEntitled(
  job: EntitlementIds,
  isEntitled: (queueUseId: string, fileIdentity: string) => boolean
): boolean {
  if (!hasEntitlementIds(job)) return false;
  return isEntitled(job.queueUseId, job.fileIdentity);
}

/** Download all / save-to-folder include only paid completed jobs. */
export function paidJobs<T extends EntitlementIds>(
  jobs: T[],
  isEntitled: (queueUseId: string, fileIdentity: string) => boolean
): T[] {
  return jobs.filter((job) => jobIsEntitled(job, isEntitled));
}

export function unpaidJobs<T extends EntitlementIds>(
  jobs: T[],
  isEntitled: (queueUseId: string, fileIdentity: string) => boolean
): T[] {
  return jobs.filter((job) => !jobIsEntitled(job, isEntitled));
}

export function jobNeedsFullEncode(job: Pick<Job, 'options' | 'result'>, entitled: boolean): boolean {
  return Boolean(entitled && job.result && isPreviewCapped(job.options));
}
