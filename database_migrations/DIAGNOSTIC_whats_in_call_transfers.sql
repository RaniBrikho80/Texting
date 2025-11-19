-- Diagnostic: What's actually in call_transfers for Lend-A-Loan?

-- 1. Total transfers for Lend-A-Loan
SELECT COUNT(*) as total_transfers_in_table
FROM call_transfers
WHERE organization_id = '39f2c6df-be0a-4bd3-af25-0ea3683bafde';

-- 2. Breakdown by campaign
SELECT 
  ct.campaign_id,
  c.name as campaign_name,
  COUNT(*) as transfer_count,
  MIN(ct.transfer_timestamp) as earliest_transfer,
  MAX(ct.transfer_timestamp) as latest_transfer
FROM call_transfers ct
LEFT JOIN campaigns c ON ct.campaign_id = c.id
WHERE ct.organization_id = '39f2c6df-be0a-4bd3-af25-0ea3683bafde'
GROUP BY ct.campaign_id, c.name
ORDER BY transfer_count DESC;

-- 3. Show all transfers for "Recent Credit Triggers" campaign
SELECT 
  ct.call_sid,
  ct.transfer_status,
  ct.transfer_timestamp,
  ct.from_number,
  ct.to_number,
  ct.transfer_number,
  ct.transfer_duration
FROM call_transfers ct
WHERE ct.organization_id = '39f2c6df-be0a-4bd3-af25-0ea3683bafde'
  AND ct.campaign_id = '88ed94be-3a5a-4605-8456-393b2f6f38ad'  -- Recent Credit Triggers
ORDER BY ct.transfer_timestamp DESC;

-- 4. Compare with calls table - what transfers exist in calls but NOT in call_transfers?
SELECT 
  c.call_sid,
  c.campaign_id,
  camp.name as campaign_name,
  c.transfer_status,
  c.transferred_at,
  c.transfer_number,
  'MISSING FROM call_transfers' as status
FROM calls c
LEFT JOIN campaigns camp ON c.campaign_id = camp.id
WHERE c.organization_id = '39f2c6df-be0a-4bd3-af25-0ea3683bafde'
  AND c.campaign_id = '88ed94be-3a5a-4605-8456-393b2f6f38ad'
  AND c.transfer_number IS NOT NULL
  AND c.transfer_status = 'completed'
  AND c.transfer_number != c.to_number
  AND NOT EXISTS (
    SELECT 1 FROM call_transfers ct 
    WHERE ct.call_sid = c.call_sid 
      AND ct.organization_id = c.organization_id
  );
