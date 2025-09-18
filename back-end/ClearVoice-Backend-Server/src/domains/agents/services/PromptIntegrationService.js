/**
 * Prompt Integration Service
 * 
 * Automatically generates industry-specific receptionist prompts when organizations
 * are created and integrates with the agent creation process. This service ensures
 * every organization gets a sophisticated, human-like prompt tailored to their industry.
 */

import AdvancedReceptionistPromptGenerator from './AdvancedReceptionistPromptGenerator.js';
import DispensaryReceptionistTemplate from './industry-templates/DispensaryReceptionistTemplate.js';
import LawFirmReceptionistTemplate from './industry-templates/LawFirmReceptionistTemplate.js';
import BusinessIntelligenceService from '../../organizations/services/BusinessIntelligenceService.js';
import { logInfo, logError, logWarn } from '../../../shared/logger.js';
import {
    promptEnhancementLog,
    businessIntelligenceStepLog,
    businessIntelligenceErrorLog
} from '../../../shared/logging-config.js';
import { createClient } from '@supabase/supabase-js';

// Initialize Supabase client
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

/**
 * Main Integration Service
 */
export class PromptIntegrationService {
    constructor() {
        this.promptGenerator = new AdvancedReceptionistPromptGenerator();
        this.businessIntelligenceService = new BusinessIntelligenceService();
        this.initializeIndustryTemplates();
    }

    /**
     * Initialize industry-specific templates
     */
    initializeIndustryTemplates() {
        // Register additional industry templates
        this.promptGenerator.industryTemplates.set('marijuana_dispensary', new DispensaryReceptionistTemplate());
        this.promptGenerator.industryTemplates.set('law_firm', new LawFirmReceptionistTemplate());
        // Add more as they're created...
    }

    /**
     * Auto-generate prompt when organization is created
     * This should be called from the organization creation process
     */
    async onOrganizationCreated(organization_id, organization_data) {
        try {
            logInfo('PromptIntegrationService', `Auto-generating prompt for new organization ${organization_id}`);

            const industry = organization_data.industry || 'general';
            
            // Generate the industry-specific prompt template
            await this.promptGenerator.generateReceptionistPrompt(organization_id, industry, {
                auto_generated: true,
                created_at: new Date().toISOString()
            });

            logInfo('PromptIntegrationService', `Successfully generated prompt template for org ${organization_id}, industry: ${industry}`);

        } catch (error) {
            logError('PromptIntegrationService', `Failed to auto-generate prompt for org ${organization_id}`, error);
            // Don't throw - organization creation should still succeed
        }
    }

    /**
     * Generate final prompt when receptionist agent is created
     * This replaces template variables with actual organization data
     */
    async onReceptionistAgentCreated(agent_id, organization_id, agent_data) {
        try {
            promptEnhancementLog('🤖 GENERATING enhanced prompt with business intelligence', {
                agentId: agent_id,
                organizationId: organization_id
            });

            // Get business intelligence data for the organization
            const businessContext = await this.businessIntelligenceService.getBusinessContextForAI(organization_id);
            
            // Generate the final prompt with actual data and business intelligence
            const finalPrompt = await this.promptGenerator.generateFinalPrompt(organization_id, agent_data);
            
            // Enhance prompt with business intelligence if available
            const enhancedPrompt = businessContext
                ? await this.enhancePromptWithBusinessIntelligence(finalPrompt, businessContext, organization_id)
                : finalPrompt;

            // Update the agent's system prompt
            await this.updateAgentPrompt(agent_id, enhancedPrompt);

            promptEnhancementLog('✅ SUCCESSFULLY generated enhanced prompt with business intelligence', {
                agentId: agent_id,
                organizationId: organization_id,
                hasBusinessIntelligence: !!businessContext,
                originalPromptLength: finalPrompt.length,
                enhancedPromptLength: enhancedPrompt.length,
                enhancementAdded: enhancedPrompt.length - finalPrompt.length
            });
            
            return enhancedPrompt;

        } catch (error) {
            businessIntelligenceErrorLog('PROMPT_ENHANCEMENT_FAILED', organization_id, error, {
                agentId: agent_id,
                hasBusinessContext: !!businessContext
            });
            throw error;
        }
    }

    /**
     * Update agent with final prompt
     */
    async updateAgentPrompt(agent_id, finalPrompt) {
        try {
            // Store the final prompt in the agent record
            const { error: agentError } = await supabase
                .from('ai_agents')
                .update({ 
                    system_prompt: finalPrompt,
                    prompt_generated_at: new Date().toISOString()
                })
                .eq('agent_id', agent_id);

            if (agentError) {
                logWarn('PromptIntegrationService', `Failed to update agent record with prompt: ${agentError.message}`);
            }

        } catch (error) {
            logError('PromptIntegrationService', `Error updating agent prompt for ${agent_id}`, error);
            // Don't throw - the prompt generation itself succeeded
        }
    }

    /**
     * Regenerate prompt for existing organization (e.g., when industry changes)
     */
    async regenerateOrganizationPrompt(organization_id, new_industry_type = null) {
        try {
            logInfo('PromptIntegrationService', `Regenerating prompt for organization ${organization_id}`);

            // Get current organization data
            const { data: org, error: orgError } = await supabase
                .from('organizations')
                .select('industry')
                .eq('id', organization_id)
                .single();

            if (orgError) {
                throw new Error(`Failed to get organization data: ${orgError.message}`);
            }

            const industry = new_industry_type || org.industry || 'general';

            // Generate new prompt template
            await this.promptGenerator.generateReceptionistPrompt(organization_id, industry, {
                regenerated: true,
                regenerated_at: new Date().toISOString()
            });

            // Update any existing receptionist agents
            await this.updateExistingReceptionistAgents(organization_id);

            logInfo('PromptIntegrationService', `Successfully regenerated prompt for org ${organization_id}`);

        } catch (error) {
            logError('PromptIntegrationService', `Failed to regenerate prompt for org ${organization_id}`, error);
            throw error;
        }
    }

    /**
     * Update existing receptionist agents when prompt template changes
     */
    async updateExistingReceptionistAgents(organization_id) {
        try {
            // Get all receptionist agents for the organization
            const { data: agents, error: agentsError } = await supabase
                .from('ai_agents')
                .select('agent_id, agent_name')
                .eq('organization_id', organization_id)
                .eq('agent_type', 'receptionist');

            if (agentsError) {
                throw new Error(`Failed to get receptionist agents: ${agentsError.message}`);
            }

            // Update each agent with new prompt
            for (const agent of agents || []) {
                try {
                    await this.onReceptionistAgentCreated(agent.agent_id, organization_id, {
                        agent_name: agent.agent_name
                    });
                } catch (agentError) {
                    logWarn('PromptIntegrationService', `Failed to update agent ${agent.agent_id}:`, agentError);
                }
            }

        } catch (error) {
            logError('PromptIntegrationService', `Error updating existing agents for org ${organization_id}`, error);
            // Don't throw - partial success is acceptable
        }
    }

    /**
     * Get available industry templates
     */
    getAvailableIndustries() {
        return Array.from(this.promptGenerator.industryTemplates.keys());
    }

    /**
     * Preview prompt for industry (without saving)
     */
    async previewPromptForIndustry(industry_type, sample_org_data = {}) {
        try {
            const templateGenerator = this.promptGenerator.industryTemplates.get(industry_type);
            if (!templateGenerator) {
                throw new Error(`No template found for industry: ${industry_type}`);
            }

            // Create sample context
            const sampleContext = {
                organization_context: {
                    organization_name: sample_org_data.name || 'Sample Business',
                    industry: industry_type,
                    receptionist_name: 'Sarah',
                    business_hours: this.promptGenerator.getDefaultBusinessHours(),
                    ...sample_org_data
                },
                voicemail_config: {
                    enabled: true,
                    greeting: 'Please leave your message after the tone.',
                    max_duration: 180
                },
                configuration: {}
            };

            // Generate preview prompt
            const promptData = await templateGenerator.generatePrompt(sampleContext);
            
            return {
                template: promptData.template,
                variables: promptData.variables,
                industry: industry_type,
                preview: true
            };

        } catch (error) {
            logError('PromptIntegrationService', `Failed to preview prompt for industry ${industry_type}`, error);
            throw error;
        }
    }
    /**
     * Enhance prompt with business intelligence data
     * @param {string} basePrompt - Base generated prompt
     * @param {string} businessContext - Business intelligence context
     * @param {string} organizationId - Organization UUID for logging
     * @returns {Promise<string>} Enhanced prompt with business intelligence
     */
    async enhancePromptWithBusinessIntelligence(basePrompt, businessContext, organizationId) {
        try {
            logInfo('PromptIntegrationService', `Enhancing prompt with business intelligence for org ${organizationId}`);

            // Get organization business hours for immediate access
            const orgHours = await this.businessIntelligenceService.getOrganizationBusinessHours(organizationId);
            
            let enhancedPrompt = basePrompt;

            // Insert business intelligence section before the closing
            const businessIntelligenceSection = `

######################## BUSINESS INTELLIGENCE ########################

${businessContext}

QUICK BUSINESS HOURS ACCESS:
${orgHours?.business_hours ? this.businessIntelligenceService.formatBusinessHoursForAI(orgHours.business_hours) : 'Business hours not available - please ask the customer to check our website'}

IMPORTANT: This business intelligence is automatically gathered and updated. Use this information to provide accurate responses about our business hours, services, and policies. If a customer asks something not covered here, politely direct them to speak with a team member or check our website.

######################## END BUSINESS INTELLIGENCE ########################

`;

            // Find a good insertion point (before tools section or at the end before the final closing)
            const toolsIndex = enhancedPrompt.indexOf('TOOLS');
            const hashtagsIndex = enhancedPrompt.lastIndexOf('##########');
            
            if (toolsIndex !== -1) {
                // Insert before TOOLS section
                enhancedPrompt = enhancedPrompt.slice(0, toolsIndex) + businessIntelligenceSection + '\n' + enhancedPrompt.slice(toolsIndex);
            } else if (hashtagsIndex !== -1) {
                // Insert before final hashtag section
                enhancedPrompt = enhancedPrompt.slice(0, hashtagsIndex) + businessIntelligenceSection + '\n' + enhancedPrompt.slice(hashtagsIndex);
            } else {
                // Append at the end
                enhancedPrompt += businessIntelligenceSection;
            }

            logInfo('PromptIntegrationService', `Successfully enhanced prompt with business intelligence`, {
                organizationId,
                hasBusinessHours: !!orgHours?.business_hours,
                originalLength: basePrompt.length,
                enhancedLength: enhancedPrompt.length
            });

            return enhancedPrompt;

        } catch (error) {
            logError('PromptIntegrationService', `Failed to enhance prompt with business intelligence for org ${organizationId}`, error);
            // Return original prompt if enhancement fails
            return basePrompt;
        }
    }

    /**
     * Refresh business intelligence and update all AI agents for organization
     * @param {string} organizationId - Organization UUID
     * @returns {Promise<Object>} Update results
     */
    async refreshBusinessIntelligenceAndUpdateAgents(organizationId) {
        try {
            logInfo('PromptIntegrationService', `Refreshing business intelligence and updating agents for org ${organizationId}`);

            // Refresh business intelligence
            const updatedIntelligence = await this.businessIntelligenceService.refreshBusinessIntelligence(organizationId);

            // Update all receptionist agents with new business intelligence
            await this.updateExistingReceptionistAgents(organizationId);

            logInfo('PromptIntegrationService', `Successfully refreshed business intelligence and updated agents`, {
                organizationId,
                confidenceScore: updatedIntelligence.confidence_score
            });

            return {
                intelligence_updated: true,
                agents_updated: true,
                confidence_score: updatedIntelligence.confidence_score,
                business_hours_found: !!updatedIntelligence.business_hours
            };

        } catch (error) {
            logError('PromptIntegrationService', `Failed to refresh business intelligence and update agents for org ${organizationId}`, error);
            throw error;
        }
    }
}

/**
 * Singleton instance for global use
 */
export const promptIntegrationService = new PromptIntegrationService();

export default PromptIntegrationService;