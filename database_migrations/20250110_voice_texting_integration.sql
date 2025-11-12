-- =====================================================
-- Voice-to-Text Integration Schema Updates
-- =====================================================
-- This migration adds texting capabilities to voice campaigns
-- Created: 2025-01-10
-- 
-- MANUAL EXECUTION REQUIRED:
-- Execute this SQL in your Supabase SQL Editor after reviewing
-- =====================================================

-- Add texting configuration columns to campaigns table
ALTER TABLE campaigns 
ADD COLUMN IF NOT EXISTS supercharge_with_texting BOOLEAN DEFAULT FALSE,
ADD COLUMN IF NOT EXISTS voicemail_followup_enabled BOOLEAN DEFAULT FALSE,
ADD COLUMN IF NOT EXISTS voicemail_followup_delay_minutes INTEGER DEFAULT 5,
ADD COLUMN IF NOT EXISTS messaging_service_sid TEXT,
ADD COLUMN IF NOT EXISTS organization_phone TEXT;

COMMENT ON COLUMN campaigns.supercharge_with_texting IS 'Enable SMS texting integration for this campaign';
COMMENT ON COLUMN campaigns.voicemail_followup_enabled IS 'Auto-send text follow-up when call goes to voicemail or no-answer';
COMMENT ON COLUMN campaigns.voicemail_followup_delay_minutes IS 'Minutes to wait before sending voicemail follow-up text (default: 5)';
COMMENT ON COLUMN campaigns.messaging_service_sid IS 'Twilio Messaging Service SID for this campaign (references organization A2P registration)';
COMMENT ON COLUMN campaigns.organization_phone IS 'Fallback phone number if messaging service not available';

-- Add call outcome tracking to calls table
ALTER TABLE calls
ADD COLUMN IF NOT EXISTS call_outcome TEXT;

COMMENT ON COLUMN calls.call_outcome IS 'Derived call outcome: connected, voicemail, no_answer, busy, failed, unknown';

CREATE INDEX IF NOT EXISTS idx_calls_outcome ON calls(call_outcome) WHERE call_outcome IS NOT NULL;

-- Create texting_call_followups table for tracking voice-to-text triggers
CREATE TABLE IF NOT EXISTS texting_call_followups (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    campaign_id UUID NOT NULL REFERENCES campaigns(id) ON DELETE CASCADE,
    call_id BIGINT NOT NULL REFERENCES calls(id) ON DELETE CASCADE,
    conversation_id UUID REFERENCES texting_conversations(id) ON DELETE SET NULL,
    
    -- Trigger metadata
    trigger_reason TEXT NOT NULL CHECK (trigger_reason IN ('voicemail', 'no_answer', 'manual')),
    call_outcome TEXT,
    call_duration_seconds INTEGER,
    phone_number TEXT NOT NULL,
    
    -- Attempt tracking
    attempt_status TEXT NOT NULL DEFAULT 'queued' 
        CHECK (attempt_status IN ('queued', 'sent', 'failed', 'skipped')),
    failure_reason TEXT,
    message_body TEXT,
    
    -- Timing
    triggered_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    sent_at TIMESTAMPTZ,
    
    -- Metadata
    metadata JSONB DEFAULT '{}'::jsonb,
    
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    
    -- Ensure one followup per call
    CONSTRAINT unique_call_followup UNIQUE (call_id)
);

-- Indexes for texting_call_followups
CREATE INDEX IF NOT EXISTS idx_texting_call_followups_org ON texting_call_followups(organization_id);
CREATE INDEX IF NOT EXISTS idx_texting_call_followups_campaign ON texting_call_followups(campaign_id);
CREATE INDEX IF NOT EXISTS idx_texting_call_followups_conversation ON texting_call_followups(conversation_id);
CREATE INDEX IF NOT EXISTS idx_texting_call_followups_status ON texting_call_followups(attempt_status);
CREATE INDEX IF NOT EXISTS idx_texting_call_followups_trigger ON texting_call_followups(trigger_reason);
CREATE INDEX IF NOT EXISTS idx_texting_call_followups_phone ON texting_call_followups(phone_number);
CREATE INDEX IF NOT EXISTS idx_texting_call_followups_created ON texting_call_followups(created_at DESC);

-- Add updated_at trigger for texting_call_followups
CREATE TRIGGER update_texting_call_followups_updated_at
    BEFORE UPDATE ON texting_call_followups
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

-- RLS policies for texting_call_followups
ALTER TABLE texting_call_followups ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view followups for their organization"
    ON texting_call_followups FOR SELECT
    USING (
        organization_id IN (
            SELECT organization_id FROM user_roles WHERE user_id = auth.uid()
        )
    );

CREATE POLICY "Service role has full access to followups"
    ON texting_call_followups FOR ALL
    USING (auth.jwt()->>'role' = 'service_role')
    WITH CHECK (auth.jwt()->>'role' = 'service_role');

-- Add link between calls and conversations in texting_conversations table
ALTER TABLE texting_conversations
ADD COLUMN IF NOT EXISTS originating_call_id BIGINT REFERENCES calls(id) ON DELETE SET NULL;

COMMENT ON COLUMN texting_conversations.originating_call_id IS 'Call that triggered this text conversation (for voice follow-ups)';

CREATE INDEX IF NOT EXISTS idx_texting_conversations_call ON texting_conversations(originating_call_id) WHERE originating_call_id IS NOT NULL;

-- Grant permissions
GRANT ALL ON texting_call_followups TO service_role;
GRANT SELECT ON texting_call_followups TO authenticated;

-- =====================================================
-- Migration Summary
-- =====================================================
-- Tables Modified:
-- - campaigns: Added texting flags and delay settings
-- - calls: Added call_outcome field for derived outcomes
-- - texting_conversations: Added originating_call_id link
--
-- Tables Created:
-- - texting_call_followups: Tracks voice-to-text triggers with idempotency
--
-- Next Steps:
-- 1. Execute this migration in Supabase SQL Editor
-- 2. Deploy VoiceTextIntegrationService backend code
-- 3. Test with campaigns that have supercharge_with_texting enabled
-- =====================================================
