-- Diagnose why CA9349247867575716f98ce11146cf9a7 is not being found

-- Check if the call exists and show ALL its details
SELECT 
  call_sid,
  campaign_id,
  organization_id,
  transfer_status,
  transfer_number,
  to_number,
  transferred_at,
  CASE 
    WHEN campaign_id IS NULL THEN '❌ NULL campaign_id (FILTERING IT OUT)'
    WHEN campaign_id = '88ed94be-3a5a-4605-8456-393b2f6f38ad' THEN '✅ Correct campaign_id'
    ELSE '⚠️ Different campaign_id'
  END as campaign_check,
  CASE 
    WHEN transfer_number = to_number THEN '❌ Same number (not a real transfer)'
    ELSE '✅ Different number'
  END as transfer_check,
  CASE 
    WHEN EXISTS (SELECT 1 FROM call_transfers ct WHERE ct.call_sid = c.call_sid) 
    THEN '❌ Already in call_transfers'
    ELSE '✅ Not in call_transfers yet'
  END as duplicate_check
FROM calls c
WHERE call_sid = 'CA9349247867575716f98ce11146cf9a7';

-- Show both target calls side-by-side for comparison
SELECT 
  call_sid,
  campaign_id,
  transfer_status,
  transferred_at,
  transfer_number,
  CASE 
    WHEN campaign_id IS NULL THEN 'ORPHANED (no campaign)'
    ELSE 'Has campaign'
  END as status
FROM calls
WHERE call_sid IN (
  'CA9349247867575716f98ce11146cf9a7',  -- The missing one
  'CA3c4ae67c297f85ddc7a1bb97b774cdea'   -- The one that was found
)
ORDER BY call_sid;
