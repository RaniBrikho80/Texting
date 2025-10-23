// scheduler-processor.js
// Handles periodically checking for and initiating scheduled AI calls.

import { createClient } from '@supabase/supabase-js';
import twilio from 'twilio';
import { createUltravoxCall } from './ultravox.js';
import callTracker from './transfers.js'; // Correct: Use default import for callTracker
import { getMatchingDID, getTwilioClientForOrganization } from './dids.js'; // Added getTwilioClientForOrganization
import { logInfo, logError, logWarn, logDebug } from '../../../shared/logger.js';

// Validate required environment variables
const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
    throw new Error('SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set in environment variables');
}

// Initialize Supabase client with service role key for backend operations
const supabase = createClient(
    SUPABASE_URL,
    SUPABASE_SERVICE_ROLE_KEY,
    {
        auth: {
            autoRefreshToken: false,
            persistSession: false
        }
    }
);
// createTwilioClient might be master client, prefer getTwilioClientForOrganization for org-specific tasks

const { VoiceResponse } = twilio.twiml;

// --- Configuration ---
const CHECK_INTERVAL_MS = 60 * 1000; // Check every 60 seconds
const PROCESSING_LIMIT = 5; // Max calls to process per interval to avoid overwhelming systems
const BASE_URL = process.env.BASE_URL || process.env.APP_BASE_URL || 'https://clearaivoice.com'; // Ensure consistent BASE_URL

let intervalId = null;

// --- Main Processing Function ---

/**
 * Queries the database for due scheduled calls and initiates them.
 */
async function checkAndProcessScheduledCalls() {
    logInfo('SCHEDULER', `Checking for scheduled calls (Limit: ${PROCESSING_LIMIT})...`);

    try {
        // Find calls that are scheduled and due
        const nowUTC = new Date().toISOString();
        const { data: records, error: queryError } = await supabase
            .from('ai_scheduler')
            .select('*, organization_id') // Ensure organization_id is selected
            .eq('status', 'scheduled')
            .lte('scheduled_utc', nowUTC) // Scheduled time is less than or equal to now
            .order('scheduled_utc', { ascending: true }) // Process oldest first
            .limit(PROCESSING_LIMIT);

        if (queryError) {
            logError('SCHEDULER', 'Error fetching scheduled calls:', queryError);
            return;
        }

        if (!records || records.length === 0) {
            logDebug('SCHEDULER', 'No due scheduled calls found.');
            return;
        }

        logInfo('SCHEDULER', `Found ${records.length} due scheduled calls to process.`);

        // Process each record
        for (const record of records) {
            logInfo('SCHEDULER', `Processing scheduled call ID: ${record.scheduler_id}`);
            let processingError = null;

            try {
                // 1. Mark as Processing (Atomic step to prevent duplicates)
                const { error: updateError } = await supabase
                    .from('ai_scheduler')
                    .update({ status: 'processing' })
                    .eq('scheduler_id', record.scheduler_id)
                    .eq('status', 'scheduled'); // Only update if still scheduled

                if (updateError) {
                    throw new Error(`Failed to mark call ${record.scheduler_id} as processing: ${updateError.message}`);
                }
                // If updateError is null but no rows were affected (hypothetically), it means another process grabbed it. Log and skip.
                // Note: Supabase client might not directly return row count easily here, error check is primary.

                logDebug('SCHEDULER', `Marked call ${record.scheduler_id} as processing.`);

                // 2. Prepare Call Details
                // Map DB record to the structure expected by createUltravoxCall's 'lead'
                const leadObject = {
                    // Map fields carefully
                    id: record.scheduler_id, // Use scheduler_id as a unique identifier if lead table 'id' isn't relevant
                    scheduler_id: record.scheduler_id, // Explicitly include for tracking
                    phone_number: record.lead_phone,
                    full_name: record.lead_name,
                    lead_name: record.lead_name, // Include both if used differently
                    email_address: record.lead_email,
                    notes: record.notes,
                    // Include refined purpose!
                    refined_purpose_of_call: record.refined_purpose_of_call,
                    organization_id: record.organization_id, // Pass organization_id
                    // Add any other fields from 'record' needed by prompts or metadata
                };

                const callDetails = {
                    call_type: 'scheduled',
                    lead: leadObject, // leadObject now contains organization_id
                    agent: null, // Use default agent/prompt selection in createUltravoxCall for now
                    organization_id: record.organization_id // Also pass directly if createUltravoxCall expects it at top level
                };

                // 3. Create Ultravox Call Session
                logDebug('SCHEDULER', `Creating Ultravox session for ${record.scheduler_id}...`);
                // Ensure createUltravoxCall is organization-aware.
                // It might need organization_id directly or via callDetails.lead.organization_id
                const { joinUrl, callId: ultravoxCallId } = await createUltravoxCall(record.organization_id, callDetails);
                logInfo('SCHEDULER', `Ultravox session created for org ${record.organization_id}, schedule ${record.scheduler_id}: ${ultravoxCallId}`);

                // 4. Generate TwiML
                const twiml = new VoiceResponse();
                const connect = twiml.connect({
                    action: `${BASE_URL}/ai5/connect-action`, // Standard connect action handler
                    method: 'POST'
                });
                connect.stream({
                    name: `ultravox_scheduled_${record.scheduler_id}`,
                    url: joinUrl,
                    statusCallback: `${BASE_URL}/ai5/stream-status`, // Standard stream status handler
                    statusCallbackMethod: 'POST'
                });
                const twimlString = twiml.toString();

                // 5. Get From Number (Local Presence)
                let fromNumber = null;
                if (!record.organization_id) {
                    logError('SCHEDULER', `Organization ID missing for scheduled call ${record.scheduler_id}. Cannot determine From number.`);
                    throw new Error(`Organization ID missing for scheduled call ${record.scheduler_id}.`);
                }
                try {
                    fromNumber = await getMatchingDID(leadObject.phone_number, record.organization_id);
                    if (fromNumber) {
                        logInfo('SCHEDULER', `Using local presence DID ${fromNumber} for org ${record.organization_id}, call ${record.scheduler_id}.`);
                    } else {
                        logWarn('SCHEDULER', `No specific DID found by getMatchingDID for org ${record.organization_id}, call ${record.scheduler_id} to ${leadObject.phone_number}. Call may fail or use subaccount default.`);
                        // If a fallback is absolutely required and defined (e.g. a default number for the org, not a global one)
                        // fromNumber = await getOrganizationDefaultNumber(record.organization_id);
                        // For now, proceeding with null if no specific DID, Twilio will handle based on subaccount config.
                        // Or, throw an error to prevent calling without a known good From number:
                        // throw new Error(`Could not determine a valid Caller ID for organization ${record.organization_id} to call ${leadObject.phone_number}.`);
                    }
                } catch (didError) {
                    logError('SCHEDULER', `Error fetching matching DID for org ${record.organization_id}, call ${record.scheduler_id}: ${didError.message}. Call may fail.`);
                    // Potentially throw error here if a From number is critical
                }
                
                if (!fromNumber) {
                    // This is a critical issue if calls must have a specific From number from our pool.
                    logError('SCHEDULER', `CRITICAL: No From number determined for org ${record.organization_id}, scheduled call ${record.scheduler_id} to ${leadObject.phone_number}. Aborting this call attempt.`);
                    throw new Error(`No valid Caller ID determined for scheduled call ${record.scheduler_id}.`);
                }

                // 6. Create temp call details BEFORE Twilio call (race condition fix)
                const tempCallDetails = {
                    organization_id: record.organization_id,
                    ultravox_call_id: ultravoxCallId,
                    from_did: fromNumber,
                    to_number: leadObject.phone_number,
                    scheduler_id: record.scheduler_id,
                    transfer_mode: 'softphone',
                    transfer_number: null,
                    expires_at: new Date(Date.now() + 30 * 60 * 1000).toISOString() // 30 minutes
                };
                
                const { data: tempRecord, error: tempError } = await supabase
                    .from('temp_call_details')
                    .insert(tempCallDetails)
                    .select('id')
                    .single();
                
                if (tempError) {
                    logError('SCHEDULER', `Error creating temp call details for scheduled call ${record.scheduler_id}:`, tempError);
                    throw new Error(`Failed to prepare call details: ${tempError.message}`);
                }
                
                logInfo('SCHEDULER', `Temp call details created with id ${tempRecord.id} for scheduled call ${record.scheduler_id}`);
                
                // 7. Initiate Twilio Call
                logInfo('SCHEDULER', `Initiating Twilio call to ${leadObject.phone_number} from ${fromNumber} for org ${record.organization_id}, schedule ${record.scheduler_id}...`);
                const twilioClient = await getTwilioClientForOrganization(record.organization_id);
                if (!twilioClient) {
                    logError('SCHEDULER', `Failed to get Twilio client for organization ${record.organization_id}. Cannot make call.`);
                    throw new Error(`Failed to get Twilio client for organization ${record.organization_id}.`);
                }
                const call = await twilioClient.calls.create({
                    to: leadObject.phone_number,
                    from: fromNumber,
                    timeout: 60, // Maximum ring time: 60 seconds before call is terminated
                    twiml: twimlString,
                    statusCallback: `${BASE_URL}/api/v1/call-status?temp_id=${tempRecord.id}`, // Include temp_id for webhook lookup
                    statusCallbackEvent: ['initiated', 'ringing', 'answered', 'completed'],
                    statusCallbackMethod: 'POST',
                    // Enable Synchronous AMD to avoid Ultravox costs for voicemail
                    machineDetection: 'Enable',
                    asyncAmd: 'false', // Synchronous - blocks until detection complete
                    machineDetectionTimeout: 5000, // 5 seconds max detection time
                    machineDetectionSpeechThreshold: 1000, // Minimum allowed value (1000ms) - detects humans with shorter greetings
                    machineDetectionSpeechEndThreshold: 1200, // Time of silence after speech to consider end of greeting
                    machineDetectionSilenceTimeout: 3000, // Increased from 2000ms - more time before considering it a machine
                });
                logInfo('SCHEDULER', `Twilio call initiated for ${record.scheduler_id}. SID: ${call.sid}`);

                // 7. Add to Call Tracker with default transfer settings
                // For scheduled calls, use default transfer settings (softphone mode)
                // These can be overridden later when transfer is initiated
                const transferSettings = {
                    transfer_mode: 'softphone',
                    transfer_number: null
                };

                await callTracker.addCall(
                    call.sid,
                    leadObject.phone_number,
                    joinUrl,
                    leadObject, // Pass the mapped lead object (which includes organization_id)
                    ultravoxCallId,
                    record.organization_id, // Explicitly pass organization_id to addCall
                    transferSettings // Pass default transfer settings
                );
                logInfo('SCHEDULER', `Call ${call.sid} added to tracker for org ${record.organization_id}, scheduled call ${record.scheduler_id}.`);

            } catch (err) {
                processingError = err; // Store error to handle after loop iteration
                logError('SCHEDULER', `Error processing scheduled call ${record.scheduler_id}:`, err);

                // Attempt to mark as failed in DB
                try {
                    const { error: failError } = await supabase
                        .from('ai_scheduler')
                        .update({ status: 'failed', failure_reason: err.message || 'Unknown processing error' })
                        .eq('scheduler_id', record.scheduler_id);
                    if (failError) {
                        logError('SCHEDULER', `Failed to mark call ${record.scheduler_id} as failed in DB:`, failError);
                    } else {
                        logWarn('SCHEDULER', `Marked call ${record.scheduler_id} as failed due to processing error.`);
                    }
                } catch (dbFailError) {
                     logError('SCHEDULER', `Critical error trying to mark call ${record.scheduler_id} as failed:`, dbFailError);
                }
            }
            // Optional: Add a small delay between processing calls if needed
            // await new Promise(resolve => setTimeout(resolve, 500));
        }

    } catch (outerError) {
        logError('SCHEDULER', 'Critical error in checkAndProcessScheduledCalls loop:', outerError);
    }
}

// --- Initialization ---

/**
 * Starts the scheduler processor interval.
 */
export function initializeSchedulerProcessor() {
    if (intervalId) {
        logWarn('SCHEDULER', 'Scheduler processor already initialized.');
        return;
    }
    logInfo('SCHEDULER', `Initializing scheduler processor. Checking every ${CHECK_INTERVAL_MS / 1000} seconds.`);

    // Run once immediately on startup, then set interval
    checkAndProcessScheduledCalls();
    intervalId = setInterval(checkAndProcessScheduledCalls, CHECK_INTERVAL_MS);

    logInfo('SCHEDULER', 'Scheduler processor started.');
}

/**
 * Stops the scheduler processor interval.
 */
export function stopSchedulerProcessor() {
    if (intervalId) {
        clearInterval(intervalId);
        intervalId = null;
        logInfo('SCHEDULER', 'Scheduler processor stopped.');
    } else {
        logWarn('SCHEDULER', 'Scheduler processor was not running.');
    }
}

// Optional: Handle graceful shutdown
process.on('SIGTERM', stopSchedulerProcessor);
process.on('SIGINT', stopSchedulerProcessor);