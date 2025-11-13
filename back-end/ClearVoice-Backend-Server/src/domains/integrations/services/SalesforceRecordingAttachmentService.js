import { logInfo, logError, logDebug, logWarn } from '../../../shared/logger.js';
import { createClient } from '@supabase/supabase-js';
import CallRecordingService from '../../telephony/services/CallRecordingService.js';
import SalesforceFileService from './SalesforceFileService.js';
import fetch from 'node-fetch';

/**
 * SalesforceRecordingAttachmentService
 * 
 * Orchestrates the process of downloading call recordings from Ultravox
 * and attaching them to Salesforce records (Lead, Opportunity, etc.)
 */
class SalesforceRecordingAttachmentService {
    constructor() {
        this.supabaseUrl = process.env.SUPABASE_URL;
        this.supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
        
        if (!this.supabaseUrl || !this.supabaseServiceKey) {
            throw new Error('SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set');
        }
        
        this.supabase = createClient(this.supabaseUrl, this.supabaseServiceKey);
        this.callRecordingService = new CallRecordingService();
    }

    /**
     * Main orchestration function: Download recording and attach to Salesforce
     * 
     * @param {string} ultravoxCallId - Ultravox call ID
     * @param {string} recordingUrl - Storage path to the recording (e.g., "org123/call456.mp3")
     * @param {string} organizationId - Organization ID
     * @param {string} salesforceRecordId - Salesforce record ID (Lead, Opportunity, etc.)
     * @param {string} salesforceObjectType - Salesforce object type (Lead, Opportunity, etc.)
     * @param {string} submissionId - Salesforce submission ID for status updates
     * @returns {Promise<{success: boolean, error?: string}>}
     */
    async attachRecordingToSalesforceRecord(ultravoxCallId, recordingUrl, organizationId, salesforceRecordId, salesforceObjectType, submissionId) {
        try {
            logInfo('SalesforceRecordingAttachment', 'Starting recording attachment process', {
                ultravoxCallId,
                recordingUrl,
                organizationId,
                salesforceRecordId,
                salesforceObjectType,
                submissionId
            });

            // Step 2: Download recording with fresh signed URL generation
            let recordingBuffer;
            let recordingPath = null; // Track canonical storage path (not signed URL)
            
            // Get the canonical recording path (storage path like "org123/call456.mp3")
            // Try from recording_url parameter first, then query from database
            if (recordingUrl) {
                recordingPath = recordingUrl;
            } else {
                recordingPath = await this.callRecordingService.getRecordingPathForCall(
                    ultravoxCallId,
                    organizationId
                );
            }
            
            if (recordingPath) {
                logInfo('SalesforceRecordingAttachment', 'Attempting to download from Supabase Storage', {
                    ultravoxCallId,
                    recordingPath
                });
                
                try {
                    // Generate fresh signed URL on each attempt (prevents expiry issues)
                    const signedUrl = await this.callRecordingService.getSignedUrlForRecordingPath(recordingPath, 3600);
                    
                    if (!signedUrl) {
                        throw new Error('Failed to generate signed URL');
                    }
                    
                    logDebug('SalesforceRecordingAttachment', 'Generated fresh signed URL', {
                        ultravoxCallId
                    });
                    
                    // Download from signed URL using node-fetch
                    const response = await fetch(signedUrl);
                    
                    if (!response.ok) {
                        throw new Error(`HTTP ${response.status}: ${response.statusText}`);
                    }
                    
                    // Get buffer from response (node-fetch provides .buffer() method)
                    recordingBuffer = await response.buffer();
                    
                    logInfo('SalesforceRecordingAttachment', 'Successfully downloaded from Supabase Storage', {
                        ultravoxCallId,
                        fileSize: recordingBuffer.length
                    });
                } catch (supabaseError) {
                    logWarn('SalesforceRecordingAttachment', 'Failed to download from Supabase, falling back to Ultravox API', {
                        ultravoxCallId,
                        error: supabaseError.message
                    });
                    recordingBuffer = await this.callRecordingService.downloadRecordingFromUltravox(ultravoxCallId);
                    // Keep recordingPath - don't clear it even though Supabase failed
                    // This allows future retries to generate fresh signed URLs and try again
                }
            } else {
                logInfo('SalesforceRecordingAttachment', 'No recording path available, using Ultravox API', {
                    ultravoxCallId
                });
                recordingBuffer = await this.callRecordingService.downloadRecordingFromUltravox(ultravoxCallId);
            }
            
            if (!recordingBuffer) {
                const error = 'Recording not available';
                await this.updateSubmissionRecordingError(submissionId, error);
                return { success: false, error };
            }

            logInfo('SalesforceRecordingAttachment', 'Recording downloaded successfully', {
                ultravoxCallId,
                fileSize: recordingBuffer.length
            });

            // Step 3: Upload recording to Salesforce and link to record
            const fileName = `call-recording-${ultravoxCallId}.mp3`;
            
            logInfo('SalesforceRecordingAttachment', 'Uploading recording to Salesforce', {
                ultravoxCallId,
                salesforceRecordId,
                objectType: salesforceObjectType,
                fileName
            });

            const uploadResult = await SalesforceFileService.uploadFileToRecord(
                organizationId,
                salesforceRecordId,
                salesforceObjectType,
                recordingBuffer,
                fileName,
                'audio/mpeg'
            );

            if (!uploadResult.success) {
                const error = `Failed to upload recording to Salesforce: ${uploadResult.error}`;
                await this.updateSubmissionRecordingError(submissionId, error);
                return { success: false, error };
            }

            // Step 4: Update salesforce_submissions table with success
            // Persist storage path (not signed URL) for future signed URL regeneration
            await this.updateSubmissionRecordingSuccess(submissionId, recordingPath);

            logInfo('SalesforceRecordingAttachment', 'Recording successfully attached to Salesforce', {
                ultravoxCallId,
                submissionId,
                salesforceRecordId,
                contentDocumentId: uploadResult.contentDocumentId
            });

            return { 
                success: true,
                contentDocumentId: uploadResult.contentDocumentId
            };

        } catch (error) {
            logError('SalesforceRecordingAttachment', 'Failed to attach recording', {
                ultravoxCallId,
                error: error.message,
                stack: error.stack
            });
            return { success: false, error: error.message };
        }
    }

    /**
     * Find Salesforce submission for a given Ultravox call
     * 
     * @param {string} ultravoxCallId
     * @returns {Promise<Object|null>}
     */
    async findSalesforceSubmission(ultravoxCallId) {
        try {
            const { data, error } = await this.supabase
                .from('salesforce_submissions')
                .select('*')
                .eq('ultravox_call_id', ultravoxCallId)
                .eq('submission_status', 'success')
                .order('created_at', { ascending: false })
                .limit(1)
                .single();

            if (error) {
                if (error.code === 'PGRST116') {
                    // No rows found
                    return null;
                }
                throw error;
            }

            return data;
        } catch (error) {
            logError('SalesforceRecordingAttachment', 'Error finding Salesforce submission', {
                ultravoxCallId,
                error: error.message
            });
            return null;
        }
    }

    /**
     * Update salesforce_submissions with successful recording attachment
     * 
     * @param {string} submissionId
     * @param {string} recordingUrl
     */
    async updateSubmissionRecordingSuccess(submissionId, recordingUrl) {
        try {
            const { error } = await this.supabase
                .from('salesforce_submissions')
                .update({
                    recording_url: recordingUrl,
                    recording_attached_at: new Date().toISOString(),
                    recording_attachment_error: null
                })
                .eq('id', submissionId);

            if (error) {
                logError('SalesforceRecordingAttachment', 'Failed to update submission with recording success', {
                    submissionId,
                    error: error.message
                });
            }
        } catch (error) {
            logError('SalesforceRecordingAttachment', 'Error updating submission recording success', {
                submissionId,
                error: error.message
            });
        }
    }

    /**
     * Update salesforce_submissions with recording attachment error
     * 
     * @param {string} submissionId
     * @param {string} errorMessage
     */
    async updateSubmissionRecordingError(submissionId, errorMessage) {
        try {
            const { error } = await this.supabase
                .from('salesforce_submissions')
                .update({
                    recording_attachment_error: errorMessage
                })
                .eq('id', submissionId);

            if (error) {
                logError('SalesforceRecordingAttachment', 'Failed to update submission with recording error', {
                    submissionId,
                    error: error.message
                });
            }
        } catch (error) {
            logError('SalesforceRecordingAttachment', 'Error updating submission recording error', {
                submissionId,
                error: error.message
            });
        }
    }

    /**
     * Process pending recording attachments (for retry mechanism)
     * Finds submissions that have a successful Salesforce submission but no recording attached
     * 
     * @returns {Promise<{processed: number, succeeded: number, failed: number}>}
     */
    async processPendingRecordingAttachments() {
        try {
            logInfo('SalesforceRecordingAttachment', 'Processing pending recording attachments');

            // Find submissions that need recording attachment
            const { data: pendingSubmissions, error } = await this.supabase
                .from('salesforce_submissions')
                .select('*')
                .eq('submission_status', 'success')
                .is('recording_attached_at', null)
                .not('ultravox_call_id', 'is', null)
                .not('salesforce_record_id', 'is', null)
                .limit(50); // Process in batches

            if (error) {
                throw error;
            }

            if (!pendingSubmissions || pendingSubmissions.length === 0) {
                logDebug('SalesforceRecordingAttachment', 'No pending recording attachments found');
                return { processed: 0, succeeded: 0, failed: 0 };
            }

            logInfo('SalesforceRecordingAttachment', `Found ${pendingSubmissions.length} pending recording attachments`);

            let succeeded = 0;
            let failed = 0;

            // Process each submission
            for (const submission of pendingSubmissions) {
                // Get recording URL from calls table
                const { data: call } = await this.supabase
                    .from('calls')
                    .select('recording_url')
                    .eq('ultravox_call_id', submission.ultravox_call_id)
                    .single();

                if (!call || !call.recording_url) {
                    logDebug('SalesforceRecordingAttachment', 'No recording URL found for call', {
                        ultravoxCallId: submission.ultravox_call_id
                    });
                    continue;
                }

                const result = await this.attachRecordingToSalesforceRecord(
                    submission.ultravox_call_id,
                    call.recording_url,
                    submission.organization_id,
                    submission.salesforce_record_id,
                    submission.salesforce_object_type,
                    submission.id
                );

                if (result.success) {
                    succeeded++;
                } else {
                    failed++;
                }
            }

            logInfo('SalesforceRecordingAttachment', 'Completed processing pending recording attachments', {
                processed: pendingSubmissions.length,
                succeeded,
                failed
            });

            return {
                processed: pendingSubmissions.length,
                succeeded,
                failed
            };

        } catch (error) {
            logError('SalesforceRecordingAttachment', 'Error processing pending recording attachments', {
                error: error.message
            });
            return { processed: 0, succeeded: 0, failed: 0 };
        }
    }
}

export default SalesforceRecordingAttachmentService;
