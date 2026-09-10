/**
 * Payments are optional, like Supabase, and the whole gate is off unless
 * `VITE_PAYMENTS_ENABLED` is set. With it off the app previews, downloads and
 * exports full-length renders with no account and no env vars. With it on the
 * per-file gate from `docs/PAYMENTS.md` applies and fails closed.
 */

export function envFlag(value: string | undefined | null): boolean {
  if (!value) return false;
  const normalised = value.trim().toLowerCase();
  return normalised === '1' || normalised === 'true' || normalised === 'yes' || normalised === 'on';
}

function present(value: string | undefined | null): boolean {
  return Boolean(value && value.trim());
}

export interface PaymentsEnv {
  VITE_PAYMENTS_ENABLED?: string;
  VITE_SUPABASE_URL?: string;
  VITE_SUPABASE_ANON_KEY?: string;
  VITE_STRIPE_PRICE_ID?: string;
  VITE_STRIPE_PUBLISHABLE_KEY?: string;
  VITE_PAYMENTS_DEV_UNLOCK?: string;
}

function readEnv(env?: PaymentsEnv): PaymentsEnv {
  if (env) return env;
  const meta = import.meta.env as PaymentsEnv;
  return meta;
}

/**
 * The single switch for the whole per-file gate. Defaults OFF: preview,
 * full-length encode, download, stems, folder export and My Cloud are all
 * free. Set `VITE_PAYMENTS_ENABLED=true` to restore the Slice F behaviour.
 */
export function isPaymentsEnabled(env?: PaymentsEnv): boolean {
  return envFlag(readEnv(env).VITE_PAYMENTS_ENABLED);
}

/** Explicit test/dev bypass. Defaults OFF so an enabled gate fails closed. */
export function isPaymentsDevUnlock(env?: PaymentsEnv): boolean {
  return envFlag(readEnv(env).VITE_PAYMENTS_DEV_UNLOCK);
}

export function isPaymentsBackendConfigured(env?: PaymentsEnv): boolean {
  const values = readEnv(env);
  return (
    present(values.VITE_SUPABASE_URL) &&
    present(values.VITE_SUPABASE_ANON_KEY) &&
    present(values.VITE_STRIPE_PRICE_ID)
  );
}

export const UNPAID_PREVIEW_SECONDS = 30;

export const GRANT_TTL_MS = 12 * 60 * 60 * 1000;
