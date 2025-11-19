-- Check what happened between diagnostic and preview

-- 1. How many transfers are in call_transfers for Recent Credit Triggers NOW?
SELECT 
  COUNT(*) as current_count_in_call_transfers,
  'Recent Credit Triggers campaign in call_transfers' as description
FROM call_transfers
WHERE organization_id = '39f2c6df-be0a-4bd3-af25-0ea3683bafde'
  AND campaign_id = '88ed94be-3a5a-4605-8456-393b2f6f38ad';

-- 2. Show the most recent transfers in call_transfers (check timestamps)
SELECT 
  call_sid,
  transfer_timestamp,
  transfer_status,
  transfer_duration,
  from_number,
  to_number,
  transfer_number
FROM call_transfers
WHERE organization_id = '39f2c6df-be0a-4bd3-af25-0ea3683bafde'
  AND campaign_id = '88ed94be-3a5a-4605-8456-393b2f6f38ad'
ORDER BY transfer_timestamp DESC
LIMIT 10;

-- 3. How many completed transfers exist in calls table for this campaign?
SELECT 
  COUNT(*) as total_in_calls_table,
  'Completed transfers in calls table for Recent Credit Triggers' as description
FROM calls c
WHERE c.organization_id = '39f2c6df-be0a-4bd3-af25-0ea3683bafde'
  AND c.campaign_id = '88ed94be-3a5a-4605-8456-393b2f6f38ad'
  AND c.transfer_number IS NOT NULL
  AND c.transfer_status = 'completed'
  AND c.transfer_number != c.to_number;

-- 4. Do the call_sids from the screenshot still exist in calls table?
-- (These are the 7 call_sids visible in your screenshot)
SELECT 
  c.call_sid,
  c.transfer_status,
  c.transfer_number,
  CASE 
    WHEN EXISTS (
      SELECT 1 FROM call_transfers ct 
      WHERE ct.call_sid = c.call_sid 
        AND ct.organization_id = c.organization_id
    ) THEN 'Already in call_transfers ✅'
    ELSE 'Missing from call_transfers ❌'
  END as status
FROM calls c
WHERE c.call_sid IN (
  'CA607dd904ee82e7831e014c839a0f65b4',
  'CAef06d584a0021fcc01507086d18f00f',
  'CAAdc936e16b6a1e680dd792bc66afcdcb',
  'CA2bff3aaa310742815e9e314e92932ac',
  'CAfced74e678b607976b5eb25596df1a707',
  'CA511d513070d7d086581788ba4e7caec61',
  'CA329929bf68acd74db2b61139b9a15e0'
)
ORDER BY c.transferred_at DESC;
