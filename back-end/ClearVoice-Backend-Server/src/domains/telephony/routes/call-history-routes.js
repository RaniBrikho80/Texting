import express from 'express';
import { authenticateToken, requireAnyPermission, validateOrganizationContext } from '../../../shared/middleware/auth.js';
import { query, param, validationResult } from 'express-validator';
import CallHistoryService from '../services/CallHistoryService.js';
import { logInfo, logError, logWarn, logDebug } from '../../../shared/logger.js';

const router = express.Router();
const callHistoryService = new CallHistoryService();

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
 * @route GET /api/telephony/call-history
 * @desc Get comprehensive call history for organization with advanced filtering
 * @access Private (Organization members with call:read permission)
 */
router.get('/',
    authenticateToken,
    validateOrganizationContext(),
    requireAnyPermission(['calls:read', 'calls:read_own']),
    [
        query('page').optional().isInt({ min: 1 }).withMessage('Page must be a positive integer'),
        query('pageSize').optional().isInt({ min: 1, max: 100 }).withMessage('Page size must be between 1 and 100'),
        query('startDate').optional().isISO8601().withMessage('Start date must be valid ISO date'),
        query('endDate').optional().isISO8601().withMessage('End date must be valid ISO date'),
        query('agentId').optional().isUUID().withMessage('Agent ID must be a valid UUID'),
        query('campaignId').optional().isUUID().withMessage('Campaign ID must be a valid UUID'),
        query('phoneNumber').optional().isMobilePhone().withMessage('Phone number must be valid'),
        query('status').optional().isIn(['completed', 'failed', 'busy', 'no-answer', 'in-progress', 'transferred_to_voicemail']).withMessage('Invalid status'),
        query('disposition').optional().isLength({ min: 1, max: 50 }).withMessage('Disposition must be 1-50 characters'),
        query('hasRecording').optional().isBoolean().withMessage('Has recording must be boolean'),
        query('hasTranscript').optional().isBoolean().withMessage('Has transcript must be boolean'),
        query('minDuration').optional().isInt({ min: 0 }).withMessage('Min duration must be positive integer'),
        query('maxDuration').optional().isInt({ min: 0 }).withMessage('Max duration must be positive integer'),
        query('searchQuery').optional().isLength({ min: 1, max: 200 }).withMessage('Search query must be 1-200 characters'),
        query('sortBy').optional().isIn(['created_at', 'duration', 'status', 'answered_by']).withMessage('Invalid sort field'),
        query('sortOrder').optional().isIn(['asc', 'desc']).withMessage('Sort order must be asc or desc')
    ],
    handleValidationErrors,
    async (req, res) => {
        try {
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
                agentId: req.query.agentId,
                campaignId: req.query.campaignId,
                phoneNumber: req.query.phoneNumber,
                status: req.query.status,
                disposition: req.query.disposition,
                hasRecording: req.query.hasRecording === 'true' ? true : req.query.hasRecording === 'false' ? false : undefined,
                hasTranscript: req.query.hasTranscript === 'true' ? true : req.query.hasTranscript === 'false' ? false : undefined,
                minDuration: req.query.minDuration ? parseInt(req.query.minDuration) : undefined,
                maxDuration: req.query.maxDuration ? parseInt(req.query.maxDuration) : undefined,
                searchQuery: req.query.searchQuery,
                sortBy: req.query.sortBy || 'created_at',
                sortOrder: req.query.sortOrder || 'desc'
            };

            logInfo('CallHistoryRoutes', `Getting call history for org ${organizationId}`, {
                page: options.page,
                pageSize: options.pageSize,
                filtersApplied: Object.keys(options).filter(key => options[key] !== undefined).length
            });

            const callHistory = await callHistoryService.getCallHistory(organizationId, options);

            res.json({
                success: true,
                data: callHistory
            });

        } catch (error) {
            logError('CallHistoryRoutes', 'Error getting call history:', error);
            res.status(500).json({
                success: false,
                error: 'Failed to fetch call history',
                details: process.env.NODE_ENV === 'development' ? error.message : undefined
            });
        }
    }
);

/**
 * @route GET /api/telephony/call-history/stats
 * @desc Get call history statistics for organization
 * @access Private (Organization members with call:read permission)
 */
router.get('/stats',
    authenticateToken,
    validateOrganizationContext(),
    requireAnyPermission(['calls:read', 'calls:read_own']),
    [
        query('startDate').optional().isISO8601().withMessage('Start date must be valid ISO date'),
        query('endDate').optional().isISO8601().withMessage('End date must be valid ISO date'),
        query('range').optional().isIn(['7days', '30days', '3months', '1year']).withMessage('Range must be one of: 7days, 30days, 3months, 1year')
    ],
    handleValidationErrors,
    async (req, res) => {
        try {
            const organizationId = req.organizationContext?.organizationId || req.headers['x-organization-id'];
            
            if (!organizationId) {
                return res.status(400).json({
                    success: false,
                    error: 'Organization context required'
                });
            }
            let dateRange = null;

            // Parse date range
            if (req.query.startDate && req.query.endDate) {
                dateRange = {
                    start: req.query.startDate,
                    end: req.query.endDate
                };
            } else if (req.query.range) {
                dateRange = parseDateRange(req.query.range);
            }

            logInfo('CallHistoryRoutes', `Getting call history stats for org ${organizationId}`, { dateRange });

            const stats = await callHistoryService.getCallHistoryStats(organizationId, dateRange);

            res.json({
                success: true,
                data: stats
            });

        } catch (error) {
            logError('CallHistoryRoutes', 'Error getting call history stats:', error);
            res.status(500).json({
                success: false,
                error: 'Failed to get call history statistics'
            });
        }
    }
);

/**
 * @route GET /api/telephony/call-history/search
 * @desc Search call history with advanced filtering
 * @access Private (Organization members with call:read permission)
 */
router.get('/search',
    authenticateToken,
    validateOrganizationContext(),
    requireAnyPermission(['calls:read', 'calls:read_own']),
    [
        query('q').notEmpty().withMessage('Search query is required'),
        query('page').optional().isInt({ min: 1 }).withMessage('Page must be a positive integer'),
        query('pageSize').optional().isInt({ min: 1, max: 50 }).withMessage('Page size must be between 1 and 50'),
        query('startDate').optional().isISO8601().withMessage('Start date must be valid ISO date'),
        query('endDate').optional().isISO8601().withMessage('End date must be valid ISO date'),
        query('exactMatch').optional().isBoolean().withMessage('Exact match must be boolean')
    ],
    handleValidationErrors,
    async (req, res) => {
        try {
            const organizationId = req.organizationContext?.organizationId || req.headers['x-organization-id'];
            
            if (!organizationId) {
                return res.status(400).json({
                    success: false,
                    error: 'Organization context required'
                });
            }
            const searchQuery = req.query.q;
            const options = {
                page: parseInt(req.query.page) || 1,
                pageSize: parseInt(req.query.pageSize) || 25,
                startDate: req.query.startDate,
                endDate: req.query.endDate,
                exactMatch: req.query.exactMatch === 'true'
            };

            logInfo('CallHistoryRoutes', `Searching call history for "${searchQuery}"`, {
                organizationId,
                ...options
            });

            const searchResults = await callHistoryService.searchCallHistory(organizationId, searchQuery, options);

            res.json({
                success: true,
                data: searchResults
            });

        } catch (error) {
            logError('CallHistoryRoutes', 'Error searching call history:', error);
            res.status(500).json({
                success: false,
                error: 'Failed to search call history'
            });
        }
    }
);

/**
 * @route GET /api/telephony/call-history/export
 * @desc Export call history data for organization
 * @access Private (Organization members with call:read permission)
 */
router.get('/export',
    authenticateToken,
    validateOrganizationContext(),
    requireAnyPermission(['calls:read', 'calls:read_own']),
    [
        query('format').optional().isIn(['csv', 'json']).withMessage('Format must be csv or json'),
        query('startDate').optional().isISO8601().withMessage('Start date must be valid ISO date'),
        query('endDate').optional().isISO8601().withMessage('End date must be valid ISO date'),
        query('includeTranscripts').optional().isBoolean().withMessage('Include transcripts must be boolean'),
        query('includeRecordings').optional().isBoolean().withMessage('Include recordings must be boolean')
    ],
    handleValidationErrors,
    async (req, res) => {
        try {
            const organizationId = req.organizationContext?.organizationId || req.headers['x-organization-id'];
            
            if (!organizationId) {
                return res.status(400).json({
                    success: false,
                    error: 'Organization context required'
                });
            }
            const format = req.query.format || 'csv';
            const includeTranscripts = req.query.includeTranscripts === 'true';
            const includeRecordings = req.query.includeRecordings === 'true';

            const options = {
                page: 1,
                pageSize: 1000, // Large page size for export
                startDate: req.query.startDate,
                endDate: req.query.endDate
            };

            logInfo('CallHistoryRoutes', `Exporting call history for org ${organizationId}`, {
                format,
                includeTranscripts,
                includeRecordings
            });

            const callHistory = await callHistoryService.getCallHistory(organizationId, options);

            if (format === 'csv') {
                const csvData = await generateCSVExport(callHistory.calls, includeTranscripts, includeRecordings);
                
                res.setHeader('Content-Type', 'text/csv');
                res.setHeader('Content-Disposition', `attachment; filename=call-history-${organizationId}-${new Date().toISOString().split('T')[0]}.csv`);
                res.send(csvData);
            } else {
                // JSON export
                const exportData = {
                    organization_id: organizationId,
                    exported_at: new Date().toISOString(),
                    total_calls: callHistory.pagination.total,
                    date_range: options.startDate && options.endDate ? { 
                        start: options.startDate, 
                        end: options.endDate 
                    } : null,
                    calls: callHistory.calls
                };

                res.setHeader('Content-Type', 'application/json');
                res.setHeader('Content-Disposition', `attachment; filename=call-history-${organizationId}-${new Date().toISOString().split('T')[0]}.json`);
                res.json(exportData);
            }

        } catch (error) {
            logError('CallHistoryRoutes', 'Error exporting call history:', error);
            res.status(500).json({
                success: false,
                error: 'Failed to export call history'
            });
        }
    }
);

/**
 * @route GET /api/telephony/call-history/analytics/summary
 * @desc Get call history analytics summary
 * @access Private (Organization members with call:read permission)
 */
router.get('/analytics/summary',
    authenticateToken,
    validateOrganizationContext(),
    requireAnyPermission(['calls:read', 'calls:read_own']),
    [
        query('range').optional().isIn(['7days', '30days', '3months', '1year']).withMessage('Range must be one of: 7days, 30days, 3months, 1year'),
        query('startDate').optional().isISO8601().withMessage('Start date must be valid ISO date'),
        query('endDate').optional().isISO8601().withMessage('End date must be valid ISO date')
    ],
    handleValidationErrors,
    async (req, res) => {
        try {
            const organizationId = req.organizationContext?.organizationId || req.headers['x-organization-id'];
            
            if (!organizationId) {
                return res.status(400).json({
                    success: false,
                    error: 'Organization context required'
                });
            }
            const range = req.query.range || '30days';

            let dateRange;
            if (req.query.startDate && req.query.endDate) {
                dateRange = {
                    start: req.query.startDate,
                    end: req.query.endDate
                };
            } else {
                dateRange = parseDateRange(range);
            }

            logInfo('CallHistoryRoutes', `Getting call analytics summary for org ${organizationId}`, { range, dateRange });

            const stats = await callHistoryService.getCallHistoryStats(organizationId, dateRange);

            res.json({
                success: true,
                data: {
                    ...stats,
                    range: range
                }
            });

        } catch (error) {
            logError('CallHistoryRoutes', 'Error getting call analytics summary:', error);
            res.status(500).json({
                success: false,
                error: 'Failed to get call analytics summary'
            });
        }
    }
);

/**
 * @route GET /api/telephony/call-history/bulk-recordings
 * @desc Get bulk recording access for multiple calls
 * @access Private (Organization members with call:read permission)
 */
router.get('/bulk-recordings',
    authenticateToken,
    validateOrganizationContext(),
    requireAnyPermission(['calls:read', 'calls:read_own']),
    [
        query('callIds').notEmpty().withMessage('Call IDs are required'),
        query('callIds').custom((value) => {
            const ids = value.split(',');
            if (ids.length > 50) {
                throw new Error('Maximum 50 call IDs allowed per request');
            }
            return true;
        })
    ],
    handleValidationErrors,
    async (req, res) => {
        try {
            const organizationId = req.organizationContext?.organizationId || req.headers['x-organization-id'];
            
            if (!organizationId) {
                return res.status(400).json({
                    success: false,
                    error: 'Organization context required'
                });
            }
            const callIds = req.query.callIds.split(',').map(id => id.trim());

            logInfo('CallHistoryRoutes', `Getting bulk recordings for ${callIds.length} calls`, { organizationId });

            const recordingPromises = callIds.map(async (callId) => {
                try {
                    const recording = await callHistoryService.getCallRecording(callId, organizationId);
                    return { callId, ...recording };
                } catch (error) {
                    return { callId, success: false, error: error.message };
                }
            });

            const recordings = await Promise.all(recordingPromises);

            res.json({
                success: true,
                data: {
                    recordings: recordings,
                    requested_count: callIds.length,
                    successful_count: recordings.filter(r => r.success).length,
                    failed_count: recordings.filter(r => !r.success).length
                }
            });

        } catch (error) {
            logError('CallHistoryRoutes', 'Error getting bulk recordings:', error);
            res.status(500).json({
                success: false,
                error: 'Failed to get bulk recordings'
            });
        }
    }
);

/**
 * @route GET /api/telephony/call-history/filters/options
 * @desc Get available filter options for call history
 * @access Private (Organization members with call:read permission)
 */
router.get('/filters/options',
    authenticateToken,
    validateOrganizationContext(),
    requireAnyPermission(['calls:read', 'calls:read_own']),
    async (req, res) => {
        try {
            const organizationId = req.organizationContext?.organizationId || req.headers['x-organization-id'];
            
            if (!organizationId) {
                return res.status(400).json({
                    success: false,
                    error: 'Organization context required'
                });
            }

            logInfo('CallHistoryRoutes', `Getting filter options for org ${organizationId}`);

            // Get unique values for filters
            const [statusOptions, dispositionOptions, agentOptions, campaignOptions] = await Promise.all([
                // Get unique statuses
                callHistoryService.supabase
                    .from('calls')
                    .select('status')
                    .eq('organization_id', organizationId)
                    .not('status', 'is', null),
                
                // Get unique dispositions
                callHistoryService.supabase
                    .from('calls')
                    .select('disposition')
                    .eq('organization_id', organizationId)
                    .not('disposition', 'is', null),

                // Get agents
                callHistoryService.supabase
                    .from('legacy_ai_agents')
                    .select('agent_id, agent_name, phone_number')
                    .eq('organization_id', organizationId),

                // Get campaigns
                callHistoryService.supabase
                    .from('campaigns')
                    .select('id, name, status')
                    .eq('organization_id', organizationId)
            ]);

            // Get unique phone numbers from calls table
            const { data: phoneNumberData, error: phoneNumberError } = await callHistoryService.supabase
                .from('calls')
                .select('to_number')
                .eq('organization_id', organizationId)
                .not('to_number', 'is', null);

            const uniquePhoneNumbers = [...new Set(phoneNumberData?.map(p => p.to_number) || [])];

            const uniqueStatuses = [...new Set(statusOptions.data?.map(s => s.status) || [])];
            const uniqueDispositions = [...new Set(dispositionOptions.data?.map(d => d.disposition) || [])];

            res.json({
                success: true,
                data: {
                    status_options: uniqueStatuses,
                    disposition_options: uniqueDispositions,
                    agent_options: agentOptions.data || [],
                    campaign_options: campaignOptions.data || [],
                    phone_number_options: uniquePhoneNumbers.map(phone => ({
                        phone_number: phone,
                        friendly_name: phone
                    })),
                    sort_options: ['created_at', 'duration', 'status', 'answered_by'],
                    sort_orders: ['asc', 'desc']
                }
            });

        } catch (error) {
            logError('CallHistoryRoutes', 'Error getting filter options:', error);
            res.status(500).json({
                success: false,
                error: 'Failed to get filter options'
            });
        }
    }
);

/**
 * @route GET /api/telephony/call-history/:callId
 * @desc Get detailed information for a specific call
 * @access Private (Organization members with call:read permission)
 */
router.get('/:callId',
    authenticateToken,
    validateOrganizationContext(),
    requireAnyPermission(['calls:read', 'calls:read_own']),
    [
        param('callId').notEmpty().withMessage('Call ID is required')
    ],
    handleValidationErrors,
    async (req, res) => {
        try {
            const { callId } = req.params;
            const organizationId = req.organizationContext?.organizationId || req.headers['x-organization-id'];
            
            if (!organizationId) {
                return res.status(400).json({
                    success: false,
                    error: 'Organization context required'
                });
            }

            logInfo('CallHistoryRoutes', `Getting call details for ${callId}`, { organizationId });

            const callDetails = await callHistoryService.getCallDetails(callId, organizationId);

            if (!callDetails) {
                return res.status(404).json({
                    success: false,
                    error: 'Call not found or access denied'
                });
            }

            res.json({
                success: true,
                data: callDetails
            });

        } catch (error) {
            logError('CallHistoryRoutes', `Error getting call details for ${req.params.callId}:`, error);
            res.status(500).json({
                success: false,
                error: 'Failed to fetch call details'
            });
        }
    }
);

/**
 * @route GET /api/telephony/call-history/:callId/recording
 * @desc Get recording access URL for a specific call
 * @access Private (Organization members with call:read permission)
 */
router.get('/:callId/recording',
    authenticateToken,
    validateOrganizationContext(),
    requireAnyPermission(['calls:read', 'calls:read_own']),
    [
        param('callId').notEmpty().withMessage('Call ID is required')
    ],
    handleValidationErrors,
    async (req, res) => {
        try {
            const { callId } = req.params;
            const organizationId = req.organizationContext?.organizationId || req.headers['x-organization-id'];
            
            if (!organizationId) {
                return res.status(400).json({
                    success: false,
                    error: 'Organization context required'
                });
            }

            logInfo('CallHistoryRoutes', `Getting recording for call ${callId}`, { organizationId });

            const recordingAccess = await callHistoryService.getCallRecording(callId, organizationId);

            if (!recordingAccess.success) {
                return res.status(404).json(recordingAccess);
            }

            res.json(recordingAccess);

        } catch (error) {
            logError('CallHistoryRoutes', `Error getting recording for call ${req.params.callId}:`, error);
            res.status(500).json({
                success: false,
                error: 'Failed to get call recording access'
            });
        }
    }
);

/**
 * @route GET /api/telephony/call-history/:callId/transcript
 * @desc Get transcript for a specific call
 * @access Private (Organization members with call:read permission)
 */
router.get('/:callId/transcript',
    authenticateToken,
    validateOrganizationContext(),
    requireAnyPermission(['calls:read', 'calls:read_own']),
    [
        param('callId').notEmpty().withMessage('Call ID is required')
    ],
    handleValidationErrors,
    async (req, res) => {
        try {
            const { callId } = req.params;
            const organizationId = req.organizationContext?.organizationId || req.headers['x-organization-id'];
            
            if (!organizationId) {
                return res.status(400).json({
                    success: false,
                    error: 'Organization context required'
                });
            }

            logInfo('CallHistoryRoutes', `Getting transcript for call ${callId}`, { organizationId });

            const transcriptAccess = await callHistoryService.getCallTranscript(callId, organizationId);

            if (!transcriptAccess.success) {
                return res.status(404).json(transcriptAccess);
            }

            res.json(transcriptAccess);

        } catch (error) {
            logError('CallHistoryRoutes', `Error getting transcript for call ${req.params.callId}:`, error);
            res.status(500).json({
                success: false,
                error: 'Failed to get call transcript'
            });
        }
    }
);

/**
 * @route GET /api/telephony/call-history/:callId/events
 * @desc Get event timeline for a specific call
 * @access Private (Organization members with call:read permission)
 */
router.get('/:callId/events',
    authenticateToken,
    validateOrganizationContext(),
    requireAnyPermission(['calls:read', 'calls:read_own']),
    [
        param('callId').notEmpty().withMessage('Call ID is required')
    ],
    handleValidationErrors,
    async (req, res) => {
        try {
            const { callId } = req.params;
            const organizationId = req.organizationContext?.organizationId || req.headers['x-organization-id'];
            
            if (!organizationId) {
                return res.status(400).json({
                    success: false,
                    error: 'Organization context required'
                });
            }

            logInfo('CallHistoryRoutes', `Getting events for call ${callId}`, { organizationId });

            const eventsResult = await callHistoryService.getCallEvents(callId, organizationId);

            if (!eventsResult.success) {
                return res.status(404).json(eventsResult);
            }

            res.json(eventsResult);

        } catch (error) {
            logError('CallHistoryRoutes', `Error getting events for call ${req.params.callId}:`, error);
            res.status(500).json({
                success: false,
                error: 'Failed to get call events'
            });
        }
    }
);

// Helper method to parse date range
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
            start.setDate(end.getDate() - 30);
    }

    return {
        start: start.toISOString(),
        end: end.toISOString()
    };
}

// Helper method to generate CSV export
async function generateCSVExport(calls, includeTranscripts, includeRecordings) {
    const headers = [
        'Call ID',
        'Call SID',
        'To Number',
        'Duration (seconds)',
        'Formatted Duration',
        'Created At',
        'Ended At',
        'Status',
        'Disposition',
        'Answered By',
        'Call Type',
        'Call Outcome',
        'Transfer Status',
        'Transfer Notes',
        'Campaign Name',
        'Campaign Success',
        'Campaign Confidence',
        'Lead Name',
        'Phone Book Entry Used',
        'Has Recording',
        'Has Transcript'
    ];

    if (includeTranscripts) {
        headers.push('Transcript');
    }

    if (includeRecordings) {
        headers.push('Recording URL');
    }

    const csvRows = [headers.join(',')];

    calls.forEach(call => {
        const row = [
            call.id,
            call.call_sid || '',
            call.to_number || '',
            call.duration || 0,
            call.formatted_duration || '',
            call.created_at || '',
            call.ended_at || '',
            call.status || '',
            call.disposition || '',
            call.answered_by || '',
            call.call_type || '',
            call.call_outcome || '',
            call.transfer_info?.status || '',
            call.transfer_info?.transfer_notes || '',
            call.campaign_info?.name || '',
            call.campaign_info?.success || '',
            call.campaign_info?.confidence || '',
            call.lead_info?.full_name || '',
            call.phone_book_info?.name || '',
            call.data_availability?.has_recording || false,
            call.data_availability?.has_transcript || false
        ];

        if (includeTranscripts) {
            const transcript = call.full_transcript?.content || call.transcript_snippet || '';
            row.push(`"${transcript.replace(/"/g, '""')}"`); // Escape quotes in CSV
        }

        if (includeRecordings) {
            row.push(call.recording_access?.recording_url || '');
        }

        csvRows.push(row.map(field => 
            typeof field === 'string' && field.includes(',') ? `"${field}"` : field
        ).join(','));
    });

    return csvRows.join('\n');
}

// Error handling middleware
router.use((error, req, res, next) => {
    logError('CallHistoryRoutes', 'Unhandled error in call history routes:', error);
    res.status(500).json({
        success: false,
        error: 'Internal server error in call history service'
    });
});

logInfo('CallHistoryRoutes', 'Call history routes initialized successfully');

export default router;