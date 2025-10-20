-- Migration: Add caller_id_mode column to calls table
-- Purpose: Store campaign caller ID settings for consistent phone transfer behavior
-- Date: 2025-10-20

-- Add caller_id_mode column to calls table
-- This column stores how the caller ID should be displayed during phone transfers:
-- - 'lojiq_number': Show the organization's phone number (default)
-- - 'direct_cell': Show the lead's cell number (makes it look like lead is calling)
ALTER TABLE calls 
ADD COLUMN IF NOT EXISTS caller_id_mode VARCHAR(50) DEFAULT 'lojiq_number';

-- Add index for performance when querying transfer settings
CREATE INDEX IF NOT EXISTS idx_calls_caller_id_mode ON calls(caller_id_mode);

-- Add comment to document the column
COMMENT ON COLUMN calls.caller_id_mode IS 'Caller ID display mode for phone transfers: lojiq_number (org DID) or direct_cell (lead number)';
