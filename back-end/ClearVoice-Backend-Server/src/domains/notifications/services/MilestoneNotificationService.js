import { getNotificationServiceInstance } from './NotificationService.js';
import { createClient } from '@supabase/supabase-js';
import { debugLog } from '../../../shared/logging-config.js';

/**
 * MilestoneNotificationService - Tracks and celebrates achievements
 */
class MilestoneNotificationService {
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
     * Check if milestone notification already sent
     */
    async _hasBeenAwarded(organizationId, milestoneName) {
        const { data } = await this._getSupabaseClient()
            .from('notifications')
            .select('id')
            .eq('organization_id', organizationId)
            .eq('metadata->>achievement_name', milestoneName)
            .limit(1);

        return data && data.length > 0;
    }

    /**
     * Send 100 calls milestone notification
     */
    async checkAnd100CallsMilestone(organizationId, organizationName) {
        try {
            const alreadyAwarded = await this._hasBeenAwarded(organizationId, '100_calls');
            if (alreadyAwarded) {
                return { success: true, skipped: true, reason: 'already_awarded' };
            }

            // Count total calls for organization
            const { count } = await this._getSupabaseClient()
                .from('calls')
                .select('*', { count: 'exact', head: true })
                .eq('organization_id', organizationId);

            if (count >= 100) {
                const result = await this.getNotificationService().createFromTemplate(
                    'milestone_100_calls',
                    organizationId,
                    {
                        organization_name: organizationName
                    },
                    null,
                    {
                        metadata: {
                            achievement_name: '100_calls',
                            achievement_tier: 'bronze',
                            total_calls: count,
                            auto_generated: true
                        }
                    }
                );

                console.log(`[Milestone] 🎯 100 calls milestone awarded to ${organizationName}`);
                return result;
            }

            return { success: true, skipped: true, reason: 'threshold_not_met' };
        } catch (error) {
            console.error('Failed to check 100 calls milestone:', error);
            throw error;
        }
    }

    /**
     * Send 1,000 calls milestone notification
     */
    async checkAnd1000CallsMilestone(organizationId, organizationName) {
        try {
            const alreadyAwarded = await this._hasBeenAwarded(organizationId, '1000_calls');
            if (alreadyAwarded) {
                return { success: true, skipped: true, reason: 'already_awarded' };
            }

            const { count } = await this._getSupabaseClient()
                .from('calls')
                .select('*', { count: 'exact', head: true })
                .eq('organization_id', organizationId);

            if (count >= 1000) {
                const result = await this.getNotificationService().createFromTemplate(
                    'milestone_1000_calls',
                    organizationId,
                    {
                        organization_name: organizationName
                    },
                    null,
                    {
                        metadata: {
                            achievement_name: '1000_calls',
                            achievement_tier: 'silver',
                            total_calls: count,
                            auto_generated: true
                        }
                    }
                );

                console.log(`[Milestone] 🏆 1,000 calls milestone awarded to ${organizationName}`);
                return result;
            }

            return { success: true, skipped: true, reason: 'threshold_not_met' };
        } catch (error) {
            console.error('Failed to check 1,000 calls milestone:', error);
            throw error;
        }
    }

    /**
     * Send first transfer milestone notification
     */
    async checkAndSendFirstTransferMilestone(organizationId, organizationName, transferTarget) {
        try {
            const alreadyAwarded = await this._hasBeenAwarded(organizationId, 'first_transfer');
            if (alreadyAwarded) {
                return { success: true, skipped: true, reason: 'already_awarded' };
            }

            const result = await this.getNotificationService().createFromTemplate(
                'milestone_first_transfer',
                organizationId,
                {
                    transfer_target: transferTarget || 'your team'
                },
                null,
                {
                    metadata: {
                        achievement_name: 'first_transfer',
                        achievement_tier: 'bronze',
                        auto_generated: true
                    }
                }
            );

            console.log(`[Milestone] ✅ First transfer milestone awarded to ${organizationName}`);
            return result;
        } catch (error) {
            console.error('Failed to send first transfer milestone:', error);
            throw error;
        }
    }

    /**
     * Send perfect week milestone (>95% answer rate)
     */
    async checkAndSendPerfectWeekMilestone(organizationId, organizationName, answerRate, totalCalls) {
        try {
            // Allow this milestone to be awarded weekly
            const oneWeekAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
            const { data: recentAward } = await this._getSupabaseClient()
                .from('notifications')
                .select('id')
                .eq('organization_id', organizationId)
                .eq('metadata->>achievement_name', 'perfect_week')
                .gte('created_at', oneWeekAgo.toISOString())
                .limit(1);

            if (recentAward && recentAward.length > 0) {
                return { success: true, skipped: true, reason: 'awarded_this_week' };
            }

            if (answerRate >= 95 && totalCalls >= 20) {
                const result = await this.getNotificationService().createFromTemplate(
                    'milestone_perfect_week',
                    organizationId,
                    {
                        organization_name: organizationName,
                        answer_rate: answerRate.toFixed(1),
                        total_calls: totalCalls
                    },
                    null,
                    {
                        metadata: {
                            achievement_name: 'perfect_week',
                            achievement_tier: 'gold',
                            answer_rate: answerRate,
                            total_calls: totalCalls,
                            auto_generated: true
                        }
                    }
                );

                console.log(`[Milestone] ⭐ Perfect week milestone awarded to ${organizationName}`);
                return result;
            }

            return { success: true, skipped: true, reason: 'threshold_not_met' };
        } catch (error) {
            console.error('Failed to send perfect week milestone:', error);
            throw error;
        }
    }

    /**
     * Process all milestone checks (nightly job)
     */
    async processAllMilestones() {
        try {
            console.log('[Milestone] 🔄 Processing milestone checks...');
            const results = {
                call_milestones: 0,
                perfect_weeks: 0,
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
                    // Check call count milestones
                    await this.checkAnd100CallsMilestone(org.id, org.organization_name);
                    await this.checkAnd1000CallsMilestone(org.id, org.organization_name);
                    results.call_milestones++;

                    // Check perfect week (past 7 days)
                    const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
                    const { data: weekCalls } = await this._getSupabaseClient()
                        .from('calls')
                        .select('call_status')
                        .eq('organization_id', org.id)
                        .gte('created_at', sevenDaysAgo.toISOString());

                    if (weekCalls && weekCalls.length >= 20) {
                        const answered = weekCalls.filter(c => 
                            c.call_status === 'completed' || c.call_status === 'answered'
                        ).length;
                        const answerRate = (answered / weekCalls.length) * 100;

                        if (answerRate >= 95) {
                            await this.checkAndSendPerfectWeekMilestone(
                                org.id,
                                org.organization_name,
                                answerRate,
                                weekCalls.length
                            );
                            results.perfect_weeks++;
                        }
                    }
                } catch (error) {
                    results.errors.push({ organizationId: org.id, error: error.message });
                }
            }

            console.log('[Milestone] ✅ Milestone processing complete:', results);
            return results;
        } catch (error) {
            console.error('Failed to process milestones:', error);
            throw error;
        }
    }
}

// Export singleton instance
let instance = null;
export function getMilestoneNotificationServiceInstance() {
    if (!instance) {
        instance = new MilestoneNotificationService();
    }
    return instance;
}

export default MilestoneNotificationService;
