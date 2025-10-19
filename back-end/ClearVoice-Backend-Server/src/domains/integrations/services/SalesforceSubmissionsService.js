import { createClient } from '@supabase/supabase-js';
import { logInfo, logError, logWarn, logDebug } from '../../../../logger.js';

const supabaseServiceRole = createClient(
    process.env.SUPABASE_URL,
    process.env.SUPABASE_SERVICE_ROLE_KEY
);

/**
 * SalesforceSubmissionsService
 * Manages Salesforce submission tracking, audit logs, and retry queue
 */
class SalesforceSubmissionsService {
    /**
     * Create a submission record
     */
    async createSubmission(submissionData) {
        try {
            const {
                salesforce_integration_id,
                organization_id,
                call_id = null,
                ultravox_call_id = null,
                ai_agent_id = null,
                salesforce_object_type,
                submission_data,
                submission_status = 'pending',
                submission_type = 'real_time'
            } = submissionData;

            const { data, error } = await supabaseServiceRole
                .from('salesforce_submissions')
                .insert({
                    salesforce_integration_id,
                    organization_id,
                    call_id,
                    ultravox_call_id,
                    ai_agent_id,
                    salesforce_object_type,
                    submission_data,
                    submission_status,
                    submission_type
                })
                .select()
                .single();

            if (error) throw error;

            logInfo('SalesforceSubmissionsService', 'Submission created', { 
                submissionId: data.id,
                status: submission_status
            });

            return {
                success: true,
                submission: data
            };
        } catch (error) {
            logError('SalesforceSubmissionsService', 'Failed to create submission', { error });
            return {
                success: false,
                error: error.message
            };
        }
    }

    /**
     * Update submission status
     */
    async updateSubmissionStatus(submissionId, status, additionalData = {}) {
        try {
            const updateData = {
                submission_status: status,
                updated_at: new Date().toISOString(),
                ...additionalData
            };

            const { data, error } = await supabaseServiceRole
                .from('salesforce_submissions')
                .update(updateData)
                .eq('id', submissionId)
                .select()
                .single();

            if (error) throw error;

            logInfo('SalesforceSubmissionsService', 'Submission status updated', { 
                submissionId,
                status 
            });

            return {
                success: true,
                submission: data
            };
        } catch (error) {
            logError('SalesforceSubmissionsService', 'Failed to update submission status', { 
                submissionId, 
                error 
            });
            return {
                success: false,
                error: error.message
            };
        }
    }

    /**
     * Get submission by ID
     */
    async getSubmission(submissionId) {
        try {
            const { data, error } = await supabaseServiceRole
                .from('salesforce_submissions')
                .select('*')
                .eq('id', submissionId)
                .single();

            if (error) throw error;

            return {
                success: true,
                submission: data
            };
        } catch (error) {
            logError('SalesforceSubmissionsService', 'Failed to get submission', { 
                submissionId, 
                error 
            });
            return {
                success: false,
                error: error.message
            };
        }
    }

    /**
     * Get submissions for a call
     */
    async getCallSubmissions(callId) {
        try {
            const { data, error } = await supabaseServiceRole
                .from('salesforce_submissions')
                .select('*')
                .eq('call_id', callId)
                .order('created_at', { ascending: false });

            if (error) throw error;

            return {
                success: true,
                submissions: data || []
            };
        } catch (error) {
            logError('SalesforceSubmissionsService', 'Failed to get call submissions', { 
                callId, 
                error 
            });
            return {
                success: false,
                error: error.message
            };
        }
    }

    /**
     * Get submissions for an organization with filters and pagination
     */
    async getOrganizationSubmissions(organizationId, filters = {}) {
        try {
            const {
                status = null,
                agentId = null,
                startDate = null,
                endDate = null,
                limit = 50,
                offset = 0
            } = filters;

            let query = supabaseServiceRole
                .from('salesforce_submissions')
                .select(`
                    *,
                    ai_agents:ai_agent_id (
                        agent_id,
                        receptionist_name,
                        agent_type
                    )
                `, { count: 'exact' })
                .eq('organization_id', organizationId);

            if (status) {
                query = query.eq('submission_status', status);
            }

            if (agentId) {
                query = query.eq('ai_agent_id', agentId);
            }

            if (startDate) {
                query = query.gte('created_at', startDate);
            }

            if (endDate) {
                query = query.lte('created_at', endDate);
            }

            const { data, error, count } = await query
                .order('created_at', { ascending: false })
                .range(offset, offset + limit - 1);

            if (error) throw error;

            return {
                success: true,
                submissions: data || [],
                total: count || 0,
                limit,
                offset
            };
        } catch (error) {
            logError('SalesforceSubmissionsService', 'Failed to get organization submissions', { 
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
     * Add submission to retry queue
     */
    async addToRetryQueue(submissionId, errorMessage = null) {
        try {
            // Calculate next retry time (1 minute from now)
            const nextRetryAt = new Date();
            nextRetryAt.setMinutes(nextRetryAt.getMinutes() + 1);

            const { data, error } = await supabaseServiceRole
                .from('salesforce_retry_queue')
                .insert({
                    salesforce_submission_id: submissionId,
                    retry_attempt: 0,
                    next_retry_at: nextRetryAt.toISOString(),
                    backoff_seconds: 60,
                    queue_status: 'pending',
                    last_error_message: errorMessage
                })
                .select()
                .single();

            if (error) throw error;

            // Update submission status to 'retrying'
            await this.updateSubmissionStatus(submissionId, 'retrying', {
                error_message: errorMessage
            });

            logInfo('SalesforceSubmissionsService', 'Submission added to retry queue', { 
                submissionId,
                queueId: data.id 
            });

            return {
                success: true,
                queueItem: data
            };
        } catch (error) {
            logError('SalesforceSubmissionsService', 'Failed to add to retry queue', { 
                submissionId, 
                error 
            });
            return {
                success: false,
                error: error.message
            };
        }
    }

    /**
     * Get pending retry queue items
     */
    async getPendingRetries(limit = 10) {
        try {
            const now = new Date().toISOString();

            const { data, error } = await supabaseServiceRole
                .from('salesforce_retry_queue')
                .select(`
                    *,
                    salesforce_submissions:salesforce_submission_id (
                        id,
                        organization_id,
                        salesforce_integration_id,
                        submission_data,
                        salesforce_object_type,
                        retry_count
                    )
                `)
                .eq('queue_status', 'pending')
                .lte('next_retry_at', now)
                .order('next_retry_at', { ascending: true })
                .limit(limit);

            if (error) throw error;

            return {
                success: true,
                retries: data || []
            };
        } catch (error) {
            logError('SalesforceSubmissionsService', 'Failed to get pending retries', { error });
            return {
                success: false,
                error: error.message
            };
        }
    }

    /**
     * Update retry queue item
     */
    async updateRetryQueue(queueId, updateData) {
        try {
            const { data, error } = await supabaseServiceRole
                .from('salesforce_retry_queue')
                .update({
                    ...updateData,
                    updated_at: new Date().toISOString()
                })
                .eq('id', queueId)
                .select()
                .single();

            if (error) throw error;

            return {
                success: true,
                queueItem: data
            };
        } catch (error) {
            logError('SalesforceSubmissionsService', 'Failed to update retry queue', { 
                queueId, 
                error 
            });
            return {
                success: false,
                error: error.message
            };
        }
    }

    /**
     * Process retry with exponential backoff
     */
    async processRetry(queueId, retryAttempt) {
        try {
            // Calculate next retry time with exponential backoff
            const backoffSeconds = Math.min(60 * Math.pow(2, retryAttempt), 3600); // Max 1 hour
            const nextRetryAt = new Date();
            nextRetryAt.setSeconds(nextRetryAt.getSeconds() + backoffSeconds);

            const updateData = {
                retry_attempt: retryAttempt + 1,
                last_retry_at: new Date().toISOString(),
                next_retry_at: nextRetryAt.toISOString(),
                backoff_seconds: backoffSeconds,
                queue_status: 'pending'
            };

            // If max retries reached (5 attempts), move to dead letter
            if (retryAttempt >= 4) {
                updateData.queue_status = 'dead_letter';
                updateData.moved_to_dead_letter_at = new Date().toISOString();
            }

            return await this.updateRetryQueue(queueId, updateData);
        } catch (error) {
            logError('SalesforceSubmissionsService', 'Failed to process retry', { 
                queueId, 
                error 
            });
            return {
                success: false,
                error: error.message
            };
        }
    }

    /**
     * Mark retry as completed (successful)
     */
    async completeRetry(queueId) {
        try {
            return await this.updateRetryQueue(queueId, {
                queue_status: 'completed'
            });
        } catch (error) {
            logError('SalesforceSubmissionsService', 'Failed to complete retry', { 
                queueId, 
                error 
            });
            return {
                success: false,
                error: error.message
            };
        }
    }

    /**
     * Get submission statistics
     */
    async getSubmissionStats(organizationId, daysBack = 30) {
        try {
            const startDate = new Date();
            startDate.setDate(startDate.getDate() - daysBack);

            const { data, error } = await supabaseServiceRole
                .from('salesforce_submissions')
                .select('submission_status, submission_type, created_at')
                .eq('organization_id', organizationId)
                .gte('created_at', startDate.toISOString());

            if (error) throw error;

            const submissions = data || [];
            const stats = {
                total: submissions.length,
                byStatus: {
                    success: submissions.filter(s => s.submission_status === 'success').length,
                    failed: submissions.filter(s => s.submission_status === 'failed').length,
                    pending: submissions.filter(s => s.submission_status === 'pending').length,
                    retrying: submissions.filter(s => s.submission_status === 'retrying').length
                },
                byType: {
                    real_time: submissions.filter(s => s.submission_type === 'real_time').length,
                    post_call_qa: submissions.filter(s => s.submission_type === 'post_call_qa').length,
                    manual_retry: submissions.filter(s => s.submission_type === 'manual_retry').length
                },
                successRate: submissions.length > 0
                    ? Math.round((submissions.filter(s => s.submission_status === 'success').length / submissions.length) * 100)
                    : 0
            };

            return {
                success: true,
                stats
            };
        } catch (error) {
            logError('SalesforceSubmissionsService', 'Failed to get submission stats', { 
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

export default new SalesforceSubmissionsService();
