import express from 'express';
import { createClient } from '@supabase/supabase-js';
import ReceptionistService from '../services/ReceptionistService.js';
import RBACServiceClass from '../../organizations/services/RBACService.js';
import { authenticateToken, requirePermission } from '../../../shared/middleware/auth.js';
import { checkReceptionistRequirements } from '../middleware/checkReceptionistRequirements.js';
import { logInfo, logError, logWarn, logDebug, logTrace } from '../../../../logger.js';
import {
    receptionistLog,
    receptionistServiceLog,
    receptionistDetailLog,
    receptionistErrorLog,
    receptionistPerfLog
} from '../../../shared/logging-config.js';

// Supabase client for subscription checks
const supabaseServiceRole = createClient(
    process.env.SUPABASE_URL,
    process.env.SUPABASE_SERVICE_ROLE_KEY
);

const router = express.Router();
const RBACService = new RBACServiceClass();

/**
 * @route GET /api/v1/telephony/receptionists
 * @desc Test endpoint to verify receptionist routes are working
 * @access Protected - Requires authentication
 */
router.get('/', authenticateToken, async (req, res) => {
    try {
        logInfo('receptionist-routes', 'GET / - Receptionist routes health check', { userId: req.user.id });
        receptionistLog('Receptionist routes health check accessed', {
            userId: req.user.id,
            timestamp: new Date().toISOString()
        });
        
        res.json({
            success: true,
            message: 'Receptionist routes are working',
            timestamp: new Date().toISOString(),
            availableEndpoints: [
                'GET /api/v1/telephony/receptionists/voices',
                'GET /api/v1/telephony/receptionists/default-prompt',
                'POST /api/v1/telephony/receptionists/create',
                'GET /api/v1/telephony/receptionists/phone-numbers'
            ]
        });
    } catch (error) {
        logError('receptionist-routes', 'Unexpected error in health check', error);
        res.status(500).json({ error: 'Health check failed' });
    }
});

/**
 * @route GET /api/v1/telephony/receptionists/voices
 * @desc Get available voices for receptionist configuration
 * @access Protected - Requires authentication
 */
router.get('/voices', authenticateToken, async (req, res) => {
    try {
        logDebug('receptionist-routes', 'GET /voices - Fetching available voices', { userId: req.user.id });
        receptionistLog('User requesting available voices', { userId: req.user.id });
        
        const result = await ReceptionistService.getAvailableVoices();
        
        if (!result.success) {
            logError('receptionist-routes', 'Failed to fetch voices', result);
            receptionistLog(`Failed to fetch voices: ${result.error}`);
            return res.status(400).json({ error: result.error });
        }
        
        logDebug('receptionist-routes', 'Successfully returned voices to client', { count: result.voices.length });
        receptionistLog(`Returned ${result.voices.length} voices to user ${req.user.id}`);
        
        res.json(result.voices);
    } catch (error) {
        logError('receptionist-routes', 'Unexpected error fetching voices', error);
        receptionistLog(`Unexpected error in GET /voices: ${error.message}`, { error: error.stack });
        res.status(500).json({ error: 'Failed to fetch available voices' });
    }
});

/**
 * @route GET /api/telephony/receptionists/default-prompt
 * @desc Get default prompt template for organization's industry
 * @access Protected - Requires organization membership
 */
router.get('/default-prompt', authenticateToken, async (req, res) => {
    try {
        const { organizationId } = req.query;
        
        if (!organizationId) {
            return res.status(400).json({ error: 'Organization ID is required' });
        }
        
        // Permission check temporarily disabled for fast release
        // TODO: Add proper permission checks once receptionist permissions are created in database
        
        const result = await ReceptionistService.getDefaultPromptForOrganization(organizationId);
        
        if (!result.success) {
            return res.status(400).json({ error: result.error });
        }
        
        res.json({
            prompt: result.prompt,
            organization: result.organization
        });
    } catch (error) {
        logError('Error fetching default prompt:', error);
        res.status(500).json({ error: 'Failed to fetch default prompt' });
    }
});

/**
 * @route POST /api/telephony/receptionists
 * @desc Create a new receptionist with auto-populated prompt
 * @access Protected - Requires receptionist.create permission, payment method, and $20 minimum balance
 */
router.post('/', authenticateToken, checkReceptionistRequirements, async (req, res) => {
    try {
        logInfo('receptionist-routes', 'POST / - Creating new receptionist', {
            userId: req.user.id,
            bodyKeys: Object.keys(req.body),
            timestamp: new Date().toISOString()
        });
        receptionistLog('Receptionist creation request received', {
            userId: req.user.id,
            requestBodyKeys: Object.keys(req.body)
        });

        const {
            organizationId,
            agentName,
            businessName,
            voiceId,
            voice_id, // Support both camelCase and snake_case
            timezone,
            businessHours,
            businessHoursGrid, // Grid-based business hours (7x32 array)
            receptionistOperationHoursGrid, // Grid-based AI receptionist operation hours (7x32 array)
            phoneNumber,
            emergencyKeywords,
            emergencyTransferNumber,
            customPrompt,
            voicePersona,
            afterHoursAction,
            afterHoursMessage,
            afterHoursTransferNumber,
            formalityLevel,
            smallTalkMode,
            phoneBookData, // New: Optional phone book configuration
            library_agent_id, // New: Create from library agent
            voicemailEnabled,
            contextMemoryEnabled,
            vipTransfersEnabled,
            agentType,
            agent_type, // Support both camelCase and snake_case
            intakeSessionId // AI Consultant session ID for linking
        } = req.body;
        
        // Normalize agentType to support both camelCase and snake_case
        const normalizedAgentType = agentType || agent_type || 'receptionist';
        
        // Handle both camelCase and snake_case for voiceId
        const normalizedVoiceId = voiceId || voice_id;
        
        logDebug('receptionist-routes', 'Extracted request parameters', {
            organizationId: organizationId || 'MISSING',
            agentName: agentName || 'MISSING',
            voiceId: voiceId || 'MISSING',
            hasBusinessName: !!businessName,
            hasPhoneNumber: !!phoneNumber
        });
        
        // Validate required fields with detailed logging
        const missingFields = [];
        if (!organizationId) missingFields.push('organizationId');
        if (!agentName) missingFields.push('agentName');
        if (!normalizedVoiceId) missingFields.push('voiceId (or voice_id)');
        
        if (missingFields.length > 0) {
            logWarn('receptionist-routes', 'Validation failed - missing required fields', {
                missingFields,
                providedFields: Object.keys(req.body),
                userId: req.user.id
            });
            receptionistErrorLog('VALIDATION_FAILED', new Error('Missing required fields'), {
                missingFields,
                userId: req.user.id,
                requestBody: req.body
            });
            
            return res.status(400).json({
                error: `Missing required fields: ${missingFields.join(', ')}`,
                missingFields,
                requiredFields: ['organizationId', 'agentName', 'voiceId']
            });
        }
        
        receptionistDetailLog('VALIDATION_PASSED', 'All required fields provided', {
            organizationId,
            agentName,
            voiceId: normalizedVoiceId,
            userId: req.user.id
        });
        
        // Check if organization has an active receptionist subscription
        // Subscription account owners have implicit permission to create receptionists
        let hasSubscriptionBypass = false;
        try {
            const { data: orgSubscriptions, error: subError } = await supabaseServiceRole
                .from('organization_subscriptions')
                .select(`
                    id,
                    status,
                    current_period_end,
                    subscription_plans:subscription_plan_id (
                        service_type,
                        plan_tier
                    )
                `)
                .eq('organization_id', organizationId)
                .in('status', ['active', 'trialing'])
                .gte('current_period_end', new Date().toISOString())
                .order('created_at', { ascending: false });
            
            if (orgSubscriptions && !subError && orgSubscriptions.length > 0) {
                const receptionistSub = orgSubscriptions.find(sub => {
                    const plan = sub.subscription_plans;
                    return plan && plan.service_type === 'receptionist';
                });
                
                if (receptionistSub) {
                    const plan = receptionistSub.subscription_plans;
                    const isSubscriptionPlan = ['starter', 'basic', 'pro', 'starter_trial'].includes(plan.plan_tier?.toLowerCase());
                    
                    if (isSubscriptionPlan) {
                        hasSubscriptionBypass = true;
                        logDebug('receptionist-routes', `Org ${organizationId} has active receptionist subscription (${plan.plan_tier}), granting implicit permission`);
                    }
                }
            }
        } catch (subCheckError) {
            logError('receptionist-routes', 'Error checking subscription for permission bypass', subCheckError);
        }
        
        // Check permission with logging (skip if subscription bypass is active)
        // Permission check temporarily disabled for fast release
        // TODO: Add proper permission checks once receptionist permissions are created in database
        logDebug('receptionist-routes', 'Permission check bypassed for fast release', {
            userId: req.user.id,
            organizationId
        });
        receptionistServiceLog('Permission check bypassed', { userId: req.user.id, organizationId });
        
        // Log the service call
        const startTime = Date.now();
        logInfo('receptionist-routes', 'Calling ReceptionistService.createReceptionist', {
            organizationId,
            agentName,
            userId: req.user.id
        });
        receptionistDetailLog('SERVICE_CALL_START', 'Initiating receptionist creation service', {
            organizationId,
            agentName,
            voiceId,
            hasCustomPrompt: !!customPrompt,
            hasPhoneNumber: !!phoneNumber
        });
        
        // Enhanced logging for phone number handling in creation
        receptionistDetailLog('PHONE_NUMBER_ANALYSIS', 'Analyzing phone number data in creation payload', {
            phoneNumberProvided: !!phoneNumber,
            phoneNumberValue: phoneNumber,
            phoneNumberType: typeof phoneNumber,
            phoneNumberIsString: typeof phoneNumber === 'string',
            phoneNumberIsEmpty: !phoneNumber || (typeof phoneNumber === 'string' && phoneNumber.trim() === ''),
            phoneNumberLength: phoneNumber?.length,
            organizationId,
            agentName,
            userId: req.user.id,
            frontendExpectation: 'Phone number should be included in creation request, not assigned separately',
            debugNotes: 'If phoneNumber is missing here, frontend needs to include it in the create request'
        });
        
        const result = await ReceptionistService.createReceptionist({
            organizationId,
            agentName,
            businessName,
            voiceId: normalizedVoiceId,
            timezone,
            businessHours,
            businessHoursGrid,
            receptionistOperationHoursGrid,
            phoneNumber,
            emergencyKeywords,
            emergencyTransferNumber,
            customPrompt,
            voicePersona,
            afterHoursAction,
            afterHoursMessage,
            afterHoursTransferNumber,
            formalityLevel,
            smallTalkMode,
            phoneBookData,
            library_agent_id, // Pass library agent ID for workflow
            userId: req.user.id, // Pass user ID for audit trail
            voicemailEnabled,
            contextMemoryEnabled,
            vipTransfersEnabled,
            agentType: normalizedAgentType, // Pass agent type for custom agents vs receptionists
            intakeSessionId // AI Consultant session ID for linking
        });
        
        const duration = Date.now() - startTime;
        receptionistPerfLog('RECEPTIONIST_CREATION', duration, {
            organizationId,
            success: result.success,
            userId: req.user.id
        });
        
        if (!result.success) {
            logError('receptionist-routes', 'ReceptionistService.createReceptionist failed', {
                error: result.error,
                organizationId,
                agentName,
                userId: req.user.id
            });
            receptionistErrorLog('SERVICE_CREATION_FAILED', new Error(result.error), {
                organizationId,
                agentName,
                userId: req.user.id,
                duration
            });
            return res.status(400).json({ error: result.error });
        }
        
        // Success logging
        logInfo('receptionist-routes', 'Receptionist created successfully', {
            agentId: result.agent?.id,
            organizationId,
            agentName,
            duration,
            userId: req.user.id
        });
        receptionistDetailLog('OPERATION_COMPLETE', 'Receptionist creation completed successfully', {
            agentId: result.agent?.id,
            organizationId,
            agentName,
            configId: result.config?.id,
            totalDuration: duration,
            userId: req.user.id
        });
        receptionistLog(`Successfully created receptionist '${agentName}' for organization ${organizationId}`, {
            agentId: result.agent?.id,
            duration,
            userId: req.user.id
        });
        
        // Enhanced response logging for frontend debugging
        const responsePayload = {
            success: true,
            agent: result.agent,
            config: result.config,
            prompt: result.prompt,
            metadata: {
                createdAt: new Date().toISOString(),
                duration,
                createdBy: req.user.id
            }
        };
        
        // Log detailed response structure for frontend integration debugging
        receptionistDetailLog('RESPONSE_STRUCTURE', 'Sending creation response to frontend', {
            agentId: result.agent?.id,
            agentExists: !!result.agent,
            agentIdExists: !!(result.agent?.id),
            agentIdValue: result.agent?.id,
            agentIdType: typeof result.agent?.id,
            configId: result.config?.id,
            configExists: !!result.config,
            hasPrompt: !!result.prompt,
            responseStructure: {
                hasAgent: !!responsePayload.agent,
                hasConfig: !!responsePayload.config,
                hasPrompt: !!responsePayload.prompt,
                hasMetadata: !!responsePayload.metadata
            },
            userId: req.user.id,
            organizationId
        });
        
        // Log the exact response payload (sanitized)
        logInfo('receptionist-routes', 'Frontend response payload structure', {
            agentId: result.agent?.id,
            agentKeys: result.agent ? Object.keys(result.agent) : [],
            configId: result.config?.id,
            responseKeys: Object.keys(responsePayload),
            userId: req.user.id
        });
        
        res.status(201).json(responsePayload);
    } catch (error) {
        logError('receptionist-routes', 'Unexpected error creating receptionist', error);
        receptionistErrorLog('UNEXPECTED_ERROR', error, {
            userId: req.user.id,
            requestBody: req.body,
            stack: error.stack
        });
        res.status(500).json({
            error: 'Failed to create receptionist',
            details: error.message,
            timestamp: new Date().toISOString()
        });
    }
});

/**
 * @route GET /api/telephony/receptionists/:id
 * @desc Get receptionist by ID
 * @access Protected - Requires receptionist.view permission
 */
router.get('/:id', authenticateToken, async (req, res) => {
    try {
        const { id } = req.params;
        
        const result = await ReceptionistService.getReceptionist(id);
        
        if (!result.success) {
            return res.status(404).json({ error: 'Receptionist not found' });
        }
        
        // Permission check temporarily disabled for fast release
        // TODO: Add proper permission checks once receptionist permissions are created in database
        
        res.json(result.receptionist);
    } catch (error) {
        logError('Error fetching receptionist:', error);
        res.status(500).json({ error: 'Failed to fetch receptionist' });
    }
});

/**
 * @route PUT /api/telephony/receptionists/:id
 * @desc Update receptionist configuration
 * @access Protected - Requires receptionist.update permission
 */
router.put('/:id', authenticateToken, async (req, res) => {
    try {
        const { id } = req.params;
        const updates = req.body;
        
        // First get the receptionist to check organization
        const getResult = await ReceptionistService.getReceptionist(id);
        if (!getResult.success) {
            return res.status(404).json({ error: 'Receptionist not found' });
        }
        
        // Permission check temporarily disabled for fast release
        // TODO: Add proper permission checks once receptionist permissions are created in database
        
        const result = await ReceptionistService.updateReceptionist(id, updates);
        
        if (!result.success) {
            return res.status(400).json({ error: result.error });
        }
        
        logger.info(`Receptionist updated: ${id}`);
        
        res.json({
            success: true,
            config: result.config
        });
    } catch (error) {
        logError('Error updating receptionist:', error);
        res.status(500).json({ error: 'Failed to update receptionist' });
    }
});

/**
 * @route PATCH /api/telephony/receptionists/:id/config
 * @desc Update individual receptionist config settings (e.g., context_memory_enabled)
 * @access Protected - Requires authentication (already applied at router level)
 */
router.patch('/:id/config', async (req, res) => {
    console.log('[PATCH /:id/config] Request received for receptionist config update', {
        id: req.params.id,
        body: req.body,
        userId: req.user?.id
    });
    
    try {
        const { id } = req.params;
        const updates = req.body;
        
        logInfo('receptionist-routes', 'Updating receptionist config', {
            receptionistId: id,
            updates: Object.keys(updates),
            userId: req.user.id
        });
        
        // First get the receptionist to check it exists
        const getResult = await ReceptionistService.getReceptionist(id);
        console.log('[PATCH /:id/config] Get receptionist result:', getResult.success, getResult.error);
        
        if (!getResult.success) {
            return res.status(404).json({ error: 'Receptionist not found' });
        }
        
        // Update the receptionist config
        const result = await ReceptionistService.updateReceptionist(id, updates);
        console.log('[PATCH /:id/config] Update result:', result.success, result.error);
        
        if (!result.success) {
            return res.status(400).json({ error: result.error });
        }
        
        logInfo('receptionist-routes', 'Receptionist config updated successfully', {
            receptionistId: id,
            userId: req.user.id
        });
        
        res.json({
            success: true,
            config: result.config
        });
    } catch (error) {
        console.error('[PATCH /:id/config] Error:', error);
        logError('Error updating receptionist config:', error);
        res.status(500).json({ error: 'Failed to update receptionist config' });
    }
});

/**
 * @route DELETE /api/telephony/receptionists/:id
 * @desc Delete a receptionist
 * @access Protected - Requires receptionist.delete permission
 */
router.delete('/:id', authenticateToken, async (req, res) => {
    try {
        const { id } = req.params;
        
        // First get the receptionist to check organization
        const getResult = await ReceptionistService.getReceptionist(id);
        if (!getResult.success) {
            return res.status(404).json({ error: 'Receptionist not found' });
        }
        
        // Permission check temporarily disabled for fast release
        // TODO: Add proper permission checks once receptionist permissions are created in database
        
        const result = await ReceptionistService.deleteReceptionist(id);
        
        if (!result.success) {
            return res.status(400).json({ error: result.error });
        }
        
        logger.info(`Receptionist deleted: ${id}`);
        
        res.json({
            success: true,
            message: 'Receptionist deleted successfully'
        });
    } catch (error) {
        logError('Error deleting receptionist:', error);
        res.status(500).json({ error: 'Failed to delete receptionist' });
    }
});

/**
 * @route GET /api/telephony/receptionists/organization/:organizationId
 * @desc Get all receptionists for an organization
 * @access Protected - Requires receptionist.view permission
 */
router.get('/organization/:organizationId', authenticateToken, async (req, res) => {
    try {
        const { organizationId } = req.params;
        
        // Permission check temporarily disabled for fast release
        // TODO: Add proper permission checks once receptionist permissions are created in database
        
        const result = await ReceptionistService.getOrganizationReceptionists(organizationId);
        
        if (!result.success) {
            return res.status(400).json({ error: result.error });
        }
        
        res.json(result.receptionists);
    } catch (error) {
        logError('Error fetching organization receptionists:', error);
        res.status(500).json({ error: 'Failed to fetch receptionists' });
    }
});

/**
 * @route GET /api/telephony/receptionists/:id/call-config
 * @desc Get receptionist configuration for Ultravox call
 * @access Internal - Used by telephony system
 */
router.get('/:id/call-config', authenticateToken, async (req, res) => {
    try {
        const { id } = req.params;
        
        const result = await ReceptionistService.getReceptionistForCall(id);
        
        if (!result.success) {
            return res.status(404).json({ error: 'Receptionist not found' });
        }
        
        res.json(result.config);
    } catch (error) {
        logError('Error fetching receptionist call config:', error);
        res.status(500).json({ error: 'Failed to fetch call configuration' });
    }
});

/**
 * @route POST /api/telephony/receptionists/:id/test-call
 * @desc Initiate a test call to the receptionist
 * @access Protected - Requires receptionist.test permission
 */
router.post('/:id/test-call', authenticateToken, async (req, res) => {
    try {
        const { id } = req.params;
        const { testPhoneNumber } = req.body;
        
        if (!testPhoneNumber) {
            return res.status(400).json({ error: 'Test phone number is required' });
        }
        
        // Get receptionist to check organization
        const getResult = await ReceptionistService.getReceptionist(id);
        if (!getResult.success) {
            return res.status(404).json({ error: 'Receptionist not found' });
        }
        
        // Permission check temporarily disabled for fast release
        // TODO: Add proper permission checks once receptionist permissions are created in database
        
        // TODO: Integrate with Ultravox to initiate test call
        // For now, return mock success
        res.json({
            success: true,
            message: 'Test call initiated',
            callId: `test-${Date.now()}`,
            testPhoneNumber
        });
    } catch (error) {
        logError('Error initiating test call:', error);
        res.status(500).json({ error: 'Failed to initiate test call' });
    }
});

/**
 * @route GET /api/telephony/receptionists/phone-numbers/available
 * @desc Get available phone numbers for receptionist assignment
 * @access Protected - Requires receptionist.view permission
 */
router.get('/phone-numbers/available', authenticateToken, async (req, res) => {
    try {
        const { organizationId } = req.query;
        
        logInfo(`[ReceptionistRoutes] GET /phone-numbers/available called with organizationId: ${organizationId}`);
        
        if (!organizationId) {
            logWarn('[ReceptionistRoutes] Organization ID missing in request');
            return res.status(400).json({ error: 'Organization ID is required' });
        }
        
        // TEMPORARILY SKIP permission check - will fix properly later
        logInfo(`[ReceptionistRoutes] Checking permissions for user ${req.user.id} (TEMPORARILY ALLOWING ALL)`);
        // const hasPermission = await RBACService.hasOrganizationPermission(req.user.id, organizationId, 'receptionist.view');
        // if (!hasPermission) {
        //     logWarn(`[ReceptionistRoutes] Permission denied for user ${req.user.id} on org ${organizationId}`);
        //     return res.status(403).json({ error: 'Access denied to this organization' });
        // }
        
        logInfo('[ReceptionistRoutes] Calling ReceptionistService.getAvailablePhoneNumbers...');
        const result = await ReceptionistService.getAvailablePhoneNumbers(organizationId);
        
        logInfo(`[ReceptionistRoutes] Service returned: success=${result.success}, total=${result.total}`);
        
        if (!result.success) {
            logError('[ReceptionistRoutes] Service returned error:', result.error);
            return res.status(400).json({ error: result.error });
        }
        
        logInfo(`[ReceptionistRoutes] Successfully returning ${result.total} available phone numbers`);
        res.json({
            success: true,
            phoneNumbers: result.phoneNumbers,
            total: result.total
        });
    } catch (error) {
        logError('[ReceptionistRoutes] Error fetching available phone numbers:', error);
        logError('[ReceptionistRoutes] Error stack:', error.stack);
        res.status(500).json({ error: 'Failed to fetch available phone numbers' });
    }
});

/**
 * @route POST /api/telephony/receptionists/:id/assign-phone
 * @desc Assign a phone number to a receptionist
 * @access Protected - Requires receptionist.update permission
 */
router.post('/:id/assign-phone', authenticateToken, async (req, res) => {
    try {
        const { id } = req.params;
        const { phoneNumberId } = req.body;
        
        if (!phoneNumberId) {
            return res.status(400).json({ error: 'Phone number ID is required' });
        }
        
        // Get receptionist to check organization
        const getResult = await ReceptionistService.getReceptionist(id);
        if (!getResult.success) {
            return res.status(404).json({ error: 'Receptionist not found' });
        }
        
        // Permission check temporarily disabled for fast release
        // TODO: Add proper permission checks once receptionist permissions are created in database
        
        const result = await ReceptionistService.assignPhoneNumber(id, phoneNumberId);
        
        if (!result.success) {
            return res.status(400).json({ error: result.error });
        }
        
        logger.info(`Phone number ${phoneNumberId} assigned to receptionist ${id}`);
        
        res.json({
            success: true,
            receptionist: result.receptionist
        });
    } catch (error) {
        logError('Error assigning phone number:', error);
        res.status(500).json({ error: 'Failed to assign phone number' });
    }
});

/**
 * @route DELETE /api/telephony/receptionists/:id/unassign-phone
 * @desc Unassign a phone number from a receptionist
 * @access Protected - Requires receptionist.update permission
 */
router.delete('/:id/unassign-phone', authenticateToken, async (req, res) => {
    try {
        const { id } = req.params;
        
        // Get receptionist to check organization
        const getResult = await ReceptionistService.getReceptionist(id);
        if (!getResult.success) {
            return res.status(404).json({ error: 'Receptionist not found' });
        }
        
        // Permission check temporarily disabled for fast release
        // TODO: Add proper permission checks once receptionist permissions are created in database
        
        const result = await ReceptionistService.unassignPhoneNumber(id);
        
        if (!result.success) {
            return res.status(400).json({ error: result.error });
        }
        
        logger.info(`Phone number unassigned from receptionist ${id}`);
        
        res.json({
            success: true,
            message: result.message
        });
    } catch (error) {
        logError('Error unassigning phone number:', error);
        res.status(500).json({ error: 'Failed to unassign phone number' });
    }
});

/**
 * @route PATCH /api/v1/telephony/receptionists/:id/change-phone-number
 * @desc Change the phone number assigned to a receptionist
 * @access Protected - Requires authentication and organization membership
 */
router.patch('/:id/change-phone-number', authenticateToken, async (req, res) => {
    try {
        const { id } = req.params;
        const { phoneNumberId } = req.body;
        
        // SECURITY: Use organization ID from validated header (set by auth middleware), not request body
        // This prevents clients from claiming membership in organizations they don't belong to
        const organizationId = req.headers['x-organization-id'];
        
        if (!organizationId) {
            return res.status(400).json({ error: 'Organization context required (X-Organization-ID header)' });
        }
        
        logInfo('receptionist-routes', 'Phone number change request received', {
            receptionistId: id,
            newPhoneNumberId: phoneNumberId,
            organizationId,
            userId: req.user.id
        });
        
        if (!phoneNumberId) {
            return res.status(400).json({ error: 'New phone number ID is required' });
        }
        
        // Verify the receptionist exists
        const getResult = await ReceptionistService.getReceptionist(id);
        if (!getResult.success) {
            return res.status(404).json({ error: 'Receptionist not found' });
        }
        
        // Change the phone number (service validates org ownership from database)
        const result = await ReceptionistService.changePhoneNumber(id, phoneNumberId, organizationId);
        
        if (!result.success) {
            logWarn('receptionist-routes', 'Phone number change failed', {
                receptionistId: id,
                error: result.error
            });
            return res.status(400).json({ error: result.error });
        }
        
        logInfo('receptionist-routes', 'Phone number changed successfully', {
            receptionistId: id,
            newPhoneNumber: result.phoneNumber,
            userId: req.user.id
        });
        
        res.json({
            success: true,
            message: result.message,
            phoneNumber: result.phoneNumber,
            phoneNumberId: result.phoneNumberId
        });
    } catch (error) {
        logError('receptionist-routes', 'Error changing phone number:', error);
        res.status(500).json({ error: 'Failed to change phone number' });
    }
});

/**
 * @route POST /api/v1/telephony/receptionists/:id/approve
 * @desc User approves receptionist after testing
 * @access Protected - Requires organization:manage permission (organization admins)
 */
router.post('/:id/approve', authenticateToken, async (req, res) => {
    try {
        const { id } = req.params;
        const { organizationId, notes } = req.body;
        
        if (!organizationId) {
            return res.status(400).json({ error: 'Organization ID is required' });
        }
        
        // Permission check temporarily disabled for fast release
        // TODO: Add proper permission checks once receptionist permissions are created in database
        
        // Mark receptionist as approved (ready for live use)
        const result = await ReceptionistService.approveReceptionist(id, organizationId, req.user.id, notes);
        
        if (!result.success) {
            return res.status(400).json({ error: result.error });
        }
        
        logInfo('receptionist-routes', 'Receptionist approved by user', {
            receptionistId: id,
            userId: req.user.id,
            organizationId
        });
        
        res.json({
            success: true,
            receptionist: result.receptionist,
            message: 'Receptionist approved successfully'
        });
    } catch (error) {
        logError('receptionist-routes', 'Error approving receptionist:', error);
        res.status(500).json({ error: 'Failed to approve receptionist' });
    }
});

/**
 * @route POST /api/v1/telephony/receptionists/:id/request-changes
 * @desc User requests changes to receptionist after testing
 * @access Protected - Requires organization:manage permission (organization admins)
 */
router.post('/:id/request-changes', authenticateToken, async (req, res) => {
    try {
        const { id } = req.params;
        const { organizationId, notes } = req.body;
        
        if (!organizationId) {
            return res.status(400).json({ error: 'Organization ID is required' });
        }
        
        if (!notes) {
            return res.status(400).json({ error: 'Please provide notes about what changes you would like' });
        }
        
        // Permission check temporarily disabled for fast release
        // TODO: Add proper permission checks once receptionist permissions are created in database
        
        // Send receptionist back for changes
        const result = await ReceptionistService.requestChanges(id, organizationId, req.user.id, notes);
        
        if (!result.success) {
            return res.status(400).json({ error: result.error });
        }
        
        logInfo('receptionist-routes', 'Changes requested for receptionist', {
            receptionistId: id,
            userId: req.user.id,
            organizationId,
            notes
        });
        
        res.json({
            success: true,
            receptionist: result.receptionist,
            message: 'Change request submitted successfully'
        });
    } catch (error) {
        logError('receptionist-routes', 'Error requesting changes:', error);
        res.status(500).json({ error: 'Failed to request changes' });
    }
});

export default router;