-- Migration: Add SuperCharged Voice Campaigns fields
-- Date: $(date +%Y-%m-%d)
-- Description: Adds fields for AI-powered SMS on voicemail feature

-- Add SuperCharged Voice Campaigns fields to campaigns table
ALTER TABLE campaigns 
ADD COLUMN IF NOT EXISTS sms_on_voicemail_enabled BOOLEAN DEFAULT false,
ADD COLUMN IF NOT EXISTS sms_template TEXT,
ADD COLUMN IF NOT EXISTS sms_ai_instructions TEXT;

-- Add comments for documentation
COMMENT ON COLUMN campaigns.sms_on_voicemail_enabled IS 'Enable AI-powered SMS on voicemail for this campaign';
COMMENT ON COLUMN campaigns.sms_template IS 'SMS template with variables like {{Random_Name}}, {{campaign_topic}}';
COMMENT ON COLUMN campaigns.sms_ai_instructions IS 'AI instructions for generating personalized SMS messages';
