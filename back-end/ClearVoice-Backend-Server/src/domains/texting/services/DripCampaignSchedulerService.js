import { createClient } from '@supabase/supabase-js';
import { logInfo, logError, logWarn, logDebug } from '../../../shared/logger.js';
import DripCampaignService from './DripCampaignService.js';
import twilioMessaging from './TwilioMessagingService.js';
import DNCService from './DNCService.js';
import ConversationService from './ConversationService.js';
import TextingBrainService from './TextingBrainService.js';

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

class DripCampaignSchedulerService {
    constructor() {
        this.isRunning = false;
        this.pollInterval = 60000; // Poll every 60 seconds
        this.intervalId = null;
    }

    start() {
        if (this.isRunning) {
            logWarn('DripScheduler', 'Scheduler already running');
            return;
        }

        this.isRunning = true;
        logInfo('DripScheduler', 'Starting drip campaign scheduler', {
            pollInterval: this.pollInterval
        });

        // Run immediately, then on interval
        this.processReadyMessages();
        this.intervalId = setInterval(() => this.processReadyMessages(), this.pollInterval);
    }

    stop() {
        if (!this.isRunning) {
            return;
        }

        logInfo('DripScheduler', 'Stopping drip campaign scheduler');
        clearInterval(this.intervalId);
        this.isRunning = false;
    }

    async processReadyMessages() {
        try {
            logDebug('DripScheduler', 'Polling for ready drip messages');

            // Find enrollments ready for next message
            const { data: readyEnrollments, error } = await supabase
                .from('texting_drip_enrollments')
                .select('*')
                .in('status', ['scheduled', 'active'])
                .not('next_fire_at', 'is', null)
                .lte('next_fire_at', new Date().toISOString())
                .order('next_fire_at', { ascending: true })
                .limit(100);

            if (error) {
                throw error;
            }

            if (!readyEnrollments || readyEnrollments.length === 0) {
                logDebug('DripScheduler', 'No ready messages to process');
                return;
            }

            logInfo('DripScheduler', `Processing ${readyEnrollments.length} ready drip messages`);

            // Process each enrollment
            for (const enrollment of readyEnrollments) {
                try {
                    await this.processDripMessage(enrollment);
                } catch (error) {
                    logError('DripScheduler', 'Failed to process drip message', {
                        enrollmentId: enrollment.id,
                        campaignId: enrollment.drip_campaign_id,
                        error: error.message
                    });
                }
            }

        } catch (error) {
            logError('DripScheduler', 'Error in scheduler loop', {
                error: error.message,
                stack: error.stack
            });
        }
    }

    async processDripMessage(enrollment) {
        try {
            // Fetch campaign
            const { data: campaign, error: campaignError } = await supabase
                .from('texting_drip_campaigns')
                .select('id, name, organization_id, status, industry_persona, messaging_service_sid')
                .eq('id', enrollment.drip_campaign_id)
                .single();

            if (campaignError || !campaign) {
                logWarn('DripScheduler', 'Campaign not found', {
                    campaignId: enrollment.drip_campaign_id
                });
                await this.stopEnrollment(enrollment.id, 'error');
                return;
            }

            // Check if campaign is active
            if (campaign.status !== 'active') {
                logWarn('DripScheduler', 'Campaign not active', {
                    campaignId: campaign.id,
                    status: campaign.status
                });
                await this.stopEnrollment(enrollment.id, 'campaign_paused');
                return;
            }

            // Fetch conversation
            const { data: conversation, error: convError } = await supabase
                .from('texting_conversations')
                .select('id, lead_id, external_phone, organization_id, persona, metadata')
                .eq('id', enrollment.conversation_id)
                .single();

            if (convError || !conversation) {
                logWarn('DripScheduler', 'Conversation not found', {
                    conversationId: enrollment.conversation_id
                });
                await this.stopEnrollment(enrollment.id, 'error');
                return;
            }

            // Check DNC
            const isDNC = await DNCService.isOnDNC(
                conversation.organization_id,
                conversation.external_phone
            );

            if (isDNC) {
                logInfo('DripScheduler', 'Phone on DNC, stopping enrollment', {
                    phone: conversation.external_phone
                });
                await this.stopEnrollment(enrollment.id, 'dnc_added');
                return;
            }

            // If no next step, complete
            if (!enrollment.next_step_id) {
                logInfo('DripScheduler', 'No more steps, completing enrollment', {
                    enrollmentId: enrollment.id
                });
                await this.completeEnrollment(enrollment.id);
                return;
            }

            // Fetch next step
            const { data: step, error: stepError } = await supabase
                .from('texting_drip_steps')
                .select('*')
                .eq('id', enrollment.next_step_id)
                .single();

            if (stepError || !step) {
                logWarn('DripScheduler', 'Step not found', {
                    stepId: enrollment.next_step_id
                });
                await this.stopEnrollment(enrollment.id, 'error');
                return;
            }

            // Check if we should skip if user replied
            if (step.send_only_if_no_reply) {
                const { data: replies, error: replyError } = await supabase
                    .from('texting_messages')
                    .select('id')
                    .eq('conversation_id', conversation.id)
                    .eq('direction', 'inbound')
                    .gt('created_at', enrollment.enrolled_at)
                    .limit(1);

                if (!replyError && replies && replies.length > 0) {
                    logInfo('DripScheduler', 'User replied, stopping drip', {
                        conversationId: conversation.id
                    });
                    await this.stopEnrollment(enrollment.id, 'user_replied');
                    return;
                }
            }

            // Get conversation history for AI context
            const { data: previousMessages } = await supabase
                .from('texting_messages')
                .select('direction, body, created_at')
                .eq('conversation_id', conversation.id)
                .order('created_at', { ascending: true })
                .limit(10);

            const conversationHistory = previousMessages || [];
            const isFirstMessage = conversationHistory.length === 0;

            // Generate AI-personalized message or use template
            let messageText;
            
            if (step.use_ai_generation) {
                try {
                    messageText = await TextingBrainService.generateOutboundSMS({
                        industryPersona: campaign.industry_persona || 'a friendly sales representative',
                        campaignContext: {
                            orgName: conversation.metadata?.orgName || 'our company',
                            brandName: conversation.metadata?.brandName,
                            leadName: conversation.metadata?.leadName || 'there'
                        },
                        conversationHistory,
                        isFirstMessage
                    });
                } catch (aiError) {
                    logWarn('DripScheduler', 'AI generation failed, using template fallback', {
                        stepId: step.id,
                        error: aiError.message
                    });
                    messageText = step.message_template;
                }
            } else {
                messageText = step.message_template;
            }

            // Apply variable substitution to template
            if (messageText === step.message_template && conversation.metadata) {
                messageText = this._substituteVariables(messageText, conversation.metadata);
            }

            const result = await twilioMessaging.sendSMS({
                organizationId: campaign.organization_id,
                toPhone: conversation.external_phone,
                body: messageText,
                messagingServiceSid: campaign.messaging_service_sid
            });

            if (!result.success) {
                throw new Error(result.error || 'Failed to send message');
            }

            // Record message in conversation
            const conversationService = new ConversationService();
            await conversationService.addMessage(conversation.id, 'outbound', messageText, {
                twilioSid: result.messageSid,
                deliveryStatus: result.status,
                dripCampaignId: campaign.id,
                enrollmentId: enrollment.id,
                stepId: step.id
            });

            // Advance to next step
            await this.advanceEnrollment(enrollment.id, step.id, campaign.id);

            logInfo('DripScheduler', 'Drip message sent successfully', {
                enrollmentId: enrollment.id,
                stepId: step.id,
                messageSid: result.messageSid
            });

        } catch (error) {
            logError('DripScheduler', 'Failed to process drip message', {
                enrollmentId: enrollment.id,
                error: error.message
            });
            await this.stopEnrollment(enrollment.id, 'error');
        }
    }

    async advanceEnrollment(enrollmentId, currentStepId, campaignId) {
        try {
            // Get all steps for this campaign in order
            const { data: allSteps, error: stepsError } = await supabase
                .from('texting_drip_steps')
                .select('*')
                .eq('drip_campaign_id', campaignId)
                .order('step_order', { ascending: true });

            if (stepsError || !allSteps) {
                throw new Error('Failed to fetch campaign steps');
            }

            // Find current step index
            const currentIndex = allSteps.findIndex(s => s.id === currentStepId);
            
            if (currentIndex === -1) {
                throw new Error('Current step not found in campaign');
            }

            // Get next step
            const nextStep = allSteps[currentIndex + 1];

            if (!nextStep) {
                // No more steps, complete enrollment
                await this.completeEnrollment(enrollmentId);
                return;
            }

            // Calculate next fire time
            const nextFireAt = new Date();
            nextFireAt.setMinutes(nextFireAt.getMinutes() + nextStep.delay_minutes);

            // Update enrollment
            const { error: updateError } = await supabase
                .from('texting_drip_enrollments')
                .update({
                    current_step_id: currentStepId,
                    next_step_id: nextStep.id,
                    next_fire_at: nextFireAt.toISOString(),
                    status: 'active'
                })
                .eq('id', enrollmentId);

            if (updateError) {
                throw updateError;
            }

            logDebug('DripScheduler', 'Enrollment advanced to next step', {
                enrollmentId,
                nextStepId: nextStep.id,
                nextFireAt: nextFireAt.toISOString()
            });

        } catch (error) {
            logError('DripScheduler', 'Failed to advance enrollment', {
                enrollmentId,
                error: error.message
            });
            throw error;
        }
    }

    async completeEnrollment(enrollmentId) {
        const { error } = await supabase
            .from('texting_drip_enrollments')
            .update({
                status: 'completed',
                completed_at: new Date().toISOString(),
                next_step_id: null,
                next_fire_at: null
            })
            .eq('id', enrollmentId);

        if (error) {
            logError('DripScheduler', 'Failed to complete enrollment', {
                enrollmentId,
                error: error.message
            });
        } else {
            logInfo('DripScheduler', 'Enrollment completed', {
                enrollmentId
            });
        }
    }

    async stopEnrollment(enrollmentId, reason) {
        const { error } = await supabase
            .from('texting_drip_enrollments')
            .update({
                status: 'stopped',
                stop_reason: reason,
                next_step_id: null,
                next_fire_at: null
            })
            .eq('id', enrollmentId);

        if (error) {
            logError('DripScheduler', 'Failed to stop enrollment', {
                enrollmentId,
                reason,
                error: error.message
            });
        } else {
            logInfo('DripScheduler', 'Enrollment stopped', {
                enrollmentId,
                reason
            });
        }
    }

    _substituteVariables(template, metadata) {
        let result = template;
        
        const variables = {
            '{{leadName}}': metadata.leadName || 'there',
            '{{firstName}}': metadata.firstName || metadata.leadName || 'there',
            '{{lastName}}': metadata.lastName || '',
            '{{orgName}}': metadata.orgName || 'our company',
            '{{brandName}}': metadata.brandName || metadata.orgName || 'our company',
            '{{companyName}}': metadata.companyName || metadata.orgName || '',
            '{{productName}}': metadata.productName || '',
            '{{agentName}}': metadata.agentName || 'your representative'
        };

        for (const [key, value] of Object.entries(variables)) {
            result = result.replace(new RegExp(key.replace(/[{}]/g, '\\$&'), 'gi'), value);
        }

        return result.trim();
    }
}

export default new DripCampaignSchedulerService();
