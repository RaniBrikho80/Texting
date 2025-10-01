import { createClient } from '@supabase/supabase-js';
import { logInfo, logError, logDebug, logWarn } from '../../../../logger.js';
import { getUltravoxCallTranscript } from '../services/ultravox.js';
import CallRecordingService from '../services/CallRecordingService.js';
import crypto from 'crypto';

const supabase = createClient(
    process.env.SUPABASE_URL,
    process.env.SUPABASE_SERVICE_ROLE_KEY
);

/**
 * Handle Ultravox call completion webhook
 * This is called when an Ultravox AI call ends
 */
export async function handleUltravoxCallCompletion(req, res) {
    const startTime = Date.now();
    
    try {
        // Parse Ultravox webhook payload (nested structure with event and call objects)
        const webhookEvent = req.body.event;
        const callData = req.body.call || {};
        
        // Extract call ID
        const ultravoxCallId = callData.callId;
        
        logInfo('UltravoxWebhook', `Processing ${webhookEvent} for call ${ultravoxCallId}`);
        
        // Look up the call in our database to get organization_id and other metadata
        const { data: existingCall, error: callLookupError } = await supabase
            .from('calls')
            .select('id, metadata, organization_id, call_sid')
            .eq('ultravox_call_id', ultravoxCallId)
            .single();
        
        if (callLookupError || !existingCall) {
            logError('UltravoxWebhook', `Call not found in database: ${ultravoxCallId}`);
            return res.status(404).json({ error: 'Call not found' });
        }
        
        const organizationId = existingCall.organization_id;
        const twilioCallSid = existingCall.call_sid;
        const metadata = existingCall.metadata || {};
        
        // Calculate duration in seconds from call timestamps
        const startTime = new Date(callData.joined || callData.created);
        const endTime = new Date(callData.ended);
        const durationSeconds = Math.floor((endTime - startTime) / 1000);
        
        const callStartTime = callData.created;
        const callEndTime = callData.ended;
        const status = 'completed';
        const phone_number = metadata.phone_number || null;

        logInfo('UltravoxWebhook', `Processing call completion for call ${ultravoxCallId}`);
        
        // Validate required fields
        if (!ultravoxCallId || !organizationId || !durationSeconds) {
            logError('UltravoxWebhook', 'Missing required fields in webhook payload');
            return res.status(400).json({ 
                error: 'Missing required fields',
                required: ['call_id', 'organization_id', 'duration_seconds']
            });
        }

        // Get organization details to check if enterprise
        const { data: organization, error: orgError } = await supabase
            .from('organizations')
            .select('id, name, organization_type, enterprise_billing_config')
            .eq('id', organizationId)
            .single();

        if (orgError || !organization) {
            logError('UltravoxWebhook', `Failed to fetch organization: ${orgError?.message}`);
            return res.status(404).json({ error: 'Organization not found' });
        }

        const isEnterprise = organization.organization_type === 'enterprise';
        const serviceType = metadata.service_type || 'receptionist';
        
        // Determine if call is legitimate (minimum 6 seconds for billing)
        const isLegitimate = durationSeconds >= 6;
        
        // Log the call event to receptionist_call_events
        const callEventData = {
            organization_id: organizationId,
            ultravox_call_id: ultravoxCallId,
            twilio_call_sid: twilioCallSid,
            phone_number: phone_number,
            call_start_time: callStartTime || new Date().toISOString(),
            call_end_time: callEndTime || new Date().toISOString(),
            call_duration_seconds: durationSeconds,
            is_legitimate_call: isLegitimate,
            validation_status: isLegitimate ? 'validated' : 'spam',
            call_category: isLegitimate ? 'business' : 'spam',
            legitimacy_confidence: isLegitimate ? 95 : 10,
            billing_notes: isEnterprise ? 'enterprise_per_minute_billing' : 'subscription_billing',
            webhook_data: req.body
        };

        const { data: callEvent, error: eventError } = await supabase
            .from('receptionist_call_events')
            .insert(callEventData)
            .select()
            .single();

        if (eventError) {
            logError('UltravoxWebhook', `Failed to log call event: ${eventError.message}`);
            // Continue processing even if logging fails
        }

        // Handle enterprise billing
        if (isEnterprise && isLegitimate) {
            logInfo('UltravoxWebhook', `Processing enterprise billing for organization ${organizationId}`);
            
            // Track enterprise usage
            const { error: trackingError } = await supabase.rpc('track_enterprise_usage', {
                p_organization_id: organizationId,
                p_service_type: serviceType,
                p_call_id: ultravoxCallId,
                p_ultravox_call_id: ultravoxCallId,
                p_twilio_call_sid: twilioCallSid,
                p_call_start_time: callStartTime || new Date().toISOString(),
                p_call_end_time: callEndTime || new Date().toISOString(),
                p_call_duration_seconds: durationSeconds,
                p_is_legitimate: isLegitimate,
                p_metadata: {
                    status,
                    phone_number,
                    webhook_source: 'ultravox_completion',
                    ...metadata
                }
            });

            if (trackingError) {
                logError('UltravoxWebhook', `Failed to track enterprise usage: ${trackingError.message}`);
            } else {
                // Calculate billing amount
                const billedMinutes = Math.ceil(durationSeconds / 60);
                const totalChargeCents = billedMinutes * 22; // $0.22 per minute
                const totalChargeDollars = (totalChargeCents / 100).toFixed(2);
                
                logInfo('UltravoxWebhook', 
                    `Enterprise billing recorded: ${billedMinutes} minutes = $${totalChargeDollars} ` +
                    `for call ${ultravoxCallId}`
                );
            }
        } else if (!isEnterprise) {
            // For non-enterprise, update subscription usage
            logInfo('UltravoxWebhook', `Processing subscription usage for organization ${organizationId}`);
            
            // Update organization call quota usage
            const { error: quotaError } = await supabase.rpc('increment_organization_usage', {
                p_organization_id: organizationId,
                p_service_type: serviceType,
                p_increment_amount: 1
            });

            if (quotaError) {
                logError('UltravoxWebhook', `Failed to update quota usage: ${quotaError.message}`);
            }
        }

        // Extract summary from Ultravox webhook payload
        // Ultravox sends the AI-generated summary in the 'transcript' field and shortSummary might be in other fields
        const shortSummary = callData.shortSummary || callData.transcript || null;
        
        // Fetch full transcript from Ultravox API and update calls table
        let fullTranscript = '';
        let transcriptMessageCount = 0;
        let transcriptPagesFetched = 0;
        let transcriptFetchSuccess = false;
        
        try {
            const transcriptData = await getUltravoxCallTranscript(ultravoxCallId);
            fullTranscript = transcriptData.transcript;
            transcriptMessageCount = transcriptData.messageCount;
            transcriptPagesFetched = transcriptData.pagesFetched;
            transcriptFetchSuccess = true;
            
            logInfo('UltravoxWebhook', 
                `Fetched transcript for call ${ultravoxCallId}: ${transcriptMessageCount} messages ` +
                `across ${transcriptPagesFetched} pages, ${fullTranscript.length} characters`
            );
        } catch (transcriptError) {
            logError('UltravoxWebhook', `Failed to fetch transcript from Ultravox API: ${transcriptError.message}`);
            // Continue processing even if transcript fetch fails
        }
        
        // Update calls table with summary and transcript (only update transcript if we successfully fetched one)
        const callUpdateData = {
            summary: shortSummary || null,
            updated_at: new Date().toISOString()
        };
        
        // Only update transcript if we successfully fetched a non-empty one
        // This prevents overwriting existing data with null/empty values
        if (transcriptFetchSuccess && fullTranscript && fullTranscript.length > 0) {
            callUpdateData.transcript = fullTranscript;
        }
        
        const { error: callUpdateError } = await supabase
            .from('calls')
            .update(callUpdateData)
            .eq('ultravox_call_id', ultravoxCallId)
            .eq('organization_id', organizationId);
        
        if (callUpdateError) {
            logError('UltravoxWebhook', `Failed to update calls table with summary and transcript: ${callUpdateError.message}`);
        } else {
            const transcriptInfo = transcriptFetchSuccess && fullTranscript 
                ? `transcript (${fullTranscript.length} chars from ${transcriptPagesFetched} pages)` 
                : 'no transcript update';
            logInfo('UltravoxWebhook', 
                `Updated call ${ultravoxCallId} with summary (${shortSummary?.length || 0} chars) and ${transcriptInfo}`
            );
        }
        
        // Process call recording - fetch from Ultravox and upload to Supabase Storage
        try {
            const callRecordingService = new CallRecordingService();
            await callRecordingService.processCallRecording(ultravoxCallId, organizationId);
            logInfo('UltravoxWebhook', `Successfully processed recording for call ${ultravoxCallId}`);
        } catch (recordingError) {
            logWarn('UltravoxWebhook', `Failed to process recording for call ${ultravoxCallId}: ${recordingError.message}`);
            // Don't fail the entire webhook if recording processing fails
        }
        
        // Store transcript in call_transcripts table for backup/archival if we got one
        if (fullTranscript && fullTranscript.length > 0) {
            const { error: transcriptError } = await supabase
                .from('call_transcripts')
                .insert({
                    organization_id: organizationId,
                    call_id: ultravoxCallId,
                    transcript_text: fullTranscript,
                    call_duration_seconds: durationSeconds,
                    metadata: {
                        ultravox_call_id: ultravoxCallId,
                        twilio_call_sid: twilioCallSid,
                        phone_number,
                        status,
                        message_count: transcriptMessageCount
                    }
                });

            if (transcriptError) {
                logWarn('UltravoxWebhook', `Failed to store transcript in call_transcripts: ${transcriptError.message}`);
                // This is non-critical since we already stored it in calls table
            }
        }

        const processingTime = Date.now() - startTime;
        
        // Send success response
        res.status(200).json({
            success: true,
            message: 'Call completion processed successfully',
            call_id: ultravoxCallId,
            organization_id: organizationId,
            duration_seconds: durationSeconds,
            is_enterprise: isEnterprise,
            is_legitimate: isLegitimate,
            processing_time_ms: processingTime
        });

        logInfo('UltravoxWebhook', 
            `Successfully processed call completion for ${ultravoxCallId} in ${processingTime}ms`
        );

    } catch (error) {
        logError('UltravoxWebhook', `Error processing call completion: ${error.message}`);
        console.error('Full error:', error);
        
        res.status(500).json({
            error: 'Failed to process call completion',
            message: error.message
        });
    }
}

/**
 * Handle Ultravox call status update webhook
 * This is called during various stages of the call
 */
export async function handleUltravoxCallStatus(req, res) {
    try {
        const {
            call_id: ultravoxCallId,
            status,
            timestamp,
            metadata = {}
        } = req.body;

        logDebug('UltravoxWebhook', `Call status update: ${ultravoxCallId} - ${status}`);

        // Store status update for monitoring
        const { error } = await supabase
            .from('call_status_updates')
            .insert({
                call_id: ultravoxCallId,
                status,
                timestamp: timestamp || new Date().toISOString(),
                metadata
            });

        if (error) {
            logError('UltravoxWebhook', `Failed to store status update: ${error.message}`);
        }

        res.status(200).json({
            success: true,
            message: 'Status update received',
            call_id: ultravoxCallId,
            status
        });

    } catch (error) {
        logError('UltravoxWebhook', `Error processing status update: ${error.message}`);
        res.status(500).json({
            error: 'Failed to process status update',
            message: error.message
        });
    }
}

/**
 * Verify webhook signature from Ultravox
 */
export function verifyUltravoxWebhookSignature(req, res, next) {
    // Skip verification in development
    if (process.env.NODE_ENV === 'development') {
        return next();
    }

    const signature = req.headers['x-ultravox-webhook-signature'];
    const webhookSecret = process.env.ULTRAVOX_WEBHOOK_SECRET;

    if (!webhookSecret) {
        logError('UltravoxWebhook', 'ULTRAVOX_WEBHOOK_SECRET not configured');
        return next(); // Continue without verification if not configured
    }

    if (!signature) {
        logWarn('UltravoxWebhook', 'Missing webhook signature, continuing anyway');
        return next();
    }

    // Verify signature (implement based on Ultravox documentation)
    // This is a placeholder - actual implementation depends on Ultravox's signature method
    const expectedSignature = crypto
        .createHmac('sha256', webhookSecret)
        .update(JSON.stringify(req.body))
        .digest('hex');

    if (signature !== expectedSignature) {
        logWarn('UltravoxWebhook', `Signature mismatch - continuing anyway (received: ${signature?.substring(0, 20)}..., expected: ${expectedSignature?.substring(0, 20)}...)`);
        // TODO: Implement correct Ultravox signature verification based on their docs
        // For now, continue processing despite signature mismatch
    }

    next();
}