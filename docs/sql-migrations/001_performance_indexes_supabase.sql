-- ============================================================================
-- PERFORMANCE INDEXES - Supabase SQL Editor Version
-- ============================================================================
-- This version uses regular CREATE INDEX (not CONCURRENTLY) so it works
-- in the Supabase SQL Editor.
--
-- IMPORTANT: This will briefly lock tables during index creation.
-- For production with active traffic, use 001_performance_indexes_production.sql
-- via direct psql connection instead.
--
-- Run this in: Supabase Dashboard -> SQL Editor
-- Estimated time: 1-3 minutes
-- ============================================================================

-- ============================================================================
-- CALLS TABLE INDEXES (Critical for active call queries)
-- ============================================================================

CREATE INDEX IF NOT EXISTS idx_calls_status 
ON calls(status);

CREATE INDEX IF NOT EXISTS idx_calls_organization_id 
ON calls(organization_id);

CREATE INDEX IF NOT EXISTS idx_calls_campaign_id 
ON calls(campaign_id);

CREATE INDEX IF NOT EXISTS idx_calls_created_at 
ON calls(created_at DESC);

CREATE INDEX IF NOT EXISTS idx_calls_status_org 
ON calls(status, organization_id);

CREATE INDEX IF NOT EXISTS idx_calls_status_campaign 
ON calls(status, campaign_id);

CREATE INDEX IF NOT EXISTS idx_calls_org_created 
ON calls(organization_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_calls_status_active 
ON calls(status) WHERE status IN ('initiated', 'ringing', 'in-progress');

-- ============================================================================
-- NOTIFICATIONS TABLE INDEXES
-- ============================================================================

CREATE INDEX IF NOT EXISTS idx_notifications_organization_id 
ON notifications(organization_id);

CREATE INDEX IF NOT EXISTS idx_notifications_created_at 
ON notifications(created_at DESC);

CREATE INDEX IF NOT EXISTS idx_notifications_org_created 
ON notifications(organization_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_notifications_is_read 
ON notifications(is_read) WHERE is_read = false;

-- ============================================================================
-- PHONE_NUMBERS TABLE INDEXES
-- ============================================================================

CREATE INDEX IF NOT EXISTS idx_phone_numbers_organization_id 
ON phone_numbers(organization_id);

CREATE INDEX IF NOT EXISTS idx_phone_numbers_phone_number 
ON phone_numbers(phone_number);

CREATE INDEX IF NOT EXISTS idx_phone_numbers_status 
ON phone_numbers(status);

-- ============================================================================
-- RECEPTIONIST_CONFIGS TABLE INDEXES
-- ============================================================================

CREATE INDEX IF NOT EXISTS idx_receptionist_configs_phone_number_id 
ON receptionist_configs(phone_number_id);

CREATE INDEX IF NOT EXISTS idx_receptionist_configs_organization_id 
ON receptionist_configs(organization_id);

-- ============================================================================
-- USER_SESSIONS TABLE INDEXES
-- ============================================================================

CREATE INDEX IF NOT EXISTS idx_user_sessions_user_id 
ON user_sessions(user_id);

CREATE INDEX IF NOT EXISTS idx_user_sessions_expires_at 
ON user_sessions(expires_at);

CREATE INDEX IF NOT EXISTS idx_user_sessions_active 
ON user_sessions(expires_at) WHERE expires_at > NOW();

-- ============================================================================
-- SOFTPHONE_EXTENSIONS TABLE INDEXES
-- ============================================================================

CREATE INDEX IF NOT EXISTS idx_softphone_extensions_organization_id 
ON softphone_extensions(organization_id);

CREATE INDEX IF NOT EXISTS idx_softphone_extensions_status 
ON softphone_extensions(status);

-- ============================================================================
-- UPDATE STATISTICS
-- ============================================================================

ANALYZE calls;
ANALYZE notifications;
ANALYZE phone_numbers;
ANALYZE receptionist_configs;
ANALYZE user_sessions;
ANALYZE softphone_extensions;

-- ============================================================================
-- VERIFICATION (Run separately to check indexes were created)
-- ============================================================================
-- SELECT indexname, tablename FROM pg_indexes 
-- WHERE schemaname = 'public' 
-- AND indexname LIKE 'idx_%'
-- ORDER BY tablename, indexname;
