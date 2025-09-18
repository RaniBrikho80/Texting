import { createClient } from '@supabase/supabase-js';
import { getTwilioClientForOrganization } from '../../telephony/services/dids.js';

/**
 * Portal SMS Service
 * Handles all SMS-related operations for the Client Success Portal
 */
export class PortalSmsService {
    constructor() {
        this.supabase = createClient(
            process.env.SUPABASE_URL,
            process.env.SUPABASE_SERVICE_ROLE_KEY,
            {
                auth: {
                    autoRefreshToken: false,
                    persistSession: false
                }
            }
        );
    }

    /**
     * Get user's organization ID
     * @param {string} userId - User ID
     * @returns {Promise<string>} Organization ID
     */
    async getUserOrganization(userId) {
        // Client Success Portal doesn't need organization scoping
        // Validate user exists but don't restrict by organization
        const { data: userData, error } = await this.supabase
            .from('users')
            .select('id, system_role')
            .eq('id', userId)
            .single();

        if (error || !userData) {
            throw new Error(`User not found: ${error?.message || 'User does not exist'}`);
        }

        return null; // No organization restriction needed
    }

    /**
     * Get SMS conversation history for a lead
     * @param {string} leadId - Lead ID
     * @param {string} userId - User ID making the request
     * @returns {Promise<Array>} Array of SMS messages in required format
     */
    async getSMSMessagesForLead(leadId, userId) {
        try {
            // Get user's organization
            const organizationId = await this.getUserOrganization(userId);

            // Verify lead belongs to the organization
            const { data: lead, error: leadError } = await this.supabase
                .from('portal_leads')
                .select('id, phone_number')
                .eq('id', leadId)
                .eq('organization_id', organizationId)
                .single();

            if (leadError || !lead) {
                throw new Error(`Lead not found or access denied: ${leadError?.message || 'Lead not found'}`);
            }

            // Get SMS messages for this lead
            const { data: messages, error: messagesError } = await this.supabase
                .from('portal_sms_messages')
                .select(`
                    id,
                    message_text,
                    created_at,
                    direction,
                    status,
                    from_number,
                    to_number
                `)
                .eq('lead_id', leadId)
                .order('created_at', { ascending: true });

            if (messagesError) {
                throw new Error(`Failed to retrieve messages: ${messagesError.message}`);
            }

            // Mark messages as read when retrieved
            await this.markMessagesAsRead(leadId, userId);

            // Transform to required format
            return (messages || []).map(msg => ({
                id: msg.id,
                text: msg.message_text,
                timestamp: msg.created_at,
                fromClient: msg.direction === 'inbound', // true if from client (inbound), false if from CSM (outbound)
                status: msg.direction === 'outbound' ? (msg.status || 'sent') : undefined
            }));

        } catch (error) {
            console.error(`[PortalSmsService] Error getting SMS messages for lead ${leadId}:`, error);
            throw error;
        }
    }

    /**
     * Send SMS message to a lead
     * @param {string} leadId - Lead ID
     * @param {string} message - Message text
     * @param {string} userId - User ID sending the message
     * @returns {Promise<Object>} Sent message in required format
     */
    async sendSMSMessage(leadId, message, userId) {
        try {
            // Get user's organization
            const organizationId = await this.getUserOrganization(userId);

            // Verify lead belongs to the organization and get phone number
            const { data: lead, error: leadError } = await this.supabase
                .from('portal_leads')
                .select('id, phone_number, organization_id')
                .eq('id', leadId)
                .eq('organization_id', organizationId)
                .single();

            if (leadError || !lead) {
                throw new Error(`Lead not found or access denied: ${leadError?.message || 'Lead not found'}`);
            }

            if (!lead.phone_number) {
                throw new Error('Lead does not have a phone number');
            }

            // Get organization's Twilio client and phone number
            const twilioClient = await getTwilioClientForOrganization(organizationId);
            
            // Get organization's phone number for sending SMS
            const { data: orgData, error: orgError } = await this.supabase
                .from('organizations')
                .select('twilio_phone_number')
                .eq('id', organizationId)
                .single();

            if (orgError || !orgData?.twilio_phone_number) {
                throw new Error(`Organization phone number not configured: ${orgError?.message || 'No phone number found'}`);
            }

            let twilioMessageSid = null;
            let messageStatus = 'sending';

            try {
                // Send SMS via Twilio
                const twilioMessage = await twilioClient.messages.create({
                    body: message,
                    from: orgData.twilio_phone_number,
                    to: lead.phone_number
                });

                twilioMessageSid = twilioMessage.sid;
                messageStatus = twilioMessage.status || 'sent';
                console.log(`[PortalSmsService] SMS sent successfully via Twilio: ${twilioMessageSid}`);
            } catch (twilioError) {
                console.error(`[PortalSmsService] Twilio SMS send failed:`, twilioError);
                messageStatus = 'failed';
                // Continue to store the message even if Twilio failed
            }

            // Store message in database
            const { data: smsMessage, error: storeError } = await this.supabase
                .from('portal_sms_messages')
                .insert({
                    lead_id: leadId,
                    organization_id: organizationId,
                    message_text: message,
                    direction: 'outbound',
                    status: messageStatus,
                    from_number: orgData.twilio_phone_number,
                    to_number: lead.phone_number,
                    twilio_message_sid: twilioMessageSid,
                    sent_by: userId,
                    created_at: new Date().toISOString()
                })
                .select()
                .single();

            if (storeError) {
                throw new Error(`Failed to store message: ${storeError.message}`);
            }

            // Return in required format
            return {
                id: smsMessage.id,
                text: smsMessage.message_text,
                timestamp: smsMessage.created_at,
                fromClient: false, // Outbound message from CSM
                status: messageStatus
            };

        } catch (error) {
            console.error(`[PortalSmsService] Error sending SMS to lead ${leadId}:`, error);
            throw error;
        }
    }

    /**
     * Mark messages as read when retrieved
     * @param {string} leadId - Lead ID
     * @param {string} userId - User ID who read the messages
     * @returns {Promise<void>}
     */
    async markMessagesAsRead(leadId, userId) {
        try {
            // Update unread messages to mark them as read
            const { error } = await this.supabase
                .from('portal_sms_messages')
                .update({
                    read_at: new Date().toISOString(),
                    read_by: userId
                })
                .eq('lead_id', leadId)
                .is('read_at', null);

            if (error) {
                console.error(`[PortalSmsService] Error marking messages as read:`, error);
                // Don't throw here, as this is not critical for the main operation
            }
        } catch (error) {
            console.error(`[PortalSmsService] Error in markMessagesAsRead:`, error);
            // Don't throw here, as this is not critical for the main operation
        }
    }
}

export default PortalSmsService;