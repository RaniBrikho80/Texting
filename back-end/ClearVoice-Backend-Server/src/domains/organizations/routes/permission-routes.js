import express from 'express';
import PermissionService from '../services/PermissionService.js';
import RoleService from '../services/RoleService.js';
import { authenticateToken, requirePermission, requireAnyPermission } from '../../../shared/middleware/auth.js';

const router = express.Router();
const permissionService = new PermissionService();
const roleService = new RoleService();

/**
 * @route GET /api/v1/permissions
 * @desc Get all available permissions
 * @access Private (Authenticated users)
 */
router.get('/', authenticateToken, async (req, res) => {
    try {
        const { category, scope, action } = req.query;

        // Build filters from query parameters
        const filters = {};
        if (category) filters.category = category;
        if (scope) filters.scope = scope;
        if (action) filters.action = action;

        const permissions = await permissionService.getAllPermissions(filters);

        res.json({
            success: true,
            data: permissions,
            message: `Found ${permissions.length} permissions`
        });

    } catch (error) {
        console.error('[PermissionRoutes] Error getting permissions:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to retrieve permissions',
            error: error.message
        });
    }
});

/**
 * @route GET /api/v1/permissions/categories
 * @desc Get all permission categories
 * @access Private (Authenticated users)
 */
router.get('/categories', authenticateToken, async (req, res) => {
    try {
        const categories = await permissionService.getPermissionCategories();

        res.json({
            success: true,
            data: categories,
            message: `Found ${categories.length} permission categories`
        });

    } catch (error) {
        console.error('[PermissionRoutes] Error getting permission categories:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to retrieve permission categories',
            error: error.message
        });
    }
});

/**
 * @route GET /api/v1/permissions/category/:category
 * @desc Get permissions by category
 * @access Private (Authenticated users)
 */
router.get('/category/:category', authenticateToken, async (req, res) => {
    try {
        const { category } = req.params;

        const permissions = await permissionService.getPermissionsByCategory(category);

        res.json({
            success: true,
            data: permissions,
            message: `Found ${permissions.length} permissions in category ${category}`
        });

    } catch (error) {
        console.error('[PermissionRoutes] Error getting permissions by category:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to retrieve permissions by category',
            error: error.message
        });
    }
});

/**
 * @route POST /api/v1/permissions/check
 * @desc Check if user has specific permissions
 * @access Private (Organization members)
 */
router.post('/check', authenticateToken, requireAnyPermission(['permissions:check', 'permissions:check_own']), async (req, res) => {
    try {
        const { organizationId, permissions, userId, context } = req.body;
        const { user } = req;

        // Validate required fields
        if (!organizationId || !permissions) {
            return res.status(400).json({
                success: false,
                message: 'Organization ID and permissions array are required'
            });
        }

        if (!Array.isArray(permissions)) {
            return res.status(400).json({
                success: false,
                message: 'Permissions must be an array'
            });
        }

        // Use provided userId or default to current user
        const targetUserId = userId || user.id;

        // If checking permissions for another user, verify current user has permission
        if (userId && userId !== user.id) {
            const canCheckOthers = await permissionService.hasPermission(
                user.id,
                organizationId,
                'users.view_permissions'
            );

            if (!canCheckOthers && user.system_role !== 'master_admin') {
                return res.status(403).json({
                    success: false,
                    message: 'Insufficient permissions to check other users permissions'
                });
            }
        }

        // Check permissions
        const results = await permissionService.hasPermissions(
            targetUserId,
            organizationId,
            permissions,
            context || {}
        );

        res.json({
            success: true,
            data: {
                userId: targetUserId,
                organizationId,
                permissions: results,
                context: context || {}
            },
            message: 'Permission check completed'
        });

    } catch (error) {
        console.error('[PermissionRoutes] Error checking permissions:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to check permissions',
            error: error.message
        });
    }
});

/**
 * @route POST /api/v1/permissions/check-single
 * @desc Check if user has a single permission
 * @access Private (Organization members)
 */
router.post('/check-single', authenticateToken, requireAnyPermission(['permissions:check', 'permissions:check_own']), async (req, res) => {
    try {
        const { organizationId, permission, userId, context } = req.body;
        const { user } = req;

        // Validate required fields
        if (!organizationId || !permission) {
            return res.status(400).json({
                success: false,
                message: 'Organization ID and permission are required'
            });
        }

        // Use provided userId or default to current user
        const targetUserId = userId || user.id;

        // If checking permissions for another user, verify current user has permission
        if (userId && userId !== user.id) {
            const canCheckOthers = await permissionService.hasPermission(
                user.id,
                organizationId,
                'users.view_permissions'
            );

            if (!canCheckOthers && user.system_role !== 'master_admin') {
                return res.status(403).json({
                    success: false,
                    message: 'Insufficient permissions to check other users permissions'
                });
            }
        }

        // Check permission
        const hasPermission = await permissionService.hasPermission(
            targetUserId,
            organizationId,
            permission,
            context || {}
        );

        res.json({
            success: true,
            data: {
                userId: targetUserId,
                organizationId,
                permission,
                hasPermission,
                context: context || {}
            },
            message: 'Permission check completed'
        });

    } catch (error) {
        console.error('[PermissionRoutes] Error checking single permission:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to check permission',
            error: error.message
        });
    }
});

/**
 * @route POST /api/v1/permissions/evaluate
 * @desc Evaluate permission with detailed context
 * @access Private (Organization members)
 */
router.post('/evaluate', authenticateToken, requireAnyPermission(['permissions:check', 'permissions:check_own']), async (req, res) => {
    try {
        const { organizationId, permission, userId, context } = req.body;
        const { user } = req;

        // Validate required fields
        if (!organizationId || !permission) {
            return res.status(400).json({
                success: false,
                message: 'Organization ID and permission are required'
            });
        }

        // Use provided userId or default to current user
        const targetUserId = userId || user.id;

        // If evaluating permissions for another user, verify current user has permission
        if (userId && userId !== user.id) {
            const canCheckOthers = await permissionService.hasPermission(
                user.id,
                organizationId,
                'users.view_permissions'
            );

            if (!canCheckOthers && user.system_role !== 'master_admin') {
                return res.status(403).json({
                    success: false,
                    message: 'Insufficient permissions to evaluate other users permissions'
                });
            }
        }

        // Evaluate permission with context
        const evaluation = await permissionService.evaluatePermission(
            targetUserId,
            organizationId,
            permission,
            context || {}
        );

        res.json({
            success: true,
            data: evaluation,
            message: 'Permission evaluation completed'
        });

    } catch (error) {
        console.error('[PermissionRoutes] Error evaluating permission:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to evaluate permission',
            error: error.message
        });
    }
});

/**
 * @route GET /api/v1/permissions/users/:userId
 * @desc Get all effective permissions for a user in an organization
 * @access Private (Organization members)
 */
router.get('/users/:userId', authenticateToken, requireAnyPermission(['permissions:read', 'permissions:read_own']), async (req, res) => {
    try {
        const { userId } = req.params;
        const { organizationId } = req.query;
        const { user } = req;

        // Validate organization ID
        if (!organizationId) {
            return res.status(400).json({
                success: false,
                message: 'Organization ID is required'
            });
        }

        // If getting permissions for another user, verify current user has permission
        if (userId !== user.id) {
            const canViewOthers = await permissionService.hasPermission(
                user.id,
                organizationId,
                'users.view_permissions'
            );

            if (!canViewOthers && user.system_role !== 'master_admin') {
                return res.status(403).json({
                    success: false,
                    message: 'Insufficient permissions to view other users permissions'
                });
            }
        }

        // Get user permissions
        const permissions = await permissionService.getUserPermissions(userId, organizationId);

        // Get user role for additional context
        const userRole = await roleService.getUserRole(userId, organizationId);

        res.json({
            success: true,
            data: {
                userId,
                organizationId,
                permissions,
                role: userRole,
                permissionCount: permissions.length
            },
            message: `Found ${permissions.length} permissions for user`
        });

    } catch (error) {
        console.error('[PermissionRoutes] Error getting user permissions:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to retrieve user permissions',
            error: error.message
        });
    }
});

/**
 * @route GET /api/v1/permissions/users/:userId/role
 * @desc Get user's current role in an organization
 * @access Private (Organization members)
 */
router.get('/users/:userId/role', authenticateToken, requireAnyPermission(['permissions:read', 'permissions:read_own']), async (req, res) => {
    try {
        const { userId } = req.params;
        const { organizationId } = req.query;
        const { user } = req;

        // Validate organization ID
        if (!organizationId) {
            return res.status(400).json({
                success: false,
                message: 'Organization ID is required'
            });
        }

        // If getting role for another user, verify current user has permission
        if (userId !== user.id) {
            const canViewOthers = await permissionService.hasPermission(
                user.id,
                organizationId,
                'users.view'
            );

            if (!canViewOthers && user.system_role !== 'master_admin') {
                return res.status(403).json({
                    success: false,
                    message: 'Insufficient permissions to view other users roles'
                });
            }
        }

        // Get user role
        const userRole = await roleService.getUserRole(userId, organizationId);

        if (!userRole) {
            return res.status(404).json({
                success: false,
                message: 'User does not have a role in this organization'
            });
        }

        res.json({
            success: true,
            data: {
                userId,
                organizationId,
                role: userRole
            },
            message: 'User role retrieved successfully'
        });

    } catch (error) {
        console.error('[PermissionRoutes] Error getting user role:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to retrieve user role',
            error: error.message
        });
    }
});

/**
 * @route POST /api/v1/permissions
 * @desc Create a new permission (System admin only)
 * @access Private (Master admin only)
 */
router.post('/', authenticateToken, requirePermission('permissions:create'), async (req, res) => {
    try {
        const permissionData = req.body;
        const { user } = req;

        // Validate required fields
        const required = ['name', 'display_name', 'category', 'action', 'scope'];
        for (const field of required) {
            if (!permissionData[field]) {
                return res.status(400).json({
                    success: false,
                    message: `Missing required field: ${field}`
                });
            }
        }

        // Validate permission name format
        if (!permissionService.validatePermissionName(permissionData.name)) {
            return res.status(400).json({
                success: false,
                message: 'Invalid permission name format. Use pattern: category.action or category.action.scope'
            });
        }

        const requestInfo = {
            ip: req.ip,
            userAgent: req.get('User-Agent'),
            method: req.method,
            path: req.path
        };

        const permission = await permissionService.createPermission(
            permissionData,
            user.id,
            requestInfo
        );

        res.status(201).json({
            success: true,
            data: permission,
            message: 'Permission created successfully'
        });

    } catch (error) {
        console.error('[PermissionRoutes] Error creating permission:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to create permission',
            error: error.message
        });
    }
});

/**
 * @route POST /api/v1/permissions/clear-cache
 * @desc Clear permission cache for a user or all users
 * @access Private (Master admin only)
 */
router.post('/clear-cache', authenticateToken, requirePermission('permissions:manage_cache'), async (req, res) => {
    try {
        const { userId, organizationId, clearAll } = req.body;

        if (clearAll) {
            permissionService.clearAllPermissionCache();
            res.json({
                success: true,
                message: 'All permission cache cleared successfully'
            });
        } else if (userId) {
            permissionService.clearUserPermissionCache(userId, organizationId);
            res.json({
                success: true,
                message: `Permission cache cleared for user ${userId}`
            });
        } else {
            return res.status(400).json({
                success: false,
                message: 'Either userId or clearAll flag is required'
            });
        }

    } catch (error) {
        console.error('[PermissionRoutes] Error clearing permission cache:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to clear permission cache',
            error: error.message
        });
    }
});

/**
 * @route GET /api/v1/permissions/cache/stats
 * @desc Get permission cache statistics
 * @access Private (Master admin only)
 */
router.get('/cache/stats', authenticateToken, requirePermission('permissions:manage_cache'), async (req, res) => {
    try {
        const stats = permissionService.getCacheStats();

        res.json({
            success: true,
            data: stats,
            message: 'Cache statistics retrieved successfully'
        });

    } catch (error) {
        console.error('[PermissionRoutes] Error getting cache stats:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to retrieve cache statistics',
            error: error.message
        });
    }
});

/**
 * @route POST /api/v1/permissions/validate-name
 * @desc Validate permission name format
 * @access Private (Master admin only)
 */
router.post('/validate-name', authenticateToken, requirePermission('permissions:create'), async (req, res) => {
    try {
        const { name } = req.body;

        if (!name) {
            return res.status(400).json({
                success: false,
                message: 'Permission name is required'
            });
        }

        const isValid = permissionService.validatePermissionName(name);
        const parsed = isValid ? permissionService.parsePermissionName(name) : null;

        res.json({
            success: true,
            data: {
                name,
                isValid,
                parsed
            },
            message: isValid ? 'Permission name is valid' : 'Permission name is invalid'
        });

    } catch (error) {
        console.error('[PermissionRoutes] Error validating permission name:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to validate permission name',
            error: error.message
        });
    }
});

export default router;