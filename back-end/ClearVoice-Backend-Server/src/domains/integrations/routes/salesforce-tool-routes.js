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
 * POST /api/v1/salesforce/tools/submit_intake
 * Ultravox tool endpoint - submits intake data to Salesforce during call
 * Called by AI agent when intake information is collected
 */
router.post('/submit_intake', async (req, res) => {
    try {
        const {
            ultravoxCallId,
            intakeData
        } = req.body;

        console.log('[SalesforceTool] submit_intake called:', {
            ultravoxCallId,
            intakeDataKeys: Object.keys(intakeData || {})
        });

        // Validate required parameters
        if (!ultravoxCallId || !intakeData) {
            return res.status(400).json({
                error: 'Missing required parameters',
                message: 'ultravoxCallId and intakeData are required'
            });
        }

        // Step 1: Look up the call details from database using ultravox_call_id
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

        // Extract values from call record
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

        console.log('[SalesforceTool] Call details resolved:', {
            ultravoxCallId,
            organizationId,
            aiAgentId,
            callSid
        });

        // Step 2: Check if this AI agent has Salesforce integration enabled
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

        console.log('[SalesforceTool] Integration found:', {
            integrationId: integration.id,
            objectType: integration.salesforce_object_type,
            fieldMappings: integration.field_mappings
        });

        // Step 3: Check for duplicate submission (same ultravoxCallId)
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

            // Return success response to prevent AI from calling again
            return res.json({
                success: true,
                message: 'Information already submitted to Salesforce. Thank you, you can continue the conversation.',
                salesforceRecordId: existingSubmission.salesforce_record_id,
                objectType: existingSubmission.salesforce_object_type,
                submissionId: existingSubmission.id,
                duplicate: true
            });
        }

        // Step 4: Create pending submission record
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
                submission_status: 'pending',
                submission_type: 'real_time'
            })
            .select()
            .single();

        if (submissionError) {
            console.error('[SalesforceTool] Failed to create submission record:', submissionError);
            throw new Error('Failed to log submission');
        }

        console.log('[SalesforceTool] Submission record created:', { submissionId: submission.id });

        // Step 4: Submit to Salesforce
        const salesforceResult = await SalesforceApiService.submitIntakeData(
            organizationId,
            integration,
            intakeData
        );

        if (!salesforceResult.success) {
            // Update submission as failed
            await supabaseServiceRole
                .from('salesforce_submissions')
                .update({
                    submission_status: 'failed',
                    error_message: salesforceResult.error,
                    updated_at: new Date().toISOString()
                })
                .eq('id', submission.id);

            console.error('[SalesforceTool] Salesforce submission failed:', salesforceResult.error);

            // Add to retry queue
            await supabaseServiceRole
                .from('salesforce_retry_queue')
                .insert({
                    salesforce_submission_id: submission.id,
                    retry_count: 0,
                    next_retry_at: new Date(Date.now() + 60000).toISOString(), // Retry in 1 minute
                    backoff_seconds: 60,
                    queue_status: 'pending',
                    last_error_message: salesforceResult.error
                });

            // Return error to Ultravox (but gracefully)
            return res.json({
                success: false,
                error: salesforceResult.error,
                message: 'Failed to submit to Salesforce. The data has been saved and will be retried automatically.',
                submissionId: submission.id
            });
        }

        // Step 5: Update submission as successful
        await supabaseServiceRole
            .from('salesforce_submissions')
            .update({
                submission_status: 'success',
                salesforce_record_id: salesforceResult.recordId,
                salesforce_object_type: salesforceResult.objectType,
                submission_path: salesforceResult.submissionPath || null,
                updated_at: new Date().toISOString()
            })
            .eq('id', submission.id);

        console.log('[SalesforceTool] Salesforce submission successful:', {
            submissionId: submission.id,
            salesforceRecordId: salesforceResult.recordId,
            objectType: salesforceResult.objectType,
            submissionPath: salesforceResult.submissionPath,
            accountId: salesforceResult.accountId
        });

        // Step 6: Log activity
        if (callId) {
            try {
                await supabaseServiceRole
                    .from('call_activities')
                    .insert({
                        call_id: callId,
                        activity_type: 'salesforce_submission',
                        activity_description: `Intake data submitted to Salesforce as ${integration.salesforce_object_type}`,
                        metadata: {
                            salesforce_record_id: salesforceResult.recordId,
                            object_type: integration.salesforce_object_type,
                            submission_id: submission.id
                        }
                    });
            } catch (err) {
                // Non-critical error, just log it
                console.warn('[SalesforceTool] Failed to log call activity:', err);
            }
        }

        // Return success to Ultravox with clear instruction to continue conversation
        res.json({
            success: true,
            message: 'Thank you! The intake information has been successfully submitted to Salesforce. You can continue helping the caller with any additional questions.',
            salesforceRecordId: salesforceResult.recordId,
            objectType: salesforceResult.objectType,
            submissionPath: salesforceResult.submissionPath,
            submissionId: submission.id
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
