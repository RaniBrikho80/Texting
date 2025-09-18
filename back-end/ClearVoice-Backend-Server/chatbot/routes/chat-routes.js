import express from 'express';
import { authenticateChatbotToken, requireChatbotAuth } from '../../src/shared/middleware/chatbot-auth.js';
import openRouterService from '../services/OpenRouterService.js';
import chatSessionService from '../services/ChatSessionService.js';
import toolExecutor from '../services/ToolExecutor.js';
import { logInfo, logError, logWarn, logDebug } from '../../logger.js';

const router = express.Router();

// Use logger functions directly
const logger = {
    info: logInfo,
    error: logError,
    warn: logWarn,
    debug: logDebug
};

/**
 * @route   POST /api/v1/chat/sessions
 * @desc    Create a new chat session
 * @access  Public (allows anonymous users for lead generation)
 */
router.post('/sessions', authenticateChatbotToken, async (req, res) => {
    try {
        const { metadata = {} } = req.body;
        
        // Support both authenticated and anonymous users
        const userId = req.user?.id || null;
        const sessionMetadata = {
            ...metadata,
            organizationId: req.user?.organization_id || null,
            userEmail: req.user?.email || null,
            userName: req.user?.full_name || null,
            isAnonymous: !req.user // Flag to track anonymous sessions
        };
        
        const session = await chatSessionService.createSession(userId, sessionMetadata);

        res.json({
            success: true,
            session
        });
    } catch (error) {
        logger.error('[ChatRoutes] Error creating session', {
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
 * @route   GET /api/v1/chat/sessions/:sessionId
 * @desc    Get session details
 * @access  Protected
 */
router.get('/sessions/:sessionId', authenticateChatbotToken, requireChatbotAuth, async (req, res) => {
    try {
        const session = await chatSessionService.getSession(req.params.sessionId);
        
        if (!session) {
            return res.status(404).json({
                success: false,
                error: 'Session not found'
            });
        }

        // Verify user has access to this session
        if (session.user_id !== req.user.id && !(req.user.system_role === 'master_admin')) {
            return res.status(403).json({
                success: false,
                error: 'Access denied'
            });
        }

        res.json({
            success: true,
            session
        });
    } catch (error) {
        logger.error('[ChatRoutes] Error getting session', {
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
 * @route   GET /api/v1/chat/sessions/:sessionId/messages
 * @desc    Get session messages
 * @access  Protected
 */
router.get('/sessions/:sessionId/messages', authenticateChatbotToken, requireChatbotAuth, async (req, res) => {
    try {
        const { limit = 50, offset = 0 } = req.query;
        
        // Verify session access
        const session = await chatSessionService.getSession(req.params.sessionId);
        if (!session || (session.user_id !== req.user.id && !(req.user.system_role === 'master_admin'))) {
            return res.status(403).json({
                success: false,
                error: 'Access denied'
            });
        }

        const messages = await chatSessionService.getMessages(
            req.params.sessionId,
            { limit: parseInt(limit), offset: parseInt(offset) }
        );

        res.json({
            success: true,
            messages
        });
    } catch (error) {
        logger.error('[ChatRoutes] Error getting messages', {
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
 * @route   POST /api/v1/chat/sessions/:sessionId/messages
 * @desc    Send a message (non-streaming)
 * @access  Public (allows anonymous users for lead generation)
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

        // Verify session access
        const session = await chatSessionService.getSession(sessionId);
        if (!session || (session.user_id !== req.user.id && !(req.user.system_role === 'master_admin'))) {
            return res.status(403).json({
                success: false,
                error: 'Access denied'
            });
        }

        // Add user message
        await chatSessionService.addMessage(sessionId, {
            role: 'user',
            content,
            metadata
        });

        // Get conversation history
        const messages = await chatSessionService.getMessages(sessionId);
        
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

        // Get available tools for this context (handle null organization_id)
        const availableTools = toolExecutor.getAvailableTools({
            userId: req.user.id,
            organizationId: req.user.organization_id || null, // Allow null for sign-up flow
            sessionId,
            chatType: session.metadata?.contextType,
            userPermissions: req.user.permissions || []
        });

        // Create completion
        const completion = await openRouterService.createChatCompletion(
            openRouterMessages,
            {
                model: session.metadata?.model,
                temperature: session.metadata?.temperature,
                tools: availableTools,
                maxTokens: session.metadata?.maxTokens
            }
        );

        const assistantMessage = completion.choices[0].message;

        // Handle tool calls if present
        if (assistantMessage.tool_calls && assistantMessage.tool_calls.length > 0) {
            // Save assistant message with tool calls
            await chatSessionService.addMessage(sessionId, {
                role: 'assistant',
                content: assistantMessage.content || '',
                toolCalls: assistantMessage.tool_calls
            });

            // Execute tool calls
            const toolResults = [];
            for (const toolCall of assistantMessage.tool_calls) {
                const result = await toolExecutor.execute(toolCall, {
                    userId: req.user.id,
                    organizationId: req.user.organization_id || null, // Allow null for sign-up flow
                    sessionId
                });
                
                // Save tool result
                await chatSessionService.addMessage(sessionId, {
                    role: 'tool',
                    content: result.content,
                    toolCallId: result.toolCallId
                });
                
                toolResults.push(result);
            }

            // Get final response after tool execution
            const updatedMessages = await chatSessionService.getMessages(sessionId);
            const finalMessages = updatedMessages.map(msg => ({
                role: msg.role,
                content: msg.content,
                tool_calls: msg.tool_calls,
                tool_call_id: msg.tool_call_id
            }));

            if (session.metadata?.systemPrompt) {
                finalMessages.unshift({
                    role: 'system',
                    content: session.metadata.systemPrompt
                });
            }

            const finalCompletion = await openRouterService.createChatCompletion(
                finalMessages,
                {
                    model: session.metadata?.model,
                    temperature: session.metadata?.temperature,
                    maxTokens: session.metadata?.maxTokens
                }
            );

            const finalAssistantMessage = finalCompletion.choices[0].message;
            
            // Save final assistant message
            const savedMessage = await chatSessionService.addMessage(sessionId, {
                role: 'assistant',
                content: finalAssistantMessage.content
            });

            res.json({
                success: true,
                message: savedMessage,
                toolResults,
                usage: finalCompletion.usage
            });
        } else {
            // Save assistant message
            const savedMessage = await chatSessionService.addMessage(sessionId, {
                role: 'assistant',
                content: assistantMessage.content
            });

            res.json({
                success: true,
                message: savedMessage,
                usage: completion.usage
            });
        }
    } catch (error) {
        logger.error('[ChatRoutes] Error sending message', {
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
 * @route   DELETE /api/v1/chat/sessions/:sessionId
 * @desc    End a chat session
 * @access  Protected
 */
router.delete('/sessions/:sessionId', authenticateChatbotToken, requireChatbotAuth, async (req, res) => {
    try {
        const session = await chatSessionService.getSession(req.params.sessionId);
        
        if (!session) {
            return res.status(404).json({
                success: false,
                error: 'Session not found'
            });
        }

        // Verify user has access
        if (session.user_id !== req.user.id && !(req.user.system_role === 'master_admin')) {
            return res.status(403).json({
                success: false,
                error: 'Access denied'
            });
        }

        await chatSessionService.endSession(req.params.sessionId);

        res.json({
            success: true,
            message: 'Session ended successfully'
        });
    } catch (error) {
        logger.error('[ChatRoutes] Error ending session', {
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
 * @route   GET /api/v1/chat/sessions
 * @desc    Get user's active sessions
 * @access  Protected
 */
router.get('/sessions', authenticateChatbotToken, requireChatbotAuth, async (req, res) => {
    try {
        const sessions = await chatSessionService.getUserActiveSessions(req.user.id);
        
        res.json({
            success: true,
            sessions
        });
    } catch (error) {
        logger.error('[ChatRoutes] Error getting user sessions', {
            userId: req.user.id,
            error: error.message
        });
        res.status(500).json({
            success: false,
            error: error.message
        });
    }
});

/**
 * @route   GET /api/v1/chat/tools
 * @desc    Get available tools for the current user
 * @access  Protected
 */
router.get('/tools', authenticateChatbotToken, requireChatbotAuth, async (req, res) => {
    try {
        const { contextType = 'general' } = req.query;
        
        const tools = toolExecutor.getAvailableTools({
            userId: req.user.id,
            organizationId: req.user.organization_id || null, // Allow null for sign-up flow
            chatType: contextType,
            userPermissions: req.user.permissions || []
        });

        res.json({
            success: true,
            tools: tools.map(t => ({
                name: t.function.name,
                description: t.function.description,
                parameters: t.function.parameters
            }))
        });
    } catch (error) {
        logger.error('[ChatRoutes] Error getting tools', {
            userId: req.user.id,
            error: error.message
        });
        res.status(500).json({
            success: false,
            error: error.message
        });
    }
});

/**
 * @route   POST /api/v1/chat/context-session
 * @desc    Get or create a session for a specific context
 * @access  Protected
 */
router.post('/context-session', authenticateChatbotToken, requireChatbotAuth, async (req, res) => {
    try {
        const { contextKey, metadata = {} } = req.body;
        
        if (!contextKey) {
            return res.status(400).json({
                success: false,
                error: 'Context key is required'
            });
        }

        const session = await chatSessionService.getOrCreateContextSession(
            req.user.id,
            contextKey,
            {
                ...metadata,
                organizationId: req.user.organization_id || null // Allow null for sign-up flow
            }
        );

        res.json({
            success: true,
            session
        });
    } catch (error) {
        logger.error('[ChatRoutes] Error getting context session', {
            userId: req.user.id,
            contextKey: req.body.contextKey,
            error: error.message
        });
        res.status(500).json({
            success: false,
            error: error.message
        });
    }
});

/**
 * @route   GET /api/v1/chat/sessions/:sessionId/analytics
 * @desc    Get session analytics
 * @access  Protected
 */
router.get('/sessions/:sessionId/analytics', authenticateChatbotToken, requireChatbotAuth, async (req, res) => {
    try {
        const session = await chatSessionService.getSession(req.params.sessionId);
        
        if (!session) {
            return res.status(404).json({
                success: false,
                error: 'Session not found'
            });
        }

        // Verify user has access
        if (session.user_id !== req.user.id && !(req.user.system_role === 'master_admin')) {
            return res.status(403).json({
                success: false,
                error: 'Access denied'
            });
        }

        const analytics = await chatSessionService.getSessionAnalytics(req.params.sessionId);

        res.json({
            success: true,
            analytics
        });
    } catch (error) {
        logger.error('[ChatRoutes] Error getting session analytics', {
            sessionId: req.params.sessionId,
            error: error.message
        });
        res.status(500).json({
            success: false,
            error: error.message
        });
    }
});

export default router;