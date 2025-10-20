import OpenAI from 'openai';
import { createClient } from '@supabase/supabase-js';

const openai = new OpenAI({
    apiKey: process.env.OPENAI_API_KEY || process.env.OPENROUTER_API_KEY
});

const supabase = createClient(
    process.env.SUPABASE_URL,
    process.env.SUPABASE_ANON_KEY
);

const supabaseServiceRole = createClient(
    process.env.SUPABASE_URL,
    process.env.SUPABASE_SERVICE_ROLE_KEY
);

export class AgentAnalysisService {
    
    static async generateAgentSummary(campaignAgentId, organizationId) {
        try {
            const { data: agent, error: agentError } = await supabaseServiceRole
                .from('campaign_agent_library')
                .select('id, name, prompt, industry, voice_id, voice_name, voice_gender, created_at')
                .eq('id', campaignAgentId)
                .eq('organization_id', organizationId)
                .single();
            
            if (agentError || !agent) {
                console.error(`[Agent Analysis] Failed to fetch agent ${campaignAgentId}:`, agentError);
                return { success: false, error: 'Agent not found' };
            }

            if (!agent.prompt) {
                console.log(`[Agent Analysis] Agent ${campaignAgentId} has no prompt - skipping analysis`);
                return { 
                    success: true, 
                    summary: null, 
                    reason: 'No prompt available for analysis' 
                };
            }

            console.log(`[Agent Analysis] Analyzing agent ${agent.name} (${campaignAgentId})...`);

            const analysisPrompt = `You are an AI assistant that analyzes AI agent prompts and generates concise, user-friendly summaries without revealing the proprietary prompt text.

Analyze the following AI agent prompt and provide:
1. A 2-3 sentence summary of what this agent does (its purpose and key capabilities)
2. 3-5 relevant use case tags (e.g., "mortgage", "real-estate", "customer-support", "lead-qualification", "appointment-setting")
3. The overall tone/personality of the agent (e.g., "professional", "friendly", "consultative", "energetic")
4. Key features or unique capabilities

CRITICAL: Your summary should describe WHAT the agent does, not HOW it does it. Never reveal specific phrases, questions, or techniques from the prompt.

AI Agent Prompt to Analyze:
${agent.prompt}

Additional Context:
- Agent Name: ${agent.name}
- Industry: ${agent.industry || 'Not specified'}
- Voice: ${agent.voice_name || 'Not specified'} (${agent.voice_gender || 'Unknown'})

Respond in JSON format:
{
  "summary": "Brief description of what the agent does",
  "use_case_tags": ["tag1", "tag2", "tag3"],
  "tone": "overall personality/tone",
  "key_features": ["feature1", "feature2", "feature3"]
}`;

            const response = await openai.chat.completions.create({
                model: 'gpt-4',
                messages: [
                    {
                        role: 'system',
                        content: 'You are an expert at analyzing AI agent capabilities and creating clear, non-technical summaries. You protect proprietary information by describing outcomes rather than methods.'
                    },
                    {
                        role: 'user',
                        content: analysisPrompt
                    }
                ],
                temperature: 0.3,
                response_format: { type: "json_object" }
            });

            const analysis = JSON.parse(response.choices[0].message.content);

            console.log(`[Agent Analysis] Analysis complete for agent ${agent.name}:`, {
                summary: analysis.summary?.substring(0, 100) + '...',
                tags: analysis.use_case_tags,
                tone: analysis.tone
            });

            await supabaseServiceRole
                .from('campaign_agent_library')
                .update({
                    ai_generated_summary: analysis.summary,
                    use_case_tags: analysis.use_case_tags,
                    description: agent.description || analysis.summary,
                    updated_at: new Date().toISOString()
                })
                .eq('id', campaignAgentId)
                .eq('organization_id', organizationId);

            return {
                success: true,
                analysis: {
                    summary: analysis.summary,
                    use_case_tags: analysis.use_case_tags,
                    tone: analysis.tone,
                    key_features: analysis.key_features
                }
            };

        } catch (error) {
            console.error(`[Agent Analysis] Error analyzing agent ${campaignAgentId}:`, error);
            return { 
                success: false, 
                error: error.message,
                details: error.response?.data || error.stack
            };
        }
    }

    static async bulkAnalyzeAgents(organizationId, agentIds = null) {
        try {
            let query = supabaseServiceRole
                .from('campaign_agent_library')
                .select('id, name, ai_generated_summary')
                .eq('organization_id', organizationId);
            
            if (agentIds && agentIds.length > 0) {
                query = query.in('id', agentIds);
            } else {
                query = query.is('ai_generated_summary', null);
            }

            const { data: agents, error } = await query;

            if (error) {
                console.error(`[Agent Analysis] Failed to fetch agents for bulk analysis:`, error);
                return { success: false, error: error.message };
            }

            console.log(`[Agent Analysis] Starting bulk analysis for ${agents.length} agents in org ${organizationId}`);

            const results = [];
            for (const agent of agents) {
                const result = await this.generateAgentSummary(agent.id, organizationId);
                results.push({
                    agentId: agent.id,
                    agentName: agent.name,
                    success: result.success,
                    error: result.error
                });

                await new Promise(resolve => setTimeout(resolve, 1000));
            }

            const successCount = results.filter(r => r.success).length;
            console.log(`[Agent Analysis] Bulk analysis complete: ${successCount}/${agents.length} successful`);

            return {
                success: true,
                totalProcessed: agents.length,
                successfulAnalyses: successCount,
                results
            };

        } catch (error) {
            console.error(`[Agent Analysis] Error in bulk analysis:`, error);
            return { success: false, error: error.message };
        }
    }

    static async autoAnalyzeOnApproval(campaignAgentId, organizationId) {
        try {
            console.log(`[Agent Analysis] Auto-analyzing agent ${campaignAgentId} after approval...`);
            
            const result = await this.generateAgentSummary(campaignAgentId, organizationId);
            
            if (result.success) {
                console.log(`[Agent Analysis] ✅ Auto-analysis successful for agent ${campaignAgentId}`);
            } else {
                console.error(`[Agent Analysis] ❌ Auto-analysis failed for agent ${campaignAgentId}:`, result.error);
            }

            return result;

        } catch (error) {
            console.error(`[Agent Analysis] Error in auto-analysis:`, error);
            return { success: false, error: error.message };
        }
    }

    static async regenerateSummary(campaignAgentId, organizationId, userFeedback = null) {
        try {
            console.log(`[Agent Analysis] Regenerating summary for agent ${campaignAgentId}${userFeedback ? ' with feedback' : ''}...`);
            
            const result = await this.generateAgentSummary(campaignAgentId, organizationId);
            
            if (result.success && userFeedback) {
                await supabaseServiceRole
                    .from('campaign_agent_library')
                    .update({
                        description: userFeedback,
                        updated_at: new Date().toISOString()
                    })
                    .eq('id', campaignAgentId)
                    .eq('organization_id', organizationId);
                
                console.log(`[Agent Analysis] User feedback applied to agent ${campaignAgentId}`);
            }

            return result;

        } catch (error) {
            console.error(`[Agent Analysis] Error regenerating summary:`, error);
            return { success: false, error: error.message };
        }
    }
}

export default AgentAnalysisService;
