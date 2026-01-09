import openRouterService from '../services/OpenRouterService.js';
import chatSessionService from '../services/ChatSessionService.js';
import toolExecutor from '../services/ToolExecutor.js';
import memoryService from '../services/MemoryService.js';

// Use console directly for debugging
const logger = {
    info: (...args) => console.log('[ChatHandler]', ...args),
    error: (...args) => console.error('[ChatHandler ERROR]', ...args),
    warn: (...args) => console.warn('[ChatHandler WARN]', ...args),
    debug: (...args) => console.log('[ChatHandler DEBUG]', ...args)
};

class ChatWebSocketHandler {
    constructor() {
        this.connections = new Map(); // Track active connections
        this.activeRequests = new Map(); // Track active streaming requests for abort
    }

    /**
     * Handle new Socket.IO connection
     * @param {Socket} socket - Socket.IO socket
     * @param {Object} user - Authenticated user
     */
    async handleConnection(socket, user) {
        const connectionId = socket.id;
        
        // Store connection info
        this.connections.set(connectionId, {
            socket,
            user,
            sessionId: null,
            isStreaming: false,
            abortController: null,
            currentMessageId: null
        });

        console.log('========================================');
        console.log('[ChatHandler] NEW CONNECTION ESTABLISHED');
        console.log('Connection ID:', connectionId);
        console.log('User ID:', user?.id || 'anonymous');
        console.log('Is Anonymous:', user?.isAnonymous || false);
        console.log('========================================');

        // Send welcome message
        socket.emit('connected', {
            connectionId,
            userId: user?.id || null,
            isAnonymous: user?.isAnonymous || false
        });

        // Handle incoming messages
        socket.on('chat_message', async (message) => {
            try {
                await this.handleMessage(connectionId, message);
            } catch (error) {
                logger.error('[ChatWebSocket] Error handling message', {
                    connectionId,
                    error: error.message
                });
                socket.emit('error', { message: error.message });
            }
        });

        // Handle session creation
        socket.on('create_session', async (data) => {
            try {
                await this.handleCreateSession(connectionId, data);
            } catch (error) {
                logger.error('[ChatWebSocket] Error creating session', {
                    connectionId,
                    error: error.message
                });
                socket.emit('error', { message: error.message });
            }
        });

        // Handle message abort
        socket.on('abort_message', async (data) => {
            try {
                await this.handleAbortMessage(connectionId, data);
            } catch (error) {
                logger.error('[ChatWebSocket] Error aborting message', {
                    connectionId,
                    error: error.message
                });
                socket.emit('error', { message: error.message });
            }
        });

        // Handle connection disconnect
        socket.on('disconnect', (reason) => {
            logger.info('[ChatWebSocket] Connection closed', { 
                connectionId,
                reason 
            });
            this.connections.delete(connectionId);
        });

        // Handle errors
        socket.on('error', (error) => {
            logger.error('[ChatWebSocket] Socket error', {
                connectionId,
                error: error.message
            });
        });
    }

    /**
     * Handle incoming Socket.IO message
     * @param {String} connectionId - Connection ID
     * @param {Object} message - Message data
     */
    async handleMessage(connectionId, message) {
        const connection = this.connections.get(connectionId);
        if (!connection) return;

        const { socket, user } = connection;

        logger.debug('[ChatWebSocket] Message received', {
            connectionId,
            type: message.type,
            userId: user?.id
        });

        switch (message.type) {
            case 'create_session':
                await this.handleCreateSession(connectionId, message);
                break;
            case 'send_message':
                await this.handleSendMessage(connectionId, message);
                break;
            case 'end_session':
                await this.handleEndSession(connectionId, message);
                break;
            case 'get_session_info':
                await this.handleGetSessionInfo(connectionId, message);
                break;
            case 'abort_generation':
                await this.handleAbortGeneration(connectionId, message);
                break;
            case 'regenerate_message':
                await this.handleRegenerateMessage(connectionId, message);
                break;
            case 'edit_message':
                await this.handleEditMessage(connectionId, message);
                break;
            case 'create_branch':
                await this.handleCreateBranch(connectionId, message);
                break;
            case 'switch_branch':
                await this.handleSwitchBranch(connectionId, message);
                break;
            case 'load_memories':
                await this.handleLoadMemories(connectionId, message);
                break;
            default:
                socket.emit('error', { message: `Unknown message type: ${message.type}` });
        }
    }

    /**
     * Handle session creation
     * @param {String} connectionId - Connection ID
     * @param {Object} message - Message data
     */
    async handleCreateSession(connectionId, message) {
        const connection = this.connections.get(connectionId);
        if (!connection) return;

        const { socket, user } = connection;

        try {
            // Hardcoded system prompt for Lojiq - cannot be modified by frontend
            // Import the enhanced lead collection prompt
            const { LEAD_COLLECTION_PROMPT } = await import('../services/LeadCollectionPrompt.js');
            const lojiqSystemPrompt = LEAD_COLLECTION_PROMPT;

            // Force override any metadata from frontend
            const sessionMetadata = {
                systemPrompt: lojiqSystemPrompt,
                model: 'anthropic/claude-sonnet-4-5-20250514',
                temperature: 0.7
            };

            // Log prompt loading for debugging
            console.log('========================================');
            console.log('[ChatHandler] LOADING LOJIQ SYSTEM PROMPT');
            console.log('Prompt length:', lojiqSystemPrompt?.length);
            console.log('Prompt preview:', lojiqSystemPrompt?.substring(0, 200) + '...');
            console.log('Model:', sessionMetadata.model);
            console.log('========================================');

            const session = await chatSessionService.createSession({
                userId: user?.id || null,
                organizationId: user?.organization_id || null,
                title: message.title || null,
                metadata: sessionMetadata
            });

            // Log session creation
            console.log('[ChatHandler] Created session:', {
                sessionId: session.id,
                hasSystemPrompt: !!session.metadata?.systemPrompt,
                systemPromptLength: session.metadata?.systemPrompt?.length,
                model: session.metadata?.model
            });

            connection.sessionId = session.id;

            socket.emit('session_started', { session });
        } catch (error) {
            socket.emit('error', { message: error.message });
        }
    }

    /**
     * Handle sending a message
     * @param {String} connectionId - Connection ID
     * @param {Object} message - Message data
     */
    async handleSendMessage(connectionId, message) {
        const connection = this.connections.get(connectionId);
        if (!connection || !connection.sessionId) {
            return connection.socket.emit('error', { message: 'No active session' });
        }

        if (connection.isStreaming) {
            return connection.socket.emit('error', { message: 'Already processing a message' });
        }

        const { socket, user, sessionId } = connection;
        connection.isStreaming = true;

        try {
            // Create abort controller for this request
            const abortController = new AbortController();
            connection.abortController = abortController;

            // Add user message with state tracking
            const userMessage = await chatSessionService.addMessage(sessionId, {
                role: 'user',
                content: message.content,
                contentType: message.contentType || 'text',
                metadata: message.metadata || {},
                parentMessageId: message.parentMessageId,
                branchId: message.branchId,
                fileMetadata: message.fileMetadata,
                state: 'done'
            });

            // Send message confirmation
            socket.emit('message_added', { message: userMessage });

            // Create assistant message placeholder
            const completionId = `completion_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
            
            const assistantMessageData = {
                role: 'assistant',
                content: '',
                state: 'queued',
                completionId
            };

            // Only add parentMessageId if userMessage has a valid ID
            if (userMessage.id) {
                assistantMessageData.parentMessageId = userMessage.id;
            }
            
            // Only add branchId if it exists
            if (userMessage.branch_id) {
                assistantMessageData.branchId = userMessage.branch_id;
            }
            
            const assistantMessage = await chatSessionService.addMessage(sessionId, assistantMessageData);

            connection.currentMessageId = assistantMessage.id;
            const assistantMessageId = assistantMessage.id;

            logger.info('[ChatHandler] Assistant message created', {
                assistantMessageId,
                sessionId
            });

            // Update message state to streaming
            try {
                await chatSessionService.updateMessage(assistantMessageId, {
                    state: 'first_token'
                });

                // Send state update
                socket.emit('message_state_update', {
                    messageId: assistantMessageId,
                    state: 'first_token',
                    completionId
                });
            } catch (updateError) {
                logger.error('[ChatHandler] Failed to update message state', {
                    assistantMessageId,
                    error: updateError.message,
                    stack: updateError.stack
                });
                throw updateError;
            }

            // Get conversation history
            const messages = await chatSessionService.getMessages(sessionId);
            const session = await chatSessionService.getSession(sessionId);

            // Load relevant memories for context (only for authenticated users)
            let memories = [];
            if (user?.id) {
                memories = await memoryService.getSessionMemories(sessionId);
                if (memories.length === 0 && message.content) {
                    // Cache relevant memories for this session
                    await memoryService.cacheSessionMemories(sessionId, user.id, message.content);
                }

                // Extract memories from recent conversation
                const recentMessages = messages.slice(-10); // Last 10 messages
                await memoryService.extractMemoriesFromConversation(recentMessages, user.id);
            }
            
            // Prepare messages for OpenRouter
            const openRouterMessages = messages.map(msg => ({
                role: msg.role,
                content: msg.content,
                tool_calls: msg.tool_calls,
                tool_call_id: msg.tool_call_id
            }));

            // Add system prompt if configured
            if (session.metadata?.systemPrompt) {
                openRouterMessages.unshift({
                    role: 'system',
                    content: session.metadata.systemPrompt
                });
            }

            // Get available tools (handle null organization_id for sign-up flow)
            const availableTools = toolExecutor.getAvailableTools({
                userId: user?.id,
                organizationId: user?.organization_id || null, // Allow null for sign-up flow
                userPermissions: user?.permissions || []
            });
            
            // Log the exact tools being sent
            console.log('[ChatHandler] Available tools for user:', {
                userId: user?.id,
                isAnonymous: user?.isAnonymous,
                toolCount: availableTools.length,
                tools: availableTools.map(t => ({
                    name: t.function?.name,
                    description: t.function?.description?.substring(0, 50) + '...'
                }))
            });

            // Include memory context in system prompt if available
            let enhancedSystemPrompt = session.metadata?.systemPrompt || '';
            if (memories.length > 0) {
                const memoryContext = memories
                    .map(m => m.content)
                    .join('\n');
                enhancedSystemPrompt += `\n\n[Context from our previous conversations that might be relevant:]\n${memoryContext}`;
            }

            // Always ensure we have the system prompt as the first message
            if (enhancedSystemPrompt) {
                // Check if first message is already a system message
                if (openRouterMessages[0]?.role === 'system') {
                    openRouterMessages[0].content = enhancedSystemPrompt;
                } else {
                    openRouterMessages.unshift({
                        role: 'system',
                        content: enhancedSystemPrompt
                    });
                }
            }

            // Log the actual prompt being sent
            console.log('========================================');
            console.log('[ChatHandler] SENDING TO OPENAI/OPENROUTER');
            console.log('Session ID:', sessionId);
            console.log('Model:', session.metadata?.model);
            console.log('First message role:', openRouterMessages[0]?.role);
            console.log('System prompt length:', openRouterMessages[0]?.content?.length);
            console.log('System prompt preview:', openRouterMessages[0]?.content?.substring(0, 300) + '...');
            console.log('Tool count:', availableTools?.length);
            console.log('Tool names:', availableTools?.map(t => t.function?.name || t.name));
            console.log('========================================');

            // Create streaming completion
            const requestId = await openRouterService.createChatCompletionStream({
                messages: openRouterMessages,
                model: session.metadata?.model,
                temperature: session.metadata?.temperature,
                tools: availableTools,
                signal: abortController.signal,
                onChunk: async (chunk) => {
                    if (chunk.type === 'content') {
                        // Update message state on first token
                        if (chunk.accumulated && chunk.accumulated.length === chunk.content.length) {
                            await chatSessionService.updateMessage(assistantMessageId, {
                                state: 'streaming',
                                first_token_time_ms: Date.now() - userMessage.created_at
                            });

                            socket.emit('message_state_update', {
                                messageId: assistantMessageId,
                                state: 'streaming'
                            });
                        }

                        socket.emit('stream_chunk', {
                            messageId: assistantMessageId,
                            content: chunk.content,
                            accumulated: chunk.accumulated
                        });
                    } else if (chunk.type === 'tool_call') {
                        socket.emit('tool_call', {
                            messageId: assistantMessageId,
                            toolCall: chunk.toolCall
                        });
                    }
                },
                onComplete: async (result) => {
                    try {
                        // Update assistant message with final content
                        await chatSessionService.updateMessage(assistantMessageId, {
                            content: result.content,
                            tool_calls: result.toolCalls,
                            state: 'done',
                            token_count: result.usage?.total_tokens || 0,
                            generation_time_ms: result.usage?.generation_time_ms || 0
                        });

                        // Handle tool calls if present
                        if (result.toolCalls && result.toolCalls.length > 0) {

                            // Execute tool calls
                            for (const toolCall of result.toolCalls) {
                                socket.emit('tool_execution_start', {
                                    toolCall
                                });

                                const toolResult = await toolExecutor.execute(toolCall, {
                                    userId: user?.id,
                                    organizationId: user?.organization_id || null, // Allow null for sign-up flow
                                    sessionId
                                });
                                
                                // Save tool result
                                await chatSessionService.addMessage(sessionId, {
                                    role: 'tool',
                                    content: toolResult.content,
                                    toolCallId: toolResult.toolCallId
                                });

                                socket.emit('tool_execution_complete', {
                                    toolResult
                                });
                            }

                            // Get final response after tool execution
                            const updatedMessages = await chatSessionService.getMessages(sessionId);
                            const finalMessages = updatedMessages.map(msg => ({
                                role: msg.role,
                                content: msg.content,
                                tool_calls: msg.tool_calls,
                                tool_call_id: msg.tool_call_id
                            }));

                            // Get final response from AI
                            let finalContent = '';
                            socket.emit('final_response_start', {
                                messageId: assistantMessageId
                            });

                            await openRouterService.createChatCompletionStream({
                                messages: finalMessages,
                                model: session.metadata?.model,
                                temperature: session.metadata?.temperature,
                                signal: abortController.signal,
                                onChunk: (chunk) => {
                                    if (chunk.type === 'content') {
                                        finalContent = chunk.fullContent;
                                        socket.emit('stream_chunk', {
                                            messageId: assistantMessageId,
                                            content: chunk.content,
                                            accumulated: chunk.accumulated
                                        });
                                    }
                                },
                                onComplete: async (finalResult) => {
                                    await chatSessionService.updateMessage(assistantMessageId, {
                                        content: finalResult.content
                                    });

                                    socket.emit('stream_complete', {
                                        messageId: assistantMessageId,
                                        finalContent: finalResult.content
                                    });
                                },
                                onError: (error) => {
                                    socket.emit('error', { message: error.message });
                                    connection.isStreaming = false;
                                }
                            });
                        } else {
                            socket.emit('stream_complete', {
                                messageId: assistantMessageId,
                                finalContent: result.content
                            });
                        }

                        connection.isStreaming = false;
                        connection.abortController = null;
                        connection.currentMessageId = null;

                    } catch (toolError) {
                        logger.error('[ChatWebSocket] Tool execution error', {
                            error: toolError.message,
                            assistantMessageId
                        });
                        socket.emit('error', { message: toolError.message });
                        connection.isStreaming = false;
                    }

                    // Update message state to done
                    await chatSessionService.updateMessage(assistantMessageId, {
                        state: 'done'
                    });

                    socket.emit('message_state_update', {
                        messageId: assistantMessageId,
                        state: 'done'
                    });
                },
                onError: async (error) => {
                    logger.error('[ChatWebSocket] Stream error', {
                        error: error.message,
                        assistantMessageId
                    });

                    // Update message state to error
                    await chatSessionService.updateMessage(assistantMessageId, {
                        state: 'error',
                        error_message: error.message
                    });

                    socket.emit('message_state_update', {
                        messageId: assistantMessageId,
                        state: 'error',
                        error: error.message
                    });
                }
            });

            // Store request ID for potential abort
            this.activeRequests.set(connectionId, {
                requestId,
                abortController
            });

        } catch (error) {
            logger.error('[ChatWebSocket] Send message error', {
                error: error.message,
                connectionId,
                sessionId
            });
            socket.emit('error', { message: error.message });
            connection.isStreaming = false;
        }
    }

    /**
     * Handle ending a session
     * @param {String} connectionId - Connection ID
     * @param {Object} message - Message data
     */
    async handleEndSession(connectionId, message) {
        const connection = this.connections.get(connectionId);
        if (!connection || !connection.sessionId) {
            return connection.socket.emit('error', { message: 'No active session' });
        }

        const { socket, sessionId } = connection;

        try {
            await chatSessionService.endSession(sessionId);
            connection.sessionId = null;

            socket.emit('session_ended', {
                sessionId
            });
        } catch (error) {
            socket.emit('error', { message: error.message });
        }
    }

    /**
     * Handle getting session info
     * @param {String} connectionId - Connection ID
     * @param {Object} message - Message data
     */
    async handleGetSessionInfo(connectionId, message) {
        const connection = this.connections.get(connectionId);
        if (!connection) return;

        const { socket, user } = connection;

        try {
            const { sessionId } = message;
            if (!sessionId) {
                return socket.emit('error', { message: 'No session ID provided' });
            }

            const session = await chatSessionService.getSession(sessionId);
            if (!session || (session.user_id !== user?.id && !user?.is_admin)) {
                return socket.emit('error', { message: 'Session not found or access denied' });
            }

            const messages = await chatSessionService.getMessages(sessionId);
            connection.sessionId = sessionId;

            socket.emit('session_info', {
                session,
                messages
            });
        } catch (error) {
            socket.emit('error', { message: error.message });
        }
    }

    /**
     * Send message to Socket.IO
     * @param {Socket} socket - Socket.IO socket
     * @param {Object} data - Data to send
     */
    sendMessage(socket, data) {
        if (socket && socket.connected) {
            socket.emit(data.type, data);
        }
    }

    /**
     * Send error message to Socket.IO
     * @param {Socket} socket - Socket.IO socket
     * @param {String} error - Error message
     */
    sendError(socket, error) {
        if (socket && socket.connected) {
            socket.emit('error', { message: error });
        }
    }

    /**
     * Broadcast message to all connections in a session
     * @param {String} sessionId - Session ID
     * @param {Object} data - Data to broadcast
     */
    broadcastToSession(sessionId, data) {
        for (const [connectionId, connection] of this.connections) {
            if (connection.sessionId === sessionId) {
                connection.socket.emit(data.type, data);
            }
        }
    }

    /**
     * Handle aborting generation
     * @param {String} connectionId - Connection ID
     * @param {Object} message - Message data
     */
    async handleAbortGeneration(connectionId, message) {
        const connection = this.connections.get(connectionId);
        if (!connection) return;

        const { socket, abortController, currentMessageId } = connection;

        if (abortController && currentMessageId) {
            abortController.abort();
            connection.isStreaming = false;
            connection.abortController = null;
            connection.currentMessageId = null;

            // Update message state
            await chatSessionService.updateMessage(currentMessageId, {
                state: 'aborted'
            });

            socket.emit('generation_aborted', {
                messageId: currentMessageId
            });
        } else {
            socket.emit('error', { message: 'No active generation to abort' });
        }
    }

    /**
     * Handle regenerating a message
     * @param {String} connectionId - Connection ID
     * @param {Object} message - Message data
     */
    async handleRegenerateMessage(connectionId, message) {
        const connection = this.connections.get(connectionId);
        if (!connection || !connection.sessionId) {
            return connection.socket.emit('error', { message: 'No active session' });
        }

        const { socket, user, sessionId } = connection;

        try {
            const { messageId } = message;
            const originalMessage = await chatSessionService.getMessage(messageId);
            
            if (!originalMessage || originalMessage.session_id !== sessionId) {
                return socket.emit('error', { message: 'Message not found' });
            }

            // Create new branch for regeneration
            const newBranch = await chatSessionService.createBranch(sessionId, originalMessage.parent_message_id);
            
            // Re-send the parent user message to trigger regeneration
            const parentMessage = await chatSessionService.getMessage(originalMessage.parent_message_id);
            
            await this.handleSendMessage(connectionId, {
                type: 'send_message',
                content: parentMessage.content,
                branchId: newBranch.id,
                parentMessageId: parentMessage.parent_message_id
            });

        } catch (error) {
            socket.emit('error', { message: error.message });
        }
    }

    /**
     * Handle editing a message
     * @param {String} connectionId - Connection ID
     * @param {Object} message - Message data
     */
    async handleEditMessage(connectionId, message) {
        const connection = this.connections.get(connectionId);
        if (!connection || !connection.sessionId) {
            return connection.socket.emit('error', { message: 'No active session' });
        }

        const { socket, sessionId } = connection;

        try {
            const { messageId, newContent } = message;
            
            const updatedMessage = await chatSessionService.updateMessage(messageId, {
                content: newContent,
                edited_at: new Date().toISOString()
            });

            socket.emit('message_edited', {
                messageId,
                newContent,
                message: updatedMessage
            });

            // If editing a user message, we might want to regenerate the assistant response
            if (updatedMessage.role === 'user' && message.regenerateResponse) {
                // Find the next assistant message and regenerate it
                const messages = await chatSessionService.getMessages(sessionId);
                const messageIndex = messages.findIndex(m => m.id === messageId);
                const nextAssistantMessage = messages[messageIndex + 1];
                
                if (nextAssistantMessage && nextAssistantMessage.role === 'assistant') {
                    await this.handleRegenerateMessage(connectionId, {
                        messageId: nextAssistantMessage.id
                    });
                }
            }

        } catch (error) {
            socket.emit('error', { message: error.message });
        }
    }

    /**
     * Handle creating a branch
     * @param {String} connectionId - Connection ID
     * @param {Object} message - Message data
     */
    async handleCreateBranch(connectionId, message) {
        const connection = this.connections.get(connectionId);
        if (!connection || !connection.sessionId) {
            return connection.socket.emit('error', { message: 'No active session' });
        }

        const { socket, sessionId } = connection;

        try {
            const { messageId } = message;
            const branch = await chatSessionService.createBranch(sessionId, messageId);

            socket.emit('branch_created', {
                branch,
                fromMessageId: messageId
            });
        } catch (error) {
            socket.emit('error', { message: error.message });
        }
    }

    /**
     * Handle switching to a branch
     * @param {String} connectionId - Connection ID
     * @param {Object} message - Message data
     */
    async handleSwitchBranch(connectionId, message) {
        const connection = this.connections.get(connectionId);
        if (!connection || !connection.sessionId) {
            return connection.socket.emit('error', { message: 'No active session' });
        }

        const { socket, sessionId } = connection;

        try {
            const { branchId } = message;
            const messages = await chatSessionService.getMessagesByBranch(sessionId, branchId);

            socket.emit('branch_switched', {
                branchId,
                messages
            });
        } catch (error) {
            socket.emit('error', { message: error.message });
        }
    }

    /**
     * Handle loading memories
     * @param {String} connectionId - Connection ID
     * @param {Object} message - Message data
     */
    async handleLoadMemories(connectionId, message) {
        const connection = this.connections.get(connectionId);
        if (!connection) return;

        const { socket, user, sessionId } = connection;

        try {
            const { query, limit = 10 } = message;
            
            const memories = query 
                ? await memoryService.searchMemories(user?.id, query, limit)
                : await memoryService.getSessionMemories(sessionId, limit);

            socket.emit('memories_loaded', {
                memories,
                query,
                sessionId
            });
        } catch (error) {
            socket.emit('error', { message: error.message });
        }
    }
}

export default new ChatWebSocketHandler();