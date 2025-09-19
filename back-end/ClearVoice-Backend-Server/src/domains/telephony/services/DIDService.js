import { createClient } from '@supabase/supabase-js';
import CarrierFactory from './carriers/CarrierFactory.js';
import { decrypt } from '../../../shared/encryption.js';
import crypto from 'crypto';

/**
 * DID Service - Main business logic for DID provisioning and management
 * Integrates with carrier adapters and manages DID lifecycle
 */
class DIDService {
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
        
        // Initialize carrier factory with supabase instance
        this.carrierFactory = CarrierFactory;
        this.carrierFactory.supabase = this.supabase;
        
        // Cache for carrier adapters
        this.carrierAdapters = new Map();
    }

    /**
     * Get carrier adapter for organization
     * @param {string} organizationId - Organization ID
     * @param {string} carrierName - Carrier name (optional, uses primary if not specified)
     * @returns {Promise<Object>} Carrier adapter instance
     */
    async getCarrierAdapter(organizationId, carrierName = null) {
        try {
            // Get organization with Twilio credentials
            const { data: org, error } = await this.supabase
                .from('organizations')
                .select('twilio_account_sid, twilio_auth_token, twilio_api_key, twilio_api_secret')
                .eq('id', organizationId)
                .single();

            if (error || !org) {
                throw new Error(`Organization ${organizationId} not found`);
            }

            // Check if organization has Twilio credentials
            if (!org.twilio_account_sid || !org.twilio_auth_token) {
                throw new Error(`No active carrier configuration found for organization ${organizationId}`);
            }

            // For now, we only support Twilio
            const carrierInfo = {
                id: 'twilio',
                name: 'Twilio',
                display_name: 'Twilio',
                adapter_class: 'TwilioAdapter',
                capabilities: ['voice', 'sms'],
                supported_countries: ['US', 'CA'],
                supported_number_types: ['local', 'tollfree']
            };

            // Create cache key
            const cacheKey = `${organizationId}-Twilio`;

            // Return cached adapter if available
            if (this.carrierAdapters.has(cacheKey)) {
                return this.carrierAdapters.get(cacheKey);
            }

            // Map credentials from snake_case to camelCase for TwilioAdapter
            const credentials = {
                accountSid: org.twilio_account_sid,
                authToken: org.twilio_auth_token,
                apiKey: org.twilio_api_key || '',
                apiSecret: org.twilio_api_secret || ''
            };

            // Decrypt credentials
            const decryptedCredentials = this._decryptCredentials(credentials);

            // Create adapter
            const adapter = this.carrierFactory.createAdapterFromConfig(
                carrierInfo,
                decryptedCredentials,
                {} // No additional configuration needed
            );

            // Cache adapter
            this.carrierAdapters.set(cacheKey, adapter);

            return adapter;
        } catch (error) {
            console.error(`Failed to get carrier adapter for org ${organizationId}:`, error);
            throw error;
        }
    }

    /**
     * Search for available DIDs
     * @param {string} organizationId - Organization ID
     * @param {Object} filters - Search filters
     * @param {string} carrierName - Specific carrier to search (optional)
     * @returns {Promise<Array>} Available numbers
     */
    async searchAvailableNumbers(organizationId, filters, carrierName = null) {
        try {
            console.log(`🔍 [DIDService.searchAvailableNumbers] Starting search for org: ${organizationId}`);
            console.log(`   Carrier: ${carrierName || 'default'}`);
            console.log(`   Filters:`, JSON.stringify(filters, null, 2));

            // Check search cache first
            const cacheKey = this._generateSearchCacheKey(filters, carrierName);
            console.log(`📋 [DIDService] Cache key: ${cacheKey}`);
            
            const cachedResults = await this._getSearchCache(cacheKey);
            
            if (cachedResults) {
                console.log('✅ [DIDService] Returning cached search results:', {
                    success: cachedResults.success,
                    numbersCount: cachedResults.numbers?.length || 0
                });
                return cachedResults;
            }

            console.log('🔄 [DIDService] No cache found, proceeding with live search...');

            // Get carrier adapter
            console.log(`🔧 [DIDService] Getting carrier adapter for org: ${organizationId}`);
            const adapter = await this.getCarrierAdapter(organizationId, carrierName);
            console.log(`✅ [DIDService] Got carrier adapter: ${adapter.getCarrierName()}`);

            // Perform search
            console.log(`🔍 [DIDService] Performing search with adapter...`);
            const results = await adapter.searchAvailableNumbers(filters);
            
            console.log(`📋 [DIDService] Search completed:`, {
                success: results.success,
                numbersCount: results.numbers?.length || 0,
                error: results.error || 'none'
            });

            if (results.success && results.numbers && results.numbers.length > 0) {
                console.log(`📞 [DIDService] Sample results (first 3):`);
                results.numbers.slice(0, 3).forEach((num, i) => {
                    const location = [num.locality || 'N/A', num.region || 'N/A'].join(', ');
                    console.log(`   ${i + 1}. ${num.phoneNumber} - ${location}`);
                });
            }

            // Cache results
            console.log(`💾 [DIDService] Caching results...`);
            await this._cacheSearchResults(cacheKey, results, adapter.getCarrierName());

            // Create audit log
            console.log(`📝 [DIDService] Creating audit log...`);
            await this._createAuditLog(organizationId, {
                action: 'search',
                resource_type: 'did',
                details: {
                    filters,
                    carrier: adapter.getCarrierName(),
                    resultsCount: results.numbers?.length || 0
                },
                status: 'success'
            });

            console.log(`✅ [DIDService] Search complete, returning results`);
            return results;
        } catch (error) {
            console.error('❌ [DIDService] DID search failed:', error);
            console.error('   Error details:', {
                message: error.message,
                stack: error.stack,
                organizationId,
                carrierName,
                filters
            });
            
            // Create audit log for failure
            await this._createAuditLog(organizationId, {
                action: 'search',
                resource_type: 'did',
                details: { filters, carrier: carrierName },
                status: 'failed',
                error_message: error.message
            });

            throw error;
        }
    }

    /**
     * Purchase a DID
     * @param {string} organizationId - Organization ID
     * @param {string} phoneNumber - Phone number to purchase
     * @param {Object} config - Purchase configuration
     * @param {string} userId - User making the purchase
     * @returns {Promise<Object>} Purchase result
     */
    async purchaseNumber(organizationId, phoneNumber, config = {}, userId = null) {
        try {
            // Check quotas and permissions
            await this._checkPurchaseQuotas(organizationId, phoneNumber, config);

            // Get carrier adapter
            const adapter = await this.getCarrierAdapter(organizationId, config.carrierName);

            // Get cost information
            const costInfo = await adapter.getNumberCost(phoneNumber);

            // Check balance
            await this._checkBalance(organizationId, costInfo.setupCost + costInfo.monthlyCost);

            // Purchase from carrier (include organization_id for TwiML app configuration)
            const purchaseConfig = {
                ...config,
                organization_id: organizationId
            };
            const purchaseResult = await adapter.purchaseNumber(phoneNumber, purchaseConfig);

            if (!purchaseResult.success) {
                throw new Error(purchaseResult.error || 'Purchase failed');
            }

            // Add to database
            const dbResult = await this._addNumberToDatabase(
                organizationId,
                purchaseResult,
                adapter.getCarrierName(),
                costInfo
            );

            // Create usage record for setup cost
            if (costInfo.setupCost > 0) {
                await this._createUsageRecord(
                    organizationId,
                    dbResult.id,
                    'setup_fee',
                    1,
                    costInfo.setupCost,
                    costInfo.currency
                );
            }

            // Create audit log
            await this._createAuditLog(organizationId, {
                action: 'purchase',
                resource_type: 'did',
                resource_id: dbResult.id,
                details: {
                    phoneNumber: purchaseResult.phoneNumber,
                    carrier: adapter.getCarrierName(),
                    costs: purchaseResult.costs
                },
                status: 'success',
                user_id: userId
            });

            return {
                success: true,
                phoneNumber: purchaseResult.phoneNumber,
                id: dbResult.id,
                costs: purchaseResult.costs,
                carrier: adapter.getCarrierName()
            };
        } catch (error) {
            console.error('DID purchase failed:', error);
            
            // Create audit log for failure
            await this._createAuditLog(organizationId, {
                action: 'purchase',
                resource_type: 'did',
                details: { phoneNumber, config },
                status: 'failed',
                error_message: error.message,
                user_id: userId
            });

            throw error;
        }
    }

    /**
     * Release a DID
     * @param {string} organizationId - Organization ID
     * @param {string} phoneNumberId - Phone number ID
     * @param {string} userId - User releasing the number
     * @returns {Promise<Object>} Release result
     */
    async releaseNumber(organizationId, phoneNumberId, userId = null) {
        try {
            // Get number details from database
            const { data: numberData, error } = await this.supabase
                .from('phone_numbers')
                .select('*')
                .eq('id', phoneNumberId)
                .eq('organization_id', organizationId)
                .single();

            if (error || !numberData) {
                throw new Error('Phone number not found');
            }

            // Get carrier adapter
            const adapter = await this.getCarrierAdapter(organizationId);

            // Release from carrier
            const releaseResult = await adapter.releaseNumber(numberData.phone_number);

            if (!releaseResult.success) {
                throw new Error(releaseResult.error || 'Release failed');
            }

            // Update database
            const { error: updateError } = await this.supabase
                .from('phone_numbers')
                .update({
                    status: 'released',
                    released_at: new Date().toISOString(),
                    is_active: false
                })
                .eq('id', phoneNumberId)
                .eq('organization_id', organizationId);

            if (updateError) {
                throw new Error(`Failed to update database: ${updateError.message}`);
            }

            // Create audit log
            await this._createAuditLog(organizationId, {
                action: 'release',
                resource_type: 'did',
                resource_id: phoneNumberId,
                details: {
                    phoneNumber: numberData.phone_number,
                    carrier: adapter.getCarrierName()
                },
                status: 'success',
                user_id: userId
            });

            return {
                success: true,
                phoneNumber: numberData.phone_number,
                id: phoneNumberId
            };
        } catch (error) {
            console.error('DID release failed:', error);
            
            // Create audit log for failure
            await this._createAuditLog(organizationId, {
                action: 'release',
                resource_type: 'did',
                resource_id: phoneNumberId,
                status: 'failed',
                error_message: error.message,
                user_id: userId
            });

            throw error;
        }
    }

    /**
     * Configure a DID
     * @param {string} organizationId - Organization ID
     * @param {string} phoneNumberId - Phone number ID
     * @param {Object} config - Configuration settings
     * @param {string} userId - User configuring the number
     * @returns {Promise<Object>} Configuration result
     */
    async configureNumber(organizationId, phoneNumberId, config, userId = null) {
        try {
            // Get number details from database
            const { data: numberData, error } = await this.supabase
                .from('phone_numbers')
                .select('*')
                .eq('id', phoneNumberId)
                .eq('organization_id', organizationId)
                .single();

            if (error || !numberData) {
                throw new Error('Phone number not found');
            }
            
            // Get organization's webhook configuration
            const { data: orgData } = await this.supabase
                .from('organizations')
                .select('webhook_config')
                .eq('id', organizationId)
                .single();
            
            // Merge organization webhook config with provided config
            if (orgData?.webhook_config && !orgData.webhook_config.use_environment_defaults) {
                // Use organization's webhook URLs if not using defaults
                config = {
                    ...config,
                    voiceUrl: config.voiceUrl || orgData.webhook_config.voice_url,
                    voiceMethod: config.voiceMethod || orgData.webhook_config.voice_method,
                    voiceFallbackUrl: config.voiceFallbackUrl || orgData.webhook_config.voice_fallback_url,
                    voiceFallbackMethod: config.voiceFallbackMethod || orgData.webhook_config.voice_fallback_method,
                    statusCallback: config.statusCallback || orgData.webhook_config.status_callback_url,
                    statusCallbackMethod: config.statusCallbackMethod || orgData.webhook_config.status_callback_method,
                    smsUrl: config.smsUrl || orgData.webhook_config.sms_url,
                    smsMethod: config.smsMethod || orgData.webhook_config.sms_method,
                    smsFallbackUrl: config.smsFallbackUrl || orgData.webhook_config.sms_fallback_url,
                    smsFallbackMethod: config.smsFallbackMethod || orgData.webhook_config.sms_fallback_method
                };
            } else {
                // Use environment defaults
                const baseUrl = process.env.BASE_URL || 'https://clearaivoice.com';
                config = {
                    ...config,
                    voiceUrl: config.voiceUrl || `${baseUrl}/api/v1/ai-agents/incoming`,
                    voiceMethod: config.voiceMethod || 'POST',
                    voiceFallbackUrl: config.voiceFallbackUrl || `${baseUrl}/api/v1/ai-agents/incoming`,
                    voiceFallbackMethod: config.voiceFallbackMethod || 'POST',
                    statusCallback: config.statusCallback || `${baseUrl}/api/v1/twilio/status`,
                    statusCallbackMethod: config.statusCallbackMethod || 'POST',
                    smsUrl: config.smsUrl || `${baseUrl}/api/v1/twilio/sms`,
                    smsMethod: config.smsMethod || 'POST',
                    smsFallbackUrl: config.smsFallbackUrl || `${baseUrl}/api/v1/twilio/sms`,
                    smsFallbackMethod: config.smsFallbackMethod || 'POST'
                };
            }

            // Get carrier adapter
            const adapter = await this.getCarrierAdapter(organizationId);

            // Configure with carrier
            const configResult = await adapter.configureNumber(numberData.phone_number, config);

            if (!configResult.success) {
                throw new Error(configResult.error || 'Configuration failed');
            }

            // Update database
            const { error: updateError } = await this.supabase
                .from('phone_numbers')
                .update({
                    configuration: config,
                    webhook_url: config.webhookUrl || config.voiceUrl || config.smsUrl
                })
                .eq('id', phoneNumberId)
                .eq('organization_id', organizationId);

            if (updateError) {
                throw new Error(`Failed to update database: ${updateError.message}`);
            }

            // Create audit log
            await this._createAuditLog(organizationId, {
                action: 'configure',
                resource_type: 'did',
                resource_id: phoneNumberId,
                details: {
                    phoneNumber: numberData.phone_number,
                    configuration: config,
                    carrier: adapter.getCarrierName()
                },
                status: 'success',
                user_id: userId
            });

            return {
                success: true,
                phoneNumber: numberData.phone_number,
                configuration: config
            };
        } catch (error) {
            console.error('DID configuration failed:', error);
            
            // Create audit log for failure
            await this._createAuditLog(organizationId, {
                action: 'configure',
                resource_type: 'did',
                resource_id: phoneNumberId,
                details: { config },
                status: 'failed',
                error_message: error.message,
                user_id: userId
            });

            throw error;
        }
    }

    /**
     * List organization's DIDs
     * @param {string} organizationId - Organization ID
     * @param {Object} filters - Optional filters
     * @returns {Promise<Array>} List of DIDs
     */
    async listOrganizationNumbers(organizationId, filters = {}) {
        try {
            let query = this.supabase
                .from('phone_numbers')
                .select('*')
                .eq('organization_id', organizationId);

            // Apply filters
            if (filters.status) {
                query = query.eq('status', filters.status);
            }
            if (filters.isActive !== undefined) {
                query = query.eq('is_active', filters.isActive);
            }
            if (filters.areaCode) {
                query = query.eq('area_code', filters.areaCode);
            }
            if (filters.numberType) {
                query = query.eq('number_type', filters.numberType);
            }

            const { data, error } = await query.order('created_at', { ascending: false });

            if (error) {
                throw new Error(`Failed to list numbers: ${error.message}`);
            }

            return data || [];
        } catch (error) {
            console.error('Failed to list organization numbers:', error);
            throw error;
        }
    }

    // Private helper methods

    /**
     * Decrypt carrier credentials
     * @private
     */
    _decryptCredentials(encryptedCredentials) {
        const decrypted = {};
        
        // Define which fields should be decrypted (both snake_case and camelCase)
        const encryptedFields = ['twilio_auth_token', 'twilio_api_secret', 'authToken', 'apiSecret'];
        
        for (const [key, value] of Object.entries(encryptedCredentials)) {
            if (encryptedFields.includes(key) && typeof value === 'string' && value.length > 0) {
                try {
                    decrypted[key] = decrypt(value);
                } catch (error) {
                    console.error(`Failed to decrypt ${key}:`, error.message);
                    // If decryption fails, use the original value
                    decrypted[key] = value;
                }
            } else {
                // Keep plain text fields as-is
                decrypted[key] = value;
            }
        }
        
        return decrypted;
    }

    /**
     * Generate search cache key
     * @private
     */
    _generateSearchCacheKey(filters, carrierName) {
        const searchString = JSON.stringify({ ...filters, carrier: carrierName });
        return crypto.createHash('sha256').update(searchString).digest('hex');
    }

    /**
     * Get cached search results
     * @private
     */
    async _getSearchCache(cacheKey) {
        try {
            const { data, error } = await this.supabase
                .from('did_search_cache')
                .select('results')
                .eq('search_hash', cacheKey)
                .gt('expires_at', new Date().toISOString())
                .single();

            if (error || !data) {
                console.log(`📋 [DIDService] No cache found or error:`, error?.message || 'No data');
                return null;
            }

            console.log(`📋 [DIDService] Raw cached data:`, JSON.stringify(data.results, null, 2));

            // Validate cached results structure
            const cachedResults = data.results;
            if (!cachedResults || typeof cachedResults.success !== 'boolean') {
                console.warn(`🗑️ [DIDService] Invalid cached data structure, clearing cache for key: ${cacheKey}`);
                // Clear invalid cache
                await this.supabase
                    .from('did_search_cache')
                    .delete()
                    .eq('search_hash', cacheKey);
                return null;
            }

            console.log(`✅ [DIDService] Valid cache found:`, {
                success: cachedResults.success,
                numbersCount: cachedResults.numbers?.length || 0,
                hasError: !!cachedResults.error
            });

            return cachedResults;
        } catch (error) {
            console.warn('Failed to get search cache:', error);
            return null;
        }
    }

    /**
     * Cache search results
     * @private
     */
    async _cacheSearchResults(cacheKey, results, carrierName) {
        try {
            const expiresAt = new Date();
            expiresAt.setMinutes(expiresAt.getMinutes() + 15); // Cache for 15 minutes

            await this.supabase
                .from('did_search_cache')
                .upsert({
                    search_hash: cacheKey,
                    carrier_id: await this._getCarrierId(carrierName),
                    search_params: {},
                    results: results,
                    expires_at: expiresAt.toISOString()
                });
        } catch (error) {
            console.warn('Failed to cache search results:', error);
        }
    }

    /**
     * Get carrier ID by name
     * @private
     */
    async _getCarrierId(carrierName) {
        const { data, error } = await this.supabase
            .from('carriers')
            .select('id')
            .eq('name', carrierName)
            .single();

        return data?.id || null;
    }

    /**
     * Check purchase quotas
     * @private
     */
    async _checkPurchaseQuotas(organizationId, phoneNumber, config) {
        // This would integrate with the quota checking function from the migration
        // For now, just a placeholder
        console.log(`Checking quotas for org ${organizationId}, number ${phoneNumber}`);
    }

    /**
     * Check organization balance
     * @private
     */
    async _checkBalance(organizationId, requiredAmount) {
        const { data, error } = await this.supabase
            .from('organization_balances')
            .select('balance')
            .eq('organization_id', organizationId)
            .single();

        if (error || !data) {
            throw new Error('Organization balance not found');
        }

        if (data.balance < requiredAmount) {
            throw new Error('Insufficient balance');
        }
    }

    /**
     * Add number to database
     * @private
     */
    async _addNumberToDatabase(organizationId, purchaseResult, carrierName, costInfo) {
        const { data, error } = await this.supabase
            .from('phone_numbers')
            .insert({
                organization_id: organizationId,
                phone_number: purchaseResult.phoneNumber,
                carrier_id: await this._getCarrierId(carrierName),
                carrier_phone_number_id: purchaseResult.carrierNumberId,
                area_code: this._extractAreaCode(purchaseResult.phoneNumber),
                number_type: costInfo.numberType || 'local',
                capabilities: purchaseResult.metadata?.capabilities || {},
                monthly_cost: costInfo.monthlyCost,
                setup_cost: costInfo.setupCost,
                currency: costInfo.currency || 'USD',
                status: 'active',
                purchased_at: new Date().toISOString(),
                is_active: true
            })
            .select()
            .single();

        if (error) {
            throw new Error(`Failed to add number to database: ${error.message}`);
        }

        return data;
    }

    /**
     * Extract area code from phone number
     * @private
     */
    _extractAreaCode(phoneNumber) {
        const normalized = phoneNumber.replace(/\D/g, '');
        if (normalized.startsWith('1') && normalized.length === 11) {
            return normalized.substring(1, 4);
        } else if (normalized.length === 10) {
            return normalized.substring(0, 3);
        }
        return null;
    }

    /**
     * Create usage record and deduct from balance
     * @private
     */
    async _createUsageRecord(organizationId, phoneNumberId, usageType, quantity, unitCost, currency) {
        try {
            // Use the BillingService to create usage record and deduct balance
            const result = await this.billingService.createUsageRecord(
                organizationId,
                phoneNumberId,
                usageType,
                quantity,
                unitCost,
                currency,
                {
                    source: 'did_purchase',
                    description: `DID ${usageType === 'setup_fee' ? 'setup fee' : 'purchase'}`
                },
                true // autoBill = true to automatically deduct from balance
            );

            if (!result.success) {
                throw new Error('Failed to create usage record and update balance');
            }

            console.log(`Successfully recorded DID ${usageType} billing: $${quantity * unitCost} for org ${organizationId}`);
            return result;
        } catch (error) {
            console.error(`Failed to create usage record for org ${organizationId}:`, error);
            throw error;
        }
    }

    /**
     * Create audit log entry
     * @private
     */
    async _createAuditLog(organizationId, logData) {
        try {
            await this.supabase
                .from('did_audit_logs')
                .insert({
                    organization_id: organizationId,
                    ...logData,
                    created_at: new Date().toISOString()
                });
        } catch (error) {
            console.error('Failed to create audit log:', error);
        }
    }
}

export default DIDService;