import { createClient } from '@supabase/supabase-js';
import { logInfo, logError, logWarn } from '../../../shared/logger.js';
import MessagingProviderResolver from './MessagingProviderResolver.js';
import TextingBrainService from './TextingBrainService.js';
import DNCService from './DNCService.js';

const supabaseUrl = process.env.SUPABASE_URL;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!supabaseUrl || !serviceRoleKey) {
    logWarn('SMSScheduledCampaignService', 'SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set');
}

const supabase = supabaseUrl && serviceRoleKey 
    ? createClient(supabaseUrl, serviceRoleKey)
    : null;

export class SMSScheduledCampaignService {
    static async listCampaigns(organizationId) {
        const { data, error } = await supabase
            .from('sms_scheduled_campaigns')
            .select('*')
            .eq('organization_id', organizationId)
            .order('created_at', { ascending: false });

        if (error) {
            logError('SMSScheduledCampaignService', 'Failed to list campaigns', { error: error.message });
            throw new Error('Failed to list campaigns');
        }

        return data || [];
    }

    static async getCampaign(id, organizationId) {
        const { data, error } = await supabase
            .from('sms_scheduled_campaigns')
            .select('*')
            .eq('id', id)
            .eq('organization_id', organizationId)
            .single();

        if (error) {
            if (error.code === 'PGRST116') {
                return null;
            }
            logError('SMSScheduledCampaignService', 'Failed to get campaign', { error: error.message });
            throw new Error('Failed to get campaign');
        }

        return data;
    }

    static async createCampaign({
        organizationId,
        userId,
        name,
        description,
        messageTemplate,
        useAiPersonalization,
        aiContext,
        scheduledStartTime,
        timezone,
        sendRatePerMinute,
        leads
    }) {
        const { data: orgData } = await supabase
            .from('organizations')
            .select('default_messaging_service_sid, twilio_phone_number')
            .eq('id', organizationId)
            .single();

        const status = scheduledStartTime ? 'scheduled' : 'draft';

        const { data: campaign, error: campaignError } = await supabase
            .from('sms_scheduled_campaigns')
            .insert({
                organization_id: organizationId,
                created_by: userId,
                name,
                description,
                message_template: messageTemplate,
                use_ai_personalization: useAiPersonalization,
                ai_context: aiContext,
                scheduled_start_time: scheduledStartTime,
                timezone,
                send_rate_per_minute: sendRatePerMinute,
                messaging_service_sid: orgData?.default_messaging_service_sid,
                organization_phone: orgData?.twilio_phone_number,
                status,
                total_leads: leads.length,
                leads_pending: leads.length,
                leads_sent: 0,
                leads_failed: 0
            })
            .select()
            .single();

        if (campaignError) {
            logError('SMSScheduledCampaignService', 'Failed to create campaign', { error: campaignError.message });
            throw new Error('Failed to create campaign');
        }

        const leadRecords = leads.map(lead => ({
            campaign_id: campaign.id,
            phone_number: lead.phone_number,
            first_name: lead.first_name,
            last_name: lead.last_name,
            email: lead.email,
            custom_fields: lead.custom_fields || {},
            source_lead_id: lead.source_lead_id || null,
            status: 'pending'
        }));

        if (leadRecords.length > 0) {
            const { error: leadsError } = await supabase
                .from('sms_scheduled_leads')
                .insert(leadRecords);

            if (leadsError) {
                logError('SMSScheduledCampaignService', 'Failed to insert leads', { error: leadsError.message });
                await supabase.from('sms_scheduled_campaigns').delete().eq('id', campaign.id);
                throw new Error('Failed to insert leads');
            }
        }

        logInfo('SMSScheduledCampaignService', 'Campaign created', {
            campaignId: campaign.id,
            leadCount: leads.length,
            status
        });

        return campaign;
    }

    static async updateCampaign(id, organizationId, updates) {
        const campaign = await this.getCampaign(id, organizationId);
        if (!campaign) {
            throw new Error('Campaign not found');
        }

        if (campaign.status === 'running' || campaign.status === 'completed') {
            throw new Error('Cannot update a running or completed campaign');
        }

        const allowedFields = ['name', 'description', 'message_template', 'use_ai_personalization', 
                               'ai_context', 'scheduled_start_time', 'timezone', 'send_rate_per_minute'];
        
        const updateData = {};
        for (const field of allowedFields) {
            if (updates[field] !== undefined) {
                updateData[field] = updates[field];
            }
        }

        if (updateData.scheduled_start_time && campaign.status === 'draft') {
            updateData.status = 'scheduled';
        }

        const { data, error } = await supabase
            .from('sms_scheduled_campaigns')
            .update(updateData)
            .eq('id', id)
            .eq('organization_id', organizationId)
            .select()
            .single();

        if (error) {
            logError('SMSScheduledCampaignService', 'Failed to update campaign', { error: error.message });
            throw new Error('Failed to update campaign');
        }

        return data;
    }

    static async deleteCampaign(id, organizationId) {
        const campaign = await this.getCampaign(id, organizationId);
        if (!campaign) {
            throw new Error('Campaign not found');
        }

        if (campaign.status === 'running') {
            throw new Error('Cannot delete a running campaign. Please pause it first.');
        }

        await supabase.from('sms_scheduled_leads').delete().eq('campaign_id', id);

        const { error } = await supabase
            .from('sms_scheduled_campaigns')
            .delete()
            .eq('id', id)
            .eq('organization_id', organizationId);

        if (error) {
            logError('SMSScheduledCampaignService', 'Failed to delete campaign', { error: error.message });
            throw new Error('Failed to delete campaign');
        }

        logInfo('SMSScheduledCampaignService', 'Campaign deleted', { campaignId: id });
    }

    static async startCampaign(id, organizationId) {
        const campaign = await this.getCampaign(id, organizationId);
        if (!campaign) {
            throw new Error('Campaign not found');
        }

        if (campaign.status === 'running') {
            return campaign;
        }

        if (campaign.status === 'completed') {
            throw new Error('Cannot restart a completed campaign');
        }

        const { data, error } = await supabase
            .from('sms_scheduled_campaigns')
            .update({ status: 'running' })
            .eq('id', id)
            .eq('organization_id', organizationId)
            .select()
            .single();

        if (error) {
            throw new Error('Failed to start campaign');
        }

        this.processCampaignLeads(id, organizationId).catch(err => {
            logError('SMSScheduledCampaignService', 'Error processing campaign leads', { error: err.message });
        });

        return data;
    }

    static async pauseCampaign(id, organizationId) {
        const campaign = await this.getCampaign(id, organizationId);
        if (!campaign) {
            throw new Error('Campaign not found');
        }

        if (campaign.status !== 'running') {
            throw new Error('Campaign is not running');
        }

        const { data, error } = await supabase
            .from('sms_scheduled_campaigns')
            .update({ status: 'paused' })
            .eq('id', id)
            .eq('organization_id', organizationId)
            .select()
            .single();

        if (error) {
            throw new Error('Failed to pause campaign');
        }

        return data;
    }

    static async processCampaignLeads(campaignId, organizationId) {
        const campaign = await this.getCampaign(campaignId, organizationId);
        if (!campaign || campaign.status !== 'running') {
            return;
        }

        const batchSize = Math.min(campaign.send_rate_per_minute || 60, 100);

        const { data: leads, error } = await supabase
            .from('sms_scheduled_leads')
            .select('*')
            .eq('campaign_id', campaignId)
            .eq('status', 'pending')
            .limit(batchSize);

        if (error || !leads || leads.length === 0) {
            if (leads?.length === 0) {
                await supabase
                    .from('sms_scheduled_campaigns')
                    .update({ status: 'completed', completed_at: new Date().toISOString() })
                    .eq('id', campaignId);
                logInfo('SMSScheduledCampaignService', 'Campaign completed', { campaignId });
            }
            return;
        }

        for (const lead of leads) {
            const latestCampaign = await this.getCampaign(campaignId, organizationId);
            if (!latestCampaign || latestCampaign.status !== 'running') {
                logInfo('SMSScheduledCampaignService', 'Campaign stopped, aborting batch', { campaignId });
                return;
            }

            try {
                const isDNC = await DNCService.checkDNC(organizationId, lead.phone_number);
                if (isDNC) {
                    await this.updateLeadStatus(lead.id, 'failed', 'Phone number is on DNC list');
                    await this.incrementCampaignCounter(campaignId, 'leads_failed');
                    continue;
                }

                let messageBody = campaign.message_template;
                messageBody = messageBody.replace(/{first_name}/g, lead.first_name || '');
                messageBody = messageBody.replace(/{last_name}/g, lead.last_name || '');
                messageBody = messageBody.replace(/{email}/g, lead.email || '');

                if (campaign.use_ai_personalization && campaign.ai_context) {
                    try {
                        const aiMessage = await TextingBrainService.generatePersonalizedMessage({
                            template: messageBody,
                            context: campaign.ai_context,
                            leadData: {
                                firstName: lead.first_name,
                                lastName: lead.last_name,
                                email: lead.email
                            }
                        });
                        if (aiMessage) {
                            messageBody = aiMessage;
                        }
                    } catch (aiError) {
                        logWarn('SMSScheduledCampaignService', 'AI personalization failed, using template', {
                            error: aiError.message
                        });
                    }
                }

                const provider = await MessagingProviderResolver.getProviderForOrganization(organizationId);
                const result = await provider.sendSMS({
                    organizationId,
                    toPhone: lead.phone_number,
                    body: messageBody.trim(),
                    messagingServiceSid: campaign.messaging_service_sid,
                    messagingProfileId: campaign.messaging_profile_id,
                    fromPhone: campaign.organization_phone
                });

                if (result.success) {
                    const messageId = result.messageSid || result.messageId;
                    await this.updateLeadStatus(lead.id, 'sent', null, messageId, result.provider);
                    await this.incrementCampaignCounter(campaignId, 'leads_sent');
                    await this.decrementCampaignCounter(campaignId, 'leads_pending');
                } else {
                    throw new Error(result.error || 'Failed to send SMS');
                }

            } catch (sendError) {
                logError('SMSScheduledCampaignService', 'Failed to send message', {
                    leadId: lead.id,
                    error: sendError.message
                });
                await this.updateLeadStatus(lead.id, 'failed', sendError.message);
                await this.incrementCampaignCounter(campaignId, 'leads_failed');
            }
        }

        setTimeout(() => {
            this.processCampaignLeads(campaignId, organizationId);
        }, 60000);
    }

    static async updateLeadStatus(leadId, status, errorMessage = null, messageSid = null, provider = null) {
        const updateData = { 
            status,
            sent_at: status === 'sent' ? new Date().toISOString() : null
        };
        if (errorMessage) {
            updateData.error_message = errorMessage;
        }
        if (messageSid) {
            updateData.message_sid = messageSid;
        }
        if (provider) {
            updateData.provider = provider;
        }

        await supabase
            .from('sms_scheduled_leads')
            .update(updateData)
            .eq('id', leadId);
    }

    static async incrementCampaignCounter(campaignId, field) {
        const { data } = await supabase
            .from('sms_scheduled_campaigns')
            .select(field)
            .eq('id', campaignId)
            .single();

        if (data) {
            await supabase
                .from('sms_scheduled_campaigns')
                .update({ [field]: (data[field] || 0) + 1 })
                .eq('id', campaignId);
        }
    }

    static async decrementCampaignCounter(campaignId, field) {
        const { data } = await supabase
            .from('sms_scheduled_campaigns')
            .select(field)
            .eq('id', campaignId)
            .single();

        if (data && data[field] > 0) {
            await supabase
                .from('sms_scheduled_campaigns')
                .update({ [field]: data[field] - 1 })
                .eq('id', campaignId);
        }
    }

    static async getCampaignStats(id, organizationId) {
        const campaign = await this.getCampaign(id, organizationId);
        if (!campaign) {
            throw new Error('Campaign not found');
        }

        const { data: leads } = await supabase
            .from('sms_scheduled_leads')
            .select('status')
            .eq('campaign_id', id);

        const stats = {
            total_leads: campaign.total_leads,
            leads_sent: campaign.leads_sent,
            leads_pending: campaign.leads_pending,
            leads_failed: campaign.leads_failed,
            delivery_rate: campaign.total_leads > 0 
                ? Math.round((campaign.leads_sent / campaign.total_leads) * 100) 
                : 0
        };

        if (campaign.status === 'running' && campaign.leads_pending > 0) {
            const minutesRemaining = Math.ceil(campaign.leads_pending / (campaign.send_rate_per_minute || 60));
            const estimatedCompletion = new Date(Date.now() + minutesRemaining * 60000);
            stats.estimated_completion_time = estimatedCompletion.toISOString();
        }

        return stats;
    }

    static async listVoiceCampaigns(organizationId) {
        const { data, error } = await supabase
            .from('campaigns')
            .select('id, name, status, created_at')
            .eq('organization_id', organizationId)
            .order('created_at', { ascending: false });

        if (error) {
            logError('SMSScheduledCampaignService', 'Failed to list voice campaigns', { error: error.message });
            throw new Error('Failed to list voice campaigns');
        }

        const campaignsWithLeadCounts = await Promise.all((data || []).map(async (campaign) => {
            const { count } = await supabase
                .from('leads')
                .select('*', { count: 'exact', head: true })
                .eq('campaign_id', campaign.id);

            return {
                ...campaign,
                lead_count: count || 0
            };
        }));

        return campaignsWithLeadCounts;
    }

    static async getVoiceCampaignLeads(voiceCampaignId, organizationId) {
        const { data: campaign, error: campaignError } = await supabase
            .from('campaigns')
            .select('id, name, organization_id')
            .eq('id', voiceCampaignId)
            .eq('organization_id', organizationId)
            .single();

        if (campaignError || !campaign) {
            throw new Error('Voice campaign not found or access denied');
        }

        const { data: leads, error: leadsError } = await supabase
            .from('leads')
            .select('id, phone_number, first_name, last_name, email_address, full_name')
            .eq('campaign_id', voiceCampaignId);

        if (leadsError) {
            logError('SMSScheduledCampaignService', 'Failed to fetch voice campaign leads', { error: leadsError.message });
            throw new Error('Failed to fetch voice campaign leads');
        }

        const formattedLeads = (leads || []).map(lead => ({
            source_lead_id: lead.id,
            phone_number: lead.phone_number,
            first_name: lead.first_name || (lead.full_name ? lead.full_name.split(' ')[0] : null),
            last_name: lead.last_name || (lead.full_name ? lead.full_name.split(' ').slice(1).join(' ') : null),
            email: lead.email_address
        })).filter(lead => lead.phone_number);

        logInfo('SMSScheduledCampaignService', 'Fetched voice campaign leads for import', {
            voiceCampaignId,
            leadCount: formattedLeads.length
        });

        return {
            campaign: {
                id: campaign.id,
                name: campaign.name
            },
            leads: formattedLeads
        };
    }
}
