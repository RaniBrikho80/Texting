-- Migration: Add action request flags to potential_deals table
-- Purpose: Track when leads request text, email, or callback during calls
-- These flags enable special visual badges on potential deal cards
-- 
-- Run this in Supabase SQL Editor

-- Add the three action request flag columns
ALTER TABLE potential_deals 
ADD COLUMN IF NOT EXISTS requested_text BOOLEAN DEFAULT FALSE,
ADD COLUMN IF NOT EXISTS requested_email BOOLEAN DEFAULT FALSE,
ADD COLUMN IF NOT EXISTS requested_callback BOOLEAN DEFAULT FALSE;

-- Add comments for documentation
COMMENT ON COLUMN potential_deals.requested_text IS 'True if the lead requested to receive a text message during the call';
COMMENT ON COLUMN potential_deals.requested_email IS 'True if the lead requested to receive an email during the call';
COMMENT ON COLUMN potential_deals.requested_callback IS 'True if the lead requested to be called back at a later time';

-- Create index for faster filtering by action flags
CREATE INDEX IF NOT EXISTS idx_potential_deals_action_flags 
ON potential_deals (organization_id, requested_text, requested_email, requested_callback) 
WHERE (requested_text = TRUE OR requested_email = TRUE OR requested_callback = TRUE);
