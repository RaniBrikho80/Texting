-- Staff Notifications Table
-- Real-time internal notifications for staff members (master admins, prompt engineers)
-- Triggers: campaign progress warnings, prompt engineer requests, support ticket creation

CREATE TABLE IF NOT EXISTS staff_notifications (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    notification_type VARCHAR(50) NOT NULL,
    title VARCHAR(255) NOT NULL,
    message TEXT NOT NULL,
    severity VARCHAR(20) NOT NULL DEFAULT 'info',
    metadata JSONB DEFAULT '{}',
    target_user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    read_at TIMESTAMPTZ,
    dismissed_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_staff_notifications_type ON staff_notifications(notification_type);
CREATE INDEX IF NOT EXISTS idx_staff_notifications_created ON staff_notifications(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_staff_notifications_target ON staff_notifications(target_user_id) WHERE target_user_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_staff_notifications_unread ON staff_notifications(dismissed_at) WHERE dismissed_at IS NULL;

COMMENT ON TABLE staff_notifications IS 'Internal notifications for staff members visible platform-wide';
COMMENT ON COLUMN staff_notifications.notification_type IS 'Type: campaign_progress, prompt_engineer_request, support_ticket, system_alert';
COMMENT ON COLUMN staff_notifications.severity IS 'Severity level: info, warning, critical';
COMMENT ON COLUMN staff_notifications.target_user_id IS 'If null, notification is for all staff. If set, only for that user.';
