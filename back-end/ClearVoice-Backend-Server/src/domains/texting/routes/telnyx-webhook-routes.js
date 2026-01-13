import express from 'express';
import Telnyx from 'telnyx';
import { createClient } from '@supabase/supabase-js';
import { logInfo, logError, logWarn, logDebug } from '../../../shared/logger.js';

const supabaseUrl = process.env.SUPABASE_URL;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
const telnyxApiKey = process.env.TELNYX_API_KEY;
const telnyxPublicKey = process.env.TELNYX_PUBLIC_KEY;

const supabase = supabaseUrl && serviceRoleKey 
    ? createClient(supabaseUrl, serviceRoleKey)
    : null;

const telnyxClient = telnyxApiKey ? new Telnyx({ apiKey: telnyxApiKey }) : null;

const router = express.Router();

const validateTelnyxSignature = (req, res, next) => {
    if (!telnyxPublicKey) {
        logWarn('TelnyxWebhook', 'Public key not configured - skipping signature validation in development');
        if (process.env.APP_ENVIRONMENT === 'development') {
            return next();
        }
        logError('TelnyxWebhook', 'Public key required in production');
        return res.status(401).json({ error: 'Webhook signature validation failed' });
    }

    if (!telnyxClient) {
        logError('TelnyxWebhook', 'Telnyx client not initialized');
        return res.status(401).json({ error: 'Webhook validation unavailable' });
    }

    try {
        const signature = req.headers['telnyx-signature-ed25519'];
        const timestamp = req.headers['telnyx-timestamp'];
        
        if (!signature || !timestamp) {
            logWarn('TelnyxWebhook', 'Missing signature headers');
            return res.status(401).json({ error: 'Missing signature headers' });
        }

        const payload = JSON.stringify(req.body, null, 2);
        
        telnyxClient.webhooks.constructEvent(
            payload,
            signature,
            timestamp,
            telnyxPublicKey
        );

        logDebug('TelnyxWebhook', 'Signature validated successfully');
        next();
    } catch (error) {
        logError('TelnyxWebhook', 'Signature validation failed', { error: error.message });
        return res.status(401).json({ error: 'Invalid signature' });
    }
};

router.post('/inbound', validateTelnyxSignature, async (req, res) => {
    try {
        const event = req.body;
        
        logDebug('TelnyxWebhook', 'Inbound event received', { 
            eventType: event.data?.event_type,
            recordType: event.data?.record_type
        });

        if (event.data?.event_type !== 'message.received') {
            logDebug('TelnyxWebhook', 'Ignoring non-message event', { eventType: event.data?.event_type });
            return res.sendStatus(200);
        }

        const payload = event.data?.payload;
        if (!payload) {
            logWarn('TelnyxWebhook', 'Missing payload in event');
            return res.sendStatus(200);
        }

        const inboundMessage = {
            messageId: payload.id,
            from: payload.from?.phone_number,
            to: payload.to?.[0]?.phone_number,
            body: payload.text,
            receivedAt: payload.received_at,
            direction: 'inbound',
            provider: 'telnyx',
            mediaUrls: payload.media?.map(m => m.url) || []
        };

        logInfo('TelnyxWebhook', 'Inbound SMS received', {
            from: inboundMessage.from,
            to: inboundMessage.to,
            bodyLength: inboundMessage.body?.length
        });

        if (!supabase) {
            logError('TelnyxWebhook', 'Supabase client not initialized');
            return res.sendStatus(200);
        }

        const { data: conversation, error: convError } = await supabase
            .from('sms_conversations')
            .select('id, organization_id')
            .eq('contact_phone', inboundMessage.from)
            .single();

        if (conversation) {
            await supabase.from('sms_messages').insert({
                conversation_id: conversation.id,
                organization_id: conversation.organization_id,
                direction: 'inbound',
                body: inboundMessage.body,
                from_phone: inboundMessage.from,
                to_phone: inboundMessage.to,
                external_id: inboundMessage.messageId,
                status: 'received',
                provider: 'telnyx',
                created_at: new Date().toISOString()
            });

            await supabase
                .from('sms_conversations')
                .update({ 
                    last_message_at: new Date().toISOString(),
                    updated_at: new Date().toISOString()
                })
                .eq('id', conversation.id);

            logInfo('TelnyxWebhook', 'Message added to existing conversation', {
                conversationId: conversation.id
            });
        } else {
            logDebug('TelnyxWebhook', 'No existing conversation found', {
                contactPhone: inboundMessage.from
            });
        }

        res.sendStatus(200);

    } catch (error) {
        logError('TelnyxWebhook', 'Error processing inbound message', {
            error: error.message
        });
        res.sendStatus(500);
    }
});

router.post('/status', validateTelnyxSignature, async (req, res) => {
    try {
        const event = req.body;
        
        logDebug('TelnyxWebhook', 'Status event received', { 
            eventType: event.data?.event_type 
        });

        const validEventTypes = [
            'message.sent',
            'message.finalized', 
            'message.delivery_confirmation'
        ];

        if (!validEventTypes.includes(event.data?.event_type)) {
            return res.sendStatus(200);
        }

        const payload = event.data?.payload;
        if (!payload) {
            return res.sendStatus(200);
        }

        const messageId = payload.id;
        const recipient = payload.to?.[0];
        const status = recipient?.status;

        const statusMapping = {
            'queued': 'queued',
            'sending': 'sending', 
            'sent': 'sent',
            'delivered': 'delivered',
            'delivery_failed': 'failed',
            'delivery_unconfirmed': 'sent'
        };

        const normalizedStatus = statusMapping[status] || status;

        logInfo('TelnyxWebhook', 'Message status update', {
            messageId,
            status: normalizedStatus,
            originalStatus: status
        });

        if (!supabase) {
            logError('TelnyxWebhook', 'Supabase client not initialized');
            return res.sendStatus(200);
        }

        const { error } = await supabase
            .from('sms_messages')
            .update({ 
                status: normalizedStatus,
                updated_at: new Date().toISOString()
            })
            .eq('external_id', messageId);

        if (error) {
            logWarn('TelnyxWebhook', 'Failed to update message status', {
                messageId,
                error: error.message
            });
        }

        await supabase
            .from('sms_scheduled_leads')
            .update({ 
                status: normalizedStatus === 'delivered' ? 'sent' : 
                        normalizedStatus === 'failed' ? 'failed' : 'pending',
                sent_at: normalizedStatus === 'delivered' ? new Date().toISOString() : null,
                error_message: normalizedStatus === 'failed' ? (recipient?.errors?.[0]?.title || 'Delivery failed') : null
            })
            .eq('message_sid', messageId);

        res.sendStatus(200);

    } catch (error) {
        logError('TelnyxWebhook', 'Error processing status update', {
            error: error.message
        });
        res.sendStatus(500);
    }
});

export default router;
