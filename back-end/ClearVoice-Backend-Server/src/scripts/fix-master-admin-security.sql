-- Fix Master Admin Security Issue
-- Master Admin should NEVER be a template available for assignment

-- Step 1: Update master_admin to ensure it's NOT a template
UPDATE roles 
SET is_system_template = false
WHERE slug IN ('master_admin', 'super_admin', 'system_admin');

-- Step 2: Verify no organization has master_admin as a role template
-- These are system-level roles and should never be organization roles
DELETE FROM roles 
WHERE slug IN ('master_admin', 'super_admin', 'system_admin')
  AND organization_id IS NOT NULL;

-- Step 3: Check if master_admin was incorrectly added as a template
SELECT 'SECURITY CHECK: System roles marked as templates' as check_type,
       name, slug, is_system_template, organization_id
FROM roles 
WHERE slug IN ('master_admin', 'super_admin', 'system_admin')
  AND (is_system_template = true OR organization_id IS NOT NULL);

-- Step 4: Show all actual templates that should be available
SELECT 'Available Role Templates' as template_type,
       name, slug, is_system_template
FROM roles 
WHERE is_system_template = true
  AND is_active = true
  AND slug NOT IN ('master_admin', 'super_admin', 'system_admin')
ORDER BY name;