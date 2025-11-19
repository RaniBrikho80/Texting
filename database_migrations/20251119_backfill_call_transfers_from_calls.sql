-- Migration: Backfill call_transfers table with campaign_id from calls table
-- Purpose: UPDATE existing call_transfers records to populate campaign_id from calls table
-- Date: 2025-11-19
-- Dependencies: Must run AFTER 20251119_add_campaign_id_to_call_transfers.sql

-- Update existing call_transfers records with campaign_id from calls table
-- This fixes the existing records that don't have campaign_id populated
UPDATE call_transfers ct
SET campaign_id = c.campaign_id
FROM calls c
WHERE ct.call_sid = c.call_sid
  AND ct.organization_id = c.organization_id
  AND ct.campaign_id IS NULL  -- Only update records missing campaign_id
  AND c.campaign_id IS NOT NULL;  -- Only where calls has a valid campaign_id

-- Verification query (run this after the migration to check results)
-- SELECT 
--   'Total call_transfers records' as metric,
--   COUNT(*) as count
-- FROM call_transfers
-- UNION ALL
-- SELECT 
--   'call_transfers with campaign_id' as metric,
--   COUNT(*) as count
-- FROM call_transfers
-- WHERE campaign_id IS NOT NULL
-- UNION ALL
-- SELECT 
--   'call_transfers missing campaign_id' as metric,
--   COUNT(*) as count
-- FROM call_transfers
-- WHERE campaign_id IS NULL;
