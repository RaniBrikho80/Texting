import express from 'express';
import { query, validationResult } from 'express-validator';
import TransferEventLogsService from '../../telephony/services/TransferEventLogsService.js';
import { authenticateToken } from '../../../shared/middleware/auth.js';
import { requireSystemAdmin } from '../../../shared/middleware/rbac.js';
import { logInfo, logError } from '../../../shared/logger.js';

const router = express.Router();

/**
 * GET /api/v1/admin/transfer-event-logs
 * Query transfer event logs with filtering and pagination
 * Master admin only
 */
router.get('/',
    authenticateToken,
    requireSystemAdmin,
    [
        query('organization_id').optional().isUUID().withMessage('Organization ID must be a valid UUID'),
        query('status').optional().isIn(['initiated', 'resolved', 'executed', 'failed', 'timeout']).withMessage('Invalid status'),
        query('error_only').optional().isBoolean().withMessage('error_only must be boolean'),
        query('phone_book_match_only').optional().isBoolean().withMessage('phone_book_match_only must be boolean'),
        query('slow_transfers_only').optional().isBoolean().withMessage('slow_transfers_only must be boolean'),
        query('start_date').optional().isISO8601().withMessage('start_date must be ISO 8601 date'),
        query('end_date').optional().isISO8601().withMessage('end_date must be ISO 8601 date'),
        query('call_sid').optional().isString().withMessage('call_sid must be a string'),
        query('ultravox_call_id').optional().isUUID().withMessage('ultravox_call_id must be a valid UUID'),
        query('receptionist_config_id').optional().isUUID().withMessage('receptionist_config_id must be a valid UUID'),
        query('limit').optional().isInt({ min: 1, max: 100 }).withMessage('limit must be between 1 and 100'),
        query('offset').optional().isInt({ min: 0 }).withMessage('offset must be >= 0'),
        query('sort_by').optional().isIn(['created_at', 'total_duration_ms', 'status']).withMessage('Invalid sort field'),
        query('sort_order').optional().isIn(['asc', 'desc']).withMessage('sort_order must be asc or desc')
    ],
    async (req, res) => {
        try {
            const errors = validationResult(req);
            if (!errors.isEmpty()) {
                return res.status(400).json({ errors: errors.array() });
            }

            const filters = {
                organizationId: req.query.organization_id,
                status: req.query.status,
                errorOnly: req.query.error_only === 'true',
                phoneBookMatchOnly: req.query.phone_book_match_only === 'true' ? true : req.query.phone_book_match_only === 'false' ? false : undefined,
                slowTransfersOnly: req.query.slow_transfers_only === 'true',
                startDate: req.query.start_date,
                endDate: req.query.end_date,
                callSid: req.query.call_sid,
                ultravoxCallId: req.query.ultravox_call_id,
                receptionistConfigId: req.query.receptionist_config_id,
                limit: parseInt(req.query.limit) || 50,
                offset: parseInt(req.query.offset) || 0,
                sortBy: req.query.sort_by || 'created_at',
                sortOrder: req.query.sort_order || 'desc'
            };

            logInfo('TransferEventLogsRoutes', 'Querying transfer events', {
                userId: req.user.id,
                filters
            });

            const result = await TransferEventLogsService.queryTransferEvents(filters);

            if (!result.success) {
                return res.status(500).json({
                    success: false,
                    error: result.error
                });
            }

            // Return format expected by frontend
            res.json({
                events: result.data || [],
                total: result.pagination?.total || 0,
                page: result.pagination?.page || 1,
                limit: result.pagination?.limit || 50
            });

        } catch (error) {
            logError('TransferEventLogsRoutes', 'Query failed', error);
            res.status(500).json({
                success: false,
                error: 'Failed to query transfer events'
            });
        }
    }
);

/**
 * GET /api/v1/admin/transfer-event-logs/stats
 * Get transfer event statistics
 * Master admin only
 */
router.get('/stats',
    authenticateToken,
    requireSystemAdmin,
    [
        query('organization_id').optional().isUUID().withMessage('Organization ID must be a valid UUID'),
        query('start_date').optional().isISO8601().withMessage('start_date must be ISO 8601 date'),
        query('end_date').optional().isISO8601().withMessage('end_date must be ISO 8601 date')
    ],
    async (req, res) => {
        try {
            const errors = validationResult(req);
            if (!errors.isEmpty()) {
                return res.status(400).json({ errors: errors.array() });
            }

            const organizationId = req.query.organization_id || null;
            const timeRange = {
                startDate: req.query.start_date,
                endDate: req.query.end_date
            };

            logInfo('TransferEventLogsRoutes', 'Getting transfer stats', {
                userId: req.user.id,
                organizationId,
                timeRange
            });

            const result = await TransferEventLogsService.getTransferStats(organizationId, timeRange);

            if (!result.success) {
                return res.status(500).json({
                    success: false,
                    error: result.error
                });
            }

            // Return stats in format expected by frontend
            res.json({
                stats: result.data
            });

        } catch (error) {
            logError('TransferEventLogsRoutes', 'Stats query failed', error);
            res.status(500).json({
                success: false,
                error: 'Failed to get transfer stats'
            });
        }
    }
);

/**
 * GET /api/v1/admin/transfer-event-logs/:eventId
 * Get a single transfer event by ID
 * Master admin only
 */
router.get('/:eventId',
    authenticateToken,
    requireSystemAdmin,
    async (req, res) => {
        try {
            const { eventId } = req.params;

            logInfo('TransferEventLogsRoutes', 'Getting single transfer event', {
                userId: req.user.id,
                eventId
            });

            const result = await TransferEventLogsService.getTransferEvent(eventId);

            if (!result.success) {
                if (result.error === 'Transfer event not found') {
                    return res.status(404).json({
                        success: false,
                        error: result.error
                    });
                }
                return res.status(500).json({
                    success: false,
                    error: result.error
                });
            }

            res.json({
                success: true,
                event: result.data
            });

        } catch (error) {
            logError('TransferEventLogsRoutes', 'Get event failed', error);
            res.status(500).json({
                success: false,
                error: 'Failed to get transfer event'
            });
        }
    }
);

export default router;
