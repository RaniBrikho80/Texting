import { getNotificationServiceInstance } from './NotificationService.js';
import { createClient } from '@supabase/supabase-js';
import { debugLog } from '../../../shared/logging-config.js';

/**
 * EducationTipService - Sends contextual tips based on usage patterns
 */
class EducationTipService {
    constructor() {
        this.getNotificationService = () => getNotificationServiceInstance();
        this.supabase = null;
        
        // Cooldown: 14 days between tips for same organization
        this.tipCooldownDays = 14;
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
     * Check if tip was recently sent to organization
     */
    async _canSendTip(organizationId, tipName) {
        const cooldownDate = new Date(Date.now() - this.tipCooldownDays * 24 * 60 * 60 * 1000);
        
        const { data } = await this._getSupabaseClient()
            .from('notifications')
            .select('id')
            .eq('organization_id', organizationId)
            .eq('metadata->>tip_name', tipName)
            .gte('created_at', cooldownDate.toISOString())
            .limit(1);

        return !data || data.length === 0;
    }

    /**
     * Send campaign timing optimization tip
     */
    async sendTimingOptimizationTip(organizationId, organizationName) {
        try {
            const canSend = await this._canSendTip(organizationId, 'timing_optimization');
            if (!canSend) {
                return { success: true, skipped: true, reason: 'cooldown' };
            }

            const result = await this.getNotificationService().createFromTemplate(
                'tip_optimize_campaign_timing',
                organizationId,
                {
                    optimal_start: '10:00 AM',
                    optimal_end: '2:00 PM',
                    improvement_percentage: '35'
                },
                null,
                {
                    actionUrl: '/campaigns',
                    actionLabel: 'Update Schedule',
                    metadata: {
                        tip_name: 'timing_optimization',
                        tip_category: 'optimization',
                        auto_generated: true
                    }
                }
            );

            console.log(`[EducationTip] 💡 Timing optimization tip sent to ${organizationName}`);
            return result;
        } catch (error) {
            console.error('Failed to send timing optimization tip:', error);
            throw error;
        }
    }

    /**
     * Send phone book setup tip
     */
    async sendPhoneBookTip(organizationId, organizationName) {
        try {
            // Check if organization has phone book entries
            const { count } = await this._getSupabaseClient()
                .from('phone_book_entries')
                .select('*', { count: 'exact', head: true })
                .eq('organization_id', organizationId);

            if (count > 0) {
                return { success: true, skipped: true, reason: 'has_phone_book' };
            }

            const canSend = await this._canSendTip(organizationId, 'phone_book_setup');
            if (!canSend) {
                return { success: true, skipped: true, reason: 'cooldown' };
            }

            const result = await this.getNotificationService().createFromTemplate(
                'tip_use_phone_book',
                organizationId,
                {},
                null,
                {
                    actionUrl: '/settings/phone-book',
                    actionLabel: 'Set Up Phone Book',
                    metadata: {
                        tip_name: 'phone_book_setup',
                        tip_category: 'feature_adoption',
                        auto_generated: true
                    }
                }
            );

            console.log(`[EducationTip] 📞 Phone book tip sent to ${organizationName}`);
            return result;
        } catch (error) {
            console.error('Failed to send phone book tip:', error);
            throw error;
        }
    }

    /**
     * Send voice selection tip
     */
    async sendVoiceSelectionTip(organizationId, organizationName) {
        try {
            // Check if organization uses multiple voices
            const { data: campaigns } = await this._getSupabaseClient()
                .from('campaigns')
                .select('voice_id')
                .eq('organization_id', organizationId)
                .not('voice_id', 'is', null);

            const uniqueVoices = new Set(campaigns?.map(c => c.voice_id));
            if (uniqueVoices.size > 1) {
                return { success: true, skipped: true, reason: 'uses_multiple_voices' };
            }

            const canSend = await this._canSendTip(organizationId, 'voice_selection');
            if (!canSend) {
                return { success: true, skipped: true, reason: 'cooldown' };
            }

            const result = await this.getNotificationService().createFromTemplate(
                'tip_voice_selection',
                organizationId,
                {},
                null,
                {
                    actionUrl: '/campaigns/create',
                    actionLabel: 'Try Different Voices',
                    metadata: {
                        tip_name: 'voice_selection',
                        tip_category: 'optimization',
                        auto_generated: true
                    }
                }
            );

            console.log(`[EducationTip] 🎤 Voice selection tip sent to ${organizationName}`);
            return result;
        } catch (error) {
            console.error('Failed to send voice selection tip:', error);
            throw error;
        }
    }

    /**
     * Send AI receptionist benefits tip
     */
    async sendReceptionistBenefitsTip(organizationId, organizationName) {
        try {
            // Check if receptionist has basic config
            const { data: receptionists } = await this._getSupabaseClient()
                .from('ai_receptionists')
                .select('escalation_settings, working_hours')
                .eq('organization_id', organizationId);

            if (!receptionists || receptionists.length === 0) {
                return { success: true, skipped: true, reason: 'no_receptionist' };
            }

            // Check if they have advanced features enabled
            const hasAdvancedConfig = receptionists.some(r => 
                r.escalation_settings || r.working_hours
            );

            if (hasAdvancedConfig) {
                return { success: true, skipped: true, reason: 'already_configured' };
            }

            const canSend = await this._canSendTip(organizationId, 'receptionist_benefits');
            if (!canSend) {
                return { success: true, skipped: true, reason: 'cooldown' };
            }

            const result = await this.getNotificationService().createFromTemplate(
                'tip_ai_receptionist_benefits',
                organizationId,
                {},
                null,
                {
                    actionUrl: '/receptionist/settings',
                    actionLabel: 'Configure Features',
                    metadata: {
                        tip_name: 'receptionist_benefits',
                        tip_category: 'feature_adoption',
                        auto_generated: true
                    }
                }
            );

            console.log(`[EducationTip] 🤖 Receptionist benefits tip sent to ${organizationName}`);
            return result;
        } catch (error) {
            console.error('Failed to send receptionist benefits tip:', error);
            throw error;
        }
    }

    /**
     * Process all education tips (run weekly)
     * Maximum 2 tips per week per organization
     */
    async processAllEducationTips() {
        try {
            console.log('[EducationTip] 🔄 Processing education tips...');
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

            const tips = [
                this.sendPhoneBookTip.bind(this),
                this.sendVoiceSelectionTip.bind(this),
                this.sendReceptionistBenefitsTip.bind(this),
                this.sendTimingOptimizationTip.bind(this)
            ];

            for (const org of organizations) {
                try {
                    // Check how many tips sent in last 7 days
                    const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
                    const { count: recentTips } = await this._getSupabaseClient()
                        .from('notifications')
                        .select('*', { count: 'exact', head: true })
                        .eq('organization_id', org.id)
                        .eq('metadata->>tip_category', 'optimization')
                        .gte('created_at', sevenDaysAgo.toISOString());

                    // Maximum 2 tips per week
                    if (recentTips >= 2) {
                        results.skipped++;
                        continue;
                    }

                    // Try each tip until one succeeds or all are skipped
                    for (const tipFn of tips) {
                        const result = await tipFn(org.id, org.organization_name);
                        if (!result.skipped) {
                            results.sent++;
                            break; // Only send one tip per run
                        }
                    }
                } catch (error) {
                    results.errors.push({ organizationId: org.id, error: error.message });
                }
            }

            console.log('[EducationTip] ✅ Education tips processed:', results);
            return results;
        } catch (error) {
            console.error('Failed to process education tips:', error);
            throw error;
        }
    }
}

// Export singleton instance
let instance = null;
export function getEducationTipServiceInstance() {
    if (!instance) {
        instance = new EducationTipService();
    }
    return instance;
}

export default EducationTipService;
