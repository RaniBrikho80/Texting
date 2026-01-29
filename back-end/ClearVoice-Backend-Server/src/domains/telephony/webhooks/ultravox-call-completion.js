import { createClient } from '@supabase/supabase-js';
import { logInfo, logError, logDebug, logWarn } from '../../../../logger.js';
import { getUltravoxCallTranscript } from '../services/ultravox.js';
import CallRecordingService from '../services/CallRecordingService.js';
import billingService from '../../billing/services/BillingService.js';
import crypto from 'crypto';
import { analyzeTranscriptWithAI } from '../../analytics/services/ai-transcript-analyzer.js';
import activeCallsSocketEmitter from '../services/ActiveCallsSocketEmitter.js';
import SalesforceRecordingAttachmentService from '../../integrations/services/SalesforceRecordingAttachmentService.js';
import { organizationAlertService } from '../../notifications/services/OrganizationAlertService.js';

const supabase = createClient(
    process.env.SUPABASE_URL,
    process.env.SUPABASE_SERVICE_ROLE_KEY
);

/**
 * Parse Ultravox billedDuration format to seconds
 * Ultravox bills in 6-second increments and provides duration in formats like:
 * - "24s" (24 seconds)
 * - "1m36s" (1 minute 36 seconds)
 * - "2m" (2 minutes)
 * @param {string} billedDuration - Duration string from Ultravox (e.g., "24s", "1m36s")
 * @returns {number} Duration in seconds
 */
function parseUltravoxBilledDuration(billedDuration) {
    if (!billedDuration) {
        return 0;
    }
    
    let totalSeconds = 0;
    const durationStr = billedDuration.toString().trim();
    
    // Match minutes (e.g., "1m" or "2m")
    const minutesMatch = durationStr.match(/(\d+)m/);
    if (minutesMatch) {
        totalSeconds += parseInt(minutesMatch[1]) * 60;
    }
    
    // Match seconds (e.g., "24s" or "36s")
    const secondsMatch = durationStr.match(/(\d+)s/);
    if (secondsMatch) {
        totalSeconds += parseInt(secondsMatch[1]);
    }
    
    return totalSeconds;
}

/**
 * Handle Ultravox call completion webhook
 * This is called when an Ultravox AI call ends
 */
export async function handleUltravoxCallCompletion(req, res) {
    const startTime = Date.now();
    
    // === CHECK FOR DEV WEBHOOK FORWARDING ===
    // If this request is forwarded from production, validate and process it
    const { validateDevWebhookRequest } = await import('../../../shared/middleware/dev-webhook-router.js');
    
    if (req.headers['x-forwarded-from'] === 'production') {
        const isValid = validateDevWebhookRequest(req);
        if (!isValid) {
            logError('UltravoxWebhook', '[DevWebhook] Invalid dev webhook forwarding request - authentication failed');
            return res.status(401).json({ error: 'Unauthorized: Authentication required.' });
        }
        logInfo('UltravoxWebhook', '[DevWebhook] ✅ Valid dev webhook request from production - processing webhook');
    }
    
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
            .select('id, metadata, organization_id, call_sid, campaign_id, lead_id, from_number, to_number')
            .eq('ultravox_call_id', ultravoxCallId)
            .single();
        
        if (callLookupError || !existingCall) {
            logError('UltravoxWebhook', `Call not found in database: ${ultravoxCallId}`);
            return res.status(404).json({ error: 'Call not found' });
        }
        
        const organizationId = existingCall.organization_id;
        const twilioCallSid = existingCall.call_sid;
        const metadata = existingCall.metadata || {};
        
        // 🔍 DEBUG: Log full metadata for troubleshooting
        logInfo('UltravoxWebhook', `[DEBUG] Full metadata for call ${ultravoxCallId}:`, {
            metadata_campaign_id: metadata.campaign_id,
            call_table_campaign_id: existingCall.campaign_id,
            service_type: metadata.service_type,
            call_type: metadata.call_type,
            metadata_keys: Object.keys(metadata)
        });

        // === DEVELOPMENT ROUTING CHECK ===
        // Import the dev webhook router
        const { isDevOrganization, forwardToDevBackend, logRoutingDecision } = await import('../../../shared/middleware/dev-webhook-router.js');
        
        // Check if this is the development organization
        if (isDevOrganization(organizationId)) {
            logRoutingDecision(organizationId, '/api/v1/webhooks/ultravox/call-ended', true);
            
            try {
                // Forward to development backend
                const devResponse = await forwardToDevBackend(req, '/api/v1/webhooks/ultravox/call-ended');
                
                // Return the dev backend's response
                return res.status(devResponse.status).json(devResponse.data);
            } catch (error) {
                logError('UltravoxWebhook', `Failed to route to dev backend for call ${ultravoxCallId}`, {
                    error: error.message,
                    organizationId
                });
                
                // Fallback to production processing if dev backend is down
                logWarn('UltravoxWebhook', `Falling back to production processing for dev org call ${ultravoxCallId}`);
            }
        } else {
            logRoutingDecision(organizationId, '/api/v1/webhooks/ultravox/call-ended', false);
        }
        
        // Use Ultravox's official billedDuration (in 6-second increments)
        // This ensures we bill exactly what Ultravox charges
        const billedDurationStr = callData.billedDuration;
        let durationSeconds = parseUltravoxBilledDuration(billedDurationStr);
        
        // Fallback to timestamp calculation if billedDuration is not available
        if (!durationSeconds || durationSeconds === 0) {
            const startTime = new Date(callData.joined || callData.created);
            const endTime = new Date(callData.ended);
            durationSeconds = Math.floor((endTime - startTime) / 1000);
            logWarn('UltravoxWebhook', `No billedDuration found for call ${ultravoxCallId}, using calculated duration: ${durationSeconds}s`);
        } else {
            logInfo('UltravoxWebhook', `Using Ultravox billedDuration: ${billedDurationStr} (${durationSeconds}s) for call ${ultravoxCallId}`);
        }
        
        const callStartTime = callData.created;
        const callEndTime = callData.ended;
        const status = 'completed';
        // Support both snake_case and camelCase from metadata, with fallback to calls table
        const phone_number = metadata.phoneNumber || metadata.phone_number || existingCall.from_number || null;
        const called_number = existingCall.to_number || null;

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
            .select('id, name, organization_type, billing_model, enterprise_billing_config')
            .eq('id', organizationId)
            .single();

        if (orgError || !organization) {
            logError('UltravoxWebhook', `Failed to fetch organization: ${orgError?.message}`);
            return res.status(404).json({ error: 'Organization not found' });
        }

        const isEnterprise = organization.billing_model === 'enterprise';
        const serviceType = metadata.service_type || 'receptionist';
        // FIX: Check existingCall.campaign_id (database column) instead of metadata.campaign_id
        const isCampaignCall = !!existingCall.campaign_id;
        
        // 🔍 DEBUG: Log campaign call detection
        logInfo('UltravoxWebhook', `[DEBUG] Campaign call check for ${ultravoxCallId}:`, {
            isCampaignCall,
            campaign_id_from_table: existingCall.campaign_id,
            campaign_id_from_metadata: metadata.campaign_id,
            campaign_id_type: typeof existingCall.campaign_id,
            will_skip_receptionist_insert: isCampaignCall
        });
        
        // Determine if call is legitimate (minimum 6 seconds for billing)
        const isLegitimate = durationSeconds >= 6;
        
        // Log the call event to receptionist_call_events ONLY for receptionist calls
        // Campaign calls should not be logged in receptionist_call_events
        if (!isCampaignCall) {
            logInfo('UltravoxWebhook', `[DEBUG] ✅ INSERTING into receptionist_call_events for call ${ultravoxCallId} (NOT a campaign call)`);
            const callEventData = {
                organization_id: organizationId,
                ultravox_call_id: ultravoxCallId,
                twilio_call_sid: twilioCallSid,
                caller_phone_number: phone_number || 'unknown', // Required field, use 'unknown' if null
                called_phone_number: called_number || 'unknown', // Required field, use 'unknown' if null
                phone_number: phone_number,
                call_start_time: callStartTime || new Date().toISOString(),
                call_end_time: callEndTime || new Date().toISOString(),
                call_duration_seconds: durationSeconds,
                is_legitimate_call: isLegitimate,
                validation_status: isLegitimate ? 'validated' : 'spam',
                call_category: isLegitimate ? 'business' : 'spam',
                legitimacy_confidence: isLegitimate ? 0.95 : 0.10,
                billing_notes: isEnterprise ? 'enterprise_per_minute_billing' : 'subscription_billing'
            };

            const { data: callEvent, error: eventError } = await supabase
                .from('receptionist_call_events')
                .insert(callEventData)
                .select()
                .single();

            if (eventError) {
                logError('UltravoxWebhook', `Failed to log call event: ${eventError.message}`, {
                    error_code: eventError.code,
                    error_details: eventError.details,
                    constraint: eventError.constraint,
                    hint: eventError.hint
                });
                // Continue processing even if logging fails
            } else {
                logInfo('UltravoxWebhook', `[DEBUG] ✅ Successfully inserted into receptionist_call_events`);
            }
        } else {
            logInfo('UltravoxWebhook', `[DEBUG] ⏭️ SKIPPING receptionist_call_events insert for campaign call ${ultravoxCallId} (campaign_id: ${existingCall.campaign_id})`);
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
                // Calculate billing amount (itemized: Ultravox $0.25/min + Twilio $0.025/min + connection $0.01)
                const billedMinutes = Math.ceil(durationSeconds / 60);
                // Note: Actual billing uses itemized usage_records, this is just for logging
                const estimatedChargeCents = Math.round(billedMinutes * 27.5) + 1; // $0.275/min + $0.01 connection
                const estimatedChargeDollars = (estimatedChargeCents / 100).toFixed(2);
                
                logInfo('UltravoxWebhook', 
                    `Enterprise billing recorded: ${billedMinutes} minutes ~ $${estimatedChargeDollars} ` +
                    `for call ${ultravoxCallId} (actual charges in usage_records)`
                );
            }
        } else if (!isEnterprise) {
            // For non-enterprise (subscription-based), update quota in organization_receptionist_quotas
            logInfo('UltravoxWebhook', `Processing subscription usage for organization ${organizationId}`);
            
            // Update organization quota using the existing update_quota_usage RPC function
            // This increments legitimate_calls_used and total_calls_processed in organization_receptionist_quotas
            const { data: quotaResult, error: quotaError } = await supabase.rpc('update_quota_usage', {
                p_organization_id: organizationId,
                p_is_legitimate: isLegitimate,
                p_overage_charge_cents: 0 // Overage calculated separately when needed
            });

            if (quotaError) {
                logError('UltravoxWebhook', `Failed to update quota usage: ${quotaError.message}`);
            } else {
                logInfo('UltravoxWebhook', `Updated quota for organization ${organizationId}: isLegitimate=${isLegitimate}`, {
                    quotaResult
                });
            }
            
            // Also update the calls_used_this_period counter on organization_subscriptions for display
            // This keeps the subscription record in sync with actual usage
            if (isLegitimate) {
                // First get current value, then increment (Supabase doesn't support inline increment)
                const { data: currentSub } = await supabase
                    .from('organization_subscriptions')
                    .select('id, calls_used_this_period')
                    .eq('organization_id', organizationId)
                    .eq('status', 'active')
                    .single();
                
                if (currentSub) {
                    const newCount = (currentSub.calls_used_this_period || 0) + 1;
                    const { error: subUpdateError } = await supabase
                        .from('organization_subscriptions')
                        .update({
                            calls_used_this_period: newCount,
                            updated_at: new Date().toISOString()
                        })
                        .eq('id', currentSub.id);
                    
                    if (subUpdateError) {
                        // Log but don't fail - the quota table is authoritative
                        logWarn('UltravoxWebhook', `Could not update subscription calls_used_this_period: ${subUpdateError.message}`);
                    } else {
                        logDebug('UltravoxWebhook', `Updated calls_used_this_period to ${newCount} for subscription ${currentSub.id}`);
                    }
                }
            }
        }

        // ============================================================================
        // NEW COMPREHENSIVE BILLING SYSTEM
        // ============================================================================
        await handleComprehensiveBilling(existingCall, durationSeconds, organizationId, ultravoxCallId);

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
        
        // === INTENT ANALYSIS FOR CAMPAIGN CALLS ===
        // Analyze intent for campaign calls with sufficient duration and summary/transcript
        if (metadata?.campaign_id && durationSeconds >= 30) {
            try {
                // Prefer full transcript over summary for better analysis quality
                // Only use summary if it's substantial enough (>=20 chars) and transcript is unavailable
                let textToAnalyze = '';
                if (fullTranscript && fullTranscript.trim().length >= 20) {
                    textToAnalyze = fullTranscript;
                } else if (shortSummary && shortSummary.trim().length >= 20) {
                    textToAnalyze = shortSummary;
                }
                
                if (textToAnalyze) {
                    logInfo('UltravoxWebhook', `Analyzing intent for campaign call ${ultravoxCallId}`);
                    
                    const transcriptAnalysisService = await import('../../analytics/services/TranscriptAnalysisService.js');
                    const analysis = await transcriptAnalysisService.default.analyzeIntent(textToAnalyze, 'campaign');
                    
                    // Update the calls table with intent analysis result
                    const { error: intentUpdateError } = await supabase
                        .from('calls')
                        .update({ 
                            intent_identified: analysis.intent_identified
                        })
                        .eq('ultravox_call_id', ultravoxCallId)
                        .eq('organization_id', organizationId);
                    
                    if (intentUpdateError) {
                        logError('UltravoxWebhook', `Failed to update intent_identified: ${intentUpdateError.message}`);
                    } else {
                        logInfo('UltravoxWebhook', 
                            `Intent analysis complete for ${ultravoxCallId}: ${analysis.intent_identified ? 'DETECTED' : 'NOT DETECTED'} ` +
                            `(confidence: ${analysis.intent_confidence}%) - ${analysis.reasoning}`
                        );
                    }
                } else {
                    // Mark as false if no summary/transcript available
                    await supabase
                        .from('calls')
                        .update({ intent_identified: false })
                        .eq('ultravox_call_id', ultravoxCallId)
                        .eq('organization_id', organizationId);
                    
                    logDebug('UltravoxWebhook', `No summary/transcript for campaign call ${ultravoxCallId}, marking intent as false`);
                }
            } catch (intentError) {
                logError('UltravoxWebhook', `Failed to analyze intent for call ${ultravoxCallId}: ${intentError.message}`);
                // Don't fail the entire webhook if intent analysis fails
            }
        }
        
        // === POTENTIAL DEAL DETECTION FOR CAMPAIGN CALLS ===
        // Automatically analyze campaign calls to detect sales opportunities
        
        // FIX: Use existingCall.campaign_id (database column) instead of metadata.campaign_id
        const campaignId = existingCall.campaign_id;
        
        // 🔍 DEBUG: Log potential deal detection entry conditions
        logInfo('UltravoxWebhook', `[DEBUG] Potential deal detection check for ${ultravoxCallId}:`, {
            has_campaign_id: !!campaignId,
            campaign_id_value: campaignId,
            duration_seconds: durationSeconds,
            meets_duration_threshold: durationSeconds >= 30,
            will_enter_detection_block: !!(campaignId && durationSeconds >= 30)
        });
        
        if (campaignId && durationSeconds >= 30) {
            logInfo('UltravoxWebhook', `[DEBUG] 🚀 ENTERING potential deal detection block for campaign call ${ultravoxCallId}`);
            
            try {
                // Prefer full transcript over summary for better analysis quality
                let textToAnalyze = '';
                if (fullTranscript && fullTranscript.trim().length >= 20) {
                    textToAnalyze = fullTranscript;
                } else if (shortSummary && shortSummary.trim().length >= 20) {
                    textToAnalyze = shortSummary;
                }
                
                logInfo('UltravoxWebhook', `[DEBUG] Text analysis check:`, {
                    fullTranscript_length: fullTranscript?.length || 0,
                    shortSummary_length: shortSummary?.length || 0,
                    textToAnalyze_length: textToAnalyze.length,
                    will_analyze: textToAnalyze.length > 0
                });
                
                if (textToAnalyze) {
                    logInfo('UltravoxWebhook', `[DEBUG] 🎯 ANALYZING potential deal for campaign call ${ultravoxCallId}`);
                    
                    // Get campaign details for Meta-AI prompt generation
                    const { data: campaign } = await supabase
                        .from('campaigns')
                        .select('id, name, prompt_id')
                        .eq('id', campaignId)
                        .single();
                    
                    logInfo('UltravoxWebhook', `[DEBUG] Fetched campaign data:`, {
                        campaign_id: campaign?.id,
                        campaign_name: campaign?.name,
                        prompt_id: campaign?.prompt_id
                    });
                    
                    // Run AI analysis with campaign-specific Meta-AI prompt
                    logInfo('UltravoxWebhook', `[DEBUG] 🤖 Calling analyzeTranscriptWithAI for ${ultravoxCallId}...`);
                    
                    const dealAnalysis = await analyzeTranscriptWithAI(
                        organizationId,
                        textToAnalyze,
                        campaign?.prompt_id || campaignId,
                        campaign?.prompt_id,
                        ultravoxCallId
                    );
                    
                    // Log the complete AI analysis result for debugging
                    logInfo('UltravoxWebhook', `[DEBUG] 🤖 AI Analysis result for ${ultravoxCallId}:`, {
                        potentialDeal: dealAnalysis.potentialDeal,
                        confidence: dealAnalysis.confidence,
                        dealValue: dealAnalysis.dealValue,
                        urgency: dealAnalysis.urgency,
                        reasoning: dealAnalysis.reasoning,
                        painPoints: dealAnalysis.painPoints?.slice(0, 3),
                        nextSteps: dealAnalysis.nextSteps?.slice(0, 3)
                    });
                    
                    // If AI detected a potential deal, create record in database
                    if (dealAnalysis.potentialDeal) {
                        // FIX: For campaign calls (outbound), use called_number (to_number) which is the lead's phone
                        // not phone_number (from_number) which is Lojiq's outbound DID
                        const leadPhoneNumber = called_number || metadata.phone_number || phone_number;
                        
                        // === FETCH FULL LEAD INFORMATION ===
                        // Get lead details from leads table using the lead_id from the call record
                        // If lead_id is not available, fallback to matching by phone number
                        let leadData = null;
                        if (existingCall.lead_id) {
                            const { data: lead, error: leadError } = await supabase
                                .from('leads')
                                .select('id, full_name, first_name, last_name, email, phone_number, property_address, city, state, postal_code, credit_score, annual_income')
                                .eq('id', existingCall.lead_id)
                                .single();
                            
                            if (!leadError && lead) {
                                leadData = lead;
                                logInfo('UltravoxWebhook', `[Deal] Fetched full lead data for lead_id ${existingCall.lead_id}:`, {
                                    has_email: !!lead.email,
                                    has_address: !!lead.property_address,
                                    has_city: !!lead.city,
                                    has_state: !!lead.state
                                });
                            } else {
                                logWarn('UltravoxWebhook', `[Deal] Could not fetch lead data for lead_id ${existingCall.lead_id}: ${leadError?.message}`);
                            }
                        }
                        
                        // === FALLBACK: Match lead by phone number if lead_id lookup failed ===
                        // This handles cases where call record wasn't properly linked to lead
                        if (!leadData && leadPhoneNumber && campaignId) {
                            logInfo('UltravoxWebhook', `[Deal] No lead_id available, attempting phone number match for ${leadPhoneNumber} in campaign ${campaignId}`);
                            
                            // Normalize phone number for matching (remove non-digits, handle +1 prefix)
                            const normalizedPhone = leadPhoneNumber.replace(/\D/g, '').replace(/^1/, '');
                            
                            const { data: matchedLead, error: phoneMatchError } = await supabase
                                .from('leads')
                                .select('id, full_name, email_address, phone_number, property_address, city, state, postal_code, credit_score, annual_income')
                                .eq('campaign_id', campaignId)
                                .or(`phone_number.ilike.%${normalizedPhone},phone_number.ilike.%${leadPhoneNumber}`)
                                .limit(1)
                                .single();
                            
                            if (!phoneMatchError && matchedLead) {
                                leadData = matchedLead;
                                logInfo('UltravoxWebhook', `[Deal] ✅ Found lead by phone number match:`, {
                                    lead_id: matchedLead.id,
                                    has_name: !!(matchedLead.first_name || matchedLead.full_name),
                                    has_email: !!matchedLead.email
                                });
                            } else {
                                logWarn('UltravoxWebhook', `[Deal] Could not find lead by phone number ${leadPhoneNumber}: ${phoneMatchError?.message || 'No match found'}`);
                            }
                        }
                        
                        // Construct lead name from available data
                        // Priority: full_name from DB lookup > call metadata > defaults
                        let leadName = 'Valued Customer';
                        if (leadData?.full_name) {
                            leadName = leadData.full_name;
                        } else if (metadata.full_name) {
                            // FIX: Check metadata.full_name - this is what transfers.js actually stores
                            leadName = metadata.full_name;
                            logInfo('UltravoxWebhook', `[Deal] Using lead name from call metadata.full_name: ${leadName}`);
                        } else if (metadata.lead_name) {
                            leadName = metadata.lead_name;
                        } else if (metadata.contact_name) {
                            leadName = metadata.contact_name;
                        }
                        
                        // Log what we're using for debugging
                        if (leadName === 'Valued Customer') {
                            logWarn('UltravoxWebhook', `[Deal] Could not find lead name, using default. Available metadata keys: ${Object.keys(metadata).join(', ')}`);
                        }
                        
                        const dealRecord = {
                            organization_id: organizationId,
                            campaign_id: campaignId,
                            campaign_name: campaign?.name || metadata.campaign_name || 'Unknown Campaign',
                            ultravox_call_id: ultravoxCallId,
                            call_datetime: callStartTime || new Date().toISOString(),
                            phone_number: leadPhoneNumber,
                            lead_name: leadName,
                            call_length_seconds: durationSeconds,
                            transcript: textToAnalyze,
                            ai_confidence: dealAnalysis.confidence || 50,
                            deal_value: dealAnalysis.dealValue || 'medium',
                            urgency: dealAnalysis.urgency || 'none',
                            pain_points: dealAnalysis.painPoints || [],
                            next_steps: dealAnalysis.nextSteps || [],
                            custom_fields: dealAnalysis.customFields || {},
                            meta_ai_used: true,
                            deal_stage: 'new',
                            contacted: false,
                            discarded: false,
                            // === ENHANCED LEAD INFORMATION ===
                            lead_id: existingCall.lead_id || null,
                            lead_email: leadData?.email_address || leadData?.email || null,
                            lead_address: leadData?.property_address || null,
                            lead_city: leadData?.city || null,
                            lead_state: leadData?.state || null,
                            lead_postal_code: leadData?.postal_code || null,
                            lead_first_name: null, // leads table uses full_name column instead
                            lead_last_name: null, // leads table uses full_name column instead  
                            lead_credit_score: leadData?.credit_score || null,
                            lead_annual_income: leadData?.annual_income || null,
                            // === ACTION REQUEST FLAGS ===
                            requested_text: dealAnalysis.requestedText || false,
                            requested_email: dealAnalysis.requestedEmail || false,
                            requested_callback: dealAnalysis.requestedCallback || false
                        };
                        
                        const { data: insertedDeal, error: dealInsertError } = await supabase
                            .from('potential_deals')
                            .insert(dealRecord)
                            .select()
                            .single();
                        
                        if (dealInsertError) {
                            logError('UltravoxWebhook', `Failed to create potential deal record: ${dealInsertError.message}`);
                        } else {
                            logInfo('UltravoxWebhook', 
                                `✅ POTENTIAL DEAL DETECTED for call ${ultravoxCallId}:\n` +
                                `   Campaign: ${campaign?.name || 'Unknown'}\n` +
                                `   Phone: ${leadPhoneNumber}\n` +
                                `   Lead: ${leadName}\n` +
                                `   Email: ${leadData?.email || 'N/A'}\n` +
                                `   Address: ${leadData?.property_address || 'N/A'}, ${leadData?.city || ''} ${leadData?.state || ''}\n` +
                                `   Confidence: ${dealAnalysis.confidence}%\n` +
                                `   Deal Value: ${dealAnalysis.dealValue}\n` +
                                `   Urgency: ${dealAnalysis.urgency}\n` +
                                `   Reasoning: ${dealAnalysis.reasoning}\n` +
                                `   Deal ID: ${insertedDeal.id}`
                            );
                            
                            // === SET INTENT_IDENTIFIED ON CALL RECORD ===
                            // When Meta-AI detects a potential deal, mark intent_identified=true on the call
                            // This ties the Intent Identified KPI metric directly to deal detection
                            const { error: intentUpdateError } = await supabase
                                .from('calls')
                                .update({ intent_identified: true })
                                .eq('ultravox_call_id', ultravoxCallId);
                            
                            if (intentUpdateError) {
                                logError('UltravoxWebhook', `Failed to set intent_identified=true for call ${ultravoxCallId}: ${intentUpdateError.message}`);
                            } else {
                                logInfo('UltravoxWebhook', `✅ Set intent_identified=true for call ${ultravoxCallId} (Meta-AI deal detection)`);
                            }
                            
                            // === TRIGGER POTENTIAL DEAL ALERT ===
                            try {
                                await organizationAlertService.sendAlert(organizationId, 'potential_deal', {
                                    leadName: leadName,
                                    campaignName: campaign?.name || 'Unknown Campaign',
                                    phoneNumber: leadPhoneNumber,
                                    dealValue: dealAnalysis.dealValue || 'medium',
                                    confidence: dealAnalysis.confidence || 50,
                                    dealId: insertedDeal.id
                                });
                            } catch (alertError) {
                                logWarn('UltravoxWebhook', `Failed to send potential deal alert: ${alertError.message}`);
                            }
                        }
                    } else {
                        // Log at INFO level so we can see why deals are being rejected
                        logInfo('UltravoxWebhook', 
                            `[DEBUG] ❌ No potential deal detected for call ${ultravoxCallId} ` +
                            `(confidence: ${dealAnalysis.confidence}%, reasoning: ${dealAnalysis.reasoning})`
                        );
                    }
                } else {
                    logInfo('UltravoxWebhook', `[DEBUG] ⚠️ No transcript/summary available for potential deal analysis on call ${ultravoxCallId}`);
                }
            } catch (dealDetectionError) {
                logError('UltravoxWebhook', `Failed to analyze potential deal for call ${ultravoxCallId}: ${dealDetectionError.message}`);
                // Don't fail the entire webhook if deal detection fails
            }
        } else {
            logInfo('UltravoxWebhook', `[DEBUG] ⏭️ SKIPPING potential deal detection for call ${ultravoxCallId}:`, {
                reason: !campaignId ? 'Not a campaign call' : 'Duration < 30 seconds',
                campaign_id: campaignId,
                duration: durationSeconds
            });
        }
        
        // === CAMPAIGN MILESTONE PROGRESS ALERTS ===
        // Check if campaign has crossed any milestone thresholds and send alerts
        if (campaignId) {
            try {
                // Get campaign stats to calculate progress
                const { data: campaignData } = await supabase
                    .from('campaigns')
                    .select('name, total_leads, last_milestone_progress')
                    .eq('id', campaignId)
                    .single();
                
                if (campaignData && campaignData.total_leads > 0) {
                    // Count leads with at least one attempt
                    const { count: contactedLeads } = await supabase
                        .from('leads')
                        .select('id', { count: 'exact', head: true })
                        .eq('campaign_id', campaignId)
                        .gt('campaign_attempts', 0);
                    
                    const currentProgress = Math.round((contactedLeads / campaignData.total_leads) * 100);
                    const previousProgress = campaignData.last_milestone_progress || 0;
                    
                    // Check for milestone crossings
                    if (currentProgress > previousProgress) {
                        await organizationAlertService.checkCampaignMilestoneAlert(
                            organizationId,
                            campaignId,
                            campaignData.name || 'Untitled Campaign',
                            previousProgress,
                            currentProgress
                        );
                        
                        // Update campaign's last milestone progress
                        await supabase
                            .from('campaigns')
                            .update({ last_milestone_progress: currentProgress })
                            .eq('id', campaignId);
                    }
                }
            } catch (progressError) {
                logWarn('UltravoxWebhook', `Failed to check campaign milestone alert: ${progressError.message}`);
            }
        }
        
        // === UNIVERSAL CONVERSATION MEMORY EXTRACTION ===
        // Extract conversation insights for all agent types
        if (fullTranscript && fullTranscript.length > 0) {
            try {
                const { ConversationMemoryService } = await import('../../document-collection/services/conversation-memory-service.js');
                
                // Determine call type and agent details
                const callerPhone = phone_number || metadata?.phone_number || existingCall.from_number;
                const contactName = metadata?.contact_name || metadata?.lead_name || null;
                // Use called_number with fallback to existingCall.to_number for reliable receptionist lookup
                const receivingNumber = called_number || existingCall.to_number;
                // For inbound receptionist calls, the caller's phone is stored in to_number
                const inboundCallerPhone = existingCall.to_number;
                
                // === RECEPTIONIST CALL MEMORY ===
                // For non-campaign calls (receptionist/inbound), check context_memory_enabled
                // Use inboundCallerPhone for receptionist calls since that's where the caller's number is stored
                const contactPhoneForMemory = callerPhone || inboundCallerPhone;
                if (!isCampaignCall && contactPhoneForMemory) {
                    const aiAgentId = metadata?.ai_agent_id || existingCall.metadata?.ai_agent_id;
                    logDebug('UltravoxWebhook', `Looking up receptionist config for memory extraction. aiAgentId: ${aiAgentId}, receivingNumber: ${receivingNumber}, organizationId: ${organizationId}`);
                    
                    let receptionistConfig = null;
                    
                    // Strategy 1: Look up via ai_agent_id from call metadata (most reliable)
                    if (aiAgentId) {
                        const { data: config } = await supabase
                            .from('receptionist_configs')
                            .select('id, agent_id, receptionist_name, context_memory_enabled')
                            .eq('agent_id', aiAgentId)
                            .single();
                        receptionistConfig = config;
                        if (config) logDebug('UltravoxWebhook', `Found receptionist via ai_agent_id: ${config.receptionist_name}`);
                    }
                    
                    // Strategy 2: Look up via phone_numbers table
                    if (!receptionistConfig && receivingNumber) {
                        const { data: phoneNumberRecord } = await supabase
                            .from('phone_numbers')
                            .select('id')
                            .eq('phone_number', receivingNumber)
                            .single();
                        
                        if (phoneNumberRecord) {
                            const { data: config } = await supabase
                                .from('receptionist_configs')
                                .select('id, agent_id, receptionist_name, context_memory_enabled')
                                .eq('phone_number_id', phoneNumberRecord.id)
                                .single();
                            receptionistConfig = config;
                            if (config) logDebug('UltravoxWebhook', `Found receptionist via phone_numbers table: ${config.receptionist_name}`);
                        }
                    }
                    
                    // Strategy 3: Look up via ai_agents.phone_number directly
                    if (!receptionistConfig && receivingNumber) {
                        const { data: agent } = await supabase
                            .from('ai_agents')
                            .select('agent_id, agent_name')
                            .eq('phone_number', receivingNumber)
                            .eq('agent_type', 'receptionist')
                            .single();
                        
                        if (agent) {
                            const { data: config } = await supabase
                                .from('receptionist_configs')
                                .select('id, agent_id, receptionist_name, context_memory_enabled')
                                .eq('agent_id', agent.agent_id)
                                .single();
                            receptionistConfig = config;
                            if (config) logDebug('UltravoxWebhook', `Found receptionist via ai_agents.phone_number: ${config.receptionist_name}`);
                        }
                    }
                    
                    // Strategy 4: Look up via organization (if org has only one receptionist with context memory enabled)
                    if (!receptionistConfig && organizationId) {
                        const { data: configs } = await supabase
                            .from('receptionist_configs')
                            .select('id, agent_id, receptionist_name, context_memory_enabled')
                            .eq('organization_id', organizationId)
                            .eq('context_memory_enabled', true);
                        
                        if (configs && configs.length === 1) {
                            receptionistConfig = configs[0];
                            logDebug('UltravoxWebhook', `Found single receptionist with context memory in org: ${receptionistConfig.receptionist_name}`);
                        } else if (configs && configs.length > 1) {
                            logDebug('UltravoxWebhook', `Multiple receptionists with context memory in org (${configs.length}), cannot determine which one to use`);
                        }
                    }
                    
                    if (receptionistConfig?.context_memory_enabled) {
                        logInfo('UltravoxWebhook', `🧠 Context memory ENABLED for receptionist ${receptionistConfig.receptionist_name}, extracting memory for contact: ${contactPhoneForMemory}`);
                        
                        // Use extractAndStore which handles AI extraction + storage properly
                        await ConversationMemoryService.extractAndStore({
                            organizationId,
                            agentType: 'receptionist',
                            agentId: receptionistConfig.agent_id || receptionistConfig.id,
                            agentName: receptionistConfig.receptionist_name,
                            contactPhone: contactPhoneForMemory,
                            contactName: contactName,
                            callId: ultravoxCallId,
                            twilioCallSid: twilioCallSid,
                            callDuration: durationSeconds,
                            callStatus: 'completed',
                            transcript: fullTranscript
                        });
                        
                        logInfo('UltravoxWebhook', `✅ Extracted and stored conversation memory for receptionist call ${ultravoxCallId} with contact ${contactPhoneForMemory}`);
                    } else if (receptionistConfig) {
                        logDebug('UltravoxWebhook', `Context memory disabled for receptionist ${receptionistConfig.receptionist_name}, skipping memory extraction`);
                    } else {
                        logDebug('UltravoxWebhook', `No receptionist config found for memory extraction`);
                    }
                }
                
                // === CAMPAIGN CALL MEMORY (DISABLED) ===
                // Memory storage for outbound campaign calls is disabled.
                // Outbound campaigns are typically high-volume, one-time interactions where 
                // storing memories adds unnecessary data without meaningful benefit.
                // Memory storage remains enabled for inbound calls (receptionists, custom agents)
                // where building relationship context across repeat interactions is valuable.
                // else if (isCampaignCall && callerPhone) { ... }
                
                // === DOCUMENT COLLECTION CALL MEMORY ===
                const callType = metadata?.call_type;
                if (callType === 'document_collection' && metadata?.document_request_id) {
                    const { ConversationMemoryExtractor } = await import('../../document-collection/services/conversation-memory-extractor.js');
                    
                    // Extract insights for document request updates
                    const insights = await ConversationMemoryExtractor.extractConversationInsights(
                        fullTranscript,
                        'document_collection',
                        organizationId
                    );
                    
                    // First get current count
                    const { data: currentDoc } = await supabase
                        .from('document_requests')
                        .select('conversation_count')
                        .eq('id', metadata.document_request_id)
                        .single();
                    
                    const { error: docUpdateError } = await supabase
                        .from('document_requests')
                        .update({
                            conversation_count: (currentDoc?.conversation_count || 0) + 1,
                            trust_level: insights.trustLevel,
                            last_conversation_summary: insights.conversationSummary,
                            last_ultravox_call_id: ultravoxCallId
                        })
                        .eq('id', metadata.document_request_id);
                    
                    if (docUpdateError) {
                        logError('UltravoxWebhook', `Failed to update document request: ${docUpdateError.message}`);
                    } else {
                        // Schedule smart follow-up based on conversation insights
                        try {
                            const { SmartFollowupScheduler } = await import('../../document-collection/services/smart-followup-scheduler.js');
                            const nextAction = await SmartFollowupScheduler.scheduleNextFollowup(
                                metadata.document_request_id,
                                insights
                            );
                            logInfo('UltravoxWebhook', `📅 Scheduled next followup: ${nextAction.reason} - ${nextAction.nextAttemptAt}`);
                        } catch (schedulerError) {
                            logError('UltravoxWebhook', `Failed to schedule followup: ${schedulerError.message}`);
                        }
                    }
                }
            } catch (memoryError) {
                logError('UltravoxWebhook', `Failed to extract conversation memory: ${memoryError.message}`);
                // Don't fail the entire webhook if memory extraction fails
            }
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

        // === SALESFORCE RECORDING ATTACHMENT: Enqueue async job to attach recording to SF ===
        // If this call has a Salesforce submission, enqueue a job to attach the recording
        try {
            // Check if there's a successful Salesforce submission for this call
            const { data: salesforceSubmission, error: sfSubmissionError } = await supabase
                .from('salesforce_submissions')
                .select('id, salesforce_record_id, salesforce_object_type, recording_attached_at, organization_id')
                .eq('ultravox_call_id', ultravoxCallId)
                .eq('submission_status', 'success')
                .not('salesforce_record_id', 'is', null)
                .is('recording_attached_at', null) // Only if recording not already attached
                .single();

            if (!sfSubmissionError && salesforceSubmission) {
                // Get recording URL from calls table
                const { data: callWithRecording } = await supabase
                    .from('calls')
                    .select('recording_url')
                    .eq('ultravox_call_id', ultravoxCallId)
                    .single();

                if (callWithRecording && callWithRecording.recording_url) {
                    // First, update salesforce_submissions with recording_url
                    await supabase
                        .from('salesforce_submissions')
                        .update({
                            recording_url: callWithRecording.recording_url
                        })
                        .eq('id', salesforceSubmission.id);

                    // Enqueue recording attachment job
                    const { error: enqueueError } = await supabase
                        .from('salesforce_retry_queue')
                        .insert({
                            salesforce_submission_id: salesforceSubmission.id,
                            job_type: 'recording_attachment',
                            payload: {
                                ultravox_call_id: ultravoxCallId,
                                recording_url: callWithRecording.recording_url,
                                salesforce_record_id: salesforceSubmission.salesforce_record_id,
                                object_type: salesforceSubmission.salesforce_object_type,
                                organization_id: salesforceSubmission.organization_id
                            },
                            next_retry_at: new Date().toISOString(), // Process immediately
                            queue_status: 'pending'
                        });

                    if (enqueueError) {
                        logError('UltravoxWebhook', `Failed to enqueue recording attachment job for call ${ultravoxCallId}`, {
                            error: enqueueError.message
                        });
                    } else {
                        logInfo('UltravoxWebhook', `✅ Enqueued Salesforce recording attachment job for call ${ultravoxCallId}`, {
                            submissionId: salesforceSubmission.id,
                            recordId: salesforceSubmission.salesforce_record_id
                        });
                    }
                }
            }
        } catch (sfRecordingError) {
            logError('UltravoxWebhook', `Error enqueueing Salesforce recording attachment: ${sfRecordingError.message}`);
            // Don't fail the webhook if recording attachment enqueueing fails
        }

        // NOTE: Vicidial webhook is sent during the transfer itself (in transfers.js), not here.
        // The transfer webhook fires immediately with lead data when the transfer happens.
        // AI summary may not be available at transfer time, and that's okay - lead data is the priority.
        
        // === SUPERCHARGE SMS: Send AI-generated SMS on voicemail ===
        // New feature: Automatically send AI-personalized SMS when calls go to voicemail
        try {
            const SuperChargeSMSService = (await import('../../texting/services/SuperChargeSMSService.js')).default;
            
            const superchargeResult = await SuperChargeSMSService.processCallOutcome(
                existingCall,
                fullTranscript,
                shortSummary,
                durationSeconds
            );
            
            if (superchargeResult.success) {
                logInfo('UltravoxWebhook', 
                    `✅ SuperCharge SMS sent for voicemail call ${ultravoxCallId} ` +
                    `(conversation: ${superchargeResult.conversationId}, message: ${superchargeResult.message?.substring(0, 50)}...)`
                );
            } else {
                logDebug('UltravoxWebhook', 
                    `SuperCharge SMS skipped for call ${ultravoxCallId}: ${superchargeResult.reason}`
                );
            }
        } catch (superchargeError) {
            logWarn('UltravoxWebhook', 
                `Failed to process SuperCharge SMS for call ${ultravoxCallId}: ${superchargeError.message}`
            );
            // Don't fail the entire webhook if SuperCharge SMS fails
        }

        // === VOICE-TO-TEXT INTEGRATION: Trigger SMS follow-up for voicemail/no-answer ===
        // Automatically send text message follow-up for campaign calls that went to voicemail or no-answer
        try {
            const { VoiceTextIntegrationService } = await import('../../texting/index.js');
            
            const voiceTextResult = await VoiceTextIntegrationService.processCallOutcome(
                existingCall,
                fullTranscript,
                shortSummary,
                durationSeconds
            );
            
            if (voiceTextResult.success) {
                logInfo('UltravoxWebhook', 
                    `✅ Voice-to-text follow-up triggered for call ${ultravoxCallId} ` +
                    `(conversation: ${voiceTextResult.conversationId}, scheduled: ${voiceTextResult.scheduledAt})`
                );
            } else {
                logDebug('UltravoxWebhook', 
                    `Voice-to-text follow-up skipped for call ${ultravoxCallId}: ${voiceTextResult.reason}`
                );
            }
        } catch (voiceTextError) {
            logWarn('UltravoxWebhook', 
                `Failed to process voice-to-text integration for call ${ultravoxCallId}: ${voiceTextError.message}`
            );
            // Don't fail the entire webhook if voice-text integration fails
        }

        // === CALL REQUEST COMPLETION: Mark interested-reply call requests as completed ===
        // If this call was triggered by an interested text reply, mark the request as completed
        try {
            const { data: callRequest } = await supabase
                .from('autodialer_call_requests')
                .select('id, status')
                .eq('call_id', existingCall.id)
                .maybeSingle();

            if (callRequest && callRequest.status === 'processing') {
                await supabase
                    .from('autodialer_call_requests')
                    .update({ 
                        status: 'completed',
                        processed_at: new Date().toISOString()
                    })
                    .eq('id', callRequest.id);

                logInfo('UltravoxWebhook', 
                    `✅ Marked call request ${callRequest.id} as completed for call ${ultravoxCallId}`
                );
            }
        } catch (callRequestError) {
            logWarn('UltravoxWebhook', 
                `Failed to update call request completion status for call ${ultravoxCallId}: ${callRequestError.message}`
            );
            // Don't fail the entire webhook if call request update fails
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

/**
 * Handle comprehensive billing for Twilio + Ultravox
 * Supports multi-session AI-to-AI transfers
 */
async function handleComprehensiveBilling(call, ultravoxDurationSeconds, organizationId, ultravoxCallId) {
    
    try {
        logInfo('ComprehensiveBilling', `Processing billing for call ${call.call_sid}, Ultravox ${ultravoxCallId}`);
        
        // Get current billing status
        const { data: currentCall, error: fetchError } = await supabase
            .from('calls')
            .select('billing_status, billing_metadata, twilio_cost_cents, ultravox_sessions_billed, duration, campaign_id, created_at, ended_at, call_sid')
            .eq('id', call.id)
            .single();
        
        if (fetchError) {
            logError('ComprehensiveBilling', `Failed to fetch call: ${fetchError.message}`);
            return;
        }
        
        // Prevent double-billing
        if (currentCall.billing_status === 'fully_billed') {
            logInfo('ComprehensiveBilling', `Call ${call.call_sid} already fully billed, skipping`);
            return;
        }
        
        const billingMetadata = currentCall.billing_metadata || {};
        const twilioAlreadyBilled = currentCall.billing_status === 'twilio_only';
        const ultravoxSessionsAlreadyBilled = currentCall.ultravox_sessions_billed || 0;
        
        // Calculate Twilio duration from call record
        const twilioDurationSeconds = currentCall.duration || 0;
        
        let twilioChargeCents = 0;
        let connectionFeeCents = 0;
        let ultravoxChargeCents = 0;
        let totalChargeCents = 0;
        
        // Bill Twilio if not already billed
        if (!twilioAlreadyBilled && twilioDurationSeconds > 0) {
            logInfo('ComprehensiveBilling', `Billing Twilio for ${twilioDurationSeconds}s`);
            
            const twilioResult = await billingService.recordTwilioUsage(
                organizationId,
                twilioDurationSeconds,
                {
                    call_id: call.id,
                    call_sid: currentCall.call_sid,
                    campaign_id: currentCall.campaign_id,
                    started_at: currentCall.created_at,
                    ended_at: currentCall.ended_at,
                    ultravox_call_id: ultravoxCallId,
                    scenario: 'ai_connected',
                    description: 'Twilio call with AI agent'
                }
            );
            
            twilioChargeCents = twilioResult.totalCostCents;
            logInfo('ComprehensiveBilling', `Twilio charge: $${(twilioChargeCents / 100).toFixed(4)}`);
            
            // Bill connection fee (once per call, not per session)
            const connectionResult = await billingService.recordTwilioConnectionFee(
                organizationId,
                {
                    call_id: call.id,
                    call_sid: currentCall.call_sid,
                    campaign_id: currentCall.campaign_id,
                    ultravox_call_id: ultravoxCallId,
                    description: 'Twilio connection fee (AMD + overhead)'
                }
            );
            
            connectionFeeCents = connectionResult.totalCostCents;
            logInfo('ComprehensiveBilling', `Connection fee: $${(connectionFeeCents / 100).toFixed(4)}`);
        } else if (twilioAlreadyBilled) {
            twilioChargeCents = currentCall.twilio_cost_cents || 0;
            logInfo('ComprehensiveBilling', `Twilio already billed: $${(twilioChargeCents / 100).toFixed(4)}`);
        }
        
        // Bill Ultravox (supports multiple sessions for AI-to-AI transfers)
        logInfo('ComprehensiveBilling', `Billing Ultravox session for ${ultravoxDurationSeconds}s (session ${ultravoxSessionsAlreadyBilled + 1})`);
        
        const ultravoxResult = await billingService.recordUltravoxUsage(
            organizationId,
            ultravoxDurationSeconds,
            {
                call_id: call.id,
                call_sid: currentCall.call_sid,
                ultravox_call_id: ultravoxCallId,
                campaign_id: currentCall.campaign_id,
                started_at: currentCall.created_at,
                ended_at: currentCall.ended_at,
                session_number: ultravoxSessionsAlreadyBilled + 1,
                scenario: 'ai_agent',
                description: `Ultravox AI session ${ultravoxSessionsAlreadyBilled + 1}`
            }
        );
        
        ultravoxChargeCents = ultravoxResult.totalCostCents;
        logInfo('ComprehensiveBilling', `Ultravox charge: $${(ultravoxChargeCents / 100).toFixed(4)}`);
        
        // Calculate total (includes connection fee)
        totalChargeCents = twilioChargeCents + connectionFeeCents + ultravoxChargeCents;
        
        // Determine final billing status
        // If there could be more AI transfers, mark as 'ultravox_billed'
        // Otherwise mark as 'fully_billed'
        const isTransferPossible = call.transfer_mode && call.transfer_mode !== 'none';
        const newBillingStatus = isTransferPossible ? 'ultravox_billed' : 'fully_billed';
        
        // Update call with billing info
        await supabase
            .from('calls')
            .update({
                billing_status: newBillingStatus,
                twilio_billed_at: twilioAlreadyBilled ? currentCall.twilio_billed_at : new Date().toISOString(),
                twilio_cost_cents: twilioChargeCents + connectionFeeCents, // Include connection fee in Twilio costs
                ultravox_sessions_billed: ultravoxSessionsAlreadyBilled + 1,
                total_billed_cost_cents: totalChargeCents,
                billing_metadata: {
                    ...billingMetadata,
                    twilio_duration_seconds: twilioDurationSeconds,
                    twilio_charge_cents: twilioChargeCents,
                    connection_fee_cents: connectionFeeCents,
                    ultravox_sessions: [
                        ...(billingMetadata.ultravox_sessions || []),
                        {
                            ultravox_call_id: ultravoxCallId,
                            duration_seconds: ultravoxDurationSeconds,
                            charge_cents: ultravoxChargeCents,
                            billed_at: new Date().toISOString()
                        }
                    ],
                    total_charge_cents: totalChargeCents,
                    last_billed_at: new Date().toISOString()
                }
            })
            .eq('id', call.id);
        
        logInfo('ComprehensiveBilling', 
            `✅ Billing complete: Twilio $${(twilioChargeCents / 100).toFixed(4)} + ` +
            `Connection $${(connectionFeeCents / 100).toFixed(4)} + ` +
            `Ultravox $${(ultravoxChargeCents / 100).toFixed(4)} = ` +
            `Total $${(totalChargeCents / 100).toFixed(4)} (${ultravoxSessionsAlreadyBilled + 1} Ultravox sessions)`
        );
        
    } catch (error) {
        logError('ComprehensiveBilling', `Failed to process billing: ${error.message}`);
        throw error;
    }
}