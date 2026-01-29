/**
 * Prompt Conflict Analyzer Service
 * 
 * Analyzes agent prompts for conflicts with dynamic injections.
 * Uses AI to identify:
 * - Contradictory instructions between prompt and injections
 * - Redundant/duplicate content
 * - Style/tone conflicts
 * - Overlapping scenario handling
 * 
 * This helps prompt engineers catch issues before publishing agents.
 */

import { createClient } from '@supabase/supabase-js';
import { logInfo, logError, logWarn } from '../../../shared/logger.js';
import openRouterService from '../../../../chatbot/services/OpenRouterService.js';
import ConditionalPromptInjections from './ConditionalPromptInjections.js';
import PhoneBookPromptFormatter from '../../telephony/services/PhoneBookPromptFormatter.js';
import EmailIntakeService from '../../integrations/services/EmailIntakeService.js';
import { ConversationMemoryExtractor } from '../../document-collection/services/conversation-memory-extractor.js';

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

class PromptConflictAnalyzerService {
    constructor() {
        this.conditionalInjections = new ConditionalPromptInjections();
        
        this.SEVERITY_LEVELS = {
            CRITICAL: 'critical',
            WARNING: 'warning',
            INFO: 'info'
        };

        this.CONFLICT_TYPES = {
            CONTRADICTION: 'contradiction',
            REDUNDANCY: 'redundancy',
            TONE_MISMATCH: 'tone_mismatch',
            OVERLAP: 'overlap',
            MISSING_ALIGNMENT: 'missing_alignment'
        };
    }

    /**
     * Main analysis method - analyzes agent prompt against all possible injections
     * 
     * @param {string} agentId - UUID of the agent/receptionist config
     * @param {string} agentType - Type of agent ('receptionist', 'custom_agent', 'campaign')
     * @param {string} organizationId - Organization ID
     * @returns {Promise<Object>} Analysis results with conflicts and warnings
     */
    async analyzePromptConflicts(agentId, agentType, organizationId) {
        try {
            logInfo('PromptConflictAnalyzer', `Starting analysis for ${agentType} agent: ${agentId}`);

            const startTime = Date.now();

            const agentPrompt = await this.getAgentPrompt(agentId, agentType);
            if (!agentPrompt) {
                return {
                    success: false,
                    error: 'Could not retrieve agent prompt',
                    conflicts: [],
                    analyzedAt: new Date().toISOString()
                };
            }

            const injectionTemplates = await this.gatherInjectionTemplates(
                agentId, 
                agentType, 
                organizationId
            );

            const conflicts = await this.runAIAnalysis(agentPrompt, injectionTemplates);

            const analysisTime = Date.now() - startTime;

            logInfo('PromptConflictAnalyzer', `Analysis complete: ${conflicts.length} issues found in ${analysisTime}ms`);

            return {
                success: true,
                agentId,
                agentType,
                conflicts,
                summary: this.generateSummary(conflicts),
                injectionsSampled: injectionTemplates.map(t => t.name),
                analyzedAt: new Date().toISOString(),
                analysisTimeMs: analysisTime
            };

        } catch (error) {
            logError('PromptConflictAnalyzer', 'Analysis failed:', error);
            return {
                success: false,
                error: error.message,
                conflicts: [],
                analyzedAt: new Date().toISOString()
            };
        }
    }

    /**
     * Get the agent's current prompt based on agent type
     */
    async getAgentPrompt(agentId, agentType) {
        try {
            if (agentType === 'receptionist') {
                const { data, error } = await supabase
                    .from('receptionist_configs')
                    .select('custom_prompt, organization_id')
                    .eq('id', agentId)
                    .single();

                if (error) throw error;
                return data?.custom_prompt || '';
            }

            if (agentType === 'custom_agent') {
                const { data, error } = await supabase
                    .from('ai_agents')
                    .select('system_prompt, organization_id')
                    .eq('id', agentId)
                    .single();

                if (error) throw error;
                return data?.system_prompt || '';
            }

            if (agentType === 'campaign') {
                const { data, error } = await supabase
                    .from('campaigns')
                    .select('system_prompt, organization_id')
                    .eq('id', agentId)
                    .single();

                if (error) throw error;
                return data?.system_prompt || '';
            }

            return null;
        } catch (error) {
            logError('PromptConflictAnalyzer', `Failed to get prompt for ${agentType}:${agentId}`, error);
            return null;
        }
    }

    /**
     * Gather all injection templates that could be applied to this agent
     */
    async gatherInjectionTemplates(agentId, agentType, organizationId) {
        const templates = [];

        try {
            const conditionalConfig = {
                transfers_enabled: true,
                calendar_enabled: true,
                has_human_escalation: true,
                industry: 'general'
            };

            const conditionalInjections = this.conditionalInjections.generateAllInjections(conditionalConfig);
            
            for (const injection of conditionalInjections) {
                if (injection.hasContent && injection.content) {
                    templates.push({
                        name: injection.name,
                        type: 'conditional',
                        content: injection.content,
                        description: injection.description
                    });
                }
            }

            if (agentType === 'receptionist') {
                try {
                    const phoneBookData = await PhoneBookPromptFormatter.getFormattedPromptForInjection(
                        agentId,
                        organizationId
                    );
                    
                    if (phoneBookData.hasEntries || phoneBookData.formattedPrompt) {
                        templates.push({
                            name: 'phone_book_directory',
                            type: 'phone_book',
                            content: phoneBookData.formattedPrompt,
                            description: 'Company directory, department teams, AI agent transfers, and human escalation paths'
                        });
                    }
                } catch (e) {
                    logWarn('PromptConflictAnalyzer', 'Could not fetch phone book:', e.message);
                }

                try {
                    const emailConfig = await EmailIntakeService.getActiveConfigForCall(agentId);
                    if (emailConfig?.current_version?.prompt_snippet) {
                        templates.push({
                            name: 'email_intake_collection',
                            type: 'email_intake',
                            content: emailConfig.current_version.prompt_snippet,
                            description: 'Email intake collection instructions and question list'
                        });
                    }
                } catch (e) {
                    logWarn('PromptConflictAnalyzer', 'Could not fetch email intake config:', e.message);
                }
            }

            const memoryContextSample = ConversationMemoryExtractor.buildMemoryPromptContext([
                {
                    conversation_timestamp: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString(),
                    summary: 'Sample previous conversation about pricing and scheduling',
                    sentiment_score: 0.7,
                    caller_intent: 'inquiry',
                    key_facts: { preferredContactTime: 'mornings', interested_in: 'premium package' },
                    trust_level: 'warm',
                    custom_data: {
                        emotionalTone: 'curious and interested',
                        communicationPreferences: 'prefers email follow-up',
                        memorableDetails: 'mentioned their daughter just graduated college'
                    },
                    interaction_count: 2
                }
            ]);

            if (memoryContextSample) {
                templates.push({
                    name: 'context_memory',
                    type: 'memory',
                    content: memoryContextSample,
                    description: 'Caller memory context from previous conversations (sample)'
                });
            }

            templates.push({
                name: 'time_awareness',
                type: 'utility',
                content: `Current Date/Time Information:
The AI has access to getCurrentDateTime tool which returns:
- Current date and time in the caller's timezone
- Day of week, formatted date
- Relative references like "today", "tomorrow", "this week"

This enables time-aware conversations about scheduling.`,
                description: 'Time-awareness tool for scheduling discussions'
            });

        } catch (error) {
            logError('PromptConflictAnalyzer', 'Error gathering injection templates:', error);
        }

        return templates;
    }

    /**
     * Run AI analysis to detect conflicts between prompt and injections
     */
    async runAIAnalysis(agentPrompt, injectionTemplates) {
        const injectionsText = injectionTemplates.map(t => 
            `--- ${t.name} (${t.type}) ---\n${t.content}`
        ).join('\n\n');

        const analysisPrompt = `You are an expert AI prompt engineer analyzing a voice agent's prompt for potential conflicts with system-injected content.

AGENT'S BASE PROMPT:
"""
${agentPrompt.substring(0, 8000)}
"""

SYSTEM-INJECTED CONTENT (automatically added at runtime):
"""
${injectionsText.substring(0, 8000)}
"""

Analyze these for the following types of issues:

1. **CONTRADICTIONS** (critical): Instructions in the base prompt that directly conflict with injected content
   - Example: Prompt says "never transfer calls" but injections include transfer protocols
   
2. **REDUNDANCIES** (warning): Same or very similar instructions appearing in both
   - Example: Both define greeting format or both explain how to handle AI identity questions
   
3. **TONE MISMATCHES** (warning): Style/tone conflicts between prompt and injections
   - Example: Prompt is very casual but injections are formal and professional
   
4. **OVERLAPPING HANDLING** (warning): Both try to handle the same scenario differently
   - Example: Both define what to do when caller asks about business hours

5. **MISSING ALIGNMENT** (info): The prompt could be enhanced to work better with injections
   - Example: Prompt doesn't reference phone book but could mention checking directory

Return your analysis as a JSON array of issues. Each issue should have:
- type: "contradiction" | "redundancy" | "tone_mismatch" | "overlap" | "missing_alignment"
- severity: "critical" | "warning" | "info"
- title: Brief title of the issue (1-5 words)
- description: Clear explanation of the conflict
- promptExcerpt: Relevant excerpt from the base prompt (if applicable)
- injectionSource: Name of the injection template causing the conflict
- recommendation: Specific suggestion to resolve the issue

If no issues are found, return an empty array [].

Only report real, actionable issues. Do not flag:
- Complementary content that works together
- Different topics that don't overlap
- Standard prompt patterns

Respond with ONLY valid JSON, no additional text.`;

        try {
            const response = await openRouterService.createChatCompletion(
                [{ role: 'user', content: analysisPrompt }],
                {
                    model: 'google/gemini-2.0-flash-001',
                    maxTokens: 4000,
                    temperature: 0.2
                }
            );

            const content = response.choices?.[0]?.message?.content || '[]';
            
            let jsonContent = content.trim();
            const jsonMatch = jsonContent.match(/```(?:json)?\s*([\s\S]*?)```/);
            if (jsonMatch) {
                jsonContent = jsonMatch[1].trim();
            }

            const conflicts = JSON.parse(jsonContent);
            
            if (!Array.isArray(conflicts)) {
                logWarn('PromptConflictAnalyzer', 'AI response was not an array, returning empty');
                return [];
            }

            return conflicts.map(c => ({
                ...c,
                id: `conflict-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`
            }));

        } catch (error) {
            logError('PromptConflictAnalyzer', 'AI analysis failed:', error);
            return [{
                id: `error-${Date.now()}`,
                type: 'analysis_error',
                severity: 'info',
                title: 'Analysis Error',
                description: 'Could not complete AI analysis: ' + error.message,
                recommendation: 'Try running the analysis again'
            }];
        }
    }

    /**
     * Generate summary statistics from conflicts
     */
    generateSummary(conflicts) {
        const summary = {
            total: conflicts.length,
            bySeverity: {
                critical: 0,
                warning: 0,
                info: 0
            },
            byType: {},
            hasBlockingIssues: false
        };

        for (const conflict of conflicts) {
            if (summary.bySeverity[conflict.severity] !== undefined) {
                summary.bySeverity[conflict.severity]++;
            }

            if (!summary.byType[conflict.type]) {
                summary.byType[conflict.type] = 0;
            }
            summary.byType[conflict.type]++;
        }

        summary.hasBlockingIssues = summary.bySeverity.critical > 0;

        return summary;
    }

    /**
     * Quick validation - returns true if there are critical issues
     */
    async hasConflicts(agentId, agentType, organizationId) {
        const result = await this.analyzePromptConflicts(agentId, agentType, organizationId);
        return result.summary?.bySeverity?.critical > 0;
    }
}

export default new PromptConflictAnalyzerService();
