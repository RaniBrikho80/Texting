-- Migration: Backfill call_transfers table with historical transfers from calls table
-- Purpose: 
--   1. INSERT new call_transfers records for calls with transfer_status set (if they don't exist)
--   2. UPDATE existing call_transfers records to populate campaign_id from calls table
-- Date: 2025-11-19
-- Dependencies: Must run AFTER 20251119_add_campaign_id_to_call_transfers.sql

-- STEP 1: Update existing call_transfers records with campaign_id from calls table
-- This fixes the 7+ existing records that don't have campaign_id populated
UPDATE call_transfers ct
SET campaign_id = c.campaign_id
FROM calls c
WHERE ct.call_sid = c.call_sid
  AND ct.organization_id = c.organization_id
  AND ct.campaign_id IS NULL  -- Only update records missing campaign_id
  AND c.campaign_id IS NOT NULL;  -- Only where calls has a valid campaign_id

-- STEP 2: Insert new records for any historical transfers in calls table that aren't in call_transfers yet
-- This captures calls that have transfer_status but never created a call_transfers record
INSERT INTO call_transfers (
  call_sid,
  campaign_id,
  organization_id,
  lead_id,
  from_number,
  to_number,
  transfer_number,
  transfer_type,
  transfer_timestamp,
  transfer_status,
  transfer_duration,
  transfer_notes,
  disposition,
  created_at
)
SELECT 
  c.call_sid,
  c.campaign_id,
  c.organization_id,
  c.lead_id,
  c.caller_id as from_number,  -- The DID used for the outbound call
  c.to_number as to_number,     -- The lead's phone number
  c.transfer_number as transfer_number,  -- Phone number being transferred to
  COALESCE(c.transfer_mode, 'phone') as transfer_type,
  COALESCE(c.transferred_at, c.updated_at) as transfer_timestamp,
  c.transfer_status,
  CASE 
    WHEN c.transferred_at IS NOT NULL AND c.ended_at IS NOT NULL 
    THEN EXTRACT(EPOCH FROM (c.ended_at - c.transferred_at))::INTEGER
    ELSE NULL
  END as transfer_duration,
  c.transfer_notes,
  c.disposition,
  COALESCE(c.transferred_at, c.updated_at) as created_at
FROM calls c
WHERE c.transfer_status IS NOT NULL  -- Only get calls that were transferred
  AND NOT EXISTS (  -- Don't insert duplicates if record already exists
    SELECT 1 FROM call_transfers ct 
    WHERE ct.call_sid = c.call_sid 
      AND ct.organization_id = c.organization_id
  );

-- Verification query (uncomment to check results after running)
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
