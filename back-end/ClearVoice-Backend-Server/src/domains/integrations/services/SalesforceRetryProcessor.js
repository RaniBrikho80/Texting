import { createClient } from '@supabase/supabase-js';
import { logInfo, logError, logWarn } from '../../../shared/logger.js';
import SalesforceApiService from './SalesforceApiService.js';
import SalesforceSubmissionsService from './SalesforceSubmissionsService.js';
import SalesforceRecordingAttachmentService from './SalesforceRecordingAttachmentService.js';

const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
    throw new Error('SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set');
}

const supabaseServiceRole = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

class SalesforceRetryProcessor {
    constructor() {
        this.isRunning = false;
        this.intervalId = null;
        this.RETRY_INTERVAL_MS = 5 * 60 * 1000;
        this.MAX_BATCH_SIZE = 10;
        this.recordingAttachmentService = new SalesforceRecordingAttachmentService();
    }

    async start() {
        if (this.isRunning) {
            logWarn('[SalesforceRetryProcessor] Already running');
            return;
        }

        this.isRunning = true;
        logInfo('[SalesforceRetryProcessor] Starting retry processor (runs every 5 minutes)');

        await this.processRetries();

        this.intervalId = setInterval(async () => {
            await this.processRetries();
        }, this.RETRY_INTERVAL_MS);
    }

    stop() {
        if (this.intervalId) {
            clearInterval(this.intervalId);
            this.intervalId = null;
        }
        this.isRunning = false;
        logInfo('[SalesforceRetryProcessor] Stopped');
    }

    async processRetries() {
        try {
            logInfo('[SalesforceRetryProcessor] Processing retry queue');

            const { data: retryQueue, error: fetchError } = await supabaseServiceRole
                .from('salesforce_retry_queue')
                .select('*')
                .order('next_retry_at', { ascending: true })
                .lte('next_retry_at', new Date().toISOString())
                .lt('retry_count', 5)
                .limit(this.MAX_BATCH_SIZE);

            if (fetchError) {
                logError('SalesforceRetryProcessor', 'Error fetching retry queue', { error: fetchError });
                return;
            }

            if (!retryQueue || retryQueue.length === 0) {
                logInfo('[SalesforceRetryProcessor] No items ready for retry');
                return;
            }

            logInfo(`[SalesforceRetryProcessor] Processing ${retryQueue.length} retry items`);

            for (const item of retryQueue) {
                await this.retrySubmission(item);
            }

            logInfo('[SalesforceRetryProcessor] Retry processing complete');
        } catch (error) {
            logError('SalesforceRetryProcessor', 'Error in processRetries', { error });
        }
    }

    async retrySubmission(retryItem) {
        const { id, salesforce_submission_id, retry_count, job_type, payload } = retryItem;

        // Route to appropriate handler based on job_type
        const jobTypeHandler = job_type || 'submission'; // Default to 'submission' for backward compatibility

        if (jobTypeHandler === 'recording_attachment') {
            return await this.processRecordingAttachment(retryItem);
        } else {
            return await this.processSalesforceSubmission(retryItem);
        }
    }

    async processSalesforceSubmission(retryItem) {
        const { id, salesforce_submission_id, retry_count } = retryItem;

        try {
            logInfo(`[SalesforceRetryProcessor] Retrying submission ${salesforce_submission_id} (attempt ${retry_count + 1})`);

            // Get submission details
            const { data: submission, error: submissionError } = await supabaseServiceRole
                .from('salesforce_submissions')
                .select('*')
                .eq('id', salesforce_submission_id)
                .single();

            if (submissionError || !submission) {
                logError(`[SalesforceRetryProcessor] Submission not found for retry item ${id}`);
                await this.markAsFailed(id, 'Submission record not found');
                return;
            }

            // Get integration config
            const { data: integration, error: integrationError } = await supabaseServiceRole
                .from('salesforce_integrations')
                .select('*')
                .eq('id', submission.salesforce_integration_id)
                .single();

            if (integrationError || !integration) {
                logError(`[SalesforceRetryProcessor] Integration not found for retry item ${id}`);
                await this.markAsFailed(id, 'Integration configuration not found');
                return;
            }

            // Use the updated SalesforceApiService.submitIntakeData method
            // This automatically routes to Lead or Opportunity based on data completeness
            const result = await SalesforceApiService.submitIntakeData(
                submission.organization_id,
                integration,
                submission.submission_data
            );

            if (!result.success) {
                throw new Error(result.error);
            }

            // Update submission record with success
            await supabaseServiceRole
                .from('salesforce_submissions')
                .update({
                    submission_status: 'success',
                    salesforce_record_id: result.recordId,
                    salesforce_object_type: result.objectType,
                    submission_path: result.submissionPath || null,
                    updated_at: new Date().toISOString()
                })
                .eq('id', salesforce_submission_id);

            // Remove from retry queue
            await this.removeFromQueue(id);

            logInfo(`[SalesforceRetryProcessor] Successfully retried submission ${salesforce_submission_id}`, {
                objectType: result.objectType,
                recordId: result.recordId,
                submissionPath: result.submissionPath
            });

        } catch (error) {
            logError('SalesforceRetryProcessor', `Retry failed for submission ${salesforce_submission_id}`, { error });

            const newRetryCount = retry_count + 1;

            if (newRetryCount >= 5) {
                await this.markAsFailed(id, error.message);
                
                // Update submission as failed
                await supabaseServiceRole
                    .from('salesforce_submissions')
                    .update({
                        submission_status: 'failed',
                        error_message: error.message,
                        max_retries_reached: true,
                        updated_at: new Date().toISOString()
                    })
                    .eq('id', salesforce_submission_id);

                logError('SalesforceRetryProcessor', `Max retries reached for submission ${salesforce_submission_id}`, { 
                    submissionId: salesforce_submission_id,
                    retryCount: newRetryCount,
                    errorMessage: error.message
                });
            } else {
                const nextRetryAt = this.calculateNextRetry(newRetryCount);
                await this.updateRetryItem(id, newRetryCount, nextRetryAt, error.message);
                logInfo(`[SalesforceRetryProcessor] Scheduled retry ${newRetryCount + 1} for ${nextRetryAt}`);
            }
        }
    }

    async processRecordingAttachment(retryItem) {
        const { id, salesforce_submission_id, retry_count, payload } = retryItem;

        try {
            logInfo('[SalesforceRetryProcessor] Processing recording attachment job', {
                submissionId: salesforce_submission_id,
                attempt: retry_count + 1,
                ultravoxCallId: payload.ultravox_call_id
            });

            // Get submission details to check idempotency
            const { data: submission, error: submissionError } = await supabaseServiceRole
                .from('salesforce_submissions')
                .select('*')
                .eq('id', salesforce_submission_id)
                .single();

            if (submissionError || !submission) {
                logError('[SalesforceRetryProcessor] Submission not found for recording attachment', { 
                    id,
                    salesforce_submission_id
                });
                await this.markAsFailed(id, 'Submission record not found');
                return;
            }

            // Idempotency check: Skip if recording already attached
            if (submission.recording_attached_at) {
                logInfo('[SalesforceRetryProcessor] Recording already attached, skipping', {
                    submissionId: salesforce_submission_id,
                    attachedAt: submission.recording_attached_at
                });
                await this.removeFromQueue(id);
                return;
            }

            // Call the recording attachment service with all context
            const result = await this.recordingAttachmentService.attachRecordingToSalesforceRecord(
                payload.ultravox_call_id,
                payload.recording_url,
                payload.organization_id,
                payload.salesforce_record_id,
                payload.object_type,
                salesforce_submission_id
            );

            if (!result.success) {
                throw new Error(result.error);
            }

            // Remove from retry queue on success
            await this.removeFromQueue(id);

            logInfo('[SalesforceRetryProcessor] Successfully attached recording to Salesforce', {
                submissionId: salesforce_submission_id,
                ultravoxCallId: payload.ultravox_call_id,
                contentDocumentId: result.contentDocumentId
            });

        } catch (error) {
            logError('SalesforceRetryProcessor', 'Recording attachment failed', {
                submissionId: salesforce_submission_id,
                ultravoxCallId: payload.ultravox_call_id,
                error: error.message
            });

            const newRetryCount = retry_count + 1;

            if (newRetryCount >= 5) {
                await this.markAsFailed(id, error.message);
                
                // Update submission with error
                await supabaseServiceRole
                    .from('salesforce_submissions')
                    .update({
                        recording_attachment_error: `Max retries reached: ${error.message}`,
                        updated_at: new Date().toISOString()
                    })
                    .eq('id', salesforce_submission_id);

                logError('SalesforceRetryProcessor', 'Max retries reached for recording attachment', { 
                    submissionId: salesforce_submission_id,
                    retryCount: newRetryCount,
                    errorMessage: error.message
                });
            } else {
                const nextRetryAt = this.calculateNextRetry(newRetryCount);
                await this.updateRetryItem(id, newRetryCount, nextRetryAt, error.message);
                
                // Update submission with current error for visibility
                await supabaseServiceRole
                    .from('salesforce_submissions')
                    .update({
                        recording_attachment_error: error.message,
                        updated_at: new Date().toISOString()
                    })
                    .eq('id', salesforce_submission_id);
                
                logInfo('[SalesforceRetryProcessor] Scheduled recording attachment retry', {
                    attempt: newRetryCount + 1,
                    nextRetryAt
                });
            }
        }
    }

    mapToLead(payload, integration) {
        const leadData = {};
        const fieldMappings = integration.field_mappings || {};

        for (const [sfField, payloadField] of Object.entries(fieldMappings)) {
            if (payload[payloadField] !== undefined) {
                leadData[sfField] = payload[payloadField];
            }
        }

        if (!leadData.LastName && payload.caller_name) {
            const nameParts = payload.caller_name.split(' ');
            leadData.FirstName = nameParts.slice(0, -1).join(' ') || '';
            leadData.LastName = nameParts[nameParts.length - 1] || 'Unknown';
        }

        if (!leadData.Phone && payload.caller_phone) {
            leadData.Phone = payload.caller_phone;
        }

        if (!leadData.Email && payload.caller_email) {
            leadData.Email = payload.caller_email;
        }

        if (!leadData.Company) {
            leadData.Company = 'Unknown';
        }

        return leadData;
    }

    mapToCase(payload, integration) {
        const caseData = {};
        const fieldMappings = integration.field_mappings || {};

        for (const [sfField, payloadField] of Object.entries(fieldMappings)) {
            if (payload[payloadField] !== undefined) {
                caseData[sfField] = payload[payloadField];
            }
        }

        if (!caseData.Subject && payload.case_type) {
            caseData.Subject = payload.case_type;
        }

        if (!caseData.Description && payload.incident_description) {
            caseData.Description = payload.incident_description;
        }

        if (!caseData.Origin) {
            caseData.Origin = 'Phone';
        }

        return caseData;
    }

    mapToContact(payload, integration) {
        const contactData = {};
        const fieldMappings = integration.field_mappings || {};

        for (const [sfField, payloadField] of Object.entries(fieldMappings)) {
            if (payload[payloadField] !== undefined) {
                contactData[sfField] = payload[payloadField];
            }
        }

        if (!contactData.LastName && payload.caller_name) {
            const nameParts = payload.caller_name.split(' ');
            contactData.FirstName = nameParts.slice(0, -1).join(' ') || '';
            contactData.LastName = nameParts[nameParts.length - 1] || 'Unknown';
        }

        if (!contactData.Phone && payload.caller_phone) {
            contactData.Phone = payload.caller_phone;
        }

        if (!contactData.Email && payload.caller_email) {
            contactData.Email = payload.caller_email;
        }

        return contactData;
    }

    calculateNextRetry(retryCount) {
        const baseDelayMinutes = 5;
        const delayMinutes = baseDelayMinutes * Math.pow(2, retryCount);
        const nextRetry = new Date(Date.now() + delayMinutes * 60 * 1000);
        return nextRetry.toISOString();
    }

    async updateRetryItem(id, newRetryCount, nextRetryAt, lastError) {
        const { error } = await supabaseServiceRole
            .from('salesforce_retry_queue')
            .update({
                retry_count: newRetryCount,
                next_retry_at: nextRetryAt,
                last_error: lastError,
                updated_at: new Date().toISOString()
            })
            .eq('id', id);

        if (error) {
            logError('SalesforceRetryProcessor', 'Error updating retry item', { 
                retryItemId: id, 
                newRetryCount, 
                error 
            });
        }
    }

    async markAsFailed(id, errorMessage) {
        const { error } = await supabaseServiceRole
            .from('salesforce_retry_queue')
            .update({
                status: 'failed',
                last_error: errorMessage,
                updated_at: new Date().toISOString()
            })
            .eq('id', id);

        if (error) {
            logError('SalesforceRetryProcessor', 'Error marking retry item as failed', { 
                retryItemId: id, 
                errorMessage, 
                error 
            });
        }
    }

    async removeFromQueue(id) {
        const { error } = await supabaseServiceRole
            .from('salesforce_retry_queue')
            .delete()
            .eq('id', id);

        if (error) {
            logError('SalesforceRetryProcessor', 'Error removing item from queue', { 
                retryItemId: id, 
                error 
            });
        }
    }
}

export default new SalesforceRetryProcessor();
