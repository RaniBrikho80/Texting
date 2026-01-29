-- Migration: Create Organization Notification Settings
-- Date: 2025-01-16
-- Description: Creates tables for organization-level notification settings with recipient management
-- Note: This integrates with the existing notification system from migration 027

-- Create alert type enum for organization notifications
DO $$ 
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'org_alert_type') THEN
        CREATE TYPE org_alert_type AS ENUM (
            'low_balance',
            'potential_deal',
            'call_transfer',
            'campaign_90_percent',
            'campaign_started',
            'campaign_completed',
            'card_charge_failed',
            'card_data_missing',
            'receptionist_live'
        );
    END IF;
END $$;

-- Insert organization alert types into notification_types for unified templating
-- This integrates org alerts with the existing user notification system (migration 027)
INSERT INTO notification_types (name, display_name, description, severity, default_channels, template_subject, template_body, template_variables, is_system_type) VALUES
-- Low Balance Alert
('org_low_balance', 'Low Balance Alert', 'Alert when organization account balance falls below threshold', 'warning', ARRAY['in_app', 'email', 'sms']::delivery_channel[], 
 'Low Balance Alert - {{organization_name}}', 
 'Your account balance is ${{current_balance}}. This is below your configured threshold of ${{threshold}}. Please add funds to continue services.', 
 '{"organization_name": "string", "current_balance": "number", "threshold": "number"}', true),

-- Potential Deal Detected
('org_potential_deal', 'Potential Deal Detected', 'Alert when AI detects a high-value sales opportunity', 'success', ARRAY['in_app', 'email']::delivery_channel[], 
 'Potential Deal Detected - {{organization_name}}', 
 'A high-value opportunity has been detected. Lead: {{lead_name}}, Campaign: {{campaign_name}}. Review the conversation for follow-up.', 
 '{"organization_name": "string", "lead_name": "string", "campaign_name": "string"}', true),

-- Call Transfer Notification
('org_call_transfer', 'Call Transfer Completed', 'Notification when a call is successfully transferred', 'info', ARRAY['in_app']::delivery_channel[], 
 'Call Transfer - {{organization_name}}', 
 'A call has been transferred. Caller: {{caller_number}}, Transferred to: {{transfer_target}}.', 
 '{"organization_name": "string", "caller_number": "string", "transfer_target": "string"}', true),

-- Campaign 90% Progress
('org_campaign_90_percent', 'Campaign Near Completion', 'Alert when a campaign reaches 90% progress', 'info', ARRAY['in_app', 'email']::delivery_channel[], 
 'Campaign Progress - {{organization_name}}', 
 'Campaign "{{campaign_name}}" has reached {{progress}}% completion. Prepare for campaign wrap-up activities.', 
 '{"organization_name": "string", "campaign_name": "string", "progress": "number"}', true),

-- Campaign Started
('org_campaign_started', 'Campaign Started', 'Notification when a campaign begins execution', 'info', ARRAY['in_app']::delivery_channel[], 
 'Campaign Started - {{organization_name}}', 
 'Campaign "{{campaign_name}}" has been launched and is now active.', 
 '{"organization_name": "string", "campaign_name": "string"}', true),

-- Campaign Completed
('org_campaign_completed', 'Campaign Completed', 'Notification when a campaign finishes all calls', 'success', ARRAY['in_app', 'email']::delivery_channel[], 
 'Campaign Completed - {{organization_name}}', 
 'Campaign "{{campaign_name}}" has finished with {{total_calls}} calls made. Review campaign analytics for results.', 
 '{"organization_name": "string", "campaign_name": "string", "total_calls": "number"}', true),

-- Card Charge Failed
('org_card_charge_failed', 'Payment Charge Failed', 'Alert when a card charge is declined', 'critical', ARRAY['in_app', 'email', 'sms']::delivery_channel[], 
 'Payment Failed - {{organization_name}}', 
 'Your payment of ${{amount}} was declined. Reason: {{reason}}. Please update your payment method to avoid service interruption.', 
 '{"organization_name": "string", "amount": "number", "reason": "string"}', true),

-- Card Data Missing
('org_card_data_missing', 'Payment Method Missing', 'Alert when no valid payment method is on file', 'critical', ARRAY['in_app', 'email', 'sms']::delivery_channel[], 
 'Payment Setup Required - {{organization_name}}', 
 'No valid payment method is on file. Please add a payment method to continue using services.', 
 '{"organization_name": "string"}', true),

-- Receptionist Live
('org_receptionist_live', 'Receptionist Activated', 'Notification when an AI receptionist goes live', 'success', ARRAY['in_app', 'email']::delivery_channel[], 
 'Receptionist Active - {{organization_name}}', 
 'Your AI receptionist "{{receptionist_name}}" is now live and accepting calls.', 
 '{"organization_name": "string", "receptionist_name": "string"}', true)
ON CONFLICT (name) DO NOTHING;

-- Create organization_notification_settings table
CREATE TABLE IF NOT EXISTS organization_notification_settings (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    alert_type org_alert_type NOT NULL,
    is_enabled BOOLEAN DEFAULT true,
    delivery_method VARCHAR(20) DEFAULT 'both' CHECK (delivery_method IN ('email', 'sms', 'both')),
    threshold_value DECIMAL(10, 2),
    threshold_unit VARCHAR(50),
    custom_message TEXT,
    cooldown_minutes INTEGER DEFAULT 60,
    metadata JSONB DEFAULT '{}',
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW(),
    created_by UUID REFERENCES users(id) ON DELETE SET NULL,
    UNIQUE(organization_id, alert_type)
);

-- Create notification_recipients table for user and role assignments
CREATE TABLE IF NOT EXISTS notification_recipients (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    notification_setting_id UUID NOT NULL REFERENCES organization_notification_settings(id) ON DELETE CASCADE,
    recipient_type VARCHAR(20) NOT NULL CHECK (recipient_type IN ('user', 'role')),
    user_id UUID REFERENCES users(id) ON DELETE CASCADE,
    role_id UUID REFERENCES roles(id) ON DELETE CASCADE,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    created_by UUID REFERENCES users(id) ON DELETE SET NULL,
    CONSTRAINT chk_recipient_type CHECK (
        (recipient_type = 'user' AND user_id IS NOT NULL AND role_id IS NULL) OR
        (recipient_type = 'role' AND role_id IS NOT NULL AND user_id IS NULL)
    ),
    UNIQUE(notification_setting_id, recipient_type, user_id, role_id)
);

-- Create notification_alert_log for cooldown/deduplication tracking only
-- Delivery status is tracked directly on the notifications table (see migration 065)
CREATE TABLE IF NOT EXISTS notification_alert_log (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    alert_type org_alert_type NOT NULL,
    setting_id UUID REFERENCES organization_notification_settings(id) ON DELETE SET NULL,
    notification_id UUID REFERENCES notifications(id) ON DELETE SET NULL,
    trigger_data JSONB DEFAULT '{}',
    recipient_count INTEGER DEFAULT 0,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Create indexes for performance
CREATE INDEX IF NOT EXISTS idx_org_notification_settings_org_id ON organization_notification_settings(organization_id);
CREATE INDEX IF NOT EXISTS idx_org_notification_settings_alert_type ON organization_notification_settings(alert_type);
CREATE INDEX IF NOT EXISTS idx_org_notification_settings_enabled ON organization_notification_settings(organization_id, is_enabled) WHERE is_enabled = true;

CREATE INDEX IF NOT EXISTS idx_notification_recipients_setting_id ON notification_recipients(notification_setting_id);
CREATE INDEX IF NOT EXISTS idx_notification_recipients_user_id ON notification_recipients(user_id) WHERE user_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_notification_recipients_role_id ON notification_recipients(role_id) WHERE role_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_notification_alert_log_org_type ON notification_alert_log(organization_id, alert_type);
CREATE INDEX IF NOT EXISTS idx_notification_alert_log_created_at ON notification_alert_log(organization_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_notification_alert_log_notification_id ON notification_alert_log(notification_id) WHERE notification_id IS NOT NULL;

-- Add updated_at trigger
CREATE OR REPLACE FUNCTION update_org_notification_settings_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS update_org_notification_settings_updated_at ON organization_notification_settings;
CREATE TRIGGER update_org_notification_settings_updated_at
    BEFORE UPDATE ON organization_notification_settings
    FOR EACH ROW
    EXECUTE FUNCTION update_org_notification_settings_updated_at();

-- RLS Policies
ALTER TABLE organization_notification_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE notification_recipients ENABLE ROW LEVEL SECURITY;
ALTER TABLE notification_alert_log ENABLE ROW LEVEL SECURITY;

-- Policy for organization_notification_settings
CREATE POLICY "Users can view their organization's notification settings" ON organization_notification_settings
FOR SELECT USING (
    organization_id IN (
        SELECT organization_id 
        FROM user_roles 
        WHERE user_id = auth.uid() AND is_active = true
    )
);

CREATE POLICY "Admins can manage their organization's notification settings" ON organization_notification_settings
FOR ALL USING (
    organization_id IN (
        SELECT ur.organization_id 
        FROM user_roles ur
        JOIN roles r ON ur.role_id = r.id
        WHERE ur.user_id = auth.uid() 
        AND ur.is_active = true
        AND r.slug IN ('organization_admin', 'super_admin', 'master_admin')
    )
);

-- Policy for notification_recipients
CREATE POLICY "Users can view notification recipients for their org" ON notification_recipients
FOR SELECT USING (
    notification_setting_id IN (
        SELECT id FROM organization_notification_settings
        WHERE organization_id IN (
            SELECT organization_id 
            FROM user_roles 
            WHERE user_id = auth.uid() AND is_active = true
        )
    )
);

CREATE POLICY "Admins can manage notification recipients" ON notification_recipients
FOR ALL USING (
    notification_setting_id IN (
        SELECT id FROM organization_notification_settings
        WHERE organization_id IN (
            SELECT ur.organization_id 
            FROM user_roles ur
            JOIN roles r ON ur.role_id = r.id
            WHERE ur.user_id = auth.uid() 
            AND ur.is_active = true
            AND r.slug IN ('organization_admin', 'super_admin', 'master_admin')
        )
    )
);

-- Policy for notification_alert_log
CREATE POLICY "Users can view their organization's alert logs" ON notification_alert_log
FOR SELECT USING (
    organization_id IN (
        SELECT organization_id 
        FROM user_roles 
        WHERE user_id = auth.uid() AND is_active = true
    )
);

CREATE POLICY "System can insert alert logs" ON notification_alert_log
FOR INSERT WITH CHECK (true);

-- Insert default notification settings for existing organizations
-- This creates disabled settings by default - admins need to enable and configure them
INSERT INTO organization_notification_settings (organization_id, alert_type, is_enabled, delivery_method, threshold_value, threshold_unit)
SELECT 
    o.id,
    t.alert_type,
    false,
    'both',
    CASE 
        WHEN t.alert_type = 'low_balance' THEN 50.00
        WHEN t.alert_type = 'campaign_90_percent' THEN 90.00
        ELSE NULL
    END,
    CASE 
        WHEN t.alert_type = 'low_balance' THEN 'dollars'
        WHEN t.alert_type = 'campaign_90_percent' THEN 'percent'
        ELSE NULL
    END
FROM organizations o
CROSS JOIN (
    SELECT unnest(ARRAY[
        'low_balance',
        'potential_deal',
        'call_transfer',
        'campaign_90_percent',
        'campaign_started',
        'campaign_completed',
        'card_charge_failed',
        'card_data_missing',
        'receptionist_live'
    ]::org_alert_type[]) as alert_type
) t
ON CONFLICT (organization_id, alert_type) DO NOTHING;

-- Add comment for documentation
COMMENT ON TABLE organization_notification_settings IS 'Stores organization-level notification/alert settings for various business events';
COMMENT ON TABLE notification_recipients IS 'Maps notification settings to specific users or roles who should receive alerts';
COMMENT ON TABLE notification_alert_log IS 'Tracks when organization alerts are triggered for cooldown/deduplication purposes';
