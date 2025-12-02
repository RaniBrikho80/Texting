-- Migration: Add unique constraint to prevent duplicate CRM clients from same potential deal
-- Date: 2025-12-02
-- Description: Prevents race conditions where the same potential deal could be saved to CRM multiple times

-- STEP 1: Find and review duplicates (run this first to see what will be deleted)
-- SELECT potential_deal_id, organization_id, array_agg(id ORDER BY created_at) as client_ids, count(*) as duplicate_count
-- FROM crm_pipeline_clients
-- WHERE potential_deal_id IS NOT NULL
-- GROUP BY potential_deal_id, organization_id
-- HAVING count(*) > 1;

-- STEP 2: Delete duplicate CRM clients, keeping only the FIRST one created (oldest)
-- This CTE identifies duplicates and deletes all but the first-created record for each potential_deal_id
WITH duplicates AS (
    SELECT id, 
           ROW_NUMBER() OVER (
               PARTITION BY organization_id, potential_deal_id 
               ORDER BY created_at ASC
           ) as rn
    FROM crm_pipeline_clients
    WHERE potential_deal_id IS NOT NULL
)
DELETE FROM crm_pipeline_clients
WHERE id IN (
    SELECT id FROM duplicates WHERE rn > 1
);

-- STEP 3: Add unique constraint on (organization_id, potential_deal_id) to prevent future duplicates
-- Note: potential_deal_id can be NULL for manually created clients, which is allowed
CREATE UNIQUE INDEX IF NOT EXISTS crm_pipeline_clients_org_potential_deal_unique 
ON crm_pipeline_clients (organization_id, potential_deal_id) 
WHERE potential_deal_id IS NOT NULL;

-- This partial unique index ensures:
-- 1. Only one CRM client can exist per potential_deal_id within an organization
-- 2. Multiple manually created clients (potential_deal_id = NULL) are allowed
-- 3. Race conditions during concurrent saves will result in one failing with constraint violation
