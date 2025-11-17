-- Add SMS generation mode field to campaigns table
-- This allows campaigns to choose between template-based or AI-generated SMS messages

ALTER TABLE campaigns
ADD COLUMN IF NOT EXISTS sms_generation_mode VARCHAR(20) DEFAULT 'template' CHECK (sms_generation_mode IN ('template', 'ai_generated'));

COMMENT ON COLUMN campaigns.sms_generation_mode IS 'Mode for generating SMS on voicemail: template (uses sms_template with variables) or ai_generated (AI creates unique message each time)';
