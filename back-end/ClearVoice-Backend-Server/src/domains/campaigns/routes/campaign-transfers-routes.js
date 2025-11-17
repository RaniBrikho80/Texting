import express from 'express';
import { authenticateToken, requireAnyPermission, validateOrganizationContext } from '../../../shared/middleware/auth.js';
import { param, query, validationResult } from 'express-validator';
import CampaignTransfersService from '../services/CampaignTransfersService.js';
import CallRecordingService from '../../telephony/services/CallRecordingService.js';
import { logInfo, logError, logWarn, logDebug } from '../../../shared/logger.js';

const router = express.Router();
const transfersService = new CampaignTransfersService();
const recordingService = new CallRecordingService();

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
 * @route GET /api/v1/campaigns/:campaignId/transfers
 * @desc Get all transfers for a specific campaign with pagination and filtering
 * @access Private (Organization members with calls:read permission)
 */
router.get('/:campaignId/transfers',
    authenticateToken,
    validateOrganizationContext(),
    requireAnyPermission(['calls:read', 'campaigns:read']),
    [
        param('campaignId').isUUID().withMessage('Campaign ID must be a valid UUID'),
        query('page').optional().isInt({ min: 1 }).withMessage('Page must be a positive integer'),
        query('pageSize').optional().isInt({ min: 1, max: 100 }).withMessage('Page size must be between 1 and 100'),
        query('startDate').optional().isISO8601().withMessage('Start date must be valid ISO date'),
        query('endDate').optional().isISO8601().withMessage('End date must be valid ISO date'),
        query('transferStatus').optional().isIn(['initiated', 'completed', 'failed']).withMessage('Invalid transfer status'),
        query('transferMode').optional().isIn(['agent', 'phone']).withMessage('Invalid transfer mode'),
        query('sortBy').optional().isIn(['transfer_timestamp', 'transfer_status', 'transfer_duration']).withMessage('Invalid sort field'),
        query('sortOrder').optional().isIn(['asc', 'desc']).withMessage('Sort order must be asc or desc')
    ],
    handleValidationErrors,
    async (req, res) => {
        try {
            const { campaignId } = req.params;
            const organizationId = req.organizationContext?.organizationId || req.headers['x-organization-id'];
            
            if (!organizationId) {
                return res.status(400).json({
                    success: false,
                    error: 'Organization context required'
                });
            }

            const options = {
                page: parseInt(req.query.page) || 1,
                pageSize: parseInt(req.query.pageSize) || 50,
                startDate: req.query.startDate,
                endDate: req.query.endDate,
                transferStatus: req.query.transferStatus,
                transferMode: req.query.transferMode,
                sortBy: req.query.sortBy || 'transfer_timestamp',
                sortOrder: req.query.sortOrder || 'desc'
            };

            logInfo('CampaignTransfersRoutes', `Getting transfers for campaign ${campaignId}`, {
                organizationId,
                page: options.page,
                pageSize: options.pageSize,
                filtersApplied: Object.keys(options).filter(key => options[key] !== undefined).length
            });

            const result = await transfersService.getCampaignTransfers(organizationId, campaignId, options);

            res.json({
                success: true,
                data: result
            });

        } catch (error) {
            logError('CampaignTransfersRoutes', 'Error getting campaign transfers:', error);
            res.status(500).json({
                success: false,
                error: 'Failed to fetch campaign transfers',
                details: process.env.NODE_ENV === 'development' ? error.message : undefined
            });
        }
    }
);

/**
 * @route GET /api/v1/campaigns/:campaignId/transfers/stats
 * @desc Get transfer statistics for a campaign
 * @access Private (Organization members with calls:read permission)
 */
router.get('/:campaignId/transfers/stats',
    authenticateToken,
    validateOrganizationContext(),
    requireAnyPermission(['calls:read', 'campaigns:read']),
    [
        param('campaignId').isUUID().withMessage('Campaign ID must be a valid UUID')
    ],
    handleValidationErrors,
    async (req, res) => {
        try {
            const { campaignId } = req.params;
            const organizationId = req.organizationContext?.organizationId || req.headers['x-organization-id'];
            
            if (!organizationId) {
                return res.status(400).json({
                    success: false,
                    error: 'Organization context required'
                });
            }

            logDebug('CampaignTransfersRoutes', `Getting transfer stats for campaign ${campaignId}`);

            const stats = await transfersService.getCampaignTransferStats(organizationId, campaignId);

            res.json({
                success: true,
                data: stats
            });

        } catch (error) {
            logError('CampaignTransfersRoutes', 'Error getting transfer stats:', error);
            res.status(500).json({
                success: false,
                error: 'Failed to fetch transfer statistics',
                details: process.env.NODE_ENV === 'development' ? error.message : undefined
            });
        }
    }
);

/**
 * @route GET /api/v1/campaigns/:campaignId/transfers/:transferId
 * @desc Get detailed information for a specific transfer
 * @access Private (Organization members with calls:read permission)
 */
router.get('/:campaignId/transfers/:transferId',
    authenticateToken,
    validateOrganizationContext(),
    requireAnyPermission(['calls:read', 'campaigns:read']),
    [
        param('campaignId').isUUID().withMessage('Campaign ID must be a valid UUID'),
        param('transferId').isUUID().withMessage('Transfer ID must be a valid UUID')
    ],
    handleValidationErrors,
    async (req, res) => {
        try {
            const { transferId } = req.params;
            const organizationId = req.organizationContext?.organizationId || req.headers['x-organization-id'];
            
            if (!organizationId) {
                return res.status(400).json({
                    success: false,
                    error: 'Organization context required'
                });
            }

            logDebug('CampaignTransfersRoutes', `Getting details for transfer ${transferId}`);

            const transferDetails = await transfersService.getTransferDetails(organizationId, transferId);

            res.json({
                success: true,
                data: transferDetails
            });

        } catch (error) {
            logError('CampaignTransfersRoutes', 'Error getting transfer details:', error);
            
            if (error.message === 'Transfer not found') {
                return res.status(404).json({
                    success: false,
                    error: 'Transfer not found'
                });
            }

            res.status(500).json({
                success: false,
                error: 'Failed to fetch transfer details',
                details: process.env.NODE_ENV === 'development' ? error.message : undefined
            });
        }
    }
);

/**
 * @route GET /api/v1/campaigns/:campaignId/transfers/:transferId/recording
 * @desc Get signed recording URL for a transfer's call
 * @access Private (Organization members with calls:read permission)
 */
router.get('/:campaignId/transfers/:transferId/recording',
    authenticateToken,
    validateOrganizationContext(),
    requireAnyPermission(['calls:read', 'campaigns:read']),
    [
        param('campaignId').isUUID().withMessage('Campaign ID must be a valid UUID'),
        param('transferId').isUUID().withMessage('Transfer ID must be a valid UUID')
    ],
    handleValidationErrors,
    async (req, res) => {
        try {
            const { transferId } = req.params;
            const organizationId = req.organizationContext?.organizationId || req.headers['x-organization-id'];
            
            if (!organizationId) {
                return res.status(400).json({
                    success: false,
                    error: 'Organization context required'
                });
            }

            // Get transfer details to find the call_sid
            const transferDetails = await transfersService.getTransferDetails(organizationId, transferId);
            
            if (!transferDetails.call_details?.recording_url) {
                return res.status(404).json({
                    success: false,
                    error: 'No recording available for this transfer'
                });
            }

            // Get signed recording URL
            const recordingUrl = await recordingService.getSignedRecordingUrl(
                transferDetails.call_details.recording_url
            );

            res.json({
                success: true,
                recording_url: recordingUrl,
                expires_at: new Date(Date.now() + 3600 * 1000).toISOString() // 1 hour expiry
            });

        } catch (error) {
            logError('CampaignTransfersRoutes', 'Error getting transfer recording:', error);
            
            if (error.message === 'Transfer not found') {
                return res.status(404).json({
                    success: false,
                    error: 'Transfer not found'
                });
            }

            res.status(500).json({
                success: false,
                error: 'Failed to fetch recording URL',
                details: process.env.NODE_ENV === 'development' ? error.message : undefined
            });
        }
    }
);

export default router;
