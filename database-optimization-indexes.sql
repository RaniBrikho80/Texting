-- ==========================================
-- CALL HISTORY PERFORMANCE OPTIMIZATION
-- Database Index Recommendations
-- ==========================================
-- 
-- PURPOSE: Optimize Call History queries for organizations with 10,000+ calls
-- EXPECTED IMPROVEMENT: 10-100x faster query performance
--
-- INSTRUCTIONS:
-- 1. Open Supabase SQL Editor
-- 2. Run these statements one at a time
-- 3. Monitor index creation progress (large tables may take a few minutes)
-- 4. Test query performance after each index is created
--
-- ==========================================

-- Index 1: Primary Call History Query (organization_id + created_at DESC)
-- Optimizes: Main call history listing with pagination and date sorting
-- Query Pattern: WHERE organization_id = X ORDER BY created_at DESC
CREATE INDEX IF NOT EXISTS idx_calls_org_created_desc 
ON calls (organization_id, created_at DESC);

-- Index 2: Stats Query - Status Filtering
-- Optimizes: Counting completed/failed/busy calls by organization
-- Query Pattern: WHERE organization_id = X AND status IN ('completed', 'failed', 'busy')
CREATE INDEX IF NOT EXISTS idx_calls_org_status 
ON calls (organization_id, status);

-- Index 3: Stats Query - Transfer Status
-- Optimizes: Counting transferred calls and transfer rates
-- Query Pattern: WHERE organization_id = X AND transfer_status = 'completed'
CREATE INDEX IF NOT EXISTS idx_calls_org_transfer_status 
ON calls (organization_id, transfer_status);

-- Index 4: Campaign Calls Lookup
-- Optimizes: JOIN queries fetching campaign information
-- Query Pattern: WHERE campaign_id IN (...)
CREATE INDEX IF NOT EXISTS idx_calls_campaign_id 
ON calls (campaign_id) WHERE campaign_id IS NOT NULL;

-- Index 5: Lead Calls Lookup
-- Optimizes: JOIN queries fetching lead information
-- Query Pattern: WHERE lead_id IN (...)
CREATE INDEX IF NOT EXISTS idx_calls_lead_id 
ON calls (lead_id) WHERE lead_id IS NOT NULL;

-- Index 6: Phone Book Lookup
-- Optimizes: JOIN queries fetching phone book entries
-- Query Pattern: WHERE phone_book_entry_used IN (...)
CREATE INDEX IF NOT EXISTS idx_calls_phone_book_entry 
ON calls (phone_book_entry_used) WHERE phone_book_entry_used IS NOT NULL;

-- Index 7: Date Range Queries (Stats Aggregation)
-- Optimizes: Stats queries with date filters
-- Query Pattern: WHERE organization_id = X AND created_at BETWEEN start AND end
CREATE INDEX IF NOT EXISTS idx_calls_org_created_range 
ON calls (organization_id, created_at);

-- Index 8: Campaign Success Stats
-- Optimizes: Campaign success rate calculations
-- Query Pattern: WHERE organization_id = X AND campaign_success IS NOT NULL
CREATE INDEX IF NOT EXISTS idx_calls_org_campaign_success 
ON calls (organization_id, campaign_success) 
WHERE campaign_success IS NOT NULL;

-- Index 9: Duration Stats (Non-Zero)
-- Optimizes: Duration aggregations (AVG, SUM)
-- Query Pattern: WHERE organization_id = X AND duration > 0
CREATE INDEX IF NOT EXISTS idx_calls_org_duration 
ON calls (organization_id, duration) 
WHERE duration > 0;

-- Index 10: Search Optimization - Phone Number
-- Optimizes: Searching calls by phone number
-- Query Pattern: WHERE organization_id = X AND to_number LIKE '%search%'
CREATE INDEX IF NOT EXISTS idx_calls_org_to_number 
ON calls (organization_id, to_number);

-- Index 11: Ultravox Call ID Lookup
-- Optimizes: Single call retrieval by ultravox_call_id
-- Query Pattern: WHERE ultravox_call_id = X
CREATE INDEX IF NOT EXISTS idx_calls_ultravox_id 
ON calls (ultravox_call_id) WHERE ultravox_call_id IS NOT NULL;

-- Index 12: Twilio Call SID Lookup
-- Optimizes: Single call retrieval by call_sid
-- Query Pattern: WHERE call_sid = X
CREATE INDEX IF NOT EXISTS idx_calls_call_sid 
ON calls (call_sid) WHERE call_sid IS NOT NULL;

-- ==========================================
-- VERIFICATION QUERIES
-- ==========================================
-- Run these queries to verify indexes were created successfully:

-- Check all indexes on calls table
SELECT 
    indexname,
    indexdef
FROM pg_indexes 
WHERE schemaname = 'public' 
  AND tablename = 'calls'
ORDER BY indexname;

-- Check index sizes (important for monitoring database size)
SELECT 
    schemaname,
    tablename,
    indexname,
    pg_size_pretty(pg_relation_size(indexrelid)) as index_size
FROM pg_stat_user_indexes
WHERE schemaname = 'public' 
  AND tablename = 'calls'
ORDER BY pg_relation_size(indexrelid) DESC;

-- ==========================================
-- PERFORMANCE TESTING QUERIES
-- ==========================================
-- Run these EXPLAIN ANALYZE queries to verify performance improvements:

-- Test 1: Main Call History Query (should use idx_calls_org_created_desc)
EXPLAIN ANALYZE
SELECT id, call_sid, to_number, duration, created_at, status
FROM calls
WHERE organization_id = 'YOUR_ORG_ID_HERE'
ORDER BY created_at DESC
LIMIT 25;

-- Test 2: Stats Query with Date Range (should use idx_calls_org_created_range)
EXPLAIN ANALYZE
SELECT COUNT(*), AVG(duration)
FROM calls
WHERE organization_id = 'YOUR_ORG_ID_HERE'
  AND created_at >= NOW() - INTERVAL '30 days';

-- Test 3: Campaign JOIN Query (should use idx_calls_campaign_id)
EXPLAIN ANALYZE
SELECT c.id, c.to_number, camp.name
FROM calls c
LEFT JOIN campaigns camp ON c.campaign_id = camp.id
WHERE c.organization_id = 'YOUR_ORG_ID_HERE'
ORDER BY c.created_at DESC
LIMIT 25;

-- ==========================================
-- MAINTENANCE NOTES
-- ==========================================
-- 
-- Index Maintenance:
-- - PostgreSQL automatically maintains indexes (no manual REBUILD needed)
-- - Indexes increase write time slightly but dramatically improve read performance
-- - Monitor index sizes periodically using the verification queries above
-- - Consider dropping unused indexes if they grow too large
--
-- Expected Index Sizes (for 30,000 calls):
-- - Each index: ~500KB - 2MB
-- - Total additional storage: ~10-20MB
--
-- Performance Expectations:
-- - Call History listing: 1000ms → 50ms (20x faster)
-- - Stats aggregation: 2000ms → 100ms (20x faster)
-- - Single call lookup: 500ms → 5ms (100x faster)
-- - JOIN queries: 3000ms → 200ms (15x faster)
--
-- ==========================================
