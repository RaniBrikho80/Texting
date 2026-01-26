import express from 'express';
import twilio from 'twilio';
import crypto from 'crypto';
import { authenticateToken } from '../../../shared/middleware/auth.js';
import phoneSupportService from '../services/PhoneSupportService.js';
import { logInfo, logError, logWarn } from '../../../shared/logger.js';
import { decrypt } from '../../../shared/encryption.js';

const router = express.Router();
const VoiceResponse = twilio.twiml.VoiceResponse;

const supabaseAdmin = phoneSupportService.getSupabaseAdmin();

// Cache for auth tokens by AccountSid
const authTokenCache = new Map();
const AUTH_TOKEN_CACHE_TTL = 5 * 60 * 1000; // 5 minutes

async function getAuthTokenForAccount(accountSid) {
  if (!accountSid) {
    return process.env.TWILIO_AUTH_TOKEN;
  }
  
  // Check cache
  const cached = authTokenCache.get(accountSid);
  if (cached && Date.now() < cached.expiry) {
    return cached.token;
  }
  
  try {
    // Look up organization by twilio_account_sid
    const { data: org, error } = await supabaseAdmin
      .from('organizations')
      .select('twilio_auth_token')
      .eq('twilio_account_sid', accountSid)
      .single();
    
    if (error || !org?.twilio_auth_token) {
      logInfo('PHONE_SUPPORT_ROUTES', `No org found for AccountSid ${accountSid}, using master token`);
      return process.env.TWILIO_AUTH_TOKEN;
    }
    
    const token = decrypt(org.twilio_auth_token);
    authTokenCache.set(accountSid, { token, expiry: Date.now() + AUTH_TOKEN_CACHE_TTL });
    return token;
  } catch (err) {
    logError('PHONE_SUPPORT_ROUTES', `Error fetching auth token for ${accountSid}: ${err.message}`);
    return process.env.TWILIO_AUTH_TOKEN;
  }
}

const validateTwilioWebhook = async (req, res, next) => {
  const twilioSignature = req.headers['x-twilio-signature'];
  const isDevelopment = process.env.NODE_ENV === 'development' || process.env.APP_ENVIRONMENT === 'development';
  
  // In development, Replit proxy makes signature validation unreliable
  // Skip validation but verify basic webhook characteristics
  if (isDevelopment) {
    const accountSid = req.body?.AccountSid;
    const callSid = req.body?.CallSid;
    const hasQueryContext = req.query?.userId || req.query?.context;
    
    if (!accountSid && !callSid && !hasQueryContext) {
      logWarn('PHONE_SUPPORT_ROUTES', 'Dev mode: Request missing Twilio identifiers');
      return res.status(403).send('Forbidden');
    }
    
    logInfo('PHONE_SUPPORT_ROUTES', `Dev webhook: ${req.path}`, {
      callSid: callSid || 'N/A',
      hasSignature: !!twilioSignature
    });
    return next();
  }
  
  // Production: Full signature validation
  if (!twilioSignature) {
    logWarn('PHONE_SUPPORT_ROUTES', 'Missing Twilio signature');
    return res.status(403).send('Forbidden');
  }
  
  const accountSid = req.body?.AccountSid;
  const authToken = await getAuthTokenForAccount(accountSid);
  
  if (!authToken) {
    logError('PHONE_SUPPORT_ROUTES', 'No auth token available');
    return res.status(500).send('Server configuration error');
  }
  
  // Use production webhook URL from environment
  const webhookBaseUrl = process.env.PROD_WEBHOOK_BASE_URL || process.env.TWILIO_WEBHOOK_BASE_URL;
  const fullUrl = `${webhookBaseUrl}${req.originalUrl}`;
  
  const isValid = twilio.validateRequest(authToken, twilioSignature, fullUrl, req.body || {});
  
  if (!isValid) {
    logWarn('PHONE_SUPPORT_ROUTES', 'Invalid Twilio signature', {
      accountSid: accountSid || 'N/A',
      url: fullUrl.substring(0, 100) + '...'
    });
    return res.status(403).send('Forbidden');
  }
  
  logInfo('PHONE_SUPPORT_ROUTES', `Webhook validated: ${req.path}`, {
    callSid: req.body?.CallSid || 'N/A'
  });
  
  next();
};

const validateToolRequest = async (req, res, next) => {
  // callId comes from Ultravox automaticParameters (knownValue: KNOWN_PARAM_CALL_ID)
  // secret comes from X-Tool-Secret header
  const { callId } = req.body;
  const toolSecret = req.headers['x-tool-secret'];
  
  if (!callId) {
    logWarn('PHONE_SUPPORT_ROUTES', 'Tool request missing callId');
    return res.status(400).json({ success: false, error: 'Missing callId' });
  }
  
  if (!toolSecret) {
    logWarn('PHONE_SUPPORT_ROUTES', 'Tool request missing X-Tool-Secret header');
    return res.status(400).json({ success: false, error: 'Missing secret' });
  }
  
  try {
    // Look up session by ultravox_call_id instead of Twilio callSid
    const session = await phoneSupportService.getCallSessionByUltravoxId(callId);
    
    if (!session) {
      logWarn('PHONE_SUPPORT_ROUTES', `No active session for ultravox callId: ${callId}`);
      return res.status(403).json({ success: false, error: 'Invalid or expired call session' });
    }
    
    if (session.tool_secret !== toolSecret) {
      logWarn('PHONE_SUPPORT_ROUTES', `Invalid tool secret for callId: ${callId}`);
      return res.status(403).json({ success: false, error: 'Invalid tool authentication' });
    }
    
    if (session.status === 'completed' || session.status === 'failed' || session.status === 'canceled') {
      logWarn('PHONE_SUPPORT_ROUTES', `Call session already terminated: ${callId}`);
      return res.status(403).json({ success: false, error: 'Call session has ended' });
    }
    
    req.callSession = {
      userId: session.user_id,
      userEmail: session.user_email,
      organizationId: session.organization_id
    };
    next();
  } catch (error) {
    logError('PHONE_SUPPORT_ROUTES', `Failed to validate tool request: ${error.message}`);
    return res.status(500).json({ success: false, error: 'Server error' });
  }
};

router.post('/request-call', authenticateToken, async (req, res) => {
  try {
    const { phoneNumber } = req.body;
    const userId = req.user?.id;
    const userEmail = req.user?.email;
    const organizationId = req.headers['x-organization-id'];

    if (!phoneNumber) {
      return res.status(400).json({ error: 'Phone number is required' });
    }

    const cleanedNumber = phoneNumber.replace(/\D/g, '');
    if (cleanedNumber.length < 10 || cleanedNumber.length > 15) {
      return res.status(400).json({ error: 'Invalid phone number format' });
    }

    const formattedNumber = phoneNumber.startsWith('+') ? phoneNumber : `+${cleanedNumber}`;

    const toolSecret = crypto.randomBytes(16).toString('hex');

    const result = await phoneSupportService.initiateCallToUser({
      phoneNumber: formattedNumber,
      userId,
      userEmail,
      organizationId,
      toolSecret
    });

    logInfo('PHONE_SUPPORT_ROUTES', `Support call requested`, {
      userId,
      phoneNumber: formattedNumber.slice(0, -4) + '****',
      callSid: result.callSid
    });

    res.json({
      success: true,
      message: 'Call initiated successfully. You will receive a call shortly.',
      callSid: result.callSid
    });
  } catch (error) {
    logError('PHONE_SUPPORT_ROUTES', `Failed to request call: ${error.message}`, {
      error: error.stack
    });
    res.status(500).json({ 
      error: 'Failed to initiate call. Please try again or use chat support.',
      details: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  }
});

router.post('/twiml', validateTwilioWebhook, async (req, res) => {
  try {
    const { joinUrl } = req.query;
    const callSid = req.body?.CallSid || '';
    
    if (!joinUrl) {
      logError('PHONE_SUPPORT_ROUTES', 'TwiML request missing joinUrl', { callSid });
      const response = new VoiceResponse();
      response.say('We apologize, but there was a configuration error. Please try again.');
      response.hangup();
      res.type('text/xml');
      return res.send(response.toString());
    }

    logInfo('PHONE_SUPPORT_ROUTES', 'Generating TwiML for support call', {
      callSid,
      hasJoinUrl: !!joinUrl
    });

    // Escape the URL for XML
    const escapedJoinUrl = joinUrl
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');

    // Use raw TwiML with <Stream> to connect to Ultravox
    const twiml = `<?xml version="1.0" encoding="UTF-8"?>
<Response>
  <Connect>
    <Stream url="${escapedJoinUrl}" />
  </Connect>
</Response>`;

    res.type('text/xml');
    res.send(twiml);
  } catch (error) {
    logError('PHONE_SUPPORT_ROUTES', `Failed to generate TwiML: ${error.message}`);

    const response = new VoiceResponse();
    response.say('We apologize, but our support system is currently unavailable. Please try again later or visit our website for assistance.');
    response.hangup();
    
    res.type('text/xml');
    res.send(response.toString());
  }
});

router.post('/status', validateTwilioWebhook, async (req, res) => {
  try {
    const { CallSid, CallStatus, CallDuration } = req.body;

    logInfo('PHONE_SUPPORT_ROUTES', `Call status update: ${CallStatus}`, {
      callSid: CallSid,
      duration: CallDuration
    });

    await phoneSupportService.updateCallStatus(
      CallSid,
      CallStatus,
      CallDuration ? parseInt(CallDuration) : null
    );

    res.status(200).send('OK');
  } catch (error) {
    logError('PHONE_SUPPORT_ROUTES', `Failed to process status callback: ${error.message}`);
    res.status(500).send('Error');
  }
});

router.post('/tools/notify-engineer', validateToolRequest, async (req, res) => {
  try {
    const { issue, urgency = 'medium' } = req.body;
    const session = req.callSession;

    const result = await phoneSupportService.notifyPromptEngineer(
      issue,
      urgency,
      session.userId, 
      session.userEmail, 
      req.body.callSid
    );

    res.json(result);
  } catch (error) {
    logError('PHONE_SUPPORT_ROUTES', `Tool notify-engineer failed: ${error.message}`);
    res.status(500).json({ success: false, error: error.message });
  }
});

router.post('/tools/pause-campaign', validateToolRequest, async (req, res) => {
  try {
    const { campaignId, reason } = req.body;
    const session = req.callSession;

    if (!campaignId) {
      return res.status(400).json({ success: false, error: 'Campaign ID required' });
    }

    const result = await phoneSupportService.pauseUserCampaign(campaignId, session.organizationId, reason);

    res.json(result);
  } catch (error) {
    logError('PHONE_SUPPORT_ROUTES', `Tool pause-campaign failed: ${error.message}`);
    res.status(500).json({ success: false, error: error.message });
  }
});

router.post('/tools/resume-campaign', validateToolRequest, async (req, res) => {
  try {
    const { campaignId } = req.body;
    const session = req.callSession;

    if (!campaignId) {
      return res.status(400).json({ success: false, error: 'Campaign ID required' });
    }

    const result = await phoneSupportService.resumeUserCampaign(campaignId, session.organizationId);

    res.json(result);
  } catch (error) {
    logError('PHONE_SUPPORT_ROUTES', `Tool resume-campaign failed: ${error.message}`);
    res.status(500).json({ success: false, error: error.message });
  }
});

router.post('/tools/create-ticket', validateToolRequest, async (req, res) => {
  try {
    const { subject, description, priority } = req.body;
    const session = req.callSession;

    const result = await phoneSupportService.createSupportTicketFromCall(
      req.body.callSid, session.userId, session.organizationId, subject, description
    );

    res.json(result);
  } catch (error) {
    logError('PHONE_SUPPORT_ROUTES', `Tool create-ticket failed: ${error.message}`);
    res.status(500).json({ success: false, error: error.message });
  }
});

router.post('/tools/lookup-info', validateToolRequest, async (req, res) => {
  try {
    const { query } = req.body;

    if (!query) {
      return res.status(400).json({ success: false, error: 'Query is required' });
    }

    const PlatformKnowledgeService = (await import('../services/PlatformKnowledgeService.js')).default;
    const result = await PlatformKnowledgeService.lookupPlatformInfo(query);

    logInfo('PHONE_SUPPORT_ROUTES', `Platform info lookup completed`, { 
      query: query.substring(0, 50), 
      found: result.found 
    });

    res.json(result);
  } catch (error) {
    logError('PHONE_SUPPORT_ROUTES', `Tool lookup-info failed: ${error.message}`);
    res.status(500).json({ 
      success: false, 
      found: false,
      answer: "I'm having trouble accessing the knowledge base right now. Let me help you in another way.",
      error: error.message 
    });
  }
});

export default router;
