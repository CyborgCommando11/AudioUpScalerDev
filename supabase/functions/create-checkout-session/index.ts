// Authenticated Edge Function. Creates a Stripe Checkout session with one
// line item per file. Audio bytes are never sent to Stripe.
//
// Body: { items: [{ queue_use_id, file_identity, filename }], idempotency_key? }
// Idempotency: checkout:{user_id}:{sorted queue_use_ids}
//
// Deploy: supabase functions deploy create-checkout-session
// Secrets: STRIPE_SECRET_KEY, STRIPE_PRICE_ID, APP_ORIGIN

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

interface LineItem {
  queue_use_id: string;
  file_identity: string;
  filename: string;
}

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') {
    return new Response('ok', { headers: cors });
  }

  const stripeKey = Deno.env.get('STRIPE_SECRET_KEY');
  const priceId = Deno.env.get('STRIPE_PRICE_ID');
  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  const origin = Deno.env.get('APP_ORIGIN') ?? 'http://localhost:5173';

  try {
    const authHeader = request.headers.get('Authorization') ?? '';
    const jwt = authHeader.replace(/^Bearer\s+/i, '');
    if (!jwt) {
      return json({ error: 'Sign in required.' }, 401);
    }

    const body = (await request.json()) as { items?: LineItem[]; idempotency_key?: string };
    const items = Array.isArray(body.items) ? body.items.filter((item) => item.queue_use_id && item.file_identity) : [];
    if (items.length === 0) {
      return json({ error: 'At least one line item is required.' }, 400);
    }

    if (!stripeKey || !priceId || !supabaseUrl || !serviceKey) {
      return json(
        {
          error: 'Checkout is not configured on the server.',
          stub: true,
          items,
          documented_idempotency_key: body.idempotency_key,
        },
        501
      );
    }

    const userClient = createClient(supabaseUrl, Deno.env.get('SUPABASE_ANON_KEY') ?? '', {
      global: { headers: { Authorization: authHeader } },
    });
    const { data: userData, error: userError } = await userClient.auth.getUser(jwt);
    if (userError || !userData.user) {
      return json({ error: 'Sign in required.' }, 401);
    }

    const userId = userData.user.id;
    const sortedIds = items.map((item) => item.queue_use_id).sort();
    const idempotencyKey = body.idempotency_key ?? `checkout:${userId}:${sortedIds.join(',')}`;

    const admin = createClient(supabaseUrl, serviceKey);
    for (const item of items) {
      await admin.from('entitlements').upsert(
        {
          user_id: userId,
          queue_use_id: item.queue_use_id,
          file_identity: item.file_identity,
          source_filename: item.filename,
          status: 'pending',
        },
        { onConflict: 'user_id,queue_use_id' }
      );
    }

    const params = new URLSearchParams();
    params.set('mode', 'payment');
    params.set('success_url', `${origin}/?checkout=success`);
    params.set('cancel_url', `${origin}/?checkout=cancel`);
    params.set('client_reference_id', userId);
    params.set('metadata[user_id]', userId);
    params.set('metadata[queue_use_ids]', sortedIds.join(','));
    items.forEach((item, index) => {
      params.append(`line_items[${index}][price]`, priceId);
      params.append(`line_items[${index}][quantity]`, '1');
      params.set(`metadata[item_${index}_queue_use_id]`, item.queue_use_id);
      params.set(`metadata[item_${index}_file_identity]`, item.file_identity);
      params.set(`metadata[item_${index}_filename]`, item.filename.slice(0, 200));
    });

    const stripe = await fetch('https://api.stripe.com/v1/checkout/sessions', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${stripeKey}`,
        'Content-Type': 'application/x-www-form-urlencoded',
        'Idempotency-Key': idempotencyKey,
      },
      body: params,
    });

    const session = (await stripe.json()) as { id?: string; url?: string; error?: { message?: string } };
    if (!stripe.ok || !session.url) {
      return json({ error: session.error?.message ?? 'Stripe Checkout failed.' }, 502);
    }

    return json({ url: session.url, session_id: session.id, line_items: items.length });
  } catch (error) {
    return json({ error: error instanceof Error ? error.message : 'Checkout failed.' }, 500);
  }
});

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...cors, 'Content-Type': 'application/json' },
  });
}
