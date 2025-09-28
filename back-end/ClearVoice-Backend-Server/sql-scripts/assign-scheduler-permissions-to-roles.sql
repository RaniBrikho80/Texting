-- Assign AI Scheduler Permissions to Administrative Roles
-- This script assigns ai_scheduler permissions to key administrative roles
-- Run this script in Supabase SQL Editor to enable scheduler functionality

-- IMPORTANT: This script fixes the RBAC permissions issue that prevents
-- calendar integration from working properly in production

-- Permission IDs (verified from database):
-- ai_scheduler:view    -> f47e5b5b-a4e3-4e02-825d-fc5c611c21d6
-- ai_scheduler:create  -> 92b2b012-be15-4dc4-8478-42cec75b8b51  
-- ai_scheduler:update  -> 9c5cd22d-cfde-4a11-8490-0207adec7795
-- ai_scheduler:delete  -> d3d17256-a03b-4e56-94ea-1508a7ddd963

-- Step 1: Assign permissions to Master Admin role
INSERT INTO role_permissions (role_id, permission_id, granted_at, is_active) 
SELECT r.id, p.id, NOW(), true
FROM roles r, permissions p
WHERE r.name = 'Master Admin' 
  AND p.name IN ('ai_scheduler:view', 'ai_scheduler:create', 'ai_scheduler:update', 'ai_scheduler:delete')
  AND NOT EXISTS (
    SELECT 1 FROM role_permissions rp 
    WHERE rp.role_id = r.id AND rp.permission_id = p.id
  );

-- Step 2: Assign permissions to Organization Admin roles
INSERT INTO role_permissions (role_id, permission_id, granted_at, is_active) 
SELECT r.id, p.id, NOW(), true
FROM roles r, permissions p
WHERE r.name = 'Organization Admin' 
  AND p.name IN ('ai_scheduler:view', 'ai_scheduler:create', 'ai_scheduler:update', 'ai_scheduler:delete')
  AND NOT EXISTS (
    SELECT 1 FROM role_permissions rp 
    WHERE rp.role_id = r.id AND rp.permission_id = p.id
  );

-- Step 3: Assign permissions to Manager roles
INSERT INTO role_permissions (role_id, permission_id, granted_at, is_active) 
SELECT r.id, p.id, NOW(), true
FROM roles r, permissions p
WHERE r.name = 'Manager' 
  AND p.name IN ('ai_scheduler:view', 'ai_scheduler:create', 'ai_scheduler:update', 'ai_scheduler:delete')
  AND NOT EXISTS (
    SELECT 1 FROM role_permissions rp 
    WHERE rp.role_id = r.id AND rp.permission_id = p.id
  );

-- Step 4: Assign permissions to Law Firm Admin roles
INSERT INTO role_permissions (role_id, permission_id, granted_at, is_active) 
SELECT r.id, p.id, NOW(), true
FROM roles r, permissions p
WHERE r.name = 'Law Firm Admin' 
  AND p.name IN ('ai_scheduler:view', 'ai_scheduler:create', 'ai_scheduler:update', 'ai_scheduler:delete')
  AND NOT EXISTS (
    SELECT 1 FROM role_permissions rp 
    WHERE rp.role_id = r.id AND rp.permission_id = p.id
  );

-- Step 5: Assign view and create permissions to Team Leader roles (limited access)
INSERT INTO role_permissions (role_id, permission_id, granted_at, is_active) 
SELECT r.id, p.id, NOW(), true
FROM roles r, permissions p
WHERE r.name = 'Team Leader' 
  AND p.name IN ('ai_scheduler:view', 'ai_scheduler:create')
  AND NOT EXISTS (
    SELECT 1 FROM role_permissions rp 
    WHERE rp.role_id = r.id AND rp.permission_id = p.id
  );

-- Verification: Check how many permissions were assigned
SELECT 
  r.name as role_name, 
  COUNT(rp.id) as scheduler_permissions_count
FROM roles r
LEFT JOIN role_permissions rp ON r.id = rp.role_id
LEFT JOIN permissions p ON rp.permission_id = p.id
WHERE p.name LIKE 'ai_scheduler%'
GROUP BY r.name
ORDER BY r.name;

-- Final verification: Show all role-permission assignments for scheduler
SELECT 
  r.name as role_name,
  p.name as permission_name,
  'ASSIGNED' as status
FROM roles r
JOIN role_permissions rp ON r.id = rp.role_id  
JOIN permissions p ON rp.permission_id = p.id
WHERE p.name LIKE 'ai_scheduler%'
ORDER BY r.name, p.name;