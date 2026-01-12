-- Migration: Add behavior_schedule column to receptionist_configs table
-- Date: 2026-01-12
-- Description: Adds a JSONB column to store the behavior schedule grid (7x32 array of behavior modes)
--              This enables per-slot behavior configuration instead of just active/inactive + global after-hours

-- Add the behavior_schedule column if it doesn't exist
ALTER TABLE receptionist_configs 
ADD COLUMN IF NOT EXISTS behavior_schedule JSONB;

-- Add comment explaining the column
COMMENT ON COLUMN receptionist_configs.behavior_schedule IS 
'7x32 grid of behavior modes for each 30-minute slot. Valid modes: active, inactive, voicemail, custom_message, transfer';

-- Create an index for faster querying on behavior schedules (optional, for future use)
-- CREATE INDEX IF NOT EXISTS idx_receptionist_configs_behavior_schedule ON receptionist_configs USING GIN (behavior_schedule);
