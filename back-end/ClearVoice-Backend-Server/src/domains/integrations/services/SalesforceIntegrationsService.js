import { createClient } from '@supabase/supabase-js';
import { logInfo, logError, logWarn, logDebug } from '../../../../logger.js';

const supabaseServiceRole = createClient(
    process.env.SUPABASE_URL,
    process.env.SUPABASE_SERVICE_ROLE_KEY
);

/**
 * SalesforceIntegrationsService
 * Manages per-AI-agent Salesforce integration configurations
 */
class SalesforceIntegrationsService {
    /**
     * Create or update Salesforce integration for an AI agent
     */
    async createOrUpdateIntegration(organizationId, agentId, config) {
        try {
            logInfo('SalesforceIntegrationsService', 'Creating/updating integration', { 
                organizationId, 
                agentId 
            });

            const {
                salesforce_object_type = 'Lead',
                field_mappings = {},
                additional_fields = {},
                is_active = true,
                enable_real_time_submission = true,
                enable_post_call_validation = true
            } = config;

            // Check if integration already exists
            const { data: existing } = await supabaseServiceRole
                .from('salesforce_integrations')
                .select('*')
                .eq('ai_agent_id', agentId)
                .single();

            let result;
            if (existing) {
                // Update existing integration
                const { data, error } = await supabaseServiceRole
                    .from('salesforce_integrations')
                    .update({
                        salesforce_object_type,
                        field_mappings,
                        additional_fields,
                        is_active,
                        enable_real_time_submission,
                        enable_post_call_validation,
                        updated_at: new Date().toISOString()
                    })
                    .eq('id', existing.id)
                    .select()
                    .single();

                if (error) throw error;
                result = data;
                
                logInfo('SalesforceIntegrationsService', 'Integration updated', { integrationId: result.id });
            } else {
                // Create new integration
                const { data, error } = await supabaseServiceRole
                    .from('salesforce_integrations')
                    .insert({
                        organization_id: organizationId,
                        ai_agent_id: agentId,
                        salesforce_object_type,
                        field_mappings,
                        additional_fields,
                        is_active,
                        enable_real_time_submission,
                        enable_post_call_validation
                    })
                    .select()
                    .single();

                if (error) throw error;
                result = data;
                
                logInfo('SalesforceIntegrationsService', 'Integration created', { integrationId: result.id });
            }

            return {
                success: true,
                integration: result
            };
        } catch (error) {
            logError('SalesforceIntegrationsService', 'Failed to create/update integration', { 
                organizationId, 
                agentId, 
                error 
            });
            return {
                success: false,
                error: error.message
            };
        }
    }

    /**
     * Get Salesforce integration for an AI agent
     */
    async getIntegration(agentId) {
        try {
            const { data, error } = await supabaseServiceRole
                .from('salesforce_integrations')
                .select('*')
                .eq('ai_agent_id', agentId)
                .single();

            if (error && error.code !== 'PGRST116') { // PGRST116 = no rows returned
                throw error;
            }

            return {
                success: true,
                integration: data || null
            };
        } catch (error) {
            logError('SalesforceIntegrationsService', 'Failed to get integration', { agentId, error });
            return {
                success: false,
                error: error.message
            };
        }
    }

    /**
     * Get all Salesforce integrations for an organization
     */
    async getOrganizationIntegrations(organizationId) {
        try {
            const { data, error } = await supabaseServiceRole
                .from('salesforce_integrations')
                .select(`
                    *,
                    ai_agents:ai_agent_id (
                        agent_id,
                        receptionist_name,
                        agent_type
                    )
                `)
                .eq('organization_id', organizationId)
                .order('created_at', { ascending: false });

            if (error) throw error;

            return {
                success: true,
                integrations: data || []
            };
        } catch (error) {
            logError('SalesforceIntegrationsService', 'Failed to get organization integrations', { 
                organizationId, 
                error 
            });
            return {
                success: false,
                error: error.message
            };
        }
    }

    /**
     * Toggle integration active status
     */
    async toggleIntegrationStatus(integrationId, isActive) {
        try {
            const { data, error } = await supabaseServiceRole
                .from('salesforce_integrations')
                .update({
                    is_active: isActive,
                    updated_at: new Date().toISOString()
                })
                .eq('id', integrationId)
                .select()
                .single();

            if (error) throw error;

            logInfo('SalesforceIntegrationsService', 'Integration status toggled', { 
                integrationId, 
                isActive 
            });

            return {
                success: true,
                integration: data
            };
        } catch (error) {
            logError('SalesforceIntegrationsService', 'Failed to toggle integration status', { 
                integrationId, 
                error 
            });
            return {
                success: false,
                error: error.message
            };
        }
    }

    /**
     * Delete Salesforce integration
     */
    async deleteIntegration(integrationId) {
        try {
            const { error } = await supabaseServiceRole
                .from('salesforce_integrations')
                .delete()
                .eq('id', integrationId);

            if (error) throw error;

            logInfo('SalesforceIntegrationsService', 'Integration deleted', { integrationId });

            return { success: true };
        } catch (error) {
            logError('SalesforceIntegrationsService', 'Failed to delete integration', { 
                integrationId, 
                error 
            });
            return {
                success: false,
                error: error.message
            };
        }
    }

    /**
     * Update field mappings for an integration
     */
    async updateFieldMappings(integrationId, fieldMappings) {
        try {
            const { data, error } = await supabaseServiceRole
                .from('salesforce_integrations')
                .update({
                    field_mappings: fieldMappings,
                    updated_at: new Date().toISOString()
                })
                .eq('id', integrationId)
                .select()
                .single();

            if (error) throw error;

            logInfo('SalesforceIntegrationsService', 'Field mappings updated', { integrationId });

            return {
                success: true,
                integration: data
            };
        } catch (error) {
            logError('SalesforceIntegrationsService', 'Failed to update field mappings', { 
                integrationId, 
                error 
            });
            return {
                success: false,
                error: error.message
            };
        }
    }

    /**
     * Check if an AI agent has Salesforce integration enabled
     */
    async isIntegrationEnabled(agentId) {
        try {
            const { data, error } = await supabaseServiceRole
                .from('salesforce_integrations')
                .select('is_active, enable_real_time_submission')
                .eq('ai_agent_id', agentId)
                .single();

            if (error && error.code !== 'PGRST116') {
                throw error;
            }

            return {
                success: true,
                isEnabled: data?.is_active && data?.enable_real_time_submission
            };
        } catch (error) {
            logError('SalesforceIntegrationsService', 'Failed to check if integration enabled', { 
                agentId, 
                error 
            });
            return {
                success: false,
                error: error.message
            };
        }
    }

    /**
     * Get integration statistics for an organization
     */
    async getIntegrationStats(organizationId) {
        try {
            // Get total integrations
            const { count: totalCount, error: totalError } = await supabaseServiceRole
                .from('salesforce_integrations')
                .select('*', { count: 'exact', head: true })
                .eq('organization_id', organizationId);

            if (totalError) throw totalError;

            // Get active integrations
            const { count: activeCount, error: activeError } = await supabaseServiceRole
                .from('salesforce_integrations')
                .select('*', { count: 'exact', head: true })
                .eq('organization_id', organizationId)
                .eq('is_active', true);

            if (activeError) throw activeError;

            // Get submission stats (last 30 days)
            const thirtyDaysAgo = new Date();
            thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

            const { data: submissionStats, error: statsError } = await supabaseServiceRole
                .from('salesforce_submissions')
                .select('submission_status')
                .eq('organization_id', organizationId)
                .gte('created_at', thirtyDaysAgo.toISOString());

            if (statsError) throw statsError;

            const successfulSubmissions = submissionStats?.filter(s => s.submission_status === 'success').length || 0;
            const failedSubmissions = submissionStats?.filter(s => s.submission_status === 'failed').length || 0;
            const totalSubmissions = submissionStats?.length || 0;

            return {
                success: true,
                stats: {
                    totalIntegrations: totalCount || 0,
                    activeIntegrations: activeCount || 0,
                    inactiveIntegrations: (totalCount || 0) - (activeCount || 0),
                    submissions: {
                        total: totalSubmissions,
                        successful: successfulSubmissions,
                        failed: failedSubmissions,
                        successRate: totalSubmissions > 0 
                            ? Math.round((successfulSubmissions / totalSubmissions) * 100) 
                            : 0
                    }
                }
            };
        } catch (error) {
            logError('SalesforceIntegrationsService', 'Failed to get integration stats', { 
                organizationId, 
                error 
            });
            return {
                success: false,
                error: error.message
            };
        }
    }
}

export default new SalesforceIntegrationsService();
