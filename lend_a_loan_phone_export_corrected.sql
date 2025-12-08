-- Get all phone numbers for Lend A Loan organization
-- Organization ID: 39f2c6df-be0a-4bd3-af25-0ea3683bafde
-- Copy and paste this into Supabase SQL Editor

SELECT 
  phone_number,
  COALESCE(purpose, 'General') as call_purpose
FROM phone_numbers
WHERE organization_id = '39f2c6df-be0a-4bd3-af25-0ea3683bafde'
  AND status = 'active'
ORDER BY created_at DESC;

-- This will give you two columns ready for CSV upload:
-- 1. phone_number (in E.164 format like +15551234567)
-- 2. call_purpose (the purpose of the phone number)
-- 
-- After running this query in Supabase:
-- 1. Click the "Download" button in the results
-- 2. Choose "CSV" format
-- 3. Upload the CSV file to your phone number system
