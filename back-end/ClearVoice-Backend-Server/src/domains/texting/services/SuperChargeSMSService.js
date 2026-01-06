import { createClient } from '@supabase/supabase-js';
import { logInfo, logError, logWarn, logDebug } from '../../../shared/logger.js';
import DNCService from './DNCService.js';
import MessageQueueService from './MessageQueueService.js';
import ConversationService from './ConversationService.js';

const supabase = createClient(
    process.env.SUPABASE_URL,
    process.env.SUPABASE_SERVICE_ROLE_KEY
);

const RANDOM_NAMES = [
    'Sarah', 'Michael', 'Emma', 'David', 'Jessica', 'James', 'Ashley', 'Robert',
    'Jennifer', 'Daniel', 'Amanda', 'Matthew', 'Melissa', 'Christopher', 'Nicole',
    'Joshua', 'Stephanie', 'Andrew', 'Rachel', 'Kevin', 'Lauren', 'Brian', 'Brittany'
];

class SuperChargeSMSService {
    
    /**
     * Process call outcome and send AI-generated SMS if voicemail detected
     * Called from Ultravox call completion webhook
     * 
     * @param {Object} callData - Call record from database
     * @param {string} transcript - Full call transcript
     * @param {string} summary - Call summary
     * @param {number} durationSeconds - Call duration
     * @returns {Promise<Object>} Result with success status and details
     */
    async processCallOutcome(callData, transcript = '', summary = '', durationSeconds = 0) {
        try {
            const { id: callId, campaign_id, organization_id, to_number, metadata } = callData;

            if (!campaign_id) {
                logDebug('SuperChargeSMS', 'Call not associated with campaign, skipping SMS', {
                    callId
                });
                return { success: false, reason: 'no_campaign' };
            }

            // Get campaign SuperCharge settings
            const { data: campaign, error: campaignError } = await supabase
                .from('campaigns')
                .select('id, name, sms_on_voicemail_enabled, sms_template, sms_ai_instructions, sms_generation_mode, organization_id')
                .eq('id', campaign_id)
                .single();

            if (campaignError || !campaign) {
                logError('SuperChargeSMS', 'Failed to fetch campaign', {
                    error: campaignError?.message,
                    campaignId: campaign_id
                });
                return { success: false, reason: 'campaign_not_found' };
            }

            // Check if SuperCharge SMS is enabled for this campaign
            if (!campaign.sms_on_voicemail_enabled) {
                logDebug('SuperChargeSMS', 'SuperCharge SMS not enabled for campaign', {
                    campaignId: campaign_id
                });
                return { success: false, reason: 'supercharge_disabled' };
            }

            // Validate SMS configuration based on generation mode
            const generationMode = campaign.sms_generation_mode || 'template';
            
            if (generationMode === 'template' && !campaign.sms_template) {
                logWarn('SuperChargeSMS', 'Template mode requires sms_template', {
                    campaignId: campaign_id
                });
                return { success: false, reason: 'missing_template' };
            }

            if (!campaign.sms_ai_instructions) {
                logWarn('SuperChargeSMS', 'SuperCharge requires AI instructions', {
                    campaignId: campaign_id
                });
                return { success: false, reason: 'missing_instructions' };
            }

            // Derive call outcome to detect voicemail
            const callOutcome = this.deriveCallOutcome(transcript, summary, durationSeconds, metadata);

            logInfo('SuperChargeSMS', 'Call outcome derived', {
                callId,
                outcome: callOutcome,
                duration: durationSeconds
            });

            // Update call record with derived outcome
            await supabase
                .from('calls')
                .update({ call_outcome: callOutcome })
                .eq('id', callId);

            // Only trigger SMS for voicemail
            if (callOutcome !== 'voicemail') {
                logDebug('SuperChargeSMS', 'Call outcome not voicemail, skipping SMS', {
                    callId,
                    outcome: callOutcome
                });
                return { success: false, reason: 'not_voicemail' };
            }

            // Extract phone number
            const phoneNumber = to_number || metadata?.phone_number || metadata?.phoneNumber;
            if (!phoneNumber) {
                logError('SuperChargeSMS', 'No phone number found for call', { callId });
                return { success: false, reason: 'no_phone_number' };
            }

            // Check DNC before proceeding
            const isOnDNC = await DNCService.isOnDNC(organization_id, phoneNumber);
            if (isOnDNC) {
                logWarn('SuperChargeSMS', 'Phone on DNC list, skipping SuperCharge SMS', {
                    callId,
                    phone: phoneNumber
                });
                return { success: false, reason: 'phone_on_dnc' };
            }

            // Check A2P registration
            const { data: a2pReg } = await supabase
                .from('a2p_registrations')
                .select('id, status, brand_status, campaign_status, twilio_brand_sid, twilio_campaign_sid')
                .eq('organization_id', organization_id)
                .eq('status', 'approved')
                .maybeSingle();

            if (!a2pReg || a2pReg.brand_status !== 'approved' || a2pReg.campaign_status !== 'approved') {
                logWarn('SuperChargeSMS', 'No approved A2P registration, skipping SMS', {
                    callId,
                    organizationId: organization_id
                });
                return { success: false, reason: 'no_a2p_registration' };
            }

            // Generate SMS based on mode
            let smsMessage;

            if (generationMode === 'template') {
                smsMessage = await this.generateTemplateBasedSMS({
                    template: campaign.sms_template,
                    ai_instructions: campaign.sms_ai_instructions,
                    campaign_name: campaign.name
                });
            } else {
                // AI Generation mode - fully generate new message
                smsMessage = await this.generateAISMS({
                    campaign_name: campaign.name,
                    ai_instructions: campaign.sms_ai_instructions
                });
            }

            // Get or create conversation
            const conversationService = new ConversationService();
            const conversation = await conversationService.getOrCreateConversation(
                organization_id,
                campaign_id,
                phoneNumber
            );

            // Enqueue the SMS for sending
            const messageSent = await MessageQueueService.enqueueMessage(
                organization_id,
                conversation.id,
                smsMessage,
                {
                    priority: 8,
                    source: 'supercharge_voicemail',
                    call_id: callId,
                    campaign_id: campaign_id,
                    is_ai_generated: true
                }
            );

            if (messageSent.success) {
                logInfo('SuperChargeSMS', `✅ SuperCharge SMS sent for voicemail call ${callId}`, {
                    conversationId: conversation.id,
                    phone: phoneNumber.substring(0, 6) + '...',
                    messageLength: smsMessage.length
                });

                return {
                    success: true,
                    conversationId: conversation.id,
                    messageId: messageSent.messageId,
                    message: smsMessage
                };
            } else {
                logError('SuperChargeSMS', 'Failed to send SuperCharge SMS', {
                    callId,
                    error: messageSent.error
                });
                return { success: false, reason: 'send_failed', error: messageSent.error };
            }

        } catch (error) {
            logError('SuperChargeSMS', 'Error processing SuperCharge SMS', {
                error: error.message,
                callId: callData?.id
            });
            return { success: false, reason: 'processing_error', error: error.message };
        }
    }

    /**
     * Generate template-based SMS with AI personalization
     * Uses template with variables, then AI personalizes it
     * 
     * @param {Object} params - Parameters
     * @param {string} params.template - SMS template with variables
     * @param {string} params.ai_instructions - AI instructions for personalization
     * @param {string} params.campaign_name - Campaign name for {{campaign_topic}}
     * @returns {Promise<string>} Generated SMS message
     */
    async generateTemplateBasedSMS({ template, ai_instructions, campaign_name }) {
        try {
            // Replace template variables
            let processedTemplate = template;
            
            // {{Random_Name}} - Pick random name
            if (processedTemplate.includes('{{Random_Name}}')) {
                const randomName = RANDOM_NAMES[Math.floor(Math.random() * RANDOM_NAMES.length)];
                processedTemplate = processedTemplate.replace(/\{\{Random_Name\}\}/g, randomName);
            }
            
            // {{campaign_topic}} - Campaign name
            if (processedTemplate.includes('{{campaign_topic}}')) {
                processedTemplate = processedTemplate.replace(/\{\{campaign_topic\}\}/g, campaign_name);
            }

            // Use OpenRouter with Gemini 2.0 Flash for AI personalization
            const systemPrompt = `You are an expert SMS copywriter. Your goal is to personalize SMS messages while keeping them natural, conversational, and under 160 characters.

Instructions:
${ai_instructions}

CRITICAL RULES:
- Output ONLY the SMS message text, nothing else
- No quotes, no explanations, no metadata
- Keep it under 160 characters
- Sound human and natural
- Follow the instructions exactly`;

            const userPrompt = `Personalize this SMS template while following the instructions:

Template: "${processedTemplate}"

Output only the personalized SMS message:`;

            const response = await fetch('https://openrouter.ai/api/v1/chat/completions', {
                method: 'POST',
                headers: {
                    'Authorization': `Bearer ${process.env.OPENROUTER_API_KEY}`,
                    'Content-Type': 'application/json',
                    'HTTP-Referer': process.env.REPLIT_DOMAINS || 'http://localhost',
                    'X-Title': 'lojiq AI SuperCharge SMS'
                },
                body: JSON.stringify({
                    model: 'google/gemini-2.0-flash-001:free',
                    messages: [
                        { role: 'system', content: systemPrompt },
                        { role: 'user', content: userPrompt }
                    ],
                    temperature: 0.8,
                    max_tokens: 200
                })
            });

            if (!response.ok) {
                throw new Error(`OpenRouter API error: ${response.status} ${response.statusText}`);
            }

            const data = await response.json();
            const generatedMessage = data.choices?.[0]?.message?.content?.trim();

            if (!generatedMessage) {
                logWarn('SuperChargeSMS', 'AI generation failed, using processed template as fallback');
                return processedTemplate;
            }

            // Remove any quotes that AI might have added
            const cleanMessage = generatedMessage.replace(/^["']|["']$/g, '');

            logDebug('SuperChargeSMS', 'Template-based SMS generated', {
                template: processedTemplate.substring(0, 50) + '...',
                generated: cleanMessage.substring(0, 50) + '...',
                length: cleanMessage.length
            });

            return cleanMessage;

        } catch (error) {
            logError('SuperChargeSMS', 'Failed to generate AI SMS, using template', {
                error: error.message
            });
            
            // Fallback: return processed template with variables replaced
            let fallback = template;
            const randomName = RANDOM_NAMES[Math.floor(Math.random() * RANDOM_NAMES.length)];
            fallback = fallback.replace(/\{\{Random_Name\}\}/g, randomName);
            fallback = fallback.replace(/\{\{campaign_topic\}\}/g, campaign_name);
            return fallback;
        }
    }

    /**
     * Generate fully AI-created SMS (no template)
     * AI creates unique message from scratch each time
     * 
     * @param {Object} params - Parameters
     * @param {string} params.campaign_name - Campaign name/topic
     * @param {string} params.ai_instructions - AI instructions for message generation
     * @returns {Promise<string>} Generated SMS message
     */
    async generateAISMS({ campaign_name, ai_instructions }) {
        try {
            const systemPrompt = `You are an expert SMS copywriter. Your goal is to write natural, conversational SMS follow-up messages after missed calls.

Instructions:
${ai_instructions}

CRITICAL RULES:
- Output ONLY the SMS message text, nothing else
- No quotes, no explanations, no metadata
- Keep it under 160 characters
- Sound human and natural, like a real person texting
- Follow the instructions exactly`;

            const userPrompt = `Write a follow-up SMS message for someone we just called about: ${campaign_name}

The call went to voicemail. Write a brief, friendly follow-up text.

Output only the SMS message:`;

            const response = await fetch('https://openrouter.ai/api/v1/chat/completions', {
                method: 'POST',
                headers: {
                    'Authorization': `Bearer ${process.env.OPENROUTER_API_KEY}`,
                    'Content-Type': 'application/json',
                    'HTTP-Referer': process.env.REPLIT_DOMAINS || 'http://localhost',
                    'X-Title': 'lojiq AI SuperCharge SMS'
                },
                body: JSON.stringify({
                    model: 'google/gemini-2.0-flash-001:free',
                    messages: [
                        { role: 'system', content: systemPrompt },
                        { role: 'user', content: userPrompt }
                    ],
                    temperature: 0.9, // Higher temperature for more variety
                    max_tokens: 200
                })
            });

            if (!response.ok) {
                throw new Error(`OpenRouter API error: ${response.status} ${response.statusText}`);
            }

            const data = await response.json();
            const generatedMessage = data.choices?.[0]?.message?.content?.trim();

            if (!generatedMessage) {
                throw new Error('No message generated by AI');
            }

            // Remove any quotes that AI might have added
            const cleanMessage = generatedMessage.replace(/^["']|["']$/g, '');

            logDebug('SuperChargeSMS', 'AI-generated SMS created', {
                campaign: campaign_name,
                generated: cleanMessage.substring(0, 50) + '...',
                length: cleanMessage.length
            });

            return cleanMessage;

        } catch (error) {
            logError('SuperChargeSMS', 'Failed to generate AI SMS', {
                error: error.message
            });
            
            // Fallback: Simple generic message
            return `Hi! Just tried calling you about ${campaign_name}. When's a good time to chat?`;
        }
    }

    /**
     * Derive call outcome from transcript, summary, and duration
     * 
     * @param {string} transcript - Full call transcript
     * @param {string} summary - Call summary
     * @param {number} durationSeconds - Call duration
     * @param {Object} metadata - Call metadata
     * @returns {string} Call outcome ('voicemail', 'no_answer', 'completed', 'interested', 'not_interested')
     */
    deriveCallOutcome(transcript = '', summary = '', durationSeconds = 0, metadata = {}) {
        const lowerTranscript = transcript.toLowerCase();
        const lowerSummary = summary.toLowerCase();

        // Voicemail detection
        if (
            lowerTranscript.includes('voicemail') ||
            lowerTranscript.includes('leave a message') ||
            lowerTranscript.includes('at the beep') ||
            lowerTranscript.includes('unavailable to take your call') ||
            lowerSummary.includes('voicemail') ||
            metadata?.call_outcome === 'voicemail'
        ) {
            return 'voicemail';
        }

        // No answer / very short calls
        if (durationSeconds < 10) {
            return 'no_answer';
        }

        // Interest detection
        if (
            lowerTranscript.includes('interested') ||
            lowerTranscript.includes('tell me more') ||
            lowerTranscript.includes('sounds good') ||
            lowerSummary.includes('interested') ||
            metadata?.intent === 'interested'
        ) {
            return 'interested';
        }

        // Not interested detection
        if (
            lowerTranscript.includes('not interested') ||
            lowerTranscript.includes("don't call") ||
            lowerTranscript.includes('remove me') ||
            lowerTranscript.includes('take me off') ||
            lowerSummary.includes('not interested')
        ) {
            return 'not_interested';
        }

        // Default to completed
        return 'completed';
    }
}

export default new SuperChargeSMSService();
