/*
  # Audio Processing History Table

  1. New Tables
    - `processing_history`
      - `id` (uuid, primary key) - Unique identifier for each processing record
      - `user_id` (uuid, nullable) - Future support for user authentication
      - `original_filename` (text) - Original uploaded file name
      - `output_filename` (text) - Generated output file name
      - `codec` (text) - Lossless codec used (flac, alac, wav)
      - `bitrate` (text) - Target bitrate setting
      - `sample_rate` (text) - Sample rate in Hz
      - `channels` (text) - Channel configuration (7.1)
      - `file_size` (bigint) - Output file size in bytes
      - `processed_at` (timestamptz) - Timestamp of processing
      - `created_at` (timestamptz) - Record creation timestamp

  2. Security
    - Enable RLS on `processing_history` table
    - Add policy allowing anyone to insert records (public access for demo)
    - Add policy allowing anyone to read records (public access for demo)
    
  3. Indexes
    - Index on `processed_at` for efficient time-based queries
    - Index on `user_id` for future user-specific queries
*/

CREATE TABLE IF NOT EXISTS processing_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid,
  original_filename text NOT NULL,
  output_filename text NOT NULL,
  codec text NOT NULL,
  bitrate text NOT NULL,
  sample_rate text NOT NULL,
  channels text NOT NULL DEFAULT '7.1',
  file_size bigint NOT NULL DEFAULT 0,
  processed_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz DEFAULT now()
);

ALTER TABLE processing_history ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Allow public to insert processing records"
  ON processing_history
  FOR INSERT
  TO anon, authenticated
  WITH CHECK (true);

CREATE POLICY "Allow public to read processing records"
  ON processing_history
  FOR SELECT
  TO anon, authenticated
  USING (true);

CREATE INDEX IF NOT EXISTS idx_processing_history_processed_at 
  ON processing_history(processed_at DESC);

CREATE INDEX IF NOT EXISTS idx_processing_history_user_id 
  ON processing_history(user_id);
