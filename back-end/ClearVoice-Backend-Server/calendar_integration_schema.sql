-- Calendar Integration System Schema
-- Tables for Google Calendar, Outlook, and Calendly integrations
-- Run this in Supabase SQL Editor

-- 1. Calendar Integrations table (stores OAuth credentials and settings)
CREATE TABLE IF NOT EXISTS calendar_integrations (
    id SERIAL PRIMARY KEY,
    organization_id UUID NOT NULL,
    platform VARCHAR(50) NOT NULL CHECK (platform IN ('google', 'outlook', 'calendly')),
    user_id UUID NOT NULL, -- User who connected the calendar
    display_name VARCHAR(255) NOT NULL,
    email VARCHAR(255),
    
    -- OAuth credentials (encrypted)
    access_token TEXT,
    refresh_token TEXT,
    token_expires_at TIMESTAMP WITH TIME ZONE,
    
    -- Platform-specific settings
    calendar_id VARCHAR(255), -- Google/Outlook calendar ID, Calendly user URI
    webhook_url TEXT, -- For platform webhooks
    webhook_secret TEXT, -- For webhook validation
    
    -- Sync settings
    sync_enabled BOOLEAN DEFAULT true,
    sync_direction VARCHAR(20) DEFAULT 'bidirectional' CHECK (sync_direction IN ('inbound', 'outbound', 'bidirectional')),
    last_sync_at TIMESTAMP WITH TIME ZONE,
    
    -- Metadata
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    
    -- Constraints
    UNIQUE(organization_id, platform, email)
);

-- 2. Calendar Events table (synced events from external calendars)
CREATE TABLE IF NOT EXISTS calendar_events (
    id SERIAL PRIMARY KEY,
    integration_id INTEGER NOT NULL REFERENCES calendar_integrations(id) ON DELETE CASCADE,
    organization_id UUID NOT NULL,
    
    -- External platform identifiers
    external_event_id VARCHAR(500) NOT NULL,
    platform VARCHAR(50) NOT NULL,
    
    -- Event details
    title VARCHAR(500) NOT NULL,
    description TEXT,
    start_time TIMESTAMP WITH TIME ZONE NOT NULL,
    end_time TIMESTAMP WITH TIME ZONE NOT NULL,
    timezone VARCHAR(100),
    location TEXT,
    
    -- Attendees
    attendees JSONB DEFAULT '[]'::jsonb,
    organizer_email VARCHAR(255),
    
    -- Status and metadata
    status VARCHAR(50) DEFAULT 'confirmed' CHECK (status IN ('confirmed', 'tentative', 'cancelled')),
    is_all_day BOOLEAN DEFAULT false,
    recurring_pattern JSONB, -- Store recurrence rules
    
    -- AI Scheduler integration
    ai_scheduler_id INTEGER, -- Reference to ai_scheduler table when linked
    sync_status VARCHAR(50) DEFAULT 'synced' CHECK (sync_status IN ('synced', 'pending', 'failed', 'conflict')),
    
    -- Metadata
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    last_synced_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    
    -- Constraints
    UNIQUE(integration_id, external_event_id)
);

-- 3. Calendar Sync Logs table (audit trail for sync operations)
CREATE TABLE IF NOT EXISTS calendar_sync_logs (
    id SERIAL PRIMARY KEY,
    integration_id INTEGER NOT NULL REFERENCES calendar_integrations(id) ON DELETE CASCADE,
    organization_id UUID NOT NULL,
    
    -- Sync details
    sync_type VARCHAR(50) NOT NULL CHECK (sync_type IN ('full_sync', 'incremental', 'webhook', 'manual')),
    direction VARCHAR(20) NOT NULL CHECK (direction IN ('inbound', 'outbound')),
    
    -- Results
    status VARCHAR(50) NOT NULL CHECK (status IN ('success', 'partial', 'failed')),
    events_processed INTEGER DEFAULT 0,
    events_created INTEGER DEFAULT 0,
    events_updated INTEGER DEFAULT 0,
    events_deleted INTEGER DEFAULT 0,
    
    -- Error handling
    error_message TEXT,
    error_details JSONB,
    
    -- Timing
    started_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    completed_at TIMESTAMP WITH TIME ZONE,
    duration_ms INTEGER,
    
    -- Metadata
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- 4. Calendar Conflict Resolution table (handles scheduling conflicts)
CREATE TABLE IF NOT EXISTS calendar_conflicts (
    id SERIAL PRIMARY KEY,
    organization_id UUID NOT NULL,
    ai_scheduler_id INTEGER NOT NULL, -- Reference to ai_scheduler
    integration_id INTEGER NOT NULL REFERENCES calendar_integrations(id),
    
    -- Conflict details
    conflict_type VARCHAR(50) NOT NULL CHECK (conflict_type IN ('time_overlap', 'double_booking', 'availability')),
    conflict_description TEXT NOT NULL,
    
    -- Conflicting events
    external_event_id VARCHAR(500),
    conflicting_events JSONB DEFAULT '[]'::jsonb,
    
    -- Resolution
    resolution_status VARCHAR(50) DEFAULT 'pending' CHECK (resolution_status IN ('pending', 'resolved', 'ignored')),
    resolution_action VARCHAR(100), -- describe what action was taken
    resolved_by UUID, -- user who resolved
    resolved_at TIMESTAMP WITH TIME ZONE,
    
    -- Metadata
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Add indexes for performance
CREATE INDEX IF NOT EXISTS idx_calendar_integrations_org_platform ON calendar_integrations(organization_id, platform);
CREATE INDEX IF NOT EXISTS idx_calendar_events_integration_time ON calendar_events(integration_id, start_time);
CREATE INDEX IF NOT EXISTS idx_calendar_events_org_time ON calendar_events(organization_id, start_time);
CREATE INDEX IF NOT EXISTS idx_calendar_events_ai_scheduler ON calendar_events(ai_scheduler_id);
CREATE INDEX IF NOT EXISTS idx_calendar_sync_logs_integration ON calendar_sync_logs(integration_id, created_at);
CREATE INDEX IF NOT EXISTS idx_calendar_conflicts_org_status ON calendar_conflicts(organization_id, resolution_status);

-- Add updated_at trigger for calendar_integrations
CREATE OR REPLACE FUNCTION update_calendar_integrations_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ language 'plpgsql';

CREATE TRIGGER update_calendar_integrations_updated_at
    BEFORE UPDATE ON calendar_integrations
    FOR EACH ROW
    EXECUTE FUNCTION update_calendar_integrations_updated_at();

-- Add updated_at trigger for calendar_events
CREATE OR REPLACE FUNCTION update_calendar_events_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ language 'plpgsql';

CREATE TRIGGER update_calendar_events_updated_at
    BEFORE UPDATE ON calendar_events
    FOR EACH ROW
    EXECUTE FUNCTION update_calendar_events_updated_at();

-- Add RLS (Row Level Security) policies
ALTER TABLE calendar_integrations ENABLE ROW LEVEL SECURITY;
ALTER TABLE calendar_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE calendar_sync_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE calendar_conflicts ENABLE ROW LEVEL SECURITY;

-- RLS policies will be configured based on your existing auth setup
-- These ensure users can only access their organization's calendar data

COMMENT ON TABLE calendar_integrations IS 'Stores OAuth credentials and settings for external calendar platform integrations';
COMMENT ON TABLE calendar_events IS 'Synced events from external calendar platforms (Google, Outlook, Calendly)';
COMMENT ON TABLE calendar_sync_logs IS 'Audit trail for all calendar synchronization operations';
COMMENT ON TABLE calendar_conflicts IS 'Tracks and manages scheduling conflicts between AI scheduler and external calendars';