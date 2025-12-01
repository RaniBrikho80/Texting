-- ============================================================================
-- Create Lojiq Internal Organization
-- Created: 2025-12-01
-- Purpose: Create the Lojiq AI internal organization for support and lead gen
-- 
-- This organization uses existing platform features to:
-- 1. Handle customer support calls via receptionist (inbound agent)
-- 2. Run outbound sales/lead generation campaigns
-- 3. Dogfood the platform to understand client experience
-- ============================================================================

-- IMPORTANT: Run add_is_lojiq_internal_flag.sql FIRST if not already done

-- Create the Lojiq Internal organization
INSERT INTO organizations (
  id,
  name,
  industry,
  description,
  organization_type,
  status,
  bypass_payment,
  is_lojiq_internal,
  created_at,
  updated_at
) VALUES (
  gen_random_uuid(),
  'Lojiq AI',
  'Technology',
  'Lojiq AI internal operations - customer support and lead generation',
  'general',
  'active',
  TRUE,  -- Bypass payment checks for internal use
  TRUE,  -- Mark as the Lojiq internal org
  NOW(),
  NOW()
)
ON CONFLICT DO NOTHING;

-- Verify the organization was created
SELECT id, name, status, bypass_payment, is_lojiq_internal 
FROM organizations 
WHERE is_lojiq_internal = TRUE;

-- ============================================================================
-- Next Steps After Running This Migration:
-- ============================================================================
-- 1. Note the organization ID from the SELECT query above
-- 2. Assign master_admin users to this organization if needed
-- 3. Set up the support inbound receptionist in the Receptionist Manager
-- 4. Configure campaigns for lead generation/sales
-- 5. Provision phone numbers (DIDs) for the organization
-- ============================================================================
