import Telnyx from 'telnyx';
import { createClient } from '@supabase/supabase-js';
import MessagingProvider from './MessagingProvider.js';
import { logInfo, logError, logWarn, logDebug } from '../../../shared/logger.js';

const supabaseUrl = process.env.SUPABASE_URL;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

const supabase = supabaseUrl && serviceRoleKey 
    ? createClient(supabaseUrl, serviceRoleKey)
    : null;

class TelnyxMessagingService extends MessagingProvider {
    constructor() {
        super('TelnyxMessaging');
        this.apiKey = process.env.TELNYX_API_KEY;
        
        if (this.apiKey) {
            this.client = new Telnyx({ apiKey: this.apiKey });
            logInfo('TelnyxMessaging', 'Telnyx client initialized successfully');
        } else {
            logWarn('TelnyxMessaging', 'Telnyx API key not configured');
            this.client = null;
        }
    }

    async getClientForOrganization(organizationId) {
        if (!organizationId) {
            return this.client;
        }

        try {
            const { data: orgSettings, error } = await supabase
                .from('organization_sms_settings')
                .select('telnyx_api_key, telnyx_messaging_profile_id')
                .eq('organization_id', organizationId)
                .single();

            if (error || !orgSettings?.telnyx_api_key) {
                logDebug('TelnyxMessaging', 'Using master Telnyx credentials for org', { organizationId });
                return this.client;
            }

            return new Telnyx({ apiKey: orgSettings.telnyx_api_key });
        } catch (err) {
            logWarn('TelnyxMessaging', 'Failed to get org-specific client, using master', { 
                organizationId, 
                error: err.message 
            });
            return this.client;
        }
    }

    async lookupMessagingProfileForNumber(phoneNumber) {
        try {
            if (!supabase) return null;
            
            const normalizedPhone = this._normalizePhoneNumber(phoneNumber);
            if (!normalizedPhone) return null;

            const { data: phoneData, error } = await supabase
                .from('phone_numbers')
                .select(`
                    telnyx_messaging_profile_id,
                    telnyx_messaging_profiles (
                        profile_id,
                        profile_name,
                        status
                    )
                `)
                .or(`phone_number.eq.${normalizedPhone},phone_number.eq.${phoneNumber}`)
                .single();

            if (error || !phoneData?.telnyx_messaging_profile_id) {
                logDebug('TelnyxMessaging', 'No messaging profile found for number', { phoneNumber });
                return null;
            }

            const profile = phoneData.telnyx_messaging_profiles;
            if (profile && profile.status === 'approved') {
                logDebug('TelnyxMessaging', 'Found messaging profile for number', { 
                    phoneNumber, 
                    profileId: profile.profile_id 
                });
                return profile;
            }

            return null;
        } catch (err) {
            logWarn('TelnyxMessaging', 'Error looking up messaging profile', { 
                phoneNumber, 
                error: err.message 
            });
            return null;
        }
    }

    _normalizePhoneNumber(phone) {
        if (!phone) return null;
        const cleaned = phone.replace(/\D/g, '');
        if (cleaned.length === 10) return `+1${cleaned}`;
        if (cleaned.length === 11 && cleaned.startsWith('1')) return `+${cleaned}`;
        if (phone.startsWith('+')) return phone;
        return null;
    }

    async sendSMS({ organizationId, toPhone, body, fromPhone, messagingProfileId }) {
        try {
            if (!this.client && !this.apiKey) {
                throw new Error('Telnyx API key not configured');
            }

            let resolvedMessagingProfileId = messagingProfileId;
            if (fromPhone && !resolvedMessagingProfileId) {
                const profile = await this.lookupMessagingProfileForNumber(fromPhone);
                if (profile) {
                    resolvedMessagingProfileId = profile.profile_id;
                    logDebug('TelnyxMessaging', 'Auto-resolved messaging profile from fromPhone', {
                        fromPhone,
                        profileId: resolvedMessagingProfileId
                    });
                }
            }

            logDebug('TelnyxMessaging', 'Sending SMS', {
                organizationId,
                toPhone,
                bodyLength: body.length,
                hasMessagingProfile: !!resolvedMessagingProfileId
            });

            const client = await this.getClientForOrganization(organizationId);

            const messageParams = {
                to: toPhone,
                text: body
            };

            if (fromPhone) {
                messageParams.from = fromPhone;
            }

            if (resolvedMessagingProfileId) {
                messageParams.messaging_profile_id = resolvedMessagingProfileId;
            }

            const response = await client.messages.create(messageParams);
            const message = response.data;

            logInfo('TelnyxMessaging', 'SMS sent successfully', {
                messageId: message.id,
                status: message.to?.[0]?.status,
                toPhone
            });

            return {
                success: true,
                messageId: message.id,
                messageSid: message.id,
                status: message.to?.[0]?.status || 'queued',
                provider: 'telnyx',
                dateCreated: message.created_at,
                from: message.from?.phone_number,
                to: message.to?.[0]?.phone_number
            };

        } catch (error) {
            logError('TelnyxMessaging', 'Failed to send SMS', {
                error: error.message,
                code: error.code,
                toPhone
            });
            
            return {
                success: false,
                error: error.message,
                errorCode: error.code,
                status: 'failed',
                provider: 'telnyx'
            };
        }
    }

    async getDeliveryStatus(organizationId, messageId) {
        try {
            const client = await this.getClientForOrganization(organizationId);
            const response = await client.messages.retrieve(messageId);
            const message = response.data;

            return {
                id: message.id,
                messageId: message.id,
                status: this.normalizeDeliveryStatus(message.to?.[0]?.status),
                dateCreated: message.created_at,
                dateSent: message.sent_at,
                dateUpdated: message.updated_at,
                errorCode: message.errors?.[0]?.code,
                errorMessage: message.errors?.[0]?.title,
                from: message.from?.phone_number,
                to: message.to?.[0]?.phone_number,
                body: message.text,
                provider: 'telnyx'
            };

        } catch (error) {
            logError('TelnyxMessaging', 'Failed to get delivery status', {
                error: error.message,
                messageId
            });
            return null;
        }
    }

    async createMessagingProfile(organizationId, name, webhookUrl = null) {
        try {
            logDebug('TelnyxMessaging', 'Creating Messaging Profile', {
                organizationId,
                name
            });

            const client = await this.getClientForOrganization(organizationId);

            const profileParams = {
                name
            };

            if (webhookUrl) {
                profileParams.webhook_url = webhookUrl;
                profileParams.webhook_api_version = '2';
            }

            const response = await client.messagingProfiles.create(profileParams);
            const profile = response.data;

            logInfo('TelnyxMessaging', 'Messaging Profile created', {
                profileId: profile.id,
                name: profile.name
            });

            return {
                success: true,
                profileId: profile.id,
                serviceSid: profile.id,
                friendlyName: profile.name,
                dateCreated: profile.created_at,
                provider: 'telnyx'
            };

        } catch (error) {
            logError('TelnyxMessaging', 'Failed to create Messaging Profile', {
                error: error.message,
                organizationId
            });
            throw error;
        }
    }

    async assignPhoneNumbers(organizationId, profileId, phoneNumberIds) {
        try {
            logDebug('TelnyxMessaging', 'Assigning phone numbers to Messaging Profile', {
                profileId,
                count: phoneNumberIds.length
            });

            const client = await this.getClientForOrganization(organizationId);
            const results = [];

            for (const phoneNumberId of phoneNumberIds) {
                try {
                    await client.phoneNumbers.update(phoneNumberId, {
                        messaging_profile_id: profileId
                    });

                    results.push({
                        phoneNumberId,
                        success: true,
                        provider: 'telnyx'
                    });

                } catch (error) {
                    logWarn('TelnyxMessaging', 'Failed to assign phone number', {
                        phoneNumberId,
                        error: error.message
                    });

                    results.push({
                        phoneNumberId,
                        success: false,
                        error: error.message,
                        provider: 'telnyx'
                    });
                }
            }

            logInfo('TelnyxMessaging', 'Phone numbers assigned', {
                total: phoneNumberIds.length,
                successful: results.filter(r => r.success).length
            });

            return results;

        } catch (error) {
            logError('TelnyxMessaging', 'Failed to assign phone numbers', {
                error: error.message,
                profileId
            });
            throw error;
        }
    }

    async getMessagingProfile(organizationId, profileId) {
        try {
            const client = await this.getClientForOrganization(organizationId);
            const response = await client.messagingProfiles.retrieve(profileId);
            const profile = response.data;

            return {
                id: profile.id,
                sid: profile.id,
                friendlyName: profile.name,
                dateCreated: profile.created_at,
                dateUpdated: profile.updated_at,
                webhookUrl: profile.webhook_url,
                enabled: profile.enabled,
                provider: 'telnyx'
            };

        } catch (error) {
            logError('TelnyxMessaging', 'Failed to get Messaging Profile', {
                error: error.message,
                profileId
            });
            return null;
        }
    }

    async listPhoneNumbers(organizationId, messagingProfileId = null) {
        try {
            const client = await this.getClientForOrganization(organizationId);
            
            const params = {};
            if (messagingProfileId) {
                params.filter = { messaging_profile_id: messagingProfileId };
            }

            const response = await client.phoneNumbers.list(params);

            return response.data.map(number => ({
                id: number.id,
                phoneNumber: number.phone_number,
                messagingProfileId: number.messaging_profile_id,
                status: number.status,
                provider: 'telnyx'
            }));

        } catch (error) {
            logError('TelnyxMessaging', 'Failed to list phone numbers', {
                error: error.message
            });
            return [];
        }
    }

    validateWebhookSignature(signature, payload, signingSecret) {
        if (!signingSecret) {
            logWarn('TelnyxMessaging', 'Cannot validate webhook - signing secret not configured');
            return false;
        }

        try {
            const crypto = require('crypto');
            const timestamp = signature.split(',')[0]?.split('=')[1];
            const receivedSignature = signature.split(',')[1]?.split('=')[1];

            if (!timestamp || !receivedSignature) {
                return false;
            }

            const signedPayload = `${timestamp}|${JSON.stringify(payload)}`;
            const expectedSignature = crypto
                .createHmac('sha256', signingSecret)
                .update(signedPayload)
                .digest('base64');

            return crypto.timingSafeEqual(
                Buffer.from(receivedSignature),
                Buffer.from(expectedSignature)
            );
        } catch (error) {
            logError('TelnyxMessaging', 'Webhook signature validation error', { error: error.message });
            return false;
        }
    }
}

export default new TelnyxMessagingService();
