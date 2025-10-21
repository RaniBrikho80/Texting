-- Migration: Add caller_id_mode column to calls and temp_call_details tables
-- Purpose: Store campaign caller ID settings for consistent phone transfer behavior
-- Date: 2025-10-20

-- Add caller_id_mode column to calls table
-- This column stores how the caller ID should be displayed during phone transfers:
-- - 'lojiq_number': Show the organization's phone number (default)
-- - 'direct_cell': Show the lead's cell number (makes it look like lead is calling)
ALTER TABLE calls 
ADD COLUMN IF NOT EXISTS caller_id_mode VARCHAR(50) DEFAULT 'lojiq_number';

-- Add caller_id_mode column to temp_call_details table
-- This table stores temporary call setup data before the call record is created
ALTER TABLE temp_call_details 
ADD COLUMN IF NOT EXISTS caller_id_mode VARCHAR(50) DEFAULT 'lojiq_number';

-- Add indexes for performance when querying transfer settings
CREATE INDEX IF NOT EXISTS idx_calls_caller_id_mode ON calls(caller_id_mode);
CREATE INDEX IF NOT EXISTS idx_temp_call_details_caller_id_mode ON temp_call_details(caller_id_mode);

-- Add comments to document the columns
COMMENT ON COLUMN calls.caller_id_mode IS 'Caller ID display mode for phone transfers: lojiq_number (org DID) or direct_cell (lead number)';
COMMENT ON COLUMN temp_call_details.caller_id_mode IS 'Temporary storage for caller ID mode before call creation';
