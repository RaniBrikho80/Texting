-- First, let's see what columns exist in phone_numbers table
SELECT column_name, data_type
FROM information_schema.columns
WHERE table_name = 'phone_numbers'
ORDER BY ordinal_position;
