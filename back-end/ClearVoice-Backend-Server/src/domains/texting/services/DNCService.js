import { createClient } from '@supabase/supabase-js';
import { logInfo, logError, logWarn, logDebug } from '../../../shared/logger.js';
import TextingBrainService from './TextingBrainService.js';
import ConversationService from './ConversationService.js';

class DNCService {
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

        this.conversationService = ConversationService;
        this.textingBrain = TextingBrainService;
    }

    async addToDNC(organizationId, phoneNumber, source, conversationId = null, reason = null, addedBy = null) {
        try {
            logDebug('DNCService', 'Adding phone to DNC', {
                organizationId,
                phone: phoneNumber,
                source
            });

            const normalizedPhone = this._normalizePhoneNumber(phoneNumber);

            const dncEntry = {
                organization_id: organizationId,
                phone_number: normalizedPhone,
                source,
                conversation_id: conversationId,
                reason,
                added_by: addedBy
            };

            const { data, error } = await this.supabase
                .from('texting_dnc')
                .upsert(dncEntry, {
                    onConflict: 'organization_id,phone_number',
                    ignoreDuplicates: false
                })
                .select()
                .single();

            if (error) {
                throw error;
            }

            if (conversationId) {
                await this.conversationService.markAsDNC(conversationId, reason);
            }

            await this._logDNCEvent(organizationId, conversationId, 'DNC_ADDED', {
                phone: normalizedPhone,
                source,
                reason
            });

            logInfo('DNCService', 'Phone added to DNC', {
                organizationId,
                phone: normalizedPhone,
                source
            });

            return data;

        } catch (error) {
            if (error.code === '23505') {
                logDebug('DNCService', 'Phone already on DNC (duplicate)', {
                    organizationId,
                    phone: phoneNumber
                });
                return null;
            }

            logError('DNCService', 'Failed to add phone to DNC', {
                error: error.message,
                organizationId,
                phone: phoneNumber
            });
            throw error;
        }
    }

    async isOnDNC(organizationId, phoneNumber) {
        try {
            const normalizedPhone = this._normalizePhoneNumber(phoneNumber);

            const { data, error } = await this.supabase
                .from('texting_dnc')
                .select('phone_number, source, created_at')
                .eq('organization_id', organizationId)
                .eq('phone_number', normalizedPhone)
                .maybeSingle();

            if (error) {
                throw error;
            }

            return data !== null;

        } catch (error) {
            logError('DNCService', 'Failed to check DNC status', {
                error: error.message,
                organizationId,
                phone: phoneNumber
            });
            return false;
        }
    }

    async getDNCEntry(organizationId, phoneNumber) {
        try {
            const normalizedPhone = this._normalizePhoneNumber(phoneNumber);

            const { data, error } = await this.supabase
                .from('texting_dnc')
                .select('*')
                .eq('organization_id', organizationId)
                .eq('phone_number', normalizedPhone)
                .maybeSingle();

            if (error) {
                throw error;
            }

            return data;

        } catch (error) {
            logError('DNCService', 'Failed to get DNC entry', {
                error: error.message,
                organizationId,
                phone: phoneNumber
            });
            return null;
        }
    }

    async getDNCList(organizationId, options = {}) {
        try {
            const { limit = 50, offset = 0, search = null } = options;

            let query = this.supabase
                .from('texting_dnc')
                .select('*', { count: 'exact' })
                .eq('organization_id', organizationId);

            if (search) {
                query = query.ilike('phone_number', `%${search}%`);
            }

            query = query
                .order('created_at', { ascending: false })
                .range(offset, offset + limit - 1);

            const { data, error, count } = await query;

            if (error) {
                throw error;
            }

            return {
                entries: data,
                total: count,
                limit,
                offset
            };

        } catch (error) {
            logError('DNCService', 'Failed to get DNC list', {
                error: error.message,
                organizationId
            });
            throw error;
        }
    }

    async removeFromDNC(organizationId, phoneNumber, removedBy = null) {
        try {
            const normalizedPhone = this._normalizePhoneNumber(phoneNumber);

            const { error } = await this.supabase
                .from('texting_dnc')
                .delete()
                .eq('organization_id', organizationId)
                .eq('phone_number', normalizedPhone);

            if (error) {
                throw error;
            }

            await this._logDNCEvent(organizationId, null, 'DNC_REMOVED', {
                phone: normalizedPhone,
                removedBy
            });

            logInfo('DNCService', 'Phone removed from DNC', {
                organizationId,
                phone: normalizedPhone
            });

            return true;

        } catch (error) {
            logError('DNCService', 'Failed to remove phone from DNC', {
                error: error.message,
                organizationId,
                phone: phoneNumber
            });
            throw error;
        }
    }

    async handleStopReply(conversationId, messageText, brandName = null) {
        try {
            logDebug('DNCService', 'Handling STOP reply', {
                conversationId,
                messagePreview: messageText.substring(0, 30)
            });

            const { data: conversation, error } = await this.supabase
                .from('texting_conversations')
                .select('organization_id, external_phone, campaign:campaigns(organization:organizations(name, brand_name))')
                .eq('id', conversationId)
                .single();

            if (error) {
                throw error;
            }

            const orgName = brandName || 
                          conversation.campaign?.organization?.brand_name || 
                          conversation.campaign?.organization?.name || 
                          'us';

            await this.addToDNC(
                conversation.organization_id,
                conversation.external_phone,
                'stop_reply',
                conversationId,
                `User replied: ${messageText}`
            );

            const confirmationMessage = await this.textingBrain.generateStopConfirmation({
                brandName: orgName
            });

            await this.conversationService.addMessage(
                conversationId,
                'system',
                confirmationMessage,
                {
                    deliveryStatus: 'pending'
                }
            );

            await this._logDNCEvent(conversation.organization_id, conversationId, 'STOP_RECEIVED', {
                messageText,
                confirmationSent: confirmationMessage
            });

            logInfo('DNCService', 'STOP reply handled successfully', {
                conversationId,
                organizationId: conversation.organization_id
            });

            return {
                success: true,
                confirmationMessage,
                addedToDNC: true
            };

        } catch (error) {
            logError('DNCService', 'Failed to handle STOP reply', {
                error: error.message,
                conversationId
            });
            throw error;
        }
    }

    async handleHelpReply(conversationId, brandName = null, supportPhone = null) {
        try {
            logDebug('DNCService', 'Handling HELP reply', {
                conversationId
            });

            const { data: conversation, error } = await this.supabase
                .from('texting_conversations')
                .select('organization_id, campaign:campaigns(organization:organizations(name, brand_name, support_phone))')
                .eq('id', conversationId)
                .single();

            if (error) {
                throw error;
            }

            const orgName = brandName || 
                          conversation.campaign?.organization?.brand_name || 
                          conversation.campaign?.organization?.name || 
                          'our team';

            const phone = supportPhone || conversation.campaign?.organization?.support_phone;

            const helpMessage = await this.textingBrain.generateHelpResponse({
                brandName: orgName,
                supportPhone: phone
            });

            await this.conversationService.addMessage(
                conversationId,
                'system',
                helpMessage,
                {
                    deliveryStatus: 'pending'
                }
            );

            logInfo('DNCService', 'HELP reply handled successfully', {
                conversationId
            });

            return {
                success: true,
                helpMessage
            };

        } catch (error) {
            logError('DNCService', 'Failed to handle HELP reply', {
                error: error.message,
                conversationId
            });
            throw error;
        }
    }

    async bulkImport(organizationId, phoneNumbers, source = 'import', addedBy = null) {
        try {
            logInfo('DNCService', 'Bulk importing DNC entries', {
                organizationId,
                count: phoneNumbers.length
            });

            const entries = phoneNumbers.map(phone => ({
                organization_id: organizationId,
                phone_number: this._normalizePhoneNumber(phone),
                source,
                added_by: addedBy
            }));

            const { data, error } = await this.supabase
                .from('texting_dnc')
                .upsert(entries, {
                    onConflict: 'organization_id,phone_number',
                    ignoreDuplicates: true
                })
                .select();

            if (error) {
                throw error;
            }

            logInfo('DNCService', 'Bulk import completed', {
                organizationId,
                imported: data?.length || 0
            });

            return {
                success: true,
                imported: data?.length || 0,
                total: phoneNumbers.length
            };

        } catch (error) {
            logError('DNCService', 'Failed to bulk import DNC entries', {
                error: error.message,
                organizationId
            });
            throw error;
        }
    }

    async getDNCStats(organizationId) {
        try {
            const { data, error } = await this.supabase
                .from('texting_dnc')
                .select('source')
                .eq('organization_id', organizationId);

            if (error) {
                throw error;
            }

            const stats = {
                total: data.length,
                stop_reply: 0,
                manual: 0,
                carrier_block: 0,
                import: 0,
                admin: 0
            };

            data.forEach(entry => {
                if (stats.hasOwnProperty(entry.source)) {
                    stats[entry.source]++;
                }
            });

            return stats;

        } catch (error) {
            logError('DNCService', 'Failed to get DNC stats', {
                error: error.message,
                organizationId
            });
            return null;
        }
    }

    _normalizePhoneNumber(phoneNumber) {
        let normalized = phoneNumber.replace(/[^\d+]/g, '');
        
        if (!normalized.startsWith('+')) {
            if (normalized.length === 10) {
                normalized = '+1' + normalized;
            } else if (normalized.length === 11 && normalized.startsWith('1')) {
                normalized = '+' + normalized;
            }
        }
        
        return normalized;
    }

    async _logDNCEvent(organizationId, conversationId, eventType, metadata = {}) {
        try {
            await this.supabase
                .from('texting_events')
                .insert({
                    organization_id: organizationId,
                    conversation_id: conversationId,
                    event_type: eventType,
                    metadata
                });
        } catch (error) {
            logWarn('DNCService', 'Failed to log DNC event (non-critical)', {
                error: error.message,
                eventType
            });
        }
    }
}

export default new DNCService();
