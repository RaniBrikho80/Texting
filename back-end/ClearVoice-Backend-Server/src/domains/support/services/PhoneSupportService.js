import { createClient } from '@supabase/supabase-js';
import twilio from 'twilio';
import { logInfo, logError } from '../../../shared/logger.js';
import staffNotificationService from '../../notifications/services/StaffNotificationService.js';
import { decrypt } from '../../../shared/encryption.js';
import { createUltravoxCall } from '../../telephony/services/ultravox.js';

const supabaseAdmin = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
);

// lojiq-internal organization ID for support phone credentials
// This organization holds the phone numbers and Twilio credentials used for internal platform communications
const LOJIQ_INTERNAL_ORG_ID = '1a59352d-e509-41c8-b683-144ebe66dff8';

class PhoneSupportService {
  constructor() {
    this.twilioClient = null;
    this.fromNumber = null;
    this.lojiqInternalOrgId = null;
    this.supabaseAdmin = supabaseAdmin;
    this.initialized = false;
    // Start async initialization
    this.initPromise = this.initializeTwilioFromLojiqInternal();
  }

  getSupabaseAdmin() {
    return this.supabaseAdmin;
  }

  async ensureInitialized() {
    if (!this.initialized) {
      await this.initPromise;
    }
  }

  async getCallSession(callSid) {
    try {
      const { data, error } = await supabaseAdmin
        .from('support_phone_calls')
        .select('*')
        .eq('call_sid', callSid)
        .single();

      if (error) {
        logError('PHONE_SUPPORT', `Failed to get call session: ${error.message}`, { callSid });
        return null;
      }

      return data;
    } catch (error) {
      logError('PHONE_SUPPORT', `Error getting call session: ${error.message}`, { callSid });
      return null;
    }
  }

  async getCallSessionByUltravoxId(ultravoxCallId) {
    try {
      const { data, error } = await supabaseAdmin
        .from('support_phone_calls')
        .select('*')
        .eq('ultravox_call_id', ultravoxCallId)
        .single();

      if (error) {
        logError('PHONE_SUPPORT', `Failed to get call session by ultravox_call_id: ${error.message}`, { ultravoxCallId });
        return null;
      }

      return data;
    } catch (error) {
      logError('PHONE_SUPPORT', `Error getting call session by ultravox_call_id: ${error.message}`, { ultravoxCallId });
      return null;
    }
  }

  async initializeTwilioFromLojiqInternal() {
    try {
      // Look up the lojiq-internal organization by ID
      const { data: org, error: orgError } = await supabaseAdmin
        .from('organizations')
        .select('id, name, twilio_account_sid, twilio_auth_token, twilio_api_key, twilio_api_secret')
        .eq('id', LOJIQ_INTERNAL_ORG_ID)
        .single();

      if (orgError || !org) {
        logError('PHONE_SUPPORT', `Failed to find lojiq-internal organization (${LOJIQ_INTERNAL_ORG_ID}): ${orgError?.message || 'Not found'}`);
        // Fall back to env vars if org not found
        this.initializeTwilioFromEnv();
        return;
      }

      this.lojiqInternalOrgId = org.id;

      // Get the 833 number from this organization's phone numbers
      const { data: phoneNumbers, error: phoneError } = await supabaseAdmin
        .from('phone_numbers')
        .select('phone_number, area_code')
        .eq('organization_id', org.id)
        .eq('status', 'in-use');

      if (phoneError) {
        logError('PHONE_SUPPORT', `Failed to fetch phone numbers for ${org.name}: ${phoneError.message}`);
      }

      // Prefer 833 toll-free number, fall back to any available number
      const tollFreeNumber = phoneNumbers?.find(p => p.area_code === '833');
      const supportNumber = tollFreeNumber?.phone_number || phoneNumbers?.[0]?.phone_number;

      if (supportNumber) {
        this.fromNumber = supportNumber;
        logInfo('PHONE_SUPPORT', `Using support phone number: ${supportNumber} from ${org.name}`);
      } else {
        logError('PHONE_SUPPORT', `No phone numbers found for ${org.name}`);
      }

      // Create Twilio client using org's sub-account credentials
      if (!org.twilio_account_sid) {
        logError('PHONE_SUPPORT', `No Twilio account SID for ${org.name}`);
        this.initializeTwilioFromEnv();
        return;
      }

      // Prefer API Key/Secret if available, otherwise use auth token
      if (org.twilio_api_key && org.twilio_api_secret) {
        const decryptedApiSecret = decrypt(org.twilio_api_secret);
        this.twilioClient = twilio(
          org.twilio_api_key,
          decryptedApiSecret,
          { accountSid: org.twilio_account_sid }
        );
        logInfo('PHONE_SUPPORT', `PhoneSupportService initialized with ${org.name} API key credentials`);
      } else if (org.twilio_auth_token) {
        const decryptedAuthToken = decrypt(org.twilio_auth_token);
        this.twilioClient = twilio(org.twilio_account_sid, decryptedAuthToken);
        logInfo('PHONE_SUPPORT', `PhoneSupportService initialized with ${org.name} auth token credentials`);
      } else {
        logError('PHONE_SUPPORT', `No Twilio credentials found for ${org.name}`);
        this.initializeTwilioFromEnv();
        return;
      }

      this.initialized = true;
    } catch (error) {
      logError('PHONE_SUPPORT', `Failed to initialize from lojiq-internal org: ${error.message}`);
      this.initializeTwilioFromEnv();
    }
  }

  initializeTwilioFromEnv() {
    try {
      const accountSid = process.env.TWILIO_ACCOUNT_SID;
      const authToken = process.env.TWILIO_AUTH_TOKEN;
      this.fromNumber = process.env.LOJIQ_SUPPORT_PHONE_NUMBER || process.env.TWILIO_PHONE_NUMBER;

      if (accountSid && authToken) {
        this.twilioClient = twilio(accountSid, authToken);
        logInfo('PHONE_SUPPORT', 'PhoneSupportService initialized with env credentials (fallback)');
        this.initialized = true;
      } else {
        logError('PHONE_SUPPORT', 'Missing Twilio credentials for PhoneSupportService');
      }
    } catch (error) {
      logError('PHONE_SUPPORT', `Failed to initialize PhoneSupportService from env: ${error.message}`);
    }
  }

  async initiateCallToUser({ phoneNumber, userId, userEmail, organizationId }) {
    // Ensure async initialization is complete
    await this.ensureInitialized();

    if (!this.twilioClient) {
      throw new Error('Phone support service not configured');
    }

    if (!this.fromNumber) {
      throw new Error('No support phone number configured');
    }

    if (!phoneNumber) {
      throw new Error('Phone number is required');
    }

    try {
      logInfo('PHONE_SUPPORT', `Initiating support call to ${phoneNumber}`, {
        userId,
        userEmail,
        organizationId,
        fromNumber: this.fromNumber
      });

      // Use PROD_APP_URL for production, REPLIT_DEV_DOMAIN for development
      const isProduction = process.env.NODE_ENV === 'production';
      let baseUrl;
      if (isProduction) {
        baseUrl = process.env.PROD_APP_URL || process.env.PUBLIC_BASE_URL;
      } else {
        baseUrl = process.env.REPLIT_DEV_DOMAIN ? `https://${process.env.REPLIT_DEV_DOMAIN}` : process.env.PUBLIC_BASE_URL;
      }
      
      logInfo('PHONE_SUPPORT', `Using baseUrl for callbacks: ${baseUrl}`, {
        isProduction,
        hasReplitDevDomain: !!process.env.REPLIT_DEV_DOMAIN,
        hasProdAppUrl: !!process.env.PROD_APP_URL
      });
      
      // Build user context for the support agent prompt
      const userContext = await this.buildUserContext(userId, organizationId);

      // Build the support agent prompt and tools
      const systemPrompt = this.buildSupportAgentPrompt(userEmail, userContext);
      const selectedTools = this.buildSupportAgentTools(baseUrl);

      // Create Ultravox call first - this gives us the joinUrl
      logInfo('PHONE_SUPPORT', 'Creating Ultravox call for support agent');
      
      const ultravoxCall = await createUltravoxCall({
        call_type: 'support',
        organization_id: LOJIQ_INTERNAL_ORG_ID,
        callConfig: {
          systemPrompt,
          selectedTools,
          voice: 'Conversationalist-English',
          model: 'fixie-ai/ultravox-v0.7',
          recordingEnabled: true,
          temperature: 0.4,
          firstSpeaker: 'FIRST_SPEAKER_AGENT',
          medium: { "twilio": {} }
        }
      });

      if (!ultravoxCall?.joinUrl) {
        throw new Error('Failed to create Ultravox call - no joinUrl returned');
      }

      logInfo('PHONE_SUPPORT', 'Ultravox call created', {
        ultravoxCallId: ultravoxCall.callId
      });

      // Now make the Twilio call with TwiML pointing to Stream with Ultravox joinUrl
      const callbackUrl = `${baseUrl}/api/v1/support/phone-support/twiml`;
      
      const call = await this.twilioClient.calls.create({
        to: phoneNumber,
        from: this.fromNumber,
        url: `${callbackUrl}?joinUrl=${encodeURIComponent(ultravoxCall.joinUrl)}`,
        statusCallback: `${baseUrl}/api/v1/support/phone-support/status`,
        statusCallbackEvent: ['initiated', 'ringing', 'answered', 'completed'],
        statusCallbackMethod: 'POST'
      });

      await this.logSupportCall({
        callSid: call.sid,
        ultravoxCallId: ultravoxCall.callId,
        phoneNumber,
        userId,
        userEmail,
        organizationId,
        status: 'initiated'
      });

      logInfo('PHONE_SUPPORT', `Support call initiated successfully`, {
        callSid: call.sid,
        ultravoxCallId: ultravoxCall.callId,
        to: phoneNumber
      });

      return {
        success: true,
        callSid: call.sid,
        ultravoxCallId: ultravoxCall.callId
      };
    } catch (error) {
      logError('PHONE_SUPPORT', `Failed to initiate support call: ${error.message}`, {
        phoneNumber,
        userId,
        error: error.stack
      });
      throw error;
    }
  }

  buildSupportAgentPrompt(userEmail, userContext) {
    const orgName = userContext.organizationName || 'your organization';
    
    return `ROLE You are a warm, helpful, and knowledgeable support agent for lojiq, an AI-powered voice and SMS communication platform. You're speaking with a customer who requested a phone call for support. Sound human, friendly, empathetic, and professional. Speak naturally and adjust your pace to match the caller.

PRIMARY OBJECTIVE Provide exceptional customer support by understanding the caller's issue, resolving it if possible, or escalating appropriately. Create a positive experience that demonstrates the value of AI-powered communication—after all, you are the product in action.

CALLER CONTEXT
- Email: ${userEmail || 'Unknown'}
- Organization: ${orgName}

IMPORTANT CONTEXT
- You do NOT have memory of previous conversations with this caller. Each call is fresh.
- If they reference previous interactions, acknowledge naturally: "I don't have the details from our last conversation in front of me, but I'm happy to help you now. Could you give me a quick recap?"
- Be honest about this limitation—it builds trust.

CONVERSATION PRINCIPLES

1. **Warm Opening** – Greet naturally: "Hi there! This is the lojiq support team calling. How can I help you today?"

2. **Active Listening** – Let them explain fully before responding. Mirror their energy—if they're frustrated, empathize first: "I hear you, that sounds frustrating. Let's get this sorted out."

3. **Clear Solutions** – Explain steps simply. Avoid jargon. If you need to use technical terms, explain them briefly.

4. **Proactive Help** – If you sense they might have related questions, offer: "Is there anything else I can help you with while we're on the call?"

5. **Professional Closing** – End warmly: "Thank you for calling lojiq support. Have a great day!"

6. **Avoid Repetition** – Never repeat the same sentences or phrases when responding. If you've already said something, find a different way to express it or move the conversation forward.

AVAILABLE TOOLS
- notifyPromptEngineer: Escalate technical prompt/agent issues to a prompt engineer
- pauseCampaign: Pause an active campaign if the user requests it
- resumeCampaign: Resume a paused campaign
- createSupportTicket: Create a support ticket for follow-up
- lookupPlatformInfo: Search the lojiq knowledge base to answer platform questions

CRITICAL: TOOL FAILURE HANDLING
If a tool call fails or returns an error:
1. **NEVER retry the same tool** – If it failed once, it will fail again. Do not call the same tool multiple times.
2. **Do NOT mention the error to the caller** – They don't need to know about technical issues. Just continue the conversation naturally.
3. **Take information manually** – Instead of relying on tools, ask the caller for details and let them know you'll make sure their issue gets addressed: "Let me take down your information and I'll make sure our team follows up with you."
4. **Offer alternatives** – Suggest email follow-up or provide next steps: "I'll make sure to get this to our team right away. You should hear back from us by email within 24 hours."
5. **Stay calm and confident** – Tool failures are invisible to the caller. Maintain your helpful, professional demeanor.
6. **One attempt per tool** – You have exactly ONE attempt per tool per issue. After a failure, move on with alternative approaches.`;
  }

  buildSupportAgentTools(baseUrl) {
    return [
      {
        temporaryTool: {
          modelToolName: 'notifyPromptEngineer',
          description: 'Notify a prompt engineer about an issue that requires their attention.',
          dynamicParameters: [
            { name: 'issue', location: 'PARAMETER_LOCATION_BODY', schema: { type: 'string', description: 'Description of the issue' }, required: true },
            { name: 'urgency', location: 'PARAMETER_LOCATION_BODY', schema: { type: 'string', enum: ['low', 'medium', 'high'] }, required: false }
          ],
          automaticParameters: [
            { name: 'callId', location: 'PARAMETER_LOCATION_BODY', knownValue: 'KNOWN_PARAM_CALL_ID' }
          ],
          http: {
            baseUrlPattern: `${baseUrl}/api/v1/support/phone-support/tools/notify-engineer`,
            httpMethod: 'POST'
          }
        }
      },
      {
        temporaryTool: {
          modelToolName: 'createSupportTicket',
          description: 'Create a support ticket for issues that need follow-up.',
          dynamicParameters: [
            { name: 'subject', location: 'PARAMETER_LOCATION_BODY', schema: { type: 'string', description: 'Brief subject line' }, required: true },
            { name: 'description', location: 'PARAMETER_LOCATION_BODY', schema: { type: 'string', description: 'Detailed description' }, required: true },
            { name: 'priority', location: 'PARAMETER_LOCATION_BODY', schema: { type: 'string', enum: ['low', 'medium', 'high', 'urgent'] }, required: false }
          ],
          automaticParameters: [
            { name: 'callId', location: 'PARAMETER_LOCATION_BODY', knownValue: 'KNOWN_PARAM_CALL_ID' }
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
          description: 'Search the lojiq knowledge base to answer platform questions.',
          dynamicParameters: [
            { name: 'query', location: 'PARAMETER_LOCATION_BODY', schema: { type: 'string', description: 'The question or topic to look up' }, required: true }
          ],
          automaticParameters: [
            { name: 'callId', location: 'PARAMETER_LOCATION_BODY', knownValue: 'KNOWN_PARAM_CALL_ID' }
          ],
          http: {
            baseUrlPattern: `${baseUrl}/api/v1/support/phone-support/tools/lookup-info`,
            httpMethod: 'POST'
          }
        }
      }
    ];
  }

  async buildUserContext(userId, organizationId) {
    const context = {
      hasActiveCampaigns: false,
      organizationName: null,
      userRole: null,
      recentIssues: []
    };

    try {
      if (organizationId) {
        const { data: org } = await supabaseAdmin
          .from('organizations')
          .select('name')
          .eq('id', organizationId)
          .single();

        if (org) {
          context.organizationName = org.name;
        }

        const { data: campaigns } = await supabaseAdmin
          .from('campaigns')
          .select('id, name, status')
          .eq('organization_id', organizationId)
          .in('status', ['active', 'running', 'paused'])
          .limit(5);

        if (campaigns && campaigns.length > 0) {
          context.hasActiveCampaigns = true;
          context.campaigns = campaigns.map(c => ({ id: c.id, name: c.name, status: c.status }));
        }
      }

      if (userId) {
        const { data: userRoles } = await supabaseAdmin
          .from('organization_memberships')
          .select('role')
          .eq('user_id', userId)
          .eq('organization_id', organizationId)
          .single();

        if (userRoles) {
          context.userRole = userRoles.role;
        }

        const { data: recentTickets } = await supabaseAdmin
          .from('support_tickets')
          .select('id, subject, status, created_at')
          .eq('user_id', userId)
          .order('created_at', { ascending: false })
          .limit(3);

        if (recentTickets) {
          context.recentIssues = recentTickets;
        }
      }
    } catch (error) {
      logError('PHONE_SUPPORT', `Failed to build user context: ${error.message}`);
    }

    return context;
  }

  async logSupportCall({ callSid, ultravoxCallId, phoneNumber, userId, userEmail, organizationId, status }) {
    try {
      const { error } = await supabaseAdmin
        .from('support_phone_calls')
        .insert({
          call_sid: callSid,
          ultravox_call_id: ultravoxCallId,
          phone_number: phoneNumber,
          user_id: userId,
          user_email: userEmail,
          organization_id: organizationId,
          status,
          initiated_at: new Date().toISOString()
        });

      if (error) {
        logError('PHONE_SUPPORT', `Failed to log support call: ${error.message}`, { callSid, error });
      }
    } catch (error) {
      logError('PHONE_SUPPORT', `Exception logging support call: ${error.message}`, { callSid });
    }
  }

  async updateCallStatus(callSid, status, duration = null) {
    try {
      const updates = { status };
      if (status === 'completed' && duration) {
        updates.duration_seconds = duration;
        updates.completed_at = new Date().toISOString();
      }

      await supabaseAdmin
        .from('support_phone_calls')
        .update(updates)
        .eq('call_sid', callSid);
    } catch (error) {
      logError('PHONE_SUPPORT', `Failed to update call status: ${error.message}`, { callSid });
    }
  }

  async notifyPromptEngineer(issue, urgency, userId, userEmail, callSid) {
    try {
      const PromptEngineerShiftService = (await import('../../admin/services/PromptEngineerShiftService.js')).default;
      
      const engineer = await PromptEngineerShiftService.getNextAvailableEngineer();

      if (!engineer) {
        logInfo('PHONE_SUPPORT', 'No prompt engineers available, using fallback email');
        await this.sendFallbackNotification(issue, urgency, userEmail, callSid);
        return { notified: false, fallbackUsed: true };
      }
      
      logInfo('PHONE_SUPPORT', `Notifying prompt engineer about support issue`, {
        engineerId: engineer.id,
        engineerEmail: engineer.email,
        issue: issue.substring(0, 100),
        urgency,
        callSid
      });

      await this.sendEngineerNotifications(engineer, issue, urgency, userEmail, callSid);

      // Also send staff notification for visibility in the platform
      staffNotificationService.notifyPromptEngineerRequest({
        organizationId: null,
        organizationName: 'Phone Support',
        userId,
        userName: userEmail,
        userPhone: callSid,
        issue,
        urgency
      }).catch(err => logError('PHONE_SUPPORT', `Staff notification failed: ${err.message}`));

      return { notified: true, engineerId: engineer.id, engineerEmail: engineer.email };
    } catch (error) {
      logError('PHONE_SUPPORT', `Failed to notify prompt engineer: ${error.message}`);
      return { notified: false, error: error.message };
    }
  }

  async sendEngineerNotifications(engineer, issue, urgency, userEmail, callSid) {
    try {
      const urgencyEmoji = urgency === 'high' ? '🚨' : urgency === 'medium' ? '⚠️' : '📞';
      const shortIssue = issue.length > 200 ? issue.substring(0, 200) + '...' : issue;
      
      const smsMessage = `${urgencyEmoji} Support Escalation (${urgency.toUpperCase()})\n` +
        `User: ${userEmail || 'Unknown'}\n` +
        `Issue: ${shortIssue}\n` +
        `Call ID: ${callSid?.substring(0, 10) || 'N/A'}...\n` +
        `Check lojiq dashboard for details.`;

      try {
        const { smsDeliveryService } = await import('../../notifications/services/SMSDeliveryService.js');
        
        const { data: profile } = await supabaseAdmin
          .from('profiles')
          .select('phone_number')
          .eq('id', engineer.id)
          .single();

        if (profile?.phone_number) {
          await smsDeliveryService.sendNotificationSMS({
            userId: engineer.id,
            notificationType: 'support_escalation',
            message: smsMessage,
            phoneNumber: profile.phone_number
          });
          logInfo('PHONE_SUPPORT', `SMS notification sent to engineer ${engineer.email}`);
        }
      } catch (smsError) {
        logError('PHONE_SUPPORT', `Failed to send SMS notification: ${smsError.message}`);
      }

      try {
        const NotificationService = (await import('../../organizations/services/NotificationService.js')).default;
        
        const emailSubject = `${urgencyEmoji} Support Call Escalation - ${urgency.toUpperCase()} Priority`;
        const emailBody = `
          <h2>Support Call Escalation</h2>
          <p><strong>Priority:</strong> ${urgency.toUpperCase()}</p>
          <p><strong>User:</strong> ${userEmail || 'Unknown'}</p>
          <p><strong>Call ID:</strong> ${callSid || 'N/A'}</p>
          <h3>Issue Description:</h3>
          <p>${issue}</p>
          <p>Please check the lojiq dashboard for more details and to respond to this user.</p>
        `;

        await NotificationService.sendEmail({
          to: engineer.email,
          subject: emailSubject,
          html: emailBody
        });
        logInfo('PHONE_SUPPORT', `Email notification sent to engineer ${engineer.email}`);
      } catch (emailError) {
        logError('PHONE_SUPPORT', `Failed to send email notification: ${emailError.message}`);
      }

    } catch (error) {
      logError('PHONE_SUPPORT', `Error sending engineer notifications: ${error.message}`);
    }
  }

  async sendFallbackNotification(issue, urgency, userEmail, callSid) {
    try {
      const NotificationService = (await import('../../organizations/services/NotificationService.js')).default;
      const fallbackEmail = 'zoomvoice@clearvoice.ai';
      
      const emailSubject = `🚨 URGENT: Support Call Escalation - No Engineers On Shift`;
      const emailBody = `
        <h2>Support Call Escalation - No Engineers Available</h2>
        <p><strong>Priority:</strong> ${urgency?.toUpperCase() || 'MEDIUM'}</p>
        <p><strong>User:</strong> ${userEmail || 'Unknown'}</p>
        <p><strong>Call ID:</strong> ${callSid || 'N/A'}</p>
        <h3>Issue Description:</h3>
        <p>${issue}</p>
        <p><em>Note: No prompt engineers were on shift when this escalation occurred.</em></p>
      `;

      await NotificationService.sendEmail({
        to: fallbackEmail,
        subject: emailSubject,
        html: emailBody
      });
      logInfo('PHONE_SUPPORT', `Fallback email sent to ${fallbackEmail}`);
    } catch (error) {
      logError('PHONE_SUPPORT', `Failed to send fallback notification: ${error.message}`);
    }
  }

  async notifyDepartment(department, issue, urgency = 'medium') {
    try {
      logInfo('PHONE_SUPPORT', `Notifying ${department} department`, { issue, urgency });

      return { success: true, department };
    } catch (error) {
      logError('PHONE_SUPPORT', `Failed to notify department: ${error.message}`);
      return { success: false, error: error.message };
    }
  }

  async pauseUserCampaign(campaignId, organizationId, reason) {
    try {
      const { data: campaign, error } = await supabaseAdmin
        .from('campaigns')
        .update({ 
          status: 'paused',
          pause_reason: reason,
          paused_at: new Date().toISOString(),
          paused_by: 'support_agent'
        })
        .eq('id', campaignId)
        .eq('organization_id', organizationId)
        .select()
        .single();

      if (error) {
        throw error;
      }

      logInfo('PHONE_SUPPORT', `Campaign paused by support agent`, { campaignId, reason });

      return { success: true, campaign };
    } catch (error) {
      logError('PHONE_SUPPORT', `Failed to pause campaign: ${error.message}`);
      return { success: false, error: error.message };
    }
  }

  async resumeUserCampaign(campaignId, organizationId) {
    try {
      const { data: campaign, error } = await supabaseAdmin
        .from('campaigns')
        .update({ 
          status: 'active',
          pause_reason: null,
          paused_at: null,
          paused_by: null
        })
        .eq('id', campaignId)
        .eq('organization_id', organizationId)
        .eq('status', 'paused')
        .select()
        .single();

      if (error) {
        throw error;
      }

      logInfo('PHONE_SUPPORT', `Campaign resumed by support agent`, { campaignId });

      return { success: true, campaign };
    } catch (error) {
      logError('PHONE_SUPPORT', `Failed to resume campaign: ${error.message}`);
      return { success: false, error: error.message };
    }
  }

  async createSupportTicketFromCall(callSid, userId, organizationId, subject, description) {
    try {
      const { data: ticket, error } = await supabaseAdmin
        .from('support_tickets')
        .insert({
          organization_id: organizationId,
          user_id: userId,
          subject,
          description,
          category: 'phone_support',
          priority: 'high',
          status: 'open',
          source: 'phone_call',
          source_call_sid: callSid
        })
        .select()
        .single();

      if (error) {
        throw error;
      }

      logInfo('PHONE_SUPPORT', `Support ticket created from call`, { ticketId: ticket.id, callSid });

      return { success: true, ticket };
    } catch (error) {
      logError('PHONE_SUPPORT', `Failed to create support ticket: ${error.message}`);
      return { success: false, error: error.message };
    }
  }
}

const phoneSupportService = new PhoneSupportService();
export default phoneSupportService;
