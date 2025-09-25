import { createClient } from '@supabase/supabase-js';
import RoleService from './RoleService.js';
import RBACService from './RBACService.js';
import { provisionVoicemailNumber } from '../../telephony/services/dids.js';

/**
 * Organization Service - Handles organization creation and management
 * Automatically sets up RBAC system for new organizations
 */
class OrganizationService {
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
        
        // Initialize services
        this.roleService = new RoleService();
        this.auditService = new RBACService();
    }

    /**
     * Create default Organization Admin role with all permissions for a new organization
     * @param {string} organizationId - Organization ID
     * @param {string} createdBy - User ID who created the organization
     * @returns {Promise<Object>} Created role with permissions
     */
    async createDefaultOrganizationAdminRole(organizationId, createdBy) {
        try {
            console.log(`[OrganizationService] Creating default Organization Admin role for organization ${organizationId}`);

            // Check if Organization Admin role already exists
            const { data: existingAdminRoles, error: checkError } = await this.supabase
                .from('roles')
                .select('id, name, slug')
                .eq('organization_id', organizationId)
                .eq('slug', 'organization_admin')
                .eq('is_active', true);

            if (checkError) {
                console.warn(`[OrganizationService] Error checking for existing admin role: ${checkError.message}`);
            }

            let adminRole;
            if (existingAdminRoles && existingAdminRoles.length > 0) {
                console.log(`[OrganizationService] Organization Admin role already exists for organization ${organizationId}, using existing role`);
                adminRole = existingAdminRoles[0];
            } else {
                // 1. Create the Organization Admin role
                adminRole = await this.roleService.createRole(
                    organizationId,
                    'Organization Admin',
                    'organization_admin',
                    'Full administrative access to all organization features and settings',
                    createdBy,
                    true // Set as default role
                );

                console.log(`[OrganizationService] Created Organization Admin role: ${adminRole.id}`);
            }

            // 2. Get all available permissions
            const { data: allPermissions, error: permError } = await this.supabase
                .from('permissions')
                .select('id, name')
                .eq('is_active', true);

            if (permError) {
                throw new Error(`Failed to fetch permissions: ${permError.message}`);
            }

            if (!allPermissions || allPermissions.length === 0) {
                console.warn(`[OrganizationService] No permissions found in system`);
                return { role: adminRole, permissionsAssigned: 0, permissions: [] };
            }

            console.log(`[OrganizationService] Found ${allPermissions.length} permissions to assign`);

            // 3. Check if permissions are already assigned to avoid duplicates
            const { data: existingPermissions, error: existingPermError } = await this.supabase
                .from('role_permissions')
                .select('permission_id')
                .eq('role_id', adminRole.id);

            if (existingPermError) {
                console.warn(`[OrganizationService] Error checking existing permissions: ${existingPermError.message}`);
            }

            const existingPermissionIds = existingPermissions?.map(rp => rp.permission_id) || [];
            const newPermissions = allPermissions.filter(p => !existingPermissionIds.includes(p.id));

            if (newPermissions.length > 0) {
                // 4. Assign new permissions to the Organization Admin role
                const rolePermissions = newPermissions.map(permission => ({
                    role_id: adminRole.id,
                    permission_id: permission.id,
                    is_active: true
                }));

                const { error: assignError } = await this.supabase
                    .from('role_permissions')
                    .insert(rolePermissions);

                if (assignError) {
                    throw new Error(`Failed to assign permissions to Organization Admin role: ${assignError.message}`);
                }

                console.log(`[OrganizationService] Successfully assigned ${newPermissions.length} new permissions to Organization Admin role`);
            } else {
                console.log(`[OrganizationService] All permissions already assigned to Organization Admin role`);
            }

            // 5. Log the role creation or update
            const totalPermissionsAssigned = existingPermissionIds.length + (newPermissions?.length || 0);
            await this.auditService.createAuditLog(
                organizationId,
                createdBy,
                existingAdminRoles && existingAdminRoles.length > 0 ? 'organization_admin_role_verified' : 'organization_admin_role_created',
                'role',
                adminRole.id,
                {
                    roleName: adminRole.name,
                    roleSlug: adminRole.slug || 'organization_admin',
                    permissionsCount: totalPermissionsAssigned,
                    newPermissionsAdded: newPermissions?.length || 0,
                    existingPermissions: existingPermissionIds.length,
                    permissions: allPermissions.map(p => p.name)
                }
            );

            return {
                role: adminRole,
                permissionsAssigned: totalPermissionsAssigned,
                permissions: allPermissions
            };

        } catch (error) {
            console.error(`[OrganizationService] Failed to create default Organization Admin role for organization ${organizationId}:`, error);
            throw error;
        }
    }

    /**
     * Create additional default roles for an organization
     * @param {string} organizationId - Organization ID
     * @param {string} createdBy - User ID who created the organization
     * @returns {Promise<Array>} Array of created roles
     */
    async createDefaultOrganizationRoles(organizationId, createdBy) {
        try {
            console.log(`[OrganizationService] Creating default roles for organization ${organizationId}`);

            const defaultRoles = [
                {
                    name: 'Agent',
                    slug: 'agent',
                    description: 'Basic agent access for making calls and managing leads',
                    permissions: [
                        'campaigns.view',
                        'calls.view',
                        'calls.manage',
                        'ai_agents.view',
                        'transfers.view'
                    ]
                },
                {
                    name: 'Manager',
                    slug: 'manager',
                    description: 'Management access for overseeing campaigns and agents',
                    permissions: [
                        'campaigns.view',
                        'campaigns.create',
                        'campaigns.update',
                        'calls.view',
                        'calls.manage',
                        'ai_agents.view',
                        'ai_agents.create',
                        'ai_agents.update',
                        'transfers.view',
                        'transfers.manage',
                        'reports.view',
                        'reports.create',
                        'users.view'
                    ]
                }
            ];

            const createdRoles = [];

            for (const roleData of defaultRoles) {
                try {
                    // Create the role
                    const role = await this.roleService.createRole(
                        organizationId,
                        roleData.name,
                        roleData.slug,
                        roleData.description,
                        createdBy,
                        false
                    );

                    // Get permission IDs for the role
                    const { data: permissions, error: permError } = await this.supabase
                        .from('permissions')
                        .select('id, name')
                        .in('name', roleData.permissions)
                        .eq('is_active', true);

                    if (permError) {
                        console.warn(`[OrganizationService] Failed to fetch permissions for role ${roleData.name}: ${permError.message}`);
                        continue;
                    }

                    if (permissions && permissions.length > 0) {
                        // Assign permissions to the role
                        const rolePermissions = permissions.map(permission => ({
                            role_id: role.id,
                            permission_id: permission.id,
                            is_active: true
                        }));

                        const { error: assignError } = await this.supabase
                            .from('role_permissions')
                            .insert(rolePermissions);

                        if (assignError) {
                            console.warn(`[OrganizationService] Failed to assign permissions to role ${roleData.name}: ${assignError.message}`);
                        } else {
                            console.log(`[OrganizationService] Assigned ${permissions.length} permissions to role ${roleData.name}`);
                        }
                    }

                    createdRoles.push({
                        role,
                        permissionsAssigned: permissions ? permissions.length : 0
                    });

                } catch (roleError) {
                    console.warn(`[OrganizationService] Failed to create role ${roleData.name}: ${roleError.message}`);
                }
            }

            console.log(`[OrganizationService] Successfully created ${createdRoles.length} default roles for organization ${organizationId}`);
            return createdRoles;

        } catch (error) {
            console.error(`[OrganizationService] Failed to create default roles for organization ${organizationId}:`, error);
            throw error;
        }
    }

    /**
     * Setup complete RBAC system for a new organization
     * @param {string} organizationId - Organization ID
     * @param {string} createdBy - User ID who created the organization
     * @param {Object} options - Additional setup options
     * @param {boolean} options.enableVoicemail - Whether to provision voicemail number
     * @param {string} options.voicemailAreaCode - Preferred area code for voicemail number
     * @returns {Promise<Object>} Setup results
     */
    async setupOrganizationRBAC(organizationId, createdBy, options = {}) {
        try {
            console.log(`[OrganizationService] Setting up RBAC system for organization ${organizationId}`);

            // 1. Create Organization Admin role with all permissions
            const adminRoleResult = await this.createDefaultOrganizationAdminRole(organizationId, createdBy);

            // 2. Create additional default roles
            const defaultRoles = await this.createDefaultOrganizationRoles(organizationId, createdBy);

            // 3. Assign the creator to the Organization Admin role using user_roles table
            // Direct insert to user_roles table (RBAC system)
            const { error: assignmentError } = await this.supabase
                .from('user_roles')
                .insert({
                    user_id: createdBy,
                    role_id: adminRoleResult.role.id,
                    organization_id: organizationId,
                    is_active: true
                });

            if (assignmentError) {
                console.warn(`[OrganizationService] Failed to assign creator to Organization Admin role: ${assignmentError.message}`);
            } else {
                console.log(`[OrganizationService] Successfully assigned creator ${createdBy} to Organization Admin role`);
            }

            // 4. Also assign using RoleService for consistency with the RBAC system
            // Using RoleService for proper RBAC role assignment
            try {
                await this.roleService.assignRole(createdBy, organizationId, 'organization_admin');
                console.log(`[OrganizationService] Assigned organization_admin role via RoleService to user ${createdBy}`);
            } catch (membershipError) {
                console.warn(`[OrganizationService] Failed to assign organization_admin role via RoleService: ${membershipError.message}`);
            }

            // 5. Provision voicemail number if requested
            let voicemailResult = null;
            if (options.enableVoicemail) {
                try {
                    console.log(`[OrganizationService] Provisioning voicemail number for organization ${organizationId}`);
                    voicemailResult = await provisionVoicemailNumber(organizationId, options.voicemailAreaCode);
                    console.log(`[OrganizationService] Successfully provisioned voicemail number: ${voicemailResult.voicemail_number}`);
                } catch (voicemailError) {
                    console.warn(`[OrganizationService] Failed to provision voicemail number for organization ${organizationId}:`, voicemailError.message);
                    // Don't fail the entire setup if voicemail provisioning fails
                    voicemailResult = {
                        success: false,
                        error: voicemailError.message
                    };
                }
            }

            const result = {
                organizationId,
                adminRole: adminRoleResult,
                defaultRoles,
                voicemailProvisioning: voicemailResult,
                totalRolesCreated: 1 + defaultRoles.length,
                totalPermissionsAssigned: adminRoleResult.permissionsAssigned + defaultRoles.reduce((sum, role) => sum + role.permissionsAssigned, 0)
            };

            console.log(`[OrganizationService] RBAC setup complete for organization ${organizationId}:`, {
                rolesCreated: result.totalRolesCreated,
                permissionsAssigned: result.totalPermissionsAssigned,
                voicemailProvisioned: voicemailResult?.success || false
            });

            return result;

        } catch (error) {
            console.error(`[OrganizationService] Failed to setup RBAC for organization ${organizationId}:`, error);
            throw error;
        }
    }

    /**
     * Create organization with optional voicemail provisioning
     * @param {Object} organizationData - Organization data
     * @param {Object} options - Additional options
     * @param {boolean} options.enableVoicemail - Whether to provision voicemail
     * @param {string} options.voicemailAreaCode - Preferred area code for voicemail
     * @returns {Promise<Object>} Created organization
     */
    async createOrganization(organizationData, options = {}) {
        try {
            console.log(`[OrganizationService] Creating organization with data:`, organizationData);

            // Extract created_by from organizationData and map type to organization_type
            const { created_by, type, ...dbOrganizationData } = organizationData;

            // Create the organization record with proper field mapping
            const { data: organization, error: createError } = await this.supabase
                .from('organizations')
                .insert({
                    ...dbOrganizationData,
                    organization_type: type,  // Map 'type' to 'organization_type' 
                    created_at: new Date().toISOString(),
                    setup_completed: false  // Organization starts with incomplete setup
                })
                .select()
                .single();

            if (createError) {
                throw new Error(`Failed to create organization: ${createError.message}`);
            }

            console.log(`[OrganizationService] Successfully created organization ${organization.id}`);

            // Set up RBAC system with optional voicemail provisioning
            if (created_by) {
                const rbacResult = await this.setupOrganizationRBAC(
                    organization.id,
                    created_by,
                    options
                );

                return {
                    ...organization,
                    rbac_setup: rbacResult
                };
            }

            return organization;

        } catch (error) {
            console.error(`[OrganizationService] Failed to create organization:`, error);
            throw error;
        }
    }

    /**
     * Enable voicemail for an existing organization
     * @param {string} organizationId - Organization ID
     * @param {string} userId - User requesting the enablement
     * @param {string} areaCode - Optional preferred area code
     * @returns {Promise<Object>} Voicemail enablement result
     */
    async enableVoicemailForOrganization(organizationId, userId, areaCode = null) {
        try {
            console.log(`[OrganizationService] Enabling voicemail for organization ${organizationId}`);

            // Verify user has permission to enable voicemail for this organization
            const { data: userRole } = await this.supabase
                .from('user_roles')
                .select(`
                    id,
                    role:roles(slug)
                `)
                .eq('user_id', userId)
                .eq('organization_id', organizationId)
                .eq('is_active', true)
                .single();

            if (!userRole || !['organization_admin', 'admin'].includes(userRole.role.slug)) {
                throw new Error('User does not have permission to enable voicemail for this organization');
            }

            // Check if voicemail is already enabled
            const { data: orgData } = await this.supabase
                .from('organizations')
                .select('default_voicemail_number')
                .eq('id', organizationId)
                .single();

            if (orgData?.default_voicemail_number) {
                return {
                    success: true,
                    already_enabled: true,
                    voicemail_number: orgData.default_voicemail_number,
                    message: 'Voicemail is already enabled for this organization'
                };
            }

            // Provision voicemail number
            const voicemailResult = await provisionVoicemailNumber(organizationId, areaCode);

            // Log the enablement
            await this.auditService.createAuditLog(
                organizationId,
                userId,
                'voicemail_enabled',
                'voicemail',
                null,
                {
                    voicemail_number: voicemailResult.voicemail_number,
                    area_code: areaCode,
                    action: voicemailResult.action
                }
            );

            console.log(`[OrganizationService] Successfully enabled voicemail for organization ${organizationId}`);

            return {
                success: true,
                already_enabled: false,
                ...voicemailResult,
                message: 'Voicemail successfully enabled for organization'
            };

        } catch (error) {
            console.error(`[OrganizationService] Failed to enable voicemail for organization ${organizationId}:`, error);
            
            // Log the failed attempt
            await this.auditService.createAuditLog(
                organizationId,
                userId,
                'voicemail_enablement_failed',
                'voicemail',
                null,
                {
                    error: error.message,
                    area_code: areaCode
                }
            );

            throw error;
        }
    }
}

export default OrganizationService;