-- Campaign Workflow Enhancement Migration
-- Adds draft-to-published workflow with email notification support
-- Date: October 12, 2025
--
-- INSTRUCTIONS:
-- Copy and paste this entire script into your Supabase SQL Editor and run it

-- ===============================================
-- 1. Add new columns to campaigns table
-- ===============================================

-- Configuration status tracking (separate from campaign status)
ALTER TABLE campaigns 
ADD COLUMN IF NOT EXISTS configuration_status varchar(50) DEFAULT 'draft';
-- Values: 'draft', 'ready_for_review', 'published'

-- Timestamp tracking
ALTER TABLE campaigns
ADD COLUMN IF NOT EXISTS published_at timestamp with time zone;

ALTER TABLE campaigns
ADD COLUMN IF NOT EXISTS prompt_engineer_last_action_at timestamp with time zone;

-- User tracking for audit trail
ALTER TABLE campaigns
ADD COLUMN IF NOT EXISTS last_configured_by uuid;

ALTER TABLE campaigns
ADD COLUMN IF NOT EXISTS last_published_by uuid;

-- Add comment for clarity
COMMENT ON COLUMN campaigns.configuration_status IS 'Agent configuration workflow status: draft (PE testing only), ready_for_review (optional QA), published (customer access)';
COMMENT ON COLUMN campaigns.published_at IS 'Timestamp when agent was published to customer';
COMMENT ON COLUMN campaigns.last_configured_by IS 'User ID who last saved the agent configuration';
COMMENT ON COLUMN campaigns.last_published_by IS 'User ID who published the agent to customer';

-- ===============================================
-- 2. Create indexes for performance
-- ===============================================

CREATE INDEX IF NOT EXISTS idx_campaigns_configuration_status ON campaigns(configuration_status);
CREATE INDEX IF NOT EXISTS idx_campaigns_published_at ON campaigns(published_at);
CREATE INDEX IF NOT EXISTS idx_campaigns_last_configured_by ON campaigns(last_configured_by);

-- ===============================================
-- 3. Update existing campaigns to published state
-- ===============================================

-- Set existing campaigns with agent_configured=true to 'published'
-- This ensures backward compatibility
UPDATE campaigns 
SET 
  configuration_status = 'published',
  published_at = updated_at
WHERE agent_configured = true AND configuration_status = 'draft';

-- ===============================================
-- 4. Add email_logs table for tracking notifications
-- ===============================================

CREATE TABLE IF NOT EXISTS email_logs (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id uuid,
    user_id uuid,
    campaign_id uuid,
    email_type varchar(100) NOT NULL,
    recipient_email varchar(255) NOT NULL,
    subject varchar(500),
    status varchar(50) DEFAULT 'sent',
    sent_at timestamp with time zone DEFAULT now(),
    metadata jsonb,
    error_message text,
    created_at timestamp with time zone DEFAULT now()
);

-- Add index for querying email logs
CREATE INDEX IF NOT EXISTS idx_email_logs_organization_id ON email_logs(organization_id);
CREATE INDEX IF NOT EXISTS idx_email_logs_campaign_id ON email_logs(campaign_id);
CREATE INDEX IF NOT EXISTS idx_email_logs_email_type ON email_logs(email_type);
CREATE INDEX IF NOT EXISTS idx_email_logs_sent_at ON email_logs(sent_at);

-- Add foreign key constraints
ALTER TABLE email_logs 
ADD CONSTRAINT fk_email_logs_organization 
FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE;

ALTER TABLE email_logs 
ADD CONSTRAINT fk_email_logs_campaign 
FOREIGN KEY (campaign_id) REFERENCES campaigns(id) ON DELETE CASCADE;

-- Add comment
COMMENT ON TABLE email_logs IS 'Tracks all email notifications sent by the system';

-- ===============================================
-- 5. Migration complete
-- ===============================================

-- Verify the changes
SELECT 
    column_name, 
    data_type, 
    column_default, 
    is_nullable
FROM information_schema.columns
WHERE table_name = 'campaigns'
AND column_name IN ('configuration_status', 'published_at', 'prompt_engineer_last_action_at', 'last_configured_by', 'last_published_by')
ORDER BY column_name;

-- Show migration summary
SELECT 
    COUNT(*) as total_campaigns,
    COUNT(CASE WHEN configuration_status = 'published' THEN 1 END) as published_campaigns,
    COUNT(CASE WHEN configuration_status = 'draft' THEN 1 END) as draft_campaigns,
    COUNT(CASE WHEN configuration_status = 'ready_for_review' THEN 1 END) as review_campaigns
FROM campaigns;
