-- =====================================================
-- Comprehensive Notification System Migration
-- Adds notification types table and all notification templates
-- =====================================================

-- Create notification_types table if it doesn't exist
CREATE TABLE IF NOT EXISTS notification_types (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(100) UNIQUE NOT NULL,
    display_name VARCHAR(200) NOT NULL,
    description TEXT,
    category VARCHAR(50) NOT NULL, -- 'billing', 'campaign', 'system', 'engagement', 'onboarding', 'milestone', 'education'
    severity VARCHAR(20) NOT NULL DEFAULT 'info', -- 'critical', 'warning', 'info', 'success'
    template_subject VARCHAR(500) NOT NULL,
    template_body TEXT NOT NULL,
    is_active BOOLEAN DEFAULT true,
    scope VARCHAR(20) DEFAULT 'organization', -- 'user' or 'organization'
    auto_expire_hours INTEGER, -- NULL = never expires
    cooldown_hours INTEGER, -- Minimum hours between same notification type
    metadata JSONB DEFAULT '{}',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Create updated_at trigger for notification_types
CREATE OR REPLACE FUNCTION update_notification_types_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS notification_types_updated_at_trigger ON notification_types;
CREATE TRIGGER notification_types_updated_at_trigger
    BEFORE UPDATE ON notification_types
    FOR EACH ROW
    EXECUTE FUNCTION update_notification_types_updated_at();

-- Create notifications table if it doesn't exist
CREATE TABLE IF NOT EXISTS notifications (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    user_id UUID REFERENCES users(id) ON DELETE CASCADE, -- NULL = organization-wide
    type_id UUID NOT NULL REFERENCES notification_types(id) ON DELETE CASCADE,
    severity VARCHAR(20) NOT NULL,
    title VARCHAR(500) NOT NULL,
    message TEXT NOT NULL,
    action_url VARCHAR(500),
    action_label VARCHAR(100),
    metadata JSONB DEFAULT '{}',
    status VARCHAR(20) DEFAULT 'unread', -- 'unread', 'read', 'archived'
    read_at TIMESTAMP WITH TIME ZONE,
    archived_at TIMESTAMP WITH TIME ZONE,
    expires_at TIMESTAMP WITH TIME ZONE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Create indexes for notifications
CREATE INDEX IF NOT EXISTS idx_notifications_organization ON notifications(organization_id);
CREATE INDEX IF NOT EXISTS idx_notifications_user ON notifications(user_id);
CREATE INDEX IF NOT EXISTS idx_notifications_type ON notifications(type_id);
CREATE INDEX IF NOT EXISTS idx_notifications_status ON notifications(status);
CREATE INDEX IF NOT EXISTS idx_notifications_created_at ON notifications(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_notifications_expires_at ON notifications(expires_at) WHERE expires_at IS NOT NULL;

-- =====================================================
-- NOTIFICATION TYPE TEMPLATES
-- =====================================================

-- Clear existing notification types (for clean migration)
DELETE FROM notifications WHERE type_id IN (SELECT id FROM notification_types);
DELETE FROM notification_types;

-- =====================================================
-- BILLING NOTIFICATIONS (Critical/Warning)
-- =====================================================

INSERT INTO notification_types (name, display_name, description, category, severity, template_subject, template_body, scope, auto_expire_hours, cooldown_hours, metadata) VALUES
('balance_exhausted', 'Balance Exhausted', 'Organization balance has reached zero', 'billing', 'critical', 
 'Account Balance Depleted',
 'Your organization {{organization_name}} has exhausted its account balance (Current: ${{current_balance}}). Please add funds immediately to continue making calls and using AI services.',
 'organization', NULL, 4,
 '{"priority": "P0", "requires_immediate_action": true}'::jsonb),

('payment_failed', 'Payment Failed', 'Payment attempt failed', 'billing', 'critical',
 'Payment Processing Failed',
 'A payment of ${{amount}} for {{organization_name}} has failed. Reason: {{failure_reason}}. Please update your payment method to avoid service interruption.',
 'organization', 72, 1,
 '{"priority": "P0", "requires_immediate_action": true}'::jsonb),

('low_balance_warning', 'Low Balance Warning', 'Account balance is running low', 'billing', 'warning',
 'Low Account Balance Alert',
 'Your organization {{organization_name}} has a low balance of ${{current_balance}}. Estimated {{estimated_calls_remaining}} calls remaining. Consider adding funds to avoid interruptions.',
 'organization', 168, 4,
 '{"priority": "P1", "auto_top_up_eligible": true}'::jsonb);

-- =====================================================
-- CAMPAIGN & QUALITY NOTIFICATIONS  
-- =====================================================

INSERT INTO notification_types (name, display_name, description, category, severity, template_subject, template_body, scope, auto_expire_hours, cooldown_hours, metadata) VALUES
('high_failure_rate', 'High Failure Rate', 'Campaign experiencing high call failure rate', 'campaign', 'warning',
 'High Call Failure Rate Detected',
 'Your organization {{organization_name}} is experiencing a {{failure_rate}}% call failure rate over the past {{time_period}}. {{total_calls}} calls attempted, {{failed_calls}} failed. Please review your campaign settings and phone numbers.',
 'organization', 48, 0.5,
 '{"priority": "P1", "diagnostic_data_included": true}'::jsonb),

('queue_overflow', 'Queue Overflow', 'Call queue has exceeded capacity', 'system', 'warning',
 'Call Queue Capacity Warning',
 'Your {{queue_type}} queue for {{organization_name}} has {{queue_size}} pending items, approaching capacity limits. Consider increasing resources or pausing campaigns.',
 'organization', 24, 0.25,
 '{"priority": "P1", "performance_impact": true}'::jsonb),

('transfer_connection_error', 'Transfer Connection Failed', 'Call transfer experienced connection issues', 'campaign', 'warning',
 'Call Transfer Failed',
 'A call transfer attempt failed for campaign "{{campaign_name}}". The system was unable to connect to {{transfer_number}}. Please verify the transfer number is correct and can receive calls.',
 'organization', 24, 1,
 '{"priority": "P2", "requires_investigation": true}'::jsonb);

-- =====================================================
-- ONBOARDING NOTIFICATIONS (Welcome Sequence)
-- =====================================================

INSERT INTO notification_types (name, display_name, description, category, severity, template_subject, template_body, scope, auto_expire_hours, cooldown_hours, metadata) VALUES
('onboarding_welcome', 'Welcome to Lojiq', 'Initial welcome notification for new organizations', 'onboarding', 'success',
 'Welcome to Lojiq AI! 🎉',
 'Welcome {{organization_name}}! Your AI-powered communication platform is ready. Get started by creating your first AI calling campaign or setting up an AI receptionist. Our team is here to help you succeed!',
 'organization', 168, NULL,
 '{"sequence_order": 1, "includes_cta": true, "celebration": true}'::jsonb),

('onboarding_first_campaign_reminder', 'Create Your First Campaign', 'Reminder to create first campaign after 72 hours', 'onboarding', 'info',
 'Ready to Launch Your First Campaign?',
 'Hi {{organization_name}}! It''s been a few days since you joined. Creating your first AI calling campaign takes just 5 minutes. Let''s get you started with automated outreach that converts!',
 'organization', 336, NULL,
 '{"sequence_order": 2, "trigger_delay_hours": 72}'::jsonb),

('onboarding_setup_receptionist', 'Set Up Your AI Receptionist', 'Encourage AI receptionist setup', 'onboarding', 'info',
 'Never Miss a Call - Set Up Your AI Receptionist',
 'Your AI receptionist can answer calls 24/7, qualify leads, and schedule appointments automatically. Set up takes 3 minutes and could transform your customer experience.',
 'organization', 336, NULL,
 '{"sequence_order": 3, "trigger_delay_hours": 120, "feature": "ai_receptionist"}'::jsonb);

-- =====================================================
-- MILESTONE & ACHIEVEMENT NOTIFICATIONS
-- =====================================================

INSERT INTO notification_types (name, display_name, description, category, severity, template_subject, template_body, scope, auto_expire_hours, cooldown_hours, metadata) VALUES
('milestone_100_calls', 'First 100 Calls Milestone', 'Organization reached 100 calls', 'milestone', 'success',
 '🎯 Milestone Achieved: 100 Calls!',
 'Congratulations {{organization_name}}! You''ve successfully completed 100 AI-powered calls. You''re building momentum - keep up the great work!',
 'organization', 720, NULL,
 '{"achievement_tier": "bronze", "celebration": true, "threshold": 100}'::jsonb),

('milestone_1000_calls', '1,000 Calls Milestone', 'Organization reached 1,000 calls', 'milestone', 'success',
 '🏆 Amazing! 1,000 Calls Completed',
 'Incredible achievement, {{organization_name}}! You''ve reached 1,000 AI-powered calls. Your automation is making a real impact. Here''s to the next thousand!',
 'organization', 720, NULL,
 '{"achievement_tier": "silver", "celebration": true, "threshold": 1000}'::jsonb),

('milestone_first_transfer', 'First Successful Transfer', 'First successful call transfer completed', 'milestone', 'success',
 '✅ First Call Transfer Success!',
 'Great news! Your first AI agent successfully transferred a call to {{transfer_target}}. Your intelligent call routing is working perfectly.',
 'organization', 336, NULL,
 '{"achievement_tier": "bronze", "feature": "call_transfer"}'::jsonb),

('milestone_perfect_week', 'Perfect Week Achievement', 'Week with >95% answer rate', 'milestone', 'success',
 '⭐ Perfect Week: 95%+ Answer Rate!',
 'Outstanding performance! {{organization_name}} achieved a {{answer_rate}}% answer rate this week across {{total_calls}} calls. Your AI agents are crushing it!',
 'organization', 168, 168,
 '{"achievement_tier": "gold", "performance_based": true}'::jsonb);

-- =====================================================
-- ENGAGEMENT & ACTIVITY NOTIFICATIONS
-- =====================================================

INSERT INTO notification_types (name, display_name, description, category, severity, template_subject, template_body, scope, auto_expire_hours, cooldown_hours, metadata) VALUES
('weekly_digest', 'Weekly Performance Digest', 'Weekly summary of organization activity', 'engagement', 'info',
 '📊 Your Weekly Lojiq Summary',
 'Here''s your week at a glance: {{total_calls}} calls made, {{new_leads}} new leads captured, {{transfers_completed}} successful transfers. {{top_performing_campaign}} is your star performer! Check your dashboard for detailed insights.',
 'organization', 336, 168,
 '{"digest_frequency": "weekly", "send_day": "friday", "send_hour": 9}'::jsonb),

('campaign_completion', 'Campaign Completed', 'Campaign has finished all calls', 'engagement', 'success',
 '✅ Campaign "{{campaign_name}}" Completed',
 'Your campaign "{{campaign_name}}" has finished! Final stats: {{total_calls}} calls, {{successful_calls}} connected, {{leads_captured}} leads. View the full report to see what worked best.',
 'organization', 168, NULL,
 '{"auto_generated": true, "includes_analytics": true}'::jsonb),

('new_voicemail_available', 'New Voicemail Received', 'Voicemail left by caller', 'engagement', 'info',
 '🎙️ New Voicemail from {{caller_name}}',
 'You received a voicemail from {{caller_name}} ({{caller_phone_number}}). Duration: {{duration_minutes}} min. {{transcription_preview}}',
 'organization', 720, NULL,
 '{"requires_action": true, "has_audio": true}'::jsonb);

-- =====================================================
-- EDUCATION & TIPS NOTIFICATIONS
-- =====================================================

INSERT INTO notification_types (name, display_name, description, category, severity, template_subject, template_body, scope, auto_expire_hours, cooldown_hours, metadata) VALUES
('tip_optimize_campaign_timing', 'Best Time to Call', 'Tip about optimal calling times', 'education', 'info',
 '💡 Tip: Optimize Your Calling Schedule',
 'Pro tip: Calls made between {{optimal_start}} and {{optimal_end}} have {{improvement_percentage}}% better connection rates. Consider scheduling your campaigns during these peak hours for better results.',
 'organization', 336, 336,
 '{"feature": "campaign_scheduling", "dismissible": true, "category": "optimization"}'::jsonb),

('tip_use_phone_book', 'Transfer Calls Faster with Phone Book', 'Tip about using phone book feature', 'education', 'info',
 '📞 Quick Tip: Set Up Your Phone Book',
 'Did you know? You can add your team members to the Phone Book for instant call transfers. Your AI agents will transfer calls faster when they have pre-configured contacts.',
 'organization', 336, 336,
 '{"feature": "phone_book", "dismissible": true, "trigger_condition": "no_phone_book_entries"}'::jsonb),

('tip_voice_selection', 'Choose the Right Voice for Your Brand', 'Tip about voice selection impact', 'education', 'info',
 '🎤 Voice Selection Matters',
 'Studies show the right AI voice increases engagement by up to 40%. Test different voices in your campaigns to find what resonates best with your audience.',
 'organization', 336, 336,
 '{"feature": "voice_library", "dismissible": true, "trigger_condition": "single_voice_usage"}'::jsonb),

('tip_ai_receptionist_benefits', 'Maximize Your AI Receptionist', 'Tips for getting more from AI receptionist', 'education', 'info',
 '🤖 Get More from Your AI Receptionist',
 'Your AI receptionist can do more than answer calls! Enable appointment scheduling, lead qualification, and FAQ responses to maximize its value. Visit settings to configure these features.',
 'organization', 336, 336,
 '{"feature": "ai_receptionist", "dismissible": true, "trigger_condition": "basic_receptionist_config"}'::jsonb);

-- =====================================================
-- PRODUCT UPDATE NOTIFICATIONS
-- =====================================================

INSERT INTO notification_types (name, display_name, description, category, severity, template_subject, template_body, scope, auto_expire_hours, cooldown_hours, metadata) VALUES
('product_update_new_feature', 'New Feature Available', 'Announcement of new platform feature', 'product_update', 'info',
 '🚀 New Feature: {{feature_name}}',
 'Exciting news! We''ve just launched {{feature_name}}. {{feature_description}} This update is now available to all users. Check it out in your dashboard!',
 'organization', 720, NULL,
 '{"broadcast_type": "feature_launch", "manual_broadcast": true}'::jsonb),

('product_update_improvement', 'Platform Improvement', 'Announcement of platform improvement', 'product_update', 'info',
 '⚡ Improvement: {{improvement_name}}',
 'We''ve made improvements to {{improvement_area}}. {{improvement_details}} These enhancements are live now and should improve your experience.',
 'organization', 720, NULL,
 '{"broadcast_type": "improvement", "manual_broadcast": true}'::jsonb),

('product_update_maintenance', 'Scheduled Maintenance Notice', 'Planned maintenance notification', 'product_update', 'warning',
 '🔧 Scheduled Maintenance: {{maintenance_date}}',
 'We have scheduled maintenance on {{maintenance_date}} from {{start_time}} to {{end_time}}. {{affected_services}} will be temporarily unavailable. We apologize for any inconvenience.',
 'organization', 168, NULL,
 '{"broadcast_type": "maintenance", "manual_broadcast": true, "schedule_required": true}'::jsonb);

-- =====================================================
-- FEATURE DISCOVERY NOTIFICATIONS (Upsell/Cross-sell)
-- =====================================================

INSERT INTO notification_types (name, display_name, description, category, severity, template_subject, template_body, scope, auto_expire_hours, cooldown_hours, metadata) VALUES
('feature_discovery_texting', 'Try AI-Powered SMS', 'Encourage adoption of texting feature', 'feature_discovery', 'info',
 '💬 Boost Engagement with AI-Powered SMS',
 'Your calling campaigns are performing great! Add AI-powered SMS follow-ups to increase response rates by up to 60%. Set up your first SMS campaign today.',
 'organization', 720, 720,
 '{"feature": "ai_texting", "upsell": true, "trigger_condition": "no_texting_campaigns"}'::jsonb),

('feature_discovery_analytics', 'Unlock Advanced Analytics', 'Promote advanced analytics features', 'feature_discovery', 'info',
 '📈 Discover Hidden Insights',
 'You''re making {{total_calls}} calls per week. Our advanced analytics can show you conversion patterns, best calling times, and ROI metrics to optimize your campaigns.',
 'organization', 720, 720,
 '{"feature": "advanced_analytics", "trigger_condition": "high_volume_user"}'::jsonb),

('feature_discovery_integrations', 'Connect Your CRM', 'Encourage CRM integration', 'feature_discovery', 'info',
 '🔗 Sync with Your CRM',
 'Save time and eliminate data entry. Connect Lojiq with Salesforce, HubSpot, or your CRM to automatically sync leads, calls, and outcomes.',
 'organization', 720, 720,
 '{"feature": "crm_integrations", "trigger_condition": "no_active_integrations"}'::jsonb);

-- =====================================================
-- USER-SPECIFIC NOTIFICATIONS
-- =====================================================

INSERT INTO notification_types (name, display_name, description, category, severity, template_subject, template_body, scope, auto_expire_hours, cooldown_hours, metadata) VALUES
('user_personal_milestone', 'Personal Achievement', 'User-specific milestone achievement', 'milestone', 'success',
 '🌟 Personal Milestone: {{achievement_name}}',
 'Congratulations {{user_name}}! You''ve achieved {{achievement_description}}. Your contributions are making a real impact!',
 'user', 336, NULL,
 '{"personal": true, "celebration": true}'::jsonb),

('user_campaign_assigned', 'Campaign Assigned to You', 'User assigned to manage a campaign', 'engagement', 'info',
 '📋 New Campaign Assignment',
 'You''ve been assigned to manage the campaign "{{campaign_name}}". Review the campaign details and settings in your dashboard.',
 'user', 168, NULL,
 '{"personal": true, "requires_action": true}'::jsonb);

-- Create function to clean up expired notifications (scheduled job will use this)
CREATE OR REPLACE FUNCTION cleanup_expired_notifications()
RETURNS INTEGER AS $$
DECLARE
    deleted_count INTEGER;
BEGIN
    DELETE FROM notifications
    WHERE expires_at IS NOT NULL 
      AND expires_at < NOW()
      AND status = 'read';
    
    GET DIAGNOSTICS deleted_count = ROW_COUNT;
    RETURN deleted_count;
END;
$$ LANGUAGE plpgsql;

-- Grant necessary permissions
GRANT SELECT, INSERT, UPDATE, DELETE ON notifications TO authenticated;
GRANT SELECT ON notification_types TO authenticated;

-- Add RLS policies for notifications
ALTER TABLE notifications ENABLE ROW LEVEL SECURITY;

-- Policy: Users can see notifications for their organization
CREATE POLICY "Users can view organization notifications"
    ON notifications FOR SELECT
    USING (
        organization_id IN (
            SELECT organization_id FROM users WHERE id = auth.uid()
        )
        AND (
            user_id IS NULL OR user_id = auth.uid()
        )
    );

-- Policy: System can create notifications
CREATE POLICY "System can create notifications"
    ON notifications FOR INSERT
    WITH CHECK (true); -- Service role will handle this

-- Policy: Users can mark their notifications as read
CREATE POLICY "Users can update their notifications"
    ON notifications FOR UPDATE
    USING (
        organization_id IN (
            SELECT organization_id FROM users WHERE id = auth.uid()
        )
        AND (user_id IS NULL OR user_id = auth.uid())
    );

-- Add helpful comment
COMMENT ON TABLE notification_types IS 'Template definitions for all notification types in the system';
COMMENT ON TABLE notifications IS 'User and organization notifications with read/archive status';
COMMENT ON COLUMN notifications.user_id IS 'NULL = organization-wide notification, non-NULL = user-specific';
COMMENT ON COLUMN notifications.expires_at IS 'NULL = never expires, otherwise auto-hide after this timestamp';
