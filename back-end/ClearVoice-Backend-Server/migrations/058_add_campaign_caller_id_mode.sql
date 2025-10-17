-- Migration: Add caller ID mode selection for Direct Cell Transfer campaigns
-- Created: 2025-10-17
-- Purpose: Allow users to choose between showing Lojiq's number or customer's number when transferring calls

-- Add caller_id_mode column to campaigns table
ALTER TABLE campaigns
ADD COLUMN caller_id_mode VARCHAR(20) DEFAULT 'lojiq_number' CHECK (caller_id_mode IN ('lojiq_number', 'customer_number'));

-- Add comment for documentation
COMMENT ON COLUMN campaigns.caller_id_mode IS 'Caller ID to show on Direct Cell transfers: lojiq_number (show Lojiq DID) or customer_number (show customer being called)';

-- Index for faster queries (optional but recommended)
CREATE INDEX idx_campaigns_caller_id_mode ON campaigns(caller_id_mode) WHERE transfer_mode = 'phone';
