/**
 * Centralized Prompt Injection Service
 * 
 * Manages dynamic content injection into AI agent prompts across all agent types.
 * Provides a registry-based system where each agent type can have specific injection handlers.
 * 
 * Architecture:
 * - Registry pattern: Maps agent types to their injection handlers
 * - Injection markers: Special delimiters for UI visualization and parsing
 * - Handler chain: Supports multiple injections per agent type
 * - Metadata tracking: Tracks injection source, timestamp, and entry counts
 * 
 * Usage:
 *   const result = await PromptInjectionService.injectPrompt(
 *     customPrompt, 
 *     'receptionist', 
 *     { receptionistConfigId, organizationId }
 *   );
 *   // result.injectedPrompt - Final prompt with all injections
 *   // result.metadata - Details about what was injected
 */

import { logInfo, logError, logWarn } from '../logger.js';
import PhoneBookPromptFormatter from '../../domains/telephony/services/PhoneBookPromptFormatter.js';
import ConditionalPromptInjections from '../../domains/agents/services/ConditionalPromptInjections.js';
import EmailIntakeService from '../../domains/integrations/services/EmailIntakeService.js';

class PromptInjectionService {
    constructor() {
        // Initialize conditional injections service
        this.conditionalInjections = new ConditionalPromptInjections();
        
        // Registry of injection handlers by agent type
        this.injectionRegistry = {
            'receptionist': [
                {
                    name: 'conditional_sections',
                    handler: this.injectConditionalSections.bind(this),
                    priority: 10, // Highest priority - inject first
                    description: 'Injects universal and feature-conditional sections (conversation principles, identity checks, tools, language rules, transfer protocols)'
                },
                {
                    name: 'email_intake_collection',
                    handler: this.injectEmailIntakeSection.bind(this),
                    priority: 5, // Medium priority - inject after conditional but before phone book
                    description: 'Injects email intake collection instructions and question list when feature is enabled'
                },
                {
                    name: 'phone_book_directory',
                    handler: this.injectPhoneBookDirectory.bind(this),
                    priority: 1, // Lower priority = injected after conditional sections
                    description: 'Injects company directory, department teams, AI agent transfers, and human escalation paths'
                }
            ],
            'campaign': [
                // Future: Campaign-specific injections (lead data, campaign goals, etc.)
            ],
            'document_collection': [
                // Future: Document-specific injections (required fields, upload instructions, etc.)
            ]
        };

        // Injection markers for UI parsing and visualization
        this.INJECTION_START_MARKER = '<!-- INJECTION_START:';
        this.INJECTION_END_MARKER = '<!-- INJECTION_END -->';
        
        // Injection placement strategy
        this.INJECTION_ANCHOR = '--- FLOW MILESTONES ---'; // Inject after this section
    }

    /**
     * Main injection method - processes a prompt through all registered handlers for an agent type
     * 
     * @param {string} basePrompt - The original/custom prompt to inject into
     * @param {string} agentType - Type of agent (receptionist, campaign, document_collection)
     * @param {Object} context - Context data needed by injection handlers
     * @param {boolean} context.promptInjectionsEnabled - Whether to inject dynamic content (default: true)
     * @returns {Promise<Object>} { injectedPrompt, rawPrompt, metadata, injections[] }
     */
    async injectPrompt(basePrompt, agentType, context = {}) {
        try {
            logInfo('PromptInjectionService', `Starting injection for agent type: ${agentType}`);

            // Check if injections are disabled for this prompt
            if (context.promptInjectionsEnabled === false) {
                logInfo('PromptInjectionService', '⏭️ Prompt injections disabled, returning raw prompt');
                return {
                    injectedPrompt: basePrompt,
                    rawPrompt: basePrompt,
                    metadata: {
                        agentType,
                        totalInjections: 0,
                        totalEntriesInjected: 0,
                        injectionsDisabled: true,
                        timestamp: new Date().toISOString()
                    },
                    injections: []
                };
            }

            // Get all registered handlers for this agent type
            const handlers = this.injectionRegistry[agentType] || [];
            
            if (handlers.length === 0) {
                logWarn('PromptInjectionService', `No injection handlers registered for agent type: ${agentType}`);
                return {
                    injectedPrompt: basePrompt,
                    rawPrompt: basePrompt,
                    metadata: {
                        agentType,
                        totalInjections: 0,
                        timestamp: new Date().toISOString()
                    },
                    injections: []
                };
            }

            // Sort handlers by priority (highest first)
            const sortedHandlers = [...handlers].sort((a, b) => b.priority - a.priority);

            let currentPrompt = basePrompt;
            const injections = [];
            let totalEntriesInjected = 0;

            // Execute each handler in sequence
            for (const handler of sortedHandlers) {
                try {
                    const result = await handler.handler(currentPrompt, context);
                    
                    if (result && result.injectedContent) {
                        currentPrompt = result.modifiedPrompt;
                        injections.push({
                            name: handler.name,
                            description: handler.description,
                            entriesCount: result.entriesCount || 0,
                            hasContent: result.hasContent || false,
                            injectedAt: result.injectedAt || 'end',
                            timestamp: new Date().toISOString()
                        });
                        totalEntriesInjected += (result.entriesCount || 0);
                        
                        logInfo('PromptInjectionService', `✅ Injected: ${handler.name} (${result.entriesCount || 0} entries)`);
                    } else {
                        logWarn('PromptInjectionService', `⚠️ Handler returned no content: ${handler.name}`);
                    }
                } catch (handlerError) {
                    logError('PromptInjectionService', `Error in handler ${handler.name}:`, handlerError);
                    // Continue with other handlers even if one fails
                }
            }

            return {
                injectedPrompt: currentPrompt,
                rawPrompt: basePrompt,
                metadata: {
                    agentType,
                    totalInjections: injections.length,
                    totalEntriesInjected,
                    timestamp: new Date().toISOString(),
                    handlers: sortedHandlers.map(h => h.name)
                },
                injections
            };

        } catch (error) {
            logError('PromptInjectionService', 'Error in injectPrompt:', error);
            // On error, return original prompt
            return {
                injectedPrompt: basePrompt,
                rawPrompt: basePrompt,
                metadata: {
                    agentType,
                    totalInjections: 0,
                    error: error.message,
                    timestamp: new Date().toISOString()
                },
                injections: []
            };
        }
    }

    /**
     * Conditional Sections Injection Handler (for receptionist agents)
     * Injects universal and feature-conditional sections
     */
    async injectConditionalSections(basePrompt, context) {
        const { receptionistConfigId, organizationId, organization } = context;

        if (!receptionistConfigId || !organizationId) {
            logWarn('PromptInjectionService', 'Missing receptionistConfigId or organizationId for conditional injections');
            return null;
        }

        try {
            // Fetch receptionist config to determine enabled features
            const { createClient } = await import('@supabase/supabase-js');
            const supabase = createClient(
                process.env.SUPABASE_URL,
                process.env.SUPABASE_SERVICE_ROLE_KEY,
                {
                    auth: {
                        autoRefreshToken: false,
                        persistSession: false
                    }
                }
            );

            const { data: receptionistConfig, error } = await supabase
                .from('receptionist_configs')
                .select('*')
                .eq('id', receptionistConfigId)
                .single();

            if (error || !receptionistConfig) {
                logWarn('PromptInjectionService', 'Failed to fetch receptionist config:', error);
                return null;
            }

            // Check for human escalation entries separately (left join pattern)
            const { data: phoneBookEntries } = await supabase
                .from('phone_book_entries')
                .select('id, is_human_escalation_contact')
                .eq('receptionist_config_id', receptionistConfigId)
                .eq('is_active', true);

            // Determine feature flags
            const config = {
                transfers_enabled: receptionistConfig.transfers_enabled !== false, // Default true
                calendar_enabled: receptionistConfig.calendar_enabled === true,
                has_human_escalation: phoneBookEntries?.some(e => e.is_human_escalation_contact) || false,
                industry: organization?.industry || 'general'
            };

            // Generate all conditional injections
            const injections = this.conditionalInjections.generateAllInjections(config);

            // Wrap each injection and concatenate
            let allInjectionsContent = '';
            let totalEntries = 0;

            for (const injection of injections) {
                if (injection.hasContent && injection.content) {
                    const wrapped = this.wrapInjection(
                        injection.name,
                        injection.content,
                        {
                            entriesCount: injection.entriesCount,
                            description: injection.description,
                            source: 'ConditionalPromptInjections'
                        }
                    );
                    allInjectionsContent += wrapped;
                    totalEntries += injection.entriesCount || 0;
                }
            }

            if (!allInjectionsContent.trim()) {
                logWarn('PromptInjectionService', 'No conditional injections generated');
                return null;
            }

            // Insert at beginning of prompt (after SYSTEM ROLE section)
            const modifiedPrompt = this.insertConditionalSections(basePrompt, allInjectionsContent);

            logInfo('PromptInjectionService', `Injected ${injections.length} conditional sections`);

            return {
                injectedContent: allInjectionsContent,
                modifiedPrompt,
                entriesCount: injections.length,
                hasContent: true,
                injectedAt: 'after_role_definition',
                metadata: {
                    transfers_enabled: config.transfers_enabled,
                    calendar_enabled: config.calendar_enabled,
                    has_human_escalation: config.has_human_escalation,
                    industry: config.industry
                }
            };

        } catch (error) {
            logError('PromptInjectionService', 'Error injecting conditional sections:', error);
            return null;
        }
    }

    /**
     * Insert conditional sections right after SYSTEM ROLE definition
     */
    insertConditionalSections(basePrompt, injectionsContent) {
        // Find end of ROLE or PRIMARY OBJECTIVE section
        const roleEndPatterns = [
            'PRIMARY OBJECTIVE',
            'FIRST TURN',
            '---',
            'CONVERSATION PRINCIPLES'
        ];

        for (const pattern of roleEndPatterns) {
            const index = basePrompt.indexOf(pattern);
            if (index !== -1) {
                // Insert before this section
                return basePrompt.slice(0, index) + 
                       injectionsContent + '\n' +
                       basePrompt.slice(index);
            }
        }

        // Fallback: Insert at beginning
        return injectionsContent + '\n\n' + basePrompt;
    }

    /**
     * Phone Book Directory Injection Handler (for receptionist agents)
     * Injects formatted phone book entries into the prompt
     */
    /**
     * Inject email intake collection section if enabled for this receptionist
     */
    async injectEmailIntakeSection(basePrompt, context) {
        const { receptionistConfigId, organizationId } = context;

        if (!receptionistConfigId) {
            logWarn('PromptInjectionService', 'Missing receptionistConfigId for email intake injection');
            return null;
        }

        try {
            // Check if email intake is enabled and approved for this receptionist
            const config = await EmailIntakeService.getActiveConfigForCall(receptionistConfigId);

            if (!config || !config.current_version || !config.current_version.prompt_snippet) {
                logInfo('PromptInjectionService', `No active email intake config for receptionist ${receptionistConfigId}`);
                return null;
            }

            const promptSnippet = config.current_version.prompt_snippet;
            const questions = config.current_version.questions_json || [];

            logInfo('PromptInjectionService', `Injecting email intake section with ${questions.length} questions`);

            // Create injection with markers for UI parsing
            const injectionContent = this.wrapInjection(
                'email_intake_collection',
                promptSnippet,
                {
                    entriesCount: questions.length,
                    configId: config.id,
                    versionId: config.current_version.id,
                    recipientEmail: config.recipient_email,
                    source: 'EmailIntakeService'
                }
            );

            // Insert the injection into the prompt
            const modifiedPrompt = this.insertInjection(basePrompt, injectionContent);

            return {
                injectedContent: injectionContent,
                modifiedPrompt,
                entriesCount: questions.length,
                hasContent: true,
                injectedAt: this.getInjectionPlacement(basePrompt),
                metadata: {
                    configId: config.id,
                    versionId: config.current_version.id,
                    questionCount: questions.length
                }
            };

        } catch (error) {
            logError('PromptInjectionService', 'Error injecting email intake section:', error);
            return null;
        }
    }

    async injectPhoneBookDirectory(basePrompt, context) {
        const { receptionistConfigId, organizationId } = context;

        if (!receptionistConfigId || !organizationId) {
            logWarn('PromptInjectionService', 'Missing receptionistConfigId or organizationId for phone book injection');
            return null;
        }

        try {
            // Use existing PhoneBookPromptFormatter to generate the directory content
            const phoneBookData = await PhoneBookPromptFormatter.getFormattedPromptForInjection(
                receptionistConfigId,
                organizationId
            );

            if (!phoneBookData.hasEntries && !phoneBookData.formattedPrompt) {
                logWarn('PromptInjectionService', `No phone book entries found for receptionist ${receptionistConfigId}`);
                return null;
            }

            // Create injection with markers for UI parsing
            const injectionContent = this.wrapInjection(
                'phone_book_directory',
                phoneBookData.formattedPrompt,
                {
                    entriesCount: phoneBookData.sections.totalEntries,
                    hasHumanEscalation: phoneBookData.sections.hasHumanEscalation,
                    source: 'PhoneBookPromptFormatter'
                }
            );

            // Determine injection placement
            const modifiedPrompt = this.insertInjection(basePrompt, injectionContent);

            return {
                injectedContent: injectionContent,
                modifiedPrompt,
                entriesCount: phoneBookData.sections.totalEntries,
                hasContent: phoneBookData.hasEntries,
                injectedAt: this.getInjectionPlacement(basePrompt),
                metadata: {
                    hasHumanEscalation: phoneBookData.sections.hasHumanEscalation,
                    warningNoHumanEscalation: phoneBookData.warningNoHumanEscalation
                }
            };

        } catch (error) {
            logError('PromptInjectionService', 'Error injecting phone book directory:', error);
            return null;
        }
    }

    /**
     * Wrap injection content with markers for UI parsing and visualization
     */
    wrapInjection(injectionName, content, metadata = {}) {
        const metadataJson = JSON.stringify({
            name: injectionName,
            timestamp: new Date().toISOString(),
            ...metadata
        });

        return `
${this.INJECTION_START_MARKER}${metadataJson} -->

${content}

${this.INJECTION_END_MARKER}
`;
    }

    /**
     * Insert injection into the base prompt at the optimal location
     * Strategy: Insert after FLOW MILESTONES section (before VOICEMAIL/COMPLIANCE)
     */
    insertInjection(basePrompt, injectionContent) {
        // Try to find the anchor point (FLOW MILESTONES section)
        const anchorIndex = basePrompt.indexOf(this.INJECTION_ANCHOR);
        
        if (anchorIndex !== -1) {
            // Find the end of the FLOW MILESTONES section (next "---" or section header)
            const searchStart = anchorIndex + this.INJECTION_ANCHOR.length;
            const nextSectionMatch = basePrompt.substring(searchStart).match(/\n\n---/);
            
            if (nextSectionMatch) {
                const insertPosition = searchStart + nextSectionMatch.index;
                return basePrompt.slice(0, insertPosition) + 
                       '\n\n' + injectionContent + 
                       basePrompt.slice(insertPosition);
            }
        }

        // Fallback: Insert before VOICEMAIL section if it exists
        const voicemailIndex = basePrompt.indexOf('--- VOICEMAIL HANDLING');
        if (voicemailIndex !== -1) {
            return basePrompt.slice(0, voicemailIndex) + 
                   injectionContent + '\n\n' +
                   basePrompt.slice(voicemailIndex);
        }

        // Final fallback: Append to end
        return basePrompt + '\n\n' + injectionContent;
    }

    /**
     * Determine where injection was placed (for metadata)
     */
    getInjectionPlacement(basePrompt) {
        if (basePrompt.indexOf(this.INJECTION_ANCHOR) !== -1) {
            return 'after_flow_milestones';
        } else if (basePrompt.indexOf('--- VOICEMAIL HANDLING') !== -1) {
            return 'before_voicemail';
        } else {
            return 'end_of_prompt';
        }
    }

    /**
     * Parse injected prompt to extract raw prompt and injection metadata
     * Used by the UI to display raw vs injected views
     */
    parseInjectedPrompt(injectedPrompt) {
        const injections = [];
        let rawPrompt = injectedPrompt;

        // Find all injection blocks
        const injectionRegex = new RegExp(
            `${this.INJECTION_START_MARKER.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(.*?)${this.INJECTION_END_MARKER.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`,
            'gs'
        );

        let match;
        while ((match = injectionRegex.exec(injectedPrompt)) !== null) {
            const metadataMatch = match[1].match(/({.*})/);
            if (metadataMatch) {
                try {
                    const metadata = JSON.parse(metadataMatch[1]);
                    injections.push({
                        ...metadata,
                        startIndex: match.index,
                        endIndex: match.index + match[0].length,
                        fullContent: match[0]
                    });
                } catch (e) {
                    logWarn('PromptInjectionService', 'Failed to parse injection metadata:', e);
                }
            }
        }

        // Remove all injection blocks to get raw prompt
        rawPrompt = injectedPrompt.replace(injectionRegex, '');

        return {
            rawPrompt: rawPrompt.trim(),
            injections,
            hasInjections: injections.length > 0
        };
    }

    /**
     * Register a new injection handler
     * Allows extending the system with new injection types
     */
    registerInjectionHandler(agentType, handler) {
        if (!this.injectionRegistry[agentType]) {
            this.injectionRegistry[agentType] = [];
        }

        this.injectionRegistry[agentType].push(handler);
        logInfo('PromptInjectionService', `Registered new handler: ${handler.name} for agent type: ${agentType}`);
    }

    /**
     * Get all registered handlers for an agent type (for documentation/debugging)
     */
    getRegisteredHandlers(agentType) {
        return this.injectionRegistry[agentType] || [];
    }
}

// Export singleton instance
export default new PromptInjectionService();
