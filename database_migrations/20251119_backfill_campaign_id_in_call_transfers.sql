-- Migration: Backfill campaign_id in existing call_transfers records
-- Purpose: Populate campaign_id for historical transfers by joining with calls table
-- Date: 2025-11-19
-- Dependencies: Must run AFTER 20251119_add_campaign_id_to_call_transfers.sql

-- Backfill campaign_id by joining with calls table on call_sid
UPDATE call_transfers ct
SET campaign_id = c.campaign_id
FROM calls c
WHERE ct.call_sid = c.call_sid
  AND ct.organization_id = c.organization_id
  AND ct.campaign_id IS NULL  -- Only update records that don't have campaign_id set
  AND c.campaign_id IS NOT NULL;  -- Only where calls has a valid campaign_id

-- Verification query (uncomment to check results after running)
-- SELECT 
--   ct.id,
--   ct.call_sid,
--   ct.campaign_id,
--   c.campaign_id as calls_campaign_id,
--   ct.transfer_timestamp
-- FROM call_transfers ct
-- LEFT JOIN calls c ON ct.call_sid = c.call_sid AND ct.organization_id = c.organization_id
-- ORDER BY ct.transfer_timestamp DESC
-- LIMIT 20;
