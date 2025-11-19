-- SAFE ROLLBACK: Delete only records inserted by the incorrect backfill migration
-- This preserves any legitimate pre-existing call_transfers records
-- Run this to undo the 20,000+ incorrect inserts

-- First, let's see what we're about to delete (PREVIEW ONLY - comment out after reviewing)
SELECT COUNT(*) as records_to_delete
FROM call_transfers ct
WHERE EXISTS (
  SELECT 1 FROM calls c 
  WHERE c.call_sid = ct.call_sid 
    AND c.organization_id = ct.organization_id
    AND c.transfer_status IS NOT NULL
    AND (c.transfer_number IS NULL OR c.transferred_at IS NULL)  -- These are the bad ones
);

-- After reviewing the preview above, uncomment this to actually delete:
/*
DELETE FROM call_transfers ct
WHERE EXISTS (
  SELECT 1 FROM calls c 
  WHERE c.call_sid = ct.call_sid 
    AND c.organization_id = ct.organization_id
    AND c.transfer_status IS NOT NULL
    AND (c.transfer_number IS NULL OR c.transferred_at IS NULL)  -- Delete records where transfer wasn't actually completed
);
*/

-- Verify remaining records (should be close to the original count before migration)
-- SELECT COUNT(*) as remaining_records FROM call_transfers;
