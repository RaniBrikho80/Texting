-- Stripe Integration Database Schema Migration
-- This migration adds the necessary tables and columns for Stripe payment integration

-- Add Stripe fields to organizations table if they don't exist
ALTER TABLE organizations 
ADD COLUMN IF NOT EXISTS stripe_customer_id VARCHAR(255),
ADD COLUMN IF NOT EXISTS default_payment_method_id VARCHAR(255);

-- Add missing columns to existing organization_billing_settings table
ALTER TABLE organization_billing_settings
ADD COLUMN IF NOT EXISTS auto_recharge_enabled BOOLEAN DEFAULT FALSE,
ADD COLUMN IF NOT EXISTS auto_recharge_amount DECIMAL(10,2),
ADD COLUMN IF NOT EXISTS auto_recharge_trigger DECIMAL(10,2),
ADD COLUMN IF NOT EXISTS stripe_subscription_id VARCHAR(255),
ADD COLUMN IF NOT EXISTS updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW();

-- Create payment history table to track all Stripe payments
CREATE TABLE IF NOT EXISTS payment_history (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    stripe_payment_id VARCHAR(255) UNIQUE,
    amount DECIMAL(10,2) NOT NULL,
    status VARCHAR(50) NOT NULL,
    type VARCHAR(50) NOT NULL, -- 'manual', 'auto_recharge'
    error_message TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Create indexes for faster lookups
CREATE INDEX IF NOT EXISTS idx_payment_history_org_id ON payment_history(organization_id);
CREATE INDEX IF NOT EXISTS idx_payment_history_created_at ON payment_history(created_at);
CREATE INDEX IF NOT EXISTS idx_organizations_stripe_customer_id ON organizations(stripe_customer_id);

-- Add trigger to update the updated_at timestamp if it doesn't exist
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'update_organization_billing_settings_updated_at') THEN
        CREATE TRIGGER update_organization_billing_settings_updated_at 
            BEFORE UPDATE ON organization_billing_settings 
            FOR EACH ROW 
            EXECUTE FUNCTION update_updated_at_column();
    END IF;
END$$;

-- Add comments for documentation
COMMENT ON TABLE payment_history IS 'Tracks all Stripe payment transactions for organizations';
COMMENT ON COLUMN organization_billing_settings.auto_recharge_enabled IS 'Whether auto-recharge is enabled';
COMMENT ON COLUMN organization_billing_settings.auto_recharge_amount IS 'Amount to recharge when triggered';
COMMENT ON COLUMN organization_billing_settings.auto_recharge_trigger IS 'Balance threshold that triggers auto-recharge';
COMMENT ON COLUMN organization_billing_settings.stripe_subscription_id IS 'Stripe subscription ID for auto-recharge';
COMMENT ON COLUMN payment_history.stripe_payment_id IS 'Stripe payment intent ID';
COMMENT ON COLUMN payment_history.status IS 'Payment status: succeeded, failed, pending';
COMMENT ON COLUMN payment_history.type IS 'Payment type: manual or auto_recharge';