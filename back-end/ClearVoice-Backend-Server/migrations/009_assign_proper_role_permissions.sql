-- Fix RBAC role permissions - assign proper permissions to each role based on their intended function
-- This migration assigns permissions to all existing roles in all organizations

-- Helper function to assign permissions to roles by slug
DO $$ 
DECLARE
    role_record RECORD;
    permission_record RECORD;
    org_id UUID;
BEGIN
    -- Loop through all organizations to assign permissions to their roles
    FOR org_id IN SELECT id FROM organizations LOOP
        
        RAISE NOTICE 'Assigning permissions for organization: %', org_id;
        
        -- ====================
        -- TEAM MEMBER (Basic User Role) 
        -- ====================
        IF EXISTS (SELECT 1 FROM roles WHERE organization_id = org_id AND slug = 'team_member') THEN
            -- Basic organization permissions
            INSERT INTO role_permissions (id, role_id, permission_id, granted_at, is_active)
            SELECT gen_random_uuid(), r.id, p.id, NOW(), true
            FROM roles r, permissions p
            WHERE r.organization_id = org_id 
              AND r.slug = 'team_member'
              AND p.name IN (
                'organizations:read_features_own',
                'organizations.read_features_own',
                'organization.view',
                'view_campaigns',
                'campaigns.view',
                'campaign.view',
                'leads.view',
                'view_reports',
                'reports.view',
                'reporting.view',
                'dids.view',
                'did.view',
                'dids:read_own',
                'calls.view',
                'transfers.view',
                'ai_agents.view',
                'ai_agent.view',
                'users.view',
                'user.view'
              )
            ON CONFLICT DO NOTHING;
            
            RAISE NOTICE 'Assigned basic permissions to team_member role';
        END IF;

        -- ====================
        -- MANAGER (Team Lead Role)
        -- ====================
        IF EXISTS (SELECT 1 FROM roles WHERE organization_id = org_id AND slug = 'manager') THEN
            -- All team member permissions plus management permissions
            INSERT INTO role_permissions (id, role_id, permission_id, granted_at, is_active)
            SELECT gen_random_uuid(), r.id, p.id, NOW(), true
            FROM roles r, permissions p
            WHERE r.organization_id = org_id 
              AND r.slug = 'manager'
              AND p.name IN (
                -- Basic permissions (same as team member)
                'organizations:read_features_own',
                'organizations.read_features_own',
                'organization.view',
                'view_campaigns',
                'campaigns.view',
                'campaign.view',
                'leads.view',
                'view_reports',
                'reports.view',
                'reporting.view',
                'dids.view',
                'did.view',
                'dids:read_own',
                'calls.view',
                'transfers.view',
                'ai_agents.view',
                'ai_agent.view',
                'users.view',
                'user.view',
                -- Additional manager permissions
                'campaigns.create',
                'campaigns.update',
                'campaigns.manage',
                'campaign.create',
                'campaign.update',
                'campaign.manage',
                'leads.create',
                'leads.update',
                'campaigns.manage_leads',
                'reports.create',
                'reports.export',
                'reporting.generate',
                'ai_agents.create',
                'ai_agents.update',
                'ai_agent.update',
                'calls.manage',
                'transfers.manage'
              )
            ON CONFLICT DO NOTHING;
            
            RAISE NOTICE 'Assigned management permissions to manager role';
        END IF;

        -- ====================
        -- ORGANIZATION ADMIN (Full Org Control)
        -- ====================
        IF EXISTS (SELECT 1 FROM roles WHERE organization_id = org_id AND slug = 'organization_admin') THEN
            -- All permissions for organization administration
            INSERT INTO role_permissions (id, role_id, permission_id, granted_at, is_active)
            SELECT gen_random_uuid(), r.id, p.id, NOW(), true
            FROM roles r, permissions p
            WHERE r.organization_id = org_id 
              AND r.slug = 'organization_admin'
              AND p.name IN (
                -- All basic permissions
                'organizations:read_features',
                'organizations.read_features',
                'organizations:read_features_own',
                'organizations.read_features_own',
                'organization.view',
                'organization.update',
                'organization:manage',
                'organization:manage_settings',
                'organization:manage_users',
                'organization.manage_users',
                'organization.manage_roles',
                'organization.assign_roles',
                'organization.view_permissions',
                'organization:view_admins',
                'organization:manage_admins',
                -- Campaign management
                'view_campaigns',
                'campaigns.view',
                'campaign.view',
                'campaigns.create',
                'campaigns.update',
                'campaigns.delete',
                'campaigns.manage',
                'campaigns.execute',
                'campaign.create',
                'campaign.update',
                'campaign.delete',
                'campaign.manage',
                'manage_campaigns',
                'create_campaigns',
                'edit_campaigns',
                'delete_campaigns',
                -- Lead management
                'leads.view',
                'leads.create',
                'leads.update',
                'leads.delete',
                'campaigns.manage_leads',
                'campaigns:read_leads',
                -- Billing access
                'billing.view',
                'billing:read_own',
                'organization:manage_billing',
                -- Reports
                'view_reports',
                'reports.view',
                'reports.create',
                'reports.export',
                'reports.manage',
                'reporting.view',
                'reporting.generate',
                'generate_reports',
                'export_reports',
                'organization:view_reports',
                -- DIDs
                'dids.view',
                'did.view',
                'dids:read',
                'dids:read_own',
                'dids.configure',
                'did.create',
                'did.update',
                'did.manage',
                'dids:manage',
                -- Users
                'users.view',
                'users.create',
                'users.update',
                'users.delete',
                'user.view',
                -- AI Agents
                'ai_agents.view',
                'ai_agents.create',
                'ai_agents.update',
                'ai_agents.delete',
                'ai_agents.manage_prompts',
                'ai_agent.view',
                'ai_agent.update',
                'ai_agent.manage',
                -- Calls and transfers
                'calls.view',
                'calls.manage',
                'transfers.view',
                'transfers.manage',
                -- Autodialer
                'autodialer.view',
                'autodialer.manage',
                'autodialer:read',
                'autodialer:read_own'
              )
            ON CONFLICT DO NOTHING;
            
            RAISE NOTICE 'Assigned full admin permissions to organization_admin role';
        END IF;

        -- ====================
        -- BILLING ADMIN (Billing Focus)
        -- ====================
        IF EXISTS (SELECT 1 FROM roles WHERE organization_id = org_id AND slug = 'billing_admin') THEN
            INSERT INTO role_permissions (id, role_id, permission_id, granted_at, is_active)
            SELECT gen_random_uuid(), r.id, p.id, NOW(), true
            FROM roles r, permissions p
            WHERE r.organization_id = org_id 
              AND r.slug = 'billing_admin'
              AND p.name IN (
                -- Basic permissions
                'organizations:read_features_own',
                'organizations.read_features_own',
                'organization.view',
                'view_reports',
                'reports.view',
                'reporting.view',
                -- Full billing permissions
                'billing.view',
                'billing.manage',
                'billing.reports',
                'billing.view_usage',
                'billing:read',
                'billing:read_own',
                'billing:manage',
                'organization:manage_billing',
                -- Usage and reports
                'reports.create',
                'reports.export',
                'reporting.generate',
                'generate_reports',
                'export_reports'
              )
            ON CONFLICT DO NOTHING;
            
            RAISE NOTICE 'Assigned billing permissions to billing_admin role';
        END IF;

        -- ====================
        -- USER MANAGER (User Focus)
        -- ====================
        IF EXISTS (SELECT 1 FROM roles WHERE organization_id = org_id AND slug = 'user_manager') THEN
            INSERT INTO role_permissions (id, role_id, permission_id, granted_at, is_active)
            SELECT gen_random_uuid(), r.id, p.id, NOW(), true
            FROM roles r, permissions p
            WHERE r.organization_id = org_id 
              AND r.slug = 'user_manager'
              AND p.name IN (
                -- Basic permissions
                'organizations:read_features_own',
                'organizations.read_features_own',
                'organization.view',
                'view_reports',
                'reports.view',
                'reporting.view',
                -- User management permissions
                'users.view',
                'users.create',
                'users.update',
                'users.delete',
                'user.view',
                'organization.manage_users',
                'organization:manage_users',
                'organization.assign_roles',
                'organization.view_permissions'
              )
            ON CONFLICT DO NOTHING;
            
            RAISE NOTICE 'Assigned user management permissions to user_manager role';
        END IF;

        -- ====================
        -- LOAN OFFICER (Mortgage Industry Template)
        -- ====================
        IF EXISTS (SELECT 1 FROM roles WHERE organization_id = org_id AND slug = 'loan_officer') THEN
            INSERT INTO role_permissions (id, role_id, permission_id, granted_at, is_active)
            SELECT gen_random_uuid(), r.id, p.id, NOW(), true
            FROM roles r, permissions p
            WHERE r.organization_id = org_id 
              AND r.slug = 'loan_officer'
              AND p.name IN (
                -- Basic permissions
                'organizations:read_features_own',
                'organizations.read_features_own',
                'organization.view',
                'view_campaigns',
                'campaigns.view',
                'campaign.view',
                'leads.view',
                'leads.create',
                'leads.update',
                'view_reports',
                'reports.view',
                'reporting.view',
                'calls.view',
                'transfers.view',
                'ai_agents.view',
                'ai_agent.view',
                -- Lead management (primary function)
                'campaigns.manage_leads',
                'campaigns:read_leads',
                -- DID access for calls
                'dids.view',
                'did.view',
                'dids:read_own'
              )
            ON CONFLICT DO NOTHING;
            
            RAISE NOTICE 'Assigned loan officer permissions';
        END IF;

        -- ====================
        -- TEAM LEADER (Mortgage Industry Template)
        -- ====================
        IF EXISTS (SELECT 1 FROM roles WHERE organization_id = org_id AND slug = 'team_leader') THEN
            INSERT INTO role_permissions (id, role_id, permission_id, granted_at, is_active)
            SELECT gen_random_uuid(), r.id, p.id, NOW(), true
            FROM roles r, permissions p
            WHERE r.organization_id = org_id 
              AND r.slug = 'team_leader'
              AND p.name IN (
                -- All loan officer permissions
                'organizations:read_features_own',
                'organizations.read_features_own',
                'organization.view',
                'view_campaigns',
                'campaigns.view',
                'campaign.view',
                'leads.view',
                'leads.create',
                'leads.update',
                'view_reports',
                'reports.view',
                'reporting.view',
                'calls.view',
                'transfers.view',
                'ai_agents.view',
                'ai_agent.view',
                'campaigns.manage_leads',
                'campaigns:read_leads',
                'dids.view',
                'did.view',
                'dids:read_own',
                -- Additional team management
                'campaigns.create',
                'campaigns.update',
                'campaigns.manage',
                'campaign.create',
                'campaign.update',
                'campaign.manage',
                'reports.create',
                'reporting.generate',
                'users.view',
                'user.view',
                'calls.manage',
                'transfers.manage'
              )
            ON CONFLICT DO NOTHING;
            
            RAISE NOTICE 'Assigned team leader permissions';
        END IF;

    END LOOP;
    
    RAISE NOTICE 'Completed permission assignment for all organizations';
END $$;

-- Verify the permission assignments
DO $$
DECLARE
    role_stats RECORD;
BEGIN
    RAISE NOTICE 'Permission assignment summary:';
    FOR role_stats IN 
        SELECT r.name, r.slug, COUNT(rp.permission_id) as permission_count
        FROM roles r 
        LEFT JOIN role_permissions rp ON r.id = rp.role_id 
        GROUP BY r.id, r.name, r.slug 
        ORDER BY r.name
    LOOP
        RAISE NOTICE 'Role % (%) has % permissions', role_stats.name, role_stats.slug, role_stats.permission_count;
    END LOOP;
END $$;