-- Migration: Add unique constraint to prevent duplicate CRM clients from same potential deal
-- Date: 2025-12-02
-- Description: Prevents race conditions where the same potential deal could be saved to CRM multiple times

-- Add unique constraint on (organization_id, potential_deal_id) to prevent duplicates
-- Note: potential_deal_id can be NULL for manually created clients, which is allowed

CREATE UNIQUE INDEX IF NOT EXISTS crm_pipeline_clients_org_potential_deal_unique 
ON crm_pipeline_clients (organization_id, potential_deal_id) 
WHERE potential_deal_id IS NOT NULL;

-- This partial unique index ensures:
-- 1. Only one CRM client can exist per potential_deal_id within an organization
-- 2. Multiple manually created clients (potential_deal_id = NULL) are allowed
-- 3. Race conditions during concurrent saves will result in one failing with constraint violation
