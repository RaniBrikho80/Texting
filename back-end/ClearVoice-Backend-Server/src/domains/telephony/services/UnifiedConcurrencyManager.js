import { createClient } from '@supabase/supabase-js';
import { logInfo, logError, logDebug, logWarn } from '../../../shared/logger.js';

/**
 * Unified Concurrency Manager - Manages all call concurrency and rate limiting
 * Features:
 * - Global Twilio rate limiting (3 calls/second)
 * - Ultravox concurrent call limiting with 429 handling
 * - Per-campaign and per-organization concurrent call limits
 * - Adaptive rate limiting based on API responses
 * - Real-time monitoring and statistics
 */
class UnifiedConcurrencyManager {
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
        
        // Global Twilio Rate Limit
        // CRITICAL: Twilio sub-accounts default to 1 CPS (Calls Per Second).
        // The master account's CPS limit does NOT inherit to sub-accounts.
        // Each organization must request a CPS increase from Twilio for their sub-account.
        // Setting this higher than actual sub-account CPS causes "initiated" call backlog.
        this.TWILIO_CALLS_PER_SECOND = 1;
        this.twilioCallQueue = [];
        this.twilioRateLimiter = null;
        this.lastTwilioCallTime = 0;
        
        // Ultravox Limits - global across all organizations
        this.ultravoxLimits = {
            max: parseInt(process.env.ULTRAVOX_MAX_CONCURRENT_CALLS || '500'), // Support multiple orgs at 100 each
            current: 0,
            is429Active: false,
            backoffUntil: 0,
            backoffMultiplier: 1,
            slowdownFactor: 1, // Multiplier to slow down call rate
            consecutiveSuccesses: 0,
            consecutive429s: 0
        };
        
        // Global limits
        this.GLOBAL_MAX_CALLS = parseInt(process.env.GLOBAL_MAX_CONCURRENT_CALLS || '1000'); // Support all orgs
        
        // Statistics tracking
        this.stats = {
            totalQueued: 0,
            totalProcessed: 0,
            totalFailed: 0,
            total429s: 0,
            campaignStats: new Map(),
            organizationStats: new Map()
        };
        
        // Cache configuration
        this.cache = {
            activeCalls: null,
            lastUpdate: 0,
            TTL: 2000 // 2 seconds
        };
        
        // Start the rate limiter
        this._startTwilioRateLimiter();
        
        // Periodic stats logging
        this.statsInterval = setInterval(() => this._logStats(), 60000); // Every minute
    }

    /**
     * Check if a call can be made considering all limits
     * This is called by the campaign system before attempting a call
     * @param {Object} options - { organizationId, campaignId, isUltravox }
     * @returns {Promise<Object>} Detailed availability status
     */
    async canMakeCall(options = {}) {
        const { organizationId, campaignId, isUltravox = true } = options;
        
        try {
            // Get current call counts
            const counts = await this._getActiveCounts();
            
            // Check global limit
            if (counts.global >= this.GLOBAL_MAX_CALLS) {
                return {
                    canMakeCall: false,
                    reason: 'Global concurrent call limit reached',
                    details: { 
                        global: { current: counts.global, max: this.GLOBAL_MAX_CALLS }
                    }
                };
            }
            
            // Check organization limit
            if (organizationId) {
                const orgLimit = await this._getOrganizationLimit(organizationId);
                const orgCurrent = counts.byOrganization[organizationId] || 0;
                
                if (orgCurrent >= orgLimit) {
                    return {
                        canMakeCall: false,
                        reason: 'Organization concurrent call limit reached',
                        details: { 
                            organization: { current: orgCurrent, max: orgLimit }
                        }
                    };
                }
            }
            
            // Check campaign limit if specified
            if (campaignId) {
                const campaignLimit = await this._getCampaignLimit(campaignId);
                const campaignCurrent = counts.byCampaign[campaignId] || 0;
                
                if (campaignLimit && campaignCurrent >= campaignLimit) {
                    return {
                        canMakeCall: false,
                        reason: 'Campaign concurrent call limit reached',
                        details: { 
                            campaign: { current: campaignCurrent, max: campaignLimit }
                        }
                    };
                }
            }
            
            // Check Ultravox specific limits and 429 status
            if (isUltravox) {
                const ultravoxCheck = await this._checkUltravoxAvailability(counts.ultravox);
                if (!ultravoxCheck.canMakeCall) {
                    return ultravoxCheck;
                }
            }
            
            // Check if queue is getting too long (indicates we're backing up)
            if (this.twilioCallQueue.length > 50) {
                return {
                    canMakeCall: false,
                    reason: 'Call queue is backing up - too many pending calls',
                    details: { 
                        queueLength: this.twilioCallQueue.length,
                        maxRecommended: 50
                    }
                };
            }
            
            // INTELLIGENT THROTTLING: Prevent "initiated" call backlog
            // If too many calls are stuck in "initiated" state, slow down call creation
            // to let Twilio process the queue before adding more
            const INITIATED_SOFT_LIMIT = 30; // Start warning
            const INITIATED_HARD_LIMIT = 50; // Stop creating calls
            
            if (counts.initiated >= INITIATED_HARD_LIMIT) {
                return {
                    canMakeCall: false,
                    reason: `Too many calls in "initiated" state (${counts.initiated}/${INITIATED_HARD_LIMIT}) - letting queue drain`,
                    details: { 
                        initiated: counts.initiated,
                        hardLimit: INITIATED_HARD_LIMIT,
                        byStatus: counts.byStatus,
                        recommendation: 'Twilio is processing calls slower than we are creating them. Pausing to prevent backlog.'
                    }
                };
            }
            
            // Log warning if approaching limit
            if (counts.initiated >= INITIATED_SOFT_LIMIT) {
                logWarn('UnifiedConcurrencyManager', 
                    `Approaching "initiated" call limit: ${counts.initiated}/${INITIATED_HARD_LIMIT}. ` +
                    `Consider slowing down if this persists.`, {
                        byStatus: counts.byStatus,
                        organizationId
                    });
            }
            
            return {
                canMakeCall: true,
                details: {
                    global: { 
                        current: counts.global, 
                        max: this.GLOBAL_MAX_CALLS
                    },
                    organization: organizationId ? { 
                        current: counts.byOrganization[organizationId] || 0,
                        max: await this._getOrganizationLimit(organizationId)
                    } : null,
                    campaign: campaignId ? {
                        current: counts.byCampaign[campaignId] || 0,
                        max: await this._getCampaignLimit(campaignId)
                    } : null,
                    ultravox: isUltravox ? {
                        current: counts.ultravox,
                        max: this.ultravoxLimits.max,
                        is429Active: this.ultravoxLimits.is429Active,
                        slowdownFactor: this.ultravoxLimits.slowdownFactor
                    } : null,
                    queue: {
                        length: this.twilioCallQueue.length,
                        processing: this.stats.totalProcessed
                    }
                }
            };
        } catch (error) {
            logError('UnifiedConcurrencyManager', `Error checking call availability: ${error.message}`);
            // Fail open with warning
            return {
                canMakeCall: true,
                warning: 'Failed to check limits - proceeding with caution',
                error: error.message
            };
        }
    }

    /**
     * Queue a call for rate-limited execution
     * This is the main entry point for the campaign system
     * @param {Object} options - { organizationId, campaignId, leadId, callback }
     * @returns {Promise<Object>} Result of queuing
     */
    async queueCall(options = {}) {
        const { organizationId, campaignId, leadId, callback } = options;
        
        return new Promise((resolve, reject) => {
            const callRequest = {
                organizationId,
                campaignId,
                leadId,
                callback,
                timestamp: Date.now(),
                resolve,
                reject,
                retries: 0
            };
            
            this.twilioCallQueue.push(callRequest);
            this.stats.totalQueued++;
            
            // Update campaign stats
            if (campaignId) {
                if (!this.stats.campaignStats.has(campaignId)) {
                    this.stats.campaignStats.set(campaignId, {
                        queued: 0, processed: 0, failed: 0
                    });
                }
                this.stats.campaignStats.get(campaignId).queued++;
            }
            
            logDebug('UnifiedConcurrencyManager', 
                `Call queued: campaign=${campaignId}, queue=${this.twilioCallQueue.length}`);
        });
    }

    /**
     * Handle Ultravox 429 rate limit error
     * @param {string} organizationId - Organization that got 429
     * @param {number} retryAfterMs - Retry after milliseconds from header
     * @param {Object} options - Additional options like campaignId
     */
    async onProviderRateLimit(provider, organizationId, retryAfterMs = 60000, options = {}) {
        if (provider !== 'ultravox') return;
        
        const { campaignId } = options;
        
        logWarn('UnifiedConcurrencyManager', 
            `Ultravox 429 for org ${organizationId}, retry after ${retryAfterMs}ms`);
        
        this.stats.total429s++;
        this.ultravoxLimits.consecutive429s++;
        this.ultravoxLimits.consecutiveSuccesses = 0;
        this.ultravoxLimits.is429Active = true;
        
        // Calculate backoff
        const now = Date.now();
        this.ultravoxLimits.backoffUntil = now + retryAfterMs;
        
        // Adjust slowdown factor based on consecutive 429s
        if (this.ultravoxLimits.consecutive429s >= 3) {
            this.ultravoxLimits.slowdownFactor = 0.2; // Severe slowdown
        } else if (this.ultravoxLimits.consecutive429s >= 2) {
            this.ultravoxLimits.slowdownFactor = 0.5; // Moderate slowdown
        } else {
            this.ultravoxLimits.slowdownFactor = 0.8; // Light slowdown
        }
        
        // Reduce max concurrent calls temporarily
        const previousMax = this.ultravoxLimits.max;
        this.ultravoxLimits.max = Math.max(
            Math.floor(this.ultravoxLimits.max * 0.8), // Reduce by 20%
            10 // Never go below 10
        );
        
        logInfo('UnifiedConcurrencyManager', 
            `429 handling: slowdown=${this.ultravoxLimits.slowdownFactor}, ` +
            `max reduced ${previousMax} -> ${this.ultravoxLimits.max}`);
        
        // Clear cache
        this._clearCache();
        
        // Schedule recovery check
        setTimeout(() => this._checkRecovery(), retryAfterMs);
        
        // Pause any queued calls from this organization for the backoff period
        this._pauseOrganizationCalls(organizationId, retryAfterMs);
    }

    /**
     * Handle successful Ultravox call
     * @param {string} organizationId - Organization that succeeded
     * @param {Object} options - Additional options
     */
    async onUltravoxSuccess(organizationId, options = {}) {
        this.ultravoxLimits.consecutiveSuccesses++;
        
        // If we've had multiple successes, start recovering
        if (this.ultravoxLimits.consecutiveSuccesses >= 5) {
            this.ultravoxLimits.consecutive429s = 0;
            
            // Gradually increase limits
            if (this.ultravoxLimits.slowdownFactor < 1) {
                this.ultravoxLimits.slowdownFactor = Math.min(
                    this.ultravoxLimits.slowdownFactor * 1.2,
                    1
                );
            }
            
            const maxUltravoxCalls = parseInt(process.env.ULTRAVOX_MAX_CONCURRENT_CALLS || '500');
            if (this.ultravoxLimits.max < maxUltravoxCalls) {
                this.ultravoxLimits.max = Math.min(
                    this.ultravoxLimits.max + 5,
                    maxUltravoxCalls
                );
            }
            
            if (this.ultravoxLimits.consecutiveSuccesses >= 10) {
                this.ultravoxLimits.is429Active = false;
                logInfo('UnifiedConcurrencyManager', 'Ultravox rate limit recovered');
            }
        }
    }

    /**
     * Get current statistics
     * @returns {Promise<Object>} Statistics
     */
    async getStatistics() {
        const counts = await this._getActiveCounts();
        
        return {
            global: {
                active: counts.global,
                max: this.GLOBAL_MAX_CALLS,
                utilization: Math.round((counts.global / this.GLOBAL_MAX_CALLS) * 100) + '%'
            },
            ultravox: {
                active: counts.ultravox,
                max: this.ultravoxLimits.max,
                utilization: Math.round((counts.ultravox / this.ultravoxLimits.max) * 100) + '%',
                is429Active: this.ultravoxLimits.is429Active,
                slowdownFactor: this.ultravoxLimits.slowdownFactor
            },
            queue: {
                length: this.twilioCallQueue.length,
                totalQueued: this.stats.totalQueued,
                totalProcessed: this.stats.totalProcessed,
                totalFailed: this.stats.totalFailed,
                total429s: this.stats.total429s
            },
            byOrganization: counts.byOrganization,
            byCampaign: counts.byCampaign,
            campaignStats: Object.fromEntries(this.stats.campaignStats)
        };
    }

    /**
     * Reserve a call slot (for backward compatibility)
     * @param {string} organizationId - Organization ID
     * @param {string} campaignId - Campaign ID
     * @returns {Promise<Object>} Result
     */
    async reserveCallSlot(organizationId, campaignId) {
        // Check if we can make the call
        const availability = await this.canMakeCall({ organizationId, campaignId, isUltravox: true });
        return {
            success: availability.canMakeCall,
            reason: availability.reason,
            limits: availability.details
        };
    }

    /**
     * Release a call slot (for backward compatibility)
     * @param {string} organizationId - Organization ID
     * @returns {Promise<Object>} Result
     */
    async releaseCallSlot(organizationId) {
        // Clear cache to ensure fresh counts
        this._clearCache();
        return { success: true };
    }

    // Private methods

    /**
     * Start the Twilio rate limiter
     * Processes up to 3 calls per second from the queue
     * @private
     */
    _startTwilioRateLimiter() {
        this.twilioRateLimiter = setInterval(() => {
            const now = Date.now();
            
            // Apply slowdown factor if Ultravox is rate limiting
            const effectiveCallsPerSecond = Math.floor(
                this.TWILIO_CALLS_PER_SECOND * this.ultravoxLimits.slowdownFactor
            );
            
            // Process calls up to the effective rate
            let callsProcessed = 0;
            while (callsProcessed < effectiveCallsPerSecond && this.twilioCallQueue.length > 0) {
                const call = this.twilioCallQueue.shift();
                if (!call) break;
                
                // Skip paused calls
                if (call.pausedUntil && now < call.pausedUntil) {
                    this.twilioCallQueue.push(call); // Re-queue at end
                    continue;
                }
                
                // Skip stale calls (older than 5 minutes)
                if (now - call.timestamp > 300000) {
                    call.reject(new Error('Call request expired in queue'));
                    this.stats.totalFailed++;
                    continue;
                }
                
                this._executeCall(call);
                callsProcessed++;
            }
            
            // Log queue status periodically
            if (this.twilioCallQueue.length > 20 && callsProcessed > 0) {
                logDebug('UnifiedConcurrencyManager', 
                    `Processing ${callsProcessed} calls/sec, queue=${this.twilioCallQueue.length}`);
            }
        }, 1000); // Run every second
    }

    /**
     * Execute a queued call
     * @private
     */
    async _executeCall(callRequest) {
        const { organizationId, campaignId, callback, resolve, reject } = callRequest;
        
        try {
            // Update stats
            this.stats.totalProcessed++;
            if (campaignId && this.stats.campaignStats.has(campaignId)) {
                this.stats.campaignStats.get(campaignId).processed++;
            }
            
            // Execute the callback
            const result = await callback();
            
            // Clear cache after successful call
            this._clearCache();
            
            resolve({
                success: true,
                result,
                queueTime: Date.now() - callRequest.timestamp
            });
        } catch (error) {
            this.stats.totalFailed++;
            if (campaignId && this.stats.campaignStats.has(campaignId)) {
                this.stats.campaignStats.get(campaignId).failed++;
            }
            
            reject({
                success: false,
                error: error.message,
                queueTime: Date.now() - callRequest.timestamp
            });
        }
    }

    /**
     * Make a Twilio call with rate limiting
     * @param {string} organizationId
     * @param {string} campaignId
     * @param {Function} callFunction - The actual function that makes the call
     * @returns {Promise<Object>}
     */
    async makeTwilioCall(organizationId, campaignId, callFunction) {
        try {
            // Check if we can make the call
            const canMake = await this.canMakeCall({
                organizationId,
                campaignId,
                isUltravox: false
            });
            
            if (!canMake.canMakeCall) {
                throw new Error(canMake.reason || 'Cannot make call at this time');
            }
            
            // Reserve the slot
            const reservation = await this.reserveCallSlot({
                organizationId,
                campaignId,
                isUltravox: false
            });
            
            if (!reservation.success) {
                throw new Error(reservation.message || 'Failed to reserve call slot');
            }
            
            // Make the actual call
            try {
                const result = await callFunction();
                return { success: true, result };
            } finally {
                // Always release the slot
                await this.releaseCallSlot(organizationId);
            }
        } catch (error) {
            logError('UnifiedConcurrencyManager', `Twilio call failed: ${error.message}`, {
                organizationId,
                campaignId,
                error: error.message
            });
            throw error;
        }
    }
    
    /**
     * Make an Ultravox call with rate limiting and 429 handling
     * @param {string} organizationId
     * @param {string} campaignId
     * @param {Function} callFunction - The actual function that makes the call
     * @returns {Promise<Object>}
     */
    async makeUltravoxCall(organizationId, campaignId, callFunction) {
        try {
            // Check if we can make the call
            const canMake = await this.canMakeCall({
                organizationId,
                campaignId,
                isUltravox: true
            });
            
            if (!canMake.canMakeCall) {
                throw new Error(canMake.reason || 'Cannot make Ultravox call at this time');
            }
            
            // Reserve the slot
            const reservation = await this.reserveCallSlot({
                organizationId,
                campaignId,
                isUltravox: true
            });
            
            if (!reservation.success) {
                throw new Error(reservation.message || 'Failed to reserve Ultravox call slot');
            }
            
            // Make the actual call
            try {
                const result = await callFunction();
                return { success: true, result };
            } catch (error) {
                // Handle 429 errors
                if (error.statusCode === 429) {
                    const retryAfter = error.retryAfter || 60000; // Default 60 seconds
                    await this.handleUltravox429Error(organizationId, retryAfter);
                }
                throw error;
            } finally {
                // Always release the slot
                await this.releaseCallSlot(organizationId);
            }
        } catch (error) {
            logError('UnifiedConcurrencyManager', `Ultravox call failed: ${error.message}`, {
                organizationId,
                campaignId,
                error: error.message
            });
            throw error;
        }
    }
    
    /**
     * Handle successful Ultravox call
     * @param {string} organizationId
     */
    async onUltravoxSuccess(organizationId) {
        // Reset the 429 state and slowdown factor if we're in backoff
        if (this.ultravoxLimits.backoffUntil > 0) {
            logInfo('UnifiedConcurrencyManager', `Ultravox success - clearing 429 state`);
            this.ultravoxLimits.backoffUntil = 0;
            this.ultravoxLimits.slowdownFactor = 1;
            this.stats.lastSuccessTime = Date.now();
        }
    }
    
    /**
     * Handle provider rate limit (generic handler for any provider)
     * @param {string} provider - Provider name (e.g., 'ultravox', 'twilio')
     * @param {string} organizationId
     * @param {number} retryAfter - Retry after time in milliseconds
     * @param {Object} [options] - Additional options
     */
    async onProviderRateLimit(provider, organizationId, retryAfter, options = {}) {
        if (provider === 'ultravox') {
            await this.handleUltravox429Error(organizationId, retryAfter);
        } else {
            logWarn('UnifiedConcurrencyManager', `Rate limit for unknown provider: ${provider}`, {
                organizationId,
                retryAfter
            });
        }
    }
    
    /**
     * Get system statistics
     * @returns {Promise<Object>}
     */
    async getStatistics() {
        const counts = await this._getActiveCounts();
        
        const stats = {
            global: {
                current: counts.global,
                max: this.GLOBAL_MAX_CALLS
            },
            ultravox: {
                current: counts.ultravox,
                max: this.ultravoxLimits.max,
                backoffActive: this.ultravoxLimits.backoffUntil > Date.now(),
                backoffRemaining: Math.max(0, this.ultravoxLimits.backoffUntil - Date.now()),
                slowdownFactor: this.ultravoxLimits.slowdownFactor
            },
            queue: {
                totalQueued: this.twilioCallQueue.length,
                processing: this.stats.totalQueued - this.stats.totalProcessed,
                processed: this.stats.totalProcessed,
                failed: this.stats.totalFailed,
                total429s: this.stats.total429s
            },
            campaignStats: {}
        };
        
        // Add campaign-specific stats
        for (const [campaignId, count] of Object.entries(counts.byCampaign)) {
            stats.campaignStats[campaignId] = {
                active: count,
                organizationCount: 1 // Would need more complex tracking for accurate org count
            };
        }
        
        return stats;
    }

    /**
     * Get active call counts with timeout protection
     * @private
     */
    async _getActiveCounts() {
        const queryStartTime = Date.now();
        const QUERY_TIMEOUT_MS = 5000; // 5 second timeout to prevent blocking
        
        // Check cache first - return cached data if still valid
        if (this.cache.activeCalls && Date.now() - this.cache.lastUpdate < this.cache.TTL) {
            return this.cache.activeCalls;
        }
        
        try {
            // Use AbortController for timeout
            const controller = new AbortController();
            const timeoutId = setTimeout(() => controller.abort(), QUERY_TIMEOUT_MS);
            
            // Optimized query: only select required fields
            // Note: No LIMIT here as GLOBAL_MAX_CALLS could exceed 1000
            // The idx_calls_status_active index should make this query fast
            const queryPromise = this.supabase
                .from('calls')
                .select('id, organization_id, campaign_id, ultravox_call_id, status')
                .in('status', ['initiated', 'ringing', 'in-progress'])
                .abortSignal(controller.signal);
            
            const { data: activeCalls, error } = await queryPromise;
            clearTimeout(timeoutId);
            
            const queryDuration = Date.now() - queryStartTime;
            
            // Log slow queries (>100ms) for debugging
            if (queryDuration > 100) {
                logWarn('UnifiedConcurrencyManager', `[SLOW QUERY] _getActiveCounts took ${queryDuration}ms`);
            }
                
            if (error) throw error;
            
            const counts = {
                global: activeCalls?.length || 0,
                ultravox: 0,
                initiated: 0,
                byOrganization: {},
                byCampaign: {},
                byStatus: { initiated: 0, ringing: 0, 'in-progress': 0 }
            };
            
            activeCalls?.forEach(call => {
                // Count by status for monitoring
                if (call.status === 'initiated') {
                    counts.initiated++;
                    counts.byStatus.initiated++;
                } else if (call.status === 'ringing') {
                    counts.byStatus.ringing++;
                } else if (call.status === 'in-progress') {
                    counts.byStatus['in-progress']++;
                }
                
                // Count Ultravox calls (only in-progress with ultravox_call_id)
                if (call.ultravox_call_id && call.status === 'in-progress') {
                    counts.ultravox++;
                }
                
                // Count by organization
                if (call.organization_id) {
                    counts.byOrganization[call.organization_id] = 
                        (counts.byOrganization[call.organization_id] || 0) + 1;
                }
                
                // Count by campaign
                if (call.campaign_id) {
                    counts.byCampaign[call.campaign_id] = 
                        (counts.byCampaign[call.campaign_id] || 0) + 1;
                }
            });
            
            // Update cache
            this.cache.activeCalls = counts;
            this.cache.lastUpdate = Date.now();
            
            return counts;
        } catch (error) {
            const isTimeout = error.name === 'AbortError' || error.message?.includes('aborted');
            
            if (isTimeout) {
                logWarn('UnifiedConcurrencyManager', `[TIMEOUT] _getActiveCounts query timed out after 5s, using cached or fallback data`);
                
                // Return cached data if available (even if expired)
                if (this.cache.activeCalls) {
                    return this.cache.activeCalls;
                }
            } else {
                logError('UnifiedConcurrencyManager', `Error getting active counts: ${error.message}`);
            }
            
            // Return empty counts on error
            return {
                global: 0,
                ultravox: 0,
                initiated: 0,
                byOrganization: {},
                byCampaign: {},
                byStatus: { initiated: 0, ringing: 0, 'in-progress': 0 }
            };
        }
    }

    /**
     * Check Ultravox availability
     * @private
     */
    async _checkUltravoxAvailability(currentUltravoxCalls) {
        // Check if we're in backoff
        if (this.ultravoxLimits.backoffUntil > Date.now()) {
            const remainingMs = this.ultravoxLimits.backoffUntil - Date.now();
            return {
                canMakeCall: false,
                reason: `Ultravox rate limit backoff - ${Math.ceil(remainingMs / 1000)}s remaining`,
                details: {
                    ultravox: {
                        current: currentUltravoxCalls,
                        max: this.ultravoxLimits.max,
                        backoffRemaining: remainingMs
                    }
                }
            };
        }
        
        // Check concurrent limit
        if (currentUltravoxCalls >= this.ultravoxLimits.max) {
            return {
                canMakeCall: false,
                reason: `Ultravox concurrent call limit reached (${currentUltravoxCalls}/${this.ultravoxLimits.max})`,
                details: {
                    ultravox: {
                        current: currentUltravoxCalls,
                        max: this.ultravoxLimits.max
                    }
                }
            };
        }
        
        return { canMakeCall: true };
    }

    /**
     * Get organization concurrent call limit
     * @private
     */
    async _getOrganizationLimit(organizationId) {
        try {
            const { data, error } = await this.supabase
                .from('organizations')
                .select('autodialer_max_concurrent_calls')
                .eq('id', organizationId)
                .single();
                
            if (error || !data) return 50; // Default
            
            return data.autodialer_max_concurrent_calls || 50;
        } catch (error) {
            return 50; // Default on error
        }
    }

    /**
     * Get campaign concurrent call limit
     * @private
     */
    async _getCampaignLimit(campaignId) {
        try {
            const { data, error } = await this.supabase
                .from('campaigns')
                .select('max_concurrent_calls')
                .eq('id', campaignId)
                .single();
                
            if (error || !data) return null; // No limit
            
            return data.max_concurrent_calls;
        } catch (error) {
            return null; // No limit on error
        }
    }

    /**
     * Clear cache
     * @private
     */
    _clearCache() {
        this.cache.activeCalls = null;
        this.cache.lastUpdate = 0;
    }
    
    /**
     * Pause calls from a specific organization
     * @private
     */
    _pauseOrganizationCalls(organizationId, pauseDuration) {
        // Mark all queued calls from this organization as paused
        const pausedUntil = Date.now() + pauseDuration;
        let pausedCount = 0;
        
        this.twilioCallQueue.forEach(call => {
            if (call.organizationId === organizationId) {
                call.pausedUntil = pausedUntil;
                pausedCount++;
            }
        });
        
        logInfo('UnifiedConcurrencyManager',
            `Paused ${pausedCount} queued calls from org ${organizationId} for ${pauseDuration}ms`);
    }

    /**
     * Check if we can recover from 429
     * @private
     */
    _checkRecovery() {
        if (Date.now() >= this.ultravoxLimits.backoffUntil) {
            logInfo('UnifiedConcurrencyManager', 'Ultravox backoff period ended, resuming normal operations');
            this.ultravoxLimits.backoffUntil = 0;
            // Don't immediately reset is429Active - wait for successful calls
        }
    }

    /**
     * Log statistics periodically
     * @private
     */
    _logStats() {
        const queueLength = this.twilioCallQueue.length;
        const successRate = this.stats.totalProcessed > 0 
            ? Math.round((this.stats.totalProcessed - this.stats.totalFailed) / this.stats.totalProcessed * 100)
            : 100;
            
        if (this.stats.totalQueued > 0 || queueLength > 0) {
            logInfo('UnifiedConcurrencyManager', 
                `Stats: Queue=${queueLength}, Processed=${this.stats.totalProcessed}, ` +
                `Failed=${this.stats.totalFailed}, 429s=${this.stats.total429s}, ` +
                `Success=${successRate}%, Slowdown=${this.ultravoxLimits.slowdownFactor}`);
        }
    }

    /**
     * Shutdown the service
     */
    shutdown() {
        if (this.twilioRateLimiter) {
            clearInterval(this.twilioRateLimiter);
        }
        if (this.statsInterval) {
            clearInterval(this.statsInterval);
        }
        
        // Reject any pending calls
        while (this.twilioCallQueue.length > 0) {
            const call = this.twilioCallQueue.shift();
            if (call && call.reject) {
                call.reject(new Error('Concurrency manager shutting down'));
            }
        }
    }
}

// Export singleton instance
const unifiedConcurrencyManager = new UnifiedConcurrencyManager();
export default unifiedConcurrencyManager;