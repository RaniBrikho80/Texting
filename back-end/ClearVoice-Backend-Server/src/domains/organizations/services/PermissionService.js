import { createClient } from '@supabase/supabase-js';
import AuditService from './AuditService.js';

/**
 * Permission Service - Core service for permission management including:
 * - Permission validation and checking
 * - Resource-level permission handling
 * - Permission inheritance logic
 * - Context-based permission evaluation
 * - Permission caching and optimization
 */
class PermissionService {
    constructor() {
        // Validate required environment variables
        const supabaseUrl = process.env.SUPABASE_URL;
        const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
        
        if (!supabaseUrl || !serviceRoleKey) {
            throw new Error('SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set in environment variables');
        }
        
        // Initialize Supabase client with service role key for backend operations
        this.supabase = createClient(
            supabaseUrl,
            serviceRoleKey,
            {
                auth: {
                    autoRefreshToken: false,
                    persistSession: false
                }
            }
        );
        
        // Initialize audit service for security logging
        this.auditService = new AuditService();
        
        // Permission cache for performance optimization
        this.permissionCache = new Map();
        this.cacheTimeout = 5 * 60 * 1000; // 5 minutes
        
        // Denial log cooldown to prevent spam (15-minute cooldown per user/org/permission combo)
        this.denialLogCooldowns = new Map();
        this.denialLogCooldownMs = 15 * 60 * 1000; // 15 minutes
    }
    
    /**
     * Check if we should log a permission denial (cooldown-based spam prevention)
     */
    _shouldLogDenial(userId, organizationId, permissionName) {
        const key = `denial:${userId}:${organizationId}:${permissionName}`;
        const lastLogged = this.denialLogCooldowns.get(key);
        const now = Date.now();
        if (!lastLogged || (now - lastLogged) >= this.denialLogCooldownMs) {
            this.denialLogCooldowns.set(key, now);
            return true;
        }
        return false;
    }

    // ============================================================================
    // PERMISSION VALIDATION METHODS
    // ============================================================================

    /**
     * Check if a user has a specific permission in an organization
     * @param {string} userId - User ID
     * @param {string} organizationId - Organization ID
     * @param {string} permissionName - Permission name
     * @param {Object} context - Additional context for permission checking
     * @returns {Promise<boolean>} Whether user has permission
     */
    async hasPermission(userId, organizationId, permissionName, context = {}) {
        try {
            // Check cache first
            const cacheKey = `${userId}:${organizationId}:${permissionName}`;
            const cached = this.permissionCache.get(cacheKey);
            if (cached && Date.now() - cached.timestamp < this.cacheTimeout) {
                // Don't log successful cache hits to reduce spam
                // Apply cooldown to denial logs to prevent spam
                if (!cached.hasPermission && this._shouldLogDenial(userId, organizationId, permissionName)) {
                    console.warn(`[PermissionService] DENIED (cached): User ${userId} lacks permission "${permissionName}" in organization ${organizationId}`);
                }
                return cached.hasPermission;
            }

            // Check if user has law_firm_admin role - they should have all permissions
            const { data: userRoles, error: rolesError } = await this.supabase
                .from('user_roles')
                .select(`
                    roles!inner(
                        slug
                    )
                `)
                .eq('user_id', userId)
                .eq('organization_id', organizationId)
                .eq('is_active', true)
                .in('roles.slug', ['law_firm_admin', 'organization_admin', 'org_admin']);

            if (!rolesError && userRoles && userRoles.length > 0) {
                // User has law_firm_admin, organization_admin, or org_admin role - grant all permissions
                // Don't log successful permission grants to reduce spam (only log denials for security monitoring)
                
                // Cache the result
                this.permissionCache.set(cacheKey, {
                    hasPermission: true,
                    timestamp: Date.now()
                });
                
                return true;
            }

            // Use the database function for permission checking
            const { data: hasPermission, error } = await this.supabase
                .rpc('check_user_permission', {
                    p_user_id: userId,
                    p_organization_id: organizationId,
                    p_permission_name: permissionName
                });

            if (error) {
                console.error(`[PermissionService] Error checking permission ${permissionName}:`, error);
                return false;
            }

            const result = hasPermission || false;

            // Cache the result
            this.permissionCache.set(cacheKey, {
                hasPermission: result,
                timestamp: Date.now()
            });

            // Log denials for security monitoring with cooldown to prevent spam
            if (!result && this._shouldLogDenial(userId, organizationId, permissionName)) {
                console.warn(`[PermissionService] DENIED: User ${userId} lacks permission "${permissionName}" in organization ${organizationId}`);
            }
            return result;

        } catch (error) {
            console.error(`[PermissionService] Failed to check permission ${permissionName}:`, error);
            return false;
        }
    }

    /**
     * Check multiple permissions at once
     * @param {string} userId - User ID
     * @param {string} organizationId - Organization ID
     * @param {Array<string>} permissionNames - Array of permission names
     * @param {Object} context - Additional context for permission checking
     * @returns {Promise<Object>} Object with permission names as keys and boolean values
     */
    async hasPermissions(userId, organizationId, permissionNames, context = {}) {
        try {
            const results = {};
            
            // Check each permission
            for (const permissionName of permissionNames) {
                results[permissionName] = await this.hasPermission(userId, organizationId, permissionName, context);
            }

            // Only log if any permissions were denied
            const deniedPermissions = permissionNames.filter(name => !results[name]);
            if (deniedPermissions.length > 0) {
                console.warn(`[PermissionService] Bulk check - User ${userId} DENIED permissions: [${deniedPermissions.join(', ')}] in organization ${organizationId}`);
            }
            return results;

        } catch (error) {
            console.error(`[PermissionService] Failed to check multiple permissions:`, error);
            // Return false for all permissions on error
            const results = {};
            permissionNames.forEach(name => {
                results[name] = false;
            });
            return results;
        }
    }

    /**
     * Check if user has any of the specified permissions
     * @param {string} userId - User ID
     * @param {string} organizationId - Organization ID
     * @param {Array<string>} permissionNames - Array of permission names
     * @param {Object} context - Additional context for permission checking
     * @returns {Promise<boolean>} Whether user has any of the permissions
     */
    async hasAnyPermission(userId, organizationId, permissionNames, context = {}) {
        try {
            for (const permissionName of permissionNames) {
                const hasPermission = await this.hasPermission(userId, organizationId, permissionName, context);
                if (hasPermission) {
                    return true;
                }
            }

            // Log when user doesn't have ANY of the required permissions (security relevant)
            console.warn(`[PermissionService] DENIED: User ${userId} lacks ALL required permissions [${permissionNames.join(', ')}] in organization ${organizationId}`);
            return false;

        } catch (error) {
            console.error(`[PermissionService] Failed to check any permissions:`, error);
            return false;
        }
    }

    /**
     * Check if user has all of the specified permissions
     * @param {string} userId - User ID
     * @param {string} organizationId - Organization ID
     * @param {Array<string>} permissionNames - Array of permission names
     * @param {Object} context - Additional context for permission checking
     * @returns {Promise<boolean>} Whether user has all of the permissions
     */
    async hasAllPermissions(userId, organizationId, permissionNames, context = {}) {
        try {
            for (const permissionName of permissionNames) {
                const hasPermission = await this.hasPermission(userId, organizationId, permissionName, context);
                if (!hasPermission) {
                    // Log missing permission (security relevant)
                    console.warn(`[PermissionService] DENIED: User ${userId} missing required permission "${permissionName}" from set [${permissionNames.join(', ')}] in organization ${organizationId}`);
                    return false;
                }
            }
            return true;

        } catch (error) {
            console.error(`[PermissionService] Failed to check all permissions:`, error);
            return false;
        }
    }

    // ============================================================================
    // PERMISSION RETRIEVAL METHODS
    // ============================================================================

    /**
     * Get all effective permissions for a user in an organization
     * @param {string} userId - User ID
     * @param {string} organizationId - Organization ID
     * @returns {Promise<Array>} List of permissions with details
     */
    async getUserPermissions(userId, organizationId) {
        try {
            console.log(`[PermissionService] Getting all permissions for user ${userId} in organization ${organizationId}`);

            // Use the database function to get user permissions
            const { data: permissions, error } = await this.supabase
                .rpc('get_user_permissions', {
                    p_user_id: userId,
                    p_organization_id: organizationId
                });

            if (error) {
                throw new Error(`Failed to get user permissions: ${error.message}`);
            }

            console.log(`[PermissionService] Found ${permissions?.length || 0} permissions for user ${userId}`);
            return permissions || [];

        } catch (error) {
            console.error(`[PermissionService] Failed to get user permissions:`, error);
            throw error;
        }
    }

    /**
     * Get all available permissions in the system
     * @param {Object} filters - Optional filters
     * @returns {Promise<Array>} List of all permissions
     */
    async getAllPermissions(filters = {}) {
        try {
            console.log('[PermissionService] Getting all system permissions');

            let query = this.supabase
                .from('permissions')
                .select('*')
                .eq('is_active', true)
                .order('category')
                .order('name');

            // Apply filters
            if (filters.category) {
                query = query.eq('category', filters.category);
            }

            if (filters.scope) {
                query = query.eq('scope', filters.scope);
            }

            if (filters.action) {
                query = query.eq('action', filters.action);
            }

            const { data: permissions, error } = await query;

            if (error) {
                throw new Error(`Failed to fetch permissions: ${error.message}`);
            }

            console.log(`[PermissionService] Found ${permissions?.length || 0} permissions`);
            return permissions || [];

        } catch (error) {
            console.error('[PermissionService] Failed to get all permissions:', error);
            throw error;
        }
    }

    /**
     * Get permissions by category
     * @param {string} category - Permission category
     * @returns {Promise<Array>} List of permissions in category
     */
    async getPermissionsByCategory(category) {
        try {
            console.log(`[PermissionService] Getting permissions for category: ${category}`);

            const { data: permissions, error } = await this.supabase
                .from('permissions')
                .select('*')
                .eq('category', category)
                .eq('is_active', true)
                .order('name');

            if (error) {
                throw new Error(`Failed to fetch permissions for category: ${error.message}`);
            }

            console.log(`[PermissionService] Found ${permissions?.length || 0} permissions in category ${category}`);
            return permissions || [];

        } catch (error) {
            console.error(`[PermissionService] Failed to get permissions for category ${category}:`, error);
            throw error;
        }
    }

    /**
     * Get permission categories
     * @returns {Promise<Array>} List of permission categories
     */
    async getPermissionCategories() {
        try {
            console.log('[PermissionService] Getting permission categories');

            const { data: categories, error } = await this.supabase
                .from('permissions')
                .select('category')
                .eq('is_active', true)
                .group('category')
                .order('category');

            if (error) {
                throw new Error(`Failed to fetch permission categories: ${error.message}`);
            }

            const categoryList = categories?.map(c => c.category) || [];
            console.log(`[PermissionService] Found ${categoryList.length} permission categories`);
            return categoryList;

        } catch (error) {
            console.error('[PermissionService] Failed to get permission categories:', error);
            throw error;
        }
    }

    // ============================================================================
    // RESOURCE-LEVEL PERMISSION METHODS
    // ============================================================================

    /**
     * Check resource-level permission with context
     * @param {string} userId - User ID
     * @param {string} organizationId - Organization ID
     * @param {string} permissionName - Permission name
     * @param {string} resourceType - Type of resource (e.g., 'campaign', 'did', 'user')
     * @param {string} resourceId - ID of the specific resource
     * @param {Object} context - Additional context
     * @returns {Promise<boolean>} Whether user has permission for the resource
     */
    async hasResourcePermission(userId, organizationId, permissionName, resourceType, resourceId, context = {}) {
        try {
            console.log(`[PermissionService] Checking resource permission "${permissionName}" for ${resourceType}:${resourceId}`);

            // First check if user has the base permission
            const hasBasePermission = await this.hasPermission(userId, organizationId, permissionName, context);
            
            if (!hasBasePermission) {
                console.log(`[PermissionService] User lacks base permission: ${permissionName}`);
                return false;
            }

            // For now, if user has base permission, they have resource permission
            // This can be extended with more granular resource-level checks
            console.log(`[PermissionService] User has resource permission for ${resourceType}:${resourceId}`);
            return true;

        } catch (error) {
            console.error(`[PermissionService] Failed to check resource permission:`, error);
            return false;
        }
    }

    /**
     * Check ownership-based permission
     * @param {string} userId - User ID
     * @param {string} organizationId - Organization ID
     * @param {string} permissionName - Permission name
     * @param {string} resourceOwnerId - ID of the resource owner
     * @param {Object} context - Additional context
     * @returns {Promise<boolean>} Whether user has permission based on ownership
     */
    async hasOwnershipPermission(userId, organizationId, permissionName, resourceOwnerId, context = {}) {
        try {
            console.log(`[PermissionService] Checking ownership permission "${permissionName}" for resource owned by ${resourceOwnerId}`);

            // If user is the owner, check if they have the permission
            if (userId === resourceOwnerId) {
                return await this.hasPermission(userId, organizationId, permissionName, context);
            }

            // If user is not the owner, check if they have admin-level permission
            const adminPermissionName = permissionName.replace('_own_', '_any_');
            if (adminPermissionName !== permissionName) {
                return await this.hasPermission(userId, organizationId, adminPermissionName, context);
            }

            console.log(`[PermissionService] User is not owner and no admin permission available`);
            return false;

        } catch (error) {
            console.error(`[PermissionService] Failed to check ownership permission:`, error);
            return false;
        }
    }

    // ============================================================================
    // PERMISSION CONTEXT METHODS
    // ============================================================================

    /**
     * Evaluate permission with complex context
     * @param {string} userId - User ID
     * @param {string} organizationId - Organization ID
     * @param {string} permissionName - Permission name
     * @param {Object} context - Context object with additional data
     * @returns {Promise<Object>} Detailed permission evaluation result
     */
    async evaluatePermission(userId, organizationId, permissionName, context = {}) {
        try {
            console.log(`[PermissionService] Evaluating permission "${permissionName}" with context`);

            const evaluation = {
                hasPermission: false,
                reason: null,
                context: context,
                timestamp: new Date().toISOString(),
                userId,
                organizationId,
                permissionName
            };

            // Check if user is system admin (master_admin has all permissions)
            const { data: user, error: userError } = await this.supabase
                .from('users')
                .select('system_role')
                .eq('id', userId)
                .single();

            if (userError) {
                evaluation.reason = `Failed to fetch user: ${userError.message}`;
                return evaluation;
            }

            if (user?.system_role === 'master_admin') {
                evaluation.hasPermission = true;
                evaluation.reason = 'User is system administrator';
                return evaluation;
            }

            // Check role-based permission
            const hasRolePermission = await this.hasPermission(userId, organizationId, permissionName, context);
            
            if (hasRolePermission) {
                evaluation.hasPermission = true;
                evaluation.reason = 'User has role-based permission';
            } else {
                evaluation.reason = 'User lacks required permission';
            }

            // Additional context-based checks can be added here
            if (context.resourceOwnerId && userId === context.resourceOwnerId) {
                const ownershipResult = await this.hasOwnershipPermission(
                    userId, 
                    organizationId, 
                    permissionName, 
                    context.resourceOwnerId, 
                    context
                );
                
                if (ownershipResult) {
                    evaluation.hasPermission = true;
                    evaluation.reason = 'User has ownership-based permission';
                }
            }

            console.log(`[PermissionService] Permission evaluation completed: ${evaluation.hasPermission}`);
            return evaluation;

        } catch (error) {
            console.error(`[PermissionService] Failed to evaluate permission:`, error);
            return {
                hasPermission: false,
                reason: `Evaluation error: ${error.message}`,
                context: context,
                timestamp: new Date().toISOString(),
                userId,
                organizationId,
                permissionName
            };
        }
    }

    // ============================================================================
    // PERMISSION MANAGEMENT METHODS
    // ============================================================================

    /**
     * Create a new permission
     * @param {Object} permissionData - Permission data
     * @param {string} createdBy - User ID who created the permission
     * @param {Object} requestInfo - Request information for audit logging
     * @returns {Promise<Object>} Created permission
     */
    async createPermission(permissionData, createdBy, requestInfo = {}) {
        try {
            console.log(`[PermissionService] Creating permission "${permissionData.name}"`);

            // Validate required fields
            const required = ['name', 'display_name', 'category', 'action', 'scope'];
            for (const field of required) {
                if (!permissionData[field]) {
                    throw new Error(`Missing required field: ${field}`);
                }
            }

            // Check if permission already exists
            const { data: existing, error: checkError } = await this.supabase
                .from('permissions')
                .select('id')
                .eq('name', permissionData.name)
                .maybeSingle();

            if (checkError) {
                throw new Error(`Failed to check existing permission: ${checkError.message}`);
            }

            if (existing) {
                throw new Error(`Permission with name "${permissionData.name}" already exists`);
            }

            // Create the permission
            const { data: permission, error: createError } = await this.supabase
                .from('permissions')
                .insert({
                    ...permissionData,
                    created_by: createdBy
                })
                .select()
                .single();

            if (createError) {
                throw new Error(`Failed to create permission: ${createError.message}`);
            }

            // Log the permission creation
            await this.auditService.createAuditLog(
                null, // System-level operation
                createdBy,
                'permission_created',
                'permission',
                permission.id,
                {
                    permissionName: permission.name,
                    category: permission.category,
                    action: permission.action,
                    scope: permission.scope
                },
                requestInfo,
                'success'
            );

            console.log(`[PermissionService] Successfully created permission "${permission.name}"`);
            return permission;

        } catch (error) {
            console.error(`[PermissionService] Failed to create permission:`, error);
            throw error;
        }
    }

    // ============================================================================
    // CACHE MANAGEMENT METHODS
    // ============================================================================

    /**
     * Clear permission cache for a user
     * @param {string} userId - User ID
     * @param {string} organizationId - Organization ID (optional)
     */
    clearUserPermissionCache(userId, organizationId = null) {
        console.log(`[PermissionService] Clearing permission cache for user ${userId}`);
        
        const keysToDelete = [];
        for (const key of this.permissionCache.keys()) {
            if (organizationId) {
                if (key.startsWith(`${userId}:${organizationId}:`)) {
                    keysToDelete.push(key);
                }
            } else {
                if (key.startsWith(`${userId}:`)) {
                    keysToDelete.push(key);
                }
            }
        }

        keysToDelete.forEach(key => this.permissionCache.delete(key));
        console.log(`[PermissionService] Cleared ${keysToDelete.length} cache entries`);
    }

    /**
     * Clear all permission cache
     */
    clearAllPermissionCache() {
        console.log('[PermissionService] Clearing all permission cache');
        this.permissionCache.clear();
    }

    /**
     * Get cache statistics
     * @returns {Object} Cache statistics
     */
    getCacheStats() {
        const now = Date.now();
        let validEntries = 0;
        let expiredEntries = 0;

        for (const [key, value] of this.permissionCache.entries()) {
            if (now - value.timestamp < this.cacheTimeout) {
                validEntries++;
            } else {
                expiredEntries++;
            }
        }

        return {
            totalEntries: this.permissionCache.size,
            validEntries,
            expiredEntries,
            cacheTimeout: this.cacheTimeout
        };
    }

    // ============================================================================
    // UTILITY METHODS
    // ============================================================================

    /**
     * Validate permission name format
     * @param {string} permissionName - Permission name to validate
     * @returns {boolean} Whether permission name is valid
     */
    validatePermissionName(permissionName) {
        // Permission names should follow pattern: category.action or category.action.scope
        const pattern = /^[a-z_]+\.[a-z_]+(\.[a-z_]+)?$/;
        return pattern.test(permissionName);
    }

    /**
     * Parse permission name into components
     * @param {string} permissionName - Permission name to parse
     * @returns {Object} Parsed permission components
     */
    parsePermissionName(permissionName) {
        const parts = permissionName.split('.');
        
        if (parts.length < 2 || parts.length > 3) {
            throw new Error('Invalid permission name format');
        }

        return {
            category: parts[0],
            action: parts[1],
            scope: parts[2] || null,
            fullName: permissionName
        };
    }

    /**
     * Build permission name from components
     * @param {string} category - Permission category
     * @param {string} action - Permission action
     * @param {string} scope - Permission scope (optional)
     * @returns {string} Built permission name
     */
    buildPermissionName(category, action, scope = null) {
        let name = `${category}.${action}`;
        if (scope) {
            name += `.${scope}`;
        }
        return name;
    }
}

export default PermissionService;