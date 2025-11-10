import { createClient } from '@supabase/supabase-js';
import { logInfo, logError, logWarn, logDebug } from '../../../shared/logger.js';
import TextingBrainService from './TextingBrainService.js';
import ConversationService from './ConversationService.js';
import MessageQueueService from './MessageQueueService.js';
import DNCService from './DNCService.js';

const supabase = createClient(
    process.env.SUPABASE_URL,
    process.env.SUPABASE_SERVICE_ROLE_KEY
);

class VoiceTextIntegrationService {
    
    /**
     * Process call outcome and trigger text follow-up if appropriate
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
                logDebug('VoiceTextIntegration', 'Call not associated with campaign, skipping text follow-up', {
                    callId
                });
                return { success: false, reason: 'no_campaign' };
            }

            // Get campaign texting settings
            const { data: campaign, error: campaignError } = await supabase
                .from('campaigns')
                .select('id, name, supercharge_with_texting, voicemail_followup_enabled, voicemail_followup_delay_minutes, organization_id')
                .eq('id', campaign_id)
                .single();

            if (campaignError || !campaign) {
                logError('VoiceTextIntegration', 'Failed to fetch campaign', {
                    error: campaignError?.message,
                    campaignId: campaign_id
                });
                return { success: false, reason: 'campaign_not_found' };
            }

            // Check if texting is enabled for this campaign
            if (!campaign.supercharge_with_texting || !campaign.voicemail_followup_enabled) {
                logDebug('VoiceTextIntegration', 'Texting not enabled for campaign', {
                    campaignId: campaign_id,
                    superchargeEnabled: campaign.supercharge_with_texting,
                    voicemailFollowupEnabled: campaign.voicemail_followup_enabled
                });
                return { success: false, reason: 'texting_disabled' };
            }

            // Derive call outcome
            const callOutcome = this.deriveCallOutcome(transcript, summary, durationSeconds, metadata);

            logInfo('VoiceTextIntegration', 'Call outcome derived', {
                callId,
                outcome: callOutcome,
                duration: durationSeconds
            });

            // Update call record with derived outcome
            await supabase
                .from('calls')
                .update({ call_outcome: callOutcome })
                .eq('id', callId);

            // Only trigger text for voicemail or no_answer
            if (callOutcome !== 'voicemail' && callOutcome !== 'no_answer') {
                logDebug('VoiceTextIntegration', 'Call outcome does not warrant text follow-up', {
                    callId,
                    outcome: callOutcome
                });
                return { success: false, reason: 'outcome_not_eligible' };
            }

            // Check if follow-up already exists (idempotency)
            const { data: existingFollowup } = await supabase
                .from('texting_call_followups')
                .select('id, attempt_status')
                .eq('call_id', callId)
                .maybeSingle();

            if (existingFollowup) {
                logWarn('VoiceTextIntegration', 'Text follow-up already exists for call', {
                    callId,
                    followupId: existingFollowup.id,
                    status: existingFollowup.attempt_status
                });
                return { success: false, reason: 'already_processed' };
            }

            // Extract phone number
            const phoneNumber = to_number || metadata?.phone_number || metadata?.phoneNumber;
            if (!phoneNumber) {
                logError('VoiceTextIntegration', 'No phone number found for call', { callId });
                return { success: false, reason: 'no_phone_number' };
            }

            // Check DNC before proceeding
            const isOnDNC = await DNCService.isOnDNC(organization_id, phoneNumber);
            if (isOnDNC) {
                logWarn('VoiceTextIntegration', 'Phone on DNC list, skipping text follow-up', {
                    callId,
                    phone: phoneNumber
                });

                await this.trackFollowupAttempt(callId, organization_id, campaign_id, phoneNumber, callOutcome, {
                    attempt_status: 'skipped',
                    failure_reason: 'phone_on_dnc'
                });

                return { success: false, reason: 'phone_on_dnc' };
            }

            // Check A2P registration
            const { data: a2pReg } = await supabase
                .from('texting_a2p_registrations')
                .select('texting_enabled, messaging_service_sid')
                .eq('organization_id', organization_id)
                .maybeSingle();

            if (!a2pReg || !a2pReg.texting_enabled || !a2pReg.messaging_service_sid) {
                logWarn('VoiceTextIntegration', 'A2P not approved or messaging service missing', {
                    organizationId: organization_id,
                    textingEnabled: a2pReg?.texting_enabled,
                    hasMessagingService: !!a2pReg?.messaging_service_sid
                });

                await this.trackFollowupAttempt(callId, organization_id, campaign_id, phoneNumber, callOutcome, {
                    attempt_status: 'skipped',
                    failure_reason: 'a2p_not_approved'
                });

                return { success: false, reason: 'a2p_not_approved' };
            }

            // Find or create conversation
            let conversation = await ConversationService.findByPhoneAndCampaign(phoneNumber, campaign_id);

            if (!conversation) {
                conversation = await ConversationService.createConversation({
                    organizationId: organization_id,
                    campaignId: campaign_id,
                    externalPhone: phoneNumber,
                    source: 'voice_followup',
                    leadName: metadata?.lead_name || metadata?.contact_name || null,
                    metadata: {
                        originatingCallId: callId,
                        callOutcome,
                        callDuration: durationSeconds
                    }
                });

                // Link conversation to originating call
                await supabase
                    .from('texting_conversations')
                    .update({ originating_call_id: callId })
                    .eq('id', conversation.id);
            }

            // Generate contextual voicemail follow-up message
            const followupMessage = await TextingBrainService.generateVoicemailFollowup({
                campaignName: campaign.name,
                leadName: metadata?.lead_name || metadata?.contact_name || 'there',
                callOutcome,
                callSummary: summary,
                organizationId: organization_id,
                campaignId: campaign_id
            });

            logInfo('VoiceTextIntegration', 'Generated voicemail follow-up message', {
                callId,
                conversationId: conversation.id,
                messageLength: followupMessage.length
            });

            // Enqueue message with delay
            const delayMinutes = campaign.voicemail_followup_delay_minutes || 5;
            const earliestSendAt = new Date(Date.now() + delayMinutes * 60 * 1000);

            const enqueueResult = await MessageQueueService.enqueueMessage(
                organization_id,
                conversation.id,
                followupMessage,
                {
                    priority: 7, // Higher priority for voice follow-ups
                    earliestSendAt: earliestSendAt.toISOString()
                }
            );

            if (!enqueueResult.success) {
                logError('VoiceTextIntegration', 'Failed to enqueue follow-up message', {
                    callId,
                    reason: enqueueResult.reason
                });

                await this.trackFollowupAttempt(callId, organization_id, campaign_id, phoneNumber, callOutcome, {
                    attempt_status: 'failed',
                    failure_reason: enqueueResult.reason,
                    conversation_id: conversation.id,
                    message_body: followupMessage
                });

                return { success: false, reason: enqueueResult.reason };
            }

            // Track successful enqueue
            await this.trackFollowupAttempt(callId, organization_id, campaign_id, phoneNumber, callOutcome, {
                attempt_status: 'queued',
                conversation_id: conversation.id,
                message_body: followupMessage,
                metadata: {
                    queuedMessageId: enqueueResult.queueId,
                    delayMinutes,
                    scheduledSendAt: earliestSendAt.toISOString()
                }
            });

            logInfo('VoiceTextIntegration', 'Voice-to-text follow-up successfully triggered', {
                callId,
                conversationId: conversation.id,
                outcome: callOutcome,
                scheduledFor: earliestSendAt.toISOString()
            });

            return {
                success: true,
                conversationId: conversation.id,
                queueId: enqueueResult.queueId,
                scheduledAt: earliestSendAt
            };

        } catch (error) {
            logError('VoiceTextIntegration', 'Unexpected error processing call outcome', {
                error: error.message,
                stack: error.stack,
                callId: callData?.id
            });

            // Track failure
            if (callData?.id) {
                await this.trackFollowupAttempt(
                    callData.id,
                    callData.organization_id,
                    callData.campaign_id,
                    callData.to_number,
                    'unknown',
                    {
                        attempt_status: 'failed',
                        failure_reason: `unexpected_error: ${error.message}`
                    }
                ).catch(err => logError('VoiceTextIntegration', 'Failed to track error', { err }));
            }

            throw error;
        }
    }

    /**
     * Derive call outcome from Ultravox data and transcript analysis
     * 
     * Priority:
     * 1. Explicit Ultravox outcome fields
     * 2. Transcript analysis for voicemail indicators
     * 3. Duration-based heuristics
     * 
     * @param {string} transcript - Full call transcript
     * @param {string} summary - Call summary
     * @param {number} durationSeconds - Call duration
     * @param {Object} metadata - Call metadata
     * @returns {string} Outcome: connected, voicemail, no_answer, busy, failed, unknown
     */
    deriveCallOutcome(transcript, summary, durationSeconds, metadata = {}) {
        // Check for explicit outcome in metadata
        if (metadata.outcome) {
            return metadata.outcome.toLowerCase();
        }

        // Voicemail detection from transcript/summary
        const textToAnalyze = (transcript + ' ' + summary).toLowerCase();
        
        const voicemailIndicators = [
            'voicemail',
            'leave a message',
            'after the beep',
            'not available',
            "can't come to the phone",
            'please leave your name',
            'mailbox is full',
            'unable to take your call'
        ];

        const hasVoicemailIndicator = voicemailIndicators.some(indicator => 
            textToAnalyze.includes(indicator)
        );

        if (hasVoicemailIndicator) {
            return 'voicemail';
        }

        // No answer detection (very short calls with minimal interaction)
        if (durationSeconds < 6) {
            return 'no_answer';
        }

        // Short calls with one-sided transcript likely voicemail greeting only
        if (durationSeconds < 15 && transcript.length < 100) {
            return 'voicemail';
        }

        // Busy signal detection
        const busyIndicators = ['busy', 'line is busy', 'try again later'];
        const hasBusyIndicator = busyIndicators.some(indicator => 
            textToAnalyze.includes(indicator)
        );

        if (hasBusyIndicator) {
            return 'busy';
        }

        // Connected call with meaningful duration
        if (durationSeconds >= 30) {
            return 'connected';
        }

        // Default for ambiguous cases
        return 'unknown';
    }

    /**
     * Track follow-up attempt in database for observability and idempotency
     */
    async trackFollowupAttempt(callId, organizationId, campaignId, phoneNumber, callOutcome, options = {}) {
        try {
            const {
                attempt_status = 'queued',
                failure_reason = null,
                conversation_id = null,
                message_body = null,
                metadata = {}
            } = options;

            const { data, error } = await supabase
                .from('texting_call_followups')
                .insert({
                    call_id: callId,
                    organization_id: organizationId,
                    campaign_id: campaignId,
                    conversation_id,
                    trigger_reason: callOutcome === 'voicemail' ? 'voicemail' : 'no_answer',
                    call_outcome: callOutcome,
                    phone_number: phoneNumber,
                    attempt_status,
                    failure_reason,
                    message_body,
                    metadata
                })
                .select()
                .single();

            if (error) {
                throw error;
            }

            return data;

        } catch (error) {
            logError('VoiceTextIntegration', 'Failed to track followup attempt', {
                error: error.message,
                callId
            });
            throw error;
        }
    }

    /**
     * Update follow-up status when message is sent
     */
    async markFollowupSent(callId, twilioMessageSid) {
        try {
            const { error } = await supabase
                .from('texting_call_followups')
                .update({
                    attempt_status: 'sent',
                    sent_at: new Date().toISOString(),
                    metadata: supabase.raw(`metadata || '{"twilioMessageSid": "${twilioMessageSid}"}'::jsonb`)
                })
                .eq('call_id', callId);

            if (error) {
                throw error;
            }

            logInfo('VoiceTextIntegration', 'Follow-up marked as sent', {
                callId,
                twilioMessageSid
            });

        } catch (error) {
            logError('VoiceTextIntegration', 'Failed to mark followup as sent', {
                error: error.message,
                callId
            });
        }
    }
}

export default new VoiceTextIntegrationService();
