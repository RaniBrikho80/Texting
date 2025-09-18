import express from 'express';
import { authenticateToken } from '../../../shared/middleware/auth.js';
import { validateOrganizationAccess } from '../../../shared/middleware/organization.js';
import { body, param, query, validationResult } from 'express-validator';
import CallTranscriptService from '../services/CallTranscriptService.js';
import { logInfo, logError, logWarn } from '../../../shared/logger.js';

const router = express.Router();
const callTranscriptService = new CallTranscriptService();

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
 * @route GET /api/analytics/transcripts/:callId
 * @desc Get transcript for a specific call
 * @access Private (Organization members only)
 */
router.get('/:callId',
    authenticateToken,
    validateOrganizationAccess(),
    [
        param('callId').notEmpty().withMessage('Call ID is required')
    ],
    handleValidationErrors,
    async (req, res) => {
        try {
            const { callId } = req.params;
            const organizationId = req.user.organization_id;
            
            logInfo('TranscriptRoutes', `Getting transcript for call ${callId}, org ${organizationId}`);
            
            const transcript = await callTranscriptService.getCallTranscript(callId, organizationId);
            
            if (!transcript) {
                return res.status(404).json({
                    success: false,
                    error: 'Call not found or no transcript available'
                });
            }
            
            res.json({
                success: true,
                data: transcript
            });
        } catch (error) {
            logError('TranscriptRoutes', 'Error getting call transcript:', error);
            res.status(500).json({
                success: false,
                error: 'Failed to get call transcript'
            });
        }
    }
);

/**
 * @route GET /api/analytics/transcripts
 * @desc Get transcripts for organization with optional filters
 * @access Private (Organization members only)
 */
router.get('/',
    authenticateToken,
    validateOrganizationAccess(),
    [
        query('page').optional().isInt({ min: 1 }).withMessage('Page must be a positive integer'),
        query('pageSize').optional().isInt({ min: 1, max: 100 }).withMessage('Page size must be between 1 and 100'),
        query('startDate').optional().isISO8601().withMessage('Start date must be valid ISO date'),
        query('endDate').optional().isISO8601().withMessage('End date must be valid ISO date'),
        query('agentId').optional().isUUID().withMessage('Agent ID must be a valid UUID'),
        query('campaignId').optional().isUUID().withMessage('Campaign ID must be a valid UUID'),
        query('includeContent').optional().isBoolean().withMessage('Include content must be a boolean')
    ],
    handleValidationErrors,
    async (req, res) => {
        try {
            const organizationId = req.user.organization_id;
            const {
                page = 1,
                pageSize = 20,
                startDate,
                endDate,
                agentId,
                campaignId,
                includeContent = false
            } = req.query;
            
            logInfo('TranscriptRoutes', `Getting transcripts for org ${organizationId}`, {
                page: parseInt(page),
                pageSize: parseInt(pageSize),
                includeContent: includeContent === 'true'
            });
            
            const transcripts = await callTranscriptService.getCallTranscripts(organizationId, {
                page: parseInt(page),
                pageSize: parseInt(pageSize),
                startDate,
                endDate,
                agentId,
                campaignId,
                includeTranscriptContent: includeContent === 'true'
            });
            
            res.json({
                success: true,
                data: transcripts
            });
        } catch (error) {
            logError('TranscriptRoutes', 'Error getting call transcripts:', error);
            res.status(500).json({
                success: false,
                error: 'Failed to get call transcripts'
            });
        }
    }
);

/**
 * @route GET /api/analytics/transcripts/search
 * @desc Search transcripts by content
 * @access Private (Organization members only)
 */
router.get('/search',
    authenticateToken,
    validateOrganizationAccess(),
    [
        query('q').notEmpty().withMessage('Search query is required'),
        query('page').optional().isInt({ min: 1 }).withMessage('Page must be a positive integer'),
        query('pageSize').optional().isInt({ min: 1, max: 50 }).withMessage('Page size must be between 1 and 50'),
        query('startDate').optional().isISO8601().withMessage('Start date must be valid ISO date'),
        query('endDate').optional().isISO8601().withMessage('End date must be valid ISO date'),
        query('minDuration').optional().isInt({ min: 0 }).withMessage('Min duration must be a positive integer')
    ],
    handleValidationErrors,
    async (req, res) => {
        try {
            const organizationId = req.user.organization_id;
            const {
                q: searchQuery,
                page = 1,
                pageSize = 20,
                startDate,
                endDate,
                minDuration = 30
            } = req.query;
            
            logInfo('TranscriptRoutes', `Searching transcripts for query: "${searchQuery}", org ${organizationId}`);
            
            const searchResults = await callTranscriptService.searchTranscripts(organizationId, searchQuery, {
                page: parseInt(page),
                pageSize: parseInt(pageSize),
                startDate,
                endDate,
                minDuration: parseInt(minDuration)
            });
            
            res.json({
                success: true,
                data: searchResults
            });
        } catch (error) {
            logError('TranscriptRoutes', 'Error searching transcripts:', error);
            res.status(500).json({
                success: false,
                error: 'Failed to search transcripts'
            });
        }
    }
);

/**
 * @route GET /api/analytics/transcripts/analytics
 * @desc Get transcript analytics for organization
 * @access Private (Organization members only)
 */
router.get('/analytics',
    authenticateToken,
    validateOrganizationAccess(),
    [
        query('range').optional().isIn(['7days', '30days', '3months', '1year']).withMessage('Range must be one of: 7days, 30days, 3months, 1year'),
        query('startDate').optional().isISO8601().withMessage('Start date must be valid ISO date'),
        query('endDate').optional().isISO8601().withMessage('End date must be valid ISO date')
    ],
    handleValidationErrors,
    async (req, res) => {
        try {
            const organizationId = req.user.organization_id;
            const { range = '7days', startDate, endDate } = req.query;
            
            // Parse date range
            let dateRange;
            if (startDate && endDate) {
                dateRange = { start: startDate, end: endDate };
            } else {
                dateRange = parseDateRange(range);
            }
            
            logInfo('TranscriptRoutes', `Getting transcript analytics for org ${organizationId}, range: ${range}`);
            
            const analytics = await callTranscriptService.getTranscriptAnalytics(organizationId, dateRange);
            
            res.json({
                success: true,
                data: {
                    ...analytics,
                    date_range: dateRange,
                    range: range
                }
            });
        } catch (error) {
            logError('TranscriptRoutes', 'Error getting transcript analytics:', error);
            res.status(500).json({
                success: false,
                error: 'Failed to get transcript analytics'
            });
        }
    }
);

/**
 * @route GET /api/analytics/transcripts/agents/:agentId/analytics
 * @desc Get transcript analytics for a specific agent
 * @access Private (Organization members only)
 */
router.get('/agents/:agentId/analytics',
    authenticateToken,
    validateOrganizationAccess(),
    [
        param('agentId').isUUID().withMessage('Valid agent ID is required'),
        query('range').optional().isIn(['7days', '30days', '3months', '1year']).withMessage('Range must be one of: 7days, 30days, 3months, 1year'),
        query('startDate').optional().isISO8601().withMessage('Start date must be valid ISO date'),
        query('endDate').optional().isISO8601().withMessage('End date must be valid ISO date')
    ],
    handleValidationErrors,
    async (req, res) => {
        try {
            const { agentId } = req.params;
            const organizationId = req.user.organization_id;
            const { range = '7days', startDate, endDate } = req.query;
            
            // Parse date range
            let dateRange;
            if (startDate && endDate) {
                dateRange = { start: startDate, end: endDate };
            } else {
                dateRange = parseDateRange(range);
            }
            
            logInfo('TranscriptRoutes', `Getting agent transcript analytics for agent ${agentId}, org ${organizationId}`);
            
            const analytics = await callTranscriptService.getAgentTranscriptAnalytics(organizationId, agentId, dateRange);
            
            res.json({
                success: true,
                data: {
                    ...analytics,
                    date_range: dateRange,
                    range: range
                }
            });
        } catch (error) {
            logError('TranscriptRoutes', 'Error getting agent transcript analytics:', error);
            res.status(500).json({
                success: false,
                error: 'Failed to get agent transcript analytics'
            });
        }
    }
);

/**
 * @route GET /api/analytics/transcripts/stats/summary
 * @desc Get summary statistics for transcripts
 * @access Private (Organization members only)
 */
router.get('/stats/summary',
    authenticateToken,
    validateOrganizationAccess(),
    [
        query('range').optional().isIn(['7days', '30days', '3months', '1year']).withMessage('Range must be one of: 7days, 30days, 3months, 1year'),
        query('startDate').optional().isISO8601().withMessage('Start date must be valid ISO date'),
        query('endDate').optional().isISO8601().withMessage('End date must be valid ISO date')
    ],
    handleValidationErrors,
    async (req, res) => {
        try {
            const organizationId = req.user.organization_id;
            const { range = '7days', startDate, endDate } = req.query;
            
            // Parse date range
            let dateRange;
            if (startDate && endDate) {
                dateRange = { start: startDate, end: endDate };
            } else {
                dateRange = parseDateRange(range);
            }
            
            logInfo('TranscriptRoutes', `Getting transcript summary stats for org ${organizationId}`);
            
            const stats = await callTranscriptService.getTranscriptSummaryStats(organizationId, dateRange);
            
            res.json({
                success: true,
                data: {
                    ...stats,
                    date_range: dateRange,
                    range: range
                }
            });
        } catch (error) {
            logError('TranscriptRoutes', 'Error getting transcript summary stats:', error);
            res.status(500).json({
                success: false,
                error: 'Failed to get transcript summary statistics'
            });
        }
    }
);

// Helper function to parse date ranges
function parseDateRange(range) {
    const end = new Date();
    const start = new Date();

    switch (range) {
        case '7days':
            start.setDate(end.getDate() - 7);
            break;
        case '30days':
            start.setDate(end.getDate() - 30);
            break;
        case '3months':
            start.setMonth(end.getMonth() - 3);
            break;
        case '1year':
            start.setFullYear(end.getFullYear() - 1);
            break;
        default:
            start.setDate(end.getDate() - 7);
    }

    return {
        start: start.toISOString(),
        end: end.toISOString()
    };
}

export default router;