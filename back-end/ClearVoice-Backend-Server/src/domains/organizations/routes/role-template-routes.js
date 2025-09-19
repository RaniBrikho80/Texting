import express from 'express';
import RoleTemplateService from '../services/RoleTemplateService.js';
import RBACService from '../services/RBACService.js';
import { authenticateToken } from '../../../shared/middleware/auth.js';
import { requirePermission } from '../../../shared/middleware/rbac.js';

const router = express.Router();
const roleTemplateService = new RoleTemplateService();
const rbacService = new RBACService();

// ============================================================================
// ROLE TEMPLATE ROUTES
// ============================================================================

/**
 * GET /api/v1/role-templates
 * Get all available role templates
 */
router.get('/', authenticateToken, async (req, res) => {
    try {
        // Get organization ID from header or query params
        const organizationId = req.headers['x-organization-id'] || req.query.organizationId;
        console.log('[RoleTemplateRoutes] Getting role templates for organization:', organizationId);

        const templates = await roleTemplateService.getRoleTemplates(organizationId);

        res.json({
            success: true,
            data: templates,
            message: `Found ${templates.length} role templates`
        });

    } catch (error) {
        console.error('[RoleTemplateRoutes] Failed to get role templates:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to get role templates',
            error: error.message
        });
    }
});

/**
 * GET /api/v1/role-templates/:templateId
 * Get a specific role template with permissions
 */
router.get('/:templateId', authenticateToken, async (req, res) => {
    try {
        const { templateId } = req.params;
        console.log(`[RoleTemplateRoutes] Getting role template ${templateId}`);

        const template = await roleTemplateService.getRoleTemplate(templateId);

        res.json({
            success: true,
            data: template,
            message: 'Role template retrieved successfully'
        });

    } catch (error) {
        console.error(`[RoleTemplateRoutes] Failed to get role template:`, error);
        res.status(404).json({
            success: false,
            message: 'Role template not found',
            error: error.message
        });
    }
});

/**
 * POST /api/v1/role-templates/:templateId/clone
 * Clone a role template for an organization
 */
router.post('/:templateId/clone', 
    authenticateToken, 
    requirePermission('role_create'),
    async (req, res) => {
        try {
            const { templateId } = req.params;
            const { 
                organization_id, 
                custom_name, 
                custom_description, 
                custom_permissions 
            } = req.body;
            const userId = req.user.id;

            console.log(`[RoleTemplateRoutes] Cloning template ${templateId} for organization ${organization_id}`);

            // Validate organization access
            const hasOrgAccess = await rbacService.checkOrganizationAccess(userId, organization_id);
            if (!hasOrgAccess) {
                return res.status(403).json({
                    success: false,
                    message: 'Access denied to organization'
                });
            }

            // Clone the template
            const newRole = await roleTemplateService.cloneRoleTemplate(
                templateId,
                organization_id,
                custom_name,
                custom_description,
                userId,
                custom_permissions
            );

            res.status(201).json({
                success: true,
                data: newRole,
                message: 'Role template cloned successfully'
            });

        } catch (error) {
            console.error(`[RoleTemplateRoutes] Failed to clone role template:`, error);
            res.status(400).json({
                success: false,
                message: 'Failed to clone role template',
                error: error.message
            });
        }
    }
);

// ============================================================================
// CUSTOM ROLE MANAGEMENT ROUTES
// ============================================================================

/**
 * POST /api/v1/role-templates/custom
 * Create a custom role from scratch
 */
router.post('/custom',
    authenticateToken,
    requirePermission('role_create'),
    async (req, res) => {
        try {
            const {
                organization_id,
                name,
                description,
                slug,
                is_default,
                permission_ids
            } = req.body;
            const userId = req.user.id;

            console.log(`[RoleTemplateRoutes] Creating custom role "${name}" for organization ${organization_id}`);

            // Validate organization access
            const hasOrgAccess = await rbacService.checkOrganizationAccess(userId, organization_id);
            if (!hasOrgAccess) {
                return res.status(403).json({
                    success: false,
                    message: 'Access denied to organization'
                });
            }

            // Validate required fields
            if (!name || !organization_id) {
                return res.status(400).json({
                    success: false,
                    message: 'Role name and organization ID are required'
                });
            }

            // Create custom role
            const roleData = {
                organization_id,
                name,
                description,
                slug,
                is_default
            };

            const newRole = await roleTemplateService.createCustomRole(
                roleData,
                userId,
                permission_ids || []
            );

            res.status(201).json({
                success: true,
                data: newRole,
                message: 'Custom role created successfully'
            });

        } catch (error) {
            console.error(`[RoleTemplateRoutes] Failed to create custom role:`, error);
            res.status(400).json({
                success: false,
                message: 'Failed to create custom role',
                error: error.message
            });
        }
    }
);

/**
 * PUT /api/v1/role-templates/roles/:roleId/permissions
 * Bulk assign permissions to a role
 */
router.put('/roles/:roleId/permissions',
    authenticateToken,
    requirePermission('role_update'),
    async (req, res) => {
        try {
            const { roleId } = req.params;
            const { permission_ids } = req.body;
            const userId = req.user.id;

            console.log(`[RoleTemplateRoutes] Bulk updating permissions for role ${roleId}`);

            // Validate permission_ids is an array
            if (!Array.isArray(permission_ids)) {
                return res.status(400).json({
                    success: false,
                    message: 'permission_ids must be an array'
                });
            }

            // Check if user has access to modify this role
            const { data: role } = await roleTemplateService.supabase
                .from('roles')
                .select('organization_id')
                .eq('id', roleId)
                .single();

            if (!role) {
                return res.status(404).json({
                    success: false,
                    message: 'Role not found'
                });
            }

            const hasOrgAccess = await rbacService.checkOrganizationAccess(userId, role.organization_id);
            if (!hasOrgAccess) {
                return res.status(403).json({
                    success: false,
                    message: 'Access denied to modify this role'
                });
            }

            // Bulk assign permissions
            await roleTemplateService.bulkAssignPermissions(roleId, permission_ids, userId);

            res.json({
                success: true,
                message: 'Role permissions updated successfully'
            });

        } catch (error) {
            console.error(`[RoleTemplateRoutes] Failed to bulk assign permissions:`, error);
            res.status(400).json({
                success: false,
                message: 'Failed to update role permissions',
                error: error.message
            });
        }
    }
);

/**
 * GET /api/v1/role-templates/organizations/:organizationId/roles
 * Get organization roles with template information
 */
router.get('/organizations/:organizationId/roles',
    authenticateToken,
    async (req, res) => {
        try {
            const { organizationId } = req.params;
            const userId = req.user.id;

            console.log(`[RoleTemplateRoutes] Getting roles for organization ${organizationId}`);

            // Validate organization access
            const hasOrgAccess = await rbacService.checkOrganizationAccess(userId, organizationId);
            if (!hasOrgAccess) {
                return res.status(403).json({
                    success: false,
                    message: 'Access denied to organization'
                });
            }

            const roles = await roleTemplateService.getOrganizationRolesWithTemplates(organizationId);

            res.json({
                success: true,
                data: roles,
                message: `Found ${roles.length} roles for organization`
            });

        } catch (error) {
            console.error(`[RoleTemplateRoutes] Failed to get organization roles:`, error);
            res.status(500).json({
                success: false,
                message: 'Failed to get organization roles',
                error: error.message
            });
        }
    }
);

// ============================================================================
// ROLE VALIDATION ROUTES
// ============================================================================

/**
 * POST /api/v1/role-templates/validate-slug
 * Check if a role slug is available in an organization
 */
router.post('/validate-slug',
    authenticateToken,
    async (req, res) => {
        try {
            const { organization_id, slug } = req.body;
            const userId = req.user.id;

            console.log(`[RoleTemplateRoutes] Validating slug "${slug}" for organization ${organization_id}`);

            // Validate organization access
            const hasOrgAccess = await rbacService.checkOrganizationAccess(userId, organization_id);
            if (!hasOrgAccess) {
                return res.status(403).json({
                    success: false,
                    message: 'Access denied to organization'
                });
            }

            const isTaken = await roleTemplateService.isSlugTaken(organization_id, slug);

            res.json({
                success: true,
                data: {
                    slug,
                    is_available: !isTaken,
                    is_taken: isTaken
                },
                message: isTaken ? 'Slug is already taken' : 'Slug is available'
            });

        } catch (error) {
            console.error(`[RoleTemplateRoutes] Failed to validate slug:`, error);
            res.status(500).json({
                success: false,
                message: 'Failed to validate slug',
                error: error.message
            });
        }
    }
);

// ============================================================================
// ROLE ANALYTICS ROUTES
// ============================================================================

/**
 * GET /api/v1/role-templates/organizations/:organizationId/analytics
 * Get role usage analytics for an organization
 */
router.get('/organizations/:organizationId/analytics',
    authenticateToken,
    requirePermission('organization_view'),
    async (req, res) => {
        try {
            const { organizationId } = req.params;
            const userId = req.user.id;

            console.log(`[RoleTemplateRoutes] Getting role analytics for organization ${organizationId}`);

            // Validate organization access
            const hasOrgAccess = await rbacService.checkOrganizationAccess(userId, organizationId);
            if (!hasOrgAccess) {
                return res.status(403).json({
                    success: false,
                    message: 'Access denied to organization'
                });
            }

            // Get role analytics
            const { data: roleStats, error } = await roleTemplateService.supabase
                .from('roles')
                .select(`
                    id,
                    name,
                    slug,
                    is_system_template,
                    cloned_from_template,
                    created_at,
                    user_roles!inner(
                        user_id,
                        is_active,
                        assigned_at
                    )
                `)
                .eq('organization_id', organizationId)
                .eq('is_active', true);

            if (error) {
                throw new Error(`Failed to fetch role analytics: ${error.message}`);
            }

            // Process analytics data
            const analytics = {
                total_roles: roleStats.length,
                custom_roles: roleStats.filter(r => !r.is_system_template).length,
                template_based_roles: roleStats.filter(r => r.cloned_from_template).length,
                roles_with_users: roleStats.filter(r => r.user_roles.length > 0).length,
                total_role_assignments: roleStats.reduce((sum, r) => sum + r.user_roles.length, 0),
                role_usage: roleStats.map(role => ({
                    role_id: role.id,
                    role_name: role.name,
                    role_slug: role.slug,
                    display_name: role.name,
                    is_custom: !role.is_system_template,
                    is_template_based: !!role.cloned_from_template,
                    active_users: role.user_roles.filter(ur => ur.is_active).length,
                    total_assignments: role.user_roles.length,
                    created_at: role.created_at
                }))
            };

            res.json({
                success: true,
                data: analytics,
                message: 'Role analytics retrieved successfully'
            });

        } catch (error) {
            console.error(`[RoleTemplateRoutes] Failed to get role analytics:`, error);
            res.status(500).json({
                success: false,
                message: 'Failed to get role analytics',
                error: error.message
            });
        }
    }
);

export default router;