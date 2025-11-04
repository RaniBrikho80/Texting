/**
 * Phone Book Prompt Formatter Service
 * 
 * Automatically formats phone book entries into Mike Morse-style prompt sections
 * for universal transfer system. Converts structured phone book data into clear,
 * natural language instructions that AI receptionists can follow.
 * 
 * Generated sections match Kyle's proven prompt structure:
 * - FULL FIRM DIRECTORY (employee listing)
 * - DEPARTMENT TEAMS (with transfer circumstances)
 * - AI AGENT TRANSFERS (AI-to-AI handoffs)
 * - HUMAN HANDOFF (required escalation path)
 */

import { createClient } from '@supabase/supabase-js';
import { logInfo, logError, logWarn } from '../../../shared/logger.js';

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

class PhoneBookPromptFormatter {
    /**
     * Generate complete phone book prompt sections for a receptionist
     * @param {string} receptionistConfigId - UUID of receptionist config
     * @param {string} organizationId - UUID of organization
     * @returns {Promise<Object>} Formatted prompt sections
     */
    async generatePhoneBookPromptSections(receptionistConfigId, organizationId) {
        try {
            logInfo('PhoneBookPromptFormatter', `Generating prompt sections for receptionist ${receptionistConfigId}`);

            // Fetch all active phone book entries for this receptionist
            const { data: entries, error } = await supabase
                .from('phone_book_entries')
                .select(`
                    *,
                    ai_agents:ai_agent_id (
                        agent_name,
                        agent_role
                    )
                `)
                .eq('receptionist_config_id', receptionistConfigId)
                .eq('organization_id', organizationId)
                .eq('is_active', true)
                .order('name');

            if (error) {
                logError('PhoneBookPromptFormatter', 'Error fetching phone book entries', error);
                return this.getEmptyPromptSections();
            }

            if (!entries || entries.length === 0) {
                logWarn('PhoneBookPromptFormatter', `No phone book entries found for receptionist ${receptionistConfigId}`);
                return this.getEmptyPromptSections();
            }

            // Group entries by type and features
            const employeeEntries = entries.filter(e => e.entry_type === 'employee' && !e.is_human_escalation_contact);
            const aiAgentEntries = entries.filter(e => e.entry_type === 'ai_agent' && !e.is_human_escalation_contact);
            const humanFallbackEntry = entries.find(e => e.is_human_escalation_contact === true); // Premium feature
            
            // Department entries are employees with transfer_circumstances
            const departmentEntries = employeeEntries.filter(e => e.transfer_circumstances);

            // Generate each section
            const sections = {
                employeeDirectory: this.formatEmployeeDirectory(employeeEntries),
                departmentTeams: this.formatDepartmentTeams(departmentEntries),
                aiAgentTransfers: this.formatAIAgentTransfers(aiAgentEntries),
                humanHandoff: this.formatHumanHandoff(humanFallbackEntry),
                hasHumanEscalation: !!humanFallbackEntry,
                totalEntries: entries.length
            };

            logInfo('PhoneBookPromptFormatter', `Generated prompt sections: ${sections.totalEntries} total entries, ${employeeEntries.length} employees, ${departmentEntries.length} departments, ${aiAgentEntries.length} AI agents, human escalation: ${sections.hasHumanEscalation}`);

            return sections;

        } catch (error) {
            logError('PhoneBookPromptFormatter', 'Error generating phone book prompt sections', error);
            return this.getEmptyPromptSections();
        }
    }

    /**
     * Format employee directory section (like Kyle's 235-person list)
     * Returns: "FULL FIRM DIRECTORY (X People - All Transferrable)\n\nJohn Smith, Jane Doe, Mike Johnson..."
     */
    formatEmployeeDirectory(employeeEntries) {
        if (!employeeEntries || employeeEntries.length === 0) {
            return '';
        }

        // Extract names and create comma-separated list
        const names = employeeEntries.map(e => e.name.trim()).sort();
        const count = names.length;

        const section = `FULL FIRM DIRECTORY (${count} ${count === 1 ? 'Person' : 'People'} - All Transferrable)

${names.join(', ')}`;

        return section;
    }

    /**
     * Format department/team entries with transfer circumstances
     * Returns: 'DEPARTMENT TEAMS:\n- "Intake Team" (for new cases, first-time callers)\n- "Billing" (for payment issues)'
     */
    formatDepartmentTeams(departmentEntries) {
        if (!departmentEntries || departmentEntries.length === 0) {
            return '';
        }

        const teamLines = departmentEntries.map(entry => {
            const circumstances = entry.transfer_circumstances 
                ? ` (${entry.transfer_circumstances})`
                : '';
            return `- "${entry.name}"${circumstances}`;
        });

        const section = `DEPARTMENT TEAMS (Always Available):
${teamLines.join('\n')}`;

        return section;
    }

    /**
     * Format AI agent transfer entries
     * Returns: 'AI AGENT TRANSFERS:\n- "Legal Assistant AI" (for legal research, case analysis)'
     */
    formatAIAgentTransfers(aiAgentEntries) {
        if (!aiAgentEntries || aiAgentEntries.length === 0) {
            return '';
        }

        const agentLines = aiAgentEntries.map(entry => {
            const agentInfo = entry.ai_agents ? ` - ${entry.ai_agents.agent_role || 'AI Agent'}` : '';
            const circumstances = entry.transfer_circumstances 
                ? ` (${entry.transfer_circumstances})`
                : '';
            return `- "${entry.name}"${agentInfo}${circumstances}`;
        });

        const section = `AI AGENT TRANSFERS:
${agentLines.join('\n')}`;

        return section;
    }

    /**
     * Format human escalation handoff instructions (like Kyle's HUMAN HANDOFF section)
     * Returns formatted instructions for when caller requests a human
     */
    formatHumanHandoff(humanEscalationEntry) {
        if (!humanEscalationEntry) {
            // No human escalation configured - return fallback instructions
            return `HUMAN HANDOFF (No Human Escalation Configured):
When the caller requests a human:
- Apologize politely: "I don't have a direct human line available right now."
- Offer callback: "I can have someone call you back. What's the best number to reach you?"
- Capture callback number and leave detailed notes
- End call professionally after confirming callback details`;
        }

        // Human escalation is configured - format like Kyle's prompt
        const phoneNumber = humanEscalationEntry.phone_number;
        const contactName = humanEscalationEntry.name;
        const circumstances = humanEscalationEntry.transfer_circumstances || 
            'when caller explicitly requests to speak with a human';

        const section = `HUMAN HANDOFF (context-aware routing):
When caller requests human (${circumstances}):
- Transfer to "${contactName}" at ${phoneNumber}
- Brief: "I'll connect you with our team."
- Preserve momentum: one brief sentence, then transfer immediately
- Transfer notes MUST include human_request=1
- If transfer fails, follow failover: confirm callback, leave notes`;

        return section;
    }

    /**
     * Get empty prompt sections structure
     */
    getEmptyPromptSections() {
        return {
            employeeDirectory: '',
            departmentTeams: '',
            aiAgentTransfers: '',
            humanHandoff: this.formatHumanHandoff(null), // Always include fallback
            hasHumanEscalation: false,
            totalEntries: 0
        };
    }

    /**
     * Generate complete formatted prompt section ready for injection
     * Combines all sections with proper spacing and formatting
     */
    async getFormattedPromptForInjection(receptionistConfigId, organizationId) {
        const sections = await this.generatePhoneBookPromptSections(receptionistConfigId, organizationId);
        
        // Build the complete section with proper spacing
        const parts = [];

        if (sections.employeeDirectory) {
            parts.push(sections.employeeDirectory);
        }

        if (sections.departmentTeams) {
            parts.push(sections.departmentTeams);
        }

        if (sections.aiAgentTransfers) {
            parts.push(sections.aiAgentTransfers);
        }

        // Always include human handoff section (even if it's the fallback)
        parts.push(sections.humanHandoff);

        // Join with separator lines
        const formattedSection = parts.join('\n\n---\n\n');

        return {
            formattedPrompt: formattedSection,
            sections,
            hasEntries: sections.totalEntries > 0,
            warningNoHumanEscalation: !sections.hasHumanEscalation
        };
    }

    /**
     * Validate phone book configuration for a receptionist
     * Returns warnings/errors about missing or misconfigured entries
     */
    async validatePhoneBookConfiguration(receptionistConfigId, organizationId) {
        const sections = await this.generatePhoneBookPromptSections(receptionistConfigId, organizationId);
        
        const warnings = [];
        const errors = [];

        // Critical: Human escalation should be configured
        if (!sections.hasHumanEscalation) {
            warnings.push({
                type: 'missing_human_escalation',
                severity: 'high',
                message: 'No human escalation contact configured. AI will fall back to offering callbacks when humans are requested.',
                recommendation: 'Add a human escalation phone book entry to improve caller experience.'
            });
        }

        // Warning: No employee directory
        if (sections.totalEntries === 0) {
            warnings.push({
                type: 'empty_phone_book',
                severity: 'medium',
                message: 'Phone book is empty. Receptionist will have limited transfer capabilities.',
                recommendation: 'Add employee and department entries to enable intelligent call routing.'
            });
        }

        return {
            valid: errors.length === 0,
            warnings,
            errors,
            sections
        };
    }
}

// Export singleton instance
export default new PhoneBookPromptFormatter();
