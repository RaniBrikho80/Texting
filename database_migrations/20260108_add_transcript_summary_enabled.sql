-- Migration: Add transcript_summary_enabled column to receptionist_configs
-- Purpose: Allow users to enable/disable transcript display in call logs
-- Date: 2026-01-08

-- Add the column with default value of true (existing receptionists show transcripts by default)
ALTER TABLE receptionist_configs 
ADD COLUMN IF NOT EXISTS transcript_summary_enabled BOOLEAN DEFAULT true;

-- Add a comment for documentation
COMMENT ON COLUMN receptionist_configs.transcript_summary_enabled IS 
'When enabled, call transcripts are displayed in call logs. When disabled, transcript tab is greyed out with tooltip.';
