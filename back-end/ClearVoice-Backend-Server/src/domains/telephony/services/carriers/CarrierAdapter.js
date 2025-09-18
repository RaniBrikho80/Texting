/**
 * Abstract base class for carrier adapters
 * Defines the interface that all carrier implementations must follow
 */
class CarrierAdapter {
    constructor(credentials, config = {}) {
        if (this.constructor === CarrierAdapter) {
            throw new Error('CarrierAdapter is an abstract class and cannot be instantiated directly');
        }
        this.credentials = credentials;
        this.config = config;
    }

    // Carrier identification
    /**
     * Get the carrier name (e.g., 'twilio', 'telnyx')
     * @returns {string} Carrier name
     */
    getCarrierName() {
        throw new Error('getCarrierName() must be implemented by subclass');
    }

    /**
     * Get the human-readable carrier display name
     * @returns {string} Display name
     */
    getCarrierDisplayName() {
        throw new Error('getCarrierDisplayName() must be implemented by subclass');
    }

    // Authentication and configuration
    /**
     * Authenticate with the carrier using provided credentials
     * @param {Object} credentials - Carrier credentials
     * @returns {Promise<boolean>} Authentication success
     */
    async authenticate(credentials) {
        throw new Error('authenticate() must be implemented by subclass');
    }

    /**
     * Validate credentials without making API calls
     * @param {Object} credentials - Carrier credentials
     * @returns {Promise<boolean>} Validation success
     */
    async validateCredentials(credentials) {
        throw new Error('validateCredentials() must be implemented by subclass');
    }

    // DID search and availability
    /**
     * Search for available phone numbers
     * @param {Object} filters - Search filters
     * @param {string} [filters.country] - Country code
     * @param {string} [filters.areaCode] - Area code
     * @param {string} [filters.region] - State/region
     * @param {string} [filters.city] - City
     * @param {string} [filters.numberType] - Number type (local, toll_free, mobile)
     * @param {Object} [filters.capabilities] - Required capabilities
     * @param {number} [filters.maxResults] - Maximum results to return
     * @param {Object} [filters.priceRange] - Price range filter
     * @returns {Promise<Array>} Array of available numbers
     */
    async searchAvailableNumbers(filters) {
        throw new Error('searchAvailableNumbers() must be implemented by subclass');
    }

    /**
     * Check if a specific phone number is available
     * @param {string} phoneNumber - Phone number to check
     * @returns {Promise<boolean>} Availability status
     */
    async checkNumberAvailability(phoneNumber) {
        throw new Error('checkNumberAvailability() must be implemented by subclass');
    }

    // DID lifecycle management
    /**
     * Purchase a phone number
     * @param {string} phoneNumber - Phone number to purchase
     * @param {Object} config - Purchase configuration
     * @returns {Promise<Object>} Purchase result
     */
    async purchaseNumber(phoneNumber, config) {
        throw new Error('purchaseNumber() must be implemented by subclass');
    }

    /**
     * Release/cancel a phone number
     * @param {string} phoneNumber - Phone number to release
     * @returns {Promise<Object>} Release result
     */
    async releaseNumber(phoneNumber) {
        throw new Error('releaseNumber() must be implemented by subclass');
    }

    /**
     * Configure phone number settings
     * @param {string} phoneNumber - Phone number to configure
     * @param {Object} config - Configuration settings
     * @returns {Promise<Object>} Configuration result
     */
    async configureNumber(phoneNumber, config) {
        throw new Error('configureNumber() must be implemented by subclass');
    }

    // Information retrieval
    /**
     * Get detailed information about a phone number
     * @param {string} phoneNumber - Phone number to query
     * @returns {Promise<Object>} Number details
     */
    async getNumberDetails(phoneNumber) {
        throw new Error('getNumberDetails() must be implemented by subclass');
    }

    /**
     * Get account balance information
     * @returns {Promise<Object>} Balance information
     */
    async getAccountBalance() {
        throw new Error('getAccountBalance() must be implemented by subclass');
    }

    /**
     * List all owned phone numbers
     * @returns {Promise<Array>} Array of owned numbers
     */
    async listOwnedNumbers() {
        throw new Error('listOwnedNumbers() must be implemented by subclass');
    }

    // Webhook management
    /**
     * Setup webhook configuration
     * @param {string} webhookUrl - Webhook URL
     * @param {Array} events - Array of event types to subscribe to
     * @returns {Promise<Object>} Webhook configuration
     */
    async setupWebhook(webhookUrl, events) {
        throw new Error('setupWebhook() must be implemented by subclass');
    }

    /**
     * Verify webhook signature
     * @param {string} payload - Webhook payload
     * @param {string} signature - Webhook signature
     * @param {string} secret - Webhook secret
     * @returns {boolean} Signature validity
     */
    verifyWebhookSignature(payload, signature, secret) {
        throw new Error('verifyWebhookSignature() must be implemented by subclass');
    }

    /**
     * Parse webhook event payload
     * @param {Object} payload - Raw webhook payload
     * @returns {Object} Parsed webhook event
     */
    parseWebhookEvent(payload) {
        throw new Error('parseWebhookEvent() must be implemented by subclass');
    }

    // Cost and billing
    /**
     * Get cost information for a phone number
     * @param {string} phoneNumber - Phone number to query
     * @returns {Promise<Object>} Cost information
     */
    async getNumberCost(phoneNumber) {
        throw new Error('getNumberCost() must be implemented by subclass');
    }

    /**
     * Get billing history for a date range
     * @param {Date} startDate - Start date
     * @param {Date} endDate - End date
     * @returns {Promise<Array>} Billing records
     */
    async getBillingHistory(startDate, endDate) {
        throw new Error('getBillingHistory() must be implemented by subclass');
    }

    // Utility methods
    /**
     * Normalize phone number format
     * @param {string} phoneNumber - Phone number to normalize
     * @returns {string} Normalized phone number
     */
    normalizePhoneNumber(phoneNumber) {
        // Remove all non-digit characters except +
        let normalized = phoneNumber.replace(/[^\d+]/g, '');
        
        // Add + prefix if not present and number starts with country code
        if (!normalized.startsWith('+')) {
            if (normalized.startsWith('1') && normalized.length === 11) {
                normalized = '+' + normalized;
            } else if (normalized.length === 10) {
                normalized = '+1' + normalized;
            }
        }
        
        return normalized;
    }

    /**
     * Format error response
     * @param {Error} error - Error object
     * @param {string} operation - Operation that failed
     * @returns {Object} Formatted error response
     */
    formatError(error, operation) {
        return {
            success: false,
            error: error.message,
            operation,
            carrier: this.getCarrierName(),
            timestamp: new Date().toISOString()
        };
    }

    /**
     * Format success response
     * @param {Object} data - Response data
     * @param {string} operation - Operation that succeeded
     * @returns {Object} Formatted success response
     */
    formatSuccess(data, operation) {
        return {
            success: true,
            data,
            operation,
            carrier: this.getCarrierName(),
            timestamp: new Date().toISOString()
        };
    }
}

export default CarrierAdapter;