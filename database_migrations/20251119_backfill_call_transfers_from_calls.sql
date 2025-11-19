-- Migration: Backfill call_transfers table from calls table
-- Purpose: INSERT call_transfers records for all historical transfers from calls table
-- Date: 2025-11-19
-- Dependencies: Must run AFTER 20251119_add_campaign_id_to_call_transfers.sql

-- Insert records into call_transfers for all calls that have transfer_status set
-- This captures all historical transfers that were tracked in the calls table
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
  disposition
)
SELECT 
  c.call_sid,
  c.campaign_id,
  c.organization_id,
  c.lead_id,
  c.from_number,  -- The DID used for the outbound call
  c.to_number,     -- The lead's phone number
  c.transfer_number,  -- Phone number being transferred to
  COALESCE(c.transfer_mode, 'phone') as transfer_type,
  COALESCE(c.transferred_at, c.updated_at) as transfer_timestamp,
  c.transfer_status,
  CASE 
    WHEN c.transferred_at IS NOT NULL AND c.ended_at IS NOT NULL 
    THEN EXTRACT(EPOCH FROM (c.ended_at - c.transferred_at))::INTEGER
    ELSE NULL
  END as transfer_duration,
  c.transfer_notes,
  c.disposition
FROM calls c
WHERE c.transfer_status IS NOT NULL  -- Only get calls that were transferred
  AND c.transfer_status IN ('initiated', 'completed', 'failed')  -- Valid transfer statuses
  AND NOT EXISTS (  -- Don't insert duplicates if record already exists
    SELECT 1 FROM call_transfers ct 
    WHERE ct.call_sid = c.call_sid 
      AND ct.organization_id = c.organization_id
  );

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
--   'call_transfers by campaign' as metric,
--   COUNT(*) as count
-- FROM call_transfers
-- GROUP BY campaign_id;
