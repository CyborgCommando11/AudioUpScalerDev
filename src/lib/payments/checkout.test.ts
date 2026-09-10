import { describe, expect, it } from 'vitest';
import { checkoutIdempotencyKey, checkoutLineItems } from './checkout';

describe('checkoutLineItems', () => {
  it('emits one line item per file in a batch of N', () => {
    const items = checkoutLineItems([
      { queueUseId: 'use-a', fileIdentity: 'hash-a', name: 'one.wav' },
      { queueUseId: 'use-b', fileIdentity: 'hash-b', name: 'two.wav' },
    ]);

    expect(items).toHaveLength(2);
    expect(items.map((item) => item.queue_use_id)).toEqual(['use-a', 'use-b']);
    expect(items.map((item) => item.file_identity)).toEqual(['hash-a', 'hash-b']);
  });

  it('drops incomplete jobs so a missing hash cannot mint a charge', () => {
    expect(
      checkoutLineItems([
        { queueUseId: 'use-a', fileIdentity: '', name: 'one.wav' },
        { queueUseId: 'use-b', fileIdentity: 'hash-b', name: 'two.wav' },
      ])
    ).toEqual([{ queue_use_id: 'use-b', file_identity: 'hash-b', filename: 'two.wav' }]);
  });
});

describe('checkoutIdempotencyKey', () => {
  it('is stable for the same user and the same set of queue_use_ids', () => {
    const left = checkoutIdempotencyKey('user-1', ['use-b', 'use-a']);
    const right = checkoutIdempotencyKey('user-1', ['use-a', 'use-b']);
    expect(left).toBe('checkout:user-1:use-a,use-b');
    expect(left).toBe(right);
  });

  it('changes when a different track is added so paying for 1 cannot cover N', () => {
    const one = checkoutIdempotencyKey('user-1', ['use-a']);
    const two = checkoutIdempotencyKey('user-1', ['use-a', 'use-b']);
    expect(one).not.toBe(two);
  });

  it('changes after a job is cleared and re-queued with a new queue_use_id', () => {
    const first = checkoutIdempotencyKey('user-1', ['use-old']);
    const retried = checkoutIdempotencyKey('user-1', ['use-old']);
    const requeued = checkoutIdempotencyKey('user-1', ['use-new']);
    expect(first).toBe(retried);
    expect(first).not.toBe(requeued);
  });
});
