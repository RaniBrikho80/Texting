import { createClient } from '@supabase/supabase-js';

/**
 * UserRolesService - Manages multiple system roles per user
 * Supports the new multi-role system while maintaining backward compatibility
 */
class UserRolesService {
    constructor() {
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

        // Define valid system roles
        this.validRoles = [
            'user',
            'beta_tester',
            'developer',
            'prompt_engineer',      // Can engineer prompts for AI agents
            'support_agent',         // Can access staff support interface
            'client_portal_admin',   // Can access client success portal
            'admin',
            'master_admin'
        ];

        // Define role permissions/descriptions
        this.roleDescriptions = {
            'user': 'Standard user with basic access',
            'beta_tester': 'Access to beta features',
            'developer': 'Developer tools access',
            'prompt_engineer': 'Can engineer and approve AI agent prompts',
            'support_agent': 'Can handle support tickets and view staff support interface',
            'client_portal_admin': 'Can access and manage client success portal',
            'admin': 'Organization management and customer success access',
            'master_admin': 'Full system access including master admin panel'
        };
    }

    /**
     * Get all roles assigned to a user (from both new table and legacy column)
     * @param {string} userId - User ID
     * @returns {Promise<Array>} Array of role objects with metadata
     */
    async getUserRoles(userId) {
        try {
            console.log('[UserRolesService] Getting roles for user', { userId });

            // Get roles from new user_system_roles table
            const { data: newRoles, error: newRolesError } = await this.supabase
                .from('user_system_roles')
                .select('*')
                .eq('user_id', userId)
                .order('created_at', { ascending: true });

            if (newRolesError) {
                console.error('[UserRolesService] Error fetching roles from user_system_roles', { error: newRolesError });
            }

            // Get legacy system_role from users table
            const { data: user, error: userError } = await this.supabase
                .from('users')
                .select('system_role')
                .eq('id', userId)
                .single();

            if (userError && userError.code !== 'PGRST116') {
                console.error('[UserRolesService] Error fetching user legacy role', { error: userError });
            }

            // Combine roles (deduplicate)
            const rolesMap = new Map();

            // Add new roles
            if (newRoles && newRoles.length > 0) {
                newRoles.forEach(role => {
                    rolesMap.set(role.role_name, {
                        role_name: role.role_name,
                        source: 'user_system_roles',
                        assigned_at: role.assigned_at,
                        assigned_by: role.assigned_by,
                        notes: role.notes,
                        description: this.roleDescriptions[role.role_name] || 'Unknown role'
                    });
                });
            }

            // Add legacy role if it exists and isn't already in the map
            if (user && user.system_role && !rolesMap.has(user.system_role)) {
                rolesMap.set(user.system_role, {
                    role_name: user.system_role,
                    source: 'legacy_system_role',
                    assigned_at: null,
                    assigned_by: null,
                    notes: 'Legacy role from users.system_role column',
                    description: this.roleDescriptions[user.system_role] || 'Unknown role'
                });
            }

            const roles = Array.from(rolesMap.values());

            console.log('[UserRolesService] Retrieved user roles', { 
                userId, 
                roleCount: roles.length,
                roles: roles.map(r => r.role_name)
            });

            return roles;

        } catch (error) {
            console.error('[UserRolesService] Error in getUserRoles', { userId, error: error.message });
            throw error;
        }
    }

    /**
     * Check if a user has a specific role (checks both new table and legacy column)
     * @param {string} userId - User ID
     * @param {string} roleName - Role name to check
     * @returns {Promise<boolean>} True if user has the role
     */
    async hasRole(userId, roleName) {
        try {
            // Check new user_system_roles table
            const { data: roleData, error: roleError } = await this.supabase
                .from('user_system_roles')
                .select('id')
                .eq('user_id', userId)
                .eq('role_name', roleName)
                .maybeSingle();

            if (roleError && roleError.code !== 'PGRST116') {
                console.error('[UserRolesService] Error checking role in user_system_roles', { error: roleError });
            }

            if (roleData) {
                return true;
            }

            // Fallback: check legacy system_role column
            const { data: user, error: userError } = await this.supabase
                .from('users')
                .select('system_role')
                .eq('id', userId)
                .single();

            if (userError && userError.code !== 'PGRST116') {
                console.error('[UserRolesService] Error checking legacy role', { error: userError });
                return false;
            }

            return user && user.system_role === roleName;

        } catch (error) {
            console.error('[UserRolesService] Error in hasRole', { userId, roleName, error: error.message });
            return false;
        }
    }

    /**
     * Check if a user has any of the specified roles
     * @param {string} userId - User ID
     * @param {Array<string>} roleNames - Array of role names to check
     * @returns {Promise<boolean>} True if user has any of the roles
     */
    async hasAnyRole(userId, roleNames) {
        try {
            for (const roleName of roleNames) {
                if (await this.hasRole(userId, roleName)) {
                    return true;
                }
            }
            return false;
        } catch (error) {
            console.error('[UserRolesService] Error in hasAnyRole', { userId, roleNames, error: error.message });
            return false;
        }
    }

    /**
     * Assign a role to a user
     * @param {string} userId - User ID to assign role to
     * @param {string} roleName - Role name to assign
     * @param {string} assignedBy - User ID of admin assigning the role
     * @param {string} notes - Optional notes about the assignment
     * @returns {Promise<Object>} Result of the assignment
     */
    async assignRole(userId, roleName, assignedBy, notes = null) {
        try {
            // Validate role name
            if (!this.validRoles.includes(roleName)) {
                throw new Error(`Invalid role name: ${roleName}. Valid roles: ${this.validRoles.join(', ')}`);
            }

            // Check if user exists
            const { data: user, error: userError } = await this.supabase
                .from('users')
                .select('id, email, full_name')
                .eq('id', userId)
                .single();

            if (userError || !user) {
                throw new Error(`User not found: ${userId}`);
            }

            // Check if role already exists
            const hasRoleAlready = await this.hasRole(userId, roleName);
            if (hasRoleAlready) {
                console.log('[UserRolesService] Role already assigned to user', { userId, roleName });
                return {
                    success: true,
                    message: 'Role already assigned',
                    alreadyExists: true
                };
            }

            // Insert role assignment
            const { data: roleAssignment, error: insertError } = await this.supabase
                .from('user_system_roles')
                .insert({
                    user_id: userId,
                    role_name: roleName,
                    assigned_by: assignedBy,
                    notes: notes
                })
                .select()
                .single();

            if (insertError) {
                throw new Error(`Failed to assign role: ${insertError.message}`);
            }

            console.log('[UserRolesService] Role assigned successfully', {
                userId,
                userEmail: user.email,
                roleName,
                assignedBy
            });

            return {
                success: true,
                message: 'Role assigned successfully',
                data: roleAssignment
            };

        } catch (error) {
            console.error('[UserRolesService] Error in assignRole', { 
                userId, 
                roleName, 
                error: error.message 
            });
            throw error;
        }
    }

    /**
     * Remove a role from a user
     * @param {string} userId - User ID to remove role from
     * @param {string} roleName - Role name to remove
     * @param {string} removedBy - User ID of admin removing the role
     * @returns {Promise<Object>} Result of the removal
     */
    async removeRole(userId, roleName, removedBy) {
        try {
            // Validate role name
            if (!this.validRoles.includes(roleName)) {
                throw new Error(`Invalid role name: ${roleName}`);
            }

            // Delete from user_system_roles table
            const { error: deleteError } = await this.supabase
                .from('user_system_roles')
                .delete()
                .eq('user_id', userId)
                .eq('role_name', roleName);

            if (deleteError) {
                throw new Error(`Failed to remove role: ${deleteError.message}`);
            }

            console.log('[UserRolesService] Role removed successfully', {
                userId,
                roleName,
                removedBy
            });

            return {
                success: true,
                message: 'Role removed successfully'
            };

        } catch (error) {
            console.error('[UserRolesService] Error in removeRole', { 
                userId, 
                roleName, 
                error: error.message 
            });
            throw error;
        }
    }

    /**
     * Set all roles for a user (replaces existing roles)
     * @param {string} userId - User ID
     * @param {Array<string>} roleNames - Array of role names to set
     * @param {string} assignedBy - User ID of admin setting the roles
     * @param {string} notes - Optional notes
     * @returns {Promise<Object>} Result of the operation
     */
    async setUserRoles(userId, roleNames, assignedBy, notes = null) {
        try {
            // Validate all role names
            for (const roleName of roleNames) {
                if (!this.validRoles.includes(roleName)) {
                    throw new Error(`Invalid role name: ${roleName}`);
                }
            }

            // Get current roles
            const currentRoles = await this.getUserRoles(userId);
            const currentRoleNames = currentRoles
                .filter(r => r.source === 'user_system_roles')
                .map(r => r.role_name);

            // Determine roles to add and remove
            const rolesToAdd = roleNames.filter(r => !currentRoleNames.includes(r));
            const rolesToRemove = currentRoleNames.filter(r => !roleNames.includes(r));

            // Remove roles
            for (const roleName of rolesToRemove) {
                await this.removeRole(userId, roleName, assignedBy);
            }

            // Add roles
            for (const roleName of rolesToAdd) {
                await this.assignRole(userId, roleName, assignedBy, notes);
            }

            console.log('[UserRolesService] User roles updated', {
                userId,
                added: rolesToAdd,
                removed: rolesToRemove,
                final: roleNames
            });

            return {
                success: true,
                message: 'User roles updated successfully',
                added: rolesToAdd,
                removed: rolesToRemove,
                roles: roleNames
            };

        } catch (error) {
            console.error('[UserRolesService] Error in setUserRoles', {
                userId,
                roleNames,
                error: error.message
            });
            throw error;
        }
    }

    /**
     * Get all valid role definitions
     * @returns {Array<Object>} Array of role definitions
     */
    getValidRoles() {
        return this.validRoles.map(role => ({
            name: role,
            description: this.roleDescriptions[role] || 'Unknown role'
        }));
    }

    /**
     * Get users by role
     * @param {string} roleName - Role name
     * @returns {Promise<Array>} Array of users with that role
     */
    async getUsersByRole(roleName) {
        try {
            if (!this.validRoles.includes(roleName)) {
                throw new Error(`Invalid role name: ${roleName}`);
            }

            // Get users from new table
            const { data: roleAssignments, error: rolesError } = await this.supabase
                .from('user_system_roles')
                .select('user_id, users(id, email, full_name, status)')
                .eq('role_name', roleName);

            if (rolesError) {
                throw new Error(`Failed to fetch users by role: ${rolesError.message}`);
            }

            // Get users with legacy role
            const { data: legacyUsers, error: legacyError } = await this.supabase
                .from('users')
                .select('id, email, full_name, status')
                .eq('system_role', roleName);

            if (legacyError) {
                throw new Error(`Failed to fetch legacy users: ${legacyError.message}`);
            }

            // Combine and deduplicate
            const usersMap = new Map();

            roleAssignments?.forEach(assignment => {
                if (assignment.users) {
                    usersMap.set(assignment.users.id, assignment.users);
                }
            });

            legacyUsers?.forEach(user => {
                if (!usersMap.has(user.id)) {
                    usersMap.set(user.id, user);
                }
            });

            return Array.from(usersMap.values());

        } catch (error) {
            console.error('[UserRolesService] Error in getUsersByRole', {
                roleName,
                error: error.message
            });
            throw error;
        }
    }

    /**
     * Get all users with basic information
     * @returns {Promise<Array>} Array of users with id, email, full_name, status, system_role
     */
    async getAllUsers() {
        try {
            const { data: users, error } = await this.supabase
                .from('users')
                .select('id, email, full_name, status, system_role, created_at')
                .order('created_at', { ascending: false });

            if (error) {
                throw new Error(`Failed to fetch users: ${error.message}`);
            }

            console.log('[UserRolesService] Fetched all users:', { count: users?.length || 0 });
            return users || [];

        } catch (error) {
            console.error('[UserRolesService] Error in getAllUsers', {
                error: error.message
            });
            throw error;
        }
    }
}

export default UserRolesService;
