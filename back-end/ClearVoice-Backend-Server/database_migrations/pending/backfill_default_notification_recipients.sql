-- Backfill Default Notification Recipients
-- This migration adds the Organization Admin role as a default recipient for all
-- notification settings that don't currently have any recipients configured.
-- 
-- Run this manually in the Supabase SQL Editor.
-- 
-- Created: 2026-01-19
-- Purpose: Ensure all organizations have Organization Admins preset as default recipients for alerts

-- Step 1: Preview - Organizations that will be updated (dry run)
-- Run this first to see what will be affected:
/*
SELECT 
    o.name AS organization_name,
    ons.alert_type,
    r.name AS admin_role_name,
    r.id AS role_id,
    ons.id AS notification_setting_id
FROM organization_notification_settings ons
JOIN organizations o ON o.id = ons.organization_id
JOIN roles r ON r.organization_id = ons.organization_id 
    AND r.slug IN ('organization_admin', 'org_admin')
WHERE NOT EXISTS (
        SELECT 1 
        FROM notification_recipients nr 
        WHERE nr.notification_setting_id = ons.id
    )
ORDER BY o.name, ons.alert_type;
*/

-- Step 2: Preview - Organizations missing an Organization Admin role (won't be updated)
-- These organizations don't have an organization_admin or org_admin role and will be skipped:
/*
SELECT DISTINCT
    o.id AS organization_id,
    o.name AS organization_name
FROM organization_notification_settings ons
JOIN organizations o ON o.id = ons.organization_id
WHERE NOT EXISTS (
    SELECT 1 
    FROM roles r 
    WHERE r.organization_id = o.id 
        AND r.slug IN ('organization_admin', 'org_admin')
)
ORDER BY o.name;
*/

-- Step 3: Insert Organization Admin as default recipient for notification settings without recipients
INSERT INTO notification_recipients (notification_setting_id, recipient_type, role_id, created_at)
SELECT DISTINCT ON (ons.id)
    ons.id AS notification_setting_id,
    'role' AS recipient_type,
    r.id AS role_id,
    NOW() AS created_at
FROM organization_notification_settings ons
JOIN organizations o ON o.id = ons.organization_id
JOIN roles r ON r.organization_id = ons.organization_id 
    AND r.slug IN ('organization_admin', 'org_admin')
WHERE NOT EXISTS (
        SELECT 1 
        FROM notification_recipients nr 
        WHERE nr.notification_setting_id = ons.id
    )
ORDER BY ons.id, r.slug;

-- Step 4: Verify the results
SELECT 
    o.name AS organization_name,
    COUNT(DISTINCT ons.id) AS settings_with_recipients
FROM organization_notification_settings ons
JOIN organizations o ON o.id = ons.organization_id
JOIN notification_recipients nr ON nr.notification_setting_id = ons.id
GROUP BY o.name
ORDER BY o.name;
