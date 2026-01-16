-- Migration: Consolidate Notification Delivery Tracking
-- Date: 2026-01-16
-- Description: Adds delivery tracking columns directly to notifications table and removes notification_delivery_log
-- Rationale: Simplifies schema by consolidating delivery status into the notifications table since we use a fixed set of channels

-- Add delivery tracking columns to notifications table
ALTER TABLE notifications 
ADD COLUMN IF NOT EXISTS email_status VARCHAR(20) DEFAULT NULL CHECK (email_status IN ('pending', 'sent', 'delivered', 'failed', 'bounced')),
ADD COLUMN IF NOT EXISTS email_sent_at TIMESTAMPTZ,
ADD COLUMN IF NOT EXISTS email_error TEXT,
ADD COLUMN IF NOT EXISTS sms_status VARCHAR(20) DEFAULT NULL CHECK (sms_status IN ('pending', 'sent', 'delivered', 'failed', 'bounced')),
ADD COLUMN IF NOT EXISTS sms_sent_at TIMESTAMPTZ,
ADD COLUMN IF NOT EXISTS sms_error TEXT,
ADD COLUMN IF NOT EXISTS in_app_delivered_at TIMESTAMPTZ;

-- Add indexes for delivery status queries
CREATE INDEX IF NOT EXISTS idx_notifications_email_status ON notifications(email_status) WHERE email_status IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_notifications_sms_status ON notifications(sms_status) WHERE sms_status IS NOT NULL;

-- Migrate existing delivery log data to notifications table (if the table exists)
-- Uses a DO block to safely check for table existence before migration
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'notification_delivery_log') THEN
        -- Migrate email delivery data
        UPDATE notifications n
        SET 
            email_status = dl.status::VARCHAR,
            email_sent_at = dl.delivered_at,
            email_error = dl.error_message
        FROM notification_delivery_log dl
        WHERE dl.notification_id = n.id 
        AND dl.channel = 'email'
        AND dl.id = (
            SELECT id FROM notification_delivery_log 
            WHERE notification_id = n.id AND channel = 'email' 
            ORDER BY created_at DESC LIMIT 1
        );

        -- Migrate SMS delivery data
        UPDATE notifications n
        SET 
            sms_status = dl.status::VARCHAR,
            sms_sent_at = dl.delivered_at,
            sms_error = dl.error_message
        FROM notification_delivery_log dl
        WHERE dl.notification_id = n.id 
        AND dl.channel = 'sms'
        AND dl.id = (
            SELECT id FROM notification_delivery_log 
            WHERE notification_id = n.id AND channel = 'sms' 
            ORDER BY created_at DESC LIMIT 1
        );

        -- Migrate in-app delivery data
        UPDATE notifications n
        SET in_app_delivered_at = dl.delivered_at
        FROM notification_delivery_log dl
        WHERE dl.notification_id = n.id 
        AND dl.channel = 'in_app'
        AND dl.id = (
            SELECT id FROM notification_delivery_log 
            WHERE notification_id = n.id AND channel = 'in_app' 
            ORDER BY created_at DESC LIMIT 1
        );
        
        RAISE NOTICE 'Migrated delivery data from notification_delivery_log to notifications table';
    ELSE
        RAISE NOTICE 'notification_delivery_log table does not exist, skipping data migration';
    END IF;
END $$;

-- Drop the notification_delivery_log table if it exists
DROP TABLE IF EXISTS notification_delivery_log;

-- Add comments for documentation
COMMENT ON COLUMN notifications.email_status IS 'Status of email delivery: pending, sent, delivered, failed, bounced';
COMMENT ON COLUMN notifications.email_sent_at IS 'Timestamp when email was successfully sent';
COMMENT ON COLUMN notifications.email_error IS 'Error message if email delivery failed';
COMMENT ON COLUMN notifications.sms_status IS 'Status of SMS delivery: pending, sent, delivered, failed, bounced';
COMMENT ON COLUMN notifications.sms_sent_at IS 'Timestamp when SMS was successfully sent';
COMMENT ON COLUMN notifications.sms_error IS 'Error message if SMS delivery failed';
COMMENT ON COLUMN notifications.in_app_delivered_at IS 'Timestamp when in-app notification was delivered/displayed';
