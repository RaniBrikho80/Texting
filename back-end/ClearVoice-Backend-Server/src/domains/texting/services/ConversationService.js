import { createClient } from '@supabase/supabase-js';
import { logInfo, logError, logWarn, logDebug } from '../../../shared/logger.js';

class ConversationService {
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
    }

    async getOrCreateConversation(organizationId, campaignId, phoneNumber, persona = null) {
        try {
            logDebug('ConversationService', 'Get or create conversation', {
                organizationId,
                campaignId,
                phone: phoneNumber
            });

            let query = this.supabase
                .from('texting_conversations')
                .select('*')
                .eq('organization_id', organizationId)
                .eq('external_phone', phoneNumber);

            if (campaignId) {
                query = query.eq('campaign_id', campaignId);
            } else {
                query = query.is('campaign_id', null);
            }

            const { data: existing, error: fetchError } = await query.maybeSingle();

            if (fetchError) {
                throw fetchError;
            }

            if (existing) {
                logDebug('ConversationService', 'Found existing conversation', {
                    conversationId: existing.id
                });
                return existing;
            }

            const newConversation = {
                organization_id: organizationId,
                campaign_id: campaignId,
                external_phone: phoneNumber,
                persona: persona,
                status: 'active',
                metadata: {}
            };

            const { data: created, error: createError } = await this.supabase
                .from('texting_conversations')
                .insert(newConversation)
                .select()
                .single();

            if (createError) {
                throw createError;
            }

            logInfo('ConversationService', 'Created new conversation', {
                conversationId: created.id,
                organizationId,
                campaignId
            });

            await this.logEvent(organizationId, created.id, 'CONVERSATION_CREATED', {
                phone: phoneNumber,
                campaignId
            });

            return created;

        } catch (error) {
            logError('ConversationService', 'Failed to get/create conversation', {
                error: error.message,
                organizationId,
                phoneNumber
            });
            throw error;
        }
    }

    async addMessage(conversationId, direction, body, metadata = {}) {
        try {
            const message = {
                conversation_id: conversationId,
                direction,
                body,
                from_phone: metadata.fromPhone || null,
                to_phone: metadata.toPhone || null,
                twilio_message_sid: metadata.twilioSid || null,
                delivery_status: metadata.deliveryStatus || 'queued',
                llm_trace: metadata.llmTrace || null
            };

            const { data, error } = await this.supabase
                .from('texting_messages')
                .insert(message)
                .select()
                .single();

            if (error) {
                throw error;
            }

            await this.supabase
                .from('texting_conversations')
                .update({
                    last_message_at: new Date().toISOString(),
                    first_message_sent_at: this.supabase.raw('COALESCE(first_message_sent_at, NOW())')
                })
                .eq('id', conversationId);

            logDebug('ConversationService', 'Message added', {
                messageId: data.id,
                conversationId,
                direction
            });

            return data;

        } catch (error) {
            logError('ConversationService', 'Failed to add message', {
                error: error.message,
                conversationId,
                direction
            });
            throw error;
        }
    }

    async updateDeliveryStatus(twilioMessageSid, deliveryStatus, statusCode = null, statusMessage = null) {
        try {
            const updates = {
                delivery_status: deliveryStatus,
                delivery_status_code: statusCode,
                delivery_status_message: statusMessage,
                delivery_status_updated_at: new Date().toISOString()
            };

            if (deliveryStatus === 'sent' && !statusCode) {
                updates.sent_at = new Date().toISOString();
            } else if (deliveryStatus === 'delivered') {
                updates.delivered_at = new Date().toISOString();
            }

            const { data, error } = await this.supabase
                .from('texting_messages')
                .update(updates)
                .eq('twilio_message_sid', twilioMessageSid)
                .select()
                .single();

            if (error) {
                throw error;
            }

            logDebug('ConversationService', 'Delivery status updated', {
                twilioSid: twilioMessageSid,
                status: deliveryStatus
            });

            return data;

        } catch (error) {
            logError('ConversationService', 'Failed to update delivery status', {
                error: error.message,
                twilioSid: twilioMessageSid
            });
            throw error;
        }
    }

    async updateClassification(conversationId, classification, confidence, suggestedFollowup = null) {
        try {
            const updates = {
                classification,
                classification_confidence: confidence
            };

            if (classification === 'INTERESTED') {
                updates.status = 'interested';
            } else if (classification === 'NOT_INTERESTED') {
                updates.status = 'not_interested';
            } else if (classification === 'STOP') {
                updates.status = 'stopped';
            }

            const { data, error } = await this.supabase
                .from('texting_conversations')
                .update(updates)
                .eq('id', conversationId)
                .select()
                .single();

            if (error) {
                throw error;
            }

            const { data: conversation } = await this.supabase
                .from('texting_conversations')
                .select('organization_id')
                .eq('id', conversationId)
                .single();

            if (conversation) {
                await this.logEvent(conversation.organization_id, conversationId, 'CLASSIFICATION_COMPLETED', {
                    classification,
                    confidence,
                    suggestedFollowup
                });
            }

            logInfo('ConversationService', 'Classification updated', {
                conversationId,
                classification,
                confidence
            });

            return data;

        } catch (error) {
            logError('ConversationService', 'Failed to update classification', {
                error: error.message,
                conversationId
            });
            throw error;
        }
    }

    async markAsInterested(conversationId) {
        try {
            const { data, error } = await this.supabase
                .from('texting_conversations')
                .update({
                    status: 'interested',
                    classification: 'INTERESTED'
                })
                .eq('id', conversationId)
                .select()
                .single();

            if (error) {
                throw error;
            }

            const { data: conversation } = await this.supabase
                .from('texting_conversations')
                .select('organization_id')
                .eq('id', conversationId)
                .single();

            if (conversation) {
                await this.logEvent(conversation.organization_id, conversationId, 'INTERESTED_DETECTED');
            }

            logInfo('ConversationService', 'Conversation marked as interested', {
                conversationId
            });

            return data;

        } catch (error) {
            logError('ConversationService', 'Failed to mark as interested', {
                error: error.message,
                conversationId
            });
            throw error;
        }
    }

    async markAsDNC(conversationId, reason = null) {
        try {
            const { data, error } = await this.supabase
                .from('texting_conversations')
                .update({
                    status: 'dnc',
                    classification: 'STOP'
                })
                .eq('id', conversationId)
                .select()
                .single();

            if (error) {
                throw error;
            }

            const { data: conversation } = await this.supabase
                .from('texting_conversations')
                .select('organization_id')
                .eq('id', conversationId)
                .single();

            if (conversation) {
                await this.logEvent(conversation.organization_id, conversationId, 'DNC_ADDED', {
                    reason
                });
            }

            logInfo('ConversationService', 'Conversation marked as DNC', {
                conversationId,
                reason
            });

            return data;

        } catch (error) {
            logError('ConversationService', 'Failed to mark as DNC', {
                error: error.message,
                conversationId
            });
            throw error;
        }
    }

    async getConversationThread(conversationId, limit = 50, offset = 0) {
        try {
            const { data, error } = await this.supabase
                .from('texting_messages')
                .select('*')
                .eq('conversation_id', conversationId)
                .order('created_at', { ascending: true })
                .range(offset, offset + limit - 1);

            if (error) {
                throw error;
            }

            return data;

        } catch (error) {
            logError('ConversationService', 'Failed to get conversation thread', {
                error: error.message,
                conversationId
            });
            throw error;
        }
    }

    async getRecentMessages(conversationId, limit = 3) {
        try {
            const { data, error } = await this.supabase
                .from('texting_messages')
                .select('direction, body, created_at')
                .eq('conversation_id', conversationId)
                .order('created_at', { ascending: false })
                .limit(limit);

            if (error) {
                throw error;
            }

            return data.reverse();

        } catch (error) {
            logError('ConversationService', 'Failed to get recent messages', {
                error: error.message,
                conversationId
            });
            return [];
        }
    }

    async listConversationsForCampaign(campaignId, filters = {}) {
        try {
            let query = this.supabase
                .from('texting_conversations')
                .select('*, campaign:campaigns(name, organization_id)')
                .eq('campaign_id', campaignId);

            if (filters.status) {
                query = query.eq('status', filters.status);
            }

            if (filters.search) {
                query = query.ilike('external_phone', `%${filters.search}%`);
            }

            query = query
                .order('last_message_at', { ascending: false, nullsFirst: false })
                .range(filters.offset || 0, (filters.offset || 0) + (filters.limit || 50) - 1);

            const { data, error } = await query;

            if (error) {
                throw error;
            }

            return data;

        } catch (error) {
            logError('ConversationService', 'Failed to list conversations for campaign', {
                error: error.message,
                campaignId
            });
            throw error;
        }
    }

    async listConversationsForOrganization(organizationId, filters = {}) {
        try {
            let query = this.supabase
                .from('texting_conversations')
                .select('*, campaign:campaigns(name), lead:leads!lead_contact_id(full_name, phone_number)')
                .eq('organization_id', organizationId);

            if (filters.status) {
                query = query.eq('status', filters.status);
            }

            if (filters.campaignId) {
                query = query.eq('campaign_id', filters.campaignId);
            }

            if (filters.search) {
                query = query.ilike('external_phone', `%${filters.search}%`);
            }

            query = query
                .order('last_message_at', { ascending: false, nullsFirst: false })
                .range(filters.offset || 0, (filters.offset || 0) + (filters.limit || 50) - 1);

            const { data, error } = await query;

            if (error) {
                throw error;
            }

            return data;

        } catch (error) {
            logError('ConversationService', 'Failed to list conversations for organization', {
                error: error.message,
                organizationId
            });
            throw error;
        }
    }

    async findByPhone(phoneNumber) {
        try {
            const { data, error } = await this.supabase
                .from('texting_conversations')
                .select('*')
                .eq('external_phone', phoneNumber)
                .order('last_message_at', { ascending: false })
                .limit(1)
                .maybeSingle();

            if (error) {
                throw error;
            }

            return data;

        } catch (error) {
            logError('ConversationService', 'Failed to find conversation by phone', {
                error: error.message,
                phone: phoneNumber
            });
            throw error;
        }
    }

    async findByPhoneAndDID(phoneNumber, didNumber) {
        try {
            const { data: didRecord, error: didError } = await this.supabase
                .from('dids')
                .select('organization_id')
                .eq('phone_number', didNumber)
                .maybeSingle();

            if (didError || !didRecord) {
                logWarn('ConversationService', 'DID not found for inbound SMS', {
                    did: didNumber,
                    phone: phoneNumber
                });
                return null;
            }

            const { data, error } = await this.supabase
                .from('texting_conversations')
                .select('*')
                .eq('organization_id', didRecord.organization_id)
                .eq('external_phone', phoneNumber)
                .order('last_message_at', { ascending: false })
                .limit(1)
                .maybeSingle();

            if (error) {
                throw error;
            }

            return data;

        } catch (error) {
            logError('ConversationService', 'Failed to find conversation by phone and DID', {
                error: error.message,
                phone: phoneNumber,
                did: didNumber
            });
            throw error;
        }
    }

    async findByPhoneAndCampaign(phoneNumber, campaignId) {
        try {
            const { data, error } = await this.supabase
                .from('texting_conversations')
                .select('*')
                .eq('external_phone', phoneNumber)
                .eq('campaign_id', campaignId)
                .order('last_message_at', { ascending: false })
                .limit(1)
                .maybeSingle();

            if (error) {
                throw error;
            }

            return data;

        } catch (error) {
            logError('ConversationService', 'Failed to find conversation by phone and campaign', {
                error: error.message,
                phone: phoneNumber,
                campaignId
            });
            throw error;
        }
    }

    async hasInboundMessages(conversationId) {
        try {
            const { data, error } = await this.supabase
                .from('texting_messages')
                .select('id')
                .eq('conversation_id', conversationId)
                .eq('direction', 'inbound')
                .limit(1);

            if (error) {
                throw error;
            }

            return data && data.length > 0;

        } catch (error) {
            logError('ConversationService', 'Failed to check inbound messages', {
                error: error.message,
                conversationId
            });
            return false;
        }
    }

    async logEvent(organizationId, conversationId, eventType, metadata = {}) {
        try {
            const event = {
                organization_id: organizationId,
                conversation_id: conversationId,
                event_type: eventType,
                metadata
            };

            await this.supabase
                .from('texting_events')
                .insert(event);

        } catch (error) {
            logWarn('ConversationService', 'Failed to log event (non-critical)', {
                error: error.message,
                eventType
            });
        }
    }

    async getConversationStats(organizationId, campaignId = null) {
        try {
            let query = this.supabase
                .from('texting_conversations')
                .select('status')
                .eq('organization_id', organizationId);

            if (campaignId) {
                query = query.eq('campaign_id', campaignId);
            }

            const { data, error } = await query;

            if (error) {
                throw error;
            }

            const stats = {
                total: data.length,
                active: 0,
                interested: 0,
                not_interested: 0,
                stopped: 0,
                dnc: 0
            };

            data.forEach(conv => {
                if (stats.hasOwnProperty(conv.status)) {
                    stats[conv.status]++;
                }
            });

            return stats;

        } catch (error) {
            logError('ConversationService', 'Failed to get conversation stats', {
                error: error.message,
                organizationId
            });
            return null;
        }
    }
}

export default new ConversationService();
