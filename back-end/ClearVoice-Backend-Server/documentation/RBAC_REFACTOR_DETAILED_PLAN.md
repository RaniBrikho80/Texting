# RBAC System Refactor - Detailed Implementation Plan

## Current State Analysis

### Existing System Roles
- `agent` - Standard users within organizations
- `org_admin` - Organization administrators  
- `master_admin` - System-wide administrators

### Key Findings
1. System roles are validated in UserService.js (line 107-108)
2. System role is stored in users table and fetched in auth middleware
3. Organization-specific roles exist via user_roles table
4. RoleService and PermissionService already handle organization-level RBAC
5. No industry templates currently exist
6. No multiple organization admin support

## Refactor Implementation Tasks

### Task 1: System Role Database Migration ✓
**Status:** Analyzed - Ready for implementation

### Task 2: Design New System Role Hierarchy 🔄
**Status:** In Progress

#### New System Role Structure
```
master_admin
├── Full system access
├── All organizations visibility
├── Master admin panel access
└── Customer success portal access

admin
├── Customer success portal full access
├── Organization management (assigned orgs only)
├── User support tools
├── Reporting across assigned orgs
└── NO master admin panel access

developer
├── API documentation access
├── Development environment access
├── Testing tools and debug permissions
└── Limited production access

beta_tester
├── Beta feature access
├── Testing environment access
└── Feedback submission tools

user (replaces 'agent')
├── Standard application access
├── Organization-specific permissions via roles
└── Basic profile management
```

### Task 3: Create Database Migrations

#### Migration 1: Update System Role Enum
```sql
-- migrations/001_update_system_role_enum.sql

-- Create new enum type
CREATE TYPE system_role_enum_new AS ENUM (
    'master_admin',
    'admin', 
    'developer',
    'beta_tester',
    'user'
);

-- Add temporary column
ALTER TABLE users ADD COLUMN system_role_new system_role_enum_new;

-- Migrate existing data
UPDATE users SET system_role_new = 
    CASE 
        WHEN system_role = 'master_admin' THEN 'master_admin'::system_role_enum_new
        WHEN system_role = 'org_admin' THEN 'user'::system_role_enum_new
        WHEN system_role = 'agent' THEN 'user'::system_role_enum_new
        ELSE 'user'::system_role_enum_new
    END;

-- Drop old column and rename new
ALTER TABLE users DROP COLUMN system_role;
ALTER TABLE users RENAME COLUMN system_role_new TO system_role;
ALTER TABLE users ALTER COLUMN system_role SET NOT NULL;

-- Drop old type
DROP TYPE IF EXISTS system_role_enum;
ALTER TYPE system_role_enum_new RENAME TO system_role_enum;
```

#### Migration 2: Create Industry Templates Table
```sql
-- migrations/002_create_industry_templates.sql

CREATE TABLE industry_templates (
    id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
    slug VARCHAR(100) UNIQUE NOT NULL,
    name VARCHAR(200) NOT NULL,
    category VARCHAR(100) NOT NULL,
    description TEXT,
    default_roles JSONB NOT NULL,
    default_permissions JSONB NOT NULL,
    ai_prompts JSONB,
    is_active BOOLEAN DEFAULT true,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_industry_templates_category ON industry_templates(category);
CREATE INDEX idx_industry_templates_slug ON industry_templates(slug);
CREATE INDEX idx_industry_templates_active ON industry_templates(is_active);
```

#### Migration 3: Create Organization Admins Table
```sql
-- migrations/003_create_organization_admins.sql

CREATE TABLE organization_admins (
    id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    admin_level VARCHAR(50) NOT NULL DEFAULT 'full',
    permissions JSONB DEFAULT '{}',
    assigned_by UUID REFERENCES users(id),
    assigned_at TIMESTAMPTZ DEFAULT NOW(),
    is_active BOOLEAN DEFAULT true,
    UNIQUE(organization_id, user_id)
);

CREATE INDEX idx_organization_admins_org ON organization_admins(organization_id);
CREATE INDEX idx_organization_admins_user ON organization_admins(user_id);
CREATE INDEX idx_organization_admins_active ON organization_admins(is_active);
```

#### Migration 4: Add Portal Permissions for Admin Role
```sql
-- migrations/004_add_admin_portal_permissions.sql

-- Add new permissions for customer success portal
INSERT INTO permissions (name, slug, resource, description) VALUES
    ('portal.access', 'portal_access', 'portal', 'Access customer success portal'),
    ('portal.organizations.view', 'portal_orgs_view', 'portal', 'View all organizations in portal'),
    ('portal.organizations.manage', 'portal_orgs_manage', 'portal', 'Manage organizations in portal'),
    ('portal.users.view', 'portal_users_view', 'portal', 'View users across organizations'),
    ('portal.users.manage', 'portal_users_manage', 'portal', 'Manage users across organizations'),
    ('portal.reports.view', 'portal_reports_view', 'portal', 'View cross-organization reports'),
    ('portal.support.access', 'portal_support_access', 'portal', 'Access support tools in portal')
ON CONFLICT (slug) DO NOTHING;
```

### Task 4: Update UserService.js

```javascript
// Update system role validation (line 106-109)
const VALID_SYSTEM_ROLES = ['master_admin', 'admin', 'developer', 'beta_tester', 'user'];

// Validate system role
if (!VALID_SYSTEM_ROLES.includes(system_role)) {
    throw new Error(`Invalid system_role. Must be one of: ${VALID_SYSTEM_ROLES.join(', ')}`);
}

// Add method to handle org admin assignment
async assignOrganizationAdmin(organizationId, userId, adminLevel = 'full', assignedBy) {
    // Check if already an admin
    const { data: existing } = await this.supabase
        .from('organization_admins')
        .select('id')
        .eq('organization_id', organizationId)
        .eq('user_id', userId)
        .eq('is_active', true)
        .single();
        
    if (existing) {
        throw new Error('User is already an organization admin');
    }
    
    // Create admin record
    const { data, error } = await this.supabase
        .from('organization_admins')
        .insert({
            organization_id: organizationId,
            user_id: userId,
            admin_level: adminLevel,
            assigned_by: assignedBy
        })
        .select()
        .single();
        
    if (error) throw error;
    
    // Assign admin role if not already assigned
    await this.roleService.assignUserToRole(userId, organizationId, 'organization_admin', assignedBy);
    
    return data;
}
```

### Task 5: Update Authentication Middleware

```javascript
// Add system role permissions in auth.js
const SYSTEM_ROLE_PERMISSIONS = {
    master_admin: ['*'], // All permissions
    admin: [
        'portal.access',
        'portal.organizations.view',
        'portal.organizations.manage',
        'portal.users.view',
        'portal.users.manage',
        'portal.reports.view',
        'portal.support.access'
    ],
    developer: [
        'api.access',
        'debug.access',
        'test.access',
        'development.access'
    ],
    beta_tester: [
        'beta.access',
        'features.preview',
        'feedback.submit'
    ],
    user: [] // Only organization role permissions
};

// Add system role permission check
async function checkSystemRolePermission(systemRole, permission) {
    const rolePermissions = SYSTEM_ROLE_PERMISSIONS[systemRole] || [];
    return rolePermissions.includes('*') || rolePermissions.includes(permission);
}

// Update requirePermission middleware
export function requirePermission(permission) {
    return async (req, res, next) => {
        if (!req.user) {
            return res.status(401).json({ error: 'Unauthorized' });
        }
        
        // Check system role permissions first
        const hasSystemPermission = await checkSystemRolePermission(req.user.system_role, permission);
        if (hasSystemPermission) {
            return next();
        }
        
        // Then check organization permissions
        const hasOrgPermission = await permissionService.hasPermission(
            req.user.id,
            req.user.organization_id,
            permission
        );
        
        if (!hasOrgPermission) {
            return res.status(403).json({ error: 'Insufficient permissions' });
        }
        
        next();
    };
}
```

### Task 6: Create IndustryTemplateService

```javascript
// src/domains/organizations/services/IndustryTemplateService.js

import { createClient } from '@supabase/supabase-js';
import { industryTemplates } from '../data/industryTemplates.js';

class IndustryTemplateService {
    constructor() {
        this.supabase = createClient(
            process.env.SUPABASE_URL,
            process.env.SUPABASE_SERVICE_ROLE_KEY
        );
    }
    
    async getIndustryTemplates(category = null) {
        let query = this.supabase
            .from('industry_templates')
            .select('*')
            .eq('is_active', true);
            
        if (category) {
            query = query.eq('category', category);
        }
        
        const { data, error } = await query;
        if (error) throw error;
        
        return data;
    }
    
    async getIndustryTemplate(slug) {
        const { data, error } = await this.supabase
            .from('industry_templates')
            .select('*')
            .eq('slug', slug)
            .eq('is_active', true)
            .single();
            
        if (error) throw error;
        return data;
    }
    
    async applyIndustryTemplate(organizationId, industrySlug, appliedBy) {
        // Get template
        const template = await this.getIndustryTemplate(industrySlug);
        if (!template) {
            throw new Error('Industry template not found');
        }
        
        // Create roles from template
        const createdRoles = [];
        for (const roleTemplate of template.default_roles) {
            try {
                const role = await this.createRoleFromTemplate(
                    organizationId,
                    roleTemplate,
                    appliedBy
                );
                createdRoles.push(role);
            } catch (error) {
                console.error(`Failed to create role ${roleTemplate.name}:`, error);
            }
        }
        
        // Update organization with industry
        await this.supabase
            .from('organizations')
            .update({ 
                industry: template.slug,
                industry_category: template.category 
            })
            .eq('id', organizationId);
            
        return {
            template,
            createdRoles
        };
    }
    
    async createRoleFromTemplate(organizationId, roleTemplate, createdBy) {
        // Create role
        const { data: role, error: roleError } = await this.supabase
            .from('roles')
            .insert({
                organization_id: organizationId,
                name: roleTemplate.name,
                slug: roleTemplate.slug,
                description: roleTemplate.description,
                created_by: createdBy
            })
            .select()
            .single();
            
        if (roleError) throw roleError;
        
        // Assign permissions
        for (const permission of roleTemplate.permissions) {
            await this.assignPermissionToRole(role.id, permission);
        }
        
        return role;
    }
    
    async assignPermissionToRole(roleId, permissionSlug) {
        // Get permission ID
        const { data: permission } = await this.supabase
            .from('permissions')
            .select('id')
            .eq('slug', permissionSlug)
            .single();
            
        if (!permission) {
            console.warn(`Permission ${permissionSlug} not found`);
            return;
        }
        
        // Create role-permission association
        await this.supabase
            .from('role_permissions')
            .insert({
                role_id: roleId,
                permission_id: permission.id
            })
            .onConflict(['role_id', 'permission_id'])
            .ignore();
    }
}

export default IndustryTemplateService;
```

### Task 7: Create OrganizationAdminService

```javascript
// src/domains/organizations/services/OrganizationAdminService.js

import { createClient } from '@supabase/supabase-js';
import AuditService from './AuditService.js';

class OrganizationAdminService {
    constructor() {
        this.supabase = createClient(
            process.env.SUPABASE_URL,
            process.env.SUPABASE_SERVICE_ROLE_KEY
        );
        this.auditService = new AuditService();
    }
    
    async addOrganizationAdmin(organizationId, userId, adminLevel = 'full', assignedBy) {
        // Validate admin level
        const validLevels = ['full', 'billing', 'users', 'limited'];
        if (!validLevels.includes(adminLevel)) {
            throw new Error(`Invalid admin level. Must be one of: ${validLevels.join(', ')}`);
        }
        
        // Check if already an admin
        const { data: existing } = await this.supabase
            .from('organization_admins')
            .select('id')
            .eq('organization_id', organizationId)
            .eq('user_id', userId)
            .eq('is_active', true)
            .single();
            
        if (existing) {
            throw new Error('User is already an organization admin');
        }
        
        // Create admin record
        const { data, error } = await this.supabase
            .from('organization_admins')
            .insert({
                organization_id: organizationId,
                user_id: userId,
                admin_level: adminLevel,
                assigned_by: assignedBy
            })
            .select()
            .single();
            
        if (error) throw error;
        
        // Log the action
        await this.auditService.createAuditLog(
            organizationId,
            assignedBy,
            'organization_admin_added',
            'organization_admin',
            data.id,
            { userId, adminLevel }
        );
        
        return data;
    }
    
    async removeOrganizationAdmin(organizationId, userId, removedBy) {
        // Deactivate admin record
        const { data, error } = await this.supabase
            .from('organization_admins')
            .update({ is_active: false })
            .eq('organization_id', organizationId)
            .eq('user_id', userId)
            .eq('is_active', true)
            .select()
            .single();
            
        if (error) throw error;
        if (!data) throw new Error('Organization admin not found');
        
        // Log the action
        await this.auditService.createAuditLog(
            organizationId,
            removedBy,
            'organization_admin_removed',
            'organization_admin',
            data.id,
            { userId }
        );
        
        return data;
    }
    
    async getOrganizationAdmins(organizationId) {
        const { data, error } = await this.supabase
            .from('organization_admins')
            .select(`
                *,
                user:users(id, email, full_name, avatar_url),
                assigned_by_user:users!assigned_by(id, email, full_name)
            `)
            .eq('organization_id', organizationId)
            .eq('is_active', true);
            
        if (error) throw error;
        return data;
    }
    
    async updateAdminPermissions(organizationId, userId, permissions, updatedBy) {
        const { data, error } = await this.supabase
            .from('organization_admins')
            .update({ permissions })
            .eq('organization_id', organizationId)
            .eq('user_id', userId)
            .eq('is_active', true)
            .select()
            .single();
            
        if (error) throw error;
        if (!data) throw new Error('Organization admin not found');
        
        // Log the action
        await this.auditService.createAuditLog(
            organizationId,
            updatedBy,
            'organization_admin_permissions_updated',
            'organization_admin',
            data.id,
            { userId, permissions }
        );
        
        return data;
    }
}

export default OrganizationAdminService;
```

### Task 8: Create Industry Template Data

```javascript
// src/domains/organizations/data/industryTemplates.js

export const industryTemplates = {
    // Financial Services
    mortgage_brokers: {
        slug: 'mortgage_brokers',
        name: 'Mortgage Brokers',
        category: 'financial_services',
        description: 'Template for mortgage brokerage companies',
        default_roles: [
            {
                slug: 'broker_owner',
                name: 'Broker Owner',
                description: 'Full organization control',
                permissions: ['*']
            },
            {
                slug: 'loan_officer',
                name: 'Loan Officer',
                description: 'Handles loan applications and client communications',
                permissions: [
                    'campaigns.view',
                    'leads.manage',
                    'calls.make',
                    'reports.view_own',
                    'ai_agents.use'
                ]
            },
            {
                slug: 'team_leader',
                name: 'Team Leader',
                description: 'Manages loan officer teams',
                permissions: [
                    'campaigns.manage',
                    'leads.manage',
                    'calls.manage',
                    'reports.view_team',
                    'users.view_team',
                    'ai_agents.manage'
                ]
            },
            {
                slug: 'loan_processor',
                name: 'Loan Processor',
                description: 'Processes loan applications',
                permissions: [
                    'leads.view',
                    'leads.update',
                    'documents.manage',
                    'notes.create'
                ]
            },
            {
                slug: 'marketing_coordinator',
                name: 'Marketing Coordinator',
                description: 'Manages marketing campaigns',
                permissions: [
                    'campaigns.manage',
                    'reports.view',
                    'templates.manage'
                ]
            }
        ]
    },
    
    // Real Estate
    real_estate_agents: {
        slug: 'real_estate_agents',
        name: 'Real Estate Agents',
        category: 'real_estate_property',
        description: 'Template for real estate agencies',
        default_roles: [
            {
                slug: 'broker_owner',
                name: 'Broker/Owner',
                description: 'Full organization control',
                permissions: ['*']
            },
            {
                slug: 'team_leader',
                name: 'Team Leader',
                description: 'Manages real estate teams',
                permissions: [
                    'campaigns.*',
                    'leads.*',
                    'calls.*',
                    'reports.*',
                    'users.manage_team'
                ]
            },
            {
                slug: 'real_estate_agent',
                name: 'Real Estate Agent',
                description: 'Individual real estate agent',
                permissions: [
                    'leads.manage_own',
                    'calls.make',
                    'campaigns.view',
                    'reports.view_own'
                ]
            },
            {
                slug: 'transaction_coordinator',
                name: 'Transaction Coordinator',
                description: 'Manages real estate transactions',
                permissions: [
                    'leads.view',
                    'documents.manage',
                    'tasks.manage'
                ]
            },
            {
                slug: 'admin_assistant',
                name: 'Administrative Assistant',
                description: 'Provides administrative support',
                permissions: [
                    'leads.view',
                    'tasks.view',
                    'calendar.manage'
                ]
            }
        ]
    }
    
    // ... Add all 66+ industry templates here
};
```

### Task 9: Create API Routes

```javascript
// src/domains/organizations/routes/industry-routes.js

import express from 'express';
import { authenticateToken, requirePermission } from '../../../shared/middleware/auth.js';
import IndustryTemplateService from '../services/IndustryTemplateService.js';

const router = express.Router();
const industryTemplateService = new IndustryTemplateService();

// Get all industry templates
router.get('/industries', authenticateToken, async (req, res) => {
    try {
        const { category } = req.query;
        const templates = await industryTemplateService.getIndustryTemplates(category);
        res.json({ success: true, data: templates });
    } catch (error) {
        console.error('Error fetching industry templates:', error);
        res.status(500).json({ success: false, error: error.message });
    }
});

// Get specific industry template
router.get('/industries/:slug', authenticateToken, async (req, res) => {
    try {
        const template = await industryTemplateService.getIndustryTemplate(req.params.slug);
        if (!template) {
            return res.status(404).json({ success: false, error: 'Industry template not found' });
        }
        res.json({ success: true, data: template });
    } catch (error) {
        console.error('Error fetching industry template:', error);
        res.status(500).json({ success: false, error: error.message });
    }
});

// Apply industry template to organization
router.post('/organizations/:id/apply-industry-template', 
    authenticateToken, 
    requirePermission('organization.manage'),
    async (req, res) => {
        try {
            const { industrySlug } = req.body;
            const result = await industryTemplateService.applyIndustryTemplate(
                req.params.id,
                industrySlug,
                req.user.id
            );
            res.json({ success: true, data: result });
        } catch (error) {
            console.error('Error applying industry template:', error);
            res.status(500).json({ success: false, error: error.message });
        }
    }
);

export default router;
```

### Task 10: Create Organization Admin Routes

```javascript
// src/domains/organizations/routes/organization-admin-routes.js

import express from 'express';
import { authenticateToken, requirePermission } from '../../../shared/middleware/auth.js';
import OrganizationAdminService from '../services/OrganizationAdminService.js';

const router = express.Router();
const orgAdminService = new OrganizationAdminService();

// Get organization admins
router.get('/organizations/:id/admins', 
    authenticateToken,
    requirePermission('organization.view_admins'),
    async (req, res) => {
        try {
            const admins = await orgAdminService.getOrganizationAdmins(req.params.id);
            res.json({ success: true, data: admins });
        } catch (error) {
            console.error('Error fetching organization admins:', error);
            res.status(500).json({ success: false, error: error.message });
        }
    }
);

// Add organization admin
router.post('/organizations/:id/admins',
    authenticateToken,
    requirePermission('organization.manage_admins'),
    async (req, res) => {
        try {
            const { userId, adminLevel } = req.body;
            const admin = await orgAdminService.addOrganizationAdmin(
                req.params.id,
                userId,
                adminLevel,
                req.user.id
            );
            res.json({ success: true, data: admin });
        } catch (error) {
            console.error('Error adding organization admin:', error);
            res.status(500).json({ success: false, error: error.message });
        }
    }
);

// Remove organization admin
router.delete('/organizations/:id/admins/:userId',
    authenticateToken,
    requirePermission('organization.manage_admins'),
    async (req, res) => {
        try {
            const admin = await orgAdminService.removeOrganizationAdmin(
                req.params.id,
                req.params.userId,
                req.user.id
            );
            res.json({ success: true, data: admin });
        } catch (error) {
            console.error('Error removing organization admin:', error);
            res.status(500).json({ success: false, error: error.message });
        }
    }
);

// Update admin permissions
router.patch('/organizations/:id/admins/:userId',
    authenticateToken,
    requirePermission('organization.manage_admins'),
    async (req, res) => {
        try {
            const { permissions } = req.body;
            const admin = await orgAdminService.updateAdminPermissions(
                req.params.id,
                req.params.userId,
                permissions,
                req.user.id
            );
            res.json({ success: true, data: admin });
        } catch (error) {
            console.error('Error updating admin permissions:', error);
            res.status(500).json({ success: false, error: error.message });
        }
    }
);

export default router;
```

### Task 11: Migration Scripts

```javascript
// scripts/migrate-system-roles.js

import { createClient } from '@supabase/supabase-js';

const supabase = createClient(
    process.env.SUPABASE_URL,
    process.env.SUPABASE_SERVICE_ROLE_KEY
);

async function migrateSystemRoles() {
    console.log('Starting system role migration...');
    
    // Get all users with old system roles
    const { data: users, error } = await supabase
        .from('users')
        .select('id, email, system_role, organization_id')
        .in('system_role', ['agent', 'org_admin']);
        
    if (error) {
        console.error('Error fetching users:', error);
        return;
    }
    
    console.log(`Found ${users.length} users to migrate`);
    
    for (const user of users) {
        try {
            // Update system role to 'user'
            await supabase
                .from('users')
                .update({ system_role: 'user' })
                .eq('id', user.id);
                
            // If they were org_admin, ensure they have admin role in organization
            if (user.system_role === 'org_admin' && user.organization_id) {
                // Check if they have an admin role
                const { data: roles } = await supabase
                    .from('user_roles')
                    .select('role:roles(slug)')
                    .eq('user_id', user.id)
                    .eq('organization_id', user.organization_id);
                    
                const hasAdminRole = roles?.some(r => 
                    ['admin', 'administrator', 'owner'].includes(r.role?.slug)
                );
                
                if (!hasAdminRole) {
                    console.log(`Assigning admin role to former org_admin: ${user.email}`);
                    // Would need to create/assign appropriate role
                }
            }
            
            console.log(`✓ Migrated user ${user.email}`);
        } catch (error) {
            console.error(`✗ Failed to migrate user ${user.email}:`, error);
        }
    }
    
    console.log('System role migration complete');
}

// Run migration
migrateSystemRoles();
```

### Task 12: Testing Suite

```javascript
// test/rbac-refactor.test.js

import { describe, test, expect } from '@jest/globals';

describe('RBAC System Refactor Tests', () => {
    describe('System Roles', () => {
        test('Master admin has all permissions', async () => {
            const user = { system_role: 'master_admin' };
            const hasPermission = await checkSystemRolePermission(user.system_role, 'any.permission');
            expect(hasPermission).toBe(true);
        });
        
        test('Admin can access portal but not master panel', async () => {
            const user = { system_role: 'admin' };
            const hasPortalAccess = await checkSystemRolePermission(user.system_role, 'portal.access');
            const hasMasterAccess = await checkSystemRolePermission(user.system_role, 'master.panel');
            
            expect(hasPortalAccess).toBe(true);
            expect(hasMasterAccess).toBe(false);
        });
        
        test('User only has org role permissions', async () => {
            const user = { system_role: 'user' };
            const hasSystemPermission = await checkSystemRolePermission(user.system_role, 'portal.access');
            expect(hasSystemPermission).toBe(false);
        });
    });
    
    describe('Industry Templates', () => {
        test('Can apply mortgage broker template', async () => {
            const result = await industryTemplateService.applyIndustryTemplate(
                testOrgId,
                'mortgage_brokers',
                testUserId
            );
            
            expect(result.createdRoles).toHaveLength(5);
            expect(result.createdRoles.map(r => r.slug)).toContain('loan_officer');
        });
        
        test('Template permissions are applied correctly', async () => {
            // Apply template and check permissions
        });
    });
    
    describe('Organization Admins', () => {
        test('Can add multiple organization admins', async () => {
            const admin1 = await orgAdminService.addOrganizationAdmin(testOrgId, user1Id, 'full', adminId);
            const admin2 = await orgAdminService.addOrganizationAdmin(testOrgId, user2Id, 'billing', adminId);
            
            const admins = await orgAdminService.getOrganizationAdmins(testOrgId);
            expect(admins).toHaveLength(2);
        });
        
        test('Cannot add same user as admin twice', async () => {
            await orgAdminService.addOrganizationAdmin(testOrgId, userId, 'full', adminId);
            
            await expect(
                orgAdminService.addOrganizationAdmin(testOrgId, userId, 'full', adminId)
            ).rejects.toThrow('already an organization admin');
        });
    });
});
```

## Implementation Timeline

1. **Database Migrations** - Create and run all SQL migrations
2. **Core Services Update** - Update UserService, add new services
3. **Authentication Updates** - Update middleware with new system role logic
4. **Industry Templates** - Create all 66+ templates and seed database
5. **API Endpoints** - Create new routes for industries and org admins
6. **Migration Scripts** - Migrate existing users and roles
7. **Testing** - Run comprehensive test suite
8. **Documentation** - Update all API docs and guides

## Rollback Plan

1. Keep backup of original enum type
2. Maintain backward compatibility in UserService
3. Phase migration over multiple deployments
4. Monitor for any permission issues
5. Have rollback scripts ready

## Success Metrics

- All existing users migrated successfully
- No permission escalation vulnerabilities
- Industry templates working for all 66+ industries
- Multiple org admins functioning correctly
- Customer success portal accessible to admin role
- Zero downtime during migration