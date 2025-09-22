-- Complete Enterprise Billing System for Lojiq Platform
-- Run this in Supabase SQL Editor

-- 1. Check if enterprise_usage_tracking table exists, if not create it
CREATE TABLE IF NOT EXISTS enterprise_usage_tracking (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id uuid NOT NULL REFERENCES organizations(id),
    service_type varchar(50) NOT NULL CHECK (service_type IN ('receptionist', 'outbound', 'inbound', 'custom_agents')),
    call_id uuid,
    ultravox_call_id varchar(255),
    twilio_call_sid varchar(255),
    call_start_time timestamp with time zone NOT NULL,
    call_end_time timestamp with time zone,
    call_duration_seconds integer DEFAULT 0,
    billed_minutes integer DEFAULT 0,
    rate_per_minute_cents integer DEFAULT 22,
    total_charge_cents integer DEFAULT 0,
    is_legitimate boolean DEFAULT true,
    metadata jsonb DEFAULT '{}',
    created_at timestamp with time zone DEFAULT now()
);

-- Create indexes if not exist
CREATE INDEX IF NOT EXISTS idx_enterprise_usage_org_id ON enterprise_usage_tracking(organization_id);
CREATE INDEX IF NOT EXISTS idx_enterprise_usage_start_time ON enterprise_usage_tracking(call_start_time);
CREATE INDEX IF NOT EXISTS idx_enterprise_usage_service ON enterprise_usage_tracking(service_type);
CREATE INDEX IF NOT EXISTS idx_enterprise_usage_call_id ON enterprise_usage_tracking(call_id);

-- 2. Create enterprise billing invoice table
CREATE TABLE IF NOT EXISTS enterprise_billing_invoices (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id uuid NOT NULL REFERENCES organizations(id),
    invoice_number varchar(100) UNIQUE NOT NULL,
    billing_period_start timestamp with time zone NOT NULL,
    billing_period_end timestamp with time zone NOT NULL,
    total_minutes integer DEFAULT 0,
    total_charge_cents integer DEFAULT 0,
    stripe_invoice_id varchar(255),
    status varchar(50) DEFAULT 'pending' CHECK (status IN ('pending', 'paid', 'overdue', 'cancelled')),
    paid_at timestamp with time zone,
    metadata jsonb DEFAULT '{}',
    created_at timestamp with time zone DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_enterprise_invoices_org ON enterprise_billing_invoices(organization_id);
CREATE INDEX IF NOT EXISTS idx_enterprise_invoices_period ON enterprise_billing_invoices(billing_period_start, billing_period_end);

-- 3. Create function to calculate enterprise billing
CREATE OR REPLACE FUNCTION calculate_enterprise_billing(
    p_call_duration_seconds integer,
    p_rate_per_minute_cents integer DEFAULT 22
) RETURNS TABLE(
    billed_minutes integer,
    total_charge_cents integer
) AS $$
BEGIN
    RETURN QUERY
    SELECT 
        CEIL(p_call_duration_seconds / 60.0)::integer as billed_minutes,
        (CEIL(p_call_duration_seconds / 60.0) * p_rate_per_minute_cents)::integer as total_charge_cents;
END;
$$ LANGUAGE plpgsql;

-- 4. Create function to track enterprise usage
CREATE OR REPLACE FUNCTION track_enterprise_usage(
    p_organization_id uuid,
    p_service_type varchar(50),
    p_call_id uuid,
    p_ultravox_call_id varchar(255),
    p_twilio_call_sid varchar(255),
    p_call_start_time timestamp with time zone,
    p_call_end_time timestamp with time zone,
    p_call_duration_seconds integer,
    p_is_legitimate boolean DEFAULT true,
    p_metadata jsonb DEFAULT '{}'
) RETURNS uuid AS $$
DECLARE
    v_tracking_id uuid;
    v_rate_cents integer;
    v_billing_calc record;
    v_org_type varchar(50);
BEGIN
    -- Check if organization is enterprise
    SELECT organization_type,
           COALESCE((enterprise_billing_config->>'per_minute_rate_cents')::integer, 22)
    INTO v_org_type, v_rate_cents
    FROM organizations 
    WHERE id = p_organization_id;
    
    -- Only track if organization is enterprise type
    IF v_org_type != 'enterprise' THEN
        RETURN NULL;
    END IF;
    
    -- Calculate billing
    SELECT * INTO v_billing_calc 
    FROM calculate_enterprise_billing(p_call_duration_seconds, v_rate_cents);

    -- Insert tracking record
    INSERT INTO enterprise_usage_tracking (
        organization_id,
        service_type,
        call_id,
        ultravox_call_id,
        twilio_call_sid,
        call_start_time,
        call_end_time,
        call_duration_seconds,
        billed_minutes,
        rate_per_minute_cents,
        total_charge_cents,
        is_legitimate,
        metadata
    ) VALUES (
        p_organization_id,
        p_service_type,
        p_call_id,
        p_ultravox_call_id,
        p_twilio_call_sid,
        p_call_start_time,
        p_call_end_time,
        p_call_duration_seconds,
        v_billing_calc.billed_minutes,
        v_rate_cents,
        CASE 
            WHEN p_is_legitimate THEN v_billing_calc.total_charge_cents 
            ELSE 0 
        END,
        p_is_legitimate,
        p_metadata
    ) RETURNING id INTO v_tracking_id;

    RETURN v_tracking_id;
END;
$$ LANGUAGE plpgsql;

-- 5. Create function to get enterprise billing status
CREATE OR REPLACE FUNCTION get_enterprise_billing_status(p_organization_id uuid)
RETURNS TABLE(
    is_enterprise boolean,
    current_month_usage_minutes integer,
    current_month_charges_dollars numeric,
    services_available text[],
    per_minute_rate_cents integer
) AS $$
BEGIN
    RETURN QUERY
    SELECT 
        COALESCE(
            o.organization_type = 'enterprise' OR 
            (o.enterprise_billing_config->>'billing_model' = 'per_minute'), 
            false
        ) as is_enterprise,
        COALESCE(SUM(e.billed_minutes)::integer, 0) as current_month_usage_minutes,
        COALESCE(ROUND(SUM(e.total_charge_cents) / 100.0, 2), 0) as current_month_charges_dollars,
        CASE 
            WHEN o.organization_type = 'enterprise' OR 
                 (o.enterprise_billing_config->>'billing_model' = 'per_minute') THEN 
                ARRAY['ai_receptionist', 'outbound_campaigns', 'custom_agents']::text[]
            ELSE 
                ARRAY[]::text[]
        END as services_available,
        COALESCE((o.enterprise_billing_config->>'per_minute_rate_cents')::integer, 22) as per_minute_rate_cents
    FROM organizations o
    LEFT JOIN enterprise_usage_tracking e ON e.organization_id = o.id
        AND DATE_TRUNC('month', e.call_start_time) = DATE_TRUNC('month', now())
        AND e.is_legitimate = true
    WHERE o.id = p_organization_id
    GROUP BY o.id, o.organization_type, o.enterprise_billing_config;
END;
$$ LANGUAGE plpgsql;

-- 6. Create function to generate monthly invoice for enterprise accounts
CREATE OR REPLACE FUNCTION generate_enterprise_invoice(
    p_organization_id uuid,
    p_month integer DEFAULT EXTRACT(MONTH FROM CURRENT_DATE - INTERVAL '1 month')::integer,
    p_year integer DEFAULT EXTRACT(YEAR FROM CURRENT_DATE - INTERVAL '1 month')::integer
) RETURNS uuid AS $$
DECLARE
    v_invoice_id uuid;
    v_total_minutes integer;
    v_total_charge_cents integer;
    v_period_start timestamp with time zone;
    v_period_end timestamp with time zone;
    v_invoice_number varchar(100);
BEGIN
    -- Calculate period
    v_period_start := DATE_TRUNC('month', make_date(p_year, p_month, 1));
    v_period_end := DATE_TRUNC('month', v_period_start + INTERVAL '1 month') - INTERVAL '1 second';
    
    -- Generate invoice number
    v_invoice_number := 'INV-' || p_year || LPAD(p_month::text, 2, '0') || '-' || 
                        SUBSTRING(p_organization_id::text, 1, 8);
    
    -- Calculate totals
    SELECT 
        COALESCE(SUM(billed_minutes), 0),
        COALESCE(SUM(total_charge_cents), 0)
    INTO v_total_minutes, v_total_charge_cents
    FROM enterprise_usage_tracking
    WHERE organization_id = p_organization_id
        AND call_start_time >= v_period_start
        AND call_start_time <= v_period_end
        AND is_legitimate = true;
    
    -- Create invoice
    INSERT INTO enterprise_billing_invoices (
        organization_id,
        invoice_number,
        billing_period_start,
        billing_period_end,
        total_minutes,
        total_charge_cents,
        status
    ) VALUES (
        p_organization_id,
        v_invoice_number,
        v_period_start,
        v_period_end,
        v_total_minutes,
        v_total_charge_cents,
        'pending'
    ) RETURNING id INTO v_invoice_id;
    
    RETURN v_invoice_id;
END;
$$ LANGUAGE plpgsql;

-- 7. Create function to update organization to enterprise
CREATE OR REPLACE FUNCTION update_organization_to_enterprise(p_organization_id uuid) 
RETURNS void AS $$
BEGIN
    -- Update organization with enterprise billing config
    UPDATE organizations 
    SET 
        organization_type = 'enterprise',
        enterprise_billing_config = jsonb_build_object(
            'billing_model', 'per_minute',
            'per_minute_rate_cents', 22,
            'services_included', ARRAY['ai_receptionist', 'outbound_campaigns', 'custom_agents'],
            'no_limits', true,
            'activated_at', now()
        )
    WHERE id = p_organization_id;

    -- Update any existing quotas to unlimited for this organization
    UPDATE organization_call_quotas
    SET 
        is_unlimited = true,
        calls_included = 0,
        overage_rate_cents = 22,
        updated_at = now()
    WHERE organization_id = p_organization_id
    AND billing_period_start <= now()
    AND billing_period_end >= now();
END;
$$ LANGUAGE plpgsql;

-- 8. Apply enterprise billing to Mike Morse organization
-- First ensure the enterprise_billing_config field exists
DO $$
BEGIN
    -- Add column if it doesn't exist
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_name = 'organizations' 
        AND column_name = 'enterprise_billing_config'
    ) THEN
        ALTER TABLE organizations 
        ADD COLUMN enterprise_billing_config jsonb DEFAULT NULL;
    END IF;
END $$;

-- Now update Mike Morse organization to enterprise
UPDATE organizations 
SET 
    enterprise_billing_config = jsonb_build_object(
        'billing_model', 'per_minute',
        'per_minute_rate_cents', 22,
        'services_included', ARRAY['ai_receptionist', 'outbound_campaigns', 'custom_agents'],
        'no_limits', true,
        'activated_at', now()
    )
WHERE id = '4042b82a-6abe-4f72-bffc-5ad658ada6ce';

-- Verify the update
SELECT 
    id, 
    name, 
    enterprise_billing_config,
    organization_type
FROM organizations 
WHERE id = '4042b82a-6abe-4f72-bffc-5ad658ada6ce';