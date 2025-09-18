import express from 'express';
import { authenticateToken } from '../../../shared/middleware/auth.js';
import { requireApprovedOrganization } from '../../../shared/middleware/organization.js';
import { body, param, query, validationResult } from 'express-validator';
import RecentActivityService from '../services/RecentActivityService.js';
import { logInfo, logError, logWarn } from '../../../shared/logger.js';

const router = express.Router();
const recentActivityService = new RecentActivityService();

// Validation middleware
const handleValidationErrors = (req, res, next) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
        return res.status(400).json({
            success: false,
            error: 'Validation failed',
            details: errors.array()
        });
    }
    next();
};

/**
 * @route GET /api/v1/analytics/recent-activity
 * @desc Get recent activity feed for analytics dashboard
 * @access Private (Organization members only)
 */
router.get('/',
    authenticateToken,
    requireApprovedOrganization,
    [
        query('limit').optional().isInt({ min: 1, max: 100 }).withMessage('Limit must be between 1 and 100'),
        query('agentId').optional().isUUID().withMessage('Agent ID must be a valid UUID'),
        query('hours').optional().isInt({ min: 1, max: 168 }).withMessage('Hours must be between 1 and 168 (1 week)'),
        query('activityTypes').optional().isString().withMessage('Activity types must be a comma-separated string')
    ],
    handleValidationErrors,
    async (req, res) => {
        try {
            const organizationId = req.organization_id || req.headers['x-organization-id'];
            
            if (!organizationId) {
                return res.status(400).json({
                    success: false,
                    error: 'Organization ID is required - provide X-Organization-ID header'
                });
            }
            const {
                limit = 10,
                agentId,
                hours = 48,
                activityTypes
            } = req.query;

            // Parse activity types if provided
            let parsedActivityTypes = null;
            if (activityTypes) {
                parsedActivityTypes = activityTypes.split(',').map(type => type.trim());
                
                // Validate activity types
                const validTypes = recentActivityService.getAvailableActivityTypes().map(t => t.key);
                const invalidTypes = parsedActivityTypes.filter(type => !validTypes.includes(type));
                
                if (invalidTypes.length > 0) {
                    return res.status(400).json({
                        success: false,
                        error: 'Invalid activity types',
                        invalid_types: invalidTypes,
                        valid_types: validTypes
                    });
                }
            }
            
            logInfo('RecentActivityRoutes', `Getting recent activity for org ${organizationId}`, {
                limit: parseInt(limit),
                agentId,
                hours: parseInt(hours),
                activityTypes: parsedActivityTypes
            });
            
            const recentActivity = await recentActivityService.getRecentActivity(organizationId, {
                limit: parseInt(limit),
                agentId,
                hours: parseInt(hours),
                activityTypes: parsedActivityTypes
            });
            
            res.json(recentActivity);
        } catch (error) {
            logError('RecentActivityRoutes', 'Error getting recent activity:', error);
            res.status(500).json({
                success: false,
                error: 'Failed to get recent activity',
                message: error.message
            });
        }
    }
);

/**
 * @route GET /api/v1/analytics/recent-activity/stats
 * @desc Get activity statistics for dashboard widgets
 * @access Private (Organization members only)
 */
router.get('/stats',
    authenticateToken,
    requireApprovedOrganization,
    [
        query('hours').optional().isInt({ min: 1, max: 168 }).withMessage('Hours must be between 1 and 168 (1 week)')
    ],
    handleValidationErrors,
    async (req, res) => {
        try {
            const organizationId = req.organization_id || req.headers['x-organization-id'];
            
            if (!organizationId) {
                return res.status(400).json({
                    success: false,
                    error: 'Organization ID is required - provide X-Organization-ID header'
                });
            }
            const { hours = 24 } = req.query;
            
            logInfo('RecentActivityRoutes', `Getting activity stats for org ${organizationId}`, {
                hours: parseInt(hours)
            });
            
            const stats = await recentActivityService.getActivityStats(organizationId, parseInt(hours));
            
            res.json(stats);
        } catch (error) {
            logError('RecentActivityRoutes', 'Error getting activity stats:', error);
            res.status(500).json({
                success: false,
                error: 'Failed to get activity stats',
                message: error.message
            });
        }
    }
);

/**
 * @route GET /api/v1/analytics/recent-activity/summary
 * @desc Get activity summary for dashboard widgets
 * @access Private (Organization members only)
 */
router.get('/summary',
    authenticateToken,
    requireApprovedOrganization,
    [
        query('hours').optional().isInt({ min: 1, max: 168 }).withMessage('Hours must be between 1 and 168 (1 week)')
    ],
    handleValidationErrors,
    async (req, res) => {
        try {
            const organizationId = req.organization_id || req.headers['x-organization-id'];
            
            if (!organizationId) {
                return res.status(400).json({
                    success: false,
                    error: 'Organization ID is required - provide X-Organization-ID header'
                });
            }
            const { hours = 24 } = req.query;
            
            logInfo('RecentActivityRoutes', `Getting activity summary for org ${organizationId}`, {
                hours: parseInt(hours)
            });
            
            const summary = await recentActivityService.getActivitySummary(organizationId, parseInt(hours));
            
            res.json(summary);
        } catch (error) {
            logError('RecentActivityRoutes', 'Error getting activity summary:', error);
            res.status(500).json({
                success: false,
                error: 'Failed to get activity summary',
                message: error.message
            });
        }
    }
);

/**
 * @route GET /api/v1/analytics/recent-activity/types
 * @desc Get available activity types for filtering
 * @access Private (Organization members only)
 */
router.get('/types',
    authenticateToken,
    requireApprovedOrganization,
    async (req, res) => {
        try {
            logInfo('RecentActivityRoutes', 'Getting available activity types');
            
            const activityTypes = recentActivityService.getAvailableActivityTypes();
            
            res.json({
                success: true,
                data: activityTypes
            });
        } catch (error) {
            logError('RecentActivityRoutes', 'Error getting activity types:', error);
            res.status(500).json({
                success: false,
                error: 'Failed to get activity types'
            });
        }
    }
);

/**
 * @route GET /api/v1/analytics/recent-activity/agents/:agentId
 * @desc Get recent activity for a specific agent
 * @access Private (Organization members only)
 */
router.get('/agents/:agentId',
    authenticateToken,
    requireApprovedOrganization,
    [
        param('agentId').isUUID().withMessage('Valid agent ID is required'),
        query('limit').optional().isInt({ min: 1, max: 100 }).withMessage('Limit must be between 1 and 100'),
        query('hours').optional().isInt({ min: 1, max: 168 }).withMessage('Hours must be between 1 and 168 (1 week)'),
        query('activityTypes').optional().isString().withMessage('Activity types must be a comma-separated string')
    ],
    handleValidationErrors,
    async (req, res) => {
        try {
            const organizationId = req.organization_id || req.headers['x-organization-id'];
            
            if (!organizationId) {
                return res.status(400).json({
                    success: false,
                    error: 'Organization ID is required - provide X-Organization-ID header'
                });
            }
            const { agentId } = req.params;
            const {
                limit = 10,
                hours = 48,
                activityTypes
            } = req.query;

            // Parse activity types if provided
            let parsedActivityTypes = null;
            if (activityTypes) {
                parsedActivityTypes = activityTypes.split(',').map(type => type.trim());
                
                // Validate activity types
                const validTypes = recentActivityService.getAvailableActivityTypes().map(t => t.key);
                const invalidTypes = parsedActivityTypes.filter(type => !validTypes.includes(type));
                
                if (invalidTypes.length > 0) {
                    return res.status(400).json({
                        success: false,
                        error: 'Invalid activity types',
                        invalid_types: invalidTypes,
                        valid_types: validTypes
                    });
                }
            }
            
            logInfo('RecentActivityRoutes', `Getting recent activity for agent ${agentId} in org ${organizationId}`, {
                limit: parseInt(limit),
                hours: parseInt(hours),
                activityTypes: parsedActivityTypes
            });
            
            const recentActivity = await recentActivityService.getRecentActivity(organizationId, {
                limit: parseInt(limit),
                agentId,
                hours: parseInt(hours),
                activityTypes: parsedActivityTypes
            });
            
            res.json(recentActivity);
        } catch (error) {
            logError('RecentActivityRoutes', 'Error getting agent recent activity:', error);
            res.status(500).json({
                success: false,
                error: 'Failed to get agent recent activity',
                message: error.message
            });
        }
    }
);

/**
 * @route GET /api/v1/analytics/recent-activity/agents/:agentId/stats
 * @desc Get activity statistics for a specific agent
 * @access Private (Organization members only)
 */
router.get('/agents/:agentId/stats',
    authenticateToken,
    requireApprovedOrganization,
    [
        param('agentId').isUUID().withMessage('Valid agent ID is required'),
        query('hours').optional().isInt({ min: 1, max: 168 }).withMessage('Hours must be between 1 and 168 (1 week)')
    ],
    handleValidationErrors,
    async (req, res) => {
        try {
            const organizationId = req.organization_id || req.headers['x-organization-id'];
            
            if (!organizationId) {
                return res.status(400).json({
                    success: false,
                    error: 'Organization ID is required - provide X-Organization-ID header'
                });
            }
            const { agentId } = req.params;
            const { hours = 24 } = req.query;
            
            logInfo('RecentActivityRoutes', `Getting activity stats for agent ${agentId}`, {
                organizationId,
                hours: parseInt(hours)
            });
            
            // Get activities for the specific agent
            const activities = await recentActivityService.getRecentActivity(organizationId, {
                limit: 1000, // Large limit to get all activities for stats
                agentId,
                hours: parseInt(hours)
            });
            
            if (!activities.success) {
                throw new Error('Failed to get activities for agent stats');
            }
            
            // Calculate agent-specific stats
            const stats = recentActivityService.calculateActivityStats(activities.activities);
            
            res.json({
                success: true,
                stats: {
                    ...stats,
                    agent_id: agentId,
                    agent_specific: true
                },
                period_hours: parseInt(hours),
                generated_at: new Date().toISOString()
            });
        } catch (error) {
            logError('RecentActivityRoutes', 'Error getting agent activity stats:', error);
            res.status(500).json({
                success: false,
                error: 'Failed to get agent activity stats',
                message: error.message
            });
        }
    }
);

/**
 * @route GET /api/v1/analytics/recent-activity/live
 * @desc Get live activity feed with real-time updates (shorter lookback)
 * @access Private (Organization members only)
 */
router.get('/live',
    authenticateToken,
    requireApprovedOrganization,
    [
        query('limit').optional().isInt({ min: 1, max: 50 }).withMessage('Limit must be between 1 and 50'),
        query('agentId').optional().isUUID().withMessage('Agent ID must be a valid UUID'),
        query('minutes').optional().isInt({ min: 5, max: 720 }).withMessage('Minutes must be between 5 and 720 (12 hours)')
    ],
    handleValidationErrors,
    async (req, res) => {
        try {
            const organizationId = req.organization_id || req.headers['x-organization-id'];
            
            if (!organizationId) {
                return res.status(400).json({
                    success: false,
                    error: 'Organization ID is required - provide X-Organization-ID header'
                });
            }
            const {
                limit = 20,
                agentId,
                minutes = 120 // Default 2 hours for live feed
            } = req.query;

            // Convert minutes to hours for the service
            const hours = minutes / 60;
            
            logInfo('RecentActivityRoutes', `Getting live activity feed for org ${organizationId}`, {
                limit: parseInt(limit),
                agentId,
                minutes: parseInt(minutes)
            });
            
            const recentActivity = await recentActivityService.getRecentActivity(organizationId, {
                limit: parseInt(limit),
                agentId,
                hours: hours
            });
            
            // Add live feed metadata
            if (recentActivity.success) {
                recentActivity.metadata.is_live_feed = true;
                recentActivity.metadata.lookback_minutes = parseInt(minutes);
                recentActivity.metadata.refresh_recommended_ms = 30000; // 30 seconds
            }
            
            res.json(recentActivity);
        } catch (error) {
            logError('RecentActivityRoutes', 'Error getting live activity feed:', error);
            res.status(500).json({
                success: false,
                error: 'Failed to get live activity feed',
                message: error.message
            });
        }
    }
);

/**
 * @route GET /api/v1/analytics/recent-activity/health
 * @desc Health check endpoint for recent activity service
 * @access Private (Organization members only)
 */
router.get('/health',
    authenticateToken,
    requireApprovedOrganization,
    async (req, res) => {
        try {
            const organizationId = req.organization_id || req.headers['x-organization-id'];
            
            if (!organizationId) {
                return res.status(400).json({
                    success: false,
                    error: 'Organization ID is required - provide X-Organization-ID header'
                });
            }
            
            logInfo('RecentActivityRoutes', `Health check for recent activity service - org ${organizationId}`);
            
            // Get basic health metrics
            const healthData = {
                service_status: 'operational',
                supabase_connection: !!recentActivityService.supabase,
                available_activity_types: recentActivityService.getAvailableActivityTypes().length,
                timestamp: new Date().toISOString()
            };

            // Try to get a small sample of recent activity to verify service health
            try {
                const testActivity = await recentActivityService.getRecentActivity(organizationId, {
                    limit: 1,
                    hours: 24
                });
                healthData.data_access = testActivity.success;
                healthData.sample_activity_count = testActivity.success ? testActivity.activities.length : 0;
            } catch (testError) {
                logWarn('RecentActivityRoutes', 'Health check data access test failed:', testError);
                healthData.data_access = false;
                healthData.data_access_error = testError.message;
            }
            
            res.json({
                success: true,
                health: healthData
            });
        } catch (error) {
            logError('RecentActivityRoutes', 'Error in health check:', error);
            res.status(500).json({
                success: false,
                error: 'Health check failed',
                message: error.message
            });
        }
    }
);

/**
 * Error handling middleware specific to recent activity routes
 */
router.use((error, req, res, next) => {
    logError('RecentActivityRoutes', 'Unhandled error in recent activity routes:', error);
    
    res.status(500).json({
        success: false,
        error: 'Internal server error in recent activity service',
        message: process.env.NODE_ENV === 'development' ? error.message : 'An unexpected error occurred'
    });
});

export default router;