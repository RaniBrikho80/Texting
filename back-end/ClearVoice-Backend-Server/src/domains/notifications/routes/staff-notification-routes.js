import express from 'express';
import { createClient } from '@supabase/supabase-js';
import { authenticateToken, requirePromptEngineer } from '../../../shared/middleware/auth.js';

const router = express.Router();
const supabaseAdmin = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY);

router.get('/', authenticateToken, requirePromptEngineer, async (req, res) => {
  try {
    const userId = req.user.id;
    
    const { data: notifications, error } = await supabaseAdmin
      .from('staff_notifications')
      .select('*')
      .or(`target_user_id.eq.${userId},target_user_id.is.null`)
      .is('dismissed_at', null)
      .order('created_at', { ascending: false })
      .limit(50);

    if (error) {
      console.error('[StaffNotifications] Error fetching:', error);
      return res.status(500).json({ error: 'Failed to fetch notifications' });
    }

    const formatted = (notifications || []).map(n => ({
      id: n.id,
      type: n.notification_type,
      title: n.title,
      message: n.message,
      severity: n.severity,
      metadata: n.metadata,
      createdAt: n.created_at,
      readAt: n.read_at,
      dismissedAt: n.dismissed_at
    }));

    res.json({ notifications: formatted });
  } catch (error) {
    console.error('[StaffNotifications] Error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

router.put('/:id/read', authenticateToken, requirePromptEngineer, async (req, res) => {
  try {
    const { id } = req.params;
    
    const { error } = await supabaseAdmin
      .from('staff_notifications')
      .update({ read_at: new Date().toISOString() })
      .eq('id', id);

    if (error) {
      console.error('[StaffNotifications] Error marking read:', error);
      return res.status(500).json({ error: 'Failed to mark as read' });
    }

    res.json({ success: true });
  } catch (error) {
    console.error('[StaffNotifications] Error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

router.put('/read-all', authenticateToken, requirePromptEngineer, async (req, res) => {
  try {
    const userId = req.user.id;
    
    const { error } = await supabaseAdmin
      .from('staff_notifications')
      .update({ read_at: new Date().toISOString() })
      .or(`target_user_id.eq.${userId},target_user_id.is.null`)
      .is('read_at', null);

    if (error) {
      console.error('[StaffNotifications] Error marking all read:', error);
      return res.status(500).json({ error: 'Failed to mark all as read' });
    }

    res.json({ success: true });
  } catch (error) {
    console.error('[StaffNotifications] Error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

router.put('/:id/dismiss', authenticateToken, requirePromptEngineer, async (req, res) => {
  try {
    const { id } = req.params;
    
    const { error } = await supabaseAdmin
      .from('staff_notifications')
      .update({ dismissed_at: new Date().toISOString() })
      .eq('id', id);

    if (error) {
      console.error('[StaffNotifications] Error dismissing:', error);
      return res.status(500).json({ error: 'Failed to dismiss' });
    }

    res.json({ success: true });
  } catch (error) {
    console.error('[StaffNotifications] Error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

router.delete('/clear-all', authenticateToken, requirePromptEngineer, async (req, res) => {
  try {
    const userId = req.user.id;
    
    const { error } = await supabaseAdmin
      .from('staff_notifications')
      .update({ dismissed_at: new Date().toISOString() })
      .or(`target_user_id.eq.${userId},target_user_id.is.null`);

    if (error) {
      console.error('[StaffNotifications] Error clearing all:', error);
      return res.status(500).json({ error: 'Failed to clear all' });
    }

    res.json({ success: true });
  } catch (error) {
    console.error('[StaffNotifications] Error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

export default router;
