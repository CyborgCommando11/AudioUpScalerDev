/*
  # Per-file download entitlements

  1. New Tables
    - `entitlements`
      - `id` (uuid, primary key)
      - `user_id` (uuid, not null) — Auth user
      - `queue_use_id` (uuid, not null) — this enqueue / restore identity
      - `file_identity` (text, not null) — SHA-256(bytes || settings)
      - `settings` (jsonb) — codec, layout, sampleRate, preset
      - `source_filename` (text) — display only
      - `stripe_checkout_session_id` (text, unique when present)
      - `stripe_payment_intent_id` (text)
      - `status` (text) — pending | paid | failed | consumed
      - `paid_at` (timestamptz) — set by the webhook only
      - `created_at` (timestamptz)

  2. Security
    - RLS enabled
    - Authenticated users can SELECT only their own rows
    - INSERT / UPDATE / DELETE are denied to anon and authenticated
      (the Stripe webhook uses the service role)

  3. Notes
    - Unique (user_id, queue_use_id) so one payment row per use of a file
    - This is not a lifetime Studio license and has no kind / is_premium column
*/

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

CREATE INDEX IF NOT EXISTS entitlements_user_id_idx ON entitlements (user_id);
CREATE INDEX IF NOT EXISTS entitlements_file_identity_idx ON entitlements (file_identity);

ALTER TABLE entitlements ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users read own entitlements" ON entitlements;
CREATE POLICY "Users read own entitlements"
  ON entitlements
  FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users cannot insert entitlements" ON entitlements;
CREATE POLICY "Users cannot insert entitlements"
  ON entitlements
  FOR INSERT
  TO authenticated
  WITH CHECK (false);

DROP POLICY IF EXISTS "Users cannot update entitlements" ON entitlements;
CREATE POLICY "Users cannot update entitlements"
  ON entitlements
  FOR UPDATE
  TO authenticated
  USING (false);

ALTER TABLE processing_history ADD COLUMN IF NOT EXISTS queue_use_id text;
ALTER TABLE processing_history ADD COLUMN IF NOT EXISTS file_identity text;
ALTER TABLE processing_history ADD COLUMN IF NOT EXISTS entitled boolean DEFAULT false;
