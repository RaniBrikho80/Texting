-- ============================================================================
-- LOJIQ AI - PERFORMANCE INDEXES MIGRATION
-- ============================================================================
-- 
-- PURPOSE: Fix statement timeouts and slow queries in production
-- 
-- ISSUE: Multiple database queries are timing out (error 57014) causing:
--   - "Error checking organization call limit: Failed to count organization calls"
--   - "_getActiveCounts took 200-9000ms" (should be <50ms)
--   - "canceling statement due to statement timeout" on notifications, reporting
--
-- RUN THIS IN: Supabase SQL Editor (Dashboard > SQL Editor)
-- ESTIMATED TIME: 2-5 minutes (depending on table sizes)
-- 
-- ============================================================================

-- ============================================================================
-- SECTION 1: CALLS TABLE INDEXES (CRITICAL - Highest Impact)
-- ============================================================================
-- These indexes fix the most frequent timeout errors

-- Index for active call status queries (used by UnifiedConcurrencyManager._getActiveCounts)
-- This is called on EVERY call attempt and must be fast
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_calls_status_active 
ON calls (status) 
WHERE status IN ('initiated', 'ringing', 'in-progress');

-- Index for organization-scoped queries with status filtering
-- Used by: checkOrganizationCallLimit, campaign queries, reporting
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_calls_org_status 
ON calls (organization_id, status);

-- Index for monthly call counting (checkOrganizationCallLimit)
-- Uses created_at range filtering with organization scope
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_calls_org_created_at 
ON calls (organization_id, created_at DESC);

-- Index for campaign-level queries
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_calls_campaign_status 
ON calls (campaign_id, status);

-- Composite index for the most common query pattern in _getActiveCounts
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_calls_status_org_campaign 
ON calls (status, organization_id, campaign_id) 
WHERE status IN ('initiated', 'ringing', 'in-progress');

-- Index for talk time metrics queries (duration-based reporting)
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_calls_org_duration 
ON calls (organization_id, created_at DESC) 
WHERE duration > 0;

-- ============================================================================
-- SECTION 2: NOTIFICATIONS TABLE INDEXES
-- ============================================================================
-- Fix: "Failed to get notifications: canceling statement due to statement timeout"

-- Primary query pattern: org-scoped, ordered by created_at
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_notifications_org_created 
ON notifications (organization_id, created_at DESC);

-- Filter by status (read/unread)
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_notifications_org_status 
ON notifications (organization_id, status);

-- Filter by user for user-specific notifications
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_notifications_user_created 
ON notifications (user_id, created_at DESC) 
WHERE user_id IS NOT NULL;

-- Composite for common query: org + status + expiry check
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_notifications_org_status_expires 
ON notifications (organization_id, status, expires_at);

-- ============================================================================
-- SECTION 3: PHONE_NUMBERS TABLE INDEXES
-- ============================================================================
-- Fix: TwilioSyncWorker performance and foreign key lookups

-- Organization-scoped phone number queries
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_phone_numbers_org 
ON phone_numbers (organization_id);

-- Phone number lookup by number (for deduplication during sync)
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_phone_numbers_number 
ON phone_numbers (phone_number);

-- ============================================================================
-- SECTION 4: RECEPTIONIST_CONFIGS TABLE INDEXES
-- ============================================================================
-- Fix: Foreign key constraint checking performance

-- Index for foreign key lookups from phone_numbers
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_receptionist_configs_phone 
ON receptionist_configs (phone_number_id) 
WHERE phone_number_id IS NOT NULL;

-- Organization-scoped receptionist queries
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_receptionist_configs_org 
ON receptionist_configs (organization_id);

-- ============================================================================
-- SECTION 5: USER_SESSIONS TABLE INDEXES
-- ============================================================================
-- Fix: Online users metrics performance

-- Active sessions by organization
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_user_sessions_org_active 
ON user_sessions (organization_id, last_activity DESC) 
WHERE is_active = true;

-- ============================================================================
-- SECTION 6: SOFTPHONE_EXTENSIONS TABLE INDEXES
-- ============================================================================
-- Fix: Phone agent status queries

-- Organization status queries for available/busy agents
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_softphone_extensions_org_status 
ON softphone_extensions (organization_id, status);

-- ============================================================================
-- SECTION 7: ANALYZE TABLES (Update Statistics)
-- ============================================================================
-- Run ANALYZE to update planner statistics after creating indexes

ANALYZE calls;
ANALYZE notifications;
ANALYZE phone_numbers;
ANALYZE receptionist_configs;
ANALYZE user_sessions;
ANALYZE softphone_extensions;

-- ============================================================================
-- VERIFICATION QUERIES
-- ============================================================================
-- Run these after the migration to verify indexes were created:
/*
SELECT 
    schemaname,
    tablename,
    indexname,
    indexdef
FROM pg_indexes
WHERE tablename IN ('calls', 'notifications', 'phone_numbers', 'receptionist_configs', 'user_sessions', 'softphone_extensions')
AND indexname LIKE 'idx_%'
ORDER BY tablename, indexname;
*/

-- Test the critical query performance:
/*
EXPLAIN ANALYZE
SELECT id, organization_id, campaign_id, ultravox_call_id, status
FROM calls
WHERE status IN ('initiated', 'ringing', 'in-progress');
*/

-- ============================================================================
-- ROLLBACK (If needed)
-- ============================================================================
-- Uncomment and run if you need to remove these indexes:
/*
DROP INDEX CONCURRENTLY IF EXISTS idx_calls_status_active;
DROP INDEX CONCURRENTLY IF EXISTS idx_calls_org_status;
DROP INDEX CONCURRENTLY IF EXISTS idx_calls_org_created_at;
DROP INDEX CONCURRENTLY IF EXISTS idx_calls_campaign_status;
DROP INDEX CONCURRENTLY IF EXISTS idx_calls_status_org_campaign;
DROP INDEX CONCURRENTLY IF EXISTS idx_calls_org_duration;
DROP INDEX CONCURRENTLY IF EXISTS idx_notifications_org_created;
DROP INDEX CONCURRENTLY IF EXISTS idx_notifications_org_status;
DROP INDEX CONCURRENTLY IF EXISTS idx_notifications_user_created;
DROP INDEX CONCURRENTLY IF EXISTS idx_notifications_org_status_expires;
DROP INDEX CONCURRENTLY IF EXISTS idx_phone_numbers_org;
DROP INDEX CONCURRENTLY IF EXISTS idx_phone_numbers_number;
DROP INDEX CONCURRENTLY IF EXISTS idx_receptionist_configs_phone;
DROP INDEX CONCURRENTLY IF EXISTS idx_receptionist_configs_org;
DROP INDEX CONCURRENTLY IF EXISTS idx_user_sessions_org_active;
DROP INDEX CONCURRENTLY IF EXISTS idx_softphone_extensions_org_status;
*/
