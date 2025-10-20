import { createClient } from '@supabase/supabase-js';
import RBACService from './RBACService.js';

/**
 * Role Template Service - Manages role templates and cloning functionality
 * Provides utilities for creating roles from templates and managing role templates
 */
class RoleTemplateService {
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
        this.auditService = new RBACService();
    }

    // ============================================================================
    // ROLE TEMPLATE MANAGEMENT
    // ============================================================================

    /**
     * Get role templates filtered by organization context
     * @param {string} organizationId - Organization ID for context (optional)
     * @returns {Promise<Array>} List of role templates
     */
    async getRoleTemplates(organizationId = null) {
        try {
            console.log('[RoleTemplateService] Getting role templates for organization:', organizationId);

            // If organizationId provided, get organization type to filter templates
            let organizationType = null;
            if (organizationId) {
                const { data: org, error: orgError } = await this.supabase
                    .from('organizations')
                    .select('organization_type, industry')
                    .eq('id', organizationId)
                    .single();
                    
                if (!orgError && org) {
                    // Use industry if set, otherwise fall back to organization_type
                    organizationType = org.industry || org.organization_type;
                    console.log('[RoleTemplateService] Organization type:', organizationType);
                }
            }

            // Build the query - EXCLUDE system roles like master_admin
            let query = this.supabase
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
                .not('slug', 'in', '(master_admin,super_admin,system_admin)');
                
            // Filter templates based on organization type (case-insensitive check)
            const lowerOrgType = organizationType ? organizationType.toLowerCase() : '';
            if (lowerOrgType === 'lawyer' || lowerOrgType === 'law' || lowerOrgType === 'law firm') {
                // Return law firm templates
                query = query.in('slug', ['organization_admin', 'law_admin', 'attorney', 'paralegal', 'receptionist', 'law_user']);
            } else if (organizationType === 'mortgage') {
                // Return mortgage templates + organization_admin (universal role)
                query = query.in('slug', ['organization_admin', 'admin', 'manager', 'agent', 'viewer', 'user']);
            } else {
                // Return general templates for other organization types + organization_admin (universal role)
                query = query.in('slug', ['organization_admin', 'admin', 'manager', 'agent', 'viewer', 'user']);
            }
                
            const { data: templates, error } = await query.order('name');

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

            console.log(`[RoleTemplateService] Found ${processedTemplates.length} role templates`);
            return processedTemplates;

        } catch (error) {
            console.error('[RoleTemplateService] Failed to get role templates:', error);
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
            console.log(`[RoleTemplateService] Getting role template ${templateId}`);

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
                    permissions(id, name, description, category, action, scope)
                `)
                .eq('role_id', templateId);

            if (permError) {
                throw new Error(`Failed to fetch template permissions: ${permError.message}`);
            }

            const processedTemplate = {
                ...template,
                permissions: rolePermissions?.map(rp => rp.permissions) || []
            };

            console.log(`[RoleTemplateService] Found template ${templateId} with ${processedTemplate.permissions.length} permissions`);
            return processedTemplate;

        } catch (error) {
            console.error(`[RoleTemplateService] Failed to get template ${templateId}:`, error);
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
            console.log(`[RoleTemplateService] Cloning template ${templateId} for organization ${organizationId}`);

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
                    description: customDescription || template.description,
                    is_system_template: false,
                    permissions_locked: false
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

            console.log(`[RoleTemplateService] Successfully cloned template ${templateId} to role ${newRole.id}`);
            return newRole;

        } catch (error) {
            console.error(`[RoleTemplateService] Failed to clone template ${templateId}:`, error);
            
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
            console.log(`[RoleTemplateService] Creating custom role "${roleData.name}" for organization ${roleData.organization_id}`);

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
                    description: roleData.description,
                    is_system_template: false,
                    permissions_locked: false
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

            console.log(`[RoleTemplateService] Successfully created custom role ${newRole.id}`);
            return newRole;

        } catch (error) {
            console.error(`[RoleTemplateService] Failed to create custom role:`, error);
            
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
            console.log(`[RoleTemplateService] Bulk assigning ${permissionIds.length} permissions to role ${roleId}`);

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

            console.log(`[RoleTemplateService] Successfully bulk assigned permissions to role ${roleId}`);
            return true;

        } catch (error) {
            console.error(`[RoleTemplateService] Failed to bulk assign permissions to role ${roleId}:`, error);
            throw error;
        }
    }

    // ============================================================================
    // UTILITY METHODS
    // ============================================================================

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
            console.error(`[RoleTemplateService] Failed to check slug availability:`, error);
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
            console.log(`[RoleTemplateService] Getting organization roles with template info for ${organizationId}`);

            const { data: roles, error } = await this.supabase
                .from('roles')
                .select(`
                    *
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

            console.log(`[RoleTemplateService] Found ${processedRoles.length} roles for organization ${organizationId}`);
            return processedRoles;

        } catch (error) {
            console.error(`[RoleTemplateService] Failed to get organization roles:`, error);
            throw error;
        }
    }
}

export default RoleTemplateService;