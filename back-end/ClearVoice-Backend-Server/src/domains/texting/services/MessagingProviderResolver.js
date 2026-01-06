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

const DEFAULT_PROVIDER = 'twilio';

class MessagingProviderResolver {
    constructor() {
        this.providerCache = new Map();
        this.cacheExpiry = 5 * 60 * 1000;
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
                .select('sms_provider')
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
        return provider.sendSMS({ organizationId, ...params });
    }

    async getDeliveryStatus(organizationId, messageId, providerName = null) {
        const provider = providerName 
            ? this.getProvider(providerName) 
            : await this.getProviderForOrganization(organizationId);
        return provider.getDeliveryStatus(organizationId, messageId);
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
