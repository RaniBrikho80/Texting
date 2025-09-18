import express from 'express';
import OrganizationAdminService from '../services/OrganizationAdminService.js';
import { authenticateToken, isMasterAdmin, requirePermission } from '../../../shared/middleware/auth.js';

const router = express.Router();

/**
 * Organization Admin Routes
 * Provides API endpoints for managing organization administrators
 */

/**
 * GET /api/organizations/:organizationId/admins
 * Get all administrators for an organization
 * Accessible to: Master admins, organization admins
 */
router.get('/:organizationId/admins', authenticateToken,  async (req, res) => {
    try {
        const { organizationId } = req.params;
        
        // Check if user has permission to view admins
        const hasPermission = req.user.system_role === 'master_admin' || 
                            await OrganizationAdminService.isOrganizationAdmin(req.user.id, organizationId);
        
        if (!hasPermission) {
            return res.status(403).json({
                success: false,
                message: 'Insufficient permissions to view organization administrators'
            });
        }
        
        const admins = await OrganizationAdminService.getOrganizationAdmins(organizationId);
        
        res.json({
            success: true,
            data: admins,
            message: 'Organization administrators retrieved successfully'
        });
    } catch (error) {
        console.error('Error retrieving organization admins:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to retrieve organization administrators',
            error: error.message
        });
    }
});

/**
 * POST /api/organizations/:organizationId/admins
 * Add a new administrator to an organization
 * Accessible to: Master admins, organization admins with manage_admins permission
 */
router.post('/:organizationId/admins', authenticateToken,  async (req, res) => {
    try {
        const { organizationId } = req.params;
        const { user_id, role = 'admin' } = req.body;
        
        // Validate required fields
        if (!user_id) {
            return res.status(400).json({
                success: false,
                message: 'user_id is required'
            });
        }
        
        // Validate role
        const validRoles = ['admin', 'billing_admin', 'user_manager'];
        if (!validRoles.includes(role)) {
            return res.status(400).json({
                success: false,
                message: `Invalid role. Must be one of: ${validRoles.join(', ')}`
            });
        }
        
        // Check if user has permission to add admins
        const hasPermission = req.user.system_role === 'master_admin' || 
                            await OrganizationAdminService.canManageAdmins(req.user.id, organizationId);
        
        if (!hasPermission) {
            return res.status(403).json({
                success: false,
                message: 'Insufficient permissions to add organization administrators'
            });
        }
        
        const admin = await OrganizationAdminService.addOrganizationAdmin({
            organization_id: organizationId,
            user_id,
            role,
            assigned_by: req.user.id
        });
        
        res.status(201).json({
            success: true,
            data: admin,
            message: 'Organization administrator added successfully'
        });
    } catch (error) {
        console.error('Error adding organization admin:', error);
        
        // Handle specific error cases
        if (error.message.includes('already an administrator')) {
            return res.status(409).json({
                success: false,
                message: error.message
            });
        }
        
        if (error.message.includes('User not found')) {
            return res.status(404).json({
                success: false,
                message: error.message
            });
        }
        
        res.status(500).json({
            success: false,
            message: 'Failed to add organization administrator',
            error: error.message
        });
    }
});

/**
 * PUT /api/organizations/:organizationId/admins/:adminId
 * Update an organization administrator's role
 * Accessible to: Master admins, organization admins with manage_admins permission
 */
router.put('/:organizationId/admins/:adminId', authenticateToken,  async (req, res) => {
    try {
        const { organizationId, adminId } = req.params;
        const { role } = req.body;
        
        // Validate role
        const validRoles = ['admin', 'billing_admin', 'user_manager'];
        if (!validRoles.includes(role)) {
            return res.status(400).json({
                success: false,
                message: `Invalid role. Must be one of: ${validRoles.join(', ')}`
            });
        }
        
        // Check if user has permission to update admins
        const hasPermission = req.user.system_role === 'master_admin' || 
                            await OrganizationAdminService.canManageAdmins(req.user.id, organizationId);
        
        if (!hasPermission) {
            return res.status(403).json({
                success: false,
                message: 'Insufficient permissions to update organization administrators'
            });
        }
        
        const admin = await OrganizationAdminService.updateOrganizationAdmin(adminId, {
            role,
            updated_by: req.user.id
        });
        
        if (!admin) {
            return res.status(404).json({
                success: false,
                message: 'Organization administrator not found'
            });
        }
        
        res.json({
            success: true,
            data: admin,
            message: 'Organization administrator updated successfully'
        });
    } catch (error) {
        console.error('Error updating organization admin:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to update organization administrator',
            error: error.message
        });
    }
});

/**
 * DELETE /api/organizations/:organizationId/admins/:adminId
 * Remove an administrator from an organization
 * Accessible to: Master admins, organization admins with manage_admins permission
 */
router.delete('/:organizationId/admins/:adminId', authenticateToken,  async (req, res) => {
    try {
        const { organizationId, adminId } = req.params;
        
        // Check if user has permission to remove admins
        const hasPermission = req.user.system_role === 'master_admin' || 
                            await OrganizationAdminService.canManageAdmins(req.user.id, organizationId);
        
        if (!hasPermission) {
            return res.status(403).json({
                success: false,
                message: 'Insufficient permissions to remove organization administrators'
            });
        }
        
        // Prevent self-removal unless master admin
        if (req.user.system_role !== 'master_admin') {
            const adminToRemove = await OrganizationAdminService.getOrganizationAdminById(adminId);
            if (adminToRemove && adminToRemove.user_id === req.user.id) {
                return res.status(400).json({
                    success: false,
                    message: 'Cannot remove yourself as organization administrator. Contact a master admin.'
                });
            }
        }
        
        const success = await OrganizationAdminService.removeOrganizationAdmin(adminId);
        
        if (!success) {
            return res.status(404).json({
                success: false,
                message: 'Organization administrator not found'
            });
        }
        
        res.json({
            success: true,
            message: 'Organization administrator removed successfully'
        });
    } catch (error) {
        console.error('Error removing organization admin:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to remove organization administrator',
            error: error.message
        });
    }
});

/**
 * GET /api/organizations/:organizationId/admins/:userId/check
 * Check if a user is an administrator of an organization
 * Accessible to: All organization members
 */
router.get('/:organizationId/admins/:userId/check', authenticateToken,  async (req, res) => {
    try {
        const { organizationId, userId } = req.params;
        
        const isAdmin = await OrganizationAdminService.isOrganizationAdmin(userId, organizationId);
        
        res.json({
            success: true,
            data: { is_admin: isAdmin },
            message: 'Admin status checked successfully'
        });
    } catch (error) {
        console.error('Error checking admin status:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to check admin status',
            error: error.message
        });
    }
});

/**
 * GET /api/organizations/:organizationId/admins/permissions/:userId
 * Get admin permissions for a user in an organization
 * Accessible to: All organization members
 */
router.get('/:organizationId/admins/permissions/:userId', authenticateToken,  async (req, res) => {
    try {
        const { organizationId, userId } = req.params;
        
        const permissions = await OrganizationAdminService.getAdminPermissions(userId, organizationId);
        
        res.json({
            success: true,
            data: permissions,
            message: 'Admin permissions retrieved successfully'
        });
    } catch (error) {
        console.error('Error retrieving admin permissions:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to retrieve admin permissions',
            error: error.message
        });
    }
});

/**
 * POST /api/organizations/:organizationId/admins/bulk
 * Add multiple administrators to an organization
 * Accessible to: Master admins only
 */
router.post('/:organizationId/admins/bulk', authenticateToken, isMasterAdmin, async (req, res) => {
    try {
        const { organizationId } = req.params;
        const { admins } = req.body;
        
        // Validate input
        if (!Array.isArray(admins) || admins.length === 0) {
            return res.status(400).json({
                success: false,
                message: 'admins must be a non-empty array'
            });
        }
        
        // Validate each admin entry
        const validRoles = ['admin', 'billing_admin', 'user_manager'];
        for (const admin of admins) {
            if (!admin.user_id) {
                return res.status(400).json({
                    success: false,
                    message: 'Each admin entry must have a user_id'
                });
            }
            if (admin.role && !validRoles.includes(admin.role)) {
                return res.status(400).json({
                    success: false,
                    message: `Invalid role "${admin.role}". Must be one of: ${validRoles.join(', ')}`
                });
            }
        }
        
        const results = await OrganizationAdminService.addMultipleOrganizationAdmins(
            organizationId,
            admins.map(admin => ({
                ...admin,
                role: admin.role || 'admin',
                assigned_by: req.user.id
            }))
        );
        
        res.status(201).json({
            success: true,
            data: results,
            message: 'Organization administrators added successfully'
        });
    } catch (error) {
        console.error('Error adding multiple organization admins:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to add organization administrators',
            error: error.message
        });
    }
});

export default router;