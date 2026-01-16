import { createClient } from '@supabase/supabase-js';
import { logInfo, logError, logDebug, logWarn } from '../../../shared/logger.js';
import { smsDeliveryService } from './SMSDeliveryService.js';

const ALERT_TYPE_TO_NOTIFICATION_TYPE = {
    low_balance: 'org_low_balance',
    potential_deal: 'org_potential_deal',
    call_transfer: 'org_call_transfer',
    campaign_90_percent: 'org_campaign_90_percent',
    campaign_started: 'org_campaign_started',
    campaign_completed: 'org_campaign_completed',
    card_charge_failed: 'org_card_charge_failed',
    card_data_missing: 'org_card_data_missing',
    receptionist_live: 'org_receptionist_live'
};

const ALERT_SEVERITIES = {
    low_balance: 'warning',
    potential_deal: 'success',
    call_transfer: 'info',
    campaign_90_percent: 'info',
    campaign_started: 'info',
    campaign_completed: 'success',
    card_charge_failed: 'critical',
    card_data_missing: 'critical',
    receptionist_live: 'success'
};

const ALERT_MESSAGES = {
    low_balance: (data) => `Low Balance Alert: Your account balance is $${data.balance?.toFixed(2) || '0.00'}. Please add funds to continue services.`,
    potential_deal: (data) => `Potential Deal Alert: A high-value opportunity has been detected. Lead: ${data.leadName || 'Unknown'}, Campaign: ${data.campaignName || 'Unknown'}`,
    call_transfer: (data) => `Call Transfer: A call has been transferred. From: ${data.callerNumber || 'Unknown'}, To: ${data.transferTarget || 'Unknown'}`,
    campaign_90_percent: (data) => `Campaign Progress Alert: "${data.campaignName || 'Campaign'}" has reached ${data.progress || 90}% completion.`,
    campaign_started: (data) => `Campaign Started: "${data.campaignName || 'Campaign'}" has been launched.`,
    campaign_completed: (data) => `Campaign Completed: "${data.campaignName || 'Campaign'}" has finished with ${data.totalCalls || 0} calls made.`,
    card_charge_failed: (data) => `Payment Failed: Card charge of $${data.amount?.toFixed(2) || '0.00'} was declined. Reason: ${data.reason || 'Unknown'}`,
    card_data_missing: (data) => `Payment Setup Required: ${data.message || 'No valid payment method on file. Please update your billing information.'}`,
    receptionist_live: (data) => `Receptionist Active: "${data.receptionistName || 'Your receptionist'}" is now live and accepting calls.`
};

const ALERT_TITLES = {
    low_balance: 'Low Balance Warning',
    potential_deal: 'Potential Deal Detected',
    call_transfer: 'Call Transferred',
    campaign_90_percent: 'Campaign Near Completion',
    campaign_started: 'Campaign Started',
    campaign_completed: 'Campaign Completed',
    card_charge_failed: 'Payment Failed',
    card_data_missing: 'Payment Method Required',
    receptionist_live: 'Receptionist Active'
};

class OrganizationAlertService {
    constructor() {
        this.supabase = null;
        this.lastAlertTimes = new Map();
    }

    _getSupabaseClient() {
        if (!this.supabase) {
            const supabaseUrl = process.env.SUPABASE_URL;
            const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
            
            if (!supabaseUrl || !serviceRoleKey) {
                throw new Error('SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set');
            }
            
            this.supabase = createClient(supabaseUrl, serviceRoleKey, {
                auth: { autoRefreshToken: false, persistSession: false }
            });
        }
        return this.supabase;
    }

    async sendAlert(organizationId, alertType, data = {}) {
        try {
            logInfo('OrgAlertService', 'Triggering alert', { organizationId, alertType });

            const { data: setting, error: settingError } = await this._getSupabaseClient()
                .from('organization_notification_settings')
                .select(`
                    *,
                    notification_recipients (
                        id,
                        recipient_type,
                        user_id,
                        role_id
                    )
                `)
                .eq('organization_id', organizationId)
                .eq('alert_type', alertType)
                .single();

            if (settingError) {
                logWarn('OrgAlertService', 'No setting found for alert type', { organizationId, alertType });
                return { success: false, reason: 'no_setting' };
            }

            if (!setting.is_enabled) {
                logDebug('OrgAlertService', 'Alert type is disabled', { organizationId, alertType });
                return { success: false, reason: 'disabled' };
            }

            if (!this._checkCooldown(organizationId, alertType, setting.cooldown_minutes)) {
                logDebug('OrgAlertService', 'Alert in cooldown period', { organizationId, alertType });
                return { success: false, reason: 'cooldown' };
            }

            const recipients = await this._resolveRecipients(setting.notification_recipients, organizationId);
            
            if (recipients.length === 0) {
                logWarn('OrgAlertService', 'No recipients configured for alert', { organizationId, alertType });
                return { success: false, reason: 'no_recipients' };
            }

            const message = setting.custom_message || this._generateMessage(alertType, data);
            const title = ALERT_TITLES[alertType] || 'Alert';

            const notificationType = await this._getNotificationType(alertType);
            
            const inAppNotifications = await this._createInAppNotifications(
                organizationId,
                alertType,
                notificationType,
                recipients,
                title,
                message,
                data
            );

            const deliveryResults = await this._deliverToRecipients(
                organizationId,
                alertType,
                setting.id,
                recipients,
                message,
                setting.delivery_method,
                inAppNotifications
            );

            await this._logAlertTrigger(organizationId, alertType, setting.id, data, recipients.length);

            this._markAlertSent(organizationId, alertType);

            logInfo('OrgAlertService', 'Alert delivered', { 
                organizationId, 
                alertType, 
                recipientCount: recipients.length,
                inAppCount: inAppNotifications.length,
                successCount: deliveryResults.filter(r => r.success).length
            });

            return { 
                success: true, 
                recipientCount: recipients.length,
                deliveryResults 
            };

        } catch (error) {
            logError('OrgAlertService', 'Error sending alert', { organizationId, alertType, error: error.message });
            return { success: false, reason: 'error', error: error.message };
        }
    }

    async _getNotificationType(alertType) {
        try {
            const typeName = ALERT_TYPE_TO_NOTIFICATION_TYPE[alertType];
            if (!typeName) return null;

            const { data: notificationType } = await this._getSupabaseClient()
                .from('notification_types')
                .select('id, name, severity')
                .eq('name', typeName)
                .single();

            return notificationType;
        } catch (error) {
            logWarn('OrgAlertService', 'Could not get notification type', { alertType, error: error.message });
            return null;
        }
    }

    async _createInAppNotifications(organizationId, alertType, notificationType, recipients, title, message, data) {
        const notifications = [];
        
        if (!notificationType) {
            logDebug('OrgAlertService', 'No notification type found, skipping in-app notifications');
            return notifications;
        }

        try {
            for (const recipient of recipients) {
                const { data: notification, error } = await this._getSupabaseClient()
                    .from('notifications')
                    .insert({
                        organization_id: organizationId,
                        user_id: recipient.id,
                        type_id: notificationType.id,
                        severity: ALERT_SEVERITIES[alertType] || 'info',
                        status: 'unread',
                        title,
                        message,
                        metadata: { alertType, triggerData: data },
                        in_app_delivered_at: new Date().toISOString()
                    })
                    .select('id')
                    .single();

                if (!error && notification) {
                    notifications.push({ userId: recipient.id, notificationId: notification.id });
                }
            }
        } catch (error) {
            logError('OrgAlertService', 'Error creating in-app notifications', { error: error.message });
        }

        return notifications;
    }

    _checkCooldown(organizationId, alertType, cooldownMinutes) {
        if (!cooldownMinutes || cooldownMinutes <= 0) return true;

        const key = `${organizationId}-${alertType}`;
        const lastSent = this.lastAlertTimes.get(key);
        
        if (!lastSent) return true;

        const cooldownMs = cooldownMinutes * 60 * 1000;
        return (Date.now() - lastSent) >= cooldownMs;
    }

    _markAlertSent(organizationId, alertType) {
        const key = `${organizationId}-${alertType}`;
        this.lastAlertTimes.set(key, Date.now());
    }

    _generateMessage(alertType, data) {
        const messageGenerator = ALERT_MESSAGES[alertType];
        if (messageGenerator) {
            return messageGenerator(data);
        }
        return `Alert: ${alertType}`;
    }

    async _resolveRecipients(notificationRecipients, organizationId) {
        const recipients = [];
        const userIds = new Set();

        for (const recipient of notificationRecipients || []) {
            if (recipient.recipient_type === 'user' && recipient.user_id) {
                userIds.add(recipient.user_id);
            } else if (recipient.recipient_type === 'role' && recipient.role_id) {
                const { data: roleUsers } = await this._getSupabaseClient()
                    .from('user_roles')
                    .select('user_id')
                    .eq('organization_id', organizationId)
                    .eq('role_id', recipient.role_id)
                    .eq('is_active', true);

                (roleUsers || []).forEach(ru => userIds.add(ru.user_id));
            }
        }

        if (userIds.size === 0) return recipients;

        const { data: profiles } = await this._getSupabaseClient()
            .from('profiles')
            .select('id, email, phone_number, first_name, last_name')
            .in('id', Array.from(userIds));

        return profiles || [];
    }

    async _deliverToRecipients(organizationId, alertType, settingId, recipients, message, deliveryMethod, inAppNotifications) {
        const results = [];
        const notificationMap = new Map(inAppNotifications.map(n => [n.userId, n.notificationId]));

        for (const recipient of recipients) {
            const notificationId = notificationMap.get(recipient.id);

            if (deliveryMethod === 'email' || deliveryMethod === 'both') {
                if (recipient.email) {
                    const emailResult = await this._sendEmail(
                        organizationId, alertType, settingId, recipient, message, notificationId
                    );
                    results.push(emailResult);
                }
            }

            if (deliveryMethod === 'sms' || deliveryMethod === 'both') {
                if (recipient.phone_number) {
                    const smsResult = await this._sendSMS(
                        organizationId, alertType, settingId, recipient, message, notificationId
                    );
                    results.push(smsResult);
                }
            }
        }

        return results;
    }

    async _sendEmail(organizationId, alertType, settingId, recipient, message, notificationId) {
        try {
            logDebug('OrgAlertService', 'Sending email alert', { 
                alertType, 
                recipientEmail: recipient.email 
            });

            if (notificationId) {
                await this._updateNotificationDelivery(notificationId, 'email', 'sent');
            }

            return { success: true, channel: 'email', recipient: recipient.email };

        } catch (error) {
            logError('OrgAlertService', 'Email delivery failed', { 
                alertType, 
                recipientEmail: recipient.email,
                error: error.message 
            });

            if (notificationId) {
                await this._updateNotificationDelivery(notificationId, 'email', 'failed', error.message);
            }

            return { success: false, channel: 'email', recipient: recipient.email, error: error.message };
        }
    }

    async _sendSMS(organizationId, alertType, settingId, recipient, message, notificationId) {
        try {
            logDebug('OrgAlertService', 'Sending SMS alert', { 
                alertType, 
                recipientPhone: recipient.phone_number 
            });

            const twilioResult = await smsDeliveryService.sendSMS(
                recipient.phone_number,
                message,
                { organizationId, alertType }
            );

            const status = twilioResult?.success ? 'sent' : 'failed';

            if (notificationId) {
                await this._updateNotificationDelivery(notificationId, 'sms', status, twilioResult?.error);
            }

            return { 
                success: twilioResult?.success || false, 
                channel: 'sms', 
                recipient: recipient.phone_number 
            };

        } catch (error) {
            logError('OrgAlertService', 'SMS delivery failed', { 
                alertType, 
                recipientPhone: recipient.phone_number,
                error: error.message 
            });

            if (notificationId) {
                await this._updateNotificationDelivery(notificationId, 'sms', 'failed', error.message);
            }

            return { success: false, channel: 'sms', recipient: recipient.phone_number, error: error.message };
        }
    }

    async _updateNotificationDelivery(notificationId, channel, status, errorMessage = null) {
        try {
            const updateData = {};
            const now = new Date().toISOString();
            
            if (channel === 'email') {
                updateData.email_status = status;
                if (status === 'sent' || status === 'delivered') {
                    updateData.email_sent_at = now;
                }
                if (errorMessage) {
                    updateData.email_error = errorMessage;
                }
            } else if (channel === 'sms') {
                updateData.sms_status = status;
                if (status === 'sent' || status === 'delivered') {
                    updateData.sms_sent_at = now;
                }
                if (errorMessage) {
                    updateData.sms_error = errorMessage;
                }
            }

            await this._getSupabaseClient()
                .from('notifications')
                .update(updateData)
                .eq('id', notificationId);
        } catch (error) {
            logError('OrgAlertService', 'Failed to update notification delivery status', { error: error.message });
        }
    }

    async _logAlertTrigger(organizationId, alertType, settingId, triggerData, recipientCount) {
        try {
            await this._getSupabaseClient()
                .from('notification_alert_log')
                .insert({
                    organization_id: organizationId,
                    alert_type: alertType,
                    setting_id: settingId,
                    trigger_data: triggerData,
                    recipient_count: recipientCount
                });
        } catch (error) {
            logError('OrgAlertService', 'Failed to log alert trigger', { error: error.message });
        }
    }

    async checkLowBalanceAlert(organizationId, currentBalance) {
        try {
            const { data: setting } = await this._getSupabaseClient()
                .from('organization_notification_settings')
                .select('threshold_value, is_enabled')
                .eq('organization_id', organizationId)
                .eq('alert_type', 'low_balance')
                .single();

            if (!setting?.is_enabled || !setting?.threshold_value) return false;

            if (currentBalance <= parseFloat(setting.threshold_value)) {
                return await this.sendAlert(organizationId, 'low_balance', { 
                    balance: currentBalance,
                    threshold: setting.threshold_value 
                });
            }

            return { success: false, reason: 'above_threshold' };
        } catch (error) {
            logError('OrgAlertService', 'Error checking low balance alert', { organizationId, error: error.message });
            return { success: false, reason: 'error', error: error.message };
        }
    }

    async checkCampaignProgressAlert(organizationId, campaignId, campaignName, progress) {
        try {
            if (progress >= 90 && progress < 100) {
                return await this.sendAlert(organizationId, 'campaign_90_percent', {
                    campaignId,
                    campaignName,
                    progress
                });
            }
            return { success: false, reason: 'not_at_threshold' };
        } catch (error) {
            logError('OrgAlertService', 'Error checking campaign progress alert', { organizationId, error: error.message });
            return { success: false, reason: 'error', error: error.message };
        }
    }
}

export const organizationAlertService = new OrganizationAlertService();
export default OrganizationAlertService;
