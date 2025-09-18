-- Migration: Update Subscription Plans with Stripe Integration
-- This updates existing subscription plans with correct Stripe price IDs and naming

-- Update AI Receptionist plans with correct Stripe price IDs and names
UPDATE subscription_plans 
SET 
    stripe_price_id = 'price_1RcBNyC4Buinh5Qd7MmzChCs',
    name = 'AI Receptionist Starter',
    description = '24/7 live AI receptionist, Personal AI Document Collection Agent, Smart Scheduler, Real-time call analytics - 50 calls/month'
WHERE service_type = 'receptionist' AND plan_tier = 'starter';

UPDATE subscription_plans 
SET 
    stripe_price_id = 'price_1S18OfC4Buinh5QdECFYDIpZ',
    name = 'AI Receptionist Basic', 
    description = 'Everything in Starter plus higher call volume - 200 calls/month'
WHERE service_type = 'receptionist' AND plan_tier = 'basic';

UPDATE subscription_plans 
SET 
    stripe_price_id = 'price_1S18PnC4Buinh5QdybhK6Dwe',
    name = 'AI Receptionist Professional',
    description = 'Everything in Basic plus Priority support + dedicated account executive - 600 calls/month'
WHERE service_type = 'receptionist' AND plan_tier = 'pro';

UPDATE subscription_plans 
SET 
    name = 'AI Receptionist Enterprise',
    description = 'Everything in Professional plus Custom AI training & workflows, Enterprise compliance & SLA, White-label & private infrastructure - Unlimited calls',
    is_active = true
WHERE service_type = 'receptionist' AND plan_tier = 'enterprise';

-- Update Outbound Campaign plans with correct Stripe price IDs and names
UPDATE subscription_plans 
SET 
    stripe_price_id = 'price_1S18VWC4Buinh5QdbVzu84PA',
    name = 'Outbound Campaigns Starter',
    description = '24/7 automated outbound campaigns, AI Document Collection Agent, Smart Scheduler, Campaign analytics dashboard - 1,000 calls/month'
WHERE service_type = 'outbound' AND plan_tier = 'starter';

UPDATE subscription_plans 
SET 
    stripe_price_id = 'price_1S18XIC4Buinh5QdYdhycua1', 
    name = 'Outbound Campaigns Basic',
    description = 'Everything in Starter plus higher call volume - 3,000 calls/month'
WHERE service_type = 'outbound' AND plan_tier = 'basic';

UPDATE subscription_plans 
SET 
    stripe_price_id = 'price_1S18YhC4Buinh5QdwNbQYjI3',
    name = 'Outbound Campaigns Professional', 
    description = 'Everything in Basic plus Priority support + dedicated campaign manager - 8,000 calls/month'
WHERE service_type = 'outbound' AND plan_tier = 'pro';

UPDATE subscription_plans 
SET 
    name = 'Outbound Campaigns Enterprise',
    description = 'Everything in Professional plus Fully custom AI campaign builds, Enterprise compliance & SLA, Dedicated infrastructure & account team - Unlimited calls'
WHERE service_type = 'outbound' AND plan_tier = 'enterprise';

-- Disable Custom Agents plans for now (as requested)
UPDATE subscription_plans 
SET 
    is_active = false,
    name = 'Custom Agents ' || CASE 
        WHEN plan_tier = 'starter' THEN 'Starter (Coming Soon)'
        WHEN plan_tier = 'basic' THEN 'Basic (Coming Soon)'
        WHEN plan_tier = 'pro' THEN 'Professional (Coming Soon)'
        WHEN plan_tier = 'enterprise' THEN 'Enterprise (Coming Soon)'
    END,
    description = 'Custom AI agents with workflows - Coming in future update'
WHERE service_type = 'inbound';

-- Add metadata to plans for better organization
UPDATE subscription_plans 
SET 
    metadata = jsonb_build_object(
        'features', CASE service_type 
            WHEN 'receptionist' THEN jsonb_build_array(
                '24/7 live AI receptionist',
                'Personal AI Document Collection Agent',
                'Smart Scheduler for follow-up calls & appointments', 
                'Real-time call analytics'
            )
            WHEN 'outbound' THEN jsonb_build_array(
                '24/7 automated outbound campaigns',
                'AI Document Collection Agent to capture forms/paperwork mid-call',
                'Smart Scheduler for follow-ups & bookings',
                'Campaign analytics dashboard'
            )
            ELSE jsonb_build_array()
        END,
        'call_limits', jsonb_build_object(
            'receptionist_calls', monthly_calls_included,
            'outbound_calls', CASE WHEN service_type = 'outbound' THEN monthly_calls_included ELSE 0 END,
            'custom_agent_calls', 0
        ),
        'stripe_product_id', CASE 
            WHEN service_type = 'receptionist' AND plan_tier = 'starter' THEN 'prod_SXFt0X4vHHxLFD'
            WHEN service_type = 'receptionist' AND plan_tier = 'basic' THEN 'prod_Sx2Te2D2I1CMzO'
            WHEN service_type = 'receptionist' AND plan_tier = 'pro' THEN 'prod_Sx2UX6ruJx32xR'
            WHEN service_type = 'outbound' AND plan_tier = 'starter' THEN 'prod_Sx2abH1N6kY1yj'
            WHEN service_type = 'outbound' AND plan_tier = 'basic' THEN 'prod_Sx2cpHQLljubrT'
            WHEN service_type = 'outbound' AND plan_tier = 'pro' THEN 'prod_Sx2dlzT5HeDmpr'
            ELSE NULL
        END
    )
WHERE service_type IN ('receptionist', 'outbound');

-- Create indexes for better performance on Stripe lookups
CREATE INDEX IF NOT EXISTS idx_subscription_plans_stripe_price_id ON subscription_plans(stripe_price_id) WHERE stripe_price_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_subscription_plans_active_service ON subscription_plans(service_type, is_active);

-- Add comments for documentation
COMMENT ON COLUMN subscription_plans.stripe_price_id IS 'Stripe Price ID for recurring billing integration';
COMMENT ON COLUMN subscription_plans.metadata IS 'JSON metadata including features, call limits, and Stripe product information';