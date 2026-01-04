import https from 'https';
import dotenv from 'dotenv';
import { getPrompt, getPromptWithMetadata } from '../../organizations/services/prompts.js'; // Import centralized getPrompt functions
import { createClient } from '@supabase/supabase-js';
import unifiedConcurrencyManager from './UnifiedConcurrencyManager.js';
import { rateLimiterManager } from './AdaptiveRateLimiter.js';
import { logInfo, logError, logWarn } from '../../../shared/logger.js';
import { debugLog, webhookLog, campaignLog, logCampaignDebug, logWebhookDebug, logDIDDebug } from '../../../shared/logging-config.js';
import ContextAwarenessEngine from '../../campaigns/services/ContextAwarenessEngine.js';
import PromptBuilder from '../../campaigns/services/PromptBuilder.js';
import { buildSelectedTools, buildEmailIntakeTool } from './ToolRegistry.js';
import PromptInjectionService from '../../../shared/services/PromptInjectionService.js';
import emailIntakeService from '../../integrations/services/EmailIntakeService.js';

dotenv.config();

// Initialize Supabase client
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

const ULTRAVOX_API_KEY = process.env.ULTRAVOX_API_KEY;
const ULTRAVOX_API_URL = 'https://api.ultravox.ai/api/calls';

// Use APP_BASE_URL (which exists in environment) instead of BASE_URL (which doesn't)
// This ensures Ultravox tool webhooks point to the correct backend URL
const BASE_URL = process.env.APP_BASE_URL || process.env.DEV_BACKEND_URL;

if (!BASE_URL) {
  throw new Error('❌ CRITICAL: APP_BASE_URL or DEV_BACKEND_URL must be set for Ultravox tool webhooks to work');
}

// Old SYSTEM_PROMPT and other hardcoded prompts are now fetched via getPrompt('PROMPT_NAME', organization_id)


// Define BASE callConfig at the top level - these are the defaults
export const baseCallConfig = {
    // systemPrompt will be selected dynamically
    model: 'fixie-ai/ultravox-v0.7', // Default model
    voice: 'Conversationalist-English', // Default voice (girl voice is e5562b04-3d9b-401d-95de-27817ef40083)
    recordingEnabled: true,
    temperature: 0.3, // Default temperature
    firstSpeaker: 'FIRST_SPEAKER_AGENT', // Default first speaker - AI greets first
    medium: { "twilio": {} },
    experimentalSettings: {
        dynamicEndpointing: true
    },
    selectedTools: [
        { "toolName": "hangUp" },
        {
            temporaryTool: {
                modelToolName: 'updateInterestLevel',
                description: 'Update the interest level and notes for the current call',
                dynamicParameters: [
                    {
                        name: 'interestLevel',
                        location: 'PARAMETER_LOCATION_BODY',
                        schema: {
                            type: 'string',
                            enum: ['high', 'medium', 'low', 'not_interested'],
                            description: 'The level of interest shown by the lead'
                        },
                        required: true
                    },
                    {
                        name: 'notes',
                        location: 'PARAMETER_LOCATION_BODY',
                        schema: {
                            type: 'string',
                            description: 'Additional notes about the lead\'s interest and requirements'
                        },
                        required: false
                    }
                ],
                http: {
                    baseUrlPattern: `${BASE_URL}/api/v1/update-interest`,
                    httpMethod: 'POST'
                }
            }
        },
        {
            temporaryTool: {
                modelToolName: 'voicemailDetectionHangup',
                description: 'End the current call immediately when voicemail is detected',
                automaticParameters: [
                    {
                        name: "callId",
                        location: "PARAMETER_LOCATION_BODY",
                        knownValue: "KNOWN_PARAM_CALL_ID"
                    }
                ],
                dynamicParameters: [
                    {
                        name: 'reason',
                        location: 'PARAMETER_LOCATION_BODY',
                        schema: {
                            type: 'string',
                            description: 'The reason for ending the call (e.g., "voicemail detected", "answering machine detected")'
                        },
                        required: true
                    }
                ],
                http: {
                    baseUrlPattern: `${BASE_URL}/api/v1/voicemail-detection`,
                    httpMethod: 'POST'
                }
            }
        },
        {
            temporaryTool: {
                modelToolName: "initiateTransfer",
                description: "Execute warm transfer immediately to connect caller to the specified person or team. Call this tool INSTANTLY when transfer destination is confirmed - do not announce the transfer verbally, do not say 'connecting you' or 'one moment', just call the tool silently. The transfer mechanism provides feedback to the caller automatically.",
                automaticParameters: [
                    {
                        name: "callId",
                        location: "PARAMETER_LOCATION_BODY",
                        knownValue: "KNOWN_PARAM_CALL_ID"
                    }
                ],
                dynamicParameters: [
                    {
                        name: 'reason',
                        location: 'PARAMETER_LOCATION_BODY',
                        schema: {
                            type: 'string',
                            description: 'Reason for the transfer and notes about the lead\'s situation'
                        },
                        required: true
                    },
                    {
                        name: 'target',
                        location: 'PARAMETER_LOCATION_BODY',
                        schema: {
                            type: 'string',
                            description: 'Who the transfer should go to (e.g., "sales team", "manager", "technical support", "intake team")'
                        },
                        required: false
                    },
                    {
                        name: 'transfer_notes',
                        location: 'PARAMETER_LOCATION_BODY',
                        schema: {
                            type: 'string',
                            description: 'Additional notes about the transfer including caller context and conversation details'
                        },
                        required: false
                    },
                    {
                        name: 'conversationSummary',
                        location: 'PARAMETER_LOCATION_BODY',
                        schema: {
                            type: 'string',
                            description: 'A brief summary of the conversation with the lead including: key topics discussed, lead\'s interest level, specific concerns or questions raised, and any commitments made. This summary is used to brief the sales representative during warm transfers.'
                        },
                        required: false
                    }
                ],
                http: {
                    baseUrlPattern: `${BASE_URL}/api/v1/initiate-transfer`,
                    httpMethod: 'POST'
                }
            }
        },
        {
            temporaryTool: {
                modelToolName: "DoNotCallListAdd",
                description: "Adds the current caller to the do not call list upon their request. Only use this after confirming with the caller that they want to be added to the do not call list.",
                automaticParameters: [
                    {
                        name: "callId",
                        location: "PARAMETER_LOCATION_BODY",
                        knownValue: "KNOWN_PARAM_CALL_ID"
                    }
                ],
                dynamicParameters: [
                    {
                        name: 'reason',
                        location: 'PARAMETER_LOCATION_BODY',
                        schema: {
                            type: 'string',
                            description: 'The reason for adding the caller to the do not call list (e.g., "customer requested", "not interested in mortgage offers")'
                        },
                        required: true
                    },
                    {
                        name: 'confirmed',
                        location: 'PARAMETER_LOCATION_BODY',
                        schema: {
                            type: 'boolean',
                            description: 'Confirmation that the caller explicitly requested to be added to the do not call list'
                        },
                        required: true
                    }
                ],
                http: {
                    baseUrlPattern: `${BASE_URL}/api/v1/do-not-call`,
                    httpMethod: 'POST'
                }
            }
        },
        {
            temporaryTool: {
                modelToolName: "transferToVoicemail",
                description: "Transfer caller to the organization voicemail system when they want to leave a message. Use when caller explicitly requests to leave a voicemail, when no agents are available, or after business hours.",
                automaticParameters: [
                    {
                        name: "callId",
                        location: "PARAMETER_LOCATION_BODY",
                        knownValue: "KNOWN_PARAM_CALL_ID"
                    }
                ],
                dynamicParameters: [
                    {
                        name: 'reason',
                        location: 'PARAMETER_LOCATION_BODY',
                        schema: {
                            type: 'string',
                            description: 'Brief reason for the voicemail transfer (e.g., "caller requested voicemail", "after hours", "no agents available")'
                        },
                        required: false
                    },
                    {
                        name: 'caller_context',
                        location: 'PARAMETER_LOCATION_BODY',
                        schema: {
                            type: 'string',
                            description: 'Brief context about the caller or their inquiry to include in voicemail metadata'
                        },
                        required: false
                    }
                ],
                http: {
                    baseUrlPattern: `${BASE_URL}/api/v1/voicemail/transfer`,
                    httpMethod: 'POST'
                }
            }
        },
        {
            temporaryTool: {
                modelToolName: "submitIntakeToSalesforce",
                description: "Submit collected intake information directly to Salesforce during the call. Use this when you have gathered key information about the caller (name, contact details, case details) and the receptionist is configured for Salesforce integration. This creates a Lead, Case, or Contact record in Salesforce immediately.",
                automaticParameters: [
                    {
                        name: "ultravoxCallId",
                        location: "PARAMETER_LOCATION_BODY",
                        knownValue: "KNOWN_PARAM_CALL_ID"
                    }
                ],
                dynamicParameters: [
                    {
                        name: 'intakeData',
                        location: 'PARAMETER_LOCATION_BODY',
                        schema: {
                            type: 'object',
                            description: 'The intake information collected from the caller. Include fields like caller_name, caller_phone, caller_email, case_type, incident_description, etc.',
                            properties: {
                                caller_name: {
                                    type: 'string',
                                    description: 'Full name of the caller'
                                },
                                caller_phone: {
                                    type: 'string',
                                    description: 'Phone number of the caller'
                                },
                                caller_email: {
                                    type: 'string',
                                    description: 'Email address of the caller'
                                },
                                case_type: {
                                    type: 'string',
                                    description: 'Type of case or inquiry'
                                },
                                incident_description: {
                                    type: 'string',
                                    description: 'Detailed description of the incident or inquiry'
                                },
                                incident_date: {
                                    type: 'string',
                                    description: 'Date of the incident (if applicable)'
                                }
                            }
                        },
                        required: true
                    }
                ],
                http: {
                    baseUrlPattern: `${BASE_URL}/api/v1/salesforce/tools/submit_intake`,
                    httpMethod: 'POST'
                }
            }
        }
    ]
};

// Export DEFAULT selectedTools directly for use in other files
export const selectedTools = baseCallConfig.selectedTools;

/**
 * Resolves any voice input (name, id, or voice_id) to the correct voice_id for Ultravox
 * @param {string} voiceInput - Voice name, database id, or voice_id to resolve
 * @returns {Promise<string>} - Valid Ultravox voice_id
 */
async function resolveVoiceId(voiceInput) {
    if (!voiceInput) {
        return 'Conversationalist-English'; // Default to Kyle's voice
    }
    
    try {
        // First check if input is already a valid voice_id
        const { data: voiceByVoiceId, error: voiceByVoiceIdError } = await supabase
            .from('voices')
            .select('voice_id')
            .eq('voice_id', voiceInput)
            .eq('is_active', true)
            .single();
            
        if (!voiceByVoiceIdError && voiceByVoiceId) {
            return voiceByVoiceId.voice_id;
        }
        
        // Check if input matches database id (this is the problematic case)
        const { data: voiceById, error: voiceByIdError } = await supabase
            .from('voices')
            .select('voice_id')
            .eq('id', voiceInput)
            .eq('is_active', true)
            .single();
            
        if (!voiceByIdError && voiceById) {
            console.log(`🔄 VOICE RESOLUTION: Converted database id "${voiceInput}" to voice_id "${voiceById.voice_id}"`);
            return voiceById.voice_id;
        }
        
        // Check if input matches name
        const { data: voiceByName, error: voiceByNameError } = await supabase
            .from('voices')
            .select('voice_id')
            .eq('name', voiceInput)
            .eq('is_active', true)
            .single();
            
        if (!voiceByNameError && voiceByName) {
            console.log(`🔄 VOICE RESOLUTION: Converted name "${voiceInput}" to voice_id "${voiceByName.voice_id}"`);
            return voiceByName.voice_id;
        }
        
        // If no match found, fallback to default
        logWarn(`Voice "${voiceInput}" not found in voices table, using default Conversationalist-English`);
        return 'Conversationalist-English';
        
    } catch (error) {
        logError('Error resolving voice ID:', error);
        return 'Conversationalist-English';
    }
}

// Helper function to convert numbers to words
function numberToWords(num) {
    if (num === null || num === undefined) return 'not available';
    
    const ones = ['', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'];
    const tens = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];
    const teens = ['ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'];

    if (num === 0) return 'zero';

    function convertGroup(n) {
        if (n === 0) return '';
        
        let result = '';
        
        if (n >= 100) {
            result += ones[Math.floor(n / 100)] + ' hundred';
            if (n % 100 !== 0) result += ' and ';
            n %= 100;
        }
        
        if (n >= 20) {
            result += tens[Math.floor(n / 10)];
            if (n % 10 !== 0) result += '-' + ones[n % 10];
        } else if (n >= 10) {
            result += teens[n - 10];
        } else if (n > 0) {
            result += ones[n];
        }
        
        return result;
    }

    return convertGroup(num);
}

/**
 * Fetch all details for a given Ultravox call ID.
 * @param {string} callId - The Ultravox call ID.
 * @param {string|number} [organization_id] - Optional: The ID of the organization associated with this call context. Not directly used in API call if key is global, but good for context.
 * @returns {Promise<object>} - Resolves with the full call details (may include transcript, summary, etc.)
 */
export async function getUltravoxCallDetails(callId, organization_id) { // organization_id added
    // organization_id is available here if needed for logging or future use.
    // For now, the API call itself doesn't change as API key is global.
    debugLog(`[INFO] getUltravoxCallDetails called for callId: ${callId}, organization_id: ${organization_id}`);
    return new Promise((resolve, reject) => {
        const url = `${ULTRAVOX_API_URL}/${callId}`;
        const request = https.request(url, {
            method: 'GET',
            headers: {
                'Content-Type': 'application/json',
                'X-API-Key': ULTRAVOX_API_KEY
            }
        }, (response) => {
            let data = '';
            response.on('data', (chunk) => { data += chunk; });
            response.on('end', () => {
                if (response.statusCode !== 200) {
                    return reject(new Error(`Ultravox call details fetch failed: ${response.statusCode} - ${data.substring(0, 500)}`));
                }
                try {
                    const parsed = JSON.parse(data);
                    resolve(parsed);
                } catch (err) {
                    reject(new Error(`Failed to parse Ultravox call details response: ${err.message}`));
                }
            });
        });
        request.on('error', (error) => {
            reject(new Error(`Ultravox call details request failed: ${error.message}`));
        });
        request.end();
    });
}

/**
 * End an Ultravox call by calling the DELETE endpoint.
 * This properly terminates the AI voice agent and disconnects the stream.
 * @param {string} callId - The Ultravox call ID to end.
 * @returns {Promise<{success: boolean, callId: string}>} - Resolves when the call is ended.
 */
export async function endUltravoxCall(callId) {
    debugLog(`[INFO] endUltravoxCall called for callId: ${callId}`);
    return new Promise((resolve, reject) => {
        const url = `${ULTRAVOX_API_URL}/${callId}`;
        const request = https.request(url, {
            method: 'DELETE',
            headers: {
                'Content-Type': 'application/json',
                'X-API-Key': ULTRAVOX_API_KEY
            }
        }, (response) => {
            let data = '';
            response.on('data', (chunk) => { data += chunk; });
            response.on('end', () => {
                if (response.statusCode >= 200 && response.statusCode < 300) {
                    logInfo('UltravoxCall', `Successfully ended Ultravox call ${callId}`);
                    resolve({ success: true, callId });
                } else if (response.statusCode === 404) {
                    logWarn('UltravoxCall', `Ultravox call ${callId} not found (may already be ended)`);
                    resolve({ success: true, callId, alreadyEnded: true });
                } else {
                    logWarn('UltravoxCall', `Unexpected status ${response.statusCode} ending Ultravox call ${callId}: ${data.substring(0, 500)}`);
                    resolve({ success: false, callId, status: response.statusCode });
                }
            });
        });
        request.on('error', (error) => {
            reject(new Error(`Ultravox end call request failed: ${error.message}`));
        });
        request.end();
    });
}

/**
 * Fetch call messages from Ultravox and assemble them into a formatted transcript
 * Handles pagination to fetch all messages across multiple pages
 * @param {string} callId - The Ultravox call ID
 * @param {string} [mode='last_stage'] - Message mode: 'last_stage' or 'in_call'
 * @returns {Promise<{transcript: string, messageCount: number, pagesFetched: number}>} - Formatted transcript, message count, and pages fetched
 */
export async function getUltravoxCallTranscript(callId, mode = 'last_stage') {
    debugLog(`[INFO] getUltravoxCallTranscript called for callId: ${callId}, mode: ${mode}`);
    
    const allMessages = [];
    let currentUrl = `${ULTRAVOX_API_URL}/${callId}/messages?mode=${mode}`;
    let pagesFetched = 0;
    const maxPages = 100; // Safety limit to prevent infinite loops
    
    try {
        // Fetch all pages of messages
        while (currentUrl && pagesFetched < maxPages) {
            const pageData = await fetchMessagesPage(currentUrl);
            
            if (pageData.results && pageData.results.length > 0) {
                allMessages.push(...pageData.results);
            }
            
            pagesFetched++;
            currentUrl = pageData.next; // Move to next page if exists
            
            debugLog(`[INFO] Fetched page ${pagesFetched} for call ${callId}: ${pageData.results?.length || 0} messages, next: ${!!currentUrl}`);
        }
        
        if (pagesFetched >= maxPages && currentUrl) {
            logWarn('UltravoxTranscript', `Reached max pages (${maxPages}) for call ${callId}, may have missed messages`);
        }
        
        if (allMessages.length === 0) {
            logWarn('UltravoxTranscript', `No messages found for call ${callId} after ${pagesFetched} pages`);
            return { transcript: '', messageCount: 0, pagesFetched };
        }
        
        // Assemble transcript from all messages (only include conversation messages, exclude tool calls/results)
        const transcriptLines = allMessages
            .filter(msg => {
                // Only include user and agent messages with text (exclude tool messages and empty text)
                const isConversationMessage = msg.role === 'MESSAGE_ROLE_USER' || msg.role === 'MESSAGE_ROLE_AGENT';
                return isConversationMessage && msg.text && msg.text.trim().length > 0;
            })
            .map(msg => {
                const speaker = msg.role === 'MESSAGE_ROLE_USER' ? 'User' : 'Agent';
                const text = msg.text.trim();
                return `${speaker}: ${text}`;
            });
        
        const transcript = transcriptLines.join('\n\n');
        
        logInfo('UltravoxTranscript', `Assembled transcript for call ${callId}: ${allMessages.length} messages across ${pagesFetched} pages, ${transcript.length} characters`);
        
        return {
            transcript,
            messageCount: allMessages.length,
            pagesFetched
        };
        
    } catch (error) {
        logError('UltravoxTranscript', `Failed to fetch transcript for call ${callId}: ${error.message}`);
        throw error;
    }
}

/**
 * Fetch a single page of messages from Ultravox API
 * @private
 * @param {string} url - Full URL to fetch (including pagination cursor if applicable)
 * @returns {Promise<{results: Array, next: string|null}>} - Page results and next page URL
 */
function fetchMessagesPage(url) {
    return new Promise((resolve, reject) => {
        const request = https.request(url, {
            method: 'GET',
            headers: {
                'Content-Type': 'application/json',
                'X-API-Key': ULTRAVOX_API_KEY
            }
        }, (response) => {
            let data = '';
            response.on('data', (chunk) => { data += chunk; });
            response.on('end', () => {
                if (response.statusCode !== 200) {
                    const errorMsg = `Ultravox messages page fetch failed: ${response.statusCode} - ${data.substring(0, 500)}`;
                    return reject(new Error(errorMsg));
                }
                
                try {
                    const parsed = JSON.parse(data);
                    resolve({
                        results: parsed.results || [],
                        next: parsed.next || null
                    });
                } catch (err) {
                    reject(new Error(`Failed to parse Ultravox messages page response: ${err.message}`));
                }
            });
        });
        
        request.on('error', (error) => {
            reject(new Error(`Ultravox messages page request failed: ${error.message}`));
        });
        
        request.end();
    });
}

/**
 * Creates an Ultravox AI call session with dynamic prompt and configuration selection.
 * @param {object} callDetails - Details for the call.
 * @param {string} callDetails.call_type - Type of call ('inbound', 'scheduled', 'manual', 'autodialer', etc.).
 * @param {object} [callDetails.agent] - Optional agent data (from ai_agents table) for overrides.
 * @param {object} [callDetails.lead] - Optional lead data (from leads or ai_scheduler table), expected to have `organization_id`.
 * @param {string} [callDetails.caller_id] - Optional caller ID (mainly for inbound).
 * @param {string|number} [callDetails.organization_id] - Explicitly passed organization_id, takes precedence.
 * @returns {Promise<{joinUrl: string, callId: string}>} - Resolves with Ultravox join URL and call ID.
 */
export async function createUltravoxCall(callDetails) {
    const { call_type, lead, caller_id, ai_agent_id, transfer_mode, transfer_number, callConfig } = callDetails; // Extract transfer settings and callConfig
    
    // For whisper_briefing calls, use the pre-built systemPrompt from callConfig
    // Otherwise, use any explicit prompt_content provided in callDetails
    let explicit_prompt_content = callDetails.prompt_content;
    
    // WHISPER BRIEFING: Override prompt with pre-built whisper prompt from WarmTransferOrchestrator
    if (call_type === 'whisper_briefing' && callConfig?.systemPrompt) {
        explicit_prompt_content = callConfig.systemPrompt;
        campaignLog('🎤 WHISPER BRIEFING: Using pre-built whisper prompt from WarmTransferOrchestrator', {
            promptLength: callConfig.systemPrompt.length,
            voice: callConfig.voice,
            toolsCount: callConfig.selectedTools?.length
        });
    }
    
    let agentObject = callDetails.agent || callDetails.ai_agent; // Handle deprecated ai_agent key
    const timestamp = new Date().toISOString();

    campaignLog('\n=== Creating Ultravox Call ===');
    campaignLog('Initial Call Details Received:', {
        call_type,
        hasAgentObject: !!agentObject,
        agentIdFromObject: agentObject?.agent_id,
        agentVoice: agentObject?.voice, // Log the agent's voice
        ai_agent_id_param: ai_agent_id,
        leadId: lead?.id || lead?.scheduler_id,
        caller_id,
        explicit_organization_id: callDetails.organization_id,
        hasExplicitPromptContent: !!explicit_prompt_content, // Log if explicit prompt content is present
        isWhisperBriefing: call_type === 'whisper_briefing', // Log if this is a whisper briefing
        timestamp
    });

    let effectiveAgent = agentObject;

    // --- 0. Determine Effective Agent ---
    // IMPORTANT: Prefer the passed agent object (which may have voice overrides for special numbers)
    // Only fetch from database if we don't have an agent object
    if (!effectiveAgent && ai_agent_id) {
        campaignLog(`No agent object provided, fetching AI agent details for ai_agent_id: ${ai_agent_id}`);
        try {
            // It's assumed ai_agent_id is globally unique or the calling context (autodialer/manual dial)
            // has already selected an agent appropriate for its own organization_id.
            // The agent record itself contains its authoritative organization_id.
            const { data: fetchedAgent, error: fetchError } = await supabase
                .from('ai_agents')
                .select('*')
                .eq('agent_id', ai_agent_id)
                .single();

            if (fetchError) {
                logError(`Error fetching AI agent ${ai_agent_id}:`, fetchError);
                throw new Error(`Failed to fetch AI agent details for ID ${ai_agent_id}. ${fetchError.message}`);
            }
            if (!fetchedAgent) {
                logError(`AI agent with ID ${ai_agent_id} not found.`);
                throw new Error(`AI agent with ID ${ai_agent_id} not found.`);
            }
            effectiveAgent = fetchedAgent;
            campaignLog(`Successfully fetched AI agent: ${effectiveAgent.agent_id}, Name: ${effectiveAgent.agent_name}, Role: ${effectiveAgent.agent_role}, Org: ${effectiveAgent.organization_id}`);
        } catch (error) {
            logError('Error in AI agent fetching logic:', error);
            throw error; // Re-throw to ensure failure is handled
        }
    }
    
    campaignLog('Effective Agent for Call:', effectiveAgent ? {id: effectiveAgent.agent_id, name: effectiveAgent.agent_name, role: effectiveAgent.agent_role, org: effectiveAgent.organization_id } : 'None');

    // --- ORCHESTRATION ROUTING: Check if agent uses new orchestration system ---
    if (effectiveAgent?.orchestration_enabled === true) {
        try {
            campaignLog('🔀 ORCHESTRATION ROUTING: Agent has orchestration enabled, routing to VoiceSubAgentHandler');
            
            // Import VoiceSubAgentHandler dynamically
            const { default: VoiceSubAgentHandler } = await import('../../orchestration/handlers/VoiceSubAgentHandler.js');
            
            // Extract phone numbers (try multiple sources)
            const phoneNumber = caller_id || 
                                lead?.phone_number || 
                                lead?.lead_phone || 
                                callDetails.phone_number ||
                                callDetails.called_number;
            
            if (!phoneNumber) {
                throw new Error('No phone number found in call details - required for orchestration');
            }
            
            // Extract lead ID
            const leadId = lead?.id || lead?.scheduler_id || null;
            
            // Get master agent ID from database (effectiveAgent.id may not exist)
            // We need to query for the UUID id using agent_id
            const { data: masterAgent, error: masterError } = await supabase
                .from('orchestrated_ai_agents')
                .select('id')
                .eq('agent_id', effectiveAgent.agent_id)
                .single();
            
            if (masterError || !masterAgent) {
                throw new Error(`Failed to resolve master agent UUID for agent_id: ${effectiveAgent.agent_id}`);
            }
            
            campaignLog('Orchestration routing: master agent UUID resolved', { 
                agent_id: effectiveAgent.agent_id, 
                uuid: masterAgent.id 
            });
            
            // Route to orchestrated voice handler
            const orchestrationResult = await VoiceSubAgentHandler.handleIncomingCall({
              masterAgentId: masterAgent.id, // Use resolved UUID
              phoneNumber,
              leadId,
              organizationId: effectiveAgent.organization_id,
              metadata: {
                call_type,
                caller_id,
                ai_agent_id,
                original_call_details: callDetails
              }
            });
            
            campaignLog('✅ Orchestration routing successful', {
                conversation_id: orchestrationResult.conversation?.conversation_id,
                ultravox_call_id: orchestrationResult.ultravoxCall?.callId
            });
            
            // Return Ultravox-compatible response
            return {
              joinUrl: orchestrationResult.ultravoxCall.joinUrl,
              callId: orchestrationResult.ultravoxCall.callId,
              orchestrated: true,
              conversation: orchestrationResult.conversation
            };
            
        } catch (orchestrationError) {
            logError('❌ Orchestration routing failed, falling back to legacy flow:', orchestrationError);
            campaignLog('Orchestration error details:', {
                error: orchestrationError.message,
                agent_id: effectiveAgent.agent_id,
                falling_back: true
            });
            // Fall through to legacy flow
        }
    }
    
    campaignLog('Legacy flow: Continuing with standard Ultravox call creation', {
        orchestration_enabled: effectiveAgent?.orchestration_enabled,
        agent_id: effectiveAgent?.agent_id
    });

    // --- 1. Determine Parameters for getPrompt ---
    let organization_id_for_prompt;
    let agent_type_for_prompt;
    let promptName_for_prompt;

    // SPECIAL CASE: Hardcode Mike Morse prompt for specific organization
    if (callDetails?.organization_id === '4042b82a-6abe-4f72-bffc-5ad658ada6ce') {
        organization_id_for_prompt = '4042b82a-6abe-4f72-bffc-5ad658ada6ce'; // Mike Morse organization ID
        agent_type_for_prompt = 'receptionist';
        promptName_for_prompt = 'MIKE_MORSE_RECEPTIONIST_PROMPT';
        campaignLog(`🏛️ SPECIAL CASE: Using hardcoded Mike Morse prompt for organization 4042b82a-6abe-4f72-bffc-5ad658ada6ce`);
    } else if (effectiveAgent) {
        organization_id_for_prompt = effectiveAgent.organization_id; // Agent's own org ID is authoritative for its prompts
        agent_type_for_prompt = effectiveAgent.agent_role;       // Agent's role is the agent_type for prompt selection

        if (effectiveAgent.default_prompt_name) {
            promptName_for_prompt = effectiveAgent.default_prompt_name;
            campaignLog(`Using AI Agent's default_prompt_name: "${promptName_for_prompt}" for OrgID: ${organization_id_for_prompt}, AgentRole: ${agent_type_for_prompt}`);
        } else {
            logWarn(`AI Agent ${effectiveAgent.agent_id} is missing default_prompt_name. Falling back to call_type/role-based prompt name.`);
            // Fallback logic if agent exists but default_prompt_name is not set
            switch (call_type) {
                case 'inbound':
                    // For inbound calls, determine industry first, then agent role
                    const organizationIndustry = effectiveAgent.organization_industry || effectiveAgent.industry;
                    const agentRole = effectiveAgent.agent_role || 'CUSTOMER_SERVICE';
                    
                    // Create industry-specific agent prompt name
                    if (organizationIndustry) {
                        promptName_for_prompt = `${organizationIndustry.toUpperCase()}_${agentRole}_INBOUND_PROMPT`;
                    } else {
                        // Fallback to generic agent role prompt
                        promptName_for_prompt = `${agentRole}_INBOUND_PROMPT`;
                    }
                    break;
                case 'scheduled':
                    promptName_for_prompt = 'SCHEDULED_CALL_PROMPT';
                    break;
                case 'autodialer':
                    promptName_for_prompt = 'AUTODIALER_OUTBOUND_PROMPT';
                    break;
                case 'manual':
                     promptName_for_prompt = 'MANUAL_DIAL_OUTBOUND_PROMPT';
                    break;
                default: // Generic outbound or other types
                    promptName_for_prompt = 'DEFAULT_OUTBOUND_PROMPT';
                    break;
            }
            campaignLog(`Fell back to prompt_name "${promptName_for_prompt}" for OrgID: ${organization_id_for_prompt}, AgentRole: ${agent_type_for_prompt}, CallType: ${call_type}`);
        }
    } else {
        // Fallback logic if NO specific AI agent is identified at all
        organization_id_for_prompt = callDetails.organization_id || lead?.organization_id || null;
        agent_type_for_prompt = null; // No specific agent role

        switch (call_type) {
            case 'inbound':
                promptName_for_prompt = 'CUSTOMER_SERVICE_INBOUND_PROMPT'; // Or a more generic 'DEFAULT_INBOUND_PROMPT'
                break;
            case 'scheduled':
                promptName_for_prompt = 'SCHEDULED_CALL_PROMPT';
                break;
            case 'autodialer':
                promptName_for_prompt = 'AUTODIALER_OUTBOUND_PROMPT';
                break;
            case 'manual':
                promptName_for_prompt = 'MANUAL_DIAL_OUTBOUND_PROMPT';
                break;
            default:
                promptName_for_prompt = 'DEFAULT_OUTBOUND_PROMPT';
                break;
        }
        campaignLog(`No specific AI Agent. Using fallback prompt_name "${promptName_for_prompt}" for OrgID: ${organization_id_for_prompt}, CallType: ${call_type}`);
    }

    // This is the organization_id that will be stored in Ultravox metadata and used for general call context.
    // It should generally align with organization_id_for_prompt if an agent is involved.
    const context_organization_id = effectiveAgent?.organization_id || callDetails.organization_id || lead?.organization_id || null;

    campaignLog('Final Prompt Selection Params:', { promptName_for_prompt, organization_id_for_prompt, agent_type_for_prompt });
    campaignLog('Context Organization ID for call metadata:', context_organization_id);

    // --- 2. Select Prompt Content ---
    let systemPromptTemplate;
    let contextualData = {};
    
    // For receptionist calls, inject context awareness
    if (call_type === 'inbound' && effectiveAgent) {
        try {
            const contextEngine = new ContextAwarenessEngine();
            contextualData = await contextEngine.getCurrentContext({
                organizationId: context_organization_id,
                agentId: effectiveAgent.agent_id,
                call_type,
                agent_role: effectiveAgent.agent_role,
                caller_id: caller_id,
                callerNumber: caller_id,
                lead_data: lead
            });
            campaignLog('Generated contextual data for receptionist call:', contextualData);
        } catch (error) {
            logWarn('Failed to generate contextual data for receptionist call:', error);
            contextualData = {};
        }
    }
    
    if (explicit_prompt_content) {
        // Use the explicit prompt content provided in callDetails (from organization_prompts)
        systemPromptTemplate = explicit_prompt_content;
        campaignLog('Using explicit prompt_content provided in callDetails (from organization_prompts).');

        // If we're using explicit prompt content, we should still record what prompt name and agent type were used
        // This is important for logging and debugging purposes
        if (!promptName_for_prompt) {
            promptName_for_prompt = 'EXPLICIT_PROMPT_PROVIDED';
        }
        if (!agent_type_for_prompt) {
            agent_type_for_prompt = 'MANUAL_DIALER_AGENT'; // Use MANUAL_DIALER_AGENT for manual calls
        }
    } else if (!promptName_for_prompt) {
        // This should ideally not be reached if logic above is comprehensive
        logError('CRITICAL: promptName_for_prompt is undefined. This indicates a logic flaw in prompt name selection.');
        // Check for legacy direct system_prompt on agent as an absolute last resort (should be deprecated)
        if (effectiveAgent?.system_prompt) {
            systemPromptTemplate = effectiveAgent.system_prompt;
            logWarn(`CRITICAL FALLBACK: Using direct system_prompt from agent ${effectiveAgent.agent_id} because no promptName could be determined. This is deprecated.`);
        } else {
            throw new Error('System prompt name could not be determined, and no direct system_prompt fallback available.');
        }
    } else {
        try {
            campaignLog(`Attempting to get prompt: Name='${promptName_for_prompt}', OrgID='${organization_id_for_prompt}', AgentType='${agent_type_for_prompt}'`);
            
            // For receptionist calls, FIRST try to use custom_prompt from receptionist_configs
            if (call_type === 'inbound' && effectiveAgent?.agent_type === 'receptionist') {
                try {
                    const { data: receptionistConfig, error: configError } = await supabase
                        .from('receptionist_configs')
                        .select('custom_prompt, id, prompt_injections_enabled')
                        .eq('agent_id', effectiveAgent.agent_id)
                        .single();
                    
                    if (!configError && receptionistConfig?.custom_prompt) {
                        systemPromptTemplate = receptionistConfig.custom_prompt;
                        campaignLog('✅ FORCED: Using custom_prompt from receptionist_configs');
                        
                        // INJECT PHONE BOOK DIRECTORY INTO CUSTOM PROMPT (if injections enabled)
                        try {
                            const injectionResult = await PromptInjectionService.injectPrompt(
                                systemPromptTemplate,
                                'receptionist',
                                {
                                    receptionistConfigId: receptionistConfig.id,
                                    organizationId: organization_id_for_prompt,
                                    promptInjectionsEnabled: receptionistConfig.prompt_injections_enabled ?? true
                                }
                            );
                            
                            systemPromptTemplate = injectionResult.injectedPrompt;
                            campaignLog(`📋 Phone book injection complete: ${injectionResult.metadata.totalEntriesInjected} entries injected`);
                            
                            if (injectionResult.injections.length > 0) {
                                injectionResult.injections.forEach(inj => {
                                    campaignLog(`  - ${inj.name}: ${inj.entriesCount} entries`);
                                });
                            }
                        } catch (injectionError) {
                            logWarn('Phone book injection failed, using prompt without injection:', injectionError);
                        }
                    } else {
                        campaignLog('⚠️ No custom_prompt found in receptionist_configs, falling back to PromptBuilder');
                        // Fall back to PromptBuilder if no custom prompt
                        systemPromptTemplate = await PromptBuilder.build({
                            config: effectiveAgent,
                            context: contextualData,
                            greeting: null,
                            organization_id: organization_id_for_prompt,
                            leadData: lead // Pass lead data for variable replacement
                        });
                        campaignLog('Built contextual prompt for receptionist call');
                    }
                } catch (receptionistError) {
                    logWarn('Error fetching receptionist custom_prompt, falling back to PromptBuilder:', receptionistError);
                    systemPromptTemplate = await PromptBuilder.build({
                        config: effectiveAgent,
                        context: contextualData,
                        greeting: null,
                        organization_id: organization_id_for_prompt,
                        leadData: lead // Pass lead data for variable replacement
                    });
                    campaignLog('Built contextual prompt for receptionist call (fallback)');
                }
            } else {
                // For campaign calls, get prompt with metadata (including prompt_injections_enabled flag)
                const promptWithMetadata = await getPromptWithMetadata(promptName_for_prompt, organization_id_for_prompt, agent_type_for_prompt);
                systemPromptTemplate = promptWithMetadata.prompt_content;
                
                // Apply prompt injections for campaign calls if enabled
                // Note: Campaign injections are optional and controlled by prompt_injections_enabled flag
                const injectionsEnabled = promptWithMetadata.prompt_injections_enabled ?? true;
                campaignLog(`📋 Campaign prompt injections ${injectionsEnabled ? 'ENABLED' : 'DISABLED'} for this agent`);
                
                try {
                    const injectionResult = await PromptInjectionService.injectPrompt(
                        systemPromptTemplate,
                        'campaign',
                        {
                            organizationId: organization_id_for_prompt,
                            promptInjectionsEnabled: injectionsEnabled
                        }
                    );
                    systemPromptTemplate = injectionResult.injectedPrompt;
                    if (injectionsEnabled) {
                        campaignLog(`📋 Campaign prompt injection complete: ${injectionResult.metadata.totalEntriesInjected} entries injected`);
                    } else {
                        campaignLog(`📋 Using raw prompt without injections (injections disabled for this agent)`);
                    }
                } catch (injectionError) {
                    logWarn('Campaign prompt injection failed, using prompt without injection:', injectionError);
                }
                
                // Process lead variables for campaign calls
                if (lead) {
                    campaignLog('🔄 Processing lead variables in campaign prompt');
                    systemPromptTemplate = PromptBuilder.processLeadVariables(systemPromptTemplate, lead);
                    campaignLog('✅ Lead variables processed');
                }
            }
        } catch (error) {
            logError(`Failed to get prompt '${promptName_for_prompt}' for organization_id '${organization_id_for_prompt}' and agent_type '${agent_type_for_prompt}':`, error);
            throw new Error(`Failed to retrieve critical prompt '${promptName_for_prompt}'. ${error.message}`);
        }
    }

    if (!systemPromptTemplate) {
        logError(`CRITICAL: systemPromptTemplate is null or undefined after attempting to fetch prompt: Name='${promptName_for_prompt}', OrgID='${organization_id_for_prompt}', AgentType='${agent_type_for_prompt}'.`);
        throw new Error('System prompt template could not be loaded. Check prompt configuration and naming.');
    }

    // --- 3. Select Configuration (Voice, Model, Tools, etc.) ---
    const config = { ...baseCallConfig };
    config.model = effectiveAgent?.model || baseCallConfig.model;
    
    // IMPORTANT: For special numbers, the voice override is in the agentObject parameter
    // The agentObject is the first parameter passed to this function and contains voice overrides
    // Always prefer agentObject.voice (special numbers), then database agent, campaign voice, then base config
    // FIXED: Also check callDetails.agent directly in case agentObject extraction failed
    // CAMPAIGN VOICE FIX: Check for campaign voice_config from callDetails or lead data
    const campaignVoiceId = callDetails.voice_config?.voice_id || callDetails.lead?._campaign_voice_config?.voice_id || null;
    const voiceInput = agentObject?.voice || callDetails.agent?.voice || campaignVoiceId || effectiveAgent?.voice_persona || effectiveAgent?.voice || baseCallConfig.voice;
    
    // CRITICAL FIX: Resolve voice input to correct voice_id for Ultravox
    const resolvedVoiceId = await resolveVoiceId(voiceInput);
    config.voice = resolvedVoiceId;
    
    
    config.temperature = effectiveAgent?.temperature ?? baseCallConfig.temperature;
    
    // Build proper tool definitions from tool IDs
    if (effectiveAgent?.tools && Array.isArray(effectiveAgent.tools)) {
        config.selectedTools = buildSelectedTools(effectiveAgent.tools) || selectedTools;
    } else {
        config.selectedTools = [...selectedTools]; // Clone to avoid mutating default
    }
    
    // --- 3a. Add dynamic email intake tool if configured for receptionist ---
    // This injects a customized submitIntakeViaEmail tool with the client's specific questions
    if (call_type === 'inbound') {
        try {
            // Get receptionist config ID from callDetails or metadata
            const receptionistConfigId = callDetails.receptionist_config_id || 
                                          callDetails.metadata?.receptionist_config_id ||
                                          lead?.metadata?.receptionist_config_id;
            
            if (receptionistConfigId) {
                const emailIntakeConfig = await emailIntakeService.getActiveConfigForCall(receptionistConfigId);
                
                if (emailIntakeConfig && emailIntakeConfig.is_enabled) {
                    // Build dynamic tool with custom schema from approved config
                    const dynamicEmailIntakeTool = buildEmailIntakeTool(emailIntakeConfig);
                    
                    // Remove static email intake tool if present, add dynamic one
                    config.selectedTools = config.selectedTools.filter(
                        t => t?.temporaryTool?.modelToolName !== 'submitIntakeViaEmail'
                    );
                    config.selectedTools.push(dynamicEmailIntakeTool);
                    
                    campaignLog('Added dynamic email intake tool with custom schema', {
                        receptionistConfigId,
                        questionCount: emailIntakeConfig.current_version?.questions_json?.length || 0
                    });
                }
            }
        } catch (emailIntakeError) {
            logWarn('Failed to load email intake config, using default tool:', emailIntakeError.message);
        }
    }

    if (effectiveAgent?.first_speaker) {
        config.firstSpeaker = effectiveAgent.first_speaker;
    } else {
        // Default to agent speaking first for all call types
        config.firstSpeaker = 'FIRST_SPEAKER_AGENT';
    }
    
    // WHISPER BRIEFING: Override config with callConfig values from WarmTransferOrchestrator
    // This ensures the whisper call uses the correct voice, tools, and settings
    if (call_type === 'whisper_briefing' && callConfig) {
        if (callConfig.voice) {
            config.voice = callConfig.voice;
            campaignLog('🎤 WHISPER: Overriding voice with callConfig', { voice: callConfig.voice });
        }
        if (callConfig.selectedTools && Array.isArray(callConfig.selectedTools)) {
            config.selectedTools = callConfig.selectedTools;
            campaignLog('🎤 WHISPER: Overriding selectedTools with callConfig', { toolsCount: callConfig.selectedTools.length });
        }
        if (callConfig.temperature !== undefined) {
            config.temperature = callConfig.temperature;
        }
        if (callConfig.firstSpeaker) {
            config.firstSpeaker = callConfig.firstSpeaker;
        }
        if (callConfig.model) {
            config.model = callConfig.model;
        }
    }
    
    campaignLog('Using Ultravox configuration:', { model: config.model, voice: config.voice, temp: config.temperature, firstSpeaker: config.firstSpeaker, toolsCount: config.selectedTools?.length });

    // --- 4. Populate Prompt Placeholders ---
    let populatedPrompt = systemPromptTemplate;
    const agentName = effectiveAgent?.agent_name || 'Zoom Mortgage Assistant'; // Use agent's name or a default
    const leadFirstName = lead?.full_name?.split(' ')[0].trim() || lead?.lead_name?.split(' ')[0].trim() || 'Valued Customer';
    const leadFullName = lead?.full_name || lead?.lead_name || 'Valued Customer';
    const creditScore = lead?.credit_score ? numberToWords(lead.credit_score) : 'not available';
    const annualIncome = lead?.annual_income ? `$${lead.annual_income.toLocaleString()}` : 'not available';
    const propertyAddress = lead?.property_address || 'not available';
    const emailAddress = lead?.email_address || 'not available';
    const refinedPurpose = lead?.refined_purpose_of_call || 'discuss their mortgage needs';

    populatedPrompt = populatedPrompt
        .replace(/\[Agent Name\]/g, agentName)
        .replace(/\[Caller's Name\]/g, leadFirstName) // Typically for inbound
        .replace(/{{full_name}}/g, leadFullName)     // Typically for outbound/scheduled
        .replace(/{{credit_score}}/g, creditScore)
        .replace(/{{annual_income}}/g, annualIncome)
        .replace(/{{property_address}}/g, propertyAddress)
        .replace(/{{email_address}}/g, emailAddress);

    if (call_type === 'scheduled' && populatedPrompt.includes('{{refined_purpose_of_call}}')) {
        populatedPrompt = populatedPrompt.replace(/{{refined_purpose_of_call}}/g, refinedPurpose);
    } else {
        // Remove placeholder if not a scheduled call or if prompt doesn't use it, to avoid literal "{{...}}"
        populatedPrompt = populatedPrompt.replace(/SPECIFIC TASK FOR THIS CALL:\s*{{refined_purpose_of_call}}/g, '');
        populatedPrompt = populatedPrompt.replace(/{{refined_purpose_of_call}}/g, 'discuss your needs'); // Generic fallback if somehow missed
    }

    if (lead?._conversation_context && lead._trigger_type === 'interested_text_reply') {
        const context = lead._conversation_context;
        const contextLines = [];
        
        contextLines.push('IMPORTANT CONTEXT: You recently sent a text message to this lead and they replied showing interest.');
        contextLines.push('');
        contextLines.push('Text Message History:');
        
        if (context.lastMessages && context.lastMessages.length > 0) {
            const recentMessages = context.lastMessages.slice(-5);
            recentMessages.forEach((msg, index) => {
                if (msg && msg.text) {
                    const direction = msg.direction === 'outbound' ? 'You sent' : 'They replied';
                    let timestamp = 'time unknown';
                    if (msg.timestamp) {
                        try {
                            timestamp = new Date(msg.timestamp).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });
                        } catch (e) {
                            timestamp = 'time unknown';
                        }
                    }
                    contextLines.push(`${index + 1}. [${timestamp}] ${direction}: "${msg.text}"`);
                }
            });
        }
        
        if (context.classification && context.classification === 'INTERESTED') {
            contextLines.push('');
            const confidence = context.classificationConfidence || 0;
            const confidencePercent = confidence > 1 ? Math.round(confidence) : Math.round(confidence * 100);
            contextLines.push(`Lead Classification: ${context.classification} (Confidence: ${confidencePercent}%)`);
            contextLines.push('');
            contextLines.push('ACTION REQUIRED: Reference the text conversation naturally, acknowledge their interest, and move forward with scheduling or next steps.');
        }
        
        const contextBlock = '\n\n' + contextLines.join('\n') + '\n\n';
        populatedPrompt = contextBlock + populatedPrompt;
        
        campaignLog('✅ Injected conversation context into system prompt for interested-reply call', {
            messageCount: context.messageCount,
            classification: context.classification,
            confidence: context.classificationConfidence
        });
    }

    
    // --- 5. Construct Request Body for Ultravox ---
    const requestBody = {
        ...config,
        systemPrompt: populatedPrompt,
        // IMPORTANT: Explicitly set voice to ensure special phone number overrides are preserved
        voice: config.voice, // This ensures the voice from config is properly transferred
        // Note: Webhook URL for Ultravox must be configured at account level, not per-call
        metadata: Object.fromEntries(
            Object.entries({
                callType: call_type,
                agentId: effectiveAgent?.agent_id, // ID of the AI agent used
                leadId: lead?.id,
                schedulerId: call_type === 'scheduled' ? lead?.scheduler_id : undefined,
                // CRITICAL FIX: Ensure phoneNumber is ALWAYS set, even if empty string to prevent filtering
                // Try multiple sources: lead.phone_number (campaign calls), lead.lead_phone (legacy), caller_id (inbound), or callDetails.to_number (manual dialer)
                phoneNumber: lead?.phone_number || lead?.lead_phone || caller_id || callDetails.to_number || '',
                fullName: leadFullName,
                db_organization_id: context_organization_id, // Organization context of the call
                organization_id: context_organization_id, // Add organization_id for webhook processing
                prompt_name_used: explicit_prompt_content ? 'MANUAL_DIALER_PROMPT' : promptName_for_prompt, // Use correct prompt name for explicit content
                prompt_agent_type_used: explicit_prompt_content ? 'MANUAL_DIALER_AGENT' : agent_type_for_prompt, // Use correct agent type for explicit content
                prompt_organization_id_used: organization_id_for_prompt, // Org ID used for prompt selection
                explicit_prompt_used: explicit_prompt_content ? 'true' : 'false', // Flag to indicate explicit prompt was used (as string)
                transfer_mode: transfer_mode || null, // Transfer mode (null for receptionist calls - phone book determines routing)
                transfer_number: transfer_number || null, // Transfer number setting
                
                // Campaign-specific metadata (include campaign_id and agent_id for potential deals detection)
                ...(callDetails.campaign_id ? {
                    campaign_id: callDetails.campaign_id,
                    agent_id: effectiveAgent?.agent_id || callDetails.agent_id,
                    prompt_version_id: callDetails.prompt_version_id || null
                } : {}),
                
                // Receptionist-specific metadata
                ...(call_type === 'inbound' && effectiveAgent ? {
                    receptionist_features: 'true',
                    industry_type: effectiveAgent.organization_industry || effectiveAgent.industry,
                    agent_role: effectiveAgent.agent_role,
                    smart_transfer_enabled: 'true',
                    context_awareness_enabled: 'true',
                    business_hours_check: 'true',
                    greeting_variation_enabled: 'true',
                    contextual_data: JSON.stringify(contextualData || {}),
                    receptionist_version: '1.0'
                } : {}),
                
                ...(lead?.metadata || {}) // Merge any lead-specific metadata
            }).filter(([key, v]) => {
                // CRITICAL: Never filter out phoneNumber, even if empty - we need it in metadata
                if (key === 'phoneNumber') return true;
                // Filter out other null/undefined values
                return v !== undefined && v !== null;
            })
        )
    };

    // Ultravox expects selectedTools, not tools. Remove if accidentally present.
    if ('tools' in requestBody) delete requestBody.tools;
    if (!requestBody.selectedTools || requestBody.selectedTools.length === 0) {
        delete requestBody.selectedTools; // Ultravox might error if this is present but empty
    }

    // Voice mismatch detection - always log if there's a problem
    if (config.voice !== requestBody.voice) {
        console.error('⚠️ VOICE MISMATCH DETECTED!');
        console.error(`   Expected: ${config.voice}`);
        console.error(`   Got: ${requestBody.voice}`);
    }
    
    campaignLog('Ultravox Request Details:', {
        url: ULTRAVOX_API_URL,
        headers: { 'Content-Type': 'application/json', 'X-API-Key': 'REDACTED' },
        bodyLength: JSON.stringify(requestBody).length,
        voice: requestBody.voice, // Log the actual voice being sent
        model: requestBody.model, // Log the model too
        // Log some key parts of metadata for easier debugging
        metadataPreview: {
            callType: requestBody.metadata.callType,
            agentId: requestBody.metadata.agentId,
            db_organization_id: requestBody.metadata.db_organization_id,
            prompt_name_used: requestBody.metadata.prompt_name_used
        },
        timestamp: new Date().toISOString()
    });
    // For very detailed debugging, uncomment below, but be wary of large prompt logging:
    // debugLog('Full Ultravox Request Body:', JSON.stringify(requestBody, null, 2));


    return new Promise((resolve, reject) => {
        const request = https.request(ULTRAVOX_API_URL, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'X-API-Key': ULTRAVOX_API_KEY }
        }, (response) => {
            let data = '';
            response.on('data', (chunk) => { data += chunk; });
            response.on('end', () => {
                const apiResponseTime = new Date().toISOString();
                campaignLog('Ultravox API Response Received:', { statusCode: response.statusCode, headers: response.headers, timestamp: apiResponseTime });
                const truncatedData = data.substring(0, 1000); // For logging brevity
                // debugLog('Ultravox Raw Response Body (truncated):', truncatedData);

                if (response.statusCode !== 200 && response.statusCode !== 201) { // 201 is also success for POST creating a resource
                    logError('❌ ULTRAVOX API ERROR:', { 
                        statusCode: response.statusCode, 
                        responseBody: truncatedData, 
                        timestamp: apiResponseTime,
                        call_type: call_type,
                        organization_id: context_organization_id,
                        promptUsed: promptName_for_prompt || 'EXPLICIT_PROMPT_PROVIDED'
                    });
                    
                    // Special handling for 429 Too Many Requests
                    if (response.statusCode === 429) {
                        const retryAfterHeader = response.headers['retry-after'];
                        let retryAfterMs = 60000; // Default to 60 seconds
                        
                        if (retryAfterHeader) {
                            const retryAfterValue = parseInt(retryAfterHeader);
                            if (!isNaN(retryAfterValue)) {
                                // If it's a number, assume it's seconds
                                retryAfterMs = retryAfterValue * 1000;
                            } else {
                                // If it's not a number, it might be a date string
                                const retryAfterDate = new Date(retryAfterHeader);
                                if (!isNaN(retryAfterDate.getTime())) {
                                    retryAfterMs = retryAfterDate.getTime() - Date.now();
                                }
                            }
                        }
                        
                        // Notify the concurrency manager about the rate limit
                        const orgId = requestBody.metadata?.organization_id;
                        if (orgId) {
                            unifiedConcurrencyManager.onProviderRateLimit('ultravox', orgId, retryAfterMs).catch(err => {
                                logError('Failed to notify concurrency manager about rate limit:', err);
                            });
                        }
                        
                        const error = new Error('Ultravox rate limit exceeded');
                        error.statusCode = 429;
                        error.retryAfterMs = retryAfterMs;
                        return reject(error);
                    }
                    
                    let errorMessage = `Ultravox API error: ${response.statusCode}`;
                    try {
                        const errorData = JSON.parse(data);
                        if (errorData.message) errorMessage += ` - ${errorData.message}`;
                        else if (errorData.error) errorMessage += ` - ${errorData.error}`;
                        else if (Array.isArray(errorData) && errorData.length > 0 && errorData[0].message) errorMessage += ` - ${errorData[0].message}`;
                        else if (Array.isArray(errorData) && errorData.length > 0) errorMessage += ` - ${JSON.stringify(errorData[0])}`;
                        else errorMessage += ` - ${truncatedData}`;
                    } catch (parseError) { errorMessage += ` - ${truncatedData}`; }
                    return reject(new Error(errorMessage));
                }

                try {
                    const parsedData = JSON.parse(data);
                    // debugLog('Ultravox Parsed Response Body:', parsedData);
                    if (!parsedData.joinUrl || !parsedData.callId) {
                        const errorInfo = { 
                            error: parsedData.error || 'Unknown error', 
                            message: parsedData.message || 'Response missing joinUrl or callId', 
                            code: parsedData.code || 'No error code', 
                            response: parsedData,
                            call_type: call_type,
                            organization_id: context_organization_id,
                            hasJoinUrl: !!parsedData.joinUrl,
                            hasCallId: !!parsedData.callId
                        };
                        logError('❌ ULTRAVOX RESPONSE VALIDATION FAILED:', errorInfo);
                        throw new Error(`Ultravox response missing 'joinUrl' or 'callId'. Details: ${JSON.stringify(errorInfo)}`);
                    }
                    campaignLog('✅ Ultravox call created successfully:', { 
                        callId: parsedData.callId, 
                        joinUrlPresent: !!parsedData.joinUrl, 
                        joinUrlLength: parsedData.joinUrl?.length || 0,
                        metadataEcho: parsedData.metadata, 
                        timestamp: apiResponseTime 
                    });
                    campaignLog('=== Ultravox Call Creation Complete ===\n');
                    resolve(parsedData); // Resolve with the full parsed response (includes callId, joinUrl, etc.)
                } catch (err) {
                    logError('❌ ULTRAVOX RESPONSE PARSE ERROR:', { 
                        error: err.message, 
                        stack: err.stack, 
                        rawDataFirstK: data.substring(0, 1000), 
                        timestamp: apiResponseTime,
                        call_type: call_type,
                        organization_id: context_organization_id
                    });
                    reject(new Error(`Failed to parse Ultravox response: ${err.message}. Raw: ${data.substring(0,200)}`));
                }
            });
        });
        request.on('error', (error) => {
            logError('❌ ULTRAVOX HTTP REQUEST ERROR:', { 
                error: error.message, 
                code: error.code, 
                stack: error.stack, 
                timestamp: new Date().toISOString(),
                call_type: call_type,
                organization_id: context_organization_id,
                promptUsed: promptName_for_prompt || 'EXPLICIT_PROMPT_PROVIDED'
            });
            reject(new Error(`Ultravox API request failed: ${error.message}`));
        });
        request.write(JSON.stringify(requestBody));
        request.end();
    });
}

/**
 * Fetches the actual recording URL by making a request to the recording endpoint
 * and extracting the Location header from a 302 redirect response.
 * @param {string} callId - The Ultravox call ID.
 * @param {string|number} [organization_id] - Optional: The ID of the organization associated with this call context. Not directly used in API call if key is global, but good for context.
 * @returns {Promise<string>} - The actual recording URL or the endpoint URL as fallback.
 */
export async function getUltravoxRecordingUrl(callId, organization_id) { // organization_id added
    // organization_id is available here if needed for logging or future use.
    // For now, the API call itself doesn't change as API key is global.
    debugLog(`[INFO] getUltravoxRecordingUrl called for callId: ${callId}, organization_id: ${organization_id}`);
    return new Promise((resolve, reject) => {
        const url = `https://api.ultravox.ai/api/calls/${callId}/recording`;
        const request = https.request(url, {
            method: 'GET',
            headers: {
                'X-API-Key': ULTRAVOX_API_KEY
            }
        }, (response) => {
            // Debug: log status code and headers
            debugLog(`[Ultravox Recording API] callId: ${callId}, statusCode: ${response.statusCode}, headers:`, response.headers);

            // Check for redirect status code
            if (response.statusCode === 302) {
                if (response.headers.location) {
                    debugLog(`Recording URL redirect found for ${callId}: ${response.headers.location}`);
                    resolve(response.headers.location); // Resolve with the redirect URL
                } else {
                    logWarn(`Recording URL redirect (302) received for ${callId}, but Location header missing. Falling back to endpoint URL.`);
                    resolve(url); // Fallback to the endpoint URL
                }
            } else if (response.statusCode === 200) {
                 logWarn(`Recording URL endpoint for ${callId} returned 200 OK (expected 302 redirect). Falling back to endpoint URL.`);
                 resolve(url); // Fallback if direct file stream is attempted
            } else {
                 // Handle other non-success status codes by falling back
                 logError(`Failed to get recording URL for ${callId}. Status: ${response.statusCode}. Falling back to endpoint URL.`);
                 resolve(url); // Fallback on error
            }

            // Consume response data to free up memory (even if we don't use it)
            response.on('data', () => {});
            response.on('end', () => {});

        });

        request.on('error', (error) => {
            logError(`Error requesting recording URL for ${callId}: ${error.message}. Falling back to endpoint URL.`);
            resolve(url); // Fallback on request error
        });

        // Set a timeout for the request
        request.setTimeout(5000, () => { // 5 seconds timeout
             logWarn(`Timeout fetching recording URL for ${callId}. Falling back to endpoint URL.`);
             request.destroy(); // Destroy the request object on timeout
             resolve(url); // Fallback on timeout
        });


        request.end();
    });
}


/**
 * Create a receptionist-specific Ultravox call with enhanced context awareness
 * @param {Object} receptionistCallDetails - Details for the receptionist call
 * @returns {Object} - The Ultravox call response
 */
export async function createReceptionistCall(receptionistCallDetails) {
    const { organization_id, caller_id, ai_agent_id, phone_number, industry_type, agent_role, business_hours_data, receptionist_config_id } = receptionistCallDetails;
    
    logInfo('Creating receptionist call with enhanced context awareness');
    
    try {
        // Check if the caller is a VIP number
        if (receptionist_config_id && caller_id) {
            logInfo('Checking VIP status for incoming call', {
                receptionist_config_id,
                caller_id: caller_id.substring(0, 6) + '...',
                organization_id
            });
            
            const { data: vipNumbers, error: vipError } = await supabase
                .from('vip_numbers')
                .select('*')
                .eq('receptionist_config_id', receptionist_config_id)
                .eq('phone_number', caller_id)
                .eq('is_active', true)
                .single();
            
            if (!vipError && vipNumbers) {
                logInfo('VIP number detected - initiating immediate transfer', {
                    vip_name: vipNumbers.contact_name,
                    transfer_destination: vipNumbers.transfer_destination ? vipNumbers.transfer_destination.substring(0, 6) + '...' : 'default',
                    priority_level: vipNumbers.priority_level
                });
                
                // Return a special response indicating VIP transfer
                return {
                    isVipTransfer: true,
                    vipDetails: {
                        contact_name: vipNumbers.contact_name,
                        transfer_destination: vipNumbers.transfer_destination,
                        priority_level: vipNumbers.priority_level,
                        bypass_reason: vipNumbers.bypass_reason || 'VIP caller detected'
                    },
                    message: `VIP caller ${vipNumbers.contact_name} detected. Immediate transfer initiated.`,
                    organization_id,
                    caller_id
                };
            }
        }
        
        // Generate contextual data for the receptionist call
        const contextEngine = new ContextAwarenessEngine();
        const contextualData = await contextEngine.generateContext(organization_id, {
            call_type: 'inbound',
            agent_role: agent_role || 'RECEPTIONIST',
            industry_type: industry_type,
            caller_id: caller_id,
            phone_number: phone_number,
            business_hours_data: business_hours_data
        });
        
        // Build context-aware prompt
        const promptName = `${industry_type?.toUpperCase() || 'GENERAL'}_${agent_role || 'RECEPTIONIST'}_INBOUND_PROMPT`;
        
        // Use PromptBuilder singleton to build prompt
        const systemPrompt = await PromptBuilder.build({
            config: {
                receptionist_name: agent_role || 'receptionist',
                business_name: contextualData?.providers?.organization?.businessName || 'the business',
                industry_type: industry_type,
                agent_role: agent_role
            },
            context: contextualData,
            greeting: null,
            organization_id: organization_id,
            leadData: null // Inbound calls don't have lead data
        });
        
        // Prepare call details with receptionist-specific enhancements
        const enhancedCallDetails = {
            call_type: 'inbound',
            caller_id: caller_id,
            ai_agent_id: ai_agent_id,
            organization_id: organization_id,
            prompt_content: systemPrompt,
            lead: {
                phone_number: phone_number,
                lead_phone: phone_number,
                organization_id: organization_id,
                metadata: {
                    receptionist_call: true,
                    industry_type: industry_type,
                    agent_role: agent_role,
                    contextual_data: contextualData,
                    business_hours_aware: true,
                    smart_transfer_capable: true
                }
            },
            transfer_mode: 'smart_transfer',
            metadata: {
                receptionist_features: true,
                context_awareness_enabled: true,
                business_hours_check: true,
                smart_transfer_enabled: true,
                industry_type: industry_type,
                agent_role: agent_role,
                receptionist_version: '1.0'
            }
        };
        
        campaignLog('Creating receptionist call with enhanced details:', {
            organization_id,
            promptName,
            agent_role,
            industry_type,
            contextDataKeys: Object.keys(contextualData || {}),
            business_hours_aware: !!business_hours_data
        });
        
        // Create the call using the enhanced createUltravoxCall function
        return await createUltravoxCall(enhancedCallDetails);
        
    } catch (error) {
        logError('Error creating receptionist call:', error);
        throw new Error(`Failed to create receptionist call: ${error.message}`);
    }
}
