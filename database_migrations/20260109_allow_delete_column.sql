-- Migration: Add allow_delete column to receptionist_configs
-- Purpose: Enable Master Admins and Prompt Engineers to control whether an agent can be deleted
-- Date: 2026-01-09

-- Add the allow_delete column with default TRUE (all existing agents can be deleted by default)
ALTER TABLE receptionist_configs
ADD COLUMN IF NOT EXISTS allow_delete BOOLEAN DEFAULT TRUE;

-- Add a comment to document the column
COMMENT ON COLUMN receptionist_configs.allow_delete IS 'Controls whether the agent can be deleted. When FALSE, delete button is disabled for all users. Only Master Admins and Prompt Engineers can toggle this setting.';

-- Backfill: Set all existing records to TRUE (deletable by default)
UPDATE receptionist_configs
SET allow_delete = TRUE
WHERE allow_delete IS NULL;
