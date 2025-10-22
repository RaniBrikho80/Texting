-- Cleanup orphaned calls with null call_sid
-- These are calls that failed to initialize properly (no Twilio SID was assigned)
-- This should be run manually in the Supabase SQL Editor

UPDATE calls
SET 
  status = 'failed',
  call_outcome = 'failed_to_initialize',
  ended_at = NOW(),
  updated_at = NOW()
WHERE 
  call_sid IS NULL
  AND status IN ('initiating', 'ringing', 'in-progress', 'on-hold')
  AND created_at < (NOW() - INTERVAL '5 minutes');

-- This query will mark all orphaned calls (with null SID) as failed
-- Only affects calls older than 5 minutes to avoid race conditions
