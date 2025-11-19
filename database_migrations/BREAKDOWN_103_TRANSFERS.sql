-- Breakdown of the 103 transfers to be inserted

-- 1. Count by transfer_status
SELECT 
  transfer_status,
  COUNT(*) as count,
  ROUND(COUNT(*) * 100.0 / SUM(COUNT(*)) OVER (), 1) as percentage
FROM calls c
WHERE c.organization_id = '39f2c6df-be0a-4bd3-af25-0ea3683bafde'
  AND c.transfer_number IS NOT NULL
  AND c.transfer_status IS NOT NULL
  AND c.transfer_number != c.to_number
  AND NOT EXISTS (
    SELECT 1 FROM call_transfers ct 
    WHERE ct.call_sid = c.call_sid 
      AND ct.organization_id = c.organization_id
  )
GROUP BY transfer_status
ORDER BY count DESC;

-- 2. Count by campaign
SELECT 
  COALESCE(camp.name, 'No Campaign (Orphaned)') as campaign_name,
  c.transfer_status,
  COUNT(*) as count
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
GROUP BY camp.name, c.transfer_status
ORDER BY count DESC;

-- 3. Show sample of "in-progress" transfers (likely stale/stuck)
SELECT 
  call_sid,
  COALESCE(camp.name, 'No Campaign') as campaign_name,
  transfer_status,
  transferred_at,
  transfer_number,
  started_at,
  ended_at
FROM calls c
LEFT JOIN campaigns camp ON c.campaign_id = camp.id
WHERE c.organization_id = '39f2c6df-be0a-4bd3-af25-0ea3683bafde'
  AND c.transfer_number IS NOT NULL
  AND c.transfer_status = 'in-progress'
  AND c.transfer_number != c.to_number
  AND NOT EXISTS (
    SELECT 1 FROM call_transfers ct 
    WHERE ct.call_sid = c.call_sid 
      AND ct.organization_id = c.organization_id
  )
ORDER BY started_at DESC
LIMIT 10;

-- 4. RECOMMENDED: Count only COMPLETED transfers (your original expectation)
SELECT COUNT(*) as completed_transfers_only
FROM calls c
WHERE c.organization_id = '39f2c6df-be0a-4bd3-af25-0ea3683bafde'
  AND c.transfer_number IS NOT NULL
  AND c.transfer_status = 'completed'  -- Only completed
  AND c.transfer_number != c.to_number
  AND NOT EXISTS (
    SELECT 1 FROM call_transfers ct 
    WHERE ct.call_sid = c.call_sid 
      AND ct.organization_id = c.organization_id
  );
