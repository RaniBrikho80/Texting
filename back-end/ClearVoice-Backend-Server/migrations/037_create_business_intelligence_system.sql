-- Migration: Create Business Intelligence System
-- Description: Add business intelligence capabilities with organization-scoped business hours and data

-- Add business intelligence columns to organizations table
ALTER TABLE organizations
ADD COLUMN IF NOT EXISTS business_intelligence JSONB;

ALTER TABLE organizations
ADD COLUMN IF NOT EXISTS business_hours JSONB;

ALTER TABLE organizations
ADD COLUMN IF NOT EXISTS last_intelligence_update TIMESTAMP;

ALTER TABLE organizations
ADD COLUMN IF NOT EXISTS intelligence_confidence_score FLOAT DEFAULT 0.0;

-- Create comprehensive business intelligence table
CREATE TABLE IF NOT EXISTS organization_business_intelligence (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID REFERENCES organizations(id) ON DELETE CASCADE,
    website_url TEXT NOT NULL,
    
    -- Raw Perplexity data
    raw_intelligence_data JSONB,
    perplexity_citations JSONB,
    
    -- Structured business data
    business_hours JSONB,
    services_summary TEXT,
    business_description TEXT,
    contact_info JSONB,
    common_questions JSONB,
    key_customer_info TEXT,
    
    -- Metadata
    extraction_method TEXT DEFAULT 'perplexity_sonar_reasoning',
    confidence_score FLOAT DEFAULT 0.0,
    data_quality_score FLOAT DEFAULT 0.0,
    
    -- Timestamps
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW(),
    last_verified TIMESTAMP,
    
    -- Constraints
    UNIQUE(organization_id),
    CHECK (confidence_score >= 0.0 AND confidence_score <= 1.0),
    CHECK (data_quality_score >= 0.0 AND data_quality_score <= 1.0)
);

-- Create index for efficient lookups
CREATE INDEX IF NOT EXISTS idx_org_business_intelligence_org_id 
ON organization_business_intelligence(organization_id);

-- Create index for intelligence update tracking
CREATE INDEX IF NOT EXISTS idx_org_intelligence_update 
ON organizations(last_intelligence_update) WHERE last_intelligence_update IS NOT NULL;

-- Add comment explaining the business intelligence system
COMMENT ON TABLE organization_business_intelligence IS 
'Stores business intelligence data extracted from organization websites using Perplexity Sonar Reasoning to enhance AI voice agents with accurate business information';

COMMENT ON COLUMN organizations.business_hours IS 
'Organization-scoped business hours extracted automatically from web sources for AI agent scheduling and routing';

COMMENT ON COLUMN organizations.business_intelligence IS 
'Structured business intelligence data including services, FAQs, and customer information for AI agent enhancement';