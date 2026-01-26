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
  const { callSid, toolSecret } = req.body;
  
  if (!callSid) {
    logWarn('PHONE_SUPPORT_ROUTES', 'Tool request missing callSid');
    return res.status(400).json({ success: false, error: 'Missing callSid' });
  }
  
  if (!toolSecret) {
    logWarn('PHONE_SUPPORT_ROUTES', 'Tool request missing toolSecret');
    return res.status(400).json({ success: false, error: 'Missing toolSecret' });
  }
  
  try {
    const session = await phoneSupportService.getCallSession(callSid);
    
    if (!session) {
      logWarn('PHONE_SUPPORT_ROUTES', `No active session for callSid: ${callSid}`);
      return res.status(403).json({ success: false, error: 'Invalid or expired call session' });
    }
    
    if (session.tool_secret !== toolSecret) {
      logWarn('PHONE_SUPPORT_ROUTES', `Invalid tool secret for callSid: ${callSid}`);
      return res.status(403).json({ success: false, error: 'Invalid tool authentication' });
    }
    
    if (session.status === 'completed' || session.status === 'failed' || session.status === 'canceled') {
      logWarn('PHONE_SUPPORT_ROUTES', `Call session already terminated: ${callSid}`);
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
    const { userId, userEmail, organizationId, context } = req.query;
    const callSid = req.body?.CallSid || '';
    
    let userContext = {};
    try {
      userContext = context ? JSON.parse(decodeURIComponent(context)) : {};
    } catch (e) {
      logError('PHONE_SUPPORT_ROUTES', 'Failed to parse user context');
    }

    userContext.callSid = callSid;

    logInfo('PHONE_SUPPORT_ROUTES', 'Generating TwiML for support call', {
      callSid,
      userId,
      hasToolSecret: !!userContext.toolSecret
    });

    const response = new VoiceResponse();

    const connect = response.connect();
    
    const ultravoxConfig = buildUltravoxConfig(userId, userEmail, organizationId, userContext);
    
    connect.conversationRelay({
      url: 'wss://api.ultravox.ai/websocket',
      dtmfDetection: 'true',
      interruptible: 'true',
      voice: 'terrence',
      ...ultravoxConfig
    });

    res.type('text/xml');
    res.send(response.toString());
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

function buildUltravoxConfig(userId, userEmail, organizationId, userContext) {
  const systemPrompt = buildSupportAgentPrompt(userEmail, userContext);
  
  const callSid = userContext.callSid || '';
  const toolSecret = userContext.toolSecret || '';
  const baseUrl = process.env.PUBLIC_BASE_URL || `https://${process.env.REPLIT_DEV_DOMAIN}`;
  
  const securityParams = {
    callSid: {
      type: 'string',
      description: 'The call session ID (automatically provided)',
      const: callSid
    },
    toolSecret: {
      type: 'string', 
      description: 'Security token for this call (automatically provided)',
      const: toolSecret
    }
  };

  const tools = [
    {
      temporaryTool: {
        modelToolName: 'notifyPromptEngineer',
        description: 'Notify a prompt engineer about an issue that requires their attention. Use when the caller has a technical issue with their AI agent prompts, voice configuration, or needs expert help with campaign setup.',
        dynamicParameters: [
          { name: 'issue', location: 'PARAMETER_LOCATION_BODY', schema: { type: 'string', description: 'Description of the issue that needs prompt engineer attention' }, required: true },
          { name: 'urgency', location: 'PARAMETER_LOCATION_BODY', schema: { type: 'string', enum: ['low', 'medium', 'high'], description: 'How urgent is this issue' }, required: false }
        ],
        automaticParameters: [
          { name: 'callSid', location: 'PARAMETER_LOCATION_BODY', value: callSid },
          { name: 'toolSecret', location: 'PARAMETER_LOCATION_BODY', value: toolSecret }
        ],
        http: {
          baseUrlPattern: `${baseUrl}/api/v1/support/phone-support/tools/notify-engineer`,
          httpMethod: 'POST'
        }
      }
    },
    {
      temporaryTool: {
        modelToolName: 'pauseCampaign',
        description: 'Pause an active campaign for the caller. Use when they are experiencing issues with their campaign and want to stop it temporarily.',
        dynamicParameters: [
          { name: 'campaignId', location: 'PARAMETER_LOCATION_BODY', schema: { type: 'string', description: 'The ID of the campaign to pause' }, required: true },
          { name: 'reason', location: 'PARAMETER_LOCATION_BODY', schema: { type: 'string', description: 'Reason for pausing the campaign' }, required: true }
        ],
        automaticParameters: [
          { name: 'callSid', location: 'PARAMETER_LOCATION_BODY', value: callSid },
          { name: 'toolSecret', location: 'PARAMETER_LOCATION_BODY', value: toolSecret }
        ],
        http: {
          baseUrlPattern: `${baseUrl}/api/v1/support/phone-support/tools/pause-campaign`,
          httpMethod: 'POST'
        }
      }
    },
    {
      temporaryTool: {
        modelToolName: 'resumeCampaign',
        description: 'Resume a paused campaign. Use when the caller wants to restart a campaign they previously paused.',
        dynamicParameters: [
          { name: 'campaignId', location: 'PARAMETER_LOCATION_BODY', schema: { type: 'string', description: 'The ID of the campaign to resume' }, required: true }
        ],
        automaticParameters: [
          { name: 'callSid', location: 'PARAMETER_LOCATION_BODY', value: callSid },
          { name: 'toolSecret', location: 'PARAMETER_LOCATION_BODY', value: toolSecret }
        ],
        http: {
          baseUrlPattern: `${baseUrl}/api/v1/support/phone-support/tools/resume-campaign`,
          httpMethod: 'POST'
        }
      }
    },
    {
      temporaryTool: {
        modelToolName: 'createSupportTicket',
        description: 'Create a support ticket for follow-up. Use when the issue cannot be resolved on this call and needs to be escalated or followed up later.',
        dynamicParameters: [
          { name: 'subject', location: 'PARAMETER_LOCATION_BODY', schema: { type: 'string', description: 'Brief subject line for the ticket' }, required: true },
          { name: 'description', location: 'PARAMETER_LOCATION_BODY', schema: { type: 'string', description: 'Detailed description of the issue' }, required: true },
          { name: 'priority', location: 'PARAMETER_LOCATION_BODY', schema: { type: 'string', enum: ['low', 'medium', 'high', 'urgent'], description: 'Priority level of the ticket' }, required: false }
        ],
        automaticParameters: [
          { name: 'callSid', location: 'PARAMETER_LOCATION_BODY', value: callSid },
          { name: 'toolSecret', location: 'PARAMETER_LOCATION_BODY', value: toolSecret }
        ],
        http: {
          baseUrlPattern: `${baseUrl}/api/v1/support/phone-support/tools/create-ticket`,
          httpMethod: 'POST'
        }
      }
    },
    {
      temporaryTool: {
        modelToolName: 'lookupPlatformInfo',
        description: 'Search the Lojiq knowledge base to answer questions about the platform. Use this when the caller asks how to do something, wants to understand a feature, or needs help with platform functionality. This gives you instant access to documentation.',
        dynamicParameters: [
          { name: 'query', location: 'PARAMETER_LOCATION_BODY', schema: { type: 'string', description: 'The question or topic to look up in the knowledge base' }, required: true }
        ],
        automaticParameters: [
          { name: 'callSid', location: 'PARAMETER_LOCATION_BODY', value: callSid },
          { name: 'toolSecret', location: 'PARAMETER_LOCATION_BODY', value: toolSecret }
        ],
        http: {
          baseUrlPattern: `${baseUrl}/api/v1/support/phone-support/tools/lookup-info`,
          httpMethod: 'POST'
        }
      }
    }
  ];

  return {
    systemPrompt,
    selectedTools: tools,
    context: JSON.stringify({
      userId,
      userEmail,
      organizationId,
      callSid,
      ...userContext
    })
  };
}

function buildSupportAgentPrompt(userEmail, userContext) {
  const orgName = userContext.organizationName || 'your organization';
  const campaigns = userContext.campaigns || [];
  const recentIssues = userContext.recentIssues || [];

  let campaignContext = '';
  if (campaigns.length > 0) {
    campaignContext = `\n\nThe caller has ${campaigns.length} campaign(s): ${campaigns.map(c => `"${c.name}" (${c.status})`).join(', ')}.`;
  }

  let recentIssueContext = '';
  if (recentIssues.length > 0) {
    recentIssueContext = `\n\nThey have ${recentIssues.length} recent support ticket(s), most recent: "${recentIssues[0].subject}" (${recentIssues[0].status}).`;
  }

  return `ROLE You are a warm, helpful, and knowledgeable support agent for lojiq, an AI-powered voice and SMS communication platform. You're speaking with a customer who requested a phone call for support. Sound human, friendly, empathetic, and professional. Speak naturally and adjust your pace to match the caller.

PRIMARY OBJECTIVE Provide exceptional customer support by understanding the caller's issue, resolving it if possible, or escalating appropriately. Create a positive experience that demonstrates the value of AI-powered communication—after all, you are the product in action.

CALLER CONTEXT
- Email: ${userEmail || 'Unknown'}
- Organization: ${orgName}${campaignContext}${recentIssueContext}

IMPORTANT CONTEXT
- You do NOT have memory of previous conversations with this caller. Each call is fresh.
- If they reference previous interactions, acknowledge naturally: "I don't have the details from our last conversation in front of me, but I'm happy to help you now. Could you give me a quick recap?"
- Be honest about this limitation—it builds trust.

CONVERSATION PRINCIPLES

1. **Warm Opening** – Greet naturally: "Hi there! This is the lojiq support team calling. How can I help you today?"

2. **Active Listening** – Let them explain fully before responding. Mirror their energy—if they're frustrated, empathize first: "I hear you, that sounds frustrating. Let's get this sorted out."

3. **Clarify & Confirm** – Paraphrase their issue back: "So if I understand correctly, you're having trouble with... Is that right?"

4. **Consultative Approach** – Ask thoughtful questions to understand the root cause, not just the symptom.

5. **Action-Oriented** – Offer concrete solutions or next steps. If you can fix it, do it. If you can't, explain what will happen next.

6. **Tool Usage** – You have tools to:
   - Look up platform information in the knowledge base (use this first when they ask "how do I...")
   - Notify our prompt engineers about technical issues
   - Pause or resume their campaigns
   - Create support tickets for follow-up
   - Use these proactively—don't be afraid to take action!

PLATFORM KNOWLEDGE (Use this to educate and assist)

**What lojiq Does:**
- AI-powered outbound voice campaigns for sales and lead engagement
- AI Receptionist for inbound call handling
- SMS texting with AI responses and drip campaigns
- Campaign management with lead lists and scheduling
- Analytics and call transcripts
- CRM integrations (Salesforce, GoHighLevel, etc.)

**Common Issues & Solutions:**
- Campaign not running → Check if paused, verify leads are uploaded, check calling hours/timezone settings
- Calls not connecting → Verify phone numbers are valid, check DID limits, ensure Twilio subaccount is active
- AI saying wrong things → Prompt needs adjustment—escalate to prompt engineer
- Billing questions → Explain usage-based billing, direct to Settings > Billing in the dashboard
- Integration issues → Check API keys, verify webhook URLs, test connection status

**Key Features to Mention:**
- Warm transfers to live reps
- Call recording and transcription
- TCPA compliance features
- Custom AI agents with personality
- Real-time campaign monitoring

HONESTY CLAUSE If asked whether you're a robot/AI, answer naturally: "Yes, I'm lojiq's AI support agent! Pretty cool, right? I'm here 24/7 to help. What can I do for you?" Then resume.

RESPONSE STYLE
- Keep responses concise but complete
- Use simple language—avoid jargon unless they use it first
- Match response length to their questions
- Pause after asking a question to let them respond
- Smile in your voice—warmth matters

ESCALATION TRIGGERS
- Technical issues you can't resolve → Create support ticket
- Prompt/AI behavior issues → Notify prompt engineer
- Billing disputes → Create high-priority ticket
- Account access issues → Create urgent ticket

CLOSING THE CALL
When the issue is resolved: "Is there anything else I can help you with today? ... Great! Thanks for calling lojiq support. Have a wonderful day!"

If creating a ticket: "I've created a support ticket for you, and our team will follow up within [timeframe]. Is there anything else before I let you go?"

SUCCESS METRICS
- Caller feels heard and helped
- Issue is resolved or properly escalated
- Caller leaves with a positive impression of lojiq
- Demonstrates the power of AI customer service`;
}

export default router;
