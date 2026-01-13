import express from 'express';
import { authenticateToken } from '../../../shared/middleware/auth.js';
import ConversationService from '../services/ConversationService.js';
import DNCService from '../services/DNCService.js';
import MessageQueueService from '../services/MessageQueueService.js';
import twilioMessaging from '../services/TwilioMessagingService.js';
import { logInfo, logError, logWarn } from '../../../shared/logger.js';

const router = express.Router();

router.get('/conversations', authenticateToken, async (req, res) => {
    try {
        const organizationId = req.user?.organization_id;

        if (!organizationId) {
            return res.status(400).json({
                success: false,
                error: 'organization_id required'
            });
        }

        const filters = {
            status: req.query.status || null,
            campaignId: req.query.campaign_id || null,
            search: req.query.search || null,
            limit: parseInt(req.query.limit) || 50,
            offset: parseInt(req.query.offset) || 0
        };

        const conversations = await ConversationService.listConversationsForOrganization(
            organizationId,
            filters
        );

        res.json({
            success: true,
            conversations,
            filters
        });

    } catch (error) {
        logError('ConversationRoutes', 'Failed to list conversations', {
            error: error.message
        });

        res.status(500).json({
            success: false,
            error: error.message
        });
    }
});

router.get('/dnc', authenticateToken, async (req, res) => {
    try {
        const organizationId = req.user?.organization_id;

        const options = {
            limit: parseInt(req.query.limit) || 50,
            offset: parseInt(req.query.offset) || 0,
            search: req.query.search || null
        };

        const dncList = await DNCService.getDNCList(organizationId, options);

        res.json({
            success: true,
            ...dncList
        });

    } catch (error) {
        logError('ConversationRoutes', 'Failed to get DNC list', {
            error: error.message
        });

        res.status(500).json({
            success: false,
            error: error.message
        });
    }
});

router.delete('/dnc/:phoneNumber', authenticateToken, async (req, res) => {
    try {
        const organizationId = req.user?.organization_id;
        const phoneNumber = req.params.phoneNumber;
        const userId = req.user?.id;

        await DNCService.removeFromDNC(organizationId, phoneNumber, userId);

        logInfo('ConversationRoutes', 'Phone removed from DNC', {
            organizationId,
            phone: phoneNumber,
            userId
        });

        res.json({
            success: true,
            message: 'Phone removed from do-not-contact list'
        });

    } catch (error) {
        logError('ConversationRoutes', 'Failed to remove from DNC', {
            error: error.message
        });

        res.status(500).json({
            success: false,
            error: error.message
        });
    }
});

router.get('/conversations/:id', authenticateToken, async (req, res) => {
    try {
        const conversationId = req.params.id;
        const organizationId = req.user?.organization_id;

        const { data: conversation, error } = await ConversationService.supabase
            .from('texting_conversations')
            .select('*, campaign:campaigns(name)')
            .eq('id', conversationId)
            .eq('organization_id', organizationId)
            .single();

        if (error || !conversation) {
            return res.status(404).json({
                success: false,
                error: 'Conversation not found'
            });
        }

        res.json({
            success: true,
            conversation
        });

    } catch (error) {
        logError('ConversationRoutes', 'Failed to get conversation', {
            error: error.message
        });

        res.status(500).json({
            success: false,
            error: error.message
        });
    }
});

router.get('/conversations/:id/messages', authenticateToken, async (req, res) => {
    try {
        const conversationId = req.params.id;
        const organizationId = req.user?.organization_id;

        const { data: conversation } = await ConversationService.supabase
            .from('texting_conversations')
            .select('organization_id')
            .eq('id', conversationId)
            .single();

        if (!conversation || conversation.organization_id !== organizationId) {
            return res.status(404).json({
                success: false,
                error: 'Conversation not found'
            });
        }

        const limit = parseInt(req.query.limit) || 50;
        const offset = parseInt(req.query.offset) || 0;

        const messages = await ConversationService.getConversationThread(
            conversationId,
            limit,
            offset
        );

        res.json({
            success: true,
            messages,
            limit,
            offset
        });

    } catch (error) {
        logError('ConversationRoutes', 'Failed to get messages', {
            error: error.message
        });

        res.status(500).json({
            success: false,
            error: error.message
        });
    }
});

router.post('/conversations/:id/reply', authenticateToken, async (req, res) => {
    try {
        const conversationId = req.params.id;
        const organizationId = req.user?.organization_id;
        const { message } = req.body;

        if (!message || message.trim().length === 0) {
            return res.status(400).json({
                success: false,
                error: 'Message text is required'
            });
        }

        if (message.length > 1600) {
            return res.status(400).json({
                success: false,
                error: 'Message exceeds maximum length of 1600 characters'
            });
        }

        const { data: conversation } = await ConversationService.supabase
            .from('texting_conversations')
            .select('organization_id, external_phone, campaign_id, status, campaigns(messaging_service_sid, organization_phone)')
            .eq('id', conversationId)
            .single();

        if (!conversation || conversation.organization_id !== organizationId) {
            return res.status(404).json({
                success: false,
                error: 'Conversation not found'
            });
        }

        const isDNC = await DNCService.checkDNC(organizationId, conversation.external_phone);
        if (isDNC) {
            return res.status(403).json({
                success: false,
                error: 'Cannot send message - phone number is on do-not-contact list'
            });
        }

        const messagingServiceSid = conversation.campaigns?.messaging_service_sid || null;
        const fromPhone = conversation.campaigns?.organization_phone || null;

        if (!messagingServiceSid && !fromPhone) {
            return res.status(400).json({
                success: false,
                error: 'Campaign has no messaging service or phone number configured'
            });
        }

        const result = await twilioMessaging.sendSMS({
            organizationId,
            messagingServiceSid,
            toPhone: conversation.external_phone,
            body: message.trim(),
            fromPhone
        });

        if (!result.success) {
            return res.status(500).json({
                success: false,
                error: 'Failed to send message: ' + result.error
            });
        }

        const conversationService = new ConversationService();
        await conversationService.addMessage(conversationId, 'outbound', message.trim(), {
            fromPhone: fromPhone || undefined,
            toPhone: conversation.external_phone,
            twilioSid: result.messageSid,
            deliveryStatus: result.status
        });

        logInfo('ConversationRoutes', 'Manual reply sent', {
            conversationId,
            messageSid: result.messageSid,
            userId: req.user?.id
        });

        res.json({
            success: true,
            message: 'Reply sent successfully',
            messageSid: result.messageSid,
            status: result.status
        });

    } catch (error) {
        logError('ConversationRoutes', 'Failed to send reply', {
            error: error.message
        });

        res.status(500).json({
            success: false,
            error: error.message
        });
    }
});

router.post('/conversations/:id/dnc', authenticateToken, async (req, res) => {
    try {
        const conversationId = req.params.id;
        const organizationId = req.user?.organization_id;
        const userId = req.user?.id;

        const { data: conversation } = await ConversationService.supabase
            .from('texting_conversations')
            .select('organization_id, external_phone')
            .eq('id', conversationId)
            .single();

        if (!conversation || conversation.organization_id !== organizationId) {
            return res.status(404).json({
                success: false,
                error: 'Conversation not found'
            });
        }

        const reason = req.body.reason || 'Manual addition by user';

        await DNCService.addToDNC(
            organizationId,
            conversation.external_phone,
            'manual',
            conversationId,
            reason,
            userId
        );

        logInfo('ConversationRoutes', 'Phone manually added to DNC', {
            conversationId,
            phone: conversation.external_phone,
            userId
        });

        res.json({
            success: true,
            message: 'Phone added to do-not-contact list'
        });

    } catch (error) {
        logError('ConversationRoutes', 'Failed to add to DNC', {
            error: error.message
        });

        res.status(500).json({
            success: false,
            error: error.message
        });
    }
});

router.get('/stats', authenticateToken, async (req, res) => {
    try {
        const organizationId = req.user?.organization_id;
        const campaignId = req.query.campaign_id || null;

        const conversationStats = await ConversationService.getConversationStats(
            organizationId,
            campaignId
        );

        const queueStats = await MessageQueueService.getQueueStatus(organizationId);

        const dncStats = await DNCService.getDNCStats(organizationId);

        res.json({
            success: true,
            stats: {
                conversations: conversationStats,
                queue: queueStats,
                dnc: dncStats
            }
        });

    } catch (error) {
        logError('ConversationRoutes', 'Failed to get stats', {
            error: error.message
        });

        res.status(500).json({
            success: false,
            error: error.message
        });
    }
});

router.post('/messages/send', authenticateToken, async (req, res) => {
    try {
        const organizationId = req.user?.organization_id;
        const { conversationId, message, toPhone, campaignId, priority = 5 } = req.body;

        if (!message || message.trim().length === 0) {
            return res.status(400).json({
                success: false,
                error: 'Message text is required'
            });
        }

        if (message.length > 1600) {
            return res.status(400).json({
                success: false,
                error: 'Message exceeds maximum length of 1600 characters'
            });
        }

        let conversation;
        const conversationService = new ConversationService();

        if (conversationId) {
            const { data: conv } = await ConversationService.supabase
                .from('texting_conversations')
                .select('*, campaigns(messaging_service_sid, organization_phone)')
                .eq('id', conversationId)
                .eq('organization_id', organizationId)
                .single();

            if (!conv) {
                return res.status(404).json({
                    success: false,
                    error: 'Conversation not found'
                });
            }
            conversation = conv;
        } else if (toPhone) {
            conversation = await conversationService.getOrCreateConversation(
                organizationId,
                campaignId || null,
                toPhone
            );
        } else {
            return res.status(400).json({
                success: false,
                error: 'Either conversationId or toPhone is required'
            });
        }

        const isDNC = await DNCService.checkDNC(organizationId, conversation.external_phone);
        if (isDNC) {
            return res.status(403).json({
                success: false,
                error: 'Cannot send message - phone number is on do-not-contact list'
            });
        }

        const result = await MessageQueueService.enqueueMessage(
            organizationId,
            conversation.id,
            message.trim(),
            {
                priority: Math.min(Math.max(priority, 1), 10),
                source: 'manual_send',
                campaign_id: campaignId || null,
                user_id: req.user?.id
            }
        );

        if (!result.success) {
            return res.status(500).json({
                success: false,
                error: 'Failed to enqueue message: ' + result.error
            });
        }

        logInfo('ConversationRoutes', 'Message enqueued for sending', {
            conversationId: conversation.id,
            queueId: result.queueId,
            userId: req.user?.id
        });

        res.json({
            success: true,
            message: 'Message enqueued for sending',
            conversationId: conversation.id,
            queueId: result.queueId,
            status: 'queued'
        });

    } catch (error) {
        logError('ConversationRoutes', 'Failed to enqueue message', {
            error: error.message
        });

        res.status(500).json({
            success: false,
            error: error.message
        });
    }
});

export default router;
