const { createClient } = require('@supabase/supabase-js');
const carrierFactory = require('./carriers/CarrierFactory');
const { encrypt, decrypt } = require('../../shared/encryption.js');

/**
 * Carrier Service - Manages carrier configurations and adapter operations
 * Handles carrier setup, credential management, and multi-carrier operations
 */
class CarrierService {
    constructor() {
        // Validate required environment variables
        const supabaseUrl = process.env.SUPABASE_URL;
        const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
        
        if (!supabaseUrl || !serviceRoleKey) {
            throw new Error('SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set in environment variables');
        }
        
        // Initialize Supabase client with service role key for backend operations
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
        
        // Cache for carrier adapters
        this.adapterCache = new Map();
    }

    /**
     * Get all available carriers
     * @returns {Promise<Array>} List of available carriers
     */
    async getAvailableCarriers() {
        try {
            const { data, error } = await this.supabase
                .from('carriers')
                .select('*')
                .eq('is_active', true)
                .order('display_name');

            if (error) {
                throw new Error(`Failed to get carriers: ${error.message}`);
            }

            return data || [];
        } catch (error) {
            console.error('Failed to get available carriers:', error);
            throw error;
        }
    }

    /**
     * Get carrier by name
     * @param {string} carrierName - Carrier name
     * @returns {Promise<Object>} Carrier information
     */
    async getCarrierByName(carrierName) {
        try {
            const { data, error } = await this.supabase
                .from('carriers')
                .select('*')
                .eq('name', carrierName)
                .eq('is_active', true)
                .single();

            if (error) {
                throw new Error(`Failed to get carrier: ${error.message}`);
            }

            return data;
        } catch (error) {
            console.error(`Failed to get carrier ${carrierName}:`, error);
            throw error;
        }
    }

    /**
     * Setup carrier configuration for organization
     * @param {string} organizationId - Organization ID
     * @param {string} carrierName - Carrier name
     * @param {Object} credentials - Carrier credentials
     * @param {Object} configuration - Additional configuration
     * @param {boolean} isPrimary - Whether this is the primary carrier
     * @param {string} userId - User setting up the carrier
     * @returns {Promise<Object>} Setup result
     */
    async setupCarrierForOrganization(organizationId, carrierName, credentials, configuration = {}, isPrimary = false, userId = null) {
        try {
            // Get carrier information
            const carrier = await this.getCarrierByName(carrierName);
            if (!carrier) {
                throw new Error(`Carrier ${carrierName} not found`);
            }

            // Validate credentials
            const isValid = await carrierFactory.validateCredentials(carrierName, credentials);
            if (!isValid) {
                throw new Error('Invalid carrier credentials');
            }

            // Test connection
            const connectionTest = await carrierFactory.testConnection(carrierName, credentials);
            if (!connectionTest.success) {
                throw new Error(`Connection test failed: ${connectionTest.error}`);
            }

            // Encrypt credentials
            const encryptedCredentials = this._encryptCredentials(credentials);

            // If this is set as primary, unset other primary carriers
            if (isPrimary) {
                await this.supabase
                    .from('organization_carrier_configs')
                    .update({ is_primary: false })
                    .eq('organization_id', organizationId);
            }

            // Insert or update carrier configuration
            const { data, error } = await this.supabase
                .from('organization_carrier_configs')
                .upsert({
                    organization_id: organizationId,
                    carrier_id: carrier.id,
                    credentials: encryptedCredentials,
                    configuration: configuration,
                    is_primary: isPrimary,
                    is_active: true,
                    created_by: userId,
                    updated_by: userId
                })
                .select()
                .single();

            if (error) {
                throw new Error(`Failed to setup carrier: ${error.message}`);
            }

            // Clear adapter cache for this organization
            this._clearAdapterCache(organizationId);

            console.log(`Successfully setup ${carrierName} for organization ${organizationId}`);
            return {
                success: true,
                configId: data.id,
                carrier: carrierName,
                isPrimary,
                connectionTest: connectionTest.details
            };
        } catch (error) {
            console.error(`Failed to setup carrier for organization ${organizationId}:`, error);
            throw error;
        }
    }

    /**
     * Update carrier configuration
     * @param {string} organizationId - Organization ID
     * @param {string} carrierName - Carrier name
     * @param {Object} updates - Configuration updates
     * @param {string} userId - User making the update
     * @returns {Promise<Object>} Update result
     */
    async updateCarrierConfiguration(organizationId, carrierName, updates, userId = null) {
        try {
            // Get current configuration
            const { data: currentConfig, error: fetchError } = await this.supabase
                .from('organization_carrier_configs')
                .select(`
                    *,
                    carriers (name)
                `)
                .eq('organization_id', organizationId)
                .eq('carriers.name', carrierName)
                .single();

            if (fetchError || !currentConfig) {
                throw new Error('Carrier configuration not found');
            }

            const updateData = {
                updated_by: userId,
                updated_at: new Date().toISOString()
            };

            // Handle credential updates
            if (updates.credentials) {
                // Validate new credentials
                const isValid = await carrierFactory.validateCredentials(carrierName, updates.credentials);
                if (!isValid) {
                    throw new Error('Invalid carrier credentials');
                }

                // Test connection with new credentials
                const connectionTest = await carrierFactory.testConnection(carrierName, updates.credentials);
                if (!connectionTest.success) {
                    throw new Error(`Connection test failed: ${connectionTest.error}`);
                }

                updateData.credentials = this._encryptCredentials(updates.credentials);
            }

            // Handle configuration updates
            if (updates.configuration) {
                updateData.configuration = {
                    ...currentConfig.configuration,
                    ...updates.configuration
                };
            }

            // Handle primary status updates
            if (updates.isPrimary !== undefined) {
                if (updates.isPrimary) {
                    // Unset other primary carriers
                    await this.supabase
                        .from('organization_carrier_configs')
                        .update({ is_primary: false })
                        .eq('organization_id', organizationId);
                }
                updateData.is_primary = updates.isPrimary;
            }

            // Handle active status updates
            if (updates.isActive !== undefined) {
                updateData.is_active = updates.isActive;
            }

            // Update configuration
            const { data, error } = await this.supabase
                .from('organization_carrier_configs')
                .update(updateData)
                .eq('id', currentConfig.id)
                .select()
                .single();

            if (error) {
                throw new Error(`Failed to update carrier configuration: ${error.message}`);
            }

            // Clear adapter cache for this organization
            this._clearAdapterCache(organizationId);

            console.log(`Successfully updated ${carrierName} configuration for organization ${organizationId}`);
            return {
                success: true,
                configId: data.id,
                carrier: carrierName,
                updates: Object.keys(updateData)
            };
        } catch (error) {
            console.error(`Failed to update carrier configuration for organization ${organizationId}:`, error);
            throw error;
        }
    }

    /**
     * Remove carrier configuration
     * @param {string} organizationId - Organization ID
     * @param {string} carrierName - Carrier name
     * @param {string} userId - User removing the configuration
     * @returns {Promise<Object>} Removal result
     */
    async removeCarrierConfiguration(organizationId, carrierName, userId = null) {
        try {
            // Check if carrier has active DIDs
            const { data: activeDIDs, error: didsError } = await this.supabase
                .from('phone_numbers')
                .select('id')
                .eq('organization_id', organizationId)
                .eq('is_active', true)
                .limit(1);

            if (didsError) {
                throw new Error(`Failed to check active DIDs: ${didsError.message}`);
            }

            if (activeDIDs && activeDIDs.length > 0) {
                throw new Error('Cannot remove carrier configuration while active DIDs exist');
            }

            // Soft delete the configuration
            const { data, error } = await this.supabase
                .from('organization_carrier_configs')
                .update({
                    is_active: false,
                    updated_by: userId,
                    updated_at: new Date().toISOString()
                })
                .eq('organization_id', organizationId)
                .eq('carriers.name', carrierName)
                .select()
                .single();

            if (error) {
                throw new Error(`Failed to remove carrier configuration: ${error.message}`);
            }

            // Clear adapter cache for this organization
            this._clearAdapterCache(organizationId);

            console.log(`Successfully removed ${carrierName} configuration for organization ${organizationId}`);
            return {
                success: true,
                carrier: carrierName,
                organizationId
            };
        } catch (error) {
            console.error(`Failed to remove carrier configuration for organization ${organizationId}:`, error);
            throw error;
        }
    }

    /**
     * Get organization carrier configurations
     * @param {string} organizationId - Organization ID
     * @param {boolean} activeOnly - Whether to return only active configurations
     * @returns {Promise<Array>} Carrier configurations
     */
    async getOrganizationCarriers(organizationId, activeOnly = true) {
        try {
            let query = this.supabase
                .from('organization_carrier_configs')
                .select(`
                    *,
                    carriers (
                        id,
                        name,
                        display_name,
                        adapter_class,
                        capabilities,
                        supported_countries,
                        supported_number_types
                    )
                `)
                .eq('organization_id', organizationId);

            if (activeOnly) {
                query = query.eq('is_active', true);
            }

            const { data, error } = await query.order('is_primary', { ascending: false });

            if (error) {
                throw new Error(`Failed to get organization carriers: ${error.message}`);
            }

            // Decrypt credentials for each configuration
            return (data || []).map(config => ({
                ...config,
                credentials: this._decryptCredentials(config.credentials)
            }));
        } catch (error) {
            console.error(`Failed to get organization carriers for ${organizationId}:`, error);
            throw error;
        }
    }

    /**
     * Get primary carrier for organization
     * @param {string} organizationId - Organization ID
     * @returns {Promise<Object>} Primary carrier configuration
     */
    async getPrimaryCarrier(organizationId) {
        try {
            const { data, error } = await this.supabase
                .from('organization_carrier_configs')
                .select(`
                    *,
                    carriers (
                        id,
                        name,
                        display_name,
                        adapter_class,
                        capabilities,
                        supported_countries,
                        supported_number_types
                    )
                `)
                .eq('organization_id', organizationId)
                .eq('is_primary', true)
                .eq('is_active', true)
                .single();

            if (error && error.code !== 'PGRST116') { // Not found error
                throw new Error(`Failed to get primary carrier: ${error.message}`);
            }

            if (!data) {
                // If no primary carrier, get the first active one
                const carriers = await this.getOrganizationCarriers(organizationId);
                return carriers.length > 0 ? carriers[0] : null;
            }

            return {
                ...data,
                credentials: this._decryptCredentials(data.credentials)
            };
        } catch (error) {
            console.error(`Failed to get primary carrier for organization ${organizationId}:`, error);
            throw error;
        }
    }

    /**
     * Test carrier connection
     * @param {string} organizationId - Organization ID
     * @param {string} carrierName - Carrier name (optional, uses primary if not specified)
     * @returns {Promise<Object>} Connection test result
     */
    async testCarrierConnection(organizationId, carrierName = null) {
        try {
            let carrierConfig;
            
            if (carrierName) {
                const configs = await this.getOrganizationCarriers(organizationId);
                carrierConfig = configs.find(c => c.carriers.name === carrierName);
            } else {
                carrierConfig = await this.getPrimaryCarrier(organizationId);
            }

            if (!carrierConfig) {
                throw new Error('Carrier configuration not found');
            }

            const testResult = await carrierFactory.testConnection(
                carrierConfig.carriers.name,
                carrierConfig.credentials
            );

            return {
                ...testResult,
                carrier: carrierConfig.carriers.name,
                organizationId
            };
        } catch (error) {
            console.error(`Failed to test carrier connection for organization ${organizationId}:`, error);
            throw error;
        }
    }

    /**
     * Get carrier adapter for organization
     * @param {string} organizationId - Organization ID
     * @param {string} carrierName - Carrier name (optional, uses primary if not specified)
     * @returns {Promise<Object>} Carrier adapter instance
     */
    async getCarrierAdapter(organizationId, carrierName = null) {
        try {
            const cacheKey = `${organizationId}-${carrierName || 'primary'}`;
            
            // Return cached adapter if available
            if (this.adapterCache.has(cacheKey)) {
                return this.adapterCache.get(cacheKey);
            }

            let carrierConfig;
            
            if (carrierName) {
                const configs = await this.getOrganizationCarriers(organizationId);
                carrierConfig = configs.find(c => c.carriers.name === carrierName);
            } else {
                carrierConfig = await this.getPrimaryCarrier(organizationId);
            }

            if (!carrierConfig) {
                throw new Error('Carrier configuration not found');
            }

            // Create adapter
            const adapter = carrierFactory.createAdapterFromConfig(
                carrierConfig.carriers,
                carrierConfig.credentials,
                carrierConfig.configuration || {}
            );

            // Cache adapter
            this.adapterCache.set(cacheKey, adapter);

            return adapter;
        } catch (error) {
            console.error(`Failed to get carrier adapter for organization ${organizationId}:`, error);
            throw error;
        }
    }

    /**
     * Sync carrier account information
     * @param {string} organizationId - Organization ID
     * @param {string} carrierName - Carrier name (optional, syncs all if not specified)
     * @returns {Promise<Object>} Sync result
     */
    async syncCarrierAccount(organizationId, carrierName = null) {
        try {
            const configs = carrierName 
                ? (await this.getOrganizationCarriers(organizationId)).filter(c => c.carriers.name === carrierName)
                : await this.getOrganizationCarriers(organizationId);

            const syncResults = [];

            for (const config of configs) {
                try {
                    const adapter = carrierFactory.createAdapterFromConfig(
                        config.carriers,
                        config.credentials,
                        config.configuration || {}
                    );

                    // Get account balance
                    const balance = await adapter.getAccountBalance();
                    
                    // Get owned numbers
                    const ownedNumbers = await adapter.listOwnedNumbers();

                    // Update configuration with sync timestamp
                    await this.supabase
                        .from('organization_carrier_configs')
                        .update({
                            last_sync_at: new Date().toISOString(),
                            sync_data: {
                                balance,
                                ownedNumbersCount: ownedNumbers.length,
                                lastSyncTimestamp: new Date().toISOString()
                            }
                        })
                        .eq('id', config.id);

                    syncResults.push({
                        carrier: config.carriers.name,
                        success: true,
                        balance,
                        ownedNumbersCount: ownedNumbers.length
                    });

                } catch (error) {
                    syncResults.push({
                        carrier: config.carriers.name,
                        success: false,
                        error: error.message
                    });
                }
            }

            return {
                organizationId,
                syncResults,
                timestamp: new Date().toISOString()
            };
        } catch (error) {
            console.error(`Failed to sync carrier account for organization ${organizationId}:`, error);
            throw error;
        }
    }

    // Private helper methods

    /**
     * Encrypt carrier credentials
     * @private
     */
    _encryptCredentials(credentials) {
        const encrypted = {};
        
        for (const [key, value] of Object.entries(credentials)) {
            if (typeof value === 'string' && value.length > 0) {
                encrypted[key] = encrypt(value);
            } else {
                encrypted[key] = value;
            }
        }
        
        return encrypted;
    }

    /**
     * Decrypt carrier credentials
     * @private
     */
    _decryptCredentials(encryptedCredentials) {
        const decrypted = {};
        
        for (const [key, value] of Object.entries(encryptedCredentials)) {
            if (typeof value === 'string' && value.length > 0) {
                try {
                    decrypted[key] = decrypt(value);
                } catch (error) {
                    // If decryption fails, assume it's not encrypted
                    decrypted[key] = value;
                }
            } else {
                decrypted[key] = value;
            }
        }
        
        return decrypted;
    }

    /**
     * Clear adapter cache for organization
     * @private
     */
    _clearAdapterCache(organizationId) {
        const keysToDelete = [];
        for (const key of this.adapterCache.keys()) {
            if (key.startsWith(`${organizationId}-`)) {
                keysToDelete.push(key);
            }
        }
        keysToDelete.forEach(key => this.adapterCache.delete(key));
    }
}

module.exports = CarrierService;