-- Migration: Add Enable Call Recording Column
-- Purpose: Add column to control visibility of call recordings for each receptionist
-- Date: 2026-01-09
-- 
-- Note: Call recordings are ALWAYS stored for compliance/quality purposes.
-- This setting controls whether users can ACCESS/VIEW the recordings.

-- Add enable_call_recording column to receptionist_configs
-- Default to TRUE (recordings visible by default)
ALTER TABLE receptionist_configs
ADD COLUMN IF NOT EXISTS enable_call_recording BOOLEAN DEFAULT TRUE;

-- Add comment explaining the column
COMMENT ON COLUMN receptionist_configs.enable_call_recording IS 'Controls whether call recordings are visible/accessible to users. Recordings are always captured regardless of this setting.';
