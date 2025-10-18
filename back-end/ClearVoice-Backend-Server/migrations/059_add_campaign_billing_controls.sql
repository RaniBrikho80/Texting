-- Migration 059: Add Campaign Billing Controls to Organizations
-- Adds auto-billing threshold, campaign suspension, and payment retry tracking

-- Add billing threshold and auto-billing configuration columns
ALTER TABLE organizations
ADD COLUMN IF NOT EXISTS billing_threshold_cents INTEGER DEFAULT -50000,
ADD COLUMN IF NOT EXISTS auto_billing_enabled BOOLEAN DEFAULT true,
ADD COLUMN IF NOT EXISTS last_auto_billing_at TIMESTAMPTZ,
ADD COLUMN IF NOT EXISTS payment_retry_count INTEGER DEFAULT 0,
ADD COLUMN IF NOT EXISTS campaigns_suspended BOOLEAN DEFAULT false;

-- Add comments for documentation
COMMENT ON COLUMN organizations.billing_threshold_cents IS 'Balance threshold in cents that triggers auto-billing (e.g., -50000 = -$500)';
COMMENT ON COLUMN organizations.auto_billing_enabled IS 'Whether automatic billing is enabled for this organization';
COMMENT ON COLUMN organizations.last_auto_billing_at IS 'Timestamp of last automatic billing attempt';
COMMENT ON COLUMN organizations.payment_retry_count IS 'Number of consecutive payment retry attempts';
COMMENT ON COLUMN organizations.campaigns_suspended IS 'Whether campaigns are suspended due to payment failure';

-- Create index for billing monitor queries
CREATE INDEX IF NOT EXISTS idx_organizations_auto_billing ON organizations(auto_billing_enabled, billing_threshold_cents)
WHERE auto_billing_enabled = true;

-- Create index for suspended campaigns
CREATE INDEX IF NOT EXISTS idx_organizations_campaigns_suspended ON organizations(campaigns_suspended)
WHERE campaigns_suspended = true;
