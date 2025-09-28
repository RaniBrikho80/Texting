-- Add AI Scheduler Permissions
-- These permissions control access to the AI scheduler functionality

INSERT INTO permissions (
    name,
    display_name,
    description,
    category,
    resource_type,
    action,
    scope,
    is_system_permission,
    is_active
) VALUES 
(
    'ai_scheduler:view',
    'View AI Scheduler',
    'View scheduled calls and appointments',
    'ai_scheduler',
    'scheduler',
    'view',
    'organization',
    false,
    true
),
(
    'ai_scheduler:create',
    'Create AI Scheduler',
    'Create new scheduled calls and appointments',
    'ai_scheduler',
    'scheduler',
    'create',
    'organization',
    false,
    true
),
(
    'ai_scheduler:update',
    'Update AI Scheduler',
    'Update existing scheduled calls and appointments',
    'ai_scheduler',
    'scheduler',
    'update',
    'organization',
    false,
    true
),
(
    'ai_scheduler:delete',
    'Delete AI Scheduler',
    'Delete scheduled calls and appointments',
    'ai_scheduler',
    'scheduler',
    'delete',
    'organization',
    false,
    true
);

-- Verify the permissions were created
SELECT name, display_name, category, action, scope FROM permissions 
WHERE name LIKE 'ai_scheduler%' 
ORDER BY name;