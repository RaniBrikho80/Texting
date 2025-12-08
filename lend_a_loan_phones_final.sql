-- Get all phone numbers for Lend A Loan with telemarketing purpose
-- Organization ID: 39f2c6df-be0a-4bd3-af25-0ea3683bafde
-- Copy and paste this into Supabase SQL Editor

SELECT 
  phone_number,
  'telemarketing' as call_purpose
FROM phone_numbers
WHERE organization_id = '39f2c6df-be0a-4bd3-af25-0ea3683bafde'
  AND status = 'active'
ORDER BY created_at DESC;

-- After running this query:
-- 1. Click "Download" button
-- 2. Choose "CSV" format
-- 3. Upload the CSV - every number will have "telemarketing" as the call purpose
