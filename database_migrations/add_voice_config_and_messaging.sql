-- ============================================================================
-- Campaign Voice Configuration and Messaging System
-- ============================================================================
-- This migration adds:
-- 1. voice_config column to campaigns table
-- 2. campaign_messages table for user<->prompt engineer communication
-- 3. Indexes for performance
-- 4. RLS policies for security
-- ============================================================================

-- Add voice_config column to campaigns
ALTER TABLE campaigns 
ADD COLUMN IF NOT EXISTS voice_config jsonb DEFAULT '{}'::jsonb;

COMMENT ON COLUMN campaigns.voice_config IS 'Voice configuration: {provider: "ultravox"|"elevenlabs"|"twilio", voice_id: string, voice_name: string, params: jsonb}';

-- Create campaign_messages table
CREATE TABLE IF NOT EXISTS campaign_messages (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    campaign_id uuid NOT NULL REFERENCES campaigns(id) ON DELETE CASCADE,
    organization_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    sender_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    sender_role text NOT NULL CHECK (sender_role IN ('customer', 'prompt_engineer', 'master_admin')),
    recipient_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    body text NOT NULL CHECK (length(body) > 0 AND length(body) <= 5000),
    read_at timestamptz,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
);

COMMENT ON TABLE campaign_messages IS 'Real-time messaging between campaign owners and assigned prompt engineers';

-- Create indexes for performance
CREATE INDEX IF NOT EXISTS idx_campaign_messages_campaign_id ON campaign_messages(campaign_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_campaign_messages_recipient_unread ON campaign_messages(recipient_id, read_at) WHERE read_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_campaign_messages_sender ON campaign_messages(sender_id, created_at DESC);

-- Enable Row Level Security
ALTER TABLE campaign_messages ENABLE ROW LEVEL SECURITY;

-- RLS Policy: Users can read messages where they are sender or recipient
CREATE POLICY campaign_messages_read_policy ON campaign_messages
    FOR SELECT
    USING (
        auth.uid() = sender_id 
        OR auth.uid() = recipient_id
    );

-- RLS Policy: Users can insert messages if they belong to the organization
CREATE POLICY campaign_messages_insert_policy ON campaign_messages
    FOR INSERT
    WITH CHECK (
        -- Sender must be the authenticated user
        auth.uid() = sender_id
        AND
        -- User must belong to the organization
        EXISTS (
            SELECT 1 FROM users 
            WHERE users.id = auth.uid() 
            AND users.organization_id = campaign_messages.organization_id
        )
    );

-- RLS Policy: Users can update their own received messages (mark as read)
CREATE POLICY campaign_messages_update_policy ON campaign_messages
    FOR UPDATE
    USING (auth.uid() = recipient_id)
    WITH CHECK (auth.uid() = recipient_id);

-- Create updated_at trigger
CREATE OR REPLACE FUNCTION update_campaign_messages_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = now();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trigger_campaign_messages_updated_at
    BEFORE UPDATE ON campaign_messages
    FOR EACH ROW
    EXECUTE FUNCTION update_campaign_messages_updated_at();

-- ============================================================================
-- Verification Queries (Run these after migration to verify)
-- ============================================================================
-- SELECT column_name, data_type FROM information_schema.columns 
-- WHERE table_name = 'campaigns' AND column_name = 'voice_config';
--
-- SELECT * FROM campaign_messages LIMIT 1;
-- ============================================================================
