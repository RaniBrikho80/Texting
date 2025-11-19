-- Migration: Backfill call_transfers table from calls table (CORRECTED)
-- Purpose: INSERT call_transfers records for ACTUAL transfers (not just calls with transfer_status set)
-- Date: 2025-11-19
-- Dependencies: Must run AFTER 20251119_add_campaign_id_to_call_transfers.sql AND after rollback

-- PREVIEW: Check how many records will be inserted (RUN THIS FIRST)
SELECT COUNT(*) as records_to_insert
FROM calls c
WHERE c.transfer_number IS NOT NULL  -- Must have a transfer number
  AND c.transferred_at IS NOT NULL   -- Must have a transfer timestamp
  AND c.transfer_status = 'completed'  -- ONLY completed transfers (not initiated/failed)
  AND c.transfer_number != c.to_number  -- Must be different number (actual agent handoff)
  AND NOT EXISTS (
    SELECT 1 FROM call_transfers ct 
    WHERE ct.call_sid = c.call_sid 
      AND ct.organization_id = c.organization_id
  );

-- OPTIONAL: See breakdown by campaign to verify the counts
-- SELECT campaign_id, COUNT(*) as transfer_count
-- FROM calls c
-- WHERE c.transfer_number IS NOT NULL
--   AND c.transferred_at IS NOT NULL
--   AND c.transfer_status = 'completed'
--   AND c.transfer_number != c.to_number
--   AND NOT EXISTS (
--     SELECT 1 FROM call_transfers ct 
--     WHERE ct.call_sid = c.call_sid 
--       AND ct.organization_id = c.organization_id
--   )
-- GROUP BY campaign_id
-- ORDER BY transfer_count DESC;

-- After confirming the count above is reasonable (should be ~9), uncomment below to insert:
/*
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
  c.from_number,           -- The DID used for the outbound call
  c.to_number,             -- The lead's phone number
  c.transfer_number,       -- Phone number being transferred to
  COALESCE(c.transfer_mode, 'phone') as transfer_type,
  c.transferred_at as transfer_timestamp,  -- Use actual transfer timestamp
  c.transfer_status,
  CASE 
    WHEN c.transferred_at IS NOT NULL AND c.ended_at IS NOT NULL 
    THEN EXTRACT(EPOCH FROM (c.ended_at - c.transferred_at))::INTEGER
    ELSE NULL
  END as transfer_duration,
  c.transfer_notes,
  c.disposition
FROM calls c
WHERE c.transfer_number IS NOT NULL  -- CRITICAL: Must have a transfer number (actual transfer)
  AND c.transferred_at IS NOT NULL   -- CRITICAL: Must have a transfer timestamp
  AND c.transfer_status = 'completed'  -- ONLY completed transfers (not initiated/failed)
  AND c.transfer_number != c.to_number  -- CRITICAL: Actual handoff to different number
  AND NOT EXISTS (  -- Don't insert duplicates
    SELECT 1 FROM call_transfers ct 
    WHERE ct.call_sid = c.call_sid 
      AND ct.organization_id = c.organization_id
  );
*/

-- Verification query (run after insert to check results)
-- SELECT 
--   'Total call_transfers records' as metric,
--   COUNT(*) as count
-- FROM call_transfers
-- UNION ALL
-- SELECT 
--   'call_transfers with campaign_id' as metric,
--   COUNT(*) as count
-- FROM call_transfers
-- WHERE campaign_id IS NOT NULL;
