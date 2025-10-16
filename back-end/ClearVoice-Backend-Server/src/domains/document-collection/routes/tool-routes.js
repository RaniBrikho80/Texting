import express from 'express';
import { createClient } from '@supabase/supabase-js';
import { getTwilioClientForOrganization } from '../../telephony/services/dids.js';

const router = express.Router();

const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

const supabaseServiceRole = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

/**
 * POST /api/v1/document-collection/tools/send_document_link
 * Ultravox tool endpoint - sends document upload link via SMS
 * Called by AI agent during conversation
 */
router.post('/send_document_link', async (req, res) => {
  try {
    const { phoneNumber, uploadUrl, contactName, documentType, requestId } = req.body;

    console.log('[DocumentTool] send_document_link called:', {
      phoneNumber,
      contactName,
      documentType,
      requestId,
      hasUploadUrl: !!uploadUrl
    });

    // Validate required parameters
    if (!phoneNumber || !uploadUrl || !contactName || !documentType) {
      return res.status(400).json({
        error: 'Missing required parameters',
        message: 'phoneNumber, uploadUrl, contactName, and documentType are required'
      });
    }

    // If requestId provided, fetch the request to get organization
    let organizationId = null;
    let twilioPhoneNumber = null;
    
    if (requestId) {
      const { data: request, error } = await supabaseServiceRole
        .from('document_requests')
        .select('organization_id, phone_number')
        .eq('id', requestId)
        .single();

      if (!error && request) {
        organizationId = request.organization_id;
      }
    }

    // If no organizationId from requestId, try to extract from uploadUrl
    if (!organizationId) {
      // Upload URL format: /upload/{token}
      // We need to look up the token in the database
      const tokenMatch = uploadUrl.match(/\/upload\/([a-f0-9]+)/i);
      if (tokenMatch) {
        const token = tokenMatch[1];
        const { data: request, error } = await supabaseServiceRole
          .from('document_requests')
          .select('organization_id, id')
          .eq('upload_token', token)
          .single();

        if (!error && request) {
          organizationId = request.organization_id;
          requestId = request.id;
        }
      }
    }

    if (!organizationId) {
      console.error('[DocumentTool] Could not determine organization ID');
      return res.status(400).json({
        error: 'Could not determine organization',
        message: 'Unable to identify organization from request'
      });
    }

    // Get Twilio client for organization
    const twilioClient = await getTwilioClientForOrganization(organizationId);
    
    if (!twilioClient || !twilioClient.client) {
      console.error('[DocumentTool] No Twilio client for organization:', organizationId);
      return res.status(500).json({
        error: 'SMS service unavailable',
        message: 'Could not send SMS - Twilio not configured for organization'
      });
    }

    twilioPhoneNumber = twilioClient.phoneNumber;

    // Compose SMS message
    const smsMessage = `Hi ${contactName}! You can securely upload your ${documentType} here: ${uploadUrl}\n\nThis link is valid for 30 days. If you have questions, please contact us directly.`;

    console.log('[DocumentTool] Sending SMS:', {
      from: twilioPhoneNumber,
      to: phoneNumber,
      messageLength: smsMessage.length
    });

    // Send SMS via Twilio
    const message = await twilioClient.client.messages.create({
      from: twilioPhoneNumber,
      to: phoneNumber,
      body: smsMessage
    });

    console.log('[DocumentTool] SMS sent successfully:', {
      messageSid: message.sid,
      status: message.status
    });

    // Log the interaction in document_collection_calls table
    if (requestId) {
      await supabaseServiceRole
        .from('document_collection_calls')
        .insert({
          request_id: requestId,
          interaction_type: 'sms',
          sms_id: message.sid,
          sms_status: message.status,
          sms_body: smsMessage,
          outcome: 'link_sent'
        });

      // Update request status to awaiting_upload
      await supabaseServiceRole
        .from('document_requests')
        .update({ 
          status: 'awaiting_upload',
          last_contact_at: new Date().toISOString(),
          total_sms_attempts: supabaseServiceRole.raw('total_sms_attempts + 1')
        })
        .eq('id', requestId);

      // Log activity
      await supabaseServiceRole
        .from('document_collection_activity_log')
        .insert({
          request_id: requestId,
          activity_type: 'sms_sent',
          activity_description: `SMS with upload link sent to ${phoneNumber}`,
          performed_by_type: 'ai_agent',
          metadata: {
            sms_id: message.sid,
            phone_number: phoneNumber,
            document_type: documentType
          }
        });
    }

    // Return success response for Ultravox
    res.json({
      success: true,
      messageSid: message.sid,
      status: message.status,
      message: `Upload link sent successfully to ${phoneNumber}`
    });

  } catch (error) {
    console.error('[DocumentTool] send_document_link error:', error);
    
    res.status(500).json({
      error: 'Failed to send SMS',
      message: error.message || 'An unexpected error occurred'
    });
  }
});

/**
 * POST /api/v1/document-collection/tools/log_call_outcome
 * Ultravox tool endpoint - logs call outcome and conversation summary
 * Called at end of AI agent call
 */
router.post('/log_call_outcome', async (req, res) => {
  try {
    const { 
      requestId, 
      callId, 
      ultravoxCallId,
      outcome, 
      conversationSummary, 
      nextAction,
      callDuration,
      transcript
    } = req.body;

    console.log('[DocumentTool] log_call_outcome called:', {
      requestId,
      callId,
      outcome
    });

    if (!requestId || !outcome) {
      return res.status(400).json({
        error: 'Missing required parameters',
        message: 'requestId and outcome are required'
      });
    }

    // Log the call in document_collection_calls table
    await supabaseServiceRole
      .from('document_collection_calls')
      .insert({
        request_id: requestId,
        interaction_type: 'call',
        call_id: callId,
        ultravox_call_id: ultravoxCallId,
        call_duration: callDuration,
        call_status: 'completed',
        transcript,
        outcome,
        conversation_summary: conversationSummary,
        next_action: nextAction
      });

    // Update request
    await supabaseServiceRole
      .from('document_requests')
      .update({ 
        last_contact_at: new Date().toISOString(),
        total_call_attempts: supabaseServiceRole.raw('total_call_attempts + 1')
      })
      .eq('id', requestId);

    // Log activity
    await supabaseServiceRole
      .from('document_collection_activity_log')
      .insert({
        request_id: requestId,
        activity_type: 'call_made',
        activity_description: `AI agent call completed: ${outcome}`,
        performed_by_type: 'ai_agent',
        metadata: {
          call_id: callId,
          ultravox_call_id: ultravoxCallId,
          outcome,
          duration: callDuration
        }
      });

    res.json({
      success: true,
      message: 'Call outcome logged successfully'
    });

  } catch (error) {
    console.error('[DocumentTool] log_call_outcome error:', error);
    
    res.status(500).json({
      error: 'Failed to log call outcome',
      message: error.message || 'An unexpected error occurred'
    });
  }
});

export default router;
