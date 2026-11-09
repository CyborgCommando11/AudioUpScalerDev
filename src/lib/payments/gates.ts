import { Job, ProcessingOptions } from '../../types/audio';
import { isPaymentsEnabled, UNPAID_PREVIEW_SECONDS } from './config';

export interface EntitlementIds {
  queueUseId?: string;
  fileIdentity?: string;
}

export function isPreviewCapped(options: ProcessingOptions): boolean {
  return options.previewSeconds > 0;
}

/**
 * With the gate on, unpaid jobs stay preview-capped: a "Full" setting (0)
 * still encodes a 30-second audition until that file is paid. With the gate
 * off the preview length is only ever the length the user asked for.
 */
export function encodeOptionsForJob(
  options: ProcessingOptions,
  entitled: boolean,
  paymentsEnabled: boolean = isPaymentsEnabled()
): ProcessingOptions {
  if (!paymentsEnabled) return options;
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
  isEntitled: (queueUseId: string, fileIdentity: string) => boolean,
  paymentsEnabled: boolean = isPaymentsEnabled()
): boolean {
  if (!paymentsEnabled) return true;
  if (!hasEntitlementIds(job)) return false;
  return isEntitled(job.queueUseId, job.fileIdentity);
}

/** Download all / save-to-folder include only paid completed jobs. */
export function paidJobs<T extends EntitlementIds>(
  jobs: T[],
  isEntitled: (queueUseId: string, fileIdentity: string) => boolean,
  paymentsEnabled: boolean = isPaymentsEnabled()
): T[] {
  if (!paymentsEnabled) return [...jobs];
  return jobs.filter((job) => jobIsEntitled(job, isEntitled, true));
}

export function unpaidJobs<T extends EntitlementIds>(
  jobs: T[],
  isEntitled: (queueUseId: string, fileIdentity: string) => boolean,
  paymentsEnabled: boolean = isPaymentsEnabled()
): T[] {
  if (!paymentsEnabled) return [];
  return jobs.filter((job) => !jobIsEntitled(job, isEntitled, true));
}

/**
 * A paid job whose bytes on disk are still the pre-purchase preview has to be
 * re-encoded before it can leave the tab. Without the gate no result is ever
 * capped against the user's wishes, so nothing needs a second pass.
 */
export function jobNeedsFullEncode(
  job: Pick<Job, 'options' | 'result'>,
  entitled: boolean,
  paymentsEnabled: boolean = isPaymentsEnabled()
): boolean {
  if (!paymentsEnabled) return false;
  return Boolean(entitled && job.result && isPreviewCapped(job.options));
}
