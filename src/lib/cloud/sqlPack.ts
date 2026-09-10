/**
 * Copy-paste SQL for BYO projects. Keep in sync with
 * `supabase/migrations/20260910180000_create_user_library_and_renders.sql`.
 * Entitlements (Slice F) live in `20260910140000_create_entitlements.sql`.
 */
export const BYO_SQL_PACK = `-- AudioUpScaler My Cloud — copy into the Supabase SQL editor.
-- Enables Auth-owned library metadata + a private Storage bucket.
-- Users can only read/write objects under {auth.uid()}/...

CREATE TABLE IF NOT EXISTS entitlements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users (id) ON DELETE CASCADE,
  queue_use_id text NOT NULL,
  file_identity text NOT NULL,
  settings jsonb,
  source_filename text,
  stripe_checkout_session_id text,
  stripe_payment_intent_id text,
  status text NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'paid', 'failed', 'consumed')),
  paid_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, queue_use_id)
);

CREATE UNIQUE INDEX IF NOT EXISTS entitlements_stripe_session_unique
  ON entitlements (stripe_checkout_session_id)
  WHERE stripe_checkout_session_id IS NOT NULL;

ALTER TABLE entitlements ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users read own entitlements" ON entitlements;
CREATE POLICY "Users read own entitlements"
  ON entitlements FOR SELECT TO authenticated
  USING (auth.uid() = user_id);

CREATE TABLE IF NOT EXISTS user_library (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users (id) ON DELETE CASCADE,
  queue_use_id text NOT NULL,
  file_identity text NOT NULL,
  storage_path text NOT NULL,
  filename text NOT NULL,
  mime_type text,
  byte_size bigint NOT NULL CHECK (byte_size >= 0),
  codec text,
  layout text,
  sample_rate integer,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, queue_use_id)
);

CREATE INDEX IF NOT EXISTS user_library_user_id_idx ON user_library (user_id);

ALTER TABLE user_library ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users read own library" ON user_library;
CREATE POLICY "Users read own library"
  ON user_library FOR SELECT TO authenticated
  USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users insert own library" ON user_library;
CREATE POLICY "Users insert own library"
  ON user_library FOR INSERT TO authenticated
  WITH CHECK (
    auth.uid() = user_id
    AND storage_path LIKE auth.uid()::text || '/%'
  );

DROP POLICY IF EXISTS "Users update own library" ON user_library;
CREATE POLICY "Users update own library"
  ON user_library FOR UPDATE TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (
    auth.uid() = user_id
    AND storage_path LIKE auth.uid()::text || '/%'
  );

DROP POLICY IF EXISTS "Users delete own library" ON user_library;
CREATE POLICY "Users delete own library"
  ON user_library FOR DELETE TO authenticated
  USING (auth.uid() = user_id);

INSERT INTO storage.buckets (id, name, public, file_size_limit)
VALUES ('renders', 'renders', false, 524288000)
ON CONFLICT (id) DO UPDATE SET public = EXCLUDED.public;

DROP POLICY IF EXISTS "renders_select_own" ON storage.objects;
CREATE POLICY "renders_select_own"
  ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'renders' AND (storage.foldername(name))[1] = auth.uid()::text);

DROP POLICY IF EXISTS "renders_insert_own" ON storage.objects;
CREATE POLICY "renders_insert_own"
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'renders' AND (storage.foldername(name))[1] = auth.uid()::text);

DROP POLICY IF EXISTS "renders_update_own" ON storage.objects;
CREATE POLICY "renders_update_own"
  ON storage.objects FOR UPDATE TO authenticated
  USING (bucket_id = 'renders' AND (storage.foldername(name))[1] = auth.uid()::text)
  WITH CHECK (bucket_id = 'renders' AND (storage.foldername(name))[1] = auth.uid()::text);

DROP POLICY IF EXISTS "renders_delete_own" ON storage.objects;
CREATE POLICY "renders_delete_own"
  ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'renders' AND (storage.foldername(name))[1] = auth.uid()::text);
`;

export const BYO_CHECKLIST = [
  'Create a Supabase project (or use a local one).',
  'Authentication → enable Email (magic link).',
  'Storage → confirm the product is enabled.',
  'SQL editor → paste the pack below (creates entitlements if missing, user_library, and the private renders bucket with RLS).',
  'Project Settings → API → copy the Project URL and the anon / public key. Never paste the service role key into this app.',
] as const;

/** Plain-language inventory of the pack, shown next to the copy button. */
export const SQL_PACK_CREATES = [
  'A private Storage bucket called “renders” with a 500 MB per-object cap.',
  'Row-level security so a signed-in user can only read, write or delete objects under their own {auth.uid()} folder.',
  'A “user_library” table holding filename, codec, layout, rate and byte size for each stored render — never the audio itself.',
  'An “entitlements” table used only when per-file payments are switched on. Harmless when they are off.',
] as const;
