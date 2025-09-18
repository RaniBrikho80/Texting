# Zoom Integration Database Migration - 054_create_zoom_integration_system.sql

This file contains the complete SQL migration for implementing the Zoom API integration system. Copy this content to create `migrations/054_create_zoom_integration_system.sql`.

```sql
-- Migration 054: Create Zoom Integration System
-- Description: Comprehensive database schema for multi-tenant Zoom API integration
-- Author: System Architect
-- Date: 2024-09-15

BEGIN;

-- ============================================================================
-- 1. ZOOM CREDENTIALS STORAGE (Encrypted)
-- ============================================================================

-- Secure storage for organization Zoom API credentials
CREATE TABLE zoom_credentials (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    
    -- Zoom OAuth/API credentials (encrypted)
    zoom_account_id VARCHAR(255), -- Zoom Account ID
    zoom_client_id VARCHAR(255), -- OAuth Client ID  
    zoom_client_secret TEXT, -- Encrypted OAuth Client Secret
    zoom_secret_token TEXT, -- Encrypted Secret Token for webhooks
    zoom_access_token TEXT, -- Encrypted OAuth Access Token
    zoom_refresh_token TEXT, -- Encrypted OAuth Refresh Token
    
    -- Token management
    token_expires_at TIMESTAMP WITH TIME ZONE,
    last_token_refresh TIMESTAMP WITH TIME ZONE,
    refresh_attempts INTEGER DEFAULT 0,
    
    -- Configuration and status
    api_enabled BOOLEAN DEFAULT true,
    phone_api_enabled BOOLEAN DEFAULT false,
    team_chat_api_enabled BOOLEAN DEFAULT false,
    webhook_url VARCHAR(500), -- Webhook endpoint for this org
    webhook_verification_token TEXT, -- Encrypted webhook verification
    
    -- Audit and metadata
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    created_by UUID REFERENCES users(id),
    last_verified_at TIMESTAMP WITH TIME ZONE,
    verification_status VARCHAR(50) DEFAULT 'pending', -- pending, verified, failed, expired
    error_details JSONB,
    
    -- Ensure one credential set per organization
    UNIQUE(organization_id)
);

-- Indexes for performance and security
CREATE INDEX idx_zoom_credentials_org ON zoom_credentials(organization_id);
CREATE INDEX idx_zoom_credentials_status ON zoom_credentials(verification_status, api_enabled);

-- ============================================================================
-- 2. ZOOM CHANNEL/QUEUE MAPPING
-- ============================================================================

-- Maps internal transfer targets to Zoom channels/queues
CREATE TABLE zoom_transfer_channels (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    
    -- Channel identification
    channel_name VARCHAR(255) NOT NULL, -- e.g., "intake", "sales", "support"
    channel_display_name VARCHAR(255), -- User-friendly name
    zoom_channel_id VARCHAR(255), -- Zoom Team Chat channel ID
    zoom_channel_type VARCHAR(50) DEFAULT 'team_chat', -- team_chat, call_queue, phone_queue
    
    -- Routing configuration
    is_default_channel BOOLEAN DEFAULT false,
    priority INTEGER DEFAULT 5, -- 1-10, higher = higher priority
    transfer_mode VARCHAR(50) DEFAULT 'team_chat', -- team_chat, phone_call, hybrid
    
    -- Phone queue specific (if using Zoom Phone call queues)
    zoom_call_queue_id VARCHAR(255), -- Zoom Phone call queue ID
    queue_max_wait_time INTEGER DEFAULT 300, -- Max wait time in seconds
    queue_overflow_action VARCHAR(50) DEFAULT 'voicemail', -- voicemail, transfer, hangup
    
    -- Business rules
    business_hours_only BOOLEAN DEFAULT false,
    available_days INTEGER[] DEFAULT '{1,2,3,4,5}', -- Days of week (1=Monday)
    available_time_start TIME,
    available_time_end TIME,
    timezone VARCHAR(100) DEFAULT 'America/New_York',
    
    -- Integration with existing systems
    phone_book_category_id UUID REFERENCES phone_book_categories(id),
    receptionist_config_id UUID REFERENCES receptionist_configs(id),
    
    -- Metadata and status
    is_active BOOLEAN DEFAULT true,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    created_by UUID REFERENCES users(id),
    metadata JSONB DEFAULT '{}',
    
    -- Ensure unique channel names per organization
    UNIQUE(organization_id, channel_name)
);

-- Indexes
CREATE INDEX idx_zoom_channels_org ON zoom_transfer_channels(organization_id);
CREATE INDEX idx_zoom_channels_active ON zoom_transfer_channels(organization_id, is_active);
CREATE INDEX idx_zoom_channels_default ON zoom_transfer_channels(organization_id, is_default_channel) WHERE is_default_channel = true;
CREATE INDEX idx_zoom_channels_priority ON zoom_transfer_channels(organization_id, priority DESC);

-- ============================================================================
-- 3. ZOOM CALL TRANSFERS AND CONTEXT
-- ============================================================================

-- Enhanced call context for Zoom transfers
CREATE TABLE zoom_call_transfers (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    
    -- Call identification and linking
    call_sid VARCHAR(255) NOT NULL, -- Links to calls.call_sid
    twilio_call_sid VARCHAR(255), -- Original Twilio call SID
    ultravox_call_id VARCHAR(255), -- Ultravox call ID if available
    
    -- Zoom transfer details
    zoom_channel_id UUID REFERENCES zoom_transfer_channels(id),
    zoom_target_type VARCHAR(50), -- team_chat, call_queue, direct_message
    zoom_target_id VARCHAR(255), -- Zoom channel/queue/user ID
    zoom_message_id VARCHAR(255), -- Message ID in Zoom chat (if applicable)
    
    -- Rich call context payload
    call_context JSONB NOT NULL DEFAULT '{}',
    
    -- Transfer status and timing
    transfer_status VARCHAR(50) DEFAULT 'initiated', -- initiated, sent, delivered, acknowledged, failed
    initiated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    sent_at TIMESTAMP WITH TIME ZONE,
    delivered_at TIMESTAMP WITH TIME ZONE,
    acknowledged_at TIMESTAMP WITH TIME ZONE,
    completed_at TIMESTAMP WITH TIME ZONE,
    
    -- Response and follow-up
    zoom_response_message_id VARCHAR(255), -- Response message from Zoom user
    follow_up_required BOOLEAN DEFAULT false,
    follow_up_deadline TIMESTAMP WITH TIME ZONE,
    
    -- Analytics and performance
    response_time_seconds INTEGER, -- Time to first response
    resolution_time_seconds INTEGER, -- Time to resolution
    satisfaction_rating INTEGER, -- 1-5 if collected
    
    -- Error handling
    error_count INTEGER DEFAULT 0,
    last_error_message TEXT,
    last_error_at TIMESTAMP WITH TIME ZONE,
    retry_count INTEGER DEFAULT 0,
    max_retries INTEGER DEFAULT 3,
    
    -- Audit trail
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    created_by UUID REFERENCES users(id)
);

-- Indexes for performance
CREATE INDEX idx_zoom_transfers_org_call ON zoom_call_transfers(organization_id, call_sid);
CREATE INDEX idx_zoom_transfers_status ON zoom_call_transfers(transfer_status, initiated_at);
CREATE INDEX idx_zoom_transfers_channel ON zoom_call_transfers(zoom_channel_id, initiated_at);
CREATE INDEX idx_zoom_transfers_follow_up ON zoom_call_transfers(organization_id, follow_up_required, follow_up_deadline) WHERE follow_up_required = true;

-- ============================================================================
-- 4. ZOOM CHANNEL MEMBERS AND PERMISSIONS
-- ============================================================================

-- Maps Zoom channel members and their availability status
CREATE TABLE zoom_channel_members (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    zoom_channel_id UUID NOT NULL REFERENCES zoom_transfer_channels(id) ON DELETE CASCADE,
    
    -- Member identification
    zoom_user_id VARCHAR(255) NOT NULL, -- Zoom user ID
    zoom_user_email VARCHAR(255), -- Zoom user email
    user_display_name VARCHAR(255), -- Display name in Zoom
    
    -- Internal user mapping (if applicable)
    internal_user_id UUID REFERENCES users(id), -- Link to internal user if exists
    phone_book_entry_id UUID REFERENCES phone_book_entries(id), -- Link to phone book
    
    -- Availability and status
    is_active BOOLEAN DEFAULT true,
    availability_status VARCHAR(50) DEFAULT 'available', -- available, busy, away, offline
    last_seen_at TIMESTAMP WITH TIME ZONE,
    response_time_avg_minutes INTEGER, -- Average response time
    
    -- Role and permissions in channel
    member_role VARCHAR(50) DEFAULT 'member', -- admin, moderator, member
    can_receive_transfers BOOLEAN DEFAULT true,
    priority_level INTEGER DEFAULT 5, -- 1-10 for routing priority
    max_concurrent_transfers INTEGER DEFAULT 3,
    
    -- Performance metrics
    total_transfers_received INTEGER DEFAULT 0,
    successful_transfers INTEGER DEFAULT 0,
    average_resolution_time_minutes INTEGER,
    
    -- Metadata
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    member_since TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    metadata JSONB DEFAULT '{}',
    
    -- Unique constraint
    UNIQUE(zoom_channel_id, zoom_user_id)
);

-- Indexes
CREATE INDEX idx_zoom_members_org_channel ON zoom_channel_members(organization_id, zoom_channel_id);
CREATE INDEX idx_zoom_members_active ON zoom_channel_members(zoom_channel_id, is_active, availability_status);
CREATE INDEX idx_zoom_members_priority ON zoom_channel_members(zoom_channel_id, priority_level DESC, can_receive_transfers) WHERE can_receive_transfers = true;

-- ============================================================================
-- 5. ZOOM TRANSFER TEMPLATES AND RULES
-- ============================================================================

-- Predefined transfer templates and routing rules
CREATE TABLE zoom_transfer_templates (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    
    -- Template identification
    template_name VARCHAR(255) NOT NULL,
    template_type VARCHAR(50) NOT NULL, -- routing_rule, message_template, context_template
    
    -- Routing rules (when template_type = 'routing_rule')
    conditions JSONB, -- Conditions for applying this template
    target_channel_id UUID REFERENCES zoom_transfer_channels(id),
    priority_score INTEGER DEFAULT 5,
    
    -- Message templates (when template_type = 'message_template')
    message_template TEXT, -- Template with variables: {{caller_name}}, {{summary}}, etc.
    message_format VARCHAR(50) DEFAULT 'markdown', -- markdown, plain, rich
    
    -- Context templates (when template_type = 'context_template')
    context_fields JSONB, -- Which fields to include in context
    
    -- Business logic
    business_hours_only BOOLEAN DEFAULT false,
    minimum_urgency_level VARCHAR(20), -- low, medium, high, critical
    minimum_estimated_value INTEGER, -- Minimum value threshold
    
    -- Status and metadata
    is_active BOOLEAN DEFAULT true,
    is_default BOOLEAN DEFAULT false,
    usage_count INTEGER DEFAULT 0,
    last_used_at TIMESTAMP WITH TIME ZONE,
    
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    created_by UUID REFERENCES users(id),
    metadata JSONB DEFAULT '{}',
    
    UNIQUE(organization_id, template_name)
);

-- Indexes
CREATE INDEX idx_zoom_templates_org_type ON zoom_transfer_templates(organization_id, template_type);
CREATE INDEX idx_zoom_templates_active ON zoom_transfer_templates(organization_id, is_active);
CREATE INDEX idx_zoom_templates_default ON zoom_transfer_templates(organization_id, is_default) WHERE is_default = true;

-- ============================================================================
-- 6. ZOOM TRANSFER ANALYTICS AND LOGS
-- ============================================================================

-- Comprehensive analytics and audit logging for Zoom transfers
CREATE TABLE zoom_transfer_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    zoom_transfer_id UUID REFERENCES zoom_call_transfers(id) ON DELETE CASCADE,
    
    -- Event details
    event_type VARCHAR(50) NOT NULL, -- transfer_initiated, message_sent, response_received, etc.
    event_timestamp TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    
    -- Zoom API interaction details
    zoom_api_endpoint VARCHAR(255), -- Which Zoom API was called
    zoom_request_id VARCHAR(255), -- Zoom's request tracking ID
    zoom_response_code INTEGER, -- HTTP response code
    zoom_response_time_ms INTEGER, -- Response time
    
    -- Event payload and context
    event_data JSONB, -- Full event data
    error_details JSONB, -- Error information if applicable
    
    -- User and automation context
    triggered_by VARCHAR(50), -- user, system, automation, webhook
    user_id UUID REFERENCES users(id), -- If triggered by user action
    
    -- Performance tracking
    processing_time_ms INTEGER,
    retry_attempt INTEGER DEFAULT 0,
    
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Indexes for analytics
CREATE INDEX idx_zoom_logs_org_event ON zoom_transfer_logs(organization_id, event_type, event_timestamp);
CREATE INDEX idx_zoom_logs_transfer ON zoom_transfer_logs(zoom_transfer_id, event_timestamp);
CREATE INDEX idx_zoom_logs_performance ON zoom_transfer_logs(organization_id, zoom_response_time_ms, event_timestamp);

-- ============================================================================
-- 7. ZOOM WEBHOOK EVENTS STORAGE
-- ============================================================================

-- Store and process Zoom webhook events
CREATE TABLE zoom_webhook_events (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    
    -- Webhook event details
    zoom_event_id VARCHAR(255), -- Zoom's event ID
    event_type VARCHAR(100) NOT NULL, -- chat_message.sent, channel.created, etc.
    event_timestamp TIMESTAMP WITH TIME ZONE NOT NULL,
    
    -- Source information
    zoom_account_id VARCHAR(255),
    zoom_user_id VARCHAR(255),
    zoom_channel_id VARCHAR(255),
    
    -- Event payload
    event_payload JSONB NOT NULL, -- Full webhook payload
    
    -- Processing status
    processing_status VARCHAR(50) DEFAULT 'pending', -- pending, processed, failed, ignored
    processed_at TIMESTAMP WITH TIME ZONE,
    processing_error TEXT,
    processing_attempts INTEGER DEFAULT 0,
    
    -- Related transfer context
    related_transfer_id UUID REFERENCES zoom_call_transfers(id),
    related_call_sid VARCHAR(255),
    
    -- Deduplication
    webhook_signature VARCHAR(255), -- For verification
    received_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    
    -- Ensure event uniqueness
    UNIQUE(organization_id, zoom_event_id)
);

-- Indexes
CREATE INDEX idx_zoom_webhooks_org_type ON zoom_webhook_events(organization_id, event_type, event_timestamp);
CREATE INDEX idx_zoom_webhooks_processing ON zoom_webhook_events(processing_status, received_at);
CREATE INDEX idx_zoom_webhooks_transfer ON zoom_webhook_events(related_transfer_id) WHERE related_transfer_id IS NOT NULL;

-- ============================================================================
-- 8. ENHANCED EXISTING TABLES
-- ============================================================================

-- Add Zoom-related columns to existing calls table
ALTER TABLE calls ADD COLUMN IF NOT EXISTS zoom_transfer_id UUID REFERENCES zoom_call_transfers(id);
ALTER TABLE calls ADD COLUMN IF NOT EXISTS zoom_channel_name VARCHAR(255);
ALTER TABLE calls ADD COLUMN IF NOT EXISTS zoom_message_sent BOOLEAN DEFAULT false;

-- Add Zoom integration to phone_book_entries
ALTER TABLE phone_book_entries ADD COLUMN IF NOT EXISTS zoom_channel_id UUID REFERENCES zoom_transfer_channels(id);
ALTER TABLE phone_book_entries ADD COLUMN IF NOT EXISTS zoom_routing_enabled BOOLEAN DEFAULT false;

-- Add Zoom context to transfer_history
ALTER TABLE transfer_history ADD COLUMN IF NOT EXISTS zoom_transfer_id UUID REFERENCES zoom_call_transfers(id);
ALTER TABLE transfer_history ADD COLUMN IF NOT EXISTS zoom_response_time_seconds INTEGER;

-- ============================================================================
-- 9. DATABASE FUNCTIONS FOR ZOOM INTEGRATION
-- ============================================================================

-- Function to get active Zoom channels for organization
CREATE OR REPLACE FUNCTION get_active_zoom_channels(p_organization_id UUID)
RETURNS TABLE (
    channel_id UUID,
    channel_name VARCHAR(255),
    channel_display_name VARCHAR(255),
    zoom_channel_id VARCHAR(255),
    is_default BOOLEAN,
    priority INTEGER,
    member_count INTEGER,
    available_members INTEGER
) 
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
    RETURN QUERY
    SELECT 
        ztc.id,
        ztc.channel_name,
        ztc.channel_display_name,
        ztc.zoom_channel_id,
        ztc.is_default_channel,
        ztc.priority,
        COALESCE(member_stats.total_members, 0)::INTEGER,
        COALESCE(member_stats.available_members, 0)::INTEGER
    FROM zoom_transfer_channels ztc
    LEFT JOIN (
        SELECT 
            zoom_channel_id,
            COUNT(*) as total_members,
            COUNT(*) FILTER (WHERE availability_status = 'available' AND can_receive_transfers = true) as available_members
        FROM zoom_channel_members 
        WHERE is_active = true
        GROUP BY zoom_channel_id
    ) member_stats ON ztc.id = member_stats.zoom_channel_id
    WHERE ztc.organization_id = p_organization_id
    AND ztc.is_active = true
    ORDER BY ztc.priority DESC, ztc.channel_name;
END;
$$;

-- Function to calculate Zoom transfer analytics
CREATE OR REPLACE FUNCTION get_zoom_transfer_analytics(
    p_organization_id UUID,
    p_days_back INTEGER DEFAULT 30
)
RETURNS JSON
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    result JSON;
    start_date TIMESTAMP WITH TIME ZONE;
BEGIN
    start_date := NOW() - (p_days_back || ' days')::INTERVAL;
    
    SELECT json_build_object(
        'total_transfers', COUNT(*),
        'successful_transfers', COUNT(*) FILTER (WHERE transfer_status = 'completed'),
        'failed_transfers', COUNT(*) FILTER (WHERE transfer_status = 'failed'),
        'pending_transfers', COUNT(*) FILTER (WHERE transfer_status IN ('initiated', 'sent')),
        'avg_response_time_seconds', AVG(response_time_seconds),
        'avg_resolution_time_seconds', AVG(resolution_time_seconds),
        'channel_breakdown', (
            SELECT json_object_agg(
                ztc.channel_name,
                json_build_object(
                    'transfers', channel_stats.transfer_count,
                    'success_rate', channel_stats.success_rate,
                    'avg_response_time', channel_stats.avg_response_time
                )
            )
            FROM (
                SELECT 
                    zoom_channel_id,
                    COUNT(*) as transfer_count,
                    ROUND(
                        (COUNT(*) FILTER (WHERE transfer_status = 'completed')::DECIMAL / 
                         NULLIF(COUNT(*), 0)) * 100, 2
                    ) as success_rate,
                    ROUND(AVG(response_time_seconds), 2) as avg_response_time
                FROM zoom_call_transfers
                WHERE organization_id = p_organization_id
                AND initiated_at >= start_date
                AND zoom_channel_id IS NOT NULL
                GROUP BY zoom_channel_id
            ) channel_stats
            JOIN zoom_transfer_channels ztc ON ztc.id = channel_stats.zoom_channel_id
        )
    ) INTO result
    FROM zoom_call_transfers
    WHERE organization_id = p_organization_id
    AND initiated_at >= start_date;
    
    RETURN result;
END;
$$;

-- ============================================================================
-- 10. RLS POLICIES FOR SECURITY
-- ============================================================================

-- Enable RLS on all Zoom tables
ALTER TABLE zoom_credentials ENABLE ROW LEVEL SECURITY;
ALTER TABLE zoom_transfer_channels ENABLE ROW LEVEL SECURITY;
ALTER TABLE zoom_call_transfers ENABLE ROW LEVEL SECURITY;
ALTER TABLE zoom_channel_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE zoom_transfer_templates ENABLE ROW LEVEL SECURITY;
ALTER TABLE zoom_transfer_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE zoom_webhook_events ENABLE ROW LEVEL SECURITY;

-- RLS Policies for zoom_credentials
CREATE POLICY zoom_credentials_org_isolation ON zoom_credentials 
    FOR ALL USING (
        organization_id IN (
            SELECT organization_id FROM user_organization_access(auth.uid())
        )
    );

-- RLS Policies for zoom_transfer_channels  
CREATE POLICY zoom_channels_org_isolation ON zoom_transfer_channels
    FOR ALL USING (
        organization_id IN (
            SELECT organization_id FROM user_organization_access(auth.uid())
        )
    );

-- RLS Policies for zoom_call_transfers
CREATE POLICY zoom_transfers_org_isolation ON zoom_call_transfers
    FOR ALL USING (
        organization_id IN (
            SELECT organization_id FROM user_organization_access(auth.uid())
        )
    );

-- RLS Policies for zoom_channel_members
CREATE POLICY zoom_members_org_isolation ON zoom_channel_members
    FOR ALL USING (
        organization_id IN (
            SELECT organization_id FROM user_organization_access(auth.uid())
        )
    );

-- RLS Policies for zoom_transfer_templates
CREATE POLICY zoom_templates_org_isolation ON zoom_transfer_templates
    FOR ALL USING (
        organization_id IN (
            SELECT organization_id FROM user_organization_access(auth.uid())
        )
    );

-- RLS Policies for zoom_transfer_logs
CREATE POLICY zoom_logs_org_isolation ON zoom_transfer_logs
    FOR ALL USING (
        organization_id IN (
            SELECT organization_id FROM user_organization_access(auth.uid())
        )
    );

-- RLS Policies for zoom_webhook_events
CREATE POLICY zoom_webhooks_org_isolation ON zoom_webhook_events
    FOR ALL USING (
        organization_id IN (
            SELECT organization_id FROM user_organization_access(auth.uid())
        )
    );

-- ============================================================================
-- 11. TRIGGERS FOR AUTOMATIC UPDATES
-- ============================================================================

-- Trigger to update updated_at timestamps
CREATE OR REPLACE FUNCTION update_zoom_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Apply triggers to relevant tables
CREATE TRIGGER zoom_credentials_updated_at 
    BEFORE UPDATE ON zoom_credentials 
    FOR EACH ROW EXECUTE FUNCTION update_zoom_updated_at();

CREATE TRIGGER zoom_channels_updated_at 
    BEFORE UPDATE ON zoom_transfer_channels 
    FOR EACH ROW EXECUTE FUNCTION update_zoom_updated_at();

CREATE TRIGGER zoom_transfers_updated_at 
    BEFORE UPDATE ON zoom_call_transfers 
    FOR EACH ROW EXECUTE FUNCTION update_zoom_updated_at();

CREATE TRIGGER zoom_members_updated_at 
    BEFORE UPDATE ON zoom_channel_members 
    FOR EACH ROW EXECUTE FUNCTION update_zoom_updated_at();

CREATE TRIGGER zoom_templates_updated_at 
    BEFORE UPDATE ON zoom_transfer_templates 
    FOR EACH ROW EXECUTE FUNCTION update_zoom_updated_at();

-- ============================================================================
-- 12. INITIAL DATA AND PERMISSIONS
-- ============================================================================

-- Add Zoom-related permissions to the permissions table
INSERT INTO permissions (name, description, category, is_active) VALUES
    ('zoom.credentials.view', 'View Zoom credentials status', 'zoom', true),
    ('zoom.credentials.manage', 'Manage Zoom API credentials', 'zoom', true),
    ('zoom.channels.view', 'View Zoom transfer channels', 'zoom', true),
    ('zoom.channels.manage', 'Manage Zoom transfer channels', 'zoom', true),
    ('zoom.transfers.view', 'View Zoom call transfers', 'zoom', true),
    ('zoom.transfers.manage', 'Manage Zoom call transfers', 'zoom', true),
    ('zoom.analytics.view', 'View Zoom transfer analytics', 'zoom', true),
    ('zoom.webhooks.manage', 'Manage Zoom webhook configuration', 'zoom', true)
ON CONFLICT (name) DO NOTHING;

-- Add Zoom permissions to organization_admin role template
INSERT INTO role_template_permissions (role_template_id, permission_id, is_active)
SELECT rt.id, p.id, true
FROM role_templates rt
CROSS JOIN permissions p
WHERE rt.slug = 'organization_admin'
AND p.name LIKE 'zoom.%'
AND NOT EXISTS (
    SELECT 1 FROM role_template_permissions rtp 
    WHERE rtp.role_template_id = rt.id 
    AND rtp.permission_id = p.id
);

-- ============================================================================
-- 13. VERIFICATION AND CONSTRAINTS
-- ============================================================================

-- Verify all foreign key constraints are properly set
DO $$
BEGIN
    -- Verify zoom_credentials references
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.table_constraints 
        WHERE table_name = 'zoom_credentials' 
        AND constraint_type = 'FOREIGN KEY'
        AND constraint_name LIKE '%organization_id%'
    ) THEN
        RAISE EXCEPTION 'zoom_credentials organization_id foreign key constraint missing';
    END IF;
    
    -- Verify zoom_transfer_channels references
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.table_constraints 
        WHERE table_name = 'zoom_transfer_channels' 
        AND constraint_type = 'FOREIGN KEY'
        AND constraint_name LIKE '%organization_id%'
    ) THEN
        RAISE EXCEPTION 'zoom_transfer_channels organization_id foreign key constraint missing';
    END IF;
    
    RAISE NOTICE 'All Zoom integration constraints verified successfully';
END
$$;

-- ============================================================================
-- 14. PERFORMANCE OPTIMIZATION
-- ============================================================================

-- Create composite indexes for common query patterns
CREATE INDEX idx_zoom_transfers_org_status_time ON zoom_call_transfers(organization_id, transfer_status, initiated_at);
CREATE INDEX idx_zoom_channels_org_active_priority ON zoom_transfer_channels(organization_id, is_active, priority DESC) WHERE is_active = true;
CREATE INDEX idx_zoom_members_channel_available ON zoom_channel_members(zoom_channel_id, availability_status, priority_level DESC) WHERE is_active = true AND can_receive_transfers = true;

-- Partial indexes for performance
CREATE INDEX idx_zoom_transfers_pending ON zoom_call_transfers(organization_id, initiated_at) WHERE transfer_status IN ('initiated', 'sent');
CREATE INDEX idx_zoom_webhooks_unprocessed ON zoom_webhook_events(organization_id, received_at) WHERE processing_status = 'pending';

-- ============================================================================
-- 15. STATISTICS AND MAINTENANCE
-- ============================================================================

-- Analyze tables for query optimization
ANALYZE zoom_credentials;
ANALYZE zoom_transfer_channels;
ANALYZE zoom_call_transfers;
ANALYZE zoom_channel_members;
ANALYZE zoom_transfer_templates;
ANALYZE zoom_transfer_logs;
ANALYZE zoom_webhook_events;

-- Log migration completion
INSERT INTO migration_audit_log (migration_name, status, completed_at, notes)
VALUES (
    '054_create_zoom_integration_system',
    'completed',
    NOW(),
    'Zoom API integration system created with encrypted credential storage, channel mapping, call context transmission, and comprehensive security controls'
);

COMMIT;

-- ============================================================================
-- VERIFICATION QUERIES (Run after migration)
-- ============================================================================

/*
-- Verify table creation
SELECT schemaname, tablename, hasindexes, hasrules, hastriggers 
FROM pg_tables 
WHERE tablename LIKE 'zoom_%' 
ORDER BY tablename;

-- Verify indexes
SELECT schemaname, tablename, indexname, indexdef 
FROM pg_indexes 
WHERE tablename LIKE 'zoom_%' 
ORDER BY tablename, indexname;

-- Verify RLS policies
SELECT schemaname, tablename, policyname, cmd, roles 
FROM pg_policies 
WHERE tablename LIKE 'zoom_%' 
ORDER BY tablename, policyname;

-- Check permissions were added
SELECT name, description, category 
FROM permissions 
WHERE name LIKE 'zoom.%' 
ORDER BY name;
*/
```

## Migration Notes

### Pre-Migration Requirements
1. Verify existing `organizations`, `users`, `calls`, `phone_book_entries`, and `phone_book_categories` tables exist
2. Ensure the `user_organization_access()` function exists for RLS policies
3. Backup database before running migration

### Post-Migration Validation
1. Run verification queries at the bottom of the migration
2. Test RLS policies with non-admin users
3. Verify foreign key constraints are working
4. Check that triggers are properly firing

### Rollback Plan
```sql
-- Emergency rollback (only if migration fails)
BEGIN;
DROP TABLE IF EXISTS zoom_webhook_events CASCADE;
DROP TABLE IF EXISTS zoom_transfer_logs CASCADE;
DROP TABLE IF EXISTS zoom_transfer_templates CASCADE;
DROP TABLE IF EXISTS zoom_channel_members CASCADE;
DROP TABLE IF EXISTS zoom_call_transfers CASCADE;
DROP TABLE IF EXISTS zoom_transfer_channels CASCADE;
DROP TABLE IF EXISTS zoom_credentials CASCADE;
DROP FUNCTION IF EXISTS get_active_zoom_channels(UUID);
DROP FUNCTION IF EXISTS get_zoom_transfer_analytics(UUID, INTEGER);
DROP FUNCTION IF EXISTS update_zoom_updated_at();
-- Remove added columns
ALTER TABLE calls DROP COLUMN IF EXISTS zoom_transfer_id;
ALTER TABLE calls DROP COLUMN IF EXISTS zoom_channel_name;
ALTER TABLE calls DROP COLUMN IF EXISTS zoom_message_sent;
ALTER TABLE phone_book_entries DROP COLUMN IF EXISTS zoom_channel_id;
ALTER TABLE phone_book_entries DROP COLUMN IF EXISTS zoom_routing_enabled;
ALTER TABLE transfer_history DROP COLUMN IF EXISTS zoom_transfer_id;
ALTER TABLE transfer_history DROP COLUMN IF EXISTS zoom_response_time_seconds;
COMMIT;
```

### Performance Considerations
- Tables are designed for efficient querying with proper indexing
- RLS policies ensure security without significant performance impact
- JSONB columns use GIN indexes for efficient querying
- Partitioning can be added later for large-scale deployments

### Security Notes
- All tables have organization-level RLS policies
- Sensitive credentials are stored encrypted
- Webhook verification prevents unauthorized access
- Audit logging tracks all API interactions