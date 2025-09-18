import express from 'express';
import { authenticateChatbotToken } from '../../src/shared/middleware/chatbot-auth.js';
import openRouterService from '../services/OpenRouterService.js';
import chatSessionService from '../services/ChatSessionService.js';
import chatbotFactory from '../services/ChatbotFactory.js';
import { logInfo, logError, logWarn, logCritical } from '../../logger.js';

const router = express.Router();

// Use logger functions directly
// Override logger for escalation chatbot debugging - always visible
const logger = {
    info: (message, data) => {
        console.log(`🚀 [ESCALATION_ROUTES] ${message}`, data || '');
    },
    error: (message, data) => {
        console.log(`🔴 [ROUTES_ERROR] ${message}`, data || '');
    },
    warn: (message, data) => {
        console.log(`⚠️ [ROUTES_WARN] ${message}`, data || '');
    },
    debug: (message, data) => {
        console.log(`🔍 [ESCALATION_ROUTES_DEBUG] ${message}`, data || '');
    }
};

/**
 * @route   GET /api/v1/modular-chat/types
 * @desc    Get available chatbot types for the user
 * @access  Public
 */
router.get('/types', authenticateChatbotToken, async (req, res) => {
    try {
        const availableTypes = chatbotFactory.getAvailableChatbotTypes(req.user);
        
        res.json({
            success: true,
            chatbot_types: availableTypes
        });
    } catch (error) {
        logger.error('[ModularChatRoutes] Error getting chatbot types', {
            userId: req.user?.id || 'anonymous',
            error: error.message
        });
        res.status(500).json({
            success: false,
            error: error.message
        });
    }
});

/**
 * @route   POST /api/v1/modular-chat/sessions
 * @desc    Create a new chat session for a specific chatbot type
 * @access  Public (supports anonymous for certain chatbot types)
 */
router.post('/sessions', authenticateChatbotToken, async (req, res) => {
    try {
        const { chatbot_type, metadata = {} } = req.body;
        
        if (!chatbot_type) {
            return res.status(400).json({
                success: false,
                error: 'chatbot_type is required'
            });
        }

        // Validate chatbot type exists
        if (!chatbotFactory.hasChatbotType(chatbot_type)) {
            return res.status(400).json({
                success: false,
                error: `Unknown chatbot type: ${chatbot_type}`
            });
        }

        // Validate user access to this chatbot type
        if (!chatbotFactory.validateAccess(chatbot_type, req.user)) {
            return res.status(403).json({
                success: false,
                error: 'Access denied for this chatbot type'
            });
        }

        // Create session configuration specific to the chatbot type
        const sessionConfig = chatbotFactory.createSessionConfig(chatbot_type, {
            userId: req.user?.id || null,
            organizationId: req.user?.organization_id || null,
            title: metadata.title || `${chatbot_type} Chat`,
            metadata: {
                ...metadata,
                userEmail: req.user?.email || null,
                userName: req.user?.full_name || null,
                isAnonymous: !req.user
            }
        });

        const session = await chatSessionService.createSession(sessionConfig);

        logger.info('[ModularChatRoutes] Created session for chatbot type', {
            chatbotType: chatbot_type,
            sessionId: session.id,
            userId: req.user?.id || 'anonymous',
            organizationId: req.user?.organization_id || 'none'
        });

        res.json({
            success: true,
            session,
            chatbot_config: {
                type: chatbot_type,
                name: chatbotFactory.getChatbotConfig(chatbot_type).name,
                description: chatbotFactory.getChatbotConfig(chatbot_type).description
            }
        });
    } catch (error) {
        logger.error('[ModularChatRoutes] Error creating modular session', {
            chatbotType: req.body.chatbot_type,
            userId: req.user?.id || 'anonymous',
            error: error.message
        });
        res.status(500).json({
            success: false,
            error: error.message
        });
    }
});

/**
 * @route   POST /api/v1/modular-chat/sessions/:sessionId/messages
 * @desc    Send a message to a specific chatbot type session
 * @access  Public (supports anonymous for certain chatbot types)
 */
router.post('/sessions/:sessionId/messages', authenticateChatbotToken, async (req, res) => {
    try {
        const { content, metadata = {} } = req.body;
        const sessionId = req.params.sessionId;

        if (!content) {
            return res.status(400).json({
                success: false,
                error: 'Message content is required'
            });
        }

        // Get session to determine chatbot type
        const session = await chatSessionService.getSession(sessionId);
        if (!session) {
            return res.status(404).json({
                success: false,
                error: 'Session not found'
            });
        }

        // Verify access to session
        if (session.user_id && session.user_id !== req.user?.id && !(req.user?.system_role === 'master_admin')) {
            return res.status(403).json({
                success: false,
                error: 'Access denied'
            });
        }

        const chatbotType = session.metadata?.chatbotType;
        if (!chatbotType) {
            return res.status(400).json({
                success: false,
                error: 'Session missing chatbot type metadata'
            });
        }

        // Get chatbot configuration
        const chatbotConfig = chatbotFactory.getChatbotConfig(chatbotType);
        
        logger.info('[ModularChatRoutes] Retrieved chatbot config', {
            chatbotType,
            configName: chatbotConfig.name,
            toolCount: chatbotConfig.tools?.length || 0,
            sessionId
        });
        
        // Get the appropriate tool executor for this chatbot type
        const toolExecutor = await chatbotFactory.getToolExecutor(chatbotType);
        
        if (!toolExecutor) {
            logger.error('[ModularChatRoutes] Tool executor not found', {
                chatbotType,
                sessionId,
                availableTypes: chatbotFactory.getAllChatbotTypes().map(t => t.type)
            });
            return res.status(500).json({
                success: false,
                error: 'Tool executor not available for this chatbot type'
            });
        }
        
        logger.info('[ModularChatRoutes] Retrieved tool executor', {
            chatbotType,
            executorType: toolExecutor.constructor.name,
            sessionId
        });

        // Add user message
        await chatSessionService.addMessage(sessionId, {
            role: 'user',
            content,
            metadata
        });

        // Get conversation history
        const messages = await chatSessionService.getMessages(sessionId);
        
        // Prepare messages for OpenRouter (include system prompt)
        const openRouterMessages = [
            {
                role: 'system',
                content: chatbotConfig.systemPrompt
            },
            ...messages.map(msg => ({
                role: msg.role,
                content: msg.content,
                tool_calls: msg.tool_calls,
                tool_call_id: msg.tool_call_id
            }))
        ];

        // Get available tools for this chatbot type
        const toolContext = {
            userId: req.user?.id || null,
            organizationId: req.user?.organization_id || null,
            sessionId,
            chatType: chatbotType,
            userPermissions: req.user?.permissions || []
        };
        
        logger.info('[ModularChatRoutes] Preparing tool context', {
            chatbotType,
            sessionId,
            hasUserId: !!toolContext.userId,
            hasOrgId: !!toolContext.organizationId,
            permissionCount: toolContext.userPermissions.length
        });
        
        let availableTools;
        try {
            availableTools = toolExecutor.getAvailableTools(toolContext);
            logger.info('[ModularChatRoutes] Retrieved available tools', {
                chatbotType,
                sessionId,
                toolCount: availableTools?.length || 0,
                toolNames: availableTools?.map(t => t.function?.name).join(', ') || 'none'
            });
        } catch (error) {
            logger.error('[ModularChatRoutes] Failed to get available tools', {
                chatbotType,
                sessionId,
                error: error.message,
                errorStack: error.stack
            });
            return res.status(500).json({
                success: false,
                error: 'Unable to load chatbot tools'
            });
        }

        // Create completion using the chatbot's configured model and settings
        const completionConfig = {
            model: session.metadata?.model || chatbotConfig.defaultModel,
            temperature: session.metadata?.temperature || chatbotConfig.defaultTemperature,
            tools: availableTools,
            maxTokens: session.metadata?.maxTokens || 4000
        };
        
        logger.info('[ModularChatRoutes] Creating OpenRouter completion', {
            chatbotType,
            sessionId,
            model: completionConfig.model,
            temperature: completionConfig.temperature,
            toolCount: completionConfig.tools?.length || 0,
            messageCount: openRouterMessages.length,
            maxTokens: completionConfig.maxTokens
        });
        
        let completion;
        try {
            completion = await openRouterService.createChatCompletion(
                openRouterMessages,
                completionConfig
            );
            
            logger.info('[ModularChatRoutes] OpenRouter completion successful', {
                chatbotType,
                sessionId,
                responseLength: completion.choices[0]?.message?.content?.length || 0,
                hasToolCalls: !!(completion.choices[0]?.message?.tool_calls?.length),
                finishReason: completion.choices[0]?.finish_reason
            });
        } catch (error) {
            logger.error('[ModularChatRoutes] OpenRouter completion failed', {
                chatbotType,
                sessionId,
                error: error.message,
                errorStack: error.stack,
                model: completionConfig.model,
                toolCount: completionConfig.tools?.length || 0
            });
            return res.status(500).json({
                success: false,
                error: 'AI service temporarily unavailable'
            });
        }

        const assistantMessage = completion.choices[0].message;

        // Handle tool calls if present
        if (assistantMessage.tool_calls && assistantMessage.tool_calls.length > 0) {
            // Save assistant message with tool calls
            await chatSessionService.addMessage(sessionId, {
                role: 'assistant',
                content: assistantMessage.content || '',
                toolCalls: assistantMessage.tool_calls,
                metadata: {
                    chatbotType,
                    modelUsed: session.metadata?.model || chatbotConfig.defaultModel
                }
            });

            // Execute tool calls using the chatbot-specific tool executor
            const toolResults = [];
            for (const toolCall of assistantMessage.tool_calls) {
                logger.info('[ModularChatRoutes] Executing tool call', {
                    chatbotType,
                    sessionId,
                    toolName: toolCall.function.name,
                    toolCallId: toolCall.id,
                    hasArguments: !!toolCall.function.arguments
                });
                
                let result;
                try {
                    result = await toolExecutor.execute(toolCall, {
                        userId: req.user?.id || null,
                        organizationId: req.user?.organization_id || null,
                        sessionId,
                        chatbotType
                    });
                    
                    logger.info('[ModularChatRoutes] Tool execution successful', {
                        chatbotType,
                        sessionId,
                        toolName: toolCall.function.name,
                        toolCallId: toolCall.id,
                        resultLength: result?.content?.length || 0
                    });
                } catch (error) {
                    logger.error('[ModularChatRoutes] Tool execution failed', {
                        chatbotType,
                        sessionId,
                        toolName: toolCall.function.name,
                        toolCallId: toolCall.id,
                        error: error.message,
                        errorStack: error.stack
                    });
                    
                    // Create error result
                    result = {
                        toolCallId: toolCall.id,
                        role: 'tool',
                        content: JSON.stringify({
                            error: true,
                            message: 'Tool execution failed',
                            type: 'tool_execution_error'
                        })
                    };
                }
                
                // Save tool result
                await chatSessionService.addMessage(sessionId, {
                    role: 'tool',
                    content: result.content,
                    toolCallId: result.toolCallId,
                    metadata: {
                        chatbotType,
                        toolName: toolCall.function.name
                    }
                });
                
                toolResults.push(result);
            }

            // Get final response after tool execution
            const updatedMessages = await chatSessionService.getMessages(sessionId);
            const finalMessages = [
                {
                    role: 'system',
                    content: chatbotConfig.systemPrompt
                },
                ...updatedMessages.map(msg => ({
                    role: msg.role,
                    content: msg.content,
                    tool_calls: msg.tool_calls,
                    tool_call_id: msg.tool_call_id
                }))
            ];

            const finalCompletion = await openRouterService.createChatCompletion(
                finalMessages,
                {
                    model: session.metadata?.model || chatbotConfig.defaultModel,
                    temperature: session.metadata?.temperature || chatbotConfig.defaultTemperature,
                    maxTokens: session.metadata?.maxTokens || 4000
                }
            );

            const finalAssistantMessage = finalCompletion.choices[0].message;
            
            // Save final assistant message
            const savedMessage = await chatSessionService.addMessage(sessionId, {
                role: 'assistant',
                content: finalAssistantMessage.content,
                metadata: {
                    chatbotType,
                    modelUsed: session.metadata?.model || chatbotConfig.defaultModel,
                    afterToolExecution: true
                }
            });

            logger.info('[ModularChatRoutes] Message processed with tools', {
                chatbotType,
                sessionId,
                toolCallsCount: assistantMessage.tool_calls.length,
                userId: req.user?.id || 'anonymous'
            });

            res.json({
                success: true,
                message: savedMessage,
                tool_results: toolResults,
                usage: finalCompletion.usage,
                chatbot_type: chatbotType
            });
        } else {
            // Save assistant message without tool calls
            const savedMessage = await chatSessionService.addMessage(sessionId, {
                role: 'assistant',
                content: assistantMessage.content,
                metadata: {
                    chatbotType,
                    modelUsed: session.metadata?.model || chatbotConfig.defaultModel
                }
            });

            logger.info('[ModularChatRoutes] Message processed without tools', {
                chatbotType,
                sessionId,
                userId: req.user?.id || 'anonymous'
            });

            res.json({
                success: true,
                message: savedMessage,
                usage: completion.usage,
                chatbot_type: chatbotType
            });
        }
    } catch (error) {
        logger.error('[ModularChatRoutes] Error processing modular message', {
            sessionId: req.params.sessionId,
            error: error.message
        });
        res.status(500).json({
            success: false,
            error: error.message
        });
    }
});

/**
 * @route   GET /api/v1/modular-chat/sessions/:sessionId/messages
 * @desc    Get messages for a specific chatbot session
 * @access  Public (supports anonymous for certain chatbot types)
 */
router.get('/sessions/:sessionId/messages', authenticateChatbotToken, async (req, res) => {
    try {
        const { limit = 50, offset = 0 } = req.query;
        const sessionId = req.params.sessionId;
        
        // Get session to verify access and get chatbot type
        const session = await chatSessionService.getSession(sessionId);
        if (!session) {
            return res.status(404).json({
                success: false,
                error: 'Session not found'
            });
        }

        // Verify access (allow anonymous for anonymous sessions)
        if (session.user_id && session.user_id !== req.user?.id && !(req.user?.system_role === 'master_admin')) {
            return res.status(403).json({
                success: false,
                error: 'Access denied'
            });
        }

        const messages = await chatSessionService.getMessages(
            sessionId,
            { limit: parseInt(limit), offset: parseInt(offset) }
        );

        res.json({
            success: true,
            messages,
            chatbot_type: session.metadata?.chatbotType,
            session_info: {
                id: session.id,
                title: session.title,
                created_at: session.created_at,
                chatbot_type: session.metadata?.chatbotType
            }
        });
    } catch (error) {
        logger.error('[ModularChatRoutes] Error getting modular messages', {
            sessionId: req.params.sessionId,
            error: error.message
        });
        res.status(500).json({
            success: false,
            error: error.message
        });
    }
});

/**
 * @route   GET /api/v1/modular-chat/chatbot/:type/tools
 * @desc    Get available tools for a specific chatbot type
 * @access  Public
 */
router.get('/chatbot/:type/tools', authenticateChatbotToken, async (req, res) => {
    try {
        const chatbotType = req.params.type;
        
        // Validate chatbot type
        if (!chatbotFactory.hasChatbotType(chatbotType)) {
            return res.status(404).json({
                success: false,
                error: `Unknown chatbot type: ${chatbotType}`
            });
        }

        // Validate access
        if (!chatbotFactory.validateAccess(chatbotType, req.user)) {
            return res.status(403).json({
                success: false,
                error: 'Access denied for this chatbot type'
            });
        }

        // Get tool executor and available tools
        const toolExecutor = await chatbotFactory.getToolExecutor(chatbotType);
        const tools = toolExecutor.getAvailableTools({
            userId: req.user?.id || null,
            organizationId: req.user?.organization_id || null,
            chatType: chatbotType,
            userPermissions: req.user?.permissions || []
        });

        const chatbotConfig = chatbotFactory.getChatbotConfig(chatbotType);

        res.json({
            success: true,
            chatbot_type: chatbotType,
            chatbot_name: chatbotConfig.name,
            tools: tools.map(t => ({
                name: t.function.name,
                description: t.function.description,
                parameters: t.function.parameters
            })),
            metadata: chatbotConfig.metadata
        });
    } catch (error) {
        logger.error('[ModularChatRoutes] Error getting chatbot tools', {
            chatbotType: req.params.type,
            userId: req.user?.id || 'anonymous',
            error: error.message
        });
        res.status(500).json({
            success: false,
            error: error.message
        });
    }
});

/**
 * @route   POST /api/v1/modular-chat/preview/:type
 * @desc    Preview a chatbot configuration without creating a session
 * @access  Public
 */
router.post('/preview/:type', authenticateChatbotToken, async (req, res) => {
    try {
        const chatbotType = req.params.type;
        
        // Validate chatbot type
        if (!chatbotFactory.hasChatbotType(chatbotType)) {
            return res.status(404).json({
                success: false,
                error: `Unknown chatbot type: ${chatbotType}`
            });
        }

        // Validate access
        if (!chatbotFactory.validateAccess(chatbotType, req.user)) {
            return res.status(403).json({
                success: false,
                error: 'Access denied for this chatbot type'
            });
        }

        const chatbotConfig = chatbotFactory.getChatbotConfig(chatbotType);
        const toolExecutor = await chatbotFactory.getToolExecutor(chatbotType);
        
        const availableTools = toolExecutor.getAvailableTools({
            userId: req.user?.id || null,
            organizationId: req.user?.organization_id || null,
            chatType: chatbotType,
            userPermissions: req.user?.permissions || []
        });

        res.json({
            success: true,
            chatbot: {
                type: chatbotType,
                name: chatbotConfig.name,
                description: chatbotConfig.description,
                allowAnonymous: chatbotConfig.allowAnonymous,
                defaultModel: chatbotConfig.defaultModel,
                defaultTemperature: chatbotConfig.defaultTemperature,
                metadata: chatbotConfig.metadata
            },
            available_tools: availableTools.map(t => t.function.name),
            access_level: req.user ? 'authenticated' : 'anonymous',
            preview_message: this.generatePreviewMessage(chatbotConfig)
        });
    } catch (error) {
        logger.error('[ModularChatRoutes] Error previewing chatbot', {
            chatbotType: req.params.type,
            userId: req.user?.id || 'anonymous',
            error: error.message
        });
        res.status(500).json({
            success: false,
            error: error.message
        });
    }
});

/**
 * @route   DELETE /api/v1/modular-chat/sessions/:sessionId
 * @desc    End a modular chat session
 * @access  Public (supports anonymous sessions)
 */
router.delete('/sessions/:sessionId', authenticateChatbotToken, async (req, res) => {
    try {
        const session = await chatSessionService.getSession(req.params.sessionId);
        
        if (!session) {
            return res.status(404).json({
                success: false,
                error: 'Session not found'
            });
        }

        // Verify access (allow anonymous sessions to be ended)
        if (session.user_id && session.user_id !== req.user?.id && !(req.user?.system_role === 'master_admin')) {
            return res.status(403).json({
                success: false,
                error: 'Access denied'
            });
        }

        await chatSessionService.endSession(req.params.sessionId);

        logger.info('[ModularChatRoutes] Ended modular session', {
            sessionId: req.params.sessionId,
            chatbotType: session.metadata?.chatbotType,
            userId: req.user?.id || 'anonymous'
        });

        res.json({
            success: true,
            message: 'Session ended successfully',
            chatbot_type: session.metadata?.chatbotType
        });
    } catch (error) {
        logger.error('[ModularChatRoutes] Error ending modular session', {
            sessionId: req.params.sessionId,
            error: error.message
        });
        res.status(500).json({
            success: false,
            error: error.message
        });
    }
});

/**
 * Generate a preview message for a chatbot type
 * @param {Object} config - Chatbot configuration
 * @returns {string} Preview message
 */
function generatePreviewMessage(config) {
    switch (config.metadata.purpose) {
        case 'lead_generation':
            return "Hi! I'm here to help you get started with ClearVoice AI. I'll collect some basic information to get you set up with a demo.";
        case 'escalation_rule_creation':
            return "Hello! I'm your escalation specialist. I'll help you create smart escalation rules for your AI receptionist through a simple conversation.";
        default:
            return `Hi! I'm your ${config.name}. How can I help you today?`;
    }
}

export default router;