import express from 'express';
import twilio from 'twilio';
import { authenticateToken } from '../../../shared/middleware/auth.js';
import phoneSupportService from '../services/PhoneSupportService.js';
import { logInfo, logError } from '../../../shared/logger.js';

const router = express.Router();
const VoiceResponse = twilio.twiml.VoiceResponse;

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

    const result = await phoneSupportService.initiateCallToUser({
      phoneNumber: formattedNumber,
      userId,
      userEmail,
      organizationId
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

router.post('/twiml', async (req, res) => {
  try {
    const { userId, userEmail, organizationId, context } = req.query;
    let userContext = {};
    
    try {
      userContext = context ? JSON.parse(decodeURIComponent(context)) : {};
    } catch (e) {
      logError('PHONE_SUPPORT_ROUTES', 'Failed to parse user context');
    }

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

router.post('/status', async (req, res) => {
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

router.post('/tools/notify-engineer', async (req, res) => {
  try {
    const { issue, userId, userEmail, callSid } = req.body;

    const result = await phoneSupportService.notifyPromptEngineer(issue, userId, userEmail, callSid);

    res.json(result);
  } catch (error) {
    logError('PHONE_SUPPORT_ROUTES', `Tool notify-engineer failed: ${error.message}`);
    res.status(500).json({ success: false, error: error.message });
  }
});

router.post('/tools/pause-campaign', async (req, res) => {
  try {
    const { campaignId, organizationId, reason } = req.body;

    if (!campaignId || !organizationId) {
      return res.status(400).json({ success: false, error: 'Campaign ID and Organization ID required' });
    }

    const result = await phoneSupportService.pauseUserCampaign(campaignId, organizationId, reason);

    res.json(result);
  } catch (error) {
    logError('PHONE_SUPPORT_ROUTES', `Tool pause-campaign failed: ${error.message}`);
    res.status(500).json({ success: false, error: error.message });
  }
});

router.post('/tools/resume-campaign', async (req, res) => {
  try {
    const { campaignId, organizationId } = req.body;

    if (!campaignId || !organizationId) {
      return res.status(400).json({ success: false, error: 'Campaign ID and Organization ID required' });
    }

    const result = await phoneSupportService.resumeUserCampaign(campaignId, organizationId);

    res.json(result);
  } catch (error) {
    logError('PHONE_SUPPORT_ROUTES', `Tool resume-campaign failed: ${error.message}`);
    res.status(500).json({ success: false, error: error.message });
  }
});

router.post('/tools/create-ticket', async (req, res) => {
  try {
    const { callSid, userId, organizationId, subject, description } = req.body;

    const result = await phoneSupportService.createSupportTicketFromCall(
      callSid, userId, organizationId, subject, description
    );

    res.json(result);
  } catch (error) {
    logError('PHONE_SUPPORT_ROUTES', `Tool create-ticket failed: ${error.message}`);
    res.status(500).json({ success: false, error: error.message });
  }
});

function buildUltravoxConfig(userId, userEmail, organizationId, userContext) {
  const systemPrompt = buildSupportAgentPrompt(userEmail, userContext);
  
  const tools = [
    {
      name: 'notifyPromptEngineer',
      description: 'Notify a prompt engineer about an issue that requires their attention. Use when the caller has a technical issue with their AI agent prompts, voice configuration, or needs expert help with campaign setup.',
      parameters: {
        type: 'object',
        properties: {
          issue: {
            type: 'string',
            description: 'Description of the issue that needs prompt engineer attention'
          },
          urgency: {
            type: 'string',
            enum: ['low', 'medium', 'high'],
            description: 'How urgent is this issue'
          }
        },
        required: ['issue']
      }
    },
    {
      name: 'pauseCampaign',
      description: 'Pause an active campaign for the caller. Use when they are experiencing issues with their campaign and want to stop it temporarily.',
      parameters: {
        type: 'object',
        properties: {
          campaignId: {
            type: 'string',
            description: 'The ID of the campaign to pause'
          },
          reason: {
            type: 'string',
            description: 'Reason for pausing the campaign'
          }
        },
        required: ['campaignId', 'reason']
      }
    },
    {
      name: 'resumeCampaign',
      description: 'Resume a paused campaign. Use when the caller wants to restart a campaign they previously paused.',
      parameters: {
        type: 'object',
        properties: {
          campaignId: {
            type: 'string',
            description: 'The ID of the campaign to resume'
          }
        },
        required: ['campaignId']
      }
    },
    {
      name: 'createSupportTicket',
      description: 'Create a support ticket for follow-up. Use when the issue cannot be resolved on this call and needs to be escalated or followed up later.',
      parameters: {
        type: 'object',
        properties: {
          subject: {
            type: 'string',
            description: 'Brief subject line for the ticket'
          },
          description: {
            type: 'string',
            description: 'Detailed description of the issue'
          },
          priority: {
            type: 'string',
            enum: ['low', 'medium', 'high', 'urgent'],
            description: 'Priority level of the ticket'
          }
        },
        required: ['subject', 'description']
      }
    },
    {
      name: 'hangUp',
      description: 'End the call politely. Use when the conversation is complete and the caller is satisfied.',
      parameters: {
        type: 'object',
        properties: {
          reason: {
            type: 'string',
            description: 'Reason for ending the call'
          }
        }
      }
    }
  ];

  return {
    systemPrompt,
    tools: JSON.stringify(tools),
    context: JSON.stringify({
      userId,
      userEmail,
      organizationId,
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
   - Notify our prompt engineers about technical issues
   - Pause or resume their campaigns
   - Create support tickets for follow-up
   - Use these when appropriate—don't be afraid to take action!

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
