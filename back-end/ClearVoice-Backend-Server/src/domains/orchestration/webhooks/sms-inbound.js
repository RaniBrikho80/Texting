import express from 'express';
import twilio from 'twilio';
import { logInfo, logError, logWarn } from '../../../shared/logger.js';
import SMSSubAgentHandler from '../handlers/SMSSubAgentHandler.js';
import { createClient } from '@supabase/supabase-js';

const router = express.Router();
const MessagingResponse = twilio.twiml.MessagingResponse;

const supabase = createClient(
    process.env.SUPABASE_URL,
    process.env.SUPABASE_SERVICE_ROLE_KEY,
    {
        auth: {
            autoRefreshToken: false,
            persistSession: false
        }
    }
);

function validateTwilioSignature(signature, url, params) {
    const authToken = process.env.TWILIO_AUTH_TOKEN;
    if (!authToken) {
        logWarn('OrchestrationSMS', 'Twilio auth token not configured - skipping signature validation');
        return true;
    }
    
    return twilio.validateRequest(authToken, signature, url, params);
}

router.post('/inbound', express.urlencoded({ extended: false }), async (req, res) => {
    try {
        const twilioSignature = req.headers['x-twilio-signature'];
        const url = `${req.protocol}://${req.get('host')}${req.originalUrl}`;
        
        const isValidSignature = validateTwilioSignature(
            twilioSignature,
            url,
            req.body
        );

        if (!isValidSignature) {
            logError('OrchestrationSMS', 'Invalid Twilio signature - request rejected', {
                url,
                hasSignature: !!twilioSignature
            });
            return res.status(403).send('Forbidden');
        }

        const { From, To, Body, MessageSid, MessagingServiceSid } = req.body;

        logInfo('OrchestrationSMS', 'Inbound SMS received for orchestration', {
            from: From,
            to: To,
            messageSid: MessageSid,
            bodyPreview: Body ? Body.substring(0, 50) : ''
        });

        const phoneNumber = From;
        const didNumber = To;

        const { data: didRecord, error: didError } = await supabase
            .from('dids')
            .select('organization_id')
            .eq('phone_number', didNumber)
            .maybeSingle();

        if (didError || !didRecord) {
            logWarn('OrchestrationSMS', 'DID not found for orchestration SMS', {
                did: didNumber,
                phone: phoneNumber
            });
            const twiml = new MessagingResponse();
            return res.type('text/xml').send(twiml.toString());
        }

        const { data: conversations, error: convError } = await supabase
            .from('agent_conversations')
            .select('id, agent_id, metadata, status')
            .eq('lead_phone', phoneNumber)
            .eq('organization_id', didRecord.organization_id)
            .eq('channel', 'sms')
            .order('created_at', { ascending: false })
            .limit(5);

        if (convError) {
            logError('OrchestrationSMS', 'Error looking up orchestration conversation', {
                error: convError.message,
                phoneNumber
            });
            const twiml = new MessagingResponse();
            return res.type('text/xml').send(twiml.toString());
        }

        if (!conversations || conversations.length === 0) {
            logInfo('OrchestrationSMS', 'No existing conversation found - attempting to create new conversation', {
                phoneNumber,
                didNumber,
                organizationId: didRecord.organization_id
            });

            const { data: orchestratedAgent, error: agentError } = await supabase
                .from('orchestrated_ai_agents')
                .select('id, agent_id, agent_name, channels')
                .eq('organization_id', didRecord.organization_id)
                .eq('orchestration_enabled', true)
                .contains('channels', '{sms}')
                .order('created_at', { ascending: false })
                .limit(1)
                .maybeSingle();

            if (agentError || !orchestratedAgent) {
                logWarn('OrchestrationSMS', 'No orchestrated SMS agent configured for organization - cannot create conversation', {
                    organizationId: didRecord.organization_id,
                    phoneNumber,
                    error: agentError?.message
                });
                const twiml = new MessagingResponse();
                return res.type('text/xml').send(twiml.toString());
            }

            logInfo('OrchestrationSMS', 'Creating new orchestration conversation for inbound SMS', {
                masterAgentId: orchestratedAgent.id,
                agentName: orchestratedAgent.agent_name,
                phoneNumber,
                organizationId: didRecord.organization_id
            });

            const { default: MasterAgentOrchestrator } = await import('../services/MasterAgentOrchestrator.js');

            let leadId = null;
            try {
                leadId = await MasterAgentOrchestrator.resolveLeadFromContact(
                    didRecord.organization_id,
                    phoneNumber,
                    null
                );
            } catch (error) {
                logInfo('OrchestrationSMS', 'Lead not found, creating new lead', {
                    phoneNumber,
                    organizationId: didRecord.organization_id
                });
            }

            if (!leadId) {
                const { data: newLead, error: leadCreateError } = await supabase
                    .from('portal_leads')
                    .insert({
                        organization_id: didRecord.organization_id,
                        phone: phoneNumber,
                        contact_name: `SMS Lead ${phoneNumber}`,
                        source: 'orchestration_inbound_sms',
                        stage: 'new',
                        metadata: {
                            first_contact_channel: 'sms',
                            first_message: Body,
                            did_number: didNumber
                        }
                    })
                    .select('id')
                    .single();

                if (leadCreateError) {
                    logError('OrchestrationSMS', 'Failed to create lead for first-touch SMS', {
                        error: leadCreateError.message,
                        phoneNumber
                    });
                    const twiml = new MessagingResponse();
                    return res.type('text/xml').send(twiml.toString());
                }

                leadId = newLead.id;
                logInfo('OrchestrationSMS', 'New lead created', {
                    leadId,
                    phoneNumber
                });
            }

            const spawnResult = await MasterAgentOrchestrator.spawnSubAgent({
                masterAgentId: orchestratedAgent.id,
                leadId: leadId,
                channel: 'sms',
                contactInfo: {
                    phone: phoneNumber
                },
                conversationMetadata: {
                    did_number: didNumber,
                    first_message: Body,
                    created_from: 'inbound_sms_webhook',
                    twilio_messaging_service_sid: MessagingServiceSid
                }
            });

            logInfo('OrchestrationSMS', 'Sub-agent spawned for new conversation, routing to SMSSubAgentHandler', {
                conversationId: spawnResult.conversationId,
                agentId: orchestratedAgent.id,
                leadId: spawnResult.conversation.lead_id
            });

            await SMSSubAgentHandler.handleIncomingMessage({
                conversationId: spawnResult.conversationId,
                messageText: Body,
                metadata: {
                    from: From,
                    to: To,
                    messageSid: MessageSid,
                    messagingServiceSid: MessagingServiceSid,
                    first_touch: true
                }
            });

            logInfo('OrchestrationSMS', 'First-touch SMS orchestration successful', {
                conversationId: spawnResult.conversationId,
                leadId: spawnResult.conversation.lead_id
            });

            const twiml = new MessagingResponse();
            return res.type('text/xml').send(twiml.toString());
        }

        let activeConversation = conversations.find(c => c.status === 'active');

        if (conversations.length > 1 && conversations.filter(c => c.status === 'active').length > 1) {
            logWarn('OrchestrationSMS', 'Multiple active conversations found for phone number - using most recent, closing others', {
                phoneNumber,
                activeCount: conversations.filter(c => c.status === 'active').length
            });

            const activeConversations = conversations.filter(c => c.status === 'active');
            const mostRecent = activeConversations[0];
            const othersToClose = activeConversations.slice(1);

            for (const conv of othersToClose) {
                await supabase
                    .from('agent_conversations')
                    .update({ status: 'completed', updated_at: new Date().toISOString() })
                    .eq('id', conv.id);
                
                logInfo('OrchestrationSMS', 'Closed duplicate active conversation', {
                    conversationId: conv.id,
                    phoneNumber
                });
            }

            activeConversation = mostRecent;
        }

        if (!activeConversation) {
            const mostRecent = conversations[0];
            
            logInfo('OrchestrationSMS', 'No active conversation, reactivating most recent conversation', {
                conversationId: mostRecent.id,
                previousStatus: mostRecent.status,
                phoneNumber
            });

            await supabase
                .from('agent_conversations')
                .update({ 
                    status: 'active',
                    updated_at: new Date().toISOString()
                })
                .eq('id', mostRecent.id);

            activeConversation = { ...mostRecent, status: 'active' };
        }

        const existingConversation = activeConversation;

        logInfo('OrchestrationSMS', 'Routing to SMSSubAgentHandler', {
            conversationId: existingConversation.id,
            agentId: existingConversation.agent_id
        });

        await SMSSubAgentHandler.handleIncomingMessage({
            conversationId: existingConversation.id,
            messageText: Body,
            metadata: {
                from: From,
                to: To,
                messageSid: MessageSid,
                messagingServiceSid: MessagingServiceSid
            }
        });

        logInfo('OrchestrationSMS', 'SMS orchestration successful', {
            conversationId: existingConversation.id
        });

        const twiml = new MessagingResponse();
        res.type('text/xml').send(twiml.toString());

    } catch (error) {
        logError('OrchestrationSMS', 'Error processing orchestration SMS', {
            error: error.message,
            stack: error.stack,
            body: req.body
        });

        const twiml = new MessagingResponse();
        res.type('text/xml').send(twiml.toString());
    }
});

export default router;
