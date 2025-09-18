-- Migration to add indexes for improved campaign query performance
-- This addresses the timeout issues when getting campaign progress

-- Add composite index for calls table to optimize campaign queries
CREATE INDEX IF NOT EXISTS idx_calls_org_campaign ON calls(organization_id, campaign_id);

-- Add index for calls by organization (if not already exists)
CREATE INDEX IF NOT EXISTS idx_calls_organization_id ON calls(organization_id);

-- Add composite index for leads table to optimize campaign queries
CREATE INDEX IF NOT EXISTS idx_leads_org_campaign ON leads(organization_id, campaign_id);

-- Add index for campaign_id on calls (if not already exists)
CREATE INDEX IF NOT EXISTS idx_calls_campaign_id ON calls(campaign_id);

-- Add index for lead_id on calls (if not already exists) for join operations
CREATE INDEX IF NOT EXISTS idx_calls_lead_id ON calls(lead_id);

-- Add index for status on calls to optimize status filtering
CREATE INDEX IF NOT EXISTS idx_calls_status ON calls(status);

-- Add partial index for non-null durations to optimize duration calculations
CREATE INDEX IF NOT EXISTS idx_calls_duration_not_null ON calls(duration) WHERE duration IS NOT NULL;