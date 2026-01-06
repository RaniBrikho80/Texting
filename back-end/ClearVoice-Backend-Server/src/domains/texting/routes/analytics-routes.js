import express from 'express';
import { authenticateToken } from '../../../shared/middleware/auth.js';
import SMSAnalyticsService from '../services/SMSAnalyticsService.js';
import { logInfo, logError } from '../../../shared/logger.js';

const router = express.Router();

router.get('/analytics', authenticateToken, async (req, res) => {
    try {
        const organizationId = req.user?.organization_id;

        if (!organizationId) {
            return res.status(400).json({
                success: false,
                error: 'organization_id required'
            });
        }

        const options = {
            campaignId: req.query.campaign_id || null,
            startDate: req.query.start_date || null,
            endDate: req.query.end_date || null,
            campaignType: req.query.campaign_type || null
        };

        logInfo('SMSAnalyticsRoutes', 'Fetching analytics', { organizationId, options });

        const analytics = await SMSAnalyticsService.getCampaignAnalytics(organizationId, options);

        res.json({
            success: true,
            analytics
        });

    } catch (error) {
        logError('SMSAnalyticsRoutes', 'Failed to fetch analytics', {
            error: error.message
        });

        res.status(500).json({
            success: false,
            error: error.message
        });
    }
});

router.get('/analytics/summary', authenticateToken, async (req, res) => {
    try {
        const organizationId = req.user?.organization_id;

        if (!organizationId) {
            return res.status(400).json({
                success: false,
                error: 'organization_id required'
            });
        }

        const options = {
            startDate: req.query.start_date || null,
            endDate: req.query.end_date || null
        };

        const summary = await SMSAnalyticsService.getSummaryMetrics(organizationId, options);

        res.json({
            success: true,
            summary
        });

    } catch (error) {
        logError('SMSAnalyticsRoutes', 'Failed to fetch summary', {
            error: error.message
        });

        res.status(500).json({
            success: false,
            error: error.message
        });
    }
});

router.get('/analytics/trends', authenticateToken, async (req, res) => {
    try {
        const organizationId = req.user?.organization_id;

        if (!organizationId) {
            return res.status(400).json({
                success: false,
                error: 'organization_id required'
            });
        }

        const options = {
            startDate: req.query.start_date || null,
            endDate: req.query.end_date || null,
            days: parseInt(req.query.days) || 30
        };

        const trends = await SMSAnalyticsService.getDailyTrends(organizationId, options);

        res.json({
            success: true,
            trends
        });

    } catch (error) {
        logError('SMSAnalyticsRoutes', 'Failed to fetch trends', {
            error: error.message
        });

        res.status(500).json({
            success: false,
            error: error.message
        });
    }
});

router.get('/analytics/conversations', authenticateToken, async (req, res) => {
    try {
        const organizationId = req.user?.organization_id;

        if (!organizationId) {
            return res.status(400).json({
                success: false,
                error: 'organization_id required'
            });
        }

        const stats = await SMSAnalyticsService.getConversationStats(organizationId);

        res.json({
            success: true,
            stats
        });

    } catch (error) {
        logError('SMSAnalyticsRoutes', 'Failed to fetch conversation stats', {
            error: error.message
        });

        res.status(500).json({
            success: false,
            error: error.message
        });
    }
});

export default router;
