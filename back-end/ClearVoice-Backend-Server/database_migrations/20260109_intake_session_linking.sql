-- Migration: Add intake_session_id columns for linking AI consultation sessions
-- Date: 2026-01-09
-- Purpose: Link receptionist_configs and campaigns to their originating AI consultation sessions
-- This enables the "AI Brief" feature for prompt engineers to see gathered requirements

-- ============================================================================
-- PART 1: Add intake_session_id to receptionist_configs
-- ============================================================================

-- Add nullable column to link receptionists/custom agents to their intake session
ALTER TABLE receptionist_configs
ADD COLUMN IF NOT EXISTS intake_session_id UUID REFERENCES agent_intake_sessions(id) ON DELETE SET NULL;

-- Add index for efficient lookups
CREATE INDEX IF NOT EXISTS idx_receptionist_configs_intake_session 
ON receptionist_configs(intake_session_id) 
WHERE intake_session_id IS NOT NULL;

-- Add comment for documentation
COMMENT ON COLUMN receptionist_configs.intake_session_id IS 
'Links to the AI consultation session that gathered requirements for this agent. Used by prompt engineers to view the AI Brief summary.';

-- ============================================================================
-- PART 2: Add intake_session_id to campaigns
-- ============================================================================

-- Add nullable column to link campaigns to their intake session
ALTER TABLE campaigns
ADD COLUMN IF NOT EXISTS intake_session_id UUID REFERENCES campaign_intake_sessions(id) ON DELETE SET NULL;

-- Add index for efficient lookups
CREATE INDEX IF NOT EXISTS idx_campaigns_intake_session 
ON campaigns(intake_session_id) 
WHERE intake_session_id IS NOT NULL;

-- Add comment for documentation
COMMENT ON COLUMN campaigns.intake_session_id IS 
'Links to the AI chatbot session that gathered requirements for this campaign. Used by prompt engineers to view the AI Brief summary.';

-- ============================================================================
-- VERIFICATION QUERIES (run these to confirm migration success)
-- ============================================================================

-- Check receptionist_configs column:
-- SELECT column_name, data_type, is_nullable 
-- FROM information_schema.columns 
-- WHERE table_name = 'receptionist_configs' AND column_name = 'intake_session_id';

-- Check campaigns column:
-- SELECT column_name, data_type, is_nullable 
-- FROM information_schema.columns 
-- WHERE table_name = 'campaigns' AND column_name = 'intake_session_id';
