# Enhanced RBAC and User Authentication System Refactoring Plan

## Executive Summary
This document outlines the comprehensive refactoring plan for the ClearVoice RBAC system to support enhanced multi-tenancy, industry-specific role templates (particularly for mortgage companies), and improved organization admin management.

## Current System Analysis

### Existing Strengths
- ✅ System-level roles (master_admin, admin, developer, beta_tester, user)
- ✅ Organization-level role management
- ✅ Custom role creation capability
- ✅ Permission-based access control
- ✅ Role templates system
- ✅ Audit logging

### Areas for Enhancement
- 🔄 Industry-specific role templates (mortgage companies)
- 🔄 Multiple organization admins management
- 🔄 Customer success portal access for admin role
- 🔄 Improved role inheritance and hierarchy
- 🔄 Better separation between system and organization roles

## Proposed Architecture

### 1. Role Hierarchy Structure

```
System Roles (Global)
├── master_admin (Full system access)
├── admin (Customer success portal + org management)
├── developer (Dev tools + beta features)
├── beta_tester (Beta features)
└── user (Basic access)

Organization Roles (Per Organization)
├── Organization Owner (Primary admin)
├── Organization Admin (Multiple allowed)
├── Industry-Specific Roles
│   ├── Mortgage Industry
│   │   ├── Loan Officer
│   │   ├── Team Leader
│   │   ├── Processor
│   │   └── Underwriter
│   └── [Other Industries]
└── Custom Roles (Organization-created)
```

### 2. Database Schema Enhancements

#### New Tables

**organization_admins**
```sql
CREATE TABLE organization_admins (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    organization_id UUID NOT NULL REFERENCES organizations(id),
    user_id UUID NOT NULL REFERENCES users(id),
    is_primary BOOLEAN DEFAULT false, -- Primary owner
    added_by UUID REFERENCES users(id),
    added_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    permissions JSONB DEFAULT '{}', -- Admin-specific permissions
    UNIQUE(organization_id, user_id)
);
```

**industry_templates**
```sql
CREATE TABLE industry_templates (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    industry_type VARCHAR(100) NOT NULL,
    role_name VARCHAR(255) NOT NULL,
    role_slug VARCHAR(100) NOT NULL,
    description TEXT,
    default_permissions JSONB NOT NULL,
    is_active BOOLEAN DEFAULT true,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(industry_type, role_slug)
);
```

#### Schema Updates

**users table** - Add fields:
```sql
ALTER TABLE users ADD COLUMN IF NOT EXISTS 
    last_organization_id UUID REFERENCES organizations(id);
ALTER TABLE users ADD COLUMN IF NOT EXISTS 
    can_create_organizations BOOLEAN DEFAULT false;
```

**roles table** - Add fields:
```sql
ALTER TABLE roles ADD COLUMN IF NOT EXISTS 
    template_id UUID REFERENCES industry_templates(id);
ALTER TABLE roles ADD COLUMN IF NOT EXISTS 
    parent_role_id UUID REFERENCES roles(id);
ALTER TABLE roles ADD COLUMN IF NOT EXISTS 
    max_users INTEGER; -- Limit users per role
```

### 3. Mortgage Industry Role Templates

#### Loan Officer
**Permissions:**
- Lead management (create, view, update own)
- Campaign participation
- Call management
- Basic reporting (own metrics)
- Document collection
- Client communication

#### Team Leader
**Permissions:**
- All Loan Officer permissions
- Team member management
- Team performance reporting
- Lead distribution
- Campaign creation (team level)
- Quality assurance reviews

#### Processor
**Permissions:**
- Document management
- Application processing
- Client communication
- Status updates
- Compliance checking

#### Underwriter
**Permissions:**
- Application review
- Risk assessment tools
- Document verification
- Decision logging
- Compliance reporting

### 4. Enhanced Permission Categories

```javascript
const PERMISSION_CATEGORIES = {
    // System Level
    SYSTEM: {
        MANAGE_ALL_ORGANIZATIONS: 'system.manage_all_organizations',
        VIEW_ALL_ANALYTICS: 'system.view_all_analytics',
        MANAGE_BILLING: 'system.manage_billing',
        ACCESS_DEVELOPER_TOOLS: 'system.access_developer_tools'
    },
    
    // Customer Success Portal (for admin role)
    PORTAL: {
        ACCESS: 'portal.access',
        MANAGE_CLIENTS: 'portal.manage_clients',
        VIEW_ANALYTICS: 'portal.view_analytics',
        MANAGE_SUPPORT: 'portal.manage_support'
    },
    
    // Organization Management
    ORGANIZATION: {
        MANAGE_SETTINGS: 'organization.manage_settings',
        MANAGE_ADMINS: 'organization.manage_admins',
        MANAGE_ROLES: 'organization.manage_roles',
        MANAGE_USERS: 'organization.manage_users',
        VIEW_BILLING: 'organization.view_billing'
    },
    
    // Industry Specific - Mortgage
    MORTGAGE: {
        MANAGE_LOANS: 'mortgage.manage_loans',
        REVIEW_APPLICATIONS: 'mortgage.review_applications',
        APPROVE_LOANS: 'mortgage.approve_loans',
        MANAGE_COMPLIANCE: 'mortgage.manage_compliance'
    }
};
```

### 5. Implementation Services

#### OrganizationAdminService
```javascript
class OrganizationAdminService {
    // Add organization admin
    async addOrganizationAdmin(organizationId, userId, addedBy, permissions = {})
    
    // Remove organization admin
    async removeOrganizationAdmin(organizationId, userId, removedBy)
    
    // List all organization admins
    async getOrganizationAdmins(organizationId)
    
    // Check if user is organization admin
    async isOrganizationAdmin(userId, organizationId)
    
    // Update admin permissions
    async updateAdminPermissions(organizationId, userId, permissions)
    
    // Transfer primary ownership
    async transferOwnership(organizationId, fromUserId, toUserId)
}
```

#### IndustryTemplateService
```javascript
class IndustryTemplateService {
    // Get templates for industry
    async getIndustryTemplates(industryType)
    
    // Apply template to organization
    async applyTemplate(organizationId, templateId, appliedBy)
    
    // Create custom role from template
    async createFromTemplate(organizationId, templateId, customizations)
    
    // Get recommended templates
    async getRecommendedTemplates(organizationProfile)
}
```

### 6. API Endpoints

#### Organization Admin Management
```
POST   /api/organizations/:id/admins           - Add admin
DELETE /api/organizations/:id/admins/:userId   - Remove admin
GET    /api/organizations/:id/admins           - List admins
PUT    /api/organizations/:id/admins/:userId   - Update admin permissions
POST   /api/organizations/:id/transfer-ownership - Transfer ownership
```

#### Industry Templates
```
GET    /api/templates/industries              - List industries
GET    /api/templates/industries/:type        - Get industry templates
POST   /api/organizations/:id/apply-template  - Apply template
GET    /api/organizations/:id/recommended-templates - Get recommendations
```

#### Enhanced Role Management
```
POST   /api/organizations/:id/roles/custom    - Create custom role
PUT    /api/organizations/:id/roles/:roleId   - Update role
DELETE /api/organizations/:id/roles/:roleId   - Delete custom role
POST   /api/organizations/:id/roles/:roleId/clone - Clone role
GET    /api/organizations/:id/roles/usage     - Get role usage stats
```

### 7. Authentication Flow Enhancements

```javascript
// Enhanced JWT payload
{
    userId: 'uuid',
    email: 'user@example.com',
    systemRole: 'admin',  // System-level role
    organizations: [
        {
            id: 'org-uuid',
            name: 'Mortgage Company A',
            role: 'organization_admin',
            permissions: ['...'],
            isAdmin: true
        }
    ],
    activeOrganization: 'org-uuid',
    portalAccess: true  // For admin role
}
```

### 8. Middleware Updates

```javascript
// Enhanced permission checking
export const requirePermission = (permission, scope = 'organization') => {
    return async (req, res, next) => {
        const { user } = req;
        
        // Check system-level permissions first
        if (user.systemRole === 'master_admin') {
            return next(); // Master admin has all permissions
        }
        
        // Check customer success portal access for admin
        if (user.systemRole === 'admin' && permission.startsWith('portal.')) {
            return next();
        }
        
        // Check organization-level permissions
        if (scope === 'organization') {
            const hasPermission = await checkOrganizationPermission(
                user.id,
                user.activeOrganization,
                permission
            );
            
            if (hasPermission) return next();
        }
        
        return res.status(403).json({ 
            error: 'Insufficient permissions',
            required: permission 
        });
    };
};
```

### 9. Migration Strategy

#### Phase 1: Database Schema Updates (Week 1)
1. Create new tables (organization_admins, industry_templates)
2. Update existing tables with new fields
3. Create migration scripts for existing data

#### Phase 2: Backend Services (Week 2)
1. Implement OrganizationAdminService
2. Implement IndustryTemplateService
3. Update RBACService with new permission checks
4. Update authentication flow

#### Phase 3: API Endpoints (Week 3)
1. Implement organization admin endpoints
2. Implement industry template endpoints
3. Update existing role management endpoints
4. Add comprehensive testing

#### Phase 4: Mortgage Industry Templates (Week 4)
1. Define mortgage-specific permissions
2. Create role templates for mortgage industry
3. Test with sample mortgage organization
4. Document usage patterns

#### Phase 5: Frontend Integration (Week 5-6)
1. Update admin panel for organization admin management
2. Create industry template selection UI
3. Enhance role management interface
4. Add customer success portal access

### 10. Testing Strategy

#### Unit Tests
- Service layer methods
- Permission checking logic
- Role inheritance
- Template application

#### Integration Tests
- API endpoint functionality
- Database transactions
- Permission cascading
- Multi-organization scenarios

#### E2E Tests
- Complete user flows
- Organization admin management
- Role creation and assignment
- Industry template application

### 11. Security Considerations

1. **Admin Management**
   - Require primary admin approval for adding new admins
   - Log all admin privilege changes
   - Implement admin action audit trail

2. **Role Templates**
   - Validate template permissions against organization plan
   - Prevent privilege escalation through custom roles
   - Regular security audits of template permissions

3. **Multi-Organization Access**
   - Strict organization isolation
   - Secure context switching
   - Session management per organization

### 12. Performance Optimizations

1. **Caching Strategy**
   - Cache user permissions per organization
   - Cache role hierarchies
   - Implement Redis for session management

2. **Database Optimizations**
   - Index on frequently queried columns
   - Materialized views for permission checks
   - Optimize recursive role queries

### 13. Rollback Plan

1. Keep existing RBAC system functional during migration
2. Feature flag new functionality
3. Maintain database backups before each phase
4. Document rollback procedures for each component

### 14. Success Metrics

- **Technical Metrics**
  - API response time < 200ms for permission checks
  - 99.9% uptime for authentication service
  - Zero security vulnerabilities

- **Business Metrics**
  - 50% reduction in role management time
  - 90% of mortgage companies use industry templates
  - 100% successful migration of existing roles

## Next Steps

1. Review and approve plan with stakeholders
2. Set up development environment for testing
3. Begin Phase 1 implementation
4. Schedule weekly progress reviews
5. Prepare documentation and training materials

## Appendix: Sample Code

### Creating a Mortgage Organization with Templates
```javascript
// 1. Create organization
const org = await organizationService.create({
    name: 'Premier Mortgage Solutions',
    industry: 'mortgage',
    plan: 'enterprise'
});

// 2. Apply mortgage industry templates
await industryTemplateService.applyIndustryTemplates(org.id, 'mortgage');

// 3. Set up multiple admins
await organizationAdminService.addOrganizationAdmin(
    org.id,
    primaryAdminId,
    systemUserId,
    { isPrimary: true }
);

await organizationAdminService.addOrganizationAdmin(
    org.id,
    secondaryAdminId,
    primaryAdminId,
    { permissions: ['manage_users', 'manage_roles'] }
);

// 4. Customize role for specific needs
const loanOfficerRole = await roleService.getBySlug(org.id, 'loan_officer');
await roleService.addPermissions(loanOfficerRole.id, [
    'custom.approve_special_rates'
]);
```

## Timeline

- **Total Duration**: 6 weeks
- **Start Date**: TBD
- **Resources Required**: 
  - 2 Backend Engineers
  - 1 Frontend Engineer
  - 1 QA Engineer
  - 1 DevOps Engineer

## Risk Assessment

| Risk | Impact | Probability | Mitigation |
|------|--------|-------------|------------|
| Data migration issues | High | Medium | Comprehensive backup strategy |
| Performance degradation | Medium | Low | Load testing and optimization |
| Breaking changes | High | Low | Feature flags and gradual rollout |
| Security vulnerabilities | High | Low | Security audit and penetration testing |