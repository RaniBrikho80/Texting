-- RPC Function: get_campaign_call_outcomes
-- Purpose: Efficiently aggregate call outcomes by status and answered_by for a campaign
-- This avoids Supabase's 1000 row limit by doing the COUNT/GROUP BY on the database server
-- 
-- Run this in Supabase SQL Editor

CREATE OR REPLACE FUNCTION get_campaign_call_outcomes(
    p_organization_id UUID,
    p_campaign_id UUID
)
RETURNS TABLE (
    status TEXT,
    answered_by TEXT,
    count BIGINT
)
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
    RETURN QUERY
    SELECT 
        c.status::TEXT,
        c.answered_by::TEXT,
        COUNT(*)::BIGINT as count
    FROM calls c
    WHERE c.organization_id = p_organization_id
      AND c.campaign_id = p_campaign_id
    GROUP BY c.status, c.answered_by
    ORDER BY count DESC;
END;
$$;

-- Grant execute permission to authenticated users and service role
GRANT EXECUTE ON FUNCTION get_campaign_call_outcomes(UUID, UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION get_campaign_call_outcomes(UUID, UUID) TO service_role;

-- Add comment for documentation
COMMENT ON FUNCTION get_campaign_call_outcomes IS 'Aggregates call outcomes (status, answered_by) for a campaign. Returns grouped counts instead of individual rows to bypass the 1000 row limit.';
