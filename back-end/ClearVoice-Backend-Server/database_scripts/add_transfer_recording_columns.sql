-- Add transfer recording columns to call_transfers table
-- This enables storing the post-transfer recording URL and duration
-- Run this in the Supabase SQL Editor

-- Add column for the post-transfer recording URL (recording of rep talking to lead)
ALTER TABLE call_transfers 
ADD COLUMN IF NOT EXISTS transfer_recording_url TEXT;

-- Add column for the post-transfer recording duration in seconds
ALTER TABLE call_transfers 
ADD COLUMN IF NOT EXISTS transfer_recording_duration INTEGER;

-- Add column to store the Twilio recording SID for reference
ALTER TABLE call_transfers 
ADD COLUMN IF NOT EXISTS transfer_recording_sid VARCHAR(64);

-- Add timestamp for when the recording was captured
ALTER TABLE call_transfers 
ADD COLUMN IF NOT EXISTS transfer_recording_captured_at TIMESTAMPTZ;

-- Add index for efficient querying by organization and campaign
CREATE INDEX IF NOT EXISTS idx_call_transfers_org_campaign 
ON call_transfers(organization_id, campaign_id);

-- Add index for querying transfers with recordings
CREATE INDEX IF NOT EXISTS idx_call_transfers_recording 
ON call_transfers(organization_id) 
WHERE transfer_recording_url IS NOT NULL;

-- Comment on the new columns for documentation
COMMENT ON COLUMN call_transfers.transfer_recording_url IS 'URL of the post-transfer recording (rep talking to lead after AI handoff)';
COMMENT ON COLUMN call_transfers.transfer_recording_duration IS 'Duration of the post-transfer recording in seconds';
COMMENT ON COLUMN call_transfers.transfer_recording_sid IS 'Twilio recording SID for reference';
COMMENT ON COLUMN call_transfers.transfer_recording_captured_at IS 'Timestamp when the recording was captured';
