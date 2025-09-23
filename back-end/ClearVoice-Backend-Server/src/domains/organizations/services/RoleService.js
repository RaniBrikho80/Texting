import { createClient } from '@supabase/supabase-js';
import RBACService from './RBACService.js';

/**
 * Role Service - Core service for role management including:
 * - Creating custom roles for organizations
 * - Assigning/removing permissions to/from roles
 * - Assigning/removing users to/from roles
 * - Permission checking and validation
 * - Role hierarchy management
 */
class RoleService {
    constructor() {
        // Initialize Supabase client - MUST use service role key for backend operations
        const supabaseUrl = process.env.SUPABASE_URL;
        const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
        
        if (!supabaseUrl || !supabaseKey) {
            throw new Error('SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set in environment variables');
        }
        
        this.supabase = createClient(supabaseUrl, supabaseKey);
        
        // Initialize audit service for security logging
        this.auditService = new RBACService();
    }

    // ============================================================================
    // ROLE MANAGEMENT METHODS
    // ============================================================================

    /**
     * Create a custom role for an organization
     * @param {string} organizationId - Organization ID
     * @param {string} name - Role name
     * @param {string} slug - Role slug (URL-friendly identifier)
     * @param {string} description - Role description
     * @param {string} createdBy - User ID who created the role
     * @param {boolean} isDefault - Whether this is the default role for new members
     * @returns {Promise<Object>} Created role
     */
    async createRole(organizationId, name, slug, description, createdBy, isDefault = false) {
        try {
            console.log(`[RoleService] Creating role "${name}" for organization ${organizationId}`);

            // Validate required parameters
            if (!organizationId || !name || !slug || !createdBy) {
                throw new Error('Organization ID, name, slug, and created by are required');
            }

            // Check if role with same name or slug already exists in organization
            const { data: existingRoles, error: checkError } = await this.supabase
                .from('roles')
                .select('id, name, slug')
                .eq('organization_id', organizationId)
                .or(`name.eq.${name},slug.eq.${slug}`)
                .eq('is_active', true);

            if (checkError) {
                throw new Error(`Failed to check existing roles: ${checkError.message}`);
            }

            if (existingRoles && existingRoles.length > 0) {
                const existingRole = existingRoles[0];
                const conflictField = existingRole.name === name ? 'name' : 'slug';
                console.log(`[RoleService] Role conflict detected: ${conflictField} "${existingRole[conflictField]}" already exists in organization ${organizationId}`);
                throw new Error(`Role with ${conflictField} "${existingRole[conflictField]}" already exists in this organization`);
            }

            console.log(`[RoleService] No existing role conflicts found for "${name}" in organization ${organizationId}`);

            // If this is set as default, unset other default roles in the organization
            if (isDefault) {
                await this.supabase
                    .from('roles')
                    .update({ is_default: false })
                    .eq('organization_id', organizationId)
                    .eq('is_default', true);
            }

            // Create the role
            const { data: role, error: createError } = await this.supabase
                .from('roles')
                .insert({
                    organization_id: organizationId,
                    name,
                    slug,
                    description,
                    is_default: isDefault,
                    created_by: createdBy
                })
                .select()
                .single();

            if (createError) {
                throw new Error(`Failed to create role: ${createError.message}`);
            }

            // Log the role creation
            await this.auditService.createAuditLog(
                organizationId,
                createdBy,
                'role_created',
                'role',
                role.id,
                {
                    roleName: name,
                    roleSlug: slug,
                    isDefault,
                    description
                },
                'success'
            );

            console.log(`[RoleService] Successfully created role "${name}" with ID ${role.id}`);
            return role;

        } catch (error) {
            console.error(`[RoleService] Failed to create role "${name}":`, error);
            
            // Log the failed attempt
            await this.auditService.createAuditLog(
                organizationId,
                createdBy,
                'role_created',
                'role',
                null,
                { roleName: name, roleSlug: slug },
                'failed',
                error.message
            );
            
            throw error;
        }
    }

    /**
     * Update an existing role
     * @param {string} roleId - Role ID
     * @param {Object} updates - Updates to apply
     * @param {string} updatedBy - User ID who updated the role
     * @returns {Promise<Object>} Updated role
     */
    async updateRole(roleId, updates, updatedBy) {
        try {
            console.log(`[RoleService] Updating role ${roleId}`);

            // Get current role data for audit logging
            const { data: currentRole, error: fetchError } = await this.supabase
                .from('roles')
                .select('*')
                .eq('id', roleId)
                .single();

            if (fetchError) {
                throw new Error(`Failed to fetch role: ${fetchError.message}`);
            }

            if (!currentRole) {
                throw new Error('Role not found');
            }

            // Check if role permissions are locked
            if (currentRole.permissions_locked && (updates.name || updates.slug || updates.description)) {
                throw new Error('Cannot modify locked role');
            }

            // If setting as default, unset other default roles in the organization
            if (updates.is_default === true && currentRole.organization_id) {
                await this.supabase
                    .from('roles')
                    .update({ is_default: false })
                    .eq('organization_id', currentRole.organization_id)
                    .eq('is_default', true)
                    .neq('id', roleId);
            }

            // Update the role
            const { data: updatedRole, error: updateError } = await this.supabase
                .from('roles')
                .update({
                    ...updates,
                    updated_at: new Date().toISOString()
                })
                .eq('id', roleId)
                .select()
                .single();

            if (updateError) {
                throw new Error(`Failed to update role: ${updateError.message}`);
            }

            // Log the role update
            await this.auditService.createAuditLog(
                currentRole.organization_id,
                updatedBy,
                'role_updated',
                'role',
                roleId,
                {
                    roleName: currentRole.name,
                    oldData: currentRole,
                    newData: updatedRole,
                    changes: updates
                },
                'success'
            );

            console.log(`[RoleService] Successfully updated role ${roleId}`);
            return updatedRole;

        } catch (error) {
            console.error(`[RoleService] Failed to update role ${roleId}:`, error);
            throw error;
        }
    }

    /**
     * Delete a role
     * @param {string} roleId - Role ID
     * @param {string} deletedBy - User ID who deleted the role
     * @returns {Promise<boolean>} Success status
     */
    async deleteRole(roleId, deletedBy) {
        try {
            console.log(`[RoleService] Deleting role ${roleId}`);

            // Get role data for audit logging
            const { data: role, error: fetchError } = await this.supabase
                .from('roles')
                .select('*')
                .eq('id', roleId)
                .single();

            if (fetchError) {
                throw new Error(`Failed to fetch role: ${fetchError.message}`);
            }

            if (!role) {
                throw new Error('Role not found');
            }

            // Check if role permissions are locked
            if (role.permissions_locked) {
                throw new Error('Cannot delete locked role');
            }

            // Check if role is currently assigned to users
            const { data: userRoles, error: userRolesError } = await this.supabase
                .from('user_roles')
                .select('id')
                .eq('role_id', roleId)
                .eq('is_active', true);

            if (userRolesError) {
                throw new Error(`Failed to check role assignments: ${userRolesError.message}`);
            }

            if (userRoles && userRoles.length > 0) {
                throw new Error(`Cannot delete role that is assigned to ${userRoles.length} user(s)`);
            }

            // Delete the role (CASCADE will handle role_permissions)
            const { error: deleteError } = await this.supabase
                .from('roles')
                .delete()
                .eq('id', roleId);

            if (deleteError) {
                throw new Error(`Failed to delete role: ${deleteError.message}`);
            }

            // Log the role deletion
            await this.auditService.createAuditLog(
                role.organization_id,
                deletedBy,
                'role_deleted',
                'role',
                roleId,
                {
                    roleName: role.name,
                    roleSlug: role.slug,
                    deletedRoleData: role
                },
                'success'
            );

            console.log(`[RoleService] Successfully deleted role ${roleId}`);
            return true;

        } catch (error) {
            console.error(`[RoleService] Failed to delete role ${roleId}:`, error);
            throw error;
        }
    }

    /**
     * Get roles for an organization
     * @param {string} organizationId - Organization ID
     * @param {Object} filters - Optional filters
     * @returns {Promise<Array>} List of roles
     */
    async getRoles(organizationId, filters = {}) {
        try {
            console.log(`[RoleService] Getting roles for organization ${organizationId}`);

            // First, get the basic roles data
            let query = this.supabase
                .from('roles')
                .select('*')
                .eq('organization_id', organizationId)
                .eq('is_active', true)
                .order('name');

            // Apply filters
            if (filters.isDefault !== undefined) {
                query = query.eq('is_default', filters.isDefault);
            }

            if (filters.isSystemTemplate !== undefined) {
                query = query.eq('is_system_template', filters.isSystemTemplate);
            }

            const { data: roles, error } = await query;

            if (error) {
                throw new Error(`Failed to fetch roles: ${error.message}`);
            }

            // Now fetch related data separately to avoid relationship conflicts
            const processedRoles = await Promise.all(roles.map(async (role) => {
                // Get role permissions
                const { data: rolePermissions } = await this.supabase
                    .from('role_permissions')
                    .select(`
                        permission_id,
                        permissions(id, name, display_name, category, action)
                    `)
                    .eq('role_id', role.id);

                // Get user roles
                const { data: userRoles } = await this.supabase
                    .from('user_roles')
                    .select(`
                        id,
                        user_id,
                        is_active,
                        users(id, email)
                    `)
                    .eq('role_id', role.id);

                // Get created by user
                const { data: createdByUser } = await this.supabase
                    .from('users')
                    .select('id, email')
                    .eq('id', role.created_by)
                    .single();

                return {
                    ...role,
                    created_by_user: createdByUser,
                    permission_count: rolePermissions?.length || 0,
                    active_user_count: userRoles?.filter(ur => ur.is_active).length || 0,
                    permissions: rolePermissions?.map(rp => rp.permissions) || [],
                    assigned_users: userRoles?.filter(ur => ur.is_active).map(ur => ur.users) || []
                };
            }));

            console.log(`[RoleService] Found ${processedRoles.length} roles for organization ${organizationId}`);
            return processedRoles;

        } catch (error) {
            console.error(`[RoleService] Failed to get roles for organization ${organizationId}:`, error);
            throw error;
        }
    }

    /**
     * Get a specific role by ID
     * @param {string} roleId - Role ID
     * @returns {Promise<Object>} Role data
     */
    async getRole(roleId) {
        try {
            console.log(`[RoleService] Getting role ${roleId}`);

            // First get the basic role data
            const { data: roles, error } = await this.supabase
                .from('roles')
                .select('*')
                .eq('id', roleId)
                .eq('is_active', true);

            if (error) {
                throw new Error(`Failed to fetch role: ${error.message}`);
            }

            if (!roles || roles.length === 0) {
                throw new Error('Role not found');
            }

            const role = roles[0];


            // Get role permissions separately
            const { data: rolePermissions } = await this.supabase
                .from('role_permissions')
                .select(`
                    permission_id,
                    granted_by,
                    granted_at,
                    expires_at,
                    permissions(id, name, display_name, description, category, action, scope)
                `)
                .eq('role_id', roleId);

            // Get user roles separately
            const { data: userRoles } = await this.supabase
                .from('user_roles')
                .select(`
                    id,
                    user_id,
                    assigned_by,
                    assigned_at,
                    expires_at,
                    is_active
                `)
                .eq('role_id', roleId);

            // Get user details for active user roles
            const activeUserRoles = userRoles?.filter(ur => ur.is_active) || [];
            let assignedUsers = [];

            if (activeUserRoles.length > 0) {
                const userIds = activeUserRoles.map(ur => ur.user_id);
                const { data: users } = await this.supabase
                    .from('users')
                    .select('id, email')
                    .in('id', userIds);

                assignedUsers = activeUserRoles.map(ur => {
                    const user = users?.find(u => u.id === ur.user_id);
                    return {
                        ...user,
                        assigned_by: ur.assigned_by,
                        assigned_at: ur.assigned_at,
                        expires_at: ur.expires_at
                    };
                }).filter(u => u.id); // Filter out any users not found
            }

            // Get created by user
            let createdByUser = null;
            if (role.created_by) {
                const { data: creator } = await this.supabase
                    .from('users')
                    .select('id, email')
                    .eq('id', role.created_by)
                    .single();
                createdByUser = creator;
            }

            // Process the data
            const processedRole = {
                ...role,
                created_by_user: createdByUser,
                permissions: rolePermissions?.map(rp => ({
                    ...rp.permissions,
                    granted_by: rp.granted_by,
                    granted_at: rp.granted_at,
                    expires_at: rp.expires_at
                })) || [],
                assigned_users: assignedUsers
            };

            console.log(`[RoleService] Found role ${roleId}`);
            return processedRole;

        } catch (error) {
            console.error(`[RoleService] Failed to get role ${roleId}:`, error);
            throw error;
        }
    }

    /**
     * Get a role by ID (alias for getRole for test compatibility)
     * @param {string} roleId - Role ID
     * @returns {Promise<Object>} Role data
     */
    async getRoleById(roleId) {
        return this.getRole(roleId);
    }

    /**
     * Get a role with its permissions (alias for getRole for test compatibility)
     * @param {string} roleId - Role ID
     * @returns {Promise<Object>} Role data with permissions
     */
    async getRoleWithPermissions(roleId) {
        return this.getRole(roleId);
    }

    /**
     * Get roles by organization (alias for getRoles for route compatibility)
     * @param {string} organizationId - Organization ID
     * @param {Object} filters - Optional filters
     * @returns {Promise<Array>} List of roles
     */
    async getRolesByOrganization(organizationId, filters = {}) {
        return this.getRoles(organizationId, filters);
    }

    // ============================================================================
    // PERMISSION ASSIGNMENT METHODS
    // ============================================================================

    /**
     * Assign permissions to a role
     * @param {string} roleId - Role ID
     * @param {Array<string>} permissionIds - Array of permission IDs
     * @param {string} grantedBy - User ID who granted the permissions
     * @returns {Promise<Array>} Assigned permissions
     */
    async assignPermissionsToRole(roleId, permissionIds, grantedBy) {
        try {
            console.log(`[RoleService] Assigning ${permissionIds.length} permissions to role ${roleId}`);

            // Get role data for validation and audit logging
            const { data: role, error: roleError } = await this.supabase
                .from('roles')
                .select('*')
                .eq('id', roleId)
                .single();

            if (roleError) {
                throw new Error(`Failed to fetch role: ${roleError.message}`);
            }

            if (!role) {
                throw new Error('Role not found');
            }

            if (role.permissions_locked) {
                throw new Error('Cannot modify permissions for locked role');
            }

            // Validate permissions exist and are active
            const { data: permissions, error: permError } = await this.supabase
                .from('permissions')
                .select('id, name, is_system_permission, scope')
                .in('id', permissionIds)
                .eq('is_active', true);

            if (permError) {
                throw new Error(`Failed to validate permissions: ${permError.message}`);
            }

            if (permissions.length !== permissionIds.length) {
                const foundIds = permissions.map(p => p.id);
                const missingIds = permissionIds.filter(id => !foundIds.includes(id));
                throw new Error(`Invalid or inactive permissions: ${missingIds.join(', ')}`);
            }

            // Check if trying to assign system permissions to organization role
            const systemPermissions = permissions.filter(p => p.scope === 'system');
            if (systemPermissions.length > 0 && role.organization_id) {
                throw new Error(`Cannot assign system permissions to organization role: ${systemPermissions.map(p => p.name).join(', ')}`);
            }

            // Use the database function to grant permissions
            const results = [];
            for (const permissionId of permissionIds) {
                try {
                    const { data: result, error: grantError } = await this.supabase
                        .rpc('grant_permission_to_role', {
                            p_role_id: roleId,
                            p_permission_id: permissionId,
                            p_granted_by: grantedBy
                        });

                    if (grantError) {
                        console.warn(`[RoleService] Failed to grant permission ${permissionId} to role ${roleId}: ${grantError.message}`);
                        continue;
                    }

                    results.push(result);
                } catch (grantError) {
                    console.warn(`[RoleService] Error granting permission ${permissionId}:`, grantError);
                }
            }

            // Log the permission assignment
            await this.auditService.createAuditLog(
                role.organization_id,
                grantedBy,
                'permissions_assigned_to_role',
                'role',
                roleId,
                {
                    roleName: role.name,
                    permissionIds,
                    permissionNames: permissions.map(p => p.name),
                    assignedCount: results.length
                },
                'success'
            );

            console.log(`[RoleService] Successfully assigned ${results.length} permissions to role ${roleId}`);
            return results;

        } catch (error) {
            console.error(`[RoleService] Failed to assign permissions to role ${roleId}:`, error);
            throw error;
        }
    }

    /**
     * Remove permissions from a role
     * @param {string} roleId - Role ID
     * @param {Array<string>} permissionIds - Array of permission IDs
     * @param {string} revokedBy - User ID who revoked the permissions
     * @returns {Promise<number>} Number of permissions removed
     */
    async removePermissionsFromRole(roleId, permissionIds, revokedBy) {
        try {
            console.log(`[RoleService] Removing ${permissionIds.length} permissions from role ${roleId}`);

            // Get role data for validation and audit logging
            const { data: role, error: roleError } = await this.supabase
                .from('roles')
                .select('*')
                .eq('id', roleId)
                .single();

            if (roleError) {
                throw new Error(`Failed to fetch role: ${roleError.message}`);
            }

            if (!role) {
                throw new Error('Role not found');
            }

            if (role.permissions_locked) {
                throw new Error('Cannot modify permissions for locked role');
            }

            // Get permission names for audit logging
            const { data: permissions, error: permError } = await this.supabase
                .from('permissions')
                .select('id, name')
                .in('id', permissionIds);

            if (permError) {
                console.warn(`[RoleService] Failed to fetch permission names for audit: ${permError.message}`);
            }

            // Use the database function to revoke permissions
            let removedCount = 0;
            for (const permissionId of permissionIds) {
                try {
                    const { data: result, error: revokeError } = await this.supabase
                        .rpc('revoke_permission_from_role', {
                            p_role_id: roleId,
                            p_permission_id: permissionId
                        });

                    if (revokeError) {
                        console.warn(`[RoleService] Failed to revoke permission ${permissionId} from role ${roleId}: ${revokeError.message}`);
                        continue;
                    }

                    if (result) {
                        removedCount++;
                    }
                } catch (revokeError) {
                    console.warn(`[RoleService] Error revoking permission ${permissionId}:`, revokeError);
                }
            }

            // Log the permission removal
            await this.auditService.createAuditLog(
                role.organization_id,
                revokedBy,
                'permissions_removed_from_role',
                'role',
                roleId,
                {
                    roleName: role.name,
                    permissionIds,
                    permissionNames: permissions?.map(p => p.name) || [],
                    removedCount
                },
                'success'
            );

            console.log(`[RoleService] Successfully removed ${removedCount} permissions from role ${roleId}`);
            return removedCount;

        } catch (error) {
            console.error(`[RoleService] Failed to remove permissions from role ${roleId}:`, error);
            throw error;
        }
    }

    // ============================================================================
    // USER ASSIGNMENT METHODS
    // ============================================================================

    /**
     * Assign user to a role
     * @param {string} userId - User ID
     * @param {string} roleId - Role ID
     * @param {string} organizationId - Organization ID
     * @param {string} assignedBy - User ID who assigned the role
     * @param {Date} expiresAt - Optional expiration date
     * @param {string} notes - Optional notes
     * @returns {Promise<Object>} User role assignment
     */
    async assignUserToRole(userId, roleId, organizationId, assignedBy, expiresAt = null, notes = null) {
        try {
            console.log(`[RoleService] Assigning user ${userId} to role ${roleId} in organization ${organizationId}`);

            // Validate role exists and belongs to organization
            const { data: roles, error: roleError } = await this.supabase
                .from('roles')
                .select('*')
                .eq('id', roleId);

            if (roleError) {
                throw new Error(`Failed to fetch role: ${roleError.message}`);
            }

            if (!roles || roles.length === 0) {
                throw new Error('Role not found');
            }

            const role = roles[0];
            // Allow template roles (organization_id is null) or roles that belong to the organization
            if (role.organization_id !== null && role.organization_id !== organizationId) {
                throw new Error('Role does not belong to the specified organization');
            }
            
            // If it's a template role, ensure it's active
            if (role.organization_id === null && !role.is_active) {
                throw new Error('Template role is not active');
            }

            // Get user data for audit logging
            const { data: users, error: userError } = await this.supabase
                .from('users')
                .select('id, email')
                .eq('id', userId);

            if (userError) {
                throw new Error(`Failed to fetch user: ${userError.message}`);
            }

            if (!users || users.length === 0) {
                throw new Error('User not found');
            }

            const user = users[0];

            // Use the database function to assign role
            const { data: userRoleId, error: assignError } = await this.supabase
                .rpc('assign_user_to_role', {
                    p_user_id: userId,
                    p_role_id: roleId,
                    p_organization_id: organizationId,
                    p_assigned_by: assignedBy,
                    p_expires_at: expiresAt
                });

            if (assignError) {
                throw new Error(`Failed to assign user to role: ${assignError.message}`);
            }

            // Get the created user role assignment
            const { data: userRoles, error: fetchError } = await this.supabase
                .from('user_roles')
                .select('*')
                .eq('id', userRoleId);

            let userRole = null;
            if (fetchError) {
                console.warn(`[RoleService] Failed to fetch created user role: ${fetchError.message}`);
            } else if (userRoles && userRoles.length > 0) {
                userRole = userRoles[0];
            }

            // Log the user role assignment
            await this.auditService.createAuditLog(
                organizationId,
                assignedBy,
                'user_assigned_to_role',
                'user_role',
                userRoleId,
                {
                    userId,
                    userEmail: user?.email,
                    roleId,
                    roleName: role.name,
                    expiresAt,
                    notes
                },
                'success'
            );

            console.log(`[RoleService] Successfully assigned user ${userId} to role ${roleId}`);
            return userRole || { id: userRoleId };

        } catch (error) {
            console.error(`[RoleService] Failed to assign user ${userId} to role ${roleId}:`, error);
            
            // Log the failed attempt
            await this.auditService.createAuditLog(
                organizationId,
                assignedBy,
                'user_assigned_to_role',
                'user_role',
                null,
                { userId, roleId },
                'failed',
                error.message
            );
            
            throw error;
        }
    }

    /**
     * Remove user from role
     * @param {string} userId - User ID
     * @param {string} organizationId - Organization ID
     * @param {string} revokedBy - User ID who revoked the role
     * @returns {Promise<boolean>} Success status
     */
    async removeUserFromRole(userId, organizationId, revokedBy) {
        try {
            console.log(`[RoleService] Removing user ${userId} from role in organization ${organizationId}`);

            // Get current user role for audit logging using separate queries (check for any role, active or inactive)
            const { data: currentUserRole, error: fetchError } = await this.supabase
                .from('user_roles')
                .select('*')
                .eq('user_id', userId)
                .eq('organization_id', organizationId)
                .single();

            if (fetchError && fetchError.code !== 'PGRST116') {
                throw new Error(`Failed to fetch current user role: ${fetchError.message}`);
            }

            if (!currentUserRole) {
                // No role exists, just return success
                console.log(`[RoleService] User ${userId} has no role in organization ${organizationId}, nothing to remove`);
                return true;
            }

            // If role is already inactive, just return success
            if (!currentUserRole.is_active) {
                console.log(`[RoleService] User ${userId} role is already inactive in organization ${organizationId}, considering it removed`);
                return true;
            }

            // Get role details separately
            const { data: roleDetails } = await this.supabase
                .from('roles')
                .select('id, name')
                .eq('id', currentUserRole.role_id)
                .single();

            // Get user details separately
            const { data: userDetails } = await this.supabase
                .from('users')
                .select('id, email')
                .eq('id', userId)
                .single();

            // Attach the details to the user role object for audit logging
            currentUserRole.roles = roleDetails;
            currentUserRole.users = userDetails;

            // Use the database function to revoke role
            const { data: success, error: revokeError } = await this.supabase
                .rpc('revoke_role_from_user', {
                    p_user_id: userId,
                    p_organization_id: organizationId,
                    p_revoked_by: revokedBy
                });

            if (revokeError) {
                throw new Error(`Failed to revoke user role: ${revokeError.message}`);
            }

            // Log the user role removal
            await this.auditService.createAuditLog(
                organizationId,
                revokedBy,
                'user_removed_from_role',
                'user_role',
                currentUserRole.id,
                {
                    userId,
                    userEmail: currentUserRole.users?.email,
                    roleId: currentUserRole.role_id,
                    roleName: currentUserRole.roles?.name
                },
                'success'
            );

            console.log(`[RoleService] Successfully removed user ${userId} from role in organization ${organizationId}`);
            return success;

        } catch (error) {
            console.error(`[RoleService] Failed to remove user ${userId} from role:`, error);
            throw error;
        }
    }

    // ============================================================================
    // PERMISSION CHECKING METHODS
    // ============================================================================

    /**
     * Check if a user has a specific permission in an organization
     * @param {string} userId - User ID
     * @param {string} organizationId - Organization ID
     * @param {string} permissionName - Permission name
     * @returns {Promise<boolean>} Whether user has permission
     */
    async userHasPermission(userId, organizationId, permissionName) {
        try {
            // Use the database function for permission checking
            const { data: hasPermission, error } = await this.supabase
                .rpc('user_has_permission', {
                    p_user_id: userId,
                    p_organization_id: organizationId,
                    p_permission_name: permissionName
                });

            if (error) {
                console.error(`[RoleService] Error checking permission ${permissionName} for user ${userId}:`, error);
                return false;
            }

            return hasPermission || false;

        } catch (error) {
            console.error(`[RoleService] Failed to check permission ${permissionName} for user ${userId}:`, error);
            return false;
        }
    }

    /**
     * Get all effective permissions for a user in an organization
     * @param {string} userId - User ID
     * @param {string} organizationId - Organization ID
     * @returns {Promise<Array>} List of permissions
     */
    async getUserPermissions(userId, organizationId) {
        try {
            console.log(`[RoleService] Getting permissions for user ${userId} in organization ${organizationId}`);

            // Use the database function to get user permissions
            const { data: permissions, error } = await this.supabase
                .rpc('get_user_permissions', {
                    p_user_id: userId,
                    p_organization_id: organizationId
                });

            if (error) {
                throw new Error(`Failed to get user permissions: ${error.message}`);
            }

            console.log(`[RoleService] Found ${permissions?.length || 0} permissions for user ${userId}`);
            return permissions || [];

        } catch (error) {
            console.error(`[RoleService] Failed to get permissions for user ${userId}:`, error);
            throw error;
        }
    }

    /**
     * Get user's current role in an organization
     * @param {string} userId - User ID
     * @param {string} organizationId - Organization ID
     * @returns {Promise<Object|null>} User's role or null
     */
    async getUserRole(userId, organizationId) {
        try {
            console.log(`[RoleService] Getting role for user ${userId} in organization ${organizationId}`);

            // Use the database function to get user role
            const { data: roleData, error } = await this.supabase
                .rpc('get_user_role', {
                    p_user_id: userId,
                    p_organization_id: organizationId
                });

            if (error) {
                throw new Error(`Failed to get user role: ${error.message}`);
            }

            const role = roleData && roleData.length > 0 ? roleData[0] : null;
            console.log(`[RoleService] User ${userId} has role: ${role ? role.role_name : 'none'}`);
            return role;

        } catch (error) {
            console.error(`[RoleService] Failed to get role for user ${userId}:`, error);
            throw error;
        }
    }

    // ============================================================================
    // UTILITY METHODS
    // ============================================================================

    /**
     * Clean up expired user roles
     * @returns {Promise<number>} Number of expired roles cleaned up
     */
    async cleanupExpiredRoles() {
        try {
            console.log('[RoleService] Cleaning up expired user roles');

            const { data: expiredCount, error } = await this.supabase
                .rpc('cleanup_expired_user_roles');

            if (error) {
                throw new Error(`Failed to cleanup expired roles: ${error.message}`);
            }

            console.log(`[RoleService] Cleaned up ${expiredCount} expired user roles`);
            return expiredCount;

        } catch (error) {
            console.error('[RoleService] Failed to cleanup expired roles:', error);
            throw error;
        }
    }

    /**
     * Create role from system template
     * @param {string} organizationId - Organization ID
     * @param {string} templateSlug - Template slug
     * @param {string} createdBy - User ID who created the role
     * @param {Object} customizations - Optional customizations
     * @returns {Promise<Object>} Created role
     */
    async createRoleFromTemplate(organizationId, templateSlug, createdBy, customizations = {}) {
        try {
            console.log(`[RoleService] Creating role from template "${templateSlug}" for organization ${organizationId}`);

            // Use the database function to create role from template
            const { data: roleId, error: createError } = await this.supabase
                .rpc('create_role_from_template', {
                    p_organization_id: organizationId,
                    p_template_slug: templateSlug,
                    p_created_by: createdBy,
                    p_custom_name: customizations.name || null,
                    p_custom_description: customizations.description || null
                });

            if (createError) {
                throw new Error(`Failed to create role from template: ${createError.message}`);
            }

            // Get the created role
            const role = await this.getRole(roleId);

            // Log the role creation
            await this.auditService.createAuditLog(
                organizationId,
                createdBy,
                'role_created_from_template',
                'role',
                roleId,
                {
                    templateSlug,
                    roleName: role.name,
                    customizations
                },
                'success'
            );

            console.log(`[RoleService] Successfully created role "${role.name}" from template "${templateSlug}"`);
            return role;

        } catch (error) {
            console.error(`[RoleService] Failed to create role from template "${templateSlug}":`, error);
            
            // Log the failed attempt
            await this.auditService.createAuditLog(
                organizationId,
                createdBy,
                'role_created_from_template',
                'role',
                null,
                { templateSlug, customizations },
                'failed',
                error.message
            );
            
            throw error;
        }
    }

    /**
     * Get available system role templates
     * @returns {Promise<Array>} List of system role templates
     */
    async getSystemRoleTemplates() {
        try {
            console.log('[RoleService] Getting system role templates');

            const { data: templates, error } = await this.supabase
                .from('roles')
                .select(`
                    id,
                    name,
                    slug,
                    description,
                    role_permissions(
                        permissions(id, name, display_name, category, action, description)
                    )
                `)
                .is('organization_id', null)
                .eq('is_system_template', true)
                .eq('is_active', true)
                .order('name');

            if (error) {
                throw new Error(`Failed to fetch system role templates: ${error.message}`);
            }

            // Process the data to include permission details
            const processedTemplates = templates.map(template => ({
                ...template,
                permissions: template.role_permissions?.map(rp => rp.permissions) || [],
                permission_count: template.role_permissions?.length || 0
            }));

            console.log(`[RoleService] Found ${processedTemplates.length} system role templates`);
            return processedTemplates;

        } catch (error) {
            console.error('[RoleService] Failed to get system role templates:', error);
            throw error;
        }
    }

    // ============================================================================
    // ROLE TEMPLATE MANAGEMENT (Merged from RoleTemplateService)
    // ============================================================================

    /**
     * Get all available role templates
     * @returns {Promise<Array>} List of role templates
     */
    async getRoleTemplates() {
        try {
            console.log('[RoleService] Getting role templates');

            const { data: templates, error } = await this.supabase
                .from('roles')
                .select(`
                    id,
                    name,
                    slug,
                    description,
                    is_system_template,
                    permissions_locked,
                    created_at
                `)
                .eq('is_system_template', true)
                .eq('is_active', true)
                .order('name');

            if (error) {
                throw new Error(`Failed to fetch role templates: ${error.message}`);
            }

            // Get permission counts for each template
            const processedTemplates = await Promise.all(templates.map(async (template) => {
                const { data: permissions } = await this.supabase
                    .from('role_permissions')
                    .select('permission_id')
                    .eq('role_id', template.id);

                return {
                    ...template,
                    permission_count: permissions?.length || 0
                };
            }));

            console.log(`[RoleService] Found ${processedTemplates.length} role templates`);
            return processedTemplates;

        } catch (error) {
            console.error('[RoleService] Failed to get role templates:', error);
            throw error;
        }
    }

    /**
     * Get a specific role template with its permissions
     * @param {string} templateId - Template ID
     * @returns {Promise<Object>} Template with permissions
     */
    async getRoleTemplate(templateId) {
        try {
            console.log(`[RoleService] Getting role template ${templateId}`);

            // Get template basic info
            const { data: template, error: templateError } = await this.supabase
                .from('roles')
                .select('*')
                .eq('id', templateId)
                .eq('is_system_template', true)
                .eq('is_active', true)
                .single();

            if (templateError) {
                throw new Error(`Failed to fetch template: ${templateError.message}`);
            }

            if (!template) {
                throw new Error('Template not found');
            }

            // Get template permissions
            const { data: rolePermissions, error: permError } = await this.supabase
                .from('role_permissions')
                .select(`
                    permission_id,
                    permissions(id, name, display_name, description, category, action, scope)
                `)
                .eq('role_id', templateId);

            if (permError) {
                throw new Error(`Failed to fetch template permissions: ${permError.message}`);
            }

            const processedTemplate = {
                ...template,
                permissions: rolePermissions?.map(rp => rp.permissions) || []
            };

            console.log(`[RoleService] Found template ${templateId} with ${processedTemplate.permissions.length} permissions`);
            return processedTemplate;

        } catch (error) {
            console.error(`[RoleService] Failed to get template ${templateId}:`, error);
            throw error;
        }
    }

    /**
     * Clone a role template for an organization
     * @param {string} templateId - Template ID to clone
     * @param {string} organizationId - Target organization ID
     * @param {string} customName - Custom name for the cloned role (optional)
     * @param {string} customDescription - Custom description (optional)
     * @param {string} createdBy - User ID who created the role
     * @param {Array} customPermissions - Custom permission set (optional)
     * @returns {Promise<Object>} Created role
     */
    async cloneRoleTemplate(templateId, organizationId, customName, customDescription, createdBy, customPermissions = null) {
        try {
            console.log(`[RoleService] Cloning template ${templateId} for organization ${organizationId}`);

            // Get the template
            const template = await this.getRoleTemplate(templateId);

            // Generate unique name and slug
            const roleName = customName || `${template.name} (Custom)`;
            const baseSlug = customName ? customName.toLowerCase().replace(/[^a-z0-9]/g, '_') : `${template.slug}_custom`;
            
            // Ensure unique slug within organization
            let roleSlug = baseSlug;
            let counter = 1;
            while (await this.isSlugTaken(organizationId, roleSlug)) {
                roleSlug = `${baseSlug}_${counter}`;
                counter++;
            }

            // Create the role
            const { data: newRole, error: createError } = await this.supabase
                .from('roles')
                .insert({
                    organization_id: organizationId,
                    name: roleName,
                    slug: roleSlug,
                    display_name: roleName,
                    description: customDescription || template.description,
                    is_system_template: false,
                    permissions_locked: false,
                    created_by: createdBy,
                    cloned_from_template: templateId
                })
                .select()
                .single();

            if (createError) {
                throw new Error(`Failed to create cloned role: ${createError.message}`);
            }

            // Assign permissions (use custom permissions if provided, otherwise use template permissions)
            const permissionsToAssign = customPermissions || template.permissions.map(p => p.id);
            
            if (permissionsToAssign.length > 0) {
                const rolePermissions = permissionsToAssign.map(permissionId => ({
                    role_id: newRole.id,
                    permission_id: permissionId,
                    granted_by: createdBy,
                    granted_at: new Date().toISOString()
                }));

                const { error: permError } = await this.supabase
                    .from('role_permissions')
                    .insert(rolePermissions);

                if (permError) {
                    // Rollback role creation
                    await this.supabase.from('roles').delete().eq('id', newRole.id);
                    throw new Error(`Failed to assign permissions to cloned role: ${permError.message}`);
                }
            }

            // Log the role cloning
            await this.auditService.createAuditLog(
                organizationId,
                createdBy,
                'role_cloned',
                'role',
                newRole.id,
                {
                    templateId,
                    templateName: template.name,
                    newRoleName: roleName,
                    newRoleSlug: roleSlug,
                    permissionCount: permissionsToAssign.length
                },
                'success'
            );

            console.log(`[RoleService] Successfully cloned template ${templateId} to role ${newRole.id}`);
            return newRole;

        } catch (error) {
            console.error(`[RoleService] Failed to clone template ${templateId}:`, error);
            
            // Log the failed attempt
            await this.auditService.createAuditLog(
                organizationId,
                createdBy,
                'role_cloned',
                'role',
                null,
                { templateId, customName },
                'failed',
                error.message
            );
            
            throw error;
        }
    }

    /**
     * Create a custom role from scratch for an organization
     * @param {Object} roleData - Role data
     * @param {string} createdBy - User ID who created the role
     * @param {Array} permissionIds - Permission IDs to assign
     * @returns {Promise<Object>} Created role
     */
    async createCustomRole(roleData, createdBy, permissionIds = []) {
        try {
            console.log(`[RoleService] Creating custom role "${roleData.name}" for organization ${roleData.organization_id}`);

            // Validate required fields
            if (!roleData.name || !roleData.organization_id) {
                throw new Error('Role name and organization ID are required');
            }

            // Generate slug if not provided
            if (!roleData.slug) {
                roleData.slug = roleData.name.toLowerCase().replace(/[^a-z0-9]/g, '_');
            }

            // Ensure unique slug within organization
            let roleSlug = roleData.slug;
            let counter = 1;
            while (await this.isSlugTaken(roleData.organization_id, roleSlug)) {
                roleSlug = `${roleData.slug}_${counter}`;
                counter++;
            }

            // Create the role
            const { data: newRole, error: createError } = await this.supabase
                .from('roles')
                .insert({
                    organization_id: roleData.organization_id,
                    name: roleData.name,
                    slug: roleSlug,
                    display_name: roleData.display_name || roleData.name,
                    description: roleData.description,
                    is_system_template: false,
                    permissions_locked: false,
                    is_default: roleData.is_default || false,
                    created_by: createdBy
                })
                .select()
                .single();

            if (createError) {
                throw new Error(`Failed to create custom role: ${createError.message}`);
            }

            // Assign permissions if provided
            if (permissionIds.length > 0) {
                const rolePermissions = permissionIds.map(permissionId => ({
                    role_id: newRole.id,
                    permission_id: permissionId,
                    granted_by: createdBy,
                    granted_at: new Date().toISOString()
                }));

                const { error: permError } = await this.supabase
                    .from('role_permissions')
                    .insert(rolePermissions);

                if (permError) {
                    // Rollback role creation
                    await this.supabase.from('roles').delete().eq('id', newRole.id);
                    throw new Error(`Failed to assign permissions to custom role: ${permError.message}`);
                }
            }

            // Log the role creation
            await this.auditService.createAuditLog(
                roleData.organization_id,
                createdBy,
                'custom_role_created',
                'role',
                newRole.id,
                {
                    roleName: roleData.name,
                    roleSlug: roleSlug,
                    permissionCount: permissionIds.length
                },
                'success'
            );

            console.log(`[RoleService] Successfully created custom role ${newRole.id}`);
            return newRole;

        } catch (error) {
            console.error(`[RoleService] Failed to create custom role:`, error);
            
            // Log the failed attempt
            await this.auditService.createAuditLog(
                roleData.organization_id,
                createdBy,
                'custom_role_created',
                'role',
                null,
                { roleName: roleData.name },
                'failed',
                error.message
            );
            
            throw error;
        }
    }

    /**
     * Bulk assign permissions to a role
     * @param {string} roleId - Role ID
     * @param {Array} permissionIds - Permission IDs to assign
     * @param {string} grantedBy - User ID who granted the permissions
     * @returns {Promise<boolean>} Success status
     */
    async bulkAssignPermissions(roleId, permissionIds, grantedBy) {
        try {
            console.log(`[RoleService] Bulk assigning ${permissionIds.length} permissions to role ${roleId}`);

            // Get role info for validation
            const { data: role, error: roleError } = await this.supabase
                .from('roles')
                .select('id, organization_id, name, permissions_locked')
                .eq('id', roleId)
                .single();

            if (roleError) {
                throw new Error(`Failed to fetch role: ${roleError.message}`);
            }

            if (!role) {
                throw new Error('Role not found');
            }

            if (role.permissions_locked) {
                throw new Error('Cannot modify permissions for locked role');
            }

            // Remove existing permissions
            const { error: deleteError } = await this.supabase
                .from('role_permissions')
                .delete()
                .eq('role_id', roleId);

            if (deleteError) {
                throw new Error(`Failed to remove existing permissions: ${deleteError.message}`);
            }

            // Add new permissions
            if (permissionIds.length > 0) {
                const rolePermissions = permissionIds.map(permissionId => ({
                    role_id: roleId,
                    permission_id: permissionId,
                    granted_by: grantedBy,
                    granted_at: new Date().toISOString()
                }));

                const { error: insertError } = await this.supabase
                    .from('role_permissions')
                    .insert(rolePermissions);

                if (insertError) {
                    throw new Error(`Failed to assign new permissions: ${insertError.message}`);
                }
            }

            // Log the bulk permission assignment
            await this.auditService.createAuditLog(
                role.organization_id,
                grantedBy,
                'role_permissions_bulk_updated',
                'role',
                roleId,
                {
                    roleName: role.name,
                    permissionCount: permissionIds.length,
                    permissionIds
                },
                'success'
            );

            console.log(`[RoleService] Successfully bulk assigned permissions to role ${roleId}`);
            return true;

        } catch (error) {
            console.error(`[RoleService] Failed to bulk assign permissions to role ${roleId}:`, error);
            throw error;
        }
    }

    /**
     * Check if a role slug is already taken in an organization
     * @param {string} organizationId - Organization ID
     * @param {string} slug - Role slug to check
     * @returns {Promise<boolean>} True if slug is taken
     */
    async isSlugTaken(organizationId, slug) {
        try {
            const { data, error } = await this.supabase
                .from('roles')
                .select('id')
                .eq('organization_id', organizationId)
                .eq('slug', slug)
                .eq('is_active', true)
                .maybeSingle();

            if (error) {
                throw new Error(`Failed to check slug availability: ${error.message}`);
            }

            return !!data;

        } catch (error) {
            console.error(`[RoleService] Failed to check slug availability:`, error);
            throw error;
        }
    }

    /**
     * Get organization roles with template information
     * @param {string} organizationId - Organization ID
     * @returns {Promise<Array>} List of roles with template info
     */
    async getOrganizationRolesWithTemplates(organizationId) {
        try {
            console.log(`[RoleService] Getting organization roles with template info for ${organizationId}`);

            const { data: roles, error } = await this.supabase
                .from('roles')
                .select(`
                    *,
                    template:cloned_from_template(name, slug, display_name)
                `)
                .eq('organization_id', organizationId)
                .eq('is_active', true)
                .order('name');

            if (error) {
                throw new Error(`Failed to fetch organization roles: ${error.message}`);
            }

            // Get permission counts and user counts for each role
            const processedRoles = await Promise.all(roles.map(async (role) => {
                // Get permission count
                const { data: permissions } = await this.supabase
                    .from('role_permissions')
                    .select('permission_id')
                    .eq('role_id', role.id);

                // Get active user count
                const { data: userRoles } = await this.supabase
                    .from('user_roles')
                    .select('user_id')
                    .eq('role_id', role.id)
                    .eq('is_active', true);

                return {
                    ...role,
                    permission_count: permissions?.length || 0,
                    active_user_count: userRoles?.length || 0,
                    is_cloned_from_template: !!role.cloned_from_template
                };
            }));

            console.log(`[RoleService] Found ${processedRoles.length} roles for organization ${organizationId}`);
            return processedRoles;

        } catch (error) {
            console.error(`[RoleService] Failed to get organization roles:`, error);
            throw error;
        }
    }

    /**
     * Validate role permissions for organization context
     * @param {string} roleId - Role ID
     * @param {string} organizationId - Organization ID
     * @returns {Promise<Object>} Validation result
     */
    async validateRolePermissions(roleId, organizationId) {
        try {
            console.log(`[RoleService] Validating permissions for role ${roleId} in organization ${organizationId}`);

            const role = await this.getRole(roleId);
            
            if (!role) {
                throw new Error('Role not found');
            }

            if (role.organization_id !== organizationId) {
                throw new Error('Role does not belong to the specified organization');
            }

            // Check for any system permissions assigned to organization role
            const systemPermissions = role.permissions.filter(p => p.scope === 'system');
            const organizationPermissions = role.permissions.filter(p => p.scope === 'organization');

            const validation = {
                isValid: systemPermissions.length === 0,
                totalPermissions: role.permissions.length,
                systemPermissions: systemPermissions.length,
                organizationPermissions: organizationPermissions.length,
                issues: []
            };

            if (systemPermissions.length > 0) {
                validation.issues.push({
                    type: 'invalid_system_permissions',
                    message: `Organization role cannot have system permissions`,
                    permissions: systemPermissions.map(p => p.name)
                });
            }

            console.log(`[RoleService] Role validation completed: ${validation.isValid ? 'VALID' : 'INVALID'}`);
            return validation;

        } catch (error) {
            console.error(`[RoleService] Failed to validate role permissions:`, error);
            throw error;
        }
    }
}

export default RoleService;