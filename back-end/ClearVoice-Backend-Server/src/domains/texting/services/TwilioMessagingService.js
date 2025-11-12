import twilio from 'twilio';
import { getTwilioClientForOrganization } from '../../telephony/services/dids.js';
import { logInfo, logError, logWarn, logDebug } from '../../../shared/logger.js';

class TwilioMessagingService {
    constructor() {
        this.twilioAccountSid = process.env.TWILIO_MASTER_ACCOUNT_SID;
        this.twilioAuthToken = process.env.TWILIO_MASTER_AUTH_TOKEN;
        
        if (this.twilioAccountSid && this.twilioAuthToken) {
            this.masterClient = twilio(this.twilioAccountSid, this.twilioAuthToken);
        } else {
            logWarn('TwilioMessaging', 'Master Twilio credentials not configured');
        }
    }

    async sendSMS({ organizationId, messagingServiceSid, toPhone, body, fromPhone = null }) {
        try {
            logDebug('TwilioMessaging', 'Sending SMS', {
                organizationId,
                toPhone,
                bodyLength: body.length,
                usingMessagingService: !!messagingServiceSid
            });

            const twilioClient = await getTwilioClientForOrganization(organizationId);

            const messageParams = {
                to: toPhone,
                body
            };

            if (messagingServiceSid) {
                messageParams.messagingServiceSid = messagingServiceSid;
            } else if (fromPhone) {
                messageParams.from = fromPhone;
            } else {
                throw new Error('Either messagingServiceSid or fromPhone must be provided');
            }

            const message = await twilioClient.messages.create(messageParams);

            logInfo('TwilioMessaging', 'SMS sent successfully', {
                messageSid: message.sid,
                status: message.status,
                toPhone
            });

            return {
                success: true,
                messageSid: message.sid,
                status: message.status,
                dateCreated: message.dateCreated,
                dateSent: message.dateSent,
                errorCode: message.errorCode,
                errorMessage: message.errorMessage
            };

        } catch (error) {
            logError('TwilioMessaging', 'Failed to send SMS', {
                error: error.message,
                code: error.code,
                toPhone
            });
            
            return {
                success: false,
                error: error.message,
                errorCode: error.code,
                status: 'failed'
            };
        }
    }

    async getDeliveryStatus(organizationId, messageSid) {
        try {
            const twilioClient = await getTwilioClientForOrganization(organizationId);
            const message = await twilioClient.messages(messageSid).fetch();

            return {
                sid: message.sid,
                status: message.status,
                dateCreated: message.dateCreated,
                dateSent: message.dateSent,
                dateUpdated: message.dateUpdated,
                errorCode: message.errorCode,
                errorMessage: message.errorMessage,
                from: message.from,
                to: message.to,
                body: message.body
            };

        } catch (error) {
            logError('TwilioMessaging', 'Failed to get delivery status', {
                error: error.message,
                messageSid
            });
            return null;
        }
    }

    async createMessagingService(organizationId, friendlyName, a2pCampaignSid = null) {
        try {
            logDebug('TwilioMessaging', 'Creating Messaging Service', {
                organizationId,
                friendlyName
            });

            const twilioClient = await getTwilioClientForOrganization(organizationId);

            const params = {
                friendlyName
            };

            if (a2pCampaignSid) {
                params.usecase = a2pCampaignSid;
            }

            const service = await twilioClient.messaging.v1.services.create(params);

            logInfo('TwilioMessaging', 'Messaging Service created', {
                serviceSid: service.sid,
                friendlyName
            });

            return {
                success: true,
                serviceSid: service.sid,
                friendlyName: service.friendlyName,
                dateCreated: service.dateCreated
            };

        } catch (error) {
            logError('TwilioMessaging', 'Failed to create Messaging Service', {
                error: error.message,
                organizationId
            });
            throw error;
        }
    }

    async assignPhoneNumbers(organizationId, messagingServiceSid, phoneNumbers) {
        try {
            logDebug('TwilioMessaging', 'Assigning phone numbers to Messaging Service', {
                serviceSid: messagingServiceSid,
                count: phoneNumbers.length
            });

            const twilioClient = await getTwilioClientForOrganization(organizationId);

            const results = [];

            for (const phoneNumber of phoneNumbers) {
                try {
                    const phoneNumberInstance = await twilioClient.messaging.v1
                        .services(messagingServiceSid)
                        .phoneNumbers
                        .create({ phoneNumberSid: phoneNumber });

                    results.push({
                        phoneNumber: phoneNumberInstance.phoneNumber,
                        sid: phoneNumberInstance.sid,
                        success: true
                    });

                } catch (error) {
                    logWarn('TwilioMessaging', 'Failed to assign phone number', {
                        phoneNumber,
                        error: error.message
                    });

                    results.push({
                        phoneNumber,
                        success: false,
                        error: error.message
                    });
                }
            }

            logInfo('TwilioMessaging', 'Phone numbers assigned', {
                total: phoneNumbers.length,
                successful: results.filter(r => r.success).length
            });

            return results;

        } catch (error) {
            logError('TwilioMessaging', 'Failed to assign phone numbers', {
                error: error.message,
                serviceSid: messagingServiceSid
            });
            throw error;
        }
    }

    async enableAdvancedOptOut(organizationId, messagingServiceSid) {
        try {
            const twilioClient = await getTwilioClientForOrganization(organizationId);

            const service = await twilioClient.messaging.v1
                .services(messagingServiceSid)
                .update({
                    inboundRequestUrl: '',
                    inboundMethod: 'POST',
                    statusCallback: '',
                    useInboundWebhookOnNumber: false,
                    usecase: '',
                    validityPeriod: 14400,
                    areaCodeGeomatch: true,
                    mmsConverter: true,
                    smartEncoding: true,
                    stickySender: true,
                    fallbackToLongCode: true
                });

            logInfo('TwilioMessaging', 'Advanced Opt-Out enabled', {
                serviceSid: messagingServiceSid
            });

            return {
                success: true,
                serviceSid: service.sid
            };

        } catch (error) {
            logError('TwilioMessaging', 'Failed to enable Advanced Opt-Out', {
                error: error.message,
                serviceSid: messagingServiceSid
            });
            throw error;
        }
    }

    async getMessagingService(organizationId, messagingServiceSid) {
        try {
            const twilioClient = await getTwilioClientForOrganization(organizationId);

            const service = await twilioClient.messaging.v1
                .services(messagingServiceSid)
                .fetch();

            return {
                sid: service.sid,
                friendlyName: service.friendlyName,
                dateCreated: service.dateCreated,
                inboundRequestUrl: service.inboundRequestUrl,
                statusCallback: service.statusCallback
            };

        } catch (error) {
            logError('TwilioMessaging', 'Failed to get Messaging Service', {
                error: error.message,
                serviceSid: messagingServiceSid
            });
            return null;
        }
    }

    validateTwilioSignature(signature, url, params) {
        if (!this.twilioAuthToken) {
            logWarn('TwilioMessaging', 'Cannot validate signature - auth token not configured');
            return false;
        }

        return twilio.validateRequest(
            this.twilioAuthToken,
            signature,
            url,
            params
        );
    }
}

export default new TwilioMessagingService();
