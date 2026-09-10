import { SupabaseClient } from '@supabase/supabase-js';
import {
  getCloudConnection,
  getHostedSupabase,
  getSupabase,
  isSupabaseConfigured,
  subscribeCloud,
} from './cloud/connection';

/**
 * Supabase is optional. Without env vars or a pasted BYO project the app
 * keeps history in localStorage and My Cloud stays disconnected.
 *
 * Prefer `getSupabase()` — the active client can switch at runtime when the
 * user pastes their own project URL + anon key.
 */
export { getSupabase, getHostedSupabase, isSupabaseConfigured, subscribeCloud, getCloudConnection };

/**
 * Snapshot of the client at module load (hosted env only). Runtime BYO
 * switches are visible through `getSupabase()`.
 */
export const supabase: SupabaseClient | null = getSupabase();
