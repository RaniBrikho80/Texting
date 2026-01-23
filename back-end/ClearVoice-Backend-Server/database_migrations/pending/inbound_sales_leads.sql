-- Inbound Sales Leads Table
-- For capturing leads from public-facing AI support agent calls
-- Execute in Supabase SQL Editor

-- Create the inbound_sales_leads table
CREATE TABLE IF NOT EXISTS inbound_sales_leads (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    
    -- Organization context (for lojiq - Internal)
    organization_id UUID REFERENCES organizations(id) ON DELETE CASCADE,
    
    -- Call context
    call_sid VARCHAR(255),
    ultravox_call_id VARCHAR(255),
    receptionist_config_id UUID REFERENCES receptionist_configs(id) ON DELETE SET NULL,
    
    -- Lead contact information
    caller_name VARCHAR(255),
    caller_phone VARCHAR(50),
    caller_email VARCHAR(255),
    company_name VARCHAR(255),
    
    -- Business qualification
    business_type VARCHAR(100), -- e.g., 'mortgage', 'real_estate', 'insurance', 'cannabis', 'legal', 'healthcare', 'other'
    estimated_monthly_call_volume INTEGER, -- approximate call volume per month
    current_solution VARCHAR(255), -- what they're currently using
    pain_points TEXT, -- what problems they're trying to solve
    
    -- Interest tracking
    interest_level VARCHAR(50) DEFAULT 'unknown', -- 'hot', 'warm', 'cold', 'unknown'
    product_interest VARCHAR(100) DEFAULT 'ai_receptionist', -- 'ai_receptionist', 'outbound_campaigns', 'sms_texting', 'full_platform'
    free_trial_interested BOOLEAN DEFAULT false,
    
    -- Lead source tracking
    lead_source VARCHAR(100) DEFAULT 'inbound_call', -- 'inbound_call', 'website', 'referral', 'ad_campaign'
    referral_source VARCHAR(255), -- if referred, by whom
    marketing_campaign VARCHAR(255), -- tracking campaign attribution
    
    -- Conversation summary
    conversation_summary TEXT,
    caller_questions TEXT, -- questions the caller asked
    objections TEXT, -- any objections or concerns raised
    next_steps TEXT, -- agreed upon next steps
    
    -- Follow-up tracking
    follow_up_required BOOLEAN DEFAULT false,
    follow_up_date TIMESTAMP WITH TIME ZONE,
    follow_up_notes TEXT,
    sms_follow_up_sent BOOLEAN DEFAULT false,
    sms_follow_up_sent_at TIMESTAMP WITH TIME ZONE,
    
    -- Lead status
    status VARCHAR(50) DEFAULT 'new', -- 'new', 'contacted', 'qualified', 'demo_scheduled', 'trial_started', 'converted', 'lost'
    converted_to_org_id UUID REFERENCES organizations(id) ON DELETE SET NULL, -- if they become a customer
    
    -- Assignment tracking
    assigned_to_user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    assigned_at TIMESTAMP WITH TIME ZONE,
    
    -- Metadata
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    
    -- Indexes for common queries
    CONSTRAINT valid_interest_level CHECK (interest_level IN ('hot', 'warm', 'cold', 'unknown')),
    CONSTRAINT valid_status CHECK (status IN ('new', 'contacted', 'qualified', 'demo_scheduled', 'trial_started', 'converted', 'lost'))
);

-- Create indexes for common query patterns
CREATE INDEX IF NOT EXISTS idx_inbound_sales_leads_org ON inbound_sales_leads(organization_id);
CREATE INDEX IF NOT EXISTS idx_inbound_sales_leads_status ON inbound_sales_leads(status);
CREATE INDEX IF NOT EXISTS idx_inbound_sales_leads_interest ON inbound_sales_leads(interest_level);
CREATE INDEX IF NOT EXISTS idx_inbound_sales_leads_created ON inbound_sales_leads(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_inbound_sales_leads_phone ON inbound_sales_leads(caller_phone);
CREATE INDEX IF NOT EXISTS idx_inbound_sales_leads_call_sid ON inbound_sales_leads(call_sid);
CREATE INDEX IF NOT EXISTS idx_inbound_sales_leads_ultravox ON inbound_sales_leads(ultravox_call_id);
CREATE INDEX IF NOT EXISTS idx_inbound_sales_leads_assigned ON inbound_sales_leads(assigned_to_user_id);

-- Enable Row Level Security
ALTER TABLE inbound_sales_leads ENABLE ROW LEVEL SECURITY;

-- RLS Policies: Only internal staff (from lojiq - Internal org) can access leads
CREATE POLICY "inbound_sales_leads_select_policy" ON inbound_sales_leads
    FOR SELECT
    USING (
        EXISTS (
            SELECT 1 FROM organization_users ou
            JOIN organizations o ON ou.organization_id = o.id
            WHERE ou.user_id = auth.uid()
            AND o.is_lojiq_internal = true
        )
    );

CREATE POLICY "inbound_sales_leads_insert_policy" ON inbound_sales_leads
    FOR INSERT
    WITH CHECK (
        -- Allow service role inserts (from tool webhooks)
        auth.role() = 'service_role'
        OR
        -- Allow internal staff inserts
        EXISTS (
            SELECT 1 FROM organization_users ou
            JOIN organizations o ON ou.organization_id = o.id
            WHERE ou.user_id = auth.uid()
            AND o.is_lojiq_internal = true
        )
    );

CREATE POLICY "inbound_sales_leads_update_policy" ON inbound_sales_leads
    FOR UPDATE
    USING (
        EXISTS (
            SELECT 1 FROM organization_users ou
            JOIN organizations o ON ou.organization_id = o.id
            WHERE ou.user_id = auth.uid()
            AND o.is_lojiq_internal = true
        )
    );

-- Trigger to auto-update updated_at
CREATE OR REPLACE FUNCTION update_inbound_sales_leads_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trigger_update_inbound_sales_leads_updated_at ON inbound_sales_leads;
CREATE TRIGGER trigger_update_inbound_sales_leads_updated_at
    BEFORE UPDATE ON inbound_sales_leads
    FOR EACH ROW
    EXECUTE FUNCTION update_inbound_sales_leads_updated_at();

-- Comment for documentation
COMMENT ON TABLE inbound_sales_leads IS 'Captures leads from public-facing AI support agent inbound calls, tracking qualification and conversion to customers';
