import { createClient } from '@supabase/supabase-js';
import RoleService from './RoleService.js';
import { logInfo, logError, logWarn, logDebug } from '../../../shared/logger.js';

/**
 * Industry Template Service - Manages industry-specific role and permission templates
 * Handles application of industry templates to organizations and creation of standardized roles
 */
class IndustryTemplateService {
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
    }

    /**
     * Get all available industry templates
     * @param {Object} options - Query options
     * @param {string} options.category - Filter by category
     * @param {boolean} options.activeOnly - Only return active templates
     * @returns {Promise<Array>} Array of industry templates
     */
    async getIndustryTemplates(options = {}) {
        try {
            const { category, activeOnly = true } = options;
            
            let query = this.supabase
                .from('industry_templates')
                .select('*')
                .order('name');

            if (category) {
                query = query.eq('category', category);
            }

            if (activeOnly) {
                query = query.eq('is_active', true);
            }

            const { data, error } = await query;

            if (error) {
                throw new Error(`Failed to fetch industry templates: ${error.message}`);
            }

            return data || [];

        } catch (error) {
            logError('[IndustryTemplateService] Error fetching industry templates:', error);
            throw error;
        }
    }

    /**
     * Get a specific industry template by slug
     * @param {string} slug - Template slug
     * @returns {Promise<Object|null>} Industry template or null if not found
     */
    async getIndustryTemplate(slug) {
        try {
            const { data, error } = await this.supabase
                .from('industry_templates')
                .select('*')
                .eq('slug', slug)
                .eq('is_active', true)
                .single();

            if (error && error.code !== 'PGRST116') { // PGRST116 = no rows returned
                throw new Error(`Failed to fetch industry template: ${error.message}`);
            }

            return data;

        } catch (error) {
            logError(`[IndustryTemplateService] Error fetching industry template ${slug}:`, error);
            throw error;
        }
    }

    /**
     * Apply an industry template to an organization
     * Creates roles and assigns permissions based on the template
     * @param {string} organizationId - Organization ID
     * @param {string} templateSlug - Industry template slug
     * @param {string} createdBy - User ID applying the template
     * @returns {Promise<Object>} Applied template result
     */
    async applyIndustryTemplate(organizationId, templateSlug, createdBy) {
        try {
            logInfo(`[IndustryTemplateService] Applying template ${templateSlug} to organization ${organizationId}`);

            // Get the industry template
            const template = await this.getIndustryTemplate(templateSlug);
            if (!template) {
                throw new Error(`Industry template not found: ${templateSlug}`);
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
                throw new Error(`Cannot apply template to inactive organization: ${organization.name}`);
            }

            const result = {
                template_applied: template.slug,
                template_name: template.name,
                organization_id: organizationId,
                roles_created: [],
                permissions_assigned: 0,
                errors: []
            };

            // Create roles from template
            const defaultRoles = template.default_roles || [];
            const defaultPermissions = template.default_permissions || [];

            for (const roleTemplate of defaultRoles) {
                try {
                    const roleSlug = `${templateSlug}_${roleTemplate.slug}`;
                    
                    // Check if role already exists
                    const { data: existingRole } = await this.supabase
                        .from('roles')
                        .select('id')
                        .eq('organization_id', organizationId)
                        .eq('slug', roleSlug)
                        .single();

                    if (existingRole) {
                        logInfo(`[IndustryTemplateService] Role ${roleSlug} already exists, skipping`);
                        continue;
                    }

                    // Create the role
                    const { data: newRole, error: roleError } = await this.supabase
                        .from('roles')
                        .insert({
                            organization_id: organizationId,
                            name: roleTemplate.name,
                            slug: roleSlug,
                            description: roleTemplate.description || `${roleTemplate.name} role for ${template.name}`,
                            is_default: roleTemplate.is_default || false,
                            created_by: createdBy,
                            metadata: {
                                industry_template: template.slug,
                                template_role: roleTemplate.slug,
                                ...roleTemplate.metadata
                            }
                        })
                        .select()
                        .single();

                    if (roleError) {
                        const errorMsg = `Failed to create role ${roleTemplate.name}: ${roleError.message}`;
                        result.errors.push(errorMsg);
                        logError(`[IndustryTemplateService] ${errorMsg}`);
                        continue;
                    }

                    result.roles_created.push({
                        id: newRole.id,
                        name: newRole.name,
                        slug: newRole.slug
                    });

                    // Assign permissions to the role
                    const rolePermissions = roleTemplate.permissions || [];
                    for (const permissionName of rolePermissions) {
                        try {
                            // Find the permission
                            const { data: permission, error: permError } = await this.supabase
                                .from('permissions')
                                .select('id')
                                .eq('name', permissionName)
                                .single();

                            if (permError || !permission) {
                                logWarn(`[IndustryTemplateService] Permission not found: ${permissionName}`);
                                continue;
                            }

                            // Assign permission to role
                            const { error: assignError } = await this.supabase
                                .from('role_permissions')
                                .insert({
                                    role_id: newRole.id,
                                    permission_id: permission.id
                                });

                            if (assignError && !assignError.message.includes('duplicate key')) {
                                logWarn(`[IndustryTemplateService] Failed to assign permission ${permissionName}: ${assignError.message}`);
                            } else {
                                result.permissions_assigned++;
                            }

                        } catch (permissionError) {
                            logWarn(`[IndustryTemplateService] Error assigning permission ${permissionName}:`, permissionError);
                        }
                    }

                    logInfo(`[IndustryTemplateService] Created role ${newRole.name} with ${rolePermissions.length} permissions`);

                } catch (roleError) {
                    const errorMsg = `Failed to process role ${roleTemplate.name}: ${roleError.message}`;
                    result.errors.push(errorMsg);
                    logError(`[IndustryTemplateService] ${errorMsg}`);
                }
            }

            // Update organization with applied template
            await this.supabase
                .from('organizations')
                .update({
                    metadata: {
                        industry_template: template.slug,
                        template_applied_at: new Date().toISOString(),
                        template_applied_by: createdBy
                    }
                })
                .eq('id', organizationId);

            logInfo(`[IndustryTemplateService] Successfully applied template ${templateSlug} to organization ${organizationId}`);
            return result;

        } catch (error) {
            logError(`[IndustryTemplateService] Error applying industry template:`, error);
            throw error;
        }
    }

    /**
     * Get industry templates by category
     * @param {string} category - Industry category
     * @returns {Promise<Array>} Array of templates in the category
     */
    async getTemplatesByCategory(category) {
        try {
            return await this.getIndustryTemplates({ category, activeOnly: true });
        } catch (error) {
            logError(`[IndustryTemplateService] Error fetching templates for category ${category}:`, error);
            throw error;
        }
    }

    /**
     * Create a new industry template
     * @param {Object} templateData - Template data
     * @param {string} createdBy - User ID creating the template
     * @returns {Promise<Object>} Created template
     */
    async createIndustryTemplate(templateData, createdBy) {
        try {
            const {
                slug,
                name,
                category,
                description,
                default_roles = [],
                default_permissions = [],
                ai_prompts = {}
            } = templateData;

            if (!slug || !name || !category) {
                throw new Error('Slug, name, and category are required');
            }

            // Check if template already exists
            const existing = await this.getIndustryTemplate(slug);
            if (existing) {
                throw new Error(`Industry template with slug ${slug} already exists`);
            }

            const { data: template, error } = await this.supabase
                .from('industry_templates')
                .insert({
                    slug,
                    name,
                    category,
                    description,
                    default_roles,
                    default_permissions,
                    ai_prompts,
                    is_active: true
                })
                .select()
                .single();

            if (error) {
                throw new Error(`Failed to create industry template: ${error.message}`);
            }

            logInfo(`[IndustryTemplateService] Created industry template: ${template.name}`);
            return template;

        } catch (error) {
            logError('[IndustryTemplateService] Error creating industry template:', error);
            throw error;
        }
    }

    /**
     * Get suggested roles for an organization based on its industry
     * @param {string} organizationId - Organization ID
     * @returns {Promise<Array>} Array of suggested roles
     */
    async getSuggestedRoles(organizationId) {
        try {
            // Get organization with industry template info
            const { data: organization, error: orgError } = await this.supabase
                .from('organizations')
                .select('id, metadata')
                .eq('id', organizationId)
                .single();

            if (orgError || !organization) {
                throw new Error(`Organization not found: ${organizationId}`);
            }

            const industryTemplate = organization.metadata?.industry_template;
            if (!industryTemplate) {
                // Return general business roles if no industry template
                return this.getGeneralBusinessRoles();
            }

            const template = await this.getIndustryTemplate(industryTemplate);
            if (!template) {
                return this.getGeneralBusinessRoles();
            }

            return template.default_roles || [];

        } catch (error) {
            logError(`[IndustryTemplateService] Error getting suggested roles:`, error);
            throw error;
        }
    }

    /**
     * Get general business roles for organizations without specific industry templates
     * @returns {Array} Array of general business roles
     */
    getGeneralBusinessRoles() {
        return [
            {
                slug: 'manager',
                name: 'Manager',
                description: 'Team management and oversight',
                permissions: ['organization:view_reports', 'organization:manage_users'],
                is_default: false
            },
            {
                slug: 'team_member',
                name: 'Team Member',
                description: 'Standard team member access',
                permissions: [],
                is_default: true
            },
            {
                slug: 'supervisor',
                name: 'Supervisor',
                description: 'Supervisory role with limited management access',
                permissions: ['organization:view_reports'],
                is_default: false
            }
        ];
    }

    /**
     * Validate industry template data
     * @param {Object} templateData - Template data to validate
     * @returns {Object} Validation result
     */
    validateTemplateData(templateData) {
        const errors = [];
        const { slug, name, category, default_roles = [] } = templateData;

        if (!slug || typeof slug !== 'string') {
            errors.push('Slug is required and must be a string');
        } else if (!/^[a-z0-9_]+$/.test(slug)) {
            errors.push('Slug must contain only lowercase letters, numbers, and underscores');
        }

        if (!name || typeof name !== 'string') {
            errors.push('Name is required and must be a string');
        }

        if (!category || typeof category !== 'string') {
            errors.push('Category is required and must be a string');
        }

        // Validate roles structure
        if (!Array.isArray(default_roles)) {
            errors.push('default_roles must be an array');
        } else {
            default_roles.forEach((role, index) => {
                if (!role.slug || !role.name) {
                    errors.push(`Role at index ${index} must have slug and name`);
                }
                if (role.permissions && !Array.isArray(role.permissions)) {
                    errors.push(`Role permissions at index ${index} must be an array`);
                }
            });
        }

        return {
            isValid: errors.length === 0,
            errors
        };
    }
}

export default IndustryTemplateService;