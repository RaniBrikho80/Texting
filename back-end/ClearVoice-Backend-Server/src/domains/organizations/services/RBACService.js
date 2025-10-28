import { createClient } from '@supabase/supabase-js';
import UserRolesService from './UserRolesService.js';

/**
 * RBAC Service - Manages role-based access control for both organization and system-level users
 * Provides comprehensive permission checking for users with and without organizations
 * NOW SUPPORTS MULTI-ROLE SYSTEM: Users can have multiple system roles simultaneously
 */
class RBACService {
    constructor() {
        // Initialize Supabase client
        this.supabase = createClient(
            process.env.SUPABASE_URL,
            process.env.SUPABASE_SERVICE_ROLE_KEY,
            {
                auth: {
                    autoRefreshToken: false,
                    persistSession: false
                }
            }
        );

        // Initialize UserRolesService for multi-role support
        this.userRolesService = new UserRolesService();

        // Define system role hierarchy (higher index = more permissions)
        this.systemRoleHierarchy = [
            'user',
            'beta_tester',
            'developer',
            'prompt_engineer',
            'support_agent',
            'client_portal_admin',
            'admin',
            'master_admin'
        ];

        // Define system-level permissions for different roles
        this.systemPermissions = {
            user: [
                'profile:read',
                'profile:update',
                'onboarding:access'
            ],
            beta_tester: [
                'profile:read',
                'profile:update',
                'onboarding:access',
                'beta_features:access'
            ],
            developer: [
                'profile:read',
                'profile:update',
                'onboarding:access',
                'beta_features:access',
                'developer_tools:access'
            ],
            prompt_engineer: [
                'profile:read',
                'profile:update',
                'onboarding:access',
                'prompt_engineering:access',
                'prompt_engineering:manage',
                'campaign_prompts:approve',
                'receptionist_prompts:approve'
            ],
            support_agent: [
                'profile:read',
                'profile:update',
                'onboarding:access',
                'support:access',
                'support:manage_tickets',
                'support:view_all_tickets'
            ],
            client_portal_admin: [
                'profile:read',
                'profile:update',
                'onboarding:access',
                'customer_success:access',
                'portal:manage_leads',
                'portal:view_analytics'
            ],
            admin: [
                'profile:read',
                'profile:update',
                'onboarding:access',
                'beta_features:access',
                'developer_tools:access',
                'customer_success:access',
                'organization:create',
                'organization:view_all'
            ],
            master_admin: [
                'profile:read',
                'profile:update',
                'onboarding:access',
                'beta_features:access',
                'developer_tools:access',
                'customer_success:access',
                'prompt_engineering:access',
                'prompt_engineering:manage',
                'campaign_prompts:approve',
                'receptionist_prompts:approve',
                'support:access',
                'support:manage_tickets',
                'support:view_all_tickets',
                'organization:create',
                'organization:view_all',
                'organization:manage_all',
                'system:manage_users',
                'system:manage_billing',
                'system:full_access'
            ]
        };
    }

    /**
     * Check if a user has a specific system permission
     * NOW SUPPORTS MULTI-ROLE: Checks all assigned roles for the permission
     * @param {string} userId - User ID
     * @param {string} permission - Permission to check
     * @returns {Promise<boolean>} Whether user has the permission
     */
    async hasSystemPermission(userId, permission) {
        try {
            // Get user status
            const { data: user, error } = await this.supabase
                .from('users')
                .select('status')
                .eq('id', userId)
                .single();

            if (error || !user) {
                console.warn(`[RBACService] Could not find user ${userId} for permission check`);
                return false;
            }

            // Check if user is active
            if (user.status !== 'active') {
                return false;
            }

            // Get all roles for the user (includes both legacy and new system)
            const userRoles = await this.userRolesService.getUserRoles(userId);

            // Check if any of the user's roles have the permission
            for (const roleData of userRoles) {
                const rolePermissions = this.systemPermissions[roleData.role_name] || [];
                if (rolePermissions.includes(permission)) {
                    return true;
                }
            }

            return false;

        } catch (error) {
            console.error(`[RBACService] Error checking system permission ${permission} for user ${userId}:`, error);
            return false;
        }
    }

    /**
     * Check if a user has any of the specified system permissions
     * @param {string} userId - User ID
     * @param {Array<string>} permissions - Array of permissions to check
     * @returns {Promise<boolean>} Whether user has any of the permissions
     */
    async hasAnySystemPermission(userId, permissions) {
        try {
            for (const permission of permissions) {
                if (await this.hasSystemPermission(userId, permission)) {
                    return true;
                }
            }
            return false;
        } catch (error) {
            console.error(`[RBACService] Error checking system permissions for user ${userId}:`, error);
            return false;
        }
    }

    /**
     * Get all system permissions for a user
     * NOW SUPPORTS MULTI-ROLE: Combines permissions from all assigned roles
     * @param {string} userId - User ID
     * @returns {Promise<Array<string>>} Array of unique permissions
     */
    async getUserSystemPermissions(userId) {
        try {
            const { data: user, error } = await this.supabase
                .from('users')
                .select('status')
                .eq('id', userId)
                .single();

            if (error || !user || user.status !== 'active') {
                return [];
            }

            // Get all roles for the user
            const userRoles = await this.userRolesService.getUserRoles(userId);

            // Collect all permissions from all roles (deduplicate)
            const permissionsSet = new Set();
            for (const roleData of userRoles) {
                const rolePermissions = this.systemPermissions[roleData.role_name] || [];
                rolePermissions.forEach(perm => permissionsSet.add(perm));
            }

            return Array.from(permissionsSet);

        } catch (error) {
            console.error(`[RBACService] Error getting system permissions for user ${userId}:`, error);
            return [];
        }
    }

    /**
     * Check if a user can access customer success portal
     * @param {string} userId - User ID
     * @returns {Promise<boolean>} Whether user can access portal
     */
    async canAccessCustomerSuccessPortal(userId) {
        return await this.hasSystemPermission(userId, 'customer_success:access');
    }

    /**
     * Check if a user can manage organizations (create, modify, delete)
     * @param {string} userId - User ID
     * @returns {Promise<boolean>} Whether user can manage organizations
     */
    async canManageOrganizations(userId) {
        return await this.hasAnySystemPermission(userId, ['organization:manage_all', 'system:full_access']);
    }

    /**
     * Check if a user can view all organizations
     * @param {string} userId - User ID
     * @returns {Promise<boolean>} Whether user can view all organizations
     */
    async canViewAllOrganizations(userId) {
        return await this.hasAnySystemPermission(userId, ['organization:view_all', 'organization:manage_all', 'system:full_access']);
    }

    /**
     * Get user's effective role level (higher number = more permissions)
     * @param {string} userId - User ID
     * @returns {Promise<number>} Role level (0-4)
     */
    async getUserRoleLevel(userId) {
        try {
            const { data: user, error } = await this.supabase
                .from('users')
                .select('system_role, status')
                .eq('id', userId)
                .single();

            if (error || !user || user.status !== 'active') {
                return -1; // No access
            }

            const level = this.systemRoleHierarchy.indexOf(user.system_role);
            return level >= 0 ? level : -1;

        } catch (error) {
            console.error(`[RBACService] Error getting role level for user ${userId}:`, error);
            return -1;
        }
    }

    /**
     * Check if user has sufficient role level for an action
     * @param {string} userId - User ID
     * @param {number} requiredLevel - Required role level
     * @returns {Promise<boolean>} Whether user meets requirement
     */
    async hasRoleLevel(userId, requiredLevel) {
        const userLevel = await this.getUserRoleLevel(userId);
        return userLevel >= requiredLevel;
    }

    /**
     * Check organization-level permissions for a user
     * @param {string} userId - User ID
     * @param {string} organizationId - Organization ID
     * @param {string} permission - Permission to check
     * @returns {Promise<boolean>} Whether user has the permission in organization
     */
    async hasOrganizationPermission(userId, organizationId, permission) {
        try {
            // First check if user is a system admin (they can access everything)
            if (await this.hasAnySystemPermission(userId, ['organization:manage_all', 'system:full_access'])) {
                return true;
            }

            // Check organization-specific permissions
            const { data: userRole, error } = await this.supabase
                .from('user_roles')
                .select(`
                    role:roles(
                        slug,
                        role_permissions(
                            permission:permissions(slug)
                        )
                    )
                `)
                .eq('user_id', userId)
                .eq('organization_id', organizationId)
                .single();

            if (error || !userRole) {
                return false;
            }

            // Check if any of the user's roles have the required permission
            const rolePermissions = userRole.role?.role_permissions?.map(rp => rp.permission?.slug) || [];
            return rolePermissions.includes(permission);

        } catch (error) {
            console.error(`[RBACService] Error checking organization permission ${permission} for user ${userId} in org ${organizationId}:`, error);
            return false;
        }
    }

    /**
     * Check if user has access to a specific organization (either through membership or system role)
     * @param {string} userId - User ID
     * @param {string} organizationId - Organization ID
     * @returns {Promise<boolean>} Whether user has access
     */
    async hasOrganizationAccess(userId, organizationId) {
        try {
            // System admins can access all organizations
            if (await this.hasAnySystemPermission(userId, ['organization:view_all', 'organization:manage_all', 'system:full_access'])) {
                return true;
            }

            // Check if user is a member of the organization
            const { data: membership, error } = await this.supabase
                .from('user_roles')
                .select('user_id')
                .eq('user_id', userId)
                .eq('organization_id', organizationId)
                .single();

            return !error && !!membership;

        } catch (error) {
            console.error(`[RBACService] Error checking organization access for user ${userId} in org ${organizationId}:`, error);
            return false;
        }
    }

    /**
     * Get user's comprehensive access profile
     * @param {string} userId - User ID
     * @returns {Promise<Object>} User access profile
     */
    async getUserAccessProfile(userId) {
        try {
            const { data: user, error } = await this.supabase
                .from('users')
                .select('system_role, status, email, first_name, last_name')
                .eq('id', userId)
                .single();

            if (error || !user) {
                return null;
            }

            const systemPermissions = await this.getUserSystemPermissions(userId);
            const roleLevel = await this.getUserRoleLevel(userId);

            // Get user's organizations
            const { data: organizations, error: orgError } = await this.supabase
                .from('user_roles')
                .select(`
                    organization_id,
                    organization:organizations(name, type),
                    role:roles(name, slug)
                `)
                .eq('user_id', userId);

            return {
                user: {
                    id: userId,
                    email: user.email,
                    first_name: user.first_name,
                    last_name: user.last_name,
                    system_role: user.system_role,
                    status: user.status
                },
                system: {
                    role_level: roleLevel,
                    permissions: systemPermissions,
                    can_access_customer_success: systemPermissions.includes('customer_success:access'),
                    can_manage_organizations: systemPermissions.includes('organization:manage_all'),
                    can_view_all_organizations: systemPermissions.includes('organization:view_all')
                },
                organizations: organizations || []
            };

        } catch (error) {
            console.error(`[RBACService] Error getting access profile for user ${userId}:`, error);
            return null;
        }
    }

    /**
     * Create an RBAC audit log entry
     * @param {string} organizationId - Organization ID
     * @param {string} userId - User ID (optional for system actions)
     * @param {string} action - Action performed
     * @param {string} resourceType - Type of resource affected
     * @param {string} resourceId - ID of affected resource (optional)
     * @param {Object} details - Action details and metadata
     * @param {string} status - Action status (success, failed, pending)
     * @param {string} errorMessage - Error message if action failed
     * @returns {Promise<string>} Audit log entry ID
     */
    async createAuditLog(organizationId, userId = null, action, resourceType, resourceId = null, details = {}, status = 'success', errorMessage = null) {
        try {
            // For now, just log to console to avoid database constraint issues
            // In production, this would write to a separate RBAC audit table
            const auditEntry = {
                timestamp: new Date().toISOString(),
                organization_id: organizationId,
                user_id: userId,
                action: action,
                resource_type: resourceType,
                resource_id: resourceId,
                details: details,
                status: status,
                error_message: errorMessage
            };

            console.log('RBAC Audit Log:', JSON.stringify(auditEntry, null, 2));
            
            // Return a mock audit ID for compatibility
            return `rbac_audit_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
        } catch (error) {
            console.error('Failed to create RBAC audit log:', error);
            // Don't throw error to avoid breaking RBAC operations
            return null;
        }
    }

    /**
     * Get audit logs for an organization
     * @param {string} organizationId - Organization ID
     * @param {Object} filters - Optional filters
     * @returns {Promise<Array>} Audit log entries
     */
    async getAuditLogs(organizationId, filters = {}) {
        try {
            // For now, return empty array since we're not storing in database
            // In production, this would query the RBAC audit table
            console.log(`Getting RBAC audit logs for organization: ${organizationId}`, filters);
            return [];
        } catch (error) {
            console.error('Failed to get RBAC audit logs:', error);
            return [];
        }
    }

    /**
     * Log system-level authentication events
     * @param {string} userId - User ID
     * @param {string} action - Action (login, logout, signup, etc.)
     * @param {Object} details - Additional details
     * @returns {Promise<string>} Audit log ID
     */
    async logAuthEvent(userId, action, details = {}) {
        return await this.createAuditLog(
            null, // No organization for system auth events
            userId,
            action,
            'authentication',
            userId,
            details,
            'success'
        );
    }

    /**
     * Log organization-less user actions
     * @param {string} userId - User ID
     * @param {string} action - Action performed
     * @param {string} resourceType - Type of resource
     * @param {string} resourceId - Resource ID
     * @param {Object} details - Additional details
     * @returns {Promise<string>} Audit log ID
     */
    async logSystemUserAction(userId, action, resourceType, resourceId = null, details = {}) {
        return await this.createAuditLog(
            null, // No organization for system user actions
            userId,
            action,
            resourceType,
            resourceId,
            details,
            'success'
        );
    }
}

export default RBACService;