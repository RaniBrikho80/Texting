import { createClient } from '@supabase/supabase-js';
import { logInfo, logError, logWarn, logDebug } from '../../logger.js';
import crypto from 'crypto';

// Use logger functions directly
const logger = {
    info: logInfo,
    error: logError,
    warn: logWarn,
    debug: logDebug
};

class ChatSessionService {
    constructor() {
        this.supabase = createClient(
            process.env.SUPABASE_URL,
            process.env.SUPABASE_SERVICE_ROLE_KEY
        );
        
        // In-memory session cache for performance
        this.sessionCache = new Map();
        
        // Clean up expired sessions periodically
        setInterval(() => this.cleanupExpiredSessions(), 60 * 60 * 1000); // Every hour
    }

    /**
     * Create a new chat session
     * @param {Object} params - Session parameters
     * @param {String} params.userId - User ID
     * @param {String} params.organizationId - Organization ID
     * @param {String} params.title - Session title
     * @param {Object} params.metadata - Additional session metadata
     * @returns {Object} Created session
     */
    async createSession({ userId, organizationId, title, metadata = {} }) {
        const sessionId = this.generateSessionId();
        
        try {
            const session = {
                id: sessionId,
                user_id: userId,
                organization_id: organizationId,
                title: title || 'New Chat',
                created_at: new Date().toISOString(),
                updated_at: new Date().toISOString(),
                status: 'active',
                metadata: {
                    ...metadata,
                    model: metadata.model || 'anthropic/claude-3.5-sonnet',
                    temperature: metadata.temperature || 0.7,
                    // Support for custom system prompts and tools per session
                    systemPrompt: metadata.systemPrompt || null,
                    availableTools: metadata.availableTools || [],
                    contextType: metadata.contextType || 'general', // e.g., 'support', 'sales', 'technical'
                    organizationId: metadata.organizationId || null
                },
                message_count: 0
            };

            const { data, error } = await this.supabase
                .from('chat_sessions')
                .insert(session)
                .select()
                .single();

            if (error) throw error;

            // Cache the session
            this.sessionCache.set(sessionId, data);

            logger.info('[ChatSession] Created new session', {
                sessionId,
                userId: userId || 'anonymous',
                organizationId,
                title,
                contextType: metadata.contextType
            });

            return data;
        } catch (error) {
            logger.error('[ChatSession] Error creating session', {
                sessionId,
                userId: userId || 'anonymous',
                organizationId,
                error: error.message,
                stack: error.stack
            });
            throw error;
        }
    }

    /**
     * Get session by ID
     * @param {String} sessionId - Session ID
     * @returns {Object} Session data
     */
    async getSession(sessionId) {
        // Check cache first
        if (this.sessionCache.has(sessionId)) {
            return this.sessionCache.get(sessionId);
        }

        try {
            const { data, error } = await this.supabase
                .from('chat_sessions')
                .select('*')
                .eq('id', sessionId)
                .single();

            if (error) throw error;

            // Cache the session
            if (data) {
                this.sessionCache.set(sessionId, data);
            }

            return data;
        } catch (error) {
            logger.error('[ChatSession] Error getting session', {
                sessionId,
                error: error.message
            });
            throw error;
        }
    }

    /**
     * Update session
     * @param {String} sessionId - Session ID
     * @param {Object} updates - Updates to apply
     * @returns {Object} Updated session
     */
    async updateSession(sessionId, updates) {
        try {
            const { data, error } = await this.supabase
                .from('chat_sessions')
                .update({
                    ...updates,
                    updated_at: new Date().toISOString()
                })
                .eq('id', sessionId)
                .select()
                .single();

            if (error) throw error;

            // Update cache
            if (data) {
                this.sessionCache.set(sessionId, data);
            }

            return data;
        } catch (error) {
            logger.error('[ChatSession] Error updating session', {
                sessionId,
                error: error.message
            });
            throw error;
        }
    }

    /**
     * Add message to session with enhanced features
     * @param {String} sessionId - Session ID
     * @param {Object} message - Message object
     * @returns {Object} Created message
     */
    async addMessage(sessionId, message) {
        try {
            const messageData = {
                id: this.generateMessageId(),
                session_id: sessionId,
                role: message.role, // 'user', 'assistant', 'system', 'tool'
                content: message.content,
                content_type: message.contentType || 'text',
                created_at: new Date().toISOString(),
                updated_at: new Date().toISOString(),
                metadata: message.metadata || {},
                tool_calls: message.toolCalls || null,
                tool_call_id: message.toolCallId || null,
                parent_message_id: message.parentMessageId || null,
                branch_id: message.branchId || null,
                is_active_branch: message.isActiveBranch !== false,
                original_message_id: message.originalMessageId || null,
                completion_id: message.completionId || null,
                state: message.state || 'done',
                error_type: message.errorType || null,
                error_details: message.errorDetails || null,
                file_metadata: message.fileMetadata || null,
                token_count: message.tokenCount || 0,
                generation_time_ms: message.generationTimeMs || null,
                first_token_time_ms: message.firstTokenTimeMs || null
            };

            logger.info('[ChatSession] Inserting message', {
                messageId: messageData.id,
                sessionId: messageData.session_id,
                role: messageData.role,
                state: messageData.state,
                completionId: messageData.completion_id
            });

            const { data, error } = await this.supabase
                .from('chat_messages')
                .insert(messageData)
                .select();

            if (error) {
                logger.error('[ChatSession] Insert message error', {
                    error: error.message,
                    code: error.code,
                    details: error.details
                });
                throw error;
            }
            
            // Get the first item from the array
            const insertedMessage = data && data.length > 0 ? data[0] : null;
            if (!insertedMessage) {
                logger.error('[ChatSession] No message returned after insert', {
                    dataLength: data ? data.length : 0
                });
                throw new Error('Failed to insert message');
            }

            logger.info('[ChatSession] Message inserted successfully', {
                messageId: insertedMessage.id,
                role: insertedMessage.role
            });

            // Update session message count and last activity
            const session = await this.getSession(sessionId);
            await this.updateSession(sessionId, {
                message_count: (session.message_count || 0) + 1
            });

            // Track metrics if this is a completion (only for authenticated users)
            if (message.role === 'assistant' && message.tokenCount && session.user_id) {
                await this.trackTokenUsage(session.user_id, sessionId, insertedMessage.id, {
                    totalTokens: message.tokenCount,
                    promptTokens: message.promptTokens || 0,
                    completionTokens: message.completionTokens || 0
                });
            }

            logger.info('[ChatSession] Added message', {
                sessionId,
                messageId: insertedMessage.id,
                role: message.role,
                state: message.state,
                branchId: message.branchId
            });

            return insertedMessage;
        } catch (error) {
            logger.error('[ChatSession] Error adding message', {
                sessionId,
                error: error.message
            });
            throw error;
        }
    }

    /**
     * Update message state and content
     * @param {String} messageId - Message ID
     * @param {Object} updates - Updates to apply
     * @returns {Object} Updated message
     */
    async updateMessage(messageId, updates) {
        try {
            const { data, error } = await this.supabase
                .from('chat_messages')
                .update({
                    ...updates,
                    updated_at: new Date().toISOString()
                })
                .eq('id', messageId)
                .select();

            if (error) {
                logger.error('[ChatSession] Update message error', {
                    messageId,
                    error: error.message,
                    code: error.code,
                    details: error.details
                });
                throw error;
            }
            
            // Get the first item from the array
            const updatedMessage = data && data.length > 0 ? data[0] : null;
            if (!updatedMessage) {
                logger.error('[ChatSession] No message returned after update', {
                    messageId,
                    dataLength: data ? data.length : 0
                });
                throw new Error('Failed to update message - no data returned');
            }

            logger.info('[ChatSession] Updated message', {
                messageId,
                updates: Object.keys(updates)
            });

            return updatedMessage;
        } catch (error) {
            logger.error('[ChatSession] Error updating message', {
                messageId,
                error: error.message
            });
            throw error;
        }
    }

    /**
     * Create a new branch from a message
     * @param {String} parentMessageId - Parent message ID to branch from
     * @param {String} branchId - Optional branch ID (will generate if not provided)
     * @returns {String} Branch ID
     */
    async createBranch(parentMessageId, branchId = null) {
        const newBranchId = branchId || this.generateBranchId();
        
        try {
            // Deactivate other branches from the same parent
            await this.supabase
                .from('chat_messages')
                .update({ is_active_branch: false })
                .eq('parent_message_id', parentMessageId);

            logger.info('[ChatSession] Created new branch', {
                parentMessageId,
                branchId: newBranchId
            });

            return newBranchId;
        } catch (error) {
            logger.error('[ChatSession] Error creating branch', {
                parentMessageId,
                error: error.message
            });
            throw error;
        }
    }

    /**
     * Get message branches
     * @param {String} parentMessageId - Parent message ID
     * @returns {Array} Branch messages
     */
    async getMessageBranches(parentMessageId) {
        try {
            const { data, error } = await this.supabase
                .from('chat_messages')
                .select('*')
                .eq('parent_message_id', parentMessageId)
                .order('created_at', { ascending: true });

            if (error) throw error;

            return data || [];
        } catch (error) {
            logger.error('[ChatSession] Error getting message branches', {
                parentMessageId,
                error: error.message
            });
            throw error;
        }
    }

    /**
     * Get alternate completions for a message
     * @param {String} originalMessageId - Original message ID
     * @returns {Array} Alternate completions
     */
    async getAlternateCompletions(originalMessageId) {
        try {
            const { data, error } = await this.supabase
                .from('chat_messages')
                .select('*')
                .eq('original_message_id', originalMessageId)
                .order('created_at', { ascending: false });

            if (error) throw error;

            return data || [];
        } catch (error) {
            logger.error('[ChatSession] Error getting alternate completions', {
                originalMessageId,
                error: error.message
            });
            throw error;
        }
    }

    /**
     * Track token usage for billing and analytics
     * @param {String} userId - User ID
     * @param {String} sessionId - Session ID
     * @param {String} messageId - Message ID
     * @param {Object} usage - Token usage data
     */
    async trackTokenUsage(userId, sessionId, messageId, usage) {
        try {
            const metricData = {
                id: this.generateMetricId(),
                user_id: userId,
                session_id: sessionId,
                message_id: messageId,
                metric_type: 'token_usage',
                value: {
                    total_tokens: usage.totalTokens,
                    prompt_tokens: usage.promptTokens,
                    completion_tokens: usage.completionTokens,
                    tool_tokens: usage.toolTokens || 0,
                    model: usage.model
                },
                created_at: new Date().toISOString()
            };

            const { error } = await this.supabase
                .from('chat_metrics')
                .insert(metricData);

            if (error) throw error;

            logger.info('[ChatSession] Tracked token usage', {
                userId,
                sessionId,
                totalTokens: usage.totalTokens
            });
        } catch (error) {
            logger.error('[ChatSession] Error tracking token usage', {
                userId,
                sessionId,
                error: error.message
            });
            // Don't throw - metrics are non-critical
        }
    }

    /**
     * Check user's rate limit status
     * @param {String} userId - User ID
     * @returns {Object} Rate limit status
     */
    async checkRateLimit(userId) {
        try {
            const { data, error } = await this.supabase
                .from('user_token_quotas')
                .select('*')
                .eq('user_id', userId)
                .single();

            if (error && error.code !== 'PGRST116') throw error; // PGRST116 = no rows found

            return {
                isRateLimited: data?.is_rate_limited || false,
                tokensUsedToday: data?.tokens_used_today || 0,
                tokensRemaining: data?.tokens_remaining || 100000,
                dailyLimit: data?.daily_token_limit || 100000
            };
        } catch (error) {
            logger.error('[ChatSession] Error checking rate limit', {
                userId,
                error: error.message
            });
            // Return default limits on error
            return {
                isRateLimited: false,
                tokensUsedToday: 0,
                tokensRemaining: 100000,
                dailyLimit: 100000
            };
        }
    }

    /**
     * Generate unique branch ID
     * @returns {String} Branch ID
     */
    generateBranchId() {
        return `branch_${Date.now()}_${crypto.randomBytes(8).toString('hex')}`;
    }

    /**
     * Generate unique metric ID
     * @returns {String} Metric ID
     */
    generateMetricId() {
        return `metric_${Date.now()}_${crypto.randomBytes(8).toString('hex')}`;
    }

    /**
     * Get session messages
     * @param {String} sessionId - Session ID
     * @param {Object} options - Query options
     * @returns {Array} Messages
     */
    async getMessages(sessionId, options = {}) {
        try {
            let query = this.supabase
                .from('chat_messages')
                .select('*')
                .eq('session_id', sessionId)
                .order('created_at', { ascending: true });

            if (options.limit) {
                query = query.limit(options.limit);
            }

            if (options.offset) {
                query = query.range(options.offset, options.offset + (options.limit || 50) - 1);
            }

            const { data, error } = await query;

            if (error) throw error;

            return data || [];
        } catch (error) {
            logger.error('[ChatSession] Error getting messages', {
                sessionId,
                error: error.message
            });
            throw error;
        }
    }

    /**
     * Get or create session for a specific context
     * @param {String} userId - User ID
     * @param {String} contextKey - Unique context identifier (e.g., 'campaign_123', 'support_widget')
     * @param {Object} metadata - Session metadata
     * @returns {Object} Session
     */
    async getOrCreateContextSession(userId, contextKey, metadata = {}) {
        try {
            // Check if there's an active session for this context
            const { data: existingSession, error: searchError } = await this.supabase
                .from('chat_sessions')
                .select('*')
                .eq('user_id', userId)
                .eq('metadata->>contextKey', contextKey)
                .eq('status', 'active')
                .order('created_at', { ascending: false })
                .limit(1)
                .single();

            if (existingSession && !searchError) {
                logger.info('[ChatSession] Found existing context session', {
                    sessionId: existingSession.id,
                    contextKey
                });
                return existingSession;
            }

            // Create new session with context
            return await this.createSession(userId, {
                ...metadata,
                contextKey
            });
        } catch (error) {
            logger.error('[ChatSession] Error getting/creating context session', {
                userId,
                contextKey,
                error: error.message
            });
            throw error;
        }
    }

    /**
     * End a chat session
     * @param {String} sessionId - Session ID
     * @returns {Object} Updated session
     */
    async endSession(sessionId) {
        try {
            const session = await this.updateSession(sessionId, {
                status: 'ended',
                ended_at: new Date().toISOString()
            });

            // Remove from cache
            this.sessionCache.delete(sessionId);

            logger.info('[ChatSession] Ended session', { sessionId });

            return session;
        } catch (error) {
            logger.error('[ChatSession] Error ending session', {
                sessionId,
                error: error.message
            });
            throw error;
        }
    }

    /**
     * Get active sessions for a user
     * @param {String} userId - User ID
     * @returns {Array} Active sessions
     */
    async getUserActiveSessions(userId) {
        try {
            const { data, error } = await this.supabase
                .from('chat_sessions')
                .select('*')
                .eq('user_id', userId)
                .eq('status', 'active')
                .order('updated_at', { ascending: false });

            if (error) throw error;

            return data || [];
        } catch (error) {
            logger.error('[ChatSession] Error getting user sessions', {
                userId,
                error: error.message
            });
            throw error;
        }
    }

    /**
     * Clean up expired sessions from cache
     */
    async cleanupExpiredSessions() {
        const expirationTime = 24 * 60 * 60 * 1000; // 24 hours
        const now = new Date().getTime();

        for (const [sessionId, session] of this.sessionCache.entries()) {
            const sessionTime = new Date(session.updated_at).getTime();
            if (now - sessionTime > expirationTime) {
                this.sessionCache.delete(sessionId);
                logger.info('[ChatSession] Removed expired session from cache', { sessionId });
            }
        }
    }

    /**
     * Generate unique session ID
     * @returns {String} Session ID
     */
    generateSessionId() {
        return `sess_${Date.now()}_${crypto.randomBytes(8).toString('hex')}`;
    }

    /**
     * Generate unique message ID
     * @returns {String} Message ID
     */
    generateMessageId() {
        return `msg_${Date.now()}_${crypto.randomBytes(8).toString('hex')}`;
    }

    /**
     * Get session analytics
     * @param {String} sessionId - Session ID
     * @returns {Object} Analytics data
     */
    async getSessionAnalytics(sessionId) {
        try {
            const messages = await this.getMessages(sessionId);
            const session = await this.getSession(sessionId);

            const analytics = {
                sessionId,
                duration: session.ended_at 
                    ? new Date(session.ended_at) - new Date(session.created_at)
                    : new Date() - new Date(session.created_at),
                messageCount: messages.length,
                userMessageCount: messages.filter(m => m.role === 'user').length,
                assistantMessageCount: messages.filter(m => m.role === 'assistant').length,
                toolCallCount: messages.filter(m => m.tool_calls).length,
                averageResponseTime: this._calculateAverageResponseTime(messages)
            };

            return analytics;
        } catch (error) {
            logger.error('[ChatSession] Error getting session analytics', {
                sessionId,
                error: error.message
            });
            throw error;
        }
    }

    /**
     * Edit a message and create a new conversation branch
     * @param {String} messageId - Original message ID
     * @param {String} newContent - New message content
     * @param {Object} options - Edit options
     * @returns {Object} Updated message and branch info
     */
    async editMessage(messageId, newContent, options = {}) {
        try {
            // Get the original message
            const { data: originalMessage, error: fetchError } = await this.supabase
                .from('chat_messages')
                .select('*')
                .eq('id', messageId)
                .single();

            if (fetchError || !originalMessage) {
                throw new Error('Message not found');
            }

            // Create a new branch ID for the edited message
            const newBranchId = this.generateBranchId();
            
            // Update the original message to mark it as edited
            const { error: updateError } = await this.supabase
                .from('chat_messages')
                .update({
                    edited: true,
                    edited_at: new Date().toISOString(),
                    is_active_branch: false // Mark original as inactive
                })
                .eq('id', messageId);

            if (updateError) throw updateError;

            // Create the new edited message
            const editedMessage = {
                id: this.generateMessageId(),
                session_id: originalMessage.session_id,
                role: originalMessage.role,
                content: newContent,
                content_type: originalMessage.content_type,
                created_at: new Date().toISOString(),
                updated_at: new Date().toISOString(),
                parent_message_id: originalMessage.parent_message_id,
                branch_id: newBranchId,
                original_message_id: messageId,
                edited: false,
                is_active_branch: true,
                metadata: {
                    ...originalMessage.metadata,
                    editedFrom: messageId,
                    editReason: options.reason || 'user_edit',
                    editedAt: new Date().toISOString()
                }
            };

            const { data: newMessage, error: insertError } = await this.supabase
                .from('chat_messages')
                .insert(editedMessage)
                .select()
                .single();

            if (insertError) throw insertError;

            // Update session's active branch
            await this.supabase
                .from('chat_sessions')
                .update({
                    active_branch_id: newBranchId,
                    updated_at: new Date().toISOString()
                })
                .eq('id', originalMessage.session_id);

            // Invalidate any subsequent messages in the original branch
            await this.invalidateSubsequentMessages(originalMessage.session_id, originalMessage.created_at);

            logger.info('[ChatSession] Message edited and branched', {
                originalMessageId: messageId,
                newMessageId: newMessage.id,
                newBranchId,
                sessionId: originalMessage.session_id
            });

            return {
                originalMessage,
                editedMessage: newMessage,
                branchId: newBranchId
            };
        } catch (error) {
            logger.error('[ChatSession] Error editing message', {
                messageId,
                error: error.message
            });
            throw error;
        }
    }

    /**
     * Switch to a different branch
     * @param {String} sessionId - Session ID
     * @param {String} branchId - Branch ID to switch to
     * @returns {Object} Branch information
     */
    async switchBranch(sessionId, branchId) {
        try {
            // Deactivate all branches
            await this.supabase
                .from('chat_messages')
                .update({ is_active_branch: false })
                .eq('session_id', sessionId);

            // Activate the selected branch
            await this.supabase
                .from('chat_messages')
                .update({ is_active_branch: true })
                .eq('session_id', sessionId)
                .eq('branch_id', branchId);

            // Update session's active branch
            await this.supabase
                .from('chat_sessions')
                .update({
                    active_branch_id: branchId,
                    updated_at: new Date().toISOString()
                })
                .eq('id', sessionId);

            logger.info('[ChatSession] Switched to branch', {
                sessionId,
                branchId
            });

            return { sessionId, branchId };
        } catch (error) {
            logger.error('[ChatSession] Error switching branch', {
                sessionId,
                branchId,
                error: error.message
            });
            throw error;
        }
    }

    /**
     * Get all branches for a session
     * @param {String} sessionId - Session ID
     * @returns {Array} Array of branch information
     */
    async getBranches(sessionId) {
        try {
            const { data: branches, error } = await this.supabase
                .from('chat_messages')
                .select('branch_id, created_at, content, is_active_branch, metadata')
                .eq('session_id', sessionId)
                .not('branch_id', 'is', null)
                .order('created_at', { ascending: true });

            if (error) throw error;

            // Group by branch_id and get the first message of each branch
            const branchMap = new Map();
            branches.forEach(message => {
                if (!branchMap.has(message.branch_id)) {
                    branchMap.set(message.branch_id, {
                        id: message.branch_id,
                        firstMessage: message.content,
                        createdAt: message.created_at,
                        isActive: message.is_active_branch,
                        metadata: message.metadata
                    });
                }
            });

            const result = Array.from(branchMap.values());
            
            logger.info('[ChatSession] Retrieved branches', {
                sessionId,
                branchCount: result.length
            });

            return result;
        } catch (error) {
            logger.error('[ChatSession] Error getting branches', {
                sessionId,
                error: error.message
            });
            throw error;
        }
    }

    /**
     * Get messages for a specific branch
     * @param {String} sessionId - Session ID
     * @param {String} branchId - Branch ID
     * @returns {Array} Array of messages in the branch
     */
    async getBranchMessages(sessionId, branchId) {
        try {
            const { data: messages, error } = await this.supabase
                .from('chat_messages')
                .select('*')
                .eq('session_id', sessionId)
                .eq('branch_id', branchId)
                .order('created_at', { ascending: true });

            if (error) throw error;

            logger.info('[ChatSession] Retrieved branch messages', {
                sessionId,
                branchId,
                messageCount: messages.length
            });

            return messages;
        } catch (error) {
            logger.error('[ChatSession] Error getting branch messages', {
                sessionId,
                branchId,
                error: error.message
            });
            throw error;
        }
    }

    /**
     * Invalidate subsequent messages after a certain timestamp
     * @param {String} sessionId - Session ID
     * @param {String} timestamp - Timestamp to invalidate from
     */
    async invalidateSubsequentMessages(sessionId, timestamp) {
        try {
            await this.supabase
                .from('chat_messages')
                .update({
                    is_active_branch: false,
                    metadata: { invalidated: true, invalidatedAt: new Date().toISOString() }
                })
                .eq('session_id', sessionId)
                .gt('created_at', timestamp);

            logger.info('[ChatSession] Invalidated subsequent messages', {
                sessionId,
                fromTimestamp: timestamp
            });
        } catch (error) {
            logger.error('[ChatSession] Error invalidating messages', {
                sessionId,
                error: error.message
            });
            throw error;
        }
    }

    /**
     * Calculate average response time between user messages and assistant responses
     * @param {Array} messages - Array of messages
     * @returns {Number} Average response time in milliseconds
     */
    _calculateAverageResponseTime(messages) {
        const responseTimes = [];
        
        for (let i = 0; i < messages.length - 1; i++) {
            if (messages[i].role === 'user' && messages[i + 1].role === 'assistant') {
                const responseTime = new Date(messages[i + 1].created_at) - new Date(messages[i].created_at);
                responseTimes.push(responseTime);
            }
        }

        if (responseTimes.length === 0) return 0;
        
        return responseTimes.reduce((sum, time) => sum + time, 0) / responseTimes.length;
    }
}

// Export singleton instance
export default new ChatSessionService();