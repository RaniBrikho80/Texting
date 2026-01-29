import { createClient } from '@supabase/supabase-js';
import { logInfo, logError, logDebug } from '../../../shared/logger.js';
import orgAdminEmailService from '../../notifications/services/OrgAdminEmailService.js';
import promptEngineerShiftService from '../../admin/services/PromptEngineerShiftService.js';

/**
 * Receptionist Workflow Service
 * Handles workflow state transitions, prompt engineer assignment, and approval flow
 */
class ReceptionistWorkflowService {
    constructor(supabase = null) {
        if (!supabase) {
            const supabaseUrl = process.env.SUPABASE_URL;
            const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
            
            if (!supabaseUrl || !serviceRoleKey) {
                throw new Error('SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set in environment variables');
            }
            
            this.supabase = createClient(
                supabaseUrl,
                serviceRoleKey,
                {
                    auth: {
                        autoRefreshToken: false,
                        persistSession: false
                    }
                }
            );
        } else {
            this.supabase = supabase;
        }
    }

    /**
     * Submit receptionist for prompt engineer review
     */
    async submitForReview(agentId, organizationId, userId = null) {
        try {
            logInfo('ReceptionistWorkflowService', `Submitting receptionist ${agentId} for review`);

            // Find an available prompt engineer from on-shift staff (system-level, not organization-based)
            let assignedEngineer = null;
            try {
                assignedEngineer = await promptEngineerShiftService.getNextAvailableEngineer();
                if (assignedEngineer) {
                    logInfo('ReceptionistWorkflowService', `Assigning to on-shift engineer: ${assignedEngineer.email}`);
                }
            } catch (shiftError) {
                logError('ReceptionistWorkflowService', `Error getting on-shift engineer: ${shiftError.message}`);
            }

            const assignedEngineerId = assignedEngineer?.id || null;

            // Update agent status
            const { data, error } = await this.supabase
                .from('ai_agents').update({
                    configuration_status: 'pending_review',
                    assigned_prompt_engineer_id: assignedEngineerId,
                    updated_at: new Date().toISOString()
                })
                .eq('agent_id', agentId)
                .eq('organization_id', organizationId)
                .select()
                .single();

            if (error) {
                throw new Error(`Failed to submit for review: ${error.message}`);
            }

            // Create audit log
            await this.createAuditLog({
                agent_id: agentId,
                action: 'submit_for_review',
                previous_status: 'draft',
                new_status: 'pending_review',
                performed_by: userId,
                notes: assignedEngineerId ? `Assigned to prompt engineer ${assignedEngineerId}` : 'No prompt engineer available'
            });

            // Send email notification to prompt engineer(s)
            try {
                // Get user details for the createdBy field
                let createdByName = 'Unknown User';
                if (userId) {
                    const { data: userDetails } = await this.supabase
                        .from('users')
                        .select('email, full_name')
                        .eq('id', userId)
                        .single();
                    
                    if (userDetails) {
                        createdByName = userDetails.full_name || userDetails.email || 'Unknown User';
                    }
                }

                const emailResult = await orgAdminEmailService.sendReceptionistReviewNotification(
                    organizationId,
                    {
                        receptionistName: data.agent_name || data.name || 'New Receptionist',
                        receptionistId: agentId,
                        createdBy: createdByName,
                        timestamp: new Date().toISOString()
                    },
                    assignedEngineerId
                );
                
                if (emailResult.success) {
                    logInfo('ReceptionistWorkflowService', `Email notification sent to ${emailResult.recipients} prompt engineer(s)`);
                } else {
                    logInfo('ReceptionistWorkflowService', `Email notification not sent: ${emailResult.reason || emailResult.error}`);
                }
            } catch (emailError) {
                // Don't fail the submission if email fails - just log it
                logError('ReceptionistWorkflowService', `Failed to send email notification: ${emailError.message}`);
            }

            return data;
        } catch (error) {
            logError('ReceptionistWorkflowService', `Error submitting for review: ${error.message}`);
            throw error;
        }
    }

    /**
     * Approve receptionist prompt
     * Note: Auto-save to library is disabled by default for PE approval
     * Use explicit save_to_library=true or call saveToLibrary separately
     */
    async approvePrompt(agentId, organizationId, userId, notes = null, autoSaveToLibrary = false) {
        try {
            logInfo('ReceptionistWorkflowService', `Approving receptionist ${agentId}`);

            const { data, error } = await this.supabase
                .from('ai_agents').update({
                    configuration_status: 'published',
                    agent_configured: true,
                    approval_notes: notes,
                    updated_at: new Date().toISOString()
                })
                .eq('agent_id', agentId)
                .eq('organization_id', organizationId)
                .select()
                .single();

            if (error) {
                throw new Error(`Failed to approve prompt: ${error.message}`);
            }

            // Create audit log
            await this.createAuditLog({
                agent_id: agentId,
                action: 'approve_prompt',
                previous_status: 'pending_review',
                new_status: 'published',
                performed_by: userId,
                notes: notes || 'Prompt approved'
            });

            // Save to library if explicitly requested
            if (autoSaveToLibrary) {
                try {
                    await this.saveToLibrary(agentId, organizationId, userId, {
                        name: data.agent_name || data.name,
                        description: `Saved on approval - ${new Date().toLocaleDateString()}`
                    });
                    logInfo('ReceptionistWorkflowService', `Saved receptionist ${agentId} to library`);
                } catch (libError) {
                    // Don't fail approval if library save fails
                    logError('ReceptionistWorkflowService', `Failed to save to library: ${libError.message}`);
                }
            }

            return data;
        } catch (error) {
            logError('ReceptionistWorkflowService', `Error approving prompt: ${error.message}`);
            throw error;
        }
    }

    /**
     * Request changes to receptionist prompt
     */
    async requestChanges(agentId, organizationId, userId, notes) {
        try {
            logInfo('ReceptionistWorkflowService', `Requesting changes for receptionist ${agentId}`);

            if (!notes) {
                throw new Error('Notes are required when requesting changes');
            }

            const { data, error } = await this.supabase
                .from('ai_agents').update({
                    configuration_status: 'draft',
                    approval_notes: notes,
                    updated_at: new Date().toISOString()
                })
                .eq('agent_id', agentId)
                .eq('organization_id', organizationId)
                .select()
                .single();

            if (error) {
                throw new Error(`Failed to request changes: ${error.message}`);
            }

            // Create audit log
            await this.createAuditLog({
                agent_id: agentId,
                action: 'request_changes',
                previous_status: 'pending_review',
                new_status: 'draft',
                performed_by: userId,
                notes: notes
            });

            return data;
        } catch (error) {
            logError('ReceptionistWorkflowService', `Error requesting changes: ${error.message}`);
            throw error;
        }
    }

    /**
     * Save approved receptionist to library
     * Includes idempotency check to prevent duplicates on re-save
     */
    async saveToLibrary(agentId, organizationId, userId, libraryData) {
        try {
            logInfo('ReceptionistWorkflowService', `Saving receptionist ${agentId} to library`);

            // Idempotency check: see if this agent is already in the library
            const { data: existingEntry } = await this.supabase
                .from('receptionist_agent_library')
                .select('id, name')
                .eq('source_agent_id', agentId)
                .maybeSingle();
            
            if (existingEntry) {
                logInfo('ReceptionistWorkflowService', `Receptionist ${agentId} already in library (id: ${existingEntry.id}), skipping duplicate`);
                return existingEntry; // Return existing entry instead of creating duplicate
            }

            // Get receptionist configuration
            const { data: agent, error: agentError } = await this.supabase
                .from('ai_agents')
                .select('*, receptionist_configs(*)')
                .eq('agent_id', agentId)
                .eq('organization_id', organizationId)
                .single();

            if (agentError || !agent) {
                throw new Error('Receptionist not found');
            }

            const config = agent.receptionist_configs?.[0];
            if (!config) {
                throw new Error('Receptionist configuration not found');
            }

            // Get prompt template
            const { data: prompt, error: promptError } = await this.supabase
                .from('organization_prompts')
                .select('prompt_content')
                .eq('id', config.prompt_template_id)
                .single();

            if (promptError) {
                throw new Error('Failed to fetch prompt template');
            }

            // Create library entry with source_agent_id for idempotency tracking
            const libraryEntry = {
                organization_id: organizationId,
                source_agent_id: agentId, // For duplicate prevention
                name: libraryData.name || agent.agent_name,
                description: libraryData.description || `Approved receptionist configuration for ${agent.agent_name}`,
                prompt: prompt.prompt_content,
                voice_id: config.voice_id,
                greeting_variations: config.greeting_variations || [],
                transfer_settings: {
                    transfer_mode: config.transfer_mode,
                    transfer_phone_number: config.transfer_phone_number,
                    sms_number: config.sms_number
                },
                business_hours: config.business_hours || {},
                created_by: userId,
                is_approved: true
            };

            const { data, error } = await this.supabase
                .from('receptionist_agent_library')
                .insert(libraryEntry)
                .select()
                .single();

            if (error) {
                throw new Error(`Failed to save to library: ${error.message}`);
            }

            // Update receptionist with library reference
            await this.supabase
                .from('ai_agents').update({
                    library_agent_id: data.id,
                    updated_at: new Date().toISOString()
                })
                .eq('agent_id', agentId);

            // Create audit log
            await this.createAuditLog({
                agent_id: agentId,
                action: 'save_to_library',
                performed_by: userId,
                notes: `Saved to library as: ${data.name}`,
                metadata: { library_id: data.id }
            });

            return data;
        } catch (error) {
            logError('ReceptionistWorkflowService', `Error saving to library: ${error.message}`);
            throw error;
        }
    }

    /**
     * Get workflow status for receptionist
     */
    async getWorkflowStatus(agentId, organizationId) {
        try {
            const { data, error } = await this.supabase
                .from('ai_agents')
                .select(`
                    agent_id,
                    agent_name,
                    configuration_status,
                    agent_configured,
                    assigned_prompt_engineer_id,
                    approval_notes,
                    library_agent_id,
                    updated_at
                `)
                .eq('agent_id', agentId)
                .eq('organization_id', organizationId)
                .single();

            if (error) {
                throw new Error(`Failed to get workflow status: ${error.message}`);
            }

            return data;
        } catch (error) {
            logError('ReceptionistWorkflowService', `Error getting workflow status: ${error.message}`);
            throw error;
        }
    }

    /**
     * Get all receptionists pending review for prompt engineers
     */
    async getPendingReviews(organizationId, promptEngineerId = null) {
        try {
            let query = this.supabase
                .from('ai_agents')
                .select(`
                    agent_id,
                    agent_name,
                    phone_number,
                    organization_id,
                    configuration_status,
                    assigned_prompt_engineer_id,
                    created_at,
                    updated_at,
                    receptionist_configs(*),
                    organizations(name)
                `)
                .eq('agent_type', 'receptionist')
                .eq('configuration_status', 'pending_review');

            // Filter by organization only if specified (prompt engineers can see all organizations)
            if (organizationId) {
                query = query.eq('organization_id', organizationId);
            }

            // Filter by assigned prompt engineer if specified
            if (promptEngineerId) {
                query = query.eq('assigned_prompt_engineer_id', promptEngineerId);
            }

            const { data, error } = await query.order('created_at', { ascending: false });

            if (error) {
                throw new Error(`Failed to get pending reviews: ${error.message}`);
            }

            // Transform data to include organization name
            const transformed = (data || []).map(agent => ({
                ...agent,
                organization_name: agent.organizations?.name,
                organizations: undefined // Remove nested object
            }));

            return transformed;
        } catch (error) {
            logError('ReceptionistWorkflowService', `Error getting pending reviews: ${error.message}`);
            throw error;
        }
    }

    /**
     * Create audit log entry
     */
    async createAuditLog(logData) {
        try {
            const { error } = await this.supabase
                .from('receptionist_workflow_audit')
                .insert({
                    agent_id: logData.agent_id,
                    action: logData.action,
                    previous_status: logData.previous_status || null,
                    new_status: logData.new_status || null,
                    performed_by: logData.performed_by,
                    notes: logData.notes || null,
                    metadata: logData.metadata || {}
                });

            if (error) {
                logError('ReceptionistWorkflowService', `Failed to create audit log: ${error.message}`);
            }
        } catch (error) {
            logError('ReceptionistWorkflowService', `Error creating audit log: ${error.message}`);
        }
    }

    /**
     * Get audit trail for receptionist
     */
    async getAuditTrail(agentId) {
        try {
            const { data, error } = await this.supabase
                .from('receptionist_workflow_audit')
                .select('*')
                .eq('agent_id', agentId)
                .order('created_at', { ascending: false });

            if (error) {
                throw new Error(`Failed to get audit trail: ${error.message}`);
            }

            return data || [];
        } catch (error) {
            logError('ReceptionistWorkflowService', `Error getting audit trail: ${error.message}`);
            throw error;
        }
    }
}

export { ReceptionistWorkflowService };
