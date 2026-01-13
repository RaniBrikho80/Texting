import express from 'express';
import { SMSScheduledCampaignService } from '../services/SMSScheduledCampaignService.js';
import { logInfo, logError } from '../../../shared/logger.js';

const router = express.Router();

router.get('/', async (req, res) => {
    try {
        const organizationId = req.organization?.id || req.user?.organization_id || req.headers['x-organization-id'];
        
        if (!organizationId) {
            return res.status(400).json({
                success: false,
                error: 'Organization ID required'
            });
        }

        const campaigns = await SMSScheduledCampaignService.listCampaigns(organizationId);
        
        res.json({
            success: true,
            campaigns
        });
    } catch (error) {
        logError('ScheduledCampaignRoutes', 'Failed to list campaigns', { error: error.message });
        res.status(500).json({
            success: false,
            error: error.message
        });
    }
});

router.get('/import/voice-campaigns', async (req, res) => {
    try {
        const organizationId = req.organization?.id || req.user?.organization_id || req.headers['x-organization-id'];
        
        if (!organizationId) {
            return res.status(400).json({
                success: false,
                error: 'Organization ID required'
            });
        }

        const campaigns = await SMSScheduledCampaignService.listVoiceCampaigns(organizationId);

        res.json({
            success: true,
            campaigns
        });
    } catch (error) {
        logError('ScheduledCampaignRoutes', 'Failed to list voice campaigns', { error: error.message });
        res.status(500).json({
            success: false,
            error: error.message
        });
    }
});

router.get('/import/voice-campaigns/:voiceCampaignId/leads', async (req, res) => {
    try {
        const organizationId = req.organization?.id || req.user?.organization_id || req.headers['x-organization-id'];
        const { voiceCampaignId } = req.params;
        
        if (!organizationId) {
            return res.status(400).json({
                success: false,
                error: 'Organization ID required'
            });
        }

        const result = await SMSScheduledCampaignService.getVoiceCampaignLeads(voiceCampaignId, organizationId);

        res.json({
            success: true,
            ...result
        });
    } catch (error) {
        logError('ScheduledCampaignRoutes', 'Failed to get voice campaign leads', { error: error.message });
        res.status(500).json({
            success: false,
            error: error.message
        });
    }
});

router.get('/:id', async (req, res) => {
    try {
        const organizationId = req.organization?.id || req.user?.organization_id || req.headers['x-organization-id'];
        const { id } = req.params;
        
        if (!organizationId) {
            return res.status(400).json({
                success: false,
                error: 'Organization ID required'
            });
        }

        const campaign = await SMSScheduledCampaignService.getCampaign(id, organizationId);
        
        if (!campaign) {
            return res.status(404).json({
                success: false,
                error: 'Campaign not found'
            });
        }

        res.json({
            success: true,
            campaign
        });
    } catch (error) {
        logError('ScheduledCampaignRoutes', 'Failed to get campaign', { error: error.message });
        res.status(500).json({
            success: false,
            error: error.message
        });
    }
});

router.post('/', async (req, res) => {
    try {
        const organizationId = req.organization?.id || req.user?.organization_id || req.headers['x-organization-id'];
        const userId = req.user?.id;
        
        if (!organizationId) {
            return res.status(400).json({
                success: false,
                error: 'Organization ID required'
            });
        }

        const {
            name,
            description,
            message_template,
            use_ai_personalization,
            ai_context,
            scheduled_start_time,
            timezone,
            send_rate_per_minute,
            leads
        } = req.body;

        if (!name || !message_template || !leads || leads.length === 0) {
            return res.status(400).json({
                success: false,
                error: 'Name, message template, and at least one lead are required'
            });
        }

        const campaign = await SMSScheduledCampaignService.createCampaign({
            organizationId,
            userId,
            name,
            description,
            messageTemplate: message_template,
            useAiPersonalization: use_ai_personalization || false,
            aiContext: ai_context,
            scheduledStartTime: scheduled_start_time,
            timezone: timezone || 'America/New_York',
            sendRatePerMinute: send_rate_per_minute || 60,
            leads
        });

        logInfo('ScheduledCampaignRoutes', 'Campaign created', {
            campaignId: campaign.id,
            organizationId,
            leadCount: leads.length
        });

        res.status(201).json({
            success: true,
            campaign
        });
    } catch (error) {
        logError('ScheduledCampaignRoutes', 'Failed to create campaign', { error: error.message });
        res.status(500).json({
            success: false,
            error: error.message
        });
    }
});

router.put('/:id', async (req, res) => {
    try {
        const organizationId = req.organization?.id || req.user?.organization_id || req.headers['x-organization-id'];
        const { id } = req.params;
        
        if (!organizationId) {
            return res.status(400).json({
                success: false,
                error: 'Organization ID required'
            });
        }

        const campaign = await SMSScheduledCampaignService.updateCampaign(id, organizationId, req.body);

        res.json({
            success: true,
            campaign
        });
    } catch (error) {
        logError('ScheduledCampaignRoutes', 'Failed to update campaign', { error: error.message });
        res.status(500).json({
            success: false,
            error: error.message
        });
    }
});

router.delete('/:id', async (req, res) => {
    try {
        const organizationId = req.organization?.id || req.user?.organization_id || req.headers['x-organization-id'];
        const { id } = req.params;
        
        if (!organizationId) {
            return res.status(400).json({
                success: false,
                error: 'Organization ID required'
            });
        }

        await SMSScheduledCampaignService.deleteCampaign(id, organizationId);

        res.json({
            success: true,
            message: 'Campaign deleted successfully'
        });
    } catch (error) {
        logError('ScheduledCampaignRoutes', 'Failed to delete campaign', { error: error.message });
        res.status(500).json({
            success: false,
            error: error.message
        });
    }
});

router.post('/:id/start', async (req, res) => {
    try {
        const organizationId = req.organization?.id || req.user?.organization_id || req.headers['x-organization-id'];
        const { id } = req.params;
        
        if (!organizationId) {
            return res.status(400).json({
                success: false,
                error: 'Organization ID required'
            });
        }

        const campaign = await SMSScheduledCampaignService.startCampaign(id, organizationId);

        logInfo('ScheduledCampaignRoutes', 'Campaign started', { campaignId: id, organizationId });

        res.json({
            success: true,
            campaign
        });
    } catch (error) {
        logError('ScheduledCampaignRoutes', 'Failed to start campaign', { error: error.message });
        res.status(500).json({
            success: false,
            error: error.message
        });
    }
});

router.post('/:id/pause', async (req, res) => {
    try {
        const organizationId = req.organization?.id || req.user?.organization_id || req.headers['x-organization-id'];
        const { id } = req.params;
        
        if (!organizationId) {
            return res.status(400).json({
                success: false,
                error: 'Organization ID required'
            });
        }

        const campaign = await SMSScheduledCampaignService.pauseCampaign(id, organizationId);

        logInfo('ScheduledCampaignRoutes', 'Campaign paused', { campaignId: id, organizationId });

        res.json({
            success: true,
            campaign
        });
    } catch (error) {
        logError('ScheduledCampaignRoutes', 'Failed to pause campaign', { error: error.message });
        res.status(500).json({
            success: false,
            error: error.message
        });
    }
});

router.get('/:id/stats', async (req, res) => {
    try {
        const organizationId = req.organization?.id || req.user?.organization_id || req.headers['x-organization-id'];
        const { id } = req.params;
        
        if (!organizationId) {
            return res.status(400).json({
                success: false,
                error: 'Organization ID required'
            });
        }

        const stats = await SMSScheduledCampaignService.getCampaignStats(id, organizationId);

        res.json({
            success: true,
            stats
        });
    } catch (error) {
        logError('ScheduledCampaignRoutes', 'Failed to get campaign stats', { error: error.message });
        res.status(500).json({
            success: false,
            error: error.message
        });
    }
});

export default router;
