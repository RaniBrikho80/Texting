import express from 'express';
import twilio from 'twilio';
import { logInfo, logError, logWarn, logDebug } from '../../../shared/logger.js';
import ConversationService from '../services/ConversationService.js';
import TextingBrainService from '../services/TextingBrainService.js';
import DNCService from '../services/DNCService.js';
import MessageQueueService from '../services/MessageQueueService.js';
import TwilioMessagingService from '../services/TwilioMessagingService.js';
import InterestedReplyScheduler from '../services/InterestedReplyScheduler.js';

const router = express.Router();
const MessagingResponse = twilio.twiml.MessagingResponse;

router.post('/inbound', express.urlencoded({ extended: false }), async (req, res) => {
    try {
        const twilioSignature = req.headers['x-twilio-signature'];
        const url = `${req.protocol}://${req.get('host')}${req.originalUrl}`;
        
        const isValidSignature = TwilioMessagingService.validateTwilioSignature(
            twilioSignature,
            url,
            req.body
        );

        if (!isValidSignature) {
            logError('TwilioWebhook', 'Invalid Twilio signature - request rejected', {
                url,
                hasSignature: !!twilioSignature
            });
            return res.status(403).send('Forbidden');
        }

        const { From, To, Body, MessageSid, MessagingServiceSid } = req.body;

        logInfo('TwilioWebhook', 'Inbound SMS received', {
            from: From,
            to: To,
            messageSid: MessageSid,
            bodyPreview: Body ? Body.substring(0, 50) : ''
        });

        const conversation = await ConversationService.findByPhoneAndDID(From, To);

        if (!conversation) {
            logWarn('TwilioWebhook', 'No conversation found for inbound SMS', {
                from: From
            });

            const twiml = new MessagingResponse();
            return res.type('text/xml').send(twiml.toString());
        }

        const message = await ConversationService.addMessage(
            conversation.id,
            'inbound',
            Body,
            {
                fromPhone: From,
                toPhone: To,
                twilioSid: MessageSid,
                deliveryStatus: 'delivered'
            }
        );

        logDebug('TwilioWebhook', 'Inbound message saved', {
            conversationId: conversation.id,
            messageId: message.id
        });

        const recentMessages = await ConversationService.getRecentMessages(conversation.id, 3);

        const classification = await TextingBrainService.classifyInboundReply({
            messageText: Body,
            conversationHistory: recentMessages
        });

        logInfo('TwilioWebhook', 'Reply classified', {
            conversationId: conversation.id,
            classification: classification.classification,
            confidence: classification.confidence
        });

        await ConversationService.updateClassification(
            conversation.id,
            classification.classification,
            classification.confidence,
            classification.suggestedFollowup
        );

        await ConversationService.supabase
            .from('texting_messages')
            .update({
                classification: classification.classification,
                classification_confidence: classification.confidence
            })
            .eq('id', message.id);

        if (classification.classification === 'INTERESTED') {
            await handleInterestedReply(conversation);

        } else if (classification.classification === 'STOP') {
            await DNCService.handleStopReply(conversation.id, Body);

        } else if (classification.classification === 'HELP') {
            await DNCService.handleHelpReply(conversation.id);

        } else if (classification.classification === 'NOT_INTERESTED') {
            await ConversationService.supabase
                .from('texting_conversations')
                .update({ status: 'not_interested' })
                .eq('id', conversation.id);

        } else if (classification.classification === 'UNKNOWN' && classification.suggestedFollowup) {
            await MessageQueueService.enqueueMessage(
                conversation.organization_id,
                conversation.id,
                classification.suggestedFollowup,
                { priority: 6 }
            );
        }

        const twiml = new MessagingResponse();
        res.type('text/xml').send(twiml.toString());

    } catch (error) {
        logError('TwilioWebhook', 'Error processing inbound SMS', {
            error: error.message,
            stack: error.stack,
            body: req.body
        });

        const twiml = new MessagingResponse();
        res.type('text/xml').send(twiml.toString());
    }
});

async function handleInterestedReply(conversation) {
    try {
        logInfo('TwilioWebhook', 'Handling interested reply - scheduling call', {
            conversationId: conversation.id,
            campaignId: conversation.campaign_id
        });

        await ConversationService.markAsInterested(conversation.id);

        const result = await InterestedReplyScheduler.scheduleCall(conversation);

        if (result.success) {
            logInfo('TwilioWebhook', '✅ Call successfully scheduled for interested reply', {
                conversationId: conversation.id,
                callRequestId: result.callRequestId,
                scheduledFor: result.scheduledFor,
                campaignId: result.campaignId
            });
        } else {
            logWarn('TwilioWebhook', `⚠️ Call not scheduled: ${result.reason}`, {
                conversationId: conversation.id,
                reason: result.reason,
                error: result.error
            });
        }

    } catch (error) {
        logError('TwilioWebhook', 'Failed to handle interested reply', {
            error: error.message,
            stack: error.stack,
            conversationId: conversation.id
        });
    }
}

export default router;
