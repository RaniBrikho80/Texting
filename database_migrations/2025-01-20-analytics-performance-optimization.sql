-- =====================================================
-- Campaign Analytics Performance Optimization
-- Created: 2025-01-20
-- Purpose: Speed up analytics loading with SQL aggregation
-- =====================================================

-- 1. Create database function for aggregated call outcomes
-- This replaces fetching all call records and processing in JavaScript
CREATE OR REPLACE FUNCTION get_campaign_call_outcomes(
    p_organization_id VARCHAR,
    p_campaign_id VARCHAR
)
RETURNS TABLE (
    status VARCHAR,
    voicemail_detected BOOLEAN,
    count BIGINT
) AS $$
BEGIN
    RETURN QUERY
    SELECT 
        c.status,
        c.voicemail_detected,
        COUNT(*)::BIGINT as count
    FROM calls c
    WHERE c.organization_id = p_organization_id
        AND c.campaign_id = p_campaign_id
    GROUP BY c.status, c.voicemail_detected;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 2. Create indexes for faster campaign analytics queries
-- Index on calls table for campaign filtering
CREATE INDEX IF NOT EXISTS idx_calls_campaign_analytics 
ON calls(organization_id, campaign_id, status, voicemail_detected);

-- Index on leads table for campaign progress queries
CREATE INDEX IF NOT EXISTS idx_leads_campaign_progress 
ON leads(organization_id, campaign_id);

-- Index on potential_deals for AI Success metrics
CREATE INDEX IF NOT EXISTS idx_potential_deals_campaign 
ON potential_deals(organization_id, campaign_id);

-- 3. Add comment for documentation
COMMENT ON FUNCTION get_campaign_call_outcomes IS 
'Aggregates call outcomes by status and voicemail detection for a specific campaign. Used by analytics dashboard for performance optimization.';
