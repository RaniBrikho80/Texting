import express from 'express';
import { createClient } from '@supabase/supabase-js';
import { logInfo, logError, logDebug } from '../../../shared/logger.js';

const router = express.Router();

const supabaseServiceRole = createClient(
    process.env.SUPABASE_URL,
    process.env.SUPABASE_SERVICE_ROLE_KEY
);

const DEFAULT_NOTIFICATION_TYPES = [
    { type: 'campaign_notifications', display_name: 'Campaign Notifications', description: 'Get notified when campaigns complete, pause, or have issues' },
    { type: 'lead_alerts', display_name: 'Lead Alerts', description: 'Notifications for new leads and high-priority prospects' },
    { type: 'call_transfer_notifications', display_name: 'Call Transfer Notifications', description: 'Alerts when calls are transferred to you' },
    { type: 'voicemail_alerts', display_name: 'Voicemail Alerts', description: 'Get notified about new voicemails' },
    { type: 'sms_reply_notifications', display_name: 'SMS Reply Notifications', description: 'Alerts when leads respond to text messages' },
    { type: 'system_alerts', display_name: 'System Alerts', description: 'Platform updates and maintenance notifications' },
    { type: 'balance_alerts', display_name: 'Balance Alerts', description: 'Low balance and payment notifications' },
    { type: 'potential_deal_alerts', display_name: 'Potential Deal Alerts', description: 'Get notified when AI detects high-value deals' }
];

router.get('/preferences', async (req, res) => {
    try {
        const userId = req.user.id;
        
        logDebug('NotificationPrefs', 'Fetching preferences', { userId });

        const { data: preferences, error } = await supabaseServiceRole
            .from('notification_preferences')
            .select('*')
            .eq('user_id', userId);

        if (error) {
            logError('NotificationPrefs', 'Failed to fetch preferences', { userId, error: error.message });
            return res.status(500).json({ error: 'Failed to fetch preferences' });
        }

        const prefsMap = {};
        (preferences || []).forEach(pref => {
            prefsMap[pref.notification_type] = {
                enabled: pref.enabled,
                delivery_method: pref.delivery_method || 'both',
                frequency: pref.frequency || 'realtime'
            };
        });

        const result = {
            notification_types: DEFAULT_NOTIFICATION_TYPES.map(nt => ({
                ...nt,
                enabled: prefsMap[nt.type]?.enabled ?? true,
                delivery_method: prefsMap[nt.type]?.delivery_method ?? 'both',
                frequency: prefsMap[nt.type]?.frequency ?? 'realtime'
            })),
            global_delivery_method: preferences?.[0]?.delivery_method || 'both',
            global_frequency: preferences?.[0]?.frequency || 'realtime',
            sms_phone_number: preferences?.[0]?.sms_phone_number || null
        };

        return res.json(result);

    } catch (error) {
        logError('NotificationPrefs', 'Error fetching preferences', { error: error.message });
        return res.status(500).json({ error: 'Internal server error' });
    }
});

router.put('/preferences', async (req, res) => {
    try {
        const userId = req.user.id;
        const { 
            notification_types, 
            global_delivery_method, 
            global_frequency,
            sms_phone_number 
        } = req.body;

        logInfo('NotificationPrefs', 'Updating preferences', { userId });

        if (global_delivery_method && !['email', 'sms', 'both'].includes(global_delivery_method)) {
            return res.status(400).json({ error: 'Invalid delivery method' });
        }

        if (global_frequency && !['realtime', 'hourly', 'daily'].includes(global_frequency)) {
            return res.status(400).json({ error: 'Invalid frequency' });
        }

        const upsertData = [];

        if (notification_types && Array.isArray(notification_types)) {
            for (const nt of notification_types) {
                upsertData.push({
                    user_id: userId,
                    notification_type: nt.type,
                    enabled: nt.enabled ?? true,
                    delivery_method: nt.delivery_method || global_delivery_method || 'both',
                    frequency: nt.frequency || global_frequency || 'realtime',
                    sms_phone_number: sms_phone_number || null,
                    updated_at: new Date().toISOString()
                });
            }
        } else {
            for (const nt of DEFAULT_NOTIFICATION_TYPES) {
                upsertData.push({
                    user_id: userId,
                    notification_type: nt.type,
                    enabled: true,
                    delivery_method: global_delivery_method || 'both',
                    frequency: global_frequency || 'realtime',
                    sms_phone_number: sms_phone_number || null,
                    updated_at: new Date().toISOString()
                });
            }
        }

        const { error } = await supabaseServiceRole
            .from('notification_preferences')
            .upsert(upsertData, { 
                onConflict: 'user_id,notification_type',
                ignoreDuplicates: false 
            });

        if (error) {
            logError('NotificationPrefs', 'Failed to update preferences', { userId, error: error.message });
            return res.status(500).json({ error: 'Failed to update preferences' });
        }

        logInfo('NotificationPrefs', 'Preferences updated successfully', { userId });
        return res.json({ success: true, message: 'Preferences updated successfully' });

    } catch (error) {
        logError('NotificationPrefs', 'Error updating preferences', { error: error.message });
        return res.status(500).json({ error: 'Internal server error' });
    }
});

router.put('/preferences/:notificationType', async (req, res) => {
    try {
        const userId = req.user.id;
        const { notificationType } = req.params;
        const { enabled, delivery_method, frequency } = req.body;

        logDebug('NotificationPrefs', 'Updating single preference', { userId, notificationType });

        const validTypes = DEFAULT_NOTIFICATION_TYPES.map(nt => nt.type);
        if (!validTypes.includes(notificationType)) {
            return res.status(400).json({ error: 'Invalid notification type' });
        }

        const updateData = {
            user_id: userId,
            notification_type: notificationType,
            updated_at: new Date().toISOString()
        };

        if (typeof enabled === 'boolean') updateData.enabled = enabled;
        if (delivery_method) updateData.delivery_method = delivery_method;
        if (frequency) updateData.frequency = frequency;

        const { error } = await supabaseServiceRole
            .from('notification_preferences')
            .upsert(updateData, { 
                onConflict: 'user_id,notification_type',
                ignoreDuplicates: false 
            });

        if (error) {
            logError('NotificationPrefs', 'Failed to update preference', { userId, notificationType, error: error.message });
            return res.status(500).json({ error: 'Failed to update preference' });
        }

        return res.json({ success: true });

    } catch (error) {
        logError('NotificationPrefs', 'Error updating preference', { error: error.message });
        return res.status(500).json({ error: 'Internal server error' });
    }
});

router.get('/delivery-log', async (req, res) => {
    try {
        const userId = req.user.id;
        const { limit = 50, offset = 0 } = req.query;

        const { data, error } = await supabaseServiceRole
            .from('sms_notification_log')
            .select('*')
            .eq('user_id', userId)
            .order('created_at', { ascending: false })
            .range(offset, offset + limit - 1);

        if (error) {
            return res.status(500).json({ error: 'Failed to fetch delivery log' });
        }

        return res.json({ deliveries: data || [] });

    } catch (error) {
        logError('NotificationPrefs', 'Error fetching delivery log', { error: error.message });
        return res.status(500).json({ error: 'Internal server error' });
    }
});

export default router;
