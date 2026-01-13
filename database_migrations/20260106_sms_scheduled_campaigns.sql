-- ============================================================================
-- SMS Scheduled Campaigns Migration
-- Created: 2026-01-06
-- Description: Creates tables for bulk SMS scheduled campaigns with lead 
--              cross-referencing to voice campaign leads for unified attribution.
-- ============================================================================

-- ============================================================================
-- TABLE: sms_scheduled_campaigns
-- Stores SMS campaign configuration, scheduling, and progress metrics
-- ============================================================================
CREATE TABLE IF NOT EXISTS sms_scheduled_campaigns (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    
    -- Campaign details
    name TEXT NOT NULL,
    description TEXT,
    message_template TEXT NOT NULL,
    use_ai_personalization BOOLEAN DEFAULT false,
    ai_context TEXT,
    
    -- Scheduling
    scheduled_start_time TIMESTAMPTZ,
    timezone TEXT DEFAULT 'America/New_York',
    send_rate_per_minute INTEGER DEFAULT 60,
    
    -- Twilio configuration
    messaging_service_sid TEXT,
    organization_phone TEXT,
    
    -- Status: draft, scheduled, running, paused, completed, cancelled
    status TEXT NOT NULL DEFAULT 'draft',
    
    -- Progress tracking
    total_leads INTEGER DEFAULT 0,
    leads_pending INTEGER DEFAULT 0,
    leads_sent INTEGER DEFAULT 0,
    leads_failed INTEGER DEFAULT 0,
    
    -- Lifecycle timestamps
    started_at TIMESTAMPTZ,
    paused_at TIMESTAMPTZ,
    completed_at TIMESTAMPTZ,
    cancelled_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- ============================================================================
-- TABLE: sms_scheduled_leads
-- Stores leads for each SMS campaign with delivery tracking
-- Includes optional FK to voice campaign leads for cross-channel attribution
-- ============================================================================
CREATE TABLE IF NOT EXISTS sms_scheduled_leads (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    campaign_id UUID NOT NULL REFERENCES sms_scheduled_campaigns(id) ON DELETE CASCADE,
    
    -- Optional link to voice campaign lead for cross-channel attribution
    -- Allows importing leads from existing voice campaigns
    source_lead_id UUID REFERENCES leads(id) ON DELETE SET NULL,
    
    -- Lead contact info
    phone_number TEXT NOT NULL,
    first_name TEXT,
    last_name TEXT,
    email TEXT,
    
    -- Flexible custom fields for additional lead data
    custom_fields JSONB DEFAULT '{}'::jsonb,
    
    -- Delivery tracking
    -- Status: pending, sent, delivered, failed, undelivered
    status TEXT NOT NULL DEFAULT 'pending',
    sent_at TIMESTAMPTZ,
    delivered_at TIMESTAMPTZ,
    message_sid TEXT,
    error_message TEXT,
    
    -- Timestamps
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW(),
    
    -- Prevent duplicate phone numbers within a campaign
    UNIQUE(campaign_id, phone_number)
);

-- ============================================================================
-- INDEXES
-- ============================================================================

-- Campaign queries by organization
CREATE INDEX IF NOT EXISTS idx_sms_scheduled_campaigns_org 
    ON sms_scheduled_campaigns(organization_id);

-- Campaign queries by status (for finding running campaigns to process)
CREATE INDEX IF NOT EXISTS idx_sms_scheduled_campaigns_status 
    ON sms_scheduled_campaigns(status);

-- Campaign queries by scheduled time (for scheduler to find due campaigns)
CREATE INDEX IF NOT EXISTS idx_sms_scheduled_campaigns_scheduled 
    ON sms_scheduled_campaigns(scheduled_start_time) 
    WHERE status = 'scheduled';

-- Lead queries by campaign
CREATE INDEX IF NOT EXISTS idx_sms_scheduled_leads_campaign 
    ON sms_scheduled_leads(campaign_id);

-- Lead queries by status within campaign (for processing pending leads)
CREATE INDEX IF NOT EXISTS idx_sms_scheduled_leads_campaign_status 
    ON sms_scheduled_leads(campaign_id, status);

-- Lead queries by source lead (for cross-channel attribution)
CREATE INDEX IF NOT EXISTS idx_sms_scheduled_leads_source 
    ON sms_scheduled_leads(source_lead_id) 
    WHERE source_lead_id IS NOT NULL;

-- Lead lookup by phone number across campaigns
CREATE INDEX IF NOT EXISTS idx_sms_scheduled_leads_phone 
    ON sms_scheduled_leads(phone_number);

-- ============================================================================
-- TRIGGERS: Auto-update updated_at timestamp
-- ============================================================================

-- Function (create if not exists)
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ language 'plpgsql';

-- Trigger for sms_scheduled_campaigns
DROP TRIGGER IF EXISTS update_sms_scheduled_campaigns_updated_at ON sms_scheduled_campaigns;
CREATE TRIGGER update_sms_scheduled_campaigns_updated_at
    BEFORE UPDATE ON sms_scheduled_campaigns
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

-- Trigger for sms_scheduled_leads
DROP TRIGGER IF EXISTS update_sms_scheduled_leads_updated_at ON sms_scheduled_leads;
CREATE TRIGGER update_sms_scheduled_leads_updated_at
    BEFORE UPDATE ON sms_scheduled_leads
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

-- ============================================================================
-- ROW LEVEL SECURITY (RLS)
-- Multi-tenant isolation for organizations
-- ============================================================================

-- Enable RLS
ALTER TABLE sms_scheduled_campaigns ENABLE ROW LEVEL SECURITY;
ALTER TABLE sms_scheduled_leads ENABLE ROW LEVEL SECURITY;

-- Policy: Users can only see campaigns in their organization
CREATE POLICY sms_scheduled_campaigns_org_isolation ON sms_scheduled_campaigns
    FOR ALL
    USING (
        organization_id IN (
            SELECT organization_id FROM organization_members 
            WHERE user_id = auth.uid()
        )
        OR 
        EXISTS (
            SELECT 1 FROM auth.users 
            WHERE id = auth.uid() 
            AND raw_user_meta_data->>'system_role' = 'master_admin'
        )
    );

-- Policy: Users can only see leads for campaigns in their organization
CREATE POLICY sms_scheduled_leads_org_isolation ON sms_scheduled_leads
    FOR ALL
    USING (
        campaign_id IN (
            SELECT id FROM sms_scheduled_campaigns 
            WHERE organization_id IN (
                SELECT organization_id FROM organization_members 
                WHERE user_id = auth.uid()
            )
        )
        OR 
        EXISTS (
            SELECT 1 FROM auth.users 
            WHERE id = auth.uid() 
            AND raw_user_meta_data->>'system_role' = 'master_admin'
        )
    );

-- ============================================================================
-- SERVICE ROLE ACCESS
-- Allow backend service role to bypass RLS
-- ============================================================================

-- Grant service role full access (bypasses RLS)
CREATE POLICY sms_scheduled_campaigns_service_role ON sms_scheduled_campaigns
    FOR ALL
    TO service_role
    USING (true)
    WITH CHECK (true);

CREATE POLICY sms_scheduled_leads_service_role ON sms_scheduled_leads
    FOR ALL
    TO service_role
    USING (true)
    WITH CHECK (true);

-- ============================================================================
-- COMMENTS
-- ============================================================================

COMMENT ON TABLE sms_scheduled_campaigns IS 'Bulk SMS scheduled campaigns with progress tracking';
COMMENT ON TABLE sms_scheduled_leads IS 'Leads for SMS campaigns with delivery status and cross-channel linking';
COMMENT ON COLUMN sms_scheduled_leads.source_lead_id IS 'Optional FK to leads table for cross-channel attribution with voice campaigns';
COMMENT ON COLUMN sms_scheduled_leads.custom_fields IS 'JSONB for flexible additional lead data beyond standard fields';
