-- ================================================================
-- POTENTIAL DEALS ENHANCEMENT - DATABASE SCHEMA UPDATES
-- Run these SQL statements in your Supabase SQL Editor
-- ================================================================

-- 1. CREATE campaign_deal_prompts TABLE
-- This table caches Meta-AI generated campaign-specific deal detection prompts
CREATE TABLE IF NOT EXISTS campaign_deal_prompts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  agent_id TEXT NOT NULL UNIQUE, -- Links to organization_prompts or campaign agent
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  deal_detection_prompt TEXT NOT NULL, -- The full AI prompt for deal detection
  confidence_threshold INTEGER NOT NULL DEFAULT 50, -- Minimum confidence to mark as deal
  key_indicators TEXT[] DEFAULT '{}', -- Array of phrases that indicate strong leads
  disqualifiers TEXT[] DEFAULT '{}', -- Array of phrases that disqualify deals
  campaign_type TEXT, -- appointment_setting, direct_sale, lead_qualification, etc.
  extraction_fields TEXT[] DEFAULT '{}', -- Custom fields to extract from transcripts
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Index for fast lookups
CREATE INDEX IF NOT EXISTS idx_campaign_deal_prompts_agent 
ON campaign_deal_prompts(agent_id);

CREATE INDEX IF NOT EXISTS idx_campaign_deal_prompts_org 
ON campaign_deal_prompts(organization_id);

-- 2. UPDATE potential_deals TABLE - Add new columns
ALTER TABLE potential_deals 
  -- Deal claiming/ownership fields
  ADD COLUMN IF NOT EXISTS claimed_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS claimed_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS claim_expires_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS claim_timeout_minutes INTEGER DEFAULT 15,
  
  -- Enhanced deal information fields
  ADD COLUMN IF NOT EXISTS deal_value TEXT CHECK (deal_value IN ('high', 'medium', 'low')),
  ADD COLUMN IF NOT EXISTS urgency TEXT CHECK (urgency IN ('immediate', 'short_term', 'long_term', 'none')),
  ADD COLUMN IF NOT EXISTS pain_points TEXT[], -- Array of customer needs/pain points
  ADD COLUMN IF NOT EXISTS next_steps TEXT[], -- Recommended follow-up actions
  ADD COLUMN IF NOT EXISTS custom_fields JSONB DEFAULT '{}', -- Campaign-specific extracted data
  
  -- Deal management fields
  ADD COLUMN IF NOT EXISTS notes TEXT,
  ADD COLUMN IF NOT EXISTS deal_stage TEXT DEFAULT 'new' CHECK (deal_stage IN ('new', 'contacted', 'qualified', 'negotiation', 'closed_won', 'closed_lost', 'discarded')),
  ADD COLUMN IF NOT EXISTS assigned_to UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS last_contacted_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS discarded BOOLEAN DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS discarded_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS discarded_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS discard_reason TEXT,
  
  -- Campaign reference
  ADD COLUMN IF NOT EXISTS campaign_id UUID REFERENCES campaigns(id) ON DELETE CASCADE,
  ADD COLUMN IF NOT EXISTS campaign_name TEXT,
  
  -- Metadata
  ADD COLUMN IF NOT EXISTS meta_ai_used BOOLEAN DEFAULT FALSE, -- Was Meta-AI custom prompt used?
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT NOW();

-- 3. CREATE INDEXES for performance
CREATE INDEX IF NOT EXISTS idx_potential_deals_claimed_by 
ON potential_deals(claimed_by) WHERE claimed_by IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_potential_deals_claim_expires 
ON potential_deals(claim_expires_at) WHERE claim_expires_at IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_potential_deals_deal_stage 
ON potential_deals(deal_stage);

CREATE INDEX IF NOT EXISTS idx_potential_deals_organization 
ON potential_deals(organization_id);

CREATE INDEX IF NOT EXISTS idx_potential_deals_campaign 
ON potential_deals(campaign_id) WHERE campaign_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_potential_deals_assigned 
ON potential_deals(assigned_to) WHERE assigned_to IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_potential_deals_discarded 
ON potential_deals(discarded) WHERE discarded = FALSE;

-- Composite index for "available deals" queries
CREATE INDEX IF NOT EXISTS idx_potential_deals_available 
ON potential_deals(organization_id, discarded, claimed_by, claim_expires_at) 
WHERE discarded = FALSE;

-- 4. CREATE FUNCTION to auto-release expired claims
CREATE OR REPLACE FUNCTION release_expired_deal_claims()
RETURNS void AS $$
BEGIN
  UPDATE potential_deals
  SET 
    claimed_by = NULL,
    claimed_at = NULL,
    claim_expires_at = NULL
  WHERE 
    claim_expires_at IS NOT NULL 
    AND claim_expires_at < NOW()
    AND discarded = FALSE;
END;
$$ LANGUAGE plpgsql;

-- 5. CREATE TRIGGER to update updated_at timestamp
CREATE OR REPLACE FUNCTION update_potential_deals_timestamp()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS potential_deals_updated_at ON potential_deals;
CREATE TRIGGER potential_deals_updated_at
  BEFORE UPDATE ON potential_deals
  FOR EACH ROW
  EXECUTE FUNCTION update_potential_deals_timestamp();

-- 6. GRANT PERMISSIONS (adjust based on your RLS policies)
-- These are examples - modify based on your security requirements
-- ALTER TABLE potential_deals ENABLE ROW LEVEL SECURITY;
-- ALTER TABLE campaign_deal_prompts ENABLE ROW LEVEL SECURITY;

-- Example RLS policy for potential_deals (organization-scoped access)
-- DROP POLICY IF EXISTS "Users can view deals from their organization" ON potential_deals;
-- CREATE POLICY "Users can view deals from their organization"
--   ON potential_deals FOR SELECT
--   USING (organization_id IN (
--     SELECT organization_id FROM user_organizations WHERE user_id = auth.uid()
--   ));

-- DROP POLICY IF EXISTS "Users can claim deals from their organization" ON potential_deals;
-- CREATE POLICY "Users can claim deals from their organization"
--   ON potential_deals FOR UPDATE
--   USING (organization_id IN (
--     SELECT organization_id FROM user_organizations WHERE user_id = auth.uid()
--   ));

-- ================================================================
-- MIGRATION COMPLETE
-- Next steps:
-- 1. Run this SQL in Supabase SQL Editor
-- 2. Verify tables and columns were created successfully
-- 3. Test the new potential deals features in your application
-- ================================================================
