/**
 * Development Environment Initialization
 * Integrates all development safety features into the server startup
 */

import environmentService from './EnvironmentService.js';
import runtimeAssertions from './RuntimeAssertions.js';
import phoneWhitelistService from './PhoneWhitelistService.js';
import { createClient } from '@supabase/supabase-js';

class DevEnvironmentInit {
    constructor() {
        this.initialized = false;
        this.startupErrors = [];
        this.supabase = createClient(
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

    /**
     * Initialize development environment safety features
     * This should be called early in server startup
     * @returns {Promise<boolean>} Success status
     */
    async initialize() {
        console.log('');
        console.log('='.repeat(80));
        console.log('[DevEnvironmentInit] Starting Development Environment Safety System');
        console.log('='.repeat(80));
        
        try {
            // 1. Log environment configuration
            console.log('[DevEnvironmentInit] Step 1: Environment Configuration');
            environmentService.logConfiguration();
            
            // 2. Run runtime assertions
            console.log('\n[DevEnvironmentInit] Step 2: Running Runtime Assertions');
            await runtimeAssertions.runStartupAssertions();
            
            // 3. Initialize development organization if needed
            console.log('\n[DevEnvironmentInit] Step 3: Checking Development Organization');
            await this.ensureDevelopmentOrganization();
            
            // 4. Set up call hooks if in development
            if (environmentService.isDevelopment()) {
                console.log('\n[DevEnvironmentInit] Step 4: Installing Development Hooks');
                await this.installDevelopmentHooks();
            }
            
            // 5. Log startup summary
            console.log('\n[DevEnvironmentInit] Step 5: Startup Summary');
            this.logStartupSummary();
            
            this.initialized = true;
            console.log('\n[DevEnvironmentInit] ✅ Development environment safety system initialized successfully');
            console.log('='.repeat(80));
            console.log('');
            
            return true;
        } catch (error) {
            console.error('\n[DevEnvironmentInit] ❌ Failed to initialize development environment safety:', error.message);
            this.startupErrors.push(error.message);
            
            // In production, this should fail hard
            if (environmentService.isProduction()) {
                console.error('[DevEnvironmentInit] FATAL: Cannot start production with initialization errors');
                process.exit(1);
            }
            
            console.warn('[DevEnvironmentInit] Continuing in restricted mode due to initialization errors');
            console.log('='.repeat(80));
            console.log('');
            
            return false;
        }
    }

    /**
     * Ensure development organization exists
     */
    async ensureDevelopmentOrganization() {
        if (!environmentService.isDevelopment()) {
            console.log('[DevEnvironmentInit] Skipping dev org check in production environment');
            return;
        }
        
        try {
            // Check if development organization exists
            const { data: devOrg, error: fetchError } = await this.supabase
                .from('organizations')
                .select('*')
                .eq('name', 'lojiq Development Team')
                .single();
            
            if (fetchError && fetchError.code !== 'PGRST116') { // PGRST116 = no rows returned
                console.error('[DevEnvironmentInit] Error checking for dev organization:', fetchError.message);
                return;
            }
            
            if (!devOrg) {
                console.log('[DevEnvironmentInit] Creating development organization...');
                
                // Create the development organization
                const { data: newOrg, error: createError } = await this.supabase
                    .from('organizations')
                    .insert({
                        id: crypto.randomUUID(),
                        name: 'lojiq Development Team',
                        domain: 'dev.lojiq.ai',
                        is_development_org: true,
                        environment_type: 'development',
                        is_active: true,
                        dev_restrictions: {
                            max_concurrent_calls: 10,
                            call_prefix: '[DEV]',
                            recording_auto_expire_days: 7,
                            rate_limit_per_minute: 20,
                            allowed_hours: {
                                start: '08:00',
                                end: '20:00'
                            }
                        },
                        whitelisted_phones: this.getDefaultWhitelistedPhones(),
                        twilio_dev_config: {
                            twiml_app_sid: process.env.TWILIO_DEV_TWIML_APP_SID || '',
                            voice_webhook_url: 'http://localhost:6000/api/v1/twilio/voice',
                            status_callback_url: 'http://localhost:6000/api/v1/twilio/status',
                            sms_webhook_url: 'http://localhost:6000/api/v1/twilio/sms'
                        },
                        created_at: new Date().toISOString(),
                        updated_at: new Date().toISOString()
                    })
                    .select()
                    .single();
                
                if (createError) {
                    console.error('[DevEnvironmentInit] Failed to create dev organization:', createError.message);
                    return;
                }
                
                console.log('[DevEnvironmentInit] ✓ Development organization created:', newOrg.name);
            } else {
                console.log('[DevEnvironmentInit] ✓ Development organization exists:', devOrg.name);
                
                // Update whitelist if empty
                if (!devOrg.whitelisted_phones || devOrg.whitelisted_phones.length === 0) {
                    const defaultPhones = this.getDefaultWhitelistedPhones();
                    await this.supabase
                        .from('organizations')
                        .update({ 
                            whitelisted_phones: defaultPhones,
                            updated_at: new Date().toISOString()
                        })
                        .eq('id', devOrg.id);
                    
                    console.log(`[DevEnvironmentInit] Updated dev org with ${defaultPhones.length} default whitelisted phones`);
                }
            }
        } catch (error) {
            console.error('[DevEnvironmentInit] Error ensuring dev organization:', error.message);
            this.startupErrors.push(`Dev org setup failed: ${error.message}`);
        }
    }

    /**
     * Get default whitelisted phones for development
     */
    getDefaultWhitelistedPhones() {
        const phones = [];
        
        // Add test numbers
        phones.push(
            '+15551234567',  // US test number
            '+15559876543',  // US test number
            '+442079460000', // UK test number
        );
        
        // Add team phones from environment
        if (process.env.TEAM_PHONE_NUMBERS) {
            const teamPhones = process.env.TEAM_PHONE_NUMBERS.split(',').map(p => p.trim());
            phones.push(...teamPhones);
        }
        
        // Add any additional dev phones from environment
        if (process.env.DEV_PHONE_WHITELIST) {
            const devPhones = process.env.DEV_PHONE_WHITELIST.split(',').map(p => p.trim());
            phones.push(...devPhones);
        }
        
        // Remove duplicates
        return [...new Set(phones)];
    }

    /**
     * Install development hooks for call safety
     */
    async installDevelopmentHooks() {
        try {
            // Hook into global process to catch unhandled rejections
            process.on('unhandledRejection', (reason, promise) => {
                if (reason && reason.toString().includes('production')) {
                    console.error('[DevEnvironmentInit] SAFETY: Caught production-related error in dev:', reason);
                    // Log but don't crash in development
                }
            });
            
            console.log('[DevEnvironmentInit] ✓ Development hooks installed');
        } catch (error) {
            console.error('[DevEnvironmentInit] Failed to install dev hooks:', error.message);
            this.startupErrors.push(`Hook installation failed: ${error.message}`);
        }
    }

    /**
     * Log startup summary
     */
    logStartupSummary() {
        const status = runtimeAssertions.getStatus();
        
        console.log('\n' + '='.repeat(60));
        console.log('DEVELOPMENT ENVIRONMENT SAFETY SYSTEM - STARTUP SUMMARY');
        console.log('='.repeat(60));
        console.log(`Environment: ${status.environment}`);
        console.log(`Is Development: ${status.isDevelopment ? '✓' : '✗'}`);
        console.log(`Assertions Passed: ${status.passed ? '✓' : '✗'}`);
        
        if (status.failedAssertions.length > 0) {
            console.log('\nFailed Assertions:');
            status.failedAssertions.forEach((assertion, i) => {
                console.log(`  ${i + 1}. ${assertion}`);
            });
        }
        
        if (status.warnings.length > 0) {
            console.log('\nActive Warnings:');
            status.warnings.forEach((warning, i) => {
                console.log(`  ${i + 1}. ${warning}`);
            });
        }
        
        if (this.startupErrors.length > 0) {
            console.log('\nStartup Errors:');
            this.startupErrors.forEach((error, i) => {
                console.log(`  ${i + 1}. ${error}`);
            });
        }
        
        const restrictions = environmentService.getDevRestrictions();
        if (restrictions) {
            console.log('\nDevelopment Restrictions Active:');
            console.log(`  - Max Concurrent Calls: ${restrictions.maxConcurrentCalls}`);
            console.log(`  - Call Prefix: ${restrictions.callPrefix}`);
            console.log(`  - Rate Limit: ${restrictions.rateLimitPerMinute} calls/minute`);
            console.log(`  - Recording Expiry: ${restrictions.recordingAutoExpireDays} days`);
            console.log(`  - Allowed Hours: ${restrictions.allowedHours.start} - ${restrictions.allowedHours.end}`);
        }
        
        console.log('='.repeat(60));
    }

    /**
     * Validate a call before processing
     * This should be called before any outbound call
     * @param {Object} callData - Call data
     * @param {Object} organization - Organization making the call
     * @returns {Promise<Object>} Validated and potentially modified call data
     */
    async validateCall(callData, organization) {
        // Check if this is a dev organization or we're in dev environment
        if (!environmentService.isDevelopment() && !environmentService.isDevOrganization(organization)) {
            return callData; // No validation needed in production for non-dev orgs
        }
        
        // Validate phone number is whitelisted
        const toNumber = callData.to || callData.toNumber;
        if (toNumber) {
            const isWhitelisted = await phoneWhitelistService.isWhitelisted(toNumber, organization.id);
            if (!isWhitelisted) {
                throw new Error(`Phone number ${toNumber} is not whitelisted for development calls`);
            }
        }
        
        // Apply development restrictions
        const modifiedCall = environmentService.applyDevCallRestrictions(callData, organization);
        
        console.log(`[DevEnvironmentInit] Call validated for ${organization.name} to ${toNumber}`);
        
        return modifiedCall;
    }

    /**
     * Check if system is ready for operations
     * @returns {boolean}
     */
    isReady() {
        return this.initialized && runtimeAssertions.assertionsPassed;
    }

    /**
     * Get initialization status
     * @returns {Object}
     */
    getStatus() {
        return {
            initialized: this.initialized,
            ready: this.isReady(),
            environment: environmentService.getCurrentEnvironment(),
            isDevelopment: environmentService.isDevelopment(),
            assertions: runtimeAssertions.getStatus(),
            errors: this.startupErrors
        };
    }
}

// Export singleton instance
export default new DevEnvironmentInit();