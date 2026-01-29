/**
 * Sales Agent Tool Routes
 * 
 * Webhook endpoints for Ultravox tools used by the public-facing lojiq AI sales/support agent.
 * These tools enable the AI to capture leads, create support tickets, and send SMS follow-ups.
 */

import express from 'express';
import { createClient } from '@supabase/supabase-js';
import { logInfo, logError, logWarn } from '../../../../logger.js';
import { PortalLeadService } from '../../portal/services/PortalLeadService.js';

const router = express.Router();

const supabaseServiceRole = createClient(
    process.env.SUPABASE_URL,
    process.env.SUPABASE_SERVICE_ROLE_KEY
);

const portalLeadService = new PortalLeadService();

const SMS_TEMPLATES = {
    free_trial_signup: (name) => `Hi${name ? ` ${name}` : ''}! Thanks for calling lojiq AI. Start your FREE month of AI Receptionist here: https://app.lojiq.ai/signup?promo=FREETRIAL - No credit card required. Questions? Just call us back!`,
    demo_info: (name) => `Hi${name ? ` ${name}` : ''}! Thanks for your interest in lojiq AI. Book a personalized demo at your convenience: https://app.lojiq.ai/demo - We'd love to show you how our AI can transform your business!`,
    pricing_info: (name) => `Hi${name ? ` ${name}` : ''}! Here's our pricing info: https://app.lojiq.ai/pricing - AI Receptionist starts at just $99/mo. Plus, we're offering your first month FREE! Reply to this text with any questions.`,
    contact_info: (name) => `Hi${name ? ` ${name}` : ''}! Reach lojiq AI anytime: Email: support@lojiq.ai | Web: https://app.lojiq.ai | Our team is here to help you succeed!`
};

/**
 * Helper to get call context from Ultravox call ID
 */
async function getCallContext(ultravoxCallId) {
    if (!ultravoxCallId) return null;
    
    const { data: callLog, error } = await supabaseServiceRole
        .from('call_logs')
        .select('id, from_number, to_number, organization_id, campaign_id, receptionist_config_id')
        .eq('ultravox_call_id', ultravoxCallId)
        .single();
    
    if (error) {
        logWarn('[SalesAgentTools] Could not find call context:', { ultravoxCallId, error: error.message });
        return null;
    }
    
    return callLog;
}

/**
 * POST /api/v1/sales-agent/tools/capture-lead
 * 
 * Captures a sales lead from an inbound call.
 * Used by the public-facing AI support agent to save potential customer information.
 */
router.post('/capture-lead', async (req, res) => {
    try {
        const { ultravoxCallId, leadData } = req.body;
        
        logInfo('[SalesAgentTools] Capture lead request:', { ultravoxCallId, leadData });
        
        if (!leadData) {
            return res.status(400).json({ 
                success: false, 
                message: 'Lead data is required' 
            });
        }
        
        const callContext = await getCallContext(ultravoxCallId);
        
        const fullNotes = [];
        
        if (leadData.business_type) {
            fullNotes.push(`Business Type: ${leadData.business_type}`);
        }
        if (leadData.estimated_monthly_call_volume) {
            fullNotes.push(`Est. Monthly Call Volume: ${leadData.estimated_monthly_call_volume}`);
        }
        if (leadData.current_solution) {
            fullNotes.push(`Current Solution: ${leadData.current_solution}`);
        }
        if (leadData.pain_points) {
            fullNotes.push(`Pain Points: ${leadData.pain_points}`);
        }
        if (leadData.interest_level) {
            fullNotes.push(`Interest Level: ${leadData.interest_level.toUpperCase()}`);
        }
        if (leadData.product_interest) {
            fullNotes.push(`Product Interest: ${leadData.product_interest}`);
        }
        if (leadData.free_trial_interested) {
            fullNotes.push(`Free Trial Interested: Yes`);
        }
        if (leadData.conversation_summary) {
            fullNotes.push(`Conversation Summary: ${leadData.conversation_summary}`);
        }
        if (leadData.caller_questions) {
            fullNotes.push(`Questions Asked: ${leadData.caller_questions}`);
        }
        if (leadData.objections) {
            fullNotes.push(`Objections: ${leadData.objections}`);
        }
        if (leadData.next_steps) {
            fullNotes.push(`Next Steps: ${leadData.next_steps}`);
        }
        if (leadData.referral_source) {
            fullNotes.push(`Referral Source: ${leadData.referral_source}`);
        }
        if (ultravoxCallId) {
            fullNotes.push(`Ultravox Call ID: ${ultravoxCallId}`);
        }
        fullNotes.push(`Submitted via: Inbound Sales Call`);
        fullNotes.push(`Timestamp: ${new Date().toISOString()}`);
        
        const interestToPriority = {
            'hot': 'urgent',
            'warm': 'high',
            'cold': 'medium',
            'unknown': 'medium'
        };
        
        const portalLeadData = {
            organizationName: leadData.company_name || `${leadData.caller_name || 'Unknown'}'s Company`,
            contactName: leadData.caller_name || 'Inbound Caller',
            email: leadData.caller_email || null,
            phone: leadData.caller_phone || callContext?.from_number || null,
            stage: 'lead',
            priority: interestToPriority[leadData.interest_level] || 'high',
            source: 'Inbound Sales Call',
            notes: fullNotes.join('\n\n'),
            assignedTo: 'sales-team',
            tags: ['inbound-call', 'sales-agent', leadData.interest_level, leadData.product_interest].filter(Boolean)
        };
        
        const lead = await portalLeadService.createLead(portalLeadData);
        
        logInfo('[SalesAgentTools] Lead captured successfully:', { leadId: lead.id, priority: lead.priority });
        
        if (global.io) {
            global.io.emit('portal:new_lead', {
                lead,
                ultravoxCallId,
                source: 'inbound_sales_call'
            });
        }
        
        return res.json({
            success: true,
            message: 'Lead captured successfully',
            leadId: lead.id,
            speakableResponse: leadData.free_trial_interested 
                ? 'Perfect! I\'ve saved your information. You\'ll receive details about starting your free trial shortly.'
                : 'Great! I\'ve saved your information. Someone from our team will be in touch with you soon.'
        });
        
    } catch (error) {
        logError('[SalesAgentTools] Error in capture-lead:', error);
        return res.status(500).json({
            success: false,
            message: 'Failed to capture lead',
            speakableResponse: 'I encountered an issue, but don\'t worry - our team will follow up with you.'
        });
    }
});

/**
 * POST /api/v1/sales-agent/tools/create-support-ticket
 * 
 * Creates a support ticket from an inbound call.
 * Used when the caller has an issue that needs human attention.
 */
router.post('/create-support-ticket', async (req, res) => {
    try {
        const { ultravoxCallId, ticketData } = req.body;
        
        logInfo('[SalesAgentTools] Create support ticket request:', { ultravoxCallId, ticketData });
        
        if (!ticketData) {
            return res.status(400).json({ 
                success: false, 
                message: 'Ticket data is required' 
            });
        }
        
        const callContext = await getCallContext(ultravoxCallId);
        
        const organizationId = callContext?.organization_id || process.env.LOJIQ_INTERNAL_ORG_ID || null;
        
        const ticketRecord = {
            organization_id: organizationId,
            user_id: null,
            user_email: ticketData.caller_email || null,
            user_name: ticketData.caller_name || 'Inbound Caller',
            subject: ticketData.subject || 'Inbound Call Support Request',
            category: ticketData.category || 'general',
            priority: ticketData.priority || 'medium',
            status: 'open',
            ai_summary: `Call Source: Inbound to lojiq AI Support Line
Caller Phone: ${ticketData.caller_phone || callContext?.from_number || 'Unknown'}
Caller Name: ${ticketData.caller_name || 'Not provided'}
Caller Email: ${ticketData.caller_email || 'Not provided'}

Issue Description:
${ticketData.issue_description || 'No description provided'}

Conversation Summary:
${ticketData.conversation_summary || 'No summary available'}

Callback Preferred: ${ticketData.callback_preferred ? 'Yes' : 'No'}
${ticketData.callback_time_preference ? `Best callback time: ${ticketData.callback_time_preference}` : ''}`,
            needs_human_review: true,
            ai_handled: false
        };
        
        const { data: ticket, error } = await supabaseServiceRole
            .from('support_tickets')
            .insert(ticketRecord)
            .select()
            .single();
        
        if (error) {
            logError('[SalesAgentTools] Error creating support ticket:', error);
            return res.json({
                success: false,
                message: 'I noted your issue but encountered a problem creating the ticket. Our team will still follow up.',
                speakableResponse: 'I\'ve noted your issue. Our support team will reach out to you shortly.'
            });
        }
        
        const messageRecord = {
            ticket_id: ticket.id,
            sender_type: 'system',
            sender_id: null,
            sender_name: 'AI Support Agent',
            sender_email: 'ai-agent@lojiq.ai',
            message_text: `This ticket was created during an inbound call to the lojiq AI support line.

${ticketData.conversation_summary || ticketData.issue_description || 'Caller requested support assistance.'}`
        };
        
        await supabaseServiceRole
            .from('support_messages')
            .insert(messageRecord);
        
        logInfo('[SalesAgentTools] Support ticket created:', { ticketId: ticket.id, priority: ticket.priority });
        
        if (global.io && organizationId) {
            global.io.to(`org:${organizationId}`).emit('support:new_ticket', {
                ticket,
                ultravoxCallId,
                source: 'inbound_call'
            });
        }
        
        return res.json({
            success: true,
            message: 'Support ticket created successfully',
            ticketId: ticket.id,
            ticketNumber: ticket.id.substring(0, 8).toUpperCase(),
            speakableResponse: ticketData.callback_preferred
                ? `I've created a support ticket for you. Our team will call you back ${ticketData.callback_time_preference ? ticketData.callback_time_preference : 'as soon as possible'}. Your ticket reference is ${ticket.id.substring(0, 8).toUpperCase()}.`
                : `I've created a support ticket for you. Our team will follow up via email. Your ticket reference is ${ticket.id.substring(0, 8).toUpperCase()}.`
        });
        
    } catch (error) {
        logError('[SalesAgentTools] Error in create-support-ticket:', error);
        return res.status(500).json({
            success: false,
            message: 'Failed to create support ticket',
            speakableResponse: 'I encountered an issue creating the ticket, but our team will still follow up with you.'
        });
    }
});

/**
 * POST /api/v1/sales-agent/tools/send-sms-followup
 * 
 * Sends an SMS follow-up message to the caller.
 * Uses Telnyx for SMS delivery, controlled by LOJIQ_SUPPORT_AGENT_SMS_ENABLED flag.
 */
router.post('/send-sms-followup', async (req, res) => {
    try {
        const { ultravoxCallId, messageType, recipientPhone, recipientName, customMessage } = req.body;
        
        logInfo('[SalesAgentTools] Send SMS follow-up request:', { 
            ultravoxCallId, 
            messageType, 
            recipientPhone: recipientPhone ? `${recipientPhone.substring(0, 4)}...` : 'none',
            recipientName 
        });
        
        if (!recipientPhone) {
            return res.json({
                success: false,
                message: 'No phone number provided for SMS',
                speakableResponse: 'I wasn\'t able to send the text message because I don\'t have your phone number. Could you provide it?'
            });
        }
        
        if (!messageType) {
            return res.json({
                success: false,
                message: 'Message type is required',
                speakableResponse: 'I need to know what type of information you\'d like me to send.'
            });
        }
        
        const smsEnabled = process.env.LOJIQ_SUPPORT_AGENT_SMS_ENABLED === 'true';
        
        if (!smsEnabled) {
            logWarn('[SalesAgentTools] SMS disabled - LOJIQ_SUPPORT_AGENT_SMS_ENABLED is not true', {
                messageType,
                recipientPhone: recipientPhone?.substring(0, 4) + '...'
            });
            
            return res.json({
                success: true,
                message: 'SMS request noted (sending currently disabled)',
                queued: true,
                speakableResponse: 'I\'ve noted your request for a text message. Our team will send that information to you shortly.'
            });
        }
        
        let messageContent;
        if (messageType === 'custom' && customMessage) {
            messageContent = customMessage;
        } else if (SMS_TEMPLATES[messageType]) {
            messageContent = SMS_TEMPLATES[messageType](recipientName);
        } else {
            messageContent = SMS_TEMPLATES.free_trial_signup(recipientName);
        }
        
        const telnyxApiKey = process.env.TELNYX_API_KEY;
        const telnyxFromNumber = process.env.LOJIQ_SUPPORT_AGENT_SMS_FROM_NUMBER || process.env.TELNYX_FROM_NUMBER;
        
        if (!telnyxApiKey || !telnyxFromNumber) {
            logError('[SalesAgentTools] Telnyx not configured for SMS');
            return res.json({
                success: false,
                message: 'SMS service not configured',
                speakableResponse: 'I\'m not able to send text messages right now, but I\'ll make a note for our team to send you that information.'
            });
        }
        
        try {
            const response = await fetch('https://api.telnyx.com/v2/messages', {
                method: 'POST',
                headers: {
                    'Authorization': `Bearer ${telnyxApiKey}`,
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    from: telnyxFromNumber,
                    to: recipientPhone,
                    text: messageContent
                })
            });
            
            const result = await response.json();
            
            if (!response.ok) {
                throw new Error(result.errors?.[0]?.detail || 'SMS send failed');
            }
            
            logInfo('[SalesAgentTools] SMS sent successfully:', { 
                messageId: result.data?.id,
                to: recipientPhone.substring(0, 4) + '...',
                messageType
            });
            
            return res.json({
                success: true,
                message: 'SMS sent successfully',
                messageId: result.data?.id,
                speakableResponse: `I've sent you a text message with the ${messageType.replace(/_/g, ' ')} information. You should receive it in just a moment.`
            });
            
        } catch (smsError) {
            logError('[SalesAgentTools] Telnyx SMS error:', smsError);
            return res.json({
                success: false,
                message: 'Failed to send SMS',
                speakableResponse: 'I wasn\'t able to send the text message right now. Our team will follow up with that information via email instead.'
            });
        }
        
    } catch (error) {
        logError('[SalesAgentTools] Error in send-sms-followup:', error);
        return res.status(500).json({
            success: false,
            message: 'Failed to process SMS request',
            speakableResponse: 'I encountered an issue with the text message. Our team will make sure you receive the information.'
        });
    }
});

export default router;
