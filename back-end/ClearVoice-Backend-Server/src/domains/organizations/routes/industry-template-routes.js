import express from 'express';
import IndustryTemplateService from '../services/IndustryTemplateService.js';
import { authenticateToken, isMasterAdmin } from '../../../shared/middleware/auth.js';

const router = express.Router();

/**
 * Industry Template Routes
 * Provides API endpoints for managing industry templates
 */

/**
 * GET /api/organizations/industry-templates
 * Get all available industry templates
 * Accessible to: All authenticated users
 */
router.get('/', authenticateToken, async (req, res) => {
    try {
        const templates = await IndustryTemplateService.getAllTemplates();
        
        res.json({
            success: true,
            data: templates,
            message: 'Industry templates retrieved successfully'
        });
    } catch (error) {
        console.error('Error retrieving industry templates:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to retrieve industry templates',
            error: error.message
        });
    }
});

/**
 * GET /api/organizations/industry-templates/:id
 * Get a specific industry template by ID
 * Accessible to: All authenticated users
 */
router.get('/:id', authenticateToken, async (req, res) => {
    try {
        const template = await IndustryTemplateService.getTemplateById(req.params.id);
        
        if (!template) {
            return res.status(404).json({
                success: false,
                message: 'Industry template not found'
            });
        }
        
        res.json({
            success: true,
            data: template,
            message: 'Industry template retrieved successfully'
        });
    } catch (error) {
        console.error('Error retrieving industry template:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to retrieve industry template',
            error: error.message
        });
    }
});

/**
 * GET /api/organizations/industry-templates/slug/:slug
 * Get a specific industry template by slug
 * Accessible to: All authenticated users
 */
router.get('/slug/:slug', authenticateToken, async (req, res) => {
    try {
        const template = await IndustryTemplateService.getTemplateBySlug(req.params.slug);
        
        if (!template) {
            return res.status(404).json({
                success: false,
                message: 'Industry template not found'
            });
        }
        
        res.json({
            success: true,
            data: template,
            message: 'Industry template retrieved successfully'
        });
    } catch (error) {
        console.error('Error retrieving industry template:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to retrieve industry template',
            error: error.message
        });
    }
});

/**
 * POST /api/organizations/industry-templates
 * Create a new industry template
 * Accessible to: Master admins only
 */
router.post('/', authenticateToken, isMasterAdmin, async (req, res) => {
    try {
        const { name, slug, description, category, default_roles } = req.body;
        
        // Validate required fields
        if (!name || !slug || !default_roles) {
            return res.status(400).json({
                success: false,
                message: 'Missing required fields: name, slug, and default_roles are required'
            });
        }
        
        // Validate default_roles is an array
        if (!Array.isArray(default_roles)) {
            return res.status(400).json({
                success: false,
                message: 'default_roles must be an array'
            });
        }
        
        const template = await IndustryTemplateService.createTemplate({
            name,
            slug,
            description,
            category,
            default_roles,
            created_by: req.user.id
        });
        
        res.status(201).json({
            success: true,
            data: template,
            message: 'Industry template created successfully'
        });
    } catch (error) {
        console.error('Error creating industry template:', error);
        
        // Handle duplicate slug error
        if (error.code === '23505' && error.constraint === 'industry_templates_slug_key') {
            return res.status(409).json({
                success: false,
                message: 'Industry template with this slug already exists'
            });
        }
        
        res.status(500).json({
            success: false,
            message: 'Failed to create industry template',
            error: error.message
        });
    }
});

/**
 * PUT /api/organizations/industry-templates/:id
 * Update an existing industry template
 * Accessible to: Master admins only
 */
router.put('/:id', authenticateToken, isMasterAdmin, async (req, res) => {
    try {
        const { name, description, category, default_roles, is_active } = req.body;
        
        const updateData = {};
        if (name !== undefined) updateData.name = name;
        if (description !== undefined) updateData.description = description;
        if (category !== undefined) updateData.category = category;
        if (default_roles !== undefined) {
            if (!Array.isArray(default_roles)) {
                return res.status(400).json({
                    success: false,
                    message: 'default_roles must be an array'
                });
            }
            updateData.default_roles = default_roles;
        }
        if (is_active !== undefined) updateData.is_active = is_active;
        updateData.updated_by = req.user.id;
        
        const template = await IndustryTemplateService.updateTemplate(req.params.id, updateData);
        
        if (!template) {
            return res.status(404).json({
                success: false,
                message: 'Industry template not found'
            });
        }
        
        res.json({
            success: true,
            data: template,
            message: 'Industry template updated successfully'
        });
    } catch (error) {
        console.error('Error updating industry template:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to update industry template',
            error: error.message
        });
    }
});

/**
 * DELETE /api/organizations/industry-templates/:id
 * Delete an industry template (soft delete)
 * Accessible to: Master admins only
 */
router.delete('/:id', authenticateToken, isMasterAdmin, async (req, res) => {
    try {
        const success = await IndustryTemplateService.deleteTemplate(req.params.id);
        
        if (!success) {
            return res.status(404).json({
                success: false,
                message: 'Industry template not found'
            });
        }
        
        res.json({
            success: true,
            message: 'Industry template deleted successfully'
        });
    } catch (error) {
        console.error('Error deleting industry template:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to delete industry template',
            error: error.message
        });
    }
});

/**
 * POST /api/organizations/industry-templates/:id/apply/:organizationId
 * Apply an industry template to an organization
 * Accessible to: Master admins and organization admins
 */
router.post('/:id/apply/:organizationId', authenticateToken, async (req, res) => {
    try {
        // Check if user has permission for this organization
        const hasPermission = req.user.system_role === 'master_admin' || 
                            await IndustryTemplateService.userCanManageOrganization(req.user.id, req.params.organizationId);
        
        if (!hasPermission) {
            return res.status(403).json({
                success: false,
                message: 'Insufficient permissions to apply template to this organization'
            });
        }
        
        const result = await IndustryTemplateService.applyTemplateToOrganization(
            req.params.id, 
            req.params.organizationId,
            req.user.id
        );
        
        res.json({
            success: true,
            data: result,
            message: 'Industry template applied to organization successfully'
        });
    } catch (error) {
        console.error('Error applying industry template:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to apply industry template',
            error: error.message
        });
    }
});

/**
 * GET /api/organizations/industry-templates/categories
 * Get all unique template categories
 * Accessible to: All authenticated users
 */
router.get('/meta/categories', authenticateToken, async (req, res) => {
    try {
        const categories = await IndustryTemplateService.getTemplateCategories();
        
        res.json({
            success: true,
            data: categories,
            message: 'Template categories retrieved successfully'
        });
    } catch (error) {
        console.error('Error retrieving template categories:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to retrieve template categories',
            error: error.message
        });
    }
});

export default router;