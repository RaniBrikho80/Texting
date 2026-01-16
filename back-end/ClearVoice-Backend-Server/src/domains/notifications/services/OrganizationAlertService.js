import { createClient } from '@supabase/supabase-js';
import { logInfo, logError, logDebug, logWarn } from '../../../shared/logger.js';
import { smsDeliveryService } from './SMSDeliveryService.js';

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

            const deliveryResults = await this._deliverToRecipients(
                organizationId,
                alertType,
                setting.id,
                recipients,
                message,
                setting.delivery_method
            );

            this._markAlertSent(organizationId, alertType);

            logInfo('OrgAlertService', 'Alert delivered', { 
                organizationId, 
                alertType, 
                recipientCount: recipients.length,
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

    async _deliverToRecipients(organizationId, alertType, settingId, recipients, message, deliveryMethod) {
        const results = [];

        for (const recipient of recipients) {
            if (deliveryMethod === 'email' || deliveryMethod === 'both') {
                if (recipient.email) {
                    const emailResult = await this._sendEmail(
                        organizationId, alertType, settingId, recipient, message
                    );
                    results.push(emailResult);
                }
            }

            if (deliveryMethod === 'sms' || deliveryMethod === 'both') {
                if (recipient.phone_number) {
                    const smsResult = await this._sendSMS(
                        organizationId, alertType, settingId, recipient, message
                    );
                    results.push(smsResult);
                }
            }
        }

        return results;
    }

    async _sendEmail(organizationId, alertType, settingId, recipient, message) {
        try {
            logDebug('OrgAlertService', 'Sending email alert', { 
                alertType, 
                recipientEmail: recipient.email 
            });

            await this._logAlertDelivery(organizationId, alertType, settingId, {
                userId: recipient.id,
                email: recipient.email,
                channel: 'email',
                status: 'sent',
                message
            });

            return { success: true, channel: 'email', recipient: recipient.email };

        } catch (error) {
            logError('OrgAlertService', 'Email delivery failed', { 
                alertType, 
                recipientEmail: recipient.email,
                error: error.message 
            });

            await this._logAlertDelivery(organizationId, alertType, settingId, {
                userId: recipient.id,
                email: recipient.email,
                channel: 'email',
                status: 'failed',
                message,
                error: error.message
            });

            return { success: false, channel: 'email', recipient: recipient.email, error: error.message };
        }
    }

    async _sendSMS(organizationId, alertType, settingId, recipient, message) {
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

            await this._logAlertDelivery(organizationId, alertType, settingId, {
                userId: recipient.id,
                phone: recipient.phone_number,
                channel: 'sms',
                status,
                message,
                error: twilioResult?.error
            });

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

            await this._logAlertDelivery(organizationId, alertType, settingId, {
                userId: recipient.id,
                phone: recipient.phone_number,
                channel: 'sms',
                status: 'failed',
                message,
                error: error.message
            });

            return { success: false, channel: 'sms', recipient: recipient.phone_number, error: error.message };
        }
    }

    async _logAlertDelivery(organizationId, alertType, settingId, deliveryData) {
        try {
            await this._getSupabaseClient()
                .from('notification_alert_log')
                .insert({
                    organization_id: organizationId,
                    alert_type: alertType,
                    setting_id: settingId,
                    recipient_user_id: deliveryData.userId,
                    recipient_email: deliveryData.email || null,
                    recipient_phone: deliveryData.phone || null,
                    delivery_channel: deliveryData.channel,
                    delivery_status: deliveryData.status,
                    message_content: deliveryData.message,
                    error_message: deliveryData.error || null,
                    delivered_at: deliveryData.status === 'sent' ? new Date().toISOString() : null
                });
        } catch (error) {
            logError('OrgAlertService', 'Failed to log alert delivery', { error: error.message });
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
