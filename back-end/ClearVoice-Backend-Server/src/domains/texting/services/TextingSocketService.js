import { logInfo, logError, logDebug } from '../../../shared/logger.js';

class TextingSocketService {
    constructor() {
        this.io = null;
    }

    initialize(io) {
        this.io = io;
        logInfo('TextingSocket', 'Socket service initialized');
    }

    emitNewMessage(organizationId, conversationId, message) {
        if (!this.io) {
            logDebug('TextingSocket', 'Socket not initialized, skipping emit');
            return;
        }

        const room = `org:${organizationId}`;
        
        this.io.to(room).emit('sms:new-message', {
            conversationId,
            message: {
                id: message.id,
                direction: message.direction,
                body: message.body,
                fromPhone: message.from_phone,
                toPhone: message.to_phone,
                status: message.status,
                createdAt: message.created_at
            }
        });

        logDebug('TextingSocket', 'Emitted new message', { 
            organizationId, 
            conversationId, 
            direction: message.direction 
        });
    }

    emitMessageStatusUpdate(organizationId, messageId, status) {
        if (!this.io) return;

        const room = `org:${organizationId}`;
        
        this.io.to(room).emit('sms:message-status', {
            messageId,
            status
        });

        logDebug('TextingSocket', 'Emitted message status update', { 
            organizationId, 
            messageId, 
            status 
        });
    }

    emitConversationUpdate(organizationId, conversation) {
        if (!this.io) return;

        const room = `org:${organizationId}`;
        
        this.io.to(room).emit('sms:conversation-updated', {
            conversation: {
                id: conversation.id,
                contactPhone: conversation.contact_phone,
                contactName: conversation.contact_name,
                status: conversation.status,
                lastClassification: conversation.last_classification,
                lastMessageAt: conversation.last_message_at,
                messageCount: conversation.message_count
            }
        });

        logDebug('TextingSocket', 'Emitted conversation update', { 
            organizationId, 
            conversationId: conversation.id 
        });
    }

    emitNewConversation(organizationId, conversation) {
        if (!this.io) return;

        const room = `org:${organizationId}`;
        
        this.io.to(room).emit('sms:new-conversation', {
            conversation: {
                id: conversation.id,
                contactPhone: conversation.contact_phone,
                contactName: conversation.contact_name,
                status: conversation.status,
                createdAt: conversation.created_at
            }
        });

        logDebug('TextingSocket', 'Emitted new conversation', { 
            organizationId, 
            conversationId: conversation.id 
        });
    }

    emitCampaignProgress(organizationId, campaignId, progress) {
        if (!this.io) return;

        const room = `org:${organizationId}`;
        
        this.io.to(room).emit('sms:campaign-progress', {
            campaignId,
            progress: {
                sent: progress.sent,
                failed: progress.failed,
                total: progress.total,
                percentage: progress.total > 0 
                    ? ((progress.sent / progress.total) * 100).toFixed(1) 
                    : 0
            }
        });

        logDebug('TextingSocket', 'Emitted campaign progress', { 
            organizationId, 
            campaignId, 
            sent: progress.sent,
            total: progress.total
        });
    }

    emitCampaignStatusChange(organizationId, campaignId, status) {
        if (!this.io) return;

        const room = `org:${organizationId}`;
        
        this.io.to(room).emit('sms:campaign-status', {
            campaignId,
            status
        });

        logInfo('TextingSocket', 'Emitted campaign status change', { 
            organizationId, 
            campaignId, 
            status 
        });
    }
}

const textingSocketService = new TextingSocketService();
export default textingSocketService;
