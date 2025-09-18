import express from 'express';
import { body, query, param } from 'express-validator';
import { authenticateToken, requirePermission } from '../../../shared/middleware/auth.js';
import { requireOrganization } from '../../../shared/middleware/organization.js';
import { validateRequest } from '../../../shared/middleware/validation.js';
import ZoomCredentialsService from '../services/ZoomCredentialsService.js';
import ZoomIntegrationService from '../services/ZoomIntegrationService.js';
import { createClient } from '@supabase/supabase-js';
import { logInfo, logError, logWarn, logDebug } from '../../../shared/logger.js';

const router = express.Router();

// Initialize Supabase client for direct database queries
const supabase = createClient(
    process.env.SUPABASE_URL || 'https://tlknuakuqrqktrjrfogv.supabase.co',
    process.env.SUPABASE_SERVICE_ROLE_KEY || 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InRsa251YWt1cXJxa3RyanJmb2d2Iiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImlhdCI6MTczOTMwNTUyMSwiZXhwIjoyMDU0ODgxNTIxfQ.9uVyS_l0h4NIWRQlhRDQuggOtHBGtZPc8boInaTTKMw',
    {
        auth: {
            autoRefreshToken: false,
            persistSession: false
        }
    }
);

/**
 * @route POST /api/v1/organizations/:organizationId/zoom/credentials
 * @desc Set/update Zoom API credentials for organization
 * @access Protected - Requires zoom:credentials:manage permission
 */
router.post(
    '/:organizationId/credentials',
    authenticateToken,
    requireOrganization,
    requirePermission('zoom.credentials.manage'),
    [
        param('organizationId').isUUID().withMessage('Invalid organization ID'),
        body('account_id').notEmpty().withMessage('Zoom Account ID is required'),
        body('client_id').notEmpty().withMessage('Zoom Client ID is required'),
        body('client_secret').notEmpty().withMessage('Zoom Client Secret is required'),
        body('secret_token').optional().isString().withMessage('Secret token must be a string')
    ],
    validateRequest,
    async (req, res) => {
        try {
            const { organizationId } = req.params;
            const { account_id, client_id, client_secret, secret_token } = req.body;

            logInfo('zoom-routes', `Setting Zoom credentials for organization ${organizationId}`, {
                userId: req.user.id,
                hasSecretToken: !!secret_token
            });

            // Prepare credentials object
            const credentials = {
                account_id,
                client_id,
                client_secret,
                secret_token: secret_token || null,
                created_by: req.user.id
            };

            // Store credentials using ZoomCredentialsService
            const result = await ZoomCredentialsService.setCredentials(organizationId, credentials);

            if (!result.success) {
                logError('zoom-routes', 'Failed to set Zoom credentials', {
                    organizationId,
                    error: result.error,
                    userId: req.user.id
                });
                return res.status(400).json({
                    success: false,
                    error: result.error
                });
            }

            logInfo('zoom-routes', `Zoom credentials set successfully for organization ${organizationId}`, {
                userId: req.user.id,
                credentialId: result.data.id
            });

            res.status(201).json({
                success: true,
                message: 'Zoom credentials set successfully',
                data: result.data
            });

        } catch (error) {
            logError('zoom-routes', 'Error setting Zoom credentials', error);
            res.status(500).json({
                success: false,
                error: 'Failed to set Zoom credentials',
                details: error.message
            });
        }
    }
);

/**
 * @route GET /api/v1/organizations/:organizationId/zoom/credentials/status
 * @desc Check if organization has valid Zoom credentials (without exposing actual values)
 * @access Protected - Requires zoom:credentials:view permission
 */
router.get(
    '/:organizationId/credentials/status',
    authenticateToken,
    requireOrganization,
    requirePermission('zoom.credentials.view'),
    [
        param('organizationId').isUUID().withMessage('Invalid organization ID')
    ],
    validateRequest,
    async (req, res) => {
        try {
            const { organizationId } = req.params;

            logDebug('zoom-routes', `Getting Zoom credentials status for organization ${organizationId}`, {
                userId: req.user.id
            });

            // Get credential status
            const statusResult = await ZoomCredentialsService.getCredentialStatus(organizationId);

            if (!statusResult.success) {
                logError('zoom-routes', 'Failed to get credential status', {
                    organizationId,
                    error: statusResult.error,
                    userId: req.user.id
                });
                return res.status(500).json({
                    success: false,
                    error: statusResult.error
                });
            }

            const status = statusResult.data;

            // Get recent API analytics for rate limit info
            const { data: recentAnalytics } = await supabase
                .from('zoom_api_analytics')
                .select('request_timestamp, response_status_code')
                .eq('organization_id', organizationId)
                .gte('request_timestamp', new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString())
                .order('request_timestamp', { ascending: false })
                .limit(100);

            const apiCallsToday = recentAnalytics?.length || 0;
            const rateLimitRemaining = Math.max(0, 1000 - apiCallsToday); // Assuming 1000 daily limit

            const response = {
                has_credentials: status.hasCredentials,
                credentials_valid: status.isValid,
                last_tested: status.lastVerifiedAt,
                api_calls_today: apiCallsToday,
                rate_limit_remaining: rateLimitRemaining,
                verification_status: status.verificationStatus,
                api_enabled: status.apiEnabled,
                phone_api_enabled: status.phoneApiEnabled,
                team_chat_api_enabled: status.teamChatApiEnabled,
                token_expires_at: status.tokenExpiresAt,
                created_at: status.createdAt,
                updated_at: status.updatedAt
            };

            logDebug('zoom-routes', `Zoom credentials status retrieved for organization ${organizationId}`, {
                hasCredentials: response.has_credentials,
                isValid: response.credentials_valid,
                userId: req.user.id
            });

            res.json({
                success: true,
                data: response
            });

        } catch (error) {
            logError('zoom-routes', 'Error getting Zoom credentials status', error);
            res.status(500).json({
                success: false,
                error: 'Failed to get credentials status',
                details: error.message
            });
        }
    }
);

/**
 * @route DELETE /api/v1/organizations/:organizationId/zoom/credentials
 * @desc Remove Zoom credentials for organization
 * @access Protected - Requires zoom:credentials:manage permission
 */
router.delete(
    '/:organizationId/credentials',
    authenticateToken,
    requireOrganization,
    requirePermission('zoom.credentials.manage'),
    [
        param('organizationId').isUUID().withMessage('Invalid organization ID')
    ],
    validateRequest,
    async (req, res) => {
        try {
            const { organizationId } = req.params;

            logInfo('zoom-routes', `Deleting Zoom credentials for organization ${organizationId}`, {
                userId: req.user.id
            });

            // Delete credentials using ZoomCredentialsService
            const result = await ZoomCredentialsService.deleteCredentials(organizationId);

            if (!result.success) {
                logError('zoom-routes', 'Failed to delete Zoom credentials', {
                    organizationId,
                    error: result.error,
                    userId: req.user.id
                });
                return res.status(400).json({
                    success: false,
                    error: result.error
                });
            }

            logInfo('zoom-routes', `Zoom credentials deleted successfully for organization ${organizationId}`, {
                userId: req.user.id
            });

            res.json({
                success: true,
                message: 'Zoom credentials deleted successfully'
            });

        } catch (error) {
            logError('zoom-routes', 'Error deleting Zoom credentials', error);
            res.status(500).json({
                success: false,
                error: 'Failed to delete Zoom credentials',
                details: error.message
            });
        }
    }
);

/**
 * @route POST /api/v1/organizations/:organizationId/zoom/credentials/test
 * @desc Test Zoom credentials by attempting API connection
 * @access Protected - Requires zoom:credentials:manage permission
 */
router.post(
    '/:organizationId/credentials/test',
    authenticateToken,
    requireOrganization,
    requirePermission('zoom.credentials.manage'),
    [
        param('organizationId').isUUID().withMessage('Invalid organization ID')
    ],
    validateRequest,
    async (req, res) => {
        try {
            const { organizationId } = req.params;

            logInfo('zoom-routes', `Testing Zoom credentials for organization ${organizationId}`, {
                userId: req.user.id
            });

            // Test credentials using ZoomCredentialsService
            const result = await ZoomCredentialsService.testCredentials(organizationId);

            if (!result.success) {
                logWarn('zoom-routes', 'Zoom credentials test failed', {
                    organizationId,
                    error: result.error,
                    verificationStatus: result.verificationStatus,
                    userId: req.user.id
                });
                return res.status(400).json({
                    success: false,
                    error: result.error,
                    verification_status: result.verificationStatus
                });
            }

            logInfo('zoom-routes', `Zoom credentials test successful for organization ${organizationId}`, {
                features: result.features,
                userId: req.user.id
            });

            res.json({
                success: true,
                message: 'Zoom credentials test successful',
                verification_status: result.verificationStatus,
                features: result.features,
                token_expires_at: result.tokenExpiresAt
            });

        } catch (error) {
            logError('zoom-routes', 'Error testing Zoom credentials', error);
            res.status(500).json({
                success: false,
                error: 'Failed to test Zoom credentials',
                details: error.message
            });
        }
    }
);

/**
 * @route GET /api/v1/organizations/:organizationId/zoom/channels
 * @desc List configured Zoom channels for organization
 * @access Protected - Requires zoom:channels:view permission
 */
router.get(
    '/:organizationId/channels',
    authenticateToken,
    requireOrganization,
    requirePermission('zoom.channels.view'),
    [
        param('organizationId').isUUID().withMessage('Invalid organization ID'),
        query('active_only').optional().isBoolean().withMessage('active_only must be a boolean')
    ],
    validateRequest,
    async (req, res) => {
        try {
            const { organizationId } = req.params;
            const { active_only = 'true' } = req.query;

            logDebug('zoom-routes', `Getting Zoom channels for organization ${organizationId}`, {
                activeOnly: active_only === 'true',
                userId: req.user.id
            });

            // Query channels from database
            let query = supabase
                .from('zoom_channels')
                .select(`
                    id,
                    channel_name,
                    channel_display_name,
                    zoom_channel_id,
                    zoom_channel_type,
                    transfer_mode,
                    priority,
                    business_hours_only,
                    available_days,
                    available_time_start,
                    available_time_end,
                    timezone,
                    is_active,
                    created_at,
                    updated_at,
                    metadata
                `)
                .eq('organization_id', organizationId)
                .order('priority', { ascending: false });

            if (active_only === 'true') {
                query = query.eq('is_active', true);
            }

            const { data: channels, error } = await query;

            if (error) {
                logError('zoom-routes', 'Error fetching Zoom channels', {
                    organizationId,
                    error: error.message,
                    userId: req.user.id
                });
                return res.status(500).json({
                    success: false,
                    error: 'Failed to fetch Zoom channels'
                });
            }

            // Get channel availability information
            const channelsWithAvailability = await Promise.all(channels.map(async (channel) => {
                try {
                    const availability = await ZoomIntegrationService.getChannelAvailability(
                        organizationId,
                        channel.channel_name
                    );

                    return {
                        ...channel,
                        availability_status: availability.success ? 'available' : 'unavailable',
                        member_count: availability.memberCount || 0,
                        last_activity: availability.lastActivity || null,
                        is_configured_in_zoom: availability.success && availability.zoomChannelId
                    };
                } catch (availabilityError) {
                    logWarn('zoom-routes', `Error checking availability for channel ${channel.channel_name}`, availabilityError);
                    return {
                        ...channel,
                        availability_status: 'unknown',
                        member_count: 0,
                        last_activity: null,
                        is_configured_in_zoom: false
                    };
                }
            }));

            logDebug('zoom-routes', `Found ${channels.length} Zoom channels for organization ${organizationId}`, {
                activeChannels: channels.filter(c => c.is_active).length,
                userId: req.user.id
            });

            res.json({
                success: true,
                channels: channelsWithAvailability
            });

        } catch (error) {
            logError('zoom-routes', 'Error getting Zoom channels', error);
            res.status(500).json({
                success: false,
                error: 'Failed to get Zoom channels',
                details: error.message
            });
        }
    }
);

/**
 * @route POST /api/v1/organizations/:organizationId/zoom/channels
 * @desc Create new Zoom channel configuration
 * @access Protected - Requires zoom:channels:manage permission
 */
router.post(
    '/:organizationId/channels',
    authenticateToken,
    requireOrganization,
    requirePermission('zoom.channels.manage'),
    [
        param('organizationId').isUUID().withMessage('Invalid organization ID'),
        body('channel_name').notEmpty().withMessage('Channel name is required'),
        body('channel_type').isIn(['team_chat', 'phone_queue']).withMessage('Invalid channel type'),
        body('primary_recipient_email').isEmail().withMessage('Valid email is required'),
        body('description').optional().isString(),
        body('business_hours_start').optional().matches(/^([0-1]?[0-9]|2[0-3]):[0-5][0-9]$/).withMessage('Invalid time format (HH:MM)'),
        body('business_hours_end').optional().matches(/^([0-1]?[0-9]|2[0-3]):[0-5][0-9]$/).withMessage('Invalid time format (HH:MM)'),
        body('timezone').optional().isString(),
        body('routing_rules').optional().isObject()
    ],
    validateRequest,
    async (req, res) => {
        try {
            const { organizationId } = req.params;
            const {
                channel_name,
                channel_type,
                primary_recipient_email,
                description,
                business_hours_start,
                business_hours_end,
                timezone,
                routing_rules
            } = req.body;

            logInfo('zoom-routes', `Creating Zoom channel for organization ${organizationId}`, {
                channelName: channel_name,
                channelType: channel_type,
                userId: req.user.id
            });

            // Check if channel name already exists for this organization
            const { data: existingChannel } = await supabase
                .from('zoom_channels')
                .select('id')
                .eq('organization_id', organizationId)
                .eq('channel_name', channel_name)
                .single();

            if (existingChannel) {
                return res.status(409).json({
                    success: false,
                    error: 'Channel name already exists for this organization'
                });
            }

            // Prepare channel data
            const channelData = {
                organization_id: organizationId,
                channel_name,
                channel_display_name: description || channel_name,
                zoom_channel_type: channel_type,
                transfer_mode: channel_type === 'team_chat' ? 'team_chat' : 'phone_call',
                business_hours_only: !!(business_hours_start && business_hours_end),
                available_time_start: business_hours_start || null,
                available_time_end: business_hours_end || null,
                timezone: timezone || 'America/New_York',
                is_active: true,
                created_by: req.user.id,
                metadata: {
                    primary_recipient_email,
                    routing_rules: routing_rules || {},
                    created_via: 'api'
                }
            };

            // Insert channel into database
            const { data: newChannel, error: insertError } = await supabase
                .from('zoom_channels')
                .insert(channelData)
                .select()
                .single();

            if (insertError) {
                logError('zoom-routes', 'Error creating Zoom channel', {
                    organizationId,
                    channelName: channel_name,
                    error: insertError.message,
                    userId: req.user.id
                });
                return res.status(500).json({
                    success: false,
                    error: 'Failed to create Zoom channel'
                });
            }

            logInfo('zoom-routes', `Zoom channel created successfully for organization ${organizationId}`, {
                channelId: newChannel.id,
                channelName: newChannel.channel_name,
                userId: req.user.id
            });

            res.status(201).json({
                success: true,
                message: 'Zoom channel created successfully',
                channel: newChannel
            });

        } catch (error) {
            logError('zoom-routes', 'Error creating Zoom channel', error);
            res.status(500).json({
                success: false,
                error: 'Failed to create Zoom channel',
                details: error.message
            });
        }
    }
);

/**
 * @route PUT /api/v1/organizations/:organizationId/zoom/channels/:channelId
 * @desc Update Zoom channel configuration
 * @access Protected - Requires zoom:channels:manage permission
 */
router.put(
    '/:organizationId/channels/:channelId',
    authenticateToken,
    requireOrganization,
    requirePermission('zoom.channels.manage'),
    [
        param('organizationId').isUUID().withMessage('Invalid organization ID'),
        param('channelId').isUUID().withMessage('Invalid channel ID'),
        body('channel_name').optional().notEmpty().withMessage('Channel name cannot be empty'),
        body('channel_type').optional().isIn(['team_chat', 'phone_queue']).withMessage('Invalid channel type'),
        body('primary_recipient_email').optional().isEmail().withMessage('Valid email is required'),
        body('description').optional().isString(),
        body('business_hours_start').optional().matches(/^([0-1]?[0-9]|2[0-3]):[0-5][0-9]$/).withMessage('Invalid time format (HH:MM)'),
        body('business_hours_end').optional().matches(/^([0-1]?[0-9]|2[0-3]):[0-5][0-9]$/).withMessage('Invalid time format (HH:MM)'),
        body('timezone').optional().isString(),
        body('routing_rules').optional().isObject(),
        body('is_active').optional().isBoolean()
    ],
    validateRequest,
    async (req, res) => {
        try {
            const { organizationId, channelId } = req.params;
            const updates = req.body;

            logInfo('zoom-routes', `Updating Zoom channel for organization ${organizationId}`, {
                channelId,
                updateKeys: Object.keys(updates),
                userId: req.user.id
            });

            // Check if channel exists and belongs to organization
            const { data: existingChannel, error: fetchError } = await supabase
                .from('zoom_channels')
                .select('*')
                .eq('id', channelId)
                .eq('organization_id', organizationId)
                .single();

            if (fetchError || !existingChannel) {
                return res.status(404).json({
                    success: false,
                    error: 'Channel not found'
                });
            }

            // Check for channel name conflicts if updating name
            if (updates.channel_name && updates.channel_name !== existingChannel.channel_name) {
                const { data: nameConflict } = await supabase
                    .from('zoom_channels')
                    .select('id')
                    .eq('organization_id', organizationId)
                    .eq('channel_name', updates.channel_name)
                    .neq('id', channelId)
                    .single();

                if (nameConflict) {
                    return res.status(409).json({
                        success: false,
                        error: 'Channel name already exists for this organization'
                    });
                }
            }

            // Prepare update data
            const updateData = {
                ...updates,
                updated_at: new Date().toISOString()
            };

            // Handle display name update
            if (updates.description) {
                updateData.channel_display_name = updates.description;
                delete updateData.description;
            }

            // Handle business hours
            if (updates.business_hours_start || updates.business_hours_end) {
                updateData.business_hours_only = !!(updates.business_hours_start && updates.business_hours_end);
            }

            // Update metadata if needed
            if (updates.primary_recipient_email || updates.routing_rules) {
                updateData.metadata = {
                    ...existingChannel.metadata,
                    ...(updates.primary_recipient_email && { primary_recipient_email: updates.primary_recipient_email }),
                    ...(updates.routing_rules && { routing_rules: updates.routing_rules })
                };
                delete updateData.primary_recipient_email;
                delete updateData.routing_rules;
            }

            // Update channel in database
            const { data: updatedChannel, error: updateError } = await supabase
                .from('zoom_channels')
                .update(updateData)
                .eq('id', channelId)
                .eq('organization_id', organizationId)
                .select()
                .single();

            if (updateError) {
                logError('zoom-routes', 'Error updating Zoom channel', {
                    organizationId,
                    channelId,
                    error: updateError.message,
                    userId: req.user.id
                });
                return res.status(500).json({
                    success: false,
                    error: 'Failed to update Zoom channel'
                });
            }

            logInfo('zoom-routes', `Zoom channel updated successfully for organization ${organizationId}`, {
                channelId,
                channelName: updatedChannel.channel_name,
                userId: req.user.id
            });

            res.json({
                success: true,
                message: 'Zoom channel updated successfully',
                channel: updatedChannel
            });

        } catch (error) {
            logError('zoom-routes', 'Error updating Zoom channel', error);
            res.status(500).json({
                success: false,
                error: 'Failed to update Zoom channel',
                details: error.message
            });
        }
    }
);

/**
 * @route DELETE /api/v1/organizations/:organizationId/zoom/channels/:channelId
 * @desc Remove Zoom channel configuration
 * @access Protected - Requires zoom:channels:manage permission
 */
router.delete(
    '/:organizationId/channels/:channelId',
    authenticateToken,
    requireOrganization,
    requirePermission('zoom.channels.manage'),
    [
        param('organizationId').isUUID().withMessage('Invalid organization ID'),
        param('channelId').isUUID().withMessage('Invalid channel ID')
    ],
    validateRequest,
    async (req, res) => {
        try {
            const { organizationId, channelId } = req.params;

            logInfo('zoom-routes', `Deleting Zoom channel for organization ${organizationId}`, {
                channelId,
                userId: req.user.id
            });

            // Check if channel exists and belongs to organization
            const { data: existingChannel, error: fetchError } = await supabase
                .from('zoom_channels')
                .select('channel_name')
                .eq('id', channelId)
                .eq('organization_id', organizationId)
                .single();

            if (fetchError || !existingChannel) {
                return res.status(404).json({
                    success: false,
                    error: 'Channel not found'
                });
            }

            // Check if there are active transfers using this channel
            const { data: activeTransfers } = await supabase
                .from('zoom_transfer_logs')
                .select('id')
                .eq('zoom_channel_id', channelId)
                .in('transfer_status', ['initiated', 'sent', 'delivered'])
                .limit(1);

            if (activeTransfers && activeTransfers.length > 0) {
                return res.status(409).json({
                    success: false,
                    error: 'Cannot delete channel with active transfers'
                });
            }

            // Delete the channel
            const { error: deleteError } = await supabase
                .from('zoom_channels')
                .delete()
                .eq('id', channelId)
                .eq('organization_id', organizationId);

            if (deleteError) {
                logError('zoom-routes', 'Error deleting Zoom channel', {
                    organizationId,
                    channelId,
                    error: deleteError.message,
                    userId: req.user.id
                });
                return res.status(500).json({
                    success: false,
                    error: 'Failed to delete Zoom channel'
                });
            }

            logInfo('zoom-routes', `Zoom channel deleted successfully for organization ${organizationId}`, {
                channelId,
                channelName: existingChannel.channel_name,
                userId: req.user.id
            });

            res.json({
                success: true,
                message: 'Zoom channel deleted successfully'
            });

        } catch (error) {
            logError('zoom-routes', 'Error deleting Zoom channel', error);
            res.status(500).json({
                success: false,
                error: 'Failed to delete Zoom channel',
                details: error.message
            });
        }
    }
);

/**
 * @route GET /api/v1/organizations/:organizationId/zoom/analytics
 * @desc Get Zoom API usage analytics for organization
 * @access Protected - Requires zoom:analytics:view permission
 */
router.get(
    '/:organizationId/analytics',
    authenticateToken,
    requireOrganization,
    requirePermission('zoom.analytics.view'),
    [
        param('organizationId').isUUID().withMessage('Invalid organization ID'),
        query('days').optional().isInt({ min: 1, max: 90 }).withMessage('Days must be between 1 and 90'),
        query('endpoint').optional().isString()
    ],
    validateRequest,
    async (req, res) => {
        try {
            const { organizationId } = req.params;
            const { days = 30, endpoint } = req.query;

            logDebug('zoom-routes', `Getting Zoom analytics for organization ${organizationId}`, {
                days: parseInt(days),
                endpoint: endpoint || 'all',
                userId: req.user.id
            });

            // Get analytics from database using the function
            const { data: analytics, error: analyticsError } = await supabase
                .rpc('get_zoom_transfer_analytics', {
                    p_organization_id: organizationId,
                    p_days_back: parseInt(days)
                });

            if (analyticsError) {
                logError('zoom-routes', 'Error fetching Zoom transfer analytics', {
                    organizationId,
                    error: analyticsError.message,
                    userId: req.user.id
                });
                return res.status(500).json({
                    success: false,
                    error: 'Failed to fetch transfer analytics'
                });
            }

            // Get API call analytics
            let apiQuery = supabase
                .from('zoom_api_analytics')
                .select('*')
                .eq('organization_id', organizationId)
                .gte('request_timestamp', new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString());

            if (endpoint) {
                apiQuery = apiQuery.ilike('api_endpoint', `%${endpoint}%`);
            }

            const { data: apiAnalytics, error: apiError } = await apiQuery
                .order('request_timestamp', { ascending: false })
                .limit(1000);

            if (apiError) {
                logWarn('zoom-routes', 'Error fetching API analytics', {
                    organizationId,
                    error: apiError.message
                });
            }

            // Calculate API metrics
            const totalRequests = apiAnalytics?.length || 0;
            const successfulRequests = apiAnalytics?.filter(a => a.response_status_code >= 200 && a.response_status_code < 400).length || 0;
            const errorRequests = apiAnalytics?.filter(a => a.response_status_code >= 400).length || 0;
            const avgResponseTime = totalRequests > 0 
                ? Math.round(apiAnalytics.reduce((sum, a) => sum + (a.response_time_ms || 0), 0) / totalRequests)
                : 0;

            const response = {
                period_days: parseInt(days),
                transfer_analytics: analytics || {},
                api_analytics: {
                    total_requests: totalRequests,
                    successful_requests: successfulRequests,
                    error_requests: errorRequests,
                    success_rate: totalRequests > 0 ? Math.round((successfulRequests / totalRequests) * 100) : 0,
                    avg_response_time_ms: avgResponseTime,
                    daily_breakdown: apiAnalytics ? groupByDay(apiAnalytics) : {}
                },
                generated_at: new Date().toISOString()
            };

            logDebug('zoom-routes', `Zoom analytics retrieved for organization ${organizationId}`, {
                totalRequests,
                successRate: response.api_analytics.success_rate,
                userId: req.user.id
            });

            res.json({
                success: true,
                data: response
            });

        } catch (error) {
            logError('zoom-routes', 'Error getting Zoom analytics', error);
            res.status(500).json({
                success: false,
                error: 'Failed to get Zoom analytics',
                details: error.message
            });
        }
    }
);

/**
 * @route GET /api/v1/organizations/:organizationId/zoom/transfer-logs
 * @desc Get Zoom transfer history for organization
 * @access Protected - Requires zoom:transfers:view permission
 */
router.get(
    '/:organizationId/transfer-logs',
    authenticateToken,
    requireOrganization,
    requirePermission('zoom.transfers.view'),
    [
        param('organizationId').isUUID().withMessage('Invalid organization ID'),
        query('limit').optional().isInt({ min: 1, max: 100 }).withMessage('Limit must be between 1 and 100'),
        query('offset').optional().isInt({ min: 0 }).withMessage('Offset must be non-negative'),
        query('status').optional().isIn(['initiated', 'sent', 'delivered', 'acknowledged', 'failed']),
        query('channel_id').optional().isUUID().withMessage('Invalid channel ID'),
        query('call_sid').optional().isString()
    ],
    validateRequest,
    async (req, res) => {
        try {
            const { organizationId } = req.params;
            const {
                limit = 50,
                offset = 0,
                status,
                channel_id,
                call_sid
            } = req.query;

            logDebug('zoom-routes', `Getting Zoom transfer logs for organization ${organizationId}`, {
                limit: parseInt(limit),
                offset: parseInt(offset),
                status,
                channelId: channel_id,
                callSid: call_sid,
                userId: req.user.id
            });

            // Build query
            let query = supabase
                .from('zoom_transfer_logs')
                .select(`
                    *,
                    zoom_channels!zoom_transfer_logs_zoom_channel_id_fkey(
                        channel_name,
                        channel_display_name
                    )
                `)
                .eq('organization_id', organizationId);

            // Apply filters
            if (status) {
                query = query.eq('transfer_status', status);
            }

            if (channel_id) {
                query = query.eq('zoom_channel_id', channel_id);
            }

            if (call_sid) {
                query = query.eq('call_sid', call_sid);
            }

            // Execute query with pagination
            const { data: transferLogs, error, count } = await query
                .order('initiated_at', { ascending: false })
                .range(parseInt(offset), parseInt(offset) + parseInt(limit) - 1);

            if (error) {
                logError('zoom-routes', 'Error fetching Zoom transfer logs', {
                    organizationId,
                    error: error.message,
                    userId: req.user.id
                });
                return res.status(500).json({
                    success: false,
                    error: 'Failed to fetch transfer logs'
                });
            }

            // Format response data
            const formattedLogs = transferLogs.map(log => ({
                id: log.id,
                call_sid: log.call_sid,
                twilio_call_sid: log.twilio_call_sid,
                ultravox_call_id: log.ultravox_call_id,
                channel: {
                    id: log.zoom_channel_id,
                    name: log.zoom_channels?.channel_name,
                    display_name: log.zoom_channels?.channel_display_name
                },
                zoom_target_type: log.zoom_target_type,
                zoom_target_id: log.zoom_target_id,
                zoom_message_id: log.zoom_message_id,
                transfer_status: log.transfer_status,
                initiated_at: log.initiated_at,
                sent_at: log.sent_at,
                delivered_at: log.delivered_at,
                acknowledged_at: log.acknowledged_at,
                completed_at: log.completed_at,
                response_time_seconds: log.response_time_seconds,
                resolution_time_seconds: log.resolution_time_seconds,
                error_count: log.error_count,
                last_error_message: log.last_error_message,
                call_context: log.call_context
            }));

            logDebug('zoom-routes', `Found ${transferLogs.length} Zoom transfer logs for organization ${organizationId}`, {
                total: count,
                userId: req.user.id
            });

            res.json({
                success: true,
                data: formattedLogs,
                pagination: {
                    total: count || 0,
                    limit: parseInt(limit),
                    offset: parseInt(offset),
                    has_more: count > (parseInt(offset) + parseInt(limit))
                }
            });

        } catch (error) {
            logError('zoom-routes', 'Error getting Zoom transfer logs', error);
            res.status(500).json({
                success: false,
                error: 'Failed to get transfer logs',
                details: error.message
            });
        }
    }
);

// Helper function to group API analytics by day
function groupByDay(analytics) {
    const grouped = {};
    
    analytics.forEach(record => {
        const date = new Date(record.request_timestamp).toISOString().split('T')[0];
        if (!grouped[date]) {
            grouped[date] = {
                date,
                total_requests: 0,
                successful_requests: 0,
                error_requests: 0,
                avg_response_time: 0
            };
        }
        
        grouped[date].total_requests++;
        if (record.response_status_code >= 200 && record.response_status_code < 400) {
            grouped[date].successful_requests++;
        } else if (record.response_status_code >= 400) {
            grouped[date].error_requests++;
        }
    });
    
    // Calculate averages
    Object.values(grouped).forEach(day => {
        const dayRecords = analytics.filter(a => 
            new Date(a.request_timestamp).toISOString().split('T')[0] === day.date
        );
        day.avg_response_time = dayRecords.length > 0 
            ? Math.round(dayRecords.reduce((sum, r) => sum + (r.response_time_ms || 0), 0) / dayRecords.length)
            : 0;
        day.success_rate = day.total_requests > 0 
            ? Math.round((day.successful_requests / day.total_requests) * 100)
            : 0;
    });
    
    return grouped;
}

export default router;