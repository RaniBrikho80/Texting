import express from 'express';
import RoleService from '../services/RoleService.js';
import PermissionService from '../services/PermissionService.js';
import { authenticateToken, requirePermission, requireAnyPermission } from '../../../shared/middleware/auth.js';

const router = express.Router();
const roleService = new RoleService();
const permissionService = new PermissionService();

/**
 * @route GET /api/v1/roles
 * @desc Get all roles for an organization
 * @access Private (Organization members)
 */
router.get('/', authenticateToken, requireAnyPermission(['roles:read', 'roles:read_own']), async (req, res) => {
    try {
        const { organizationId } = req.query;
        const { user } = req;

        // Validate organization ID
        if (!organizationId) {
            return res.status(400).json({
                success: false,
                message: 'Organization ID is required'
            });
        }

        // Get roles for the organization
        const roles = await roleService.getRolesByOrganization(organizationId);

        res.json({
            success: true,
            data: roles,
            message: `Found ${roles.length} roles for organization`
        });

    } catch (error) {
        console.error('[RoleRoutes] Error getting roles:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to retrieve roles',
            error: error.message
        });
    }
});

/**
 * @route GET /api/v1/roles/available-for-organization
 * @desc Get all available roles for an organization (templates + custom roles)
 * @access Private (Master Admin or Organization Admin)
 */
router.get('/available-for-organization', authenticateToken, async (req, res) => {
    try {
        const { organizationId } = req.query;
        const { user } = req;

        // Validate organization ID
        if (!organizationId) {
            return res.status(400).json({
                success: false,
                message: 'Organization ID is required'
            });
        }

        // Check if user is master admin or has permission to view roles
        const isMasterAdmin = user.system_role === 'master_admin';
        if (!isMasterAdmin) {
            const hasPermission = await permissionService.hasPermission(
                user.id,
                organizationId,
                'organization.view'
            );

            if (!hasPermission) {
                return res.status(403).json({
                    success: false,
                    message: 'Insufficient permissions to view roles'
                });
            }
        }

        // Get role templates (system roles)
        const roleTemplates = await roleService.getRoleTemplates();
        
        // Get organization-specific roles
        const organizationRoles = await roleService.getRolesByOrganization(organizationId);

        // Format role templates to match the expected structure
        const formattedTemplates = roleTemplates.map(template => ({
            id: `template_${template.slug}`,
            name: template.name,
            display_name: template.display_name,
            slug: template.slug,
            description: template.description,
            organization_id: null,
            is_template: true,
            template_slug: template.slug,
            created_at: template.created_at,
            updated_at: template.updated_at
        }));

        // Mark organization roles as custom
        const formattedOrgRoles = organizationRoles.map(role => ({
            ...role,
            is_template: false,
            template_slug: role.template_slug || null
        }));

        // Combine both types
        const allRoles = [...formattedTemplates, ...formattedOrgRoles];

        res.json({
            success: true,
            data: {
                templates: formattedTemplates,
                custom_roles: formattedOrgRoles,
                all_roles: allRoles
            },
            message: `Found ${formattedTemplates.length} templates and ${formattedOrgRoles.length} custom roles`
        });

    } catch (error) {
        console.error('[RoleRoutes] Error getting available roles:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to retrieve available roles',
            error: error.message
        });
    }
});

/**
 * @route GET /api/v1/roles/:id
 * @desc Get a specific role by ID
 * @access Private (Organization members)
 */
router.get('/:id', authenticateToken, requireAnyPermission(['roles:read', 'roles:read_own']), async (req, res) => {
    try {
        const { id } = req.params;
        const { organizationId } = req.query;
        const { user } = req;

        // Validate organization ID
        if (!organizationId) {
            return res.status(400).json({
                success: false,
                message: 'Organization ID is required'
            });
        }

        // Get the role
        const role = await roleService.getRoleById(id);

        if (!role) {
            return res.status(404).json({
                success: false,
                message: 'Role not found'
            });
        }

        // Verify role belongs to the organization
        if (role.organization_id !== organizationId && user.system_role !== 'master_admin') {
            return res.status(403).json({
                success: false,
                message: 'Access denied to this role'
            });
        }

        res.json({
            success: true,
            data: role,
            message: 'Role retrieved successfully'
        });

    } catch (error) {
        console.error('[RoleRoutes] Error getting role:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to retrieve role',
            error: error.message
        });
    }
});

/**
 * @route POST /api/v1/roles
 * @desc Create a new role
 * @access Private (Organization members with role management permissions)
 */
router.post('/', authenticateToken, requireAnyPermission(['roles:create', 'roles:create_own']), async (req, res) => {
    try {
        const roleData = req.body;
        const { user } = req;

        // Validate required fields
        const required = ['name', 'display_name', 'organization_id'];
        for (const field of required) {
            if (!roleData[field]) {
                return res.status(400).json({
                    success: false,
                    message: `Missing required field: ${field}`
                });
            }
        }

        // Check if user has permission to create roles (unless master admin)
        if (user.system_role !== 'master_admin') {
            const hasPermission = await permissionService.hasPermission(
                user.id,
                roleData.organization_id,
                'roles.create'
            );

            if (!hasPermission) {
                return res.status(403).json({
                    success: false,
                    message: 'Insufficient permissions to create roles'
                });
            }
        }

        const requestInfo = {
            ip: req.ip,
            userAgent: req.get('User-Agent'),
            method: req.method,
            path: req.path
        };

        const role = await roleService.createRole(roleData, user.id, requestInfo);

        res.status(201).json({
            success: true,
            data: role,
            message: 'Role created successfully'
        });

    } catch (error) {
        console.error('[RoleRoutes] Error creating role:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to create role',
            error: error.message
        });
    }
});

/**
 * @route PUT /api/v1/roles/:id
 * @desc Update a role
 * @access Private (Organization members with role management permissions)
 */
router.put('/:id', authenticateToken, requireAnyPermission(['roles:update', 'roles:update_own']), async (req, res) => {
    try {
        const { id } = req.params;
        const updateData = req.body;
        const { user } = req;

        // Get the existing role to verify ownership
        const existingRole = await roleService.getRoleById(id);
        if (!existingRole) {
            return res.status(404).json({
                success: false,
                message: 'Role not found'
            });
        }

        // Check if user has permission to update roles (unless master admin)
        if (user.system_role !== 'master_admin') {
            const hasPermission = await permissionService.hasPermission(
                user.id,
                existingRole.organization_id,
                'roles.update'
            );

            if (!hasPermission) {
                return res.status(403).json({
                    success: false,
                    message: 'Insufficient permissions to update roles'
                });
            }
        }

        const requestInfo = {
            ip: req.ip,
            userAgent: req.get('User-Agent'),
            method: req.method,
            path: req.path
        };

        const updatedRole = await roleService.updateRole(id, updateData, user.id, requestInfo);

        res.json({
            success: true,
            data: updatedRole,
            message: 'Role updated successfully'
        });

    } catch (error) {
        console.error('[RoleRoutes] Error updating role:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to update role',
            error: error.message
        });
    }
});

/**
 * @route DELETE /api/v1/roles/:id
 * @desc Delete a role
 * @access Private (Organization members with role management permissions)
 */
router.delete('/:id', authenticateToken, requireAnyPermission(['roles:delete', 'roles:delete_own']), async (req, res) => {
    try {
        const { id } = req.params;
        const { user } = req;

        // Get the existing role to verify ownership
        const existingRole = await roleService.getRoleById(id);
        if (!existingRole) {
            return res.status(404).json({
                success: false,
                message: 'Role not found'
            });
        }

        // Check if user has permission to delete roles (unless master admin)
        if (user.system_role !== 'master_admin') {
            const hasPermission = await permissionService.hasPermission(
                user.id,
                existingRole.organization_id,
                'roles.delete'
            );

            if (!hasPermission) {
                return res.status(403).json({
                    success: false,
                    message: 'Insufficient permissions to delete roles'
                });
            }
        }

        const requestInfo = {
            ip: req.ip,
            userAgent: req.get('User-Agent'),
            method: req.method,
            path: req.path
        };

        await roleService.deleteRole(id, user.id, requestInfo);

        res.json({
            success: true,
            message: 'Role deleted successfully'
        });

    } catch (error) {
        console.error('[RoleRoutes] Error deleting role:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to delete role',
            error: error.message
        });
    }
});

/**
 * @route POST /api/v1/roles/:id/permissions
 * @desc Assign permissions to a role
 * @access Private (Organization members with role management permissions)
 */
router.post('/:id/permissions', authenticateToken, requireAnyPermission(['roles:manage_permissions', 'roles:manage_permissions_own']), async (req, res) => {
    try {
        const { id } = req.params;
        const { permissionIds } = req.body;
        const { user } = req;

        // Validate permission IDs
        if (!Array.isArray(permissionIds) || permissionIds.length === 0) {
            return res.status(400).json({
                success: false,
                message: 'Permission IDs array is required'
            });
        }

        // Get the existing role to verify ownership
        const existingRole = await roleService.getRoleById(id);
        if (!existingRole) {
            return res.status(404).json({
                success: false,
                message: 'Role not found'
            });
        }

        // Check if user has permission to manage role permissions (unless master admin)
        if (user.system_role !== 'master_admin') {
            const hasPermission = await permissionService.hasPermission(
                user.id,
                existingRole.organization_id,
                'roles.manage_permissions'
            );

            if (!hasPermission) {
                return res.status(403).json({
                    success: false,
                    message: 'Insufficient permissions to manage role permissions'
                });
            }
        }

        const requestInfo = {
            ip: req.ip,
            userAgent: req.get('User-Agent'),
            method: req.method,
            path: req.path
        };

        await roleService.assignPermissionsToRole(id, permissionIds, user.id, requestInfo);

        res.json({
            success: true,
            message: `${permissionIds.length} permissions assigned to role successfully`
        });

    } catch (error) {
        console.error('[RoleRoutes] Error assigning permissions to role:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to assign permissions to role',
            error: error.message
        });
    }
});

/**
 * @route DELETE /api/v1/roles/:id/permissions/:permissionId
 * @desc Remove a permission from a role
 * @access Private (Organization members with role management permissions)
 */
router.delete('/:id/permissions/:permissionId', authenticateToken, requireAnyPermission(['roles:manage_permissions', 'roles:manage_permissions_own']), async (req, res) => {
    try {
        const { id, permissionId } = req.params;
        const { user } = req;

        // Get the existing role to verify ownership
        const existingRole = await roleService.getRoleById(id);
        if (!existingRole) {
            return res.status(404).json({
                success: false,
                message: 'Role not found'
            });
        }

        // Check if user has permission to manage role permissions (unless master admin)
        if (user.system_role !== 'master_admin') {
            const hasPermission = await permissionService.hasPermission(
                user.id,
                existingRole.organization_id,
                'roles.manage_permissions'
            );

            if (!hasPermission) {
                return res.status(403).json({
                    success: false,
                    message: 'Insufficient permissions to manage role permissions'
                });
            }
        }

        const requestInfo = {
            ip: req.ip,
            userAgent: req.get('User-Agent'),
            method: req.method,
            path: req.path
        };

        await roleService.removePermissionFromRole(id, permissionId, user.id, requestInfo);

        res.json({
            success: true,
            message: 'Permission removed from role successfully'
        });

    } catch (error) {
        console.error('[RoleRoutes] Error removing permission from role:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to remove permission from role',
            error: error.message
        });
    }
});

/**
 * @route POST /api/v1/roles/:id/users
 * @desc Assign a user to a role
 * @access Private (Organization members with user management permissions)
 */
router.post('/:id/users', authenticateToken, requireAnyPermission(['roles:assign_users', 'roles:assign_users_own']), async (req, res) => {
    try {
        const { id } = req.params;
        const { userId, expiresAt } = req.body;
        const { user } = req;

        // Validate user ID
        if (!userId) {
            return res.status(400).json({
                success: false,
                message: 'User ID is required'
            });
        }

        // Get the existing role to verify ownership
        const existingRole = await roleService.getRoleById(id);
        if (!existingRole) {
            return res.status(404).json({
                success: false,
                message: 'Role not found'
            });
        }

        // Check if user has permission to assign users to roles (unless master admin)
        if (user.system_role !== 'master_admin') {
            const hasPermission = await permissionService.hasPermission(
                user.id,
                existingRole.organization_id,
                'users.assign_roles'
            );

            if (!hasPermission) {
                return res.status(403).json({
                    success: false,
                    message: 'Insufficient permissions to assign users to roles'
                });
            }
        }

        const requestInfo = {
            ip: req.ip,
            userAgent: req.get('User-Agent'),
            method: req.method,
            path: req.path
        };

        await roleService.assignUserToRole(userId, id, user.id, expiresAt, requestInfo);

        res.json({
            success: true,
            message: 'User assigned to role successfully'
        });

    } catch (error) {
        console.error('[RoleRoutes] Error assigning user to role:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to assign user to role',
            error: error.message
        });
    }
});

/**
 * @route DELETE /api/v1/roles/:id/users/:userId
 * @desc Remove a user from a role
 * @access Private (Organization members with user management permissions)
 */
router.delete('/:id/users/:userId', authenticateToken, requireAnyPermission(['roles:assign_users', 'roles:assign_users_own']), async (req, res) => {
    try {
        const { id, userId } = req.params;
        const { user } = req;

        // Get the existing role to verify ownership
        const existingRole = await roleService.getRoleById(id);
        if (!existingRole) {
            return res.status(404).json({
                success: false,
                message: 'Role not found'
            });
        }

        // Check if user has permission to remove users from roles (unless master admin)
        if (user.system_role !== 'master_admin') {
            const hasPermission = await permissionService.hasPermission(
                user.id,
                existingRole.organization_id,
                'users.assign_roles'
            );

            if (!hasPermission) {
                return res.status(403).json({
                    success: false,
                    message: 'Insufficient permissions to remove users from roles'
                });
            }
        }

        const requestInfo = {
            ip: req.ip,
            userAgent: req.get('User-Agent'),
            method: req.method,
            path: req.path
        };

        await roleService.removeUserFromRole(userId, id, user.id, requestInfo);

        res.json({
            success: true,
            message: 'User removed from role successfully'
        });

    } catch (error) {
        console.error('[RoleRoutes] Error removing user from role:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to remove user from role',
            error: error.message
        });
    }
});

/**
 * @route GET /api/v1/roles/templates
 * @desc Get available role templates
 * @access Private (Authenticated users)
 */
router.get('/templates', authenticateToken, async (req, res) => {
    try {
        const templates = await roleService.getRoleTemplates();

        res.json({
            success: true,
            data: templates,
            message: `Found ${templates.length} role templates`
        });

    } catch (error) {
        console.error('[RoleRoutes] Error getting role templates:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to retrieve role templates',
            error: error.message
        });
    }
});

/**
 * @route POST /api/v1/roles/from-template
 * @desc Create a role from a template
 * @access Private (Organization members with role management permissions)
 */
router.post('/from-template', authenticateToken, requireAnyPermission(['roles:create', 'roles:create_own']), async (req, res) => {
    try {
        const { templateName, organizationId, customizations } = req.body;
        const { user } = req;

        // Validate required fields
        if (!templateName || !organizationId) {
            return res.status(400).json({
                success: false,
                message: 'Template name and organization ID are required'
            });
        }

        // Check if user has permission to create roles (unless master admin)
        if (user.system_role !== 'master_admin') {
            const hasPermission = await permissionService.hasPermission(
                user.id,
                organizationId,
                'roles.create'
            );

            if (!hasPermission) {
                return res.status(403).json({
                    success: false,
                    message: 'Insufficient permissions to create roles'
                });
            }
        }

        const requestInfo = {
            ip: req.ip,
            userAgent: req.get('User-Agent'),
            method: req.method,
            path: req.path
        };

        const role = await roleService.createRoleFromTemplate(
            templateName,
            organizationId,
            user.id,
            customizations || {},
            requestInfo
        );

        res.status(201).json({
            success: true,
            data: role,
            message: 'Role created from template successfully'
        });

    } catch (error) {
        console.error('[RoleRoutes] Error creating role from template:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to create role from template',
            error: error.message
        });
    }
});

export default router;