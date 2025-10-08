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
import { BillingService } from '../../billing/services/BillingService.js';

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

const DEFAULT_DIALING_RATE = 3; // 3 calls per second (increased from 1)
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
                console.log('[Autodialer] Master Twilio client initialized successfully');
            } catch (e) {
                logError('Autodialer', 'ERROR initializing Twilio master client:', e);
                console.warn('[Autodialer] Twilio master client initialization failed. Campaign functionality will be limited in development mode.');
            }
        } else {
            console.warn('[Autodialer] Master Twilio credentials not configured. Campaign functionality will be limited in development mode.');
        }
        this.masterDialLoopInterval = null;
        this.cleanupInterval = null;
        
        // Initialize campaign services
        this.campaignEngine = new CampaignEngine(supabase);
        this.concurrencyManager = unifiedConcurrencyManager;
        console.log('[AutodialerJS_Constructor] Campaign services initialized with UnifiedConcurrencyManager.'); // New Log 5a
        
        // Initialize Billing Service
        this.billingService = new BillingService();
        
        console.log('[AutodialerJS_Constructor] Properties initialized.'); // New Log 5

        // REMOVED: this._initializeAutodialer();
        // Initialization will be triggered externally via a new public initialize method
        console.log('[AutodialerJS_Constructor] Constructor finished.'); // New Log 6
    }

    async initialize() { // RENAMED from _initializeAutodialer and made public
        logInfo('Autodialer', 'Autodialer instance explicit initialization started...');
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

        const newConfig = {
            isActive: orgData.autodialer_is_active !== null ? orgData.autodialer_is_active : DEFAULT_IS_ACTIVE,
            dialingRate: orgData.autodialer_dial_rate !== null ? orgData.autodialer_dial_rate : DEFAULT_DIALING_RATE,
            maxConcurrentCalls: orgData.autodialer_max_concurrent_calls !== null ? orgData.autodialer_max_concurrent_calls : DEFAULT_MAX_CONCURRENT_CALLS,
            twilio_twiml_app_sid: orgData.twilio_twiml_app_sid || null, // Added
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

    async start(organization_id) {
        logInfo('Autodialer', `=== Starting Autodialer for Organization: ${organization_id} ===`);
        const config = await this._getOrgConfig(organization_id);

        if (!config.isLoaded) {
            logError('Autodialer', `Cannot start autodialer for org ${organization_id}: configuration not fully loaded.`);
            return false;
        }

        if (config.isActive) {
            logInfo('Autodialer', `Autodialer for organization ${organization_id} is already running. Refreshing lead queue...`);
            // Even if already running, refresh the lead queue to pick up campaigns
            await this._fetchAndQueueLeads(organization_id);
            logInfo('Autodialer', `Lead queue refreshed for organization ${organization_id}. Queue size: ${config.callQueue.length}`);
            return true; // Return true to indicate successful refresh
        }

        config.isActive = true;
        const { error } = await supabase
            .from('organizations')
            .update({ autodialer_is_active: true })
            .eq('id', organization_id);

        if (error) {
            logError('Autodialer', `Error persisting start status for organization ${organization_id}:`, { error: error.message });
            config.isActive = false; // Revert if DB update fails
            return false;
        }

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
        const maxRate = 3;    // 3 calls per second
        const clampedRate = Math.max(minRate, Math.min(maxRate, rate));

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
        const maxConcurrentCallsLimit = 50; // Twilio recommended limit
        const clampedMax = Math.max(minConcurrentCalls, Math.min(maxConcurrentCallsLimit, max));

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

    async _fetchAndQueueLeads(organization_id) {
        const config = await this._getOrgConfig(organization_id);
        if (!config || !config.isLoaded) {
            logError('Campaign', `Cannot fetch leads for org ${organization_id}: configuration not found or not loaded.`);
            return;
        }

        await config.queueMutex.lock();
        logInfo('Campaign', `=== Fetching Leads for Organization: ${organization_id} ===`);
        try {
            let allFetchedLeads = [];

            // CAMPAIGN-ONLY AUTODIALER: Only process leads from active campaigns
            logInfo('Campaign', `[FETCH] Step 1: Fetching active campaigns for org ${organization_id}...`);
            const { data: activeCampaigns, error: campaignError } = await supabase
                .from('campaigns')
                .select('id, name, max_concurrent_calls, transfer_mode, transfer_phone_number, enable_amd')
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
                            _campaign_enable_amd: campaign.enable_amd !== false // Default to true if undefined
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

            const dedupedLeads = [];
            for (const lead of allFetchedLeads) {
                const normNum = normalizeNumber(lead.phone_number);
                
                // Skip if phone number, lead ID, or currently being processed
                if (!existingNumbersInQueue.has(normNum) &&
                    !existingLeadIdsInQueue.has(lead.id) &&
                    !config.processingLeadIds.has(lead.id)) {
                    
                    existingNumbersInQueue.add(normNum); // Add to set for current batch deduplication
                    existingLeadIdsInQueue.add(lead.id);
                    dedupedLeads.push(lead);
                }
            }
            
            // All leads are now campaign leads
            config.callQueue.push(...dedupedLeads);
            config.metrics.leadsInQueue = config.callQueue.length;

            logInfo('Campaign', `Campaign leads queued for organization ${organization_id}:`, {
                fetched: allFetchedLeads.length,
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
            logInfo('Campaign', `=== Lead Fetching Complete for Organization: ${organization_id} ===`);
        }
    }

    async _masterDialLoop() {
        // Only log summary every 30 seconds to reduce spam
        const now = Date.now();
        const shouldLogSummary = !this.lastDialLoopSummaryTime || (now - this.lastDialLoopSummaryTime > 30000);
        
        if (shouldLogSummary) {
            const activeOrgs = Array.from(this.orgConfigs.entries()).filter(([_, config]) => config.isActive);
            logInfo('Autodialer', `[MASTER DIAL LOOP] ${activeOrgs.length}/${this.orgConfigs.size} active orgs`);
            this.lastDialLoopSummaryTime = now;
        }
        
        // Periodic cleanup of stale processing lead IDs (every 5 minutes)
        if (!this.lastProcessingCleanup || (now - this.lastProcessingCleanup) > 300000) {
            this._cleanupStaleProcessingLeads();
            this.lastProcessingCleanup = now;
        }
        
        for (const [organization_id, config] of this.orgConfigs.entries()) {
            // Only log details for active organizations with queued leads
            if (config.isActive && config.callQueue.length > 0) {
                logDebug('Autodialer', `[DIAL LOOP] Processing org ${organization_id}: queue=${config.callQueue.length}`);
            }
            
            if (!config.isActive || !config.isLoaded) {
                // Don't log skipped orgs - too spammy
                continue;
            }

            // Auto-refill queue when it gets low (less than 10 leads) or empty
            if (config.callQueue.length < 10) {
                // Throttle lead fetching when queue is empty to prevent log spam
                const now = Date.now();
                const timeSinceLastEmptyFetch = now - (config.lastEmptyFetchTime || 0);
                const shouldFetch = config.callQueue.length > 0 || timeSinceLastEmptyFetch > 30000; // 30 seconds throttle for empty queues
                
                if (shouldFetch) {
                    logDebug('Autodialer', `Queue low for org ${organization_id} (${config.callQueue.length} leads). Auto-refilling...`);
                    try {
                        await this._fetchAndQueueLeads(organization_id);
                        logDebug('Autodialer', `Queue refilled for org ${organization_id}. New size: ${config.callQueue.length}`);
                        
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
            const dialingCheck = await this.concurrencyManager.canMakeCall({
                organizationId: organization_id,
                isUltravox: true
            });
            if (!dialingCheck.canMakeCall) {
                logDebug('Autodialer', `Pausing dialing for org ${organization_id}: ${dialingCheck.reason}`);
                if (dialingCheck.details) {
                    logDebug('Autodialer', `Limit details:`, dialingCheck.details);
                }
                continue; // Skip this organization when limits are reached or rate limited
            }

            await config.queueMutex.lock(); // Lock this specific org's queue processing
            try {
                const activeCallsForOrg = await callTracker.getActiveCalls(organization_id);
                config.metrics.activeCalls = activeCallsForOrg.length;

                if (activeCallsForOrg.length >= config.maxConcurrentCalls) {
                    CampaignLogger.logRateLimit(organization_id, `Max concurrent calls reached (${activeCallsForOrg.length}/${config.maxConcurrentCalls})`);
                    continue; // Unlock will happen in finally
                }

                const now = Date.now();
                const timeSinceLastDial = now - config.lastDialTime;
                const minInterval = 1000 / config.dialingRate;

                if (timeSinceLastDial < minInterval) {
                    CampaignLogger.logRateLimit(organization_id, `Rate limit enforced (${Math.round(timeSinceLastDial)}ms < ${Math.round(minInterval)}ms)`);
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

                // Mark lead as being processed to prevent duplicate processing
                if (!config.processingLeadIds) {
                    config.processingLeadIds = new Set();
                }
                config.processingLeadIds.add(lead.id);

                // Process campaign lead with campaign-specific logic
                logInfo('Campaign', `[DIAL LOOP] Processing lead ${lead.id} with transfer settings:`, {
                    transfer_mode: lead._campaign_transfer_mode,
                    transfer_number: lead._campaign_transfer_number
                });
                
                this._processCampaignLead(lead, organization_id, config)
                    .then(() => {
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
                config.lastDialTime = now; // Update last dial time immediately

            } catch (error) {
                logError('Autodialer', `Error in master dial loop for organization ${organization_id}:`, {
                    error: error.message,
                    stack: error.stack,
                    timestamp: new Date().toISOString()
                });
                config.metrics.errors++;
            } finally {
                config.queueMutex.unlock();
            }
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

    async _initiateCall(lead, organization_id, orgConfig) {
        orgConfig.metrics.callsMade++;
        try {
            const phoneNumber = lead?.phone_number;
            if (!phoneNumber) {
                logError('Autodialer', `Cannot make call for org ${organization_id}: missing phone number`, { leadId: lead?.id });
                orgConfig.metrics.errors++;
                return;
            }

            // Ensure orgConfig is fully loaded, especially twilio_twiml_app_sid
            if (!orgConfig || !orgConfig.isLoaded) {
                 logError('Autodialer', `Org config not fully loaded for ${organization_id}. Cannot initiate call reliably.`);
                 orgConfig.metrics.errors++;
                 // Update lead status to reflect this specific error
                try {
                    await supabase.from('leads').update({
                        status: 'error_org_config_not_loaded',
                        last_call_attempt: new Date().toISOString(),
                        notes: (lead.notes ? lead.notes + '\n' : '') + 'Organization configuration not fully loaded for call attempt.'
                    }).eq('id', lead.id);
                } catch (updateError) {
                    logError('Autodialer', `Error updating lead status to error_org_config_not_loaded for org ${organization_id}:`, { error: updateError.message, leadId: lead?.id });
                }
                return;
            }
            const twilioTwiMLAppSid = orgConfig.twilio_twiml_app_sid;

            const dnc = await isInDoNotCallList(phoneNumber, organization_id);
            if (dnc) {
                logInfo('Autodialer', `Skipping call to ${phoneNumber} for org ${organization_id} - number is in do not call list.`);
                orgConfig.metrics.errors++; // Or a specific DNC metric
                try {
                    await supabase.from('leads').update({ status: 'do_not_call', last_call_attempt: new Date().toISOString(), notes: (lead.notes ? lead.notes + '\n' : '') + 'Number is on do not call list - call skipped' }).eq('id', lead.id);
                } catch (updateError) {
                    logError('Autodialer', `Error updating lead status to DNC for org ${organization_id}:`, { error: updateError.message, leadId: lead?.id });
                }
                return;
            }

            // Call getMatchingDID to get an organization-scoped DID
            const fromDID = await getMatchingDID(lead.phone_number, organization_id);

            if (!fromDID) {
                logError('DIDService', `No suitable DID found for org ${organization_id} to call lead ${lead.id} (${lead.phone_number}). Skipping call.`);
                orgConfig.metrics.errors++;
                // Update lead status to reflect no DID found
                try {
                    await supabase.from('leads').update({
                        status: 'error_no_did',
                        last_call_attempt: new Date().toISOString(),
                        notes: (lead.notes ? lead.notes + '\n' : '') + 'No suitable DID found for call attempt.'
                    }).eq('id', lead.id);
                } catch (updateError) {
                    logError('DIDService', `Error updating lead status to error_no_did for org ${organization_id}:`, { error: updateError.message, leadId: lead?.id });
                }
                return;
            }
            
            // Caller ID is now fromDID, verification can happen if needed, but getMatchingDID should provide a valid one.
            // const verifiedFromDID = await this._verifyCallerIdOwnership(fromDID);

            let ultravoxResponse;
            try {
                // --- Select AI Agent for Autodialer ---
                let selectedAiAgent = null;
                const autodialerAgentRole = 'autodialer'; // As per user specification

                // 1. Try to find an agent specific to this organization
                const { data: orgAgent, error: orgAgentError } = await supabase
                    .from('ai_agents')
                    .select('*')
                    .eq('organization_id', organization_id)
                    .eq('agent_role', autodialerAgentRole)
                    .maybeSingle();

                if (orgAgentError) {
                    logError('Autodialer', `Error fetching organization-specific autodialer AI agent for org ${organization_id}:`, orgAgentError);
                    // Continue to try system-level, or handle error more strictly if needed
                }
                if (orgAgent) {
                    selectedAiAgent = orgAgent;
                    logInfo('Autodialer', `Using organization-specific autodialer AI agent ${selectedAiAgent.agent_id} for org ${organization_id}`);
                } else {
                    // 2. If no org-specific agent, try to find a system-level (null organization_id) autodialer agent
                    const { data: systemAgent, error: systemAgentError } = await supabase
                        .from('ai_agents')
                        .select('*')
                        .is('organization_id', null)
                        .eq('agent_role', autodialerAgentRole)
                        .maybeSingle();

                    if (systemAgentError) {
                        logError('Autodialer', `Error fetching system-level autodialer AI agent:`, systemAgentError);
                    }
                    if (systemAgent) {
                        selectedAiAgent = systemAgent;
                        logInfo('Autodialer', `Using system-level autodialer AI agent ${selectedAiAgent.agent_id} for org ${organization_id}`);
                    }
                }

                if (!selectedAiAgent) {
                    logError('Autodialer', `No suitable AI agent with role '${autodialerAgentRole}' found for organization ${organization_id} or system-wide. Cannot initiate autodialer call.`);
                    orgConfig.metrics.errors++;
                    await supabase.from('leads').update({
                        status: 'error_no_autodialer_agent',
                        last_call_attempt: new Date().toISOString(),
                        notes: (lead.notes ? lead.notes + '\n' : '') + `No AI agent configured for autodialing (role: ${autodialerAgentRole}).`
                    }).eq('id', lead.id);
                    return; // Skip this call
                }
                // --- End Select AI Agent ---

                // Fetch campaign transfer settings
                const { data: campaignSettings, error: campaignError } = await supabase
                    .from('campaigns')
                    .select('transfer_mode, transfer_number')
                    .eq('id', campaign.id)
                    .single();

                if (campaignError) {
                    logError('Autodialer', `Error fetching campaign transfer settings for campaign ${campaign.id}:`, campaignError);
                } else {
                    logInfo('Autodialer', `Campaign transfer settings for campaign ${campaign.id}:`, {
                        transfer_mode: campaignSettings?.transfer_mode,
                        transfer_number: campaignSettings?.transfer_number,
                        campaign_name: campaign.name
                    });
                }

                const callDetails = {
                    call_type: 'autodialer',
                    lead: lead,
                    ai_agent_id: selectedAiAgent.agent_id, // Pass the ID of the selected AI agent
                    organization_id: organization_id, // Pass campaign's organization_id for context
                    transfer_mode: campaignSettings?.transfer_mode || 'softphone', // Default to softphone if not set
                    transfer_number: campaignSettings?.transfer_number || null,
                    // caller_id: verifiedFromDID // This would be set if using verified DIDs
                };
                ultravoxResponse = await createUltravoxCall(callDetails);
            } catch (error) {
                if (error.statusCode === 429) {
                    logWarn('Autodialer', `Ultravox rate limit (429) for org ${organization_id}. Handling with UnifiedConcurrencyManager.`, {
                        leadId: lead.id,
                        retryAfterMs: error.retryAfterMs
                    });
                    
                    // The ultravox.js already notified the concurrency manager about the rate limit
                    // Re-queue the lead at the front
                    await orgConfig.queueMutex.lock();
                    orgConfig.callQueue.unshift(lead);
                    orgConfig.metrics.leadsInQueue = orgConfig.callQueue.length;
                    orgConfig.queueMutex.unlock();
                    orgConfig.metrics.errors++; // Count as an attempt error
                    
                    return; // Exit this attempt
                }
                throw error; // Propagate other errors
            }


            if (!ultravoxResponse || !ultravoxResponse.joinUrl) {
                throw new Error(`Failed to create Ultravox call for org ${organization_id} - no joinUrl`);
            }

            await supabase.from('leads').update({ ultravox_call_id: ultravoxResponse.callId }).eq('id', lead.id);
            
            // Track the successful Ultravox call with the concurrency manager
            await this.concurrencyManager.trackUsage('ultravox', organization_id, 'calls');

            // Check if AMD should be used (per-campaign setting)
            const enableAMD = lead._campaign_enable_amd !== false; // Default to true
            
            const callOptions = {
                to: phoneNumber,
                from: fromDID, // Use the organization-specific DID
                statusCallback: `${process.env.BASE_URL || 'https://clearaivoice.com'}/api/v1/call-status`, // Use standardized call status endpoint
                statusCallbackEvent: ['initiated', 'ringing', 'answered', 'completed'],
            };
            
            // Only add AMD settings if enabled for this campaign
            if (enableAMD) {
                // Enable Synchronous AMD to avoid Ultravox costs for voicemail
                callOptions.machineDetection = 'Enable';
                callOptions.asyncAmd = 'false'; // Synchronous - blocks until detection complete
                callOptions.machineDetectionTimeout = 4000; // 4 seconds max detection time (conservative)
                callOptions.machineDetectionSpeechThreshold = 1200; // Human detection threshold - conservative 1200ms to catch voicemail pauses
                callOptions.machineDetectionSilenceTimeout = 2000; // Silence detection timeout (min 2000ms)
            } else {
                logInfo('Autodialer', `AMD disabled for campaign ${lead._campaign_name} - bypassing AMD for call to ${phoneNumber}`);
            }

            if (twilioTwiMLAppSid) {
                logInfo('Autodialer', `Using TwiML App SID ${twilioTwiMLAppSid} for outbound call to ${phoneNumber} for organization ${organization_id}.`);
                callOptions.applicationSid = twilioTwiMLAppSid;
                // Parameters for the TwiML App's Voice URL.
                // The TwiML app's configured voice URL will be called by Twilio.
                // We append query parameters to it.
                // Example: If TwiML App URL is https://example.com/voice, Twilio calls https://example.com/voice?CallSid=...&To=...
                // If we provide `url: '/app-handler?custom=val'`, Twilio calls `TwiMLAppVoiceUrl + /app-handler?custom=val`
                // This means the TwiML App's Voice URL should probably be just the base (e.g. https://example.com/twilio-entry)
                // and then this `url` parameter specifies the actual handler and its params.
                // For now, let's assume the TwiML app's configured URL can handle these parameters directly
                // or that a specific path is part of the TwiML app's configuration that leads to a handler.
                // To pass custom parameters to the TwiML App's request URL, they need to be part of the `url` field.
                // The TwiML App itself must be configured in Twilio to point to an endpoint that can process these.
                // e.g. TwiML App Voice URL: https://<your_server_base>/twilio/voiceAppReceiver
                // We then set callOptions.url to pass parameters:
                // callOptions.url = `/twilio/voiceAppReceiver?joinUrl=${encodeURIComponent(ultravoxResponse.joinUrl)}&ultravoxCallId=${ultravoxResponse.callId}&organization_id=${organization_id}`;
                // However, if the TwiML app's Voice URL is already specific, e.g. https://<your_server_base>/handleCall,
                // then Twilio will call that. We need a way for *that* handler to get joinUrl & ultravoxCallId.
                // The `params` property of `calls.create` is for passing parameters if the TwiML App's URL is a POST request.
                // For GET, they must be in the URL.
                // A robust way: the TwiML app's URL itself includes placeholders or it's a generic handler
                // that looks up details based on CallSid or organization_id.
                // For this refactor, we'll assume the TwiML app's voice URL is an endpoint that will use `organization_id`
                // and `CallSid` (Twilio's) to fetch/determine `joinUrl` and `ultravoxCallId` if needed, or that
                // the TwiML app is simple and doesn't need these specific params immediately.
                // The simplest interpretation of "use the fetched twilio_twiml_app_sid" is to set applicationSid.
                // The TwiML App's configured Voice URL will be invoked. That URL's handler is now responsible
                // for generating the TwiML, potentially by calling a new version of _generateTwiML or similar logic.
                // If that handler needs joinUrl and ultravoxCallId, they must be passed.
                // The most direct way to pass them is to append them to the TwiML App's Voice URL.
                // This implies the TwiML App's Voice URL in Twilio console should be generic enough,
                // or we use the `url` parameter in `calls.create` to specify the parameters.
                // Let's assume the TwiML App's Voice URL is something like: `https://[YOUR_DOMAIN]/api/twilio/voiceapphandler`
                // We can pass parameters to this URL.
                // callOptions.url = `?joinUrl=${encodeURIComponent(ultravoxResponse.joinUrl)}&ultravoxCallId=${ultravoxResponse.callId}&original_organization_id=${organization_id}`;
                // Twilio will append these to the TwiML App's configured Voice URL.
                // This means the _generateTwiML function's logic will effectively move to that HTTP handler.
            } else {
                logCritical('Autodialer', `twilio_twiml_app_sid is missing for organization ${organization_id}. Falling back to inline TwiML. This should be configured.`);
                // Fallback to existing behavior if SID is not found
                const twiML = this._generateTwiML(ultravoxResponse.joinUrl, ultravoxResponse.callId, organization_id);
                callOptions.twiml = twiML;
            }
            
            // Get organization-specific Twilio client
            const orgTwilioClient = await getTwilioClientForOrganization(organization_id);
            if (!orgTwilioClient) {
                throw new Error(`Failed to get Twilio client for organization ${organization_id}`);
            }
            
            // Check organization balance before making the call
            logInfo('Autodialer', `Checking balance for organization ${organization_id} before campaign call`);
            const estimatedCallCost = 0.45; // $0.15/min * 3 min average = $0.45 for Ultravox
            const balanceCheck = await this.billingService.checkSufficientBalance(
                organization_id,
                estimatedCallCost,
                0.10 // 10% buffer
            );
            
            if (!balanceCheck.hasSufficientBalance) {
                logError('Autodialer', `Insufficient balance for campaign call. Org: ${organization_id}, Current: $${balanceCheck.currentBalance}, Required: $${balanceCheck.requiredAmount}`);
                
                // TODO: Clean up Ultravox call since we won't proceed
                // Note: endUltravoxCall function needs to be implemented in ultravox.js
                
                // Release the slot
                await this.concurrencyManager.releaseSlot(organization_id, concurrencyToken, 'balance_check_failed');
                
                throw new Error(`Insufficient balance: $${balanceCheck.currentBalance} < $${balanceCheck.requiredAmount}`);
            }
            
            logInfo('Autodialer', `Balance check passed for org ${organization_id}. Current: $${balanceCheck.currentBalance}, Required: $${balanceCheck.requiredAmount}`);
            
            const call = await orgTwilioClient.calls.create(callOptions);
logInfo('Autodialer', `Call initiated for org ${organization_id} via Twilio:`, { leadId: lead.id, twilioCallSid: call.sid, ultravoxCallId: ultravoxResponse.callId });

            
            // Add to callTracker with organization_id and transfer settings
            const transferSettings = {
                transfer_mode: lead._campaign_transfer_mode || 'softphone',
                transfer_number: lead._campaign_transfer_number || null
            };
            
            logInfo('Autodialer', `Adding call to tracker with transfer settings:`, {
                callSid: call.sid,
                campaignId: lead._campaign_id,
                transferSettings,
                leadTransferMode: lead._campaign_transfer_mode,
                leadTransferNumber: lead._campaign_transfer_number
            });
            
            await callTracker.addCall(call.sid, phoneNumber, ultravoxResponse.joinUrl, lead, ultravoxResponse.callId, organization_id, transferSettings);
            
            // Add Ultravox-to-Twilio mapping for transfers
            if (ultravoxResponse.callId && call.sid) {
                callTracker.ultravoxToTwilioMap.set(ultravoxResponse.callId, call.sid);
                logInfo('Autodialer', `Added Ultravox-to-Twilio mapping: ${ultravoxResponse.callId} -> ${call.sid}`);
            }
            
            // orgConfig.metrics.successfulConnections++; // This should be updated on 'answered' or 'completed' successfully

        } catch (error) {
            logError('Autodialer', `Error initiating call for org ${organization_id}:`, {
                leadId: lead?.id,
                error: error.message,
                stack: error.stack,
                timestamp: new Date().toISOString()
            });
            orgConfig.metrics.errors++;
            // Update lead status to 'error' or similar
            try {
                await supabase.from('leads').update({ status: 'error_dialing', last_call_attempt: new Date().toISOString(), notes: (lead.notes ? lead.notes + '\n' : '') + `Dialing error: ${error.message}` }).eq('id', lead.id);
            } catch (updateError) {
                 logError('Autodialer', `Error updating lead status after dialing error for org ${organization_id}:`, { error: updateError.message, leadId: lead?.id });
            }
        }
    }
    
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
        try {
            logInfo('Campaign', `Processing campaign lead ${lead.id} for campaign ${lead._campaign_id}`);

            // Double-check campaign availability (concurrency may have changed)
            const availability = await this.campaignEngine.canMakeCallForCampaign(organization_id, lead._campaign_id);
            
            if (!availability.canMakeCall) {
                logInfo('Campaign', `Cannot make call for campaign ${lead._campaign_id}: ${availability.reason}`);
                // Put lead back at end of queue for later retry, but remove from processing set
                config.callQueue.push(lead);
                if (config.processingLeadIds) {
                    config.processingLeadIds.delete(lead.id);
                }
                return;
            }

            // Reserve call slot for this campaign
            const reservation = await this.campaignEngine.reserveCallSlotForCampaign(organization_id, lead._campaign_id);
            
            if (!reservation.success) {
                logInfo('Campaign', `Failed to reserve call slot for campaign ${lead._campaign_id}: ${reservation.reason}`);
                // Put lead back at end of queue for later retry, but remove from processing set
                config.callQueue.push(lead);
                if (config.processingLeadIds) {
                    config.processingLeadIds.delete(lead.id);
                }
                return;
            }

            // Initiate the actual call first (like normal autodialer)
            // This will create the Twilio call and get the call_sid
            logInfo('Campaign', `Initiating call for lead ${lead.id}, campaign ${lead._campaign_id}`);

            const callResult = await this._initiateCallForCampaign(lead, organization_id, config);
            
            if (callResult.success) {
                logInfo('Campaign', `Call initiated with AMD-first approach for lead ${lead.id}`);
                logInfo('Campaign', `Twilio call created: ${callResult.twilioCallSid}, temp_id: ${callResult.tempId}`);
                logInfo('Campaign', `AMD will determine if Ultravox call should be created (cost optimization)`);

                // CRITICAL: Record call attempt immediately to prevent duplicate lead selection
                // This updates the lead's attempt count and timestamp to prevent race conditions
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
                logInfo('Campaign', `Call attempt recorded immediately: attempt #${attemptResult.attemptNumber} for lead ${lead.id}`);

                
            } else {
                // Call failed due to prerequisites (DNC, no DID, etc.)
                logInfo('Campaign', `Call failed for lead ${lead.id}: ${callResult.reason}`);

                // Still record the attempt but with failure status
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

                
                // Release call slot since call didn't actually happen
                await this.campaignEngine.releaseCallSlot(organization_id);
            }

        } catch (error) {
            logError('Campaign', `Error processing campaign lead ${lead.id}:`, error);
            // Release call slot on error
            try {
                await this.campaignEngine.releaseCallSlot(organization_id);
            } catch (releaseError) {
                logError('Campaign', `Error releasing call slot after campaign lead processing failure:`, releaseError);
            }
            throw error;
        }
    }

    

    /**
     * Modified version of _initiateCall that returns success/failure status for campaigns
     */
    async _initiateCallForCampaign(lead, organization_id, orgConfig) {
        orgConfig.metrics.callsMade++;
        try {
            const phoneNumber = lead?.phone_number;
            if (!phoneNumber) {
                logError('Campaign', `Cannot make call for org ${organization_id}: missing phone number`, { leadId: lead?.id });
                orgConfig.metrics.errors++;
                return { success: false, reason: 'Missing phone number' };
            }

            // Ensure orgConfig is fully loaded, especially twilio_twiml_app_sid
            if (!orgConfig || !orgConfig.isLoaded) {
                logError('Campaign', `Org config not fully loaded for ${organization_id}. Cannot initiate call reliably.`);
                orgConfig.metrics.errors++;
                // Update lead status to reflect this specific error
                try {
                    await supabase.from('leads').update({
                        status: 'error_org_config_not_loaded',
                        last_call_attempt: new Date().toISOString(),
                        notes: (lead.notes ? lead.notes + '\n' : '') + 'Organization configuration not fully loaded for call attempt.'
                    }).eq('id', lead.id);
                } catch (updateError) {
                    logError('Campaign', `Error updating lead status to error_org_config_not_loaded for org ${organization_id}:`, { error: updateError.message, leadId: lead?.id });
                }
                return { success: false, reason: 'Organization configuration not fully loaded' };
            }

            const dnc = await isInDoNotCallList(phoneNumber, organization_id);
            if (dnc) {
                logInfo('Campaign', `Skipping call to ${phoneNumber} for org ${organization_id} - number is in do not call list.`);
                orgConfig.metrics.errors++; // Or a specific DNC metric
                try {
                    await supabase.from('leads').update({
                        status: 'do_not_call',
                        last_call_attempt: new Date().toISOString(),
                        notes: (lead.notes ? lead.notes + '\n' : '') + 'Number is on do not call list - call skipped'
                    }).eq('id', lead.id);
                } catch (updateError) {
                    logError('Campaign', `Error updating lead status to DNC for org ${organization_id}:`, { error: updateError.message, leadId: lead?.id });
                }
                return { success: false, reason: 'Number is on do not call list' };
            }

            // Call getMatchingDID to get an organization-scoped DID
            const fromDID = await getMatchingDID(lead.phone_number, organization_id);

            if (!fromDID) {
                logError('DIDService', `No suitable DID found for org ${organization_id} to call lead ${lead.id} (${lead.phone_number}). Skipping call.`);
                orgConfig.metrics.errors++;
                // Update lead status to reflect no DID found
                try {
                    await supabase.from('leads').update({
                        status: 'error_no_did',
                        last_call_attempt: new Date().toISOString(),
                        notes: (lead.notes ? lead.notes + '\n' : '') + 'No suitable DID found for call attempt.'
                    }).eq('id', lead.id);
                } catch (updateError) {
                    logError('DIDService', `Error updating lead status to error_no_did for org ${organization_id}:`, { error: updateError.message, leadId: lead?.id });
                }
                return { success: false, reason: 'No suitable DID found' };
            }

            // --- AMD-First Cost Optimization for Campaign Calls ---
            // Store call details temporarily instead of creating Ultravox call immediately
            let tempRecord; // Declare outside try block for later use
            try {
                // --- Select AI Agent/Prompt for Autodialer ---
                let selectedPrompt = null;
                const autodialerAgentType = 'AUTODIALER_AGENT'; // Look for AUTODIALER_AGENT prompts

                // 1. Try to find a prompt specific to this organization
                const { data: orgPrompt, error: orgPromptError } = await supabase
                    .from('organization_prompts')
                    .select('*')
                    .eq('organization_id', organization_id)
                    .eq('agent_type', autodialerAgentType)
                    .maybeSingle();

                if (orgPromptError) {
                    logError('Campaign', `Error fetching organization-specific autodialer prompt for org ${organization_id}:`, orgPromptError);
                    // Continue to try system-level, or handle error more strictly if needed
                }
                if (orgPrompt) {
                    selectedPrompt = orgPrompt;
                    logInfo('Campaign', `Using organization-specific autodialer prompt ${selectedPrompt.prompt_name} for org ${organization_id}`);
                } else {
                    // 2. If no org-specific prompt, try to find a system-level (null organization_id) autodialer prompt
                    const { data: systemPrompt, error: systemPromptError } = await supabase
                        .from('organization_prompts')
                        .select('*')
                        .is('organization_id', null)
                        .eq('agent_type', autodialerAgentType)
                        .maybeSingle();

                    if (systemPromptError) {
                        logError('Campaign', `Error fetching system-level autodialer prompt:`, systemPromptError);
                    }
                    if (systemPrompt) {
                        selectedPrompt = systemPrompt;
                        logInfo('Campaign', `Using system-level autodialer prompt ${selectedPrompt.prompt_name} for org ${organization_id}`);
                    }
                }

                if (!selectedPrompt) {
                    logError('Campaign', `No suitable autodialer prompt with agent_type '${autodialerAgentType}' found for organization ${organization_id} or system-wide. Cannot initiate autodialer call.`);
                    orgConfig.metrics.errors++;
                    await supabase.from('leads').update({
                        status: 'error_no_autodialer_prompt',
                        last_call_attempt: new Date().toISOString(),
                        notes: (lead.notes ? lead.notes + '\n' : '') + `No autodialer prompt configured (agent_type: ${autodialerAgentType}).`
                    }).eq('id', lead.id);
                    return { success: false, reason: 'No autodialer prompt configured' };
                }
                // --- End Select AI Agent ---

                // Use transfer settings from lead object (attached when queued)
                const campaignSettings = {
                    transfer_mode: lead._campaign_transfer_mode || 'softphone',
                    transfer_number: lead._campaign_transfer_number || null
                };
                
                logInfo('Campaign', `[AMD PATH] Using campaign transfer settings from lead:`, {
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
                    transfer_mode: campaignSettings?.transfer_mode || 'softphone',
                    transfer_number: campaignSettings?.transfer_number || null,
                    enable_amd: lead._campaign_enable_amd !== false // Store AMD setting for webhook handlers
                };
                
                const { data: tempData, error: tempError } = await supabase
                    .from('temp_call_details')
                    .insert({
                        call_details: callDetails,
                        organization_id: organization_id,
                        expires_at: new Date(Date.now() + 30 * 60 * 1000).toISOString() // 30 minutes
                    })
                    .select('id')
                    .single();

                if (tempError) {
                    logError('Campaign', `Error storing temp call details for lead ${lead.id}:`, tempError);
                    throw new Error(`Failed to store call details: ${tempError.message}`);
                }

                tempRecord = tempData; // Assign to the outer scope variable
                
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
            
            const callOptions = {
                to: phoneNumber,
                from: fromDID,
                statusCallback: `${process.env.BASE_URL || 'https://clearaivoice.com'}/api/v1/call-status?temp_id=${tempRecord.id}`,
                statusCallbackEvent: ['initiated', 'ringing', 'answered', 'completed']
            };
            
            // Add AMD settings only if enabled for this campaign
            if (enableAMD) {
                // Enable Synchronous AMD to avoid Ultravox costs for voicemail
                callOptions.machineDetection = 'Enable';
                callOptions.asyncAmd = 'false'; // Synchronous - blocks until detection complete
                callOptions.machineDetectionTimeout = 5000; // 5 seconds max detection time
                callOptions.machineDetectionSpeechThreshold = 1000; // Minimum allowed value (1000ms) - detects humans with shorter greetings
                callOptions.machineDetectionSpeechEndThreshold = 1200; // Time of silence after speech to consider end of greeting
                callOptions.machineDetectionSilenceTimeout = 3000; // Increased from 2000ms - more time before considering it a machine
                // AMD result handler - will create Ultravox call only for humans
                callOptions.url = `${process.env.BASE_URL || 'https://clearaivoice.com'}/api/v1/amd-result?temp_id=${tempRecord.id}&type=campaign`;
                logInfo('Campaign', `AMD enabled for campaign ${lead._campaign_name} - call will be screened for voicemail`);
            } else {
                // Skip AMD and connect directly to Ultravox
                callOptions.url = `${process.env.BASE_URL || 'https://clearaivoice.com'}/api/v1/amd-result?temp_id=${tempRecord.id}&type=campaign&skipAMD=true`;
                logInfo('Campaign', `AMD disabled for campaign ${lead._campaign_name} - bypassing voicemail detection`);
            }

            // Campaign calls use URL-based TwiML (AMD result handler) instead of ApplicationSid
            
            // Get organization-specific Twilio client
            const orgTwilioClient = await getTwilioClientForOrganization(organization_id);
            if (!orgTwilioClient) {
                throw new Error(`Failed to get Twilio client for organization ${organization_id}`);
            }
            
            // Check monthly call limit before creating the call
            try {
                const { UserService } = await import('../../organizations/services/UserService.js');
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
                
                logInfo('Campaign', `Call limit check passed for org ${organization_id}: ${limitCheck.currentCount}/${limitCheck.maxCalls} calls used this month`);
                
            } catch (error) {
                if (error.message && error.message.includes('Monthly call limit exceeded')) {
                    throw error; // Re-throw call limit errors to stop call creation
                }
                logWarn('Campaign', `Call limit check failed for org ${organization_id}, proceeding with call:`, error.message);
                // Continue with call creation if limit check fails (to avoid service disruption)
            }
            
            // RACE CONDITION FIX: Create database record BEFORE Twilio call
            // This ensures webhooks can find the record immediately via temp_id
            logInfo('Campaign', `Creating call record with temp_id BEFORE Twilio call to prevent race condition`);
            const callRecord = {
                temp_id: tempRecord.id,
                to_number: phoneNumber,
                from_number: fromDID,
                organization_id: organization_id,
                campaign_id: lead._campaign_id,
                lead_id: lead.id,
                status: 'initiating',
                billing_status: 'pending',
                created_at: new Date().toISOString()
            };
            
            const { data: insertedCall, error: insertError } = await supabase
                .from('calls')
                .insert(callRecord)
                .select('id')
                .single();
            
            if (insertError) {
                logError('Campaign', `Failed to create call record before Twilio call:`, insertError);
                throw new Error(`Database insert failed: ${insertError.message}`);
            }
            
            logInfo('Campaign', `Call record created with id ${insertedCall.id} and temp_id ${tempRecord.id}`);
            
            // Now create Twilio call - webhooks can find the record via temp_id
            const call = await orgTwilioClient.calls.create(callOptions);
            logInfo('Campaign', `Twilio call created for org ${organization_id}:`, {
                leadId: lead.id,
                twilioCallSid: call.sid,
                tempId: tempRecord.id,
                amdEnabled: enableAMD,
                campaignName: lead._campaign_name
            });
            
            // Update database record with call_sid (record already exists with temp_id)
            logInfo('Campaign', `Updating call record with call_sid ${call.sid}`);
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
                    logInfo('Campaign', `Call record updated successfully with call_sid ${call.sid}`);
                }
            } catch (updateError) {
                logError('Campaign', `Exception updating call record:`, updateError);
            }
            
            // Add to in-memory call tracker
            logInfo('Campaign', `Adding call to in-memory tracker`);
            try {
                const transferSettings = {
                    transfer_mode: lead._campaign_transfer_mode || 'softphone',
                    transfer_number: lead._campaign_transfer_number || null
                };
                
                logInfo('Campaign', `[AMD PATH] Adding call to tracker with transfer settings:`, {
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
