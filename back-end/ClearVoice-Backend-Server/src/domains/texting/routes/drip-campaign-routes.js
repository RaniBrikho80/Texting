import express from 'express';
import DripCampaignService from '../services/DripCampaignService.js';
import { logError, logInfo } from '../../../shared/logger.js';
import { authenticateToken } from '../../../shared/middleware/auth.js';

const router = express.Router();

router.post('/enrollments/:enrollmentId/stop', authenticateToken, async (req, res) => {
    try {
        const organizationId = req.organization?.id || req.user?.organization_id || req.headers['x-organization-id'];
        const { enrollmentId } = req.params;
        const { reason } = req.body;

        const result = await DripCampaignService.stopEnrollment(
            enrollmentId,
            organizationId,
            reason || 'manual'
        );

        logInfo('DripCampaignRoutes', 'Enrollment stopped', {
            enrollmentId,
            organizationId
        });

        res.json(result);
    } catch (error) {
        logError('DripCampaignRoutes', 'Failed to stop enrollment', {
            error: error.message
        });
        res.status(400).json({
            success: false,
            error: error.message
        });
    }
});

router.post('/', authenticateToken, async (req, res) => {
    try {
        const organizationId = req.organization?.id || req.user?.organization_id || req.headers['x-organization-id'];
        const userId = req.user?.id;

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

router.get('/', authenticateToken, async (req, res) => {
    try {
        const organizationId = req.organization?.id || req.user?.organization_id || req.headers['x-organization-id'];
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

router.get('/:campaignId', authenticateToken, async (req, res) => {
    try {
        const organizationId = req.organization?.id || req.user?.organization_id || req.headers['x-organization-id'];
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

router.patch('/:campaignId', authenticateToken, async (req, res) => {
    try {
        const organizationId = req.organization?.id || req.user?.organization_id || req.headers['x-organization-id'];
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

router.post('/:campaignId/approve', authenticateToken, async (req, res) => {
    try {
        const organizationId = req.organization?.id || req.user?.organization_id || req.headers['x-organization-id'];
        const userId = req.user?.id;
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

router.post('/:campaignId/reject', authenticateToken, async (req, res) => {
    try {
        const organizationId = req.organization?.id || req.user?.organization_id || req.headers['x-organization-id'];
        const userId = req.user?.id;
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

router.post('/:campaignId/enroll', authenticateToken, async (req, res) => {
    try {
        const organizationId = req.organization?.id || req.user?.organization_id || req.headers['x-organization-id'];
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

router.post('/:campaignId/activate', authenticateToken, async (req, res) => {
    try {
        const organizationId = req.organization?.id || req.user?.organization_id || req.headers['x-organization-id'];
        const userId = req.user?.id;
        const { campaignId } = req.params;

        const result = await DripCampaignService.activateDripCampaign(
            campaignId,
            organizationId,
            userId
        );

        logInfo('DripCampaignRoutes', 'Campaign activated', {
            campaignId,
            organizationId
        });

        res.json(result);
    } catch (error) {
        logError('DripCampaignRoutes', 'Failed to activate campaign', {
            error: error.message
        });
        res.status(400).json({
            success: false,
            error: error.message
        });
    }
});

router.post('/:campaignId/pause', authenticateToken, async (req, res) => {
    try {
        const organizationId = req.organization?.id || req.user?.organization_id || req.headers['x-organization-id'];
        const userId = req.user?.id;
        const { campaignId } = req.params;

        const result = await DripCampaignService.pauseDripCampaign(
            campaignId,
            organizationId,
            userId
        );

        logInfo('DripCampaignRoutes', 'Campaign paused', {
            campaignId,
            organizationId
        });

        res.json(result);
    } catch (error) {
        logError('DripCampaignRoutes', 'Failed to pause campaign', {
            error: error.message
        });
        res.status(400).json({
            success: false,
            error: error.message
        });
    }
});

router.post('/:campaignId/submit-for-approval', authenticateToken, async (req, res) => {
    try {
        const organizationId = req.organization?.id || req.user?.organization_id || req.headers['x-organization-id'];
        const userId = req.user?.id;
        const { campaignId } = req.params;

        const result = await DripCampaignService.submitForApproval(
            campaignId,
            organizationId,
            userId
        );

        logInfo('DripCampaignRoutes', 'Campaign submitted for approval', {
            campaignId,
            organizationId
        });

        res.json(result);
    } catch (error) {
        logError('DripCampaignRoutes', 'Failed to submit campaign for approval', {
            error: error.message
        });
        res.status(400).json({
            success: false,
            error: error.message
        });
    }
});

router.get('/:campaignId/enrollments', authenticateToken, async (req, res) => {
    try {
        const organizationId = req.organization?.id || req.user?.organization_id || req.headers['x-organization-id'];
        const { campaignId } = req.params;

        const result = await DripCampaignService.getEnrollments(
            campaignId,
            organizationId
        );

        res.json(result);
    } catch (error) {
        logError('DripCampaignRoutes', 'Failed to get enrollments', {
            error: error.message
        });
        res.status(400).json({
            success: false,
            error: error.message
        });
    }
});

router.delete('/:campaignId', authenticateToken, async (req, res) => {
    try {
        const organizationId = req.organization?.id || req.user?.organization_id || req.headers['x-organization-id'];
        const { campaignId } = req.params;

        const result = await DripCampaignService.deleteDripCampaign(
            campaignId,
            organizationId
        );

        logInfo('DripCampaignRoutes', 'Campaign deleted', {
            campaignId,
            organizationId
        });

        res.json(result);
    } catch (error) {
        logError('DripCampaignRoutes', 'Failed to delete campaign', {
            error: error.message
        });
        res.status(400).json({
            success: false,
            error: error.message
        });
    }
});

export default router;
