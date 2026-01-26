-- Warm Transfer V2 Support Migration
-- This adds support for the faster "V2" warm transfer mode where the lead
-- is connected immediately to the conference (muted) while the AI briefs the rep.
-- V2 eliminates hold music wait time, resulting in ~15 second transfers instead of 30-60+.

-- Add warm_transfer_v2_enabled column to campaigns table
ALTER TABLE campaigns
ADD COLUMN IF NOT EXISTS warm_transfer_v2_enabled BOOLEAN DEFAULT false;

COMMENT ON COLUMN campaigns.warm_transfer_v2_enabled IS 'When true, uses V2 warm transfer mode where lead joins conference muted (faster). When false, uses V1 mode with hold music.';

-- Add transfer_version to call_transfers metadata tracking
-- Note: This is stored in the disposition JSON column for V2 transfers
-- No schema change needed - we track warm_transfer_version in the existing JSONB metadata

-- Add index for V2 transfer lookups (campaigns using V2)
CREATE INDEX IF NOT EXISTS idx_campaigns_warm_transfer_v2 
ON campaigns(warm_transfer_v2_enabled) 
WHERE warm_transfer_v2_enabled = true;
