import express from 'express';
import { authenticateToken, requireSystemRole } from '../../../shared/middleware/auth.js';
import UserRolesService from '../../organizations/services/UserRolesService.js';

const router = express.Router();
const userRolesService = new UserRolesService();

/**
 * GET /api/v1/admin/users
 * Get all system users
 * @access Protected - Requires master_admin role
 */
router.get('/',
    authenticateToken,
    requireSystemRole('master_admin'),
    async (req, res) => {
        try {
            const users = await userRolesService.getAllUsers();

            res.json({
                success: true,
                users: users,
                count: users.length
            });

        } catch (error) {
            console.error('[UserRolesRoutes] Error fetching all users:', {
                error: error.message
            });
            res.status(500).json({
                success: false,
                error: 'Failed to fetch users',
                message: error.message
            });
        }
    }
);

/**
 * GET /api/v1/admin/users/:userId/system-roles
 * Get all system roles assigned to a user
 * @access Protected - Requires master_admin role
 */
router.get('/:userId/system-roles', 
    authenticateToken, 
    requireSystemRole('master_admin'),
    async (req, res) => {
        try {
            const { userId } = req.params;

            const roles = await userRolesService.getUserRoles(userId);

            res.json({
                success: true,
                roles: roles,
                count: roles.length
            });

        } catch (error) {
            console.error('[UserRolesRoutes] Error fetching user roles:', {
                userId: req.params.userId,
                error: error.message
            });
            res.status(500).json({
                success: false,
                error: 'Failed to fetch user roles',
                message: error.message
            });
        }
    }
);

/**
 * POST /api/v1/admin/users/:userId/system-roles
 * Assign a system role to a user
 * @access Protected - Requires master_admin role
 */
router.post('/:userId/system-roles',
    authenticateToken,
    requireSystemRole('master_admin'),
    async (req, res) => {
        try {
            const { userId } = req.params;
            const { role_name, notes } = req.body;
            const assignedBy = req.user.id;

            if (!role_name) {
                return res.status(400).json({
                    success: false,
                    error: 'role_name is required'
                });
            }

            const result = await userRolesService.assignRole(
                userId,
                role_name,
                assignedBy,
                notes
            );

            console.log('[UserRolesRoutes] Role assigned to user:', {
                userId,
                roleName: role_name,
                assignedBy
            });

            res.json({
                success: true,
                message: result.message,
                alreadyExists: result.alreadyExists || false,
                data: result.data
            });

        } catch (error) {
            console.error('[UserRolesRoutes] Error assigning role:', {
                userId: req.params.userId,
                roleName: req.body.role_name,
                error: error.message
            });
            res.status(500).json({
                success: false,
                error: 'Failed to assign role',
                message: error.message
            });
        }
    }
);

/**
 * DELETE /api/v1/admin/users/:userId/system-roles/:roleName
 * Remove a system role from a user
 * @access Protected - Requires master_admin role
 */
router.delete('/:userId/system-roles/:roleName',
    authenticateToken,
    requireSystemRole('master_admin'),
    async (req, res) => {
        try {
            const { userId, roleName } = req.params;
            const removedBy = req.user.id;

            const result = await userRolesService.removeRole(
                userId,
                roleName,
                removedBy
            );

            console.log('[UserRolesRoutes] Role removed from user:', {
                userId,
                roleName,
                removedBy
            });

            res.json({
                success: true,
                message: result.message
            });

        } catch (error) {
            console.error('[UserRolesRoutes] Error removing role:', {
                userId: req.params.userId,
                roleName: req.params.roleName,
                error: error.message
            });
            res.status(500).json({
                success: false,
                error: 'Failed to remove role',
                message: error.message
            });
        }
    }
);

/**
 * PUT /api/v1/admin/users/:userId/system-roles
 * Set all system roles for a user (replaces existing)
 * @access Protected - Requires master_admin role
 */
router.put('/:userId/system-roles',
    authenticateToken,
    requireSystemRole('master_admin'),
    async (req, res) => {
        try {
            const { userId } = req.params;
            const { roles, notes } = req.body;
            const assignedBy = req.user.id;

            if (!Array.isArray(roles)) {
                return res.status(400).json({
                    success: false,
                    error: 'roles must be an array'
                });
            }

            const result = await userRolesService.setUserRoles(
                userId,
                roles,
                assignedBy,
                notes
            );

            console.log('[UserRolesRoutes] User roles updated:', {
                userId,
                roles: result.roles,
                assignedBy
            });

            res.json({
                success: true,
                message: result.message,
                added: result.added,
                removed: result.removed,
                roles: result.roles
            });

        } catch (error) {
            console.error('[UserRolesRoutes] Error setting user roles:', {
                userId: req.params.userId,
                roles: req.body.roles,
                error: error.message
            });
            res.status(500).json({
                success: false,
                error: 'Failed to set user roles',
                message: error.message
            });
        }
    }
);

/**
 * GET /api/v1/admin/system-roles
 * Get all valid system role definitions
 * @access Protected - Requires master_admin role
 */
router.get('/system-roles',
    authenticateToken,
    requireSystemRole('master_admin'),
    async (req, res) => {
        try {
            const roles = userRolesService.getValidRoles();

            res.json({
                success: true,
                roles: roles
            });

        } catch (error) {
            console.error('[UserRolesRoutes] Error fetching valid roles:', {
                error: error.message
            });
            res.status(500).json({
                success: false,
                error: 'Failed to fetch valid roles',
                message: error.message
            });
        }
    }
);

/**
 * GET /api/v1/admin/system-roles/:roleName/users
 * Get all users with a specific role
 * @access Protected - Requires master_admin role
 */
router.get('/system-roles/:roleName/users',
    authenticateToken,
    requireSystemRole('master_admin'),
    async (req, res) => {
        try {
            const { roleName } = req.params;

            const users = await userRolesService.getUsersByRole(roleName);

            res.json({
                success: true,
                role: roleName,
                users: users,
                count: users.length
            });

        } catch (error) {
            console.error('[UserRolesRoutes] Error fetching users by role:', {
                roleName: req.params.roleName,
                error: error.message
            });
            res.status(500).json({
                success: false,
                error: 'Failed to fetch users by role',
                message: error.message
            });
        }
    }
);

export default router;
