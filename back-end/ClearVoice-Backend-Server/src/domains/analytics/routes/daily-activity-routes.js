import express from 'express';
import { authenticateToken } from '../../../shared/middleware/auth.js';
import { body, param, query, validationResult } from 'express-validator';
import DailyActivityAnalyticsService from '../services/DailyActivityAnalyticsService.js';
import { logInfo, logError, logWarn } from '../../../shared/logger.js';

const router = express.Router();
const dailyActivityService = new DailyActivityAnalyticsService();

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
 * @route GET /api/v1/analytics/daily-activity
 * @desc Get daily activity analytics with adjustable measures
 * @access Private (Organization members only)
 */
router.get('/',
    authenticateToken,
    [
        query('startDate').optional().isISO8601().withMessage('Start date must be valid ISO date'),
        query('endDate').optional().isISO8601().withMessage('End date must be valid ISO date'),
        query('measure').optional().isIn(['total_calls', 'answered_calls', 'avg_duration', 'success_rate', 'disposition_breakdown', 'response_time']).withMessage('Invalid measure type'),
        query('agentId').optional().isUUID().withMessage('Agent ID must be a valid UUID')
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
                startDate,
                endDate,
                measure = 'total_calls',
                agentId
            } = req.query;
            
            logInfo('DailyActivityRoutes', `Getting daily activity analytics for org ${organizationId}`, {
                measure,
                agentId,
                dateRange: { startDate, endDate }
            });
            
            const analytics = await dailyActivityService.getDailyActivityAnalytics(organizationId, {
                startDate,
                endDate,
                measure,
                agentId
            });
            
            res.json(analytics);
        } catch (error) {
            logError('DailyActivityRoutes', 'Error getting daily activity analytics:', error);
            res.status(500).json({
                success: false,
                error: 'Failed to get daily activity analytics',
                message: error.message
            });
        }
    }
);

/**
 * @route GET /api/v1/analytics/daily-activity/measures
 * @desc Get available measures for daily activity analytics
 * @access Private (Organization members only)
 */
router.get('/measures',
    authenticateToken,
    async (req, res) => {
        try {
            logInfo('DailyActivityRoutes', 'Getting available measures');
            
            const measures = dailyActivityService.getAvailableMeasures();
            
            res.json({
                success: true,
                data: measures
            });
        } catch (error) {
            logError('DailyActivityRoutes', 'Error getting available measures:', error);
            res.status(500).json({
                success: false,
                error: 'Failed to get available measures'
            });
        }
    }
);

/**
 * @route GET /api/v1/analytics/daily-activity/trends
 * @desc Get activity trends for dashboard widgets
 * @access Private (Organization members only)
 */
router.get('/trends',
    authenticateToken,
    [
        query('measure').optional().isIn(['total_calls', 'answered_calls', 'avg_duration', 'success_rate', 'disposition_breakdown', 'response_time']).withMessage('Invalid measure type'),
        query('agentId').optional().isUUID().withMessage('Agent ID must be a valid UUID')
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
                measure = 'total_calls',
                agentId
            } = req.query;
            
            logInfo('DailyActivityRoutes', `Getting activity trends for org ${organizationId}`, {
                measure,
                agentId
            });
            
            const trends = await dailyActivityService.getActivityTrends(organizationId, {
                measure,
                agentId
            });
            
            res.json({
                success: true,
                data: trends
            });
        } catch (error) {
            logError('DailyActivityRoutes', 'Error getting activity trends:', error);
            res.status(500).json({
                success: false,
                error: 'Failed to get activity trends',
                message: error.message
            });
        }
    }
);

/**
 * @route GET /api/v1/analytics/daily-activity/date/:date
 * @desc Get detailed daily activity for a specific date
 * @access Private (Organization members only)
 */
router.get('/date/:date',
    authenticateToken,
    [
        param('date').matches(/^\d{4}-\d{2}-\d{2}$/).withMessage('Date must be in YYYY-MM-DD format'),
        query('agentId').optional().isUUID().withMessage('Agent ID must be a valid UUID')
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
            const { date } = req.params;
            const { agentId } = req.query;
            
            logInfo('DailyActivityRoutes', `Getting detailed daily activity for ${date}`, {
                organizationId,
                agentId
            });
            
            const dailyActivity = await dailyActivityService.getDetailedDailyActivity(organizationId, date, agentId);
            
            res.json({
                success: true,
                data: dailyActivity
            });
        } catch (error) {
            logError('DailyActivityRoutes', 'Error getting detailed daily activity:', error);
            res.status(500).json({
                success: false,
                error: 'Failed to get detailed daily activity',
                message: error.message
            });
        }
    }
);

/**
 * @route GET /api/v1/analytics/daily-activity/insights
 * @desc Get activity insights and anomalies
 * @access Private (Organization members only)
 */
router.get('/insights',
    authenticateToken,
    [
        query('startDate').optional().isISO8601().withMessage('Start date must be valid ISO date'),
        query('endDate').optional().isISO8601().withMessage('End date must be valid ISO date'),
        query('agentId').optional().isUUID().withMessage('Agent ID must be a valid UUID')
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
            const { startDate, endDate, agentId } = req.query;
            
            const dateRange = dailyActivityService.validateAndParseDateRange(startDate, endDate);
            
            logInfo('DailyActivityRoutes', `Getting activity insights for org ${organizationId}`, {
                dateRange,
                agentId
            });
            
            const insights = await dailyActivityService.getActivityInsights(organizationId, dateRange, agentId);
            
            res.json({
                success: true,
                data: {
                    ...insights,
                    date_range: dateRange,
                    agent_filter: agentId
                }
            });
        } catch (error) {
            logError('DailyActivityRoutes', 'Error getting activity insights:', error);
            res.status(500).json({
                success: false,
                error: 'Failed to get activity insights',
                message: error.message
            });
        }
    }
);

/**
 * @route GET /api/v1/analytics/daily-activity/agents/:agentId/comparison
 * @desc Get agent comparison metrics for daily activity
 * @access Private (Organization members only)
 */
router.get('/agents/:agentId/comparison',
    authenticateToken,
    [
        param('agentId').isUUID().withMessage('Valid agent ID is required'),
        query('startDate').optional().isISO8601().withMessage('Start date must be valid ISO date'),
        query('endDate').optional().isISO8601().withMessage('End date must be valid ISO date'),
        query('measure').optional().isIn(['total_calls', 'answered_calls', 'avg_duration', 'success_rate', 'disposition_breakdown', 'response_time']).withMessage('Invalid measure type')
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
                startDate,
                endDate,
                measure = 'total_calls'
            } = req.query;
            
            const dateRange = dailyActivityService.validateAndParseDateRange(startDate, endDate);
            
            logInfo('DailyActivityRoutes', `Getting agent comparison for agent ${agentId}`, {
                organizationId,
                measure,
                dateRange
            });
            
            const comparison = await dailyActivityService.getAgentComparison(organizationId, dateRange, agentId, measure);
            
            res.json({
                success: true,
                data: {
                    ...comparison,
                    date_range: dateRange,
                    measure_type: measure
                }
            });
        } catch (error) {
            logError('DailyActivityRoutes', 'Error getting agent comparison:', error);
            res.status(500).json({
                success: false,
                error: 'Failed to get agent comparison',
                message: error.message
            });
        }
    }
);

/**
 * @route GET /api/v1/analytics/daily-activity/export
 * @desc Export daily activity data for reports
 * @access Private (Organization members only)
 */
router.get('/export',
    authenticateToken,
    [
        query('startDate').optional().isISO8601().withMessage('Start date must be valid ISO date'),
        query('endDate').optional().isISO8601().withMessage('End date must be valid ISO date'),
        query('agentId').optional().isUUID().withMessage('Agent ID must be a valid UUID'),
        query('format').optional().isIn(['json', 'csv']).withMessage('Format must be json or csv')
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
                startDate,
                endDate,
                agentId,
                format = 'json'
            } = req.query;
            
            logInfo('DailyActivityRoutes', `Exporting daily activity data for org ${organizationId}`, {
                format,
                agentId,
                dateRange: { startDate, endDate }
            });
            
            const exportData = await dailyActivityService.exportDailyActivityData(organizationId, {
                startDate,
                endDate,
                agentId,
                format
            });
            
            // Set appropriate headers for download
            const filename = `daily-activity-${organizationId}${agentId ? `-agent-${agentId}` : ''}-${startDate || 'recent'}.${format}`;
            res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
            res.setHeader('Content-Type', format === 'json' ? 'application/json' : 'text/csv');
            
            if (format === 'csv') {
                // Convert to CSV (simplified version)
                const csv = convertToCSV(exportData);
                res.send(csv);
            } else {
                res.json({
                    success: true,
                    data: exportData
                });
            }
        } catch (error) {
            logError('DailyActivityRoutes', 'Error exporting daily activity data:', error);
            res.status(500).json({
                success: false,
                error: 'Failed to export daily activity data',
                message: error.message
            });
        }
    }
);

/**
 * @route GET /api/v1/analytics/daily-activity/agents/:agentId
 * @desc Get daily activity analytics for a specific agent
 * @access Private (Organization members only)
 */
router.get('/agents/:agentId',
    authenticateToken,
    [
        param('agentId').isUUID().withMessage('Valid agent ID is required'),
        query('startDate').optional().isISO8601().withMessage('Start date must be valid ISO date'),
        query('endDate').optional().isISO8601().withMessage('End date must be valid ISO date'),
        query('measure').optional().isIn(['total_calls', 'answered_calls', 'avg_duration', 'success_rate', 'disposition_breakdown', 'response_time']).withMessage('Invalid measure type')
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
                startDate,
                endDate,
                measure = 'total_calls'
            } = req.query;
            
            logInfo('DailyActivityRoutes', `Getting agent daily activity analytics for agent ${agentId}`, {
                organizationId,
                measure,
                dateRange: { startDate, endDate }
            });
            
            const analytics = await dailyActivityService.getDailyActivityAnalytics(organizationId, {
                startDate,
                endDate,
                measure,
                agentId
            });
            
            res.json(analytics);
        } catch (error) {
            logError('DailyActivityRoutes', 'Error getting agent daily activity analytics:', error);
            res.status(500).json({
                success: false,
                error: 'Failed to get agent daily activity analytics',
                message: error.message
            });
        }
    }
);

/**
 * Helper function to convert export data to CSV
 * @param {Object} exportData - Export data object
 * @returns {string} CSV string
 */
function convertToCSV(exportData) {
    try {
        const headers = [
            'Date',
            'Total Calls',
            'Answered Calls', 
            'Successful Calls',
            'Average Duration (seconds)',
            'Success Rate (%)',
            'Transfer Rate (%)',
            'Top Disposition'
        ];
        
        const rows = [headers.join(',')];
        
        exportData.daily_breakdown.forEach(day => {
            const topDisposition = Object.entries(day.disposition_breakdown || {})
                .sort(([,a], [,b]) => b - a)[0]?.[0] || 'none';
                
            const row = [
                day.date,
                day.total_calls,
                day.answered_calls,
                day.successful_calls,
                day.avg_duration,
                day.success_rate,
                day.performance_metrics?.transfer_rate || 0,
                topDisposition
            ];
            
            rows.push(row.join(','));
        });
        
        return rows.join('\n');
    } catch (error) {
        logError('DailyActivityRoutes', 'Error converting to CSV:', error);
        return 'Error generating CSV';
    }
}

export default router;