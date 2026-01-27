import { createClient } from '@supabase/supabase-js';
import { v4 as uuidv4 } from 'uuid';
import { logInfo, logError, logWarn, logDebug, logCritical } from '../../../../logger.js';
import { whisperLog, whisperErrorLog, whisperPhaseLog } from '../../../shared/logging-config.js';
import { getTwilioClientForOrganization } from './dids.js';
import { createUltravoxCall, getUltravoxCallTranscript } from './ultravox.js';
import WhisperPromptBuilder from './WhisperPromptBuilder.js';
import IdentityExtractor from './IdentityExtractor.js';

const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const APP_BASE_URL = process.env.APP_BASE_URL || process.env.DEV_BACKEND_URL;

if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
    throw new Error('SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set');
}

const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
    auth: { autoRefreshToken: false, persistSession: false }
});

const TRANSFER_PHASES = {
    INITIATED: 'initiated',
    LEAD_ON_HOLD: 'lead_on_hold',
    DIALING_REP: 'dialing_rep',
    REP_ANSWERED: 'rep_answered',
    WHISPER_BRIEFING: 'whisper_briefing',
    BRIEFING_COMPLETE: 'briefing_complete',
    AWAITING_HANDOFF: 'awaiting_handoff',
    HANDOFF_IN_PROGRESS: 'handoff_in_progress',
    COMPLETED: 'completed',
    FAILED: 'failed'
};

const WHISPER_STATUS = {
    PENDING: 'pending',
    CALLING: 'calling',
    BRIEFING: 'briefing',
    COMPLETED: 'completed',
    FAILED: 'failed',
    SKIPPED: 'skipped'
};

// Helper functions to serialize/deserialize warm transfer state in the disposition column
function serializeWarmTransferState(warmTransferData) {
    return JSON.stringify({
        type: 'warm_transfer',
        state: warmTransferData
    });
}

function deserializeWarmTransferState(disposition) {
    if (!disposition) return {};
    
    try {
        const parsed = typeof disposition === 'string' ? JSON.parse(disposition) : disposition;
        if (parsed?.type === 'warm_transfer' && parsed?.state) {
            return parsed.state;
        }
        return {};
    } catch (e) {
        // Legacy string disposition - return empty state
        return {};
    }
}

// Enrich a transfer record with warm transfer state from disposition
function enrichTransferRecord(record) {
    if (!record) return null;
    
    const warmState = deserializeWarmTransferState(record.disposition);
    
    return {
        ...record,
        // Map warm transfer state to expected fields
        phase: warmState.phase || null,
        whisper_status: warmState.whisper_status || null,
        conference_name: warmState.conference_name || null,
        conference_sid: warmState.conference_sid || null,
        lead_call_sid: warmState.lead_call_sid || null,
        rep_participant_sid: warmState.rep_participant_sid || null,
        rep_call_sid: warmState.rep_call_sid || null,
        lead_context: warmState.lead_context || {},
        lead_name: warmState.lead_name || null,
        agent_voice_config: warmState.agent_voice_config || {},
        conversation_summary: warmState.conversation_summary || null,
        metadata: warmState.metadata || {},
        whisper_prompt_used: warmState.whisper_prompt_used || null,
        briefing_started_at: warmState.briefing_started_at || null,
        rep_ready_at: warmState.rep_ready_at || null,
        whisper_call_sid: warmState.whisper_call_sid || null,
        whisper_ultravox_call_id: warmState.whisper_ultravox_call_id || null,
        v2_agent_call_sid: warmState.v2_agent_call_sid || null
    };
}

class WarmTransferOrchestrator {
    constructor() {
        this.activeTransfers = new Map();
    }

    async initiateWarmTransfer({
        callSid,
        ultravoxCallId,
        organizationId,
        campaignId,
        leadData,
        transferNumber,
        transferReason,
        transferNotes,
        conversationSummary,
        aiProvidedLeadName
    }) {
        const transferId = uuidv4();
        const conferenceName = `warm-transfer-${transferId.substring(0, 8)}`;
        
        whisperPhaseLog('INITIATED', transferId, { callSid, organizationId, campaignId, transferNumber });
        whisperLog(`Initiating whisper transfer for call ${callSid}`, { transferId, transferNumber, organizationId });
        logInfo('WARM_TRANSFER', `Initiating warm transfer for call ${callSid}`, {
            transferId,
            conferenceName,
            organizationId,
            campaignId,
            transferNumber
        });

        try {
            const campaign = await this.getCampaignWithAgent(campaignId, organizationId);
            if (!campaign) {
                throw new Error(`Campaign ${campaignId} not found`);
            }

            if (!campaign.warm_transfer_enabled) {
                logWarn('WARM_TRANSFER', `Warm transfer not enabled for campaign ${campaignId}, falling back to blind transfer`);
                return { useBlindTransfer: true };
            }

            const twilioClient = await getTwilioClientForOrganization(organizationId);
            if (!twilioClient) {
                throw new Error(`Failed to get Twilio client for organization ${organizationId}`);
            }

            const transferRecord = await this.createTransferRecord({
                callSid,
                ultravoxCallId,
                organizationId,
                campaignId,
                conferenceName,
                transferNumber,
                transferReason,
                transferNotes,
                leadData,
                agentVoiceConfig: campaign.agent?.voice_config || campaign.agent?.voice,
                conversationSummary,
                aiProvidedLeadName
            });

            await this.updateTransferPhase(transferRecord.id, TRANSFER_PHASES.INITIATED, organizationId);

            await this.addLeadToConference(twilioClient, callSid, conferenceName, transferRecord.id, organizationId);
            
            await this.updateTransferRecord(transferRecord.id, {
                phase: TRANSFER_PHASES.LEAD_ON_HOLD
            }, organizationId);

            await this.updateTransferPhase(transferRecord.id, TRANSFER_PHASES.DIALING_REP, organizationId);

            await this.dialRepresentative(twilioClient, transferNumber, conferenceName, transferRecord.id, organizationId, campaign, callSid);

            this.activeTransfers.set(transferRecord.id, {
                callSid,
                ultravoxCallId,
                organizationId,
                campaignId,
                conferenceName,
                transferNumber,
                leadData,
                campaign,
                transferRecord
            });

            logInfo('WARM_TRANSFER', `Warm transfer initiated successfully`, {
                transferId: transferRecord.id,
                conferenceName,
                phase: TRANSFER_PHASES.DIALING_REP
            });

            return {
                success: true,
                transferId: transferRecord.id,
                conferenceName,
                phase: TRANSFER_PHASES.DIALING_REP
            };

        } catch (error) {
            logError('WARM_TRANSFER', `Failed to initiate warm transfer: ${error.message}`, {
                callSid,
                organizationId,
                error: error.stack
            });
            throw error;
        }
    }

    async getCampaignWithAgent(campaignId, organizationId) {
        const { data: campaign, error } = await supabase
            .from('campaigns')
            .select(`
                *,
                agent:campaign_agent_library!campaign_agent_id(
                    id,
                    name,
                    voice_config,
                    prompt,
                    description
                )
            `)
            .eq('id', campaignId)
            .eq('organization_id', organizationId)
            .single();

        if (error) {
            logError('WARM_TRANSFER', `Error fetching campaign: ${error.message}`);
            return null;
        }

        // Fetch organization name separately for company-branded persona
        if (campaign && organizationId) {
            const { data: org } = await supabase
                .from('organizations')
                .select('name')
                .eq('id', organizationId)
                .single();
            
            if (org?.name) {
                campaign.company_name = org.name;
                logInfo('WARM_TRANSFER', `Retrieved organization name for persona`, {
                    organizationId,
                    companyName: org.name
                });
            }
        }

        return campaign;
    }

    async createTransferRecord({
        callSid,
        ultravoxCallId,
        organizationId,
        campaignId,
        conferenceName,
        transferNumber,
        transferReason,
        transferNotes,
        leadData,
        agentVoiceConfig,
        conversationSummary,
        aiProvidedLeadName
    }) {
        // Build lead name for storage in warm transfer state
        // PRIORITY: Real AI-learned name > CRM data (full_name column) > fallback text
        // Skip generic AI placeholders like "Caller", "the caller", "valued customer", etc.
        const crmLeadName = leadData?.full_name || null;
        
        // Check if AI-provided name is a generic placeholder that should be skipped
        const isGenericPlaceholder = (name) => {
            if (!name) return true;
            const normalized = name.toLowerCase().trim();
            const genericNames = [
                'caller', 'the caller', 'a caller',
                'customer', 'the customer', 'a customer', 'valued customer',
                'client', 'the client', 'a client',
                'lead', 'the lead', 'a lead',
                'person', 'the person', 'a person',
                'user', 'the user', 'a user',
                'sir', 'ma\'am', 'sir/ma\'am', 'friend', 'there',
                'unknown', 'n/a', 'na', 'none', 'not provided', 'not available'
            ];
            return genericNames.includes(normalized);
        };
        
        // Use AI name only if it's a real name, otherwise prefer CRM name
        const aiNameIsGeneric = isGenericPlaceholder(aiProvidedLeadName);
        const leadName = (!aiNameIsGeneric && aiProvidedLeadName) ? aiProvidedLeadName : crmLeadName;
        
        logInfo('WARM_TRANSFER', `📛 Lead name resolution for whisper`, {
            aiProvidedLeadName: aiProvidedLeadName || 'NULL',
            aiNameIsGeneric,
            crmLeadName: crmLeadName || 'NULL',
            resolvedLeadName: leadName || 'NULL',
            source: (!aiNameIsGeneric && aiProvidedLeadName) ? 'ai_learned' : (crmLeadName ? 'crm_data' : 'no_name')
        });

        // Serialize warm transfer state into disposition column
        const warmTransferState = {
            phase: TRANSFER_PHASES.INITIATED,
            whisper_status: WHISPER_STATUS.PENDING,
            conference_name: conferenceName,
            lead_context: leadData || {},
            lead_name: leadName,
            agent_voice_config: agentVoiceConfig || {},
            conversation_summary: conversationSummary || null,
            metadata: {
                ultravox_call_id: ultravoxCallId,
                campaign_id: campaignId,
                transfer_reason: transferReason,
                transfer_notes: transferNotes,
                ai_provided_lead_name: aiProvidedLeadName || null
            }
        };

        const { data, error } = await supabase
            .from('call_transfers')
            .insert({
                call_sid: callSid,
                organization_id: organizationId,
                transfer_type: 'warm',
                transfer_number: transferNumber,
                transfer_status: 'initiated',
                transfer_notes: transferNotes || null,
                transfer_timestamp: new Date().toISOString(),
                campaign_id: campaignId,
                lead_id: leadData?.id || null,
                disposition: serializeWarmTransferState(warmTransferState)
            })
            .select()
            .single();

        if (error) {
            logError('WARM_TRANSFER', `Error creating transfer record: ${error.message}`);
            throw error;
        }

        // Return enriched record with warm transfer state
        return enrichTransferRecord(data);
    }

    async updateTransferRecord(transferId, updates, organizationId) {
        // Define which fields are warm transfer state (stored in disposition JSON)
        const warmTransferStateFields = [
            'phase', 'whisper_status', 'conference_name', 'conference_sid',
            'lead_call_sid', 'rep_participant_sid', 'lead_context', 'lead_name',
            'agent_voice_config', 'conversation_summary', 'metadata', 'whisper_prompt_used',
            'briefing_started_at', 'rep_ready_at', 'lead_participant_sid',
            'whisper_call_sid', 'whisper_ultravox_call_id',
            'rep_call_sid', 'v2_agent_call_sid', 'warm_transfer_version'
        ];
        
        // Separate warm transfer state updates from regular column updates
        const warmStateUpdates = {};
        const columnUpdates = {};
        
        for (const [key, value] of Object.entries(updates)) {
            if (warmTransferStateFields.includes(key)) {
                warmStateUpdates[key] = value;
            } else {
                columnUpdates[key] = value;
            }
        }
        
        // If there are warm state updates, we need to fetch, merge, and update disposition
        if (Object.keys(warmStateUpdates).length > 0) {
            const { data: currentRecord, error: fetchError } = await supabase
                .from('call_transfers')
                .select('disposition')
                .eq('id', transferId)
                .eq('organization_id', organizationId)
                .single();
            
            if (fetchError) {
                logError('WARM_TRANSFER', `Error fetching transfer record for update: ${fetchError.message}`, { transferId });
                throw fetchError;
            }
            
            // Deserialize existing state, merge with updates, re-serialize
            const existingState = deserializeWarmTransferState(currentRecord?.disposition);
            const mergedState = { ...existingState, ...warmStateUpdates };
            columnUpdates.disposition = serializeWarmTransferState(mergedState);
        }
        
        // Only update if there are actual column changes
        if (Object.keys(columnUpdates).length === 0) {
            logDebug('WARM_TRANSFER', `No column updates needed for transfer ${transferId}`);
            return;
        }
        
        const { error } = await supabase
            .from('call_transfers')
            .update(columnUpdates)
            .eq('id', transferId)
            .eq('organization_id', organizationId);

        if (error) {
            logError('WARM_TRANSFER', `Error updating transfer record: ${error.message}`, { transferId, updates });
            throw error;
        }
    }

    async updateTransferPhase(transferId, phase, organizationId) {
        logInfo('WARM_TRANSFER', `Updating transfer phase to ${phase}`, { transferId });
        await this.updateTransferRecord(transferId, { phase }, organizationId);
    }

    /**
     * Get the transcript for a call from Ultravox API
     * Used for building whisper prompts with conversation context
     */
    async getCallTranscript(ultravoxCallId) {
        if (!ultravoxCallId) {
            logDebug('WARM_TRANSFER', 'No ultravoxCallId provided for transcript fetch');
            return null;
        }

        try {
            const transcriptData = await getUltravoxCallTranscript(ultravoxCallId);
            if (transcriptData?.transcript) {
                logInfo('WARM_TRANSFER', `Fetched transcript for ${ultravoxCallId}: ${transcriptData.transcript.length} chars`);
                return transcriptData.transcript;
            }
        } catch (error) {
            logWarn('WARM_TRANSFER', `Failed to fetch transcript for ${ultravoxCallId}: ${error.message}`);
        }
        
        return null;
    }

    async handleConferenceEvent(transferId, eventData, organizationId) {
        const { ConferenceSid, StatusCallbackEvent, CallSid, ParticipantLabel } = eventData;
        
        logInfo('WARM_TRANSFER', `Conference event: ${StatusCallbackEvent}`, {
            transferId,
            conferenceSid: ConferenceSid,
            callSid: CallSid,
            event: StatusCallbackEvent
        });

        const { data: rawTransferRecord } = await supabase
            .from('call_transfers')
            .select('*')
            .eq('id', transferId)
            .single();

        const transferRecord = enrichTransferRecord(rawTransferRecord);

        if (!transferRecord) {
            logWarn('WARM_TRANSFER', `Transfer not found for conference event`, { transferId });
            return;
        }

        const updates = {};

        if (StatusCallbackEvent === 'conference-start') {
            updates.conference_sid = ConferenceSid;
            logInfo('WARM_TRANSFER', `Conference started, captured real SID`, { transferId, conferenceSid: ConferenceSid });
        }

        if (StatusCallbackEvent === 'participant-join') {
            if (CallSid === transferRecord.lead_call_sid) {
                updates.lead_participant_sid = CallSid;
                logInfo('WARM_TRANSFER', `Lead joined conference`, { transferId, callSid: CallSid });
            }
        }

        if (StatusCallbackEvent === 'participant-leave') {
            if (CallSid === transferRecord.lead_call_sid) {
                logWarn('WARM_TRANSFER', `Lead left conference prematurely`, { transferId, callSid: CallSid });
            }
        }

        if (StatusCallbackEvent === 'conference-end') {
            logInfo('WARM_TRANSFER', `Conference ended`, { transferId, conferenceSid: ConferenceSid });
        }

        if (Object.keys(updates).length > 0) {
            await this.updateTransferRecord(transferId, updates, transferRecord.organization_id);
        }
    }

    async addLeadToConference(twilioClient, callSid, conferenceName, transferId, organizationId) {
        logInfo('WARM_TRANSFER', `Adding lead to conference`, { callSid, conferenceName, transferId });

        try {
            const conferenceStatusCallback = `${APP_BASE_URL}/api/v1/webhooks/warm-transfer/conference-status?transferId=${transferId}`;
            
            const twiml = `
                <Response>
                    <Dial>
                        <Conference 
                            waitUrl="http://twimlets.com/holdmusic?Bucket=com.twilio.music.classical"
                            statusCallback="${conferenceStatusCallback}"
                            statusCallbackEvent="start end join leave"
                            beep="false"
                            muted="true"
                            startConferenceOnEnter="true"
                            endConferenceOnExit="false">
                            ${conferenceName}
                        </Conference>
                    </Dial>
                </Response>
            `;

            await twilioClient.calls(callSid).update({
                twiml: twiml
            });

            await this.updateTransferRecord(transferId, {
                lead_call_sid: callSid
            }, organizationId);

            logInfo('WARM_TRANSFER', `Lead added to conference with hold music (muted)`, { callSid, conferenceName });
        } catch (error) {
            logError('WARM_TRANSFER', `Error adding lead to conference: ${error.message}`, { callSid, conferenceName });
            throw error;
        }
    }

    async dialRepresentative(twilioClient, transferNumber, conferenceName, transferId, organizationId, campaign, callSid) {
        logInfo('WARM_TRANSFER', `Dialing representative`, { transferNumber, conferenceName, transferId });

        try {
            // Use a TwiML webhook that handles the whisper briefing + conference join
            const repTwimlUrl = `${APP_BASE_URL}/api/v1/webhooks/warm-transfer/rep-answer-twiml?transferId=${transferId}&conferenceName=${encodeURIComponent(conferenceName)}`;
            const callbackUrl = `${APP_BASE_URL}/api/v1/webhooks/warm-transfer/rep-status?transferId=${transferId}&conferenceName=${encodeURIComponent(conferenceName)}`;

            // First, try to get the from_did from the original call record
            let callerId = null;
            
            if (callSid) {
                const { data: callRecord } = await supabase
                    .from('calls')
                    .select('from_did, from_number')
                    .eq('call_sid', callSid)
                    .single();
                
                callerId = callRecord?.from_did || callRecord?.from_number;
                if (callerId) {
                    logDebug('WARM_TRANSFER', `Using caller ID from original call record: ${callerId}`);
                }
            }

            // Fall back to organization's default outbound DID
            if (!callerId) {
                const { data: orgData } = await supabase
                    .from('organizations')
                    .select('default_outbound_did')
                    .eq('id', organizationId)
                    .single();
                callerId = orgData?.default_outbound_did;
                if (callerId) {
                    logDebug('WARM_TRANSFER', `Using organization default outbound DID: ${callerId}`);
                }
            }

            // Fall back to any active phone number for the organization
            if (!callerId) {
                const { data: phoneData } = await supabase
                    .from('phone_numbers')
                    .select('phone_number')
                    .eq('organization_id', organizationId)
                    .eq('status', 'active')
                    .limit(1)
                    .single();
                callerId = phoneData?.phone_number;
                if (callerId) {
                    logDebug('WARM_TRANSFER', `Using phone number from phone_numbers table: ${callerId}`);
                }
            }

            // Fall back to fetching caller ID directly from Twilio API using the call SID
            if (!callerId && callSid) {
                try {
                    const twilioCall = await twilioClient.calls(callSid).fetch();
                    callerId = twilioCall.from;
                    if (callerId) {
                        logInfo('WARM_TRANSFER', `Using caller ID from Twilio API: ${callerId}`, { callSid });
                    }
                } catch (twilioFetchError) {
                    logWarn('WARM_TRANSFER', `Could not fetch call details from Twilio: ${twilioFetchError.message}`, { callSid });
                }
            }

            if (!callerId) {
                throw new Error('No caller ID available for dialing representative');
            }

            const repCall = await twilioClient.calls.create({
                to: transferNumber,
                from: callerId,
                url: repTwimlUrl,
                statusCallback: callbackUrl,
                statusCallbackEvent: ['initiated', 'ringing', 'answered', 'completed']
            });

            await this.updateTransferRecord(transferId, {
                rep_participant_sid: repCall.sid
            }, organizationId);

            logInfo('WARM_TRANSFER', `Representative call initiated`, {
                repCallSid: repCall.sid,
                transferNumber,
                conferenceName
            });

            return repCall;
        } catch (error) {
            logError('WARM_TRANSFER', `Error dialing representative: ${error.message}`, { transferNumber, conferenceName });
            throw error;
        }
    }

    async handleRepAnswered(transferId, repCallSid, organizationId) {
        whisperPhaseLog('REP_ANSWERED', transferId, { repCallSid, organizationId });
        logInfo('WARM_TRANSFER', `Representative answered, starting whisper briefing`, { transferId, repCallSid });

        const transferData = this.activeTransfers.get(transferId);
        if (!transferData) {
            const { data: rawTransferRecord } = await supabase
                .from('call_transfers')
                .select('*')
                .eq('id', transferId)
                .eq('organization_id', organizationId)
                .single();

            const transferRecord = enrichTransferRecord(rawTransferRecord);
            if (!transferRecord) {
                throw new Error(`Transfer record not found: ${transferId}`);
            }

            logInfo('WARM_TRANSFER', `Reconstructed transfer data from database`, { transferId });
        }

        await this.updateTransferRecord(transferId, {
            phase: TRANSFER_PHASES.REP_ANSWERED,
            rep_participant_sid: repCallSid,
            rep_ready_at: new Date().toISOString()
        }, organizationId);

        await this.startWhisperBriefing(transferId, repCallSid, organizationId);
    }

    async startWhisperBriefing(transferId, repCallSid, organizationId) {
        whisperPhaseLog('WHISPER_START', transferId, { repCallSid, organizationId });
        whisperLog(`Starting Ultravox whisper briefing for transfer ${transferId}`, { repCallSid, organizationId });
        logInfo('WARM_TRANSFER', `Starting Ultravox whisper briefing`, { transferId, repCallSid });

        try {
            const { data: rawTransferRecord } = await supabase
                .from('call_transfers')
                .select('*')
                .eq('id', transferId)
                .eq('organization_id', organizationId)
                .single();

            const transferRecord = enrichTransferRecord(rawTransferRecord);
            if (!transferRecord) {
                throw new Error(`Transfer not found: ${transferId}`);
            }

            const campaignId = transferRecord.metadata?.campaign_id || transferRecord.campaign_id;
            const ultravoxCallId = transferRecord.metadata?.ultravox_call_id;
            
            // Use AI-generated conversation summary if available (faster - no API fetch delay)
            // Fall back to fetching transcript only if no summary was provided
            const aiConversationSummary = transferRecord.conversation_summary || 
                                          transferRecord.metadata?.ai_conversation_summary;
            
            let transcript = '';
            if (aiConversationSummary) {
                // AI already generated a targeted summary during the call - use it directly
                transcript = aiConversationSummary;
                logInfo('WARM_TRANSFER', `Using AI-generated conversation summary (no fetch delay)`, {
                    transferId,
                    summaryLength: transcript.length
                });
            } else if (ultravoxCallId) {
                // Fallback: fetch transcript from Ultravox API (slower)
                logInfo('WARM_TRANSFER', `No AI summary available, fetching transcript from Ultravox`, { transferId, ultravoxCallId });
                try {
                    const transcriptResult = await getUltravoxCallTranscript(ultravoxCallId, 'in_call');
                    transcript = transcriptResult.transcript || '';
                } catch (err) {
                    logWarn('WARM_TRANSFER', `Could not fetch transcript: ${err.message}`);
                }
            }

            const campaign = await this.getCampaignWithAgent(campaignId, organizationId);
            
            let originalPrompt = null;
            let extractedIdentity = null;
            
            if (campaign?.agent?.prompt) {
                originalPrompt = campaign.agent.prompt;
                logInfo('WARM_TRANSFER', `Found original prompt from campaign agent`, { 
                    transferId, 
                    promptLength: originalPrompt.length 
                });
            } else {
                const { data: orgPrompt } = await supabase
                    .from('organization_prompts')
                    .select('prompt_content')
                    .eq('organization_id', organizationId)
                    .eq('prompt_name', 'AUTODIALER_OUTBOUND_PROMPT')
                    .single();
                
                if (orgPrompt?.prompt_content) {
                    originalPrompt = orgPrompt.prompt_content;
                    logInfo('WARM_TRANSFER', `Found original prompt from organization prompts`, { 
                        transferId, 
                        promptLength: originalPrompt.length 
                    });
                }
            }
            
            if (originalPrompt) {
                try {
                    const extractStart = Date.now();
                    extractedIdentity = await IdentityExtractor.extractIdentity(originalPrompt);
                    logInfo('WARM_TRANSFER', `Identity extracted in ${Date.now() - extractStart}ms`, {
                        transferId,
                        personaName: extractedIdentity.personaName,
                        speakingStyle: extractedIdentity.speakingStyle
                    });
                } catch (identityError) {
                    logWarn('WARM_TRANSFER', `Identity extraction failed, using defaults: ${identityError.message}`, { transferId });
                    extractedIdentity = IdentityExtractor.getDefaultIdentity();
                }
            }
            
            const whisperSystemPrompt = WhisperPromptBuilder.buildUltravoxWhisperPrompt({
                campaign,
                leadData: transferRecord.lead_context,
                resolvedLeadName: transferRecord.lead_name, // Pre-resolved name with AI > CRM priority
                transcript,
                transferReason: transferRecord.metadata?.transfer_reason,
                transferNotes: transferRecord.metadata?.transfer_notes,
                transferId,
                extractedIdentity
            });

            await this.updateTransferRecord(transferId, {
                phase: TRANSFER_PHASES.WHISPER_BRIEFING,
                whisper_status: WHISPER_STATUS.BRIEFING,
                briefing_started_at: new Date().toISOString(),
                whisper_prompt_used: whisperSystemPrompt
            }, organizationId);

            const twilioClient = await getTwilioClientForOrganization(organizationId);

            const agentVoice = campaign?.agent?.voice || 'Conversationalist-English';

            const whisperCallConfig = {
                systemPrompt: whisperSystemPrompt,
                model: 'fixie-ai/ultravox-v0.7',
                voice: agentVoice,
                recordingEnabled: true,
                temperature: 0.3,
                firstSpeaker: 'FIRST_SPEAKER_AGENT',
                medium: { "twilio": {} },
                selectedTools: [
                    { "toolName": "hangUp" },
                    {
                        temporaryTool: {
                            modelToolName: 'confirmHandoff',
                            description: 'Confirm that the representative is ready and connect them with the lead. Call this when the rep says they are ready, confirms, or agrees to take the call.',
                            automaticParameters: [
                                { name: "callId", location: "PARAMETER_LOCATION_BODY", knownValue: "KNOWN_PARAM_CALL_ID" }
                            ],
                            dynamicParameters: [],
                            http: {
                                baseUrlPattern: `${APP_BASE_URL}/api/v1/webhooks/warm-transfer/confirmHandoff/${transferId}`,
                                httpMethod: 'POST'
                            }
                        }
                    }
                ]
            };

            logInfo('WARM_TRANSFER', `Creating Ultravox whisper call`, {
                transferId,
                voice: agentVoice,
                toolsCount: whisperCallConfig.selectedTools.length
            });

            const ultravoxWhisperResult = await createUltravoxCall({
                call_type: 'whisper_briefing',
                organization_id: organizationId,
                callConfig: whisperCallConfig
            });

            if (!ultravoxWhisperResult?.joinUrl) {
                throw new Error('Failed to create Ultravox whisper call - no joinUrl returned');
            }

            logInfo('WARM_TRANSFER', `Ultravox whisper call created, updating rep call to connect to Ultravox stream`, {
                transferId,
                repCallSid,
                ultravoxCallId: ultravoxWhisperResult.callId
            });

            const xmlEscapedJoinUrl = ultravoxWhisperResult.joinUrl
                .replace(/&/g, '&amp;')
                .replace(/</g, '&lt;')
                .replace(/>/g, '&gt;')
                .replace(/"/g, '&quot;')
                .replace(/'/g, '&apos;');

            const whisperTwiml = `<?xml version="1.0" encoding="UTF-8"?>
<Response>
    <Connect>
        <Stream url="${xmlEscapedJoinUrl}" />
    </Connect>
</Response>`;

            await twilioClient.calls(repCallSid).update({
                twiml: whisperTwiml
            });

            await this.updateTransferRecord(transferId, {
                whisper_call_sid: repCallSid,
                whisper_ultravox_call_id: ultravoxWhisperResult.callId
            }, organizationId);

            logInfo('WARM_TRANSFER', `Rep call updated to connect to Ultravox whisper briefing`, {
                transferId,
                repCallSid,
                ultravoxCallId: ultravoxWhisperResult.callId
            });

            whisperLog(`Ultravox whisper call connected successfully`, {
                transferId,
                repCallSid,
                ultravoxCallId: ultravoxWhisperResult.callId
            });
            
            return { 
                success: true, 
                whisperCallSid: repCallSid,
                ultravoxCallId: ultravoxWhisperResult.callId
            };

        } catch (error) {
            whisperErrorLog(`Failed to start whisper briefing: ${error.message}`, { 
                transferId, 
                repCallSid, 
                organizationId,
                stack: error.stack 
            });
            logError('WARM_TRANSFER', `Error starting Ultravox whisper briefing: ${error.message}`, { 
                transferId,
                error: error.stack 
            });
            
            await this.updateTransferRecord(transferId, {
                whisper_status: WHISPER_STATUS.FAILED,
                failure_reason: error.message,
                failure_phase: TRANSFER_PHASES.WHISPER_BRIEFING
            }, organizationId);

            await this.skipToHandoff(transferId, organizationId);
            throw error;
        }
    }

    buildWhisperBriefingMessage({ leadData, transferReason, transferNotes, campaign, transcript }) {
        const leadName = leadData?.full_name || 'the caller';

        let message = `Incoming warm transfer. `;
        message += `You have ${leadName} on hold. `;
        
        if (transferReason) {
            message += `Reason for transfer: ${transferReason}. `;
        }
        
        if (transferNotes) {
            message += `Notes: ${transferNotes}. `;
        }

        message += `Please confirm when you're ready to speak with the lead.`;

        return message;
    }

    async handleWhisperComplete(transferId, organizationId) {
        whisperPhaseLog('WHISPER_COMPLETE', transferId, { organizationId });
        whisperLog(`Whisper call ended, checking transfer status`, { transferId, organizationId });
        logInfo('WARM_TRANSFER', `Whisper call ended, checking transfer status`, { transferId });

        // Check current transfer phase - if handoff was already confirmed via confirmHandoff tool,
        // the phase will already be briefing_complete or handoff_in_progress
        const { data: rawTransferRecord } = await supabase
            .from('call_transfers')
            .select('*')
            .eq('id', transferId)
            .eq('organization_id', organizationId)
            .single();

        const transferRecord = enrichTransferRecord(rawTransferRecord);
        if (!transferRecord) {
            logWarn('WARM_TRANSFER', `Transfer not found during whisper complete`, { transferId });
            return;
        }

        const currentPhase = transferRecord.phase;
        
        // If handoff was already triggered by confirmHandoff, don't double-execute
        if (currentPhase === TRANSFER_PHASES.BRIEFING_COMPLETE || 
            currentPhase === TRANSFER_PHASES.HANDOFF_IN_PROGRESS ||
            currentPhase === TRANSFER_PHASES.COMPLETED) {
            logInfo('WARM_TRANSFER', `Handoff already in progress or completed, skipping duplicate execution`, { 
                transferId, 
                currentPhase 
            });
            return;
        }

        // Check if rep is still on the call
        if (transferRecord.rep_participant_sid) {
            try {
                const twilioClient = await getTwilioClientForOrganization(organizationId);
                const repCall = await twilioClient.calls(transferRecord.rep_participant_sid).fetch();
                
                if (repCall.status !== 'in-progress') {
                    // Rep hung up without confirming - send goodbye message to lead
                    logWarn('WARM_TRANSFER', `Rep call ended without confirmation (status: ${repCall.status}), failing transfer gracefully`, { transferId });
                    await this.handleTransferFailure(
                        transferId,
                        `Representative hung up before confirming (status: ${repCall.status})`,
                        TRANSFER_PHASES.WHISPER_BRIEFING,
                        organizationId
                    );
                    return;
                }
            } catch (err) {
                logWarn('WARM_TRANSFER', `Could not verify rep call status: ${err.message}`, { transferId });
            }
        }

        // If we get here, the whisper completed but rep hasn't confirmed yet
        // This shouldn't normally happen with Ultravox, but handle it gracefully
        logWarn('WARM_TRANSFER', `Whisper ended without confirmHandoff being called, waiting for confirmation`, { transferId });
    }

    async skipToHandoff(transferId, organizationId) {
        whisperPhaseLog('WHISPER_SKIPPED', transferId, { organizationId, reason: 'error_fallback' });
        whisperLog(`Skipping whisper briefing, proceeding directly to handoff`, { transferId, organizationId });
        logWarn('WARM_TRANSFER', `Skipping whisper briefing, proceeding directly to handoff`, { transferId });

        const { data: transferRecord } = await supabase
            .from('call_transfers')
            .select('rep_participant_sid')
            .eq('id', transferId)
            .eq('organization_id', organizationId)
            .single();

        if (transferRecord?.rep_participant_sid) {
            try {
                const twilioClient = await getTwilioClientForOrganization(organizationId);
                const repCall = await twilioClient.calls(transferRecord.rep_participant_sid).fetch();
                
                if (repCall.status !== 'in-progress') {
                    logWarn('WARM_TRANSFER', `Rep call is no longer active (status: ${repCall.status}), failing transfer`, { transferId });
                    await this.handleTransferFailure(
                        transferId,
                        `Representative call ended (status: ${repCall.status})`,
                        TRANSFER_PHASES.WHISPER_BRIEFING,
                        organizationId
                    );
                    return;
                }
            } catch (err) {
                logWarn('WARM_TRANSFER', `Could not verify rep call status: ${err.message}`, { transferId });
            }
        }

        await this.updateTransferRecord(transferId, {
            whisper_status: WHISPER_STATUS.SKIPPED,
            phase: TRANSFER_PHASES.AWAITING_HANDOFF
        }, organizationId);

        await this.executeHandoff(transferId, organizationId);
    }

    async executeHandoff(transferId, organizationId) {
        logInfo('WARM_TRANSFER', `Executing handoff - connecting lead to rep`, { transferId });

        try {
            const { data: rawTransferRecord } = await supabase
                .from('call_transfers')
                .select('*')
                .eq('id', transferId)
                .eq('organization_id', organizationId)
                .single();

            const transferRecord = enrichTransferRecord(rawTransferRecord);
            if (!transferRecord) {
                throw new Error(`Transfer not found: ${transferId}`);
            }

            // DIAGNOSTIC LOGGING: Log all critical values at start of handoff
            logInfo('WARM_TRANSFER', `🔍 HANDOFF DIAGNOSTIC - Transfer record values`, {
                transferId,
                conference_sid: transferRecord.conference_sid || 'NULL',
                conference_name: transferRecord.conference_name || 'NULL',
                lead_call_sid: transferRecord.lead_call_sid || 'NULL',
                rep_participant_sid: transferRecord.rep_participant_sid || 'NULL',
                whisper_ultravox_call_id: transferRecord.whisper_ultravox_call_id || 'NULL',
                phase: transferRecord.phase,
                timestamp: new Date().toISOString()
            });

            await this.updateTransferRecord(transferId, {
                phase: TRANSFER_PHASES.HANDOFF_IN_PROGRESS,
                handoff_started_at: new Date().toISOString()
            }, organizationId);

            const twilioClient = await getTwilioClientForOrganization(organizationId);
            const conferenceName = transferRecord.conference_name;
            const repCallSid = transferRecord.rep_participant_sid;

            let repJoinedConference = false;

            if (repCallSid && conferenceName) {
                const whisperUltravoxCallId = transferRecord.whisper_ultravox_call_id;

                const xmlEscapedConferenceName = conferenceName
                    .replace(/&/g, '&amp;')
                    .replace(/</g, '&lt;')
                    .replace(/>/g, '&gt;')
                    .replace(/"/g, '&quot;')
                    .replace(/'/g, '&apos;');

                // STEP 2: Play "Connecting now" message, then join the conference
                const conferenceJoinTwiml = `<?xml version="1.0" encoding="UTF-8"?>
<Response>
    <Say voice="Polly.Matthew">Connecting now.</Say>
    <Dial>
        <Conference beep="false" startConferenceOnEnter="true" endConferenceOnExit="true">${xmlEscapedConferenceName}</Conference>
    </Dial>
</Response>`;

                try {
                    // STEP 1: Update TwiML to conference join - this automatically disconnects the Stream
                    await twilioClient.calls(repCallSid).update({
                        twiml: conferenceJoinTwiml
                    });

                    repJoinedConference = true;
                    logInfo('WARM_TRANSFER', `Rep call updated to join conference with "Connecting now" message`, {
                        transferId,
                        repCallSid,
                        conferenceName
                    });

                    // STEP 2: Wait for stream to disconnect, then cleanup Ultravox
                    // The TwiML update above automatically disconnects the <Stream>, which ends Ultravox
                    if (whisperUltravoxCallId) {
                        // Wait for stream disconnect to propagate
                        await new Promise(resolve => setTimeout(resolve, 500));
                        
                        try {
                            const { endUltravoxCall } = await import('./ultravox.js');
                            await endUltravoxCall(whisperUltravoxCallId);
                            logInfo('WARM_TRANSFER', `Ultravox whisper call cleanup completed`, {
                                transferId,
                                ultravoxCallId: whisperUltravoxCallId
                            });
                        } catch (endErr) {
                            // Expected if Ultravox auto-ended when stream disconnected
                            logInfo('WARM_TRANSFER', `Ultravox cleanup: ${endErr.message}`, {
                                transferId,
                                ultravoxCallId: whisperUltravoxCallId
                            });
                        }
                    }
                } catch (err) {
                    logError('WARM_TRANSFER', `Error updating rep call to join conference: ${err.message}`, {
                        transferId,
                        repCallSid,
                        error: err.message
                    });
                    await this.handleTransferFailure(
                        transferId,
                        `Failed to connect representative to conference: ${err.message}`,
                        TRANSFER_PHASES.HANDOFF_IN_PROGRESS,
                        organizationId
                    );
                    throw new Error(`Failed to connect representative to conference: ${err.message}`);
                }
            } else {
                logWarn('WARM_TRANSFER', `Missing repCallSid or conferenceName for handoff`, {
                    transferId,
                    repCallSid,
                    conferenceName
                });
                await this.handleTransferFailure(
                    transferId,
                    'Missing representative call or conference information',
                    TRANSFER_PHASES.HANDOFF_IN_PROGRESS,
                    organizationId
                );
                throw new Error('Missing representative call or conference information');
            }

            const unmuteLeadWithRetry = async (conferenceSid, leadCallSid, maxRetries = 3) => {
                for (let attempt = 1; attempt <= maxRetries; attempt++) {
                    try {
                        if (attempt > 1) {
                            await new Promise(resolve => setTimeout(resolve, 1000 * attempt));
                        }

                        const participants = await twilioClient.conferences(conferenceSid)
                            .participants
                            .list();

                        const leadParticipant = participants.find(p => 
                            p.callSid === leadCallSid
                        );

                        if (leadParticipant) {
                            await twilioClient.conferences(conferenceSid)
                                .participants(leadParticipant.callSid)
                                .update({ muted: false });

                            logInfo('WARM_TRANSFER', `Lead unmuted in conference (attempt ${attempt})`, {
                                transferId,
                                conferenceSid,
                                participantCallSid: leadParticipant.callSid
                            });
                            return true;
                        } else {
                            logWarn('WARM_TRANSFER', `Lead participant not found in conference (attempt ${attempt}/${maxRetries})`, {
                                transferId,
                                leadCallSid,
                                participantCount: participants.length
                            });
                        }
                    } catch (err) {
                        logWarn('WARM_TRANSFER', `Could not unmute lead (attempt ${attempt}/${maxRetries}): ${err.message}`, { 
                            error: err.message,
                            transferId
                        });
                    }
                }
                return false;
            };

            // DIAGNOSTIC: Log which unmute branch we're entering
            logInfo('WARM_TRANSFER', `🔍 UNMUTE BRANCH CHECK`, {
                transferId,
                hasConferenceSid: !!transferRecord.conference_sid,
                hasConferenceName: !!conferenceName,
                hasLeadCallSid: !!transferRecord.lead_call_sid,
                conference_sid: transferRecord.conference_sid || 'NULL',
                conference_name: conferenceName || 'NULL',
                lead_call_sid: transferRecord.lead_call_sid || 'NULL'
            });

            if (transferRecord.conference_sid) {
                logInfo('WARM_TRANSFER', `🔍 UNMUTE BRANCH: Using existing conference_sid`, { transferId, conferenceSid: transferRecord.conference_sid });
                await new Promise(resolve => setTimeout(resolve, 1000));
                const unmuteSuccess = await unmuteLeadWithRetry(transferRecord.conference_sid, transferRecord.lead_call_sid);
                
                if (!unmuteSuccess) {
                    logError('WARM_TRANSFER', `Failed to unmute lead after all retries - failing transfer`, {
                        transferId,
                        conferenceSid: transferRecord.conference_sid,
                        leadCallSid: transferRecord.lead_call_sid
                    });
                    await this.handleTransferFailure(
                        transferId,
                        'Failed to unmute lead in conference after multiple attempts',
                        TRANSFER_PHASES.HANDOFF_IN_PROGRESS,
                        organizationId
                    );
                    throw new Error('Failed to unmute lead in conference after multiple attempts');
                }
            } else if (conferenceName) {
                // FIX: When conference_sid is missing, look up conference by friendly name from Twilio API
                logInfo('WARM_TRANSFER', `🔍 UNMUTE BRANCH: No conference_sid, looking up by friendly name`, { 
                    transferId, 
                    conferenceName 
                });

                // Wait for rep to join conference (TwiML is being processed)
                await new Promise(resolve => setTimeout(resolve, 2000));

                try {
                    // Look up the conference by friendly name
                    const conferences = await twilioClient.conferences.list({
                        friendlyName: conferenceName,
                        status: 'in-progress',
                        limit: 1
                    });

                    logInfo('WARM_TRANSFER', `🔍 Conference lookup result`, {
                        transferId,
                        conferenceName,
                        conferencesFound: conferences.length,
                        conferenceDetails: conferences.length > 0 ? {
                            sid: conferences[0].sid,
                            status: conferences[0].status,
                            friendlyName: conferences[0].friendlyName
                        } : null
                    });

                    if (conferences.length > 0) {
                        const conferenceSid = conferences[0].sid;

                        // Update the transfer record with the conference SID for future reference
                        await this.updateTransferRecord(transferId, {
                            conference_sid: conferenceSid
                        }, organizationId);

                        // Now unmute the lead
                        const unmuteSuccess = await unmuteLeadWithRetry(conferenceSid, transferRecord.lead_call_sid);

                        if (!unmuteSuccess) {
                            logError('WARM_TRANSFER', `Failed to unmute lead after looking up conference - failing transfer`, {
                                transferId,
                                conferenceSid,
                                leadCallSid: transferRecord.lead_call_sid
                            });
                            await this.handleTransferFailure(
                                transferId,
                                'Failed to unmute lead in conference after lookup',
                                TRANSFER_PHASES.HANDOFF_IN_PROGRESS,
                                organizationId
                            );
                            throw new Error('Failed to unmute lead in conference after lookup');
                        }

                        logInfo('WARM_TRANSFER', `✅ Lead unmuted successfully after conference lookup`, {
                            transferId,
                            conferenceSid,
                            leadCallSid: transferRecord.lead_call_sid
                        });
                    } else {
                        logError('WARM_TRANSFER', `Conference not found by friendly name`, {
                            transferId,
                            conferenceName
                        });
                        await this.handleTransferFailure(
                            transferId,
                            'Conference not found when trying to unmute lead',
                            TRANSFER_PHASES.HANDOFF_IN_PROGRESS,
                            organizationId
                        );
                        throw new Error('Conference not found when trying to unmute lead');
                    }
                } catch (err) {
                    if (err.message.includes('Conference not found') || err.message.includes('Failed to unmute')) {
                        throw err; // Re-throw our own errors
                    }
                    logError('WARM_TRANSFER', `Error looking up conference by friendly name: ${err.message}`, {
                        transferId,
                        conferenceName,
                        error: err.message
                    });
                    await this.handleTransferFailure(
                        transferId,
                        `Error looking up conference: ${err.message}`,
                        TRANSFER_PHASES.HANDOFF_IN_PROGRESS,
                        organizationId
                    );
                    throw err;
                }
            } else {
                logWarn('WARM_TRANSFER', `🔍 UNMUTE BRANCH: No conference SID or name available`, { transferId });
            }

            await this.updateTransferRecord(transferId, {
                phase: TRANSFER_PHASES.COMPLETED,
                transfer_status: 'completed',
                handoff_completed_at: new Date().toISOString(),
                lead_connected_at: new Date().toISOString()
            }, organizationId);

            this.activeTransfers.delete(transferId);

            logInfo('WARM_TRANSFER', `Warm transfer completed successfully`, { transferId });

            return { success: true, transferId };

        } catch (error) {
            logError('WARM_TRANSFER', `Error executing handoff: ${error.message}`, { transferId });

            await this.updateTransferRecord(transferId, {
                phase: TRANSFER_PHASES.FAILED,
                transfer_status: 'failed',
                failure_reason: error.message,
                failure_phase: TRANSFER_PHASES.HANDOFF_IN_PROGRESS
            }, organizationId);

            throw error;
        }
    }

    async handleTransferFailure(transferId, reason, phase, organizationId) {
        logError('WARM_TRANSFER', `Transfer failed`, { transferId, reason, phase });

        await this.updateTransferRecord(transferId, {
            phase: TRANSFER_PHASES.FAILED,
            transfer_status: 'failed',
            failure_reason: reason,
            failure_phase: phase
        }, organizationId);

        await this.cleanupTransfer(transferId, organizationId);

        this.activeTransfers.delete(transferId);
    }

    async handleTransferDecline(transferId, organizationId, reason) {
        logInfo('WARM_TRANSFER', `Handling transfer decline - cleaning up calls`, { transferId, reason });

        try {
            const { data: rawTransferRecord } = await supabase
                .from('call_transfers')
                .select('*')
                .eq('id', transferId)
                .eq('organization_id', organizationId)
                .single();

            const transferRecord = enrichTransferRecord(rawTransferRecord);
            if (!transferRecord) {
                logWarn('WARM_TRANSFER', `Transfer not found for decline cleanup`, { transferId });
                return;
            }

            const twilioClient = await getTwilioClientForOrganization(organizationId);

            if (transferRecord.rep_participant_sid) {
                try {
                    await twilioClient.calls(transferRecord.rep_participant_sid).update({
                        status: 'completed'
                    });
                    logInfo('WARM_TRANSFER', `Rep call ended after decline`, {
                        transferId,
                        repCallSid: transferRecord.rep_participant_sid
                    });
                } catch (err) {
                    logWarn('WARM_TRANSFER', `Could not end rep call: ${err.message}`, { transferId });
                }
            }

            if (transferRecord.lead_call_sid) {
                try {
                    const goodbyeTwiml = `<?xml version="1.0" encoding="UTF-8"?>
<Response>
    <Say voice="Polly.Joanna">We weren't able to connect you with a representative, but someone will reach out to you soon. Thank you for your patience.</Say>
    <Hangup/>
</Response>`;
                    await twilioClient.calls(transferRecord.lead_call_sid).update({
                        twiml: goodbyeTwiml
                    });
                    logInfo('WARM_TRANSFER', `Lead call updated with goodbye message`, {
                        transferId,
                        leadCallSid: transferRecord.lead_call_sid
                    });
                } catch (err) {
                    logWarn('WARM_TRANSFER', `Could not update lead call with goodbye: ${err.message}`, { transferId });
                }
            }

            if (transferRecord.conference_sid) {
                try {
                    await twilioClient.conferences(transferRecord.conference_sid).update({
                        status: 'completed'
                    });
                    logInfo('WARM_TRANSFER', `Conference ended after decline`, {
                        transferId,
                        conferenceSid: transferRecord.conference_sid
                    });
                } catch (err) {
                    logWarn('WARM_TRANSFER', `Could not end conference: ${err.message}`, { transferId });
                }
            }

            await this.updateTransferRecord(transferId, {
                phase: TRANSFER_PHASES.FAILED,
                transfer_status: 'declined',
                whisper_status: WHISPER_STATUS.COMPLETED,
                failure_reason: reason || 'Representative declined transfer',
                briefing_completed_at: new Date().toISOString()
            }, organizationId);

            this.activeTransfers.delete(transferId);

            logInfo('WARM_TRANSFER', `Transfer decline cleanup completed`, { transferId });
        } catch (error) {
            logError('WARM_TRANSFER', `Error during transfer decline cleanup: ${error.message}`, {
                transferId,
                error: error.stack
            });
        }
    }

    async cleanupTransfer(transferId, organizationId) {
        logInfo('WARM_TRANSFER', `Cleaning up transfer resources`, { transferId });

        try {
            const { data: rawTransferRecord } = await supabase
                .from('call_transfers')
                .select('*')
                .eq('id', transferId)
                .eq('organization_id', organizationId)
                .single();

            const transferRecord = enrichTransferRecord(rawTransferRecord);
            if (!transferRecord) {
                logWarn('WARM_TRANSFER', `Transfer not found for cleanup`, { transferId });
                return;
            }

            const twilioClient = await getTwilioClientForOrganization(organizationId);

            if (transferRecord.rep_participant_sid) {
                try {
                    const repCall = await twilioClient.calls(transferRecord.rep_participant_sid).fetch();
                    if (repCall.status === 'in-progress' || repCall.status === 'ringing') {
                        await twilioClient.calls(transferRecord.rep_participant_sid).update({
                            status: 'completed'
                        });
                        logInfo('WARM_TRANSFER', `Rep call terminated during cleanup`, { transferId });
                    }
                } catch (err) {
                    logWarn('WARM_TRANSFER', `Could not terminate rep call during cleanup: ${err.message}`, { transferId });
                }
            }

            if (transferRecord.lead_call_sid) {
                try {
                    const apologyTwiml = `<?xml version="1.0" encoding="UTF-8"?>
<Response>
    <Say voice="Polly.Joanna">We weren't able to connect you with a representative, but someone will reach out to you soon. Thank you for your patience.</Say>
    <Hangup/>
</Response>`;
                    await twilioClient.calls(transferRecord.lead_call_sid).update({
                        twiml: apologyTwiml
                    });
                    logInfo('WARM_TRANSFER', `Lead call updated with apology message during cleanup`, { transferId });
                } catch (err) {
                    logWarn('WARM_TRANSFER', `Could not update lead call during cleanup: ${err.message}`, { transferId });
                }
            }

            if (transferRecord.conference_sid) {
                try {
                    await twilioClient.conferences(transferRecord.conference_sid).update({
                        status: 'completed'
                    });
                    logInfo('WARM_TRANSFER', `Conference ended during cleanup`, { transferId });
                } catch (err) {
                    logWarn('WARM_TRANSFER', `Could not end conference during cleanup: ${err.message}`, { transferId });
                }
            }

            logInfo('WARM_TRANSFER', `Transfer cleanup completed`, { transferId });
        } catch (error) {
            logError('WARM_TRANSFER', `Error during transfer cleanup: ${error.message}`, {
                transferId,
                error: error.stack
            });
        }
    }

    async getTransferStatus(transferId, organizationId) {
        const { data, error } = await supabase
            .from('call_transfers')
            .select('*')
            .eq('id', transferId)
            .eq('organization_id', organizationId)
            .single();

        if (error) {
            logError('WARM_TRANSFER', `Error fetching transfer status: ${error.message}`);
            return null;
        }

        return enrichTransferRecord(data);
    }

    isWarmTransferEnabled(campaign) {
        return campaign?.warm_transfer_enabled === true;
    }

    // Safety timeout: Check for stuck transfers every minute
    startStuckTransferMonitor(intervalMs = 60000) {
        if (this.stuckTransferMonitorInterval) {
            logWarn('WARM_TRANSFER', 'Stuck transfer monitor already running');
            return;
        }

        logInfo('WARM_TRANSFER', `Starting stuck transfer monitor (checking every ${intervalMs / 1000}s)`);
        
        this.stuckTransferMonitorInterval = setInterval(async () => {
            try {
                await this.checkAndFailStuckTransfers();
            } catch (error) {
                logError('WARM_TRANSFER', `Error in stuck transfer monitor: ${error.message}`, {
                    error: error.stack
                });
            }
        }, intervalMs);

        // Run immediately on start
        this.checkAndFailStuckTransfers().catch(err => {
            logError('WARM_TRANSFER', `Error in initial stuck transfer check: ${err.message}`);
        });
    }

    stopStuckTransferMonitor() {
        if (this.stuckTransferMonitorInterval) {
            clearInterval(this.stuckTransferMonitorInterval);
            this.stuckTransferMonitorInterval = null;
            logInfo('WARM_TRANSFER', 'Stuck transfer monitor stopped');
        }
    }

    async checkAndFailStuckTransfers(maxAgeMinutes = 5) {
        const incompletePhases = [
            TRANSFER_PHASES.INITIATED,
            TRANSFER_PHASES.LEAD_ON_HOLD,
            TRANSFER_PHASES.DIALING_REP,
            TRANSFER_PHASES.REP_ANSWERED,
            TRANSFER_PHASES.WHISPER_BRIEFING,
            TRANSFER_PHASES.BRIEFING_COMPLETE,
            TRANSFER_PHASES.AWAITING_HANDOFF,
            TRANSFER_PHASES.HANDOFF_IN_PROGRESS
        ];

        const cutoffTime = new Date(Date.now() - maxAgeMinutes * 60 * 1000).toISOString();

        // Fetch all recent transfers and filter in-memory
        // Phase is stored inside disposition JSON, so we can't query it directly
        // Use transfer_timestamp as the timestamp column
        const { data: rawTransfers, error } = await supabase
            .from('call_transfers')
            .select('*')
            .lt('transfer_timestamp', cutoffTime)
            .neq('transfer_status', 'completed')
            .neq('transfer_status', 'failed')
            .neq('transfer_status', 'declined')
            .limit(100);

        if (error) {
            logError('WARM_TRANSFER', `Error fetching transfers for stuck check: ${error.message}`);
            return;
        }

        if (!rawTransfers || rawTransfers.length === 0) {
            return; // No potential stuck transfers
        }

        // Enrich and filter for incomplete phases
        const stuckTransfers = rawTransfers
            .map(raw => enrichTransferRecord(raw))
            .filter(transfer => transfer.phase && incompletePhases.includes(transfer.phase));

        if (stuckTransfers.length === 0) {
            return; // No stuck transfers
        }

        logWarn('WARM_TRANSFER', `Found ${stuckTransfers.length} stuck transfers older than ${maxAgeMinutes} minutes`, {
            transferIds: stuckTransfers.map(t => t.id),
            phases: stuckTransfers.map(t => t.phase)
        });

        // Process each stuck transfer
        for (const transfer of stuckTransfers) {
            try {
                const ageMinutes = Math.round((Date.now() - new Date(transfer.transfer_timestamp).getTime()) / 60000);
                
                logWarn('WARM_TRANSFER', `Failing stuck transfer`, {
                    transferId: transfer.id,
                    phase: transfer.phase,
                    ageMinutes,
                    organizationId: transfer.organization_id
                });

                await this.handleTransferFailure(
                    transfer.id,
                    `Transfer stuck in ${transfer.phase} phase for ${ageMinutes} minutes (safety timeout)`,
                    transfer.phase,
                    transfer.organization_id
                );
            } catch (err) {
                logError('WARM_TRANSFER', `Error failing stuck transfer ${transfer.id}: ${err.message}`, {
                    transferId: transfer.id,
                    error: err.stack
                });
            }
        }
    }

    // ============================================================================
    // WARM TRANSFER V2 - FASTER MODE
    // Lead joins conference muted (no hold music), agent briefs in-conference
    // ============================================================================

    /**
     * Initiate Warm Transfer V2 - Faster mode where lead is in conference (muted) during briefing
     */
    async initiateWarmTransferV2({
        callSid,
        ultravoxCallId,
        organizationId,
        campaignId,
        leadData,
        transferNumber,
        transferReason,
        transferNotes,
        conversationSummary,
        aiProvidedLeadName
    }) {
        const transferId = uuidv4();
        const conferenceName = `warm-v2-${transferId.substring(0, 8)}`;
        
        whisperPhaseLog('V2_INITIATED', transferId, { callSid, organizationId, campaignId, transferNumber });
        logInfo('WARM_TRANSFER_V2', `Initiating V2 warm transfer for call ${callSid}`, {
            transferId,
            conferenceName,
            organizationId,
            campaignId,
            transferNumber
        });

        try {
            const campaign = await this.getCampaignWithAgent(campaignId, organizationId);
            if (!campaign) {
                throw new Error(`Campaign ${campaignId} not found`);
            }

            const twilioClient = await getTwilioClientForOrganization(organizationId);
            if (!twilioClient) {
                throw new Error(`Failed to get Twilio client for organization ${organizationId}`);
            }

            // Create transfer record with V2 marker
            const transferRecord = await this.createTransferRecordV2({
                callSid,
                ultravoxCallId,
                organizationId,
                campaignId,
                conferenceName,
                transferNumber,
                transferReason,
                transferNotes,
                leadData,
                agentVoiceConfig: campaign.agent?.voice_config || campaign.agent?.voice,
                conversationSummary,
                aiProvidedLeadName
            });

            await this.updateTransferPhase(transferRecord.id, TRANSFER_PHASES.INITIATED, organizationId);

            // V2 TWO-STEP TWIML HANDOFF:
            // Step 1: End Ultravox call and send a neutral TwiML to stop the <Stream>
            // Step 2: Update to Conference TwiML after a brief delay
            //
            // This ensures the media stream is fully disconnected before joining the conference.
            
            // STEP 1A: End the Ultravox call via API
            if (ultravoxCallId) {
                try {
                    logInfo('WARM_TRANSFER_V2', `Step 1A: Ending Ultravox call`, { ultravoxCallId, callSid, transferId });
                    const { endUltravoxCall } = await import('./ultravox.js');
                    await endUltravoxCall(ultravoxCallId);
                    logInfo('WARM_TRANSFER_V2', `Ultravox call ended successfully`, { ultravoxCallId, callSid });
                } catch (endErr) {
                    // Log but continue - Ultravox may have already ended
                    logWarn('WARM_TRANSFER_V2', `Ultravox end call warning (continuing): ${endErr.message}`, { 
                        ultravoxCallId, 
                        callSid,
                        errorCode: endErr.code 
                    });
                }
            } else {
                logWarn('WARM_TRANSFER_V2', `No ultravoxCallId provided, skipping Ultravox end call`, { callSid, transferId });
            }

            // STEP 1B: Send a transitional TwiML to stop the stream and play hold music
            // This TwiML will replace the <Stream> TwiML and give the caller audio while we prepare the conference
            // CRITICAL: This step MUST succeed for the conference join to work reliably
            const MAX_TRANSITION_RETRIES = 3;
            let transitionSuccess = false;
            
            for (let transitionAttempt = 1; transitionAttempt <= MAX_TRANSITION_RETRIES; transitionAttempt++) {
                try {
                    logInfo('WARM_TRANSFER_V2', `Step 1B: Sending transitional TwiML (attempt ${transitionAttempt}/${MAX_TRANSITION_RETRIES})`, { callSid });
                    
                    const transitionalTwiml = `
                        <Response>
                            <Play loop="10">http://com.twilio.music.classical.s3.amazonaws.com/ClockworkWaltz.mp3</Play>
                        </Response>
                    `;
                    
                    const updateResult = await twilioClient.calls(callSid).update({
                        twiml: transitionalTwiml
                    });
                    
                    logInfo('WARM_TRANSFER_V2', `Transitional TwiML applied successfully`, { 
                        callSid, 
                        callStatus: updateResult.status,
                        attempt: transitionAttempt
                    });
                    
                    transitionSuccess = true;
                    break;
                } catch (transitionError) {
                    logError('WARM_TRANSFER_V2', `Transitional TwiML failed (attempt ${transitionAttempt}/${MAX_TRANSITION_RETRIES}): ${transitionError.message}`, { 
                        callSid,
                        errorCode: transitionError.code,
                        errorStatus: transitionError.status
                    });
                    
                    if (transitionAttempt < MAX_TRANSITION_RETRIES) {
                        // Wait before retrying (300ms, 600ms)
                        const retryDelay = 300 * transitionAttempt;
                        await new Promise(resolve => setTimeout(resolve, retryDelay));
                    }
                }
            }
            
            if (!transitionSuccess) {
                // Transitional TwiML failed after all retries - this is a critical failure
                // The <Stream> may still be active, conference join will likely fail
                logError('WARM_TRANSFER_V2', `CRITICAL: Transitional TwiML failed after all retries, conference join may fail`, { callSid });
                // Still proceed - the conference TwiML update might still work
            }
            
            // Stabilization delay: Allow Twilio to fully process the TwiML change
            // The <Stream> WebSocket connection needs time to close after TwiML update
            const STABILIZATION_DELAY_MS = 800;
            logInfo('WARM_TRANSFER_V2', `Waiting ${STABILIZATION_DELAY_MS}ms for stream disconnection`, { callSid });
            await new Promise(resolve => setTimeout(resolve, STABILIZATION_DELAY_MS));

            // STEP 2: Verify call status before conference join
            let callActive = false;
            try {
                const callDetails = await twilioClient.calls(callSid).fetch();
                logInfo('WARM_TRANSFER_V2', `Step 2: Call status before conference join`, { 
                    callSid, 
                    status: callDetails.status 
                });
                
                if (callDetails.status === 'in-progress') {
                    callActive = true;
                } else if (['completed', 'failed', 'canceled', 'busy', 'no-answer'].includes(callDetails.status)) {
                    throw new Error(`Call ${callSid} is no longer active (status: ${callDetails.status})`);
                }
            } catch (statusError) {
                if (statusError.message.includes('no longer active')) {
                    throw statusError;
                }
                logWarn('WARM_TRANSFER_V2', `Call status check failed: ${statusError.message}`, { callSid });
            }
            
            if (!callActive) {
                logWarn('WARM_TRANSFER_V2', `Could not confirm call is active, proceeding anyway`, { callSid });
            }

            // V2: Add lead to conference (muted so they can hear but not speak)
            await this.addLeadToConferenceV2(twilioClient, callSid, conferenceName, transferRecord.id, organizationId);
            
            await this.updateTransferRecord(transferRecord.id, {
                phase: TRANSFER_PHASES.LEAD_ON_HOLD
            }, organizationId);

            await this.updateTransferPhase(transferRecord.id, TRANSFER_PHASES.DIALING_REP, organizationId);

            // V2: Dial rep - when they answer, both they and the agent join the same conference
            await this.dialRepresentativeV2(twilioClient, transferNumber, conferenceName, transferRecord.id, organizationId, campaign, callSid);

            this.activeTransfers.set(transferRecord.id, {
                callSid,
                ultravoxCallId,
                organizationId,
                campaignId,
                conferenceName,
                transferNumber,
                leadData,
                campaign,
                transferRecord,
                version: 2
            });

            // Start the 20-second fallback timer
            this.startV2FallbackTimer(transferRecord.id, organizationId, conferenceName);

            logInfo('WARM_TRANSFER_V2', `V2 warm transfer initiated successfully`, {
                transferId: transferRecord.id,
                conferenceName,
                phase: TRANSFER_PHASES.DIALING_REP
            });

            return {
                success: true,
                transferId: transferRecord.id,
                conferenceName,
                phase: TRANSFER_PHASES.DIALING_REP,
                version: 2
            };

        } catch (error) {
            logError('WARM_TRANSFER_V2', `Failed to initiate V2 warm transfer: ${error.message}`, {
                callSid,
                organizationId,
                error: error.stack
            });
            throw error;
        }
    }

    /**
     * Create transfer record with V2 metadata marker
     */
    async createTransferRecordV2({
        callSid,
        ultravoxCallId,
        organizationId,
        campaignId,
        conferenceName,
        transferNumber,
        transferReason,
        transferNotes,
        leadData,
        agentVoiceConfig,
        conversationSummary,
        aiProvidedLeadName
    }) {
        const crmLeadName = leadData?.full_name || null;
        
        const isGenericPlaceholder = (name) => {
            if (!name) return true;
            const normalized = name.toLowerCase().trim();
            const genericNames = [
                'caller', 'the caller', 'a caller',
                'customer', 'the customer', 'a customer', 'valued customer',
                'client', 'the client', 'a client',
                'lead', 'the lead', 'a lead',
                'person', 'the person', 'a person',
                'user', 'the user', 'a user',
                'sir', 'ma\'am', 'sir/ma\'am', 'friend', 'there',
                'unknown', 'n/a', 'na', 'none', 'not provided', 'not available'
            ];
            return genericNames.includes(normalized);
        };
        
        const aiNameIsGeneric = isGenericPlaceholder(aiProvidedLeadName);
        const leadName = (!aiNameIsGeneric && aiProvidedLeadName) ? aiProvidedLeadName : crmLeadName;
        
        logInfo('WARM_TRANSFER_V2', `📛 V2 Lead name resolution`, {
            aiProvidedLeadName: aiProvidedLeadName || 'NULL',
            aiNameIsGeneric,
            crmLeadName: crmLeadName || 'NULL',
            resolvedLeadName: leadName || 'NULL'
        });

        const warmTransferState = {
            phase: TRANSFER_PHASES.INITIATED,
            whisper_status: WHISPER_STATUS.PENDING,
            conference_name: conferenceName,
            lead_context: leadData || {},
            lead_name: leadName,
            agent_voice_config: agentVoiceConfig || {},
            conversation_summary: conversationSummary || null,
            warm_transfer_version: 2, // V2 marker
            v2_fallback_timer_started: false,
            metadata: {
                ultravox_call_id: ultravoxCallId,
                campaign_id: campaignId,
                transfer_reason: transferReason,
                transfer_notes: transferNotes,
                ai_provided_lead_name: aiProvidedLeadName || null,
                version: 2
            }
        };

        const { data, error } = await supabase
            .from('call_transfers')
            .insert({
                call_sid: callSid,
                organization_id: organizationId,
                transfer_type: 'warm_v2',
                transfer_number: transferNumber,
                transfer_status: 'initiated',
                transfer_notes: transferNotes || null,
                transfer_timestamp: new Date().toISOString(),
                campaign_id: campaignId,
                lead_id: leadData?.id || null,
                disposition: serializeWarmTransferState(warmTransferState)
            })
            .select()
            .single();

        if (error) {
            logError('WARM_TRANSFER_V2', `Error creating V2 transfer record: ${error.message}`);
            throw error;
        }

        return enrichTransferRecord(data);
    }

    /**
     * V2: Add lead to conference - muted so they can hear but not speak
     * 
     * IMPORTANT: The Ultravox call should be ended BEFORE calling this function
     * to ensure the Twilio media stream is disconnected. This is handled in initiateWarmTransferV2.
     * 
     * The lead is muted=true, which means:
     * - Their MICROPHONE is muted (they cannot speak)
     * - Their SPEAKER is NOT muted (they CAN hear everything in the conference)
     * 
     * This allows the lead to hear the AI briefing the rep, then when unmuted they can speak.
     */
    async addLeadToConferenceV2(twilioClient, callSid, conferenceName, transferId, organizationId) {
        logInfo('WARM_TRANSFER_V2', `Adding lead to V2 conference (muted, can hear conference audio)`, { callSid, conferenceName, transferId });

        try {
            // Note: &amp; is required for XML encoding in TwiML
            const conferenceStatusCallback = `${APP_BASE_URL}/api/v1/webhooks/warm-transfer/conference-status?transferId=${transferId}&amp;version=2`;
            
            // V2: Lead joins muted so they can hear the briefing but not interrupt
            // waitUrl provides audio while waiting for conference to start (if needed)
            const twiml = `
                <Response>
                    <Dial>
                        <Conference 
                            waitUrl="http://twimlets.com/holdmusic?Bucket=com.twilio.music.classical"
                            statusCallback="${conferenceStatusCallback}"
                            statusCallbackEvent="start end join leave"
                            beep="false"
                            muted="true"
                            startConferenceOnEnter="true"
                            endConferenceOnExit="false">
                            ${conferenceName}
                        </Conference>
                    </Dial>
                </Response>
            `;

            // Attempt to update the call with retry logic for transient Twilio errors
            const MAX_RETRIES = 2;
            let lastError = null;
            
            for (let attempt = 1; attempt <= MAX_RETRIES; attempt++) {
                try {
                    logInfo('WARM_TRANSFER_V2', `Updating call TwiML (attempt ${attempt}/${MAX_RETRIES})`, { callSid, conferenceName });
                    
                    const updateResult = await twilioClient.calls(callSid).update({
                        twiml: twiml
                    });
                    
                    logInfo('WARM_TRANSFER_V2', `Call TwiML update successful`, { 
                        callSid, 
                        conferenceName,
                        callStatus: updateResult.status,
                        attempt 
                    });
                    
                    // Success - break out of retry loop
                    lastError = null;
                    break;
                } catch (updateError) {
                    lastError = updateError;
                    logError('WARM_TRANSFER_V2', `Call TwiML update failed (attempt ${attempt}/${MAX_RETRIES}): ${updateError.message}`, { 
                        callSid, 
                        conferenceName,
                        errorCode: updateError.code,
                        errorStatus: updateError.status,
                        errorDetails: updateError.moreInfo || updateError.details,
                        attempt
                    });
                    
                    if (attempt < MAX_RETRIES) {
                        // Wait before retrying
                        const retryDelay = 300;
                        logInfo('WARM_TRANSFER_V2', `Waiting ${retryDelay}ms before retry`, { callSid, attempt });
                        await new Promise(resolve => setTimeout(resolve, retryDelay));
                    }
                }
            }
            
            if (lastError) {
                throw lastError;
            }

            await this.updateTransferRecord(transferId, {
                lead_call_sid: callSid
            }, organizationId);

            logInfo('WARM_TRANSFER_V2', `Lead added to V2 conference successfully (muted, can hear audio)`, { callSid, conferenceName });
        } catch (error) {
            logError('WARM_TRANSFER_V2', `Error adding lead to V2 conference: ${error.message}`, { 
                callSid, 
                conferenceName,
                errorCode: error.code,
                errorStatus: error.status,
                errorStack: error.stack?.substring(0, 500)
            });
            throw error;
        }
    }

    /**
     * V2: Dial representative - when they answer, join conference with agent
     */
    async dialRepresentativeV2(twilioClient, transferNumber, conferenceName, transferId, organizationId, campaign, callSid) {
        logInfo('WARM_TRANSFER_V2', `V2: Dialing representative for in-conference briefing`, { transferNumber, conferenceName, transferId });

        try {
            // V2 webhook: When rep answers, they join conference AND agent starts briefing
            const repTwimlUrl = `${APP_BASE_URL}/api/v1/webhooks/warm-transfer/rep-answer-twiml-v2?transferId=${transferId}&conferenceName=${encodeURIComponent(conferenceName)}`;
            // Note: &amp; is required for XML encoding in TwiML status callbacks
            const callbackUrl = `${APP_BASE_URL}/api/v1/webhooks/warm-transfer/rep-status?transferId=${transferId}&amp;conferenceName=${encodeURIComponent(conferenceName)}&amp;version=2`;

            let callerId = null;
            
            if (callSid) {
                const { data: callRecord } = await supabase
                    .from('calls')
                    .select('from_did, from_number')
                    .eq('call_sid', callSid)
                    .single();
                
                callerId = callRecord?.from_did || callRecord?.from_number;
            }

            if (!callerId) {
                const { data: orgData } = await supabase
                    .from('organizations')
                    .select('default_outbound_did')
                    .eq('id', organizationId)
                    .single();
                callerId = orgData?.default_outbound_did;
            }

            if (!callerId) {
                const { data: phoneData } = await supabase
                    .from('phone_numbers')
                    .select('phone_number')
                    .eq('organization_id', organizationId)
                    .eq('status', 'active')
                    .limit(1)
                    .single();
                callerId = phoneData?.phone_number;
            }

            if (!callerId && callSid) {
                try {
                    const twilioCall = await twilioClient.calls(callSid).fetch();
                    callerId = twilioCall.from;
                } catch (e) {
                    logWarn('WARM_TRANSFER_V2', `Could not fetch caller ID from Twilio: ${e.message}`);
                }
            }

            if (!callerId) {
                throw new Error('No valid caller ID available for rep dial');
            }

            logInfo('WARM_TRANSFER_V2', `Creating V2 outbound call to rep`, {
                transferNumber,
                callerId,
                repTwimlUrl
            });

            const repCall = await twilioClient.calls.create({
                to: transferNumber,
                from: callerId,
                url: repTwimlUrl,
                statusCallback: callbackUrl,
                statusCallbackEvent: ['initiated', 'ringing', 'answered', 'completed'],
                statusCallbackMethod: 'POST',
                machineDetection: 'Enable',
                machineDetectionTimeout: 5
            });

            logInfo('WARM_TRANSFER_V2', `V2 rep dial initiated`, {
                transferId,
                repCallSid: repCall.sid,
                transferNumber
            });

        } catch (error) {
            logError('WARM_TRANSFER_V2', `Error dialing rep for V2: ${error.message}`, { transferNumber, conferenceName });
            throw error;
        }
    }

    /**
     * V2: Create a separate agent leg that joins the conference to brief the rep
     * Agent joins as normal participant - lead is muted so can hear but not interrupt
     * Uses Twilio Conference Participant API to add agent to existing conference
     */
    async createV2AgentLeg(transferId, organizationId, conferenceName) {
        const MAX_RETRY_ATTEMPTS = 5;
        const RETRY_DELAY_MS = 500;

        logInfo('WARM_TRANSFER_V2', `Creating V2 agent leg for conference briefing`, {
            transferId,
            conferenceName
        });

        try {
            const { data: rawRecord } = await supabase
                .from('call_transfers')
                .select('*')
                .eq('id', transferId)
                .single();

            if (!rawRecord) {
                throw new Error(`Transfer record ${transferId} not found`);
            }

            const transferRecord = enrichTransferRecord(rawRecord);

            // Get campaign and prepare prompt
            const campaign = await this.getCampaignWithAgent(
                transferRecord.metadata?.campaign_id,
                organizationId
            );

            const transcript = await this.getCallTranscript(
                transferRecord.metadata?.ultravox_call_id
            );

            let extractedIdentity = null;
            try {
                if (campaign?.agent?.prompt) {
                    extractedIdentity = IdentityExtractor.extractIdentity(campaign.agent.prompt);
                }
            } catch (e) {
                logWarn('WARM_TRANSFER_V2', `Identity extraction failed: ${e.message}`);
            }

            const whisperV2Prompt = WhisperPromptBuilder.buildUltravoxWhisperV2Prompt({
                campaign,
                leadData: transferRecord.lead_context,
                resolvedLeadName: transferRecord.lead_name,
                transcript,
                transferReason: transferRecord.metadata?.transfer_reason,
                transferNotes: transferRecord.metadata?.transfer_notes,
                transferId,
                extractedIdentity
            });

            const agentVoice = campaign?.agent?.voice || 'Conversationalist-English';

            // Create Ultravox call for the agent
            const whisperV2CallConfig = {
                systemPrompt: whisperV2Prompt,
                model: 'fixie-ai/ultravox-v0.7',
                voice: agentVoice,
                recordingEnabled: true,
                temperature: 0.3,
                firstSpeaker: 'FIRST_SPEAKER_AGENT',
                medium: { "twilio": {} },
                selectedTools: [
                    { "toolName": "hangUp" },
                    {
                        temporaryTool: {
                            modelToolName: 'handoffV2',
                            description: 'Unmute the lead and remove yourself from the call. Call this IMMEDIATELY after your briefing or when the rep says they are ready. This connects the lead to the representative.',
                            automaticParameters: [
                                { name: "callId", location: "PARAMETER_LOCATION_BODY", knownValue: "KNOWN_PARAM_CALL_ID" }
                            ],
                            dynamicParameters: [],
                            http: {
                                baseUrlPattern: `${APP_BASE_URL}/api/v1/webhooks/warm-transfer/confirmHandoffV2/${transferId}`,
                                httpMethod: 'POST'
                            }
                        }
                    }
                ]
            };

            const ultravoxResult = await createUltravoxCall({
                call_type: 'whisper_briefing_v2',
                organization_id: organizationId,
                callConfig: whisperV2CallConfig
            });

            if (!ultravoxResult?.joinUrl) {
                throw new Error('Failed to create V2 Ultravox call - no joinUrl returned');
            }

            // Update transfer record with Ultravox call ID
            await this.updateTransferRecord(transferId, {
                phase: TRANSFER_PHASES.WHISPER_BRIEFING,
                whisper_status: WHISPER_STATUS.BRIEFING,
                briefing_started_at: new Date().toISOString(),
                whisper_prompt_used: whisperV2Prompt,
                whisper_ultravox_call_id: ultravoxResult.callId
            }, organizationId);

            const twilioClient = await getTwilioClientForOrganization(organizationId);

            // Wait for conference to exist (with retry logic)
            let conferenceSid = null;
            for (let attempt = 0; attempt < MAX_RETRY_ATTEMPTS; attempt++) {
                const conferences = await twilioClient.conferences.list({
                    friendlyName: conferenceName,
                    status: 'in-progress',
                    limit: 1
                });

                if (conferences.length > 0) {
                    conferenceSid = conferences[0].sid;
                    break;
                }

                logWarn('WARM_TRANSFER_V2', `Conference not found, attempt ${attempt + 1}/${MAX_RETRY_ATTEMPTS}`, { transferId, conferenceName });
                await new Promise(resolve => setTimeout(resolve, RETRY_DELAY_MS));
            }

            if (!conferenceSid) {
                throw new Error(`Conference ${conferenceName} not found after ${MAX_RETRY_ATTEMPTS} attempts`);
            }

            // Get org's caller ID for the agent leg
            const { data: orgData } = await supabase
                .from('organizations')
                .select('twilio_phone_number, twiml_app_sid')
                .eq('id', organizationId)
                .single();
            
            const callerId = orgData?.twilio_phone_number || process.env.TWILIO_CALLER_ID;

            // XML-escape function for safe embedding in TwiML
            const xmlEscape = (str) => str
                .replace(/&/g, '&amp;')
                .replace(/</g, '&lt;')
                .replace(/>/g, '&gt;')
                .replace(/"/g, '&quot;')
                .replace(/'/g, '&apos;');

            const xmlEscapedJoinUrl = xmlEscape(ultravoxResult.joinUrl);
            const xmlEscapedConferenceName = xmlEscape(conferenceName);

            // Build inline TwiML that:
            // 1. Starts the Ultravox stream (for AI agent audio)
            // 2. Joins the EXISTING conference by friendlyName (conference already verified to exist above)
            // CRITICAL: Using calls.create() with inline twiml bypasses the TwiML app
            // which would otherwise intercept self-calls to org numbers
            // The conference name format is deterministic: "warm-v2-{transferId first 8 chars}"
            const agentLegTwiml = `<?xml version="1.0" encoding="UTF-8"?>
<Response>
    <Start>
        <Stream url="${xmlEscapedJoinUrl}" />
    </Start>
    <Dial>
        <Conference 
            beep="false"
            muted="false"
            startConferenceOnEnter="false"
            endConferenceOnExit="false">
            ${xmlEscapedConferenceName}
        </Conference>
    </Dial>
</Response>`;

            logInfo('WARM_TRANSFER_V2', `Creating V2 agent leg call with inline TwiML (bypasses TwiML app)`, {
                transferId,
                conferenceName,
                conferenceSid,
                callerId,
                joinUrlLength: ultravoxResult.joinUrl.length,
                note: 'Conference existence verified above before agent leg creation'
            });

            // Use calls.create() with inline twiml parameter
            // This BYPASSES the TwiML app completely - the twiml param takes precedence
            // over any applicationSid or url configured on the From number
            // Ref: https://www.twilio.com/docs/voice/api/call-resource#create-a-call-resource
            const agentCall = await twilioClient.calls.create({
                from: callerId,
                to: callerId,
                twiml: agentLegTwiml,
                statusCallback: `${APP_BASE_URL}/api/v1/webhooks/warm-transfer/v2-agent-leg-status?transferId=${transferId}`,
                statusCallbackEvent: ['initiated', 'ringing', 'answered', 'completed']
            });

            const agentCallSid = agentCall.sid;

            logInfo('WARM_TRANSFER_V2', `V2 agent leg call created and joining conference`, {
                transferId,
                agentCallSid,
                conferenceSid,
                conferenceName,
                ultravoxCallId: ultravoxResult.callId
            });

            // Store the agent call SID for later removal
            await this.updateTransferRecord(transferId, {
                v2_agent_call_sid: agentCallSid
            }, organizationId);

            return {
                success: true,
                agentCallSid: agentCallSid,
                ultravoxCallId: ultravoxResult.callId
            };

        } catch (error) {
            logError('WARM_TRANSFER_V2', `Error creating V2 agent leg: ${error.message}`, {
                transferId,
                error: error.stack
            });
            throw error;
        }
    }

    /**
     * V2: Execute handoff - unmute lead, kick agent from conference
     */
    async executeHandoffV2(transferId, organizationId) {
        logInfo('WARM_TRANSFER_V2', `Executing V2 handoff - unmuting lead and removing agent`, { transferId });

        try {
            const { data: rawTransferRecord } = await supabase
                .from('call_transfers')
                .select('*')
                .eq('id', transferId)
                .eq('organization_id', organizationId)
                .single();

            if (!rawTransferRecord) {
                throw new Error(`Transfer record ${transferId} not found`);
            }

            const transferRecord = enrichTransferRecord(rawTransferRecord);
            const conferenceName = transferRecord.conference_name;

            // Cancel the fallback timer if it's running
            this.cancelV2FallbackTimer(transferId);

            await this.updateTransferRecord(transferId, {
                phase: TRANSFER_PHASES.HANDOFF_IN_PROGRESS,
                handoff_started_at: new Date().toISOString()
            }, organizationId);

            const twilioClient = await getTwilioClientForOrganization(organizationId);

            // Find the conference by name
            const conferences = await twilioClient.conferences.list({
                friendlyName: conferenceName,
                status: 'in-progress',
                limit: 1
            });

            if (conferences.length === 0) {
                throw new Error(`Conference ${conferenceName} not found`);
            }

            const conferenceSid = conferences[0].sid;

            // Get all participants
            const participants = await twilioClient.conferences(conferenceSid).participants.list();

            logInfo('WARM_TRANSFER_V2', `V2 conference participants`, {
                transferId,
                conferenceSid,
                participantCount: participants.length,
                participantSids: participants.map(p => p.callSid)
            });

            // Find and unmute the lead
            const leadCallSid = transferRecord.lead_call_sid;
            const leadParticipant = participants.find(p => p.callSid === leadCallSid);

            if (leadParticipant) {
                await twilioClient.conferences(conferenceSid)
                    .participants(leadParticipant.callSid)
                    .update({ muted: false });
                
                logInfo('WARM_TRANSFER_V2', `✅ Lead unmuted in V2 conference`, {
                    transferId,
                    leadCallSid
                });
            } else {
                logWarn('WARM_TRANSFER_V2', `Lead participant not found in conference`, {
                    transferId,
                    leadCallSid,
                    availableParticipants: participants.map(p => p.callSid)
                });
            }

            // V2 FIXED: Use the stored v2_agent_call_sid to remove the agent leg
            const v2AgentCallSid = transferRecord.v2_agent_call_sid;
            const repCallSid = transferRecord.rep_call_sid || transferRecord.whisper_call_sid;

            if (v2AgentCallSid) {
                // Find and kick the specific agent leg by its call SID
                const agentParticipant = participants.find(p => p.callSid === v2AgentCallSid);
                
                if (agentParticipant) {
                    try {
                        await twilioClient.conferences(conferenceSid)
                            .participants(agentParticipant.callSid)
                            .remove();
                        
                        logInfo('WARM_TRANSFER_V2', `✅ Agent leg kicked from V2 conference`, {
                            transferId,
                            agentCallSid: v2AgentCallSid
                        });
                    } catch (kickError) {
                        logWarn('WARM_TRANSFER_V2', `Could not kick agent leg (may have already left): ${kickError.message}`);
                    }
                } else {
                    // Fallback: try to hang up the agent call directly
                    try {
                        await twilioClient.calls(v2AgentCallSid).update({ status: 'completed' });
                        logInfo('WARM_TRANSFER_V2', `✅ Agent leg call ended directly`, { transferId, agentCallSid: v2AgentCallSid });
                    } catch (hangupError) {
                        logWarn('WARM_TRANSFER_V2', `Could not hang up agent leg: ${hangupError.message}`);
                    }
                }
            } else {
                // Fallback for older flows: find any participant that isn't lead or rep
                const agentParticipant = participants.find(p => 
                    p.callSid !== leadCallSid && 
                    p.callSid !== repCallSid
                );

                if (agentParticipant) {
                    try {
                        await twilioClient.conferences(conferenceSid)
                            .participants(agentParticipant.callSid)
                            .remove();
                        
                        logInfo('WARM_TRANSFER_V2', `✅ Agent kicked from V2 conference (fallback method)`, {
                            transferId,
                            agentCallSid: agentParticipant.callSid
                        });
                    } catch (kickError) {
                        logWarn('WARM_TRANSFER_V2', `Could not kick agent (may have already left): ${kickError.message}`);
                    }
                }
            }

            // Mark transfer as completed
            await this.updateTransferRecord(transferId, {
                phase: TRANSFER_PHASES.COMPLETED,
                handoff_completed_at: new Date().toISOString(),
                whisper_status: WHISPER_STATUS.COMPLETED
            }, organizationId);

            await supabase
                .from('call_transfers')
                .update({ transfer_status: 'completed' })
                .eq('id', transferId)
                .eq('organization_id', organizationId);

            this.activeTransfers.delete(transferId);

            logInfo('WARM_TRANSFER_V2', `✅ V2 handoff completed successfully`, { transferId });

        } catch (error) {
            logError('WARM_TRANSFER_V2', `Error executing V2 handoff: ${error.message}`, {
                transferId,
                error: error.stack
            });
            throw error;
        }
    }

    /**
     * V2: Start 20-second fallback timer
     * If handoffV2 tool isn't called within 20 seconds, auto-execute handoff
     */
    startV2FallbackTimer(transferId, organizationId, conferenceName) {
        const FALLBACK_TIMEOUT_MS = 20000; // 20 seconds

        logInfo('WARM_TRANSFER_V2', `Starting V2 fallback timer (${FALLBACK_TIMEOUT_MS}ms)`, { transferId });

        const timeoutId = setTimeout(async () => {
            try {
                // Check if handoff was already executed
                const { data: rawRecord } = await supabase
                    .from('call_transfers')
                    .select('disposition')
                    .eq('id', transferId)
                    .single();

                const transferRecord = enrichTransferRecord(rawRecord);

                if (transferRecord.phase === TRANSFER_PHASES.COMPLETED || 
                    transferRecord.phase === TRANSFER_PHASES.FAILED) {
                    logInfo('WARM_TRANSFER_V2', `Fallback timer: Transfer already completed/failed, skipping`, { transferId });
                    return;
                }

                logWarn('WARM_TRANSFER_V2', `⚠️ V2 fallback triggered - handoffV2 not called within timeout`, { transferId });

                // Execute the handoff automatically
                await this.executeHandoffV2(transferId, organizationId);

                logInfo('WARM_TRANSFER_V2', `✅ V2 fallback handoff executed successfully`, { transferId });

            } catch (error) {
                logError('WARM_TRANSFER_V2', `Error in V2 fallback timer: ${error.message}`, {
                    transferId,
                    error: error.stack
                });
            }
        }, FALLBACK_TIMEOUT_MS);

        // Store timeout ID for potential cancellation
        if (!this.v2FallbackTimers) {
            this.v2FallbackTimers = new Map();
        }
        this.v2FallbackTimers.set(transferId, timeoutId);
    }

    /**
     * V2: Cancel fallback timer when handoff is explicitly called
     */
    cancelV2FallbackTimer(transferId) {
        if (this.v2FallbackTimers && this.v2FallbackTimers.has(transferId)) {
            clearTimeout(this.v2FallbackTimers.get(transferId));
            this.v2FallbackTimers.delete(transferId);
            logInfo('WARM_TRANSFER_V2', `Cancelled V2 fallback timer`, { transferId });
        }
    }
}

export default new WarmTransferOrchestrator();
export { TRANSFER_PHASES, WHISPER_STATUS, enrichTransferRecord };
