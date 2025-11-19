-- Check if CA9349247867575716f98ce11146cf9a7 exists and what its actual values are

-- 1. Does this call exist at all?
SELECT 
  'Call EXISTS in database' as status,
  call_sid,
  organization_id,
  campaign_id,
  transfer_status,
  transfer_number,
  to_number,
  transferred_at
FROM calls
WHERE call_sid = 'CA9349247867575716f98ce11146cf9a7';

-- 2. Is it already in call_transfers?
SELECT 
  'Already in call_transfers' as status,
  call_sid,
  campaign_id,
  transfer_status
FROM call_transfers
WHERE call_sid = 'CA9349247867575716f98ce11146cf9a7';

-- 3. If the call exists but has wrong organization_id, we need to update WITHOUT that filter
-- This will show us the correct UPDATE statement to use
SELECT 
  'Run this UPDATE:' as instruction,
  'UPDATE calls SET campaign_id = ''88ed94be-3a5a-4605-8456-393b2f6f38ad'' WHERE call_sid = ''CA9349247867575716f98ce11146cf9a7'' RETURNING *;' as sql_to_run
FROM calls
WHERE call_sid = 'CA9349247867575716f98ce11146cf9a7'
  AND campaign_id IS NULL;
