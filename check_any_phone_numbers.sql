-- Check if there are ANY phone numbers for this organization (without status filter)
SELECT COUNT(*) as total_count
FROM phone_numbers
WHERE organization_id = '39f2c6df-be0a-4bd3-af25-0ea3683bafde';
