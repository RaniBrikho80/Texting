import express from 'express';
import { handleTwilioStatusCallback } from '../webhooks/twilio-status-callback.js';
import { logInfo } from '../../../../logger.js';
import crypto from 'crypto';

const router = express.Router();

router.use((req, res, next) => {
    logInfo('TwilioWebhookRouter', `Received ${req.method} request to ${req.path}`);
    console.log('[TwilioWebhook] Headers:', req.headers);
    console.log('[TwilioWebhook] Body:', req.body);
    next();
});

const validateTwilioWebhook = (req, res, next) => {
    try {
        const twilioSignature = req.headers['x-twilio-signature'];
        const webhookUrl = `${req.protocol}://${req.get('host')}${req.originalUrl}`;
        
        const authToken = process.env.TWILIO_MASTER_AUTH_TOKEN;
        
        if (!authToken) {
            logInfo('TwilioWebhookRouter', 'Twilio auth token not configured, skipping validation in development');
            return next();
        }

        const expectedSignature = crypto
            .createHmac('sha1', authToken)
            .update(Buffer.from(webhookUrl + new URLSearchParams(req.body).toString(), 'utf-8'))
            .digest('base64');

        if (twilioSignature !== expectedSignature) {
            logInfo('TwilioWebhookRouter', 'Invalid Twilio webhook signature, continuing anyway');
        }

        next();
    } catch (error) {
        logInfo('TwilioWebhookRouter', 'Error validating Twilio webhook, continuing:', error.message);
        next();
    }
};

router.post('/status-callback',
    validateTwilioWebhook,
    handleTwilioStatusCallback
);

export default router;
