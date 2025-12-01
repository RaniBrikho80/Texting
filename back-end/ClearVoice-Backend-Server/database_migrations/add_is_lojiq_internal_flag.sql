-- ============================================================================
-- Add is_lojiq_internal Flag to Organizations
-- Created: 2025-12-01
-- Purpose: Mark the Lojiq internal organization for quick access in Master Admin
--          and to distinguish it from customer organizations
-- ============================================================================

-- Add is_lojiq_internal column to organizations table
-- This flag identifies the special Lojiq organization used for internal operations
ALTER TABLE organizations 
ADD COLUMN IF NOT EXISTS is_lojiq_internal BOOLEAN DEFAULT FALSE;

-- Add a comment for documentation
COMMENT ON COLUMN organizations.is_lojiq_internal IS 
  'Flag to identify the Lojiq Internal organization. Only one org should have this set to true.';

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
-- After running this migration, you can create the Lojiq Internal organization
-- through the Master Admin panel or by setting is_lojiq_internal = true on an
-- existing organization.
-- ============================================================================
