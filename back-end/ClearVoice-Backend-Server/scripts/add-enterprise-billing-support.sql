-- ============================================================================
-- Enterprise Billing Support for Lojiq Platform
-- Adds per-minute billing capability and enterprise organization type
-- ============================================================================

-- 1. Add enterprise plan configurations to subscription_plans
UPDATE subscription_plans 
SET 
    metadata = jsonb_set(
        COALESCE(metadata, '{}'::jsonb),
        '{enterprise_config}',
        '{
            "billing_model": "per_minute",
            "rate_per_minute_cents": 22,
            "minimum_billing_seconds": 6,
            "round_up_to_next_minute": true,
            "includes_all_services": true,
            "no_call_limits": true
        }'::jsonb
    ),
    monthly_calls_included = 0,
    monthly_price_cents = 0
WHERE plan_tier = 'enterprise' AND service_type IN ('receptionist', 'outbound', 'inbound');

-- 2. Add enterprise_billing_config to organizations table if not exists
ALTER TABLE organizations 
ADD COLUMN IF NOT EXISTS enterprise_billing_config jsonb DEFAULT '{
    "billing_model": "subscription",
    "per_minute_rate_cents": 22,
    "services_included": [],
    "no_limits": false
}'::jsonb;

-- 3. Create enterprise_usage_tracking table for detailed per-minute tracking
CREATE TABLE IF NOT EXISTS enterprise_usage_tracking (
    id serial PRIMARY KEY,
    organization_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    service_type varchar(50) NOT NULL, -- receptionist, outbound, inbound
    call_id varchar(255),
    ultravox_call_id varchar(255),
    twilio_call_sid varchar(255),
    call_start_time timestamptz NOT NULL,
    call_end_time timestamptz,
    call_duration_seconds integer DEFAULT 0,
    billed_minutes integer DEFAULT 0,
    rate_per_minute_cents integer DEFAULT 22,
    total_charge_cents integer DEFAULT 0,
    is_legitimate boolean DEFAULT true,
    billing_notes text,
    metadata jsonb DEFAULT '{}'::jsonb,
    created_at timestamptz DEFAULT now(),
    updated_at timestamptz DEFAULT now()
);

-- Create indexes for performance
CREATE INDEX IF NOT EXISTS idx_enterprise_usage_org_date 
ON enterprise_usage_tracking(organization_id, call_start_time DESC);

CREATE INDEX IF NOT EXISTS idx_enterprise_usage_call_ids 
ON enterprise_usage_tracking(ultravox_call_id, twilio_call_sid);

-- 4. Create view for enterprise billing summary
CREATE OR REPLACE VIEW v_enterprise_billing_summary AS
SELECT 
    organization_id,
    DATE_TRUNC('month', call_start_time) as billing_month,
    service_type,
    COUNT(*) as total_calls,
    SUM(call_duration_seconds) as total_seconds,
    SUM(billed_minutes) as total_billed_minutes,
    SUM(total_charge_cents) as total_charges_cents,
    ROUND(SUM(total_charge_cents) / 100.0, 2) as total_charges_dollars,
    AVG(call_duration_seconds)::integer as avg_call_duration_seconds,
    COUNT(CASE WHEN is_legitimate THEN 1 END) as legitimate_calls,
    COUNT(CASE WHEN NOT is_legitimate THEN 1 END) as spam_calls_filtered
FROM enterprise_usage_tracking
GROUP BY organization_id, DATE_TRUNC('month', call_start_time), service_type;

-- 5. Function to calculate enterprise billing for a call
CREATE OR REPLACE FUNCTION calculate_enterprise_billing(
    p_duration_seconds integer,
    p_rate_per_minute_cents integer DEFAULT 22,
    p_minimum_seconds integer DEFAULT 6
) RETURNS TABLE(billed_minutes integer, total_charge_cents integer) AS $$
BEGIN
    -- Don't bill calls shorter than minimum (spam protection)
    IF p_duration_seconds < p_minimum_seconds THEN
        RETURN QUERY SELECT 0, 0;
    ELSE
        -- Round up to next minute for billing
        RETURN QUERY SELECT 
            CEIL(p_duration_seconds / 60.0)::integer as billed_minutes,
            (CEIL(p_duration_seconds / 60.0) * p_rate_per_minute_cents)::integer as total_charge_cents;
    END IF;
END;
$$ LANGUAGE plpgsql;

-- 6. Function to track enterprise usage
CREATE OR REPLACE FUNCTION track_enterprise_usage(
    p_organization_id uuid,
    p_service_type varchar(50),
    p_call_id varchar(255),
    p_ultravox_call_id varchar(255),
    p_twilio_call_sid varchar(255),
    p_call_start_time timestamptz,
    p_call_end_time timestamptz,
    p_call_duration_seconds integer,
    p_is_legitimate boolean DEFAULT true,
    p_metadata jsonb DEFAULT '{}'::jsonb
) RETURNS uuid AS $$
DECLARE
    v_billing_calc record;
    v_rate_cents integer;
    v_tracking_id integer;
BEGIN
    -- Get the organization's enterprise rate (default to 22 cents/minute)
    SELECT COALESCE(
        (enterprise_billing_config->>'per_minute_rate_cents')::integer,
        22
    ) INTO v_rate_cents
    FROM organizations
    WHERE id = p_organization_id;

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

    RETURN p_organization_id;
END;
$$ LANGUAGE plpgsql;

-- 7. Update organization quotas for enterprise accounts
CREATE OR REPLACE FUNCTION update_organization_to_enterprise(p_organization_id uuid) 
RETURNS void AS $$
BEGIN
    -- Update organization type
    UPDATE organizations 
    SET 
        organization_type = 'enterprise',
        enterprise_billing_config = jsonb_build_object(
            'billing_model', 'per_minute',
            'per_minute_rate_cents', 22,
            'services_included', ARRAY['receptionist', 'outbound', 'inbound', 'custom_agents'],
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

    -- Add log entry
    INSERT INTO organization_updates (
        organization_id,
        update_type,
        details,
        performed_by,
        created_at
    ) VALUES (
        p_organization_id,
        'billing_model_change',
        jsonb_build_object(
            'changed_to', 'enterprise',
            'billing_model', 'per_minute',
            'rate_cents', 22
        ),
        'system',
        now()
    );
END;
$$ LANGUAGE plpgsql;

-- 8. Create a function to get enterprise billing status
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
        COALESCE(o.organization_type = 'enterprise', false) as is_enterprise,
        COALESCE(SUM(e.billed_minutes)::integer, 0) as current_month_usage_minutes,
        COALESCE(ROUND(SUM(e.total_charge_cents) / 100.0, 2), 0) as current_month_charges_dollars,
        CASE 
            WHEN o.organization_type = 'enterprise' THEN 
                ARRAY['receptionist', 'outbound', 'inbound', 'custom_agents']::text[]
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

-- 9. Add triggers to update receptionist_call_events for enterprise billing
CREATE OR REPLACE FUNCTION process_enterprise_call_completion()
RETURNS TRIGGER AS $$
DECLARE
    v_org_type varchar(50);
    v_is_enterprise boolean;
BEGIN
    -- Check if organization is enterprise
    SELECT organization_type INTO v_org_type
    FROM organizations 
    WHERE id = NEW.organization_id;
    
    v_is_enterprise := (v_org_type = 'enterprise');
    
    -- If enterprise, track the usage
    IF v_is_enterprise AND NEW.is_legitimate_call AND NEW.call_duration_seconds > 0 THEN
        PERFORM track_enterprise_usage(
            NEW.organization_id,
            'receptionist',
            NEW.call_id,
            NEW.ultravox_call_id,
            NEW.twilio_call_sid,
            NEW.call_start_time,
            NEW.call_end_time,
            NEW.call_duration_seconds,
            NEW.is_legitimate_call,
            jsonb_build_object(
                'validation_status', NEW.validation_status,
                'call_category', NEW.call_category,
                'confidence', NEW.legitimacy_confidence
            )
        );
        
        -- Update the billing notes to indicate enterprise billing
        NEW.billing_notes := 'enterprise_per_minute_billing';
    END IF;
    
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Create trigger only if it doesn't exist
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'process_enterprise_billing_on_call_complete') THEN
        CREATE TRIGGER process_enterprise_billing_on_call_complete
        AFTER INSERT ON receptionist_call_events
        FOR EACH ROW
        EXECUTE FUNCTION process_enterprise_call_completion();
    END IF;
END $$;

-- 10. Grant permissions
GRANT SELECT, INSERT, UPDATE ON enterprise_usage_tracking TO authenticated;
GRANT SELECT ON v_enterprise_billing_summary TO authenticated;
GRANT EXECUTE ON FUNCTION calculate_enterprise_billing TO authenticated;
GRANT EXECUTE ON FUNCTION track_enterprise_usage TO authenticated;
GRANT EXECUTE ON FUNCTION get_enterprise_billing_status TO authenticated;

-- ============================================================================
-- Sample: Convert an organization to enterprise (uncomment and modify as needed)
-- ============================================================================
-- SELECT update_organization_to_enterprise('YOUR-ORGANIZATION-ID-HERE'::uuid);

-- ============================================================================
-- Verification queries
-- ============================================================================
-- Check enterprise organizations:
-- SELECT id, name, organization_type, enterprise_billing_config 
-- FROM organizations 
-- WHERE organization_type = 'enterprise';

-- Check current month enterprise usage:
-- SELECT * FROM v_enterprise_billing_summary 
-- WHERE billing_month = DATE_TRUNC('month', now());

-- Get enterprise status for an org:
-- SELECT * FROM get_enterprise_billing_status('YOUR-ORGANIZATION-ID-HERE'::uuid);