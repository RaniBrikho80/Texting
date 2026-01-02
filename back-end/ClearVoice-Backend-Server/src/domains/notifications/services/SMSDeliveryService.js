import { createClient } from '@supabase/supabase-js';
import { logInfo, logError, logWarn, logDebug } from '../../../shared/logger.js';

class SMSDeliveryService {
    constructor() {
        this.supabase = null;
        this.twilioMessagingService = null;
        this.lojiqNotificationNumber = process.env.LOJIQ_NOTIFICATION_PHONE || process.env.TWILIO_PHONE_NUMBER;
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

    async _getTwilioService() {
        if (!this.twilioMessagingService) {
            const { default: TwilioMessagingService } = await import('../../texting/services/TwilioMessagingService.js');
            this.twilioMessagingService = new TwilioMessagingService();
        }
        return this.twilioMessagingService;
    }

    async getUserNotificationPreferences(userId, notificationType) {
        try {
            const { data, error } = await this._getSupabaseClient()
                .from('notification_preferences')
                .select('*')
                .eq('user_id', userId)
                .eq('notification_type', notificationType)
                .single();

            if (error && error.code !== 'PGRST116') {
                logError('SMSDelivery', 'Failed to fetch user preferences', { userId, error: error.message });
                return null;
            }

            return data || this._getDefaultPreferences(notificationType);
        } catch (error) {
            logError('SMSDelivery', 'Error getting user preferences', { userId, error: error.message });
            return this._getDefaultPreferences(notificationType);
        }
    }

    _getDefaultPreferences(notificationType) {
        return {
            enabled: true,
            delivery_method: 'both',
            frequency: 'realtime',
            sms_phone_number: null
        };
    }

    async getUserPhoneNumber(userId) {
        try {
            const { data, error } = await this._getSupabaseClient()
                .from('profiles')
                .select('phone_number')
                .eq('id', userId)
                .single();

            if (error) {
                logWarn('SMSDelivery', 'Failed to fetch user phone', { userId });
                return null;
            }

            return data?.phone_number;
        } catch (error) {
            logError('SMSDelivery', 'Error getting user phone', { error: error.message });
            return null;
        }
    }

    async sendNotificationSMS({
        userId,
        organizationId,
        notificationType,
        message,
        phoneNumber = null,
        notificationId = null,
        metadata = {}
    }) {
        try {
            logDebug('SMSDelivery', 'Processing SMS notification', { userId, notificationType });

            const prefs = await this.getUserNotificationPreferences(userId, notificationType);
            
            if (!prefs?.enabled) {
                logDebug('SMSDelivery', 'Notification disabled for user', { userId, notificationType });
                return { success: false, reason: 'notification_disabled' };
            }

            if (prefs.delivery_method !== 'sms' && prefs.delivery_method !== 'both') {
                logDebug('SMSDelivery', 'SMS delivery not enabled for user', { userId, deliveryMethod: prefs.delivery_method });
                return { success: false, reason: 'sms_not_enabled' };
            }

            const targetPhone = phoneNumber || prefs.sms_phone_number || await this.getUserPhoneNumber(userId);
            
            if (!targetPhone) {
                logWarn('SMSDelivery', 'No phone number available', { userId });
                return { success: false, reason: 'no_phone_number' };
            }

            const formattedPhone = this._formatPhoneNumber(targetPhone);
            if (!formattedPhone) {
                logWarn('SMSDelivery', 'Invalid phone number format', { userId, phone: targetPhone });
                return { success: false, reason: 'invalid_phone_format' };
            }

            const result = await this._sendSMS(formattedPhone, message, organizationId);

            await this._logSMSDelivery({
                notificationId,
                userId,
                organizationId,
                phoneNumber: formattedPhone,
                messageContent: message,
                notificationType,
                twilioMessageSid: result.messageSid,
                status: result.success ? 'sent' : 'failed',
                errorMessage: result.error
            });

            if (result.success) {
                logInfo('SMSDelivery', 'SMS sent successfully', { 
                    userId, 
                    notificationType, 
                    messageSid: result.messageSid 
                });
            } else {
                logError('SMSDelivery', 'SMS send failed', { 
                    userId, 
                    notificationType, 
                    error: result.error 
                });
            }

            return result;

        } catch (error) {
            logError('SMSDelivery', 'Error sending notification SMS', { 
                userId, 
                notificationType, 
                error: error.message 
            });
            return { success: false, error: error.message };
        }
    }

    async _sendSMS(toPhone, message, organizationId = null) {
        try {
            const twilioService = await this._getTwilioService();
            
            const result = await twilioService.sendSMS({
                organizationId: organizationId || process.env.LOJIQ_INTERNAL_ORG_ID,
                toPhone,
                body: message,
                fromPhone: this.lojiqNotificationNumber
            });

            return result;
        } catch (error) {
            logError('SMSDelivery', 'Twilio send failed', { error: error.message });
            return { success: false, error: error.message };
        }
    }

    _formatPhoneNumber(phone) {
        if (!phone) return null;
        
        const cleaned = phone.replace(/\D/g, '');
        
        if (cleaned.length === 10) {
            return `+1${cleaned}`;
        } else if (cleaned.length === 11 && cleaned.startsWith('1')) {
            return `+${cleaned}`;
        } else if (cleaned.length > 10 && cleaned.startsWith('1')) {
            return `+${cleaned}`;
        } else if (phone.startsWith('+')) {
            return phone;
        }
        
        return null;
    }

    async _logSMSDelivery({
        notificationId,
        userId,
        organizationId,
        phoneNumber,
        messageContent,
        notificationType,
        twilioMessageSid,
        status,
        errorMessage
    }) {
        try {
            await this._getSupabaseClient()
                .from('sms_notification_log')
                .insert({
                    notification_id: notificationId,
                    user_id: userId,
                    organization_id: organizationId,
                    phone_number: phoneNumber,
                    message_content: messageContent,
                    notification_type: notificationType,
                    twilio_message_sid: twilioMessageSid,
                    status,
                    error_message: errorMessage,
                    sent_at: status === 'sent' ? new Date().toISOString() : null
                });
        } catch (error) {
            logError('SMSDelivery', 'Failed to log SMS delivery', { error: error.message });
        }
    }

    async sendToRole({
        roleType,
        organizationId = null,
        notificationType,
        message,
        metadata = {}
    }) {
        try {
            logInfo('SMSDelivery', 'Sending to role', { roleType, organizationId, notificationType });

            let query = this._getSupabaseClient()
                .from('user_organization_roles')
                .select('user_id, users!inner(id, email), profiles!inner(phone_number)')
                .eq('role', roleType);

            if (organizationId) {
                query = query.eq('organization_id', organizationId);
            }

            const { data: roleUsers, error } = await query;

            if (error) {
                logError('SMSDelivery', 'Failed to fetch role users', { roleType, error: error.message });
                return { success: false, error: error.message };
            }

            const results = {
                total: roleUsers?.length || 0,
                sent: 0,
                failed: 0,
                skipped: 0
            };

            for (const roleUser of roleUsers || []) {
                const result = await this.sendNotificationSMS({
                    userId: roleUser.user_id,
                    organizationId,
                    notificationType,
                    message,
                    phoneNumber: roleUser.profiles?.phone_number,
                    metadata
                });

                if (result.success) {
                    results.sent++;
                } else if (result.reason === 'notification_disabled' || result.reason === 'sms_not_enabled') {
                    results.skipped++;
                } else {
                    results.failed++;
                }
            }

            logInfo('SMSDelivery', 'Role notification complete', { roleType, results });
            return { success: true, results };

        } catch (error) {
            logError('SMSDelivery', 'Error sending to role', { roleType, error: error.message });
            return { success: false, error: error.message };
        }
    }

    async sendBroadcast({
        subject,
        message,
        targetType,
        targetOrganizationId = null,
        deliveryMethod = 'sms',
        createdBy
    }) {
        try {
            logInfo('SMSDelivery', 'Starting broadcast', { targetType, deliveryMethod });

            const { data: broadcast, error: insertError } = await this._getSupabaseClient()
                .from('broadcast_messages')
                .insert({
                    created_by: createdBy,
                    subject,
                    message,
                    target_type: targetType,
                    target_organization_id: targetOrganizationId,
                    delivery_method: deliveryMethod,
                    status: 'sending'
                })
                .select()
                .single();

            if (insertError) {
                throw new Error(`Failed to create broadcast: ${insertError.message}`);
            }

            let users = [];

            if (targetType === 'all_users') {
                const { data } = await this._getSupabaseClient()
                    .from('profiles')
                    .select('id, phone_number, email')
                    .not('phone_number', 'is', null);
                users = data || [];
            } else if (targetType === 'org_admins') {
                const { data } = await this._getSupabaseClient()
                    .from('user_organization_roles')
                    .select('user_id, profiles!inner(id, phone_number)')
                    .eq('role', 'admin');
                users = data?.map(r => ({ id: r.user_id, phone_number: r.profiles?.phone_number })) || [];
            } else if (targetType === 'prompt_engineers') {
                const { data } = await this._getSupabaseClient()
                    .from('user_organization_roles')
                    .select('user_id, profiles!inner(id, phone_number)')
                    .eq('role', 'prompt_engineer');
                users = data?.map(r => ({ id: r.user_id, phone_number: r.profiles?.phone_number })) || [];
            } else if (targetType === 'specific_org' && targetOrganizationId) {
                const { data } = await this._getSupabaseClient()
                    .from('user_organization_roles')
                    .select('user_id, profiles!inner(id, phone_number)')
                    .eq('organization_id', targetOrganizationId);
                users = data?.map(r => ({ id: r.user_id, phone_number: r.profiles?.phone_number })) || [];
            }

            const uniqueUsers = [...new Map(users.map(u => [u.id, u])).values()];

            let successCount = 0;
            let failureCount = 0;

            for (const user of uniqueUsers) {
                if (!user.phone_number) {
                    failureCount++;
                    continue;
                }

                const result = await this._sendSMS(
                    this._formatPhoneNumber(user.phone_number),
                    message,
                    null
                );

                if (result.success) {
                    successCount++;
                } else {
                    failureCount++;
                }
            }

            await this._getSupabaseClient()
                .from('broadcast_messages')
                .update({
                    status: 'sent',
                    sent_at: new Date().toISOString(),
                    recipients_count: uniqueUsers.length,
                    success_count: successCount,
                    failure_count: failureCount
                })
                .eq('id', broadcast.id);

            logInfo('SMSDelivery', 'Broadcast complete', { 
                broadcastId: broadcast.id, 
                total: uniqueUsers.length,
                success: successCount,
                failed: failureCount
            });

            return {
                success: true,
                broadcastId: broadcast.id,
                results: {
                    total: uniqueUsers.length,
                    success: successCount,
                    failed: failureCount
                }
            };

        } catch (error) {
            logError('SMSDelivery', 'Broadcast failed', { targetType, error: error.message });
            return { success: false, error: error.message };
        }
    }

    async notifyPotentialDeal({ dealData, organizationId }) {
        try {
            const message = `🔥 Hot Lead! ${dealData.leadName || 'New Lead'} (${dealData.leadPhone || 'Unknown'}). ` +
                `Confidence: ${dealData.confidence}%. ` +
                (dealData.requestedCallback ? 'Wants callback. ' : '') +
                (dealData.requestedText ? 'Wants text. ' : '') +
                (dealData.requestedEmail ? 'Wants email. ' : '') +
                `View in Lojiq.`;

            return await this.sendToRole({
                roleType: 'admin',
                organizationId,
                notificationType: 'potential_deal_detected',
                message
            });
        } catch (error) {
            logError('SMSDelivery', 'Failed to notify potential deal', { error: error.message });
            return { success: false, error: error.message };
        }
    }

    async notifyCallTransfer({ transferData, organizationId }) {
        try {
            const message = `📞 Call Transferred! ${transferData.leadName || 'Lead'} (${transferData.leadPhone}) ` +
                `transferred to ${transferData.transferTarget}. Duration: ${transferData.duration || 'N/A'}.`;

            return await this.sendToRole({
                roleType: 'admin',
                organizationId,
                notificationType: 'call_transfer_completed',
                message
            });
        } catch (error) {
            logError('SMSDelivery', 'Failed to notify call transfer', { error: error.message });
            return { success: false, error: error.message };
        }
    }

    async notifyBalanceAlert({ alertType, organizationId, amount, balance }) {
        try {
            let message = '';
            
            if (alertType === 'low_balance') {
                message = `⚠️ Low Balance Alert! Your Lojiq account balance is $${balance}. Add funds to avoid interruptions.`;
            } else if (alertType === 'auto_recharge') {
                message = `💳 Auto-Recharge: Your account was charged $${amount}. New balance: $${balance}.`;
            } else if (alertType === 'payment_failed') {
                message = `❌ Payment Failed! Unable to charge your card. Please update payment method in Lojiq.`;
            } else if (alertType === 'balance_exhausted') {
                message = `🚨 Balance Exhausted! Your Lojiq balance is $0. Campaigns paused. Add funds immediately.`;
            }

            return await this.sendToRole({
                roleType: 'admin',
                organizationId,
                notificationType: alertType,
                message
            });
        } catch (error) {
            logError('SMSDelivery', 'Failed to notify balance alert', { error: error.message });
            return { success: false, error: error.message };
        }
    }
}

export default SMSDeliveryService;
export const smsDeliveryService = new SMSDeliveryService();
