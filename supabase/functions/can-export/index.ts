// Authenticated. { queue_use_id, file_identity } → allow / deny.
// Fail closed: missing auth, missing row, status != paid, or identity
// mismatch all return allowed: false.
//
// A successful paid check also returns a signed, expiring grant the client
// may cache for offline use. Re-validate when online.

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

const GRANT_TTL_MS = 12 * 60 * 60 * 1000;

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') {
    return new Response('ok', { headers: cors });
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY');
  const signingSecret = Deno.env.get('ENTITLEMENT_SIGNING_SECRET') ?? '';

  try {
    const authHeader = request.headers.get('Authorization') ?? '';
    const jwt = authHeader.replace(/^Bearer\s+/i, '');
    if (!jwt || !supabaseUrl || !anonKey) {
      return json({ allowed: false, reason: 'unauthenticated' }, 401);
    }

    const body = (await request.json()) as { queue_use_id?: string; file_identity?: string };
    if (!body.queue_use_id || !body.file_identity) {
      return json({ allowed: false, reason: 'missing-identity' });
    }

    const client = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authHeader } },
    });
    const { data: userData, error: userError } = await client.auth.getUser(jwt);
    if (userError || !userData.user) {
      return json({ allowed: false, reason: 'unauthenticated' }, 401);
    }

    const { data, error } = await client
      .from('entitlements')
      .select('status, file_identity, queue_use_id')
      .eq('queue_use_id', body.queue_use_id)
      .maybeSingle();

    if (error || !data) {
      return json({ allowed: false, reason: 'unpaid', status: 'failed' });
    }

    const row = data as { status: string; file_identity: string; queue_use_id: string };
    if (row.status === 'consumed') {
      return json({ allowed: false, reason: 'consumed', status: 'consumed' });
    }
    if (row.file_identity !== body.file_identity) {
      return json({ allowed: false, reason: 'mismatch', status: row.status });
    }
    if (row.status !== 'paid') {
      return json({ allowed: false, reason: 'unpaid', status: row.status });
    }

    const expiresAt = Date.now() + GRANT_TTL_MS;
    const signature = await signGrant(
      `${userData.user.id}|${body.queue_use_id}|${body.file_identity}|${expiresAt}`,
      signingSecret
    );

    return json({
      allowed: true,
      reason: 'paid',
      status: 'paid',
      grant: {
        queue_use_id: body.queue_use_id,
        file_identity: body.file_identity,
        expires_at: expiresAt,
        signature,
      },
    });
  } catch {
    return json({ allowed: false, reason: 'unpaid' });
  }
});

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...cors, 'Content-Type': 'application/json' },
  });
}

async function signGrant(payload: string, secret: string): Promise<string> {
  if (!secret) return `unsigned:${payload}`;
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const signature = await crypto.subtle.sign('HMAC', key, encoder.encode(payload));
  return Array.from(new Uint8Array(signature), (byte) => byte.toString(16).padStart(2, '0')).join('');
}
