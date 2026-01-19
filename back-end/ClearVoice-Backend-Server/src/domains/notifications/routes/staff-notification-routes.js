import express from 'express';
import { createClient } from '@supabase/supabase-js';
import { authenticateToken, requirePromptEngineer, requireMasterAdmin } from '../../../shared/middleware/auth.js';
import SMSDeliveryService from '../services/SMSDeliveryService.js';
import emailService from '../services/EmailService.js';
import { organizationNotificationSettingsService } from '../services/OrganizationNotificationSettingsService.js';

const router = express.Router();
const supabaseAdmin = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY);
const smsService = new SMSDeliveryService();

const AVAILABLE_NOTIFICATION_TYPES = [
  { id: 'low_balance', name: 'Low Balance Warning', description: 'Alert when account balance falls below threshold' },
  { id: 'potential_deal', name: 'Potential Deal Detected', description: 'Alert when AI detects a potential sales opportunity' },
  { id: 'call_transfer', name: 'Call Transferred', description: 'Alert when a call is transferred' },
  { id: 'campaign_milestones', name: 'Campaign Milestone Reached', description: 'Alert when campaign reaches progress milestones' },
  { id: 'campaign_started', name: 'Campaign Started', description: 'Alert when a new campaign is launched' },
  { id: 'card_charge_failed', name: 'Payment Failed', description: 'Alert when a card charge is declined' },
  { id: 'card_data_missing', name: 'Payment Method Required', description: 'Alert when no valid payment method is on file' },
  { id: 'receptionist_live', name: 'Receptionist Active', description: 'Alert when an AI receptionist goes live' },
  { id: 'voicemail_received', name: 'New Voicemail', description: 'Alert when a new voicemail is received' }
];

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

router.get('/test-email/types', authenticateToken, requireMasterAdmin, async (req, res) => {
  try {
    res.json({ 
      success: true, 
      notificationTypes: AVAILABLE_NOTIFICATION_TYPES 
    });
  } catch (error) {
    console.error('[TestEmail] Error fetching notification types:', error);
    res.status(500).json({ error: 'Failed to fetch notification types' });
  }
});

router.get('/test-email/organizations', authenticateToken, requireMasterAdmin, async (req, res) => {
  try {
    const { data: organizations, error } = await supabaseAdmin
      .from('organizations')
      .select('id, name')
      .order('name');

    if (error) {
      console.error('[TestEmail] Error fetching organizations:', error);
      return res.status(500).json({ error: 'Failed to fetch organizations' });
    }

    res.json({
      success: true,
      organizations: organizations || []
    });
  } catch (error) {
    console.error('[TestEmail] Error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

router.get('/test-email/org/:orgId/recipients', authenticateToken, requireMasterAdmin, async (req, res) => {
  try {
    const { orgId } = req.params;

    const { data: org, error: orgError } = await supabaseAdmin
      .from('organizations')
      .select('id, name')
      .eq('id', orgId)
      .single();

    if (orgError || !org) {
      return res.status(404).json({ error: 'Organization not found' });
    }

    const { data: roles } = await supabaseAdmin
      .from('roles')
      .select('id, name')
      .eq('organization_id', orgId)
      .order('name');

    const { data: notificationSettings } = await supabaseAdmin
      .from('notification_settings')
      .select(`
        id,
        notification_type,
        email_enabled,
        sms_enabled,
        notification_recipients (
          id,
          role_id,
          user_id,
          roles:role_id (name),
          users:user_id (email, full_name)
        )
      `)
      .eq('organization_id', orgId);

    const { data: orgUsers } = await supabaseAdmin
      .from('users')
      .select(`
        id, email, full_name,
        user_roles!user_roles_user_id_fkey!inner(
          organization_id,
          role_id,
          roles(id, name)
        )
      `)
      .eq('user_roles.organization_id', orgId);

    res.json({
      success: true,
      organization: org,
      roles: roles || [],
      notificationSettings: notificationSettings || [],
      users: (orgUsers || []).map(u => ({
        id: u.id,
        email: u.email,
        fullName: u.full_name,
        roleId: u.user_roles?.[0]?.role_id,
        roleName: u.user_roles?.[0]?.roles?.name
      })).filter(u => u.id && u.email)
    });
  } catch (error) {
    console.error('[TestEmail] Error fetching org recipients:', error);
    res.status(500).json({ error: 'Failed to fetch organization recipients' });
  }
});

router.post('/test-email/send-to-org', authenticateToken, requireMasterAdmin, async (req, res) => {
  try {
    const { organizationId, notificationTypes, recipientMode, roleIds, customEmail } = req.body;

    console.log('[TestEmail] send-to-org request received:', {
      organizationId,
      notificationTypes,
      recipientMode,
      roleIds,
      customEmail: customEmail ? '***' : undefined
    });

    if (!organizationId) {
      return res.status(400).json({ error: 'Organization ID is required' });
    }

    if (!notificationTypes || notificationTypes.length === 0) {
      return res.status(400).json({ error: 'At least one notification type is required' });
    }

    if (recipientMode === 'custom') {
      if (!customEmail || typeof customEmail !== 'string') {
        return res.status(400).json({ error: 'Custom email address is required' });
      }
      const trimmedEmail = customEmail.trim().toLowerCase();
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (!emailRegex.test(trimmedEmail)) {
        return res.status(400).json({ error: 'Invalid email address format' });
      }
    }

    const { data: org, error: orgError } = await supabaseAdmin
      .from('organizations')
      .select('id, name')
      .eq('id', organizationId)
      .single();

    console.log('[TestEmail] Organization lookup result:', {
      organizationId,
      found: !!org,
      orgName: org?.name,
      error: orgError?.message
    });

    if (orgError || !org) {
      console.error('[TestEmail] Organization not found:', { organizationId, error: orgError });
      return res.status(404).json({ error: 'Organization not found' });
    }

    let recipientEmails = [];

    if (recipientMode === 'custom' && customEmail) {
      recipientEmails = [customEmail.trim().toLowerCase()];
    } else if (recipientMode === 'all' || recipientMode === 'roles') {
      let query = supabaseAdmin
        .from('users')
        .select(`
          id, email,
          user_roles!user_roles_user_id_fkey!inner(
            organization_id,
            role_id
          )
        `)
        .eq('user_roles.organization_id', organizationId);

      if (recipientMode === 'roles' && roleIds && roleIds.length > 0) {
        query = query.in('user_roles.role_id', roleIds);
      }

      const { data: users } = await query;
      recipientEmails = (users || [])
        .map(u => u.email)
        .filter(email => email);
    }

    if (recipientEmails.length === 0) {
      return res.status(400).json({ error: 'No recipients found for the selected criteria' });
    }

    console.log(`[TestEmail] Master Admin ${req.user.email} sending test emails to org ${org.name}`, {
      notificationTypes,
      recipientMode,
      recipientCount: recipientEmails.length
    });

    const results = [];
    const testData = {
      organizationId: org.id,
      organizationName: org.name,
      sentBy: req.user.email
    };

    for (const typeId of notificationTypes) {
      const validType = AVAILABLE_NOTIFICATION_TYPES.find(t => t.id === typeId);
      if (!validType) continue;

      for (const email of recipientEmails) {
        const result = await emailService.sendTestEmail({
          to: email,
          notificationType: typeId,
          testData
        });

        results.push({
          notificationType: typeId,
          typeName: validType.name,
          recipientEmail: email,
          success: result.success,
          error: result.error,
          simulated: result.simulated || false
        });
      }
    }

    const successCount = results.filter(r => r.success).length;

    res.json({
      success: successCount > 0,
      message: `Sent ${successCount} of ${results.length} test emails to ${org.organization_name}`,
      results,
      summary: {
        total: results.length,
        successful: successCount,
        failed: results.length - successCount,
        recipientCount: recipientEmails.length,
        typeCount: notificationTypes.length
      }
    });
  } catch (error) {
    console.error('[TestEmail] Error sending to org:', error);
    res.status(500).json({ error: 'Failed to send test emails to organization' });
  }
});

router.post('/test-email/send', authenticateToken, requireMasterAdmin, async (req, res) => {
  try {
    const { notificationType, recipientEmail, organizationId } = req.body;

    if (!notificationType) {
      return res.status(400).json({ error: 'Notification type is required' });
    }

    const targetEmail = recipientEmail || req.user.email;

    if (!targetEmail) {
      return res.status(400).json({ error: 'No recipient email provided' });
    }

    const validType = AVAILABLE_NOTIFICATION_TYPES.find(t => t.id === notificationType);
    if (!validType) {
      return res.status(400).json({ 
        error: 'Invalid notification type',
        validTypes: AVAILABLE_NOTIFICATION_TYPES.map(t => t.id)
      });
    }

    let testData = {
      organizationName: 'Test Organization',
      sentBy: req.user.email
    };

    if (organizationId) {
      const { data: org } = await supabaseAdmin
        .from('organizations')
        .select('id, organization_name, billing_email, balance')
        .eq('id', organizationId)
        .single();

      if (org) {
        testData = {
          ...testData,
          organizationId: org.id,
          organizationName: org.organization_name,
          billingEmail: org.billing_email,
          balance: org.balance
        };
      }
    }

    console.log(`[TestEmail] Master Admin ${req.user.email} sending test email`, {
      notificationType,
      targetEmail,
      organizationId: organizationId || 'none'
    });

    const result = await emailService.sendTestEmail({
      to: targetEmail,
      notificationType,
      testData
    });

    if (result.success) {
      console.log(`[TestEmail] Test email sent successfully to ${targetEmail}`);
      res.json({ 
        success: true, 
        message: `Test email for "${validType.name}" sent to ${targetEmail}`,
        simulated: result.simulated || false
      });
    } else {
      console.error(`[TestEmail] Failed to send test email:`, result.error);
      res.status(500).json({ 
        success: false, 
        error: result.error || 'Failed to send test email'
      });
    }
  } catch (error) {
    console.error('[TestEmail] Error sending test email:', error);
    res.status(500).json({ error: 'Failed to send test email' });
  }
});

router.post('/test-email/send-all', authenticateToken, requireMasterAdmin, async (req, res) => {
  try {
    const { recipientEmail } = req.body;
    const targetEmail = recipientEmail || req.user.email;

    if (!targetEmail) {
      return res.status(400).json({ error: 'No recipient email provided' });
    }

    console.log(`[TestEmail] Master Admin ${req.user.email} sending all test emails to ${targetEmail}`);

    const results = [];
    for (const notificationType of AVAILABLE_NOTIFICATION_TYPES) {
      const result = await emailService.sendTestEmail({
        to: targetEmail,
        notificationType: notificationType.id,
        testData: {
          organizationName: 'Test Organization',
          sentBy: req.user.email
        }
      });

      results.push({
        notificationType: notificationType.id,
        name: notificationType.name,
        success: result.success,
        error: result.error,
        simulated: result.simulated || false
      });
    }

    const successCount = results.filter(r => r.success).length;
    const failedCount = results.filter(r => !r.success).length;

    console.log(`[TestEmail] Batch complete: ${successCount} sent, ${failedCount} failed`);

    res.json({
      success: failedCount === 0,
      message: `Sent ${successCount} of ${results.length} test emails to ${targetEmail}`,
      results
    });
  } catch (error) {
    console.error('[TestEmail] Error sending all test emails:', error);
    res.status(500).json({ error: 'Failed to send test emails' });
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

// --- Backfill default Organization Admin recipients for all organizations ---
router.post('/backfill-default-recipients', authenticateToken, requireMasterAdmin, async (req, res) => {
  try {
    console.log('[StaffNotifications] Starting backfill of default notification recipients');
    
    const result = await organizationNotificationSettingsService.backfillDefaultRecipients();
    
    res.json({
      success: true,
      message: 'Backfill completed successfully',
      results: result.results
    });
  } catch (error) {
    console.error('[StaffNotifications] Error during backfill:', error);
    res.status(500).json({ 
      error: 'Failed to backfill default recipients',
      details: error.message 
    });
  }
});

export default router;
