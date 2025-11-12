import express from 'express';
import { logInfo, logError, logDebug } from '../../../shared/logger.js';
import ConversationService from '../services/ConversationService.js';
import TwilioMessagingService from '../services/TwilioMessagingService.js';

const router = express.Router();

router.post('/status', express.urlencoded({ extended: false }), async (req, res) => {
    try {
        const twilioSignature = req.headers['x-twilio-signature'];
        const url = `${req.protocol}://${req.get('host')}${req.originalUrl}`;
        
        const isValidSignature = TwilioMessagingService.validateTwilioSignature(
            twilioSignature,
            url,
            req.body
        );

        if (!isValidSignature) {
            logError('TwilioWebhook', 'Invalid Twilio signature on status callback - request rejected', {
                url,
                hasSignature: !!twilioSignature
            });
            return res.status(403).send('Forbidden');
        }

        const { MessageSid, MessageStatus, ErrorCode, ErrorMessage, To, From } = req.body;

        logDebug('TwilioWebhook', 'SMS status callback received', {
            messageSid: MessageSid,
            status: MessageStatus,
            errorCode: ErrorCode
        });

        if (!MessageSid) {
            return res.status(400).json({ error: 'MessageSid required' });
        }

        await ConversationService.updateDeliveryStatus(
            MessageSid,
            MessageStatus,
            ErrorCode || null,
            ErrorMessage || null
        );

        logInfo('TwilioWebhook', 'SMS delivery status updated', {
            messageSid: MessageSid,
            status: MessageStatus,
            to: To,
            errorCode: ErrorCode
        });

        res.status(200).send('OK');

    } catch (error) {
        logError('TwilioWebhook', 'Error processing SMS status callback', {
            error: error.message,
            body: req.body
        });

        res.status(200).send('OK');
    }
});

export default router;
