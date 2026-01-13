import { createClient } from '@supabase/supabase-js';
import { logInfo, logError, logWarn, logDebug } from '../../../shared/logger.js';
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

class DripCampaignService {
    async createDripCampaign(organizationId, campaignData, createdBy) {
        try {
            logInfo('DripCampaign', 'Creating drip campaign', {
                organizationId,
                name: campaignData.name
            });

            const {
                name,
                description,
                industryPersona,
                entryPoint = 'standalone',
                linkedCampaignId = null,
                steps
            } = campaignData;

            if (!name || !industryPersona || !steps || steps.length === 0) {
                throw new Error('Missing required fields: name, industryPersona, or steps');
            }

            if (steps.length > 10) {
                throw new Error('Maximum 10 steps allowed per drip campaign');
            }

            for (let i = 0; i < steps.length; i++) {
                const step = steps[i];
                if (!step.messageTemplate) {
                    throw new Error(`Step ${i + 1} is missing messageTemplate`);
                }
                if (i > 0 && !step.delayMinutes) {
                    throw new Error(`Step ${i + 1} is missing delayMinutes (required for steps after the first)`);
                }
            }

            const { data: existingCampaign } = await supabase
                .from('texting_drip_campaigns')
                .select('id')
                .eq('organization_id', organizationId)
                .eq('name', name)
                .single();

            if (existingCampaign) {
                throw new Error(`Drip campaign with name "${name}" already exists`);
            }

            const a2pRegistration = await this._getA2PRegistration(organizationId);
            if (!a2pRegistration || !a2pRegistration.messaging_service_sid) {
                throw new Error('Organization must complete A2P registration before creating drip campaigns');
            }

            const { data: campaign, error: campaignError } = await supabase
                .from('texting_drip_campaigns')
                .insert({
                    organization_id: organizationId,
                    name,
                    description,
                    industry_persona: industryPersona,
                    entry_point: entryPoint,
                    linked_campaign_id: linkedCampaignId,
                    status: 'pending_approval',
                    messaging_service_sid: a2pRegistration.messaging_service_sid,
                    created_by: createdBy
                })
                .select()
                .single();

            if (campaignError) {
                logError('DripCampaign', 'Failed to create campaign', {
                    error: campaignError.message
                });
                throw new Error(`Database error: ${campaignError.message}`);
            }

            logDebug('DripCampaign', 'Campaign created, adding steps', {
                campaignId: campaign.id,
                stepCount: steps.length
            });

            const stepsToInsert = steps.map((step, index) => ({
                drip_campaign_id: campaign.id,
                step_number: index + 1,
                message_template: step.messageTemplate,
                delay_minutes: step.delayMinutes || 0,
                condition_type: step.conditionType || 'always',
                condition_config: step.conditionConfig || {},
                status: 'active'
            }));

            const { data: insertedSteps, error: stepsError } = await supabase
                .from('texting_drip_steps')
                .insert(stepsToInsert)
                .select();

            if (stepsError) {
                logError('DripCampaign', 'Failed to create steps, rolling back campaign', {
                    error: stepsError.message,
                    campaignId: campaign.id
                });

                await supabase
                    .from('texting_drip_campaigns')
                    .delete()
                    .eq('id', campaign.id);

                throw new Error(`Failed to create steps: ${stepsError.message}`);
            }

            logInfo('DripCampaign', 'Drip campaign created successfully', {
                campaignId: campaign.id,
                stepsCreated: insertedSteps.length
            });

            return {
                success: true,
                campaign: {
                    ...campaign,
                    steps: insertedSteps
                }
            };

        } catch (error) {
            logError('DripCampaign', 'Failed to create drip campaign', {
                error: error.message,
                organizationId
            });
            throw error;
        }
    }

    async updateDripCampaign(campaignId, organizationId, updates) {
        try {
            logInfo('DripCampaign', 'Updating drip campaign', { campaignId });

            const campaign = await this._getCampaign(campaignId, organizationId);

            if (campaign.status === 'active') {
                throw new Error('Cannot modify active campaign. Pause it first.');
            }

            if (campaign.status === 'completed') {
                throw new Error('Cannot modify completed campaign');
            }

            const allowedUpdates = {};
            if (updates.name) allowedUpdates.name = updates.name;
            if (updates.description !== undefined) allowedUpdates.description = updates.description;
            if (updates.status) {
                if (!['draft', 'pending_approval', 'approved', 'active', 'paused'].includes(updates.status)) {
                    throw new Error('Invalid status');
                }
                allowedUpdates.status = updates.status;
            }

            const { data: updated, error } = await supabase
                .from('texting_drip_campaigns')
                .update(allowedUpdates)
                .eq('id', campaignId)
                .eq('organization_id', organizationId)
                .select()
                .single();

            if (error) {
                throw new Error(`Database error: ${error.message}`);
            }

            logInfo('DripCampaign', 'Campaign updated', { campaignId });

            return { success: true, campaign: updated };

        } catch (error) {
            logError('DripCampaign', 'Failed to update campaign', {
                error: error.message,
                campaignId
            });
            throw error;
        }
    }

    async approveDripCampaign(campaignId, organizationId, approvedBy) {
        try {
            logInfo('DripCampaign', 'Approving drip campaign', { campaignId });

            const campaign = await this._getCampaign(campaignId, organizationId);

            if (campaign.status !== 'pending_approval') {
                throw new Error(`Campaign must be in pending_approval status. Current status: ${campaign.status}`);
            }

            const { data: steps } = await supabase
                .from('texting_drip_steps')
                .select('*')
                .eq('drip_campaign_id', campaignId)
                .order('step_number');

            if (!steps || steps.length === 0) {
                throw new Error('Campaign has no steps');
            }

            const { data: updated, error } = await supabase
                .from('texting_drip_campaigns')
                .update({
                    status: 'approved',
                    approval_status_reason: 'Approved for use',
                    approved_by: approvedBy,
                    approved_at: new Date().toISOString()
                })
                .eq('id', campaignId)
                .eq('organization_id', organizationId)
                .select()
                .single();

            if (error) {
                throw new Error(`Database error: ${error.message}`);
            }

            logInfo('DripCampaign', 'Campaign approved', { campaignId });

            return { success: true, campaign: updated };

        } catch (error) {
            logError('DripCampaign', 'Failed to approve campaign', {
                error: error.message,
                campaignId
            });
            throw error;
        }
    }

    async rejectDripCampaign(campaignId, organizationId, rejectedBy, rejectionReason) {
        try {
            logInfo('DripCampaign', 'Rejecting drip campaign', { campaignId });

            const campaign = await this._getCampaign(campaignId, organizationId);

            if (campaign.status !== 'pending_approval') {
                throw new Error('Only campaigns pending approval can be rejected');
            }

            const { data: updated, error } = await supabase
                .from('texting_drip_campaigns')
                .update({
                    status: 'rejected',
                    rejected_by: rejectedBy,
                    rejected_at: new Date().toISOString(),
                    rejection_reason: rejectionReason
                })
                .eq('id', campaignId)
                .eq('organization_id', organizationId)
                .select()
                .single();

            if (error) {
                throw new Error(`Database error: ${error.message}`);
            }

            logInfo('DripCampaign', 'Campaign rejected', { campaignId });

            return { success: true, campaign: updated };

        } catch (error) {
            logError('DripCampaign', 'Failed to reject campaign', {
                error: error.message,
                campaignId
            });
            throw error;
        }
    }

    async enrollInDripCampaign(campaignId, organizationId, enrollmentData) {
        try {
            logInfo('DripCampaign', 'Enrolling in drip campaign', {
                campaignId,
                phoneCount: enrollmentData.phoneNumbers?.length
            });

            const { phoneNumbers, skipIfAlreadyEnrolled = true } = enrollmentData;

            if (!phoneNumbers || phoneNumbers.length === 0) {
                throw new Error('At least one phone number is required');
            }

            const campaign = await this._getCampaign(campaignId, organizationId);

            if (campaign.status !== 'approved' && campaign.status !== 'active') {
                throw new Error(`Campaign must be approved or active. Current status: ${campaign.status}`);
            }

            if (campaign.status === 'approved') {
                await supabase
                    .from('texting_drip_campaigns')
                    .update({ status: 'active' })
                    .eq('id', campaignId);

                logInfo('DripCampaign', 'Campaign activated', { campaignId });
            }

            const { data: steps } = await supabase
                .from('texting_drip_steps')
                .select('*')
                .eq('drip_campaign_id', campaignId)
                .order('step_number');

            if (!steps || steps.length === 0) {
                throw new Error('Campaign has no steps');
            }

            const enrollments = [];
            const skipped = [];

            for (const phoneNumber of phoneNumbers) {
                if (skipIfAlreadyEnrolled) {
                    const { data: existing } = await supabase
                        .from('texting_drip_enrollments')
                        .select('id, status')
                        .eq('drip_campaign_id', campaignId)
                        .eq('phone_number', phoneNumber)
                        .single();

                    if (existing && existing.status !== 'completed' && existing.status !== 'unsubscribed') {
                        logDebug('DripCampaign', 'Skipping already enrolled number', {
                            phoneNumber,
                            existingStatus: existing.status
                        });
                        skipped.push({ phoneNumber, reason: 'already_enrolled' });
                        continue;
                    }
                }

                const { data: conversation } = await supabase
                    .from('texting_conversations')
                    .select('id')
                    .eq('organization_id', organizationId)
                    .eq('phone_number', phoneNumber)
                    .single();

                let conversationId = conversation?.id;

                if (!conversationId) {
                    const { data: newConversation } = await supabase
                        .from('texting_conversations')
                        .insert({
                            organization_id: organizationId,
                            phone_number: phoneNumber,
                            lead_classification: 'UNKNOWN',
                            last_message_at: new Date().toISOString()
                        })
                        .select()
                        .single();

                    conversationId = newConversation.id;
                }

                const { data: enrollment, error } = await supabase
                    .from('texting_drip_enrollments')
                    .insert({
                        drip_campaign_id: campaignId,
                        conversation_id: conversationId,
                        phone_number: phoneNumber,
                        current_step: 1,
                        status: 'active',
                        next_message_at: new Date().toISOString()
                    })
                    .select()
                    .single();

                if (error) {
                    logWarn('DripCampaign', 'Failed to enroll number', {
                        phoneNumber,
                        error: error.message
                    });
                    skipped.push({ phoneNumber, reason: error.message });
                    continue;
                }

                enrollments.push(enrollment);
            }

            logInfo('DripCampaign', 'Enrollment complete', {
                campaignId,
                enrolled: enrollments.length,
                skipped: skipped.length
            });

            return {
                success: true,
                enrolled: enrollments.length,
                skipped: skipped.length,
                enrollments,
                skippedDetails: skipped
            };

        } catch (error) {
            logError('DripCampaign', 'Failed to enroll in campaign', {
                error: error.message,
                campaignId
            });
            throw error;
        }
    }

    async getDripCampaign(campaignId, organizationId, includeSteps = true) {
        try {
            const campaign = await this._getCampaign(campaignId, organizationId);

            if (includeSteps) {
                const { data: steps } = await supabase
                    .from('texting_drip_steps')
                    .select('*')
                    .eq('drip_campaign_id', campaignId)
                    .order('step_number');

                campaign.steps = steps || [];
            }

            const { data: enrollments } = await supabase
                .from('texting_drip_enrollments')
                .select('status')
                .eq('drip_campaign_id', campaignId);

            const stats = {
                total_enrolled: enrollments?.length || 0,
                active: enrollments?.filter(e => e.status === 'active').length || 0,
                completed: enrollments?.filter(e => e.status === 'completed').length || 0,
                paused: enrollments?.filter(e => e.status === 'paused').length || 0,
                unsubscribed: enrollments?.filter(e => e.status === 'unsubscribed').length || 0
            };

            return {
                success: true,
                campaign: {
                    ...campaign,
                    stats
                }
            };

        } catch (error) {
            logError('DripCampaign', 'Failed to get campaign', {
                error: error.message,
                campaignId
            });
            throw error;
        }
    }

    async listDripCampaigns(organizationId, filters = {}) {
        try {
            let query = supabase
                .from('texting_drip_campaigns')
                .select('*')
                .eq('organization_id', organizationId);

            if (filters.status) {
                query = query.eq('status', filters.status);
            }

            if (filters.entryPoint) {
                query = query.eq('entry_point', filters.entryPoint);
            }

            query = query.order('created_at', { ascending: false });

            const { data: campaigns, error } = await query;

            if (error) {
                throw new Error(`Database error: ${error.message}`);
            }

            return {
                success: true,
                campaigns: campaigns || []
            };

        } catch (error) {
            logError('DripCampaign', 'Failed to list campaigns', {
                error: error.message,
                organizationId
            });
            throw error;
        }
    }

    async activateDripCampaign(campaignId, organizationId, activatedBy) {
        try {
            logInfo('DripCampaign', 'Activating drip campaign', { campaignId });

            const campaign = await this._getCampaign(campaignId, organizationId);

            if (campaign.status !== 'approved' && campaign.status !== 'paused') {
                throw new Error(`Campaign must be approved or paused to activate. Current status: ${campaign.status}`);
            }

            const { data: updated, error } = await supabase
                .from('texting_drip_campaigns')
                .update({
                    status: 'active',
                    activated_at: new Date().toISOString(),
                    activated_by: activatedBy
                })
                .eq('id', campaignId)
                .eq('organization_id', organizationId)
                .select()
                .single();

            if (error) {
                throw new Error(`Database error: ${error.message}`);
            }

            logInfo('DripCampaign', 'Campaign activated', { campaignId });

            return { success: true, campaign: updated };

        } catch (error) {
            logError('DripCampaign', 'Failed to activate campaign', {
                error: error.message,
                campaignId
            });
            throw error;
        }
    }

    async pauseDripCampaign(campaignId, organizationId, pausedBy) {
        try {
            logInfo('DripCampaign', 'Pausing drip campaign', { campaignId });

            const campaign = await this._getCampaign(campaignId, organizationId);

            if (campaign.status !== 'active') {
                throw new Error(`Campaign must be active to pause. Current status: ${campaign.status}`);
            }

            const { data: updated, error } = await supabase
                .from('texting_drip_campaigns')
                .update({
                    status: 'paused',
                    paused_at: new Date().toISOString(),
                    paused_by: pausedBy
                })
                .eq('id', campaignId)
                .eq('organization_id', organizationId)
                .select()
                .single();

            if (error) {
                throw new Error(`Database error: ${error.message}`);
            }

            logInfo('DripCampaign', 'Campaign paused', { campaignId });

            return { success: true, campaign: updated };

        } catch (error) {
            logError('DripCampaign', 'Failed to pause campaign', {
                error: error.message,
                campaignId
            });
            throw error;
        }
    }

    async submitForApproval(campaignId, organizationId, submittedBy) {
        try {
            logInfo('DripCampaign', 'Submitting campaign for approval', { campaignId });

            const campaign = await this._getCampaign(campaignId, organizationId);

            if (campaign.status !== 'draft' && campaign.status !== 'rejected') {
                throw new Error(`Campaign must be in draft or rejected status to submit. Current status: ${campaign.status}`);
            }

            const { data: steps } = await supabase
                .from('texting_drip_steps')
                .select('*')
                .eq('drip_campaign_id', campaignId);

            if (!steps || steps.length === 0) {
                throw new Error('Campaign must have at least one step before submitting');
            }

            const { data: updated, error } = await supabase
                .from('texting_drip_campaigns')
                .update({
                    status: 'pending_approval',
                    submitted_at: new Date().toISOString(),
                    submitted_by: submittedBy
                })
                .eq('id', campaignId)
                .eq('organization_id', organizationId)
                .select()
                .single();

            if (error) {
                throw new Error(`Database error: ${error.message}`);
            }

            logInfo('DripCampaign', 'Campaign submitted for approval', { campaignId });

            return { success: true, campaign: updated };

        } catch (error) {
            logError('DripCampaign', 'Failed to submit campaign for approval', {
                error: error.message,
                campaignId
            });
            throw error;
        }
    }

    async getEnrollments(campaignId, organizationId) {
        try {
            const campaign = await this._getCampaign(campaignId, organizationId);

            const { data: enrollments, error } = await supabase
                .from('texting_drip_enrollments')
                .select('*, conversation:texting_conversations(*)')
                .eq('drip_campaign_id', campaignId)
                .order('created_at', { ascending: false });

            if (error) {
                throw new Error(`Database error: ${error.message}`);
            }

            return {
                success: true,
                enrollments: enrollments || []
            };

        } catch (error) {
            logError('DripCampaign', 'Failed to get enrollments', {
                error: error.message,
                campaignId
            });
            throw error;
        }
    }

    async deleteDripCampaign(campaignId, organizationId) {
        try {
            logInfo('DripCampaign', 'Deleting drip campaign', { campaignId });

            const campaign = await this._getCampaign(campaignId, organizationId);

            if (campaign.status === 'active') {
                throw new Error('Cannot delete an active campaign. Pause it first.');
            }

            await supabase
                .from('texting_drip_enrollments')
                .delete()
                .eq('drip_campaign_id', campaignId);

            await supabase
                .from('texting_drip_steps')
                .delete()
                .eq('drip_campaign_id', campaignId);

            const { error } = await supabase
                .from('texting_drip_campaigns')
                .delete()
                .eq('id', campaignId)
                .eq('organization_id', organizationId);

            if (error) {
                throw new Error(`Database error: ${error.message}`);
            }

            logInfo('DripCampaign', 'Campaign deleted', { campaignId });

            return { success: true };

        } catch (error) {
            logError('DripCampaign', 'Failed to delete campaign', {
                error: error.message,
                campaignId
            });
            throw error;
        }
    }

    async stopEnrollment(enrollmentId, organizationId, reason = 'manual') {
        try {
            logInfo('DripCampaign', 'Stopping enrollment', { enrollmentId });

            const { data: enrollment, error: fetchError } = await supabase
                .from('texting_drip_enrollments')
                .select('*, campaign:texting_drip_campaigns(organization_id)')
                .eq('id', enrollmentId)
                .single();

            if (fetchError || !enrollment) {
                throw new Error('Enrollment not found');
            }

            if (enrollment.campaign?.organization_id !== organizationId) {
                throw new Error('Enrollment not found or access denied');
            }

            const { data: updated, error } = await supabase
                .from('texting_drip_enrollments')
                .update({
                    status: 'stopped',
                    stop_reason: reason,
                    next_step_id: null,
                    next_fire_at: null
                })
                .eq('id', enrollmentId)
                .select()
                .single();

            if (error) {
                throw new Error(`Database error: ${error.message}`);
            }

            logInfo('DripCampaign', 'Enrollment stopped', { enrollmentId, reason });

            return { success: true, enrollment: updated };

        } catch (error) {
            logError('DripCampaign', 'Failed to stop enrollment', {
                error: error.message,
                enrollmentId
            });
            throw error;
        }
    }

    async _getCampaign(campaignId, organizationId) {
        const { data: campaign, error } = await supabase
            .from('texting_drip_campaigns')
            .select('*')
            .eq('id', campaignId)
            .eq('organization_id', organizationId)
            .single();

        if (error || !campaign) {
            throw new Error('Campaign not found or access denied');
        }

        return campaign;
    }

    async _getA2PRegistration(organizationId) {
        const { data } = await supabase
            .from('texting_a2p_registrations')
            .select('*')
            .eq('organization_id', organizationId)
            .single();

        return data;
    }
}

export default new DripCampaignService();
