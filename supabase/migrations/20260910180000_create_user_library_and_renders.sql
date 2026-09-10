/*
  # My Cloud — user_library + private renders bucket

  1. New Tables
    - `user_library`
      - `id` (uuid, primary key)
      - `user_id` (uuid) — Auth user; first folder of storage_path
      - `queue_use_id` (text) — per-file use identity from Slice F
      - `file_identity` (text) — SHA-256(bytes || settings)
      - `storage_path` (text) — `{user_id}/{queue_use_id}/{filename}`
      - `filename`, `mime_type`, `byte_size`, codec/layout/sample_rate
      - Unique (user_id, queue_use_id)

  2. Storage
    - Private bucket `renders`
    - RLS: authenticated users read/write only objects whose first
      folder is `auth.uid()`

  3. Security
    - RLS on `user_library`: users CRUD only their rows
    - INSERT/UPDATE require `storage_path LIKE auth.uid() || '/%'`
    - This is not a lifetime Studio license. Upload is allowed only after
      that file's purchase (enforced in the client via can-export).

  4. Notes
    - History metadata (`processing_history`) stays a separate sync path.
    - Preview files must never be written here.
*/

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
CREATE INDEX IF NOT EXISTS user_library_file_identity_idx ON user_library (file_identity);

ALTER TABLE user_library ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users read own library" ON user_library;
CREATE POLICY "Users read own library"
  ON user_library
  FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users insert own library" ON user_library;
CREATE POLICY "Users insert own library"
  ON user_library
  FOR INSERT
  TO authenticated
  WITH CHECK (
    auth.uid() = user_id
    AND storage_path LIKE auth.uid()::text || '/%'
  );

DROP POLICY IF EXISTS "Users update own library" ON user_library;
CREATE POLICY "Users update own library"
  ON user_library
  FOR UPDATE
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (
    auth.uid() = user_id
    AND storage_path LIKE auth.uid()::text || '/%'
  );

DROP POLICY IF EXISTS "Users delete own library" ON user_library;
CREATE POLICY "Users delete own library"
  ON user_library
  FOR DELETE
  TO authenticated
  USING (auth.uid() = user_id);

INSERT INTO storage.buckets (id, name, public, file_size_limit)
VALUES ('renders', 'renders', false, 524288000)
ON CONFLICT (id) DO UPDATE SET
  public = EXCLUDED.public,
  file_size_limit = EXCLUDED.file_size_limit;

DROP POLICY IF EXISTS "renders_select_own" ON storage.objects;
CREATE POLICY "renders_select_own"
  ON storage.objects
  FOR SELECT
  TO authenticated
  USING (
    bucket_id = 'renders'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

DROP POLICY IF EXISTS "renders_insert_own" ON storage.objects;
CREATE POLICY "renders_insert_own"
  ON storage.objects
  FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'renders'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

DROP POLICY IF EXISTS "renders_update_own" ON storage.objects;
CREATE POLICY "renders_update_own"
  ON storage.objects
  FOR UPDATE
  TO authenticated
  USING (
    bucket_id = 'renders'
    AND (storage.foldername(name))[1] = auth.uid()::text
  )
  WITH CHECK (
    bucket_id = 'renders'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

DROP POLICY IF EXISTS "renders_delete_own" ON storage.objects;
CREATE POLICY "renders_delete_own"
  ON storage.objects
  FOR DELETE
  TO authenticated
  USING (
    bucket_id = 'renders'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );
