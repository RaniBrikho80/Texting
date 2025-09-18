import { logInfo, logError, logDebug, logWarn } from '../../../shared/logger.js';

/**
 * Adaptive Rate Limiter - Dynamically adjusts rate limits based on API responses
 * Implements exponential backoff, circuit breaker pattern, and gradual recovery
 */
class AdaptiveRateLimiter {
    constructor(options = {}) {
        this.name = options.name || 'default';
        this.baseRate = options.baseRate || 10; // Calls per second
        this.minRate = options.minRate || 1;
        this.maxRate = options.maxRate || 50;
        
        // Current state
        this.currentRate = this.baseRate;
        this.successCount = 0;
        this.failureCount = 0;
        this.consecutiveFailures = 0;
        this.consecutiveSuccesses = 0;
        
        // Circuit breaker
        this.circuitState = 'CLOSED'; // CLOSED, OPEN, HALF_OPEN
        this.circuitOpenUntil = 0;
        this.circuitFailureThreshold = 5;
        this.circuitResetTimeout = 30000; // 30 seconds
        
        // Rate adjustment parameters
        this.increaseThreshold = 10; // Consecutive successes before increasing
        this.decreaseThreshold = 2; // Consecutive failures before decreasing
        this.increaseFactor = 1.2;
        this.decreaseFactor = 0.5;
        
        // Metrics
        this.metrics = {
            totalRequests: 0,
            totalSuccesses: 0,
            totalFailures: 0,
            total429s: 0,
            rateAdjustments: [],
            circuitBreaks: []
        };
        
        // Token bucket for rate limiting
        this.tokens = this.currentRate;
        this.lastRefill = Date.now();
        this.refillInterval = setInterval(() => this._refillTokens(), 1000);
    }

    /**
     * Check if we can make a request
     * @returns {Object} { canProceed: boolean, waitTime?: number, reason?: string }
     */
    canProceed() {
        // Check circuit breaker first
        if (this.circuitState === 'OPEN') {
            if (Date.now() >= this.circuitOpenUntil) {
                // Try half-open
                this.circuitState = 'HALF_OPEN';
                logInfo(`AdaptiveRateLimiter[${this.name}]`, 'Circuit breaker entering HALF_OPEN state');
            } else {
                const waitTime = Math.ceil((this.circuitOpenUntil - Date.now()) / 1000);
                return {
                    canProceed: false,
                    waitTime,
                    reason: `Circuit breaker OPEN - ${waitTime}s remaining`
                };
            }
        }
        
        // Check token bucket
        if (this.tokens >= 1) {
            this.tokens--;
            return { canProceed: true };
        }
        
        // Calculate wait time
        const timeSinceRefill = Date.now() - this.lastRefill;
        const waitTime = Math.max(0, 1000 - timeSinceRefill);
        
        return {
            canProceed: false,
            waitTime: Math.ceil(waitTime / 1000),
            reason: 'Rate limit reached'
        };
    }

    /**
     * Record a successful request
     */
    recordSuccess() {
        this.metrics.totalRequests++;
        this.metrics.totalSuccesses++;
        this.successCount++;
        this.consecutiveSuccesses++;
        this.consecutiveFailures = 0;
        
        // Handle circuit breaker
        if (this.circuitState === 'HALF_OPEN') {
            this.circuitState = 'CLOSED';
            logInfo(`AdaptiveRateLimiter[${this.name}]`, 'Circuit breaker CLOSED - recovery successful');
        }
        
        // Consider rate increase
        if (this.consecutiveSuccesses >= this.increaseThreshold) {
            this._increaseRate();
        }
    }

    /**
     * Record a failed request
     * @param {boolean} is429 - Whether the failure was a 429 error
     */
    recordFailure(is429 = false) {
        this.metrics.totalRequests++;
        this.metrics.totalFailures++;
        this.failureCount++;
        this.consecutiveFailures++;
        this.consecutiveSuccesses = 0;
        
        if (is429) {
            this.metrics.total429s++;
            // 429s should immediately reduce rate
            this._decreaseRate(true);
        }
        
        // Handle circuit breaker
        if (this.circuitState === 'HALF_OPEN') {
            // Failed in half-open, go back to open
            this._openCircuit();
        } else if (this.consecutiveFailures >= this.circuitFailureThreshold) {
            this._openCircuit();
        } else if (this.consecutiveFailures >= this.decreaseThreshold) {
            this._decreaseRate();
        }
    }

    /**
     * Get current rate limiter statistics
     * @returns {Object} Current statistics
     */
    getStatistics() {
        const successRate = this.metrics.totalRequests > 0 
            ? (this.metrics.totalSuccesses / this.metrics.totalRequests * 100).toFixed(2)
            : 0;
            
        return {
            name: this.name,
            currentRate: this.currentRate,
            circuitState: this.circuitState,
            tokens: Math.floor(this.tokens),
            metrics: {
                ...this.metrics,
                successRate: `${successRate}%`,
                recentAdjustments: this.metrics.rateAdjustments.slice(-5)
            }
        };
    }

    /**
     * Reset the rate limiter to base state
     */
    reset() {
        this.currentRate = this.baseRate;
        this.tokens = this.currentRate;
        this.consecutiveFailures = 0;
        this.consecutiveSuccesses = 0;
        this.circuitState = 'CLOSED';
        this.circuitOpenUntil = 0;
        
        logInfo(`AdaptiveRateLimiter[${this.name}]`, 'Rate limiter reset to base state');
    }

    /**
     * Shutdown the rate limiter
     */
    shutdown() {
        if (this.refillInterval) {
            clearInterval(this.refillInterval);
        }
    }

    // Private methods

    /**
     * Refill tokens based on current rate
     * @private
     */
    _refillTokens() {
        const now = Date.now();
        const timePassed = (now - this.lastRefill) / 1000; // Convert to seconds
        const tokensToAdd = this.currentRate * timePassed;
        
        this.tokens = Math.min(this.tokens + tokensToAdd, this.currentRate);
        this.lastRefill = now;
    }

    /**
     * Increase the rate limit
     * @private
     */
    _increaseRate() {
        const oldRate = this.currentRate;
        this.currentRate = Math.min(
            this.currentRate * this.increaseFactor,
            this.maxRate
        );
        
        if (this.currentRate !== oldRate) {
            this.consecutiveSuccesses = 0;
            const adjustment = {
                timestamp: new Date().toISOString(),
                from: oldRate,
                to: this.currentRate,
                reason: 'Consecutive successes'
            };
            this.metrics.rateAdjustments.push(adjustment);
            
            logInfo(`AdaptiveRateLimiter[${this.name}]`, 
                `Rate increased from ${oldRate} to ${this.currentRate} calls/sec`);
        }
    }

    /**
     * Decrease the rate limit
     * @private
     */
    _decreaseRate(immediate429 = false) {
        const oldRate = this.currentRate;
        
        if (immediate429) {
            // More aggressive reduction for 429s
            this.currentRate = Math.max(
                this.currentRate * 0.3, // Reduce to 30%
                this.minRate
            );
        } else {
            this.currentRate = Math.max(
                this.currentRate * this.decreaseFactor,
                this.minRate
            );
        }
        
        if (this.currentRate !== oldRate) {
            this.consecutiveFailures = 0;
            const adjustment = {
                timestamp: new Date().toISOString(),
                from: oldRate,
                to: this.currentRate,
                reason: immediate429 ? '429 error' : 'Consecutive failures'
            };
            this.metrics.rateAdjustments.push(adjustment);
            
            logWarn(`AdaptiveRateLimiter[${this.name}]`, 
                `Rate decreased from ${oldRate} to ${this.currentRate} calls/sec (${adjustment.reason})`);
        }
    }

    /**
     * Open the circuit breaker
     * @private
     */
    _openCircuit() {
        this.circuitState = 'OPEN';
        this.circuitOpenUntil = Date.now() + this.circuitResetTimeout;
        
        const circuitBreak = {
            timestamp: new Date().toISOString(),
            duration: this.circuitResetTimeout
        };
        this.metrics.circuitBreaks.push(circuitBreak);
        
        logError(`AdaptiveRateLimiter[${this.name}]`, 
            `Circuit breaker OPEN - blocking requests for ${this.circuitResetTimeout / 1000}s`);
    }
}

/**
 * Rate Limiter Manager - Manages multiple rate limiters
 */
class RateLimiterManager {
    constructor() {
        this.limiters = new Map();
    }

    /**
     * Get or create a rate limiter
     * @param {string} name - Limiter name
     * @param {Object} options - Limiter options
     * @returns {AdaptiveRateLimiter} Rate limiter instance
     */
    getLimiter(name, options = {}) {
        if (!this.limiters.has(name)) {
            this.limiters.set(name, new AdaptiveRateLimiter({ name, ...options }));
        }
        return this.limiters.get(name);
    }

    /**
     * Get all limiter statistics
     * @returns {Array} Statistics for all limiters
     */
    getAllStatistics() {
        return Array.from(this.limiters.values()).map(limiter => limiter.getStatistics());
    }

    /**
     * Shutdown all limiters
     */
    shutdown() {
        for (const limiter of this.limiters.values()) {
            limiter.shutdown();
        }
        this.limiters.clear();
    }
}

// Export singleton manager
const rateLimiterManager = new RateLimiterManager();
export { AdaptiveRateLimiter, rateLimiterManager };