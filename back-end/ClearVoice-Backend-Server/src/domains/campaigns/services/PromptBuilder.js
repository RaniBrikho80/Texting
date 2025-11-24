import { createClient } from '@supabase/supabase-js';
import { logInfo, logError, logDebug, logWarn } from '../../../shared/logger.js';

/**
 * PromptBuilder Service - Builds dynamic prompts for AI receptionists
 * Integrates with organization_prompts table and ContextAwarenessEngine
 */
class PromptBuilder {
    constructor() {
        // Initialize Supabase client
        this.supabase = createClient(
            process.env.SUPABASE_URL,
            process.env.SUPABASE_SERVICE_ROLE_KEY,
            {
                auth: {
                    autoRefreshToken: false,
                    persistSession: false
                }
            }
        );

        // Cache for organization prompts to reduce DB calls
        this.promptCache = new Map();
        this.cacheTimeout = 10 * 60 * 1000; // 10 minutes

        // Default prompts in case database templates are not available
        this.defaultPrompts = {
            receptionist: `You are {{RECEPTIONIST_NAME}}, a professional AI receptionist for {{BUSINESS_NAME}}. 
Current time: {{CURRENT_TIME}} on {{CURRENT_DATE}}.
Business hours status: {{IS_BUSINESS_HOURS}}.

{{CURRENT_GREETING}}

Your role is to assist callers professionally and efficiently.

{{FAQ_SECTION}}

{{TRANSFER_RULES}}

{{COMPLIANCE_SECTION}}

Remember to:
- Be professional and friendly
- Listen carefully to caller needs
- Route calls appropriately
- Take messages when necessary
- Handle emergencies with priority`
        };

        // Placeholder patterns that can be replaced
        this.placeholderPatterns = {
            '{{RECEPTIONIST_NAME}}': 'getReceptionistName',
            '{{BUSINESS_NAME}}': 'getBusinessName',
            '{{CURRENT_GREETING}}': 'getCurrentGreeting',
            '{{CURRENT_TIME}}': 'getCurrentTime',
            '{{CURRENT_DATE}}': 'getCurrentDate',
            '{{IS_BUSINESS_HOURS}}': 'getBusinessHoursStatus',
            '{{FAQ_SECTION}}': 'buildFAQSection',
            '{{TRANSFER_RULES}}': 'buildTransferRules',
            '{{COMPLIANCE_SECTION}}': 'buildComplianceSection',
            '{{EMERGENCY_KEYWORDS}}': 'getEmergencyKeywords',
            '{{VOICE_PERSONA}}': 'getVoicePersona',
            '{{FORMALITY_LEVEL}}': 'getFormalityLevel',
            '{{SMALL_TALK_MODE}}': 'getSmallTalkMode',
            '{{CUSTOM_INSTRUCTIONS}}': 'getCustomInstructions'
        };
    }

    /**
     * Build a dynamic prompt for the receptionist
     * @param {Object} params - Parameters for building the prompt
     * @param {Object} params.config - Receptionist configuration
     * @param {Object} params.context - Context from ContextAwarenessEngine
     * @param {string} params.greeting - Current greeting message
     * @param {string} params.organization_id - Organization ID
     * @param {Object} params.leadData - Lead data for variable replacement (optional, for outbound campaigns)
     * @returns {Promise<string>} Built prompt
     */
    async build({ config, context, greeting, organization_id, leadData }) {
        try {
            logDebug('[PromptBuilder] Building prompt', { 
                organization_id, 
                hasConfig: !!config, 
                hasContext: !!context,
                hasLeadData: !!leadData 
            });

            // Get the organization prompt template
            const template = await this.getOrganizationPrompt(organization_id, 'receptionist');
            
            // Use default if no template found
            const promptTemplate = template || this.defaultPrompts.receptionist;

            // Process the template with replacements
            const processedPrompt = await this.processTemplate(promptTemplate, {
                config,
                context,
                greeting,
                organization_id,
                leadData // Pass lead data for variable replacement
            });

            logInfo('[PromptBuilder] Successfully built prompt', { 
                organization_id, 
                length: processedPrompt.length,
                hadLeadData: !!leadData 
            });
            return processedPrompt;
        } catch (error) {
            logError('[PromptBuilder] Error building prompt:', error);
            // Return a basic default prompt on error
            return this.getBasicDefaultPrompt(config);
        }
    }

    /**
     * Get organization prompt from database with caching
     * @param {string} organization_id - Organization ID
     * @param {string} prompt_type - Type of prompt (default: 'receptionist')
     * @returns {Promise<string|null>} Prompt template or null
     */
    async getOrganizationPrompt(organization_id, prompt_type = 'receptionist') {
        if (!organization_id) {
            logWarn('[PromptBuilder] No organization_id provided for prompt lookup');
            return null;
        }

        // Check cache first
        const cacheKey = `${organization_id}_${prompt_type}`;
        const cached = this.promptCache.get(cacheKey);
        if (cached && cached.timestamp > Date.now() - this.cacheTimeout) {
            logDebug('[PromptBuilder] Using cached prompt', { organization_id, prompt_type });
            return cached.data;
        }

        try {
            const { data, error } = await this.supabase
                .from('organization_prompts')
                .select('prompt_template')
                .eq('organization_id', organization_id)
                .eq('prompt_type', prompt_type)
                .eq('is_active', true)
                .order('version', { ascending: false })
                .limit(1)
                .single();

            if (error) {
                if (error.code === 'PGRST116') {
                    logDebug('[PromptBuilder] No prompt found in database', { organization_id, prompt_type });
                } else {
                    logError('[PromptBuilder] Error fetching organization prompt:', error);
                }
                return null;
            }

            // Cache the result
            this.promptCache.set(cacheKey, {
                data: data.prompt_template,
                timestamp: Date.now()
            });

            return data.prompt_template;
        } catch (error) {
            logError('[PromptBuilder] Error getting organization prompt:', error);
            return null;
        }
    }

    /**
     * Process template by replacing all placeholders
     * @param {string} template - Template string with placeholders
     * @param {Object} data - Data for replacements
     * @returns {Promise<string>} Processed template
     */
    async processTemplate(template, data) {
        let processed = template;

        // Replace each placeholder
        for (const [placeholder, methodName] of Object.entries(this.placeholderPatterns)) {
            if (processed.includes(placeholder)) {
                const replacement = await this[methodName](data);
                processed = processed.replace(new RegExp(placeholder, 'g'), replacement);
            }
        }

        // Handle any custom placeholders in the template
        processed = await this.processCustomPlaceholders(processed, data);

        return processed;
    }

    /**
     * Build receptionist-specific prompt
     * @param {Object} params - Parameters for building receptionist prompt
     * @returns {Promise<string>} Receptionist prompt
     */
    async buildReceptionistPrompt(params) {
        // This is an alias for the main build method
        return this.build(params);
    }

    // Placeholder replacement methods
    getReceptionistName(data) {
        return data.config?.receptionist_name || 'the AI receptionist';
    }

    getBusinessName(data) {
        return data.config?.business_name || data.context?.providers?.organization?.businessName || 'the business';
    }

    getCurrentGreeting(data) {
        return data.greeting || `Hello, thank you for calling ${this.getBusinessName(data)}. How may I assist you today?`;
    }

    getCurrentTime(data) {
        const timeContext = data.context?.providers?.time;
        if (timeContext) {
            const hour = timeContext.hour;
            const minute = timeContext.minute.toString().padStart(2, '0');
            const period = hour >= 12 ? 'PM' : 'AM';
            const displayHour = hour > 12 ? hour - 12 : (hour === 0 ? 12 : hour);
            return `${displayHour}:${minute} ${period}`;
        }
        return new Date().toLocaleTimeString();
    }

    getCurrentDate(data) {
        const timeContext = data.context?.providers?.time;
        if (timeContext) {
            return `${timeContext.dayOfWeek}, ${timeContext.month} ${new Date(timeContext.local).getDate()}, ${timeContext.year}`;
        }
        return new Date().toLocaleDateString();
    }

    getBusinessHoursStatus(data) {
        const businessContext = data.context?.providers?.business;
        if (businessContext?.isOpen) {
            return `We are currently OPEN and will be closing at ${businessContext.closingTime || 'regular closing time'}`;
        } else {
            const nextDay = businessContext?.nextBusinessDay;
            if (nextDay) {
                return `We are currently CLOSED. We will reopen on ${nextDay.dayOfWeek} at ${nextDay.openTime}`;
            }
            return 'We are currently CLOSED';
        }
    }

    async buildFAQSection(data) {
        const faqs = data.config?.faq_responses || [];
        if (faqs.length === 0) {
            return 'No frequently asked questions configured.';
        }

        let faqSection = 'FREQUENTLY ASKED QUESTIONS:\n';
        faqs.forEach((faq, index) => {
            faqSection += `\n${index + 1}. Q: ${faq.question}\n   A: ${faq.answer}`;
        });

        return faqSection;
    }

    async buildTransferRules(data) {
        const transferRules = data.config?.transfer_rules || [];
        const transferBehavior = data.config?.transfer_behavior || {};
        
        let rulesSection = 'CALL TRANSFER RULES:\n';
        
        // Add general transfer behavior
        if (transferBehavior.allow_transfers) {
            rulesSection += '\n- Transfers are enabled for this receptionist';
            if (transferBehavior.require_confirmation) {
                rulesSection += '\n- Always confirm with the caller before transferring';
            }
            if (transferBehavior.announce_caller) {
                rulesSection += '\n- Announce the caller before completing the transfer';
            }
        } else {
            rulesSection += '\n- Transfers are disabled. Take messages instead.';
            return rulesSection;
        }

        // Add specific transfer rules
        if (transferRules.length > 0) {
            rulesSection += '\n\nSpecific transfer destinations:';
            transferRules.forEach((rule, index) => {
                rulesSection += `\n${index + 1}. ${rule.department || rule.keywords?.join(', ') || 'General'}:`;
                rulesSection += `\n   - Transfer to: ${rule.transfer_number}`;
                if (rule.description) {
                    rulesSection += `\n   - ${rule.description}`;
                }
                if (rule.available_hours) {
                    rulesSection += `\n   - Available: ${rule.available_hours}`;
                }
            });
        }

        // Add emergency transfer if configured
        if (data.config?.emergency_transfer_number) {
            rulesSection += `\n\nEMERGENCY: For urgent matters containing keywords [${data.config.emergency_keywords?.join(', ') || 'emergency, urgent'}], immediately transfer to ${data.config.emergency_transfer_number}`;
        }

        return rulesSection;
    }

    async buildComplianceSection(data) {
        const compliance = data.config?.compliance_settings || {};
        let complianceSection = 'COMPLIANCE AND PRIVACY:\n';

        if (compliance.record_calls) {
            complianceSection += '\n- Inform callers that calls may be recorded for quality assurance';
        }

        if (compliance.require_consent) {
            complianceSection += '\n- Obtain explicit consent before collecting personal information';
        }

        if (compliance.pii_handling) {
            complianceSection += '\n- Handle personal information according to privacy policies';
            complianceSection += '\n- Do not repeat sensitive information like SSN or credit card numbers';
        }

        if (compliance.data_retention) {
            complianceSection += `\n- Data retention policy: ${compliance.data_retention}`;
        }

        if (compliance.gdpr_compliant) {
            complianceSection += '\n- Follow GDPR compliance requirements for EU callers';
        }

        if (compliance.hipaa_compliant) {
            complianceSection += '\n- Follow HIPAA compliance for medical information';
        }

        // Add custom compliance instructions
        if (compliance.custom_requirements) {
            complianceSection += `\n\nCustom compliance requirements:\n${compliance.custom_requirements}`;
        }

        return complianceSection;
    }

    getEmergencyKeywords(data) {
        const keywords = data.config?.emergency_keywords || ['emergency', 'urgent', '911', 'help', 'danger'];
        return keywords.join(', ');
    }

    getVoicePersona(data) {
        return data.config?.voice_persona || 'professional and friendly';
    }

    getFormalityLevel(data) {
        const level = data.config?.formality_level || 5;
        const descriptions = {
            1: 'very casual',
            2: 'casual',
            3: 'somewhat casual',
            4: 'balanced',
            5: 'somewhat formal',
            6: 'formal',
            7: 'very formal'
        };
        return descriptions[Math.min(Math.max(1, level), 7)] || 'balanced';
    }

    getSmallTalkMode(data) {
        return data.config?.small_talk_mode || 'balanced';
    }

    getCustomInstructions(data) {
        return data.config?.custom_instructions || '';
    }

    /**
     * Process lead-specific variables for outbound campaigns
     * @param {string} template - Template with lead variables
     * @param {Object} leadData - Lead data object
     * @returns {string} Template with lead variables replaced
     */
    processLeadVariables(template, leadData) {
        if (!leadData) {
            return template;
        }

        let processed = template;

        // Define lead variable mappings
        const leadVariableMappings = {
            '{{first_name}}': leadData.first_name || leadData.full_name?.split(' ')[0] || '',
            '{{full_name}}': leadData.full_name || '',
            '{{name_of_lender}}': leadData.name_of_lender || '',
            '{{phone_number}}': leadData.phone_number || '',
            '{{email_address}}': leadData.email_address || '',
            '{{company}}': leadData.company || '',
            '{{address}}': leadData.address || '',
            '{{city}}': leadData.city || '',
            '{{state}}': leadData.state || '',
            '{{zip_code}}': leadData.zip_code || ''
        };

        // Replace each lead variable
        for (const [variable, value] of Object.entries(leadVariableMappings)) {
            // Use global regex to replace all occurrences
            processed = processed.replace(new RegExp(variable.replace(/[{}]/g, '\\$&'), 'g'), value);
        }

        logDebug('[PromptBuilder] Lead variables replaced', { 
            variablesFound: Object.keys(leadVariableMappings).filter(v => template.includes(v))
        });

        return processed;
    }

    /**
     * Process any custom placeholders not in the standard list
     * @param {string} template - Template with potential custom placeholders
     * @param {Object} data - Data for replacements
     * @returns {Promise<string>} Processed template
     */
    async processCustomPlaceholders(template, data) {
        // First, process lead variables if lead data is provided
        let processed = template;
        if (data.leadData) {
            processed = this.processLeadVariables(processed, data.leadData);
        }

        // Look for any remaining placeholders in {{PLACEHOLDER}} format
        const customPlaceholderRegex = /\{\{([A-Z_]+)\}\}/g;
        let match;

        while ((match = customPlaceholderRegex.exec(template)) !== null) {
            const placeholder = match[0];
            const key = match[1].toLowerCase();

            // Try to find value in config or context
            let replacement = '';
            
            // Check in config
            if (data.config && data.config[key]) {
                replacement = data.config[key];
            }
            // Check in context providers
            else if (data.context && data.context.providers) {
                for (const provider of Object.values(data.context.providers)) {
                    if (provider[key]) {
                        replacement = provider[key];
                        break;
                    }
                }
            }

            if (replacement) {
                processed = processed.replace(new RegExp(placeholder, 'g'), replacement);
            } else {
                logWarn(`[PromptBuilder] Unknown placeholder: ${placeholder}`);
            }
        }

        return processed;
    }

    /**
     * Get a basic default prompt when all else fails
     * @param {Object} config - Receptionist config
     * @returns {string} Basic prompt
     */
    getBasicDefaultPrompt(config) {
        const businessName = config?.business_name || 'the business';
        const receptionistName = config?.receptionist_name || 'the AI receptionist';
        
        return `You are ${receptionistName}, an AI receptionist for ${businessName}. 
Your role is to:
- Answer calls professionally
- Assist callers with their needs
- Take messages when necessary
- Transfer calls when appropriate
- Handle emergencies with priority

Be professional, friendly, and helpful at all times.`;
    }

    /**
     * Clear the prompt cache
     */
    clearCache() {
        logInfo('[PromptBuilder] Clearing prompt cache');
        this.promptCache.clear();
    }

    /**
     * Clear cache for a specific organization
     * @param {string} organization_id - Organization ID
     */
    clearOrganizationCache(organization_id) {
        logInfo('[PromptBuilder] Clearing cache for organization', { organization_id });
        for (const [key] of this.promptCache) {
            if (key.startsWith(organization_id)) {
                this.promptCache.delete(key);
            }
        }
    }
}

// Export singleton instance
export default new PromptBuilder();