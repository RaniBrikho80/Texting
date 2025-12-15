import { createClient } from '@supabase/supabase-js';
import twilio from 'twilio';
import dotenv from 'dotenv';
import { createUltravoxCall, getUltravoxCallDetails } from '../../telephony/services/ultravox.js';
// import { analyzeTranscriptWithAI } from './ai-transcript-analyzer.js'; // Not used in this refactor directly
import callTracker from '../../telephony/services/transfers.js';
import { getMatchingDID, getTwilioClientForOrganization } from '../../telephony/services/dids.js'; // Added getTwilioClientForOrganization
import CampaignEngine from './CampaignEngine.js';
import unifiedConcurrencyManager from '../../telephony/services/UnifiedConcurrencyManager.js';
import { DISABLE_AUTODIALER_DEBUG_LOGS } from '../../../shared/logging-config.js';
import DIDCallLimitService from '../../telephony/services/DIDCallLimitService.js';
import CampaignLogger from '../../../../utils/CampaignLogger.js';
import { logInfo, logError, logWarn, logDebug } from '../../../shared/logger.js';
import billingService from '../../billing/services/BillingService.js';
import DNCService from '../../texting/services/DNCService.js';
import tcpaComplianceService from '../../telephony/services/TCPAComplianceService.js';

// Load environment variables
dotenv.config();

// Validate required environment variables
const supabaseUrl = process.env.SUPABASE_URL;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!supabaseUrl || !serviceRoleKey) {
    throw new Error('SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set in environment variables');
}

// Initialize Supabase client with service role key for backend operations
const supabase = createClient(
    supabaseUrl,
    serviceRoleKey,
    {
        auth: {
            autoRefreshToken: false,
            persistSession: false
        }
    }
);

// CRITICAL: Twilio sub-accounts default to 1 CPS (Calls Per Second).
// The master account CPS limit does NOT inherit to sub-accounts.
// Each org must request a CPS increase from Twilio for their sub-account separately.
// Setting this higher than the sub-account's actual CPS causes "initiated" call backlog.
const DEFAULT_DIALING_RATE = 1; // 1 call per second (matches Twilio sub-account default CPS)
const DEFAULT_MAX_CONCURRENT_CALLS = 50; // Match Ultravox capacity for full utilization
const DEFAULT_IS_ACTIVE = false;

class Mutex {
    constructor() {
        this._locked = false;
        this._waiting = [];
    }

    lock() {
        return new Promise(resolve => {
            if (!this._locked) {
                this._locked = true;
                resolve();
            } else {
                this._waiting.push(resolve);
            }
        });
    }

    unlock() {
        if (this._waiting.length > 0) {
            const nextResolve = this._waiting.shift();
            nextResolve();
        } else {
            this._locked = false;
        }
    }
}

class Autodialer {
    constructor() {
        logInfo('Autodialer', '=== Autodialer Multi-Tenant Initialization ===');
        this.orgConfigs = new Map();
        // This master client should only be used for operations that genuinely require master account privileges,
        // not for per-organization call operations.
        this.masterTwilioClient = null;
        
        if (process.env.TWILIO_MASTER_ACCOUNT_SID && process.env.TWILIO_MASTER_AUTH_TOKEN) {
            try {
                this.masterTwilioClient = twilio(process.env.TWILIO_MASTER_ACCOUNT_SID, process.env.TWILIO_MASTER_AUTH_TOKEN);
                logInfo('Autodialer', 'Master Twilio client initialized successfully');
            } catch (e) {
                logError('Autodialer', 'ERROR initializing Twilio master client:', e);
                logWarn('Autodialer', 'Twilio master client initialization failed. Campaign functionality will be limited in development mode.');
            }
        } else {
            logWarn('Autodialer', 'Master Twilio credentials not configured. Campaign functionality will be limited in development mode.');
        }
        this.masterDialLoopInterval = null;
        this.cleanupInterval = null;
        
        // Initialize campaign services
        this.campaignEngine = new CampaignEngine(supabase);
        this.concurrencyManager = unifiedConcurrencyManager;
        logDebug('Autodialer', 'Campaign services initialized with UnifiedConcurrencyManager.');
        
        // Use singleton billing service instance
        this.billingService = billingService;
        
        logDebug('Autodialer', 'Properties initialized.');

        // REMOVED: this._initializeAutodialer();
        // Initialization will be triggered externally via a new public initialize method
        logDebug('Autodialer', 'Constructor finished.');
    }

    async initialize() { // RENAMED from _initializeAutodialer and made public
        logInfo('Autodialer', 'Autodialer instance explicit initialization started...');
        
        // DEVELOPMENT MODE SAFETY: Disable dialer in development environment
        const appEnvironment = process.env.APP_ENVIRONMENT || 'development';
        const isDevelopment = appEnvironment === 'development';
        
        if (isDevelopment) {
            logInfo('Autodialer', '🛡️ DEVELOPMENT MODE - AUTODIALER DISABLED FOR SAFETY');
            logInfo('Autodialer', 'Disabled: Master dial loop, Lead queue processing, Scheduled campaign operations');
            logInfo('Autodialer', 'Enabled: Webhooks, APIs, and UI remain fully functional for testing');
            logInfo('Autodialer', 'To enable dialing, set APP_ENVIRONMENT=production');
            this.isDevelopmentMode = true;
            return; // Exit early - do not start any dialing loops
        }
        
        this.isDevelopmentMode = false;
        logInfo('Autodialer', '🚀 PRODUCTION MODE: Full autodialer functionality enabled');
        
        await this._loadAllOrganizationConfigs();

        // Start master dial loop and cleanup interval
        if (this.masterDialLoopInterval) clearInterval(this.masterDialLoopInterval);
        this.masterDialLoopInterval = setInterval(() => {
            this._masterDialLoop().catch(error => {
                logError('Autodialer', 'Error in master dial loop:', error);
            });
        }, 1000); // Process all org queues every second
        logInfo('Autodialer', `Master dial loop interval started. Interval ID: ${this.masterDialLoopInterval ? 'Set' : 'Not Set'}`);

        if (this.cleanupInterval) clearInterval(this.cleanupInterval);
        this.cleanupInterval = setInterval(() => this._cleanupCompletedCalls(), 30000);
        logInfo('Autodialer', `Cleanup interval started. Interval ID: ${this.cleanupInterval ? 'Set' : 'Not Set'}`);

        // Start orphaned calls cleanup interval (every 5 minutes)
        if (this.orphanedCallsCleanupInterval) clearInterval(this.orphanedCallsCleanupInterval);
        this.orphanedCallsCleanupInterval = setInterval(() => {
            this._cleanupOrphanedCalls().catch(error => {
                logError('Autodialer', 'Error in orphaned calls cleanup:', error);
            });
        }, 300000); // 5 minutes
        logInfo('Autodialer', 'Orphaned calls cleanup interval started (5 min)');

        logInfo('Autodialer', '=== Autodialer Multi-Tenant Initialization Complete ===');
    }

    async _loadAllOrganizationConfigs() {
        logInfo('Autodialer', 'Loading all organization configurations...');
        const { data: organizations, error } = await supabase
            .from('organizations')
            .select('*');

        if (error) {
            logError('Autodialer', 'Error fetching organizations:', { error: error.message, timestamp: new Date().toISOString() });
            return;
        }

        if (!organizations || organizations.length === 0) {
            logWarn('Autodialer', 'No organizations found to configure.');
            return;
        }

        for (const org of organizations) {
            await this._getOrgConfig(org.id, org); // Pass fetched org data to avoid re-fetching
        }
        logInfo('Autodialer', `Loaded configurations for ${this.orgConfigs.size} organizations.`);
    }

    async _getOrgConfig(organization_id, existingOrgData = null) {
        if (!organization_id) {
            logError('Autodialer', '_getOrgConfig called with undefined or null organization_id.');
            // Return a default, non-functional config or throw an error
            return {
                isActive: false,
                dialingRate: DEFAULT_DIALING_RATE,
                maxConcurrentCalls: DEFAULT_MAX_CONCURRENT_CALLS,
                callQueue: [],
                lastDialTime: 0,
                dids: [],
                metrics: { callsMade: 0, successfulConnections: 0, errors: 0, leadsInQueue: 0, activeCalls: 0 },
                queueMutex: new Mutex(),
                didRoundRobinIndex: 0,
                isLoaded: false,
                error: 'Invalid organization_id provided'
            };
        }
        if (this.orgConfigs.has(organization_id)) {
            return this.orgConfigs.get(organization_id);
        }

        logInfo('Autodialer', `Initializing config for organization_id: ${organization_id}`);
        let orgData = existingOrgData;
        if (!orgData) {
            const { data, error } = await supabase
                .from('organizations')
                .select('*')
                .eq('id', organization_id)
                .single();
            if (error || !data) {
                logError('Autodialer', `Error fetching organization ${organization_id}:`, { error: error?.message, timestamp: new Date().toISOString() });
                // Return a default inactive config to prevent errors, but log that it's not fully loaded
                const defaultConfig = {
                    isActive: DEFAULT_IS_ACTIVE,
                    dialingRate: DEFAULT_DIALING_RATE,
                    maxConcurrentCalls: DEFAULT_MAX_CONCURRENT_CALLS,
                    callQueue: [],
                    lastDialTime: 0,
                    dids: [],
                    metrics: { callsMade: 0, successfulConnections: 0, errors: 0, leadsInQueue: 0, activeCalls: 0 },
                    queueMutex: new Mutex(),
                    didRoundRobinIndex: 0,
                    isLoaded: false, // Flag to indicate partial load
                };
                this.orgConfigs.set(organization_id, defaultConfig);
                return defaultConfig;
            }
            orgData = data;
        }

        const { data: phoneNumbers, error: didError } = await supabase
            .from('phone_numbers')
            .select('phone_number')
            .eq('organization_id', organization_id)
            .eq('is_active', true);

        if (didError) {
            logError('DIDService', `Error fetching DIDs for organization ${organization_id}:`, { error: didError.message, timestamp: new Date().toISOString() });
        }

        const orgDids = phoneNumbers ? phoneNumbers.map(pn => pn.phone_number) : [];

        // Auto-fix: Ensure maxConcurrentCalls is at least 10 (prevents slow dialing issues)
        let maxConcurrent = orgData.autodialer_max_concurrent_calls !== null ? orgData.autodialer_max_concurrent_calls : DEFAULT_MAX_CONCURRENT_CALLS;
        if (maxConcurrent < 10) {
            logInfo('Autodialer', `[AUTO-FIX] Organization ${organization_id} has low maxConcurrentCalls (${maxConcurrent}). Updating to 20.`);
            maxConcurrent = 20;
            // Update database to persist the fix
            supabase.from('organizations')
                .update({ autodialer_max_concurrent_calls: 20 })
                .eq('id', organization_id)
                .then(({ error }) => {
                    if (error) {
                        logError('Autodialer', `[AUTO-FIX] Failed to update maxConcurrentCalls for org ${organization_id}:`, error);
                    } else {
                        logInfo('Autodialer', `[AUTO-FIX] Successfully updated maxConcurrentCalls to 20 for org ${organization_id}`);
                    }
                });
        }

        // Get org's Twilio CPS limit (set by admin), default to 1 if not configured
        const twilioCpsLimit = orgData.twilio_cps_limit || 1;
        
        // NEW: Calculate effective dial rate from active campaigns' dial_rates
        // This replaces the org-level autodialer_dial_rate with campaign-level control
        const { data: activeCampaigns, error: campaignsError } = await supabase
            .from('campaigns')
            .select('id, dial_rate')
            .eq('organization_id', organization_id)
            .eq('status', 'active');
        
        let effectiveDialingRate = DEFAULT_DIALING_RATE;
        if (!campaignsError && activeCampaigns && activeCampaigns.length > 0) {
            // Sum all active campaign dial_rates, capped by org's CPS limit
            const totalCampaignRate = activeCampaigns.reduce((sum, c) => sum + (parseFloat(c.dial_rate) || 0), 0);
            effectiveDialingRate = Math.min(totalCampaignRate, twilioCpsLimit);
            logInfo('Autodialer', `[DIAL RATE INIT] org=${organization_id.substring(0,8)}... rate=${effectiveDialingRate} CPS`, {
                twilioCpsLimit,
                campaignCount: activeCampaigns.length,
                campaignRates: activeCampaigns.map(c => ({ id: c.id?.substring(0,8), dial_rate: c.dial_rate })),
                formula: `min(${totalCampaignRate}, cpsLimit=${twilioCpsLimit}) = ${effectiveDialingRate}`
            });
        } else {
            // Fallback to DEFAULT_DIALING_RATE if no active campaigns or dial_rate column doesn't exist yet
            effectiveDialingRate = Math.min(DEFAULT_DIALING_RATE, twilioCpsLimit);
            logInfo('Autodialer', `[DIAL RATE INIT] org=${organization_id.substring(0,8)}... using default rate=${effectiveDialingRate} CPS (no active campaigns)`, { twilioCpsLimit });
        }

        const newConfig = {
            isActive: orgData.autodialer_is_active !== null ? orgData.autodialer_is_active : DEFAULT_IS_ACTIVE,
            dialingRate: effectiveDialingRate,
            twilioCpsLimit: twilioCpsLimit, // Store the org's CPS limit for reference
            maxConcurrentCalls: maxConcurrent,
            twilio_twiml_app_sid: orgData.twilio_twiml_app_sid || null,
            callQueue: [],
            lastDialTime: 0,
            lastEmptyFetchTime: 0, // Track when we last fetched and found no leads
            lastNoLeadsLogTime: 0, // Track when we last logged "no leads available"
            lastCampaignEmptyLogTime: 0, // Track when we last logged empty campaign results
            dids: orgDids,
            metrics: { callsMade: 0, successfulConnections: 0, errors: 0, leadsInQueue: 0, activeCalls: 0 },
            queueMutex: new Mutex(),
            didRoundRobinIndex: 0,
            isLoaded: true,
        };

        this.orgConfigs.set(organization_id, newConfig);
        logInfo('Autodialer', `Configuration initialized for organization_id: ${organization_id}`, { settings: { isActive: newConfig.isActive, dialingRate: newConfig.dialingRate, maxConcurrentCalls: newConfig.maxConcurrentCalls, didCount: newConfig.dids.length } });
        return newConfig;
    }

    /**
     * Public method to load or reload a single organization's configuration.
     * Useful when a new organization is created or an existing one's settings are updated.
     * @param {string} organization_id - The ID of the organization to load.
     * @returns {Promise<object>} The loaded organization configuration.
     */
    async loadOrganizationConfig(organization_id) {
        logInfo('Autodialer', `Loading/Reloading config for organization: ${organization_id}`);
        const config = await this._getOrgConfig(organization_id);
        if (!config.isLoaded) {
            logWarn('Autodialer', `Failed to load config for organization ${organization_id}. Autodialer may not function correctly for this org.`);
        } else {
            logInfo('Autodialer', `Successfully loaded/reloaded config for organization: ${organization_id}`);
        }
        return config;
    }

    /**
     * Refresh the effective dial rate for an organization based on active campaigns' dial_rates.
     * Call this when a campaign is started, paused, or its dial_rate is changed.
     * @param {string} organization_id - The ID of the organization.
     */
    async refreshDialRate(organization_id) {
        const config = this.orgConfigs.get(organization_id);
        if (!config || !config.isLoaded) {
            logWarn('Autodialer', `Cannot refresh dial rate for org ${organization_id}: config not loaded`);
            return;
        }

        try {
            const { data: org } = await supabase
                .from('organizations')
                .select('twilio_cps_limit')
                .eq('id', organization_id)
                .single();

            const twilioCpsLimit = org?.twilio_cps_limit || 1;

            const { data: activeCampaigns, error: campaignsError } = await supabase
                .from('campaigns')
                .select('id, dial_rate, name')
                .eq('organization_id', organization_id)
                .eq('status', 'active');

            let newDialingRate = DEFAULT_DIALING_RATE;
            if (!campaignsError && activeCampaigns && activeCampaigns.length > 0) {
                const totalCampaignRate = activeCampaigns.reduce((sum, c) => sum + (parseFloat(c.dial_rate) || 0), 0);
                newDialingRate = Math.min(totalCampaignRate, twilioCpsLimit);
            } else {
                newDialingRate = Math.min(DEFAULT_DIALING_RATE, twilioCpsLimit);
            }

            const previousRate = config.dialingRate;
            config.dialingRate = newDialingRate;
            config.twilioCpsLimit = twilioCpsLimit;

            // Always log dial rate info for diagnostics (helps troubleshoot CPS issues)
            logInfo('Autodialer', `[DIAL RATE CONFIG] org=${organization_id.substring(0,8)}... rate=${newDialingRate} CPS (prev=${previousRate})`, {
                twilioCpsLimit,
                activeCampaignCount: activeCampaigns?.length || 0,
                campaigns: activeCampaigns?.map(c => ({ name: c.name, dial_rate: c.dial_rate })) || [],
                formula: activeCampaigns?.length > 0 
                    ? `min(sum(${activeCampaigns.map(c => c.dial_rate).join('+')}), cpsLimit=${twilioCpsLimit}) = ${newDialingRate}` 
                    : `default(${DEFAULT_DIALING_RATE})`
            });
        } catch (error) {
            logError('Autodialer', `Error refreshing dial rate for org ${organization_id}:`, error);
        }
    }

    async start(organization_id) {
        logInfo('Autodialer', `🟢🟢🟢 START METHOD CALLED for org: ${organization_id}`);
        logInfo('Autodialer', `=== Starting Autodialer for Organization: ${organization_id} ===`);
        const config = await this._getOrgConfig(organization_id);

        if (!config.isLoaded) {
            logError('Autodialer', `🔴 EARLY EXIT: Cannot start autodialer for org ${organization_id}: configuration not fully loaded.`);
            return false;
        }

        if (config.isActive) {
            logInfo('Autodialer', `🟡 ALREADY ACTIVE: Autodialer for organization ${organization_id} is already running. Refreshing lead queue...`);
            // Even if already running, refresh the lead queue to pick up campaigns
            await this._fetchAndQueueLeads(organization_id);
            logInfo('Autodialer', `Lead queue refreshed for organization ${organization_id}. Queue size: ${config.callQueue.length}`);
            return true; // Return true to indicate successful refresh
        }

        config.isActive = true;
        logInfo('Autodialer', `🟢 SETTING isActive = true for org ${organization_id}, updating database...`);
        const { error } = await supabase
            .from('organizations')
            .update({ autodialer_is_active: true })
            .eq('id', organization_id);

        if (error) {
            logError('Autodialer', `🔴 DB UPDATE FAILED for org ${organization_id}:`, { error: error.message });
            config.isActive = false; // Revert if DB update fails
            return false;
        }
        
        logInfo('Autodialer', `✅ DB UPDATE SUCCESS: isActive persisted for org ${organization_id}`);

        logDebug('Campaign', `About to fetch and queue leads for organization ${organization_id}...`);
        await this._fetchAndQueueLeads(organization_id);
        logDebug('Campaign', `Finished fetching leads. Queue size: ${config.callQueue.length}`);

        logInfo('Autodialer', `Autodialer started for organization ${organization_id}:`, {
            isActive: config.isActive,
            queueSize: config.callQueue.length,
            timestamp: new Date().toISOString()
        });
        logInfo('Autodialer', `=== Autodialer Start Complete for Organization: ${organization_id} ===`);
        return true;
    }

    async stop(organization_id) {
        logInfo('Autodialer', `=== Stopping Autodialer for Organization: ${organization_id} ===`);
        const config = await this._getOrgConfig(organization_id);

        if (!config.isLoaded && !this.orgConfigs.has(organization_id)) { // if not loaded and not even in map (e.g. error during _getOrgConfig)
             logWarn('Autodialer', `Autodialer for organization ${organization_id} cannot be stopped: configuration not found or not loaded.`);
             return false;
        }


        if (!config.isActive) {
            logInfo('Autodialer', `Autodialer for organization ${organization_id} is already stopped.`);
            return false;
        }

        config.isActive = false;
        const { error } = await supabase
            .from('organizations')
            .update({ autodialer_is_active: false })
            .eq('id', organization_id);

        if (error) {
            logError('Autodialer', `Error persisting stop status for organization ${organization_id}:`, { error: error.message });
            // Decide if we should revert isActive, for now, we proceed with stopping in-memory instance
        }
        
        logInfo('Autodialer', `Autodialer stopped for organization ${organization_id}:`, {
            isActive: config.isActive,
            timestamp: new Date().toISOString()
        });
        logInfo('Autodialer', `=== Autodialer Stop Complete for Organization: ${organization_id} ===`);
        return true;
    }

    async StopAllOrgs() {
        logInfo('Autodialer', '=== Stopping Autodialer for ALL Organizations ===');
        for (const organization_id of this.orgConfigs.keys()) {
            try {
                await this.stop(organization_id);
                logInfo('Autodialer', `Autodialer stopped for organization: ${organization_id}`);
            } catch (error) {
                logError('Autodialer', `Error stopping autodialer for organization ${organization_id}:`, error);
            }
        }
        logInfo('Autodialer', '=== Finished Stopping Autodialer for ALL Organizations ===');
    }

    async getStatus(organization_id) {
        const config = await this._getOrgConfig(organization_id);
        if (!config) {
            return { error: `Configuration for organization ${organization_id} not found.`};
        }
        const activeCallsForOrg = await callTracker.getActiveCalls(organization_id); // Assuming callTracker can filter by org
        config.metrics.activeCalls = activeCallsForOrg.length;
        config.metrics.leadsInQueue = config.callQueue.length;

        return {
            organization_id: organization_id,
            isActive: config.isActive,
            dialingRate: config.dialingRate,
            twilioCpsLimit: config.twilioCpsLimit || 1, // Org's configured CPS limit
            maxConcurrentCalls: config.maxConcurrentCalls,
            metrics: config.metrics,
            didsConfigured: config.dids.length,
            isLoaded: config.isLoaded,
        };
    }

    getActiveCalls(organization_id) { // This method might be redundant if getStatus includes active calls
        return callTracker.getActiveCalls(organization_id); // Assumes callTracker.getActiveCalls can take an org_id
    }

    async setDialingRate(organization_id, rate) {
        logInfo('Autodialer', `=== Setting Dialing Rate for Organization: ${organization_id} ===`);
        const config = await this._getOrgConfig(organization_id);

        if (!config.isLoaded) {
            logError('Autodialer', `Cannot set dialing rate for org ${organization_id}: configuration not fully loaded.`);
            return { error: `Configuration for organization ${organization_id} not fully loaded.` };
        }

        if (typeof rate !== 'number' || isNaN(rate)) {
            logError('Autodialer', `Invalid dialing rate provided for org ${organization_id}:`, { rate, timestamp: new Date().toISOString() });
            throw new Error('Dialing rate must be a number');
        }

        const minRate = 0.0083; // 1 call per 2 minutes
        
        // Fetch org's Twilio CPS limit from database (set by admin based on Twilio sub-account configuration)
        const { data: orgData } = await supabase
            .from('organizations')
            .select('twilio_cps_limit')
            .eq('id', organization_id)
            .single();
        
        // Use org-specific CPS limit, default to 1 if not set (Twilio sub-account default)
        const maxRate = orgData?.twilio_cps_limit || 1;
        const clampedRate = Math.max(minRate, Math.min(maxRate, rate));
        
        logInfo('Autodialer', `CPS limit for org ${organization_id}: ${maxRate} (requested: ${rate}, clamped: ${clampedRate})`);

        config.dialingRate = clampedRate;
        const { error } = await supabase
            .from('organizations')
            .update({ autodialer_dial_rate: clampedRate })
            .eq('id', organization_id);

        if (error) {
            logError('Autodialer', `Error persisting dialing rate for organization ${organization_id}:`, { error: error.message });
            // Potentially revert config.dialingRate if DB update fails
        }

        logInfo('Autodialer', `Dialing rate updated for organization ${organization_id}:`, {
            dialingRate: config.dialingRate,
            timestamp: new Date().toISOString()
        });
        logInfo('Autodialer', `=== Dialing Rate Update Complete for Organization: ${organization_id} ===`);
        return config.dialingRate;
    }

    async setMaxConcurrentCalls(organization_id, max) {
        logInfo('Autodialer', `=== Setting Max Concurrent Calls for Organization: ${organization_id} ===`);
        const config = await this._getOrgConfig(organization_id);

        if (!config.isLoaded) {
            logError('Autodialer', `Cannot set max concurrent calls for org ${organization_id}: configuration not fully loaded.`);
            return { error: `Configuration for organization ${organization_id} not fully loaded.` };
        }

        if (typeof max !== 'number' || isNaN(max)) {
            logError('Autodialer', `Invalid max concurrent calls provided for org ${organization_id}:`, { max, timestamp: new Date().toISOString() });
            throw new Error('Max concurrent calls must be a number');
        }

        const minConcurrentCalls = 1;
        const clampedMax = Math.max(minConcurrentCalls, max);

        config.maxConcurrentCalls = clampedMax;
        const { error } = await supabase
            .from('organizations')
            .update({ autodialer_max_concurrent_calls: clampedMax })
            .eq('id', organization_id);
        
        if (error) {
            logError('Autodialer', `Error persisting max concurrent calls for organization ${organization_id}:`, { error: error.message });
            // Potentially revert config.maxConcurrentCalls
        }

        logInfo('Autodialer', `Max concurrent calls updated for organization ${organization_id}:`, {
            maxConcurrentCalls: config.maxConcurrentCalls,
            timestamp: new Date().toISOString()
        });
        logInfo('Autodialer', `=== Max Concurrent Calls Update Complete for Organization: ${organization_id} ===`);
        return config.maxConcurrentCalls;
    }

    /**
     * Refresh the maxConcurrentCalls for an organization from the database.
     * Call this when a campaign is started, paused, resumed, or completed to ensure
     * the cached config reflects the current database value.
     * @param {string} organization_id - The ID of the organization.
     */
    async refreshMaxConcurrentCalls(organization_id) {
        const config = this.orgConfigs.get(organization_id);
        if (!config || !config.isLoaded) {
            logWarn('Autodialer', `Cannot refresh maxConcurrentCalls for org ${organization_id}: config not loaded`);
            return;
        }

        try {
            const { data: org, error } = await supabase
                .from('organizations')
                .select('autodialer_max_concurrent_calls')
                .eq('id', organization_id)
                .single();

            if (error) {
                logError('Autodialer', `Error fetching maxConcurrentCalls for org ${organization_id}:`, error);
                return;
            }

            const previousMax = config.maxConcurrentCalls;
            const newMax = org?.autodialer_max_concurrent_calls || DEFAULT_MAX_CONCURRENT_CALLS;
            config.maxConcurrentCalls = newMax;

            logInfo('Autodialer', `[MAX CONCURRENT CONFIG] org=${organization_id.substring(0,8)}... maxConcurrent=${newMax} (prev=${previousMax})`, {
                source: 'database',
                autodialer_max_concurrent_calls: org?.autodialer_max_concurrent_calls
            });
        } catch (error) {
            logError('Autodialer', `Error refreshing maxConcurrentCalls for org ${organization_id}:`, error);
        }
    }

    async _fetchAndQueueLeads(organization_id) {
        const config = await this._getOrgConfig(organization_id);
        if (!config || !config.isLoaded) {
            logError('Campaign', `Cannot fetch leads for org ${organization_id}: configuration not found or not loaded.`);
            return;
        }

        // CRITICAL GUARD: Never fetch leads for inactive autodialers
        // This prevents paused campaigns from being loaded after server restart
        if (!config.isActive) {
            logInfo('Campaign', `Skipping lead fetch for org ${organization_id}: autodialer is not active (isActive=${config.isActive})`);
            return;
        }

        await config.queueMutex.lock();
        logInfo('Campaign', `=== Fetching Leads for Organization: ${organization_id} ===`);
        try {
            let allFetchedLeads = [];

            logInfo('Campaign', `[FETCH] Step 0: Checking for high-priority call requests...`);
            const { data: callRequests, error: callRequestError } = await supabase
                .from('autodialer_call_requests')
                .select('*, campaigns(name, transfer_mode, transfer_phone_number, caller_id_mode, enable_amd, voice_config)')
                .eq('organization_id', organization_id)
                .in('status', ['pending', 'queued'])
                .lte('scheduled_for', new Date().toISOString())
                .order('priority', { ascending: false })
                .order('scheduled_for', { ascending: true })
                .limit(50);

            if (callRequestError) {
                logError('Campaign', `[FETCH] Error fetching call requests:`, callRequestError);
            } else if (callRequests && callRequests.length > 0) {
                logInfo('Campaign', `[FETCH] Found ${callRequests.length} high-priority call requests (interested replies, etc.)`);

                const callRequestIds = [];
                const transformedCallRequests = callRequests.map(request => {
                    callRequestIds.push(request.id);
                    
                    const campaign = request.campaigns;
                    return {
                        id: request.lead_id || `call-request-${request.id}`,
                        phone_number: request.phone_number,
                        organization_id: request.organization_id,
                        campaign_id: request.campaign_id,
                        _is_call_request: true,
                        _call_request_id: request.id,
                        _conversation_context: request.conversation_context,
                        _trigger_type: request.trigger_type,
                        _campaign_id: request.campaign_id,
                        _campaign_name: campaign?.name || 'Unknown',
                        _is_campaign_lead: true,
                        _campaign_transfer_mode: campaign?.transfer_mode || 'softphone',
                        _campaign_transfer_number: campaign?.transfer_phone_number || null,
                        _campaign_caller_id_mode: campaign?.caller_id_mode || 'lojiq_number',
                        _campaign_enable_amd: campaign?.enable_amd !== false,
                        _campaign_voice_config: campaign?.voice_config || null,
                        campaign_attempts: 0,
                        last_campaign_attempt_at: null,
                        status: 'call_request_pending',
                        is_suppressed: false
                    };
                });

                if (callRequestIds.length > 0) {
                    await supabase
                        .from('autodialer_call_requests')
                        .update({ 
                            status: 'queued',
                            updated_at: new Date().toISOString()
                        })
                        .in('id', callRequestIds)
                        .eq('status', 'pending');
                    
                    logInfo('Campaign', `[FETCH] Marked ${callRequestIds.length} call requests as queued`);
                }

                allFetchedLeads = allFetchedLeads.concat(transformedCallRequests);
                logInfo('Campaign', `[FETCH] Added ${transformedCallRequests.length} high-priority call requests to queue`);
            }

            // CAMPAIGN-ONLY AUTODIALER: Only process leads from active campaigns
            logInfo('Campaign', `[FETCH] Step 1: Fetching active campaigns for org ${organization_id}...`);
            const { data: activeCampaigns, error: campaignError} = await supabase
                .from('campaigns')
                .select('id, name, max_concurrent_calls, transfer_mode, transfer_phone_number, caller_id_mode, enable_amd, voice_config')
                .eq('organization_id', organization_id)
                .eq('status', 'active');

            if (campaignError) {
                logError('Campaign', `[FETCH] Error fetching active campaigns for org ${organization_id}:`, campaignError);
                throw campaignError;
            }
            
            logInfo('Campaign', `[FETCH] Step 2: Campaign query completed. Found ${activeCampaigns?.length || 0} campaigns`);
            if (activeCampaigns && activeCampaigns.length > 0) {
                logInfo('Campaign', `[FETCH] Active campaigns:`, activeCampaigns.map(c => ({
                    id: c.id,
                    name: c.name,
                    transfer_mode: c.transfer_mode,
                    transfer_phone_number: c.transfer_phone_number
                })));
            }

            // Only process leads if there are active campaigns
            if (!activeCampaigns || activeCampaigns.length === 0) {
                logInfo('Campaign', `[FETCH] No active campaigns found for org ${organization_id}. Exiting lead fetch.`);
                return; // Exit early - no leads to process without campaigns
            }

            logInfo('Campaign', `[FETCH] Step 3: Processing ${activeCampaigns.length} active campaigns...`);
            
            for (const campaign of activeCampaigns) {
                try {
                    logInfo('Campaign', `[FETCH] Step 4: Processing campaign: ${campaign.name} (${campaign.id})`);

                    // Check if we can make calls for this campaign
                    logInfo('Campaign', `[FETCH] Step 5: Checking availability for campaign ${campaign.id}...`);
                    const availability = await this.campaignEngine.canMakeCallForCampaign(organization_id, campaign.id);
                    logInfo('Campaign', `[FETCH] Step 6: Campaign availability result:`, availability);

                    if (availability.canMakeCall) {
                        // Get next leads for this campaign
                        logInfo('Campaign', `[FETCH] Step 7: Getting leads for campaign ${campaign.name}...`);
                        const campaignLeads = await this.campaignEngine.getNextLeadsToCall(organization_id, campaign.id, 200);
                        logInfo('Campaign', `[FETCH] Step 8: Got ${campaignLeads?.length || 0} leads from campaign ${campaign.name}`);
                        
                        // Only log if we found leads or occasionally when no leads
                        if (campaignLeads.length > 0) {
                            logDebug('Campaign', `Found ${campaignLeads.length} leads for campaign ${campaign.name}`);
                        } else {
                            // Reduce log spam for empty results
                            const now = Date.now();
                            const timeSinceLastLog = now - (config.lastCampaignEmptyLogTime || 0);
                            if (timeSinceLastLog > 60000) { // Log once per minute
                                logDebug('Campaign', `Found 0 leads for campaign ${campaign.name}`);
                                config.lastCampaignEmptyLogTime = now;
                            }
                        }
                        
                        // All leads are campaign leads now - attach campaign transfer settings
                        const markedLeads = campaignLeads.map(lead => ({
                            ...lead,
                            _campaign_id: campaign.id,
                            _campaign_name: campaign.name,
                            _is_campaign_lead: true,
                            _campaign_transfer_mode: campaign.transfer_mode || 'softphone',
                            _campaign_transfer_number: campaign.transfer_phone_number || null,
                            _campaign_caller_id_mode: campaign.caller_id_mode || 'lojiq_number',
                            _campaign_enable_amd: campaign.enable_amd !== false, // Default to true if undefined
                            _campaign_voice_config: campaign.voice_config || null // Include voice configuration
                        }));
                        
                        allFetchedLeads = allFetchedLeads.concat(markedLeads);
                        if (campaignLeads.length > 0) {
                            logDebug('Campaign', `Added ${campaignLeads.length} leads from campaign ${campaign.name}`);
                        }
                    } else {
                        logDebug('Campaign', `Cannot make calls for campaign ${campaign.name}: ${availability.reason}`);
                    }
                } catch (error) {
                    logError('Campaign', `Error processing campaign ${campaign.id}:`, error);
                }
            }

            if (allFetchedLeads.length === 0) {
                // Reduce log spam when no leads are available - only log occasionally
                const now = Date.now();
                const timeSinceLastLog = now - (config.lastNoLeadsLogTime || 0);
                if (timeSinceLastLog > 60000) { // Log once per minute when no leads
                    logInfo('Campaign', `No leads available from any active campaigns for org ${organization_id}`);
                    config.lastNoLeadsLogTime = now;
                }
                return;
            }


            const normalizeNumber = (num) => {
                if (!num) return '';
                const digits = num.replace(/\D/g, '');
                return digits.length === 11 && digits.startsWith('1') ? digits.slice(1) : digits.slice(-10);
            };

            // Enhanced deduplication: check both phone numbers AND lead IDs
            const existingNumbersInQueue = new Set(
                config.callQueue.map(lead => normalizeNumber(lead.phone_number))
            );
            const existingLeadIdsInQueue = new Set(
                config.callQueue.map(lead => lead.id)
            );

            // Also track leads currently being processed to prevent race conditions
            if (!config.processingLeadIds) {
                config.processingLeadIds = new Set();
            }

            // PRE-VALIDATION: Filter out leads we know we can't call (no suitable DIDs)
            // This prevents queue pollution and improves efficiency
            const { canCallPhoneNumber } = await import('../../telephony/services/dids.js');
            
            const dedupedLeads = [];
            const tcpaBlockedLeads = []; // Leads blocked due to TCPA calling hours
            let skippedNoDID = 0;
            let skippedDuplicate = 0;
            let skippedTCPA = 0;
            
            for (const lead of allFetchedLeads) {
                const normNum = normalizeNumber(lead.phone_number);
                
                // Skip if phone number, lead ID, or currently being processed
                if (existingNumbersInQueue.has(normNum) ||
                    existingLeadIdsInQueue.has(lead.id) ||
                    config.processingLeadIds.has(lead.id)) {
                    skippedDuplicate++;
                    continue;
                }
                
                // TCPA COMPLIANCE CHECK: Ensure we're within legal calling hours (8am-9pm local time)
                const tcpaCheck = tcpaComplianceService.canCallNumber(lead.phone_number);
                if (!tcpaCheck.canCall) {
                    skippedTCPA++;
                    logDebug('Campaign', `⏭️ TCPA block for lead ${lead.id}: ${tcpaCheck.reason}`);
                    
                    // Store for potential re-scheduling (don't permanently mark as error)
                    tcpaBlockedLeads.push({
                        lead,
                        reason: tcpaCheck.reason,
                        nextCallableTime: tcpaCheck.nextCallableTime,
                        recipientLocalTime: tcpaCheck.recipientLocalTime
                    });
                    continue;
                }
                
                // PRE-VALIDATE: Can we actually call this number? (check for suitable DIDs)
                const hasAvailableDID = await canCallPhoneNumber(lead.phone_number, organization_id);
                if (!hasAvailableDID) {
                    skippedNoDID++;
                    logDebug('Campaign', `⏭️ Skipping lead ${lead.id} (${lead.phone_number}): No suitable DID available`);
                    
                    // Mark lead as error_no_did to prevent re-queuing
                    try {
                        await supabase.from('leads').update({
                            status: 'error_no_did',
                            last_call_attempt: new Date().toISOString(),
                            notes: (lead.notes ? lead.notes + '\n' : '') + `[Auto-filtered] No suitable DID for area code during queue pre-validation.`
                        }).eq('id', lead.id);
                    } catch (updateError) {
                        logWarn('Campaign', `Failed to update lead ${lead.id} status:`, updateError);
                    }
                    continue;
                }
                
                existingNumbersInQueue.add(normNum); // Add to set for current batch deduplication
                existingLeadIdsInQueue.add(lead.id);
                dedupedLeads.push(lead);
            }
            
            // Log TCPA blocked leads summary (only log occasionally to reduce spam)
            if (tcpaBlockedLeads.length > 0) {
                const timezoneBreakdown = {};
                for (const blocked of tcpaBlockedLeads) {
                    const tz = blocked.recipientLocalTime?.timezone || 'unknown';
                    timezoneBreakdown[tz] = (timezoneBreakdown[tz] || 0) + 1;
                }
                
                // Only log TCPA summary every 5 minutes per org to reduce noise
                const tcpaLogKey = `tcpa_log_${organization_id}`;
                const now = Date.now();
                if (!this._tcpaLogTimes) this._tcpaLogTimes = {};
                if (!this._tcpaLogTimes[tcpaLogKey] || (now - this._tcpaLogTimes[tcpaLogKey]) > 300000) {
                    logInfo('Campaign', `⏰ TCPA Compliance: ${tcpaBlockedLeads.length} leads blocked due to calling hours`, {
                        organization_id: organization_id.substring(0, 8),
                        byTimezone: timezoneBreakdown,
                        earliestNextCall: tcpaBlockedLeads[0]?.nextCallableTime
                    });
                    this._tcpaLogTimes[tcpaLogKey] = now;
                }
            }
            
            // All leads are now campaign leads that have been pre-validated for DID availability AND TCPA compliance
            config.callQueue.push(...dedupedLeads);
            config.metrics.leadsInQueue = config.callQueue.length;

            logInfo('Campaign', `📋 Campaign leads processed for organization ${organization_id}:`, {
                fetched: allFetchedLeads.length,
                skippedDuplicate,
                skippedNoDID,
                skippedTCPA,
                addedToQueue: dedupedLeads.length,
                totalQueueSize: config.callQueue.length,
                timestamp: new Date().toISOString()
            });

        } catch (error) {
            logError('Campaign', `Error in lead fetching process for organization ${organization_id}:`, {
                error: error.message,
                stack: error.stack,
                timestamp: new Date().toISOString()
            });
        } finally {
            config.queueMutex.unlock();
            logDebug('Campaign', `=== Lead Fetching Complete for Organization: ${organization_id} ===`);
        }
    }

    async _masterDialLoop() {
        const loopStartTime = Date.now();
        const now = Date.now();
        
        // Initialize performance tracking
        if (!this.dialerMetrics) {
            this.dialerMetrics = {
                callsInitiatedThisSecond: 0,
                callsInitiatedLastSecond: 0,
                lastSecondReset: now,
                totalCallsInitiated: 0,
                blockedReasons: {},
                avgLoopTimeMs: 0,
                loopCount: 0,
                lastDetailedLog: 0
            };
        }
        
        // Reset per-second counter
        if (now - this.dialerMetrics.lastSecondReset >= 1000) {
            this.dialerMetrics.callsInitiatedLastSecond = this.dialerMetrics.callsInitiatedThisSecond;
            this.dialerMetrics.callsInitiatedThisSecond = 0;
            this.dialerMetrics.lastSecondReset = now;
        }
        
        // Only log summary every 30 seconds to reduce spam
        const shouldLogSummary = !this.lastDialLoopSummaryTime || (now - this.lastDialLoopSummaryTime > 30000);
        
        if (shouldLogSummary) {
            const activeOrgs = Array.from(this.orgConfigs.entries()).filter(([_, config]) => config.isActive);
            const orgsWithLeads = activeOrgs.filter(([_, config]) => config.callQueue.length > 0);
            
            // Build per-org dial rate diagnostics (only for active orgs with leads)
            const orgDialRateDiag = orgsWithLeads.map(([orgId, config]) => ({
                orgId: orgId.substring(0, 8) + '...',
                configuredCPS: config.dialingRate,
                twilioCpsLimit: config.twilioCpsLimit || 1,
                maxConcurrent: config.maxConcurrentCalls,
                queueSize: config.callQueue.length,
                activeCalls: config.metrics?.activeCalls || 0
            }));
            
            logInfo('Autodialer', `[DIAL LOOP SUMMARY - 30s]`, {
                activeOrgs: activeOrgs.length,
                orgsWithLeads: orgsWithLeads.length,
                actualCPS: this.dialerMetrics.callsInitiatedLastSecond,
                totalCallsThisPeriod: this.dialerMetrics.totalCallsInitiated,
                avgLoopTimeMs: Math.round(this.dialerMetrics.avgLoopTimeMs),
                bottlenecks: this.dialerMetrics.blockedReasons,
                orgDiagnostics: orgDialRateDiag.length > 0 ? orgDialRateDiag : 'No active orgs with leads'
            });
            // Reset blocked reasons after logging
            this.dialerMetrics.blockedReasons = {};
            this.lastDialLoopSummaryTime = now;
        }
        
        // Periodic cleanup of stale processing lead IDs (every 5 minutes)
        if (!this.lastProcessingCleanup || (now - this.lastProcessingCleanup) > 300000) {
            this._cleanupStaleProcessingLeads();
            this.lastProcessingCleanup = now;
        }
        
        let orgsProcessed = 0;
        let callsInitiatedThisLoop = 0;
        let blocksThisLoop = {};
        
        for (const [organization_id, config] of this.orgConfigs.entries()) {
            const orgStartTime = Date.now();
            
            // Only log details for active organizations with queued leads
            if (config.isActive && config.callQueue.length > 0) {
                logDebug('Autodialer', `[DIAL LOOP] Processing org ${organization_id}: queue=${config.callQueue.length}`);
            }
            
            if (!config.isActive || !config.isLoaded) {
                // Don't log skipped orgs - too spammy
                continue;
            }
            
            orgsProcessed++;

            // Auto-refill queue when it gets low (less than 10 leads) or empty
            if (config.callQueue.length < 10) {
                // Throttle lead fetching when queue is empty to prevent log spam
                const timeSinceLastEmptyFetch = now - (config.lastEmptyFetchTime || 0);
                const shouldFetch = config.callQueue.length > 0 || timeSinceLastEmptyFetch > 30000; // 30 seconds throttle for empty queues
                
                if (shouldFetch) {
                    const fetchStartTime = Date.now();
                    logDebug('Autodialer', `Queue low for org ${organization_id} (${config.callQueue.length} leads). Auto-refilling...`);
                    try {
                        await this._fetchAndQueueLeads(organization_id);
                        const fetchDuration = Date.now() - fetchStartTime;
                        logDebug('Autodialer', `Queue refilled for org ${organization_id}. New size: ${config.callQueue.length}, took ${fetchDuration}ms`);
                        
                        // Track when we last attempted to fetch and found no leads
                        if (config.callQueue.length === 0) {
                            config.lastEmptyFetchTime = now;
                        }
                    } catch (error) {
                        logError('Autodialer', `Error auto-refilling queue for org ${organization_id}:`, error);
                    }
                } else {
                    // Throttled - don't spam logs
                    if (timeSinceLastEmptyFetch % 60000 < 1000) { // Log once per minute
                        logDebug('Autodialer', `Throttling lead fetch for org ${organization_id} (empty queue, last fetch ${Math.round(timeSinceLastEmptyFetch/1000)}s ago)`);
                    }
                }
            }

            // Skip if queue is still empty after refill attempt
            if (config.callQueue.length === 0) {
                continue; // Reduced logging for empty queues
            }

            // Check if dialing should be paused due to any provider limits or rate limiting
            const concurrencyCheckStart = Date.now();
            const dialingCheck = await this.concurrencyManager.canMakeCall({
                organizationId: organization_id,
                isUltravox: true
            });
            const concurrencyCheckDuration = Date.now() - concurrencyCheckStart;
            
            if (!dialingCheck.canMakeCall) {
                const blockReason = dialingCheck.reason || 'unknown';
                blocksThisLoop[blockReason] = (blocksThisLoop[blockReason] || 0) + 1;
                this.dialerMetrics.blockedReasons[blockReason] = (this.dialerMetrics.blockedReasons[blockReason] || 0) + 1;
                
                // Debug-level logging for blocked orgs (too frequent for production logs)
                logDebug('Autodialer', `[BLOCKED] org=${organization_id.substring(0,8)}... reason="${blockReason}" queue=${config.callQueue.length} checkTime=${concurrencyCheckDuration}ms`, dialingCheck.details || {});
                continue; // Skip this organization when limits are reached or rate limited
            }

            await config.queueMutex.lock(); // Lock this specific org's queue processing
            try {
                const activeCallsStart = Date.now();
                const activeCallsForOrg = await callTracker.getActiveCalls(organization_id);
                const activeCallsDuration = Date.now() - activeCallsStart;
                config.metrics.activeCalls = activeCallsForOrg.length;

                // Debug-level logging for concurrency checks (too frequent for production logs)
                if (config.callQueue.length > 0) {
                    logDebug('Autodialer', `[CONCURRENCY CHECK] org=${organization_id.substring(0,8)}... active=${activeCallsForOrg.length} max=${config.maxConcurrentCalls} queue=${config.callQueue.length} rate=${config.dialingRate}/s activeCallsQueryMs=${activeCallsDuration}`);
                }

                if (activeCallsForOrg.length >= config.maxConcurrentCalls) {
                    const blockReason = `max_concurrent_reached (${activeCallsForOrg.length}/${config.maxConcurrentCalls})`;
                    blocksThisLoop[blockReason] = (blocksThisLoop[blockReason] || 0) + 1;
                    this.dialerMetrics.blockedReasons['max_concurrent_reached'] = (this.dialerMetrics.blockedReasons['max_concurrent_reached'] || 0) + 1;
                    // Block reasons are tracked in metrics and logged in summary - no need to log each occurrence
                    continue; // Unlock will happen in finally
                }

                // 🔧 BUG FIX: Use fresh timestamp for rate limit check
                // Previously used loop-start `now` which became stale as loop iterated through orgs,
                // causing orgs processed later to be permanently blocked by rate limiter
                const currentTimeForRateLimit = Date.now();
                const timeSinceLastDial = currentTimeForRateLimit - (config.lastDialTime || 0);
                const minInterval = 1000 / config.dialingRate;

                if (timeSinceLastDial < minInterval) {
                    blocksThisLoop['rate_limit'] = (blocksThisLoop['rate_limit'] || 0) + 1;
                    this.dialerMetrics.blockedReasons['rate_limit'] = (this.dialerMetrics.blockedReasons['rate_limit'] || 0) + 1;
                    
                    // Log rate limit blocks for debugging starvation issues
                    logDebug('Autodialer', `[RATE LIMIT] org=${organization_id.substring(0,8)}... blocked for ${Math.round(minInterval - timeSinceLastDial)}ms more (rate=${config.dialingRate}/s, lastDial=${timeSinceLastDial}ms ago)`);
                    
                    // 🔧 BUG FIX: Update lastDialTime to current + remaining interval
                    // This prevents the org from being blocked indefinitely - it will be eligible
                    // after the rate limit interval passes, even if no call was made
                    // Without this, orgs could be starved if they keep hitting rate limit
                    config.lastDialTime = currentTimeForRateLimit;
                    
                    continue; // Unlock will happen in finally
                }

                if (config.callQueue.length === 0) { // Re-check after lock
                    continue;
                }
                
                const lead = config.callQueue.shift();
                config.metrics.leadsInQueue = config.callQueue.length;

                if (!lead) { // Should not happen if length > 0, but good practice
                    continue;
                }

                // 🚨 CRITICAL SAFEGUARD: Verify campaign is still ACTIVE before dialing
                // Prevents paused campaigns from dialing queued leads
                if (lead._campaign_id) {
                    const campaignCheckStart = Date.now();
                    const { data: campaign, error: campaignError } = await supabase
                        .from('campaigns')
                        .select('status, name')
                        .eq('id', lead._campaign_id)
                        .eq('organization_id', organization_id)
                        .single();
                    const campaignCheckDuration = Date.now() - campaignCheckStart;
                    
                    if (campaignError || !campaign) {
                        logWarn('Campaign', `⚠️ Campaign ${lead._campaign_id} not found for lead ${lead.id} - skipping`, {
                            lead_id: lead.id,
                            campaign_id: lead._campaign_id,
                            error: campaignError?.message || 'not found'
                        });
                        continue; // Skip this lead if campaign doesn't exist
                    }
                    
                    if (campaign.status !== 'active') {
                        logInfo('Campaign', `🛑 PAUSED CAMPAIGN PROTECTION: Discarding queued lead ${lead.id} - campaign "${campaign.name}" is ${campaign.status}`, {
                            lead_id: lead.id,
                            campaign_id: lead._campaign_id,
                            campaign_name: campaign.name,
                            campaign_status: campaign.status,
                            organization_id: organization_id,
                            note: 'Lead was queued before campaign was paused'
                        });
                        continue; // Skip this lead if campaign is not active
                    }
                    
                    // Log campaign check timing if it's slow (>50ms)
                    if (campaignCheckDuration > 50) {
                        logWarn('Autodialer', `[SLOW DB] Campaign status check took ${campaignCheckDuration}ms for campaign ${lead._campaign_id}`);
                    }
                    
                    logDebug('Campaign', `✅ Campaign status verified: "${campaign.name}" is active - proceeding with call (check took ${campaignCheckDuration}ms)`, {
                        lead_id: lead.id,
                        campaign_id: lead._campaign_id,
                        campaign_name: campaign.name
                    });
                }

                // 💰 BALANCE CHECK: Verify organization has sufficient balance before placing call
                // Estimated cost per call: Ultravox min 30s ($0.125) + Twilio ($0.025) + connection fee ($0.01) ≈ $0.16
                const ESTIMATED_CALL_COST_DOLLARS = 0.16;
                try {
                    const balanceCheck = await this.billingService.checkSufficientBalance(
                        organization_id,
                        ESTIMATED_CALL_COST_DOLLARS,
                        0.10 // 10% buffer
                    );
                    
                    if (!balanceCheck.hasSufficientBalance) {
                        const blockReason = `insufficient_balance ($${balanceCheck.currentBalance.toFixed(2)} < $${balanceCheck.requiredAmount.toFixed(2)})`;
                        blocksThisLoop[blockReason] = (blocksThisLoop['insufficient_balance'] || 0) + 1;
                        this.dialerMetrics.blockedReasons['insufficient_balance'] = (this.dialerMetrics.blockedReasons['insufficient_balance'] || 0) + 1;
                        
                        logWarn('Autodialer', `💰 INSUFFICIENT BALANCE: Blocking call for org ${organization_id.substring(0,8)}... balance=$${balanceCheck.currentBalance.toFixed(2)} required=$${balanceCheck.requiredAmount.toFixed(2)}`, {
                            lead_id: lead.id,
                            campaign_id: lead._campaign_id,
                            current_balance: balanceCheck.currentBalance,
                            required_amount: balanceCheck.requiredAmount,
                            shortfall: balanceCheck.shortfall
                        });
                        
                        // Put lead back at the front of the queue so it can be processed when balance is topped up
                        config.callQueue.unshift(lead);
                        config.metrics.leadsInQueue = config.callQueue.length;
                        
                        continue; // Skip this call until balance is topped up
                    }
                } catch (balanceError) {
                    logError('Autodialer', `Error checking balance for org ${organization_id}:`, balanceError);
                    // Continue with call anyway - don't block on billing errors
                }

                // Mark lead as being processed to prevent duplicate processing
                if (!config.processingLeadIds) {
                    config.processingLeadIds = new Set();
                }
                config.processingLeadIds.add(lead.id);

                // Track call initiation timing
                const callInitiationStart = Date.now();
                
                // Debug-level logging for call initiation (too frequent for production logs)
                logDebug('Campaign', `[DIAL LOOP] Initiating call for lead ${lead.id}`, {
                    transfer_mode: lead._campaign_transfer_mode,
                    transfer_number: lead._campaign_transfer_number,
                    org: organization_id.substring(0, 8),
                    queue_remaining: config.callQueue.length
                });
                
                // Track successful call initiation
                callsInitiatedThisLoop++;
                this.dialerMetrics.callsInitiatedThisSecond++;
                this.dialerMetrics.totalCallsInitiated++;
                config.metrics.callsMade++;
                
                this._processCampaignLead(lead, organization_id, config)
                    .then(() => {
                        const callInitiationDuration = Date.now() - callInitiationStart;
                        logDebug('Autodialer', `[CALL INITIATED] lead=${lead.id} duration=${callInitiationDuration}ms org=${organization_id.substring(0,8)}`);
                        // Remove from processing set when complete
                        config.processingLeadIds.delete(lead.id);
                    })
                    .catch(err => {
                        logError('Campaign', `Error during campaign call for lead ${lead.id} of org ${organization_id}: ${err.message}`, {
                            stack: err.stack,
                            leadData: lead
                        });
                        config.metrics.errors++;
                        // Remove from processing set on error
                        config.processingLeadIds.delete(lead.id);
                        // Release call slot on error
                        this.campaignEngine.releaseCallSlot(organization_id).catch(releaseErr => {
                            logError('Campaign', `Error releasing call slot after campaign call failure:`, releaseErr);
                        });
                    });
                config.lastDialTime = Date.now(); // Update last dial time immediately

            } catch (error) {
                logError('Autodialer', `Error in master dial loop for organization ${organization_id}:`, {
                    error: error.message,
                    stack: error.stack,
                    timestamp: new Date().toISOString()
                });
                config.metrics.errors++;
            } finally {
                config.queueMutex.unlock();
                
                // Log org processing time if it's slow (>100ms)
                const orgProcessingTime = Date.now() - orgStartTime;
                if (orgProcessingTime > 100) {
                    logWarn('Autodialer', `[SLOW ORG] Processing org ${organization_id.substring(0,8)}... took ${orgProcessingTime}ms`);
                }
            }
        }
        
        // End of loop metrics
        const loopDuration = Date.now() - loopStartTime;
        this.dialerMetrics.loopCount++;
        this.dialerMetrics.avgLoopTimeMs = 
            (this.dialerMetrics.avgLoopTimeMs * (this.dialerMetrics.loopCount - 1) + loopDuration) / this.dialerMetrics.loopCount;
        
        // Log every 60 seconds with detailed metrics (reduced from 10s to minimize spam)
        const shouldLogDetailed = !this.dialerMetrics.lastDetailedLog || (now - this.dialerMetrics.lastDetailedLog > 60000);
        if (shouldLogDetailed && (callsInitiatedThisLoop > 0 || Object.keys(blocksThisLoop).length > 0)) {
            logInfo('Autodialer', `[DIAL LOOP COMPLETE]`, {
                loopDurationMs: loopDuration,
                orgsProcessed,
                callsInitiated: callsInitiatedThisLoop,
                blocksThisLoop,
                callsPerSecond: this.dialerMetrics.callsInitiatedLastSecond,
                totalCallsInitiated: this.dialerMetrics.totalCallsInitiated
            });
            this.dialerMetrics.lastDetailedLog = now;
        }
    }
    
    _selectDID(organization_id, orgConfig) {
        if (!orgConfig.dids || orgConfig.dids.length === 0) {
            logError('DIDService', `No DIDs configured for organization ${organization_id}. Cannot place call.`);
            return null;
        }
        // Round-robin selection
        const did = orgConfig.dids[orgConfig.didRoundRobinIndex];
        orgConfig.didRoundRobinIndex = (orgConfig.didRoundRobinIndex + 1) % orgConfig.dids.length;
        return did;
    }

    // NOTE: _initiateCall() function removed - replaced by _initiateCallForCampaign() which has temp_id support
    // The old function was causing webhook failures due to missing temp_id in statusCallback
    
    _generateTwiML(joinUrl, callSid, organization_id, enableAMD = true) { // callSid here is Ultravox Call ID
        const orgConfig = this.orgConfigs.get(organization_id);
        if (!orgConfig || !orgConfig.isLoaded) {
            logError('Autodialer', `_generateTwiML: Org config not found or not loaded for organization_id: ${organization_id}. TwiML might be incomplete or default.`);
        } else {
            // In the future, if TwiML needs to differ based on org (beyond App SID which is handled by caller)
            // this is where orgConfig.twilio_twiml_app_sid or other org-specific settings could be used.
            // For now, the TwiML structure is the same, but we log if the main App SID was missing for the org.
            if (!orgConfig.twilio_twiml_app_sid) {
                 logWarn('Autodialer', `_generateTwiML: Generating TwiML for org ${organization_id} which is missing a configured twilio_twiml_app_sid. The call initiation should ideally use an ApplicationSid.`);
            }
        }

        const twiml = new twilio.twiml.VoiceResponse();
        
        // Use per-campaign AMD setting (defaults to true)
        if (!enableAMD) {
            // Skip AMD and connect directly to Ultravox
            logInfo('Autodialer', `AMD disabled for call - connecting directly to Ultravox for call ${callSid}`);
            const connect = twiml.connect({
                action: `${process.env.BASE_URL || 'https://clearaivoice.com'}/api/v1/connect-action`
            });
            connect.stream({
                url: joinUrl,
                track: 'inbound_track',
                statusCallback: `${process.env.BASE_URL || 'https://clearaivoice.com'}/api/v1/stream-status`,
                statusCallbackMethod: 'POST'
            });
        } else {
            // With Synchronous AMD enabled, we redirect to AMD result handler
            // This handler will check if it's human or voicemail and conditionally connect to Ultravox
            twiml.redirect({
                method: 'POST'
            }, `${process.env.BASE_URL || 'https://clearaivoice.com'}/api/v1/amd-result?ultravoxCallId=${callSid}&organizationId=${organization_id}`);
        }
        
        return twiml.toString();
    }

    async _cleanupCompletedCalls() {
        // console.log('\n=== Cleaning Up Completed Calls (All Orgs) ===');
        // This needs to be org-aware. callTracker.getCallsToCleanup() should provide organization_id
        // const callsToCleanup = await callTracker.getCallsToCleanup(); // Assuming this method exists and returns { callSid, organization_id, ... }
        // Commenting out this loop as callTracker.getCallsToCleanup() does not exist.
        // Stale call cleanup is handled by CallTracker.cleanupStaleCalls() in transfers.js
        /*
        for (const call of callsToCleanup) {
            const orgConfig = this.orgConfigs.get(call.organization_id);
            if (!orgConfig) {
                logWarn('Autodialer', `Cleanup: Org config not found for organization_id: ${call.organization_id} on callSid: ${call.callSid}`);
                continue;
            }

            try {
                // console.log(`Cleaning up call ${call.callSid} for org ${call.organization_id}`);
                const twilioCall = await this.client.calls(call.callSid).fetch();

                if (['completed', 'canceled', 'failed', 'busy', 'no-answer'].includes(twilioCall.status)) {
                    // console.log(`Call ${call.callSid} (Org: ${call.organization_id}) status: ${twilioCall.status}. Updating tracker.`);
                    await callTracker.updateCallStatus(call.callSid, twilioCall.status, { duration: twilioCall.duration, price: twilioCall.price });
                    
                    if (twilioCall.status === 'completed') { // Or 'answered' if that's the success metric
                        orgConfig.metrics.successfulConnections++;
                    } else if (['failed', 'busy', 'no-answer'].includes(twilioCall.status)) {
                        orgConfig.metrics.errors++; // Or more specific error metrics
                    }
                    // Update lead based on final call status
                    // This logic might be complex and involve fetching lead details
                } else if (Date.now() - new Date(twilioCall.startTime).getTime() > (process.env.CALL_MAX_DURATION_MINUTES || 60) * 60 * 1000) {
                     logWarn('Autodialer', `Force ending hanging call ${call.callSid} (Org: ${call.organization_id}) exceeding timeout.`);
                     await this.client.calls(call.callSid).update({ status: 'completed' });
                     await callTracker.updateCallStatus(call.callSid, 'completed', { notes: "Force ended due to timeout" });
                     orgConfig.metrics.errors++; // Hanging call is an error
                }

            } catch (error) {
                if (error.status === 404) {
                    logWarn('Autodialer', `Call ${call.callSid} (Org: ${call.organization_id}) not found on Twilio, likely already cleaned up. Removing from tracker.`);
                    await callTracker.removeCall(call.callSid);
                } else {
                    logError('Autodialer', `Error cleaning up call ${call.callSid} (Org: ${call.organization_id}):`, { error: error.message });
                    if (orgConfig) orgConfig.metrics.errors++;
                }
            }
        }
        */
        // console.log('=== Call Cleanup Complete ===\n');
    }

    /**
     * Clean up stale processing lead IDs to prevent memory leaks
     * This removes lead IDs that have been in the processing set for too long
     */
    _cleanupStaleProcessingLeads() {
        for (const [organization_id, config] of this.orgConfigs.entries()) {
            if (config.processingLeadIds && config.processingLeadIds.size > 0) {
                // For now, just clear the set periodically since we don't track timestamps
                // In a production system, you might want to track when each lead was added
                const sizeBefore = config.processingLeadIds.size;
                config.processingLeadIds.clear();
                if (sizeBefore > 0) {
                    logDebug('Autodialer', `Cleaned up ${sizeBefore} stale processing lead IDs for org ${organization_id}`);
                }
            }
        }
    }

    /**
     * Clean up orphaned "initiated" calls that never progressed
     * These are calls stuck in "initiated" status for >5 minutes
     * This is a safety mechanism to prevent inflated call counts
     */
    async _cleanupOrphanedCalls() {
        try {
            const fiveMinutesAgo = new Date(Date.now() - 5 * 60 * 1000).toISOString();
            
            // Find calls stuck in "initiated" status for >5 minutes
            const { data: orphanedCalls, error } = await supabase
                .from('calls')
                .select('id, call_sid, organization_id, campaign_id, lead_id, to_number')
                .eq('status', 'initiated')
                .lt('created_at', fiveMinutesAgo);

            if (error) {
                logError('Autodialer', 'Error fetching orphaned calls:', error);
                return;
            }

            if (!orphanedCalls || orphanedCalls.length === 0) {
                return; // No orphaned calls to clean up
            }

            logInfo('Autodialer', `🧹 Found ${orphanedCalls.length} orphaned "initiated" calls older than 5 minutes`);

            // Mark them as failed with a clear reason
            const orphanedIds = orphanedCalls.map(call => call.id);
            const { error: updateError } = await supabase
                .from('calls')
                .update({
                    status: 'failed',
                    error_message: 'Call stuck in initiated status - automatically cleaned up',
                    ended_at: new Date().toISOString()
                })
                .in('id', orphanedIds);

            if (updateError) {
                logError('Autodialer', 'Error updating orphaned calls:', updateError);
                return;
            }

            logInfo('Autodialer', `✅ Cleaned up ${orphanedIds.length} orphaned calls`, {
                call_ids: orphanedIds.slice(0, 5), // Log first 5 IDs
                total_cleaned: orphanedIds.length
            });

            // Log details for monitoring
            const orgBreakdown = {};
            for (const call of orphanedCalls) {
                if (!orgBreakdown[call.organization_id]) {
                    orgBreakdown[call.organization_id] = 0;
                }
                orgBreakdown[call.organization_id]++;
            }

            logInfo('Autodialer', `Orphaned calls by organization:`, orgBreakdown);

        } catch (error) {
            logError('Autodialer', 'Error in orphaned calls cleanup:', error);
        }
    }
    
    // This function might need to be org-aware if TwiML apps are per-org
    async _updateCallWithStreamTwiML(callSid, organization_id) {
        if (!organization_id) {
            logError('Autodialer', 'Organization ID is required to update call with stream TwiML.');
            return { success: false, error: 'Organization ID missing' };
        }
        const orgConfig = await this._getOrgConfig(organization_id); // Fetches org-specific config
         if (!orgConfig || !orgConfig.isLoaded) {
            logError('Autodialer', `Cannot update call for org ${organization_id}: configuration not found or not loaded.`);
            return { success: false, error: 'Organization configuration not loaded' };
        }
logInfo('Autodialer', `Updating call ${callSid} for org ${organization_id} with stream TwiML.`);

        
        const callData = await callTracker.getCall(callSid, organization_id); // Use getCall which is org-aware
        if (!callData || !callData.joinUrl) {
            logError('Autodialer', `No joinUrl found for call ${callSid} (Org: ${organization_id}) via callTracker.getCall.`);
            return { success: false, error: 'Join URL not found via callTracker' };
        }

        // Get AMD setting from call data (defaults to true if not specified)
        const enableAMD = callData.enable_amd !== false;
        const twiML = this._generateTwiML(callData.joinUrl, callData.ultravox_call_id || callSid, organization_id, enableAMD);
        try {
            const orgTwilioClient = await getTwilioClientForOrganization(organization_id);
            if (!orgTwilioClient) {
                logError('Autodialer', `Failed to get Twilio client for org ${organization_id}. Cannot update call ${callSid}.`);
                orgConfig.metrics.errors++;
                return { success: false, error: `Failed to get Twilio client for org ${organization_id}` };
            }
            await orgTwilioClient.calls(callSid).update({ twiml: twiML });
            logInfo('Autodialer', `Call ${callSid} (Org: ${organization_id}) updated with stream TwiML successfully.`);
            return { success: true };
        } catch (error) {
            logError('Autodialer', `Error updating call ${callSid} (Org: ${organization_id}) with stream TwiML:`, { error: error.message });
            orgConfig.metrics.errors++;
            return { success: false, error: error.message };
        }
    }

    // This local _verifyCallerIdOwnership is redundant as getMatchingDID (from dids.js),
    // which is used in _initiateCall, already incorporates organization-specific DID ownership verification
    // via verifyTwilioDIDOwnership from dids.js.
    // Commenting out to avoid confusion and potential use of master client.
    /*
    async _verifyCallerIdOwnership(fromNumber) { // This would need organization_id to be meaningful
        try {
            // To be org-specific, this would need:
            // const orgClient = await getTwilioClientForOrganization(organization_id);
            // const numbers = await orgClient.incomingPhoneNumbers.list({ phoneNumber: fromNumber, limit: 1 });
            const formattedNumber = fromNumber.startsWith('+') ? fromNumber : `+${fromNumber}`;
            // Using this.masterTwilioClient here is incorrect for org-specific DID verification.
            const incomingPhoneNumbers = await this.masterTwilioClient.incomingPhoneNumbers.list({ phoneNumber: formattedNumber });
            if (!incomingPhoneNumbers || incomingPhoneNumbers.length === 0) {
                throw new Error(`Caller ID ${formattedNumber} is not owned by the master Twilio account`);
            }
            return formattedNumber;
        } catch (error) {
            logError('Autodialer', 'Caller ID verification failed (using master client - likely incorrect for org DIDs):', { error: error.message, fromNumber });
            throw error;
        }
    }
    */

    /**
     * Process a campaign lead with campaign-specific logic
     * @param {Object} lead - The lead to process
     * @param {string} organization_id - Organization ID
     * @param {Object} config - Organization configuration
     */
    async _processCampaignLead(lead, organization_id, config) {
        const processStartTime = Date.now();
        let slotReserved = false;
        let timings = {
            campaignStatusCheck: 0,
            availabilityCheck: 0,
            slotReservation: 0,
            dncCheck: 0,
            didCheck: 0,
            callInitiation: 0
        };
        
        try {
            logInfo('Campaign', `🟢 Processing campaign lead ${lead.id} for campaign ${lead._campaign_id}`);

            // SAFETY CHECK: Verify campaign is still active before dialing
            const statusCheckStart = Date.now();
            const { data: campaignStatus, error: statusError } = await supabase
                .from('campaigns')
                .select('status')
                .eq('id', lead._campaign_id)
                .single();
            timings.campaignStatusCheck = Date.now() - statusCheckStart;
            
            if (statusError || !campaignStatus) {
                logWarn('Campaign', `Cannot verify status for campaign ${lead._campaign_id}: ${statusError?.message || 'Campaign not found'}. Aborting call.`);
                if (config.processingLeadIds) {
                    config.processingLeadIds.delete(lead.id);
                }
                return;
            }
            
            if (campaignStatus.status !== 'active') {
                logInfo('Campaign', `Campaign ${lead._campaign_id} is no longer active (status: ${campaignStatus.status}). Skipping lead ${lead.id}.`);
                if (config.processingLeadIds) {
                    config.processingLeadIds.delete(lead.id);
                }
                return;
            }

            // Double-check campaign availability (concurrency may have changed)
            const availabilityStart = Date.now();
            const availability = await this.campaignEngine.canMakeCallForCampaign(organization_id, lead._campaign_id);
            timings.availabilityCheck = Date.now() - availabilityStart;
            
            if (!availability.canMakeCall) {
                logInfo('Campaign', `Cannot make call for campaign ${lead._campaign_id}: ${availability.reason}`);
                config.callQueue.push(lead);
                if (config.processingLeadIds) {
                    config.processingLeadIds.delete(lead.id);
                }
                return;
            }

            // Reserve call slot for this campaign
            const reservationStart = Date.now();
            const reservation = await this.campaignEngine.reserveCallSlotForCampaign(organization_id, lead._campaign_id);
            timings.slotReservation = Date.now() - reservationStart;
            
            if (!reservation.success) {
                logInfo('Campaign', `Failed to reserve call slot for campaign ${lead._campaign_id}: ${reservation.reason}`);
                config.callQueue.push(lead);
                if (config.processingLeadIds) {
                    config.processingLeadIds.delete(lead.id);
                }
                return;
            }
            
            slotReserved = true;

            // 🚀 CRITICAL FIX: Pre-flight validation BEFORE creating any database records
            // This prevents duplicate "failed" call records when infrastructure prerequisites aren't met
            
            const phoneNumber = lead?.phone_number;
            if (!phoneNumber) {
                logWarn('Campaign', `⚠️ Skipping lead ${lead.id}: Missing phone number`);
                await this.campaignEngine.releaseCallSlot(organization_id);
                slotReserved = false;
                if (config.processingLeadIds) {
                    config.processingLeadIds.delete(lead.id);
                }
                return;
            }

            // Check DNC lists BEFORE creating call record
            const dncCheckStart = Date.now();
            const dnc = await isInDoNotCallList(phoneNumber, organization_id);
            if (dnc) {
                logInfo('Campaign', `⛔ Skipping lead ${lead.id}: Number ${phoneNumber} is on voice DNC list`);
                try {
                    await supabase.from('leads').update({
                        status: 'do_not_call',
                        last_call_attempt: new Date().toISOString(),
                        notes: (lead.notes ? lead.notes + '\n' : '') + 'Number is on voice DNC list - call skipped'
                    }).eq('id', lead.id);
                } catch (updateError) {
                    logError('Campaign', `Error updating lead status to DNC:`, updateError);
                }
                await this.campaignEngine.releaseCallSlot(organization_id);
                slotReserved = false;
                if (config.processingLeadIds) {
                    config.processingLeadIds.delete(lead.id);
                }
                return;
            }

            const textingDNC = await DNCService.isOnDNC(organization_id, phoneNumber);
            timings.dncCheck = Date.now() - dncCheckStart;
            
            if (textingDNC) {
                logInfo('Campaign', `⛔ Skipping lead ${lead.id}: Number ${phoneNumber} is on texting DNC list`);
                try {
                    await supabase.from('leads').update({
                        status: 'do_not_call',
                        last_call_attempt: new Date().toISOString(),
                        notes: (lead.notes ? lead.notes + '\n' : '') + 'Number is on texting DNC list (STOP request) - call skipped'
                    }).eq('id', lead.id);
                } catch (updateError) {
                    logError('Campaign', `Error updating lead status to texting DNC:`, updateError);
                }
                await this.campaignEngine.releaseCallSlot(organization_id);
                slotReserved = false;
                if (config.processingLeadIds) {
                    config.processingLeadIds.delete(lead.id);
                }
                return;
            }

            // 🎯 CRITICAL: Check DID availability BEFORE creating call record
            // This is the root cause of duplicate call records (826 calls vs 429 leads)
            const didCheckStart = Date.now();
            const fromDID = await getMatchingDID(lead.phone_number, organization_id);
            timings.didCheck = Date.now() - didCheckStart;
            
            if (!fromDID) {
                logWarn('Campaign', `⚠️ No suitable DID for lead ${lead.id} (${lead.phone_number}). Skipping without creating call record.`);
                
                // Track DID unavailability metrics (don't create call records)
                if (!config.didUnavailableCount) {
                    config.didUnavailableCount = 0;
                }
                config.didUnavailableCount++;
                
                // Update lead status to reflect DID unavailability
                try {
                    await supabase.from('leads').update({
                        status: 'error_no_did',
                        last_call_attempt: new Date().toISOString(),
                        notes: (lead.notes ? lead.notes + '\n' : '') + 'No suitable DID available for call attempt.'
                    }).eq('id', lead.id);
                } catch (updateError) {
                    logWarn('Campaign', `Failed to update lead ${lead.id} status:`, updateError);
                }
                
                await this.campaignEngine.releaseCallSlot(organization_id);
                slotReserved = false;
                if (config.processingLeadIds) {
                    config.processingLeadIds.delete(lead.id);
                }
                return;
            }

            // ✅ All prerequisites passed - proceed with call initiation
            logDebug('Campaign', `✅ Pre-flight checks passed for lead ${lead.id}. Initiating call with DID: ${fromDID}`);

            const callInitiationStart = Date.now();
            const callResult = await this._initiateCallForCampaign(lead, organization_id, config);
            timings.callInitiation = Date.now() - callInitiationStart;
            
            // Log total processing time and breakdown (debug level to reduce spam)
            const totalProcessingTime = Date.now() - processStartTime;
            logDebug('Campaign', `[LEAD PROCESSING COMPLETE] lead=${lead.id} total=${totalProcessingTime}ms`, {
                timings,
                success: callResult.success
            });
            
            // Warn if processing is slow (>500ms)
            if (totalProcessingTime > 500) {
                logWarn('Autodialer', `[SLOW LEAD PROCESSING] lead=${lead.id} took ${totalProcessingTime}ms`, timings);
            }
            
            if (callResult.success) {
                logDebug('Campaign', `Call initiated with AMD-first approach for lead ${lead.id}`);
                logDebug('Campaign', `Twilio call created: ${callResult.twilioCallSid}, temp_id: ${callResult.tempId}`);

                // Record successful call attempt in database
                const callData = {
                    phone_number: lead.phone_number,
                    status: 'initiated',
                    call_sid: callResult.twilioCallSid
                };

                const attemptResult = await this.campaignEngine.recordCallAttempt(
                    organization_id,
                    lead._campaign_id,
                    lead.id,
                    callData
                );
                logDebug('Campaign', `✅ Call record created: attempt #${attemptResult.attemptNumber} for lead ${lead.id}`);
                
            } else {
                // Call failed during actual Twilio call creation (after passing all prerequisites)
                // This is a genuine technical failure that should be recorded
                logWarn('Campaign', `Call initiation failed for lead ${lead.id}: ${callResult.reason}`);
                
                const callData = {
                    phone_number: lead.phone_number,
                    status: 'failed',
                    error_message: callResult.reason
                };

                const attemptResult = await this.campaignEngine.recordCallAttempt(
                    organization_id,
                    lead._campaign_id,
                    lead.id,
                    callData
                );
                logInfo('Campaign', `Failed call attempt recorded: attempt #${attemptResult.attemptNumber} for lead ${lead.id}`);
                
                await this.campaignEngine.releaseCallSlot(organization_id);
                slotReserved = false;
            }

        } catch (error) {
            logError('Campaign', `Error processing campaign lead ${lead.id}:`, error);
            if (slotReserved) {
                try {
                    await this.campaignEngine.releaseCallSlot(organization_id);
                } catch (releaseError) {
                    logError('Campaign', `Error releasing call slot after campaign lead processing failure:`, releaseError);
                }
            }
            throw error;
        } finally {
            if (config.processingLeadIds) {
                config.processingLeadIds.delete(lead.id);
            }
        }
    }

    

    /**
     * Modified version of _initiateCall that returns success/failure status for campaigns
     */
    async _initiateCallForCampaign(lead, organization_id, orgConfig) {
        orgConfig.metrics.callsMade++;
        
        // BUG FIX #9: Re-fetch campaign settings to avoid stale data from queue
        // Leads can sit in queue for minutes - campaign transfer settings may have changed
        let campaignSettings = {
            transfer_mode: lead._campaign_transfer_mode || 'softphone',
            transfer_number: lead._campaign_transfer_number || null,
            caller_id_mode: lead._campaign_caller_id_mode || 'lojiq_number'
        };
        
        try {
            // Fetch fresh campaign settings from database
            const { data: freshCampaignData, error: campaignFetchError } = await supabase
                .from('campaigns')
                .select('transfer_mode, transfer_phone_number, caller_id_mode')
                .eq('id', lead._campaign_id)
                .eq('organization_id', organization_id)
                .single();
            
            if (!campaignFetchError && freshCampaignData) {
                campaignSettings = {
                    transfer_mode: freshCampaignData.transfer_mode || 'softphone',
                    transfer_number: freshCampaignData.transfer_phone_number || null,
                    caller_id_mode: freshCampaignData.caller_id_mode || 'lojiq_number'
                };
                logInfo('Campaign', `✅ [BUG FIX #9] Refreshed campaign settings for ${lead._campaign_id}:`, campaignSettings);
            } else {
                logWarn('Campaign', `⚠️ Could not refresh campaign settings, using queued values:`, { error: campaignFetchError?.message });
            }
            
            // BUG FIX #8: Validate transfer settings BEFORE creating Twilio call
            // This prevents AMD webhook from discovering missing transfer_number after call is already initiated
            if (campaignSettings.transfer_mode === 'phone' && !campaignSettings.transfer_number) {
                const errorMessage = `Campaign ${lead._campaign_id} configured with phone transfer but missing transfer_number`;
                logError('Campaign', `🛑 [BUG FIX #8] Pre-call validation failed: ${errorMessage}`);
                orgConfig.metrics.errors++;
                
                // Update lead status to reflect configuration error
                try {
                    await supabase.from('leads').update({
                        status: 'error_invalid_transfer_config',
                        last_call_attempt: new Date().toISOString(),
                        notes: (lead.notes ? lead.notes + '\n' : '') + errorMessage
                    }).eq('id', lead.id);
                } catch (updateError) {
                    logError('Campaign', `Error updating lead status for invalid transfer config:`, updateError);
                }
                
                return { success: false, reason: errorMessage };
            }
        } catch (validationError) {
            logError('Campaign', `Error during pre-call validation for lead ${lead.id}:`, validationError);
            orgConfig.metrics.errors++;
            return { success: false, reason: `Validation error: ${validationError.message}` };
        }
        
        try {
            // Prerequisites (DNC, DID) are now checked in _processCampaignLead()
            // This function only handles actual call initiation after all checks pass
            const phoneNumber = lead?.phone_number;
            const fromDID = await getMatchingDID(lead.phone_number, organization_id);

            // --- AMD-First Cost Optimization for Campaign Calls ---
            // Store call details temporarily instead of creating Ultravox call immediately
            let tempRecord; // Declare outside try block for later use
            try {
                // --- Select AI Agent/Prompt for Campaign ---
                let selectedPrompt = null;
                
                // CRITICAL FIX: Load campaign-specific approved prompt
                // Campaign prompts are saved with name pattern: campaign_{campaignId}
                const campaignPromptName = `campaign_${lead._campaign_id}`;
                
                logDebug('Campaign', `Loading approved prompt for campaign ${lead._campaign_id}`, {
                    expectedPromptName: campaignPromptName,
                    organizationId: organization_id
                });
                
                // 1. Try to load the campaign-specific approved prompt
                const { data: campaignPrompt, error: campaignPromptError } = await supabase
                    .from('organization_prompts')
                    .select('*')
                    .eq('organization_id', organization_id)
                    .eq('prompt_name', campaignPromptName)
                    .maybeSingle();

                if (campaignPromptError) {
                    logError('Campaign', `Error fetching campaign-specific prompt for campaign ${lead._campaign_id}:`, campaignPromptError);
                }
                
                if (campaignPrompt) {
                    selectedPrompt = campaignPrompt;
                    logDebug('Campaign', `Using approved campaign prompt`, {
                        promptName: selectedPrompt.prompt_name,
                        campaignId: lead._campaign_id,
                        hasContent: !!selectedPrompt.prompt_content
                    });
                } else {
                    // Fallback: Try generic autodialer prompt
                    logDebug('Campaign', `No campaign-specific prompt found, trying fallback autodialer prompt`);
                    const autodialerAgentType = 'AUTODIALER_AGENT';
                    
                    const { data: orgPrompt, error: orgPromptError } = await supabase
                        .from('organization_prompts')
                        .select('*')
                        .eq('organization_id', organization_id)
                        .eq('agent_type', autodialerAgentType)
                        .maybeSingle();

                    if (orgPrompt) {
                        selectedPrompt = orgPrompt;
                        logInfo('Campaign', `Using organization-specific autodialer prompt ${selectedPrompt.prompt_name}`);
                    } else {
                        // Last resort: system-level prompt
                        const { data: systemPrompt, error: systemPromptError } = await supabase
                            .from('organization_prompts')
                            .select('*')
                            .is('organization_id', null)
                            .eq('agent_type', autodialerAgentType)
                            .maybeSingle();

                        if (systemPrompt) {
                            selectedPrompt = systemPrompt;
                            logInfo('Campaign', `Using system-level autodialer prompt ${selectedPrompt.prompt_name}`);
                        }
                    }
                }

                if (!selectedPrompt) {
                    logError('Campaign', `No prompt found for campaign ${lead._campaign_id} (expected: ${campaignPromptName}). Cannot initiate call.`);
                    orgConfig.metrics.errors++;
                    await supabase.from('leads').update({
                        status: 'error_no_campaign_prompt',
                        last_call_attempt: new Date().toISOString(),
                        notes: (lead.notes ? lead.notes + '\n' : '') + `No approved prompt found for campaign ${lead._campaign_id}.`
                    }).eq('id', lead.id);
                    return { success: false, reason: 'No campaign prompt configured' };
                }
                // --- End Select AI Agent ---
                
                logDebug('Campaign', `STEP 2: _initiateCallForCampaign EXECUTING for lead ${lead.id}`, {
                    organization_id,
                    lead_id: lead.id,
                    campaign_id: lead._campaign_id,
                    timestamp: new Date().toISOString()
                });

                if (lead._is_call_request && lead._call_request_id) {
                    await supabase
                        .from('autodialer_call_requests')
                        .update({ status: 'processing' })
                        .eq('id', lead._call_request_id);
                    
                    logInfo('Campaign', `Marked call request ${lead._call_request_id} as processing`);
                }
                
                logDebug('Campaign', `[AMD PATH] Using campaign transfer settings from lead:`, {
                    leadId: lead.id,
                    campaignId: lead._campaign_id,
                    transfer_mode: campaignSettings.transfer_mode,
                    transfer_number: campaignSettings.transfer_number,
                    lead_name: lead.full_name
                });

                // Store call details in temporary table for AMD processing
                const callDetails = {
                    call_type: 'autodialer',
                    lead: lead,
                    prompt_content: selectedPrompt.prompt_content,
                    organization_id: organization_id,
                    from_did: fromDID,
                    campaign_id: lead._campaign_id,
                    voice_config: lead._campaign_voice_config || null, // Include approved voice configuration
                    transfer_mode: campaignSettings?.transfer_mode || 'softphone',
                    transfer_number: campaignSettings?.transfer_number || null,
                    caller_id_mode: campaignSettings?.caller_id_mode || 'lojiq_number',
                    enable_amd: lead._campaign_enable_amd !== false // Store AMD setting for webhook handlers
                };
                
                logDebug('Campaign', `Call details prepared`, {
                    leadId: lead.id,
                    campaignId: lead._campaign_id,
                    hasPrompt: !!selectedPrompt.prompt_content,
                    hasVoiceConfig: !!lead._campaign_voice_config
                });
                
                // Debug: Log before database insert
                logDebug('Campaign', `STEP 3: About to create temp_call_details record for lead ${lead.id}`, {
                    organization_id: organization_id,
                    lead_id: lead.id,
                    campaign_id: lead._campaign_id,
                    lead_phone: phoneNumber,
                    timestamp: new Date().toISOString()
                });
                
                const { data: tempData, error: tempError } = await supabase
                    .from('temp_call_details')
                    .insert({
                        campaign_id: lead._campaign_id,
                        from_did: fromDID,
                        to_number: phoneNumber,
                        transfer_mode: campaignSettings?.transfer_mode || 'softphone',
                        transfer_number: campaignSettings?.transfer_number || null,
                        caller_id_mode: campaignSettings?.caller_id_mode || 'lojiq_number',
                        organization_id: organization_id,
                        call_details: callDetails,
                        expires_at: new Date(Date.now() + 30 * 60 * 1000).toISOString() // 30 minutes
                    })
                    .select('id')
                    .single();

                // Log database insert result
                logDebug('Campaign', 'Database insert result:', {
                    hasData: !!tempData,
                    hasError: !!tempError,
                    temp_id: tempData?.id
                });

                if (tempError) {
                    logError('Campaign', `Failed to create temp_call_details for lead ${lead.id}:`, {
                        lead_id: lead.id,
                        organization_id: organization_id,
                        errorCode: tempError?.code,
                        errorMessage: tempError?.message
                    });
                    throw new Error(`Failed to store call details: ${tempError.message}`);
                }

                tempRecord = tempData; // Assign to the outer scope variable
                
                logDebug('Campaign', `temp_call_details record created successfully`, {
                    temp_id: tempRecord.id,
                    lead_id: lead.id,
                    campaign_id: lead._campaign_id
                });
                
                // RACE CONDITION FIX: Verify record is readable before creating Twilio call
                // This ensures AMD webhook won't fire before the record is visible in the database
                logDebug('Campaign', `Verifying temp_call_details record ${tempRecord.id} is readable before Twilio call...`);
                const { data: verifyData, error: verifyError } = await supabase
                    .from('temp_call_details')
                    .select('id')
                    .eq('id', tempRecord.id)
                    .single();
                
                if (verifyError || !verifyData) {
                    logError('Campaign', `RACE CONDITION DETECTED: temp_call_details record not readable after insert!`, {
                        temp_id: tempRecord.id,
                        verifyError
                    });
                    throw new Error(`Database race condition: temp_call_details record ${tempRecord.id} not readable after insert`);
                }
                
                logDebug('Campaign', `Verified temp_call_details record ${tempRecord.id} is readable - safe to create Twilio call`);
                
            } catch (error) {
                if (error.message && error.message.includes('429')) {
                    logWarn('Campaign', `Ultravox concurrency limit (429) for org ${organization_id}. Re-queuing lead.`, { leadId: lead.id });
                    // Re-queue the lead at the front
                    await orgConfig.queueMutex.lock();
                    orgConfig.callQueue.unshift(lead);
                    orgConfig.metrics.leadsInQueue = orgConfig.callQueue.length;
                    orgConfig.queueMutex.unlock();
                    orgConfig.metrics.errors++; // Count as an attempt error
                    return { success: false, reason: 'Ultravox concurrency limit reached - call re-queued' };
                }
                
                logError('Campaign', `Error creating Ultravox call for lead ${lead.id}:`, error);
                throw error; // Re-throw for other errors
            }

            // Create Twilio call with optional AMD (per-campaign setting)
            const enableAMD = lead._campaign_enable_amd !== false; // Default to true
            
            // 🔀 DEV ENVIRONMENT WEBHOOK ROUTING
            // Check if this is a dev organization and route webhooks to dev backend instead of production
            const DEV_ORG_ID = '2285e5ba-7b4a-4c2b-8661-a4336924eec6'; // lojiq Development Team
            const isDevOrg = organization_id === DEV_ORG_ID;
            const webhookBaseUrl = isDevOrg && process.env.DEV_BACKEND_URL 
                ? process.env.DEV_BACKEND_URL 
                : (process.env.BASE_URL || 'https://clearaivoice.com');
            
            logInfo('Campaign', `🌍 Webhook routing configured:`, {
                organization_id,
                isDevOrg,
                webhookBaseUrl,
                hasDevBackendUrl: !!process.env.DEV_BACKEND_URL
            });
            
            const callOptions = {
                to: phoneNumber,
                from: fromDID,
                timeout: 60, // Maximum ring time: 60 seconds before call is terminated
                statusCallback: `${webhookBaseUrl}/api/v1/call-status?temp_id=${tempRecord.id}`,
                statusCallbackEvent: ['initiated', 'ringing', 'answered', 'completed']
            };
            
            // Add AMD settings only if enabled for this campaign
            if (enableAMD) {
                // Enable Synchronous AMD to avoid Ultravox costs for voicemail
                callOptions.machineDetection = 'Enable';
                callOptions.asyncAmd = 'false'; // Synchronous - Twilio waits for AMD before calling webhook
                callOptions.machineDetectionTimeout = 5000; // 5 seconds max detection time
                callOptions.machineDetectionSpeechThreshold = 2400; // Increased from 1000ms - allows for human greetings like "Hello?" without false voicemail detection
                callOptions.machineDetectionSpeechEndThreshold = 1200; // Time of silence after speech to consider end of greeting
                callOptions.machineDetectionSilenceTimeout = 2500; // Reduced from 3000ms - faster detection while avoiding false positives
                // AMD result handler - will create Ultravox call only for humans
                // With sync AMD, Twilio calls this URL AFTER AMD completes with AMD result in POST params
                callOptions.url = `${webhookBaseUrl}/api/v1/amd-result?temp_id=${tempRecord.id}&type=campaign`;
                
                // Debug: Log the exact URLs being sent to Twilio
                logDebug('Campaign', `📞 Twilio call URLs configured:`, {
                    temp_id: tempRecord.id,
                    statusCallback: callOptions.statusCallback,
                    amdResultUrl: callOptions.url,
                    lead_id: lead.id,
                    phone: phoneNumber,
                    isDevOrg,
                    routingTo: isDevOrg ? 'DEV' : 'PRODUCTION'
                });
                
                logDebug('Campaign', `Sync AMD enabled for campaign ${lead._campaign_name} - call will be screened for voicemail`);
            } else {
                // Skip AMD and connect directly to Ultravox
                callOptions.url = `${webhookBaseUrl}/api/v1/amd-result?temp_id=${tempRecord.id}&type=campaign&skipAMD=true`;
                
                // Debug: Log the exact URLs being sent to Twilio
                logDebug('Campaign', `📞 Twilio call URLs configured (AMD disabled):`, {
                    temp_id: tempRecord.id,
                    statusCallback: callOptions.statusCallback,
                    amdResultUrl: callOptions.url,
                    lead_id: lead.id,
                    phone: phoneNumber,
                    isDevOrg,
                    routingTo: isDevOrg ? 'DEV' : 'PRODUCTION'
                });
                
                logDebug('Campaign', `AMD disabled for campaign ${lead._campaign_name} - bypassing voicemail detection`);
            }

            // Campaign calls use URL-based TwiML (AMD result handler) instead of ApplicationSid
            
            // Get organization-specific Twilio client
            const orgTwilioClient = await getTwilioClientForOrganization(organization_id);
            if (!orgTwilioClient) {
                throw new Error(`Failed to get Twilio client for organization ${organization_id}`);
            }
            
            // Check monthly call limit before creating the call
            try {
                const UserServiceModule = await import('../../organizations/services/UserService.js');
                const UserService = UserServiceModule.default;
                const userService = new UserService();
                
                const limitCheck = await userService.checkOrganizationCallLimit(organization_id);
                
                if (!limitCheck.canMakeCall) {
                    const errorMsg = `Monthly call limit exceeded for organization ${organization_id}. Used ${limitCheck.currentCount}/${limitCheck.maxCalls} calls this month.`;
                    logError('Campaign', errorMsg, { 
                        leadId: lead.id,
                        organization_id,
                        currentCount: limitCheck.currentCount,
                        maxCalls: limitCheck.maxCalls 
                    });
                    
                    // Update lead status to reflect call limit exceeded
                    try {
                        await supabase.from('leads').update({
                            status: 'error_call_limit_exceeded',
                            last_call_attempt: new Date().toISOString(),
                            notes: (lead.notes ? lead.notes + '\n' : '') + `Call limit exceeded: ${limitCheck.currentCount}/${limitCheck.maxCalls} calls used this month.`
                        }).eq('id', lead.id);
                    } catch (updateError) {
                        logError('Campaign', `Error updating lead status for call limit exceeded:`, updateError);
                    }
                    
                    return { success: false, reason: 'Monthly call limit exceeded' };
                }
                
                logDebug('Campaign', `Call limit check passed for org ${organization_id}: ${limitCheck.currentCount}/${limitCheck.maxCalls} calls used this month`);
                
            } catch (error) {
                if (error.message && error.message.includes('Monthly call limit exceeded')) {
                    throw error; // Re-throw call limit errors to stop call creation
                }
                // CRITICAL FIX: Fail closed instead of proceeding when limit check fails
                // This prevents overwhelming Twilio and causing calls to get stuck in "initiated" status
                logError('Campaign', `🚨 CRITICAL: Call limit check service failed for org ${organization_id}. ABORTING call to prevent Twilio backlog.`, {
                    error: error.message,
                    stack: error.stack,
                    leadId: lead.id,
                    organization_id
                });
                return { success: false, reason: 'Call limit check service unavailable - aborting for safety' };
            }
            
            // RACE CONDITION FIX: Create database record BEFORE Twilio call
            // This ensures webhooks can find the record immediately via temp_id
            // CRITICAL: Include transfer settings directly in call record to prevent AMD race condition
            logDebug('Campaign', `Creating call record with temp_id AND transfer settings BEFORE Twilio call to prevent AMD race condition`);
            const callRecord = {
                temp_id: tempRecord.id,
                to_number: phoneNumber,
                from_number: fromDID,
                organization_id: organization_id,
                campaign_id: lead._campaign_id,
                lead_id: lead.id,
                status: 'initiating',
                billing_status: 'pending',
                // CRITICAL AMD RACE FIX: Store transfer settings directly on call record
                // This prevents race condition where AMD webhook fires before temp_call_details is readable
                transfer_mode: campaignSettings?.transfer_mode || 'softphone',
                transfer_number: campaignSettings?.transfer_number || null,
                caller_id_mode: campaignSettings?.caller_id_mode || 'lojiq_number',
                created_at: new Date().toISOString()
            };
            
            logDebug('Campaign', `🔒 AMD RACE FIX: Call record includes transfer settings:`, {
                transfer_mode: callRecord.transfer_mode,
                transfer_number: callRecord.transfer_number,
                caller_id_mode: callRecord.caller_id_mode,
                leadId: lead.id,
                campaignId: lead._campaign_id
            });
            
            const { data: insertedCall, error: insertError } = await supabase
                .from('calls')
                .insert(callRecord)
                .select('id')
                .single();
            
            if (insertError) {
                logError('Campaign', `Failed to create call record before Twilio call:`, insertError);
                throw new Error(`Database insert failed: ${insertError.message}`);
            }
            
            logDebug('Campaign', `Call record created with id ${insertedCall.id} and temp_id ${tempRecord.id}`);
            
            // Now create Twilio call - webhooks can find the record via temp_id
            let call;
            try {
                call = await orgTwilioClient.calls.create(callOptions);
                logDebug('Campaign', `Twilio call created for org ${organization_id}:`, {
                    leadId: lead.id,
                    twilioCallSid: call.sid,
                    tempId: tempRecord.id,
                    amdEnabled: enableAMD,
                    campaignName: lead._campaign_name
                });
            } catch (twilioError) {
                // CRITICAL FIX: Handle Twilio API failures explicitly
                logError('Campaign', `Twilio API failed to create call for lead ${lead.id}:`, {
                    error: twilioError.message,
                    code: twilioError.code,
                    status: twilioError.status,
                    leadId: lead.id,
                    organization_id,
                    phoneNumber,
                    fromDID
                });
                
                // Mark the call as failed in database
                try {
                    await supabase
                        .from('calls')
                        .update({ 
                            status: 'failed',
                            call_outcome: 'failed',
                            ended_at: new Date().toISOString(),
                            metadata: { 
                                twilio_error: twilioError.message,
                                twilio_error_code: twilioError.code,
                                ended_reason: 'Twilio API rejected call initiation'
                            }
                        })
                        .eq('id', insertedCall.id)
                        .eq('organization_id', organization_id);
                    
                    logInfo('Campaign', `Marked call as failed in database after Twilio rejection`);
                } catch (dbError) {
                    logError('Campaign', `Failed to update call status after Twilio error:`, dbError);
                }
                
                // Clean up temp_call_details
                try {
                    await supabase
                        .from('temp_call_details')
                        .delete()
                        .eq('id', tempRecord.id);
                } catch (cleanupError) {
                    logError('Campaign', `Failed to cleanup temp_call_details after Twilio error:`, cleanupError);
                }
                
                // Return failure to caller
                return { 
                    success: false, 
                    reason: `Twilio API error: ${twilioError.message}`,
                    twilioErrorCode: twilioError.code
                };
            }
            
            // Update database record with call_sid (record already exists with temp_id)
            logDebug('Campaign', `Updating call record with call_sid ${call.sid}`);
            try {
                const { error: updateError } = await supabase
                    .from('calls')
                    .update({ 
                        call_sid: call.sid,
                        status: 'initiated'
                    })
                    .eq('temp_id', tempRecord.id)
                    .eq('organization_id', organization_id);
                
                if (updateError) {
                    logError('Campaign', `Error updating call record with call_sid:`, updateError);
                    // Don't fail - the record exists with temp_id which webhooks can use
                } else {
                    logDebug('Campaign', `Call record updated successfully with call_sid ${call.sid}`);
                }
            } catch (updateError) {
                logError('Campaign', `Exception updating call record:`, updateError);
            }
            
            // Add to in-memory call tracker
            logDebug('Campaign', `Adding call to in-memory tracker`);
            try {
                const transferSettings = {
                    transfer_mode: lead._campaign_transfer_mode || 'softphone',
                    transfer_number: lead._campaign_transfer_number || null
                };
                
                logDebug('Campaign', `[AMD PATH] Adding call to tracker with transfer settings:`, {
                    callSid: call.sid,
                    leadId: lead.id,
                    campaignId: lead._campaign_id,
                    transferSettings
                });
                
                await callTracker.addCall(
                    call.sid,
                    phoneNumber,
                    null, // joinUrl - will be set by AMD handler if human
                    {
                        id: lead.id,
                        campaign_id: lead._campaign_id,
                        full_name: lead.full_name,
                        phone_number: lead.phone_number,
                        temp_id: tempRecord.id,
                        from_did: fromDID
                    },
                    null, // ultravoxCallId - will be set by AMD handler if human
                    organization_id,
                    transferSettings
                );
            } catch (callTrackerError) {
                logError('Campaign', `Error adding call to tracker for ${call.sid}:`, callTrackerError);
                // Don't fail the call creation, just log the error
            }
            
            // Note: Ultravox call will be created by AMD result handler only if human is detected
            // This saves costs by avoiding Ultravox calls for voicemail/fax

            if (lead._is_call_request && lead._call_request_id) {
                const { data: callRecord } = await supabase
                    .from('calls')
                    .select('id')
                    .eq('temp_id', tempRecord.id)
                    .single();
                
                if (callRecord) {
                    await supabase
                        .from('autodialer_call_requests')
                        .update({
                            call_id: callRecord.id,
                            processed_at: new Date().toISOString()
                        })
                        .eq('id', lead._call_request_id);
                }
            }

            return {
                success: true,
                ultravoxCallId: null, // Will be set by AMD result handler if human detected
                twilioCallSid: call.sid,
                tempId: tempRecord.id,
                reason: 'Call initiated with AMD-first cost optimization'
            };

        } catch (error) {
            logError('Campaign', `Error in _initiateCallForCampaign for lead ${lead.id}:`, error);
            orgConfig.metrics.errors++;
            
            if (lead._is_call_request && lead._call_request_id) {
                await supabase
                    .from('autodialer_call_requests')
                    .update({
                        status: 'failed',
                        error_message: error.message,
                        processed_at: new Date().toISOString()
                    })
                    .eq('id', lead._call_request_id);
            }
            
            throw error;
        }
    }

    /**
     * Clear the call queue for an organization
     * This should be called when leads/campaigns are deleted to prevent stale references
     */
    clearQueueForOrganization(organization_id) {
        if (!this.organizationConfigs) {
            logInfo('CAMPAIGN_QUEUE', `Autodialer not initialized yet for organization ${organization_id}. No queue to clear.`);
            return 0;
        }
        
        const config = this.organizationConfigs.get(organization_id);
        if (config) {
            const oldQueueSize = config.callQueue.length;
            config.callQueue = [];
            config.metrics.leadsInQueue = 0;
            logInfo('CAMPAIGN_QUEUE', `Cleared call queue for organization ${organization_id}. Removed ${oldQueueSize} leads.`);
            return oldQueueSize;
        }
        logInfo('CAMPAIGN_QUEUE', `No configuration found for organization ${organization_id}. No queue to clear.`);
        return 0;
    }

    /**
     * Remove specific leads from the queue for an organization
     * This should be called when specific leads are deleted
     */
    removeLeadsFromQueue(organization_id, leadIds) {
        if (!this.organizationConfigs) {
            logInfo('CAMPAIGN_QUEUE', `Autodialer not initialized yet for organization ${organization_id}. No queue to clean.`);
            return 0;
        }
        
        if (!leadIds || leadIds.length === 0) {
            logInfo('CAMPAIGN_QUEUE', `No lead IDs provided for organization ${organization_id}.`);
            return 0;
        }
        
        const config = this.organizationConfigs.get(organization_id);
        if (config) {
            const leadIdSet = new Set(leadIds);
            const oldQueueSize = config.callQueue.length;
            config.callQueue = config.callQueue.filter(lead => !leadIdSet.has(lead.id));
            const removedCount = oldQueueSize - config.callQueue.length;
            config.metrics.leadsInQueue = config.callQueue.length;
            logInfo('CAMPAIGN_QUEUE', `Removed ${removedCount} deleted leads from queue for organization ${organization_id}. Queue size: ${config.callQueue.length}`);
            return removedCount;
        }
        logInfo('CAMPAIGN_QUEUE', `No configuration found for organization ${organization_id}. No queue to clean.`);
        return 0;
    }

    /**
     * Remove all leads belonging to a specific campaign from the queue
     * This should be called when a campaign is paused, completed, or cancelled
     * to prevent queued leads from being dialed after campaign status changes
     */
    removeCampaignFromQueue(organization_id, campaign_id) {
        if (!this.orgConfigs) {
            logInfo('CAMPAIGN_QUEUE', `Autodialer not initialized yet for organization ${organization_id}. No queue to clean.`);
            return 0;
        }
        
        if (!campaign_id) {
            logInfo('CAMPAIGN_QUEUE', `No campaign ID provided for organization ${organization_id}.`);
            return 0;
        }
        
        const config = this.orgConfigs.get(organization_id);
        if (config) {
            const oldQueueSize = config.callQueue.length;
            config.callQueue = config.callQueue.filter(lead => lead._campaign_id !== campaign_id);
            const removedCount = oldQueueSize - config.callQueue.length;
            config.metrics.leadsInQueue = config.callQueue.length;
            logInfo('CAMPAIGN_QUEUE', `Removed ${removedCount} leads from campaign ${campaign_id} for organization ${organization_id}. Queue size: ${config.callQueue.length}`);
            return removedCount;
        }
        logInfo('CAMPAIGN_QUEUE', `No configuration found for organization ${organization_id}. No queue to clean.`);
        return 0;
    }
}

// Helper function - needs to be org-aware for DNC list
async function isInDoNotCallList(phoneNumber, organization_id) {
    if (!phoneNumber || !organization_id) {
        logWarn('Autodialer', 'isInDoNotCallList: Missing phone number or organization_id.');
        return false; // Or throw error
    }
    try {
        const normalizedNumber = phoneNumber.replace(/\D/g, '').slice(-10); // Simple normalization
        const { data, error } = await supabase
            .from('do_not_call')
            .select('id')
            .eq('formatted_number', normalizedNumber) // Use formatted_number field that exists
            .eq('organization_id', organization_id)
            .limit(1);

        if (error) {
            logError('Autodialer', `Error checking DNC list for org ${organization_id}:`, { error: error.message });
            return false; // Fail open (allow call) if DNC check fails
        }
        return data && data.length > 0;
    } catch (ex) {
        logError('Autodialer', `Exception checking DNC list for org ${organization_id}:`, { error: ex.message });
        return false; // Fail open
    }
}

const autodialerInstance = new Autodialer();

// Exported functions for external control/query, now org-scoped
export const startAutodialer = (organization_id) => autodialerInstance.start(organization_id);
export const stopAutodialer = (organization_id) => autodialerInstance.stop(organization_id);
export const getAutodialerStatus = (organization_id) => autodialerInstance.getStatus(organization_id);
export const setAutodialerDialingRate = (organization_id, rate) => autodialerInstance.setDialingRate(organization_id, rate);
export const setAutodialerMaxConcurrentCalls = (organization_id, max) => autodialerInstance.setMaxConcurrentCalls(organization_id, max);
export const getAutodialerActiveCalls = (organization_id) => autodialerInstance.getActiveCalls(organization_id); // May be redundant

export async function getAutodialerMetrics(organization_id) {
    const config = await autodialerInstance._getOrgConfig(organization_id); // Use internal method to ensure config is loaded
    if (!config || !config.isLoaded) {
        return { error: `Metrics unavailable, configuration for organization ${organization_id} not loaded.` };
    }
    // Ensure metrics are up-to-date
    const activeCallsForOrg = await callTracker.getActiveCalls(organization_id);
    config.metrics.activeCalls = activeCallsForOrg.length;
    config.metrics.leadsInQueue = config.callQueue.length;
    return config.metrics;
}

// Expose for potential dynamic TwiML updates if needed by other modules
export const updateCallWithStreamTwiML = (callSid, organization_id) => autodialerInstance._updateCallWithStreamTwiML(callSid, organization_id);

// Export queue management functions
export const clearQueueForOrganization = (organization_id) => autodialerInstance.clearQueueForOrganization(organization_id);
export const removeLeadsFromQueue = (organization_id, leadIds) => autodialerInstance.removeLeadsFromQueue(organization_id, leadIds);
export const removeCampaignFromQueue = (organization_id, campaign_id) => autodialerInstance.removeCampaignFromQueue(organization_id, campaign_id);

// Example of how makeCall might be adapted or removed if all calls go via autodialer logic
// For now, commenting out as its direct usage is superseded by the class methods.
/*
export async function makeCall(lead, organization_id) { // Needs organization_id
    if (!organization_id) throw new Error("organization_id is required for makeCall");
    // This function would need to find the orgConfig and use its DIDs, etc.
    // Or, more likely, this function's purpose is now handled by adding leads to the queue
    // and letting the autodialer pick them up.    // If it's for single, immediate calls, it would need significant rework.
    logWarn('Autodialer', "Direct makeCall function is deprecated; use autodialer queueing.");
    return { error: "Deprecated" };
}
*/

// REMOVE THIS REDECLARATION - autodialerInstance is declared around line 897
// const autodialerInstance = new Autodialer();
// // DO NOT initialize here, it will be done by index.js

export { autodialerInstance as default };

logInfo('Autodialer', 'Autodialer module loaded and instance created (but not yet fully initialized).');
