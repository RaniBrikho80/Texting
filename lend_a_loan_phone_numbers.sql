-- SQL Script to retrieve all phone numbers for Lend A Loan organization
-- Copy and paste this into Supabase SQL Editor

-- Step 1: Find the organization ID for Lend A Loan
WITH lend_a_loan_org AS (
  SELECT id, organization_name
  FROM organizations
  WHERE organization_name ILIKE '%lend%loan%'
     OR organization_name ILIKE '%lend a loan%'
  LIMIT 1
)

-- Step 2: Get all DIDs (phone numbers) for this organization
SELECT 
  d.phone_number,
  d.friendly_name,
  d.status,
  d.purpose,
  d.created_at,
  o.organization_name
FROM dids d
INNER JOIN lend_a_loan_org o ON d.organization_id = o.id
ORDER BY d.created_at DESC;

-- Alternative: If you want to see the organization info first
-- Uncomment the query below and comment out the one above

/*
SELECT 
  id,
  organization_name,
  'Run main query above to see phone numbers' as next_step
FROM organizations
WHERE organization_name ILIKE '%lend%loan%';
*/
