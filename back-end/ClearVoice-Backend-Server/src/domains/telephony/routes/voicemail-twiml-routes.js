import express from 'express';
import twilio from 'twilio';
import VoicemailService from '../services/VoicemailService.js';
import { logInfo, logError, logWarn } from '../../../shared/logger.js';

// Create logger object for compatibility
const logger = {
  info: (message, data) => logInfo('VoicemailTwiML', message, data),
  error: (message, data) => logError('VoicemailTwiML', message, data),
  warn: (message, data) => logWarn('VoicemailTwiML', message, data)
};

const router = express.Router();
const { VoiceResponse } = twilio.twiml;
const voicemailService = new VoicemailService();

// Middleware to validate Twilio webhook signature for organization-scoped webhooks
const validateTwilioWebhookSignature = async (req, res, next) => {
  try {
    const twilioSignature = req.headers['x-twilio-signature'];
    
    if (!twilioSignature) {
      logger.warn('Missing Twilio webhook signature in TwiML request');
      return res.status(403).json({ error: 'Missing webhook signature' });
    }

    // For voicemail greeting endpoint, we get organization from voicemail number
    let organizationId = null;
    
    if (req.params.voicemailNumber) {
      // For greeting endpoint - get org from voicemail number
      organizationId = await voicemailService.getOrganizationByVoicemailNumber(req.params.voicemailNumber);
    } else if (req.body.CallSid) {
      // For webhook endpoints - get org from existing voicemail record
      try {
        const voicemail = await voicemailService.getVoicemailByCallSid(req.body.CallSid);
        organizationId = voicemail?.organization_id;
      } catch (error) {
        logger.warn('Could not find voicemail record for webhook validation:', error);
      }
    }

    if (!organizationId) {
      logger.error('Could not determine organization for webhook validation');
      return res.status(403).json({ error: 'Unable to validate webhook - organization not found' });
    }

    // Reconstruct the webhook URL
    const webhookUrl = `${req.protocol}://${req.get('host')}${req.originalUrl}`;
    
    // Validate using organization-specific auth token
    const isValid = await voicemailService.validateTwilioWebhookForOrg(
      organizationId,
      twilioSignature,
      webhookUrl,
      req.body
    );

    if (!isValid) {
      logger.warn('Invalid Twilio webhook signature for organization', {
        organizationId,
        url: webhookUrl
      });
      return res.status(403).json({ error: 'Invalid webhook signature' });
    }

    // Store organization ID for use in route handlers
    req.organizationId = organizationId;
    next();
  } catch (error) {
    logger.error('Error validating Twilio webhook signature:', error);
    res.status(500).json({ error: 'Webhook validation error' });
  }
};

/**
 * POST /api/v1/twiml/voicemail/greeting/:voicemailNumber
 * TwiML endpoint for voicemail greeting and recording initialization
 * Called when someone calls a dedicated voicemail number
 */
router.post('/greeting/:voicemailNumber', validateTwilioWebhookSignature, async (req, res) => {
  try {
    const { voicemailNumber } = req.params;
    const organizationId = req.organizationId; // Set by middleware
    const { 
      From: callerNumber, 
      To: calledNumber, 
      CallSid,
      CallerName,
      CallerCity,
      CallerState,
      CallerCountry 
    } = req.body;

    logger.info('TwiML voicemail greeting request:', {
      voicemailNumber,
      organizationId,
      callerNumber,
      calledNumber,
      callSid: CallSid,
      callerName: CallerName
    });

    // Get voicemail settings for organization
    const voicemailSettings = await voicemailService.getVoicemailSettings(organizationId);
    
    if (!voicemailSettings || !voicemailSettings.voicemail_enabled) {
      logger.warn('Voicemail not enabled for organization:', organizationId);
      
      const twiml = new VoiceResponse();
      twiml.say({
        voice: 'alice'
      }, 'Voicemail is not available at this time. Please try again later.');
      twiml.hangup();
      
      return res.type('text/xml').send(twiml.toString());
    }

    // Create initial voicemail record
    const voicemailData = {
      organization_id: organizationId,
      caller_phone_number: callerNumber,
      caller_name: CallerName || null,
      caller_id: callerNumber,
      voicemail_number: calledNumber,
      twilio_call_sid: CallSid,
      status: 'recording', // Initial status
      transcription_status: 'pending',
      metadata: {
        caller_city: CallerCity,
        caller_state: CallerState,
        caller_country: CallerCountry,
        greeting_played_at: new Date().toISOString()
      }
    };

    await voicemailService.createVoicemail(voicemailData);

    // Generate TwiML for voicemail greeting and recording
    const twiml = new VoiceResponse();
    
    // Play custom or default greeting
    const greeting = voicemailSettings.voicemail_greeting || 
      'Please leave your message after the tone, and we will get back to you as soon as possible.';
    
    twiml.say({
      voice: 'alice'
    }, greeting);

    // Start recording
    const maxDuration = voicemailSettings.voicemail_max_duration || 180; // 3 minutes default
    const baseUrl = process.env.BASE_URL || 'https://clearaivoice.com';

    twiml.record({
      action: `${baseUrl}/api/v1/twiml/voicemail/recording-complete`,
      method: 'POST',
      maxLength: maxDuration,
      transcribe: false, // We use Deepgram for transcription
      recordingStatusCallback: `${baseUrl}/api/v1/twiml/voicemail/recording-status`,
      recordingStatusCallbackMethod: 'POST',
      playBeep: true,
      finishOnKey: '#',
      timeout: 5,
      trim: 'trim-silence'
    });

    // Thank you message after recording
    twiml.say({
      voice: 'alice'
    }, 'Thank you for your message. We will get back to you soon. Goodbye.');

    twiml.hangup();

    logger.info('Generated voicemail TwiML for call:', {
      callSid: CallSid,
      organizationId,
      maxDuration,
      greetingLength: greeting.length
    });

    res.type('text/xml').send(twiml.toString());

  } catch (error) {
    logger.error('Error generating voicemail greeting TwiML:', error);
    
    // Generate error TwiML
    const twiml = new VoiceResponse();
    twiml.say({
      voice: 'alice'
    }, 'Sorry, there was an error with the voicemail system. Please try again later.');
    twiml.hangup();
    
    res.type('text/xml').send(twiml.toString());
  }
});

/**
 * POST /api/v1/twiml/voicemail/recording-complete
 * Webhook called when voicemail recording is completed
 */
router.post('/recording-complete', validateTwilioWebhookSignature, async (req, res) => {
  try {
    const {
      CallSid,
      RecordingUrl,
      RecordingDuration,
      RecordingSid,
      Digits
    } = req.body;

    logger.info('Voicemail recording completion webhook:', {
      callSid: CallSid,
      recordingSid: RecordingSid,
      duration: RecordingDuration,
      digits: Digits,
      organizationId: req.organizationId
    });

    // Update voicemail record with recording information
    await voicemailService.handleRecordingCompletion({
      CallSid,
      RecordingUrl,
      RecordingDuration,
      RecordingSid
    });

    // Generate TwiML response
    const twiml = new VoiceResponse();
    
    const duration = parseInt(RecordingDuration);
    if (duration < 2) {
      // Recording too short
      twiml.say({
        voice: 'alice'
      }, 'Your message was too short. Please call back to leave a message.');
    } else {
      // Successful recording
      twiml.say({
        voice: 'alice'
      }, 'Thank you for your message. We will get back to you soon. Goodbye.');
    }
    
    twiml.hangup();
    res.type('text/xml').send(twiml.toString());

  } catch (error) {
    logger.error('Error processing voicemail recording completion:', error);
    
    // Generate safe TwiML response even on error
    const twiml = new VoiceResponse();
    twiml.say({
      voice: 'alice'
    }, 'Thank you for your message. Goodbye.');
    twiml.hangup();
    
    res.type('text/xml').send(twiml.toString());
  }
});

/**
 * POST /api/v1/twiml/voicemail/recording-status
 * Webhook for recording status updates from Twilio
 */
router.post('/recording-status', validateTwilioWebhookSignature, async (req, res) => {
  try {
    const {
      CallSid,
      RecordingSid,
      RecordingStatus,
      RecordingUrl,
      RecordingDuration,
      ErrorCode,
      ErrorMessage
    } = req.body;

    logger.info('Voicemail recording status update:', {
      callSid: CallSid,
      recordingSid: RecordingSid,
      status: RecordingStatus,
      duration: RecordingDuration,
      errorCode: ErrorCode,
      organizationId: req.organizationId
    });

    // Update voicemail record with status information
    if (RecordingStatus === 'completed') {
      await voicemailService.handleRecordingCompletion({
        CallSid,
        RecordingUrl,
        RecordingDuration,
        RecordingSid
      });
    } else if (RecordingStatus === 'failed') {
      await voicemailService.handleRecordingFailure({
        CallSid,
        RecordingSid,
        ErrorCode,
        ErrorMessage
      });
    }

    // Simple OK response for status webhook
    res.status(200).send('OK');

  } catch (error) {
    logger.error('Error processing voicemail recording status:', error);
    
    // Always respond with OK to prevent Twilio retries on error
    res.status(200).send('OK');
  }
});

/**
 * GET /api/v1/twiml/voicemail/health
 * Health check endpoint for TwiML voicemail system
 */
router.get('/health', (req, res) => {
  res.json({
    status: 'healthy',
    service: 'voicemail-twiml',
    timestamp: new Date().toISOString()
  });
});

export default router;