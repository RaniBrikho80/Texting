/**
 * Environment Service
 * Manages environment-specific configurations and credentials
 * Ensures proper isolation between development, staging, and production environments
 * 
 * Environment Hierarchy:
 * - development: Local Replit development environment
 * - staging: Pre-production testing (lojiq.dev)
 * - production: Live production (lojiq.ai)
 */

class EnvironmentService {
    constructor() {
        this.environment = process.env.NODE_ENV || 'development';
        this.appEnvironment = process.env.APP_ENVIRONMENT || 'development';
        
        // Define valid environment-to-Twilio account mappings
        this.validAccountMappings = {
            'development': process.env.TWILIO_DEV_ACCOUNT_SID,
            'qa': process.env.TWILIO_QA_ACCOUNT_SID,
            'staging': process.env.TWILIO_STAGING_ACCOUNT_SID,
            'production': process.env.TWILIO_PROD_ACCOUNT_SID || process.env.TWILIO_ACCOUNT_SID
        };
        
        // Environment-specific base URLs
        this.environmentUrls = {
            'development': {
                app: process.env.DEV_APP_URL || 'http://localhost:5000',
                api: process.env.DEV_WEBHOOK_BASE_URL || 'http://localhost:6000',
                webhook: process.env.DEV_WEBHOOK_BASE_URL || 'http://localhost:6000'
            },
            'qa': {
                app: process.env.QA_APP_URL || 'https://qa.lojiq.ai',
                api: process.env.QA_API_URL || 'https://api-qa.lojiq.ai',
                webhook: process.env.QA_WEBHOOK_BASE_URL || 'https://api-qa.lojiq.ai'
            },
            'staging': {
                app: process.env.STAGING_APP_URL || 'https://lojiq.dev',
                api: process.env.STAGING_API_URL || 'https://api.lojiq.dev',
                webhook: process.env.STAGING_WEBHOOK_BASE_URL || 'https://api.lojiq.dev'
            },
            'production': {
                app: process.env.PROD_APP_URL || 'https://app.lojiq.ai',
                api: process.env.PROD_API_URL || 'https://api.lojiq.ai',
                webhook: process.env.PROD_WEBHOOK_BASE_URL || 'https://api.lojiq.ai'
            }
        };
        
        // Development environment phone number whitelist
        this.devPhoneWhitelist = process.env.DEV_PHONE_WHITELIST ? 
            process.env.DEV_PHONE_WHITELIST.split(',').map(p => p.trim()) : [];
        
        // Add team member phones from environment
        if (process.env.TEAM_PHONE_NUMBERS) {
            const teamPhones = process.env.TEAM_PHONE_NUMBERS.split(',').map(p => p.trim());
            this.devPhoneWhitelist.push(...teamPhones);
        }
        
        console.log(`[EnvironmentService] Initialized for environment: ${this.environment}`);
        console.log(`[EnvironmentService] App environment: ${this.appEnvironment}`);
        console.log(`[EnvironmentService] Dev phone whitelist: ${this.devPhoneWhitelist.length} numbers`);
    }

    /**
     * Get current environment
     * @returns {string} Current environment (development, qa, staging, production)
     */
    getCurrentEnvironment() {
        return this.appEnvironment;
    }

    /**
     * Check if current environment is development
     * @returns {boolean}
     */
    isDevelopment() {
        return this.appEnvironment === 'development' || this.environment === 'development';
    }

    /**
     * Check if current environment is staging
     * @returns {boolean}
     */
    isStaging() {
        return this.appEnvironment === 'staging' || this.environment === 'staging';
    }

    /**
     * Check if current environment is production
     * @returns {boolean}
     */
    isProduction() {
        return this.appEnvironment === 'production' || this.environment === 'production';
    }

    /**
     * Check if current environment is non-production (development or staging)
     * @returns {boolean}
     */
    isNonProduction() {
        return !this.isProduction();
    }

    /**
     * Get Twilio credentials for current environment
     * @returns {Object} Twilio credentials
     */
    getTwilioCredentials() {
        const env = this.getCurrentEnvironment();
        
        // Determine which credentials to use based on environment
        let accountSid, apiKey, apiSecret, authToken;
        
        if (this.isDevelopment()) {
            accountSid = process.env.TWILIO_DEV_ACCOUNT_SID || process.env.TWILIO_ACCOUNT_SID;
            apiKey = process.env.TWILIO_DEV_API_KEY || process.env.TWILIO_API_KEY_SID;
            apiSecret = process.env.TWILIO_DEV_API_SECRET || process.env.TWILIO_API_KEY_SECRET;
            authToken = process.env.TWILIO_DEV_AUTH_TOKEN || process.env.TWILIO_AUTH_TOKEN;
        } else if (this.isQA()) {
            accountSid = process.env.TWILIO_QA_ACCOUNT_SID || process.env.TWILIO_ACCOUNT_SID;
            apiKey = process.env.TWILIO_QA_API_KEY || process.env.TWILIO_API_KEY_SID;
            apiSecret = process.env.TWILIO_QA_API_SECRET || process.env.TWILIO_API_KEY_SECRET;
            authToken = process.env.TWILIO_QA_AUTH_TOKEN || process.env.TWILIO_AUTH_TOKEN;
        } else if (this.isStaging()) {
            accountSid = process.env.TWILIO_STAGING_ACCOUNT_SID || process.env.TWILIO_ACCOUNT_SID;
            apiKey = process.env.TWILIO_STAGING_API_KEY || process.env.TWILIO_API_KEY_SID;
            apiSecret = process.env.TWILIO_STAGING_API_SECRET || process.env.TWILIO_API_KEY_SECRET;
            authToken = process.env.TWILIO_STAGING_AUTH_TOKEN || process.env.TWILIO_AUTH_TOKEN;
        } else if (this.isProduction()) {
            accountSid = process.env.TWILIO_PROD_ACCOUNT_SID || process.env.TWILIO_ACCOUNT_SID;
            apiKey = process.env.TWILIO_PROD_API_KEY || process.env.TWILIO_API_KEY_SID;
            apiSecret = process.env.TWILIO_PROD_API_SECRET || process.env.TWILIO_API_KEY_SECRET;
            authToken = process.env.TWILIO_PROD_AUTH_TOKEN || process.env.TWILIO_AUTH_TOKEN;
        } else {
            // Default to main credentials for unknown environments
            accountSid = process.env.TWILIO_ACCOUNT_SID;
            apiKey = process.env.TWILIO_API_KEY_SID;
            apiSecret = process.env.TWILIO_API_KEY_SECRET;
            authToken = process.env.TWILIO_AUTH_TOKEN;
        }
        
        return {
            accountSid,
            apiKey,
            apiSecret,
            authToken,
            environment: env
        };
    }

    /**
     * Validate that current Twilio credentials match the environment
     * @throws {Error} If credentials don't match environment
     */
    validateCredentialsForEnvironment() {
        const credentials = this.getTwilioCredentials();
        const expectedAccountSid = this.validAccountMappings[this.getCurrentEnvironment()];
        
        if (!credentials.accountSid) {
            throw new Error(`No Twilio account SID configured for ${this.getCurrentEnvironment()} environment`);
        }
        
        // Only validate if we have an expected mapping
        if (expectedAccountSid && credentials.accountSid !== expectedAccountSid) {
            console.error('[EnvironmentService] SECURITY WARNING: Twilio account mismatch!');
            console.error(`[EnvironmentService] Expected: ${expectedAccountSid}`);
            console.error(`[EnvironmentService] Got: ${credentials.accountSid}`);
            
            // In production, this should be a hard failure
            if (this.isProduction()) {
                throw new Error('SECURITY: Production environment detected with non-production Twilio credentials');
            }
            
            // In development, warn but allow with restrictions
            console.warn('[EnvironmentService] Continuing with mismatched credentials in development mode');
        }
        
        console.log(`[EnvironmentService] Credentials validated for ${this.getCurrentEnvironment()}`);
        return true;
    }

    /**
     * Check if a phone number is whitelisted for development
     * @param {string} phoneNumber - Phone number to check
     * @returns {boolean} True if whitelisted or not in development
     */
    isPhoneWhitelisted(phoneNumber) {
        // In production, all numbers are allowed
        if (!this.isDevelopment()) {
            return true;
        }
        
        // In development, check whitelist
        const normalized = phoneNumber.replace(/[^0-9+]/g, '');
        const isWhitelisted = this.devPhoneWhitelist.some(white => {
            const normalizedWhite = white.replace(/[^0-9+]/g, '');
            return normalized === normalizedWhite || normalized.endsWith(normalizedWhite);
        });
        
        if (!isWhitelisted) {
            console.warn(`[EnvironmentService] Phone number ${phoneNumber} not in development whitelist`);
        }
        
        return isWhitelisted;
    }

    /**
     * Get development call restrictions
     * @returns {Object} Restrictions object
     */
    getDevRestrictions() {
        if (!this.isDevelopment()) {
            return null;
        }
        
        return {
            maxConcurrentCalls: parseInt(process.env.DEV_MAX_CONCURRENT_CALLS || '10'),
            callPrefix: process.env.DEV_CALL_PREFIX || '[DEV]',
            rateLimitPerMinute: parseInt(process.env.DEV_RATE_LIMIT_PER_MINUTE || '20'),
            recordingAutoExpireDays: parseInt(process.env.DEV_RECORDING_EXPIRE_DAYS || '7'),
            allowedHours: {
                start: process.env.DEV_ALLOWED_HOURS_START || '08:00',
                end: process.env.DEV_ALLOWED_HOURS_END || '20:00'
            }
        };
    }

    /**
     * Check if organization is a development organization
     * @param {Object} organization - Organization object
     * @returns {boolean}
     */
    isDevOrganization(organization) {
        return organization?.is_development_org === true || 
               organization?.environment_type === 'development';
    }

    /**
     * Apply development restrictions to a call
     * @param {Object} callData - Call data object
     * @param {Object} organization - Organization making the call
     * @returns {Object} Modified call data with restrictions applied
     */
    applyDevCallRestrictions(callData, organization) {
        if (!this.isDevelopment() && !this.isDevOrganization(organization)) {
            return callData;
        }
        
        const restrictions = organization?.dev_restrictions || this.getDevRestrictions();
        const modifiedCall = { ...callData };
        
        // Add dev prefix to TTS messages
        if (restrictions?.callPrefix && modifiedCall.ttsMessage) {
            modifiedCall.ttsMessage = `${restrictions.callPrefix} ${modifiedCall.ttsMessage}`;
        }
        
        // Add whisper announcement
        if (restrictions?.callPrefix) {
            modifiedCall.whisper = `This is a development call from ${organization?.name || 'Development Team'}`;
        }
        
        // Apply rate limiting metadata
        modifiedCall.metadata = {
            ...modifiedCall.metadata,
            isDevelopment: true,
            environment: this.getCurrentEnvironment(),
            restrictions: {
                maxConcurrent: restrictions?.maxConcurrentCalls,
                rateLimit: restrictions?.rateLimitPerMinute
            }
        };
        
        return modifiedCall;
    }

    /**
     * Check if current environment is QA
     * @returns {boolean}
     */
    isQA() {
        return this.appEnvironment === 'qa' || this.environment === 'qa';
    }

    /**
     * Get the URLs for the current environment
     * @returns {Object} Object with app, api, and webhook URLs
     */
    getEnvironmentUrls() {
        const env = this.getCurrentEnvironment();
        
        // Check if we have explicit configuration for this environment
        if (this.environmentUrls[env]) {
            return this.environmentUrls[env];
        }
        
        // For unknown environments, return development URLs with a warning
        console.warn(`[EnvironmentService] Unknown environment '${env}', using development URLs`);
        return this.environmentUrls['development'];
    }

    /**
     * Get webhook URL for current environment
     * @param {string} path - Webhook path (optional)
     * @param {Object} organization - Optional organization object with webhook_config
     * @returns {string} Full webhook URL
     */
    getWebhookUrl(path = '', organization = null) {
        // Check if organization has custom webhook configuration
        if (organization?.webhook_config && !organization.webhook_config.use_environment_defaults) {
            // Extract base URL from configured URLs if available
            const configuredUrl = organization.webhook_config.voice_url || 
                                organization.webhook_config.sms_url || 
                                organization.webhook_config.status_callback_url;
            
            if (configuredUrl) {
                try {
                    const url = new URL(configuredUrl);
                    const baseUrl = `${url.protocol}//${url.host}`;
                    return `${baseUrl}${path}`;
                } catch (e) {
                    // Fall through to default behavior if URL parsing fails
                }
            }
        }
        
        // Get webhook base URL from environment-specific configuration
        const urls = this.getEnvironmentUrls();
        return `${urls.webhook}${path}`;
    }
    
    /**
     * Get complete webhook configuration for an organization
     * @param {Object} organization - Organization object with webhook_config
     * @returns {Object} Complete webhook configuration with fallbacks
     */
    getWebhookConfig(organization = null) {
        const baseUrl = this.getWebhookUrl('', organization);
        const defaults = {
            voice_url: `${baseUrl}/api/v1/ai-agents/incoming`,
            voice_method: 'POST',
            voice_fallback_url: `${baseUrl}/api/v1/ai-agents/incoming`,
            voice_fallback_method: 'POST',
            status_callback_url: `${baseUrl}/api/v1/twilio/status`,
            status_callback_method: 'POST',
            sms_url: `${baseUrl}/api/v1/twilio/sms`,
            sms_method: 'POST',
            sms_fallback_url: `${baseUrl}/api/v1/twilio/sms`,
            sms_fallback_method: 'POST'
        };
        
        // If organization has custom config and doesn't use defaults, merge with it
        if (organization?.webhook_config && !organization.webhook_config.use_environment_defaults) {
            return {
                ...defaults,
                ...Object.fromEntries(
                    Object.entries(organization.webhook_config)
                        .filter(([key, value]) => value !== null && key !== 'use_environment_defaults')
                )
            };
        }
        
        return defaults;
    }
    
    /**
     * Get voice webhook URL and method for an organization
     * @param {Object} organization - Organization object with webhook_config
     * @returns {Object} Voice webhook configuration with url and method
     */
    getVoiceWebhook(organization = null) {
        const config = this.getWebhookConfig(organization);
        return {
            url: config.voice_url,
            method: config.voice_method || 'POST',
            fallbackUrl: config.voice_fallback_url,
            fallbackMethod: config.voice_fallback_method || 'POST'
        };
    }
    
    /**
     * Get SMS webhook URL and method for an organization
     * @param {Object} organization - Organization object with webhook_config
     * @returns {Object} SMS webhook configuration with url and method
     */
    getSmsWebhook(organization = null) {
        const config = this.getWebhookConfig(organization);
        return {
            url: config.sms_url,
            method: config.sms_method || 'POST',
            fallbackUrl: config.sms_fallback_url,
            fallbackMethod: config.sms_fallback_method || 'POST'
        };
    }
    
    /**
     * Get status callback webhook URL and method for an organization
     * @param {Object} organization - Organization object with webhook_config
     * @returns {Object} Status callback webhook configuration
     */
    getStatusCallbackWebhook(organization = null) {
        const config = this.getWebhookConfig(organization);
        return {
            url: config.status_callback_url,
            method: config.status_callback_method || 'POST'
        };
    }
    
    /**
     * Validate webhook URL against allowed domains
     * @param {string} url - Webhook URL to validate
     * @returns {boolean} True if valid, false otherwise
     */
    validateWebhookUrl(url) {
        if (!url) return true; // Allow null/empty URLs
        
        try {
            const parsedUrl = new URL(url);
            const allowedDomains = process.env.ALLOWED_WEBHOOK_DOMAINS ? 
                process.env.ALLOWED_WEBHOOK_DOMAINS.split(',').map(d => d.trim()) : 
                ['localhost', 'clearaivoice.com', 'lojiq.ai', 'dev.lojiq.ai'];
            
            // Check if host matches any allowed domain or subdomain
            const host = parsedUrl.hostname;
            return allowedDomains.some(domain => {
                if (domain === 'localhost') {
                    return host === 'localhost' || host.startsWith('localhost:');
                }
                return host === domain || host.endsWith(`.${domain}`);
            });
        } catch (error) {
            return false; // Invalid URL
        }
    }
    
    /**
     * Get app URL for current environment (frontend)
     * @returns {string} Frontend app URL
     */
    getAppUrl() {
        const urls = this.getEnvironmentUrls();
        return urls.app;
    }
    
    /**
     * Get API URL for current environment (backend)
     * @returns {string} Backend API URL
     */
    getApiUrl() {
        const urls = this.getEnvironmentUrls();
        return urls.api;
    }
    
    /**
     * Get TwiML app configuration for current environment
     * @param {Object} organization - Organization object
     * @returns {Object} TwiML app configuration
     */
    getTwiMLAppConfig(organization) {
        // Check if organization has environment-specific configs
        if (this.isDevelopment() && organization?.twilio_dev_config) {
            return organization.twilio_dev_config;
        } else if (this.isStaging() && organization?.twilio_staging_config) {
            return organization.twilio_staging_config;
        } else if (this.isProduction() && organization?.twilio_prod_config) {
            return organization.twilio_prod_config;
        }
        
        // Fallback to environment variables based on current environment
        let twimlAppSid;
        if (this.isDevelopment()) {
            twimlAppSid = process.env.TWILIO_DEV_TWIML_APP_SID || process.env.TWILIO_TWIML_APP_SID;
        } else if (this.isStaging()) {
            twimlAppSid = process.env.TWILIO_STAGING_TWIML_APP_SID || process.env.TWILIO_TWIML_APP_SID;
        } else {
            twimlAppSid = process.env.TWILIO_TWIML_APP_SID;
        }
        
        return {
            twiml_app_sid: twimlAppSid,
            voice_webhook_url: this.getWebhookUrl('/api/v1/twilio/voice'),
            status_callback_url: this.getWebhookUrl('/api/v1/twilio/status'),
            sms_webhook_url: this.getWebhookUrl('/api/v1/twilio/sms')
        };
    }

    /**
     * Verify webhook signature for current environment
     * @param {string} signature - Webhook signature
     * @param {string} url - Webhook URL
     * @param {Object} params - Request parameters
     * @returns {boolean} True if signature is valid
     */
    verifyWebhookSignature(signature, url, params) {
        const credentials = this.getTwilioCredentials();
        const authToken = credentials.authToken;
        
        if (!authToken) {
            console.error('[EnvironmentService] No auth token available for signature verification');
            return false;
        }
        
        // Import Twilio's webhook validation
        const twilio = require('twilio');
        const isValid = twilio.validateRequest(
            authToken,
            signature,
            url,
            params
        );
        
        if (!isValid) {
            console.warn('[EnvironmentService] Invalid webhook signature for environment:', this.getCurrentEnvironment());
        }
        
        return isValid;
    }

    /**
     * Log environment configuration (sanitized)
     */
    logConfiguration() {
        console.log('[EnvironmentService] Configuration Summary:');
        console.log(`  - Environment: ${this.getCurrentEnvironment()}`);
        console.log(`  - Is Development: ${this.isDevelopment()}`);
        console.log(`  - Is Staging: ${this.isStaging()}`);
        console.log(`  - Is Production: ${this.isProduction()}`);
        
        const urls = this.getEnvironmentUrls();
        console.log(`  - App URL: ${urls.app}`);
        console.log(`  - API URL: ${urls.api}`);
        console.log(`  - Webhook URL: ${urls.webhook}`);
        
        const credentials = this.getTwilioCredentials();
        console.log(`  - Twilio Account: ${credentials.accountSid ? credentials.accountSid.substring(0, 10) + '...' : 'Not configured'}`);
        console.log(`  - Whitelist Size: ${this.devPhoneWhitelist.length} numbers`);
        
        const restrictions = this.getDevRestrictions();
        if (restrictions) {
            console.log(`  - Dev Restrictions:`, restrictions);
        }
    }
    
    /**
     * Get Stripe configuration for current environment
     * @returns {Object} Stripe keys configuration
     */
    getStripeConfig() {
        // In production, use live keys
        if (this.isProduction()) {
            return {
                secretKey: process.env.STRIPE_SECRET_KEY,
                publishableKey: process.env.VITE_STRIPE_PUBLIC_KEY,
                webhookSecret: process.env.STRIPE_WEBHOOK_SECRET,
                isTestMode: false
            };
        }
        
        // In development and staging, use test keys
        return {
            secretKey: process.env.STRIPE_SECRET_KEY, // Should be sk_test_* for non-prod
            publishableKey: process.env.VITE_STRIPE_PUBLIC_KEY, // Should be pk_test_* for non-prod
            webhookSecret: process.env.STRIPE_WEBHOOK_SECRET,
            isTestMode: true
        };
    }
    
    /**
     * Get Supabase configuration for current environment
     * @returns {Object} Supabase configuration
     */
    getSupabaseConfig() {
        return {
            url: process.env.SUPABASE_URL,
            anonKey: process.env.SUPABASE_ANON_KEY,
            serviceRoleKey: process.env.SUPABASE_SERVICE_ROLE_KEY,
            environment: this.getCurrentEnvironment()
        };
    }
    
    /**
     * Get all environment info for health check or debugging
     * @returns {Object} Environment information (sanitized)
     */
    getEnvironmentInfo() {
        const credentials = this.getTwilioCredentials();
        const urls = this.getEnvironmentUrls();
        const stripe = this.getStripeConfig();
        
        return {
            environment: this.getCurrentEnvironment(),
            nodeEnv: this.environment,
            appEnvironment: this.appEnvironment,
            isDevelopment: this.isDevelopment(),
            isStaging: this.isStaging(),
            isProduction: this.isProduction(),
            urls: {
                app: urls.app,
                api: urls.api,
                webhook: urls.webhook
            },
            services: {
                twilio: {
                    configured: !!credentials.accountSid,
                    accountSidPrefix: credentials.accountSid ? credentials.accountSid.substring(0, 10) + '...' : null
                },
                stripe: {
                    configured: !!stripe.secretKey,
                    isTestMode: stripe.isTestMode
                },
                supabase: {
                    configured: !!process.env.SUPABASE_URL
                }
            }
        };
    }
}

// Export singleton instance
export default new EnvironmentService();