-- Campaign Progress Aggregates RPC Function
-- Execute this in Supabase SQL Editor to dramatically improve campaign progress query performance
-- This replaces 45+ sequential batch queries with a single optimized database call

CREATE OR REPLACE FUNCTION get_campaign_progress_aggregates(
    p_organization_id UUID,
    p_campaign_id UUID
)
RETURNS JSON
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    result JSON;
BEGIN
    SELECT json_build_object(
        'total_calls', COALESCE((
            SELECT COUNT(*) 
            FROM calls 
            WHERE organization_id = p_organization_id 
            AND campaign_id = p_campaign_id
        ), 0),
        'total_duration', COALESCE((
            SELECT SUM(duration) 
            FROM calls 
            WHERE organization_id = p_organization_id 
            AND campaign_id = p_campaign_id
        ), 0),
        'avg_duration', COALESCE((
            SELECT AVG(duration) 
            FROM calls 
            WHERE organization_id = p_organization_id 
            AND campaign_id = p_campaign_id 
            AND duration > 0
        ), 0),
        'intent_identified', COALESCE((
            SELECT COUNT(*) 
            FROM calls 
            WHERE organization_id = p_organization_id 
            AND campaign_id = p_campaign_id 
            AND intent_identified = true
        ), 0),
        'transfers_completed', COALESCE((
            SELECT COUNT(*) 
            FROM calls 
            WHERE organization_id = p_organization_id 
            AND campaign_id = p_campaign_id 
            AND transfer_status = 'completed'
        ), 0)
    ) INTO result;
    
    RETURN result;
END;
$$;

-- Grant execute permissions
GRANT EXECUTE ON FUNCTION get_campaign_progress_aggregates(UUID, UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION get_campaign_progress_aggregates(UUID, UUID) TO anon;
