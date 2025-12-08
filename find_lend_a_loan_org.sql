-- Simple query to find Lend A Loan organization ID
-- Copy and paste this into Supabase SQL Editor

SELECT 
  id,
  organization_name,
  status,
  created_at
FROM organizations
WHERE organization_name ILIKE '%lend%loan%'
   OR organization_name ILIKE '%lend a loan%'
   OR organization_name = 'Lend A Loan'
ORDER BY created_at DESC;
