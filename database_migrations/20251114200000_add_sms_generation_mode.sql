-- Migration: Add sms_generation_mode field to campaigns table
-- Date: 2025-11-14
-- Description: Adds a new field to support both template-based and AI-generated SMS modes for SuperCharged Voice Campaigns

-- Add sms_generation_mode column to campaigns table
ALTER TABLE campaigns
ADD COLUMN IF NOT EXISTS sms_generation_mode VARCHAR(20) DEFAULT 'template' CHECK (sms_generation_mode IN ('template', 'ai_generated'));

-- Add comment to explain the column
COMMENT ON COLUMN campaigns.sms_generation_mode IS 'SMS generation mode: template (uses template with variables) or ai_generated (AI creates unique messages)';

-- Update existing campaigns with SuperCharge enabled to use 'template' mode (default behavior)
UPDATE campaigns
SET sms_generation_mode = 'template'
WHERE sms_on_voicemail_enabled = true
  AND sms_generation_mode IS NULL;
