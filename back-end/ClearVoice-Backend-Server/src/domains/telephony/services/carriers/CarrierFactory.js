import TwilioAdapter from './TwilioAdapter.js';

/**
 * Factory class for creating carrier adapter instances
 * Manages the creation and configuration of different carrier adapters
 */
class CarrierFactory {
    constructor(supabase = null) {
        // Registry of available carrier adapters
        this.adapters = new Map();
        this.supabase = supabase;
        this._registerDefaultAdapters();
    }

    /**
     * Register default carrier adapters
     * @private
     */
    _registerDefaultAdapters() {
        this.adapters.set('twilio', TwilioAdapter);
        this.adapters.set('TwilioAdapter', TwilioAdapter);
        
        // Future adapters can be registered here
        // this.adapters.set('telnyx', TelnyxAdapter);
        // this.adapters.set('plivo', PlivoAdapter);
    }

    /**
     * Register a new carrier adapter
     * @param {string} name - Carrier name or adapter class name
     * @param {class} AdapterClass - Adapter class constructor
     */
    registerAdapter(name, AdapterClass) {
        if (typeof AdapterClass !== 'function') {
            throw new Error('Adapter must be a constructor function');
        }
        this.adapters.set(name.toLowerCase(), AdapterClass);
        this.adapters.set(AdapterClass.name, AdapterClass);
    }

    /**
     * Create a carrier adapter instance
     * @param {string} carrierName - Name of the carrier or adapter class
     * @param {Object} credentials - Carrier credentials
     * @param {Object} config - Additional configuration
     * @returns {CarrierAdapter} Carrier adapter instance
     */
    createAdapter(carrierName, credentials, config = {}) {
        if (!carrierName) {
            throw new Error('Carrier name is required');
        }

        if (!credentials) {
            throw new Error('Credentials are required');
        }

        const normalizedName = carrierName.toLowerCase();
        const AdapterClass = this.adapters.get(normalizedName) || this.adapters.get(carrierName);

        if (!AdapterClass) {
            throw new Error(`Unsupported carrier: ${carrierName}. Available carriers: ${this.getAvailableCarriers().join(', ')}`);
        }

        try {
            return new AdapterClass(credentials, config, this.supabase);
        } catch (error) {
            throw new Error(`Failed to create ${carrierName} adapter: ${error.message}`);
        }
    }

    /**
     * Create adapter from carrier configuration
     * @param {Object} carrierConfig - Carrier configuration object
     * @param {string} carrierConfig.name - Carrier name
     * @param {string} carrierConfig.adapter_class - Adapter class name
     * @param {Object} credentials - Decrypted credentials
     * @param {Object} config - Additional configuration
     * @returns {CarrierAdapter} Carrier adapter instance
     */
    createAdapterFromConfig(carrierConfig, credentials, config = {}) {
        if (!carrierConfig) {
            throw new Error('Carrier configuration is required');
        }

        const adapterName = carrierConfig.adapter_class || carrierConfig.name;
        
        // Merge carrier config with provided config
        const mergedConfig = {
            ...config,
            carrierConfig: carrierConfig
        };

        return this.createAdapter(adapterName, credentials, mergedConfig);
    }

    /**
     * Get list of available carrier names
     * @returns {Array<string>} Array of carrier names
     */
    getAvailableCarriers() {
        const carriers = new Set();
        for (const [name, AdapterClass] of this.adapters) {
            // Only include lowercase names (carrier names, not class names)
            if (name === name.toLowerCase()) {
                carriers.add(name);
            }
        }
        return Array.from(carriers);
    }

    /**
     * Check if a carrier is supported
     * @param {string} carrierName - Carrier name to check
     * @returns {boolean} Whether the carrier is supported
     */
    isCarrierSupported(carrierName) {
        if (!carrierName) return false;
        const normalizedName = carrierName.toLowerCase();
        return this.adapters.has(normalizedName) || this.adapters.has(carrierName);
    }

    /**
     * Get adapter class for a carrier
     * @param {string} carrierName - Carrier name
     * @returns {class|null} Adapter class or null if not found
     */
    getAdapterClass(carrierName) {
        if (!carrierName) return null;
        const normalizedName = carrierName.toLowerCase();
        return this.adapters.get(normalizedName) || this.adapters.get(carrierName) || null;
    }

    /**
     * Validate carrier credentials without creating an adapter
     * @param {string} carrierName - Carrier name
     * @param {Object} credentials - Credentials to validate
     * @returns {Promise<boolean>} Validation result
     */
    async validateCredentials(carrierName, credentials) {
        try {
            const adapter = this.createAdapter(carrierName, credentials);
            return await adapter.validateCredentials(credentials);
        } catch (error) {
            console.error(`Credential validation failed for ${carrierName}:`, error);
            return false;
        }
    }

    /**
     * Test carrier connection
     * @param {string} carrierName - Carrier name
     * @param {Object} credentials - Credentials to test
     * @returns {Promise<Object>} Test result with success status and details
     */
    async testConnection(carrierName, credentials) {
        const result = {
            success: false,
            carrier: carrierName,
            timestamp: new Date().toISOString(),
            error: null,
            details: {}
        };

        try {
            const adapter = this.createAdapter(carrierName, credentials);
            
            // Test authentication
            const authSuccess = await adapter.authenticate(credentials);
            if (!authSuccess) {
                result.error = 'Authentication failed';
                return result;
            }

            // Test basic functionality
            try {
                const balance = await adapter.getAccountBalance();
                result.details.balance = balance;
            } catch (error) {
                result.details.balanceError = error.message;
            }

            try {
                const numbers = await adapter.listOwnedNumbers();
                result.details.ownedNumbersCount = numbers.length;
            } catch (error) {
                result.details.numbersError = error.message;
            }

            result.success = true;
            return result;
        } catch (error) {
            result.error = error.message;
            return result;
        }
    }

    /**
     * Create multiple adapters for different carriers
     * @param {Array} carrierConfigs - Array of carrier configurations
     * @returns {Map} Map of carrier name to adapter instance
     */
    createMultipleAdapters(carrierConfigs) {
        const adapters = new Map();
        const errors = [];

        for (const config of carrierConfigs) {
            try {
                const adapter = this.createAdapterFromConfig(
                    config.carrier,
                    config.credentials,
                    config.config
                );
                adapters.set(config.carrier.name, adapter);
            } catch (error) {
                errors.push({
                    carrier: config.carrier.name,
                    error: error.message
                });
            }
        }

        if (errors.length > 0) {
            console.warn('Some carrier adapters failed to initialize:', errors);
        }

        return adapters;
    }
}

// Export singleton instance
const carrierFactory = new CarrierFactory();

export default carrierFactory;