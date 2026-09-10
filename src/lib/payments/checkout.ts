export interface CheckoutLineItem {
  queue_use_id: string;
  file_identity: string;
  filename: string;
}

export interface CheckoutJob {
  queueUseId: string;
  fileIdentity: string;
  name: string;
}

/**
 * A batch of N files is N entitlements. One Checkout session may carry N line
 * items; paying for a subset must not unlock the rest.
 */
export function checkoutLineItems(jobs: CheckoutJob[]): CheckoutLineItem[] {
  return jobs
    .filter((job) => job.queueUseId && job.fileIdentity)
    .map((job) => ({
      queue_use_id: job.queueUseId,
      file_identity: job.fileIdentity,
      filename: job.name,
    }));
}

/**
 * Stripe idempotency key: `checkout:{user_id}:{sorted queue_use_ids}`.
 * Failed Checkout retries reuse the same key so a second click cannot
 * double-charge. A cleared + re-queued file has a new queue_use_id, so it
 * mints a new key.
 */
export function checkoutIdempotencyKey(userId: string, queueUseIds: string[]): string {
  const sorted = [...queueUseIds].filter(Boolean).sort();
  return `checkout:${userId}:${sorted.join(',')}`;
}

export function lineItemQueueUseIds(items: CheckoutLineItem[]): string[] {
  return items.map((item) => item.queue_use_id);
}
