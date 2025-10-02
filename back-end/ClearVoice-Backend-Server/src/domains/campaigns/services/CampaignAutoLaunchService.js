import { createClient } from '@supabase/supabase-js';
import { logInfo, logError, logDebug } from '../../../shared/logger.js';

/**
 * Campaign Auto-Launch Service
 * Checks for campaigns with scheduled launch dates and auto-starts them
 * when the scheduled time arrives (if test call is approved)
 */
class CampaignAutoLaunchService {
    constructor() {
        // Initialize Supabase client
        const supabaseUrl = process.env.SUPABASE_URL;
        const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
        
        if (!supabaseUrl || !serviceRoleKey) {
            throw new Error('SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set');
        }
        
        this.supabase = createClient(supabaseUrl, serviceRoleKey, {
            auth: {
                autoRefreshToken: false,
                persistSession: false
            }
        });
        
        this.checkInterval = null;
        this.isRunning = false;
    }

    /**
     * Initialize and start the auto-launch scheduler
     * Checks every 60 seconds for campaigns ready to launch
     */
    initialize() {
        if (this.isRunning) {
            logDebug('CampaignAutoLaunchService', 'Service already running');
            return;
        }

        logInfo('CampaignAutoLaunchService', 'Initializing campaign auto-launch scheduler');
        
        // Run immediately on startup
        this.checkCampaignsForAutoLaunch();
        
        // Check every 60 seconds
        this.checkInterval = setInterval(() => {
            this.checkCampaignsForAutoLaunch();
        }, 60 * 1000);
        
        this.isRunning = true;
        logInfo('CampaignAutoLaunchService', 'Campaign auto-launch scheduler started (checking every 60 seconds)');
    }

    /**
     * Stop the auto-launch scheduler
     */
    stop() {
        if (this.checkInterval) {
            clearInterval(this.checkInterval);
            this.checkInterval = null;
        }
        this.isRunning = false;
        logInfo('CampaignAutoLaunchService', 'Campaign auto-launch scheduler stopped');
    }

    /**
     * Check for campaigns that need to be auto-launched
     */
    async checkCampaignsForAutoLaunch() {
        try {
            const now = new Date().toISOString();
            
            // Query campaigns that:
            // 1. Have a scheduled_launch_date <= now
            // 2. Have auto_start_enabled = true
            // 3. Are still in draft status
            // 4. Have agent_tested = true (test call completed)
            const { data: campaigns, error } = await this.supabase
                .from('campaigns')
                .select('id, name, organization_id, scheduled_launch_date, agent_tested')
                .eq('status', 'draft')
                .eq('auto_start_enabled', true)
                .eq('agent_tested', true)
                .lte('scheduled_launch_date', now)
                .not('scheduled_launch_date', 'is', null);

            if (error) {
                throw error;
            }

            if (!campaigns || campaigns.length === 0) {
                logDebug('CampaignAutoLaunchService', 'No campaigns ready for auto-launch');
                return;
            }

            logInfo('CampaignAutoLaunchService', `Found ${campaigns.length} campaign(s) ready for auto-launch`);

            // Launch each campaign
            for (const campaign of campaigns) {
                await this.launchCampaign(campaign);
            }

        } catch (error) {
            logError('CampaignAutoLaunchService', 'Error checking campaigns for auto-launch', error);
        }
    }

    /**
     * Launch a campaign (transition from draft to active)
     * @param {Object} campaign - Campaign to launch
     */
    async launchCampaign(campaign) {
        try {
            logInfo('CampaignAutoLaunchService', `Auto-launching campaign: ${campaign.name} (${campaign.id})`);

            // Update campaign status to active and set launched_at timestamp
            const { error: updateError } = await this.supabase
                .from('campaigns')
                .update({
                    status: 'active',
                    launched_at: new Date().toISOString()
                })
                .eq('id', campaign.id)
                .eq('status', 'draft'); // Double-check still in draft to avoid race conditions

            if (updateError) {
                throw updateError;
            }

            logInfo('CampaignAutoLaunchService', `Successfully auto-launched campaign: ${campaign.name} (${campaign.id})`);

        } catch (error) {
            logError('CampaignAutoLaunchService', `Failed to auto-launch campaign ${campaign.id}`, error);
        }
    }
}

// Create singleton instance
const campaignAutoLaunchService = new CampaignAutoLaunchService();

/**
 * Initialize the campaign auto-launch service
 * Call this from index.js during server startup
 */
export function initializeCampaignAutoLaunch() {
    try {
        campaignAutoLaunchService.initialize();
        logInfo('CampaignAutoLaunchService', 'Campaign auto-launch service initialized successfully');
    } catch (error) {
        logError('CampaignAutoLaunchService', 'Failed to initialize campaign auto-launch service', error);
        throw error;
    }
}

/**
 * Stop the campaign auto-launch service
 */
export function stopCampaignAutoLaunch() {
    campaignAutoLaunchService.stop();
}

export default campaignAutoLaunchService;
