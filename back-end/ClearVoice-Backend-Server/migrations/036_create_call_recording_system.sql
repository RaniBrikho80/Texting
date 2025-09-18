-- Migration: Create Call Recording System
-- Adds call recording functionality with Supabase bucket storage

-- Add recording URL field to calls table
ALTER TABLE calls 
ADD COLUMN recording_url TEXT;

-- Add call recording enabled field to receptionist_configs table
ALTER TABLE receptionist_configs 
ADD COLUMN call_recording_enabled BOOLEAN DEFAULT false;

-- Create comment on new columns
COMMENT ON COLUMN calls.recording_url IS 'URL to the call recording stored in Supabase bucket';
COMMENT ON COLUMN receptionist_configs.call_recording_enabled IS 'Whether call recordings are accessible for this receptionist';

-- Create index on recording_url for faster queries
CREATE INDEX idx_calls_recording_url ON calls(recording_url) WHERE recording_url IS NOT NULL;

-- Create Supabase bucket for call recordings (this will be done via the service)
-- The bucket will be named: 'call-recordings'
-- With organization-based folder structure: '{organization_id}/{call_id}.mp3'

-- Create RLS policy for call recordings access
-- This ensures organizations can only access their own recordings
CREATE OR REPLACE FUNCTION can_access_call_recording(call_organization_id UUID, user_organization_id UUID)
RETURNS BOOLEAN AS $$
BEGIN
  RETURN call_organization_id = user_organization_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Add comment explaining the recording system
COMMENT ON FUNCTION can_access_call_recording IS 'Function to check if user can access call recording based on organization';