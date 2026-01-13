import express from 'express';
import { createClient } from '@supabase/supabase-js';
import { authenticateToken } from '../shared/middleware/auth.js';

const router = express.Router();

const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
);

/**
 * @route GET /api/v1/extensions/my-extension
 * @desc Get the current user's softphone extension
 * @access Protected - Requires authentication
 */
router.get('/my-extension', authenticateToken, async (req, res) => {
  try {
    const userEmail = req.user?.email;
    
    if (!userEmail) {
      return res.status(401).json({
        success: false,
        message: 'User email not found in token'
      });
    }

    const { data: extension, error } = await supabase
      .from('softphone_extensions')
      .select('id, extension, client_name, status, last_seen, created_at, updated_at')
      .eq('user_email', userEmail)
      .limit(1)
      .single();

    if (error && error.code !== 'PGRST116') {
      console.error('[ExtensionRoutes] Error fetching extension:', error);
      return res.status(500).json({
        success: false,
        message: 'Failed to fetch extension',
        error: error.message
      });
    }

    if (!extension) {
      return res.status(404).json({
        success: false,
        message: 'No extension found for this user'
      });
    }

    return res.status(200).json({
      success: true,
      data: extension
    });

  } catch (error) {
    console.error('[ExtensionRoutes] Error in my-extension:', error);
    return res.status(500).json({
      success: false,
      message: 'Internal server error',
      error: error.message
    });
  }
});

/**
 * @route POST /api/v1/extensions/heartbeat
 * @desc Update the user's extension heartbeat (last_seen and status)
 * @access Protected - Requires authentication
 */
router.post('/heartbeat', authenticateToken, async (req, res) => {
  try {
    const userEmail = req.user?.email;
    const { status = 'available' } = req.body;
    
    if (!userEmail) {
      return res.status(401).json({
        success: false,
        message: 'User email not found in token'
      });
    }

    const allowedStatuses = ['available', 'busy', 'offline', 'away'];
    if (!allowedStatuses.includes(status)) {
      return res.status(400).json({
        success: false,
        message: `Invalid status. Must be one of: ${allowedStatuses.join(', ')}`
      });
    }

    const { data: extension, error } = await supabase
      .from('softphone_extensions')
      .update({
        last_seen: new Date().toISOString(),
        status: status
      })
      .eq('user_email', userEmail)
      .select('id, extension, status, last_seen')
      .single();

    if (error) {
      console.error('[ExtensionRoutes] Error updating heartbeat:', error);
      return res.status(500).json({
        success: false,
        message: 'Failed to update heartbeat',
        error: error.message
      });
    }

    if (!extension) {
      return res.status(404).json({
        success: false,
        message: 'No extension found for this user'
      });
    }

    return res.status(200).json({
      success: true,
      data: extension
    });

  } catch (error) {
    console.error('[ExtensionRoutes] Error in heartbeat:', error);
    return res.status(500).json({
      success: false,
      message: 'Internal server error',
      error: error.message
    });
  }
});

/**
 * @route PATCH /api/v1/extensions/status
 * @desc Update the user's extension status
 * @access Protected - Requires authentication
 */
router.patch('/status', authenticateToken, async (req, res) => {
  try {
    const userEmail = req.user?.email;
    const { status } = req.body;
    
    if (!userEmail) {
      return res.status(401).json({
        success: false,
        message: 'User email not found in token'
      });
    }

    if (!status) {
      return res.status(400).json({
        success: false,
        message: 'Status is required'
      });
    }

    const allowedStatuses = ['available', 'busy', 'offline', 'away'];
    if (!allowedStatuses.includes(status)) {
      return res.status(400).json({
        success: false,
        message: `Invalid status. Must be one of: ${allowedStatuses.join(', ')}`
      });
    }

    const { data: extension, error } = await supabase
      .from('softphone_extensions')
      .update({
        status: status,
        updated_at: new Date().toISOString()
      })
      .eq('user_email', userEmail)
      .select('id, extension, status, last_seen')
      .single();

    if (error) {
      console.error('[ExtensionRoutes] Error updating status:', error);
      return res.status(500).json({
        success: false,
        message: 'Failed to update status',
        error: error.message
      });
    }

    if (!extension) {
      return res.status(404).json({
        success: false,
        message: 'No extension found for this user'
      });
    }

    return res.status(200).json({
      success: true,
      data: extension
    });

  } catch (error) {
    console.error('[ExtensionRoutes] Error in status update:', error);
    return res.status(500).json({
      success: false,
      message: 'Internal server error',
      error: error.message
    });
  }
});

export default router;
