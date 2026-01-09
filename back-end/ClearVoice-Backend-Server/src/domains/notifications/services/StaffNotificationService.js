import { createClient } from '@supabase/supabase-js';

const supabaseAdmin = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY);

class StaffNotificationService {
  constructor() {
    this.io = null;
  }

  setSocketIO(io) {
    this.io = io;
  }

  async createNotification({ type, title, message, severity = 'info', metadata = {}, targetUserId = null }) {
    try {
      const { data: notification, error } = await supabaseAdmin
        .from('staff_notifications')
        .insert({
          notification_type: type,
          title,
          message,
          severity,
          metadata,
          target_user_id: targetUserId,
          created_at: new Date().toISOString()
        })
        .select()
        .single();

      if (error) {
        console.error('[StaffNotificationService] Error creating notification:', error);
        return null;
      }

      const formatted = {
        id: notification.id,
        type: notification.notification_type,
        title: notification.title,
        message: notification.message,
        severity: notification.severity,
        metadata: notification.metadata,
        createdAt: notification.created_at,
        readAt: notification.read_at,
        dismissedAt: notification.dismissed_at
      };

      if (this.io) {
        this.io.of('/staff-notifications').emit('staff:notification', formatted);
      }

      console.log('[StaffNotificationService] Notification created:', { type, title });
      return formatted;
    } catch (error) {
      console.error('[StaffNotificationService] Error:', error);
      return null;
    }
  }

  async notifyCampaignProgress({ organizationId, organizationName, campaignId, campaignName, progress }) {
    return this.createNotification({
      type: 'campaign_progress',
      title: 'Campaign Needs Attention',
      message: `${campaignName} is ${progress}% complete and will need more leads soon.`,
      severity: progress >= 95 ? 'critical' : 'warning',
      metadata: {
        organizationId,
        organizationName,
        campaignId,
        campaignName,
        progress,
        actionUrl: `/campaigns?id=${campaignId}`
      }
    });
  }

  async notifyPromptEngineerRequest({ organizationId, organizationName, userId, userName, userPhone, issue, urgency = 'medium' }) {
    return this.createNotification({
      type: 'prompt_engineer_request',
      title: 'Prompt Engineer Requested',
      message: `${userName || 'A user'} from ${organizationName} needs prompt engineer help: ${issue}`,
      severity: urgency === 'high' ? 'critical' : urgency === 'medium' ? 'warning' : 'info',
      metadata: {
        organizationId,
        organizationName,
        userId,
        userName,
        userPhone,
        issue,
        urgency,
        actionUrl: '/prompt-engineer'
      }
    });
  }

  async notifySupportTicket({ ticketId, organizationId, organizationName, userId, userName, userEmail, subject, priority }) {
    return this.createNotification({
      type: 'support_ticket',
      title: 'New Support Ticket',
      message: `${userName || userEmail} created a ticket: ${subject}`,
      severity: priority === 'urgent' || priority === 'high' ? 'critical' : priority === 'medium' ? 'warning' : 'info',
      metadata: {
        ticketId,
        organizationId,
        organizationName,
        userId,
        userName,
        userEmail,
        subject,
        priority,
        actionUrl: '/staff-support'
      }
    });
  }

  async notifySystemAlert({ title, message, severity = 'warning', metadata = {} }) {
    return this.createNotification({
      type: 'system_alert',
      title,
      message,
      severity,
      metadata
    });
  }
}

const staffNotificationService = new StaffNotificationService();
export default staffNotificationService;
