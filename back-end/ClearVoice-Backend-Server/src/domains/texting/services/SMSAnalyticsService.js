import { createClient } from '@supabase/supabase-js';
import { logInfo, logError, logDebug } from '../../../shared/logger.js';

const supabaseUrl = process.env.SUPABASE_URL;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

const supabase = supabaseUrl && serviceRoleKey 
    ? createClient(supabaseUrl, serviceRoleKey)
    : null;

class SMSAnalyticsService {
    async getCampaignAnalytics(organizationId, options = {}) {
        const { 
            campaignId = null,
            startDate = null, 
            endDate = null,
            campaignType = null
        } = options;

        try {
            logDebug('SMSAnalytics', 'Fetching campaign analytics', { organizationId, options });

            const analytics = {
                summary: await this.getSummaryMetrics(organizationId, options),
                campaigns: await this.getCampaignMetrics(organizationId, options),
                dailyTrends: await this.getDailyTrends(organizationId, options),
                responseBreakdown: await this.getResponseBreakdown(organizationId, options),
                topPerformingCampaigns: await this.getTopPerformingCampaigns(organizationId, options)
            };

            return analytics;

        } catch (error) {
            logError('SMSAnalytics', 'Failed to fetch analytics', { 
                error: error.message, 
                organizationId 
            });
            throw error;
        }
    }

    async getSummaryMetrics(organizationId, options = {}) {
        const { startDate, endDate, campaignType } = options;

        let scheduledQuery = supabase
            .from('sms_scheduled_campaigns')
            .select('id, status, total_leads, sent_count, failed_count, created_at')
            .eq('organization_id', organizationId);

        let dripQuery = supabase
            .from('drip_campaigns')
            .select('id, status, created_at')
            .eq('organization_id', organizationId);

        if (startDate) {
            scheduledQuery = scheduledQuery.gte('created_at', startDate);
            dripQuery = dripQuery.gte('created_at', startDate);
        }
        if (endDate) {
            scheduledQuery = scheduledQuery.lte('created_at', endDate);
            dripQuery = dripQuery.lte('created_at', endDate);
        }

        const [scheduledResult, dripResult] = await Promise.all([
            scheduledQuery,
            dripQuery
        ]);

        const scheduledCampaigns = scheduledResult.data || [];
        const dripCampaigns = dripResult.data || [];

        const { data: messageStats } = await supabase
            .from('sms_messages')
            .select('status, direction')
            .eq('organization_id', organizationId);

        const messages = messageStats || [];

        const totalSent = messages.filter(m => m.direction === 'outbound').length;
        const totalReceived = messages.filter(m => m.direction === 'inbound').length;
        const delivered = messages.filter(m => m.status === 'delivered').length;
        const failed = messages.filter(m => m.status === 'failed').length;

        const totalScheduledLeads = scheduledCampaigns.reduce((sum, c) => sum + (c.total_leads || 0), 0);
        const totalScheduledSent = scheduledCampaigns.reduce((sum, c) => sum + (c.sent_count || 0), 0);
        const totalScheduledFailed = scheduledCampaigns.reduce((sum, c) => sum + (c.failed_count || 0), 0);

        return {
            totalCampaigns: scheduledCampaigns.length + dripCampaigns.length,
            scheduledCampaigns: scheduledCampaigns.length,
            dripCampaigns: dripCampaigns.length,
            activeCampaigns: scheduledCampaigns.filter(c => c.status === 'running').length + 
                           dripCampaigns.filter(c => c.status === 'active').length,
            totalMessagesSent: totalSent,
            totalMessagesReceived: totalReceived,
            deliveryRate: totalSent > 0 ? ((delivered / totalSent) * 100).toFixed(1) : 0,
            responseRate: totalSent > 0 ? ((totalReceived / totalSent) * 100).toFixed(1) : 0,
            failureRate: totalSent > 0 ? ((failed / totalSent) * 100).toFixed(1) : 0,
            scheduledLeadsTotal: totalScheduledLeads,
            scheduledSentTotal: totalScheduledSent,
            scheduledFailedTotal: totalScheduledFailed
        };
    }

    async getCampaignMetrics(organizationId, options = {}) {
        const { campaignId, startDate, endDate, limit = 10 } = options;

        let query = supabase
            .from('sms_scheduled_campaigns')
            .select(`
                id, 
                name, 
                status, 
                total_leads, 
                sent_count, 
                failed_count, 
                created_at, 
                started_at, 
                completed_at,
                send_rate
            `)
            .eq('organization_id', organizationId)
            .order('created_at', { ascending: false })
            .limit(limit);

        if (campaignId) {
            query = query.eq('id', campaignId);
        }
        if (startDate) {
            query = query.gte('created_at', startDate);
        }
        if (endDate) {
            query = query.lte('created_at', endDate);
        }

        const { data: campaigns, error } = await query;

        if (error) throw error;

        return (campaigns || []).map(campaign => ({
            id: campaign.id,
            name: campaign.name,
            status: campaign.status,
            totalLeads: campaign.total_leads || 0,
            sent: campaign.sent_count || 0,
            failed: campaign.failed_count || 0,
            pending: (campaign.total_leads || 0) - (campaign.sent_count || 0) - (campaign.failed_count || 0),
            deliveryRate: campaign.sent_count > 0 
                ? (((campaign.sent_count - campaign.failed_count) / campaign.sent_count) * 100).toFixed(1)
                : 0,
            sendRate: campaign.send_rate || 1,
            createdAt: campaign.created_at,
            startedAt: campaign.started_at,
            completedAt: campaign.completed_at
        }));
    }

    async getDailyTrends(organizationId, options = {}) {
        const { startDate, endDate, days = 30 } = options;

        const effectiveStartDate = startDate || 
            new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString();
        const effectiveEndDate = endDate || new Date().toISOString();

        const { data: messages, error } = await supabase
            .from('sms_messages')
            .select('created_at, direction, status')
            .eq('organization_id', organizationId)
            .gte('created_at', effectiveStartDate)
            .lte('created_at', effectiveEndDate)
            .order('created_at', { ascending: true });

        if (error) throw error;

        const dailyData = {};
        
        (messages || []).forEach(msg => {
            const date = msg.created_at.split('T')[0];
            if (!dailyData[date]) {
                dailyData[date] = { date, sent: 0, received: 0, delivered: 0, failed: 0 };
            }
            if (msg.direction === 'outbound') {
                dailyData[date].sent++;
                if (msg.status === 'delivered') dailyData[date].delivered++;
                if (msg.status === 'failed') dailyData[date].failed++;
            } else {
                dailyData[date].received++;
            }
        });

        return Object.values(dailyData).sort((a, b) => a.date.localeCompare(b.date));
    }

    async getResponseBreakdown(organizationId, options = {}) {
        const { data: conversations, error } = await supabase
            .from('sms_conversations')
            .select('last_classification, status')
            .eq('organization_id', organizationId);

        if (error) throw error;

        const breakdown = {
            interested: 0,
            notInterested: 0,
            stop: 0,
            question: 0,
            other: 0,
            noResponse: 0
        };

        (conversations || []).forEach(conv => {
            const classification = conv.last_classification?.toLowerCase() || '';
            if (classification.includes('interested') && !classification.includes('not')) {
                breakdown.interested++;
            } else if (classification.includes('not_interested') || classification.includes('not interested')) {
                breakdown.notInterested++;
            } else if (classification.includes('stop') || classification.includes('opt')) {
                breakdown.stop++;
            } else if (classification.includes('question')) {
                breakdown.question++;
            } else if (classification) {
                breakdown.other++;
            } else {
                breakdown.noResponse++;
            }
        });

        return breakdown;
    }

    async getTopPerformingCampaigns(organizationId, options = {}) {
        const { limit = 5 } = options;

        const { data: campaigns, error } = await supabase
            .from('sms_scheduled_campaigns')
            .select('id, name, sent_count, total_leads, status')
            .eq('organization_id', organizationId)
            .gt('sent_count', 0)
            .order('sent_count', { ascending: false })
            .limit(limit);

        if (error) throw error;

        return (campaigns || []).map(c => ({
            id: c.id,
            name: c.name,
            sent: c.sent_count,
            totalLeads: c.total_leads,
            completionRate: c.total_leads > 0 
                ? ((c.sent_count / c.total_leads) * 100).toFixed(1) 
                : 0,
            status: c.status
        }));
    }

    async getConversationStats(organizationId, options = {}) {
        const { data: conversations, error } = await supabase
            .from('sms_conversations')
            .select('id, status, last_classification, message_count, created_at, last_message_at')
            .eq('organization_id', organizationId);

        if (error) throw error;

        const convs = conversations || [];
        const active = convs.filter(c => c.status === 'active' || c.status === 'pending_response').length;
        const closed = convs.filter(c => c.status === 'closed').length;
        const totalMessages = convs.reduce((sum, c) => sum + (c.message_count || 0), 0);

        return {
            totalConversations: convs.length,
            activeConversations: active,
            closedConversations: closed,
            totalMessages,
            averageMessagesPerConversation: convs.length > 0 
                ? (totalMessages / convs.length).toFixed(1) 
                : 0
        };
    }
}

export default new SMSAnalyticsService();
