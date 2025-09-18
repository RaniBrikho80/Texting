
} catch (error) {
            console.error('Failed to load organizations:', error);
        } finally {
            setLoading(false);
        }
    };
    
    const switchOrganization = (organization) => {
        setCurrentOrganization(organization);
        localStorage.setItem('currentOrganizationId', organization.id);
    };
    
    const value = {
        currentOrganization,
        organizations,
        loading: loading || permissionsLoading,
        permissions,
        hasPermission,
        hasAnyPermission,
        hasAllPermissions,
        switchOrganization
    };
    
    return (
        <OrganizationContext.Provider value={value}>
            {children}
        </OrganizationContext.Provider>
    );
};
```

### 3. Navigation with Permission Checks

```javascript
// components/Navigation.js
import React from 'react';
import { useOrganization } from '../contexts/OrganizationContext';
import { PermissionGate } from './PermissionGate';

export const Navigation = () => {
    const { currentOrganization, hasPermission } = useOrganization();
    
    if (!currentOrganization) {
        return <div>Loading...</div>;
    }
    
    return (
        <nav className="navigation">
            <div className="nav-brand">
                <h1>ClearVoice</h1>
                <span>{currentOrganization.name}</span>
            </div>
            
            <ul className="nav-menu">
                <li>
                    <a href="/dashboard">Dashboard</a>
                </li>
                
                <PermissionGate 
                    organizationId={currentOrganization.id} 
                    permission="campaigns.view"
                >
                    <li>
                        <a href="/campaigns">Campaigns</a>
                    </li>
                </PermissionGate>
                
                <PermissionGate 
                    organizationId={currentOrganization.id} 
                    permission="dids.view"
                >
                    <li>
                        <a href="/phone-numbers">Phone Numbers</a>
                    </li>
                </PermissionGate>
                
                <PermissionGate 
                    organizationId={currentOrganization.id} 
                    permission="reports.view"
                >
                    <li>
                        <a href="/reports">Reports</a>
                    </li>
                </PermissionGate>
                
                <PermissionGate 
                    organizationId={currentOrganization.id} 
                    permission="billing.view"
                >
                    <li>
                        <a href="/billing">Billing</a>
                    </li>
                </PermissionGate>
                
                <PermissionGate 
                    organizationId={currentOrganization.id} 
                    permissions={["users.view", "organization.manage_users"]}
                >
                    <li>
                        <a href="/users">Users</a>
                    </li>
                </PermissionGate>
                
                <PermissionGate 
                    organizationId={currentOrganization.id} 
                    permission="organization.update"
                >
                    <li>
                        <a href="/settings">Settings</a>
                    </li>
                </PermissionGate>
            </ul>
        </nav>
    );
};
```

---

## Common Use Cases

### 1. New Organization Setup

When a new organization is created, follow these steps:

```javascript
// Complete organization setup with RBAC
const setupNewOrganization = async (organizationData, adminUserId) => {
    try {
        // 1. Create organization
        const orgResponse = await fetch('/api/v1/organizations', {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${token}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify(organizationData)
        });
        
        const orgResult = await orgResponse.json();
        if (!orgResult.success) throw new Error(orgResult.error);
        
        const organization = orgResult.data;
        
        // 2. Create Organization Admin role
        const adminRole = await createRoleFromTemplate(
            organization.id,
            'organization_admin',
            {
                name: 'Organization Administrator',
                description: 'Full administrative access for this organization'
            }
        );
        
        // 3. Assign creator to admin role
        await assignUserToRole(adminRole.id, adminUserId);
        
        // 4. Create additional default roles
        const campaignManagerRole = await createRoleFromTemplate(
            organization.id,
            'campaign_manager'
        );
        
        const reportViewerRole = await createRoleFromTemplate(
            organization.id,
            'report_viewer'
        );
        
        return {
            success: true,
            organization,
            roles: {
                admin: adminRole,
                campaignManager: campaignManagerRole,
                reportViewer: reportViewerRole
            }
        };
    } catch (error) {
        console.error('Organization setup failed:', error);
        return { success: false, error: error.message };
    }
};
```

### 2. User Onboarding

When adding new users to an organization:

```javascript
// Add user to organization with role
const addUserToOrganization = async (email, organizationId, roleSlug = 'report_viewer') => {
    try {
        // 1. Check if user exists
        let userResponse = await fetch(`/api/v1/users/by-email/${email}`, {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        
        let user;
        if (userResponse.status === 404) {
            // 2. Create user if doesn't exist
            const createUserResponse = await fetch('/api/v1/users', {
                method: 'POST',
                headers: {
                    'Authorization': `Bearer ${token}`,
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    email,
                    // Send invitation email
                    sendInvitation: true,
                    organizationId
                })
            });
            
            const createResult = await createUserResponse.json();
            if (!createResult.success) throw new Error(createResult.error);
            user = createResult.data;
        } else {
            const userResult = await userResponse.json();
            if (!userResult.success) throw new Error(userResult.error);
            user = userResult.data;
        }
        
        // 3. Get role by slug
        const rolesResponse = await fetch(`/api/v1/roles?organizationId=${organizationId}`, {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        
        const rolesResult = await rolesResponse.json();
        if (!rolesResult.success) throw new Error(rolesResult.error);
        
        const role = rolesResult.data.find(r => r.slug === roleSlug);
        if (!role) throw new Error(`Role '${roleSlug}' not found`);
        
        // 4. Assign user to role
        await assignUserToRole(role.id, user.id);
        
        return { success: true, user, role };
    } catch (error) {
        console.error('User onboarding failed:', error);
        return { success: false, error: error.message };
    }
};
```

### 3. Permission Escalation

Temporarily granting additional permissions:

```javascript
// Grant temporary permissions
const grantTemporaryPermissions = async (userId, organizationId, permissions, expiresAt) => {
    try {
        // Create temporary role
        const tempRole = await createCustomRole(organizationId, {
            name: `Temporary Access - ${new Date().toISOString()}`,
            description: 'Temporary elevated permissions',
            is_temporary: true
        }, permissions);
        
        // Assign user to temporary role with expiration
        await assignUserToRole(tempRole.id, userId, expiresAt);
        
        return { success: true, tempRole };
    } catch (error) {
        return { success: false, error: error.message };
    }
};

// Clean up expired temporary roles (run as scheduled job)
const cleanupExpiredRoles = async () => {
    try {
        const response = await fetch('/api/v1/roles/cleanup-expired', {
            method: 'POST',
            headers: { 'Authorization': `Bearer ${serviceToken}` }
        });
        
        return response.json();
    } catch (error) {
        console.error('Cleanup failed:', error);
        return { success: false, error: error.message };
    }
};
```

### 4. Audit and Compliance

Tracking permission changes for compliance:

```javascript
// Get audit trail for user permissions
const getUserPermissionAudit = async (userId, organizationId, startDate, endDate) => {
    try {
        const params = new URLSearchParams({
            userId,
            organizationId,
            startDate: startDate.toISOString(),
            endDate: endDate.toISOString(),
            action: 'permission_change'
        });
        
        const response = await fetch(`/api/v1/audit/permissions?${params}`, {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        
        return response.json();
    } catch (error) {
        console.error('Audit retrieval failed:', error);
        return { success: false, error: error.message };
    }
};

// Generate compliance report
const generateComplianceReport = async (organizationId, period = '30d') => {
    try {
        const response = await fetch(`/api/v1/reports/compliance`, {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${token}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                organizationId,
                period,
                includePermissionChanges: true,
                includeRoleAssignments: true,
                includeAccessAttempts: true
            })
        });
        
        return response.json();
    } catch (error) {
        console.error('Compliance report generation failed:', error);
        return { success: false, error: error.message };
    }
};
```

---

## Troubleshooting

### 1. Common Issues

#### Permission Denied Errors

```javascript
// Debug permission issues
const debugPermissionIssue = async (userId, organizationId, permission) => {
    try {
        console.log('=== Permission Debug ===');
        console.log(`User: ${userId}`);
        console.log(`Organization: ${organizationId}`);
        console.log(`Permission: ${permission}`);
        
        // 1. Check if user exists
        const userResponse = await fetch(`/api/v1/users/${userId}`, {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        const userResult = await userResponse.json();
        console.log('User exists:', userResult.success);
        
        // 2. Check user's role in organization
        const roleResponse = await fetch(`/api/v1/permissions/users/${userId}/role?organizationId=${organizationId}`, {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        const roleResult = await roleResponse.json();
        console.log('User role:', roleResult.success ? roleResult.data : 'No role assigned');
        
        // 3. Check if permission exists
        const permissionsResponse = await fetch('/api/v1/permissions', {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        const permissionsResult = await permissionsResponse.json();
        const permissionExists = permissionsResult.data?.some(p => p.name === permission);
        console.log('Permission exists:', permissionExists);
        
        // 4. Check permission assignment
        const checkResponse = await fetch('/api/v1/permissions/check', {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${token}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                organizationId,
                permissions: [permission]
            })
        });
        const checkResult = await checkResponse.json();
        console.log('Permission check result:', checkResult);
        
        return {
            userExists: userResult.success,
            userRole: roleResult.success ? roleResult.data : null,
            permissionExists,
            hasPermission: checkResult.success ? checkResult.data.permissions[permission] : false
        };
    } catch (error) {
        console.error('Debug failed:', error);
        return { error: error.message };
    }
};
```

#### Role Assignment Issues

```javascript
// Debug role assignment problems
const debugRoleAssignment = async (roleId, userId) => {
    try {
        console.log('=== Role Assignment Debug ===');
        
        // 1. Check if role exists
        const roleResponse = await fetch(`/api/v1/roles/${roleId}`, {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        const roleResult = await roleResponse.json();
        console.log('Role exists:', roleResult.success);
        console.log('Role details:', roleResult.data);
        
        // 2. Check if user exists
        const userResponse = await fetch(`/api/v1/users/${userId}`, {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        const userResult = await userResponse.json();
        console.log('User exists:', userResult.success);
        
        // 3. Check existing assignments
        const assignmentsResponse = await fetch(`/api/v1/roles/${roleId}`, {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        const assignmentsResult = await assignmentsResponse.json();
        const isAssigned = assignmentsResult.data?.assigned_users?.some(u => u.id === userId);
        console.log('User already assigned:', isAssigned);
        
        return {
            roleExists: roleResult.success,
            userExists: userResult.success,
            alreadyAssigned: isAssigned,
            roleData: roleResult.data
        };
    } catch (error) {
        console.error('Role assignment debug failed:', error);
        return { error: error.message };
    }
};
```

### 2. Performance Issues

#### Permission Caching

```javascript
// Clear permission cache for user
const clearUserPermissionCache = async (userId, organizationId) => {
    try {
        const response = await fetch('/api/v1/permissions/cache/clear', {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${token}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({ userId, organizationId })
        });
        
        return response.json();
    } catch (error) {
        console.error('Cache clear failed:', error);
        return { success: false, error: error.message };
    }
};

// Warm up permission cache
const warmUpPermissionCache = async (organizationId) => {
    try {
        const response = await fetch('/api/v1/permissions/cache/warmup', {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${token}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({ organizationId })
        });
        
        return response.json();
    } catch (error) {
        console.error('Cache warmup failed:', error);
        return { success: false, error: error.message };
    }
};
```

### 3. Database Maintenance

#### Clean Up Orphaned Records

```sql
-- Find orphaned role permissions (permissions that don't exist)
SELECT rp.id, rp.role_id, rp.permission_id
FROM role_permissions rp
LEFT JOIN permissions p ON rp.permission_id = p.id
WHERE p.id IS NULL;

-- Find orphaned user roles (users or roles that don't exist)
SELECT ur.id, ur.user_id, ur.role_id
FROM user_roles ur
LEFT JOIN users u ON ur.user_id = u.id
LEFT JOIN roles r ON ur.role_id = r.id
WHERE u.id IS NULL OR r.id IS NULL;

-- Clean up orphaned records (run with caution)
DELETE FROM role_permissions 
WHERE permission_id NOT IN (SELECT id FROM permissions);

DELETE FROM user_roles 
WHERE user_id NOT IN (SELECT id FROM users) 
   OR role_id NOT IN (SELECT id FROM roles);
```

#### Performance Optimization

```sql
-- Add indexes for better performance (if not already present)
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_user_roles_user_org 
ON user_roles(user_id, organization_id) 
WHERE is_active = true;

CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_role_permissions_role 
ON role_permissions(role_id);

CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_permissions_category 
ON permissions(category) 
WHERE is_active = true;

-- Analyze tables for query optimization
ANALYZE permissions;
ANALYZE roles;
ANALYZE role_permissions;
ANALYZE user_roles;
```

---

## Security Best Practices

### 1. Principle of Least Privilege

- Always assign the minimum permissions necessary for a user's role
- Regularly review and audit user permissions
- Use temporary roles for elevated access needs
- Implement permission expiration where appropriate

### 2. Regular Auditing

```javascript
// Schedule regular permission audits
const schedulePermissionAudit = () => {
    // Run weekly audit
    setInterval(async () => {
        try {
            const organizations = await getAllOrganizations();
            
            for (const org of organizations) {
                const auditResult = await generateComplianceReport(org.id, '7d');
                
                if (auditResult.success && auditResult.data.anomalies.length > 0) {
                    // Send alert to organization admins
                    await sendSecurityAlert(org.id, auditResult.data.anomalies);
                }
            }
        } catch (error) {
            console.error('Scheduled audit failed:', error);
        }
    }, 7 * 24 * 60 * 60 * 1000); // Weekly
};
```

### 3. Monitoring and Alerting

```javascript
// Monitor for suspicious permission activities
const monitorPermissionChanges = (req, res, next) => {
    // Log all permission-related actions
    const originalSend = res.send;
    
    res.send = function(data) {
        if (req.path.includes('/permissions') || req.path.includes('/roles')) {
            console.log('RBAC Action:', {
                user: req.user?.id,
                organization: req.body?.organizationId || req.query?.organizationId,
                action: req.method,
                path: req.path,
                timestamp: new Date().toISOString(),
                ip: req.ip,
                userAgent: req.get('User-Agent')
            });
        }
        
        originalSend.call(this, data);
    };
    
    next();
};
```

---

## Conclusion

This implementation guide provides comprehensive instructions for setting up, managing, and troubleshooting the RBAC system in ClearVoice. Follow these patterns and best practices to ensure secure and efficient permission management across your organization.

For additional support:
- Review the [RBAC System Documentation](./RBAC_SYSTEM_DOCUMENTATION.md)
- Check the [API Documentation](./RBAC_API_DOCUMENTATION.md)
- Run the provided test scripts to verify functionality
- Monitor audit logs for security compliance

Remember to always test permission changes in a development environment before applying them to production, and maintain regular backups of your RBAC configuration.