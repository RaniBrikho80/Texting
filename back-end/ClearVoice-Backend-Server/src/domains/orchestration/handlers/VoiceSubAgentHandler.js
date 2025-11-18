import https from 'https';
import { createClient } from '@supabase/supabase-js';
import MasterAgentOrchestrator from '../services/MasterAgentOrchestrator.js';
import SubAgentFactory from '../services/SubAgentFactory.js';
import MemoryWriteBackService from '../services/MemoryWriteBackService.js';
import ContextIsolationEngine from '../services/ContextIsolationEngine.js';

const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY,
  {
    auth: {
      autoRefreshToken: false,
      persistSession: false
    }
  }
);

const ULTRAVOX_API_KEY = process.env.ULTRAVOX_API_KEY;
const ULTRAVOX_API_URL = 'https://api.ultravox.ai/api/calls';

/**
 * Voice Channel Handler for Orchestrated AI Agents
 * Manages Ultravox voice conversations with dynamic prompt generation and memory streaming
 */
export default class VoiceSubAgentHandler {
  
  /**
   * Handle incoming voice call for orchestrated agent
   */
  static async handleIncomingCall({
    masterAgentId,
    phoneNumber,
    leadId = null,
    organizationId,
    metadata = {}
  }) {
    
    try {
      console.log('[VoiceSubAgentHandler] Incoming call:', {
        masterAgentId,
        phoneNumber,
        leadId,
        organizationId
      });
      
      // Resolve or create lead from phone number
      if (!leadId) {
        leadId = await MasterAgentOrchestrator.resolveLeadFromContact(
          organizationId,
          phoneNumber,
          null
        );
      }
      
      if (!leadId) {
        throw new Error('Failed to resolve lead for conversation');
      }
      
      // Spawn conversation (with atomic concurrency control)
      const conversation = await MasterAgentOrchestrator.spawnSubAgent({
        masterAgentId,
        leadId,
        channel: 'voice',
        contactInfo: { phone: phoneNumber },
        metadata
      });
      
      if (!conversation) {
        throw new Error('Failed to spawn conversation - rate limit or concurrency exceeded');
      }
      
      // Get lead-scoped context for this conversation
      const context = await ContextIsolationEngine.getLeadContext(
        masterAgentId,
        leadId
      );
      
      // Generate dynamic prompt using sub-agent factory
      const prompt = await SubAgentFactory.generateSubAgentPrompt({
        masterAgentId,
        leadId,
        channel: 'voice',
        conversationHistory: context.conversationHistory,
        memoryEvents: context.memoryEvents,
        leadProfile: context.leadProfile,
        metadata
      });
      
      // Create Ultravox call with generated prompt
      const ultravoxCall = await this.createUltravoxCall({
        systemPrompt: prompt,
        phoneNumber,
        conversationId: conversation.conversation_id,
        conversation, // Pass full conversation object
        masterAgentId,
        leadId,
        organizationId,
        metadata
      });
      
      // Update conversation with Ultravox call ID
      await supabase
        .from('agent_conversations')
        .update({
          external_conversation_id: ultravoxCall.callId,
          metadata: {
            ...conversation.metadata,
            ultravox_call_id: ultravoxCall.callId,
            ultravox_join_url: ultravoxCall.joinUrl
          }
        })
        .eq('id', conversation.id);
      
      return {
        success: true,
        conversation,
        ultravoxCall,
        context
      };
      
    } catch (error) {
      console.error('[VoiceSubAgentHandler] handleIncomingCall failed:', error);
      throw error;
    }
  }
  
  /**
   * Create Ultravox call with orchestration-specific configuration
   */
  static async createUltravoxCall({
    systemPrompt,
    phoneNumber,
    conversationId,
    conversation, // Need full conversation object for UUID
    masterAgentId,
    leadId,
    organizationId,
    metadata = {}
  }) {
    
    return new Promise((resolve, reject) => {
      
      // Get master agent configuration for voice settings
      supabase
        .from('orchestrated_ai_agents')
        .select('*')
        .eq('id', masterAgentId)
        .single()
        .then(({ data: agent, error }) => {
          
          if (error || !agent) {
            return reject(new Error('Master agent not found'));
          }
          
          const callConfig = {
            systemPrompt,
            model: 'fixie-ai/ultravox-glm4.6-355b-preview',
            voice: agent.voice_persona || 'Conversationalist-English',
            recordingEnabled: true,
            temperature: 0.3,
            firstSpeaker: 'FIRST_SPEAKER_AGENT',
            medium: { "twilio": {} },
            experimentalSettings: {
              dynamicEndpointing: true
            },
            selectedTools: this.buildOrchestrationTools(conversationId, masterAgentId, leadId),
            metadata: {
              conversation_id: conversationId,
              conversation_uuid: conversation.id, // Store UUID for database lookups
              master_agent_id: masterAgentId,
              lead_id: leadId,
              organization_id: organizationId,
              orchestration_enabled: true,
              ...metadata
            }
          };
          
          const requestBody = JSON.stringify(callConfig);
          
          const options = {
            hostname: new URL(ULTRAVOX_API_URL).hostname,
            path: new URL(ULTRAVOX_API_URL).pathname,
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'X-API-Key': ULTRAVOX_API_KEY,
              'Content-Length': Buffer.byteLength(requestBody)
            }
          };
          
          const req = https.request(options, (res) => {
            let data = '';
            
            res.on('data', (chunk) => {
              data += chunk;
            });
            
            res.on('end', () => {
              try {
                const response = JSON.parse(data);
                
                if (res.statusCode === 201 || res.statusCode === 200) {
                  resolve({
                    callId: response.callId,
                    joinUrl: response.joinUrl,
                    response
                  });
                } else {
                  reject(new Error(`Ultravox API error: ${res.statusCode} - ${data}`));
                }
              } catch (err) {
                reject(new Error(`Failed to parse Ultravox response: ${err.message}`));
              }
            });
          });
          
          req.on('error', (error) => {
            reject(new Error(`Ultravox request failed: ${error.message}`));
          });
          
          req.write(requestBody);
          req.end();
        });
    });
  }
  
  /**
   * Build Ultravox tools for orchestrated conversations
   */
  static buildOrchestrationTools(conversationId, masterAgentId, leadId) {
    const baseUrl = process.env.BASE_URL || 'https://clearaivoice.com';
    
    return [
      { "toolName": "hangUp" },
      {
        temporaryTool: {
          modelToolName: 'recordKeyFact',
          description: 'Record an important fact, preference, or commitment discovered during the conversation',
          automaticParameters: [
            {
              name: "conversationId",
              location: "PARAMETER_LOCATION_BODY",
              knownValue: conversationId
            }
          ],
          dynamicParameters: [
            {
              name: 'fact',
              location: 'PARAMETER_LOCATION_BODY',
              schema: {
                type: 'string',
                description: 'The key fact, preference, or commitment to remember'
              },
              required: true
            },
            {
              name: 'factType',
              location: 'PARAMETER_LOCATION_BODY',
              schema: {
                type: 'string',
                enum: ['preference', 'objection', 'commitment', 'question', 'concern'],
                description: 'The type of information being recorded'
              },
              required: true
            },
            {
              name: 'importance',
              location: 'PARAMETER_LOCATION_BODY',
              schema: {
                type: 'string',
                enum: ['high', 'medium', 'low'],
                description: 'How important this fact is for future conversations'
              },
              required: false
            }
          ],
          http: {
            baseUrlPattern: `${baseUrl}/api/v1/orchestration/memory/stream`,
            httpMethod: 'POST'
          }
        }
      },
      {
        temporaryTool: {
          modelToolName: 'escalateToHuman',
          description: 'Escalate the conversation to a human agent when needed',
          automaticParameters: [
            {
              name: "conversationId",
              location: "PARAMETER_LOCATION_BODY",
              knownValue: conversationId
            }
          ],
          dynamicParameters: [
            {
              name: 'reason',
              location: 'PARAMETER_LOCATION_BODY',
              schema: {
                type: 'string',
                description: 'Why escalation is needed'
              },
              required: true
            }
          ],
          http: {
            baseUrlPattern: `${baseUrl}/api/v1/orchestration/escalate`,
            httpMethod: 'POST'
          }
        }
      }
    ];
  }
  
  /**
   * Handle Ultravox webhook events for orchestrated conversations
   */
  static async handleWebhook(webhookData) {
    try {
      const { callId, event, transcript, metadata } = webhookData;
      
      // Only process if this is an orchestrated conversation
      if (!metadata?.orchestration_enabled) {
        return { handled: false, reason: 'Not an orchestrated conversation' };
      }
      
      const conversationId = metadata.conversation_id;
      const masterAgentId = metadata.master_agent_id;
      const leadId = metadata.lead_id;
      
      console.log('[VoiceSubAgentHandler] Webhook event:', {
        callId,
        event,
        conversationId
      });
      
      switch (event) {
        case 'call.started':
          await this.handleCallStarted(conversationId, webhookData);
          break;
          
        case 'call.transcript':
          await this.handleTranscript(conversationId, masterAgentId, leadId, transcript);
          break;
          
        case 'call.ended':
          await this.handleCallEnded(conversationId, masterAgentId, leadId, webhookData);
          break;
          
        default:
          console.log('[VoiceSubAgentHandler] Unhandled event:', event);
      }
      
      return { handled: true, event };
      
    } catch (error) {
      console.error('[VoiceSubAgentHandler] Webhook handling failed:', error);
      throw error;
    }
  }
  
  /**
   * Handle call started event
   */
  static async handleCallStarted(conversationId, webhookData) {
    console.log('[VoiceSubAgentHandler] Call started:', conversationId);
    
    // Get conversation UUID from metadata (passed from Ultravox)
    const conversationUuid = webhookData.metadata?.conversation_uuid;
    
    if (!conversationUuid) {
      console.error('[VoiceSubAgentHandler] No conversation_uuid in webhook metadata');
      return;
    }
    
    // Fetch existing conversation to preserve metadata
    const { data: existing } = await supabase
      .from('agent_conversations')
      .select('metadata')
      .eq('id', conversationUuid)
      .single();
    
    // Update conversation status, merging metadata
    await supabase
      .from('agent_conversations')
      .update({
        status: 'active',
        metadata: {
          ...(existing?.metadata || {}),
          ...webhookData.metadata,
          call_started_at: new Date().toISOString()
        }
      })
      .eq('id', conversationUuid);
  }
  
  /**
   * Handle transcript updates (streaming)
   */
  static async handleTranscript(conversationId, masterAgentId, leadId, transcript) {
    // Transcript handling can be added here if needed for real-time analysis
    // For now, we rely on end-of-call summary
    console.log('[VoiceSubAgentHandler] Transcript update for:', conversationId);
  }
  
  /**
   * Handle call ended event
   */
  static async handleCallEnded(conversationId, masterAgentId, leadId, webhookData) {
    try {
      console.log('[VoiceSubAgentHandler] Call ended:', conversationId);
      
      const { transcript, duration, endReason } = webhookData;
      
      // End conversation atomically (decrements active count)
      await MasterAgentOrchestrator.endConversation({
        conversationId,
        outcome: endReason === 'normal' ? 'completed' : 'error',
        durationSeconds: duration,
        metadata: {
          end_reason: endReason,
          final_transcript_length: transcript?.length || 0
        }
      });
      
      // Write conversation summary and extracted memories (batch operation)
      if (transcript && transcript.length > 0) {
        await MemoryWriteBackService.writeConversationSummary({
          masterAgentId,
          conversationId,
          organizationId: webhookData.metadata.organization_id,
          leadId,
          channel: 'voice',
          conversationTranscript: transcript,
          metadata: {
            duration,
            endReason
          }
        });
      }
      
      console.log('[VoiceSubAgentHandler] Call ended processing complete:', conversationId);
      
    } catch (error) {
      console.error('[VoiceSubAgentHandler] handleCallEnded failed:', error);
      throw error;
    }
  }
}
