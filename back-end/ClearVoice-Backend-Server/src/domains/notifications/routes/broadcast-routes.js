import express from 'express';
import { createClient } from '@supabase/supabase-js';
import { logInfo, logError } from '../../../shared/logger.js';
import { smsDeliveryService } from '../services/SMSDeliveryService.js';

const router = express.Router();

const supabaseServiceRole = createClient(
    process.env.SUPABASE_URL,
    process.env.SUPABASE_SERVICE_ROLE_KEY
);

const requireMasterAdmin = async (req, res, next) => {
    try {
        const userId = req.user.id;
        
        const { data: profile } = await supabaseServiceRole
            .from('profiles')
            .select('system_role')
            .eq('id', userId)
            .single();

        if (profile?.system_role !== 'master_admin') {
            return res.status(403).json({ error: 'Master admin access required' });
        }

        next();
    } catch (error) {
        logError('BroadcastRoutes', 'Auth check failed', { error: error.message });
        return res.status(500).json({ error: 'Authorization check failed' });
    }
};

router.use(requireMasterAdmin);

router.post('/send', async (req, res) => {
    try {
        const { 
            subject, 
            message, 
            target_type, 
            target_organization_id,
            delivery_method = 'sms'
        } = req.body;

        if (!message) {
            return res.status(400).json({ error: 'Message is required' });
        }

        if (!['all_users', 'org_admins', 'prompt_engineers', 'specific_org'].includes(target_type)) {
            return res.status(400).json({ error: 'Invalid target type' });
        }

        if (target_type === 'specific_org' && !target_organization_id) {
            return res.status(400).json({ error: 'Organization ID required for specific_org target' });
        }

        logInfo('BroadcastRoutes', 'Sending broadcast', { 
            targetType: target_type, 
            deliveryMethod: delivery_method,
            createdBy: req.user.id 
        });

        const result = await smsDeliveryService.sendBroadcast({
            subject: subject || 'Lojiq Notification',
            message,
            targetType: target_type,
            targetOrganizationId: target_organization_id,
            deliveryMethod: delivery_method,
            createdBy: req.user.id
        });

        if (result.success) {
            return res.json({
                success: true,
                broadcast_id: result.broadcastId,
                results: result.results
            });
        } else {
            return res.status(500).json({ error: result.error || 'Broadcast failed' });
        }

    } catch (error) {
        logError('BroadcastRoutes', 'Broadcast error', { error: error.message });
        return res.status(500).json({ error: 'Failed to send broadcast' });
    }
});

router.get('/history', async (req, res) => {
    try {
        const { limit = 50, offset = 0 } = req.query;

        const { data, error } = await supabaseServiceRole
            .from('broadcast_messages')
            .select(`
                *,
                creator:created_by(email, full_name)
            `)
            .order('created_at', { ascending: false })
            .range(offset, offset + parseInt(limit) - 1);

        if (error) {
            return res.status(500).json({ error: 'Failed to fetch broadcast history' });
        }

        return res.json({ broadcasts: data || [] });

    } catch (error) {
        logError('BroadcastRoutes', 'Error fetching history', { error: error.message });
        return res.status(500).json({ error: 'Internal server error' });
    }
});

router.get('/:broadcastId', async (req, res) => {
    try {
        const { broadcastId } = req.params;

        const { data: broadcast, error } = await supabaseServiceRole
            .from('broadcast_messages')
            .select(`
                *,
                creator:created_by(email, full_name)
            `)
            .eq('id', broadcastId)
            .single();

        if (error || !broadcast) {
            return res.status(404).json({ error: 'Broadcast not found' });
        }

        return res.json(broadcast);

    } catch (error) {
        logError('BroadcastRoutes', 'Error fetching broadcast', { error: error.message });
        return res.status(500).json({ error: 'Internal server error' });
    }
});

router.post('/system-maintenance', async (req, res) => {
    try {
        const { message, scheduled_time } = req.body;

        if (!message) {
            return res.status(400).json({ error: 'Message is required' });
        }

        const formattedMessage = `🔧 System Maintenance: ${message}` + 
            (scheduled_time ? ` - Scheduled: ${scheduled_time}` : '');

        const result = await smsDeliveryService.sendBroadcast({
            subject: 'System Maintenance Alert',
            message: formattedMessage,
            targetType: 'all_users',
            deliveryMethod: 'sms',
            createdBy: req.user.id
        });

        return res.json({
            success: result.success,
            results: result.results
        });

    } catch (error) {
        logError('BroadcastRoutes', 'System maintenance broadcast error', { error: error.message });
        return res.status(500).json({ error: 'Failed to send maintenance alert' });
    }
});

export default router;
