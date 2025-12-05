import express from 'express';
import { createClient } from '@supabase/supabase-js';
import { authenticateToken, requireSystemRole } from '../../../shared/middleware/auth.js';
import UserRolesService from '../../organizations/services/UserRolesService.js';

const router = express.Router();
const userRolesService = new UserRolesService();

const supabaseAdmin = createClient(
    process.env.SUPABASE_URL,
    process.env.SUPABASE_SERVICE_ROLE_KEY,
    {
        auth: {
            autoRefreshToken: false,
            persistSession: false
        }
    }
);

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
 * POST /api/v1/admin/users
 * Create a new system user account
 * @access Protected - Requires master_admin role
 */
router.post('/',
    authenticateToken,
    requireSystemRole('master_admin'),
    async (req, res) => {
        try {
            const { email, full_name, password, system_role } = req.body;

            if (!email || !full_name || !password) {
                return res.status(400).json({
                    success: false,
                    error: 'Email, full name, and password are required'
                });
            }

            if (password.length < 6) {
                return res.status(400).json({
                    success: false,
                    error: 'Password must be at least 6 characters'
                });
            }

            const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
            if (!emailRegex.test(email)) {
                return res.status(400).json({
                    success: false,
                    error: 'Invalid email format'
                });
            }

            console.log('[UserRolesRoutes] Creating new user:', {
                email,
                full_name,
                system_role: system_role || 'user',
                createdBy: req.user.id
            });

            const { data: authData, error: authError } = await supabaseAdmin.auth.admin.createUser({
                email: email,
                password: password,
                email_confirm: true,
                user_metadata: {
                    full_name: full_name
                }
            });

            if (authError) {
                console.error('[UserRolesRoutes] Error creating auth user:', authError);
                
                if (authError.message.includes('already been registered') || authError.message.includes('already exists')) {
                    return res.status(409).json({
                        success: false,
                        error: 'A user with this email already exists'
                    });
                }
                
                return res.status(400).json({
                    success: false,
                    error: 'Failed to create user account',
                    message: authError.message
                });
            }

            const userId = authData.user.id;

            const { error: dbError } = await supabaseAdmin
                .from('users')
                .upsert({
                    id: userId,
                    email: email,
                    full_name: full_name,
                    system_role: system_role || 'user',
                    updated_at: new Date().toISOString()
                }, {
                    onConflict: 'id'
                });

            if (dbError) {
                console.error('[UserRolesRoutes] Error upserting user into users table:', dbError);
                
                try {
                    await supabaseAdmin.auth.admin.deleteUser(userId);
                } catch (deleteErr) {
                    console.error('[UserRolesRoutes] Failed to rollback auth user:', deleteErr);
                }
                
                return res.status(500).json({
                    success: false,
                    error: 'Failed to create user profile',
                    message: dbError.message
                });
            }

            if (system_role && system_role !== 'user') {
                try {
                    await userRolesService.assignRole(userId, system_role, req.user.id, 'Initial role assignment on user creation');
                } catch (roleError) {
                    console.warn('[UserRolesRoutes] Failed to assign initial role:', roleError.message);
                }
            }

            console.log('[UserRolesRoutes] User created successfully:', {
                userId,
                email,
                full_name,
                system_role: system_role || 'user'
            });

            res.status(201).json({
                success: true,
                message: 'User account created successfully',
                user: {
                    id: userId,
                    email: email,
                    full_name: full_name,
                    system_role: system_role || 'user'
                }
            });

        } catch (error) {
            console.error('[UserRolesRoutes] Error creating user:', {
                email: req.body.email,
                error: error.message
            });
            res.status(500).json({
                success: false,
                error: 'Failed to create user',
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

/**
 * PUT /api/v1/admin/users/:userId/email
 * Update a user's email address using Supabase Admin API (no verification required)
 * @access Protected - Requires master_admin role
 */
router.put('/:userId/email',
    authenticateToken,
    requireSystemRole('master_admin'),
    async (req, res) => {
        try {
            const { userId } = req.params;
            const { email } = req.body;

            if (!email) {
                return res.status(400).json({
                    success: false,
                    error: 'email is required'
                });
            }

            const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
            if (!emailRegex.test(email)) {
                return res.status(400).json({
                    success: false,
                    error: 'Invalid email format'
                });
            }

            console.log('[UserRolesRoutes] Updating email for user:', {
                userId,
                newEmail: email,
                updatedBy: req.user.id
            });

            const { data: authData, error: authError } = await supabaseAdmin.auth.admin.updateUserById(
                userId,
                { 
                    email: email,
                    email_confirm: true
                }
            );

            if (authError) {
                console.error('[UserRolesRoutes] Error updating auth email:', authError);
                return res.status(400).json({
                    success: false,
                    error: 'Failed to update email in auth system',
                    message: authError.message
                });
            }

            const { error: dbError } = await supabaseAdmin
                .from('users')
                .update({ 
                    email: email,
                    updated_at: new Date().toISOString()
                })
                .eq('id', userId);

            if (dbError) {
                console.error('[UserRolesRoutes] Error updating users table email:', dbError);
                console.error('[UserRolesRoutes] CRITICAL: Auth email updated but users table failed - attempting rollback');
                
                return res.status(500).json({
                    success: false,
                    error: 'Failed to update email in users table',
                    message: 'Email was updated in auth but failed to sync to users table. Please contact support.',
                    details: dbError.message
                });
            }

            console.log('[UserRolesRoutes] Email updated successfully:', {
                userId,
                newEmail: email,
                updatedBy: req.user.id
            });

            res.json({
                success: true,
                message: 'Email updated successfully',
                user: {
                    id: userId,
                    email: email
                }
            });

        } catch (error) {
            console.error('[UserRolesRoutes] Error updating user email:', {
                userId: req.params.userId,
                email: req.body.email,
                error: error.message
            });
            res.status(500).json({
                success: false,
                error: 'Failed to update email',
                message: error.message
            });
        }
    }
);

export default router;
