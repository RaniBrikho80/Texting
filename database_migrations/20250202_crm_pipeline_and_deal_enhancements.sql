-- =====================================================
-- CRM Pipeline System & Potential Deals Enhancements
-- Created: 2025-02-02
-- Purpose: Multi-tenant CRM for organizations, archive system for potential deals,
--          and enhanced lead information capture
-- =====================================================
-- Run this manually in the Supabase SQL Editor

-- =====================================================
-- PART 1: Enhance potential_deals with lead information and archive fields
-- =====================================================

-- Add lead contact/address fields to potential_deals
ALTER TABLE potential_deals 
ADD COLUMN IF NOT EXISTS lead_email VARCHAR(255),
ADD COLUMN IF NOT EXISTS lead_address VARCHAR(500),
ADD COLUMN IF NOT EXISTS lead_city VARCHAR(100),
ADD COLUMN IF NOT EXISTS lead_state VARCHAR(50),
ADD COLUMN IF NOT EXISTS lead_postal_code VARCHAR(20),
ADD COLUMN IF NOT EXISTS lead_first_name VARCHAR(100),
ADD COLUMN IF NOT EXISTS lead_last_name VARCHAR(100),
ADD COLUMN IF NOT EXISTS lead_credit_score INTEGER,
ADD COLUMN IF NOT EXISTS lead_annual_income DECIMAL(15, 2),
ADD COLUMN IF NOT EXISTS lead_id UUID;

-- Add archive functionality fields
ALTER TABLE potential_deals
ADD COLUMN IF NOT EXISTS archived_at TIMESTAMPTZ,
ADD COLUMN IF NOT EXISTS archive_reason VARCHAR(50),
ADD COLUMN IF NOT EXISTS assigned_to UUID;

-- Add index for archive queries
CREATE INDEX IF NOT EXISTS idx_potential_deals_archived 
ON potential_deals(organization_id, archived_at);

-- Add index for assigned_to queries
CREATE INDEX IF NOT EXISTS idx_potential_deals_assigned_to 
ON potential_deals(organization_id, assigned_to);

-- Add index for lead_id lookups
CREATE INDEX IF NOT EXISTS idx_potential_deals_lead_id 
ON potential_deals(lead_id);

-- Add comments for documentation
COMMENT ON COLUMN potential_deals.lead_email IS 'Lead email from original leads table';
COMMENT ON COLUMN potential_deals.lead_address IS 'Lead property/mailing address';
COMMENT ON COLUMN potential_deals.lead_city IS 'Lead city';
COMMENT ON COLUMN potential_deals.lead_state IS 'Lead state';
COMMENT ON COLUMN potential_deals.lead_postal_code IS 'Lead postal/zip code';
COMMENT ON COLUMN potential_deals.lead_first_name IS 'Lead first name';
COMMENT ON COLUMN potential_deals.lead_last_name IS 'Lead last name';
COMMENT ON COLUMN potential_deals.lead_credit_score IS 'Lead credit score';
COMMENT ON COLUMN potential_deals.lead_annual_income IS 'Lead annual income';
COMMENT ON COLUMN potential_deals.lead_id IS 'Reference to original lead record';
COMMENT ON COLUMN potential_deals.archived_at IS 'Timestamp when deal was archived';
COMMENT ON COLUMN potential_deals.archive_reason IS 'Reason for archiving: not_interested, expired, converted';
COMMENT ON COLUMN potential_deals.assigned_to IS 'User ID who owns this deal in CRM';

-- =====================================================
-- PART 2: Create multi-tenant CRM clients table
-- =====================================================

CREATE TABLE IF NOT EXISTS public.crm_pipeline_clients (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    
    -- Organization scoping (multi-tenant)
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    
    -- Origin tracking
    potential_deal_id UUID REFERENCES potential_deals(id),
    campaign_id UUID,
    campaign_name VARCHAR(255),
    
    -- Lead/Contact Information
    client_name VARCHAR(255) NOT NULL,
    first_name VARCHAR(100),
    last_name VARCHAR(100),
    email VARCHAR(255),
    phone VARCHAR(50),
    property_address VARCHAR(500),
    city VARCHAR(100),
    state VARCHAR(50),
    postal_code VARCHAR(20),
    credit_score INTEGER,
    annual_income DECIMAL(15, 2),
    
    -- Deal Information
    deal_value VARCHAR(50),
    deal_value_amount DECIMAL(15, 2),
    estimated_close_date DATE,
    
    -- Pipeline Status
    pipeline_stage VARCHAR(50) NOT NULL DEFAULT 'new_lead',
    stage_updated_at TIMESTAMPTZ DEFAULT NOW(),
    urgency VARCHAR(20) DEFAULT 'low',
    priority VARCHAR(20) DEFAULT 'medium',
    
    -- AI Analysis Data
    ai_confidence INTEGER,
    pain_points TEXT[],
    next_steps TEXT[],
    call_transcript TEXT,
    call_summary TEXT,
    
    -- Ownership & Assignment
    assigned_to UUID,
    assigned_at TIMESTAMPTZ,
    created_by UUID,
    
    -- Notes & Activity
    notes TEXT,
    last_contact_date TIMESTAMPTZ,
    last_activity TEXT,
    
    -- Status
    status VARCHAR(50) DEFAULT 'active',
    is_deleted BOOLEAN DEFAULT FALSE,
    
    -- Metadata
    custom_fields JSONB DEFAULT '{}',
    tags TEXT[],
    
    -- Timestamps
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Create indexes for performance
CREATE INDEX IF NOT EXISTS idx_crm_clients_org 
ON crm_pipeline_clients(organization_id);

CREATE INDEX IF NOT EXISTS idx_crm_clients_assigned 
ON crm_pipeline_clients(organization_id, assigned_to);

CREATE INDEX IF NOT EXISTS idx_crm_clients_stage 
ON crm_pipeline_clients(organization_id, pipeline_stage);

CREATE INDEX IF NOT EXISTS idx_crm_clients_status 
ON crm_pipeline_clients(organization_id, status);

CREATE INDEX IF NOT EXISTS idx_crm_clients_potential_deal 
ON crm_pipeline_clients(potential_deal_id);

CREATE INDEX IF NOT EXISTS idx_crm_clients_phone 
ON crm_pipeline_clients(organization_id, phone);

-- Create updated_at trigger
CREATE OR REPLACE FUNCTION update_crm_clients_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trigger_update_crm_clients_updated_at ON crm_pipeline_clients;
CREATE TRIGGER trigger_update_crm_clients_updated_at
    BEFORE UPDATE ON crm_pipeline_clients
    FOR EACH ROW
    EXECUTE FUNCTION update_crm_clients_updated_at();

-- Enable Row Level Security (RLS)
ALTER TABLE crm_pipeline_clients ENABLE ROW LEVEL SECURITY;

-- RLS Policy: Users can only see clients in their organization
CREATE POLICY "Users can view own organization CRM clients"
    ON crm_pipeline_clients
    FOR SELECT
    USING (
        organization_id IN (
            SELECT organization_id FROM organization_memberships WHERE user_id = auth.uid()
        )
    );

-- RLS Policy: Users can insert clients in their organization
CREATE POLICY "Users can insert CRM clients in own organization"
    ON crm_pipeline_clients
    FOR INSERT
    WITH CHECK (
        organization_id IN (
            SELECT organization_id FROM organization_memberships WHERE user_id = auth.uid()
        )
    );

-- RLS Policy: Users can update clients in their organization
CREATE POLICY "Users can update CRM clients in own organization"
    ON crm_pipeline_clients
    FOR UPDATE
    USING (
        organization_id IN (
            SELECT organization_id FROM organization_memberships WHERE user_id = auth.uid()
        )
    );

-- RLS Policy: Managers and admins can delete clients in their organization
CREATE POLICY "Managers can delete CRM clients in own organization"
    ON crm_pipeline_clients
    FOR DELETE
    USING (
        organization_id IN (
            SELECT om.organization_id 
            FROM organization_memberships om
            JOIN user_roles ur ON om.user_id = ur.user_id
            WHERE om.user_id = auth.uid()
            AND ur.role IN ('organization_admin', 'manager', 'master_admin')
        )
    );

-- RLS Policy: Service role has full access
CREATE POLICY "Service role has full access to CRM clients"
    ON crm_pipeline_clients
    FOR ALL
    USING (auth.jwt()->>'role' = 'service_role')
    WITH CHECK (auth.jwt()->>'role' = 'service_role');

-- Grant permissions
GRANT SELECT, INSERT, UPDATE, DELETE ON crm_pipeline_clients TO authenticated;
GRANT ALL ON crm_pipeline_clients TO service_role;

-- =====================================================
-- PART 3: Create CRM activity log table
-- =====================================================

CREATE TABLE IF NOT EXISTS public.crm_activity_log (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    client_id UUID NOT NULL REFERENCES crm_pipeline_clients(id) ON DELETE CASCADE,
    user_id UUID,
    
    activity_type VARCHAR(50) NOT NULL,
    activity_description TEXT,
    old_value TEXT,
    new_value TEXT,
    metadata JSONB DEFAULT '{}',
    
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_crm_activity_client 
ON crm_activity_log(client_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_crm_activity_org 
ON crm_activity_log(organization_id, created_at DESC);

-- Enable RLS
ALTER TABLE crm_activity_log ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view activity in own organization"
    ON crm_activity_log
    FOR SELECT
    USING (
        organization_id IN (
            SELECT organization_id FROM organization_memberships WHERE user_id = auth.uid()
        )
    );

CREATE POLICY "Users can insert activity in own organization"
    ON crm_activity_log
    FOR INSERT
    WITH CHECK (
        organization_id IN (
            SELECT organization_id FROM organization_memberships WHERE user_id = auth.uid()
        )
    );

CREATE POLICY "Service role has full access to activity log"
    ON crm_activity_log
    FOR ALL
    USING (auth.jwt()->>'role' = 'service_role')
    WITH CHECK (auth.jwt()->>'role' = 'service_role');

GRANT SELECT, INSERT ON crm_activity_log TO authenticated;
GRANT ALL ON crm_activity_log TO service_role;

-- =====================================================
-- PART 4: Create pipeline stages configuration table
-- =====================================================

CREATE TABLE IF NOT EXISTS public.crm_pipeline_stages (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    
    stage_key VARCHAR(50) NOT NULL,
    stage_name VARCHAR(100) NOT NULL,
    stage_order INTEGER NOT NULL DEFAULT 0,
    stage_color VARCHAR(20) DEFAULT '#3B82F6',
    is_win_stage BOOLEAN DEFAULT FALSE,
    is_loss_stage BOOLEAN DEFAULT FALSE,
    is_active BOOLEAN DEFAULT TRUE,
    
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW(),
    
    UNIQUE(organization_id, stage_key)
);

CREATE INDEX IF NOT EXISTS idx_pipeline_stages_org 
ON crm_pipeline_stages(organization_id, stage_order);

-- Enable RLS
ALTER TABLE crm_pipeline_stages ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view stages in own organization"
    ON crm_pipeline_stages
    FOR SELECT
    USING (
        organization_id IN (
            SELECT organization_id FROM user_organizations WHERE user_id = auth.uid()
        )
    );

CREATE POLICY "Admins can manage stages in own organization"
    ON crm_pipeline_stages
    FOR ALL
    USING (
        organization_id IN (
            SELECT uo.organization_id 
            FROM user_organizations uo
            JOIN user_roles ur ON uo.user_id = ur.user_id
            WHERE uo.user_id = auth.uid()
            AND ur.role IN ('organization_admin', 'master_admin')
        )
    );

CREATE POLICY "Service role has full access to pipeline stages"
    ON crm_pipeline_stages
    FOR ALL
    USING (auth.jwt()->>'role' = 'service_role')
    WITH CHECK (auth.jwt()->>'role' = 'service_role');

GRANT SELECT, INSERT, UPDATE, DELETE ON crm_pipeline_stages TO authenticated;
GRANT ALL ON crm_pipeline_stages TO service_role;

-- =====================================================
-- PART 5: Insert default pipeline stages for mortgage industry
-- =====================================================

-- Function to seed default pipeline stages for new organizations
CREATE OR REPLACE FUNCTION seed_default_pipeline_stages(p_organization_id UUID)
RETURNS void AS $$
BEGIN
    -- Only insert if organization doesn't have stages yet
    IF NOT EXISTS (SELECT 1 FROM crm_pipeline_stages WHERE organization_id = p_organization_id) THEN
        INSERT INTO crm_pipeline_stages (organization_id, stage_key, stage_name, stage_order, stage_color, is_win_stage, is_loss_stage) VALUES
            (p_organization_id, 'new_lead', 'New Lead', 1, '#3B82F6', FALSE, FALSE),
            (p_organization_id, 'contacted', 'Contacted', 2, '#8B5CF6', FALSE, FALSE),
            (p_organization_id, 'qualified', 'Qualified', 3, '#06B6D4', FALSE, FALSE),
            (p_organization_id, 'needs_analysis', 'Needs Analysis', 4, '#F59E0B', FALSE, FALSE),
            (p_organization_id, 'proposal_sent', 'Proposal Sent', 5, '#EC4899', FALSE, FALSE),
            (p_organization_id, 'in_processing', 'In Processing', 6, '#10B981', FALSE, FALSE),
            (p_organization_id, 'underwriting', 'Underwriting', 7, '#6366F1', FALSE, FALSE),
            (p_organization_id, 'closed_won', 'Closed Won', 8, '#22C55E', TRUE, FALSE),
            (p_organization_id, 'closed_lost', 'Closed Lost', 9, '#EF4444', FALSE, TRUE),
            (p_organization_id, 'on_hold', 'On Hold', 10, '#6B7280', FALSE, FALSE);
    END IF;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Add helpful comment
COMMENT ON TABLE crm_pipeline_clients IS 'Multi-tenant CRM for organizations to manage their sales pipeline and client relationships';
COMMENT ON TABLE crm_activity_log IS 'Activity tracking for CRM client interactions and stage changes';
COMMENT ON TABLE crm_pipeline_stages IS 'Customizable pipeline stages per organization - defaults optimized for mortgage/loan industry';

-- =====================================================
-- IMPORTANT: Run this migration manually in Supabase SQL Editor
-- =====================================================
