import express from 'express';
import { authenticateToken, requireMasterAdmin } from '../../../shared/middleware/auth.js';
import AdminUserService from '../services/AdminUserService.js';

const router = express.Router();
const userService = new AdminUserService();

// Get all users with prompt engineer role
router.get('/engineers', authenticateToken, requireMasterAdmin, async (req, res) => {
  try {
    const active = req.query.active === 'false' ? false : true; // Default to true, explicitly check for 'false'
    const engineers = await userService.getPromptEngineers({ active });
    
    res.json({
      success: true,
      users: engineers
    });
  } catch (error) {
    console.error('Error fetching prompt engineers:', error);
    res.status(500).json({ 
      success: false,
      error: 'Failed to fetch prompt engineers' 
    });
  }
});

// Get all users by role
router.get('/by-role/:role', authenticateToken, requireMasterAdmin, async (req, res) => {
  try {
    const { role } = req.params;
    const active = req.query.active === 'false' ? false : true; // Default to true, explicitly check for 'false'
    
    const users = await userService.getUsersByRole(role, { active });
    
    res.json({
      success: true,
      users
    });
  } catch (error) {
    console.error('Error fetching users by role:', error);
    res.status(500).json({ 
      success: false,
      error: 'Failed to fetch users by role' 
    });
  }
});

// Update user role
router.patch('/:userId/role', authenticateToken, requireMasterAdmin, async (req, res) => {
  try {
    const { userId } = req.params;
    const { system_role } = req.body;

    if (!system_role) {
      return res.status(400).json({
        success: false,
        error: 'system_role is required'
      });
    }

    const user = await userService.updateUserRole(userId, system_role, req.user.id);

    res.json({
      success: true,
      message: 'User role updated successfully',
      user
    });
  } catch (error) {
    console.error('Error updating user role:', error);
    res.status(500).json({ 
      success: false,
      error: 'Failed to update user role' 
    });
  }
});

export default router;