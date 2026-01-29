-- PRODUCTION RPC: Usage Category Aggregates
-- Execute this in Supabase SQL Editor to enable high-volume billing aggregation
-- This function performs all aggregation at the database level using SUM/COUNT/GROUP BY
-- 
-- UPDATED 2026-01-27: Fixed to query balance_transactions for DID and CPS charges
-- instead of the redundant did_usage_records table

DROP FUNCTION IF EXISTS get_usage_category_aggregates(UUID, TIMESTAMPTZ, TIMESTAMPTZ);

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
BEGIN
    -- Use CTEs for efficient aggregation with proper call classification
    WITH 
    -- First, determine each call_id's category: outbound if ANY record has campaign_id
    call_categories AS (
        SELECT 
            call_id,
            CASE WHEN bool_or(campaign_id IS NOT NULL) THEN 'outbound_calling' ELSE 'inbound_calling' END as category
        FROM usage_records
        WHERE organization_id = p_organization_id
          AND created_at >= p_start_date
          AND created_at <= p_end_date
          AND usage_type IN ('ultravox_call', 'twilio_call', 'twilio_connection_fee')
          AND call_id IS NOT NULL
        GROUP BY call_id
    ),
    -- Aggregate call usage with proper category assignment
    call_aggregates AS (
        SELECT 
            COALESCE(cc.category, 
                CASE WHEN ur.campaign_id IS NOT NULL THEN 'outbound_calling' ELSE 'inbound_calling' END
            ) as category,
            SUM(COALESCE(ur.total_cost_cents, 0)) as total_cents,
            SUM(COALESCE(ur.duration_seconds, 0)) as total_seconds,
            COUNT(DISTINCT ur.call_id) as call_count
        FROM usage_records ur
        LEFT JOIN call_categories cc ON ur.call_id = cc.call_id
        WHERE ur.organization_id = p_organization_id
          AND ur.created_at >= p_start_date
          AND ur.created_at <= p_end_date
          AND ur.usage_type IN ('ultravox_call', 'twilio_call', 'twilio_connection_fee')
        GROUP BY COALESCE(cc.category, 
            CASE WHEN ur.campaign_id IS NOT NULL THEN 'outbound_calling' ELSE 'inbound_calling' END)
    ),
    -- Aggregate SMS usage
    sms_aggregates AS (
        SELECT 
            SUM(COALESCE(total_cost_cents, 0)) as total_cents,
            COUNT(*) as message_count
        FROM usage_records
        WHERE organization_id = p_organization_id
          AND created_at >= p_start_date
          AND created_at <= p_end_date
          AND usage_type ILIKE '%sms%'
    ),
    -- FIXED: Aggregate DID rental from balance_transactions instead of did_usage_records
    -- DID charges have descriptions like "Monthly fee for +1234567890" or "DID setup fee for +1234567890"
    -- Amount is stored in DOLLARS (e.g., -1.50 for $1.50), so multiply by 100 to convert to cents
    -- NOTE: reference_type='fee' is too broad - it includes call usage charges, so we must match by description pattern
    did_aggregates AS (
        SELECT 
            -- Amount is stored in dollars (e.g., -1.50), multiply by 100 for cents
            (SUM(ABS(COALESCE(bt.amount, 0))) * 100)::bigint as total_cents,
            COUNT(*) as phone_count
        FROM balance_transactions bt
        WHERE bt.organization_id = p_organization_id
          AND bt.transaction_type = 'debit'
          AND bt.created_at >= p_start_date
          AND bt.created_at <= p_end_date
          AND (
              bt.description ILIKE 'Monthly fee for +%'
              OR bt.description ILIKE 'DID setup fee for +%'
              OR bt.description ILIKE 'Phone number rental%'
              OR bt.reference_type = 'did_purchase'
              OR (bt.metadata->>'billing_category')::text = 'did_rental'
          )
    ),
    -- Aggregate CPS charges from balance_transactions
    cps_aggregates AS (
        SELECT 
            -- Amount is stored in dollars, multiply by 100 for cents
            (SUM(ABS(COALESCE(bt.amount, 0))) * 100)::bigint as total_cents,
            COUNT(*) as transaction_count
        FROM balance_transactions bt
        WHERE bt.organization_id = p_organization_id
          AND bt.transaction_type = 'debit'
          AND bt.created_at >= p_start_date
          AND bt.created_at <= p_end_date
          AND (
              bt.description ILIKE '%cps%'
              OR bt.description ILIKE '%calls per second%'
              OR (bt.metadata->>'billing_category')::text = 'cps_capacity'
          )
    )
    -- Build the final result JSON
    SELECT jsonb_build_object(
        'outbound_calling', jsonb_build_object(
            'total_cents', COALESCE((SELECT total_cents FROM call_aggregates WHERE category = 'outbound_calling'), 0),
            'total_seconds', COALESCE((SELECT total_seconds FROM call_aggregates WHERE category = 'outbound_calling'), 0),
            'call_count', COALESCE((SELECT call_count FROM call_aggregates WHERE category = 'outbound_calling'), 0)
        ),
        'inbound_calling', jsonb_build_object(
            'total_cents', COALESCE((SELECT total_cents FROM call_aggregates WHERE category = 'inbound_calling'), 0),
            'total_seconds', COALESCE((SELECT total_seconds FROM call_aggregates WHERE category = 'inbound_calling'), 0),
            'call_count', COALESCE((SELECT call_count FROM call_aggregates WHERE category = 'inbound_calling'), 0)
        ),
        'sms', jsonb_build_object(
            'total_cents', COALESCE((SELECT total_cents FROM sms_aggregates), 0),
            'message_count', COALESCE((SELECT message_count FROM sms_aggregates), 0)
        ),
        'did_rental', jsonb_build_object(
            'total_cents', COALESCE((SELECT total_cents FROM did_aggregates), 0),
            'phone_count', COALESCE((SELECT phone_count FROM did_aggregates), 0)
        ),
        'cps_capacity', jsonb_build_object(
            'total_cents', COALESCE((SELECT total_cents FROM cps_aggregates), 0),
            'transaction_count', COALESCE((SELECT transaction_count FROM cps_aggregates), 0)
        ),
        'date_range', jsonb_build_object(
            'start', p_start_date,
            'end', p_end_date
        )
    ) INTO v_result;

    RETURN v_result;
END;
$$;

-- Grant execute permission to authenticated users
GRANT EXECUTE ON FUNCTION get_usage_category_aggregates(UUID, TIMESTAMPTZ, TIMESTAMPTZ) TO authenticated;
GRANT EXECUTE ON FUNCTION get_usage_category_aggregates(UUID, TIMESTAMPTZ, TIMESTAMPTZ) TO service_role;

-- Test query for Next Chapter Financial:
-- SELECT get_usage_category_aggregates(
--     'af8bde77-0d75-4507-978a-102d9082f768'::uuid,
--     '2025-12-28T00:00:00Z'::timestamptz,
--     '2026-01-27T23:59:59Z'::timestamptz
-- );
