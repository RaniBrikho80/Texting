import { createClient } from '@supabase/supabase-js';
import { logInfo, logError, logWarn, logDebug } from '../../../shared/logger.js';
import TwilioMessagingService from './TwilioMessagingService.js';
import ConversationService from './ConversationService.js';
import DNCService from './DNCService.js';

class MessageQueueService {
    constructor() {
        const supabaseUrl = process.env.SUPABASE_URL;
        const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

        if (!supabaseUrl || !serviceRoleKey) {
            throw new Error('SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set');
        }

        this.supabase = createClient(supabaseUrl, serviceRoleKey, {
            auth: {
                autoRefreshToken: false,
                persistSession: false
            }
        });

        this.twilioMessaging = TwilioMessagingService;
        this.conversationService = ConversationService;
        this.dncService = DNCService;

        this.lockTimeout = 5 * 60 * 1000;
        this.workerInstance = `worker-${process.pid}-${Date.now()}`;
    }

    async enqueueMessage(organizationId, conversationId, messageBody, options = {}) {
        try {
            const {
                priority = 5,
                earliestSendAt = null,
                maxAttempts = 3
            } = options;

            logDebug('MessageQueue', 'Enqueueing message', {
                organizationId,
                conversationId,
                priority,
                bodyLength: messageBody.length
            });

            const { data: a2pReg, error: a2pError } = await this.supabase
                .from('texting_a2p_registrations')
                .select('texting_enabled, messaging_service_sid')
                .eq('organization_id', organizationId)
                .single();

            if (a2pError || !a2pReg || !a2pReg.texting_enabled || !a2pReg.messaging_service_sid) {
                logWarn('MessageQueue', 'Cannot enqueue - A2P not approved or messaging service missing', {
                    organizationId,
                    textingEnabled: a2pReg?.texting_enabled,
                    hasMessagingService: !!a2pReg?.messaging_service_sid
                });
                return {
                    success: false,
                    reason: 'texting_not_enabled_or_no_messaging_service'
                };
            }

            const conversation = await this.supabase
                .from('texting_conversations')
                .select('external_phone, status')
                .eq('id', conversationId)
                .single();

            if (!conversation.data) {
                throw new Error(`Conversation ${conversationId} not found`);
            }

            const isOnDNC = await this.dncService.isOnDNC(organizationId, conversation.data.external_phone);
            if (isOnDNC) {
                logWarn('MessageQueue', 'Cannot enqueue - phone on DNC', {
                    organizationId,
                    phone: conversation.data.external_phone
                });
                return {
                    success: false,
                    reason: 'phone_on_dnc'
                };
            }

            const message = await this.conversationService.addMessage(
                conversationId,
                'outbound',
                messageBody,
                { deliveryStatus: 'queued' }
            );

            const queueEntry = {
                organization_id: organizationId,
                conversation_id: conversationId,
                message_id: message.id,
                priority,
                earliest_send_at: earliestSendAt || new Date().toISOString(),
                max_attempts: maxAttempts,
                status: 'pending'
            };

            const { data: queued, error } = await this.supabase
                .from('texting_message_queue')
                .insert(queueEntry)
                .select()
                .single();

            if (error) {
                throw error;
            }

            logInfo('MessageQueue', 'Message enqueued', {
                queueId: queued.id,
                messageId: message.id,
                priority
            });

            return {
                success: true,
                queueId: queued.id,
                messageId: message.id
            };

        } catch (error) {
            logError('MessageQueue', 'Failed to enqueue message', {
                error: error.message,
                organizationId,
                conversationId
            });
            throw error;
        }
    }

    async processQueue(organizationId, batchSize = 10) {
        try {
            logDebug('MessageQueue', 'Processing queue', {
                organizationId,
                batchSize
            });

            const { data: a2pReg } = await this.supabase
                .from('texting_a2p_registrations')
                .select('texting_enabled, throughput_messages_per_second, messaging_service_sid')
                .eq('organization_id', organizationId)
                .single();

            if (!a2pReg || !a2pReg.texting_enabled) {
                logWarn('MessageQueue', 'Texting not enabled for org', {
                    organizationId
                });
                return { processed: 0, reason: 'texting_not_enabled' };
            }

            const rateLimit = a2pReg.throughput_messages_per_second || 1;
            const messagingServiceSid = a2pReg.messaging_service_sid;

            const lockExpiry = new Date(Date.now() + this.lockTimeout).toISOString();

            const { data: pendingMessages, error } = await this.supabase
                .from('texting_message_queue')
                .select('*, conversation:texting_conversations(external_phone, organization_id)')
                .eq('organization_id', organizationId)
                .eq('status', 'pending')
                .lte('earliest_send_at', new Date().toISOString())
                .or(`locked_at.is.null,lock_expires_at.lt.${new Date().toISOString()}`)
                .order('priority', { ascending: false })
                .order('earliest_send_at', { ascending: true })
                .limit(batchSize);

            if (error) {
                throw error;
            }

            if (!pendingMessages || pendingMessages.length === 0) {
                logDebug('MessageQueue', 'No pending messages to process', {
                    organizationId
                });
                return { processed: 0 };
            }

            logInfo('MessageQueue', 'Processing batch', {
                organizationId,
                count: pendingMessages.length,
                rateLimit
            });

            let processed = 0;

            for (const queueEntry of pendingMessages) {
                try {
                    await this.supabase
                        .from('texting_message_queue')
                        .update({
                            status: 'processing',
                            locked_by: this.workerInstance,
                            locked_at: new Date().toISOString(),
                            lock_expires_at: lockExpiry
                        })
                        .eq('id', queueEntry.id)
                        .eq('status', 'pending');

                    const { data: message } = await this.supabase
                        .from('texting_messages')
                        .select('body')
                        .eq('id', queueEntry.message_id)
                        .single();

                    if (!message) {
                        throw new Error(`Message ${queueEntry.message_id} not found`);
                    }

                    const sendResult = await this.twilioMessaging.sendSMS({
                        organizationId,
                        messagingServiceSid,
                        toPhone: queueEntry.conversation.external_phone,
                        body: message.body
                    });

                    if (sendResult.success) {
                        await this.conversationService.updateDeliveryStatus(
                            sendResult.messageSid,
                            sendResult.status
                        );

                        await this.supabase
                            .from('texting_messages')
                            .update({
                                twilio_message_sid: sendResult.messageSid,
                                delivery_status: sendResult.status,
                                sent_at: new Date().toISOString()
                            })
                            .eq('id', queueEntry.message_id);

                        await this.supabase
                            .from('texting_message_queue')
                            .update({
                                status: 'sent',
                                processed_at: new Date().toISOString()
                            })
                            .eq('id', queueEntry.id);

                        processed++;

                    } else {
                        const newAttempts = queueEntry.attempts + 1;

                        if (newAttempts >= queueEntry.max_attempts) {
                            await this.supabase
                                .from('texting_message_queue')
                                .update({
                                    status: 'failed',
                                    last_error: sendResult.error,
                                    processed_at: new Date().toISOString()
                                })
                                .eq('id', queueEntry.id);

                            await this.conversationService.updateDeliveryStatus(
                                queueEntry.message_id,
                                'failed',
                                sendResult.errorCode,
                                sendResult.error
                            );

                        } else {
                            const nextAttemptTime = new Date(Date.now() + Math.pow(2, newAttempts) * 60000);

                            await this.supabase
                                .from('texting_message_queue')
                                .update({
                                    status: 'pending',
                                    attempts: newAttempts,
                                    last_attempt_at: new Date().toISOString(),
                                    last_error: sendResult.error,
                                    earliest_send_at: nextAttemptTime.toISOString(),
                                    locked_by: null,
                                    locked_at: null,
                                    lock_expires_at: null
                                })
                                .eq('id', queueEntry.id);

                            logWarn('MessageQueue', 'Message send failed, retrying', {
                                queueId: queueEntry.id,
                                attempts: newAttempts,
                                nextAttempt: nextAttemptTime
                            });
                        }
                    }

                    const delayMs = (1000 / rateLimit) * 1.1;
                    await new Promise(resolve => setTimeout(resolve, delayMs));

                } catch (error) {
                    logError('MessageQueue', 'Error processing queue entry', {
                        error: error.message,
                        queueId: queueEntry.id
                    });

                    await this.supabase
                        .from('texting_message_queue')
                        .update({
                            status: 'pending',
                            locked_by: null,
                            locked_at: null,
                            lock_expires_at: null,
                            last_error: error.message
                        })
                        .eq('id', queueEntry.id);
                }
            }

            logInfo('MessageQueue', 'Batch processing complete', {
                organizationId,
                processed,
                total: pendingMessages.length
            });

            return { processed, total: pendingMessages.length };

        } catch (error) {
            logError('MessageQueue', 'Failed to process queue', {
                error: error.message,
                organizationId
            });
            throw error;
        }
    }

    async getQueueStatus(organizationId) {
        try {
            const { data, error } = await this.supabase
                .from('texting_message_queue')
                .select('status')
                .eq('organization_id', organizationId);

            if (error) {
                throw error;
            }

            const stats = {
                pending: 0,
                processing: 0,
                sent: 0,
                failed: 0,
                cancelled: 0
            };

            data.forEach(entry => {
                if (stats.hasOwnProperty(entry.status)) {
                    stats[entry.status]++;
                }
            });

            return stats;

        } catch (error) {
            logError('MessageQueue', 'Failed to get queue status', {
                error: error.message,
                organizationId
            });
            return null;
        }
    }

    async cancelQueuedMessage(queueId) {
        try {
            const { data, error } = await this.supabase
                .from('texting_message_queue')
                .update({
                    status: 'cancelled',
                    processed_at: new Date().toISOString()
                })
                .eq('id', queueId)
                .eq('status', 'pending')
                .select()
                .single();

            if (error) {
                throw error;
            }

            logInfo('MessageQueue', 'Queue entry cancelled', {
                queueId
            });

            return data;

        } catch (error) {
            logError('MessageQueue', 'Failed to cancel queue entry', {
                error: error.message,
                queueId
            });
            throw error;
        }
    }
}

export default new MessageQueueService();
