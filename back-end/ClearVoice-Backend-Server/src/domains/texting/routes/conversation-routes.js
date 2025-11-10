import express from 'express';
import { authenticateToken } from '../../../shared/middleware/auth.js';
import ConversationService from '../services/ConversationService.js';
import DNCService from '../services/DNCService.js';
import MessageQueueService from '../services/MessageQueueService.js';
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

export default router;
