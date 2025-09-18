-- Migration to add unique constraint and clean up duplicates in softphone_extensions table
-- Date: 2025-01-14
-- Description: Prevents duplicate softphone extensions for same user in same organization

BEGIN;

-- First, let's identify and clean up any existing duplicates
-- Keep the most recent record for each user_email + organization_id combination
WITH ranked_extensions AS (
    SELECT 
        id,
        user_email,
        organization_id,
        ROW_NUMBER() OVER (
            PARTITION BY user_email, organization_id 
            ORDER BY created_at DESC, id DESC
        ) as rn
    FROM softphone_extensions
    WHERE organization_id IS NOT NULL  -- Only clean up records with organization_id
),
duplicates_to_delete AS (
    SELECT id 
    FROM ranked_extensions 
    WHERE rn > 1
)
DELETE FROM softphone_extensions 
WHERE id IN (SELECT id FROM duplicates_to_delete);

-- Add unique constraint on user_email + organization_id combination
ALTER TABLE softphone_extensions 
ADD CONSTRAINT softphone_extensions_user_org_unique 
UNIQUE (user_email, organization_id);

-- Add index for better query performance
CREATE INDEX IF NOT EXISTS idx_softphone_extensions_user_email_org_id 
ON softphone_extensions (user_email, organization_id);

-- Log the completion (if migration_log table exists)
-- INSERT INTO migration_log (migration_name, applied_at, description) 
-- VALUES (
--     '024_add_softphone_extensions_unique_constraint.sql',
--     NOW(),
--     'Added unique constraint on (user_email, organization_id) and cleaned up duplicates'
-- );

COMMIT;