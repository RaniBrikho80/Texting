-- Migration: Insert 2 specific failed transfers for Recent Credit Triggers campaign
-- Purpose: Add failed transfer tracking for 2 specific call_sids
-- Date: 2025-11-19
-- Target: ONLY 2 failed transfers from Recent Credit Triggers campaign

-- STEP 1: PREVIEW - Verify exactly 2 records will be inserted (RUN THIS FIRST)
WITH candidate_failed_transfers AS (
  SELECT 
    c.call_sid,
    c.campaign_id,
    c.organization_id,
    c.lead_id,
    c.from_number,
    c.to_number,
    c.transfer_number,
    c.transfer_status,
    c.transferred_at,
    c.ended_at,
    c.updated_at
  FROM calls c
  WHERE c.call_sid IN (
    'CA93492478d7575716f98ce1111d6cf9a7',  -- Failed transfer 1 (2025-11-18 20:34:53)
    'CA3c4ae67c297f85ddc7a1bb97b774cdea'   -- Failed transfer 2 (2025-11-18 19:26:25)
  )
  AND c.campaign_id = '88ed94be-3a5a-4605-8456-393b2f6f38ad'  -- Recent Credit Triggers
  AND c.organization_id = '39f2c6df-be0a-4bd3-af25-0ea3683bafde'  -- Lend-A-Loan
  AND c.transfer_status = 'failed'
  AND c.transfer_number IS NOT NULL
  AND c.transfer_number != c.to_number
  AND NOT EXISTS (
    SELECT 1 FROM call_transfers ct 
    WHERE ct.call_sid = c.call_sid 
      AND ct.organization_id = c.organization_id
  )
)
SELECT 
  COUNT(*) as records_to_insert,
  CASE 
    WHEN COUNT(*) = 2 THEN '✅ SAFE TO PROCEED'
    WHEN COUNT(*) = 0 THEN '⚠️ Already inserted or calls not found'
    ELSE '❌ UNEXPECTED COUNT - DO NOT PROCEED'
  END as safety_check
FROM candidate_failed_transfers;

-- STEP 2: View the actual records that will be inserted
WITH candidate_failed_transfers AS (
  SELECT 
    c.call_sid,
    c.campaign_id,
    c.organization_id,
    c.transfer_status,
    c.transferred_at,
    c.transfer_number
  FROM calls c
  WHERE c.call_sid IN (
    'CA93492478d7575716f98ce1111d6cf9a7',
    'CA3c4ae67c297f85ddc7a1bb97b774cdea'
  )
  AND c.campaign_id = '88ed94be-3a5a-4605-8456-393b2f6f38ad'
  AND c.organization_id = '39f2c6df-be0a-4bd3-af25-0ea3683bafde'
  AND c.transfer_status = 'failed'
  AND c.transfer_number IS NOT NULL
  AND c.transfer_number != c.to_number
  AND NOT EXISTS (
    SELECT 1 FROM call_transfers ct 
    WHERE ct.call_sid = c.call_sid 
      AND ct.organization_id = c.organization_id
  )
)
SELECT * FROM candidate_failed_transfers;

-- STEP 3: INSERT (Uncomment after verifying above shows exactly 2 records)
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
  c.from_number,
  c.to_number,
  c.transfer_number,
  COALESCE(c.transfer_mode, 'phone') as transfer_type,
  COALESCE(c.transferred_at, c.ended_at, c.updated_at) as transfer_timestamp,
  c.transfer_status,
  CASE 
    WHEN c.transferred_at IS NOT NULL AND c.ended_at IS NOT NULL 
    THEN EXTRACT(EPOCH FROM (c.ended_at - c.transferred_at))::INTEGER
    ELSE NULL
  END as transfer_duration,
  c.transfer_notes,
  c.disposition
FROM calls c
WHERE c.call_sid IN (
  'CA93492478d7575716f98ce1111d6cf9a7',  -- Failed transfer 1
  'CA3c4ae67c297f85ddc7a1bb97b774cdea'   -- Failed transfer 2
)
AND c.campaign_id = '88ed94be-3a5a-4605-8456-393b2f6f38ad'  -- Recent Credit Triggers
AND c.organization_id = '39f2c6df-be0a-4bd3-af25-0ea3683bafde'  -- Lend-A-Loan
AND c.transfer_status = 'failed'
AND c.transfer_number IS NOT NULL
AND c.transfer_number != c.to_number
AND NOT EXISTS (
  SELECT 1 FROM call_transfers ct 
  WHERE ct.call_sid = c.call_sid 
    AND ct.organization_id = c.organization_id
);
*/

-- STEP 4: VERIFICATION (Run after insert to confirm)
-- Should show 9 total transfers for Recent Credit Triggers (7 completed + 2 failed)
/*
SELECT 
  transfer_status,
  COUNT(*) as count
FROM call_transfers
WHERE organization_id = '39f2c6df-be0a-4bd3-af25-0ea3683bafde'
  AND campaign_id = '88ed94be-3a5a-4605-8456-393b2f6f38ad'
GROUP BY transfer_status
ORDER BY count DESC;
*/
