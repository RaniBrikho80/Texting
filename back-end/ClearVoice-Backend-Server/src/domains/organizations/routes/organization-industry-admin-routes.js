// organization-industry-admin-routes.js
// Admin API endpoints for managing organization industries
// Base Path: /api/v1/admin/organizations

import express from 'express';
import { createClient } from '@supabase/supabase-js';
import { v4 as uuidv4, validate as uuidValidate } from 'uuid';
import { authenticateToken, requirePermission, requireAnyPermission } from '../../../shared/middleware/auth.js';
import {
  requireApprovedOrganization,
  allowPendingOrganization,
  organizationApprovalContext
} from '../../../shared/middleware/organization.js';
import { validateRequest } from '../../../shared/middleware/validation.js';
import OrganizationIndustryAdminService from '../services/OrganizationIndustryAdminService.js';
import { logInfo, logError, logWarn } from '../../../shared/logger.js';

// --- Helper function for error responses ---
const handleError = (res, error, message = 'An error occurred', statusCode = 500) => {
    logError('OrganizationIndustryAdminRoutes', message, { error: error.message });
    
    if (error && error.message && (error.status || error.statusCode)) {
        return res.status(error.status || error.statusCode).json({ 
            message: error.message, 
            error: error.details || error.message 
        });
    }
    
    if (error && error.code && error.details) {
        let httpStatus = statusCode;
        if (error.code === '23505') httpStatus = 409; // unique_violation
        else if (error.code === '23503') httpStatus = 400; // foreign_key_violation
        else if (error.code === 'PGRST116') httpStatus = 404; // Row not found
        
        return res.status(httpStatus).json({ 
            message: error.message || message, 
            error: error.details, 
            code: error.code 
        });
    }
    
    return res.status(statusCode).json({ 
        message, 
        error: error ? String(error) : 'Unknown error' 
    });
};

// --- Input validation schemas ---
const industryChangeSchema = {
    industry: {
        required: true,
        type: 'string',
        minLength: 2,
        maxLength: 50,
        pattern: /^[a-z_]+$/,
        description: 'Industry key (lowercase with underscores)'
    },
    force: {
        required: false,
        type: 'boolean',
        description: 'Force change despite compatibility warnings'
    },
    migrateRoles: {
        required: false,
        type: 'boolean',
        default: true,
        description: 'Whether to migrate roles to new industry'
    },
    preserveCustomizations: {
        required: false,
        type: 'boolean',
        default: false,
        description: 'Preserve custom prompts and settings'
    }
};

const router = express.Router();

// Initialize service
const industryAdminService = new OrganizationIndustryAdminService();

/**
 * @route PUT /api/v1/admin/organizations/:orgId/industry
 * @description Change organization industry
 * @access System Admin or Organization Admin
 */
router.put('/:orgId/industry',
    authenticateToken,
    requireAnyPermission(['organizations:manage_industry', 'organizations:update', 'system:admin']),
    async (req, res) => {
        const { orgId } = req.params;
        const { industry, force = false, migrateRoles = true, preserveCustomizations = false } = req.body;
        const adminUserId = req.user?.id;

        // Validate organization ID format
        if (!uuidValidate(orgId)) {
            return res.status(400).json({
                error: 'Invalid organization ID format.'
            });
        }

        // Validate required fields
        if (!industry) {
            return res.status(400).json({
                error: 'Industry is required.'
            });
        }

        // Validate industry format
        if (typeof industry !== 'string' || !/^[a-z_]+$/.test(industry)) {
            return res.status(400).json({
                error: 'Industry must be a lowercase string with underscores only.'
            });
        }

        try {
            logInfo('OrganizationIndustryAdminRoutes', 'Industry change requested', {
                orgId,
                industry,
                adminUserId,
                options: { force, migrateRoles, preserveCustomizations }
            });

            // Change organization industry
            const result = await industryAdminService.changeOrganizationIndustry(
                orgId,
                industry,
                adminUserId,
                {
                    force,
                    migrateRoles,
                    preserveCustomizations
                }
            );

            if (!result.success) {
                // Industry change requires force or has conflicts
                return res.status(409).json({
                    message: result.message,
                    requires_force: result.requiresForce,
                    conflicts: result.conflicts,
                    warnings: result.warnings,
                    can_force: true
                });
            }

            // Success response
            res.status(200).json({
                message: 'Organization industry changed successfully',
                organization_id: orgId,
                from_industry: result.fromIndustry,
                to_industry: result.toIndustry,
                steps_completed: Object.keys(result.steps),
                warnings: result.warnings,
                backup: result.backup,
                timestamp: result.timestamp
            });

        } catch (error) {
            handleError(res, error, 'Failed to change organization industry', 500);
        }
    }
);

/**
 * @route GET /api/v1/admin/organizations/:orgId/industry-options
 * @description Get available industries for organization
 * @access System Admin or Organization Admin
 */
router.get('/:orgId/industry-options',
    authenticateToken,
    requireAnyPermission(['organizations:read_industry', 'organizations:read', 'system:admin']),
    async (req, res) => {
        const { orgId } = req.params;

        // Validate organization ID format
        if (!uuidValidate(orgId)) {
            return res.status(400).json({ 
                error: 'Invalid organization ID format.' 
            });
        }

        try {
            logInfo('OrganizationIndustryAdminRoutes', 'Getting industry options', { orgId });

            const industryOptions = await industryAdminService.getAvailableIndustries(orgId);

            res.status(200).json({
                organization_id: orgId,
                current_industry: industryOptions.current_industry,
                available_industries: industryOptions.available_industries,
                total_available: industryOptions.total_available,
                can_change_industry: true, // Could be determined by permissions
                generated_at: new Date().toISOString()
            });

        } catch (error) {
            handleError(res, error, 'Failed to get industry options', 500);
        }
    }
);

/**
 * @route POST /api/v1/admin/organizations/:orgId/industry/validate
 * @description Validate industry change requirements
 * @access System Admin or Organization Admin
 */
router.post('/:orgId/industry/validate',
    authenticateToken,
    requireAnyPermission(['organizations:manage_industry', 'organizations:read', 'system:admin']),
    async (req, res) => {
        const { orgId } = req.params;
        const { industry } = req.body;
        const adminUserId = req.user?.id;

        // Validate organization ID format
        if (!uuidValidate(orgId)) {
            return res.status(400).json({ 
                error: 'Invalid organization ID format.' 
            });
        }

        // Validate required fields
        if (!industry) {
            return res.status(400).json({ 
                error: 'Target industry is required for validation.' 
            });
        }

        try {
            logInfo('OrganizationIndustryAdminRoutes', 'Validating industry change', {
                orgId,
                industry,
                adminUserId
            });

            const validation = await industryAdminService.validateIndustryChangeRequirements(
                orgId,
                industry,
                adminUserId
            );

            res.status(200).json({
                organization_id: orgId,
                target_industry: industry,
                validation_result: validation,
                validated_at: new Date().toISOString(),
                validated_by: adminUserId
            });

        } catch (error) {
            handleError(res, error, 'Failed to validate industry change requirements', 500);
        }
    }
);

/**
 * @route GET /api/v1/admin/organizations/industry-statistics
 * @description Get industry distribution statistics
 * @access System Admin
 */
router.get('/industry-statistics',
    authenticateToken,
    requirePermission('system:admin'),
    async (req, res) => {
        try {
            logInfo('OrganizationIndustryAdminRoutes', 'Getting industry statistics');

            const statistics = await industryAdminService.getIndustryStatistics();

            res.status(200).json({
                statistics,
                report_type: 'industry_distribution',
                generated_at: statistics.generated_at,
                generated_by: req.user?.id
            });

        } catch (error) {
            handleError(res, error, 'Failed to get industry statistics', 500);
        }
    }
);

/**
 * @route GET /api/v1/admin/organizations/:orgId/industry/dependencies
 * @description Check dependencies that might be affected by industry change
 * @access System Admin or Organization Admin
 */
router.get('/:orgId/industry/dependencies',
    authenticateToken,
    requireAnyPermission(['organizations:manage_industry', 'organizations:read', 'system:admin']),
    async (req, res) => {
        const { orgId } = req.params;

        // Validate organization ID format
        if (!uuidValidate(orgId)) {
            return res.status(400).json({ 
                error: 'Invalid organization ID format.' 
            });
        }

        try {
            logInfo('OrganizationIndustryAdminRoutes', 'Checking industry change dependencies', { orgId });

            const dependencies = await industryAdminService.checkActiveDependencies(orgId);

            res.status(200).json({
                organization_id: orgId,
                dependencies: dependencies.dependencies,
                can_proceed: dependencies.canProceed,
                warnings: dependencies.warnings,
                estimated_downtime: dependencies.estimatedDowntime,
                checked_at: new Date().toISOString()
            });

        } catch (error) {
            handleError(res, error, 'Failed to check dependencies', 500);
        }
    }
);

/**
 * @route GET /api/v1/admin/organizations/:orgId/industry/compatibility/:targetIndustry
 * @description Check compatibility between current and target industry
 * @access System Admin or Organization Admin
 */
router.get('/:orgId/industry/compatibility/:targetIndustry',
    authenticateToken,
    requireAnyPermission(['organizations:manage_industry', 'organizations:read', 'system:admin']),
    async (req, res) => {
        const { orgId, targetIndustry } = req.params;

        // Validate organization ID format
        if (!uuidValidate(orgId)) {
            return res.status(400).json({ 
                error: 'Invalid organization ID format.' 
            });
        }

        try {
            logInfo('OrganizationIndustryAdminRoutes', 'Checking industry compatibility', {
                orgId,
                targetIndustry
            });

            // Get current industry
            const supabase = createClient(
                process.env.SUPABASE_URL,
                process.env.SUPABASE_SERVICE_ROLE_KEY
            );

            const { data: org, error: orgError } = await supabase
                .from('organizations')
                .select('industry')
                .eq('id', orgId)
                .single();

            if (orgError || !org) {
                return res.status(404).json({ error: 'Organization not found' });
            }

            const compatibility = await industryAdminService.checkIndustryCompatibility(
                orgId,
                org.industry,
                targetIndustry
            );

            res.status(200).json({
                organization_id: orgId,
                current_industry: org.industry,
                target_industry: targetIndustry,
                compatibility_result: compatibility,
                checked_at: new Date().toISOString()
            });

        } catch (error) {
            handleError(res, error, 'Failed to check industry compatibility', 500);
        }
    }
);

/**
 * @route POST /api/v1/admin/organizations/:orgId/industry/backup
 * @description Create backup before industry change
 * @access System Admin or Organization Admin
 */
router.post('/:orgId/industry/backup',
    authenticateToken,
    requireAnyPermission(['organizations:manage_industry', 'organizations:update', 'system:admin']),
    async (req, res) => {
        const { orgId } = req.params;
        const adminUserId = req.user?.id;

        // Validate organization ID format
        if (!uuidValidate(orgId)) {
            return res.status(400).json({ 
                error: 'Invalid organization ID format.' 
            });
        }

        try {
            logInfo('OrganizationIndustryAdminRoutes', 'Creating industry change backup', {
                orgId,
                adminUserId
            });

            // Get current industry
            const supabase = createClient(
                process.env.SUPABASE_URL,
                process.env.SUPABASE_SERVICE_ROLE_KEY
            );

            const { data: org, error: orgError } = await supabase
                .from('organizations')
                .select('industry')
                .eq('id', orgId)
                .single();

            if (orgError || !org) {
                return res.status(404).json({ error: 'Organization not found' });
            }

            const backup = await industryAdminService.createConfigurationBackup(
                orgId,
                org.industry
            );

            res.status(201).json({
                message: 'Configuration backup created successfully',
                organization_id: orgId,
                backup: {
                    id: backup.id,
                    item_count: backup.itemCount,
                    created_at: backup.timestamp,
                    can_restore: true
                },
                created_by: adminUserId
            });

        } catch (error) {
            handleError(res, error, 'Failed to create backup', 500);
        }
    }
);

/**
 * @route GET /api/v1/admin/organizations/industries/templates
 * @description Get all available industry templates with details
 * @access System Admin or Organization Admin
 */
router.get('/industries/templates',
    authenticateToken,
    requireAnyPermission(['organizations:read_industry', 'organizations:read', 'system:admin']),
    async (req, res) => {
        try {
            logInfo('OrganizationIndustryAdminRoutes', 'Getting industry templates');

            const industryOptions = await industryAdminService.getAvailableIndustries('global');

            res.status(200).json({
                available_industries: industryOptions.available_industries,
                total_available: industryOptions.total_available,
                templates_loaded: true,
                generated_at: new Date().toISOString()
            });

        } catch (error) {
            handleError(res, error, 'Failed to get industry templates', 500);
        }
    }
);

export default router;