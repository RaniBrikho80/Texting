-- ============================================================================
-- CALL CONNECTION TRACKING
-- Distinguish between calls that connected (human answered) vs didn't connect
-- Required for accurate performance metrics
-- ============================================================================

-- Create enum for call outcomes if it doesn't exist
DO $$ BEGIN
  CREATE TYPE call_outcome_type AS ENUM (
    'human_answered',
    'voicemail',
    'no_answer',
    'busy',
    'failed',
    'canceled'
  );
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

-- Add call connection tracking to calls table
ALTER TABLE calls
ADD COLUMN IF NOT EXISTS call_connected BOOLEAN DEFAULT false,
ADD COLUMN IF NOT EXISTS call_outcome call_outcome_type,
ADD COLUMN IF NOT EXISTS human_answer_timestamp TIMESTAMP WITH TIME ZONE;

-- Add helpful comments
COMMENT ON COLUMN calls.call_connected IS 'TRUE if a human answered (not voicemail/no-answer). Used for accurate performance metrics.';
COMMENT ON COLUMN calls.call_outcome IS 'Detailed outcome of the call attempt';
COMMENT ON COLUMN calls.human_answer_timestamp IS 'When a human answered the call (for analytics)';

-- Create index for performance queries
CREATE INDEX IF NOT EXISTS idx_calls_connected ON calls(call_connected) WHERE call_connected = true;
CREATE INDEX IF NOT EXISTS idx_calls_outcome ON calls(call_outcome);
