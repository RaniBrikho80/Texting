-- ============================================================================
-- PERFORMANCE INDEXES - Production Version (Non-Locking)
-- ============================================================================
-- This version uses CREATE INDEX CONCURRENTLY which doesn't lock the table.
-- 
-- IMPORTANT: Cannot run in Supabase SQL Editor (transaction block error)
-- Must run via direct psql connection:
--
--   psql "postgresql://postgres:[PASSWORD]@db.[PROJECT].supabase.co:5432/postgres"
--
-- Then paste each CREATE INDEX statement ONE AT A TIME.
-- ============================================================================

-- Run these ONE AT A TIME in psql:

CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_calls_status ON calls(status);
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_calls_organization_id ON calls(organization_id);
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_calls_campaign_id ON calls(campaign_id);
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_calls_created_at ON calls(created_at DESC);
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_calls_status_org ON calls(status, organization_id);
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_calls_status_campaign ON calls(status, campaign_id);
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_calls_org_created ON calls(organization_id, created_at DESC);

-- Partial index for active calls (most critical for performance)
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_calls_status_active ON calls(status) WHERE status IN ('initiated', 'ringing', 'in-progress');

-- Notifications
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_notifications_organization_id ON notifications(organization_id);
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_notifications_created_at ON notifications(created_at DESC);
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_notifications_org_created ON notifications(organization_id, created_at DESC);
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_notifications_is_read ON notifications(is_read) WHERE is_read = false;

-- Phone numbers
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_phone_numbers_organization_id ON phone_numbers(organization_id);
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_phone_numbers_phone_number ON phone_numbers(phone_number);
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_phone_numbers_status ON phone_numbers(status);

-- Receptionist configs
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_receptionist_configs_phone_number_id ON receptionist_configs(phone_number_id);
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_receptionist_configs_organization_id ON receptionist_configs(organization_id);

-- User sessions
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_user_sessions_user_id ON user_sessions(user_id);
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_user_sessions_expires_at ON user_sessions(expires_at);

-- Softphone extensions
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_softphone_extensions_organization_id ON softphone_extensions(organization_id);
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_softphone_extensions_status ON softphone_extensions(status);

-- After all indexes are created, run:
ANALYZE calls;
ANALYZE notifications;
ANALYZE phone_numbers;
ANALYZE receptionist_configs;
ANALYZE user_sessions;
ANALYZE softphone_extensions;
