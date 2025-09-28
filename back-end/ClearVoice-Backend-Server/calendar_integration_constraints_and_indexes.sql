-- Additional Database Constraints and Indexes for Calendar Integration System
-- Run this in Supabase SQL Editor AFTER the main schema has been created
-- This adds missing foreign key constraints and performance indexes

-- ===========================================================================
-- FOREIGN KEY CONSTRAINTS
-- ===========================================================================

-- Add foreign key constraint for organization_id in calendar_integrations
-- (Assuming you have an organizations table with id column)
ALTER TABLE calendar_integrations 
ADD CONSTRAINT fk_calendar_integrations_organization 
FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE;

-- Add foreign key constraint for user_id in calendar_integrations
-- (Assuming you have a users table or auth.users with id column)
-- Note: Adjust table name based on your actual users table structure
ALTER TABLE calendar_integrations 
ADD CONSTRAINT fk_calendar_integrations_user 
FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;

-- Add foreign key constraint for organization_id in calendar_events
ALTER TABLE calendar_events 
ADD CONSTRAINT fk_calendar_events_organization 
FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE;

-- Add foreign key constraint for ai_scheduler_id in calendar_events
-- (Assuming you have an ai_scheduler table with scheduler_id as primary key)
ALTER TABLE calendar_events 
ADD CONSTRAINT fk_calendar_events_ai_scheduler 
FOREIGN KEY (ai_scheduler_id) REFERENCES ai_scheduler(scheduler_id) ON DELETE SET NULL;

-- Add foreign key constraint for organization_id in calendar_sync_logs
ALTER TABLE calendar_sync_logs 
ADD CONSTRAINT fk_calendar_sync_logs_organization 
FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE;

-- Add foreign key constraint for organization_id in calendar_conflicts
ALTER TABLE calendar_conflicts 
ADD CONSTRAINT fk_calendar_conflicts_organization 
FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE;

-- Add foreign key constraint for ai_scheduler_id in calendar_conflicts
ALTER TABLE calendar_conflicts 
ADD CONSTRAINT fk_calendar_conflicts_ai_scheduler 
FOREIGN KEY (ai_scheduler_id) REFERENCES ai_scheduler(scheduler_id) ON DELETE CASCADE;

-- Add foreign key constraint for resolved_by in calendar_conflicts
ALTER TABLE calendar_conflicts 
ADD CONSTRAINT fk_calendar_conflicts_resolved_by 
FOREIGN KEY (resolved_by) REFERENCES auth.users(id) ON DELETE SET NULL;

-- ===========================================================================
-- ADDITIONAL PERFORMANCE INDEXES
-- ===========================================================================

-- Indexes for calendar_integrations table
CREATE INDEX IF NOT EXISTS idx_calendar_integrations_user_id 
ON calendar_integrations(user_id);

CREATE INDEX IF NOT EXISTS idx_calendar_integrations_platform_enabled 
ON calendar_integrations(platform, sync_enabled);

CREATE INDEX IF NOT EXISTS idx_calendar_integrations_last_sync 
ON calendar_integrations(last_sync_at) WHERE last_sync_at IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_calendar_integrations_email 
ON calendar_integrations(email) WHERE email IS NOT NULL;

-- Indexes for calendar_events table
CREATE INDEX IF NOT EXISTS idx_calendar_events_external_id 
ON calendar_events(external_event_id);

CREATE INDEX IF NOT EXISTS idx_calendar_events_platform_status 
ON calendar_events(platform, status);

CREATE INDEX IF NOT EXISTS idx_calendar_events_time_range 
ON calendar_events(start_time, end_time);

CREATE INDEX IF NOT EXISTS idx_calendar_events_organizer 
ON calendar_events(organizer_email) WHERE organizer_email IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_calendar_events_sync_status 
ON calendar_events(sync_status) WHERE sync_status != 'synced';

CREATE INDEX IF NOT EXISTS idx_calendar_events_attendees 
ON calendar_events USING GIN(attendees) WHERE jsonb_array_length(attendees) > 0;

-- Indexes for calendar_sync_logs table
CREATE INDEX IF NOT EXISTS idx_calendar_sync_logs_status 
ON calendar_sync_logs(status, created_at);

CREATE INDEX IF NOT EXISTS idx_calendar_sync_logs_sync_type 
ON calendar_sync_logs(sync_type, direction);

CREATE INDEX IF NOT EXISTS idx_calendar_sync_logs_duration 
ON calendar_sync_logs(duration_ms) WHERE duration_ms IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_calendar_sync_logs_errors 
ON calendar_sync_logs(status, error_message) WHERE error_message IS NOT NULL;

-- Indexes for calendar_conflicts table
CREATE INDEX IF NOT EXISTS idx_calendar_conflicts_ai_scheduler 
ON calendar_conflicts(ai_scheduler_id);

CREATE INDEX IF NOT EXISTS idx_calendar_conflicts_type_status 
ON calendar_conflicts(conflict_type, resolution_status);

CREATE INDEX IF NOT EXISTS idx_calendar_conflicts_resolved_by 
ON calendar_conflicts(resolved_by) WHERE resolved_by IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_calendar_conflicts_external_event 
ON calendar_conflicts(external_event_id) WHERE external_event_id IS NOT NULL;

-- ===========================================================================
-- ADDITIONAL DATA VALIDATION CONSTRAINTS
-- ===========================================================================

-- Ensure start_time is before end_time in calendar_events
ALTER TABLE calendar_events 
ADD CONSTRAINT chk_calendar_events_time_order 
CHECK (start_time < end_time);

-- Ensure token_expires_at is in the future when access_token is provided
ALTER TABLE calendar_integrations 
ADD CONSTRAINT chk_calendar_integrations_token_expiry 
CHECK (
    (access_token IS NULL AND token_expires_at IS NULL) OR 
    (access_token IS NOT NULL AND token_expires_at > created_at)
);

-- Ensure sync log duration is reasonable (less than 24 hours = 86400000 ms)
ALTER TABLE calendar_sync_logs 
ADD CONSTRAINT chk_calendar_sync_logs_duration 
CHECK (duration_ms IS NULL OR (duration_ms >= 0 AND duration_ms < 86400000));

-- Ensure events_processed counts are non-negative
ALTER TABLE calendar_sync_logs 
ADD CONSTRAINT chk_calendar_sync_logs_counts 
CHECK (
    events_processed >= 0 AND 
    events_created >= 0 AND 
    events_updated >= 0 AND 
    events_deleted >= 0 AND
    (events_created + events_updated + events_deleted) <= events_processed
);

-- Ensure completed_at is after started_at in sync logs
ALTER TABLE calendar_sync_logs 
ADD CONSTRAINT chk_calendar_sync_logs_completion_time 
CHECK (completed_at IS NULL OR completed_at >= started_at);

-- Ensure resolved_at is after created_at in conflicts
ALTER TABLE calendar_conflicts 
ADD CONSTRAINT chk_calendar_conflicts_resolution_time 
CHECK (resolved_at IS NULL OR resolved_at >= created_at);

-- ===========================================================================
-- PARTIAL INDEXES FOR EFFICIENCY
-- ===========================================================================

-- Index only active integrations
CREATE INDEX IF NOT EXISTS idx_calendar_integrations_active 
ON calendar_integrations(organization_id, platform) 
WHERE sync_enabled = true;

-- Index only upcoming events (next 30 days)
CREATE INDEX IF NOT EXISTS idx_calendar_events_upcoming 
ON calendar_events(organization_id, start_time) 
WHERE start_time > NOW() AND start_time < (NOW() + INTERVAL '30 days');

-- Index only failed sync logs for troubleshooting
CREATE INDEX IF NOT EXISTS idx_calendar_sync_logs_failed 
ON calendar_sync_logs(integration_id, created_at) 
WHERE status = 'failed';

-- Index only unresolved conflicts
CREATE INDEX IF NOT EXISTS idx_calendar_conflicts_unresolved 
ON calendar_conflicts(organization_id, created_at) 
WHERE resolution_status = 'pending';

-- ===========================================================================
-- ADDITIONAL SECURITY ENHANCEMENTS
-- ===========================================================================

-- Add constraint to ensure platform consistency between integrations and events
ALTER TABLE calendar_events 
ADD CONSTRAINT fk_calendar_events_platform_consistency 
FOREIGN KEY (integration_id, platform) 
REFERENCES calendar_integrations(id, platform);

-- ===========================================================================
-- COMMENTS FOR DOCUMENTATION
-- ===========================================================================

COMMENT ON CONSTRAINT fk_calendar_integrations_organization ON calendar_integrations 
IS 'Ensures calendar integrations belong to valid organizations';

COMMENT ON CONSTRAINT fk_calendar_integrations_user ON calendar_integrations 
IS 'Ensures calendar integrations are connected by valid users';

COMMENT ON CONSTRAINT fk_calendar_events_ai_scheduler ON calendar_events 
IS 'Links calendar events to AI scheduler entries when applicable';

COMMENT ON CONSTRAINT chk_calendar_events_time_order ON calendar_events 
IS 'Ensures event start time is before end time';

COMMENT ON CONSTRAINT chk_calendar_integrations_token_expiry ON calendar_integrations 
IS 'Ensures OAuth token expiry time is reasonable when tokens are present';

COMMENT ON INDEX idx_calendar_integrations_active 
IS 'Optimizes queries for active calendar integrations';

COMMENT ON INDEX idx_calendar_events_upcoming 
IS 'Optimizes queries for upcoming calendar events';

COMMENT ON INDEX idx_calendar_conflicts_unresolved 
IS 'Optimizes queries for unresolved scheduling conflicts';

-- ===========================================================================
-- VERIFICATION QUERIES
-- ===========================================================================

-- Run these queries to verify constraints are working:

/*
-- Test data integrity
SELECT 
    table_name,
    constraint_name,
    constraint_type
FROM information_schema.table_constraints 
WHERE table_schema = 'public' 
    AND table_name IN ('calendar_integrations', 'calendar_events', 'calendar_sync_logs', 'calendar_conflicts')
ORDER BY table_name, constraint_type;

-- Test index creation
SELECT 
    schemaname,
    tablename,
    indexname,
    indexdef
FROM pg_indexes 
WHERE tablename IN ('calendar_integrations', 'calendar_events', 'calendar_sync_logs', 'calendar_conflicts')
ORDER BY tablename, indexname;

-- Test foreign key relationships
SELECT 
    tc.table_name, 
    kcu.column_name, 
    ccu.table_name AS foreign_table_name,
    ccu.column_name AS foreign_column_name 
FROM information_schema.table_constraints AS tc 
JOIN information_schema.key_column_usage AS kcu
    ON tc.constraint_name = kcu.constraint_name
JOIN information_schema.constraint_column_usage AS ccu
    ON ccu.constraint_name = tc.constraint_name
WHERE tc.constraint_type = 'FOREIGN KEY' 
    AND tc.table_name IN ('calendar_integrations', 'calendar_events', 'calendar_sync_logs', 'calendar_conflicts');
*/