import { createClient } from '@supabase/supabase-js';

/**
 * Portal Template Service
 * Handles all SMS template-related operations for the Client Success Portal
 */
export class PortalTemplateService {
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
    }

    /**
     * Get user's organization ID
     * @param {string} userId - User ID
     * @returns {Promise<string>} Organization ID
     */
    async getUserOrganization(userId) {
        // Client Success Portal doesn't need organization scoping
        // Validate user exists but don't restrict by organization
        const { data: userData, error } = await this.supabase
            .from('users')
            .select('id, system_role')
            .eq('id', userId)
            .single();

        if (error || !userData) {
            throw new Error(`User not found: ${error?.message || 'User does not exist'}`);
        }

        return null; // No organization restriction needed
    }

    /**
     * Get all SMS templates for the organization
     * @param {string} userId - User ID making the request
     * @returns {Promise<Array>} Array of SMS templates in required format
     */
    async getAllTemplates(userId) {
        try {
            // Get user's organization
            const organizationId = await this.getUserOrganization(userId);

            // Get SMS templates for this organization
            const { data: templates, error: templatesError } = await this.supabase
                .from('portal_sms_templates')
                .select(`
                    id,
                    organization_id,
                    name,
                    template_body,
                    category,
                    is_active,
                    created_at,
                    created_by,
                    updated_at
                `)
                .eq('is_active', true)
                .order('name', { ascending: true });

            if (templatesError) {
                throw new Error(`Failed to retrieve templates: ${templatesError.message}`);
            }

            // Transform to required format
            return (templates || []).map(template => ({
                id: template.id,
                name: template.name,
                content: template.template_body,
                category: template.category || 'general'
            }));

        } catch (error) {
            console.error(`[PortalTemplateService] Error getting templates for user ${userId}:`, error);
            throw error;
        }
    }

    /**
     * Get specific template by ID
     * @param {string} templateId - Template ID
     * @param {string} userId - User ID making the request
     * @returns {Promise<Object>} Template data in required format
     */
    async getTemplateById(templateId, userId) {
        try {
            // Get user's organization
            const organizationId = await this.getUserOrganization(userId);

            // Get specific template
            const { data: template, error: templateError } = await this.supabase
                .from('portal_sms_templates')
                .select(`
                    id,
                    organization_id,
                    name,
                    template_body,
                    category,
                    is_active,
                    created_at,
                    created_by,
                    updated_at
                `)
                .eq('id', templateId)
                .eq('is_active', true)
                .single();

            if (templateError || !template) {
                throw new Error(`Template not found or access denied: ${templateError?.message || 'Template not found'}`);
            }

            // Return in required format
            return {
                id: template.id,
                name: template.name,
                content: template.template_body,
                category: template.category || 'general'
            };

        } catch (error) {
            console.error(`[PortalTemplateService] Error getting template ${templateId} for user ${userId}:`, error);
            throw error;
        }
    }

    /**
     * Get SMS templates for an organization (legacy method, kept for compatibility)
     * @param {string} organizationId - Organization ID
     * @param {Object} filters - Optional filters
     * @returns {Promise<Array>} Array of SMS templates
     */
    async getTemplates(organizationId, filters = {}) {
        try {
            let query = this.supabase
                .from('portal_sms_templates')
                .select(`
                    id,
                    name,
                    template_body,
                    category,
                    is_active,
                    created_at,
                    created_by,
                    updated_at
                `)
                .eq('organization_id', organizationId);

            // Apply filters
            if (filters.category) {
                query = query.eq('category', filters.category);
            }
            
            if (filters.isActive !== undefined) {
                query = query.eq('is_active', filters.isActive);
            } else {
                query = query.eq('is_active', true); // Default to active templates
            }

            if (filters.search) {
                query = query.or(`name.ilike.%${filters.search}%,content.ilike.%${filters.search}%`);
            }

            const { data: templates, error: templatesError } = await query
                .order('name', { ascending: true });

            if (templatesError) {
                throw new Error(`Failed to retrieve templates: ${templatesError.message}`);
            }

            return templates || [];

        } catch (error) {
            console.error(`[PortalTemplateService] Error getting templates for organization ${organizationId}:`, error);
            throw error;
        }
    }

    /**
     * Create a new SMS template
     * @param {Object} templateData - Template data
     * @param {string} createdBy - User ID who created the template
     * @returns {Promise<Object>} Created template
     */
    async createTemplate(templateData, createdBy) {
        try {
            const { data: template, error: createError } = await this.supabase
                .from('portal_sms_templates')
                .insert({
                    organization_id: templateData.organization_id,
                    name: templateData.name,
                    content: templateData.content,
                    category: templateData.category || 'general',
                    is_active: templateData.is_active !== false, // Default to active
                    created_by: createdBy,
                    created_at: new Date().toISOString()
                })
                .select()
                .single();

            if (createError) {
                throw new Error(`Failed to create template: ${createError.message}`);
            }

            return template;

        } catch (error) {
            console.error(`[PortalTemplateService] Error creating template:`, error);
            throw error;
        }
    }

    /**
     * Update an existing SMS template
     * @param {string} templateId - Template ID
     * @param {Object} updateData - Data to update
     * @param {string} updatedBy - User ID who updated the template
     * @returns {Promise<Object>} Updated template
     */
    async updateTemplate(templateId, updateData, updatedBy) {
        try {
            const updateFields = {
                updated_at: new Date().toISOString()
            };

            if (updateData.name) updateFields.name = updateData.name;
            if (updateData.content) updateFields.content = updateData.content;
            if (updateData.category) updateFields.category = updateData.category;
            if (updateData.is_active !== undefined) updateFields.is_active = updateData.is_active;

            const { data: template, error: updateError } = await this.supabase
                .from('portal_sms_templates')
                .update(updateFields)
                .eq('id', templateId)
                .select()
                .single();

            if (updateError) {
                throw new Error(`Failed to update template: ${updateError.message}`);
            }

            return template;

        } catch (error) {
            console.error(`[PortalTemplateService] Error updating template ${templateId}:`, error);
            throw error;
        }
    }

    /**
     * Delete an SMS template
     * @param {string} templateId - Template ID
     * @param {string} deletedBy - User ID who deleted the template
     * @returns {Promise<boolean>} Success status
     */
    async deleteTemplate(templateId, deletedBy) {
        try {
            // Soft delete by setting is_active to false
            const { error: deleteError } = await this.supabase
                .from('portal_sms_templates')
                .update({
                    is_active: false,
                    updated_at: new Date().toISOString()
                })
                .eq('id', templateId);

            if (deleteError) {
                throw new Error(`Failed to delete template: ${deleteError.message}`);
            }

            return true;

        } catch (error) {
            console.error(`[PortalTemplateService] Error deleting template ${templateId}:`, error);
            throw error;
        }
    }

    /**
     * Get template usage statistics
     * @param {string} organizationId - Organization ID
     * @returns {Promise<Array>} Template usage statistics
     */
    async getTemplateUsageStats(organizationId) {
        try {
            // This would require joining with SMS messages table to get usage stats
            // For now, return basic template info with placeholder usage data
            const templates = await this.getTemplates(organizationId);
            
            return templates.map(template => ({
                ...template,
                usage_count: 0, // TODO: Implement actual usage counting
                last_used: null // TODO: Implement last used tracking
            }));

        } catch (error) {
            console.error(`[PortalTemplateService] Error getting template usage stats for organization ${organizationId}:`, error);
            throw error;
        }
    }

    /**
     * Duplicate a template
     * @param {string} templateId - Template ID to duplicate
     * @param {string} createdBy - User ID who duplicated the template
     * @returns {Promise<Object>} Duplicated template
     */
    async duplicateTemplate(templateId, createdBy) {
        try {
            // Get the original template
            const { data: originalTemplate, error: getError } = await this.supabase
                .from('portal_sms_templates')
                .select('*')
                .eq('id', templateId)
                .single();

            if (getError || !originalTemplate) {
                throw new Error(`Template not found: ${getError?.message || 'Template not found'}`);
            }

            // Create duplicate with modified name
            const duplicateData = {
                organization_id: originalTemplate.organization_id,
                name: `${originalTemplate.name} (Copy)`,
                content: originalTemplate.content,
                category: originalTemplate.category,
                is_active: true
            };

            return await this.createTemplate(duplicateData, createdBy);

        } catch (error) {
            console.error(`[PortalTemplateService] Error duplicating template ${templateId}:`, error);
            throw error;
        }
    }
}

export default PortalTemplateService;