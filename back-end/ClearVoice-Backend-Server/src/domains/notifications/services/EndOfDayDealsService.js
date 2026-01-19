import { createClient } from '@supabase/supabase-js';
import moment from 'moment-timezone';
import { logInfo, logError, logDebug, logWarn } from '../../../shared/logger.js';
import { organizationAlertService } from './OrganizationAlertService.js';

const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

const DEAL_VALUE_PRIORITY = {
    'high': 3,
    'medium': 2,
    'low': 1
};

class EndOfDayDealsService {
    constructor() {
        this.supabase = null;
        this.lastProcessedOrgs = new Map();
    }

    _getSupabaseClient() {
        if (!this.supabase) {
            if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
                throw new Error('SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set');
            }
            
            this.supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
                auth: { autoRefreshToken: false, persistSession: false }
            });
        }
        return this.supabase;
    }

    async getOrganizationsReadyForEndOfDaySummary() {
        try {
            const { data: organizations, error } = await this._getSupabaseClient()
                .from('organizations')
                .select('id, name');

            if (error) {
                logError('EndOfDayDeals', 'Failed to fetch organizations', { error: error.message });
                return [];
            }

            const readyOrganizations = [];
            const now = new Date();

            for (const org of organizations || []) {
                const isReady = await this._isOrganizationReadyForSummary(org.id, now);
                if (isReady) {
                    readyOrganizations.push(org);
                }
            }

            return readyOrganizations;
        } catch (error) {
            logError('EndOfDayDeals', 'Error getting ready organizations', { error: error.message });
            return [];
        }
    }

    async _isOrganizationReadyForSummary(organizationId, currentTime) {
        try {
            const alertEnabled = await this._isAlertEnabled(organizationId);
            if (!alertEnabled) {
                return false;
            }

            const timezone = await this._getOrganizationTimezone(organizationId);
            const localTime = moment(currentTime).tz(timezone);
            const today = localTime.format('YYYY-MM-DD');
            
            // Check in-memory cache first
            const cacheKey = `${organizationId}_${today}`;
            if (this.lastProcessedOrgs.has(cacheKey)) {
                return false;
            }

            // Check persistent storage to prevent duplicates after restart (timezone-aware)
            const alreadySentToday = await this._hasAlreadySentToday(organizationId, localTime);
            if (alreadySentToday) {
                this.lastProcessedOrgs.set(cacheKey, true);
                return false;
            }

            const closeTime = await this._getCloseTime(organizationId, timezone);
            
            // Build exact close time moment for today
            const closeTimeMoment = localTime.clone()
                .hour(closeTime.hour)
                .minute(closeTime.minute)
                .second(0);
            
            const windowEndMoment = closeTimeMoment.clone().add(30, 'minutes');
            
            // Window: from exact close_time until 30 minutes after
            // E.g., if close_time is 17:30, window is 17:30-18:00
            const withinNotificationWindow = 
                localTime.isSameOrAfter(closeTimeMoment) && 
                localTime.isBefore(windowEndMoment);
            
            if (!withinNotificationWindow) {
                return false;
            }

            const hasActivity = await this._hasRelevantActivity(organizationId, localTime);
            return hasActivity;

        } catch (error) {
            logError('EndOfDayDeals', 'Error checking organization readiness', { organizationId, error: error.message });
            return false;
        }
    }

    async _hasAlreadySentToday(organizationId, localTime) {
        try {
            // Calculate start/end of day in the organization's timezone
            const startOfDay = localTime.clone().startOf('day').toISOString();
            const endOfDay = localTime.clone().endOf('day').toISOString();

            const { count, error } = await this._getSupabaseClient()
                .from('alert_logs')
                .select('id', { count: 'exact', head: true })
                .eq('organization_id', organizationId)
                .eq('alert_type', 'end_of_day_deals')
                .gte('created_at', startOfDay)
                .lte('created_at', endOfDay);

            if (error) {
                logWarn('EndOfDayDeals', 'Could not check alert logs, proceeding with caution', { error: error.message });
                return false;
            }

            return count > 0;
        } catch (error) {
            logWarn('EndOfDayDeals', 'Error checking if already sent today', { organizationId, error: error.message });
            return false;
        }
    }

    async _isAlertEnabled(organizationId) {
        const { data: setting } = await this._getSupabaseClient()
            .from('organization_notification_settings')
            .select('is_enabled')
            .eq('organization_id', organizationId)
            .eq('alert_type', 'end_of_day_deals')
            .single();

        return setting?.is_enabled ?? true;
    }

    async _getOrganizationTimezone(organizationId) {
        const { data: businessHours } = await this._getSupabaseClient()
            .from('business_hours')
            .select('timezone')
            .eq('organization_id', organizationId)
            .eq('is_active', true)
            .single();

        return businessHours?.timezone || 'America/New_York';
    }

    async _getCloseTime(organizationId, timezone) {
        const { data: businessHours } = await this._getSupabaseClient()
            .from('business_hours')
            .select('hours')
            .eq('organization_id', organizationId)
            .eq('is_active', true)
            .single();

        if (!businessHours?.hours) {
            return { hour: 17, minute: 0 };
        }

        const localTime = moment().tz(timezone);
        const dayOfWeek = localTime.format('dddd').toLowerCase();
        const todayHours = businessHours.hours[dayOfWeek];

        if (todayHours?.close_time) {
            const [hour, minute = 0] = todayHours.close_time.split(':').map(Number);
            return { hour, minute };
        }

        return { hour: 17, minute: 0 };
    }

    async _hasRelevantActivity(organizationId, localTime) {
        const dayOfWeek = localTime.day();
        const isWeekend = dayOfWeek === 0 || dayOfWeek === 6;

        if (isWeekend) {
            const { count: activeCampaigns } = await this._getSupabaseClient()
                .from('campaigns')
                .select('id', { count: 'exact', head: true })
                .eq('organization_id', organizationId)
                .eq('status', 'active');

            if (!activeCampaigns || activeCampaigns === 0) {
                return false;
            }
        }

        const startOfDay = localTime.clone().startOf('day').toISOString();
        const endOfDay = localTime.clone().endOf('day').toISOString();

        const { count: dealCount } = await this._getSupabaseClient()
            .from('potential_deals')
            .select('id', { count: 'exact', head: true })
            .eq('organization_id', organizationId)
            .gte('call_datetime', startOfDay)
            .lte('call_datetime', endOfDay);

        return dealCount > 0;
    }

    async aggregateDailyDeals(organizationId) {
        try {
            const timezone = await this._getOrganizationTimezone(organizationId);
            const localTime = moment().tz(timezone);
            const startOfDay = localTime.clone().startOf('day').toISOString();
            const endOfDay = localTime.clone().endOf('day').toISOString();

            logInfo('EndOfDayDeals', 'Aggregating daily deals', { organizationId, startOfDay, endOfDay });

            const { data: deals, error } = await this._getSupabaseClient()
                .from('potential_deals')
                .select(`
                    id,
                    lead_name,
                    lead_phone,
                    campaign_id,
                    ai_confidence,
                    deal_value,
                    urgency,
                    pain_points,
                    next_steps,
                    reasoning,
                    call_datetime,
                    transcript,
                    campaigns (
                        id,
                        name
                    )
                `)
                .eq('organization_id', organizationId)
                .gte('call_datetime', startOfDay)
                .lte('call_datetime', endOfDay)
                .order('ai_confidence', { ascending: false });

            if (error) {
                logError('EndOfDayDeals', 'Failed to fetch deals', { organizationId, error: error.message });
                throw error;
            }

            const totalDeals = deals?.length || 0;
            const campaignBreakdown = this._calculateCampaignBreakdown(deals || []);
            const topCampaigns = this._getTopCampaigns(campaignBreakdown);
            const rankedDeals = this._rankDeals(deals || []);
            const top10Deals = rankedDeals.slice(0, 10);

            return {
                organizationId,
                date: localTime.format('YYYY-MM-DD'),
                totalDeals,
                campaignBreakdown,
                topCampaigns,
                top10Deals,
                allDeals: rankedDeals
            };

        } catch (error) {
            logError('EndOfDayDeals', 'Error aggregating daily deals', { organizationId, error: error.message });
            throw error;
        }
    }

    _calculateCampaignBreakdown(deals) {
        const breakdown = {};

        for (const deal of deals) {
            const campaignId = deal.campaign_id || 'unknown';
            const campaignName = deal.campaigns?.name || 'Unknown Campaign';

            if (!breakdown[campaignId]) {
                breakdown[campaignId] = {
                    campaignId,
                    campaignName,
                    dealCount: 0,
                    highValueCount: 0,
                    avgConfidence: 0,
                    totalConfidence: 0
                };
            }

            breakdown[campaignId].dealCount++;
            breakdown[campaignId].totalConfidence += deal.ai_confidence || 0;

            if (deal.deal_value === 'high') {
                breakdown[campaignId].highValueCount++;
            }
        }

        for (const key of Object.keys(breakdown)) {
            if (breakdown[key].dealCount > 0) {
                breakdown[key].avgConfidence = Math.round(breakdown[key].totalConfidence / breakdown[key].dealCount);
            }
        }

        return breakdown;
    }

    _getTopCampaigns(breakdown) {
        return Object.values(breakdown)
            .sort((a, b) => {
                if (b.dealCount !== a.dealCount) {
                    return b.dealCount - a.dealCount;
                }
                return b.avgConfidence - a.avgConfidence;
            })
            .slice(0, 5);
    }

    _rankDeals(deals) {
        return deals.sort((a, b) => {
            const confA = a.ai_confidence || 0;
            const confB = b.ai_confidence || 0;

            if (confB !== confA) {
                return confB - confA;
            }

            const valueA = DEAL_VALUE_PRIORITY[a.deal_value] || 1;
            const valueB = DEAL_VALUE_PRIORITY[b.deal_value] || 1;

            return valueB - valueA;
        }).map((deal, index) => ({
            rank: index + 1,
            id: deal.id,
            leadName: deal.lead_name || 'Unknown Lead',
            leadPhone: deal.lead_phone || 'N/A',
            campaignName: deal.campaigns?.name || 'Unknown Campaign',
            confidence: deal.ai_confidence || 0,
            dealValue: deal.deal_value || 'medium',
            urgency: deal.urgency || 'none',
            reasoning: deal.reasoning || '',
            painPoints: deal.pain_points || [],
            nextSteps: deal.next_steps || [],
            callDateTime: deal.call_datetime
        }));
    }

    async sendEndOfDaySummary(organizationId) {
        try {
            logInfo('EndOfDayDeals', 'Sending end of day summary', { organizationId });

            const summary = await this.aggregateDailyDeals(organizationId);

            if (summary.totalDeals === 0) {
                logInfo('EndOfDayDeals', 'No deals to report, skipping notification', { organizationId });
                return { success: true, skipped: true, reason: 'no_deals' };
            }

            const alertData = {
                totalDeals: summary.totalDeals,
                topCampaign: summary.topCampaigns[0]?.campaignName || 'N/A',
                campaignBreakdown: summary.campaignBreakdown,
                topCampaigns: summary.topCampaigns,
                top10Deals: summary.top10Deals,
                date: summary.date,
                summaryHtml: this._generateSummaryHtml(summary)
            };

            const result = await organizationAlertService.sendAlert(organizationId, 'end_of_day_deals', alertData);

            const timezone = await this._getOrganizationTimezone(organizationId);
            const today = moment().tz(timezone).format('YYYY-MM-DD');
            this.lastProcessedOrgs.set(`${organizationId}_${today}`, true);

            logInfo('EndOfDayDeals', 'End of day summary sent', { organizationId, result });

            return result;

        } catch (error) {
            logError('EndOfDayDeals', 'Error sending end of day summary', { organizationId, error: error.message });
            return { success: false, error: error.message };
        }
    }

    _generateSummaryHtml(summary) {
        const campaignRows = summary.topCampaigns.map(c => `
            <tr>
                <td style="padding: 8px 12px; border-bottom: 1px solid #e5e7eb;">${c.campaignName}</td>
                <td style="padding: 8px 12px; border-bottom: 1px solid #e5e7eb; text-align: center;">${c.dealCount}</td>
                <td style="padding: 8px 12px; border-bottom: 1px solid #e5e7eb; text-align: center;">${c.highValueCount}</td>
                <td style="padding: 8px 12px; border-bottom: 1px solid #e5e7eb; text-align: center;">${c.avgConfidence}%</td>
            </tr>
        `).join('');

        const dealRows = summary.top10Deals.map(deal => {
            const confidenceColor = deal.confidence >= 70 ? '#10b981' : deal.confidence >= 50 ? '#f59e0b' : '#6b7280';
            const valueLabel = deal.dealValue === 'high' ? 'High' : deal.dealValue === 'medium' ? 'Medium' : 'Low';
            const valueColor = deal.dealValue === 'high' ? '#10b981' : deal.dealValue === 'medium' ? '#f59e0b' : '#6b7280';
            
            return `
                <tr>
                    <td style="padding: 12px; border-bottom: 1px solid #e5e7eb;">
                        <strong>#${deal.rank}</strong>
                    </td>
                    <td style="padding: 12px; border-bottom: 1px solid #e5e7eb;">
                        <strong>${deal.leadName}</strong><br>
                        <span style="color: #6b7280; font-size: 13px;">${deal.leadPhone}</span>
                    </td>
                    <td style="padding: 12px; border-bottom: 1px solid #e5e7eb;">${deal.campaignName}</td>
                    <td style="padding: 12px; border-bottom: 1px solid #e5e7eb; text-align: center;">
                        <span style="color: ${confidenceColor}; font-weight: 600;">${deal.confidence}%</span>
                    </td>
                    <td style="padding: 12px; border-bottom: 1px solid #e5e7eb; text-align: center;">
                        <span style="color: ${valueColor}; font-weight: 500;">${valueLabel}</span>
                    </td>
                    <td style="padding: 12px; border-bottom: 1px solid #e5e7eb;">
                        <span style="font-size: 13px; color: #374151;">${deal.reasoning?.substring(0, 100) || 'No summary available'}${deal.reasoning?.length > 100 ? '...' : ''}</span>
                    </td>
                </tr>
            `;
        }).join('');

        return `
            <div style="margin-bottom: 24px;">
                <h2 style="color: #1f2937; font-size: 18px; margin-bottom: 8px;">Summary Metrics</h2>
                <div style="display: flex; gap: 24px; flex-wrap: wrap;">
                    <div style="background: #f3f4f6; padding: 16px 24px; border-radius: 8px; min-width: 120px;">
                        <div style="font-size: 28px; font-weight: 700; color: #1f2937;">${summary.totalDeals}</div>
                        <div style="color: #6b7280; font-size: 14px;">Total Deals</div>
                    </div>
                    <div style="background: #f3f4f6; padding: 16px 24px; border-radius: 8px; min-width: 120px;">
                        <div style="font-size: 28px; font-weight: 700; color: #1f2937;">${summary.topCampaigns.length}</div>
                        <div style="color: #6b7280; font-size: 14px;">Active Campaigns</div>
                    </div>
                </div>
            </div>

            <div style="margin-bottom: 24px;">
                <h2 style="color: #1f2937; font-size: 18px; margin-bottom: 12px;">Top Performing Campaigns</h2>
                <table style="width: 100%; border-collapse: collapse; background: white; border-radius: 8px; overflow: hidden;">
                    <thead>
                        <tr style="background: #f9fafb;">
                            <th style="padding: 12px; text-align: left; font-weight: 600; color: #374151;">Campaign</th>
                            <th style="padding: 12px; text-align: center; font-weight: 600; color: #374151;">Deals</th>
                            <th style="padding: 12px; text-align: center; font-weight: 600; color: #374151;">High Value</th>
                            <th style="padding: 12px; text-align: center; font-weight: 600; color: #374151;">Avg. Confidence</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${campaignRows || '<tr><td colspan="4" style="padding: 12px; text-align: center; color: #6b7280;">No campaign data</td></tr>'}
                    </tbody>
                </table>
            </div>

            <div style="margin-bottom: 24px;">
                <h2 style="color: #1f2937; font-size: 18px; margin-bottom: 12px;">Top 10 Potential Deals</h2>
                <p style="color: #6b7280; font-size: 14px; margin-bottom: 12px;">Ranked by AI confidence score, with ties broken by estimated deal value.</p>
                <table style="width: 100%; border-collapse: collapse; background: white; border-radius: 8px; overflow: hidden;">
                    <thead>
                        <tr style="background: #f9fafb;">
                            <th style="padding: 12px; text-align: left; font-weight: 600; color: #374151;">Rank</th>
                            <th style="padding: 12px; text-align: left; font-weight: 600; color: #374151;">Lead</th>
                            <th style="padding: 12px; text-align: left; font-weight: 600; color: #374151;">Campaign</th>
                            <th style="padding: 12px; text-align: center; font-weight: 600; color: #374151;">Confidence</th>
                            <th style="padding: 12px; text-align: center; font-weight: 600; color: #374151;">Value</th>
                            <th style="padding: 12px; text-align: left; font-weight: 600; color: #374151;">AI Summary</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${dealRows || '<tr><td colspan="6" style="padding: 12px; text-align: center; color: #6b7280;">No deals to display</td></tr>'}
                    </tbody>
                </table>
            </div>
        `;
    }

    async processAllOrganizations() {
        try {
            logInfo('EndOfDayDeals', 'Starting end of day deals processing');

            const readyOrgs = await this.getOrganizationsReadyForEndOfDaySummary();

            logInfo('EndOfDayDeals', `Found ${readyOrgs.length} organizations ready for summary`);

            const results = [];
            for (const org of readyOrgs) {
                try {
                    const result = await this.sendEndOfDaySummary(org.id);
                    results.push({ organizationId: org.id, organizationName: org.name, ...result });
                } catch (error) {
                    logError('EndOfDayDeals', 'Failed to process organization', { organizationId: org.id, error: error.message });
                    results.push({ organizationId: org.id, organizationName: org.name, success: false, error: error.message });
                }
            }

            logInfo('EndOfDayDeals', 'End of day deals processing complete', { 
                processed: results.length,
                successful: results.filter(r => r.success).length
            });

            return results;

        } catch (error) {
            logError('EndOfDayDeals', 'Error processing all organizations', { error: error.message });
            return [];
        }
    }

    clearProcessedCache() {
        this.lastProcessedOrgs.clear();
    }
}

export const endOfDayDealsService = new EndOfDayDealsService();
export default EndOfDayDealsService;
