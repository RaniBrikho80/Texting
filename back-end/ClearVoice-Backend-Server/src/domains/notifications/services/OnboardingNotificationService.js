import { getNotificationServiceInstance } from './NotificationService.js';
import { createClient } from '@supabase/supabase-js';
import { debugLog } from '../../../shared/logging-config.js';

/**
 * OnboardingNotificationService - Handles welcome sequence and onboarding notifications
 */
class OnboardingNotificationService {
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
     * Send welcome notification to new organization
     * @param {Object} params
     * @param {string} params.organizationId
     * @param {string} params.organizationName
     * @param {string} params.firstAdminUserId - Optional first admin user ID
     */
    async sendWelcomeNotification({ organizationId, organizationName, firstAdminUserId = null }) {
        try {
            debugLog('Sending welcome notification', { organizationId, organizationName });

            const result = await this.getNotificationService().createFromTemplate(
                'onboarding_welcome',
                organizationId,
                {
                    organization_name: organizationName
                },
                null, // Organization-wide notification
                {
                    actionUrl: '/campaigns/create',
                    actionLabel: 'Create First Campaign',
                    metadata: {
                        onboarding_step: 1,
                        auto_generated: true,
                        trigger: 'organization_created'
                    }
                }
            );

            console.log(`[OnboardingNotification] 🎉 Welcome notification sent to ${organizationName}`);
            return result;
        } catch (error) {
            console.error('Failed to send welcome notification:', error);
            throw error;
        }
    }

    /**
     * Send first campaign reminder (72 hours after signup)
     * @param {Object} params
     * @param {string} params.organizationId
     * @param {string} params.organizationName
     */
    async sendFirstCampaignReminder({ organizationId, organizationName }) {
        try {
            debugLog('Sending first campaign reminder', { organizationId, organizationName });

            // Check if organization already has campaigns
            const { data: campaigns } = await this._getSupabaseClient()
                .from('campaigns')
                .select('id')
                .eq('organization_id', organizationId)
                .limit(1);

            if (campaigns && campaigns.length > 0) {
                debugLog('Organization already has campaigns, skipping reminder', { organizationId });
                return { success: true, skipped: true, reason: 'has_campaigns' };
            }

            const result = await this.getNotificationService().createFromTemplate(
                'onboarding_first_campaign_reminder',
                organizationId,
                {
                    organization_name: organizationName
                },
                null,
                {
                    actionUrl: '/campaigns/create',
                    actionLabel: 'Get Started',
                    metadata: {
                        onboarding_step: 2,
                        auto_generated: true,
                        trigger: 'no_campaigns_72h'
                    }
                }
            );

            console.log(`[OnboardingNotification] 📢 First campaign reminder sent to ${organizationName}`);
            return result;
        } catch (error) {
            console.error('Failed to send first campaign reminder:', error);
            throw error;
        }
    }

    /**
     * Send receptionist setup reminder (120 hours after signup)
     * @param {Object} params
     * @param {string} params.organizationId
     * @param {string} params.organizationName
     */
    async sendReceptionistSetupReminder({ organizationId, organizationName }) {
        try {
            debugLog('Sending receptionist setup reminder', { organizationId, organizationName });

            // Check if organization already has receptionists
            const { data: receptionists } = await this._getSupabaseClient()
                .from('ai_receptionists')
                .select('id')
                .eq('organization_id', organizationId)
                .limit(1);

            if (receptionists && receptionists.length > 0) {
                debugLog('Organization already has receptionists, skipping reminder', { organizationId });
                return { success: true, skipped: true, reason: 'has_receptionists' };
            }

            const result = await this.getNotificationService().createFromTemplate(
                'onboarding_setup_receptionist',
                organizationId,
                {
                    organization_name: organizationName
                },
                null,
                {
                    actionUrl: '/receptionist/create',
                    actionLabel: 'Set Up Now',
                    metadata: {
                        onboarding_step: 3,
                        auto_generated: true,
                        trigger: 'no_receptionist_120h'
                    }
                }
            );

            console.log(`[OnboardingNotification] 🤖 Receptionist setup reminder sent to ${organizationName}`);
            return result;
        } catch (error) {
            console.error('Failed to send receptionist setup reminder:', error);
            throw error;
        }
    }

    /**
     * Process all pending onboarding notifications (cron job)
     * Should be called daily to check for organizations needing reminders
     */
    async processOnboardingReminders() {
        try {
            console.log('[OnboardingNotification] 🔄 Processing onboarding reminders...');
            const results = {
                campaign_reminders: 0,
                receptionist_reminders: 0,
                errors: []
            };

            // Find organizations created 72 hours ago without campaigns
            const threeDaysAgo = new Date(Date.now() - 72 * 60 * 60 * 1000);
            const { data: orgsForCampaignReminder } = await this._getSupabaseClient()
                .from('organizations')
                .select('id, organization_name, created_at')
                .lt('created_at', threeDaysAgo.toISOString())
                .is('deleted_at', null);

            if (orgsForCampaignReminder) {
                for (const org of orgsForCampaignReminder) {
                    try {
                        // Check if already sent reminder
                        const { data: existingNotif } = await this._getSupabaseClient()
                            .from('notifications')
                            .select('id')
                            .eq('organization_id', org.id)
                            .eq('metadata->>trigger', 'no_campaigns_72h')
                            .limit(1);

                        if (!existingNotif || existingNotif.length === 0) {
                            await this.sendFirstCampaignReminder({
                                organizationId: org.id,
                                organizationName: org.organization_name
                            });
                            results.campaign_reminders++;
                        }
                    } catch (error) {
                        results.errors.push({ organizationId: org.id, error: error.message });
                    }
                }
            }

            // Find organizations created 120 hours ago without receptionists
            const fiveDaysAgo = new Date(Date.now() - 120 * 60 * 60 * 1000);
            const { data: orgsForReceptionistReminder } = await this._getSupabaseClient()
                .from('organizations')
                .select('id, organization_name, created_at')
                .lt('created_at', fiveDaysAgo.toISOString())
                .is('deleted_at', null);

            if (orgsForReceptionistReminder) {
                for (const org of orgsForReceptionistReminder) {
                    try {
                        // Check if already sent reminder
                        const { data: existingNotif } = await this._getSupabaseClient()
                            .from('notifications')
                            .select('id')
                            .eq('organization_id', org.id)
                            .eq('metadata->>trigger', 'no_receptionist_120h')
                            .limit(1);

                        if (!existingNotif || existingNotif.length === 0) {
                            await this.sendReceptionistSetupReminder({
                                organizationId: org.id,
                                organizationName: org.organization_name
                            });
                            results.receptionist_reminders++;
                        }
                    } catch (error) {
                        results.errors.push({ organizationId: org.id, error: error.message });
                    }
                }
            }

            console.log('[OnboardingNotification] ✅ Onboarding reminders processed:', results);
            return results;
        } catch (error) {
            console.error('Failed to process onboarding reminders:', error);
            throw error;
        }
    }
}

// Export singleton instance
let instance = null;
export function getOnboardingNotificationServiceInstance() {
    if (!instance) {
        instance = new OnboardingNotificationService();
    }
    return instance;
}

export default OnboardingNotificationService;
