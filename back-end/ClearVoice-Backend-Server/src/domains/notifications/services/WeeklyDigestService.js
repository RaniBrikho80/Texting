import { getNotificationServiceInstance } from './NotificationService.js';
import { createClient } from '@supabase/supabase-js';
import { debugLog } from '../../../shared/logging-config.js';

/**
 * WeeklyDigestService - Generates weekly summary notifications
 */
class WeeklyDigestService {
    constructor() {
        this.getNotificationService = () => getNotificationServiceInstance();
        this.supabase = null;
    }

    _getSupabaseClient() {
        if (!this.supabase) {
            const supabaseUrl = process.env.SUPABASE_URL;
            const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
            
            if (!supabaseUrl || !serviceRoleKey) {
                throw new Error('SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set');
            }
            
            this.supabase = createClient(supabaseUrl, serviceRoleKey, {
                auth: { autoRefreshToken: false, persistSession: false }
            });
        }
        
        return this.supabase;
    }

    /**
     * Generate and send weekly digest for an organization
     */
    async sendWeeklyDigest(organizationId, organizationName) {
        try {
            debugLog('Generating weekly digest', { organizationId, organizationName });

            // Calculate week range (last 7 days)
            const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);

            // Get call statistics
            const { data: calls } = await this._getSupabaseClient()
                .from('calls')
                .select('id, call_status, created_at, campaign_id')
                .eq('organization_id', organizationId)
                .gte('created_at', sevenDaysAgo.toISOString());

            const totalCalls = calls?.length || 0;

            // Get new leads
            const { count: newLeads } = await this._getSupabaseClient()
                .from('leads')
                .select('*', { count: 'exact', head: true })
                .eq('organization_id', organizationId)
                .gte('created_at', sevenDaysAgo.toISOString());

            // Get transfers
            const { count: transfersCompleted } = await this._getSupabaseClient()
                .from('call_transfers')
                .select('*', { count: 'exact', head: true })
                .eq('organization_id', organizationId)
                .eq('transfer_status', 'completed')
                .gte('created_at', sevenDaysAgo.toISOString());

            // Find top performing campaign
            let topPerformingCampaign = 'No campaigns active';
            if (calls && calls.length > 0) {
                const campaignCounts = {};
                calls.forEach(call => {
                    if (call.campaign_id) {
                        campaignCounts[call.campaign_id] = (campaignCounts[call.campaign_id] || 0) + 1;
                    }
                });

                const topCampaignId = Object.keys(campaignCounts).sort((a, b) => 
                    campaignCounts[b] - campaignCounts[a]
                )[0];

                if (topCampaignId) {
                    const { data: campaign } = await this._getSupabaseClient()
                        .from('campaigns')
                        .select('campaign_name')
                        .eq('id', topCampaignId)
                        .single();

                    if (campaign) {
                        topPerformingCampaign = campaign.campaign_name;
                    }
                }
            }

            // Skip if no activity
            if (totalCalls === 0 && (newLeads || 0) === 0) {
                debugLog('Skipping weekly digest - no activity', { organizationId });
                return { success: true, skipped: true, reason: 'no_activity' };
            }

            // Send digest notification
            const result = await this.getNotificationService().createFromTemplate(
                'weekly_digest',
                organizationId,
                {
                    total_calls: totalCalls,
                    new_leads: newLeads || 0,
                    transfers_completed: transfersCompleted || 0,
                    top_performing_campaign: topPerformingCampaign
                },
                null,
                {
                    actionUrl: '/dashboard',
                    actionLabel: 'View Full Report',
                    metadata: {
                        digest_type: 'weekly',
                        week_start: sevenDaysAgo.toISOString(),
                        week_end: new Date().toISOString(),
                        metrics: {
                            total_calls: totalCalls,
                            new_leads: newLeads || 0,
                            transfers_completed: transfersCompleted || 0
                        },
                        auto_generated: true
                    }
                }
            );

            console.log(`[WeeklyDigest] 📊 Weekly digest sent to ${organizationName}`);
            return result;
        } catch (error) {
            console.error('Failed to send weekly digest:', error);
            throw error;
        }
    }

    /**
     * Process all weekly digests (run on Friday mornings)
     */
    async processAllWeeklyDigests() {
        try {
            console.log('[WeeklyDigest] 🔄 Processing weekly digests...');
            const results = {
                sent: 0,
                skipped: 0,
                errors: []
            };

            // Get all active organizations
            const { data: organizations } = await this._getSupabaseClient()
                .from('organizations')
                .select('id, organization_name')
                .is('deleted_at', null);

            if (!organizations) {
                return results;
            }

            for (const org of organizations) {
                try {
                    const result = await this.sendWeeklyDigest(org.id, org.organization_name);
                    if (result.skipped) {
                        results.skipped++;
                    } else {
                        results.sent++;
                    }
                } catch (error) {
                    results.errors.push({ organizationId: org.id, error: error.message });
                }
            }

            console.log('[WeeklyDigest] ✅ Weekly digests processed:', results);
            return results;
        } catch (error) {
            console.error('Failed to process weekly digests:', error);
            throw error;
        }
    }
}

// Export singleton instance
let instance = null;
export function getWeeklyDigestServiceInstance() {
    if (!instance) {
        instance = new WeeklyDigestService();
    }
    return instance;
}

export default WeeklyDigestService;
