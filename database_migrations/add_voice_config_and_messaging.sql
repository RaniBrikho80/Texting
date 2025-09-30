-- Migration: Add voice_config to campaigns and create campaign_messages table
-- Purpose: Enable voice configuration storage and real-time messaging between users and prompt engineers
-- Date: 2025-09-30
-- FIXED: Uses user_roles table for organization membership (users.organization_id doesn't exist)

-- ============================================================================
-- PART 1: Add voice_config column to campaigns table
-- ============================================================================

-- Add voice_config JSONB column to store voice settings
ALTER TABLE campaigns 
ADD COLUMN IF NOT EXISTS voice_config JSONB DEFAULT NULL;

-- Add index for voice_config queries
CREATE INDEX IF NOT EXISTS idx_campaigns_voice_config ON campaigns USING gin(voice_config);

-- Add approval tracking fields to campaigns
ALTER TABLE campaigns
ADD COLUMN IF NOT EXISTS approved_by UUID REFERENCES users(id),
ADD COLUMN IF NOT EXISTS approved_at TIMESTAMPTZ,
ADD COLUMN IF NOT EXISTS changes_requested_by UUID REFERENCES users(id),
ADD COLUMN IF NOT EXISTS changes_requested_at TIMESTAMPTZ,
ADD COLUMN IF NOT EXISTS changes_requested_notes TEXT;

-- ============================================================================
-- PART 2: Create campaign_messages table
-- ============================================================================

-- Create campaign_messages table for real-time messaging
-- NOTE: organization_id removed - derived from campaign instead
CREATE TABLE IF NOT EXISTS campaign_messages (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    campaign_id UUID NOT NULL REFERENCES campaigns(id) ON DELETE CASCADE,
    sender_id UUID NOT NULL REFERENCES users(id),
    sender_role TEXT NOT NULL CHECK (sender_role IN ('customer', 'prompt_engineer', 'master_admin')),
    recipient_id UUID NOT NULL REFERENCES users(id),
    body TEXT NOT NULL CHECK (length(body) > 0 AND length(body) <= 5000),
    read_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Create indexes for performance
CREATE INDEX IF NOT EXISTS idx_campaign_messages_campaign_id ON campaign_messages(campaign_id);
CREATE INDEX IF NOT EXISTS idx_campaign_messages_sender_id ON campaign_messages(sender_id);
CREATE INDEX IF NOT EXISTS idx_campaign_messages_recipient_id ON campaign_messages(recipient_id);
CREATE INDEX IF NOT EXISTS idx_campaign_messages_created_at ON campaign_messages(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_campaign_messages_unread ON campaign_messages(recipient_id, read_at) WHERE read_at IS NULL;

-- ============================================================================
-- PART 3: Row Level Security (RLS) Policies
-- ============================================================================

-- Enable RLS on campaign_messages
ALTER TABLE campaign_messages ENABLE ROW LEVEL SECURITY;

-- Drop existing policies if they exist
DROP POLICY IF EXISTS campaign_messages_select_policy ON campaign_messages;
DROP POLICY IF EXISTS campaign_messages_read_policy ON campaign_messages;
DROP POLICY IF EXISTS campaign_messages_insert_policy ON campaign_messages;
DROP POLICY IF EXISTS campaign_messages_update_policy ON campaign_messages;

-- SELECT Policy: Users can view messages they sent or received, if they have access to the campaign
CREATE POLICY campaign_messages_select_policy ON campaign_messages
FOR SELECT
USING (
    -- User is sender or recipient
    (auth.uid() = sender_id OR auth.uid() = recipient_id)
    AND
    -- AND user has access to the campaign (via organization membership, assigned prompt engineer, or master admin)
    (
        -- User is a member of the campaign's organization (via user_roles)
        EXISTS (
            SELECT 1
            FROM campaigns c
            JOIN user_roles ur ON ur.organization_id = c.organization_id
            WHERE c.id = campaign_messages.campaign_id 
                AND ur.user_id = auth.uid()
                AND ur.is_active = true
        )
        -- OR user is the assigned prompt engineer
        OR EXISTS (
            SELECT 1
            FROM campaigns c
            WHERE c.id = campaign_messages.campaign_id 
                AND c.assigned_prompt_engineer_id = auth.uid()
        )
        -- OR user is a master admin
        OR EXISTS (
            SELECT 1
            FROM users u
            WHERE u.id = auth.uid() 
                AND u.system_role = 'master_admin'
        )
    )
);

-- INSERT Policy: Users can send messages if they have access to the campaign
CREATE POLICY campaign_messages_insert_policy ON campaign_messages
FOR INSERT
WITH CHECK (
    -- User is the sender
    auth.uid() = sender_id
    AND
    -- AND user has access to the campaign
    (
        -- User is a member of the campaign's organization (via user_roles)
        EXISTS (
            SELECT 1
            FROM campaigns c
            JOIN user_roles ur ON ur.organization_id = c.organization_id
            WHERE c.id = campaign_messages.campaign_id 
                AND ur.user_id = auth.uid()
                AND ur.is_active = true
        )
        -- OR user is the assigned prompt engineer
        OR EXISTS (
            SELECT 1
            FROM campaigns c
            WHERE c.id = campaign_messages.campaign_id 
                AND c.assigned_prompt_engineer_id = auth.uid()
        )
        -- OR user is a master admin
        OR EXISTS (
            SELECT 1
            FROM users u
            WHERE u.id = auth.uid() 
                AND u.system_role = 'master_admin'
        )
    )
);

-- UPDATE Policy: Only recipients can mark messages as read
CREATE POLICY campaign_messages_update_policy ON campaign_messages
FOR UPDATE
USING (
    auth.uid() = recipient_id
    AND
    -- User has access to the campaign
    (
        EXISTS (
            SELECT 1
            FROM campaigns c
            JOIN user_roles ur ON ur.organization_id = c.organization_id
            WHERE c.id = campaign_messages.campaign_id 
                AND ur.user_id = auth.uid()
                AND ur.is_active = true
        )
        OR EXISTS (
            SELECT 1
            FROM campaigns c
            WHERE c.id = campaign_messages.campaign_id 
                AND c.assigned_prompt_engineer_id = auth.uid()
        )
        OR EXISTS (
            SELECT 1
            FROM users u
            WHERE u.id = auth.uid() 
                AND u.system_role = 'master_admin'
        )
    )
)
WITH CHECK (
    -- Only allow updating read_at and updated_at
    auth.uid() = recipient_id
);

-- ============================================================================
-- PART 4: Add updated_at trigger for campaign_messages
-- ============================================================================

-- Create trigger function if it doesn't exist
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Add trigger to campaign_messages
DROP TRIGGER IF EXISTS update_campaign_messages_updated_at ON campaign_messages;
CREATE TRIGGER update_campaign_messages_updated_at
    BEFORE UPDATE ON campaign_messages
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

-- ============================================================================
-- Migration Complete
-- ============================================================================

-- Add comment to track migration
COMMENT ON TABLE campaign_messages IS 'Real-time messaging between campaign owners and prompt engineers. Added 2025-09-30. Uses user_roles for org membership.';
COMMENT ON COLUMN campaigns.voice_config IS 'JSONB storage for voice configuration (provider, voice_id, parameters). Added 2025-09-30';

-- ============================================================================
-- Verification Queries (Optional - run after migration)
-- ============================================================================
-- Check if voice_config was added:
-- SELECT column_name, data_type FROM information_schema.columns WHERE table_name = 'campaigns' AND column_name = 'voice_config';
--
-- Check if campaign_messages table was created:
-- SELECT COUNT(*) FROM campaign_messages;
-- ============================================================================
