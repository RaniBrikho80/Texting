-- Migration: Add transcript column to calls table
-- Description: Adds a nullable TEXT column to store call transcripts

-- Add transcript field to calls table
ALTER TABLE calls 
ADD COLUMN transcript TEXT;

-- Add comment on new column
COMMENT ON COLUMN calls.transcript IS 'Full text transcript of the call conversation';

-- Create index on transcript for full-text search capabilities (optional for future text searches)
CREATE INDEX idx_calls_transcript_gin ON calls USING gin(to_tsvector('english', transcript)) WHERE transcript IS NOT NULL;

-- Verify the column was added successfully
SELECT column_name, data_type, is_nullable 
FROM information_schema.columns 
WHERE table_name = 'calls' AND column_name = 'transcript';