import express from 'express';
import { authenticateToken } from '../../../shared/middleware/auth.js';
import { validateOrganizationAccess } from '../../../shared/middleware/organization.js';
import { body, param, query, validationResult } from 'express-validator';
import CallRecordingService from '../services/CallRecordingService.js';
import UniversalCallValidationService from '../../billing/services/UniversalCallValidationService.js';
import { getUltravoxCallDetails } from '../services/ultravox.js';
import { logInfo, logError, logWarn } from '../../../shared/logger.js';
import { billingLog } from '../../../shared/logging-config.js';

const router = express.Router();
const callRecordingService = new CallRecordingService();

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
 * @route POST /api/telephony/recordings/process
 * @desc Process call recording for a completed call
 * @access Private (Service-to-service)
 */
router.post('/process',
  authenticateToken,
  [
    body('ultravoxCallId').notEmpty().withMessage('Ultravox call ID is required'),
    body('organizationId').isUUID().withMessage('Valid organization ID is required')
  ],
  handleValidationErrors,
  async (req, res) => {
    try {
      const { ultravoxCallId, organizationId } = req.body;
      
      logInfo('CallRecordingRoutes', `Processing recording for call ${ultravoxCallId}`);
      
      const result = await callRecordingService.processCallRecording(ultravoxCallId, organizationId);
      
      res.json({
        success: true,
        data: result
      });
    } catch (error) {
      logError('CallRecordingRoutes', 'Error processing recording:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to process call recording'
      });
    }
  }
);

/**
 * @route GET /api/telephony/recordings/:callId
 * @desc Get recording URL for a specific call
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
      
      // First, lookup the ultravox_call_id from the database call ID
      const { supabaseClient } = callRecordingService;
      const { data: callData, error: lookupError } = await supabaseClient
        .from('calls')
        .select('ultravox_call_id')
        .eq('id', callId)
        .eq('organization_id', organizationId)
        .single();
      
      if (lookupError || !callData) {
        logError('CallRecordingRoutes', `Call not found: ${callId}`, lookupError);
        return res.status(404).json({
          success: false,
          error: 'Call not found'
        });
      }
      
      if (!callData.ultravox_call_id) {
        logWarn('CallRecordingRoutes', `No ultravox_call_id for call ${callId}`);
        return res.status(404).json({
          success: false,
          error: 'Recording not available for this call'
        });
      }
      
      // Now get the recording using the ultravox_call_id
      const recording = await callRecordingService.getCallRecording(callData.ultravox_call_id, organizationId);
      
      if (!recording) {
        return res.status(404).json({
          success: false,
          error: 'Recording not found or not accessible'
        });
      }
      
      res.json({
        success: true,
        data: recording
      });
    } catch (error) {
      logError('CallRecordingRoutes', 'Error getting recording:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to get call recording'
      });
    }
  }
);

/**
 * @route GET /api/telephony/recordings
 * @desc Get all recordings for an organization
 * @access Private (Organization members only)
 */
router.get('/',
  authenticateToken,
  validateOrganizationAccess(),
  [
    query('page').optional().isInt({ min: 1 }).withMessage('Page must be a positive integer'),
    query('pageSize').optional().isInt({ min: 1, max: 100 }).withMessage('Page size must be between 1 and 100'),
    query('startDate').optional().isISO8601().withMessage('Start date must be valid ISO date'),
    query('endDate').optional().isISO8601().withMessage('End date must be valid ISO date')
  ],
  handleValidationErrors,
  async (req, res) => {
    try {
      const organizationId = req.user.organization_id;
      const { page = 1, pageSize = 50, startDate, endDate } = req.query;
      
      const recordings = await callRecordingService.getOrganizationRecordings(organizationId, {
        page: parseInt(page),
        pageSize: parseInt(pageSize),
        startDate,
        endDate
      });
      
      res.json({
        success: true,
        data: recordings
      });
    } catch (error) {
      logError('CallRecordingRoutes', 'Error getting organization recordings:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to get recordings'
      });
    }
  }
);

/**
 * @route PUT /api/telephony/recordings/receptionist/:receptionistId/settings
 * @desc Enable/disable call recording for a receptionist
 * @access Private (Organization admins only)
 */
router.put('/receptionist/:receptionistId/settings',
  authenticateToken,
  validateOrganizationAccess(),
  [
    param('receptionistId').isUUID().withMessage('Valid receptionist ID is required'),
    body('enabled').isBoolean().withMessage('Enabled must be a boolean')
  ],
  handleValidationErrors,
  async (req, res) => {
    try {
      const { receptionistId } = req.params;
      const { enabled } = req.body;
      const organizationId = req.user.organization_id;
      
      // TODO: Add permission check - only organization admins should be able to modify this
      
      await callRecordingService.setCallRecordingEnabled(receptionistId, enabled, organizationId);
      
      res.json({
        success: true,
        message: `Call recording ${enabled ? 'enabled' : 'disabled'} for receptionist`
      });
    } catch (error) {
      logError('CallRecordingRoutes', 'Error updating recording settings:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to update recording settings'
      });
    }
  }
);

/**
 * @route GET /api/telephony/recordings/receptionist/:receptionistId/settings
 * @desc Get call recording settings for a receptionist
 * @access Private (Organization members only)
 */
router.get('/receptionist/:receptionistId/settings',
  authenticateToken,
  validateOrganizationAccess(),
  [
    param('receptionistId').isUUID().withMessage('Valid receptionist ID is required')
  ],
  handleValidationErrors,
  async (req, res) => {
    try {
      const { receptionistId } = req.params;
      
      const enabled = await callRecordingService.isCallRecordingEnabled(receptionistId);
      
      res.json({
        success: true,
        data: {
          callRecordingEnabled: enabled
        }
      });
    } catch (error) {
      logError('CallRecordingRoutes', 'Error getting recording settings:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to get recording settings'
      });
    }
  }
);

/**
 * @route POST /api/telephony/recordings/webhook/ultravox
 * @desc Webhook endpoint for Ultravox call completion
 * @access Private (Ultravox webhook only - should be secured with webhook secret)
 */
router.post('/webhook/ultravox',
  [
    body('callId').notEmpty().withMessage('Call ID is required'),
    body('status').notEmpty().withMessage('Status is required')
  ],
  handleValidationErrors,
  async (req, res) => {
    try {
      const webhookData = req.body;
      const { callId, status } = webhookData;
      
      billingLog('🎯 Ultravox webhook received', {
        callId,
        status,
        hasOrganizationId: !!webhookData.organizationId,
        timestamp: new Date().toISOString()
      });

      // Respond immediately to webhook (don't block Ultravox)
      res.json({
        success: true,
        message: 'Webhook received',
        callId,
        status,
        timestamp: new Date().toISOString()
      });
      
      // Process call completion asynchronously for completed calls only
      if (status === 'ended' || status === 'completed') {
        setImmediate(async () => {
          await processCompletedUltravoxCall(callId, webhookData);
        });
      }

    } catch (error) {
      logError('CallRecordingRoutes', 'Error processing webhook:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to process webhook'
      });
    }
  }
);

/**
 * Process completed Ultravox call with validation and billing
 * @param {string} callId - Ultravox call ID
 * @param {Object} webhookData - Webhook payload data
 * @returns {Promise<void>}
 */
async function processCompletedUltravoxCall(callId, webhookData) {
  try {
    billingLog('🔄 Processing completed Ultravox call', { callId });

    // 1. Get detailed call information from Ultravox
    const callDetails = await getUltravoxCallDetails(callId);
    
    if (!callDetails) {
      logWarn('CallRecordingRoutes', `No call details found for ${callId}`);
      return;
    }

    // 2. Extract organization and service information from metadata
    const organizationId = webhookData.organizationId ||
                          callDetails.metadata?.organization_id ||
                          callDetails.metadata?.db_organization_id;
    
    if (!organizationId) {
      logWarn('CallRecordingRoutes', `No organization ID found for call ${callId}`);
      return;
    }

    // 3. Determine service type from call metadata
    const serviceType = determineServiceType(callDetails);
    
    // 4. Prepare call data for validation
    const callData = {
      call_id: null, // Will be set after database call record is found/created
      ultravox_call_id: callId,
      organization_id: organizationId,
      call_start_time: callDetails.created || new Date().toISOString(),
      call_end_time: callDetails.ended || new Date().toISOString(),
      call_duration: calculateCallDuration(callDetails),
      transcript: callDetails.transcript || '',
      caller_phone_number: extractCallerNumber(callDetails),
      called_phone_number: extractCalledNumber(callDetails),
      ai_agent_id: callDetails.metadata?.agentId,
      call_type: callDetails.metadata?.callType || 'unknown',
      answered_by: callDetails.answered_by,
      metadata: {
        ...callDetails.metadata,
        ultravox_status: callDetails.status,
        webhook_received_at: new Date().toISOString()
      }
    };

    // 5. Process call validation and billing
    const validationResult = await UniversalCallValidationService.validateAndProcessCall(
      callData,
      serviceType
    );

    billingLog('✅ Call validation completed', {
      callId,
      organizationId,
      serviceType,
      isLegitimate: validationResult.validationResult?.isLegitimate,
      billingStatus: validationResult.billingResult?.status
    });

    // 6. Process call recording (existing functionality)
    try {
      await callRecordingService.processCallRecording(callId, organizationId);
      billingLog('📹 Call recording processed', { callId });
    } catch (recordingError) {
      logError('CallRecordingRoutes', `Failed to process recording for call ${callId}:`, recordingError);
      // Don't fail the entire process if recording fails
    }

    logInfo('CallRecordingRoutes', `Successfully processed completed call ${callId}`, {
      organizationId,
      serviceType,
      validationSuccess: validationResult.success,
      billingStatus: validationResult.billingResult?.status
    });

  } catch (error) {
    logError('CallRecordingRoutes', `Failed to process completed call ${callId}:`, error);
    billingLog('❌ Failed to process completed call', {
      callId,
      error: error.message
    });
  }
}

/**
 * Determine service type from call details and metadata
 * @param {Object} callDetails - Ultravox call details
 * @returns {string} Service type
 */
function determineServiceType(callDetails) {
  const metadata = callDetails.metadata || {};
  
  // Check explicit service type in metadata
  if (metadata.service_type) {
    return metadata.service_type;
  }

  // Determine from call type
  const callType = metadata.callType || callDetails.type;
  
  switch (callType) {
    case 'inbound':
      // Check if it's a receptionist call or custom agent
      if (metadata.receptionist_features === 'true' ||
          metadata.agent_role === 'receptionist') {
        return 'receptionist';
      }
      return 'inbound'; // Custom agents
    
    case 'outbound':
    case 'autodialer':
    case 'manual':
    case 'scheduled':
      return 'outbound';
    
    default:
      // Default to receptionist for unknown inbound calls
      return 'receptionist';
  }
}

/**
 * Calculate call duration from Ultravox call details
 * @param {Object} callDetails - Call details
 * @returns {number} Duration in seconds
 */
function calculateCallDuration(callDetails) {
  if (callDetails.duration_seconds) {
    return callDetails.duration_seconds;
  }

  if (callDetails.created && callDetails.ended) {
    const start = new Date(callDetails.created);
    const end = new Date(callDetails.ended);
    return Math.round((end - start) / 1000);
  }

  return 0;
}

/**
 * Extract caller phone number from call details
 * @param {Object} callDetails - Call details
 * @returns {string} Caller phone number
 */
function extractCallerNumber(callDetails) {
  return callDetails.metadata?.phoneNumber ||
         callDetails.from ||
         callDetails.caller_number ||
         'unknown';
}

/**
 * Extract called phone number from call details
 * @param {Object} callDetails - Call details
 * @returns {string} Called phone number
 */
function extractCalledNumber(callDetails) {
  return callDetails.to ||
         callDetails.called_number ||
         callDetails.metadata?.called_number ||
         'unknown';
}

export default router;