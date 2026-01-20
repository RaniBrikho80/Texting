-- Migration: Add Multi-Provider Support to SMS Notification Log
-- Date: 2026-01-20
-- Description: Updates sms_notification_log table to support multiple SMS providers (Telnyx, Twilio)
-- 
-- IMPORTANT: Execute this migration manually in Supabase SQL Editor
-- Do NOT run this via automated migration tools

-- ============================================
-- 1. Add provider column
-- ============================================

ALTER TABLE sms_notification_log 
ADD COLUMN IF NOT EXISTS provider TEXT DEFAULT 'twilio' CHECK (provider IN ('twilio', 'telnyx'));

-- ============================================
-- 2. Add generic message_sid column
-- ============================================
-- This replaces the twilio-specific twilio_message_sid column

ALTER TABLE sms_notification_log 
ADD COLUMN IF NOT EXISTS message_sid TEXT;

-- ============================================
-- 3. Migrate existing twilio_message_sid data
-- ============================================
-- Copy existing Twilio message IDs to the new generic column

UPDATE sms_notification_log 
SET message_sid = twilio_message_sid 
WHERE message_sid IS NULL AND twilio_message_sid IS NOT NULL;

-- ============================================
-- 4. Create index for provider-based queries
-- ============================================

CREATE INDEX IF NOT EXISTS idx_sms_notification_log_provider 
ON sms_notification_log(provider);

CREATE INDEX IF NOT EXISTS idx_sms_notification_log_message_sid 
ON sms_notification_log(message_sid) WHERE message_sid IS NOT NULL;

-- ============================================
-- 5. Comments for documentation
-- ============================================

COMMENT ON COLUMN sms_notification_log.provider IS 'SMS provider used: twilio or telnyx';
COMMENT ON COLUMN sms_notification_log.message_sid IS 'Provider-specific message ID (works for both Twilio and Telnyx)';

-- Note: We intentionally keep twilio_message_sid column for backward compatibility
-- New code uses message_sid, but older records may still reference twilio_message_sid
