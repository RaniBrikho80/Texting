import { createClient } from '@supabase/supabase-js';
import RoleService from './RoleService.js';
import RBACService from './RBACService.js';
import { logInfo, logError, logWarn, logDebug } from '../../../shared/logger.js';

/**
 * Organization Admin Service - Manages organization administrators
 * Handles assignment and management of organization admin roles through user_roles table
 */
class OrganizationAdminService {
    constructor() {
        // Initialize Supabase client with service role for admin operations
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
        
        this.roleService = new RoleService();
        this.auditService = new RBACService();
    }

    /**
     * Add a user as an organization administrator
     * @param {string} userId - User ID to make admin
     * @param {string} organizationId - Organization ID
     * @param {string} adminLevel - Admin level: 'full', 'billing', 'users', 'limited'
     * @param {string} assignedBy - User ID who is assigning the admin role
     * @param {Object} customPermissions - Custom permissions for limited admin level
     * @returns {Promise<Object>} Assignment result
     */
    async addOrganizationAdmin(userId, organizationId, adminLevel = 'full', assignedBy, customPermissions = {}) {
        try {
            logInfo(`[OrganizationAdminService] Adding admin ${userId} to organization ${organizationId} with level ${adminLevel}`);

            // Validate admin level
            if (!['full', 'billing', 'users', 'limited'].includes(adminLevel)) {
                throw new Error('Invalid admin level. Must be one of: full, billing, users, limited');
            }

            // Verify user exists
            const { data: user, error: userError } = await this.supabase
                .from('users')
                .select('id, email, full_name, status')
                .eq('id', userId)
                .single();

            if (userError || !user) {
                throw new Error(`User not found: ${userId}`);
            }

            if (user.status !== 'active') {
                throw new Error(`Cannot assign admin role to inactive user: ${user.email}`);
            }

            // Verify organization exists
            const { data: organization, error: orgError } = await this.supabase
                .from('organizations')
                .select('id, name, status')
                .eq('id', organizationId)
                .single();

            if (orgError || !organization) {
                throw new Error(`Organization not found: ${organizationId}`);
            }

            if (organization.status !== 'active') {
                throw new Error(`Cannot assign admin to inactive organization: ${organization.name}`);
            }

            // Check if user is already an admin
            const existingAdmin = await this.isOrganizationAdmin(userId, organizationId);
            if (existingAdmin.isAdmin) {
                throw new Error(`User ${user.email} is already an administrator of organization ${organization.name}`);
            }

            // Map admin level to role slug
            const roleSlug = this.getAdminRoleSlug(adminLevel);

            // Get the appropriate admin role
            const { data: adminRole, error: roleError } = await this.supabase
                .from('roles')
                .select('id, name, slug')
                .eq('organization_id', organizationId)
                .eq('slug', roleSlug)
                .single();

            if (roleError || !adminRole) {
                throw new Error(`Admin role not found for organization: ${roleSlug}`);
            }

            // Assign the admin role using RoleService
            const assignment = await this.roleService.assignUserToRole(
                userId,
                adminRole.id,
                organizationId,
                assignedBy
            );

            if (!assignment || assignment.error) {
                throw new Error(`Failed to assign admin role: ${assignment?.error || 'Unknown error'}`);
            }

            // If limited admin, store custom permissions
            if (adminLevel === 'limited' && Object.keys(customPermissions).length > 0) {
                await this.supabase
                    .from('user_roles')
                    .update({
                        metadata: {
                            custom_permissions: customPermissions,
                            admin_level: adminLevel
                        }
                    })
                    .eq('user_id', userId)
                    .eq('role_id', adminRole.id)
                    .eq('organization_id', organizationId);
            }

            // Log audit event
            await this.auditService.createAuditLog(
                organizationId,
                assignedBy,
                'admin_assigned',
                'user',
                userId,
                {
                    target_user_email: user.email,
                    admin_level: adminLevel,
                    role_name: adminRole.name,
                    custom_permissions: adminLevel === 'limited' ? customPermissions : null
                },
                'success'
            );

            const result = {
                user_id: userId,
                organization_id: organizationId,
                admin_level: adminLevel,
                role_assigned: adminRole.name,
                assignment_id: assignment.id,
                assigned_at: new Date().toISOString(),
                assigned_by: assignedBy
            };

            logInfo(`[OrganizationAdminService] Successfully added admin ${user.email} to organization ${organization.name}`);
            return result;

        } catch (error) {
            logError('[OrganizationAdminService] Error adding organization admin:', error);
            throw error;
        }
    }

    /**
     * Remove a user from organization admin role
     * @param {string} userId - User ID to remove as admin
     * @param {string} organizationId - Organization ID
     * @param {string} removedBy - User ID who is removing the admin role
     * @returns {Promise<Object>} Removal result
     */
    async removeOrganizationAdmin(userId, organizationId, removedBy) {
        try {
            logInfo(`[OrganizationAdminService] Removing admin ${userId} from organization ${organizationId}`);

            // Verify user is an admin
            const adminCheck = await this.isOrganizationAdmin(userId, organizationId);
            if (!adminCheck.isAdmin) {
                throw new Error('User is not an administrator of this organization');
            }

            // Get user info for audit log
            const { data: user, error: userError } = await this.supabase
                .from('users')
                .select('id, email, full_name')
                .eq('id', userId)
                .single();

            if (userError || !user) {
                throw new Error(`User not found: ${userId}`);
            }

            // Remove admin roles
            const removePromises = adminCheck.roles.map(role => 
                this.roleService.removeUserFromRole(userId, role.role_id, removedBy)
            );

            await Promise.all(removePromises);

            // Log audit event
            await this.auditService.createAuditLog(
                organizationId,
                removedBy,
                'admin_removed',
                'user',
                userId,
                {
                    target_user_email: user.email,
                    removed_roles: adminCheck.roles.map(r => r.role_name)
                },
                'success'
            );

            const result = {
                user_id: userId,
                organization_id: organizationId,
                removed_roles: adminCheck.roles.length,
                removed_at: new Date().toISOString(),
                removed_by: removedBy
            };

            logInfo(`[OrganizationAdminService] Successfully removed admin ${user.email} from organization`);
            return result;

        } catch (error) {
            logError('[OrganizationAdminService] Error removing organization admin:', error);
            throw error;
        }
    }

    /**
     * Check if a user is an organization administrator
     * @param {string} userId - User ID to check
     * @param {string} organizationId - Organization ID
     * @returns {Promise<Object>} Admin status and details
     */
    async isOrganizationAdmin(userId, organizationId) {
        try {
            const { data: adminRoles, error } = await this.supabase
                .from('user_roles')
                .select(`
                    id,
                    role_id,
                    is_active,
                    assigned_at,
                    metadata,
                    roles!inner (
                        id,
                        name,
                        slug,
                        description
                    )
                `)
                .eq('user_id', userId)
                .eq('organization_id', organizationId)
                .eq('is_active', true)
                .in('roles.slug', ['organization_admin', 'billing_admin', 'user_manager']);

            if (error) {
                throw new Error(`Failed to check admin status: ${error.message}`);
            }

            const isAdmin = adminRoles && adminRoles.length > 0;
            const roles = adminRoles ? adminRoles.map(ar => ({
                role_id: ar.role_id,
                role_name: ar.roles.name,
                role_slug: ar.roles.slug,
                assigned_at: ar.assigned_at,
                admin_level: this.getAdminLevelFromSlug(ar.roles.slug),
                custom_permissions: ar.metadata?.custom_permissions || null
            })) : [];

            return {
                isAdmin,
                roles,
                permissions: isAdmin ? await this.getAdminPermissions(userId, organizationId) : []
            };

        } catch (error) {
            logError('[OrganizationAdminService] Error checking admin status:', error);
            throw error;
        }
    }

    /**
     * List all administrators for an organization
     * @param {string} organizationId - Organization ID
     * @returns {Promise<Array>} Array of organization administrators
     */
    async getOrganizationAdmins(organizationId) {
        try {
            const { data: admins, error } = await this.supabase
                .from('user_roles')
                .select(`
                    id,
                    user_id,
                    role_id,
                    assigned_at,
                    assigned_by,
                    metadata,
                    is_active,
                    users!inner (
                        id,
                        email,
                        full_name,
                        status,
                        system_role
                    ),
                    roles!inner (
                        id,
                        name,
                        slug,
                        description
                    )
                `)
                .eq('organization_id', organizationId)
                .eq('is_active', true)
                .in('roles.slug', ['organization_admin', 'billing_admin', 'user_manager'])
                .order('assigned_at', { ascending: false });

            if (error) {
                throw new Error(`Failed to fetch organization admins: ${error.message}`);
            }

            const adminList = admins ? admins.map(admin => ({
                user_id: admin.user_id,
                email: admin.users.email,
                full_name: admin.users.full_name,
                system_role: admin.users.system_role,
                admin_level: this.getAdminLevelFromSlug(admin.roles.slug),
                role_name: admin.roles.name,
                role_slug: admin.roles.slug,
                assigned_at: admin.assigned_at,
                assigned_by: admin.assigned_by,
                custom_permissions: admin.metadata?.custom_permissions || null,
                is_active: admin.users.status === 'active'
            })) : [];

            return adminList;

        } catch (error) {
            logError('[OrganizationAdminService] Error fetching organization admins:', error);
            throw error;
        }
    }

    /**
     * Get admin permissions for a user in an organization
     * @param {string} userId - User ID
     * @param {string} organizationId - Organization ID
     * @returns {Promise<Array>} Array of permissions
     */
    async getAdminPermissions(userId, organizationId) {
        try {
            const { data: permissions, error } = await this.supabase
                .from('user_roles')
                .select(`
                    roles!inner (
                        role_permissions!inner (
                            permissions!inner (
                                id,
                                name,
                                display_name,
                                description,
                                category,
                                action
                            )
                        )
                    )
                `)
                .eq('user_id', userId)
                .eq('organization_id', organizationId)
                .eq('is_active', true);

            if (error) {
                throw new Error(`Failed to fetch admin permissions: ${error.message}`);
            }

            const permissionSet = new Set();
            const permissionList = [];

            permissions?.forEach(userRole => {
                userRole.roles.role_permissions.forEach(rp => {
                    const perm = rp.permissions;
                    if (!permissionSet.has(perm.id)) {
                        permissionSet.add(perm.id);
                        permissionList.push({
                            id: perm.id,
                            name: perm.name,
                            display_name: perm.display_name,
                            description: perm.description,
                            category: perm.category,
                            action: perm.action
                        });
                    }
                });
            });

            return permissionList;

        } catch (error) {
            logError('[OrganizationAdminService] Error fetching admin permissions:', error);
            throw error;
        }
    }

    /**
     * Update admin level for an existing organization admin
     * @param {string} userId - User ID
     * @param {string} organizationId - Organization ID
     * @param {string} newAdminLevel - New admin level
     * @param {string} updatedBy - User ID making the update
     * @param {Object} customPermissions - Custom permissions for limited admin
     * @returns {Promise<Object>} Update result
     */
    async updateAdminLevel(userId, organizationId, newAdminLevel, updatedBy, customPermissions = {}) {
        try {
            logInfo(`[OrganizationAdminService] Updating admin level for ${userId} to ${newAdminLevel}`);

            // Verify user is currently an admin
            const adminCheck = await this.isOrganizationAdmin(userId, organizationId);
            if (!adminCheck.isAdmin) {
                throw new Error('User is not an administrator of this organization');
            }

            // Remove existing admin roles
            await this.removeOrganizationAdmin(userId, organizationId, updatedBy);

            // Add new admin role with updated level
            const result = await this.addOrganizationAdmin(
                userId, 
                organizationId, 
                newAdminLevel, 
                updatedBy, 
                customPermissions
            );

            logInfo(`[OrganizationAdminService] Successfully updated admin level for ${userId}`);
            return result;

        } catch (error) {
            logError('[OrganizationAdminService] Error updating admin level:', error);
            throw error;
        }
    }

    /**
     * Get admin role slug from admin level
     * @param {string} adminLevel - Admin level
     * @returns {string} Role slug
     */
    getAdminRoleSlug(adminLevel) {
        const mapping = {
            'full': 'organization_admin',
            'billing': 'billing_admin',
            'users': 'user_manager',
            'limited': 'organization_admin' // Will use custom permissions
        };
        return mapping[adminLevel] || 'organization_admin';
    }

    /**
     * Get admin level from role slug
     * @param {string} roleSlug - Role slug
     * @returns {string} Admin level
     */
    getAdminLevelFromSlug(roleSlug) {
        const mapping = {
            'organization_admin': 'full',
            'billing_admin': 'billing',
            'user_manager': 'users'
        };
        return mapping[roleSlug] || 'full';
    }

    /**
     * Validate admin assignment request
     * @param {string} userId - User ID
     * @param {string} organizationId - Organization ID
     * @param {string} assignedBy - User making the assignment
     * @returns {Promise<boolean>} Whether assignment is valid
     */
    async validateAdminAssignment(userId, organizationId, assignedBy) {
        try {
            // Check if assignedBy has permission to manage admins
            const assignerCheck = await this.isOrganizationAdmin(assignedBy, organizationId);
            if (!assignerCheck.isAdmin) {
                // Check if they have master_admin system role
                const { data: assigner } = await this.supabase
                    .from('users')
                    .select('system_role')
                    .eq('id', assignedBy)
                    .single();
                
                if (!assigner || assigner.system_role !== 'master_admin') {
                    throw new Error('Insufficient permissions to assign admin roles');
                }
            }

            // Check if target user exists and is active
            const { data: targetUser } = await this.supabase
                .from('users')
                .select('status')
                .eq('id', userId)
                .single();

            if (!targetUser || targetUser.status !== 'active') {
                throw new Error('Target user not found or inactive');
            }

            return true;

        } catch (error) {
            logError('[OrganizationAdminService] Admin assignment validation failed:', error);
            throw error;
        }
    }

    /**
     * Assign organization admin role to a user (for onboarding compatibility)
     * This method ensures the user gets the organization_admin role with all permissions
     * @param {string} organizationId - Organization ID
     * @param {string} userId - User ID to assign as admin
     * @param {string} assignedBy - User ID who is assigning (usually same as userId for self-assignment)
     * @returns {Promise<Object>} Assignment result
     */
    async assignOrganizationAdmin(organizationId, userId, assignedBy) {
        try {
            logInfo(`[OrganizationAdminService] Assigning organization admin role to user ${userId} for organization ${organizationId}`);

            // Check if the organization_admin role exists for this organization
            const { data: adminRole, error: roleError } = await this.supabase
                .from('roles')
                .select('id, name, slug')
                .eq('organization_id', organizationId)
                .eq('slug', 'organization_admin')
                .single();

            if (roleError || !adminRole) {
                // If role doesn't exist, we need to create it with all permissions
                logWarn(`[OrganizationAdminService] Organization admin role not found for organization ${organizationId}, creating it`);
                
                // Import OrganizationService to create the role properly
                const OrganizationService = (await import('./OrganizationService.js')).default;
                const orgService = new OrganizationService();
                
                // Create the admin role with all permissions
                const adminRoleResult = await orgService.createDefaultOrganizationAdminRole(organizationId, userId);
                
                // Assign the user to the newly created role
                const { error: assignError } = await this.supabase
                    .from('user_roles')
                    .insert({
                        user_id: userId,
                        role_id: adminRoleResult.role.id,
                        organization_id: organizationId,
                        is_active: true,
                        assigned_by: assignedBy,
                        assigned_at: new Date().toISOString()
                    });

                if (assignError) {
                    throw new Error(`Failed to assign user to admin role: ${assignError.message}`);
                }

                logInfo(`[OrganizationAdminService] Successfully created and assigned organization admin role to user ${userId}`);

                return {
                    role_id: adminRoleResult.role.id,
                    role_name: adminRoleResult.role.name,
                    permissions_assigned: adminRoleResult.permissionsAssigned,
                    admin_level: 'full',
                    assigned_at: new Date().toISOString(),
                    created_new_role: true
                };
            } else {
                // Role exists, just assign the user to it
                const { error: assignError } = await this.supabase
                    .from('user_roles')
                    .insert({
                        user_id: userId,
                        role_id: adminRole.id,
                        organization_id: organizationId,
                        is_active: true,
                        assigned_by: assignedBy,
                        assigned_at: new Date().toISOString()
                    });

                if (assignError) {
                    throw new Error(`Failed to assign user to admin role: ${assignError.message}`);
                }

                logInfo(`[OrganizationAdminService] Successfully assigned existing organization admin role to user ${userId}`);

                return {
                    role_id: adminRole.id,
                    role_name: adminRole.name,
                    admin_level: 'full',
                    assigned_at: new Date().toISOString(),
                    created_new_role: false
                };
            }

        } catch (error) {
            logError('[OrganizationAdminService] Error assigning organization admin:', error);
            throw error;
        }
    }
}

export default OrganizationAdminService;