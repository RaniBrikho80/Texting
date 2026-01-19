-- Performance Indexes for the 'calls' Table
-- Execute these in Supabase SQL Editor to dramatically improve dashboard query performance
-- These indexes are critical for organizations with high call volumes (45,000+ calls)

-- Index 1: Organization + Created At (most important for dashboard queries)
-- Used by: getTalkTimeMetrics, campaign dashboard, reporting endpoints
CREATE INDEX IF NOT EXISTS idx_calls_org_created_at 
ON calls (organization_id, created_at DESC);

-- Index 2: Organization + Status (for active call monitoring)
-- Used by: _monitorCalls, cleanupStaleCalls, active call displays
CREATE INDEX IF NOT EXISTS idx_calls_org_status 
ON calls (organization_id, status);

-- Index 3: Status + Created At (for background cleanup jobs)
-- Used by: cleanupStaleCalls, _monitorCalls
CREATE INDEX IF NOT EXISTS idx_calls_status_created_at 
ON calls (status, created_at DESC);

-- Index 4: Organization + Duration (for talk time metrics filtering)
-- Used by: getTalkTimeMetrics when filtering calls with duration > 0
CREATE INDEX IF NOT EXISTS idx_calls_org_duration 
ON calls (organization_id, duration) 
WHERE duration > 0;

-- Index 5: Campaign ID + Created At (for campaign-specific queries)
-- Used by: campaign dashboard metrics, campaign progress calculations
CREATE INDEX IF NOT EXISTS idx_calls_campaign_created_at 
ON calls (campaign_id, created_at DESC) 
WHERE campaign_id IS NOT NULL;

-- Index 6: Call SID lookup (for individual call operations)
-- Used by: updateCallStatus, call webhooks
CREATE INDEX IF NOT EXISTS idx_calls_call_sid 
ON calls (call_sid) 
WHERE call_sid IS NOT NULL;

-- Optional: Analyze the table after creating indexes to update query planner statistics
ANALYZE calls;
