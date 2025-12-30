-- ============================================================================
-- CRITICAL QUERY INDEXES - Based on Index Advisor Recommendations
-- ============================================================================
-- This migration targets the specific slow queries identified in production.
-- Run in Supabase SQL Editor (uses regular CREATE INDEX).
--
-- Expected improvements:
-- - Query #1 (calls ORDER BY created_at): 90,216 → 20,230 cost (78% reduction)
-- - Query #3 (calls org+date range): 31,553 → 644 cost (98% reduction)
-- - Query #8 (usage_records date range): 28,244 → 101 cost (99% reduction)
-- - Query #13 (calls org+duration+date): 19,371 → 653 cost (97% reduction)
--
-- Run time: ~2-3 minutes
-- ============================================================================

-- ============================================================================
-- CALLS TABLE - Primary index on created_at (addresses queries #1, #2, #3, #13)
-- ============================================================================

-- Simple created_at index for ORDER BY and date range queries
CREATE INDEX IF NOT EXISTS idx_calls_created_at 
ON calls(created_at);

-- Composite index for organization + date range queries (most common pattern)
CREATE INDEX IF NOT EXISTS idx_calls_org_created_at 
ON calls(organization_id, created_at);

-- Composite index for organization + campaign queries (#4, #12)
CREATE INDEX IF NOT EXISTS idx_calls_org_campaign 
ON calls(organization_id, campaign_id);

-- ============================================================================
-- USAGE_RECORDS TABLE - Query #8 (204ms avg, 2551 calls)
-- ============================================================================

-- Date range index for billing/usage queries
CREATE INDEX IF NOT EXISTS idx_usage_records_created_at 
ON usage_records(created_at);

-- Organization + date for org-scoped usage queries
CREATE INDEX IF NOT EXISTS idx_usage_records_org_created 
ON usage_records(organization_id, created_at);

-- ============================================================================
-- LEADS TABLE - Query #5 (28ms avg, 33250 calls)
-- ============================================================================

-- Composite index for organization + campaign queries
CREATE INDEX IF NOT EXISTS idx_leads_org_campaign 
ON leads(organization_id, campaign_id);

-- ============================================================================
-- UPDATE QUERY PLANNER STATISTICS
-- ============================================================================

ANALYZE calls;
ANALYZE usage_records;
ANALYZE leads;

-- ============================================================================
-- VERIFICATION - Run this separately to confirm indexes were created
-- ============================================================================
-- SELECT indexname, tablename, indexdef 
-- FROM pg_indexes 
-- WHERE schemaname = 'public' 
-- AND indexname IN (
--     'idx_calls_created_at',
--     'idx_calls_org_created_at', 
--     'idx_calls_org_campaign',
--     'idx_usage_records_created_at',
--     'idx_usage_records_org_created',
--     'idx_leads_org_campaign'
-- )
-- ORDER BY tablename, indexname;
