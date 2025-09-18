import { logInfo, logError, logDebug } from '../../../shared/logger.js';
import CampaignEngine from './CampaignEngine.js';
import { createClient } from '@supabase/supabase-js';

/**
 * Campaign Autodialer Integration
 * Extends the existing autodialer to work with campaigns
 */
class CampaignAutodialerIntegration {
    constructor(autodialer, supabase = null) {
        this.autodialer = autodialer;
        
        // Initialize Supabase client if not provided
        if (!supabase) {
            // Validate required environment variables
            const supabaseUrl = process.env.SUPABASE_URL;
            const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
            
            if (!supabaseUrl || !serviceRoleKey) {
                throw new Error('SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set in environment variables');
            }
            
            this.supabase = createClient(
                supabaseUrl,
                serviceRoleKey,
                {
                    auth: {
                        autoRefreshToken: false,
                        persistSession: false
                    }
                }
            );
        } else {
            this.supabase = supabase;
        }
        
        this.campaignEngine = new CampaignEngine(this.supabase);
        
        // Store original methods to extend them
        this.originalFetchAndQueueLeads = this.autodialer._fetchAndQueueLeads.bind(this.autodialer);
        this.originalMasterDialLoop = this.autodialer._masterDialLoop.bind(this.autodialer);
        
        // Replace autodialer methods with campaign-aware versions
        this.autodialer._fetchAndQueueLeads = this._campaignAwareFetchAndQueueLeads.bind(this);
        this.autodialer._masterDialLoop = this._campaignAwareMasterDialLoop.bind(this);
        
        logInfo('CampaignAutodialerIntegration', 'Campaign autodialer integration initialized');
    }

    /**
     * Campaign-aware lead fetching that includes both regular leads and campaign leads
     */
    async _campaignAwareFetchAndQueueLeads(organization_id) {
        const config = this.autodialer.orgConfigs.get(organization_id);
        if (!config || !config.isLoaded) {
            logError('CampaignAutodialerIntegration', `Cannot fetch leads for org ${organization_id}: configuration not found or not loaded.`);
            return;
        }

        await config.queueMutex.lock();
        logDebug('CampaignAutodialerIntegration', `Fetching leads for organization: ${organization_id}`);
        
        try {
            // First, get active campaigns for this organization
            const { data: activeCampaigns, error: campaignError } = await this.supabase
                .from('campaigns')
                .select('id, name, max_concurrent_calls')
                .eq('organization_id', organization_id)
                .eq('status', 'active');

            if (campaignError) {
                logError('CampaignAutodialerIntegration', `Error fetching active campaigns for org ${organization_id}`, campaignError);
            }

            let allLeads = [];

            // If there are active campaigns, prioritize campaign leads
            if (activeCampaigns && activeCampaigns.length > 0) {
                logDebug('CampaignAutodialerIntegration', `Found ${activeCampaigns.length} active campaigns for org ${organization_id}`);
                
                for (const campaign of activeCampaigns) {
                    try {
                        // Check if we can make calls for this campaign
                        const availability = await this.campaignEngine.canMakeCallForCampaign(organization_id, campaign.id);
                        
                        if (availability.canMakeCall) {
                            // Get next leads for this campaign
                            const campaignLeads = await this.campaignEngine.getNextLeadsToCall(organization_id, campaign.id, 50);
                            
                            // Mark leads with campaign info for processing
                            const markedLeads = campaignLeads.map(lead => ({
                                ...lead,
                                _campaign_id: campaign.id,
                                _campaign_name: campaign.name,
                                _is_campaign_lead: true
                            }));
                            
                            allLeads = allLeads.concat(markedLeads);
                            logDebug('CampaignAutodialerIntegration', `Added ${campaignLeads.length} leads from campaign ${campaign.name}`);
                        } else {
                            logDebug('CampaignAutodialerIntegration', `Cannot make calls for campaign ${campaign.name}: ${availability.reason}`);
                        }
                    } catch (error) {
                        logError('CampaignAutodialerIntegration', `Error processing campaign ${campaign.id}`, error);
                    }
                }
            }

            // If no campaign leads or we need more leads, fall back to regular leads
            if (allLeads.length < 100) {
                logDebug('CampaignAutodialerIntegration', `Fetching regular leads to supplement campaign leads`);
                
                const BATCH_SIZE = 1000;
                const MAX_LEADS_TO_FETCH = 2000;
                
                for (let offset = 0; offset < MAX_LEADS_TO_FETCH; offset += BATCH_SIZE) {
                    const { data: batch, error } = await this.supabase
                        .from('leads')
                        .select('*')
                        .eq('status', 'pending')
                        .eq('organization_id', organization_id)
                        .is('campaign_id', null) // Only non-campaign leads
                        .eq('is_suppressed', false)
                        .limit(BATCH_SIZE)
                        .range(offset, offset + BATCH_SIZE - 1);

                    if (error) {
                        logError('CampaignAutodialerIntegration', `Error fetching regular leads batch for org ${organization_id}`, error);
                        break;
                    }

                    if (batch && batch.length > 0) {
                        // Mark as regular leads
                        const markedBatch = batch.map(lead => ({
                            ...lead,
                            _is_campaign_lead: false
                        }));
                        allLeads = allLeads.concat(markedBatch);
                        
                        if (batch.length < BATCH_SIZE) break;
                    } else {
                        break;
                    }
                }
            }

            // Deduplicate leads
            const normalizeNumber = (num) => {
                if (!num) return '';
                const digits = num.replace(/\D/g, '');
                return digits.length === 11 && digits.startsWith('1') ? digits.slice(1) : digits.slice(-10);
            };

            const existingNumbersInQueue = new Set(
                config.callQueue.map(lead => normalizeNumber(lead.phone_number))
            );

            const dedupedLeads = [];
            for (const lead of allLeads) {
                const normNum = normalizeNumber(lead.phone_number);
                if (!existingNumbersInQueue.has(normNum)) {
                    existingNumbersInQueue.add(normNum);
                    dedupedLeads.push(lead);
                }
            }
            
            // Add to queue with campaign leads prioritized
            const campaignLeads = dedupedLeads.filter(l => l._is_campaign_lead);
            const regularLeads = dedupedLeads.filter(l => !l._is_campaign_lead);
            
            config.callQueue.push(...campaignLeads, ...regularLeads);
            config.metrics.leadsInQueue = config.callQueue.length;

            logInfo('CampaignAutodialerIntegration', `Leads queued for organization ${organization_id}`, {
                campaignLeads: campaignLeads.length,
                regularLeads: regularLeads.length,
                totalQueueSize: config.callQueue.length
            });

        } catch (error) {
            logError('CampaignAutodialerIntegration', `Error in campaign-aware lead fetching for organization ${organization_id}`, error);
        } finally {
            config.queueMutex.unlock();
        }
    }

    /**
     * Campaign-aware master dial loop that handles both campaign and regular leads
     */
    async _campaignAwareMasterDialLoop() {
        for (const [organization_id, config] of this.autodialer.orgConfigs.entries()) {
            if (!config.isActive || !config.isLoaded || config.callQueue.length === 0) {
                continue;
            }

            await config.queueMutex.lock();
            try {
                // Get active calls for this organization
                const activeCallsForOrg = await this.autodialer.callTracker?.getActiveCalls?.(organization_id) || [];
                config.metrics.activeCalls = activeCallsForOrg.length;

                // Check global concurrency limits first
                if (activeCallsForOrg.length >= config.maxConcurrentCalls) {
                    continue;
                }

                // Check rate limiting
                const now = Date.now();
                const timeSinceLastDial = now - config.lastDialTime;
                const minInterval = 1000 / config.dialingRate;

                if (timeSinceLastDial < minInterval) {
                    continue;
                }

                if (config.callQueue.length === 0) {
                    continue;
                }
                
                const lead = config.callQueue.shift();
                config.metrics.leadsInQueue = config.callQueue.length;

                if (!lead) {
                    continue;
                }

                // Handle campaign leads differently
                if (lead._is_campaign_lead && lead._campaign_id) {
                    await this._processCampaignLead(organization_id, lead, config);
                } else {
                    // Process regular lead using original autodialer logic
                    await this._processRegularLead(organization_id, lead, config);
                }

                config.lastDialTime = now;

            } catch (error) {
                logError('CampaignAutodialerIntegration', `Error in campaign-aware master dial loop for org ${organization_id}`, error);
            } finally {
                config.queueMutex.unlock();
            }
        }
    }

    /**
     * Process a campaign lead
     */
    async _processCampaignLead(organization_id, lead, config) {
        try {
            logDebug('CampaignAutodialerIntegration', `Processing campaign lead ${lead.id} for campaign ${lead._campaign_id}`);

            // Check if we can still make calls for this campaign
            const availability = await this.campaignEngine.canMakeCallForCampaign(organization_id, lead._campaign_id);
            
            if (!availability.canMakeCall) {
                logDebug('CampaignAutodialerIntegration', `Cannot make call for campaign ${lead._campaign_id}: ${availability.reason}`);
                // Put lead back at end of queue
                config.callQueue.push(lead);
                return;
            }

            // Reserve call slot
            const reservation = await this.campaignEngine.reserveCallSlotForCampaign(organization_id, lead._campaign_id);
            
            if (!reservation.success) {
                logDebug('CampaignAutodialerIntegration', `Failed to reserve call slot: ${reservation.reason}`);
                // Put lead back at end of queue
                config.callQueue.push(lead);
                return;
            }

            // Record the call attempt
            const callData = {
                phone_number: lead.phone_number,
                status: 'initiated'
            };

            const attemptResult = await this.campaignEngine.recordCallAttempt(
                organization_id, 
                lead._campaign_id, 
                lead.id, 
                callData
            );

            // Make the actual call using existing autodialer logic
            await this._makeCall(organization_id, lead, config, {
                campaign_id: lead._campaign_id,
                campaign_attempt_number: attemptResult.attemptNumber,
                call_id: attemptResult.call.id
            });

        } catch (error) {
            logError('CampaignAutodialerIntegration', `Error processing campaign lead ${lead.id}`, error);
            // Release call slot on error
            try {
                await this.campaignEngine.releaseCallSlot(organization_id);
            } catch (releaseError) {
                logError('CampaignAutodialerIntegration', `Error releasing call slot after failure`, releaseError);
            }
        }
    }

    /**
     * Process a regular (non-campaign) lead
     */
    async _processRegularLead(organization_id, lead, config) {
        try {
            logDebug('CampaignAutodialerIntegration', `Processing regular lead ${lead.id}`);
            
            // Use existing autodialer logic for regular leads
            await this._makeCall(organization_id, lead, config);
            
        } catch (error) {
            logError('CampaignAutodialerIntegration', `Error processing regular lead ${lead.id}`, error);
        }
    }

    /**
     * Make a call (shared logic for both campaign and regular leads)
     */
    async _makeCall(organization_id, lead, config, campaignData = null) {
        // This would integrate with the existing autodialer call-making logic
        // For now, we'll emit an event that the existing autodialer can handle
        
        const callEvent = {
            organization_id,
            lead,
            campaign_data: campaignData,
            timestamp: new Date().toISOString()
        };

        // Emit event for existing autodialer to handle
        if (this.autodialer.emit) {
            this.autodialer.emit('makeCall', callEvent);
        }

        logInfo('CampaignAutodialerIntegration', `Call initiated for lead ${lead.id}`, {
            organization_id,
            phone_number: lead.phone_number,
            is_campaign: !!campaignData,
            campaign_id: campaignData?.campaign_id
        });
    }
}

export default CampaignAutodialerIntegration;