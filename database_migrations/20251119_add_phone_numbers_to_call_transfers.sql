-- ============================================================
-- DATABASE MIGRATION: Add Phone Number Tracking to call_transfers
-- ============================================================
-- 
-- Purpose: Add from_number, to_number, and transfer_number columns
--          to the call_transfers table for better transfer tracking
--          and analytics.
--
-- Context: Currently, transfer phone numbers can only be derived
--          by joining to other tables. Storing them directly in
--          call_transfers makes queries simpler and faster.
--
-- Execute this SQL in your Supabase SQL Editor
-- ============================================================

-- Add from_number column (organization's DID/outbound caller ID)
ALTER TABLE call_transfers 
ADD COLUMN IF NOT EXISTS from_number VARCHAR(20);

-- Add to_number column (lead's phone number being called)
ALTER TABLE call_transfers 
ADD COLUMN IF NOT EXISTS to_number VARCHAR(20);

-- Add transfer_number column (phone number being transferred to - agent/loan officer)
ALTER TABLE call_transfers 
ADD COLUMN IF NOT EXISTS transfer_number VARCHAR(20);

-- Add comments to document the columns' purpose
COMMENT ON COLUMN call_transfers.from_number IS 
'Phone number initiating the call (organization DID or outbound caller ID)';

COMMENT ON COLUMN call_transfers.to_number IS 
'Lead''s phone number (the customer being called)';

COMMENT ON COLUMN call_transfers.transfer_number IS 
'Phone number the call is being transferred to (agent, loan officer, etc.)';

-- Add indexes for common query patterns
CREATE INDEX IF NOT EXISTS idx_call_transfers_from_number 
ON call_transfers(from_number);

CREATE INDEX IF NOT EXISTS idx_call_transfers_to_number 
ON call_transfers(to_number);

CREATE INDEX IF NOT EXISTS idx_call_transfers_transfer_number 
ON call_transfers(transfer_number);

-- ============================================================
-- Verification Query
-- ============================================================
-- Run this to verify the columns were added successfully:
-- SELECT column_name, data_type, character_maximum_length
-- FROM information_schema.columns 
-- WHERE table_name = 'call_transfers' 
-- AND column_name IN ('from_number', 'to_number', 'transfer_number')
-- ORDER BY column_name;
