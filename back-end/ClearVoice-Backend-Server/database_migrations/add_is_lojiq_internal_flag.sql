-- ============================================================================
-- Add Lojiq Internal Organization Flags
-- Created: 2025-12-01
-- Purpose: Add flags to identify the Lojiq internal organization and bypass billing
-- ============================================================================

-- Add is_lojiq_internal column to organizations table
-- This flag identifies the special Lojiq organization used for internal operations
ALTER TABLE organizations 
ADD COLUMN IF NOT EXISTS is_lojiq_internal BOOLEAN DEFAULT FALSE;

-- Add bypass_payment column for billing bypass
-- When true, billing is tracked for analytics but no charges are deducted
ALTER TABLE organizations 
ADD COLUMN IF NOT EXISTS bypass_payment BOOLEAN DEFAULT FALSE;

-- Add comments for documentation
COMMENT ON COLUMN organizations.is_lojiq_internal IS 
  'Flag to identify the Lojiq Internal organization. Only one org should have this set to true.';

COMMENT ON COLUMN organizations.bypass_payment IS 
  'When true, usage is recorded for analytics but no balance deduction occurs. Used for internal operations.';

-- Create a partial unique index to ensure only one org can be the lojiq internal org
CREATE UNIQUE INDEX IF NOT EXISTS idx_unique_lojiq_internal 
ON organizations (is_lojiq_internal) 
WHERE is_lojiq_internal = TRUE;

-- ============================================================================
-- Migration Complete
-- ============================================================================
-- To apply this migration:
-- 1. Copy this entire SQL file
-- 2. Open your Supabase SQL Editor
-- 3. Paste and execute the SQL
-- 
-- After running this migration:
-- 1. Create a new organization through the Master Admin panel (normal flow)
-- 2. Use the "Set as Lojiq Internal" option in the organization's menu
-- 3. This will set both is_lojiq_internal=true and bypass_payment=true
-- ============================================================================
