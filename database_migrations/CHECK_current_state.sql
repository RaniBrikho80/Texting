-- Check current state of call_transfers for Lend-A-Loan

-- 1. How many call_transfers records exist for Lend-A-Loan?
SELECT COUNT(*) as total_transfers
FROM call_transfers
WHERE organization_id = '39f2c6df-be0a-4bd3-af25-0ea3683bafde';

-- 2. Show all transfers with their campaign info
SELECT 
  ct.call_sid,
  ct.campaign_id,
  ct.transfer_status,
  ct.transfer_timestamp,
  ct.from_number,
  ct.to_number,
  ct.transfer_number,
  c.name as campaign_name
FROM call_transfers ct
LEFT JOIN campaigns c ON ct.campaign_id = c.id
WHERE ct.organization_id = '39f2c6df-be0a-4bd3-af25-0ea3683bafde'
ORDER BY ct.transfer_timestamp DESC;

-- 3. Check if the 2 transfers with null transferred_at are in the table
SELECT COUNT(*) as transfers_from_calls_with_null_transferred_at
FROM call_transfers ct
INNER JOIN calls c ON ct.call_sid = c.call_sid AND ct.organization_id = c.organization_id
WHERE ct.organization_id = '39f2c6df-be0a-4bd3-af25-0ea3683bafde'
  AND c.transferred_at IS NULL;
