/**
 * Prompt Preview Routes
 * 
 * API endpoints for previewing prompts with and without injections.
 * Allows prompt engineers to see exactly what will be sent to the AI.
 */

import express from 'express';
import { createClient } from '@supabase/supabase-js';
import { logInfo, logError } from '../../../shared/logger.js';
import PromptInjectionService from '../../../shared/services/PromptInjectionService.js';

const router = express.Router();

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
 * POST /api/v1/prompts/:agentId/preview
 * 
 * Returns both raw and injected versions of a prompt with metadata
 * Accepts current editor content for real-time preview
 * 
 * Body:
 *   - prompt_content: string (current editor content)
 *   - agent_type: 'receptionist' | 'campaign' | 'document_collection'
 * 
 * Response:
 *   {
 *     rawPrompt: string,
 *     injectedPrompt: string,
 *     metadata: { agentType, totalInjections, totalEntriesInjected, ... },
 *     injections: [{ name, description, entriesCount, ... }],
 *     agent: { agent_name, agent_type, ... }
 *   }
 */
router.post('/:agentId/preview', async (req, res) => {
    try {
        const { agentId } = req.params;
        const { prompt_content, agent_type, prompt_injections_enabled = true } = req.body;

        if (!agentId) {
            return res.status(400).json({ error: 'agentId is required' });
        }

        if (!prompt_content) {
            return res.status(400).json({ error: 'prompt_content is required in request body' });
        }

        logInfo('PromptPreviewRoutes', `Generating prompt preview for agent ${agentId}, type: ${agent_type}, injections: ${prompt_injections_enabled}`);

        // Fetch agent data
        const { data: agent, error: agentError } = await supabase
            .from('legacy_ai_agents')
            .select('*')
            .eq('agent_id', agentId)
            .single();

        if (agentError || !agent) {
            logError('PromptPreviewRoutes', 'Agent not found:', agentError);
            return res.status(404).json({ error: 'Agent not found' });
        }

        const effectiveAgentType = agent_type || agent.agent_type;

        // For receptionist agents, use provided prompt_content and fetch config for context
        if (effectiveAgentType === 'receptionist') {
            const { data: receptionistConfig, error: configError } = await supabase
                .from('receptionist_configs')
                .select('id, organization_id')
                .eq('agent_id', agentId)
                .single();

            if (configError || !receptionistConfig) {
                logError('PromptPreviewRoutes', 'Receptionist config not found:', configError);
                return res.status(404).json({ 
                    error: 'Receptionist configuration not found',
                    details: configError?.message 
                });
            }

            // Fetch organization data for industry-specific conditional injections
            const { data: organization, error: orgError } = await supabase
                .from('organizations')
                .select('id, name, industry')
                .eq('id', receptionistConfig.organization_id)
                .single();

            if (orgError) {
                logError('PromptPreviewRoutes', 'Organization not found:', orgError);
            }

            // Use the prompt_content from request body (current editor state)
            const rawPrompt = prompt_content;

            // Inject conditional sections, phone book and other data into the CURRENT prompt content
            const injectionResult = await PromptInjectionService.injectPrompt(
                rawPrompt,
                'receptionist',
                {
                    receptionistConfigId: receptionistConfig.id,
                    organizationId: receptionistConfig.organization_id,
                    organization: organization || { industry: 'general' },
                    promptInjectionsEnabled: prompt_injections_enabled
                }
            );

            return res.json({
                rawPrompt: injectionResult.rawPrompt,
                injectedPrompt: injectionResult.injectedPrompt,
                metadata: injectionResult.metadata,
                injections: injectionResult.injections,
                agent: {
                    agent_id: agent.agent_id,
                    agent_name: agent.agent_name,
                    agent_type: agent.agent_type,
                    organization_id: receptionistConfig.organization_id
                },
                config: {
                    receptionist_config_id: receptionistConfig.id
                }
            });
        }

        // For campaign agents
        if (effectiveAgentType === 'campaign') {
            // Fetch campaign config for context only
            const { data: campaignConfig, error: campaignError } = await supabase
                .from('campaign_configs')
                .select('id, organization_id')
                .eq('agent_id', agentId)
                .single();

            if (campaignError || !campaignConfig) {
                logError('PromptPreviewRoutes', 'Campaign config not found:', campaignError);
                return res.status(404).json({ 
                    error: 'Campaign configuration not found',
                    details: campaignError?.message 
                });
            }

            // Use the prompt_content from request body (current editor state)
            const rawPrompt = prompt_content;

            // Future: Inject campaign-specific data (lead fields, campaign goals, etc.)
            const injectionResult = await PromptInjectionService.injectPrompt(
                rawPrompt,
                'campaign',
                {
                    campaignConfigId: campaignConfig.id,
                    organizationId: campaignConfig.organization_id,
                    promptInjectionsEnabled: prompt_injections_enabled
                }
            );

            return res.json({
                rawPrompt: injectionResult.rawPrompt,
                injectedPrompt: injectionResult.injectedPrompt,
                metadata: injectionResult.metadata,
                injections: injectionResult.injections,
                agent: {
                    agent_id: agent.agent_id,
                    agent_name: agent.agent_name,
                    agent_type: agent.agent_type,
                    organization_id: campaignConfig.organization_id
                },
                config: {
                    campaign_config_id: campaignConfig.id
                }
            });
        }

        // For document collection agents
        if (effectiveAgentType === 'document_collection') {
            // Fetch document collection prompt
            const { data: docConfig, error: docError } = await supabase
                .from('document_collection_configs')
                .select('system_prompt, id, organization_id')
                .eq('agent_id', agentId)
                .single();

            if (docError || !docConfig) {
                logError('PromptPreviewRoutes', 'Document collection config not found:', docError);
                return res.status(404).json({ 
                    error: 'Document collection configuration not found',
                    details: docError?.message 
                });
            }

            const rawPrompt = docConfig.system_prompt || '';

            // Future: Inject document-specific data (required fields, upload instructions, etc.)
            const injectionResult = await PromptInjectionService.injectPrompt(
                rawPrompt,
                'document_collection',
                {
                    documentConfigId: docConfig.id,
                    organizationId: docConfig.organization_id
                }
            );

            return res.json({
                rawPrompt: injectionResult.rawPrompt,
                injectedPrompt: injectionResult.injectedPrompt,
                metadata: injectionResult.metadata,
                injections: injectionResult.injections,
                agent: {
                    agent_id: agent.agent_id,
                    agent_name: agent.agent_name,
                    agent_type: agent.agent_type,
                    organization_id: docConfig.organization_id
                },
                config: {
                    document_config_id: docConfig.id
                }
            });
        }

        // Unknown agent type
        return res.status(400).json({ 
            error: 'Unsupported agent type',
            agent_type: effectiveAgentType 
        });

    } catch (error) {
        logError('PromptPreviewRoutes', 'Error fetching prompt preview:', error);
        return res.status(500).json({ 
            error: 'Internal server error',
            details: error.message 
        });
    }
});

/**
 * GET /api/v1/prompts/:agentId/injections
 * 
 * Returns metadata about available injections for an agent type
 * Useful for documenting what gets injected
 */
router.get('/:agentId/injections', async (req, res) => {
    try {
        const { agentId } = req.params;
        const { agent_type } = req.query;

        // Fetch agent to determine type
        const { data: agent, error: agentError } = await supabase
            .from('legacy_ai_agents')
            .select('agent_type')
            .eq('agent_id', agentId)
            .single();

        if (agentError || !agent) {
            return res.status(404).json({ error: 'Agent not found' });
        }

        const effectiveAgentType = agent_type || agent.agent_type;

        // Get registered handlers for this agent type
        const handlers = PromptInjectionService.getRegisteredHandlers(effectiveAgentType);

        return res.json({
            agent_id: agentId,
            agent_type: effectiveAgentType,
            available_injections: handlers.map(h => ({
                name: h.name,
                description: h.description,
                priority: h.priority
            }))
        });

    } catch (error) {
        logError('PromptPreviewRoutes', 'Error fetching injection metadata:', error);
        return res.status(500).json({ 
            error: 'Internal server error',
            details: error.message 
        });
    }
});

export default router;
