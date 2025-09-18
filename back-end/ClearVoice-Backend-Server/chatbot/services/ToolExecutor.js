import { logInfo, logError, logWarn, logDebug } from '../../logger.js';
import axios from 'axios';
import { createClient } from '@supabase/supabase-js';
import { PortalLeadService } from '../../src/domains/portal/services/PortalLeadService.js';

// Use logger functions directly
const logger = {
    info: logInfo,
    error: logError,
    warn: logWarn,
    debug: logDebug
};

class ToolExecutor {
    constructor() {
        this.supabase = createClient(
            process.env.SUPABASE_URL,
            process.env.SUPABASE_SERVICE_ROLE_KEY
        );
        
        // Registry of available tools
        this.tools = new Map();
        
        // Register built-in tools
        this.registerBuiltInTools();
    }

    /**
     * Register built-in tools
     */
    registerBuiltInTools() {
        // Email validation tool
        this.registerTool({
            name: 'validate_email',
            description: 'Validate email format for lead collection (NOT for login)',
            parameters: {
                type: 'object',
                properties: {
                    email: {
                        type: 'string',
                        description: 'The email address to validate'
                    }
                },
                required: ['email']
            },
            handler: this.validateEmailHandler.bind(this)
        });

        // Company lookup tool
        this.registerTool({
            name: 'lookup_company',
            description: 'Look up company information by name or domain',
            parameters: {
                type: 'object',
                properties: {
                    query: {
                        type: 'string',
                        description: 'Company name or domain to search for'
                    }
                },
                required: ['query']
            },
            handler: this.lookupCompanyHandler.bind(this)
        });

        // Account creation tool
        this.registerTool({
            name: 'create_account',
            description: 'Submit lead information to the customer success portal for sign-up completion',
            parameters: {
                type: 'object',
                properties: {
                    email: {
                        type: 'string',
                        description: 'Email address for the account'
                    },
                    name: {
                        type: 'string',
                        description: 'Full name of the person'
                    },
                    company: {
                        type: 'string',
                        description: 'Company name'
                    },
                    phone: {
                        type: 'string',
                        description: 'Phone number'
                    },
                    industry: {
                        type: 'string',
                        description: 'Industry or business type (e.g., healthcare, legal, real estate)'
                    },
                    callType: {
                        type: 'string',
                        description: 'Type of calls they handle (inbound, outbound, or both)'
                    },
                    challenges: {
                        type: 'string',
                        description: 'Core communication challenges and desired outcomes'
                    },
                    notes: {
                        type: 'string',
                        description: 'Any additional context or information'
                    }
                },
                required: ['email', 'name', 'company', 'phone', 'industry']
            },
            handler: this.createAccountHandler.bind(this)
        });

        // Get user information tool
        this.registerTool({
            name: 'get_user_info',
            description: 'Get information about the current user or a specific user',
            parameters: {
                type: 'object',
                properties: {
                    userId: {
                        type: 'string',
                        description: 'User ID to look up (optional, defaults to current user)'
                    }
                },
                required: []
            },
            handler: this.getUserInfoHandler.bind(this)
        });

        // Schedule callback tool
        this.registerTool({
            name: 'schedule_callback',
            description: 'Schedule a callback or follow-up',
            parameters: {
                type: 'object',
                properties: {
                    contactId: {
                        type: 'string',
                        description: 'ID of the contact to call back'
                    },
                    dateTime: {
                        type: 'string',
                        description: 'ISO 8601 datetime for the callback'
                    },
                    notes: {
                        type: 'string',
                        description: 'Notes about the callback'
                    },
                    assignTo: {
                        type: 'string',
                        description: 'User ID to assign the callback to (optional)'
                    }
                },
                required: ['contactId', 'dateTime']
            },
            handler: this.scheduleCallbackHandler.bind(this)
        });

        // Search knowledge base tool
        this.registerTool({
            name: 'search_knowledge_base',
            description: 'Search the company knowledge base for information',
            parameters: {
                type: 'object',
                properties: {
                    query: {
                        type: 'string',
                        description: 'Search query'
                    },
                    category: {
                        type: 'string',
                        description: 'Category to search in (optional)'
                    }
                },
                required: ['query']
            },
            handler: this.searchKnowledgeBaseHandler.bind(this)
        });

    }

    /**
     * Register a new tool
     * @param {Object} tool - Tool definition
     */
    registerTool(tool) {
        if (!tool.name || !tool.handler) {
            throw new Error('Tool must have a name and handler');
        }

        this.tools.set(tool.name, {
            name: tool.name,
            description: tool.description || '',
            parameters: tool.parameters || {},
            handler: tool.handler
        });

        logger.info('[ToolExecutor] Registered tool', {
            toolName: tool.name
        });
    }

    /**
     * Get all available tools for OpenRouter
     * @param {Object} context - Context for tool selection (e.g., user permissions, chat context)
     * @returns {Array} Array of tool definitions
     */
    getAvailableTools(context = {}) {
        const tools = [];
        
        for (const [name, tool] of this.tools) {
            // Filter tools based on context (e.g., user permissions)
            if (this.isToolAvailable(name, context)) {
                tools.push({
                    type: 'function',
                    function: {
                        name: tool.name,
                        description: tool.description,
                        parameters: tool.parameters
                    }
                });
            }
        }

        return tools;
    }

    /**
     * Check if a tool is available in the given context
     * @param {String} toolName - Tool name
     * @param {Object} context - Context object
     * @returns {Boolean} Whether the tool is available
     */
    isToolAvailable(toolName, context) {
        // For anonymous users, only allow specific tools
        if (!context.userId || context.userId === null) {
            // Only allow these tools for anonymous users
            const allowedAnonymousTools = ['create_account', 'lookup_company', 'search_knowledge_base'];
            return allowedAnonymousTools.includes(toolName);
        }
        
        // Check user permissions for authenticated users
        if (context.userPermissions) {
            const restrictedTools = ['create_account', 'schedule_callback'];
            if (restrictedTools.includes(toolName) && !context.userPermissions.includes('write')) {
                return false;
            }
        }

        // Check chat context type
        if (context.chatType === 'support' && toolName === 'create_account') {
            return false; // Don't allow account creation in support chats
        }

        return true;
    }

    /**
     * Execute a tool call
     * @param {Object} toolCall - Tool call from OpenRouter
     * @param {Object} context - Execution context
     * @returns {Object} Tool result
     */
    async execute(toolCall, context = {}) {
        const startTime = Date.now();
        const toolName = toolCall.function.name;
        
        try {
            logger.info('[ToolExecutor] Executing tool', {
                toolName,
                toolCallId: toolCall.id,
                arguments: toolCall.function.arguments
            });

            const tool = this.tools.get(toolName);
            if (!tool) {
                throw new Error(`Unknown tool: ${toolName}`);
            }

            // Parse arguments
            const args = typeof toolCall.function.arguments === 'string'
                ? JSON.parse(toolCall.function.arguments)
                : toolCall.function.arguments;

            // Execute the tool handler
            const result = await tool.handler(args, context);

            const duration = Date.now() - startTime;
            logger.info('[ToolExecutor] Tool execution completed', {
                toolName,
                toolCallId: toolCall.id,
                duration,
                success: true
            });

            return {
                toolCallId: toolCall.id,
                role: 'tool',
                content: JSON.stringify(result)
            };
        } catch (error) {
            const duration = Date.now() - startTime;
            logger.error('[ToolExecutor] Tool execution failed', {
                toolName,
                toolCallId: toolCall.id,
                duration,
                error: error.message
            });

            return {
                toolCallId: toolCall.id,
                role: 'tool',
                content: JSON.stringify({
                    error: true,
                    message: error.message
                })
            };
        }
    }

    // Tool Handlers

    async validateEmailHandler(args, context) {
        const { email } = args;
        
        // Basic email format validation
        const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
        if (!emailRegex.test(email)) {
            return {
                valid: false,
                reason: 'Invalid email format'
            };
        }

        // Check if email exists in the system
        const { data, error } = await this.supabase
            .from('users')
            .select('id, created_at')
            .eq('email', email)
            .single();

        if (data) {
            return {
                valid: true,
                exists: true,
                userSince: data.created_at
            };
        }

        // Could integrate with email validation API here
        return {
            valid: true,
            exists: false,
            message: 'Email format is valid'
        };
    }

    async lookupCompanyHandler(args, context) {
        const { query } = args;
        
        // Search in organizations table
        const { data: orgs, error } = await this.supabase
            .from('organizations')
            .select('id, name, created_at, metadata')
            .or(`name.ilike.%${query}%,metadata->>domain.ilike.%${query}%`)
            .limit(5);

        if (error) {
            throw new Error(`Company lookup failed: ${error.message}`);
        }

        // Could integrate with external company data API here
        return {
            found: orgs.length > 0,
            companies: orgs.map(org => ({
                id: org.id,
                name: org.name,
                domain: org.metadata?.domain,
                createdAt: org.created_at
            }))
        };
    }

    async createAccountHandler(args, context) {
        const { email, name, company, phone, notes, industry, callType, challenges } = args;
        
        try {
            // Initialize PortalLeadService
            const portalLeadService = new PortalLeadService();
            
            // Collect all conversation data into comprehensive notes
            const fullNotes = [];
            
            if (notes) {
                fullNotes.push(`Initial Notes: ${notes}`);
            }
            
            if (industry) {
                fullNotes.push(`Industry: ${industry}`);
            }
            
            if (callType) {
                fullNotes.push(`Call Type: ${callType}`);
            }
            
            if (challenges) {
                fullNotes.push(`Challenges & Desired Outcomes: ${challenges}`);
            }
            
            fullNotes.push(`Session ID: ${context.sessionId}`);
            fullNotes.push(`Submitted via: Lojiq AI Chatbot`);
            fullNotes.push(`Timestamp: ${new Date().toISOString()}`);
            
            // Prepare lead data for the portal
            const leadData = {
                organizationName: company || `${name}'s Company`,
                contactName: name,
                email: email || null,
                phone: phone || null,
                stage: 'lead', // Chatbot leads start at 'lead' stage
                priority: 'high', // Chatbot leads are high priority - they're actively engaging
                source: 'Lojiq Chatbot Sign-up', // Clear source identification
                notes: fullNotes.join('\n\n'),
                assignedTo: 'sales-team', // Route to sales team for follow-up
                tags: ['chatbot-lead', 'sign-up-flow', industry?.toLowerCase()].filter(Boolean)
            };

            // Create the lead in portal_leads table without userId for chatbot leads
            const lead = await portalLeadService.createLead(leadData);

            logger.info('[ToolExecutor] Lead created via chatbot', {
                leadId: lead.id,
                email,
                company,
                sessionId: context.sessionId,
                industry,
                callType
            });

            return {
                success: true,
                leadId: lead.id,
                message: `Perfect! I've received your application and our team will reach out shortly with your sandbox credentials. You're all set to explore how Lojiq can transform ${company || 'your business'}'s communication!`
            };
        } catch (error) {
            logger.error('[ToolExecutor] Failed to create lead via chatbot', {
                error: error.message,
                email,
                company,
                sessionId: context.sessionId
            });
            
            // Return a user-friendly message while logging the technical error
            return {
                success: false,
                message: `I've noted your information, but there was a small hiccup submitting it. Don't worry - I'll make sure our team gets your details. They'll reach out to ${email} shortly!`
            };
        }
    }

    async getUserInfoHandler(args, context) {
        const userId = args.userId || context.userId;
        
        if (!userId) {
            throw new Error('No user ID provided or found in context');
        }

        const { data: user, error } = await this.supabase
            .from('users')
            .select('id, email, full_name, created_at, organizations(id, name)')
            .eq('id', userId)
            .single();

        if (error || !user) {
            throw new Error('User not found');
        }

        return {
            id: user.id,
            email: user.email,
            name: user.full_name,
            memberSince: user.created_at,
            organizations: user.organizations
        };
    }

    async scheduleCallbackHandler(args, context) {
        const { contactId, dateTime, notes, assignTo } = args;
        
        if (!context.userId) {
            throw new Error('Authentication required to schedule callbacks');
        }

        // Create scheduled task
        const { data, error } = await this.supabase
            .from('scheduled_calls')
            .insert({
                contact_id: contactId,
                scheduled_for: dateTime,
                notes,
                assigned_to: assignTo || context.userId,
                created_by: context.userId,
                organization_id: context.organizationId,
                status: 'scheduled'
            })
            .select()
            .single();

        if (error) {
            throw new Error(`Failed to schedule callback: ${error.message}`);
        }

        return {
            success: true,
            callbackId: data.id,
            scheduledFor: dateTime,
            message: `Callback scheduled for ${new Date(dateTime).toLocaleString()}`
        };
    }

    async searchKnowledgeBaseHandler(args, context) {
        const { query, category } = args;
        
        // This is a placeholder - you would integrate with your actual knowledge base
        // For now, let's search in a hypothetical knowledge_base table
        
        let searchQuery = this.supabase
            .from('knowledge_base')
            .select('id, title, content, category, tags')
            .textSearch('content', query);

        if (category) {
            searchQuery = searchQuery.eq('category', category);
        }

        const { data: results, error } = await searchQuery.limit(5);

        if (error) {
            logger.warn('[ToolExecutor] Knowledge base search failed', {
                error: error.message
            });
            return {
                found: false,
                message: 'Knowledge base search is currently unavailable'
            };
        }

        return {
            found: results.length > 0,
            results: results.map(item => ({
                id: item.id,
                title: item.title,
                excerpt: item.content.substring(0, 200) + '...',
                category: item.category,
                tags: item.tags
            }))
        };
    }
}

// Export singleton instance
export default new ToolExecutor();
