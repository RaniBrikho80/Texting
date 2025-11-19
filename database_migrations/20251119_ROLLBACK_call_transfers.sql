-- ROLLBACK: Delete all records inserted by the backfill migration
-- This will remove all records from call_transfers table
-- Run this IMMEDIATELY to undo the incorrect migration

-- Delete all records from call_transfers
DELETE FROM call_transfers;

-- Verify the table is empty
-- SELECT COUNT(*) as remaining_records FROM call_transfers;
