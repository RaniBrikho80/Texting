import { logInfo, logError, logWarn, logDebug } from '../../../shared/logger.js';

class MessagingProvider {
    constructor(providerName) {
        this.providerName = providerName;
    }

    async sendSMS({ organizationId, toPhone, body, fromPhone, messagingProfileId }) {
        throw new Error(`${this.providerName}: sendSMS not implemented`);
    }

    async getDeliveryStatus(organizationId, messageId) {
        throw new Error(`${this.providerName}: getDeliveryStatus not implemented`);
    }

    async createMessagingProfile(organizationId, name, webhookUrl = null) {
        throw new Error(`${this.providerName}: createMessagingProfile not implemented`);
    }

    async assignPhoneNumbers(organizationId, profileId, phoneNumbers) {
        throw new Error(`${this.providerName}: assignPhoneNumbers not implemented`);
    }

    async getMessagingProfile(organizationId, profileId) {
        throw new Error(`${this.providerName}: getMessagingProfile not implemented`);
    }

    validateWebhookSignature(signature, url, params) {
        logWarn(this.providerName, 'Webhook signature validation not implemented');
        return false;
    }

    normalizeMessageResponse(response) {
        return {
            success: true,
            messageId: response.id || response.sid,
            status: response.status,
            provider: this.providerName,
            dateCreated: response.dateCreated || response.created_at,
            dateSent: response.dateSent || response.sent_at,
            errorCode: response.errorCode || response.error_code,
            errorMessage: response.errorMessage || response.error_message
        };
    }

    normalizeDeliveryStatus(status) {
        const statusMap = {
            'queued': 'queued',
            'sending': 'sending',
            'sent': 'sent',
            'delivered': 'delivered',
            'undelivered': 'failed',
            'failed': 'failed',
            'delivery_failed': 'failed',
            'delivery_unconfirmed': 'sent'
        };
        return statusMap[status?.toLowerCase()] || status;
    }
}

export default MessagingProvider;
