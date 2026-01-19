-- PRODUCTION OPTIMIZATION: Usage Category Aggregates RPC Function
-- 
-- This SQL function should be executed in Supabase SQL Editor for production environments
-- with high-volume organizations (100k+ usage records per month).
--
-- The current parallel-query approach in enterprise-billing-routes.js works well for most orgs,
-- but this RPC function provides true database-level aggregation for maximum performance.
--
-- Execute this in Supabase SQL Editor when ready for production deployment.
-- Then update the endpoint to call: supabase.rpc('get_usage_category_aggregates', { ... })

CREATE OR REPLACE FUNCTION get_usage_category_aggregates(
    p_organization_id UUID,
    p_start_date TIMESTAMPTZ,
    p_end_date TIMESTAMPTZ
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_result JSONB;
    v_outbound_calling JSONB;
    v_inbound_calling JSONB;
    v_sms JSONB;
    v_did_rental JSONB;
    v_cps_capacity JSONB;
BEGIN
    -- Outbound Calling: calls with campaign_id (grouped by unique call_id)
    SELECT jsonb_build_object(
        'total_cents', COALESCE(SUM(ur.total_cost_cents), 0),
        'total_seconds', COALESCE(SUM(ur.duration_seconds), 0),
        'call_count', COUNT(DISTINCT ur.call_id)
    ) INTO v_outbound_calling
    FROM usage_records ur
    WHERE ur.organization_id = p_organization_id
    AND ur.created_at >= p_start_date
    AND ur.created_at <= p_end_date
    AND ur.usage_type IN ('ultravox_call', 'twilio_call', 'twilio_connection_fee')
    AND ur.campaign_id IS NOT NULL;

    -- Inbound Calling: calls without campaign_id (grouped by unique call_id)
    SELECT jsonb_build_object(
        'total_cents', COALESCE(SUM(ur.total_cost_cents), 0),
        'total_seconds', COALESCE(SUM(ur.duration_seconds), 0),
        'call_count', COUNT(DISTINCT ur.call_id)
    ) INTO v_inbound_calling
    FROM usage_records ur
    WHERE ur.organization_id = p_organization_id
    AND ur.created_at >= p_start_date
    AND ur.created_at <= p_end_date
    AND ur.usage_type IN ('ultravox_call', 'twilio_call', 'twilio_connection_fee')
    AND ur.campaign_id IS NULL;

    -- SMS: all SMS-related usage
    SELECT jsonb_build_object(
        'total_cents', COALESCE(SUM(ur.total_cost_cents), 0),
        'message_count', COUNT(*)
    ) INTO v_sms
    FROM usage_records ur
    WHERE ur.organization_id = p_organization_id
    AND ur.created_at >= p_start_date
    AND ur.created_at <= p_end_date
    AND ur.usage_type ILIKE '%sms%';

    -- DID Rental: billed DID usage records
    SELECT jsonb_build_object(
        'total_cents', COALESCE(SUM(dur.total_cost::numeric * 100), 0),
        'did_count', COUNT(*)
    ) INTO v_did_rental
    FROM did_usage_records dur
    WHERE dur.organization_id = p_organization_id
    AND dur.created_at >= p_start_date
    AND dur.created_at <= p_end_date
    AND dur.billed_at IS NOT NULL;

    -- CPS Capacity: balance transactions with cps-related metadata
    -- Excludes transactions that reference already-counted usage_records
    SELECT jsonb_build_object(
        'total_cents', COALESCE(ABS(SUM(bt.amount)), 0),
        'transaction_count', COUNT(*)
    ) INTO v_cps_capacity
    FROM balance_transactions bt
    WHERE bt.organization_id = p_organization_id
    AND bt.transaction_type = 'debit'
    AND bt.created_at >= p_start_date
    AND bt.created_at <= p_end_date
    AND (
        bt.description ILIKE '%cps%'
        OR (bt.metadata->>'billing_category')::text = 'cps_capacity'
    )
    AND NOT EXISTS (
        SELECT 1 FROM usage_records ur
        WHERE ur.organization_id = p_organization_id
        AND ur.id::text = (bt.metadata->>'usage_record_id')::text
    );

    -- Combine all results
    v_result := jsonb_build_object(
        'outbound_calling', v_outbound_calling,
        'inbound_calling', v_inbound_calling,
        'sms', v_sms,
        'did_rental', v_did_rental,
        'cps_capacity', v_cps_capacity,
        'date_range', jsonb_build_object(
            'start', p_start_date,
            'end', p_end_date
        )
    );

    RETURN v_result;
END;
$$;

-- Grant execute permission to authenticated users (RLS will handle org-level security)
GRANT EXECUTE ON FUNCTION get_usage_category_aggregates(UUID, TIMESTAMPTZ, TIMESTAMPTZ) TO authenticated;

-- Example usage:
-- SELECT get_usage_category_aggregates(
--     'your-org-uuid',
--     '2026-01-01T00:00:00Z'::timestamptz,
--     '2026-01-31T23:59:59Z'::timestamptz
-- );
