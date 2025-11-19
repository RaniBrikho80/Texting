-- Migration: Add campaign_id column to call_transfers table
-- Purpose: Enable campaign-specific transfer filtering and make call_transfers the single source of truth
-- Date: 2025-11-19

-- Step 1: Add campaign_id column (nullable initially for backfill)
ALTER TABLE call_transfers
ADD COLUMN IF NOT EXISTS campaign_id UUID;

-- Step 2: Add foreign key constraint to campaigns table
ALTER TABLE call_transfers
ADD CONSTRAINT fk_call_transfers_campaign
FOREIGN KEY (campaign_id) REFERENCES campaigns(id)
ON DELETE CASCADE;

-- Step 3: Create index for campaign-based queries (performance optimization)
CREATE INDEX IF NOT EXISTS idx_call_transfers_campaign_id 
ON call_transfers(campaign_id);

-- Step 4: Create composite index for common query pattern (org + campaign + timestamp)
CREATE INDEX IF NOT EXISTS idx_call_transfers_org_campaign_timestamp 
ON call_transfers(organization_id, campaign_id, transfer_timestamp DESC);

-- Step 5: Add comment explaining the column
COMMENT ON COLUMN call_transfers.campaign_id IS 'References the campaign that initiated this transfer. Used for campaign-specific transfer analytics.';
