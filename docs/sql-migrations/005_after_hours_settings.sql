-- Migration: 005_after_hours_settings
-- Description: Add after-hours message and transfer number columns to receptionist_configs
-- Author: lojiq AI Agent
-- Date: 2026-01-01
-- 
-- IMPORTANT: Run this migration in Supabase SQL Editor before deploying

-- Add after-hours message column for custom messages
ALTER TABLE receptionist_configs 
ADD COLUMN IF NOT EXISTS after_hours_message TEXT DEFAULT NULL;

-- Add after-hours transfer number column for call forwarding
ALTER TABLE receptionist_configs 
ADD COLUMN IF NOT EXISTS after_hours_transfer_number VARCHAR(20) DEFAULT NULL;

-- Add comment to document the columns
COMMENT ON COLUMN receptionist_configs.after_hours_message IS 'Custom message to play to callers outside business hours';
COMMENT ON COLUMN receptionist_configs.after_hours_transfer_number IS 'Phone number to transfer calls to outside business hours';

-- Verify the columns were added
SELECT column_name, data_type, column_default
FROM information_schema.columns
WHERE table_name = 'receptionist_configs'
AND column_name IN ('after_hours_message', 'after_hours_transfer_number');
