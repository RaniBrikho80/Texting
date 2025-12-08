-- See what status values exist for this organization
SELECT status, COUNT(*) as count
FROM phone_numbers
WHERE organization_id = '39f2c6df-be0a-4bd3-af25-0ea3683bafde'
GROUP BY status;
