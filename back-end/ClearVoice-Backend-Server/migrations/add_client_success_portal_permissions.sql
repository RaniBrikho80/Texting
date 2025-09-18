-- ================================================
-- Client Success Portal Permissions Migration
-- ================================================
-- This migration modifies the permissions constraints to allow Portal category
-- and new actions, then adds the 15 new portal-specific permissions required 
-- for the Client Success Portal functionality as outlined in the 
-- CLIENT_SUCCESS_PORTAL_ARCHITECTURE_PLAN.md

-- Step 1: Drop the existing check constraints
ALTER TABLE permissions DROP CONSTRAINT IF EXISTS chk_permissions_category;
ALTER TABLE permissions DROP CONSTRAINT IF EXISTS chk_permissions_action;

-- Step 2: Recreate the category constraint to include 'portal'
ALTER TABLE permissions ADD CONSTRAINT chk_permissions_category 
CHECK (((category)::text = ANY ((ARRAY[
    'system'::character varying, 
    'organization'::character varying, 
    'user'::character varying, 
    'campaign'::character varying, 
    'did'::character varying, 
    'billing'::character varying, 
    'reporting'::character varying, 
    'ai_agent'::character varying, 
    'transfer'::character varying,
    'portal'::character varying
])::text[])));

-- Step 3: Recreate the action constraint to include 'assign' and 'send'
ALTER TABLE permissions ADD CONSTRAINT chk_permissions_action 
CHECK (((action)::text = ANY ((ARRAY[
    'create'::character varying, 
    'read'::character varying, 
    'update'::character varying, 
    'delete'::character varying, 
    'execute'::character varying, 
    'manage'::character varying, 
    'view'::character varying, 
    'purchase'::character varying, 
    'release'::character varying, 
    'configure'::character varying,
    'assign'::character varying,
    'send'::character varying
])::text[])));

-- Step 4: Add portal permissions to the permissions table
INSERT INTO permissions (name, display_name, description, category, action) VALUES 
    ('portal_leads:read', 'View Portal Leads', 'View portal leads', 'portal', 'read'),
    ('portal_leads:create', 'Create Portal Leads', 'Create new portal leads', 'portal', 'create'),
    ('portal_leads:update', 'Update Portal Leads', 'Update existing portal leads', 'portal', 'update'),
    ('portal_leads:delete', 'Delete Portal Leads', 'Delete portal leads', 'portal', 'delete'),
    ('portal_leads:assign', 'Assign Portal Leads', 'Assign portal leads to CSMs', 'portal', 'assign'),
    ('portal_sms:read', 'View SMS Messages', 'View SMS messages', 'portal', 'read'),
    ('portal_sms:send', 'Send SMS Messages', 'Send SMS messages', 'portal', 'send'),
    ('portal_tasks:read', 'View Portal Tasks', 'View portal tasks', 'portal', 'read'),
    ('portal_tasks:create', 'Create Portal Tasks', 'Create new portal tasks', 'portal', 'create'),
    ('portal_tasks:update', 'Update Portal Tasks', 'Update existing portal tasks', 'portal', 'update'),
    ('portal_tasks:delete', 'Delete Portal Tasks', 'Delete portal tasks', 'portal', 'delete'),
    ('portal_templates:read', 'View SMS Templates', 'View SMS templates', 'portal', 'read'),
    ('portal_templates:create', 'Create SMS Templates', 'Create new SMS templates', 'portal', 'create'),
    ('portal_templates:update', 'Update SMS Templates', 'Update existing SMS templates', 'portal', 'update'),
    ('portal_templates:delete', 'Delete SMS Templates', 'Delete SMS templates', 'portal', 'delete');

-- Step 5: Add indexes for better query performance on portal permissions
CREATE INDEX IF NOT EXISTS idx_permissions_portal_category ON permissions(category) WHERE category = 'portal';

-- Migration completed successfully
-- The following changes have been made:
-- 1. Updated permissions category constraint to allow 'portal' category
-- 2. Updated permissions action constraint to allow 'assign' and 'send' actions
-- 3. Added 15 new permissions for the Client Success Portal:
-- 
-- LEAD MANAGEMENT (5 permissions):
-- - portal_leads:read - View portal leads
-- - portal_leads:create - Create new portal leads  
-- - portal_leads:update - Update existing portal leads
-- - portal_leads:delete - Delete portal leads
-- - portal_leads:assign - Assign portal leads to CSMs
--
-- SMS COMMUNICATION (2 permissions):
-- - portal_sms:read - View SMS messages
-- - portal_sms:send - Send SMS messages
--
-- TASK MANAGEMENT (4 permissions):
-- - portal_tasks:read - View portal tasks
-- - portal_tasks:create - Create new portal tasks
-- - portal_tasks:update - Update existing portal tasks
-- - portal_tasks:delete - Delete portal tasks
--
-- TEMPLATE MANAGEMENT (4 permissions):
-- - portal_templates:read - View SMS templates
-- - portal_templates:create - Create new SMS templates
-- - portal_templates:update - Update existing SMS templates
-- - portal_templates:delete - Delete SMS templates
--
-- Total: 15 new permissions added for comprehensive portal access control