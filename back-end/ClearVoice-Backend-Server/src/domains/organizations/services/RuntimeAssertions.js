/**
 * Runtime Assertions Service
 * Enforces environment safety checks at startup and during critical operations
 * Prevents accidental cross-environment operations (dev calling prod, etc.)
 */

import environmentService from './EnvironmentService.js';
import { createClient } from '@supabase/supabase-js';

class RuntimeAssertions {
    constructor() {
        this.startupTime = new Date();
        this.assertionsPassed = false;
        this.failedAssertions = [];
        this.warnings = [];
        this._supabase = null;
    }

    // Lazy-load Supabase client to avoid loading before dotenv
    get supabase() {
        if (!this._supabase) {
            this._supabase = createClient(
                process.env.SUPABASE_URL,
                process.env.SUPABASE_SERVICE_ROLE_KEY,
                {
                    auth: {
                        autoRefreshToken: false,
                        persistSession: false
                    }
                }
            );
        }
        return this._supabase;
    }

    /**
     * Run all startup assertions
     * @throws {Error} If critical assertions fail
     */
    async runStartupAssertions() {
        console.log('[RuntimeAssertions] Starting environment safety checks...');
        
        try {
            // 1. Check environment variables consistency
            await this.assertEnvironmentVariables();
            
            // 2. Validate Twilio credentials match environment
            await this.assertTwilioCredentials();
            
            // 3. Check database environment alignment
            await this.assertDatabaseEnvironment();
            
            // 4. Verify webhook URLs are correct for environment
            await this.assertWebhookConfiguration();
            
            // 5. Check for development organization setup
            await this.assertDevelopmentOrganization();
            
            this.assertionsPassed = true;
            console.log('[RuntimeAssertions] ✅ All startup assertions passed');
            
            // Log any warnings
            if (this.warnings.length > 0) {
                console.warn('[RuntimeAssertions] ⚠️ Warnings detected:');
                this.warnings.forEach(warning => console.warn(`  - ${warning}`));
            }
            
        } catch (error) {
            console.error('[RuntimeAssertions] ❌ Startup assertion failed:', error.message);
            
            // Log all failed assertions
            if (this.failedAssertions.length > 0) {
                console.error('[RuntimeAssertions] Failed assertions:');
                this.failedAssertions.forEach(assertion => console.error(`  - ${assertion}`));
            }
            
            // In production, this should be a hard failure
            if (environmentService.isProduction()) {
                console.error('[RuntimeAssertions] FATAL: Cannot start in production with failed assertions');
                process.exit(1);
            }
            
            // In development, allow with warnings
            console.warn('[RuntimeAssertions] Continuing in development mode despite failures');
            this.warnings.push('System started with assertion failures - restricted mode active');
        }
    }

    /**
     * Assert environment variables are properly configured
     */
    async assertEnvironmentVariables() {
        const env = process.env.NODE_ENV;
        const appEnv = process.env.APP_ENVIRONMENT;
        
        // Check for required environment variables
        const required = ['SUPABASE_URL', 'SUPABASE_SERVICE_ROLE_KEY', 'TWILIO_ACCOUNT_SID'];
        const missing = required.filter(key => !process.env[key]);
        
        if (missing.length > 0) {
            this.failedAssertions.push(`Missing required environment variables: ${missing.join(', ')}`);
            throw new Error(`Missing required environment variables: ${missing.join(', ')}`);
        }
        
        // Warn about environment inconsistency
        if (env !== appEnv && appEnv) {
            this.warnings.push(`NODE_ENV (${env}) differs from APP_ENVIRONMENT (${appEnv})`);
        }
        
        console.log(`[RuntimeAssertions] ✓ Environment variables validated (${env})`);
    }

    /**
     * Assert Twilio credentials match the environment
     */
    async assertTwilioCredentials() {
        const env = environmentService.getCurrentEnvironment();
        
        // Use the environment service's built-in validation
        try {
            environmentService.validateCredentialsForEnvironment();
        } catch (error) {
            this.failedAssertions.push(error.message);
            throw error;
        }
        
        // Additional format validation
        const credentials = environmentService.getTwilioCredentials();
        if (credentials.accountSid && !credentials.accountSid.startsWith('AC')) {
            this.failedAssertions.push('Invalid Twilio account SID format');
            throw new Error('Invalid Twilio account SID format - must start with AC');
        }
        
        console.log(`[RuntimeAssertions] ✓ Twilio credentials validated for ${env}`);
    }

    /**
     * Assert database environment alignment
     */
    async assertDatabaseEnvironment() {
        try {
            // Check if we can connect to the database
            const { data, error } = await this.supabase
                .from('organizations')
                .select('id, name, is_development_org')
                .limit(1);
            
            if (error) {
                this.failedAssertions.push('Cannot connect to database');
                throw new Error(`Database connection failed: ${error.message}`);
            }
            
            // In production, ensure no dev organizations are active
            if (environmentService.isProduction()) {
                const { data: devOrgs, error: devError } = await this.supabase
                    .from('organizations')
                    .select('id, name')
                    .eq('is_development_org', true)
                    .eq('is_active', true);
                
                if (!devError && devOrgs && devOrgs.length > 0) {
                    this.warnings.push(`Found ${devOrgs.length} active development organizations in production database`);
                }
            }
            
            console.log('[RuntimeAssertions] ✓ Database environment validated');
        } catch (error) {
            console.error('[RuntimeAssertions] Database assertion error:', error.message);
            throw error;
        }
    }

    /**
     * Assert webhook configuration matches environment
     */
    async assertWebhookConfiguration() {
        const webhookBase = environmentService.getWebhookUrl('');
        const env = environmentService.getCurrentEnvironment();
        
        // Check webhook URL matches environment
        if (environmentService.isProduction() && webhookBase.includes('dev.')) {
            this.failedAssertions.push('Production environment using development webhook URLs');
            throw new Error('Production environment configured with development webhook URLs');
        }
        
        if (environmentService.isDevelopment() && webhookBase.includes('api.clearvoice.ai')) {
            this.warnings.push('Development environment may be using production webhook URLs');
        }
        
        console.log(`[RuntimeAssertions] ✓ Webhook configuration validated for ${env}`);
    }

    /**
     * Assert development organization exists in dev environment
     */
    async assertDevelopmentOrganization() {
        if (!environmentService.isDevelopment()) {
            return; // Skip in non-dev environments
        }
        
        try {
            const { data: devOrg, error } = await this.supabase
                .from('organizations')
                .select('id, name, is_development_org, whitelisted_phones')
                .eq('name', 'ClearVoice Development Team')
                .single();
            
            if (error || !devOrg) {
                this.warnings.push('Development organization not found - creating one is recommended');
                console.warn('[RuntimeAssertions] No development organization found');
            } else {
                console.log(`[RuntimeAssertions] ✓ Development organization found: ${devOrg.name}`);
                
                // Check if whitelist is configured
                if (!devOrg.whitelisted_phones || devOrg.whitelisted_phones.length === 0) {
                    this.warnings.push('Development organization has no whitelisted phones configured');
                }
            }
        } catch (error) {
            console.warn('[RuntimeAssertions] Could not check for development organization:', error.message);
        }
    }

    /**
     * Assert before making an outbound call
     * @param {string} toNumber - Number to call
     * @param {Object} organization - Organization making the call
     * @throws {Error} If call is not allowed
     */
    async assertBeforeCall(toNumber, organization) {
        // Check if organization is dev org
        const isDevOrg = environmentService.isDevOrganization(organization);
        
        // In development environment or for dev orgs, check whitelist
        if (environmentService.isDevelopment() || isDevOrg) {
            // First check environment whitelist
            if (!environmentService.isPhoneWhitelisted(toNumber)) {
                // Then check organization-specific whitelist
                const orgWhitelist = organization?.whitelisted_phones || [];
                const isOrgWhitelisted = orgWhitelist.some(phone => 
                    toNumber.includes(phone.replace(/[^0-9+]/g, ''))
                );
                
                if (!isOrgWhitelisted) {
                    const error = `Phone number ${toNumber} is not whitelisted for development calls`;
                    console.error(`[RuntimeAssertions] ${error}`);
                    throw new Error(error);
                }
            }
            
            console.log(`[RuntimeAssertions] ✓ Phone ${toNumber} is whitelisted for development`);
        }
        
        // Check for production numbers in development
        if (environmentService.isDevelopment() && this.isProdPhoneNumber(toNumber)) {
            this.warnings.push(`Attempting to call possible production number in development: ${toNumber}`);
        }
        
        return true;
    }

    /**
     * Assert webhook request is valid for environment
     * @param {Object} request - Incoming webhook request
     * @param {string} signature - Webhook signature
     * @throws {Error} If webhook is invalid
     */
    async assertWebhookRequest(request, signature) {
        const url = request.url || request.originalUrl;
        const params = request.body || request.params;
        
        // Verify signature with environment-specific token
        const isValid = environmentService.verifyWebhookSignature(signature, url, params);
        
        if (!isValid) {
            const error = 'Invalid webhook signature for current environment';
            console.error(`[RuntimeAssertions] ${error}`);
            throw new Error(error);
        }
        
        // Check for cross-environment webhooks
        const fromNumber = params.From || params.from;
        if (fromNumber) {
            if (environmentService.isDevelopment() && this.isProdPhoneNumber(fromNumber)) {
                this.warnings.push(`Received webhook from possible production number in development: ${fromNumber}`);
            }
        }
        
        console.log('[RuntimeAssertions] ✓ Webhook request validated');
        return true;
    }

    /**
     * Check if a phone number looks like a production number
     * @param {string} phoneNumber - Phone number to check
     * @returns {boolean}
     */
    isProdPhoneNumber(phoneNumber) {
        // Common test number patterns
        const testPatterns = [
            /\+1555/, // US test numbers
            /\+1234/, // Sequential patterns
            /\+9999/, // Repeated digits
            /test/i,  // Contains 'test'
            /demo/i   // Contains 'demo'
        ];
        
        // If it matches any test pattern, it's probably not production
        return !testPatterns.some(pattern => pattern.test(phoneNumber));
    }

    /**
     * Get assertion status report
     * @returns {Object} Status report
     */
    getStatus() {
        return {
            passed: this.assertionsPassed,
            startupTime: this.startupTime,
            environment: environmentService.getCurrentEnvironment(),
            isDevelopment: environmentService.isDevelopment(),
            failedAssertions: this.failedAssertions,
            warnings: this.warnings,
            uptime: Date.now() - this.startupTime.getTime()
        };
    }

    /**
     * Log current assertion status
     */
    logStatus() {
        const status = this.getStatus();
        console.log('[RuntimeAssertions] Status Report:');
        console.log(`  - Environment: ${status.environment}`);
        console.log(`  - Assertions Passed: ${status.passed ? '✅' : '❌'}`);
        console.log(`  - Uptime: ${Math.floor(status.uptime / 1000)}s`);
        
        if (status.failedAssertions.length > 0) {
            console.log(`  - Failed Assertions: ${status.failedAssertions.length}`);
        }
        
        if (status.warnings.length > 0) {
            console.log(`  - Active Warnings: ${status.warnings.length}`);
        }
    }
}

// Export singleton instance
export default new RuntimeAssertions();