-- Campaign-Level Dial Rate Migration
-- Run this migration in Supabase SQL Editor
-- This adds per-campaign dial rate control with org CPS budget enforcement

-- ============================================
-- Step 1: Add dial_rate column to campaigns table
-- ============================================

-- dial_rate: The calls-per-second rate for this specific campaign (default 1)
-- This allows running a campaign slower than the org's max CPS limit
-- The combined dial_rate of all active campaigns cannot exceed the org's twilio_cps_limit

ALTER TABLE campaigns 
ADD COLUMN IF NOT EXISTS dial_rate NUMERIC(4,2) DEFAULT 1.0;

COMMENT ON COLUMN campaigns.dial_rate IS 'The calls-per-second rate for this campaign. Combined dial_rate of all active campaigns cannot exceed the organization''s twilio_cps_limit.';

-- Add constraint to ensure dial_rate is positive and reasonable
ALTER TABLE campaigns 
ADD CONSTRAINT campaigns_dial_rate_range CHECK (dial_rate >= 0.01 AND dial_rate <= 100);

-- ============================================
-- Step 2: Create index for active campaign queries
-- ============================================

CREATE INDEX IF NOT EXISTS idx_campaigns_org_status_dial_rate 
ON campaigns(organization_id, status) 
WHERE status IN ('active', 'running');

-- ============================================
-- Step 3: Create function to calculate used CPS for an organization
-- ============================================

CREATE OR REPLACE FUNCTION get_org_used_cps(org_id UUID, exclude_campaign_id UUID DEFAULT NULL)
RETURNS NUMERIC AS $$
DECLARE
    total_cps NUMERIC;
BEGIN
    SELECT COALESCE(SUM(dial_rate), 0) INTO total_cps
    FROM campaigns
    WHERE organization_id = org_id
      AND status IN ('active', 'running')
      AND (exclude_campaign_id IS NULL OR id != exclude_campaign_id);
    
    RETURN total_cps;
END;
$$ LANGUAGE plpgsql;

COMMENT ON FUNCTION get_org_used_cps IS 'Returns the total CPS currently used by active campaigns for an organization. Optionally excludes a specific campaign (useful when updating).';

-- ============================================
-- Step 4: Create function to get available CPS for an organization
-- ============================================

CREATE OR REPLACE FUNCTION get_org_available_cps(org_id UUID, exclude_campaign_id UUID DEFAULT NULL)
RETURNS NUMERIC AS $$
DECLARE
    cps_limit NUMERIC;
    used_cps NUMERIC;
BEGIN
    SELECT COALESCE(twilio_cps_limit, 1) INTO cps_limit
    FROM organizations
    WHERE id = org_id;
    
    used_cps := get_org_used_cps(org_id, exclude_campaign_id);
    
    RETURN GREATEST(cps_limit - used_cps, 0);
END;
$$ LANGUAGE plpgsql;

COMMENT ON FUNCTION get_org_available_cps IS 'Returns the available CPS budget for an organization (total limit minus used by active campaigns).';

-- ============================================
-- Step 5: Update existing campaigns to have default dial_rate
-- ============================================

UPDATE campaigns 
SET dial_rate = 1.0 
WHERE dial_rate IS NULL;
