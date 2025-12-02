-- =====================================================
-- Add archived_by column to potential_deals
-- Created: 2025-02-02
-- Purpose: Track who archived a deal for audit purposes
-- =====================================================
-- Run this manually in the Supabase SQL Editor

-- Add archived_by column to potential_deals
ALTER TABLE potential_deals 
ADD COLUMN IF NOT EXISTS archived_by UUID;

-- Add comment for documentation
COMMENT ON COLUMN potential_deals.archived_by IS 'User ID who archived this deal';

-- Add index for archived_by lookups
CREATE INDEX IF NOT EXISTS idx_potential_deals_archived_by 
ON potential_deals(archived_by);
