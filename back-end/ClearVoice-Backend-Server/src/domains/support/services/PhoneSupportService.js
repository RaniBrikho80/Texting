import { createClient } from '@supabase/supabase-js';
import twilio from 'twilio';
import { logInfo, logError } from '../../../shared/logger.js';

const supabaseAdmin = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
);

class PhoneSupportService {
  constructor() {
    this.twilioClient = null;
    this.fromNumber = null;
    this.supabaseAdmin = supabaseAdmin;
    this.initializeTwilio();
  }

  getSupabaseAdmin() {
    return this.supabaseAdmin;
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

  initializeTwilio() {
    try {
      const accountSid = process.env.TWILIO_ACCOUNT_SID;
      const authToken = process.env.TWILIO_AUTH_TOKEN;
      this.fromNumber = process.env.LOJIQ_SUPPORT_PHONE_NUMBER || process.env.TWILIO_PHONE_NUMBER;

      if (accountSid && authToken) {
        this.twilioClient = twilio(accountSid, authToken);
        logInfo('PHONE_SUPPORT', 'PhoneSupportService initialized successfully');
      } else {
        logError('PHONE_SUPPORT', 'Missing Twilio credentials for PhoneSupportService');
      }
    } catch (error) {
      logError('PHONE_SUPPORT', `Failed to initialize PhoneSupportService: ${error.message}`);
    }
  }

  async initiateCallToUser({ phoneNumber, userId, userEmail, organizationId, toolSecret }) {
    if (!this.twilioClient) {
      throw new Error('Phone support service not configured');
    }

    if (!phoneNumber) {
      throw new Error('Phone number is required');
    }

    if (!toolSecret) {
      throw new Error('Tool secret is required for security');
    }

    try {
      logInfo('PHONE_SUPPORT', `Initiating support call to ${phoneNumber}`, {
        userId,
        userEmail,
        organizationId
      });

      const baseUrl = process.env.PUBLIC_BASE_URL || `https://${process.env.REPLIT_DEV_DOMAIN}`;
      const callbackUrl = `${baseUrl}/api/v1/support/phone-support/twiml`;

      const userContext = await this.buildUserContext(userId, organizationId);
      userContext.toolSecret = toolSecret;

      const call = await this.twilioClient.calls.create({
        to: phoneNumber,
        from: this.fromNumber,
        url: `${callbackUrl}?userId=${encodeURIComponent(userId || '')}&userEmail=${encodeURIComponent(userEmail || '')}&organizationId=${encodeURIComponent(organizationId || '')}&context=${encodeURIComponent(JSON.stringify(userContext))}`,
        statusCallback: `${baseUrl}/api/v1/support/phone-support/status`,
        statusCallbackEvent: ['initiated', 'ringing', 'answered', 'completed', 'busy', 'failed', 'no-answer', 'canceled'],
        statusCallbackMethod: 'POST'
      });

      await this.logSupportCall({
        callSid: call.sid,
        phoneNumber,
        userId,
        userEmail,
        organizationId,
        toolSecret,
        status: 'initiated'
      });

      logInfo('PHONE_SUPPORT', `Support call initiated successfully`, {
        callSid: call.sid,
        to: phoneNumber
      });

      return {
        success: true,
        callSid: call.sid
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

  async logSupportCall({ callSid, phoneNumber, userId, userEmail, organizationId, toolSecret, status }) {
    try {
      const { error } = await supabaseAdmin
        .from('support_phone_calls')
        .insert({
          call_sid: callSid,
          phone_number: phoneNumber,
          user_id: userId,
          user_email: userEmail,
          organization_id: organizationId,
          tool_secret: toolSecret,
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

  async notifyPromptEngineer(issue, userId, userEmail, callSid) {
    try {
      const { data: onShiftEngineers } = await supabaseAdmin
        .from('users')
        .select('id, email, full_name')
        .eq('system_role', 'prompt_engineer')
        .eq('on_shift', true);

      if (!onShiftEngineers || onShiftEngineers.length === 0) {
        logInfo('PHONE_SUPPORT', 'No on-shift prompt engineers found, using fallback');
        return { notified: false, fallbackUsed: true };
      }

      const engineer = onShiftEngineers[0];
      
      logInfo('PHONE_SUPPORT', `Notifying prompt engineer about support issue`, {
        engineerId: engineer.id,
        issue: issue.substring(0, 100),
        callSid
      });

      return { notified: true, engineerId: engineer.id, engineerEmail: engineer.email };
    } catch (error) {
      logError('PHONE_SUPPORT', `Failed to notify prompt engineer: ${error.message}`);
      return { notified: false, error: error.message };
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
