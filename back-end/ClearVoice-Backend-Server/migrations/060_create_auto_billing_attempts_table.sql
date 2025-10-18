-- Migration 060: Create Auto Billing Attempts Table
-- Tracks automated billing attempts, retries, and outcomes

CREATE TABLE IF NOT EXISTS auto_billing_attempts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    amount_cents INTEGER NOT NULL,
    attempt_number INTEGER NOT NULL DEFAULT 1,
    status VARCHAR(50) NOT NULL CHECK (status IN ('pending', 'processing', 'succeeded', 'failed', 'cancelled')),
    stripe_payment_intent_id VARCHAR(255),
    error_message TEXT,
    error_code VARCHAR(100),
    next_retry_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    completed_at TIMESTAMPTZ
);

-- Add indexes for common queries
CREATE INDEX idx_auto_billing_attempts_org_id ON auto_billing_attempts(organization_id);
CREATE INDEX idx_auto_billing_attempts_status ON auto_billing_attempts(status);
CREATE INDEX idx_auto_billing_attempts_next_retry ON auto_billing_attempts(next_retry_at)
WHERE status = 'pending' AND next_retry_at IS NOT NULL;
CREATE INDEX idx_auto_billing_attempts_created_at ON auto_billing_attempts(created_at DESC);

-- Add comments
COMMENT ON TABLE auto_billing_attempts IS 'Tracks all automated billing attempts with retry logic and outcomes';
COMMENT ON COLUMN auto_billing_attempts.attempt_number IS 'Retry attempt number (1 = first attempt, 2-4 = retries)';
COMMENT ON COLUMN auto_billing_attempts.next_retry_at IS 'Timestamp when next retry should be attempted (null if no retry scheduled)';
COMMENT ON COLUMN auto_billing_attempts.error_code IS 'Stripe error code for failed attempts (e.g., card_declined, insufficient_funds)';

-- Create trigger to update updated_at timestamp
CREATE OR REPLACE FUNCTION update_auto_billing_attempts_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER auto_billing_attempts_updated_at
    BEFORE UPDATE ON auto_billing_attempts
    FOR EACH ROW
    EXECUTE FUNCTION update_auto_billing_attempts_updated_at();
