import { createClient } from '@supabase/supabase-js';
import { logInfo, logError, logDebug } from '../../../shared/logger.js';

const supabaseUrl = process.env.SUPABASE_URL;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

const supabase = supabaseUrl && serviceRoleKey 
    ? createClient(supabaseUrl, serviceRoleKey)
    : null;

class SMSAnalyticsService {
    async safeQuery(queryFn, defaultValue = []) {
        try {
            const result = await queryFn();
            if (result.error) {
                if (result.error.message?.includes('schema cache') || 
                    result.error.message?.includes('does not exist') ||
                    result.error.code === '42P01') {
                    logDebug('SMSAnalytics', 'Table not found, returning default', { error: result.error.message });
                    return { data: defaultValue, error: null };
                }
                throw result.error;
            }
            return result;
        } catch (error) {
            if (error.message?.includes('schema cache') || 
                error.message?.includes('does not exist') ||
                error.code === '42P01') {
                logDebug('SMSAnalytics', 'Table not found, returning default', { error: error.message });
                return { data: defaultValue, error: null };
            }
            throw error;
        }
    }

    async getCampaignAnalytics(organizationId, options = {}) {
        const { 
            campaignId = null,
            startDate = null, 
            endDate = null,
            campaignType = null
        } = options;

        try {
            logDebug('SMSAnalytics', 'Fetching campaign analytics', { organizationId, options });

            const [summary, campaigns, dailyTrends, responseBreakdown, topPerformingCampaigns, aiJourneyMetrics] = 
                await Promise.all([
                    this.getSummaryMetrics(organizationId, options),
                    this.getCampaignMetrics(organizationId, options),
                    this.getDailyTrends(organizationId, options),
                    this.getResponseBreakdown(organizationId, options),
                    this.getTopPerformingCampaigns(organizationId, options),
                    this.getAIJourneyMetrics(organizationId, options)
                ]);

            return {
                summary,
                campaigns,
                dailyTrends,
                responseBreakdown,
                topPerformingCampaigns,
                aiJourneyMetrics
            };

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

        const [scheduledResult, dripResult, journeyResult, messageResult] = await Promise.all([
            this.safeQuery(() => {
                let q = supabase
                    .from('sms_scheduled_campaigns')
                    .select('id, status, total_leads, sent_count, failed_count, created_at')
                    .eq('organization_id', organizationId);
                if (startDate) q = q.gte('created_at', startDate);
                if (endDate) q = q.lte('created_at', endDate);
                return q;
            }),
            this.safeQuery(() => {
                let q = supabase
                    .from('drip_campaigns')
                    .select('id, status, created_at')
                    .eq('organization_id', organizationId);
                if (startDate) q = q.gte('created_at', startDate);
                if (endDate) q = q.lte('created_at', endDate);
                return q;
            }),
            this.safeQuery(() => {
                let q = supabase
                    .from('sms_ai_journeys')
                    .select('id, status, total_enrollments, total_messages_sent, total_responses_received, total_conversions, created_at')
                    .eq('organization_id', organizationId);
                if (startDate) q = q.gte('created_at', startDate);
                if (endDate) q = q.lte('created_at', endDate);
                return q;
            }),
            this.safeQuery(() => supabase
                .from('sms_messages')
                .select('status, direction')
                .eq('organization_id', organizationId)
            )
        ]);

        const scheduledCampaigns = scheduledResult.data || [];
        const dripCampaigns = dripResult.data || [];
        const aiJourneys = journeyResult.data || [];
        const messages = messageResult.data || [];

        const totalSent = messages.filter(m => m.direction === 'outbound').length;
        const totalReceived = messages.filter(m => m.direction === 'inbound').length;
        const delivered = messages.filter(m => m.status === 'delivered').length;
        const failed = messages.filter(m => m.status === 'failed').length;

        const totalScheduledLeads = scheduledCampaigns.reduce((sum, c) => sum + (c.total_leads || 0), 0);
        const totalScheduledSent = scheduledCampaigns.reduce((sum, c) => sum + (c.sent_count || 0), 0);
        const totalScheduledFailed = scheduledCampaigns.reduce((sum, c) => sum + (c.failed_count || 0), 0);

        const totalJourneyEnrollments = aiJourneys.reduce((sum, j) => sum + (j.total_enrollments || 0), 0);
        const totalJourneyConversions = aiJourneys.reduce((sum, j) => sum + (j.total_conversions || 0), 0);

        return {
            totalCampaigns: scheduledCampaigns.length + dripCampaigns.length + aiJourneys.length,
            scheduledCampaigns: scheduledCampaigns.length,
            dripCampaigns: dripCampaigns.length,
            aiJourneys: aiJourneys.length,
            activeCampaigns: scheduledCampaigns.filter(c => c.status === 'running').length + 
                           dripCampaigns.filter(c => c.status === 'active').length +
                           aiJourneys.filter(j => j.status === 'active').length,
            totalMessagesSent: totalSent,
            totalMessagesReceived: totalReceived,
            deliveryRate: totalSent > 0 ? ((delivered / totalSent) * 100).toFixed(1) : 0,
            responseRate: totalSent > 0 ? ((totalReceived / totalSent) * 100).toFixed(1) : 0,
            failureRate: totalSent > 0 ? ((failed / totalSent) * 100).toFixed(1) : 0,
            scheduledLeadsTotal: totalScheduledLeads,
            scheduledSentTotal: totalScheduledSent,
            scheduledFailedTotal: totalScheduledFailed,
            aiJourneyEnrollments: totalJourneyEnrollments,
            aiJourneyConversions: totalJourneyConversions,
            aiConversionRate: totalJourneyEnrollments > 0 
                ? ((totalJourneyConversions / totalJourneyEnrollments) * 100).toFixed(1) 
                : 0
        };
    }

    async getCampaignMetrics(organizationId, options = {}) {
        const { campaignId, startDate, endDate, limit = 10 } = options;

        const result = await this.safeQuery(() => {
            let q = supabase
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

            if (campaignId) q = q.eq('id', campaignId);
            if (startDate) q = q.gte('created_at', startDate);
            if (endDate) q = q.lte('created_at', endDate);
            return q;
        });

        const campaigns = result.data || [];

        return campaigns.map(campaign => ({
            id: campaign.id,
            name: campaign.name,
            type: 'scheduled',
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

        const result = await this.safeQuery(() => supabase
            .from('sms_messages')
            .select('created_at, direction, status')
            .eq('organization_id', organizationId)
            .gte('created_at', effectiveStartDate)
            .lte('created_at', effectiveEndDate)
            .order('created_at', { ascending: true })
        );

        const messages = result.data || [];
        const dailyData = {};
        
        messages.forEach(msg => {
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
        const result = await this.safeQuery(() => supabase
            .from('texting_conversations')
            .select('classification, status')
            .eq('organization_id', organizationId)
        );

        const conversations = result.data || [];

        const breakdown = {
            interested: 0,
            notInterested: 0,
            stop: 0,
            question: 0,
            other: 0,
            noResponse: 0
        };

        conversations.forEach(conv => {
            const classification = conv.classification?.toLowerCase() || '';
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

        const result = await this.safeQuery(() => supabase
            .from('sms_scheduled_campaigns')
            .select('id, name, sent_count, total_leads, status')
            .eq('organization_id', organizationId)
            .gt('sent_count', 0)
            .order('sent_count', { ascending: false })
            .limit(limit)
        );

        const campaigns = result.data || [];

        return campaigns.map(c => ({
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

    async getAIJourneyMetrics(organizationId, options = {}) {
        const { startDate, endDate } = options;

        const [journeysResult, enrollmentsResult] = await Promise.all([
            this.safeQuery(() => {
                let q = supabase
                    .from('sms_ai_journeys')
                    .select('id, name, status, brand_voice, total_enrollments, active_enrollments, total_messages_sent, total_responses_received, total_conversions, created_at')
                    .eq('organization_id', organizationId);
                if (startDate) q = q.gte('created_at', startDate);
                if (endDate) q = q.lte('created_at', endDate);
                return q;
            }),
            this.safeQuery(() => {
                let q = supabase
                    .from('sms_ai_journey_enrollments')
                    .select('id, journey_id, status, current_step, created_at, completed_at')
                    .eq('organization_id', organizationId);
                return q;
            })
        ]);

        const journeys = journeysResult.data || [];
        const enrollments = enrollmentsResult.data || [];

        const totalEnrollments = journeys.reduce((sum, j) => sum + (j.total_enrollments || 0), 0);
        const activeEnrollments = journeys.reduce((sum, j) => sum + (j.active_enrollments || 0), 0);
        const totalMessagesSent = journeys.reduce((sum, j) => sum + (j.total_messages_sent || 0), 0);
        const totalResponses = journeys.reduce((sum, j) => sum + (j.total_responses_received || 0), 0);
        const totalConversions = journeys.reduce((sum, j) => sum + (j.total_conversions || 0), 0);

        const enrollmentsByStatus = {
            active: enrollments.filter(e => e.status === 'active').length,
            completed: enrollments.filter(e => e.status === 'completed').length,
            converted: enrollments.filter(e => e.status === 'converted').length,
            stopped: enrollments.filter(e => e.status === 'stopped' || e.status === 'unsubscribed').length
        };

        const journeysList = journeys.map(j => ({
            id: j.id,
            name: j.name,
            status: j.status,
            brandVoice: j.brand_voice,
            totalEnrollments: j.total_enrollments || 0,
            activeEnrollments: j.active_enrollments || 0,
            messagesSent: j.total_messages_sent || 0,
            responses: j.total_responses_received || 0,
            conversions: j.total_conversions || 0,
            conversionRate: (j.total_enrollments || 0) > 0 
                ? (((j.total_conversions || 0) / j.total_enrollments) * 100).toFixed(1)
                : 0,
            responseRate: (j.total_messages_sent || 0) > 0
                ? (((j.total_responses_received || 0) / j.total_messages_sent) * 100).toFixed(1)
                : 0,
            createdAt: j.created_at
        }));

        return {
            totalJourneys: journeys.length,
            activeJourneys: journeys.filter(j => j.status === 'active').length,
            totalEnrollments,
            activeEnrollments,
            totalMessagesSent,
            totalResponses,
            totalConversions,
            overallConversionRate: totalEnrollments > 0 
                ? ((totalConversions / totalEnrollments) * 100).toFixed(1)
                : 0,
            overallResponseRate: totalMessagesSent > 0
                ? ((totalResponses / totalMessagesSent) * 100).toFixed(1)
                : 0,
            enrollmentsByStatus,
            journeys: journeysList
        };
    }

    async getConversationStats(organizationId, options = {}) {
        const result = await this.safeQuery(() => supabase
            .from('texting_conversations')
            .select('id, status, classification, created_at, updated_at')
            .eq('organization_id', organizationId)
        );

        const convs = result.data || [];
        const active = convs.filter(c => c.status === 'active' || c.status === 'pending_response').length;
        const closed = convs.filter(c => c.status === 'closed').length;

        return {
            totalConversations: convs.length,
            activeConversations: active,
            closedConversations: closed
        };
    }

    async getHourlyHeatmap(organizationId, options = {}) {
        const { days = 7 } = options;
        const startDate = new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString();

        const result = await this.safeQuery(() => supabase
            .from('sms_messages')
            .select('created_at, direction')
            .eq('organization_id', organizationId)
            .eq('direction', 'outbound')
            .gte('created_at', startDate)
        );

        const messages = result.data || [];
        
        const heatmap = Array(7).fill(null).map(() => Array(24).fill(0));
        
        messages.forEach(msg => {
            const date = new Date(msg.created_at);
            const dayOfWeek = date.getDay();
            const hour = date.getHours();
            heatmap[dayOfWeek][hour]++;
        });

        return {
            data: heatmap,
            labels: {
                days: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
                hours: Array.from({ length: 24 }, (_, i) => `${i}:00`)
            }
        };
    }
}

export default new SMSAnalyticsService();
