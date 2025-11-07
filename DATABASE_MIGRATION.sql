-- ============================================================
-- DATABASE MIGRATION: Add ai_transfer_requested Column
-- ============================================================
-- 
-- Purpose: Fix critical bug where campaign calls transfer immediately
--          without AI conversation because connect-action webhook sees
--          transfer_mode='phone' from campaign config and executes transfer
--          before Ultravox AI even starts the conversation.
--
-- Solution: Add ai_transfer_requested flag that is ONLY set when the AI
--           agent explicitly calls the initiateTransfer tool. This ensures
--           phone transfers only execute after AI approval.
--
-- Execute this SQL in your Supabase SQL Editor
-- ============================================================

-- Add ai_transfer_requested column to calls table
ALTER TABLE calls 
ADD COLUMN IF NOT EXISTS ai_transfer_requested BOOLEAN DEFAULT FALSE;

-- Add index for performance (queries filter by this field)
CREATE INDEX IF NOT EXISTS idx_calls_ai_transfer_requested 
ON calls(ai_transfer_requested) 
WHERE ai_transfer_requested = TRUE;

-- Add comment to document the column's purpose
COMMENT ON COLUMN calls.ai_transfer_requested IS 
'Boolean flag set to TRUE when AI agent explicitly calls initiateTransfer tool. Prevents premature transfers on campaign calls that have transfer_mode=phone configured but should wait for AI approval.';

-- ============================================================
-- Verification Query
-- ============================================================
-- Run this to verify the column was added successfully:
-- SELECT column_name, data_type, column_default 
-- FROM information_schema.columns 
-- WHERE table_name = 'calls' AND column_name = 'ai_transfer_requested';
