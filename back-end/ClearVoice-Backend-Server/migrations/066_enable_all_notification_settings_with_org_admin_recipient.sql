-- Migration: Enable all notification settings and add Organization Admin as default recipient
-- Run this manually in the Supabase SQL Editor
-- This migration updates existing notification settings to be enabled by default
-- and adds the Organization Admin role as the default recipient for all alerts

-- Step 1: Enable all existing notification settings that are currently disabled
UPDATE organization_notification_settings
SET is_enabled = true,
    updated_at = NOW()
WHERE is_enabled = false;

-- Step 2: Add Organization Admin role as default recipient for settings that don't have any recipients
-- This uses a DO block to handle the logic properly
DO $$
DECLARE
    setting_record RECORD;
    org_admin_role_id UUID;
BEGIN
    -- Loop through all notification settings that have no recipients
    FOR setting_record IN 
        SELECT ons.id AS setting_id, ons.organization_id
        FROM organization_notification_settings ons
        LEFT JOIN notification_recipients nr ON nr.notification_setting_id = ons.id
        WHERE nr.id IS NULL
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

-- Step 3: Verify the changes (optional - shows count of enabled settings and recipients added)
SELECT 
    'Notification Settings Enabled' AS metric,
    COUNT(*) AS count
FROM organization_notification_settings
WHERE is_enabled = true

UNION ALL

SELECT 
    'Settings with Recipients' AS metric,
    COUNT(DISTINCT notification_setting_id) AS count
FROM notification_recipients;
