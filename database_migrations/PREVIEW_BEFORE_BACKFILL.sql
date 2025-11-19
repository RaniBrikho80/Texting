-- PREVIEW: Count how many records will be inserted by the backfill migration
-- Run this FIRST to confirm the count is safe (should be 7, not 20,000!)

-- Count total records that would be inserted
SELECT COUNT(*) as records_to_insert
FROM calls c
WHERE c.organization_id = '39f2c6df-be0a-4bd3-af25-0ea3683bafde'
  AND c.transfer_number IS NOT NULL
  AND c.transfer_status IS NOT NULL                -- ✅ ANY transfer status (completed, failed, initiated)
  AND c.transfer_number != c.to_number             -- ✅ MUST be actual transfer (not same number)
  AND NOT EXISTS (
    SELECT 1 FROM call_transfers ct 
    WHERE ct.call_sid = c.call_sid 
      AND ct.organization_id = c.organization_id   -- ✅ Prevents duplicates
  );

-- Show breakdown by campaign
SELECT 
  c.campaign_id,
  camp.name as campaign_name,
  COUNT(*) as transfers_to_insert
FROM calls c
LEFT JOIN campaigns camp ON c.campaign_id = camp.id
WHERE c.organization_id = '39f2c6df-be0a-4bd3-af25-0ea3683bafde'
  AND c.transfer_number IS NOT NULL
  AND c.transfer_status IS NOT NULL
  AND c.transfer_number != c.to_number
  AND NOT EXISTS (
    SELECT 1 FROM call_transfers ct 
    WHERE ct.call_sid = c.call_sid 
      AND ct.organization_id = c.organization_id
  )
GROUP BY c.campaign_id, camp.name
ORDER BY transfers_to_insert DESC;

-- Show the ACTUAL call_sids that will be inserted (verify they match the diagnostic)
SELECT 
  c.call_sid,
  c.campaign_id,
  camp.name as campaign_name,
  c.transfer_status,
  c.transferred_at,
  c.transfer_number
FROM calls c
LEFT JOIN campaigns camp ON c.campaign_id = camp.id
WHERE c.organization_id = '39f2c6df-be0a-4bd3-af25-0ea3683bafde'
  AND c.transfer_number IS NOT NULL
  AND c.transfer_status IS NOT NULL
  AND c.transfer_number != c.to_number
  AND NOT EXISTS (
    SELECT 1 FROM call_transfers ct 
    WHERE ct.call_sid = c.call_sid 
      AND ct.organization_id = c.organization_id
  )
ORDER BY c.transferred_at DESC;
