import { createClient } from '@supabase/supabase-js';

const DEFAULT_QUERY_TIMEOUT = 30000;
const CIRCUIT_BREAKER_THRESHOLD = 5;
const CIRCUIT_BREAKER_RESET_TIME = 60000;

class CircuitBreaker {
    constructor(name, options = {}) {
        this.name = name;
        this.failureThreshold = options.threshold || CIRCUIT_BREAKER_THRESHOLD;
        this.resetTimeout = options.resetTime || CIRCUIT_BREAKER_RESET_TIME;
        this.failures = 0;
        this.lastFailure = null;
        this.state = 'CLOSED';
        this.halfOpenAttempts = 0;
        this.maxHalfOpenAttempts = 3;
    }

    isOpen() {
        if (this.state === 'OPEN') {
            if (Date.now() - this.lastFailure > this.resetTimeout) {
                this.state = 'HALF_OPEN';
                this.halfOpenAttempts = 0;
                console.log(`[CircuitBreaker:${this.name}] Transitioning to HALF_OPEN state`);
                return false;
            }
            return true;
        }
        return false;
    }

    recordSuccess() {
        if (this.state === 'HALF_OPEN') {
            this.halfOpenAttempts++;
            if (this.halfOpenAttempts >= this.maxHalfOpenAttempts) {
                this.state = 'CLOSED';
                this.failures = 0;
                console.log(`[CircuitBreaker:${this.name}] Circuit CLOSED - service recovered`);
            }
        } else {
            this.failures = 0;
        }
    }

    recordFailure(error) {
        this.failures++;
        this.lastFailure = Date.now();

        if (this.state === 'HALF_OPEN') {
            this.state = 'OPEN';
            console.error(`[CircuitBreaker:${this.name}] Circuit OPEN - half-open test failed:`, error.message);
        } else if (this.failures >= this.failureThreshold) {
            this.state = 'OPEN';
            console.error(`[CircuitBreaker:${this.name}] Circuit OPEN after ${this.failures} failures`);
        }
    }

    getState() {
        return {
            state: this.state,
            failures: this.failures,
            lastFailure: this.lastFailure,
            timeUntilReset: this.state === 'OPEN' && this.lastFailure
                ? Math.max(0, this.resetTimeout - (Date.now() - this.lastFailure))
                : 0
        };
    }
}

class TimeoutError extends Error {
    constructor(message, timeout) {
        super(message);
        this.name = 'TimeoutError';
        this.timeout = timeout;
    }
}

class CircuitOpenError extends Error {
    constructor(message, circuitName) {
        super(message);
        this.name = 'CircuitOpenError';
        this.circuitName = circuitName;
    }
}

function withTimeout(promise, timeoutMs, operationName = 'Operation') {
    return new Promise((resolve, reject) => {
        const timeoutId = setTimeout(() => {
            reject(new TimeoutError(`${operationName} timed out after ${timeoutMs}ms`, timeoutMs));
        }, timeoutMs);

        promise
            .then((result) => {
                clearTimeout(timeoutId);
                resolve(result);
            })
            .catch((error) => {
                clearTimeout(timeoutId);
                reject(error);
            });
    });
}

class SupabaseClientWrapper {
    constructor(options = {}) {
        const supabaseUrl = options.url || process.env.SUPABASE_URL;
        const supabaseKey = options.key || process.env.SUPABASE_SERVICE_ROLE_KEY;

        if (!supabaseUrl || !supabaseKey) {
            throw new Error('SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required');
        }

        this.client = createClient(supabaseUrl, supabaseKey, {
            auth: {
                autoRefreshToken: false,
                persistSession: false
            },
            global: {
                fetch: (...args) => this.fetchWithTimeout(...args)
            }
        });

        this.defaultTimeout = options.timeout || DEFAULT_QUERY_TIMEOUT;
        this.circuitBreaker = new CircuitBreaker('supabase', {
            threshold: options.circuitThreshold || CIRCUIT_BREAKER_THRESHOLD,
            resetTime: options.circuitResetTime || CIRCUIT_BREAKER_RESET_TIME
        });
        this.metrics = {
            totalQueries: 0,
            successfulQueries: 0,
            failedQueries: 0,
            timedOutQueries: 0,
            circuitOpenRejections: 0,
            totalQueryTime: 0,
            slowQueries: []
        };
        this.slowQueryThreshold = options.slowQueryThreshold || 5000;
    }

    async fetchWithTimeout(url, options = {}) {
        const controller = new AbortController();
        const timeout = options.timeout || this.defaultTimeout;
        
        const timeoutId = setTimeout(() => controller.abort(), timeout);

        try {
            const response = await fetch(url, {
                ...options,
                signal: controller.signal
            });
            clearTimeout(timeoutId);
            return response;
        } catch (error) {
            clearTimeout(timeoutId);
            if (error.name === 'AbortError') {
                throw new TimeoutError(`Fetch timed out after ${timeout}ms`, timeout);
            }
            throw error;
        }
    }

    async executeQuery(queryFn, options = {}) {
        const operationName = options.name || 'Query';
        const timeout = options.timeout || this.defaultTimeout;

        if (this.circuitBreaker.isOpen()) {
            this.metrics.circuitOpenRejections++;
            const state = this.circuitBreaker.getState();
            throw new CircuitOpenError(
                `Circuit breaker is OPEN for Supabase. Resets in ${Math.ceil(state.timeUntilReset / 1000)}s`,
                'supabase'
            );
        }

        this.metrics.totalQueries++;
        const startTime = Date.now();

        try {
            const result = await withTimeout(queryFn(), timeout, operationName);
            const duration = Date.now() - startTime;

            this.metrics.successfulQueries++;
            this.metrics.totalQueryTime += duration;

            if (duration > this.slowQueryThreshold) {
                console.warn(`[SupabaseWrapper] Slow query detected: ${operationName} took ${duration}ms`);
                this.metrics.slowQueries.push({
                    operation: operationName,
                    duration,
                    timestamp: new Date().toISOString()
                });
                if (this.metrics.slowQueries.length > 100) {
                    this.metrics.slowQueries = this.metrics.slowQueries.slice(-50);
                }
            }

            this.circuitBreaker.recordSuccess();

            if (result.error) {
                throw new Error(result.error.message);
            }

            return result;

        } catch (error) {
            const duration = Date.now() - startTime;

            if (error instanceof TimeoutError) {
                this.metrics.timedOutQueries++;
                console.error(`[SupabaseWrapper] ${operationName} timed out after ${duration}ms`);
            } else {
                this.metrics.failedQueries++;
            }

            this.circuitBreaker.recordFailure(error);
            throw error;
        }
    }

    from(table) {
        const client = this.client;
        const wrapper = this;

        return {
            _table: table,
            _query: client.from(table),

            select(columns = '*') {
                this._query = this._query.select(columns);
                return this;
            },

            insert(data) {
                this._query = client.from(this._table).insert(data);
                return this;
            },

            update(data) {
                this._query = client.from(this._table).update(data);
                return this;
            },

            upsert(data, options) {
                this._query = client.from(this._table).upsert(data, options);
                return this;
            },

            delete() {
                this._query = client.from(this._table).delete();
                return this;
            },

            eq(column, value) {
                this._query = this._query.eq(column, value);
                return this;
            },

            neq(column, value) {
                this._query = this._query.neq(column, value);
                return this;
            },

            gt(column, value) {
                this._query = this._query.gt(column, value);
                return this;
            },

            gte(column, value) {
                this._query = this._query.gte(column, value);
                return this;
            },

            lt(column, value) {
                this._query = this._query.lt(column, value);
                return this;
            },

            lte(column, value) {
                this._query = this._query.lte(column, value);
                return this;
            },

            in(column, values) {
                this._query = this._query.in(column, values);
                return this;
            },

            is(column, value) {
                this._query = this._query.is(column, value);
                return this;
            },

            not(column, operator, value) {
                this._query = this._query.not(column, operator, value);
                return this;
            },

            or(filters) {
                this._query = this._query.or(filters);
                return this;
            },

            order(column, options) {
                this._query = this._query.order(column, options);
                return this;
            },

            limit(count) {
                this._query = this._query.limit(count);
                return this;
            },

            range(from, to) {
                this._query = this._query.range(from, to);
                return this;
            },

            single() {
                this._query = this._query.single();
                return this;
            },

            maybeSingle() {
                this._query = this._query.maybeSingle();
                return this;
            },

            async execute(options = {}) {
                return wrapper.executeQuery(
                    () => this._query,
                    { name: `${this._table} query`, ...options }
                );
            },

            then(resolve, reject) {
                return wrapper.executeQuery(
                    () => this._query,
                    { name: `${this._table} query` }
                ).then(resolve, reject);
            }
        };
    }

    rpc(functionName, params = {}, options = {}) {
        return this.executeQuery(
            () => this.client.rpc(functionName, params),
            { name: `RPC: ${functionName}`, ...options }
        );
    }

    getMetrics() {
        return {
            ...this.metrics,
            averageQueryTime: this.metrics.successfulQueries > 0
                ? Math.round(this.metrics.totalQueryTime / this.metrics.successfulQueries)
                : 0,
            circuitBreaker: this.circuitBreaker.getState()
        };
    }

    resetMetrics() {
        this.metrics = {
            totalQueries: 0,
            successfulQueries: 0,
            failedQueries: 0,
            timedOutQueries: 0,
            circuitOpenRejections: 0,
            totalQueryTime: 0,
            slowQueries: []
        };
    }

    getRawClient() {
        return this.client;
    }
}

const supabaseWrapper = new SupabaseClientWrapper();

export {
    SupabaseClientWrapper,
    CircuitBreaker,
    TimeoutError,
    CircuitOpenError,
    withTimeout,
    supabaseWrapper
};

export default supabaseWrapper;
