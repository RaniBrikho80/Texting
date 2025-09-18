-- Migration: 033_add_voicemail_notification_types.sql
-- Description: Add voicemail notification types to the notification system
-- Date: 2025-09-01
-- Author: Voicemail Notification Integration

BEGIN;

-- =====================================================
-- VOICEMAIL NOTIFICATION TYPES MIGRATION
-- =====================================================
-- This migration adds voicemail-specific notification types
-- to integrate with the existing notification system

-- Insert voicemail notification types
INSERT INTO notification_types (name, display_name, description, severity, default_channels, template_subject, template_body, template_variables, is_system_type) VALUES

-- P0 Critical Voicemail Notifications
('voicemail_system_error', 'Voicemail System Error', 'Critical error in voicemail system requiring immediate attention', 'critical', ARRAY['in_app', 'email']::delivery_channel[], 
 'CRITICAL: Voicemail System Error - {{organization_name}}', 
 'A critical error has occurred in the voicemail system: {{error_message}}. Please check system status immediately.', 
 '{"organization_name": "string", "error_message": "string", "error_code": "string", "timestamp": "string"}', true),

-- P1 Important Voicemail Notifications
('new_voicemail_received', 'New Voicemail Received', 'Notification when a new voicemail is recorded and ready for review', 'info', ARRAY['in_app', 'email']::delivery_channel[], 
 'New Voicemail from {{caller_name}} - {{organization_name}}', 
 'You have received a new voicemail from {{caller_name}} ({{caller_phone_number}}) with duration {{duration_minutes}} minutes. {{transcription_preview}}', 
 '{"organization_name": "string", "caller_name": "string", "caller_phone_number": "string", "duration_minutes": "number", "transcription_preview": "string", "voicemail_id": "string", "priority": "string"}', true),

('voicemail_transcription_completed', 'Voicemail Transcription Completed', 'Notification when voicemail transcription is successfully completed', 'success', ARRAY['in_app']::delivery_channel[], 
 'Voicemail Transcription Ready - {{organization_name}}', 
 'Transcription completed for voicemail from {{caller_name}} ({{caller_phone_number}}). Confidence: {{confidence_percentage}}%. {{transcription_preview}}', 
 '{"organization_name": "string", "caller_name": "string", "caller_phone_number": "string", "confidence_percentage": "number", "transcription_preview": "string", "voicemail_id": "string"}', true),

('voicemail_transcription_failed', 'Voicemail Transcription Failed', 'Notification when voicemail transcription fails', 'warning', ARRAY['in_app']::delivery_channel[], 
 'Transcription Failed - {{organization_name}}', 
 'Failed to transcribe voicemail from {{caller_name}} ({{caller_phone_number}}). Reason: {{failure_reason}}. Manual review may be required.', 
 '{"organization_name": "string", "caller_name": "string", "caller_phone_number": "string", "failure_reason": "string", "voicemail_id": "string"}', true),

('high_priority_voicemail', 'High Priority Voicemail', 'Notification for urgent or high-priority voicemails requiring immediate attention', 'warning', ARRAY['in_app', 'email', 'sms']::delivery_channel[], 
 'URGENT: High Priority Voicemail - {{organization_name}}', 
 'URGENT VOICEMAIL: {{caller_name}} ({{caller_phone_number}}) left a high priority message. Duration: {{duration_minutes}} minutes. {{transcription_preview}}', 
 '{"organization_name": "string", "caller_name": "string", "caller_phone_number": "string", "duration_minutes": "number", "transcription_preview": "string", "voicemail_id": "string", "priority_reason": "string"}', true),

-- P2 Informational Voicemail Notifications  
('daily_voicemail_summary', 'Daily Voicemail Summary', 'Daily digest of voicemails received', 'info', ARRAY['email']::delivery_channel[], 
 'Daily Voicemail Summary - {{organization_name}}', 
 'Daily Summary: You received {{total_voicemails}} voicemails today. {{new_count}} unread, {{transcribed_count}} transcribed. {{high_priority_count}} marked as high priority.', 
 '{"organization_name": "string", "total_voicemails": "number", "new_count": "number", "transcribed_count": "number", "high_priority_count": "number", "summary_date": "string"}', true),

('voicemail_recording_failed', 'Voicemail Recording Failed', 'Notification when voicemail recording fails', 'warning', ARRAY['in_app']::delivery_channel[], 
 'Recording Failed - {{organization_name}}', 
 'Failed to record voicemail from {{caller_phone_number}}. Error: {{error_message}}. The caller may need to be contacted directly.', 
 '{"organization_name": "string", "caller_phone_number": "string", "error_message": "string", "error_code": "string", "call_sid": "string"}', true);

-- Add comments for documentation
COMMENT ON COLUMN notification_types.name IS 'Unique identifier for notification type - includes voicemail-specific types';
COMMENT ON COLUMN notification_types.template_variables IS 'JSON schema for template variables - voicemail types include caller info, transcription data, etc.';

-- Verification
DO $$
DECLARE
    voicemail_types_count INTEGER;
BEGIN
    SELECT COUNT(*) INTO voicemail_types_count 
    FROM notification_types 
    WHERE name LIKE 'voicemail_%' OR name IN ('new_voicemail_received', 'high_priority_voicemail', 'daily_voicemail_summary');
    
    RAISE NOTICE 'Added % voicemail notification types', voicemail_types_count;
    
    IF voicemail_types_count < 6 THEN
        RAISE EXCEPTION 'Expected at least 6 voicemail notification types, but found %', voicemail_types_count;
    END IF;
    
    RAISE NOTICE 'Voicemail notification types migration completed successfully!';
    RAISE NOTICE 'Added notification types for: new voicemail, transcription events, priority alerts, daily summaries, and system errors';
END $$;

COMMIT;

-- Rollback instructions (commented out - uncomment if rollback is needed)
/*
-- ROLLBACK SCRIPT - ONLY RUN IF MIGRATION NEEDS TO BE REVERSED
BEGIN;

DELETE FROM notification_types WHERE name IN (
    'voicemail_system_error',
    'new_voicemail_received', 
    'voicemail_transcription_completed',
    'voicemail_transcription_failed',
    'high_priority_voicemail',
    'daily_voicemail_summary',
    'voicemail_recording_failed'
);

COMMIT;
*/