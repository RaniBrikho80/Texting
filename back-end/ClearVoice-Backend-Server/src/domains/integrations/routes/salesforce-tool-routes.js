import express from 'express';
import { createClient } from '@supabase/supabase-js';
import { logInfo, logError, logWarn, logDebug } from '../../../../logger.js';
import SalesforceApiService from '../services/SalesforceApiService.js';

const router = express.Router();

const supabaseServiceRole = createClient(
    process.env.SUPABASE_URL,
    process.env.SUPABASE_SERVICE_ROLE_KEY
);

/**
 * Process Salesforce submission asynchronously (non-blocking)
 * This function runs after the HTTP response is sent to the AI
 */
async function processSubmissionAsync(submissionId, organizationId, integration, intakeData) {
    try {
        console.log('[SalesforceTool] Async processing started:', { submissionId });

        const salesforceResult = await SalesforceApiService.submitIntakeData(
            organizationId,
            integration,
            intakeData
        );

        if (!salesforceResult.success) {
            console.error('[SalesforceTool] Async Salesforce submission failed:', salesforceResult.error);

            await supabaseServiceRole
                .from('salesforce_submissions')
                .update({
                    submission_status: 'failed',
                    error_message: salesforceResult.error,
                    updated_at: new Date().toISOString()
                })
                .eq('id', submissionId);

            await supabaseServiceRole
                .from('salesforce_retry_queue')
                .insert({
                    salesforce_submission_id: submissionId,
                    retry_count: 0,
                    next_retry_at: new Date(Date.now() + 60000).toISOString(),
                    backoff_seconds: 60,
                    queue_status: 'pending',
                    last_error_message: salesforceResult.error
                });

            return;
        }

        await supabaseServiceRole
            .from('salesforce_submissions')
            .update({
                submission_status: 'success',
                salesforce_record_id: salesforceResult.recordId,
                salesforce_object_type: salesforceResult.objectType,
                submission_path: salesforceResult.submissionPath || null,
                updated_at: new Date().toISOString()
            })
            .eq('id', submissionId);

        console.log('[SalesforceTool] Async submission successful:', {
            submissionId,
            salesforceRecordId: salesforceResult.recordId,
            objectType: salesforceResult.objectType,
            submissionPath: salesforceResult.submissionPath
        });

        const { data: submission } = await supabaseServiceRole
            .from('salesforce_submissions')
            .select('call_id')
            .eq('id', submissionId)
            .single();

        if (submission?.call_id) {
            try {
                await supabaseServiceRole
                    .from('call_activities')
                    .insert({
                        call_id: submission.call_id,
                        activity_type: 'salesforce_submission',
                        activity_description: `Intake data submitted to Salesforce as ${salesforceResult.objectType}`,
                        metadata: {
                            salesforce_record_id: salesforceResult.recordId,
                            object_type: salesforceResult.objectType,
                            submission_id: submissionId
                        }
                    });
            } catch (err) {
                console.warn('[SalesforceTool] Failed to log call activity:', err);
            }
        }

    } catch (error) {
        console.error('[SalesforceTool] Async processing error:', error);

        await supabaseServiceRole
            .from('salesforce_submissions')
            .update({
                submission_status: 'failed',
                error_message: error.message,
                updated_at: new Date().toISOString()
            })
            .eq('id', submissionId);

        await supabaseServiceRole
            .from('salesforce_retry_queue')
            .insert({
                salesforce_submission_id: submissionId,
                retry_count: 0,
                next_retry_at: new Date(Date.now() + 60000).toISOString(),
                backoff_seconds: 60,
                queue_status: 'pending',
                last_error_message: error.message
            });
    }
}

/**
 * POST /api/v1/salesforce/tools/submit_intake
 * Ultravox tool endpoint - submits intake data to Salesforce during call
 * Called by AI agent when intake information is collected
 * 
 * OPTIMIZED: Uses async processing pattern for fast response (~200-300ms)
 * - Validates and saves data synchronously
 * - Returns success immediately to AI
 * - Processes Salesforce submission asynchronously in background
 */
router.post('/submit_intake', async (req, res) => {
    const startTime = Date.now();
    
    try {
        const {
            ultravoxCallId,
            intakeData
        } = req.body;

        console.log('[SalesforceTool] submit_intake called:', {
            ultravoxCallId,
            intakeDataKeys: Object.keys(intakeData || {})
        });

        if (!ultravoxCallId || !intakeData) {
            return res.status(400).json({
                error: 'Missing required parameters',
                message: 'ultravoxCallId and intakeData are required'
            });
        }

        const { data: callRecord, error: callError } = await supabaseServiceRole
            .from('calls')
            .select('id, call_sid, organization_id, metadata')
            .eq('ultravox_call_id', ultravoxCallId)
            .maybeSingle();

        if (callError || !callRecord) {
            console.error('[SalesforceTool] Call not found:', {
                ultravoxCallId,
                error: callError
            });
            
            return res.status(404).json({
                error: 'Call not found',
                message: 'Unable to find call record for this Ultravox call ID'
            });
        }

        const organizationId = callRecord.organization_id;
        const callSid = callRecord.call_sid;
        const callId = callRecord.id;
        const aiAgentId = callRecord.metadata?.ai_agent_id;

        if (!aiAgentId) {
            console.error('[SalesforceTool] AI agent ID not found in call metadata:', {
                ultravoxCallId,
                metadata: callRecord.metadata
            });
            
            return res.status(400).json({
                error: 'AI agent not identified',
                message: 'Unable to determine which AI agent handled this call'
            });
        }

        const { data: integration, error: integrationError } = await supabaseServiceRole
            .from('salesforce_integrations')
            .select('*')
            .eq('ai_agent_id', aiAgentId)
            .eq('organization_id', organizationId)
            .eq('is_active', true)
            .eq('enable_real_time_submission', true)
            .single();

        if (integrationError || !integration) {
            console.error('[SalesforceTool] No active integration found:', {
                aiAgentId,
                organizationId,
                error: integrationError
            });
            
            return res.status(404).json({
                error: 'Salesforce integration not enabled',
                message: 'This AI agent does not have Salesforce integration configured or enabled'
            });
        }

        const { data: existingSubmission } = await supabaseServiceRole
            .from('salesforce_submissions')
            .select('*')
            .eq('ultravox_call_id', ultravoxCallId)
            .eq('submission_status', 'success')
            .maybeSingle();

        if (existingSubmission) {
            console.log('[SalesforceTool] Duplicate submission detected - already submitted:', {
                ultravoxCallId,
                existingSubmissionId: existingSubmission.id,
                salesforceRecordId: existingSubmission.salesforce_record_id
            });

            return res.json({
                success: true,
                message: 'Information already submitted to Salesforce. Thank you, you can continue the conversation.',
                salesforceRecordId: existingSubmission.salesforce_record_id,
                objectType: existingSubmission.salesforce_object_type,
                submissionId: existingSubmission.id,
                duplicate: true
            });
        }

        const { data: pendingSubmission } = await supabaseServiceRole
            .from('salesforce_submissions')
            .select('id')
            .eq('ultravox_call_id', ultravoxCallId)
            .in('submission_status', ['pending', 'queued'])
            .maybeSingle();

        if (pendingSubmission) {
            console.log('[SalesforceTool] Submission already in progress:', {
                ultravoxCallId,
                pendingSubmissionId: pendingSubmission.id
            });

            return res.json({
                success: true,
                message: 'Your information is being submitted to Salesforce. Thank you, you can continue the conversation.',
                submissionId: pendingSubmission.id,
                processing: true
            });
        }

        const { data: submission, error: submissionError } = await supabaseServiceRole
            .from('salesforce_submissions')
            .insert({
                salesforce_integration_id: integration.id,
                organization_id: organizationId,
                call_id: callId,
                ultravox_call_id: ultravoxCallId,
                ai_agent_id: aiAgentId,
                salesforce_object_type: integration.salesforce_object_type,
                submission_data: intakeData,
                submission_status: 'queued',
                submission_type: 'real_time'
            })
            .select()
            .single();

        if (submissionError) {
            console.error('[SalesforceTool] Failed to create submission record:', submissionError);
            throw new Error('Failed to log submission');
        }

        const responseTime = Date.now() - startTime;
        console.log('[SalesforceTool] Submission queued, returning fast response:', { 
            submissionId: submission.id,
            responseTimeMs: responseTime
        });

        res.json({
            success: true,
            message: 'Thank you! The intake information has been received and is being submitted to Salesforce. You can continue helping the caller with any additional questions.',
            submissionId: submission.id,
            processing: true
        });

        setImmediate(() => {
            processSubmissionAsync(submission.id, organizationId, integration, intakeData);
        });

    } catch (error) {
        console.error('[SalesforceTool] submit_intake error:', error);
        
        res.status(500).json({
            error: 'Failed to submit intake data',
            message: error.message || 'An unexpected error occurred'
        });
    }
});

/**
 * GET /api/v1/salesforce/tools/test
 * Test endpoint to verify tool routes are working
 */
router.get('/test', (req, res) => {
    res.json({
        success: true,
        message: 'Salesforce tool routes are working',
        timestamp: new Date().toISOString(),
        availableEndpoints: [
            'POST /api/v1/salesforce/tools/submit_intake'
        ]
    });
});

export default router;
