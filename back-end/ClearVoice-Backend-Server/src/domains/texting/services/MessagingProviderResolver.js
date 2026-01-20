import { createClient } from '@supabase/supabase-js';
import twilioMessagingInstance from './TwilioMessagingService.js';
import telnyxMessagingInstance from './TelnyxMessagingService.js';
import { logInfo, logError, logWarn, logDebug } from '../../../shared/logger.js';

const supabaseUrl = process.env.SUPABASE_URL;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

const supabase = supabaseUrl && serviceRoleKey 
    ? createClient(supabaseUrl, serviceRoleKey)
    : null;

const PROVIDERS = {
    twilio: twilioMessagingInstance,
    telnyx: telnyxMessagingInstance
};

const DEFAULT_PROVIDER = 'telnyx';
const FALLBACK_PROVIDER = 'twilio';

const PROVIDER_CAPABILITIES = {
    twilio: {
        name: 'Twilio',
        features: {
            sms: true,
            mms: true,
            shortCodes: true,
            tollFree: true,
            a2p10dlc: true,
            webhooks: true,
            deliveryReceipts: true,
            internationalSms: true,
            conversationThreading: true,
            messageScheduling: true,
            alphanumericSenderId: false
        },
        limits: {
            maxMessageLength: 1600,
            maxMmsSize: 5242880,
            rateLimit: 100,
            a2pThroughput: 3
        },
        reliability: {
            uptime: 99.95,
            avgLatencyMs: 200
        }
    },
    telnyx: {
        name: 'Telnyx',
        features: {
            sms: true,
            mms: true,
            shortCodes: true,
            tollFree: true,
            a2p10dlc: true,
            webhooks: true,
            deliveryReceipts: true,
            internationalSms: true,
            conversationThreading: false,
            messageScheduling: false,
            alphanumericSenderId: true
        },
        limits: {
            maxMessageLength: 1600,
            maxMmsSize: 1048576,
            rateLimit: 60,
            a2pThroughput: 10
        },
        reliability: {
            uptime: 99.99,
            avgLatencyMs: 150
        }
    }
};

class MessagingProviderResolver {
    constructor() {
        this.providerCache = new Map();
        this.healthStatusCache = new Map();
        this.cacheExpiry = 5 * 60 * 1000;
        this.healthCheckInterval = 60 * 1000;
        this.failureThreshold = 3;
        this.failureWindowMs = 5 * 60 * 1000;
        this.failureHistory = new Map();
    }

    async getProviderForOrganization(organizationId) {
        if (!organizationId) {
            logDebug('MessagingResolver', 'No organizationId, using default provider', { provider: DEFAULT_PROVIDER });
            return PROVIDERS[DEFAULT_PROVIDER];
        }

        const cacheKey = `org_${organizationId}`;
        const cached = this.providerCache.get(cacheKey);
        
        if (cached && Date.now() - cached.timestamp < this.cacheExpiry) {
            return cached.provider;
        }

        try {
            const { data: settings, error } = await supabase
                .from('organization_sms_settings')
                .select('sms_provider, fallback_provider, enable_failover')
                .eq('organization_id', organizationId)
                .single();

            if (error || !settings?.sms_provider) {
                logDebug('MessagingResolver', 'No provider settings, using default', { 
                    organizationId, 
                    provider: DEFAULT_PROVIDER 
                });
                return PROVIDERS[DEFAULT_PROVIDER];
            }

            const providerName = settings.sms_provider.toLowerCase();
            const provider = PROVIDERS[providerName];

            if (!provider) {
                logWarn('MessagingResolver', 'Unknown provider, using default', { 
                    providerName, 
                    organizationId 
                });
                return PROVIDERS[DEFAULT_PROVIDER];
            }

            this.providerCache.set(cacheKey, {
                provider,
                providerName,
                fallbackProvider: settings.fallback_provider?.toLowerCase() || FALLBACK_PROVIDER,
                enableFailover: settings.enable_failover !== false,
                timestamp: Date.now()
            });

            logDebug('MessagingResolver', 'Resolved provider for organization', { 
                organizationId, 
                provider: providerName 
            });

            return provider;

        } catch (error) {
            logError('MessagingResolver', 'Failed to resolve provider', { 
                error: error.message, 
                organizationId 
            });
            return PROVIDERS[DEFAULT_PROVIDER];
        }
    }

    getProvider(providerName) {
        const name = providerName?.toLowerCase() || DEFAULT_PROVIDER;
        return PROVIDERS[name] || PROVIDERS[DEFAULT_PROVIDER];
    }

    async sendSMS(organizationId, params) {
        const provider = await this.getProviderForOrganization(organizationId);
        
        const cacheKey = `org_${organizationId}`;
        const cached = this.providerCache.get(cacheKey);
        const primaryProviderName = cached?.providerName || DEFAULT_PROVIDER;
        const enableFailover = cached?.enableFailover !== false;
        
        let fallbackProviderName = cached?.fallbackProvider || FALLBACK_PROVIDER;
        if (fallbackProviderName === primaryProviderName) {
            fallbackProviderName = primaryProviderName === 'twilio' ? 'telnyx' : 'twilio';
        }
        
        try {
            const result = await provider.sendSMS({ organizationId, ...params });
            
            this._recordSuccess(primaryProviderName);
            
            return {
                ...result,
                provider: primaryProviderName,
                usedFallback: false
            };
        } catch (error) {
            this._recordFailure(primaryProviderName, error);
            
            if (enableFailover && this.isProviderAvailable(fallbackProviderName)) {
                logWarn('MessagingResolver', 'Primary provider failed, attempting failover', {
                    organizationId,
                    primaryProvider: primaryProviderName,
                    fallbackProvider: fallbackProviderName,
                    error: error.message
                });

                try {
                    const fallbackProvider = PROVIDERS[fallbackProviderName];
                    const fallbackResult = await fallbackProvider.sendSMS({ organizationId, ...params });
                    
                    this._recordSuccess(fallbackProviderName);
                    
                    logInfo('MessagingResolver', 'Failover successful', {
                        organizationId,
                        primaryProvider: primaryProviderName,
                        fallbackProvider: fallbackProviderName
                    });

                    return {
                        ...fallbackResult,
                        provider: fallbackProviderName,
                        usedFallback: true,
                        originalError: error.message
                    };
                } catch (fallbackError) {
                    this._recordFailure(fallbackProviderName, fallbackError);
                    
                    logError('MessagingResolver', 'Failover also failed', {
                        organizationId,
                        primaryProvider: primaryProviderName,
                        fallbackProvider: fallbackProviderName,
                        primaryError: error.message,
                        fallbackError: fallbackError.message
                    });

                    throw new Error(`All providers failed. Primary (${primaryProviderName}): ${error.message}, Fallback (${fallbackProviderName}): ${fallbackError.message}`);
                }
            }

            throw error;
        }
    }

    async getDeliveryStatus(organizationId, messageId, providerName = null) {
        const provider = providerName 
            ? this.getProvider(providerName) 
            : await this.getProviderForOrganization(organizationId);
        return provider.getDeliveryStatus(organizationId, messageId);
    }

    _recordFailure(providerName, error) {
        const key = `failures_${providerName}`;
        const now = Date.now();
        
        let failures = this.failureHistory.get(key) || [];
        
        failures = failures.filter(f => now - f.timestamp < this.failureWindowMs);
        
        failures.push({
            timestamp: now,
            error: error.message,
            code: error.code
        });
        
        this.failureHistory.set(key, failures);

        if (failures.length >= this.failureThreshold) {
            logWarn('MessagingResolver', 'Provider failure threshold reached', {
                provider: providerName,
                failures: failures.length,
                windowMs: this.failureWindowMs
            });
        }
    }

    _recordSuccess(providerName) {
        const key = `failures_${providerName}`;
        const failures = this.failureHistory.get(key) || [];
        
        if (failures.length > 0) {
            this.failureHistory.set(key, failures.slice(-2));
        }
    }

    getProviderHealth(providerName) {
        const name = providerName?.toLowerCase();
        if (!name || !PROVIDERS[name]) {
            return { status: 'unknown', available: false };
        }

        const failures = this.failureHistory.get(`failures_${name}`) || [];
        const recentFailures = failures.filter(f => Date.now() - f.timestamp < this.failureWindowMs);
        
        const isAvailable = this.isProviderAvailable(name);
        const isHealthy = recentFailures.length < this.failureThreshold;

        return {
            provider: name,
            available: isAvailable,
            healthy: isHealthy,
            status: !isAvailable ? 'unavailable' : isHealthy ? 'healthy' : 'degraded',
            recentFailures: recentFailures.length,
            failureThreshold: this.failureThreshold,
            lastFailure: recentFailures.length > 0 
                ? recentFailures[recentFailures.length - 1] 
                : null,
            capabilities: PROVIDER_CAPABILITIES[name] || null
        };
    }

    getAllProvidersHealth() {
        const health = {};
        for (const providerName of Object.keys(PROVIDERS)) {
            health[providerName] = this.getProviderHealth(providerName);
        }
        return health;
    }

    getCapabilities(providerName) {
        const name = providerName?.toLowerCase();
        return PROVIDER_CAPABILITIES[name] || null;
    }

    getAllCapabilities() {
        return PROVIDER_CAPABILITIES;
    }

    hasFeature(providerName, featureName) {
        const caps = this.getCapabilities(providerName);
        return caps?.features?.[featureName] === true;
    }

    getProvidersWithFeature(featureName) {
        return Object.entries(PROVIDER_CAPABILITIES)
            .filter(([_, caps]) => caps.features?.[featureName] === true)
            .map(([name]) => name);
    }

    getBestProviderForUseCase(useCase) {
        const requirements = {
            'bulk_sms': ['sms', 'a2p10dlc'],
            'conversational': ['sms', 'conversationThreading', 'deliveryReceipts'],
            'international': ['sms', 'internationalSms'],
            'marketing': ['sms', 'a2p10dlc', 'deliveryReceipts'],
            'mms_campaign': ['mms', 'a2p10dlc'],
            'high_throughput': ['sms', 'a2p10dlc']
        };

        const requiredFeatures = requirements[useCase] || ['sms'];
        
        const rankings = Object.entries(PROVIDER_CAPABILITIES)
            .filter(([name]) => this.isProviderAvailable(name))
            .map(([name, caps]) => {
                const featureScore = requiredFeatures.filter(f => caps.features?.[f]).length;
                const throughputScore = useCase === 'high_throughput' 
                    ? caps.limits?.a2pThroughput || 0 
                    : 0;
                const reliabilityScore = caps.reliability?.uptime || 0;
                
                return {
                    provider: name,
                    featureScore,
                    throughputScore,
                    reliabilityScore,
                    totalScore: featureScore * 100 + throughputScore * 10 + reliabilityScore
                };
            })
            .filter(r => r.featureScore === requiredFeatures.length)
            .sort((a, b) => b.totalScore - a.totalScore);

        return rankings.length > 0 ? rankings[0].provider : DEFAULT_PROVIDER;
    }

    clearCache(organizationId = null) {
        if (organizationId) {
            this.providerCache.delete(`org_${organizationId}`);
        } else {
            this.providerCache.clear();
        }
    }

    getSupportedProviders() {
        return Object.keys(PROVIDERS);
    }

    isProviderAvailable(providerName) {
        const provider = PROVIDERS[providerName?.toLowerCase()];
        if (!provider) return false;
        
        if (providerName.toLowerCase() === 'telnyx') {
            return !!process.env.TELNYX_API_KEY;
        }
        if (providerName.toLowerCase() === 'twilio') {
            return !!process.env.TWILIO_MASTER_ACCOUNT_SID;
        }
        return true;
    }
}

export default new MessagingProviderResolver();
