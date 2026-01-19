-- Migration 067: Consolidate campaign_90_percent and campaign_completed into campaign_milestones
-- This migration:
-- 1. Adds campaign_milestones to the org_alert_type enum
-- 2. Adds a milestones JSONB column to organization_notification_settings if not exists
-- 3. Adds last_milestone_progress column to campaigns table for tracking progress
-- 4. Creates campaign_milestones settings for organizations that had campaign_90_percent or campaign_completed
-- 5. Migrates recipients from old alert types to the new campaign_milestones type
-- 6. Removes old campaign_90_percent and campaign_completed settings

-- Step 0: Add campaign_milestones to the org_alert_type enum
ALTER TYPE org_alert_type ADD VALUE IF NOT EXISTS 'campaign_milestones';

-- Step 0b: Add notification type for campaign milestones
INSERT INTO notification_types (name, display_name, description, severity, default_channels, template_subject, template_body, template_variables, is_system_type) VALUES
('org_campaign_milestones', 'Campaign Milestone Reached', 'Alert when a campaign reaches a configured progress milestone', 'info', ARRAY['in_app', 'email']::delivery_channel[], 
 'Campaign Milestone - {{organization_name}}', 
 'Campaign "{{campaign_name}}" has reached {{milestone}}% completion.', 
 '{"organization_name": "string", "campaign_name": "string", "milestone": "number", "progress": "number"}', true)
ON CONFLICT (name) DO NOTHING;

-- Step 1: Add milestones column if it doesn't exist
ALTER TABLE organization_notification_settings 
ADD COLUMN IF NOT EXISTS milestones JSONB DEFAULT NULL;

-- Step 1b: Add last_milestone_progress to campaigns for tracking progress between calls
ALTER TABLE campaigns 
ADD COLUMN IF NOT EXISTS last_milestone_progress INTEGER DEFAULT 0;

-- Step 1c: Backfill last_milestone_progress for existing campaigns to prevent retroactive milestone floods
-- Progress = (leads with attempts / total leads) * 100
UPDATE campaigns c
SET last_milestone_progress = COALESCE(
    (
        SELECT CASE 
            WHEN total_count = 0 THEN 0
            ELSE ROUND((attempted_count::numeric / total_count) * 100)
        END
        FROM (
            SELECT 
                COUNT(*) as total_count,
                COUNT(*) FILTER (WHERE campaign_attempts > 0) as attempted_count
            FROM leads l
            WHERE l.campaign_id = c.id
        ) counts
    ),
    0
)
WHERE c.last_milestone_progress = 0 OR c.last_milestone_progress IS NULL;

-- Step 2: Create campaign_milestones for organizations that don't have it yet
-- Copy settings from campaign_90_percent or campaign_completed if they exist
INSERT INTO organization_notification_settings (
    organization_id, 
    alert_type, 
    is_enabled, 
    delivery_method, 
    threshold_value,
    threshold_unit,
    milestones,
    custom_message,
    cooldown_minutes,
    created_at,
    updated_at
)
SELECT DISTINCT ON (organization_id)
    organization_id,
    'campaign_milestones' as alert_type,
    is_enabled,
    delivery_method,
    NULL as threshold_value,
    'percent' as threshold_unit,
    '[25, 50, 75, 90, 100]'::jsonb as milestones,
    custom_message,
    cooldown_minutes,
    NOW() as created_at,
    NOW() as updated_at
FROM organization_notification_settings
WHERE alert_type IN ('campaign_90_percent', 'campaign_completed')
AND organization_id NOT IN (
    SELECT organization_id FROM organization_notification_settings WHERE alert_type = 'campaign_milestones'
)
ORDER BY organization_id, 
    CASE WHEN alert_type = 'campaign_completed' THEN 0 ELSE 1 END;

-- Step 3: Migrate recipients from old alert types to new campaign_milestones
INSERT INTO notification_recipients (
    notification_setting_id,
    recipient_type,
    user_id,
    role_id,
    created_at,
    created_by
)
SELECT 
    new_setting.id as notification_setting_id,
    old_recipients.recipient_type,
    old_recipients.user_id,
    old_recipients.role_id,
    NOW() as created_at,
    old_recipients.created_by
FROM notification_recipients old_recipients
JOIN organization_notification_settings old_setting 
    ON old_recipients.notification_setting_id = old_setting.id
JOIN organization_notification_settings new_setting 
    ON new_setting.organization_id = old_setting.organization_id 
    AND new_setting.alert_type = 'campaign_milestones'
WHERE old_setting.alert_type IN ('campaign_90_percent', 'campaign_completed')
AND NOT EXISTS (
    SELECT 1 FROM notification_recipients existing
    WHERE existing.notification_setting_id = new_setting.id
    AND (
        (existing.user_id IS NOT NULL AND existing.user_id = old_recipients.user_id)
        OR (existing.role_id IS NOT NULL AND existing.role_id = old_recipients.role_id)
    )
);

-- Step 4: Add Organization Admin as default recipient for campaign_milestones without recipients
DO $$
DECLARE
    setting_record RECORD;
    org_admin_role_id UUID;
BEGIN
    -- Loop through all campaign_milestones settings that have no recipients
    FOR setting_record IN 
        SELECT ons.id AS setting_id, ons.organization_id
        FROM organization_notification_settings ons
        LEFT JOIN notification_recipients nr ON nr.notification_setting_id = ons.id
        WHERE ons.alert_type = 'campaign_milestones'
        AND nr.id IS NULL
    LOOP
        -- Find the organization_admin role for this organization
        SELECT id INTO org_admin_role_id
        FROM roles
        WHERE organization_id = setting_record.organization_id
          AND slug = 'organization_admin'
        LIMIT 1;
        
        -- If we found an org admin role, add it as a recipient
        IF org_admin_role_id IS NOT NULL THEN
            INSERT INTO notification_recipients (
                notification_setting_id,
                recipient_type,
                role_id,
                created_at
            ) VALUES (
                setting_record.setting_id,
                'role',
                org_admin_role_id,
                NOW()
            )
            ON CONFLICT DO NOTHING;
        END IF;
    END LOOP;
END $$;

-- Step 5: Delete old recipients for campaign_90_percent and campaign_completed
DELETE FROM notification_recipients 
WHERE notification_setting_id IN (
    SELECT id FROM organization_notification_settings 
    WHERE alert_type IN ('campaign_90_percent', 'campaign_completed')
);

-- Step 6: Delete old campaign_90_percent and campaign_completed settings
DELETE FROM organization_notification_settings 
WHERE alert_type IN ('campaign_90_percent', 'campaign_completed');

-- Step 7: Add index on milestones column for efficient querying
CREATE INDEX IF NOT EXISTS idx_org_notification_settings_milestones 
ON organization_notification_settings USING gin (milestones) 
WHERE milestones IS NOT NULL;
