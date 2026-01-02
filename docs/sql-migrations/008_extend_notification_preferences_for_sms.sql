-- =====================================================
-- Extend Notification Preferences for SMS Delivery
-- Adds delivery method, SMS phone number, and frequency options
-- =====================================================

-- Add delivery_method column to specify how notifications are sent
ALTER TABLE notification_preferences 
ADD COLUMN IF NOT EXISTS delivery_method VARCHAR(20) DEFAULT 'both' 
CHECK (delivery_method IN ('email', 'sms', 'both'));

-- Add sms_phone_number column for SMS delivery (user's phone for receiving notifications)
ALTER TABLE notification_preferences 
ADD COLUMN IF NOT EXISTS sms_phone_number VARCHAR(20);

-- Add frequency column for notification batching
ALTER TABLE notification_preferences 
ADD COLUMN IF NOT EXISTS frequency VARCHAR(20) DEFAULT 'realtime'
CHECK (frequency IN ('realtime', 'hourly', 'daily'));

-- Add organization_id for role-based notifications (optional - for org admins)
ALTER TABLE notification_preferences 
ADD COLUMN IF NOT EXISTS organization_id UUID REFERENCES organizations(id) ON DELETE CASCADE;

-- Add role_type for role-based notification preferences
ALTER TABLE notification_preferences 
ADD COLUMN IF NOT EXISTS role_type VARCHAR(50);

-- Create index for faster lookups by user and delivery method
CREATE INDEX IF NOT EXISTS idx_notification_preferences_user_delivery 
ON notification_preferences(user_id, delivery_method);

-- Create index for organization-based preferences
CREATE INDEX IF NOT EXISTS idx_notification_preferences_org 
ON notification_preferences(organization_id) WHERE organization_id IS NOT NULL;

-- Create index for role-based preferences
CREATE INDEX IF NOT EXISTS idx_notification_preferences_role 
ON notification_preferences(role_type) WHERE role_type IS NOT NULL;

-- =====================================================
-- Add new notification types for SMS-specific notifications
-- =====================================================

INSERT INTO notification_types (name, display_name, description, category, severity, template_subject, template_body, scope, auto_expire_hours, cooldown_hours, metadata) VALUES
('potential_deal_detected', 'Potential Deal Detected', 'AI detected a high-value potential deal', 'engagement', 'success',
 'Hot Lead Detected!',
 'A potential deal has been identified for {{organization_name}}. Lead: {{lead_name}} ({{lead_phone}}). Confidence: {{confidence}}%. Action: {{action_requested}}.',
 'organization', 72, 0,
 '{"priority": "P1", "sms_enabled": true}'::jsonb),

('call_transfer_completed', 'Call Transfer Completed', 'A call was successfully transferred', 'campaign', 'success',
 'Call Transferred Successfully',
 'A call for {{organization_name}} was transferred to {{transfer_target}}. Lead: {{lead_name}} ({{lead_phone}}). Duration: {{duration}}.',
 'organization', 24, 0,
 '{"priority": "P2", "sms_enabled": true}'::jsonb),

('auto_recharge_triggered', 'Auto-Recharge Triggered', 'Account was automatically recharged', 'billing', 'info',
 'Auto-Recharge Successful',
 'Your account {{organization_name}} was automatically recharged with ${{amount}}. New balance: ${{new_balance}}.',
 'organization', 168, 1,
 '{"priority": "P2", "sms_enabled": true}'::jsonb),

('system_maintenance', 'System Maintenance', 'Platform maintenance notification', 'system', 'warning',
 'Scheduled Maintenance',
 '{{message}}',
 'user', NULL, NULL,
 '{"priority": "P1", "sms_enabled": true, "broadcast": true}'::jsonb),

('custom_broadcast', 'Custom Broadcast', 'Custom message from admin', 'system', 'info',
 '{{subject}}',
 '{{message}}',
 'user', NULL, NULL,
 '{"priority": "P2", "sms_enabled": true, "broadcast": true}'::jsonb)

ON CONFLICT (name) DO UPDATE SET
  display_name = EXCLUDED.display_name,
  description = EXCLUDED.description,
  template_body = EXCLUDED.template_body,
  metadata = EXCLUDED.metadata,
  updated_at = NOW();

-- =====================================================
-- Create SMS delivery log table
-- =====================================================

CREATE TABLE IF NOT EXISTS sms_notification_log (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    notification_id UUID REFERENCES notifications(id) ON DELETE SET NULL,
    user_id UUID REFERENCES users(id) ON DELETE CASCADE,
    organization_id UUID REFERENCES organizations(id) ON DELETE CASCADE,
    phone_number VARCHAR(20) NOT NULL,
    message_content TEXT NOT NULL,
    notification_type VARCHAR(100),
    twilio_message_sid VARCHAR(100),
    status VARCHAR(20) DEFAULT 'pending' CHECK (status IN ('pending', 'sent', 'delivered', 'failed', 'undelivered')),
    error_message TEXT,
    sent_at TIMESTAMP WITH TIME ZONE,
    delivered_at TIMESTAMP WITH TIME ZONE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Create indexes for SMS log
CREATE INDEX IF NOT EXISTS idx_sms_notification_log_user ON sms_notification_log(user_id);
CREATE INDEX IF NOT EXISTS idx_sms_notification_log_org ON sms_notification_log(organization_id);
CREATE INDEX IF NOT EXISTS idx_sms_notification_log_status ON sms_notification_log(status);
CREATE INDEX IF NOT EXISTS idx_sms_notification_log_created ON sms_notification_log(created_at DESC);

-- =====================================================
-- Create broadcast messages table for Master Admin
-- =====================================================

CREATE TABLE IF NOT EXISTS broadcast_messages (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    created_by UUID REFERENCES users(id) ON DELETE SET NULL,
    subject VARCHAR(500) NOT NULL,
    message TEXT NOT NULL,
    target_type VARCHAR(50) NOT NULL CHECK (target_type IN ('all_users', 'org_admins', 'prompt_engineers', 'specific_org')),
    target_organization_id UUID REFERENCES organizations(id) ON DELETE CASCADE,
    delivery_method VARCHAR(20) DEFAULT 'both' CHECK (delivery_method IN ('email', 'sms', 'both')),
    status VARCHAR(20) DEFAULT 'draft' CHECK (status IN ('draft', 'scheduled', 'sending', 'sent', 'failed')),
    scheduled_at TIMESTAMP WITH TIME ZONE,
    sent_at TIMESTAMP WITH TIME ZONE,
    recipients_count INTEGER DEFAULT 0,
    success_count INTEGER DEFAULT 0,
    failure_count INTEGER DEFAULT 0,
    metadata JSONB DEFAULT '{}',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Create index for broadcast messages
CREATE INDEX IF NOT EXISTS idx_broadcast_messages_status ON broadcast_messages(status);
CREATE INDEX IF NOT EXISTS idx_broadcast_messages_created ON broadcast_messages(created_at DESC);

COMMENT ON TABLE sms_notification_log IS 'Tracks all SMS notifications sent to users';
COMMENT ON TABLE broadcast_messages IS 'Stores broadcast messages sent by Master Admin';
