import { createClient } from '@supabase/supabase-js';
import { logInfo, logError, logDebug } from '../../../shared/logger.js';
import unifiedConcurrencyManager from '../../telephony/services/UnifiedConcurrencyManager.js';

/**
 * Campaign Engine Service - Handles campaign execution logic
 * Manages lead selection, attempt scheduling, and campaign progression
 */
class CampaignEngine {
    constructor(supabase = null) {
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
        
        // Use unified concurrency manager
        this.concurrencyManager = unifiedConcurrencyManager;
        
        // Cache for campaign data
        this.campaignCache = new Map();
        
        // Cache for campaign stats to improve performance for frequent polling
        this.statsCache = new Map();
        this.statsCacheExpiry = 5000; // 5 seconds cache for stats data
    }

    /**
     * Invalidate stats cache for a campaign
     * Call this when campaign data changes (new calls, lead updates, etc.)
     */
    invalidateStatsCache(organizationId, campaignId) {
        const cacheKey = `stats-${organizationId}-${campaignId}`;
        this.statsCache.delete(cacheKey);
        logDebug('CampaignEngine', `Invalidated stats cache for campaign ${campaignId}`);
    }

    /**
     * Get next leads to call for a campaign
     * @param {string} organizationId - Organization ID
     * @param {string} campaignId - Campaign ID
     * @param {number} limit - Maximum number of leads to return
     * @returns {Promise<Array>} Array of leads ready to call
     */
    async getNextLeadsToCall(organizationId, campaignId, limit = 10) {
        try {
            logDebug('CampaignEngine', `Getting next leads for campaign ${campaignId}, limit: ${limit}`);

            // Get campaign configuration
            const campaign = await this._getCampaign(organizationId, campaignId);
            logDebug('CampaignEngine', `Campaign ${campaignId} status: ${campaign.status}, max_attempts: ${campaign.max_attempts}`);
            
            if (campaign.status !== 'active') {
                logDebug('CampaignEngine', `Campaign ${campaignId} is not active (status: ${campaign.status}), returning empty array`);
                return [];
            }

            // Check if we're within dialing window
            const isInWindow = this._isWithinDialingWindow(campaign);
            if (!isInWindow) {
                const now = new Date();
                const timezone = campaign.dialing_window_timezone || 'America/New_York';
                const nowInTz = new Date(now.toLocaleString("en-US", { timeZone: timezone }));
                const currentTime = nowInTz.toTimeString().slice(0, 5); // HH:MM format
                logInfo('CampaignEngine', `Campaign ${campaignId} is outside dialing window. Current time: ${currentTime}, Window: ${campaign.dialing_window_start} - ${campaign.dialing_window_end}`);
                return [];
            }

            // Get leads that are ready for next attempt
            const minNextAttemptTime = this._getMinimumNextAttemptTime(campaign);
            logDebug('CampaignEngine', `Campaign ${campaignId} settings: max_attempts=${campaign.max_attempts}, spacing=${campaign.attempt_spacing_minutes}min, minNextAttemptTime=${minNextAttemptTime}`);
            
            // Build the query with detailed logging
            logInfo('CampaignEngine', `Building lead query for campaign ${campaignId}:`, {
                organization_id: organizationId,
                campaign_id: campaignId,
                is_suppressed: false,
                status_not: 'contacted',
                campaign_attempts_lt: campaign.max_attempts,
                last_attempt_filter: `last_campaign_attempt_at.is.null,last_campaign_attempt_at.lt.${minNextAttemptTime}`
            });
            
            const { data: leads, error } = await this.supabase
                .from('leads')
                .select('*')
                .eq('organization_id', organizationId)
                .eq('campaign_id', campaignId)
                .eq('is_suppressed', false)
                .neq('status', 'contacted') // Exclude successfully contacted leads from retry
                .lt('campaign_attempts', campaign.max_attempts)
                .or(`last_campaign_attempt_at.is.null,last_campaign_attempt_at.lt.${minNextAttemptTime}`)
                .order('last_campaign_attempt_at', { ascending: true, nullsFirst: true })
                .limit(limit);

            if (error) {
                logError('CampaignEngine', `SQL Query Error for campaign ${campaignId}:`, error);
                throw new Error(`Failed to get leads: ${error.message}`);
            }

            logInfo('CampaignEngine', `Query result for campaign ${campaignId}: Found ${leads?.length || 0} leads`);
            if (leads && leads.length > 0) {
                logDebug('CampaignEngine', `First lead in results:`, {
                    id: leads[0].id,
                    phone: leads[0].phone_number,
                    status: leads[0].status,
                    attempts: leads[0].campaign_attempts,
                    last_attempt: leads[0].last_campaign_attempt_at
                });
            }
            
            // Debug: Also check all leads for this campaign to see why they might be filtered
            const { data: allLeads, error: allError } = await this.supabase
                .from('leads')
                .select('id, status, campaign_attempts, last_campaign_attempt_at, is_suppressed')
                .eq('organization_id', organizationId)
                .eq('campaign_id', campaignId);
                
            if (!allError && allLeads?.length > 0) {
                logInfo('CampaignEngine', `All leads for campaign ${campaignId}:`, allLeads.map(lead => ({
                    id: lead.id,
                    status: lead.status,
                    attempts: lead.campaign_attempts,
                    lastAttempt: lead.last_campaign_attempt_at,
                    suppressed: lead.is_suppressed,
                    eligible: lead.campaign_attempts < campaign.max_attempts &&
                             !lead.is_suppressed &&
                             lead.status !== 'contacted' &&
                             (!lead.last_campaign_attempt_at || lead.last_campaign_attempt_at < minNextAttemptTime),
                    reasons: {
                        attempts_ok: lead.campaign_attempts < campaign.max_attempts,
                        not_suppressed: !lead.is_suppressed,
                        status_ok: lead.status !== 'contacted',
                        timing_ok: !lead.last_campaign_attempt_at || lead.last_campaign_attempt_at < minNextAttemptTime
                    }
                })));
            }
            
            return leads || [];
        } catch (error) {
            logError('CampaignEngine', `Failed to get next leads for campaign ${campaignId}`, error);
            throw error;
        }
    }

    /**
     * Check if a call can be made for a campaign
     * @param {string} organizationId - Organization ID
     * @param {string} campaignId - Campaign ID
     * @returns {Promise<Object>} { canMakeCall: boolean, reason?: string }
     */
    async canMakeCallForCampaign(organizationId, campaignId) {
        try {
            // Check concurrency limits
            const availability = await this.concurrencyManager.canMakeCall({
                organizationId,
                campaignId,
                isUltravox: true
            });
            
            if (!availability.canMakeCall) {
                return {
                    canMakeCall: false,
                    reason: availability.reason,
                    limits: availability.limits
                };
            }

            // Check campaign status and dialing window
            const campaign = await this._getCampaign(organizationId, campaignId);
            
            if (campaign.status !== 'active') {
                return {
                    canMakeCall: false,
                    reason: `Campaign is ${campaign.status}`,
                    limits: availability.limits
                };
            }

            if (!this._isWithinDialingWindow(campaign)) {
                return {
                    canMakeCall: false,
                    reason: 'Outside dialing window',
                    limits: availability.limits
                };
            }

            return {
                canMakeCall: true,
                limits: availability.limits
            };
        } catch (error) {
            logError('CampaignEngine', `Failed to check call availability for campaign ${campaignId}`, error);
            throw error;
        }
    }

    /**
     * Reserve a call slot for a campaign
     * @param {string} organizationId - Organization ID
     * @param {string} campaignId - Campaign ID
     * @returns {Promise<Object>} Reservation result
     */
    async reserveCallSlotForCampaign(organizationId, campaignId) {
        try {
            return await this.concurrencyManager.reserveCallSlot({
                organizationId,
                campaignId,
                isUltravox: true
            });
        } catch (error) {
            logError('CampaignEngine', `Failed to reserve call slot for campaign ${campaignId}`, error);
            throw error;
        }
    }

    /**
     * Release a call slot for an organization
     * @param {string} organizationId - Organization ID
     * @returns {Promise<Object>} Release result
     */
    async releaseCallSlot(organizationId) {
        try {
            return await this.concurrencyManager.releaseCallSlot(organizationId);
        } catch (error) {
            logError('CampaignEngine', `Failed to release call slot for organization ${organizationId}`, error);
            throw error;
        }
    }

    /**
     * Record call attempt for a lead
     * @param {string} organizationId - Organization ID
     * @param {string} campaignId - Campaign ID
     * @param {string} leadId - Lead ID
     * @param {Object} callData - Call data
     * @returns {Promise<Object>} Updated lead data
     */
    async recordCallAttempt(organizationId, campaignId, leadId, callData) {
        try {
            logDebug('CampaignEngine', `Recording call attempt for lead ${leadId} in campaign ${campaignId}`);

            // Get current lead data
            const { data: lead, error: leadError } = await this.supabase
                .from('leads')
                .select('campaign_attempts')
                .eq('id', leadId)
                .eq('organization_id', organizationId)
                .single();

            if (leadError || !lead) {
                logDebug('CampaignEngine', `Lead ${leadId} not found, skipping call attempt recording. This can happen if leads were deleted after campaign started.`);
                return null; // Gracefully handle missing leads
            }

            const newAttemptCount = lead.campaign_attempts + 1;

            // Update lead with new attempt data
            const { data: updatedLead, error: updateError } = await this.supabase
                .from('leads')
                .update({
                    campaign_attempts: newAttemptCount,
                    last_campaign_attempt_at: new Date().toISOString()
                })
                .eq('id', leadId)
                .eq('organization_id', organizationId)
                .select()
                .single();

            if (updateError) {
                throw new Error(`Failed to update lead: ${updateError.message}`);
            }

            // Handle call record creation/update
            let call = null;
            
            if (callData.call_sid) {
                // Check if call record already exists (created by autodialer)
                const { data: existingCall, error: existingError } = await this.supabase
                    .from('calls')
                    .select('*')
                    .eq('call_sid', callData.call_sid)
                    .eq('organization_id', organizationId)
                    .single();

                if (existingCall) {
                    // Update existing call record with campaign information
                    const { data: updatedCall, error: updateCallError } = await this.supabase
                        .from('calls')
                        .update({
                            campaign_id: campaignId,
                            lead_id: leadId,
                            campaign_attempt_number: newAttemptCount
                        })
                        .eq('call_sid', callData.call_sid)
                        .eq('organization_id', organizationId)
                        .select()
                        .single();

                    if (updateCallError) {
                        throw new Error(`Failed to update existing call record: ${updateCallError.message}`);
                    }
                    call = updatedCall;
                } else {
                    // Create new call record if it doesn't exist
                    const callRecord = {
                        organization_id: organizationId,
                        campaign_id: campaignId,
                        lead_id: leadId,
                        campaign_attempt_number: newAttemptCount,
                        to_number: callData.phone_number || callData.to_number,
                        call_sid: callData.call_sid,
                        status: callData.status || 'initiated',
                        created_at: new Date().toISOString()
                    };

                    if (callData.ultravox_call_id) {
                        callRecord.ultravox_call_id = callData.ultravox_call_id;
                    }

                    const { data: newCall, error: callError } = await this.supabase
                        .from('calls')
                        .insert(callRecord)
                        .select()
                        .single();

                    if (callError) {
                        throw new Error(`Failed to create call record: ${callError.message}`);
                    }
                    call = newCall;
                }
            } else {
                // No call_sid provided, create basic call record
                const callRecord = {
                    organization_id: organizationId,
                    campaign_id: campaignId,
                    lead_id: leadId,
                    campaign_attempt_number: newAttemptCount,
                    to_number: callData.phone_number || callData.to_number,
                    status: callData.status || 'initiated',
                    created_at: new Date().toISOString()
                };

                if (callData.ultravox_call_id) {
                    callRecord.ultravox_call_id = callData.ultravox_call_id;
                }

                const { data: newCall, error: callError } = await this.supabase
                    .from('calls')
                    .insert(callRecord)
                    .select()
                    .single();

                if (callError) {
                    throw new Error(`Failed to create call record: ${callError.message}`);
                }
                call = newCall;
            }

            logDebug('CampaignEngine', `Call attempt recorded successfully for lead ${leadId}`);
            
            return {
                lead: updatedLead,
                call: call,
                attemptNumber: newAttemptCount
            };
        } catch (error) {
            logError('CampaignEngine', `Failed to record call attempt for lead ${leadId}`, error);
            throw error;
        }
    }

    /**
     * Apply disposition to a lead
     * @param {string} organizationId - Organization ID
     * @param {string} campaignId - Campaign ID
     * @param {string} leadId - Lead ID
     * @param {string} dispositionId - Disposition ID
     * @param {string} callId - Call ID (optional)
     * @returns {Promise<Object>} Updated lead data
     */
    async applyDisposition(organizationId, campaignId, leadId, dispositionId, callId = null) {
        try {
            logInfo('CampaignEngine', `Applying disposition ${dispositionId} to lead ${leadId}`);

            // Get disposition details
            const { data: disposition, error: dispError } = await this.supabase
                .from('campaign_dispositions')
                .select('*')
                .eq('id', dispositionId)
                .eq('organization_id', organizationId)
                .single();

            if (dispError || !disposition) {
                throw new Error(`Disposition not found: ${dispError?.message || 'Unknown error'}`);
            }

            // Update lead with disposition
            const leadUpdates = {
                campaign_disposition_id: dispositionId
            };

            // If disposition suppresses future campaigns, mark lead as suppressed
            if (disposition.suppress_from_future_campaigns) {
                leadUpdates.is_suppressed = true;
                leadUpdates.suppressed_at = new Date().toISOString();
                leadUpdates.suppressed_reason = `Disposition: ${disposition.name}`;
            }

            const { data: updatedLead, error: updateError } = await this.supabase
                .from('leads')
                .update(leadUpdates)
                .eq('id', leadId)
                .eq('organization_id', organizationId)
                .select()
                .single();

            if (updateError) {
                throw new Error(`Failed to update lead: ${updateError.message}`);
            }

            // Update call record if provided
            if (callId) {
                const { error: callUpdateError } = await this.supabase
                    .from('calls')
                    .update({ campaign_disposition_id: dispositionId })
                    .eq('id', callId)
                    .eq('organization_id', organizationId);

                if (callUpdateError) {
                    logError('CampaignEngine', `Failed to update call disposition: ${callUpdateError.message}`);
                }
            }

            logInfo('CampaignEngine', `Disposition applied successfully to lead ${leadId}`);
            return updatedLead;
        } catch (error) {
            logError('CampaignEngine', `Failed to apply disposition to lead ${leadId}`, error);
            throw error;
        }
    }

    /**
     * Get campaign statistics
     * @param {string} organizationId - Organization ID
     * @param {string} campaignId - Campaign ID
     * @returns {Promise<Object>} Campaign statistics
     */
    async getCampaignStats(organizationId, campaignId) {
        try {
            // Check cache first
            const cacheKey = `stats-${organizationId}-${campaignId}`;
            const cached = this.statsCache.get(cacheKey);
            
            if (cached && (Date.now() - cached.timestamp) < this.statsCacheExpiry) {
                // Using cached stats - no need to log this frequently
                return cached.data;
            }

            // Get total lead count using count query
            const { data: totalLeadsData, error: totalLeadsError, count: totalLeadsCount } = await this.supabase
                .from('leads')
                .select('*', { count: 'exact' })
                .eq('organization_id', organizationId)
                .eq('campaign_id', campaignId)
                .limit(1); // We only need the count, not the data

            if (totalLeadsError) {
                throw new Error(`Failed to get total lead count: ${totalLeadsError.message}`);
            }

            const totalLeads = totalLeadsCount || 0;

            // Get lead statistics for filtering (we need the actual data for filtering)
            // Use pagination to get all leads if there are more than 1000
            let allLeadStats = [];
            const BATCH_SIZE = 1000;
            let offset = 0;
            let hasMore = true;

            while (hasMore) {
                const { data: leadBatch, error: leadError } = await this.supabase
                    .from('leads')
                    .select('campaign_attempts, is_suppressed, campaign_disposition_id')
                    .eq('organization_id', organizationId)
                    .eq('campaign_id', campaignId)
                    .range(offset, offset + BATCH_SIZE - 1);

                if (leadError) {
                    throw new Error(`Failed to get lead stats batch: ${leadError.message}`);
                }

                if (leadBatch && leadBatch.length > 0) {
                    allLeadStats = allLeadStats.concat(leadBatch);
                    offset += BATCH_SIZE;
                    
                    if (leadBatch.length < BATCH_SIZE) {
                        hasMore = false;
                    }
                } else {
                    hasMore = false;
                }
            }

            // Get call counts using similar approach
            let allCallStats = [];
            offset = 0;
            hasMore = true;

            while (hasMore) {
                const { data: callBatch, error: callError } = await this.supabase
                    .from('calls')
                    .select('status, campaign_disposition_id')
                    .eq('organization_id', organizationId)
                    .eq('campaign_id', campaignId)
                    .range(offset, offset + BATCH_SIZE - 1);

                if (callError) {
                    throw new Error(`Failed to get call stats batch: ${callError.message}`);
                }

                if (callBatch && callBatch.length > 0) {
                    allCallStats = allCallStats.concat(callBatch);
                    offset += BATCH_SIZE;
                    
                    if (callBatch.length < BATCH_SIZE) {
                        hasMore = false;
                    }
                } else {
                    hasMore = false;
                }
            }

            // Calculate statistics
            const leadsContacted = allLeadStats.filter(l => l.campaign_attempts > 0).length;
            const leadsDispositioned = allLeadStats.filter(l => l.campaign_disposition_id).length;
            const leadsSuppressed = allLeadStats.filter(l => l.is_suppressed).length;
            
            const totalCalls = allCallStats.length;
            const callsCompleted = allCallStats.filter(c => c.status === 'completed').length;
            const callsAnswered = allCallStats.filter(c => c.status === 'answered').length;

            const result = {
                leads: {
                    total: totalLeads,
                    contacted: leadsContacted,
                    dispositioned: leadsDispositioned,
                    suppressed: leadsSuppressed,
                    remaining: totalLeads - leadsContacted - leadsSuppressed
                },
                calls: {
                    total: totalCalls,
                    completed: callsCompleted,
                    answered: callsAnswered
                }
            };

            // Cache the result for performance
            this.statsCache.set(cacheKey, {
                data: result,
                timestamp: Date.now()
            });

            return result;
        } catch (error) {
            logError('CampaignEngine', `Failed to get campaign stats for ${campaignId}`, error);
            throw error;
        }
    }

    // Private helper methods

    /**
     * Get campaign data with caching
     * @private
     */
    async _getCampaign(organizationId, campaignId) {
        const cacheKey = `${organizationId}-${campaignId}`;
        
        if (this.campaignCache.has(cacheKey)) {
            const cachedCampaign = this.campaignCache.get(cacheKey);
            logDebug('CampaignEngine', `Using cached campaign ${campaignId} with status: ${cachedCampaign.status}`);
            return cachedCampaign;
        }

        logDebug('CampaignEngine', `Fetching campaign ${campaignId} from database`);
        const { data: campaign, error } = await this.supabase
            .from('campaigns')
            .select('*')
            .eq('id', campaignId)
            .eq('organization_id', organizationId)
            .single();

        if (error || !campaign) {
            throw new Error(`Campaign not found: ${error?.message || 'Unknown error'}`);
        }

        logDebug('CampaignEngine', `Fetched campaign ${campaignId} from database with status: ${campaign.status}`);
        this.campaignCache.set(cacheKey, campaign);
        return campaign;
    }

    /**
     * Check if current time is within dialing window
     * @private
     */
    _isWithinDialingWindow(campaign) {
        try {
            const now = new Date();
            const timezone = campaign.dialing_window_timezone || 'America/New_York';
            
            // Convert current time to campaign timezone
            const nowInTz = new Date(now.toLocaleString("en-US", { timeZone: timezone }));
            const currentTime = nowInTz.toTimeString().slice(0, 8); // HH:MM:SS format
            
            const startTime = campaign.dialing_window_start || '09:00:00';
            const endTime = campaign.dialing_window_end || '17:00:00';
            
            return currentTime >= startTime && currentTime <= endTime;
        } catch (error) {
            logError('CampaignEngine', 'Failed to check dialing window', error);
            // Default to allowing calls if timezone check fails
            return true;
        }
    }

    /**
     * Clear campaign cache for a specific campaign
     * @param {string} organizationId - Organization ID
     * @param {string} campaignId - Campaign ID
     */
    clearCampaignCache(organizationId, campaignId) {
        const cacheKey = `${organizationId}-${campaignId}`;
        if (this.campaignCache.has(cacheKey)) {
            this.campaignCache.delete(cacheKey);
            logDebug('CampaignEngine', `Cleared cache for campaign ${campaignId}`);
        }
    }

    /**
     * Clear all campaign cache
     */
    clearAllCache() {
        this.campaignCache.clear();
        logDebug('CampaignEngine', 'Cleared all campaign cache');
    }

    /**
     * Get minimum time for next attempt
     * @private
     */
    _getMinimumNextAttemptTime(campaign) {
        const spacingMinutes = campaign.attempt_spacing_minutes || 60;
        const minTime = new Date(Date.now() - (spacingMinutes * 60 * 1000));
        return minTime.toISOString();
    }
}

export default CampaignEngine;