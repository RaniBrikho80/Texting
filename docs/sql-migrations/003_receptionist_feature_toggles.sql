-- Migration: Add feature toggle columns to receptionist_configs table
-- Created: 2026-01-01
-- Purpose: Support voicemail, context memory, and VIP transfers feature toggles
-- 
-- IMPORTANT: Execute this migration manually in the Supabase SQL Editor
-- as per project requirements (do not use automated migrations)

-- Add voicemail_enabled column (default true for existing receptionists)
ALTER TABLE receptionist_configs 
ADD COLUMN IF NOT EXISTS voicemail_enabled BOOLEAN DEFAULT true;

-- Add context_memory_enabled column (default true for existing receptionists)
ALTER TABLE receptionist_configs 
ADD COLUMN IF NOT EXISTS context_memory_enabled BOOLEAN DEFAULT true;

-- Add vip_transfers_enabled column (default false for existing receptionists)
ALTER TABLE receptionist_configs 
ADD COLUMN IF NOT EXISTS vip_transfers_enabled BOOLEAN DEFAULT false;

-- Add comments for documentation
COMMENT ON COLUMN receptionist_configs.voicemail_enabled IS 'Whether voicemail recording is enabled for the receptionist';
COMMENT ON COLUMN receptionist_configs.context_memory_enabled IS 'Whether the receptionist retains conversation context throughout the call';
COMMENT ON COLUMN receptionist_configs.vip_transfers_enabled IS 'Whether VIP caller detection and automatic transfer is enabled';
