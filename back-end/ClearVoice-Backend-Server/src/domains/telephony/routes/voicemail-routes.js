import express from 'express';
import VoicemailService from '../services/VoicemailService.js';
import { authenticateToken } from '../../../shared/middleware/auth.js';
import {
  requireOrganization,
  requireApprovedOrganization,
  allowPendingOrganization,
  organizationApprovalContext,
  validateOrganizationAccess
} from '../../../shared/middleware/organization.js';
import { validateRequest } from '../../../shared/middleware/validation.js';
import { body, param, query } from 'express-validator';
import { logInfo, logError, logWarn } from '../../../shared/logger.js';
import crypto from 'crypto';

// Create logger object for compatibility
const logger = {
  info: (message, data) => logInfo('VoicemailRoutes', message, data),
  error: (message, data) => logError('VoicemailRoutes', message, data),
  warn: (message, data) => logWarn('VoicemailRoutes', message, data)
};

const router = express.Router();
const voicemailService = new VoicemailService();

// Middleware to validate Twilio webhook signature
const validateTwilioWebhook = (req, res, next) => {
  try {
    const twilioSignature = req.headers['x-twilio-signature'];
    const webhookUrl = `${req.protocol}://${req.get('host')}${req.originalUrl}`;
    
    // Get Twilio auth token from environment
    const authToken = process.env.TWILIO_AUTH_TOKEN;
    
    if (!authToken) {
      logger.error('Twilio auth token not configured');
      return res.status(500).json({ error: 'Webhook configuration error' });
    }

    // Create expected signature
    const expectedSignature = crypto
      .createHmac('sha1', authToken)
      .update(Buffer.from(webhookUrl + new URLSearchParams(req.body).toString(), 'utf-8'))
      .digest('base64');

    if (twilioSignature !== expectedSignature) {
      logger.warn('Invalid Twilio webhook signature');
      return res.status(403).json({ error: 'Invalid webhook signature' });
    }

    next();
  } catch (error) {
    logger.error('Error validating Twilio webhook:', error);
    res.status(500).json({ error: 'Webhook validation error' });
  }
};

/**
 * GET /api/v1/voicemails/settings
 * Get organization voicemail settings
 */
router.get('/settings',
  authenticateToken,
  requireApprovedOrganization,
  async (req, res) => {
    try {
      const organizationId = req.organization.id;
      const settings = await voicemailService.getVoicemailSettings(organizationId);

      res.json({
        success: true,
        data: settings
      });
    } catch (error) {
      logger.error('Error fetching voicemail settings:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to fetch voicemail settings'
      });
    }
  }
);

/**
 * PATCH /api/v1/voicemails/settings
 * Update voicemail settings
 */
router.patch('/settings',
  authenticateToken,
  requireApprovedOrganization,
  [
    body('enabled').optional().isBoolean(),
    body('max_recording_duration').optional().isInt({ min: 30, max: 600 }),
    body('greeting_message').optional().isLength({ min: 10, max: 500 })
  ],
  validateRequest,
  async (req, res) => {
    try {
      const organizationId = req.organization.id;
      const settings = req.body;

      const updatedSettings = await voicemailService.updateVoicemailSettings(organizationId, settings);

      res.json({
        success: true,
        data: updatedSettings,
        message: 'Voicemail settings updated successfully'
      });
    } catch (error) {
      logger.error('Error updating voicemail settings:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to update voicemail settings'
      });
    }
  }
);

/**
 * GET /api/v1/voicemails/summary
 * Get voicemail summary for dashboard
 */
router.get('/summary',
  authenticateToken,
  requireApprovedOrganization,
  async (req, res) => {
    try {
      const organizationId = req.organization.id;
      const summary = await voicemailService.getVoicemailSummary(organizationId);

      res.json({
        success: true,
        data: summary
      });
    } catch (error) {
      logger.error('Error fetching voicemail summary:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to fetch voicemail summary'
      });
    }
  }
);

/**
 * POST /api/v1/voicemail/transfer
 * Handle voicemail transfer from Ultravox tool
 * This endpoint is called by the transferToVoicemail tool in Ultravox
 */
router.post('/transfer',
  async (req, res) => {
    try {
      const { callId, reason, caller_context } = req.body;
      
      logger.info('Voicemail transfer request:', {
        callId,
        reason,
        caller_context,
        body: req.body
      });

      if (!callId) {
        return res.status(400).json({
          success: false,
          error: 'callId is required'
        });
      }

      // Extract organization ID from call metadata or derive it
      let organizationId = null;
      
      // First try to get from Ultravox call metadata
      try {
        const { getUltravoxCallDetails } = await import('../services/ultravox.js');
        const callDetails = await getUltravoxCallDetails(callId);
        organizationId = callDetails?.metadata?.organization_id || callDetails?.metadata?.db_organization_id;
        logger.info('Extracted organization ID from Ultravox call:', {
          callId,
          organizationId,
          metadata: callDetails?.metadata
        });
      } catch (ultravoxError) {
        logger.warn('Could not get Ultravox call details:', ultravoxError);
      }

      if (!organizationId) {
        return res.status(400).json({
          success: false,
          error: 'Could not determine organization for voicemail transfer'
        });
      }

      // Perform the actual voicemail transfer
      const result = await voicemailService.handleVoicemailTransfer(
        callId,
        organizationId,
        reason,
        caller_context
      );

      res.json({
        success: true,
        data: result,
        message: 'Call transferred to voicemail successfully'
      });

    } catch (error) {
      logger.error('Error transferring to voicemail:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to transfer call to voicemail',
        details: error.message
      });
    }
  }
);

/**
 * POST /api/v1/voicemail/webhook/recording
 * Twilio recording completion webhook
 */
router.post('/webhook/recording',
  validateTwilioWebhook,
  async (req, res) => {
    try {
      const recordingData = req.body;
      
      const voicemail = await voicemailService.handleRecordingCompletion(recordingData);

      logger.info('Recording webhook processed successfully:', {
        voicemailId: voicemail.id,
        recordingSid: recordingData.RecordingSid
      });

      res.status(200).send('OK');
    } catch (error) {
      logger.error('Error processing recording webhook:', error);
      res.status(500).send('Error processing webhook');
    }
  }
);

/**
 * GET /api/v1/voicemails
 * List voicemails with filtering and pagination
 */
router.get('/',
  authenticateToken,
  requireApprovedOrganization,
  [
    query('status').optional().isIn(['new', 'listened', 'archived']),
    query('priority').optional().isIn(['low', 'normal', 'high', 'urgent']),
    query('startDate').optional().isISO8601(),
    query('endDate').optional().isISO8601(),
    query('callerNumber').optional().isMobilePhone(),
    query('searchTerm').optional().isLength({ min: 1, max: 100 }),
    query('agentId').optional().isUUID(),
    query('page').optional().isInt({ min: 1 }),
    query('limit').optional().isInt({ min: 1, max: 100 }),
    query('sortBy').optional().isIn(['created_at', 'updated_at', 'priority', 'caller_name']),
    query('sortOrder').optional().isIn(['asc', 'desc'])
  ],
  validateRequest,
  async (req, res) => {
    try {
      const organizationId = req.organization.id;
      const filters = {
        status: req.query.status,
        startDate: req.query.startDate,
        endDate: req.query.endDate,
        callerNumber: req.query.callerNumber,
        priority: req.query.priority,
        searchTerm: req.query.searchTerm,
        agentId: req.query.agentId
      };

      const pagination = {
        page: parseInt(req.query.page) || 1,
        limit: parseInt(req.query.limit) || 20,
        sortBy: req.query.sortBy || 'created_at',
        sortOrder: req.query.sortOrder || 'desc'
      };

      const result = await voicemailService.getVoicemails(organizationId, filters, pagination);

      res.json({
        success: true,
        data: result.voicemails,
        pagination: result.pagination
      });
    } catch (error) {
      logger.error('Error fetching voicemails:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to fetch voicemails'
      });
    }
  }
);

/**
 * GET /api/v1/voicemails/:id
 * Get specific voicemail details
 */
router.get('/:id',
  authenticateToken,
  requireApprovedOrganization,
  [
    param('id').isUUID().withMessage('Invalid voicemail ID')
  ],
  validateRequest,
  async (req, res) => {
    try {
      const voicemailId = req.params.id;
      const organizationId = req.organization.id;

      const voicemail = await voicemailService.getVoicemailById(voicemailId, organizationId);

      if (!voicemail) {
        return res.status(404).json({
          success: false,
          error: 'Voicemail not found'
        });
      }

      res.json({
        success: true,
        data: voicemail
      });
    } catch (error) {
      logger.error('Error fetching voicemail:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to fetch voicemail'
      });
    }
  }
);

/**
 * PATCH /api/v1/voicemails/:id/listened
 * Mark voicemail as listened
 */
router.patch('/:id/listened',
  authenticateToken,
  requireApprovedOrganization,
  [
    param('id').isUUID().withMessage('Invalid voicemail ID')
  ],
  validateRequest,
  async (req, res) => {
    try {
      const voicemailId = req.params.id;
      const organizationId = req.organization.id;
      const userId = req.user?.id;

      const voicemail = await voicemailService.markAsListened(voicemailId, organizationId, userId);

      if (!voicemail) {
        return res.status(404).json({
          success: false,
          error: 'Voicemail not found'
        });
      }

      res.json({
        success: true,
        data: voicemail,
        message: 'Voicemail marked as listened'
      });
    } catch (error) {
      logger.error('Error marking voicemail as listened:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to mark voicemail as listened'
      });
    }
  }
);

/**
 * DELETE /api/v1/voicemails/:id
 * Delete/archive voicemail
 */
router.delete('/:id',
  authenticateToken,
  requireApprovedOrganization,
  [
    param('id').isUUID().withMessage('Invalid voicemail ID')
  ],
  validateRequest,
  async (req, res) => {
    try {
      const voicemailId = req.params.id;
      const organizationId = req.organization.id;
      const userId = req.user?.id;

      const voicemail = await voicemailService.deleteVoicemail(voicemailId, organizationId, userId);

      if (!voicemail) {
        return res.status(404).json({
          success: false,
          error: 'Voicemail not found'
        });
      }

      res.json({
        success: true,
        message: 'Voicemail archived successfully'
      });
    } catch (error) {
      logger.error('Error archiving voicemail:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to archive voicemail'
      });
    }
  }
);

/**
 * POST /api/v1/voicemails/:id/transcribe
 * Trigger manual transcription
 */
router.post('/:id/transcribe',
  authenticateToken,
  requireApprovedOrganization,
  [
    param('id').isUUID().withMessage('Invalid voicemail ID')
  ],
  validateRequest,
  async (req, res) => {
    try {
      const voicemailId = req.params.id;
      const organizationId = req.organization.id;

      const voicemail = await voicemailService.triggerTranscription(voicemailId, organizationId);

      if (!voicemail) {
        return res.status(404).json({
          success: false,
          error: 'Voicemail not found'
        });
      }

      res.json({
        success: true,
        data: voicemail,
        message: 'Transcription triggered successfully'
      });
    } catch (error) {
      logger.error('Error triggering transcription:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to trigger transcription'
      });
    }
  }
);

/**
 * GET /api/v1/voicemails/:id/audio
 * Stream voicemail audio for playback
 */
router.get('/:id/audio',
  authenticateToken,
  requireApprovedOrganization,
  [
    param('id').isUUID().withMessage('Invalid voicemail ID')
  ],
  validateRequest,
  async (req, res) => {
    try {
      const voicemailId = req.params.id;
      const organizationId = req.organization.id;

      const voicemail = await voicemailService.getVoicemailById(voicemailId, organizationId);

      if (!voicemail) {
        return res.status(404).json({
          success: false,
          error: 'Voicemail not found'
        });
      }

      if (!voicemail.recording_url) {
        return res.status(404).json({
          success: false,
          error: 'Recording not available'
        });
      }

      // For security, redirect to the recording URL or proxy the request
      // This prevents direct exposure of Twilio URLs
      res.redirect(voicemail.recording_url);
    } catch (error) {
      logger.error('Error streaming voicemail audio:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to stream audio'
      });
    }
  }
);

export default router;