import express from 'express';
import { createClient } from '@supabase/supabase-js';
import { authenticateToken, requirePromptEngineer, requireMasterAdmin } from '../../../shared/middleware/auth.js';
import SMSDeliveryService from '../services/SMSDeliveryService.js';

const router = express.Router();
const supabaseAdmin = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY);
const smsService = new SMSDeliveryService();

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

router.post('/nudge', authenticateToken, requireMasterAdmin, async (req, res) => {
  try {
    const { staffId, notificationId, notificationTitle, notificationMessage } = req.body;
    const senderEmail = req.user.email;

    if (!staffId) {
      return res.status(400).json({ error: 'Staff ID is required' });
    }

    const { data: masterAdmin } = await supabaseAdmin
      .from('master_admins')
      .select('user_id, email')
      .eq('user_id', staffId)
      .single();

    const { data: promptEngineer } = await supabaseAdmin
      .from('prompt_engineers')
      .select('user_id, email')
      .eq('user_id', staffId)
      .single();

    const staffMember = masterAdmin || promptEngineer;

    if (!staffMember) {
      return res.status(404).json({ error: 'Staff member not found' });
    }

    const { data: preferences } = await supabaseAdmin
      .from('notification_preferences')
      .select('sms_phone_number, delivery_method')
      .eq('user_id', staffId)
      .single();

    const nudgeSubject = notificationTitle 
      ? `Action Required: ${notificationTitle}`
      : 'Action Required: Pending Staff Notification';

    const nudgeBody = `
Hi,

You have a pending notification that requires your attention.

${notificationTitle ? `Title: ${notificationTitle}` : ''}
${notificationMessage ? `Details: ${notificationMessage}` : ''}

Please log into the lojiq platform to review and take action.

This nudge was sent by ${senderEmail}.

- lojiq AI Team
    `.trim();

    let smsSent = false;
    let emailSent = false;

    if (preferences?.sms_phone_number && ['sms', 'both'].includes(preferences.delivery_method)) {
      try {
        const smsMessage = `[lojiq] Action required: ${notificationTitle || 'Pending notification'}. Please check the platform. Sent by ${senderEmail}`;
        await smsService.sendSMS(preferences.sms_phone_number, smsMessage);
        smsSent = true;
        console.log(`[StaffNudge] SMS sent to ${staffMember.email}`);
      } catch (smsError) {
        console.error('[StaffNudge] SMS failed:', smsError);
      }
    }

    if (staffMember.email && ['email', 'both'].includes(preferences?.delivery_method || 'email')) {
      try {
        const { data: emailResult, error: emailError } = await supabaseAdmin.functions.invoke('send-email', {
          body: {
            to: staffMember.email,
            subject: nudgeSubject,
            text: nudgeBody
          }
        });

        if (!emailError) {
          emailSent = true;
          console.log(`[StaffNudge] Email sent to ${staffMember.email}`);
        }
      } catch (emailError) {
        console.error('[StaffNudge] Email failed:', emailError);
      }
    }

    if (!smsSent && !emailSent) {
      try {
        const { error: emailError } = await supabaseAdmin.functions.invoke('send-email', {
          body: {
            to: staffMember.email,
            subject: nudgeSubject,
            text: nudgeBody
          }
        });
        emailSent = !emailError;
      } catch (fallbackError) {
        console.error('[StaffNudge] Fallback email failed:', fallbackError);
      }
    }

    await supabaseAdmin.from('staff_notifications').insert({
      notification_type: 'system_alert',
      title: 'You were nudged!',
      message: `${senderEmail} sent you a nudge about: ${notificationTitle || 'a pending notification'}`,
      severity: 'warning',
      target_user_id: staffId,
      metadata: { 
        originalNotificationId: notificationId,
        nudgedBy: req.user.id,
        nudgedByEmail: senderEmail
      }
    });

    res.json({ 
      success: true, 
      smsSent, 
      emailSent,
      message: smsSent || emailSent 
        ? 'Nudge sent successfully' 
        : 'Nudge notification created (delivery methods unavailable)'
    });
  } catch (error) {
    console.error('[StaffNudge] Error:', error);
    res.status(500).json({ error: 'Failed to send nudge' });
  }
});

export default router;
