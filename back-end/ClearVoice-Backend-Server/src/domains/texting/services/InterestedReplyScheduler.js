import { createClient } from '@supabase/supabase-js';
import { logInfo, logError, logWarn } from '../../../shared/logger.js';
import ConversationService from './ConversationService.js';
import DNCService from './DNCService.js';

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

class InterestedReplyScheduler {
    static async scheduleCall(conversation) {
        try {
            logInfo('InterestedReplyScheduler', 'Scheduling call for interested text reply', {
                conversationId: conversation.id,
                campaignId: conversation.campaign_id,
                phone: conversation.phone_number?.substring(0, 6) + '...'
            });

            if (!conversation.campaign_id) {
                logWarn('InterestedReplyScheduler', 'Cannot schedule call - no campaign linked', {
                    conversationId: conversation.id
                });
                return {
                    success: false,
                    reason: 'no_campaign_linked'
                };
            }

            const { data: campaign, error: campaignError } = await supabase
                .from('campaigns')
                .select('id, name, organization_id, status, agent_id, transfer_mode, transfer_phone_number')
                .eq('id', conversation.campaign_id)
                .single();

            if (campaignError || !campaign) {
                logError('InterestedReplyScheduler', 'Failed to fetch campaign', {
                    campaignId: conversation.campaign_id,
                    error: campaignError?.message
                });
                return {
                    success: false,
                    reason: 'campaign_not_found'
                };
            }

            if (campaign.status !== 'active' && campaign.status !== 'running') {
                logWarn('InterestedReplyScheduler', 'Campaign not active, skipping call', {
                    campaignId: campaign.id,
                    status: campaign.status
                });
                return {
                    success: false,
                    reason: 'campaign_not_active'
                };
            }

            if (!campaign.transfer_phone_number) {
                logWarn('InterestedReplyScheduler', 'Campaign missing transfer number, cannot schedule call', {
                    campaignId: campaign.id,
                    campaignName: campaign.name
                });
                return {
                    success: false,
                    reason: 'no_transfer_number'
                };
            }

            const isDNC = await DNCService.checkDNC(campaign.organization_id, conversation.phone_number);
            if (isDNC) {
                logWarn('InterestedReplyScheduler', 'Cannot schedule call - phone number is on DNC list', {
                    conversationId: conversation.id,
                    phoneNumber: conversation.phone_number,
                    organizationId: campaign.organization_id
                });
                return {
                    success: false,
                    reason: 'dnc_blocked'
                };
            }

            const { data: existingLead } = await supabase
                .from('leads')
                .select('id')
                .eq('phone_number', conversation.phone_number)
                .eq('campaign_id', campaign.id)
                .maybeSingle();

            const leadId = existingLead?.id;

            const { data: existingCallRequest } = await supabase
                .from('autodialer_call_requests')
                .select('id')
                .eq('conversation_id', conversation.id)
                .in('status', ['pending', 'queued'])
                .maybeSingle();

            if (existingCallRequest) {
                logInfo('InterestedReplyScheduler', 'Call already scheduled for this conversation', {
                    conversationId: conversation.id,
                    callRequestId: existingCallRequest.id
                });
                return {
                    success: false,
                    reason: 'already_scheduled'
                };
            }

            const recentMessages = await ConversationService.getRecentMessages(conversation.id, 5);

            const conversationContext = {
                conversationId: conversation.id,
                messageCount: recentMessages.length,
                lastMessages: recentMessages.slice(0, 3).map(msg => ({
                    direction: msg.direction,
                    text: msg.message_text,
                    timestamp: msg.created_at
                })),
                classification: conversation.last_classification,
                classificationConfidence: conversation.classification_confidence,
                originatedFrom: 'interested_text_reply'
            };

            const scheduledFor = new Date(Date.now() + 3 * 60 * 1000);

            const { data: callRequest, error: insertError } = await supabase
                .from('autodialer_call_requests')
                .insert({
                    organization_id: campaign.organization_id,
                    campaign_id: campaign.id,
                    lead_id: leadId,
                    conversation_id: conversation.id,
                    phone_number: conversation.phone_number,
                    scheduled_for: scheduledFor.toISOString(),
                    priority: 9,
                    status: 'pending',
                    trigger_type: 'interested_text_reply',
                    conversation_context: conversationContext,
                    metadata: {
                        source: 'interested_reply_scheduler',
                        textConversationId: conversation.id,
                        scheduledBy: 'system',
                        warmTransferContext: true
                    }
                })
                .select()
                .single();

            if (insertError) {
                logError('InterestedReplyScheduler', 'Failed to create call request', {
                    conversationId: conversation.id,
                    error: insertError.message
                });
                return {
                    success: false,
                    reason: 'database_error',
                    error: insertError.message
                };
            }

            await supabase
                .from('texting_events')
                .insert({
                    organization_id: campaign.organization_id,
                    conversation_id: conversation.id,
                    event_type: 'CALL_SCHEDULED',
                    metadata: {
                        callRequestId: callRequest.id,
                        scheduledFor: scheduledFor.toISOString(),
                        campaignId: campaign.id,
                        campaignName: campaign.name,
                        priority: 9,
                        reason: 'interested_reply'
                    }
                });

            logInfo('InterestedReplyScheduler', 'Call successfully scheduled', {
                conversationId: conversation.id,
                callRequestId: callRequest.id,
                scheduledFor: scheduledFor.toISOString(),
                campaignId: campaign.id
            });

            return {
                success: true,
                callRequestId: callRequest.id,
                scheduledFor: scheduledFor.toISOString(),
                campaignId: campaign.id
            };

        } catch (error) {
            logError('InterestedReplyScheduler', 'Unexpected error scheduling call', {
                conversationId: conversation.id,
                error: error.message,
                stack: error.stack
            });
            return {
                success: false,
                reason: 'unexpected_error',
                error: error.message
            };
        }
    }
}

export default InterestedReplyScheduler;
