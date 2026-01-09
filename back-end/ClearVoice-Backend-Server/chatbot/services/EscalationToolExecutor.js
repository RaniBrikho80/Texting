import { logInfo, logError, logWarn, logDebug, logCritical } from '../../logger.js';
import { createClient } from '@supabase/supabase-js';
import openRouterService from './OpenRouterService.js';
import {
    formatEscalationRules,
    validateEscalationRules,
    validateIndustrySpecificRules,
    validateRulePatterns
} from './EscalationPhrasePrompt.js';

// Use logger functions directly
// Override logger to always show escalation chatbot logs regardless of log level
const logger = {
    info: (message, data) => {
        console.log(`🤖 [ESCALATION_CHATBOT] ${message}`, data || '');
    },
    error: (message, data) => {
        console.log(`🔴 [ESCALATION_CHATBOT_ERROR] ${message}`, data || '');
    },
    warn: (message, data) => {
        console.log(`⚠️ [ESCALATION_CHATBOT_WARN] ${message}`, data || '');
    },
    debug: (message, data) => {
        console.log(`🔍 [ESCALATION_CHATBOT_DEBUG] ${message}`, data || '');
    }
};

/**
 * EscalationToolExecutor - Dedicated tool executor for escalation phrase generation chatbot
 * This is completely separate from the main website chatbot tools
 * Handles only escalation-related functionality
 */
class EscalationToolExecutor {
    constructor() {
        this.supabase = createClient(
            process.env.SUPABASE_URL,
            process.env.SUPABASE_SERVICE_ROLE_KEY
        );
        
        // Registry of escalation-specific tools
        this.tools = new Map();
        
        // Register escalation-specific tools
        this.registerEscalationTools();
    }

    /**
     * Register escalation-specific tools
     */
    registerEscalationTools() {
        // Main escalation rule generation tool
        this.registerTool({
            name: 'generate_escalation_rules',
            description: 'Generate structured escalation rules ONLY after gathering complete scenario information through conversation. REQUIRES: specific scenario description, urgency level, handling process, and concrete examples.',
            parameters: {
                type: 'object',
                properties: {
                    scenario_description: {
                        type: 'string',
                        description: 'Natural language description of the escalation scenario'
                    },
                    industry_context: {
                        type: 'string',
                        description: 'Business industry or context (e.g., healthcare, legal, retail)'
                    },
                    urgency_level: {
                        type: 'number',
                        description: 'Urgency level from 1-10 (10 being most urgent)',
                        minimum: 1,
                        maximum: 10
                    },
                    current_handling: {
                        type: 'string',
                        description: 'How this situation is currently handled'
                    },
                    desired_outcome: {
                        type: 'string',
                        description: 'What should happen when this escalation is triggered'
                    },
                    examples: {
                        type: 'array',
                        items: {
                            type: 'string'
                        },
                        description: 'Specific examples of phrases or situations that should trigger escalation'
                    }
                },
                required: ['scenario_description', 'urgency_level', 'desired_outcome']
            },
            handler: this.generateEscalationRulesHandler.bind(this)
        });

        // Validate escalation rules tool
        this.registerTool({
            name: 'validate_escalation_rules',
            description: 'Validate and check the completeness of generated escalation rules with comprehensive analysis',
            parameters: {
                type: 'object',
                properties: {
                    rules: {
                        type: 'object',
                        description: 'The escalation rules object to validate'
                    },
                    industry_context: {
                        type: 'string',
                        description: 'Industry context for specialized validation (optional)'
                    }
                },
                required: ['rules']
            },
            handler: this.validateEscalationRulesHandler.bind(this)
        });

        // Save escalation rules tool
        this.registerTool({
            name: 'save_escalation_rules',
            description: 'Save escalation rules to the organization database',
            parameters: {
                type: 'object',
                properties: {
                    rules: {
                        type: 'object',
                        description: 'The escalation rules to save'
                    },
                    rule_name: {
                        type: 'string',
                        description: 'Name for the escalation rule set'
                    }
                },
                required: ['rules', 'rule_name']
            },
            handler: this.saveEscalationRulesHandler.bind(this)
        });

        // Get existing escalation rules tool
        this.registerTool({
            name: 'get_existing_rules',
            description: 'Retrieve existing escalation rules for the organization',
            parameters: {
                type: 'object',
                properties: {
                    limit: {
                        type: 'number',
                        description: 'Maximum number of rules to retrieve (default: 10)'
                    }
                },
                required: []
            },
            handler: this.getExistingRulesHandler.bind(this)
        });

        // Finalize escalation summary tool
        this.registerTool({
            name: 'finalize_escalation_summary',
            description: 'FINAL STEP ONLY: Finalize the escalation consultation ONLY after discussing and generating rules for 2+ complete escalation scenarios. DO NOT use this tool until multiple scenarios have been fully explored.',
            parameters: {
                type: 'object',
                properties: {
                    business_context: {
                        type: 'string',
                        description: 'Summary of the business type and context discussed'
                    },
                    escalation_scenarios: {
                        type: 'array',
                        items: {
                            type: 'object',
                            properties: {
                                scenario: {
                                    type: 'string',
                                    description: 'Description of the escalation scenario'
                                },
                                trigger_indicators: {
                                    type: 'array',
                                    items: { type: 'string' },
                                    description: 'Key words/phrases that indicate this scenario'
                                },
                                urgency_level: {
                                    type: 'number',
                                    description: 'Urgency level from 1-10'
                                },
                                reasoning: {
                                    type: 'string',
                                    description: 'Why this scenario requires escalation'
                                }
                            }
                        },
                        description: 'All escalation scenarios discussed during the conversation'
                    },
                    overall_guidance: {
                        type: 'string',
                        description: 'Overall guidance for the AI receptionist on when to escalate'
                    },
                    special_considerations: {
                        type: 'string',
                        description: 'Any special considerations or edge cases for this business'
                    }
                },
                required: ['business_context', 'escalation_scenarios', 'overall_guidance']
            },
            handler: this.finalizeEscalationSummaryHandler.bind(this)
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

        logger.info('[EscalationToolExecutor] Registered escalation tool', {
            toolName: tool.name
        });
    }

    /**
     * Get all available tools for this escalation chatbot
     * @param {Object} context - Context for tool selection
     * @returns {Array} Array of tool definitions
     */
    getAvailableTools(context = {}) {
        const tools = [];
        
        for (const [name, tool] of this.tools) {
            // All escalation tools are available to authenticated users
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
        // For escalation chatbot, most tools require authentication
        // But we can allow some tools for demo purposes
        if (!context.userId && !context.organizationId) {
            // Allow these tools for demo/preview purposes
            const allowedAnonymousTools = ['generate_escalation_rules', 'validate_escalation_rules'];
            return allowedAnonymousTools.includes(toolName);
        }
        
        // All tools available for authenticated users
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
            logger.info('[EscalationToolExecutor] Executing escalation tool', {
                toolName,
                toolCallId: toolCall.id,
                organizationId: context.organizationId,
                sessionId: context.sessionId
            });

            const tool = this.tools.get(toolName);
            if (!tool) {
                throw new Error(`Unknown escalation tool: ${toolName}`);
            }

            // Parse arguments
            const args = typeof toolCall.function.arguments === 'string'
                ? JSON.parse(toolCall.function.arguments)
                : toolCall.function.arguments;

            // Execute the tool handler
            const result = await tool.handler(args, context);

            const duration = Date.now() - startTime;
            logger.info('[EscalationToolExecutor] Escalation tool execution completed', {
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
            logger.error('[EscalationToolExecutor] Escalation tool execution failed', {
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
                    message: error.message,
                    type: 'escalation_tool_error'
                })
            };
        }
    }

    // Escalation Tool Handlers

    async generateEscalationRulesHandler(args, context) {
        const { 
            scenario_description, 
            industry_context, 
            urgency_level, 
            current_handling, 
            desired_outcome, 
            examples = [] 
        } = args;
        
        try {
            logger.error('[EscalationToolExecutor] Starting escalation rules generation', {
                scenarioLength: scenario_description?.length || 0,
                industryContext: industry_context,
                urgencyLevel: urgency_level,
                examplesCount: examples?.length || 0,
                sessionId: context.sessionId,
                organizationId: context.organizationId
            });

            logger.error('[EscalationToolExecutor] Using OpenRouter service for escalation rule generation', {
                sessionId: context.sessionId
            });

            // Build the system prompt for escalation rule generation
            const systemPrompt = `You are an expert customer service escalation specialist. Your job is to convert natural language descriptions into precise, actionable escalation rules for AI receptionists.

Generate a JSON response with this exact structure:
{
  "trigger_keywords": ["array", "of", "keywords", "that", "indicate", "escalation"],
  "trigger_phrases": ["array of natural phrases that would trigger escalation"],
  "priority_level": integer from 1-10 (10 being most urgent),
  "escalation_message": "Professional message to say before transfer",
  "transfer_reason": "Brief reason for human agent context",
  "confidence_score": float from 0-1 indicating processing confidence,
  "additional_notes": "Any important context or implementation notes"
}

Rules for generation:
- Keywords should be comprehensive but not overly broad
- Phrases should capture natural speech patterns and variations
- Message should be professional and industry-appropriate
- Priority should reflect actual business urgency
- Consider cultural and linguistic variations
- Include common misspellings or alternative wordings
- Think about emotional tone indicators
- Ensure the escalation message is empathetic and professional`;

            const userPrompt = `Generate escalation rules for this scenario:

**Scenario:** ${scenario_description}
${industry_context ? `**Industry:** ${industry_context}` : ''}
**Urgency Level:** ${urgency_level}/10
${current_handling ? `**Current Handling:** ${current_handling}` : ''}
**Desired Outcome:** ${desired_outcome}
${examples.length > 0 ? `**Examples:** ${examples.join(', ')}` : ''}

Please generate comprehensive escalation rules that would catch this scenario reliably while minimizing false positives.`;

            logger.error('[EscalationToolExecutor] Sending request to OpenRouter', {
                promptLength: userPrompt.length,
                model: "anthropic/claude-sonnet-4-5-20250514",
                sessionId: context.sessionId
            });

            const messages = [
                { role: "system", content: systemPrompt },
                { role: "user", content: userPrompt }
            ];

            const response = await openRouterService.createChatCompletion(messages, {
                model: "anthropic/claude-sonnet-4-5-20250514",
                temperature: 0.3,
                maxTokens: 800
            });

            logger.error('[EscalationToolExecutor] Received response from OpenRouter', {
                responseLength: response.choices[0]?.message?.content?.length || 0,
                finishReason: response.choices[0]?.finish_reason,
                usage: response.usage,
                sessionId: context.sessionId
            });

            // Parse the response - OpenRouter/Claude should return structured JSON
            let generatedRules;
            try {
                const responseContent = response.choices[0].message.content;
                // Try to extract JSON from the response
                const jsonMatch = responseContent.match(/\{[\s\S]*\}/);
                if (jsonMatch) {
                    generatedRules = JSON.parse(jsonMatch[0]);
                } else {
                    // Fallback: create rules from text response
                    generatedRules = this.parseTextToRules(responseContent, urgency_level);
                }
            } catch (parseError) {
                logger.error('[EscalationToolExecutor] Failed to parse response as JSON', {
                    sessionId: context.sessionId,
                    error: parseError.message,
                    responseContent: response.choices[0].message.content
                });
                // Fallback: create basic rules
                generatedRules = this.createFallbackRules(scenario_description, urgency_level, examples);
            }
            
            logger.error('[EscalationToolExecutor] Successfully processed OpenRouter response', {
                hasKeywords: !!generatedRules.trigger_keywords,
                hasPhrases: !!generatedRules.trigger_phrases,
                hasPriorityLevel: !!generatedRules.priority_level,
                sessionId: context.sessionId
            });
            
            // Enhance the rules with additional processing
            const enhancedRules = {
                ...generatedRules,
                // Ensure minimum required fields
                trigger_keywords: generatedRules.trigger_keywords || [],
                trigger_phrases: generatedRules.trigger_phrases || [],
                priority_level: Math.min(10, Math.max(1, generatedRules.priority_level || urgency_level)),
                escalation_message: generatedRules.escalation_message || "I understand this is important. Let me connect you with someone who can help right away.",
                transfer_reason: generatedRules.transfer_reason || "Escalation triggered",
                confidence_score: generatedRules.confidence_score || 0.8,
                // Add metadata
                processing_metadata: {
                    original_scenario: scenario_description,
                    industry_context: industry_context || 'general',
                    generated_at: new Date().toISOString(),
                    generator: 'AI Escalation Assistant',
                    session_id: context.sessionId,
                    chatbot_type: 'escalation_phrase_generator'
                }
            };

            logger.info('[EscalationToolExecutor] Generated escalation rules', {
                scenarioLength: scenario_description.length,
                industryContext: industry_context,
                urgencyLevel: urgency_level,
                keywordCount: enhancedRules.trigger_keywords.length,
                phraseCount: enhancedRules.trigger_phrases.length,
                confidenceScore: enhancedRules.confidence_score,
                sessionId: context.sessionId
            });

            return {
                success: true,
                rules: enhancedRules,
                formatted_display: formatEscalationRules(enhancedRules),
                message: `Perfect! I've generated comprehensive escalation rules for your "${scenario_description.substring(0, 50)}..." scenario. These rules include ${enhancedRules.trigger_keywords.length} keywords and ${enhancedRules.trigger_phrases.length} phrases that will trigger a priority ${enhancedRules.priority_level} escalation.`,
                next_steps: "You can review these rules, refine them, or save them to your organization. Would you like me to save these rules or create additional scenarios?"
            };
        } catch (error) {
            logger.error('[EscalationToolExecutor] Failed to generate escalation rules', {
                error: error.message,
                errorStack: error.stack,
                errorType: error.constructor.name,
                scenario: scenario_description,
                industryContext: industry_context,
                urgencyLevel: urgency_level,
                sessionId: context.sessionId,
                organizationId: context.organizationId,
                hasOpenAIKey: !!process.env.OPENAI_API_KEY
            });
            
            // Provide more specific error messages based on error type
            let errorMessage = "I encountered an issue generating those escalation rules. ";
            let errorType = "generation_failed";
            
            if (error.message.includes('API key')) {
                errorMessage = "There's a configuration issue with the AI service. Please contact support.";
                errorType = "api_configuration_error";
            } else if (error.message.includes('timeout') || error.message.includes('ECONNRESET')) {
                errorMessage = "The AI service is temporarily unavailable. Please try again in a moment.";
                errorType = "api_timeout";
            } else if (error.message.includes('rate limit')) {
                errorMessage = "The AI service is currently busy. Please wait a moment and try again.";
                errorType = "rate_limit";
            } else if (error.message.includes('JSON')) {
                errorMessage = "I received an unexpected response from the AI service. Let me try again with your request.";
                errorType = "parsing_error";
            } else {
                errorMessage = "Let me try a different approach - can you provide a bit more detail about the specific words or phrases customers might use in this situation?";
            }
            
            return {
                success: false,
                message: errorMessage,
                error_type: errorType,
                suggested_action: "Please provide more specific examples or try describing the scenario differently.",
                debug_info: {
                    error_message: error.message,
                    session_id: context.sessionId,
                    timestamp: new Date().toISOString()
                }
            };
        }
    }

    async validateEscalationRulesHandler(args, context) {
        const { rules, industry_context } = args;
        
        try {
            // Run comprehensive validation
            const validation = validateEscalationRules(rules);
            const industryValidation = validateIndustrySpecificRules(rules, industry_context);
            const patternValidation = validateRulePatterns(rules);
            
            logger.info('[EscalationToolExecutor] Comprehensive escalation rule validation', {
                isValid: validation.isValid,
                completeness: validation.completeness,
                qualityScore: validation.quality_score,
                hasIndustryContext: !!industry_context,
                sessionId: context.sessionId
            });

            // Build comprehensive validation response
            let message = '';
            let recommendations = [];

            if (validation.isValid) {
                message = `Excellent! These rules are ${Math.round(validation.completeness)}% complete with a quality score of ${validation.quality_score}/100. `;
                message += `Overall quality: ${validation.validation_summary.overall_quality}.`;
            } else {
                message = `These rules need some adjustments:\n`;
                if (validation.missing.length > 0) {
                    message += `Missing: ${validation.missing.join(', ')}\n`;
                }
                if (validation.errors.length > 0) {
                    message += `Errors: ${validation.errors.join(', ')}\n`;
                }
                message += `Completeness: ${Math.round(validation.completeness)}%`;
            }

            // Add warnings if any
            if (validation.warnings.length > 0) {
                message += `\n\nWarnings:\n• ${validation.warnings.join('\n• ')}`;
            }

            // Add industry-specific recommendations
            if (industryValidation.recommendations.length > 0) {
                recommendations.push(...industryValidation.recommendations);
            }

            // Add pattern insights
            if (patternValidation.insights.length > 0) {
                const suggestions = patternValidation.insights
                    .filter(insight => insight.type === 'suggestion')
                    .map(insight => insight.message);
                recommendations.push(...suggestions);
            }

            if (recommendations.length > 0) {
                message += `\n\nRecommendations:\n• ${recommendations.join('\n• ')}`;
            }

            return {
                success: true,
                validation: {
                    ...validation,
                    industry_recommendations: industryValidation.recommendations,
                    pattern_insights: patternValidation.insights
                },
                message,
                detailed_analysis: {
                    core_validation: validation,
                    industry_specific: industryValidation,
                    pattern_analysis: patternValidation
                }
            };
        } catch (error) {
            logger.error('[EscalationToolExecutor] Failed to validate escalation rules', {
                error: error.message,
                errorStack: error.stack,
                rulesStructure: typeof rules,
                rulesKeys: rules ? Object.keys(rules) : null,
                sessionId: context.sessionId,
                organizationId: context.organizationId
            });
            
            return {
                success: false,
                message: "I encountered an issue validating those rules. The validation system detected an unexpected format. Please try regenerating the rules.",
                error_type: "validation_failed",
                debug_info: {
                    error_message: error.message,
                    session_id: context.sessionId,
                    timestamp: new Date().toISOString()
                }
            };
        }
    }

    async saveEscalationRulesHandler(args, context) {
        const { rules, rule_name } = args;
        
        if (!context.organizationId) {
            return {
                success: false,
                message: "I need an organization context to save rules. These rules are ready to export when you're logged into your account.",
                exportable_rules: rules
            };
        }
        
        try {
            const { data, error } = await this.supabase
                .from('escalation_phrases')
                .insert({
                    organization_id: context.organizationId,
                    rule_name: rule_name,
                    trigger_keywords: rules.trigger_keywords,
                    trigger_phrases: rules.trigger_phrases,
                    priority_level: rules.priority_level,
                    escalation_message: rules.escalation_message,
                    transfer_reason: rules.transfer_reason,
                    is_active: false, // Start as inactive for review
                    created_by: context.userId || null,
                    metadata: {
                        confidence_score: rules.confidence_score,
                        original_scenario: rules.processing_metadata?.original_scenario,
                        generated_via_chatbot: true,
                        session_id: context.sessionId,
                        chatbot_type: 'escalation_phrase_generator'
                    }
                })
                .select()
                .single();

            if (error) {
                throw error;
            }

            logger.info('[EscalationToolExecutor] Saved escalation rules to database', {
                organizationId: context.organizationId,
                sessionId: context.sessionId,
                ruleId: data.id,
                ruleName: rule_name
            });

            return {
                success: true,
                ruleId: data.id,
                message: `Excellent! I've saved "${rule_name}" to your organization. You can activate these rules in your dashboard when you're ready.`,
                activation_note: "The rules are saved but inactive. You can review and activate them in your dashboard."
            };
        } catch (error) {
            logger.error('[EscalationToolExecutor] Failed to save escalation rules', {
                error: error.message,
                errorStack: error.stack,
                errorCode: error.code,
                errorDetails: error.details,
                organizationId: context.organizationId,
                sessionId: context.sessionId,
                ruleName: rule_name,
                rulesStructure: typeof rules
            });
            
            let errorMessage = "I couldn't save the rules right now, but I have them ready for you. ";
            if (error.message.includes('duplicate') || error.code === '23505') {
                errorMessage = "A rule with this name already exists. Please choose a different name and try again.";
            } else if (error.message.includes('permission') || error.code === '42501') {
                errorMessage = "There's a permission issue saving to your organization. Please contact support.";
            } else {
                errorMessage += "You can export these rules and import them manually in your dashboard.";
            }
            
            return {
                success: false,
                message: errorMessage,
                exportable_rules: rules,
                debug_info: {
                    error_message: error.message,
                    error_code: error.code,
                    session_id: context.sessionId,
                    timestamp: new Date().toISOString()
                }
            };
        }
    }

    async getExistingRulesHandler(args, context) {
        const { limit = 10 } = args;
        
        if (!context.organizationId) {
            return {
                success: false,
                message: "I need an organization context to retrieve existing rules. Please log into your account to see your saved escalation rules."
            };
        }
        
        try {
            const { data, error } = await this.supabase
                .from('escalation_phrases')
                .select('id, rule_name, trigger_keywords, trigger_phrases, priority_level, is_active, created_at')
                .eq('organization_id', context.organizationId)
                .order('created_at', { ascending: false })
                .limit(limit);

            if (error) {
                throw error;
            }

            logger.info('[EscalationToolExecutor] Retrieved existing escalation rules', {
                organizationId: context.organizationId,
                rulesCount: data.length,
                sessionId: context.sessionId
            });

            return {
                success: true,
                rules: data,
                count: data.length,
                message: data.length > 0 
                    ? `Found ${data.length} existing escalation rule${data.length === 1 ? '' : 's'} for your organization.`
                    : "You don't have any saved escalation rules yet. Let's create your first one!"
            };
        } catch (error) {
            logger.error('[EscalationToolExecutor] Failed to retrieve existing rules', {
                error: error.message,
                errorStack: error.stack,
                errorCode: error.code,
                organizationId: context.organizationId,
                sessionId: context.sessionId,
                requestedLimit: limit
            });
            
            let errorMessage = "I couldn't retrieve your existing rules right now. ";
            if (error.message.includes('permission') || error.code === '42501') {
                errorMessage += "There's a permission issue accessing your organization data.";
            } else if (error.message.includes('timeout')) {
                errorMessage += "The database is responding slowly. Please try again in a moment.";
            } else {
                errorMessage += "Please try again or check your dashboard.";
            }
            
            return {
                success: false,
                message: errorMessage,
                debug_info: {
                    error_message: error.message,
                    error_code: error.code,
                    session_id: context.sessionId,
                    timestamp: new Date().toISOString()
                }
            };
        }
    }

    async finalizeEscalationSummaryHandler(args, context) {
        const {
            business_context,
            escalation_scenarios,
            overall_guidance,
            special_considerations = ''
        } = args;
        
        try {
            // Generate a comprehensive receptionist guidance summary
            const receptionistGuidance = this.generateReceptionistGuidance({
                business_context,
                escalation_scenarios,
                overall_guidance,
                special_considerations
            });

            // Mark session as completed if we have organization context
            if (context.organizationId && context.sessionId) {
                await this.markSessionCompleted(context.sessionId);
            }

            logger.info('[EscalationToolExecutor] Finalized escalation summary', {
                organizationId: context.organizationId,
                sessionId: context.sessionId,
                scenarioCount: escalation_scenarios.length,
                businessContext: business_context
            });

            return {
                success: true,
                session_completed: true,
                escalation_summary: {
                    business_context,
                    total_scenarios: escalation_scenarios.length,
                    scenarios: escalation_scenarios,
                    overall_guidance,
                    special_considerations,
                    receptionist_guidance: receptionistGuidance,
                    generated_at: new Date().toISOString(),
                    session_id: context.sessionId
                },
                message: `Perfect! I've created a comprehensive escalation guide for your ${business_context} receptionist. This covers ${escalation_scenarios.length} key scenarios and will help your AI know exactly when to transfer calls to humans.`,
                next_steps: "Your escalation guidance is ready to be integrated into your receptionist. The system will now transition to show you the summary.",
                ui_action: "close_chat_show_summary"
            };
        } catch (error) {
            logger.error('[EscalationToolExecutor] Failed to finalize escalation summary', {
                error: error.message,
                errorStack: error.stack,
                organizationId: context.organizationId,
                sessionId: context.sessionId,
                businessContext: business_context,
                scenarioCount: escalation_scenarios?.length || 0,
                hasOverallGuidance: !!overall_guidance
            });
            
            return {
                success: false,
                message: "I encountered an issue finalizing the escalation summary. Let me try to gather a bit more information to complete your setup.",
                error_type: "finalization_failed",
                debug_info: {
                    error_message: error.message,
                    session_id: context.sessionId,
                    timestamp: new Date().toISOString(),
                    scenario_count: escalation_scenarios?.length || 0
                }
            };
        }
    }

    /**
     * Generate comprehensive guidance for the AI receptionist
     */
    generateReceptionistGuidance({ business_context, escalation_scenarios, overall_guidance, special_considerations }) {
        const guidanceComponents = [];

        // Business context section
        guidanceComponents.push(`# Escalation Guidelines for ${business_context}`);
        guidanceComponents.push('');
        guidanceComponents.push(`You are an AI receptionist for a ${business_context.toLowerCase()}. Your role is to handle incoming calls professionally while knowing when to escalate to human staff.`);
        guidanceComponents.push('');

        // Overall guidance
        guidanceComponents.push('## General Escalation Principles');
        guidanceComponents.push(overall_guidance);
        guidanceComponents.push('');

        // Specific scenarios
        guidanceComponents.push('## Specific Escalation Scenarios');
        guidanceComponents.push('');
        
        escalation_scenarios.forEach((scenario, index) => {
            guidanceComponents.push(`### ${index + 1}. ${scenario.scenario}`);
            guidanceComponents.push(`**Urgency Level:** ${scenario.urgency_level}/10`);
            guidanceComponents.push(`**Why Escalate:** ${scenario.reasoning}`);
            
            if (scenario.trigger_indicators && scenario.trigger_indicators.length > 0) {
                guidanceComponents.push(`**Listen For:** ${scenario.trigger_indicators.join(', ')}`);
            }
            
            guidanceComponents.push('');
        });

        // Special considerations
        if (special_considerations) {
            guidanceComponents.push('## Special Considerations');
            guidanceComponents.push(special_considerations);
            guidanceComponents.push('');
        }

        // Action instructions
        guidanceComponents.push('## When to Transfer');
        guidanceComponents.push('- If any of the above scenarios are detected, immediately offer to transfer to a human');
        guidanceComponents.push('- Use empathetic language: "I understand this is important. Let me connect you with someone who can help right away."');
        guidanceComponents.push('- If uncertain, err on the side of transferring rather than potentially frustrating the caller');
        guidanceComponents.push('');

        // Quality instructions
        guidanceComponents.push('## Quality Standards');
        guidanceComponents.push('- Always remain professional and courteous');
        guidanceComponents.push('- Acknowledge the caller\'s concerns before transferring');
        guidanceComponents.push('- Provide brief context to the human agent about why the call was escalated');

        return guidanceComponents.join('\n');
    }

    /**
     * Mark the chat session as completed
     */
    async markSessionCompleted(sessionId) {
        try {
            const { error } = await this.supabase
                .from('chat_sessions')
                .update({
                    metadata: {
                        escalation_consultation_completed: true,
                        completion_type: 'finalized_summary',
                        completed_at: new Date().toISOString()
                    }
                })
                .eq('id', sessionId);

            if (error) {
                logger.warn('[EscalationToolExecutor] Could not mark session as completed', {
                    sessionId,
                    error: error.message
                });
            }
        } catch (error) {
            logger.warn('[EscalationToolExecutor] Error marking session completed', {
                sessionId,
                error: error.message
            });
        }
    }

    /**
     * Parse text response to escalation rules when JSON parsing fails
     */
    parseTextToRules(responseContent, urgency_level) {
        logger.error('[EscalationToolExecutor] Parsing text response to rules', {
            responseLength: responseContent?.length || 0
        });

        // Extract keywords and phrases using simple text analysis
        const lines = responseContent.split('\n');
        const keywords = [];
        const phrases = [];
        let escalation_message = "I understand this is important. Let me connect you with someone who can help right away.";
        let transfer_reason = "Escalation triggered";

        lines.forEach(line => {
            const lowerLine = line.toLowerCase();
            if (lowerLine.includes('keyword') || lowerLine.includes('trigger')) {
                // Extract quoted content
                const matches = line.match(/"([^"]+)"/g);
                if (matches) {
                    matches.forEach(match => {
                        const word = match.replace(/"/g, '');
                        if (word.split(' ').length === 1) {
                            keywords.push(word);
                        } else {
                            phrases.push(word);
                        }
                    });
                }
            }
            if (lowerLine.includes('message') && (lowerLine.includes('escalation') || lowerLine.includes('transfer'))) {
                const messageMatch = line.match(/"([^"]+)"/);
                if (messageMatch) {
                    escalation_message = messageMatch[1];
                }
            }
        });

        return {
            trigger_keywords: keywords.length > 0 ? keywords : ['urgent', 'emergency', 'immediate'],
            trigger_phrases: phrases.length > 0 ? phrases : ['this is urgent', 'need immediate help', 'emergency situation'],
            priority_level: urgency_level || 7,
            escalation_message,
            transfer_reason,
            confidence_score: 0.6,
            additional_notes: "Generated from text parsing fallback"
        };
    }

    /**
     * Create basic fallback rules when all else fails
     */
    createFallbackRules(scenario_description, urgency_level, examples) {
        logger.error('[EscalationToolExecutor] Creating fallback rules', {
            scenarioLength: scenario_description?.length || 0,
            urgencyLevel: urgency_level,
            examplesCount: examples?.length || 0
        });

        // Extract basic keywords from scenario description
        const words = scenario_description.toLowerCase().split(/\s+/);
        const commonWords = ['the', 'and', 'or', 'but', 'in', 'on', 'at', 'to', 'for', 'of', 'with', 'by'];
        const keywords = words
            .filter(word => word.length > 3 && !commonWords.includes(word))
            .slice(0, 5);

        // Use examples as phrases if provided
        const phrases = examples.length > 0 ? examples : [
            `regarding ${keywords[0] || 'urgent matter'}`,
            `need help with ${keywords[1] || 'important issue'}`,
            `this is ${urgency_level >= 8 ? 'urgent' : 'important'}`
        ];

        return {
            trigger_keywords: keywords.length > 0 ? keywords : ['urgent', 'important', 'help'],
            trigger_phrases: phrases,
            priority_level: urgency_level || 7,
            escalation_message: "I understand this is important. Let me connect you with someone who can help right away.",
            transfer_reason: "Escalation triggered - " + (scenario_description.substring(0, 50) || 'customer request'),
            confidence_score: 0.5,
            additional_notes: "Generated using fallback rule creation"
        };
    }
}

// Export the class for instantiation
export default EscalationToolExecutor;