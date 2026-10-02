/*
  # Extend processing history with render details

  1. Changes
    - `processing_history.preset` (text) - Upmix preset used for the render
    - `processing_history.bit_depth` (int) - Bit depth for lossless renders, null for lossy
    - `processing_history.source_size` (bigint) - Size of the uploaded source file
    - `processing_history.duration_seconds` (numeric) - Source duration in seconds
    - `processing_history.normalized` (boolean) - Whether EBU R128 normalisation ran

  2. Security
    - Adds a delete policy so the UI can remove individual rows and clear history.
      The table is already public for insert/select in the initial migration.

  3. Notes
    - Every column is nullable and added with IF NOT EXISTS so the migration is
      safe to run against an existing table with rows in it.
*/

ALTER TABLE processing_history ADD COLUMN IF NOT EXISTS preset text;
ALTER TABLE processing_history ADD COLUMN IF NOT EXISTS bit_depth integer;
ALTER TABLE processing_history ADD COLUMN IF NOT EXISTS source_size bigint;
ALTER TABLE processing_history ADD COLUMN IF NOT EXISTS duration_seconds numeric;
ALTER TABLE processing_history ADD COLUMN IF NOT EXISTS normalized boolean DEFAULT false;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE tablename = 'processing_history'
      AND policyname = 'Allow public to delete processing records'
  ) THEN
    CREATE POLICY "Allow public to delete processing records"
      ON processing_history
      FOR DELETE
      TO anon, authenticated
      USING (true);
  END IF;
END $$;
