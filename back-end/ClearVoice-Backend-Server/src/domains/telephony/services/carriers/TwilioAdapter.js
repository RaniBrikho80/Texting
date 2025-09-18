import CarrierAdapter from './CarrierAdapter.js';
import twilio from 'twilio';
import crypto from 'crypto';

/**
 * Twilio carrier adapter implementation
 * Implements the CarrierAdapter interface for Twilio services
 */
class TwilioAdapter extends CarrierAdapter {
    constructor(credentials, config = {}, supabase = null) {
        super(credentials, config);
        this.client = null;
        this.supabase = supabase;
        this.accountSid = credentials.accountSid || credentials.twilio_account_sid;
        this.authToken = credentials.authToken || credentials.twilio_auth_token;
        this.apiKey = credentials.apiKey || credentials.twilio_api_key;
        this.apiSecret = credentials.apiSecret || credentials.twilio_api_secret;
    }

    /**
     * Initialize Twilio client
     * @private
     */
    _initializeClient() {
        if (!this.client) {
            if (this.apiKey && this.apiSecret) {
                // Use API Key authentication (preferred)
                this.client = twilio(this.apiKey, this.apiSecret, {
                    accountSid: this.accountSid
                });
            } else if (this.accountSid && this.authToken) {
                // Use Account SID and Auth Token
                this.client = twilio(this.accountSid, this.authToken);
            } else {
                throw new Error('Invalid Twilio credentials provided');
            }
        }
        return this.client;
    }

    /**
     * Build Twilio search parameters from filters
     * @private
     */
    _buildTwilioSearchParams(filters) {
        const country = filters.country || 'US';
        const baseParams = {
            limit: filters.maxResults || 20
        };

        if (filters.areaCode) {
            baseParams.areaCode = filters.areaCode;
        }
        if (filters.region) {
            baseParams.region = filters.region;
        }
        if (filters.city) {
            baseParams.locality = filters.city;
        }
        if (filters.contains) {
            baseParams.contains = filters.contains;
        }

        return {
            country,
            local: baseParams,
            tollFree: { ...baseParams },
            mobile: { ...baseParams }
        };
    }

    /**
     * Format Twilio number to standard format
     * @private
     */
    _formatTwilioNumber(twilioNumber, numberType) {
        return {
            phoneNumber: twilioNumber.phoneNumber,
            friendlyName: twilioNumber.friendlyName,
            country: twilioNumber.isoCountry || 'US',
            region: twilioNumber.region || 'US',
            city: twilioNumber.locality || null,
            areaCode: this._extractAreaCode(twilioNumber.phoneNumber),
            numberType: numberType,
            capabilities: {
                voice: twilioNumber.capabilities?.voice || true,
                sms: twilioNumber.capabilities?.sms || true,
                mms: twilioNumber.capabilities?.mms || true
            },
            pricing: {
                setupCost: 0, // Twilio typically doesn't charge setup fees
                monthlyCost: this._getEstimatedMonthlyCost(numberType),
                currency: 'USD'
            },
            metadata: {
                lata: twilioNumber.lata || null,
                rateCenter: twilioNumber.rateCenter || null,
                latitude: twilioNumber.latitude || '0.000000',
                longitude: twilioNumber.longitude || '0.000000'
            }
        };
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
     * Get estimated monthly cost based on number type
     * @private
     */
    _getEstimatedMonthlyCost(numberType) {
        switch (numberType) {
            case 'toll_free':
                return 2.00;
            case 'mobile':
                return 1.50;
            case 'local':
            default:
                return 1.00;
        }
    }

    /**
     * Determine Twilio event type from webhook payload
     * @private
     */
    _determineTwilioEventType(payload) {
        if (payload.MessageSid) {
            return 'message.received';
        } else if (payload.CallSid) {
            return 'call.received';
        } else if (payload.AccountSid) {
            return 'account.updated';
        }
        return 'unknown';
    }

    // Carrier identification
    getCarrierName() {
        return 'twilio';
    }

    getCarrierDisplayName() {
        return 'Twilio';
    }

    // Authentication and configuration
    async authenticate(credentials) {
        try {
            // Update credentials
            this.accountSid = credentials.accountSid || credentials.twilio_account_sid;
            this.authToken = credentials.authToken || credentials.twilio_auth_token;
            this.apiKey = credentials.apiKey || credentials.twilio_api_key;
            this.apiSecret = credentials.apiSecret || credentials.twilio_api_secret;
            this.client = null; // Reset client to force re-initialization

            const client = this._initializeClient();
            
            // Test authentication by fetching account info
            await client.api.accounts(this.accountSid).fetch();
            return true;
        } catch (error) {
            console.error('Twilio authentication failed:', error);
            return false;
        }
    }

    async validateCredentials(credentials) {
        // Basic validation without API calls
        const hasApiKey = credentials.apiKey && credentials.apiSecret && credentials.accountSid;
        const hasAuthToken = credentials.accountSid && credentials.authToken;
        
        return hasApiKey || hasAuthToken;
    }

    // DID search and availability
    async searchAvailableNumbers(filters) {
        try {
            const client = this._initializeClient();
            const searchParams = this._buildTwilioSearchParams(filters);
            
            let availableNumbers = [];
            
            // Search local numbers
            if (!filters.numberType || filters.numberType === 'local') {
                const localNumbers = await client.availablePhoneNumbers(searchParams.country)
                    .local.list(searchParams.local);
                availableNumbers = availableNumbers.concat(
                    localNumbers.map(num => this._formatTwilioNumber(num, 'local'))
                );
            }
            
            // Search toll-free numbers
            if (!filters.numberType || filters.numberType === 'toll_free') {
                const tollFreeNumbers = await client.availablePhoneNumbers(searchParams.country)
                    .tollFree.list(searchParams.tollFree);
                availableNumbers = availableNumbers.concat(
                    tollFreeNumbers.map(num => this._formatTwilioNumber(num, 'toll_free'))
                );
            }
            
            // Search mobile numbers (if supported)
            if (filters.numberType === 'mobile') {
                try {
                    const mobileNumbers = await client.availablePhoneNumbers(searchParams.country)
                        .mobile.list(searchParams.mobile);
                    availableNumbers = availableNumbers.concat(
                        mobileNumbers.map(num => this._formatTwilioNumber(num, 'mobile'))
                    );
                } catch (error) {
                    // Mobile numbers might not be available in all countries
                    console.warn('Mobile numbers not available for country:', searchParams.country);
                }
            }
            
            // Apply additional filtering and limit results
            if (filters.maxResults) {
                availableNumbers = availableNumbers.slice(0, filters.maxResults);
            }
            
            return {
                success: true,
                numbers: availableNumbers,
                error: null
            };
        } catch (error) {
            console.error('Twilio number search failed:', error);
            return {
                success: false,
                numbers: [],
                error: error.message
            };
        }
    }

    async checkNumberAvailability(phoneNumber) {
        try {
            const normalizedNumber = this.normalizePhoneNumber(phoneNumber);
            const searchResult = await this.searchAvailableNumbers({
                contains: normalizedNumber.replace('+', ''),
                maxResults: 1
            });
            
            // Handle the new response format
            if (searchResult.success && searchResult.numbers) {
                return searchResult.numbers.some(num => num.phoneNumber === normalizedNumber);
            }
            return false;
        } catch (error) {
            console.error('Twilio number availability check failed:', error);
            return false;
        }
    }

    // DID lifecycle management
    async purchaseNumber(phoneNumber, config = {}) {
        try {
            const client = this._initializeClient();
            const normalizedNumber = this.normalizePhoneNumber(phoneNumber);
            
            const purchaseParams = {
                phoneNumber: normalizedNumber,
                ...config
            };
            
            // If organization_id is provided and no voiceApplicationSid is set,
            // try to get the organization's TwiML app SID
            if (config.organization_id && !purchaseParams.voiceApplicationSid) {
                try {
                    const { data: orgData, error } = await this.supabase
                        .from('organizations')
                        .select('twiml_app_sid')
                        .eq('id', config.organization_id)
                        .single();
                    
                    if (!error && orgData && orgData.twiml_app_sid) {
                        purchaseParams.voiceApplicationSid = orgData.twiml_app_sid;
                        console.log(`Using organization TwiML App SID: ${orgData.twiml_app_sid} for number ${normalizedNumber}`);
                    }
                } catch (twimlError) {
                    console.warn(`Could not fetch TwiML App SID for org ${config.organization_id}:`, twimlError);
                    // Continue without TwiML app - can be configured later
                }
            }
            
            const purchasedNumber = await client.incomingPhoneNumbers.create(purchaseParams);
            
            return {
                success: true,
                phoneNumber: purchasedNumber.phoneNumber,
                carrierNumberId: purchasedNumber.sid,
                costs: {
                    setupCost: 0, // Twilio doesn't charge setup fees for most numbers
                    monthlyCost: this._getEstimatedMonthlyCost(config.numberType || 'local'),
                    currency: 'USD'
                },
                metadata: {
                    sid: purchasedNumber.sid,
                    accountSid: purchasedNumber.accountSid,
                    friendlyName: purchasedNumber.friendlyName,
                    capabilities: {
                        voice: purchasedNumber.capabilities.voice,
                        sms: purchasedNumber.capabilities.sms,
                        mms: purchasedNumber.capabilities.mms
                    }
                }
            };
        } catch (error) {
            console.error('Twilio number purchase failed:', error);
            return {
                success: false,
                phoneNumber,
                error: error.message
            };
        }
    }

    async releaseNumber(phoneNumber) {
        try {
            const client = this._initializeClient();
            const normalizedNumber = this.normalizePhoneNumber(phoneNumber);
            
            // Find the number by phone number
            const numbers = await client.incomingPhoneNumbers.list({
                phoneNumber: normalizedNumber,
                limit: 1
            });
            
            if (numbers.length === 0) {
                throw new Error('Phone number not found in account');
            }
            
            // Release the number
            await client.incomingPhoneNumbers(numbers[0].sid).remove();
            
            return {
                success: true,
                phoneNumber: normalizedNumber,
                carrierNumberId: numbers[0].sid
            };
        } catch (error) {
            console.error('Twilio number release failed:', error);
            return {
                success: false,
                phoneNumber,
                error: error.message
            };
        }
    }

    async configureNumber(phoneNumber, config) {
        try {
            const client = this._initializeClient();
            const normalizedNumber = this.normalizePhoneNumber(phoneNumber);
            
            // Find the number by phone number
            const numbers = await client.incomingPhoneNumbers.list({
                phoneNumber: normalizedNumber,
                limit: 1
            });
            
            if (numbers.length === 0) {
                throw new Error('Phone number not found in account');
            }
            
            // Update the number configuration
            const updatedNumber = await client.incomingPhoneNumbers(numbers[0].sid)
                .update(config);
            
            return {
                success: true,
                phoneNumber: updatedNumber.phoneNumber,
                carrierNumberId: updatedNumber.sid,
                configuration: config
            };
        } catch (error) {
            console.error('Twilio number configuration failed:', error);
            return {
                success: false,
                phoneNumber,
                error: error.message
            };
        }
    }

    // Information retrieval
    async getNumberDetails(phoneNumber) {
        try {
            const client = this._initializeClient();
            const normalizedNumber = this.normalizePhoneNumber(phoneNumber);
            
            const numbers = await client.incomingPhoneNumbers.list({
                phoneNumber: normalizedNumber,
                limit: 1
            });
            
            if (numbers.length === 0) {
                throw new Error('Phone number not found in account');
            }
            
            const number = numbers[0];
            return {
                phoneNumber: number.phoneNumber,
                carrierNumberId: number.sid,
                friendlyName: number.friendlyName,
                capabilities: {
                    voice: number.capabilities.voice,
                    sms: number.capabilities.sms,
                    mms: number.capabilities.mms
                },
                configuration: {
                    voiceUrl: number.voiceUrl,
                    voiceMethod: number.voiceMethod,
                    smsUrl: number.smsUrl,
                    smsMethod: number.smsMethod,
                    voiceApplicationSid: number.voiceApplicationSid
                },
                status: 'active',
                dateCreated: number.dateCreated,
                dateUpdated: number.dateUpdated
            };
        } catch (error) {
            console.error('Twilio number details fetch failed:', error);
            throw new Error(`Failed to get number details: ${error.message}`);
        }
    }

    async getAccountBalance() {
        try {
            const client = this._initializeClient();
            const account = await client.api.accounts(this.accountSid).fetch();
            
            return {
                balance: parseFloat(account.balance),
                currency: 'USD',
                status: account.status
            };
        } catch (error) {
            console.error('Twilio account balance fetch failed:', error);
            throw new Error(`Failed to get account balance: ${error.message}`);
        }
    }

    async listOwnedNumbers() {
        try {
            const client = this._initializeClient();
            const numbers = await client.incomingPhoneNumbers.list();
            
            return numbers.map(number => ({
                phoneNumber: number.phoneNumber,
                carrierNumberId: number.sid,
                friendlyName: number.friendlyName,
                capabilities: {
                    voice: number.capabilities.voice,
                    sms: number.capabilities.sms,
                    mms: number.capabilities.mms
                },
                dateCreated: number.dateCreated
            }));
        } catch (error) {
            console.error('Twilio owned numbers list failed:', error);
            throw new Error(`Failed to list owned numbers: ${error.message}`);
        }
    }

    // Webhook management
    async setupWebhook(webhookUrl, events) {
        // Twilio doesn't have a centralized webhook setup like some other carriers
        // Webhooks are configured per phone number
        return {
            success: true,
            webhookUrl,
            events,
            note: 'Twilio webhooks are configured per phone number during purchase or configuration'
        };
    }

    verifyWebhookSignature(payload, signature, secret) {
        try {
            return twilio.validateRequest(secret, payload, signature);
        } catch (error) {
            console.error('Twilio webhook signature verification failed:', error);
            return false;
        }
    }

    parseWebhookEvent(payload) {
        // Parse Twilio webhook payload
        const eventType = this._determineTwilioEventType(payload);
        
        return {
            eventType,
            phoneNumber: payload.To || payload.From,
            carrierEventId: payload.MessageSid || payload.CallSid,
            timestamp: new Date().toISOString(),
            rawPayload: payload
        };
    }

    // Cost and billing
    async getNumberCost(phoneNumber) {
        // Twilio pricing is generally standard
        const areaCode = this._extractAreaCode(phoneNumber);
        let numberType = 'local';
        
        // Determine number type based on area code patterns
        if (phoneNumber.match(/^\+1(800|833|844|855|866|877|888)/)) {
            numberType = 'toll_free';
        }
        
        return {
            setupCost: 0,
            monthlyCost: this._getEstimatedMonthlyCost(numberType),
            currency: 'USD',
            note: 'Actual costs may vary by number type and region'
        };
    }

    async getBillingHistory(startDate, endDate) {
        try {
            const client = this._initializeClient();
            const usage = await client.usage.records.list({
                startDate: startDate,
                endDate: endDate
            });
            
            return usage.map(record => ({
                date: record.startDate,
                category: record.category,
                description: record.description,
                usage: record.usage,
                usageUnit: record.usageUnit,
                price: parseFloat(record.price),
                priceUnit: record.priceUnit
            }));
        } catch (error) {
            console.error('Twilio billing history fetch failed:', error);
            throw new Error(`Failed to get billing history: ${error.message}`);
        }
    }
}

export default TwilioAdapter;