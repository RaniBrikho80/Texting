import express from 'express';
import DripCampaignService from '../services/DripCampaignService.js';
import { logError, logInfo } from '../../../shared/logger.js';

const router = express.Router();

router.post('/', async (req, res) => {
    try {
        const organizationId = req.organization?.id || req.user.organization_id || req.headers['x-organization-id'];
        const userId = req.user.id;

        const result = await DripCampaignService.createDripCampaign(
            organizationId,
            req.body,
            userId
        );

        res.json(result);
    } catch (error) {
        logError('DripCampaignRoutes', 'Failed to create campaign', {
            error: error.message
        });
        res.status(400).json({
            success: false,
            error: error.message
        });
    }
});

router.get('/', async (req, res) => {
    try {
        const organizationId = req.organization?.id || req.user.organization_id || req.headers['x-organization-id'];
        const { status, entryPoint } = req.query;

        const result = await DripCampaignService.listDripCampaigns(organizationId, {
            status,
            entryPoint
        });

        res.json(result);
    } catch (error) {
        logError('DripCampaignRoutes', 'Failed to list campaigns', {
            error: error.message
        });
        res.status(500).json({
            success: false,
            error: error.message
        });
    }
});

router.get('/:campaignId', async (req, res) => {
    try {
        const organizationId = req.organization?.id || req.user.organization_id || req.headers['x-organization-id'];
        const { campaignId } = req.params;
        const includeSteps = req.query.includeSteps !== 'false';

        const result = await DripCampaignService.getDripCampaign(
            campaignId,
            organizationId,
            includeSteps
        );

        res.json(result);
    } catch (error) {
        logError('DripCampaignRoutes', 'Failed to get campaign', {
            error: error.message
        });
        res.status(404).json({
            success: false,
            error: error.message
        });
    }
});

router.patch('/:campaignId', async (req, res) => {
    try {
        const organizationId = req.organization?.id || req.user.organization_id || req.headers['x-organization-id'];
        const { campaignId } = req.params;

        const result = await DripCampaignService.updateDripCampaign(
            campaignId,
            organizationId,
            req.body
        );

        res.json(result);
    } catch (error) {
        logError('DripCampaignRoutes', 'Failed to update campaign', {
            error: error.message
        });
        res.status(400).json({
            success: false,
            error: error.message
        });
    }
});

router.post('/:campaignId/approve', async (req, res) => {
    try {
        const organizationId = req.organization?.id || req.user.organization_id || req.headers['x-organization-id'];
        const userId = req.user.id;
        const { campaignId } = req.params;

        const result = await DripCampaignService.approveDripCampaign(
            campaignId,
            organizationId,
            userId
        );

        res.json(result);
    } catch (error) {
        logError('DripCampaignRoutes', 'Failed to approve campaign', {
            error: error.message
        });
        res.status(400).json({
            success: false,
            error: error.message
        });
    }
});

router.post('/:campaignId/reject', async (req, res) => {
    try {
        const organizationId = req.organization?.id || req.user.organization_id || req.headers['x-organization-id'];
        const userId = req.user.id;
        const { campaignId } = req.params;
        const { reason } = req.body;

        if (!reason) {
            return res.status(400).json({
                success: false,
                error: 'Rejection reason is required'
            });
        }

        const result = await DripCampaignService.rejectDripCampaign(
            campaignId,
            organizationId,
            userId,
            reason
        );

        res.json(result);
    } catch (error) {
        logError('DripCampaignRoutes', 'Failed to reject campaign', {
            error: error.message
        });
        res.status(400).json({
            success: false,
            error: error.message
        });
    }
});

router.post('/:campaignId/enroll', async (req, res) => {
    try {
        const organizationId = req.organization?.id || req.user.organization_id || req.headers['x-organization-id'];
        const { campaignId } = req.params;

        const result = await DripCampaignService.enrollInDripCampaign(
            campaignId,
            organizationId,
            req.body
        );

        res.json(result);
    } catch (error) {
        logError('DripCampaignRoutes', 'Failed to enroll in campaign', {
            error: error.message
        });
        res.status(400).json({
            success: false,
            error: error.message
        });
    }
});

export default router;
