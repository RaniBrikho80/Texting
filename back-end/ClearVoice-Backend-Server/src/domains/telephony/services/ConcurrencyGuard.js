import { createClient } from '@supabase/supabase-js';
import { logInfo, logError, logDebug } from '../../../shared/logger.js';

/**
 * Concurrency Guard Service - Manages concurrent call limits
 * Handles global and per-organization call throttling
 */
class ConcurrencyGuard {
    constructor(supabase = null) {
        // Initialize Supabase client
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
        
        // Cache for counter data
        this.counterCache = new Map();
        this.cacheExpiry = new Map();
        this.CACHE_TTL = 5000; // 5 seconds cache TTL
    }

    /**
     * Check if a call can be made (without incrementing)
     * @param {string} organizationId - Organization ID
     * @param {string} campaignId - Campaign ID (optional)
     * @returns {Promise<Object>} { canMakeCall: boolean, reason?: string, limits: Object }
     */
    async canMakeCall(organizationId, campaignId = null) {
        try {
            // Get REAL-TIME active calls from calls table instead of stale counters
            const { data: globalActiveCalls, error: globalError } = await this.supabase
                .from('calls')
                .select('id')
                .in('status', ['ringing', 'in-progress']);
                
            if (globalError) {
                throw new Error(`Failed to get global active calls: ${globalError.message}`);
            }

            const { data: orgActiveCalls, error: orgError } = await this.supabase
                .from('calls')
                .select('id')
                .eq('organization_id', organizationId)
                .in('status', ['ringing', 'in-progress']);
                
            if (orgError) {
                throw new Error(`Failed to get organization active calls: ${orgError.message}`);
            }

            // Get limits - use autodialer settings from organizations table instead of global_call_counters
            const globalCounter = await this._getCounter(null, 'global');
            
            // Get organization's autodialer concurrent call limit
            const { data: orgData, error: orgSettingsError } = await this.supabase
                .from('organizations')
                .select('autodialer_max_concurrent_calls')
                .eq('id', organizationId)
                .single();
                
            if (orgSettingsError) {
                throw new Error(`Failed to get organization autodialer settings: ${orgSettingsError.message}`);
            }
            
            // Use autodialer limit with fallback to default of 50
            const orgLimit = orgData?.autodialer_max_concurrent_calls || 50;
            
            // Get campaign-specific limit if applicable
            let campaignLimit = null;
            if (campaignId) {
                const { data: campaign } = await this.supabase
                    .from('campaigns')
                    .select('max_concurrent_calls')
                    .eq('id', campaignId)
                    .eq('organization_id', organizationId)
                    .single();
                
                if (campaign && campaign.max_concurrent_calls) {
                    campaignLimit = campaign.max_concurrent_calls;
                }
            }

            // Use real-time counts instead of stale counter data
            const currentGlobalCalls = globalActiveCalls?.length || 0;
            const currentOrgCalls = orgActiveCalls?.length || 0;

            // Determine effective limit (campaign override > org autodialer limit)
            const effectiveOrgLimit = campaignLimit || orgLimit;

            // Check global limit using real-time data
            if (currentGlobalCalls >= globalCounter.max_calls) {
                return {
                    canMakeCall: false,
                    reason: 'Global concurrent call limit reached',
                    limits: {
                        global: { current: currentGlobalCalls, max: globalCounter.max_calls },
                        organization: { current: currentOrgCalls, max: effectiveOrgLimit },
                        campaign: campaignLimit ? { max: campaignLimit } : null
                    }
                };
            }

            // Check organization limit using real-time data
            if (currentOrgCalls >= effectiveOrgLimit) {
                return {
                    canMakeCall: false,
                    reason: campaignLimit ? 'Campaign concurrent call limit reached' : 'Organization concurrent call limit reached',
                    limits: {
                        global: { current: currentGlobalCalls, max: globalCounter.max_calls },
                        organization: { current: currentOrgCalls, max: effectiveOrgLimit },
                        campaign: campaignLimit ? { max: campaignLimit } : null
                    }
                };
            }

            return {
                canMakeCall: true,
                limits: {
                    global: { current: currentGlobalCalls, max: globalCounter.max_calls },
                    organization: { current: currentOrgCalls, max: effectiveOrgLimit },
                    campaign: campaignLimit ? { max: campaignLimit } : null
                }
            };
        } catch (error) {
            logError('ConcurrencyGuard', `Failed to check call availability for organization ${organizationId}`, error);
            throw error;
        }
    }

    /**
     * Reserve a call slot (increment counters)
     * @param {string} organizationId - Organization ID
     * @param {string} campaignId - Campaign ID (optional)
     * @returns {Promise<Object>} { success: boolean, reason?: string, limits: Object }
     */
    async reserveCallSlot(organizationId, campaignId = null) {
        try {
            logDebug('ConcurrencyGuard', `Reserving call slot for organization ${organizationId}, campaign ${campaignId}`);

            // First check if we can make the call
            const availability = await this.canMakeCall(organizationId, campaignId);
            if (!availability.canMakeCall) {
                return {
                    success: false,
                    reason: availability.reason,
                    limits: availability.limits
                };
            }

            // Increment counters atomically
            const globalResult = await this._incrementCounter(null, 'global');
            const orgResult = await this._incrementCounter(organizationId, 'organization');

            if (!globalResult.success || !orgResult.success) {
                // Rollback if either failed
                if (globalResult.success) {
                    await this._decrementCounter(null, 'global');
                }
                if (orgResult.success) {
                    await this._decrementCounter(organizationId, 'organization');
                }

                return {
                    success: false,
                    reason: 'Failed to reserve call slot due to concurrent modification',
                    limits: availability.limits
                };
            }

            // Clear cache to ensure fresh data
            this._clearCounterCache();

            logDebug('ConcurrencyGuard', `Call slot reserved successfully for organization ${organizationId}`);
            
            return {
                success: true,
                limits: {
                    global: { current: globalResult.newCount, max: globalResult.maxCalls },
                    organization: { current: orgResult.newCount, max: orgResult.maxCalls },
                    campaign: availability.limits.campaign
                }
            };
        } catch (error) {
            logError('ConcurrencyGuard', `Failed to reserve call slot for organization ${organizationId}`, error);
            throw error;
        }
    }

    /**
     * Release a call slot (decrement counters)
     * @param {string} organizationId - Organization ID
     * @returns {Promise<Object>} { success: boolean, limits: Object }
     */
    async releaseCallSlot(organizationId) {
        try {
            logDebug('ConcurrencyGuard', `Releasing call slot for organization ${organizationId}`);

            // Decrement counters
            const globalResult = await this._decrementCounter(null, 'global');
            const orgResult = await this._decrementCounter(organizationId, 'organization');

            // Clear cache to ensure fresh data
            this._clearCounterCache();

            logDebug('ConcurrencyGuard', `Call slot released successfully for organization ${organizationId}`);
            
            return {
                success: true,
                limits: {
                    global: { current: globalResult.newCount, max: globalResult.maxCalls },
                    organization: { current: orgResult.newCount, max: orgResult.maxCalls }
                }
            };
        } catch (error) {
            logError('ConcurrencyGuard', `Failed to release call slot for organization ${organizationId}`, error);
            throw error;
        }
    }

    /**
     * Get current call limits and usage
     * @param {string} organizationId - Organization ID
     * @returns {Promise<Object>} Current limits and usage
     */
    async getCurrentLimits(organizationId) {
        try {
            // Get REAL-TIME active calls from calls table
            const { data: globalActiveCalls, error: globalError } = await this.supabase
                .from('calls')
                .select('id')
                .in('status', ['ringing', 'in-progress']);
                
            if (globalError) {
                throw new Error(`Failed to get global active calls: ${globalError.message}`);
            }

            const { data: orgActiveCalls, error: orgError } = await this.supabase
                .from('calls')
                .select('id')
                .eq('organization_id', organizationId)
                .in('status', ['ringing', 'in-progress']);
                
            if (orgError) {
                throw new Error(`Failed to get organization active calls: ${orgError.message}`);
            }

            // Get limits - global from counters table, org from organizations table
            const globalCounter = await this._getCounter(null, 'global');
            
            // Get organization's autodialer concurrent call limit
            const { data: orgData, error: orgSettingsError } = await this.supabase
                .from('organizations')
                .select('autodialer_max_concurrent_calls')
                .eq('id', organizationId)
                .single();
                
            if (orgSettingsError) {
                throw new Error(`Failed to get organization autodialer settings: ${orgSettingsError.message}`);
            }
            
            // Create orgCounter object with same structure as global counter
            const orgCounter = {
                max_calls: orgData?.autodialer_max_concurrent_calls || 50
            };

            // Use real-time counts
            const currentGlobalCalls = globalActiveCalls?.length || 0;
            const currentOrgCalls = orgActiveCalls?.length || 0;

            return {
                global: {
                    current: currentGlobalCalls,
                    max: globalCounter.max_calls,
                    available: globalCounter.max_calls - currentGlobalCalls
                },
                organization: {
                    current: currentOrgCalls,
                    max: orgCounter.max_calls,
                    available: orgCounter.max_calls - currentOrgCalls
                }
            };
        } catch (error) {
            logError('ConcurrencyGuard', `Failed to get current limits for organization ${organizationId}`, error);
            throw error;
        }
    }

    /**
     * Update organization call limit
     * @param {string} organizationId - Organization ID
     * @param {number} newLimit - New call limit
     * @returns {Promise<boolean>} Success status
     */
    async updateOrganizationLimit(organizationId, newLimit) {
        try {
            logInfo('ConcurrencyGuard', `Updating call limit for organization ${organizationId} to ${newLimit}`);

            const { error } = await this.supabase
                .from('organizations')
                .update({ autodialer_max_concurrent_calls: newLimit })
                .eq('id', organizationId);

            if (error) {
                throw new Error(`Failed to update organization limit: ${error.message}`);
            }

            // Clear cache
            this._clearCounterCache(organizationId);

            logInfo('ConcurrencyGuard', `Organization call limit updated successfully: ${organizationId}`);
            return true;
        } catch (error) {
            logError('ConcurrencyGuard', `Failed to update organization limit for ${organizationId}`, error);
            throw error;
        }
    }

    // Private helper methods

    /**
     * Get counter data with caching
     * @private
     */
    async _getCounter(organizationId, counterType) {
        const cacheKey = `${organizationId || 'global'}-${counterType}`;
        
        // Check cache
        if (this.counterCache.has(cacheKey)) {
            const expiry = this.cacheExpiry.get(cacheKey);
            if (expiry && Date.now() < expiry) {
                return this.counterCache.get(cacheKey);
            }
        }

        // Fetch from database
        let query = this.supabase
            .from('global_call_counters')
            .select('*')
            .eq('counter_type', counterType);

        if (organizationId) {
            query = query.eq('organization_id', organizationId);
        } else {
            query = query.is('organization_id', null);
        }

        const { data, error } = await query.single();

        if (error) {
            throw new Error(`Failed to get counter: ${error.message}`);
        }

        if (!data) {
            throw new Error(`Counter not found for ${organizationId || 'global'} ${counterType}`);
        }

        // Cache the result
        this.counterCache.set(cacheKey, data);
        this.cacheExpiry.set(cacheKey, Date.now() + this.CACHE_TTL);

        return data;
    }

    /**
     * Increment counter atomically
     * @private
     */
    async _incrementCounter(organizationId, counterType) {
        try {
            // Use RPC function for atomic increment
            const { data, error } = await this.supabase.rpc('increment_call_counter', {
                org_id: organizationId,
                counter_type_param: counterType
            });

            if (error) {
                logError('ConcurrencyGuard', `Failed to increment counter: ${error.message}`);
                return { success: false, error: error.message };
            }

            if (!data || data.length === 0) {
                return { success: false, error: 'No data returned from increment operation' };
            }

            const result = Array.isArray(data) ? data[0] : data;
            
            return {
                success: true,
                newCount: result.current_calls,
                maxCalls: result.max_calls
            };
        } catch (error) {
            logError('ConcurrencyGuard', `Exception in _incrementCounter: ${error.message}`);
            return { success: false, error: error.message };
        }
    }

    /**
     * Decrement counter atomically
     * @private
     */
    async _decrementCounter(organizationId, counterType) {
        try {
            // Use RPC function for atomic decrement
            const { data, error } = await this.supabase.rpc('decrement_call_counter', {
                org_id: organizationId,
                counter_type_param: counterType
            });

            if (error) {
                logError('ConcurrencyGuard', `Failed to decrement counter: ${error.message}`);
                return { success: false, error: error.message };
            }

            if (!data || data.length === 0) {
                return { success: false, error: 'No data returned from decrement operation' };
            }

            const result = Array.isArray(data) ? data[0] : data;
            
            return {
                success: true,
                newCount: result.current_calls,
                maxCalls: result.max_calls
            };
        } catch (error) {
            logError('ConcurrencyGuard', `Exception in _decrementCounter: ${error.message}`);
            return { success: false, error: error.message };
        }
    }

    /**
     * Clear counter cache
     * @private
     */
    _clearCounterCache(organizationId = null) {
        if (organizationId) {
            const cacheKey = `${organizationId}-organization`;
            this.counterCache.delete(cacheKey);
            this.cacheExpiry.delete(cacheKey);
        } else {
            this.counterCache.clear();
            this.cacheExpiry.clear();
        }
    }
}

export default ConcurrencyGuard;