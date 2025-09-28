/**
 * RBAC Middleware
 * 
 * This module provides Role-Based Access Control middleware functions
 * for protecting routes and checking permissions.
 */

import { 
    requirePermission,
    requireAnyPermission,
    requireAllPermissions,
    validateOrganizationContext
} from './auth.js';

// Re-export the RBAC functions from auth.js for cleaner imports
export {
    requirePermission,
    requireAnyPermission,
    requireAllPermissions,
    validateOrganizationContext
};

// Additional convenience middleware functions for common permission patterns

/**
 * Middleware for system administration permissions
 */
export const requireSystemAdmin = requirePermission('system.admin', { requireOrgContext: false });

/**
 * Middleware for organization management permissions
 */
export const requireOrganizationAdmin = requirePermission('organization.update');

/**
 * Middleware for user management permissions
 */
export const requireUserManagement = requireAnyPermission([
    'users.create',
    'users.update',
    'users.delete',
    'organization.manage_users'
]);

/**
 * Middleware for campaign management permissions
 */
export const requireCampaignManagement = requireAnyPermission([
    'campaigns.create',
    'campaigns.update',
    'campaigns.delete'
]);

/**
 * Middleware for campaign viewing permissions
 */
export const requireCampaignView = requirePermission('campaigns.view');

/**
 * Middleware for DID management permissions
 */
export const requireDIDManagement = requireAnyPermission([
    'did.purchase',
    'did.configure',
    'did.delete'
]);

/**
 * Middleware for DID viewing permissions
 */
export const requireDIDView = requirePermission('did.view');

/**
 * Middleware for billing management permissions
 */
export const requireBillingManagement = requirePermission('billing.manage');

/**
 * Middleware for billing viewing permissions
 */
export const requireBillingView = requirePermission('billing.view');

/**
 * Middleware for report viewing permissions
 */
export const requireReportView = requirePermission('reports.view');

/**
 * Middleware for report export permissions
 */
export const requireReportExport = requirePermission('reports.export');

/**
 * Middleware for AI agent configuration permissions
 */
export const requireAIAgentConfig = requirePermission('ai_agent.configure');

/**
 * Middleware for call transfer management permissions
 */
export const requireTransferManagement = requirePermission('transfer.manage');

/**
 * Middleware for AI scheduler viewing permissions
 */
export const requireSchedulerView = requirePermission('ai_scheduler:view');

/**
 * Middleware for AI scheduler creation permissions
 */
export const requireSchedulerCreate = requirePermission('ai_scheduler:create');

/**
 * Middleware for AI scheduler update permissions
 */
export const requireSchedulerUpdate = requirePermission('ai_scheduler:update');

/**
 * Middleware for AI scheduler deletion permissions
 */
export const requireSchedulerDelete = requirePermission('ai_scheduler:delete');

/**
 * Middleware for AI scheduler management permissions (create, update, delete)
 */
export const requireSchedulerManagement = requireAnyPermission([
    'ai_scheduler:create',
    'ai_scheduler:update',
    'ai_scheduler:delete'
]);

/**
 * Create a permission middleware with custom options
 * @param {string} permission - The permission to check
 * @param {object} options - Options for permission checking
 * @returns {function} Express middleware function
 */
export function createPermissionMiddleware(permission, options = {}) {
    return requirePermission(permission, options);
}

/**
 * Create a middleware that requires any of the specified permissions
 * @param {string[]} permissions - Array of permissions to check
 * @param {object} options - Options for permission checking
 * @returns {function} Express middleware function
 */
export function createAnyPermissionMiddleware(permissions, options = {}) {
    return requireAnyPermission(permissions, options);
}

/**
 * Create a middleware that requires all of the specified permissions
 * @param {string[]} permissions - Array of permissions to check
 * @param {object} options - Options for permission checking
 * @returns {function} Express middleware function
 */
export function createAllPermissionsMiddleware(permissions, options = {}) {
    return requireAllPermissions(permissions, options);
}

/**
 * Middleware factory for resource-specific permissions
 * @param {string} resource - The resource type (e.g., 'campaign', 'user', 'did')
 * @param {string} action - The action type (e.g., 'view', 'create', 'update', 'delete')
 * @param {object} options - Additional options
 * @returns {function} Express middleware function
 */
export function requireResourcePermission(resource, action, options = {}) {
    const permission = `${resource}.${action}`;
    return requirePermission(permission, options);
}

/**
 * Middleware for checking multiple resource permissions
 * @param {object[]} resourcePermissions - Array of {resource, action} objects
 * @param {boolean} requireAll - Whether all permissions are required (default: false)
 * @param {object} options - Additional options
 * @returns {function} Express middleware function
 */
export function requireResourcePermissions(resourcePermissions, requireAll = false, options = {}) {
    const permissions = resourcePermissions.map(rp => `${rp.resource}.${rp.action}`);
    
    if (requireAll) {
        return requireAllPermissions(permissions, options);
    } else {
        return requireAnyPermission(permissions, options);
    }
}

/**
 * Middleware for organization-scoped permissions with automatic context validation
 * @param {string} permission - The permission to check
 * @param {object} options - Additional options
 * @returns {function} Express middleware function
 */
export function requireOrganizationPermission(permission, options = {}) {
    return [
        validateOrganizationContext(options),
        requirePermission(permission, { ...options, requireOrgContext: true })
    ];
}

/**
 * Middleware for checking permissions with custom context extraction
 * @param {string} permission - The permission to check
 * @param {function} contextExtractor - Function to extract context from request
 * @param {object} options - Additional options
 * @returns {function} Express middleware function
 */
export function requirePermissionWithContext(permission, contextExtractor, options = {}) {
    return requirePermission(permission, {
        ...options,
        getContext: contextExtractor
    });
}

// Default export for convenience
export default {
    requirePermission,
    requireAnyPermission,
    requireAllPermissions,
    validateOrganizationContext,
    requireSystemAdmin,
    requireOrganizationAdmin,
    requireUserManagement,
    requireCampaignManagement,
    requireCampaignView,
    requireDIDManagement,
    requireDIDView,
    requireBillingManagement,
    requireBillingView,
    requireReportView,
    requireReportExport,
    requireAIAgentConfig,
    requireTransferManagement,
    requireSchedulerView,
    requireSchedulerCreate,
    requireSchedulerUpdate,
    requireSchedulerDelete,
    requireSchedulerManagement,
    createPermissionMiddleware,
    createAnyPermissionMiddleware,
    createAllPermissionsMiddleware,
    requireResourcePermission,
    requireResourcePermissions,
    requireOrganizationPermission,
    requirePermissionWithContext
};