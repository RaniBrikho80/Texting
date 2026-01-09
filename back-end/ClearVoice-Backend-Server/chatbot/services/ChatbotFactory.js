import { logInfo, logError, logWarn, logCritical } from '../../logger.js';
import { ESCALATION_PHRASE_PROMPT } from './EscalationPhrasePrompt.js';
import { LEAD_COLLECTION_PROMPT } from './LeadCollectionPrompt.js';

// Use logger functions directly
// Override logger for escalation chatbot debugging
const logger = {
    info: (message, data) => {
        console.log(`🏭 [CHATBOT_FACTORY] ${message}`, data || '');
    },
    error: (message, data) => {
        console.log(`🔴 [CHATBOT_FACTORY_ERROR] ${message}`, data || '');
    },
    warn: (message, data) => {
        console.log(`⚠️ [CHATBOT_FACTORY_WARN] ${message}`, data || '');
    }
};

/**
 * Chatbot Factory - Creates and manages different types of chatbots
 * Each chatbot type has its own prompt, tools, and configuration
 * This enables infinite chatbot types without conflicts
 */
class ChatbotFactory {
    constructor() {
        this.chatbotTypes = new Map();
        this.toolExecutors = new Map();
        
        // Register built-in chatbot types
        this.registerBuiltInChatbots();
    }

    /**
     * Register built-in chatbot types
     */
    registerBuiltInChatbots() {
        // Lead Collection Chatbot (original website chatbot)
        this.registerChatbotType({
            type: 'lead_collection',
            name: 'Lead Collection Chatbot',
            description: 'Collects leads for ClearVoice sign-ups',
            systemPrompt: LEAD_COLLECTION_PROMPT,
            allowAnonymous: true,
            defaultModel: 'anthropic/claude-sonnet-4-5-20250514',
            defaultTemperature: 0.7,
            tools: ['create_account', 'lookup_company', 'search_knowledge_base', 'validate_email'],
            metadata: {
                purpose: 'lead_generation',
                target_audience: 'potential_customers',
                privacy_level: 'public'
            }
        });

        // Escalation Phrase Generator Chatbot (new dedicated chatbot)
        this.registerChatbotType({
            type: 'escalation_phrase_generator',
            name: 'Escalation Phrase Generator',
            description: 'Helps users create smart escalation rules for AI receptionists',
            systemPrompt: ESCALATION_PHRASE_PROMPT,
            allowAnonymous: true,
            defaultModel: 'anthropic/claude-sonnet-4-5-20250514',
            defaultTemperature: 0.7,
            tools: ['generate_escalation_rules', 'validate_escalation_rules', 'save_escalation_rules'],
            metadata: {
                purpose: 'escalation_rule_creation',
                target_audience: 'clearvoice_customers',
                privacy_level: 'authenticated',
                requires_organization: true
            }
        });
    }

    /**
     * Register a new chatbot type
     * @param {Object} config - Chatbot configuration
     */
    registerChatbotType(config) {
        const {
            type,
            name,
            description,
            systemPrompt,
            allowAnonymous = false,
            defaultModel = 'anthropic/claude-sonnet-4-5-20250514',
            defaultTemperature = 0.7,
            tools = [],
            metadata = {}
        } = config;

        if (!type || !name || !systemPrompt) {
            throw new Error('Chatbot type must have type, name, and systemPrompt');
        }

        const chatbotConfig = {
            type,
            name,
            description,
            systemPrompt,
            allowAnonymous,
            defaultModel,
            defaultTemperature,
            tools,
            metadata,
            registeredAt: new Date().toISOString()
        };

        this.chatbotTypes.set(type, chatbotConfig);

        logger.error('[ChatbotFactory] Registered chatbot type', {
            type,
            name,
            toolCount: tools.length,
            allowAnonymous
        });
    }

    /**
     * Get chatbot configuration by type
     * @param {string} type - Chatbot type
     * @returns {Object} Chatbot configuration
     */
    getChatbotConfig(type) {
        const config = this.chatbotTypes.get(type);
        if (!config) {
            throw new Error(`Unknown chatbot type: ${type}`);
        }
        return config;
    }

    /**
     * Get all registered chatbot types
     * @returns {Array} Array of chatbot configurations
     */
    getAllChatbotTypes() {
        return Array.from(this.chatbotTypes.values());
    }

    /**
     * Check if a chatbot type exists
     * @param {string} type - Chatbot type
     * @returns {boolean} Whether the type exists
     */
    hasChatbotType(type) {
        return this.chatbotTypes.has(type);
    }

    /**
     * Get tool executor for a specific chatbot type
     * @param {string} type - Chatbot type
     * @returns {Object} Tool executor instance
     */
    async getToolExecutor(type) {
        logger.error('[ChatbotFactory] Getting tool executor', {
            type,
            hasCached: this.toolExecutors.has(type),
            availableTypes: Array.from(this.chatbotTypes.keys())
        });
        
        if (!this.toolExecutors.has(type)) {
            logger.error('[ChatbotFactory] Tool executor not cached, loading...', { type });
            // Lazy load tool executor for this chatbot type
            await this.loadToolExecutor(type);
        }
        
        const executor = this.toolExecutors.get(type);
        
        if (!executor) {
            logger.error('[ChatbotFactory] Tool executor not available after loading', {
                type,
                availableExecutors: Array.from(this.toolExecutors.keys()),
                registeredTypes: Array.from(this.chatbotTypes.keys())
            });
            throw new Error(`Tool executor not available for chatbot type: ${type}`);
        }
        
        logger.error('[ChatbotFactory] Tool executor retrieved successfully', {
            type,
            executorType: executor.constructor?.name || 'unknown'
        });
        
        return executor;
    }

    /**
     * Load tool executor for a chatbot type
     * @param {string} type - Chatbot type
     */
    async loadToolExecutor(type) {
        logger.error('[ChatbotFactory] Starting tool executor loading', {
            type,
            existingExecutors: Array.from(this.toolExecutors.keys())
        });
        
        const config = this.getChatbotConfig(type);
        
        try {
            let ToolExecutorClass;
            
            // Load the appropriate tool executor based on chatbot type
            switch (type) {
                case 'lead_collection':
                    logger.error('[ChatbotFactory] Loading main ToolExecutor for lead collection');
                    // Use the main ToolExecutor for lead collection
                    const { default: MainToolExecutor } = await import('./ToolExecutor.js');
                    this.toolExecutors.set(type, MainToolExecutor);
                    logger.error('[ChatbotFactory] MainToolExecutor loaded successfully', {
                        type,
                        executorType: MainToolExecutor?.constructor?.name || 'unknown'
                    });
                    break;
                    
                case 'escalation_phrase_generator':
                    logger.error('[ChatbotFactory] Loading EscalationToolExecutor');
                    // Use dedicated escalation tool executor
                    const { default: EscalationToolExecutor } = await import('./EscalationToolExecutor.js');
                    const escalationExecutor = new EscalationToolExecutor();
                    this.toolExecutors.set(type, escalationExecutor);
                    logger.error('[ChatbotFactory] EscalationToolExecutor instantiated successfully', {
                        type,
                        executorType: escalationExecutor.constructor.name,
                        hasGetAvailableTools: typeof escalationExecutor.getAvailableTools === 'function',
                        hasExecute: typeof escalationExecutor.execute === 'function'
                    });
                    break;
                    
                default:
                    logger.error('[ChatbotFactory] Loading custom tool executor', { type });
                    // For custom chatbot types, try to load a custom tool executor
                    try {
                        const { default: CustomToolExecutor } = await import(`./toolExecutors/${type}ToolExecutor.js`);
                        this.toolExecutors.set(type, new CustomToolExecutor());
                        logger.error('[ChatbotFactory] Custom tool executor loaded', { type });
                    } catch (error) {
                        logger.warn('[ChatbotFactory] Custom tool executor not found, using generic', {
                            type,
                            error: error.message
                        });
                        // Fallback to a generic tool executor
                        const { GenericToolExecutor } = await import('./GenericToolExecutor.js');
                        this.toolExecutors.set(type, new GenericToolExecutor(config.tools));
                        logger.error('[ChatbotFactory] Generic tool executor loaded', { type });
                    }
                    break;
            }

            const loadedExecutor = this.toolExecutors.get(type);
            logger.error('[ChatbotFactory] Tool executor loaded successfully', {
                type,
                toolCount: config.tools.length,
                executorType: loadedExecutor?.constructor?.name || 'unknown',
                hasRequiredMethods: {
                    getAvailableTools: typeof loadedExecutor?.getAvailableTools === 'function',
                    execute: typeof loadedExecutor?.execute === 'function'
                }
            });
        } catch (error) {
            logger.error('[ChatbotFactory] Failed to load tool executor', {
                type,
                error: error.message,
                errorStack: error.stack,
                errorType: error.constructor.name,
                configExists: !!config,
                toolsCount: config?.tools?.length || 0
            });
            throw new Error(`Failed to load tool executor for chatbot type: ${type} - ${error.message}`);
        }
    }

    /**
     * Create a chat session for a specific chatbot type
     * @param {string} type - Chatbot type
     * @param {Object} sessionConfig - Session configuration
     * @returns {Object} Session configuration with chatbot-specific settings
     */
    createSessionConfig(type, sessionConfig = {}) {
        const config = this.getChatbotConfig(type);
        
        return {
            ...sessionConfig,
            metadata: {
                ...sessionConfig.metadata,
                chatbotType: type,
                systemPrompt: config.systemPrompt,
                model: sessionConfig.model || config.defaultModel,
                temperature: sessionConfig.temperature || config.defaultTemperature,
                availableTools: config.tools,
                allowAnonymous: config.allowAnonymous,
                chatbotMetadata: config.metadata
            }
        };
    }

    /**
     * Validate if a user can access a chatbot type
     * @param {string} type - Chatbot type
     * @param {Object} user - User context
     * @returns {boolean} Whether access is allowed
     */
    validateAccess(type, user = null) {
        const config = this.getChatbotConfig(type);
        
        // Check if anonymous access is allowed
        if (!user && !config.allowAnonymous) {
            return false;
        }
        
        // For escalation chatbot, allow access if user is authenticated
        // Organization context will be validated at the route level
        if (type === 'escalation_phrase_generator') {
            // Allow authenticated users regardless of organization_id in user object
            // The organization_id will be passed in the request metadata
            return true;
        }
        
        // Check organization requirements for other chatbot types
        if (config.metadata.requires_organization && (!user || !user.organization_id)) {
            return false;
        }
        
        // Additional access checks can be added here
        return true;
    }

    /**
     * Get chatbot types available to a user
     * @param {Object} user - User context
     * @returns {Array} Available chatbot types
     */
    getAvailableChatbotTypes(user = null) {
        const availableTypes = [];
        
        for (const [type, config] of this.chatbotTypes) {
            if (this.validateAccess(type, user)) {
                availableTypes.push({
                    type,
                    name: config.name,
                    description: config.description,
                    metadata: config.metadata
                });
            }
        }
        
        return availableTypes;
    }
}

// Export singleton instance
export default new ChatbotFactory();

// Also export the class for custom instances
export { ChatbotFactory };