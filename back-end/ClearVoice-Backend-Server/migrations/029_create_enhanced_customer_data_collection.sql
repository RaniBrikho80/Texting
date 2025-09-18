-- Migration: Enhanced Customer Data Collection System
-- Date: 2025-01-08
-- Description: Create tables for comprehensive customer profiling and marketing attribution

-- Add enhanced fields to organizations table
ALTER TABLE organizations 
ADD COLUMN IF NOT EXISTS company_size TEXT CHECK (company_size IN ('1-10', '11-50', '51-200', '201-500', '500+')),
ADD COLUMN IF NOT EXISTS annual_revenue TEXT CHECK (annual_revenue IN ('<$1M', '$1M-$10M', '$10M-$50M', '$50M+', 'prefer_not_to_say')),
ADD COLUMN IF NOT EXISTS website_url TEXT,
ADD COLUMN IF NOT EXISTS headquarters_location TEXT,
ADD COLUMN IF NOT EXISTS target_market TEXT CHECK (target_market IN ('B2B', 'B2C', 'B2B2C')),
ADD COLUMN IF NOT EXISTS company_description TEXT;

-- Create organization customer profiles table
CREATE TABLE IF NOT EXISTS organization_customer_profiles (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    
    -- Primary Contact Information
    primary_contact_phone TEXT,
    primary_contact_title TEXT CHECK (primary_contact_title IN ('CEO', 'CTO', 'Director', 'Manager', 'Agent', 'Owner', 'Other')),
    
    -- Business Intelligence
    expected_monthly_call_volume TEXT CHECK (expected_monthly_call_volume IN ('<100', '100-500', '500-2000', '2000-10000', '10000+')),
    current_solution TEXT, -- What they're migrating from
    pain_points JSONB DEFAULT '[]'::jsonb, -- Array of pain points they're solving
    success_metrics JSONB DEFAULT '[]'::jsonb, -- How they measure success
    primary_use_cases JSONB DEFAULT '[]'::jsonb, -- ['sales', 'support', 'marketing', 'collections']
    
    -- Technical Requirements
    integration_needs JSONB DEFAULT '[]'::jsonb, -- CRM, helpdesk, etc.
    expected_team_size INTEGER DEFAULT 1,
    technical_contact_email TEXT,
    has_existing_phone_system BOOLEAN DEFAULT false,
    
    -- Metadata
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    
    -- Constraints
    UNIQUE(organization_id)
);

-- Create organization marketing profiles table
CREATE TABLE IF NOT EXISTS organization_marketing_profiles (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    
    -- Attribution Data
    referral_source TEXT CHECK (referral_source IN ('google', 'referral', 'social', 'partner', 'direct', 'advertising', 'content', 'other')),
    marketing_consent BOOLEAN DEFAULT false,
    sales_follow_up_consent BOOLEAN DEFAULT false,
    
    -- Campaign Attribution
    acquisition_campaign TEXT,
    utm_source TEXT,
    utm_medium TEXT,
    utm_campaign TEXT,
    utm_content TEXT,
    utm_term TEXT,
    
    -- Referral Details
    referral_partner TEXT,
    referral_code TEXT,
    
    -- Metadata
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    
    -- Constraints
    UNIQUE(organization_id)
);

-- Add RLS policies for organization_customer_profiles
ALTER TABLE organization_customer_profiles ENABLE ROW LEVEL SECURITY;

-- Policy: Users can only access profiles for organizations they belong to
CREATE POLICY organization_customer_profiles_user_access ON organization_customer_profiles
    FOR ALL TO authenticated
    USING (
        organization_id IN (
            SELECT ur.organization_id 
            FROM user_roles ur 
            WHERE ur.user_id = auth.uid() 
            AND ur.is_active = true
        )
    );

-- Policy: Service role has full access
CREATE POLICY organization_customer_profiles_service_role ON organization_customer_profiles
    FOR ALL TO service_role
    USING (true);

-- Add RLS policies for organization_marketing_profiles
ALTER TABLE organization_marketing_profiles ENABLE ROW LEVEL SECURITY;

-- Policy: Users can only access marketing profiles for organizations they belong to
CREATE POLICY organization_marketing_profiles_user_access ON organization_marketing_profiles
    FOR ALL TO authenticated
    USING (
        organization_id IN (
            SELECT ur.organization_id 
            FROM user_roles ur 
            WHERE ur.user_id = auth.uid() 
            AND ur.is_active = true
        )
    );

-- Policy: Service role has full access
CREATE POLICY organization_marketing_profiles_service_role ON organization_marketing_profiles
    FOR ALL TO service_role
    USING (true);

-- Create indexes for better performance
CREATE INDEX IF NOT EXISTS idx_organization_customer_profiles_org_id ON organization_customer_profiles(organization_id);
CREATE INDEX IF NOT EXISTS idx_organization_marketing_profiles_org_id ON organization_marketing_profiles(organization_id);
CREATE INDEX IF NOT EXISTS idx_organizations_company_size ON organizations(company_size);
CREATE INDEX IF NOT EXISTS idx_organizations_annual_revenue ON organizations(annual_revenue);
CREATE INDEX IF NOT EXISTS idx_organizations_target_market ON organizations(target_market);
CREATE INDEX IF NOT EXISTS idx_marketing_profiles_referral_source ON organization_marketing_profiles(referral_source);

-- Create updated_at trigger for organization_customer_profiles
CREATE OR REPLACE FUNCTION update_organization_customer_profiles_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER organization_customer_profiles_updated_at
    BEFORE UPDATE ON organization_customer_profiles
    FOR EACH ROW EXECUTE FUNCTION update_organization_customer_profiles_updated_at();

-- Add comments for documentation
COMMENT ON TABLE organization_customer_profiles IS 'Comprehensive customer profiling data for organizations';
COMMENT ON TABLE organization_marketing_profiles IS 'Marketing attribution and consent data for organizations';
COMMENT ON COLUMN organizations.company_size IS 'Size of the company by employee count';
COMMENT ON COLUMN organizations.annual_revenue IS 'Annual revenue range of the company';
COMMENT ON COLUMN organizations.target_market IS 'Primary target market (B2B, B2C, B2B2C)';
COMMENT ON COLUMN organization_customer_profiles.pain_points IS 'JSON array of pain points the customer is solving';
COMMENT ON COLUMN organization_customer_profiles.success_metrics IS 'JSON array of how the customer measures success';
COMMENT ON COLUMN organization_customer_profiles.primary_use_cases IS 'JSON array of primary use cases (sales, support, marketing, etc.)';
COMMENT ON COLUMN organization_customer_profiles.integration_needs IS 'JSON array of required integrations (CRM, helpdesk, etc.)';