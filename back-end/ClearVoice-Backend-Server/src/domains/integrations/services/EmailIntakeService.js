/**
 * Email Intake Configuration Service
 * 
 * Manages customizable email intake configurations for AI Receptionists.
 * Allows end-users to define questions and email destinations with
 * prompt engineer approval workflow.
 */

import { createClient } from '@supabase/supabase-js';
import { logInfo, logError, logWarn } from '../../../../logger.js';

const supabaseServiceRole = createClient(
    process.env.SUPABASE_URL,
    process.env.SUPABASE_SERVICE_ROLE_KEY
);

class EmailIntakeService {
    
    /**
     * Verify config belongs to organization (for authorization)
     * @returns {Promise<{valid: boolean, config?: object}>}
     */
    async verifyConfigAccess(configId, organizationId) {
        try {
            const { data: config, error } = await supabaseServiceRole
                .from('email_intake_configs')
                .select('id, organization_id')
                .eq('id', configId)
                .maybeSingle();
            
            if (error || !config) {
                return { valid: false };
            }
            
            return { valid: config.organization_id === organizationId, config };
        } catch (error) {
            logError('EmailIntakeService', 'verifyConfigAccess failed:', error);
            return { valid: false };
        }
    }
    
    /**
     * Verify version belongs to organization via its config (for authorization)
     * @returns {Promise<{valid: boolean, version?: object}>}
     */
    async verifyVersionAccess(versionId, organizationId) {
        try {
            const { data: version, error } = await supabaseServiceRole
                .from('email_intake_config_versions')
                .select(`
                    id,
                    config:email_intake_configs!fk_email_intake_config(id, organization_id)
                `)
                .eq('id', versionId)
                .maybeSingle();
            
            if (error || !version || !version.config) {
                return { valid: false };
            }
            
            return { 
                valid: version.config.organization_id === organizationId, 
                version 
            };
        } catch (error) {
            logError('EmailIntakeService', 'verifyVersionAccess failed:', error);
            return { valid: false };
        }
    }
    
    /**
     * Get email intake config for a receptionist
     */
    async getConfigForReceptionist(receptionistConfigId, organizationId) {
        try {
            const { data: config, error } = await supabaseServiceRole
                .from('email_intake_configs')
                .select(`
                    *,
                    current_version:email_intake_config_versions!fk_current_version(
                        id, version_number, questions_json, prompt_snippet, 
                        tool_schema_json, status, reviewed_at
                    )
                `)
                .eq('receptionist_config_id', receptionistConfigId)
                .eq('organization_id', organizationId)
                .maybeSingle();

            if (error) {
                logError('EmailIntakeService', 'Error fetching config:', error);
                throw error;
            }

            return config;
        } catch (error) {
            logError('EmailIntakeService', 'getConfigForReceptionist failed:', error);
            throw error;
        }
    }

    /**
     * Create a new email intake config for a receptionist
     */
    async createConfig(receptionistConfigId, organizationId, recipientEmail, createdBy) {
        try {
            const { data: config, error } = await supabaseServiceRole
                .from('email_intake_configs')
                .insert({
                    receptionist_config_id: receptionistConfigId,
                    organization_id: organizationId,
                    recipient_email: recipientEmail,
                    is_enabled: false,
                    created_by: createdBy
                })
                .select()
                .single();

            if (error) {
                logError('EmailIntakeService', 'Error creating config:', error);
                throw error;
            }

            logInfo('EmailIntakeService', `Created email intake config: ${config.id}`);
            return config;
        } catch (error) {
            logError('EmailIntakeService', 'createConfig failed:', error);
            throw error;
        }
    }

    /**
     * Update config email settings
     */
    async updateConfigEmail(configId, recipientEmail, emailSubjectTemplate, ccEmails) {
        try {
            const updateData = {};
            if (recipientEmail !== undefined) updateData.recipient_email = recipientEmail;
            if (emailSubjectTemplate !== undefined) updateData.email_subject_template = emailSubjectTemplate;
            if (ccEmails !== undefined) updateData.cc_emails = ccEmails;

            const { data: config, error } = await supabaseServiceRole
                .from('email_intake_configs')
                .update(updateData)
                .eq('id', configId)
                .select()
                .single();

            if (error) throw error;
            return config;
        } catch (error) {
            logError('EmailIntakeService', 'updateConfigEmail failed:', error);
            throw error;
        }
    }

    /**
     * Get all versions for a config
     */
    async getVersionsForConfig(configId) {
        try {
            const { data: versions, error } = await supabaseServiceRole
                .from('email_intake_config_versions')
                .select('*')
                .eq('config_id', configId)
                .order('version_number', { ascending: false });

            if (error) throw error;
            return versions || [];
        } catch (error) {
            logError('EmailIntakeService', 'getVersionsForConfig failed:', error);
            throw error;
        }
    }

    /**
     * Get the latest draft version or create one
     */
    async getOrCreateDraftVersion(configId, userId) {
        try {
            // Look for existing draft
            const { data: existingDraft } = await supabaseServiceRole
                .from('email_intake_config_versions')
                .select('*')
                .eq('config_id', configId)
                .eq('status', 'draft')
                .order('version_number', { ascending: false })
                .limit(1)
                .maybeSingle();

            if (existingDraft) {
                return existingDraft;
            }

            // Get the highest version number
            const { data: latestVersion } = await supabaseServiceRole
                .from('email_intake_config_versions')
                .select('version_number, questions_json')
                .eq('config_id', configId)
                .order('version_number', { ascending: false })
                .limit(1)
                .maybeSingle();

            const newVersionNumber = (latestVersion?.version_number || 0) + 1;
            const startingQuestions = latestVersion?.questions_json || [];

            // Create new draft
            const { data: newDraft, error } = await supabaseServiceRole
                .from('email_intake_config_versions')
                .insert({
                    config_id: configId,
                    version_number: newVersionNumber,
                    questions_json: startingQuestions,
                    status: 'draft',
                    submitted_by: userId
                })
                .select()
                .single();

            if (error) throw error;
            return newDraft;
        } catch (error) {
            logError('EmailIntakeService', 'getOrCreateDraftVersion failed:', error);
            throw error;
        }
    }

    /**
     * Update draft version questions
     */
    async updateDraftQuestions(versionId, questionsJson) {
        try {
            // Validate questions format
            this.validateQuestionsFormat(questionsJson);

            // Generate tool schema from questions
            const toolSchema = this.generateToolSchema(questionsJson);

            const { data: version, error } = await supabaseServiceRole
                .from('email_intake_config_versions')
                .update({
                    questions_json: questionsJson,
                    tool_schema_json: toolSchema
                })
                .eq('id', versionId)
                .eq('status', 'draft') // Only allow updating drafts
                .select()
                .single();

            if (error) throw error;
            return version;
        } catch (error) {
            logError('EmailIntakeService', 'updateDraftQuestions failed:', error);
            throw error;
        }
    }

    /**
     * Submit version for prompt engineer review
     */
    async submitForReview(versionId, submissionNotes, userId) {
        try {
            const { data: version, error } = await supabaseServiceRole
                .from('email_intake_config_versions')
                .update({
                    status: 'pending_review',
                    submission_notes: submissionNotes,
                    submitted_by: userId,
                    submitted_at: new Date().toISOString()
                })
                .eq('id', versionId)
                .eq('status', 'draft') // Only submit drafts
                .select()
                .single();

            if (error) throw error;

            logInfo('EmailIntakeService', `Version ${versionId} submitted for review`);
            return version;
        } catch (error) {
            logError('EmailIntakeService', 'submitForReview failed:', error);
            throw error;
        }
    }

    /**
     * Get all pending review versions (for prompt engineers)
     */
    async getPendingReviews() {
        try {
            const { data: pending, error } = await supabaseServiceRole
                .from('email_intake_config_versions')
                .select(`
                    *,
                    config:email_intake_configs(
                        id, recipient_email, organization_id,
                        receptionist_config:receptionist_configs(
                            id, business_name
                        ),
                        organization:organizations(id, name)
                    )
                `)
                .eq('status', 'pending_review')
                .order('submitted_at', { ascending: true });

            if (error) throw error;
            return pending || [];
        } catch (error) {
            logError('EmailIntakeService', 'getPendingReviews failed:', error);
            throw error;
        }
    }

    /**
     * Approve a version (prompt engineer action)
     */
    async approveVersion(versionId, promptSnippet, reviewNotes, reviewerId) {
        try {
            // First update the version
            const { data: version, error: versionError } = await supabaseServiceRole
                .from('email_intake_config_versions')
                .update({
                    status: 'approved',
                    prompt_snippet: promptSnippet,
                    review_notes: reviewNotes,
                    reviewed_by: reviewerId,
                    reviewed_at: new Date().toISOString()
                })
                .eq('id', versionId)
                .eq('status', 'pending_review')
                .select('*, config_id')
                .single();

            if (versionError) throw versionError;

            // Update the config to point to this approved version
            const { error: configError } = await supabaseServiceRole
                .from('email_intake_configs')
                .update({
                    current_version_id: versionId,
                    is_enabled: true
                })
                .eq('id', version.config_id);

            if (configError) throw configError;

            logInfo('EmailIntakeService', `Version ${versionId} approved and activated`);
            return version;
        } catch (error) {
            logError('EmailIntakeService', 'approveVersion failed:', error);
            throw error;
        }
    }

    /**
     * Reject a version (prompt engineer action)
     */
    async rejectVersion(versionId, reviewNotes, reviewerId) {
        try {
            const { data: version, error } = await supabaseServiceRole
                .from('email_intake_config_versions')
                .update({
                    status: 'rejected',
                    review_notes: reviewNotes,
                    reviewed_by: reviewerId,
                    reviewed_at: new Date().toISOString()
                })
                .eq('id', versionId)
                .eq('status', 'pending_review')
                .select()
                .single();

            if (error) throw error;

            logInfo('EmailIntakeService', `Version ${versionId} rejected`);
            return version;
        } catch (error) {
            logError('EmailIntakeService', 'rejectVersion failed:', error);
            throw error;
        }
    }

    /**
     * Update prompt snippet (prompt engineer can edit approved version's snippet)
     */
    async updatePromptSnippet(versionId, promptSnippet, reviewerId) {
        try {
            const { data: version, error } = await supabaseServiceRole
                .from('email_intake_config_versions')
                .update({
                    prompt_snippet: promptSnippet,
                    reviewed_by: reviewerId,
                    reviewed_at: new Date().toISOString()
                })
                .eq('id', versionId)
                .select()
                .single();

            if (error) throw error;
            return version;
        } catch (error) {
            logError('EmailIntakeService', 'updatePromptSnippet failed:', error);
            throw error;
        }
    }

    /**
     * Get active config with approved version for a receptionist (used during calls)
     */
    async getActiveConfigForCall(receptionistConfigId) {
        try {
            const { data: config, error } = await supabaseServiceRole
                .from('email_intake_configs')
                .select(`
                    id, recipient_email, email_subject_template, cc_emails, is_enabled,
                    current_version:email_intake_config_versions!fk_current_version(
                        id, version_number, questions_json, prompt_snippet, tool_schema_json
                    )
                `)
                .eq('receptionist_config_id', receptionistConfigId)
                .eq('is_enabled', true)
                .maybeSingle();

            if (error) throw error;

            // Only return if there's an approved version with a prompt snippet
            if (config && config.current_version && config.current_version.prompt_snippet) {
                return config;
            }

            return null;
        } catch (error) {
            logError('EmailIntakeService', 'getActiveConfigForCall failed:', error);
            return null;
        }
    }

    /**
     * Log a submission attempt
     */
    async logSubmission(configId, versionId, callId, ultravoxCallId, organizationId, answersJson, callerPhone, callerName, recipientEmail) {
        try {
            const { data: submission, error } = await supabaseServiceRole
                .from('email_intake_submissions')
                .insert({
                    config_id: configId,
                    config_version_id: versionId,
                    call_id: callId,
                    ultravox_call_id: ultravoxCallId,
                    organization_id: organizationId,
                    answers_json: answersJson,
                    caller_phone: callerPhone,
                    caller_name: callerName,
                    recipient_email: recipientEmail,
                    email_status: 'pending'
                })
                .select()
                .single();

            if (error) throw error;
            return submission;
        } catch (error) {
            logError('EmailIntakeService', 'logSubmission failed:', error);
            throw error;
        }
    }

    /**
     * Update submission status after email sent
     */
    async updateSubmissionStatus(submissionId, status, errorMessage = null) {
        try {
            const updateData = { email_status: status };
            if (status === 'sent') {
                updateData.email_sent_at = new Date().toISOString();
            }
            if (errorMessage) {
                updateData.error_message = errorMessage;
            }

            const { error } = await supabaseServiceRole
                .from('email_intake_submissions')
                .update(updateData)
                .eq('id', submissionId);

            if (error) throw error;
        } catch (error) {
            logError('EmailIntakeService', 'updateSubmissionStatus failed:', error);
        }
    }

    /**
     * Validate questions format
     */
    validateQuestionsFormat(questions) {
        if (!Array.isArray(questions)) {
            throw new Error('Questions must be an array');
        }

        const validAnswerTypes = ['text', 'email', 'phone', 'choice', 'date', 'boolean', 'number'];
        const fieldKeys = new Set();

        for (let i = 0; i < questions.length; i++) {
            const q = questions[i];
            
            if (!q.field_key || typeof q.field_key !== 'string') {
                throw new Error(`Question ${i + 1}: field_key is required and must be a string`);
            }

            if (fieldKeys.has(q.field_key)) {
                throw new Error(`Duplicate field_key: ${q.field_key}`);
            }
            fieldKeys.add(q.field_key);

            if (!q.question_text || typeof q.question_text !== 'string') {
                throw new Error(`Question ${i + 1}: question_text is required`);
            }

            if (!q.answer_type || !validAnswerTypes.includes(q.answer_type)) {
                throw new Error(`Question ${i + 1}: answer_type must be one of: ${validAnswerTypes.join(', ')}`);
            }
        }

        return true;
    }

    /**
     * Generate Ultravox tool schema from questions
     */
    generateToolSchema(questions) {
        const properties = {};
        
        for (const q of questions) {
            let schemaType = 'string';
            let description = q.question_text;

            switch (q.answer_type) {
                case 'boolean':
                    schemaType = 'boolean';
                    break;
                case 'number':
                    schemaType = 'number';
                    break;
                case 'choice':
                    schemaType = 'string';
                    if (q.validation_rules?.options) {
                        description += ` Options: ${q.validation_rules.options.join(', ')}`;
                    }
                    break;
                default:
                    schemaType = 'string';
            }

            properties[q.field_key] = {
                type: schemaType,
                description: description
            };
        }

        return {
            type: 'object',
            properties,
            required: questions.filter(q => q.required).map(q => q.field_key)
        };
    }

    /**
     * Generate default prompt snippet for a new intake config
     * This is a starting template that prompt engineers can customize
     */
    generateDefaultPromptSnippet(questions, businessName = 'our company') {
        const questionList = questions
            .map((q, i) => `${i + 1}. ${q.question_text}`)
            .join('\n');

        return `
--- EMAIL INTAKE COLLECTION ---

During this call, you need to collect the following information from the caller to send via email:

${questionList}

IMPORTANT GUIDELINES:
- Ask these questions naturally as part of the conversation
- Confirm each answer before moving on
- If the caller doesn't know an answer, note "Not provided" for that field
- Once all information is collected, use the submitIntakeViaEmail tool to send the data
- Confirm to the caller that their information has been sent to ${businessName}

After submitting, continue with normal call handling.

--- END EMAIL INTAKE ---
`;
    }
}

export default new EmailIntakeService();
