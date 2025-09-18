-- Migration: 053_remove_redundant_approval_status_field.sql
-- Description: Remove redundant approval_status field and standardize on status field only
-- Date: 2025-09-13
-- Author: System Migration
--
-- This migration removes the redundant approval_status column and refactors
-- the entire system to use only the 'status' field for organization approval workflow.

BEGIN;

-- 1. Update status field default to pending_approval for new organizations
-- ========================================
ALTER TABLE organizations 
ALTER COLUMN status SET DEFAULT 'pending_approval';

-- 2. Migrate data from approval_status to status where needed
-- ========================================
-- Update organizations where approval_status contains the actual approval state
UPDATE organizations 
SET status = 
    CASE 
        WHEN approval_status = 'pending_approval' THEN 'pending_approval'
        WHEN approval_status = 'rejected' THEN 'rejected'
        WHEN approval_status = 'approved' THEN 'active'
        ELSE status
    END;

-- 3. Remove the redundant approval_status column and related approval fields
-- ========================================
ALTER TABLE organizations DROP COLUMN IF EXISTS approval_status;

-- 4. Update status field constraint to include all approval states
-- ========================================
ALTER TABLE organizations 
DROP CONSTRAINT IF EXISTS organizations_status_check;

ALTER TABLE organizations 
ADD CONSTRAINT organizations_status_check 
CHECK (status IN ('pending_approval', 'active', 'rejected', 'inactive', 'suspended'));

-- 5. Update column comment
-- ========================================
COMMENT ON COLUMN organizations.status IS 'Organization status: pending_approval (default for new orgs), active (approved), rejected, inactive, suspended';

-- 6. Verification
-- ========================================
DO $$
DECLARE
    pending_count INTEGER;
    active_count INTEGER;
    rejected_count INTEGER;
    total_count INTEGER;
BEGIN
    SELECT COUNT(*) INTO pending_count FROM organizations WHERE status = 'pending_approval';
    SELECT COUNT(*) INTO active_count FROM organizations WHERE status = 'active';
    SELECT COUNT(*) INTO rejected_count FROM organizations WHERE status = 'rejected';
    SELECT COUNT(*) INTO total_count FROM organizations;
    
    RAISE NOTICE 'Organization status consolidation completed:';
    RAISE NOTICE '- Total organizations: %', total_count;
    RAISE NOTICE '- Pending approval: %', pending_count;
    RAISE NOTICE '- Active (approved): %', active_count;
    RAISE NOTICE '- Rejected: %', rejected_count;
    RAISE NOTICE '- Default for new organizations: pending_approval';
    RAISE NOTICE 'Redundant approval_status field removed successfully';
END $$;

COMMIT;