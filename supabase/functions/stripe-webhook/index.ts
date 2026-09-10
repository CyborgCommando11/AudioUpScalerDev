// Stripe webhook. Never trust the browser to mark a row paid.
// Deploy with verify_jwt = false (Stripe signs the body instead).
//
// Expected event: checkout.session.completed
// Metadata written by create-checkout-session:
//   user_id
//   queue_use_ids          comma-separated
//   item_{n}_queue_use_id
//   item_{n}_file_identity
//   item_{n}_filename
//
// The webhook upserts N entitlement rows (one per line item) as status=paid.
// Secrets: STRIPE_WEBHOOK_SECRET, SUPABASE_SERVICE_ROLE_KEY

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

interface StripeEvent {
  type?: string;
  data?: {
    object?: {
      id?: string;
      payment_intent?: string;
      metadata?: Record<string, string>;
      client_reference_id?: string;
    };
  };
}

Deno.serve(async (request) => {
  const secret = Deno.env.get('STRIPE_WEBHOOK_SECRET');
  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  const raw = await request.text();
  const signature = request.headers.get('Stripe-Signature') ?? '';

  if (!secret || !supabaseUrl || !serviceKey) {
    return new Response(
      JSON.stringify({
        error: 'Webhook is not configured.',
        stub: true,
        documented_payload: {
          type: 'checkout.session.completed',
          data: {
            object: {
              id: 'cs_test_…',
              payment_intent: 'pi_…',
              metadata: {
                user_id: 'auth-user-uuid',
                queue_use_ids: 'use-1,use-2',
                item_0_queue_use_id: 'use-1',
                item_0_file_identity: 'sha256…',
                item_1_queue_use_id: 'use-2',
                item_1_file_identity: 'sha256…',
              },
            },
          },
        },
      }),
      { status: 501, headers: { 'Content-Type': 'application/json' } }
    );
  }

  const valid = await verifyStripeSignature(raw, signature, secret);
  if (!valid) {
    return new Response(JSON.stringify({ error: 'Invalid Stripe-Signature.' }), { status: 400 });
  }

  const event = JSON.parse(raw) as StripeEvent;
  if (event.type !== 'checkout.session.completed') {
    return new Response(JSON.stringify({ received: true, ignored: event.type }), {
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const session = event.data?.object ?? {};
  const metadata = session.metadata ?? {};
  const userId = metadata.user_id || session.client_reference_id;
  if (!userId) {
    return new Response(JSON.stringify({ error: 'Missing user_id.' }), { status: 400 });
  }

  const items: Array<{ queue_use_id: string; file_identity: string; filename?: string }> = [];
  for (let index = 0; index < 50; index += 1) {
    const queueUseId = metadata[`item_${index}_queue_use_id`];
    const fileIdentity = metadata[`item_${index}_file_identity`];
    if (!queueUseId || !fileIdentity) break;
    items.push({
      queue_use_id: queueUseId,
      file_identity: fileIdentity,
      filename: metadata[`item_${index}_filename`],
    });
  }

  const admin = createClient(supabaseUrl, serviceKey);
  const paidAt = new Date().toISOString();

  for (const item of items) {
    await admin.from('entitlements').upsert(
      {
        user_id: userId,
        queue_use_id: item.queue_use_id,
        file_identity: item.file_identity,
        source_filename: item.filename,
        stripe_checkout_session_id: session.id ?? null,
        stripe_payment_intent_id: session.payment_intent ?? null,
        status: 'paid',
        paid_at: paidAt,
      },
      { onConflict: 'user_id,queue_use_id' }
    );
  }

  return new Response(JSON.stringify({ received: true, paid: items.length }), {
    headers: { 'Content-Type': 'application/json' },
  });
});

async function verifyStripeSignature(payload: string, header: string, secret: string): Promise<boolean> {
  const parts = Object.fromEntries(
    header.split(',').map((part) => {
      const [key, ...rest] = part.split('=');
      return [key.trim(), rest.join('=')];
    })
  );
  const timestamp = parts.t;
  const expected = parts.v1;
  if (!timestamp || !expected) return false;

  const encoder = new TextEncoder();
  const cryptoKey = await crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const signature = await crypto.subtle.sign('HMAC', cryptoKey, encoder.encode(`${timestamp}.${payload}`));
  const hex = Array.from(new Uint8Array(signature), (byte) => byte.toString(16).padStart(2, '0')).join('');
  return hex === expected;
}
