-- Migration: Create Subscription System
-- This adds subscription plans and onboarding status to work with existing billing

-- Create subscription plan types enum
CREATE TYPE service_type_enum AS ENUM ('receptionist', 'inbound', 'outbound');
CREATE TYPE plan_tier_enum AS ENUM ('starter', 'basic', 'pro', 'enterprise');
CREATE TYPE subscription_status_enum AS ENUM ('active', 'cancelled', 'past_due', 'trialing', 'pending');
CREATE TYPE onboarding_status_enum AS ENUM ('pending_plan_selection', 'pending_organization_setup', 'completed');

-- Create subscription_plans table to define available plans
CREATE TABLE subscription_plans (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    service_type service_type_enum NOT NULL,
    plan_tier plan_tier_enum NOT NULL,
    name VARCHAR(100) NOT NULL,
    description TEXT,
    monthly_price_cents INTEGER NOT NULL, -- Price in cents
    monthly_calls_included INTEGER NOT NULL, -- Number of calls included
    stripe_price_id VARCHAR(255), -- Stripe price ID for billing
    is_active BOOLEAN DEFAULT true,
    metadata JSONB DEFAULT '{}',
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW(),
    UNIQUE(service_type, plan_tier)
);

-- Create user_subscriptions table to track user subscriptions
CREATE TABLE user_subscriptions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    subscription_plan_id UUID NOT NULL REFERENCES subscription_plans(id),
    status subscription_status_enum DEFAULT 'pending',
    stripe_subscription_id VARCHAR(255) UNIQUE,
    current_period_start TIMESTAMPTZ,
    current_period_end TIMESTAMPTZ,
    cancel_at_period_end BOOLEAN DEFAULT false,
    cancelled_at TIMESTAMPTZ,
    trial_start TIMESTAMPTZ,
    trial_end TIMESTAMPTZ,
    calls_used_this_period INTEGER DEFAULT 0,
    last_balance_reload_at TIMESTAMPTZ,
    metadata JSONB DEFAULT '{}',
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Add onboarding status to users table
ALTER TABLE users ADD COLUMN onboarding_status onboarding_status_enum DEFAULT 'pending_plan_selection';
ALTER TABLE users ADD COLUMN has_completed_onboarding BOOLEAN DEFAULT false;
ALTER TABLE users ADD COLUMN onboarding_completed_at TIMESTAMPTZ;

-- Create organization_subscriptions to link organizations with active subscriptions
CREATE TABLE organization_subscriptions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    user_subscription_id UUID NOT NULL REFERENCES user_subscriptions(id) ON DELETE CASCADE,
    is_primary BOOLEAN DEFAULT true, -- The primary subscription that loads balance
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW(),
    UNIQUE(organization_id, user_subscription_id)
);

-- Insert the subscription plans based on your pricing structure
INSERT INTO subscription_plans (service_type, plan_tier, name, monthly_price_cents, monthly_calls_included, description) VALUES
-- Receptionist Plans
('receptionist', 'starter', 'Receptionist Starter', 9900, 50, '50 receptionist calls per month for $99'),
('receptionist', 'basic', 'Receptionist Basic', 29900, 200, '200 receptionist calls per month for $299'),
('receptionist', 'pro', 'Receptionist Pro', 89900, 600, '600 receptionist calls per month for $899'),
('receptionist', 'enterprise', 'Receptionist Enterprise', 0, 0, 'Custom receptionist pricing and call volume'),

-- Inbound Agent Plans  
('inbound', 'starter', 'Inbound Starter', 15900, 50, '50 inbound agent calls per month for $159'),
('inbound', 'basic', 'Inbound Basic', 39900, 200, '200 inbound agent calls per month for $399'),
('inbound', 'pro', 'Inbound Pro', 149900, 600, '600 inbound agent calls per month for $1499'),
('inbound', 'enterprise', 'Inbound Enterprise', 0, 0, 'Custom inbound agent pricing and call volume'),

-- Outbound Plans
('outbound', 'starter', 'Outbound Starter', 24900, 1000, '1000 outbound calls per month for $249'),
('outbound', 'basic', 'Outbound Basic', 79900, 3000, '3000 outbound calls per month for $799'),
('outbound', 'pro', 'Outbound Pro', 159900, 8000, '8000 outbound calls per month for $1599'),
('outbound', 'enterprise', 'Outbound Enterprise', 0, 0, 'Custom outbound pricing and call volume');

-- Create indexes for performance
CREATE INDEX idx_user_subscriptions_user_id ON user_subscriptions(user_id);
CREATE INDEX idx_user_subscriptions_status ON user_subscriptions(status);
CREATE INDEX idx_user_subscriptions_stripe_id ON user_subscriptions(stripe_subscription_id);
CREATE INDEX idx_organization_subscriptions_org_id ON organization_subscriptions(organization_id);
CREATE INDEX idx_subscription_plans_service_tier ON subscription_plans(service_type, plan_tier);
CREATE INDEX idx_users_onboarding_status ON users(onboarding_status);

-- Create trigger to update updated_at timestamps
CREATE OR REPLACE FUNCTION update_subscription_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trigger_update_subscription_plans_updated_at
    BEFORE UPDATE ON subscription_plans
    FOR EACH ROW EXECUTE FUNCTION update_subscription_updated_at();

CREATE TRIGGER trigger_update_user_subscriptions_updated_at
    BEFORE UPDATE ON user_subscriptions
    FOR EACH ROW EXECUTE FUNCTION update_subscription_updated_at();

CREATE TRIGGER trigger_update_organization_subscriptions_updated_at
    BEFORE UPDATE ON organization_subscriptions
    FOR EACH ROW EXECUTE FUNCTION update_subscription_updated_at();

-- Create function to check if user has active subscription for service type
CREATE OR REPLACE FUNCTION user_has_active_subscription(
    p_user_id UUID,
    p_service_type service_type_enum
) RETURNS BOOLEAN AS $$
BEGIN
    RETURN EXISTS (
        SELECT 1 
        FROM user_subscriptions us 
        JOIN subscription_plans sp ON us.subscription_plan_id = sp.id
        WHERE us.user_id = p_user_id 
        AND sp.service_type = p_service_type 
        AND us.status = 'active'
        AND (us.current_period_end IS NULL OR us.current_period_end > NOW())
    );
END;
$$ LANGUAGE plpgsql;

-- Create function to get user's call allowance for service type
CREATE OR REPLACE FUNCTION get_user_call_allowance(
    p_user_id UUID,
    p_service_type service_type_enum
) RETURNS INTEGER AS $$
DECLARE
    call_allowance INTEGER;
BEGIN
    SELECT sp.monthly_calls_included INTO call_allowance
    FROM user_subscriptions us 
    JOIN subscription_plans sp ON us.subscription_plan_id = sp.id
    WHERE us.user_id = p_user_id 
    AND sp.service_type = p_service_type 
    AND us.status = 'active'
    AND (us.current_period_end IS NULL OR us.current_period_end > NOW())
    LIMIT 1;
    
    RETURN COALESCE(call_allowance, 0);
END;
$$ LANGUAGE plpgsql;

-- Add comments for documentation
COMMENT ON TABLE subscription_plans IS 'Defines the available subscription plans for different service types';
COMMENT ON TABLE user_subscriptions IS 'Tracks individual user subscriptions and their status';
COMMENT ON TABLE organization_subscriptions IS 'Links organizations to user subscriptions for billing';
COMMENT ON COLUMN users.onboarding_status IS 'Tracks the users onboarding progress';
COMMENT ON FUNCTION user_has_active_subscription IS 'Check if user has an active subscription for a specific service type';
COMMENT ON FUNCTION get_user_call_allowance IS 'Get the monthly call allowance for a user and service type';