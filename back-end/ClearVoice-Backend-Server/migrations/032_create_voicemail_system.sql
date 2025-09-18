-- Migration: 032_create_voicemail_system.sql
-- Description: Create voicemail system database schema with recordings, transcriptions, and configuration
-- Date: 2025-09-01
-- Author: System Migration

-- Begin transaction for atomicity
BEGIN;

-- =====================================================
-- VOICEMAIL SYSTEM MIGRATION
-- =====================================================
-- This migration adds voicemail functionality to the receptionist system
-- including voicemail storage, transcription, and organization configuration

-- 1. Create voicemails table for storing voicemail messages
CREATE TABLE IF NOT EXISTS voicemails (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    
    -- Caller Information
    caller_phone_number VARCHAR(20) NOT NULL,
    caller_name VARCHAR(255),
    caller_id VARCHAR(50), -- Original Twilio From number
    
    -- Voicemail System Info
    voicemail_number VARCHAR(20) NOT NULL, -- The dedicated voicemail number called
    receptionist_agent_id UUID, -- Which receptionist transferred (FK added conditionally below)
    
    -- Twilio Integration
    twilio_call_sid VARCHAR(50) UNIQUE NOT NULL,
    twilio_recording_sid VARCHAR(50) UNIQUE,
    recording_url TEXT, -- Twilio recording URL
    recording_duration INTEGER, -- Duration from Twilio in seconds
    
    -- File Storage
    audio_file_path TEXT, -- Local/S3 storage path
    audio_file_size BIGINT, -- File size in bytes
    audio_format VARCHAR(10) DEFAULT 'mp3',
    
    -- Transcription (Deepgram)
    transcription TEXT,
    transcription_confidence DECIMAL(5,4), -- Deepgram confidence score (0-1)
    transcription_status VARCHAR(20) DEFAULT 'pending'
        CHECK (transcription_status IN ('pending', 'processing', 'completed', 'failed', 'skipped')),
    transcription_error TEXT, -- Error message if transcription fails
    deepgram_request_id VARCHAR(100), -- Deepgram request tracking
    
    -- Management
    status VARCHAR(20) DEFAULT 'new'
        CHECK (status IN ('new', 'listened', 'archived', 'deleted')),
    priority VARCHAR(10) DEFAULT 'normal'
        CHECK (priority IN ('low', 'normal', 'high', 'urgent')),
    
    -- Metadata and Tracking
    metadata JSONB DEFAULT '{}',
    tags TEXT[], -- Searchable tags
    
    -- Timestamps
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW(),
    listened_at TIMESTAMPTZ,
    listened_by UUID REFERENCES users(id),
    archived_at TIMESTAMPTZ,
    archived_by UUID REFERENCES users(id)
);

-- 2. Add voicemail-related columns to receptionist_configs
ALTER TABLE receptionist_configs
ADD COLUMN IF NOT EXISTS voicemail_enabled BOOLEAN DEFAULT false,
ADD COLUMN IF NOT EXISTS voicemail_number VARCHAR(20),
ADD COLUMN IF NOT EXISTS voicemail_greeting TEXT DEFAULT 'Please leave your message after the tone, and we will get back to you as soon as possible.',
ADD COLUMN IF NOT EXISTS voicemail_max_duration INTEGER DEFAULT 180; -- 3 minutes max

-- 3. Add voicemail columns to organizations table
ALTER TABLE organizations
ADD COLUMN IF NOT EXISTS default_voicemail_number VARCHAR(20) UNIQUE,
ADD COLUMN IF NOT EXISTS voicemail_settings JSONB DEFAULT '{}';

-- 4. Add conditional foreign key constraint for ai_agents
DO $$
BEGIN
    -- Check if ai_agents table exists and has id column
    IF EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_name = 'ai_agents' AND column_name = 'id'
    ) THEN
        ALTER TABLE voicemails
        ADD CONSTRAINT fk_voicemails_receptionist_agent
        FOREIGN KEY (receptionist_agent_id)
        REFERENCES ai_agents(id) ON DELETE SET NULL;
    END IF;
END $$;

-- 5. Create indexes for performance
CREATE INDEX IF NOT EXISTS idx_voicemails_organization_id ON voicemails(organization_id);
CREATE INDEX IF NOT EXISTS idx_voicemails_created_at ON voicemails(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_voicemails_status ON voicemails(status);
CREATE INDEX IF NOT EXISTS idx_voicemails_caller_phone ON voicemails(caller_phone_number);
CREATE INDEX IF NOT EXISTS idx_voicemails_twilio_call_sid ON voicemails(twilio_call_sid);
CREATE INDEX IF NOT EXISTS idx_voicemails_transcription_status ON voicemails(transcription_status);
CREATE INDEX IF NOT EXISTS idx_voicemails_priority ON voicemails(priority);
CREATE INDEX IF NOT EXISTS idx_voicemails_listened_by ON voicemails(listened_by);
CREATE INDEX IF NOT EXISTS idx_voicemails_receptionist_agent ON voicemails(receptionist_agent_id);

-- 6. Create full-text search index for transcriptions
CREATE INDEX IF NOT EXISTS idx_voicemails_transcription_search
ON voicemails USING gin(to_tsvector('english', transcription));

-- 7. Create composite indexes for common queries
CREATE INDEX IF NOT EXISTS idx_voicemails_org_status_created ON voicemails(organization_id, status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_voicemails_org_priority_created ON voicemails(organization_id, priority, created_at DESC);

-- 8. Enable RLS for voicemails table
ALTER TABLE voicemails ENABLE ROW LEVEL SECURITY;

-- 9. Create RLS policies for voicemails

-- Service role bypass for voicemails
CREATE POLICY "voicemails_service_role_all" ON voicemails
FOR ALL
TO service_role
USING (true)
WITH CHECK (true);

-- Organization members can access voicemails for their organization
CREATE POLICY "voicemails_organization_access" ON voicemails
FOR ALL
TO authenticated
USING (
    organization_id IN (
        SELECT ur.organization_id
        FROM user_roles ur
        WHERE ur.user_id = auth.uid()
        AND ur.is_active = true
    )
)
WITH CHECK (
    organization_id IN (
        SELECT ur.organization_id
        FROM user_roles ur
        WHERE ur.user_id = auth.uid()
        AND ur.is_active = true
    )
);

-- 10. Grant permissions
GRANT ALL ON voicemails TO service_role;
GRANT SELECT, INSERT, UPDATE ON voicemails TO authenticated;

-- 11. Create updated_at trigger for voicemails
CREATE OR REPLACE FUNCTION update_voicemails_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER update_voicemails_updated_at
    BEFORE UPDATE ON voicemails
    FOR EACH ROW
    EXECUTE FUNCTION update_voicemails_updated_at();

-- 12. Create function to get organization voicemail settings
CREATE OR REPLACE FUNCTION get_organization_voicemail_settings(org_id UUID)
RETURNS TABLE (
    voicemail_enabled BOOLEAN,
    voicemail_number VARCHAR(20),
    voicemail_greeting TEXT,
    max_duration INTEGER
) AS $$
BEGIN
    RETURN QUERY
    SELECT
        rc.voicemail_enabled,
        rc.voicemail_number,
        rc.voicemail_greeting,
        rc.voicemail_max_duration
    FROM receptionist_configs rc
    WHERE rc.organization_id = org_id
    AND rc.voicemail_enabled = true
    LIMIT 1;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 13. Create function to provision voicemail number for organization
CREATE OR REPLACE FUNCTION provision_voicemail_number(org_id UUID, phone_number VARCHAR(20))
RETURNS BOOLEAN AS $$
BEGIN
    -- Update organization's default voicemail number
    UPDATE organizations
    SET default_voicemail_number = phone_number,
        voicemail_settings = COALESCE(voicemail_settings, '{}') || jsonb_build_object('provisioned_at', NOW())
    WHERE id = org_id;
    
    -- Update receptionist configs to use this number
    UPDATE receptionist_configs
    SET voicemail_number = phone_number,
        voicemail_enabled = true
    WHERE organization_id = org_id;
    
    RETURN true;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 14. Create function to mark voicemail as listened
CREATE OR REPLACE FUNCTION mark_voicemail_listened(voicemail_id UUID, user_id UUID)
RETURNS BOOLEAN AS $$
DECLARE
    voicemail_org_id UUID;
    user_has_access BOOLEAN := false;
BEGIN
    -- Get voicemail organization
    SELECT organization_id INTO voicemail_org_id
    FROM voicemails
    WHERE id = voicemail_id;
    
    IF voicemail_org_id IS NULL THEN
        RETURN false;
    END IF;
    
    -- Check if user has access to this organization
    SELECT EXISTS(
        SELECT 1 FROM user_roles ur
        WHERE ur.user_id = user_id
        AND ur.organization_id = voicemail_org_id
        AND ur.is_active = true
    ) INTO user_has_access;
    
    IF NOT user_has_access THEN
        RETURN false;
    END IF;
    
    -- Update voicemail status
    UPDATE voicemails
    SET status = 'listened',
        listened_at = NOW(),
        listened_by = user_id,
        updated_at = NOW()
    WHERE id = voicemail_id
    AND status = 'new';
    
    RETURN FOUND;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 15. Create function to search voicemails by transcription
CREATE OR REPLACE FUNCTION search_voicemails(
    org_id UUID,
    search_term TEXT,
    max_results INTEGER DEFAULT 50
)
RETURNS TABLE (
    id UUID,
    caller_phone_number VARCHAR(20),
    transcription TEXT,
    created_at TIMESTAMPTZ,
    status VARCHAR(20),
    recording_duration INTEGER
) AS $$
BEGIN
    RETURN QUERY
    SELECT
        v.id,
        v.caller_phone_number,
        v.transcription,
        v.created_at,
        v.status,
        v.recording_duration
    FROM voicemails v
    WHERE v.organization_id = org_id
    AND v.transcription IS NOT NULL
    AND to_tsvector('english', v.transcription) @@ plainto_tsquery('english', search_term)
    ORDER BY v.created_at DESC
    LIMIT max_results;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 16. Add constraints for data integrity
ALTER TABLE voicemails
ADD CONSTRAINT chk_voicemails_recording_duration_positive 
CHECK (recording_duration IS NULL OR recording_duration >= 0);

ALTER TABLE voicemails
ADD CONSTRAINT chk_voicemails_audio_file_size_positive 
CHECK (audio_file_size IS NULL OR audio_file_size >= 0);

ALTER TABLE voicemails
ADD CONSTRAINT chk_voicemails_transcription_confidence_range 
CHECK (transcription_confidence IS NULL OR (transcription_confidence >= 0 AND transcription_confidence <= 1));

ALTER TABLE receptionist_configs
ADD CONSTRAINT chk_receptionist_voicemail_max_duration_positive 
CHECK (voicemail_max_duration IS NULL OR voicemail_max_duration > 0);

-- 17. Add comments for documentation
COMMENT ON TABLE voicemails IS 'Stores voicemail messages with recordings, transcriptions, and metadata for organization AI receptionist system';
COMMENT ON COLUMN voicemails.caller_phone_number IS 'Phone number of the caller who left the voicemail';
COMMENT ON COLUMN voicemails.voicemail_number IS 'Dedicated organization voicemail number that was called';
COMMENT ON COLUMN voicemails.twilio_call_sid IS 'Unique Twilio call identifier for tracking';
COMMENT ON COLUMN voicemails.transcription_confidence IS 'Deepgram transcription confidence score (0-1)';
COMMENT ON COLUMN voicemails.metadata IS 'Additional metadata including caller context, transfer reason, etc.';
COMMENT ON COLUMN voicemails.tags IS 'Searchable tags for categorization and filtering';
COMMENT ON COLUMN receptionist_configs.voicemail_enabled IS 'Whether voicemail feature is enabled for this receptionist';
COMMENT ON COLUMN receptionist_configs.voicemail_greeting IS 'Custom greeting message played before voicemail recording';
COMMENT ON COLUMN receptionist_configs.voicemail_max_duration IS 'Maximum recording duration in seconds';
COMMENT ON COLUMN organizations.default_voicemail_number IS 'Dedicated phone number for organization voicemails';
COMMENT ON COLUMN organizations.voicemail_settings IS 'JSON configuration for voicemail system preferences';

-- 18. Create view for voicemail dashboard summary
CREATE OR REPLACE VIEW voicemail_summary AS
SELECT
    v.organization_id,
    COUNT(*) as total_voicemails,
    COUNT(*) FILTER (WHERE v.status = 'new') as new_voicemails,
    COUNT(*) FILTER (WHERE v.status = 'listened') as listened_voicemails,
    COUNT(*) FILTER (WHERE v.status = 'archived') as archived_voicemails,
    COUNT(*) FILTER (WHERE v.transcription_status = 'completed') as transcribed_voicemails,
    AVG(v.recording_duration) as avg_duration,
    MAX(v.created_at) as latest_voicemail,
    COUNT(*) FILTER (WHERE v.created_at > NOW() - INTERVAL '24 hours') as voicemails_today,
    COUNT(*) FILTER (WHERE v.created_at > NOW() - INTERVAL '7 days') as voicemails_this_week
FROM voicemails v
WHERE v.status != 'deleted'
GROUP BY v.organization_id;

COMMENT ON VIEW voicemail_summary IS 'Summary statistics for organization voicemail dashboard';

-- 19. Grant permissions on new functions and view
GRANT EXECUTE ON FUNCTION get_organization_voicemail_settings(UUID) TO service_role, authenticated;
GRANT EXECUTE ON FUNCTION provision_voicemail_number(UUID, VARCHAR) TO service_role;
GRANT EXECUTE ON FUNCTION mark_voicemail_listened(UUID, UUID) TO service_role, authenticated;
GRANT EXECUTE ON FUNCTION search_voicemails(UUID, TEXT, INTEGER) TO service_role, authenticated;
GRANT SELECT ON voicemail_summary TO service_role, authenticated;

-- 20. Create notification trigger for new voicemails (if notification system exists)
CREATE OR REPLACE FUNCTION notify_new_voicemail()
RETURNS TRIGGER AS $$
BEGIN
    -- Insert notification for new voicemail (if notification system exists)
    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'notifications') THEN
        INSERT INTO notifications (
            organization_id,
            notification_type_id,
            title,
            message,
            data,
            created_at
        )
        SELECT
            NEW.organization_id,
            nt.id,
            'New Voicemail Received',
            'You have received a new voicemail from ' || NEW.caller_phone_number,
            jsonb_build_object(
                'voicemail_id', NEW.id,
                'caller_phone', NEW.caller_phone_number,
                'duration', NEW.recording_duration,
                'voicemail_number', NEW.voicemail_number
            ),
            NOW()
        FROM notification_types nt
        WHERE nt.type = 'voicemail'
        LIMIT 1;
    END IF;
    
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trigger_notify_new_voicemail
    AFTER INSERT ON voicemails
    FOR EACH ROW
    EXECUTE FUNCTION notify_new_voicemail();

-- Verification queries
DO $$
BEGIN
    RAISE NOTICE 'Voicemail system migration completed successfully!';
    RAISE NOTICE 'Created voicemails table with full schema';
    RAISE NOTICE 'Added voicemail configuration to receptionist_configs and organizations tables';
    RAISE NOTICE 'Created indexes, RLS policies, and helper functions';
    RAISE NOTICE 'Added notification integration and data integrity constraints';
    RAISE NOTICE 'Foreign key constraints added conditionally based on existing tables';
END $$;

COMMIT;

-- Rollback instructions (commented out - uncomment if rollback is needed)
/*
-- ROLLBACK SCRIPT - ONLY RUN IF MIGRATION NEEDS TO BE REVERSED
-- WARNING: This will remove all voicemail data and configuration

BEGIN;

-- Drop triggers
DROP TRIGGER IF EXISTS trigger_notify_new_voicemail ON voicemails;
DROP TRIGGER IF EXISTS update_voicemails_updated_at ON voicemails;

-- Drop functions
DROP FUNCTION IF EXISTS notify_new_voicemail();
DROP FUNCTION IF EXISTS update_voicemails_updated_at();
DROP FUNCTION IF EXISTS search_voicemails(UUID, TEXT, INTEGER);
DROP FUNCTION IF EXISTS mark_voicemail_listened(UUID, UUID);
DROP FUNCTION IF EXISTS provision_voicemail_number(UUID, VARCHAR);
DROP FUNCTION IF EXISTS get_organization_voicemail_settings(UUID);

-- Drop view
DROP VIEW IF EXISTS voicemail_summary;

-- Remove columns from existing tables
ALTER TABLE organizations 
DROP COLUMN IF EXISTS default_voicemail_number,
DROP COLUMN IF EXISTS voicemail_settings;

ALTER TABLE receptionist_configs
DROP COLUMN IF EXISTS voicemail_enabled,
DROP COLUMN IF EXISTS voicemail_number,
DROP COLUMN IF EXISTS voicemail_greeting,
DROP COLUMN IF EXISTS voicemail_max_duration;

-- Drop table
DROP TABLE IF EXISTS voicemails CASCADE;

COMMIT;
*/