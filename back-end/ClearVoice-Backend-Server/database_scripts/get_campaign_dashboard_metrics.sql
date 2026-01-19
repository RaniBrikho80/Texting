-- get_campaign_dashboard_metrics.sql
-- Optimized RPC function for campaign dashboard metrics
-- Replaces 70+ sequential queries with single database-level aggregation
-- Install: Execute this SQL in Supabase SQL Editor

CREATE OR REPLACE FUNCTION public.get_campaign_dashboard_metrics(
  p_org_id uuid,
  p_campaign_id uuid,
  p_start_ts timestamptz DEFAULT NULL,
  p_end_ts timestamptz DEFAULT NULL
)
RETURNS TABLE (
  total_calls bigint,
  intent_identified bigint,
  transfers_completed bigint,
  avg_duration_sec numeric,
  total_leads bigint,
  leads_contacted bigint,
  leads_completed bigint,
  leads_suppressed bigint,
  leads_remaining bigint,
  leads_awaiting_retry bigint
)
LANGUAGE sql
SECURITY DEFINER
AS $$
  WITH calls_filtered AS (
    SELECT 
      duration_seconds,
      intent_identified,
      transfer_status
    FROM calls
    WHERE organization_id = p_org_id
      AND campaign_id = p_campaign_id
      AND (p_start_ts IS NULL OR created_at >= p_start_ts)
      AND (p_end_ts IS NULL OR created_at <= p_end_ts)
  ),
  calls_agg AS (
    SELECT
      COUNT(*) AS total_calls,
      COUNT(*) FILTER (WHERE intent_identified = true) AS intent_identified,
      COUNT(*) FILTER (WHERE transfer_status = 'completed') AS transfers_completed,
      COALESCE(AVG(duration_seconds) FILTER (WHERE duration_seconds IS NOT NULL), 0) AS avg_duration_sec
    FROM calls_filtered
  ),
  leads_agg AS (
    SELECT
      COUNT(*) AS total_leads,
      COUNT(*) FILTER (WHERE campaign_attempts > 0) AS leads_contacted,
      COUNT(*) FILTER (WHERE campaign_disposition_id IS NOT NULL) AS leads_completed,
      COUNT(*) FILTER (WHERE is_suppressed = true) AS leads_suppressed,
      COUNT(*) FILTER (WHERE campaign_attempts > 0 AND campaign_disposition_id IS NULL AND is_suppressed = false) AS leads_awaiting_retry,
      COUNT(*) FILTER (WHERE campaign_attempts = 0 AND is_suppressed = false) AS leads_remaining
    FROM leads
    WHERE organization_id = p_org_id
      AND campaign_id = p_campaign_id
  )
  SELECT
    c.total_calls,
    c.intent_identified,
    c.transfers_completed,
    c.avg_duration_sec,
    l.total_leads,
    l.leads_contacted,
    l.leads_completed,
    l.leads_suppressed,
    l.leads_remaining,
    l.leads_awaiting_retry
  FROM calls_agg c, leads_agg l;
$$;

COMMENT ON FUNCTION public.get_campaign_dashboard_metrics IS 
'Optimized campaign dashboard metrics aggregation. Replaces 70+ sequential queries with single database call.
Returns: total_calls, intent_identified, transfers_completed, avg_duration_sec, lead counts.
Performance: Uses FILTER clauses for efficient conditional counting without subqueries.';

GRANT EXECUTE ON FUNCTION public.get_campaign_dashboard_metrics TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_campaign_dashboard_metrics TO service_role;
