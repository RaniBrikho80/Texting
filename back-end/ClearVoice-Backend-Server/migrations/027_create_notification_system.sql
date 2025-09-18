-- Migration: Create Notification System
-- Date: 2025-01-27
-- Description: Creates the core notification system tables, types, and policies

-- Create notification severity enum
CREATE TYPE notification_severity AS ENUM ('critical', 'warning', 'info', 'success');

-- Create notification status enum
CREATE TYPE notification_status AS ENUM ('unread', 'read', 'archived');

-- Create delivery channel enum
CREATE TYPE delivery_channel AS ENUM ('in_app', 'email', 'sms', 'webhook');

-- Create delivery status enum
CREATE TYPE delivery_status AS ENUM ('pending', 'sent', 'delivered', 'failed', 'bounced');

-- Create notification_types table
CREATE TABLE notification_types (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    name VARCHAR(100) NOT NULL UNIQUE,
    display_name VARCHAR(200) NOT NULL,
    description TEXT,
    severity notification_severity NOT NULL DEFAULT 'info',
    default_channels delivery_channel[] DEFAULT ARRAY['in_app']::delivery_channel[],
    template_subject TEXT,
    template_body TEXT NOT NULL,
    template_variables JSONB DEFAULT '{}',
    is_system_type BOOLEAN DEFAULT false,
    is_active BOOLEAN DEFAULT true,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Create notifications table
CREATE TABLE notifications (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    user_id UUID REFERENCES users(id) ON DELETE SET NULL,
    type_id UUID NOT NULL REFERENCES notification_types(id) ON DELETE RESTRICT,
    severity notification_severity NOT NULL,
    status notification_status DEFAULT 'unread',
    title VARCHAR(255) NOT NULL,
    message TEXT NOT NULL,
    action_url VARCHAR(500),
    action_label VARCHAR(100),
    metadata JSONB DEFAULT '{}',
    expires_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    read_at TIMESTAMPTZ,
    archived_at TIMESTAMPTZ
);

-- Create notification_delivery_log table
CREATE TABLE notification_delivery_log (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    notification_id UUID NOT NULL REFERENCES notifications(id) ON DELETE CASCADE,
    channel delivery_channel NOT NULL,
    recipient VARCHAR(255) NOT NULL,
    status delivery_status DEFAULT 'pending',
    attempt_count INTEGER DEFAULT 0,
    last_attempt_at TIMESTAMPTZ,
    delivered_at TIMESTAMPTZ,
    error_message TEXT,
    external_id VARCHAR(255),
    metadata JSONB DEFAULT '{}',
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Create notification_preferences table
CREATE TABLE notification_preferences (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    type_id UUID NOT NULL REFERENCES notification_types(id) ON DELETE CASCADE,
    channels delivery_channel[] DEFAULT ARRAY['in_app']::delivery_channel[],
    is_enabled BOOLEAN DEFAULT true,
    quiet_hours_start TIME,
    quiet_hours_end TIME,
    timezone VARCHAR(50) DEFAULT 'UTC',
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW(),
    UNIQUE(user_id, type_id)
);

-- Create indexes for performance
CREATE INDEX idx_notifications_org_user_status ON notifications(organization_id, user_id, status);
CREATE INDEX idx_notifications_created_at ON notifications(created_at DESC);
CREATE INDEX idx_notifications_expires_at ON notifications(expires_at) WHERE expires_at IS NOT NULL;
CREATE INDEX idx_notifications_type_severity ON notifications(type_id, severity);

CREATE INDEX idx_delivery_log_notification_id ON notification_delivery_log(notification_id);
CREATE INDEX idx_delivery_log_status_attempt ON notification_delivery_log(status, last_attempt_at);

CREATE INDEX idx_preferences_user_type ON notification_preferences(user_id, type_id);

-- Add updated_at trigger for notification_preferences
CREATE OR REPLACE FUNCTION update_notification_preferences_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER update_notification_preferences_updated_at
    BEFORE UPDATE ON notification_preferences
    FOR EACH ROW
    EXECUTE FUNCTION update_notification_preferences_updated_at();

-- RLS Policies for notifications
ALTER TABLE notifications ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view their organization's notifications" ON notifications
FOR SELECT USING (
    organization_id IN (
        SELECT organization_id 
        FROM user_roles 
        WHERE user_id = auth.uid() AND is_active = true
    )
);

CREATE POLICY "Users can create notifications for their organization" ON notifications
FOR INSERT WITH CHECK (
    organization_id IN (
        SELECT organization_id 
        FROM user_roles 
        WHERE user_id = auth.uid() AND is_active = true
    )
);

CREATE POLICY "Users can update notifications in their organization" ON notifications
FOR UPDATE USING (
    organization_id IN (
        SELECT organization_id 
        FROM user_roles 
        WHERE user_id = auth.uid() AND is_active = true
    )
);

-- RLS Policies for notification_delivery_log
ALTER TABLE notification_delivery_log ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view delivery logs for their organization's notifications" ON notification_delivery_log
FOR SELECT USING (
    notification_id IN (
        SELECT id FROM notifications 
        WHERE organization_id IN (
            SELECT organization_id 
            FROM user_roles 
            WHERE user_id = auth.uid() AND is_active = true
        )
    )
);

-- RLS Policies for notification_preferences
ALTER TABLE notification_preferences ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view their own notification preferences" ON notification_preferences
FOR SELECT USING (user_id = auth.uid());

CREATE POLICY "Users can update their own notification preferences" ON notification_preferences
FOR UPDATE USING (user_id = auth.uid());

CREATE POLICY "Users can insert their own notification preferences" ON notification_preferences
FOR INSERT WITH CHECK (user_id = auth.uid());

-- Insert default notification types
INSERT INTO notification_types (name, display_name, description, severity, default_channels, template_subject, template_body, template_variables, is_system_type) VALUES
-- P0 Critical Notifications
('balance_exhausted', 'Account Balance Exhausted', 'Critical alert when organization account balance reaches zero', 'critical', ARRAY['in_app', 'email']::delivery_channel[], 
 'URGENT: Account Balance Exhausted - {{organization_name}}', 
 'Your account balance has been exhausted. Current balance: ${{current_balance}}. Please add funds immediately to avoid service interruption.', 
 '{"organization_name": "string", "current_balance": "number"}', true),

('payment_failed', 'Payment Failed', 'Alert when automatic payment processing fails', 'critical', ARRAY['in_app', 'email']::delivery_channel[], 
 'URGENT: Payment Failed - {{organization_name}}', 
 'Your payment of ${{amount}} failed to process. Reason: {{failure_reason}}. Please update your payment method immediately.', 
 '{"organization_name": "string", "amount": "number", "failure_reason": "string"}', true),

('high_failure_rate', 'High Call Failure Rate', 'Alert when call failure rate exceeds threshold', 'critical', ARRAY['in_app', 'email']::delivery_channel[], 
 'CRITICAL: High Call Failure Rate - {{organization_name}}', 
 'Your call failure rate is {{failure_rate}}% over the last {{time_period}}. This may indicate a system issue requiring immediate attention.', 
 '{"organization_name": "string", "failure_rate": "number", "time_period": "string"}', true),

('queue_overflow', 'Call Queue Overflow', 'Alert when call queue reaches maximum capacity', 'critical', ARRAY['in_app']::delivery_channel[], 
 'URGENT: Call Queue Overflow - {{organization_name}}', 
 'Your call queue has reached maximum capacity with {{queue_size}} calls waiting. Consider increasing capacity or reviewing call routing.', 
 '{"organization_name": "string", "queue_size": "number"}', true),

-- P1 Important Notifications
('low_balance_warning', 'Low Balance Warning', 'Warning when account balance is running low', 'warning', ARRAY['in_app', 'email']::delivery_channel[], 
 'Balance Warning - {{organization_name}}', 
 'Your account balance is running low. Current balance: ${{current_balance}}. Consider adding funds soon.', 
 '{"organization_name": "string", "current_balance": "number"}', true),

('did_allocation_failed', 'DID Allocation Failed', 'Alert when DID number allocation fails', 'warning', ARRAY['in_app']::delivery_channel[], 
 'DID Allocation Failed - {{organization_name}}', 
 'Failed to allocate DID number in area code {{area_code}}. Reason: {{failure_reason}}', 
 '{"organization_name": "string", "area_code": "string", "failure_reason": "string"}', true),

('unusual_activity', 'Unusual Activity Detected', 'Alert for unusual account activity patterns', 'warning', ARRAY['in_app']::delivery_channel[], 
 'Unusual Activity - {{organization_name}}', 
 'Unusual activity detected: {{activity_description}}. Please review your account activity.', 
 '{"organization_name": "string", "activity_description": "string"}', true),

-- P2 Informational Notifications
('successful_payment', 'Payment Successful', 'Confirmation of successful payment processing', 'success', ARRAY['in_app']::delivery_channel[], 
 'Payment Successful - {{organization_name}}', 
 'Your payment of ${{amount}} has been successfully processed. New balance: ${{new_balance}}', 
 '{"organization_name": "string", "amount": "number", "new_balance": "number"}', true),

('new_user_added', 'New User Added', 'Notification when a new user is added to organization', 'info', ARRAY['in_app']::delivery_channel[], 
 'New User Added - {{organization_name}}', 
 'New user {{user_name}} ({{user_email}}) has been added to your organization with role: {{role_name}}', 
 '{"organization_name": "string", "user_name": "string", "user_email": "string", "role_name": "string"}', true),

('system_maintenance', 'System Maintenance', 'Notification about scheduled maintenance', 'info', ARRAY['in_app', 'email']::delivery_channel[], 
 'Scheduled Maintenance - {{organization_name}}', 
 'Scheduled maintenance window: {{maintenance_start}} to {{maintenance_end}}. Expected impact: {{impact_description}}', 
 '{"organization_name": "string", "maintenance_start": "string", "maintenance_end": "string", "impact_description": "string"}', true);

-- Add table comments
COMMENT ON TABLE notification_types IS 'Defines notification types with templates and default settings';
COMMENT ON TABLE notifications IS 'Stores individual notification instances';
COMMENT ON TABLE notification_delivery_log IS 'Tracks delivery attempts and status for notifications';
COMMENT ON TABLE notification_preferences IS 'User preferences for notification delivery channels and settings';

-- Add column comments
COMMENT ON COLUMN notifications.metadata IS 'JSON object containing notification-specific data and context';
COMMENT ON COLUMN notification_types.template_variables IS 'JSON schema defining available template variables';
COMMENT ON COLUMN notification_preferences.quiet_hours_start IS 'Start time for quiet hours (no notifications)';
COMMENT ON COLUMN notification_preferences.quiet_hours_end IS 'End time for quiet hours (no notifications)';