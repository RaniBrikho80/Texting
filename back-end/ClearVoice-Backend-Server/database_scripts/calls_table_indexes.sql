-- Performance Indexes for the 'calls' Table
-- RUN EACH INDEX SEPARATELY to avoid timeout
-- Copy and run ONE statement at a time in Supabase SQL Editor

-- =====================================================
-- INDEX 1: Organization + Created At (MOST IMPORTANT)
-- Run this one first - it helps the most queries
-- =====================================================
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_calls_org_created_at 
ON calls (organization_id, created_at DESC);

-- =====================================================
-- INDEX 2: Organization + Status (for active call monitoring)
-- =====================================================
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_calls_org_status 
ON calls (organization_id, status);

-- =====================================================
-- INDEX 3: Status + Created At (for background cleanup)
-- =====================================================
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_calls_status_created_at 
ON calls (status, created_at DESC);

-- =====================================================
-- INDEX 4: Campaign + Created At (for campaign queries)
-- =====================================================
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_calls_campaign_created_at 
ON calls (campaign_id, created_at DESC) 
WHERE campaign_id IS NOT NULL;

-- =====================================================
-- INDEX 5: Call SID lookup (for webhooks)
-- =====================================================
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_calls_call_sid 
ON calls (call_sid) 
WHERE call_sid IS NOT NULL;

-- =====================================================
-- AFTER ALL INDEXES: Update query planner statistics
-- =====================================================
ANALYZE calls;
