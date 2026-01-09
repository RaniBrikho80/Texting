/**
 * Conversation Summary Service
 * Generates intelligent summaries of conversations for AI recall and memory coherence
 * Extracts critical information (appointments, commitments, preferences, objections)
 */

import { createClient } from '@supabase/supabase-js';
import axios from 'axios';

const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

// OpenRouter configuration
const OPENROUTER_API_KEY = process.env.OPENROUTER_API_KEY;
const OPENROUTER_BASE_URL = 'https://openrouter.ai/api/v1';

/**
 * Call OpenRouter API for conversation summarization
 * Uses Gemini 2.0 Flash as default model
 */
async function callOpenRouter(messages, options = {}) {
  if (!OPENROUTER_API_KEY) {
    throw new Error('OPENROUTER_API_KEY environment variable is required for conversation summaries');
  }

  try {
    const response = await axios.post(
      `${OPENROUTER_BASE_URL}/chat/completions`,
      {
        model: options.model || 'anthropic/claude-sonnet-4-5-20250514',
        messages,
        temperature: options.temperature || 0.3,
        max_tokens: options.max_tokens || 1000,
        response_format: options.response_format || { type: 'json_object' }
      },
      {
        headers: {
          'Authorization': `Bearer ${OPENROUTER_API_KEY}`,
          'HTTP-Referer': process.env.APP_URL || 'https://lojiq.ai',
          'X-Title': 'lojiq AI - Conversation Summary',
          'Content-Type': 'application/json'
        }
      }
    );

    return response.data;
  } catch (error) {
    console.error('[OpenRouter] API call failed:', error.message);
    throw error;
  }
}

export default class ConversationSummaryService {
  
  /**
   * Generate summary for a conversation
   * @param {string} conversationId - Conversation identifier
   * @param {string} channel - Channel type (voice, sms, email)
   * @param {Object} options - Summary options
   */
  static async generateSummary(conversationId, channel, options = {}) {
    try {
      const { data: conversation, error } = await supabase
        .from('agent_conversations')
        .select(`
          *,
          portal_leads(
            id,
            organization_name,
            contact_name,
            phone,
            email,
            stage,
            metadata
          ),
          ai_agents!master_agent_id(
            id,
            name,
            personality,
            objectives
          )
        `)
        .eq('conversation_id', conversationId)
        .single();
      
      if (error) throw error;
      if (!conversation) {
        throw new Error(`Conversation ${conversationId} not found`);
      }
      
      // Fetch conversation transcript/messages
      const messages = await this.fetchConversationMessages(
        conversationId,
        channel,
        conversation
      );
      
      if (!messages || messages.length === 0) {
        console.log('[ConversationSummary] No messages to summarize');
        return null;
      }
      
      // Generate AI summary with structured extraction
      const summary = await this.generateAISummary(
        conversation,
        messages,
        channel,
        options
      );
      
      // Update conversation with summary
      const { error: updateError } = await supabase
        .from('agent_conversations')
        .update({
          summary: summary.narrative,
          metadata: {
            ...conversation.metadata,
            critical_info: summary.criticalInfo,
            summary_generated_at: new Date().toISOString(),
            message_count: messages.length
          }
        })
        .eq('conversation_id', conversationId);
      
      if (updateError) throw updateError;
      
      console.log('[ConversationSummary] Summary generated:', {
        conversationId,
        channel,
        messageCount: messages.length,
        criticalInfoExtracted: Object.keys(summary.criticalInfo).length
      });
      
      return summary;
      
    } catch (error) {
      console.error('[ConversationSummary] Failed to generate summary:', error);
      throw error;
    }
  }
  
  /**
   * Fetch conversation messages based on channel
   */
  static async fetchConversationMessages(conversationId, channel, conversation) {
    try {
      switch (channel) {
        case 'voice':
          // Fetch Ultravox call transcript
          return await this.fetchVoiceTranscript(conversation);
        
        case 'sms':
          // Fetch SMS messages
          return await this.fetchSMSMessages(conversation);
        
        case 'email':
          // Fetch email thread
          return await this.fetchEmailThread(conversation);
        
        default:
          throw new Error(`Unknown channel: ${channel}`);
      }
    } catch (error) {
      console.error('[ConversationSummary] Failed to fetch messages:', error);
      return [];
    }
  }
  
  /**
   * Fetch voice call transcript from Ultravox
   */
  static async fetchVoiceTranscript(conversation) {
    const ultravoxCallId = conversation.metadata?.ultravox_call_id;
    if (!ultravoxCallId) {
      console.log('[ConversationSummary] No Ultravox call ID in metadata');
      return [];
    }
    
    // TODO: Fetch transcript from Ultravox API
    // For now, check if transcript is in metadata
    const transcript = conversation.metadata?.transcript;
    if (!transcript || !Array.isArray(transcript)) {
      return [];
    }
    
    return transcript.map(turn => ({
      role: turn.role || turn.speaker,
      content: turn.text || turn.content,
      timestamp: turn.timestamp
    }));
  }
  
  /**
   * Fetch SMS messages from texting_messages table
   */
  static async fetchSMSMessages(conversation) {
    const { data: messages, error } = await supabase
      .from('texting_messages')
      .select('*')
      .eq('lead_id', conversation.lead_id)
      .gte('created_at', conversation.started_at)
      .order('created_at', { ascending: true });
    
    if (error) {
      console.error('[ConversationSummary] Failed to fetch SMS messages:', error);
      return [];
    }
    
    return messages.map(msg => ({
      role: msg.direction === 'outbound' ? 'assistant' : 'user',
      content: msg.message_text,
      timestamp: msg.created_at
    }));
  }
  
  /**
   * Fetch email thread
   */
  static async fetchEmailThread(conversation) {
    // TODO: Implement email message fetching
    // Will depend on email integration implementation
    return [];
  }
  
  /**
   * Generate AI-powered summary with critical info extraction
   */
  static async generateAISummary(conversation, messages, channel, options) {
    const agent = conversation.ai_agents;
    const lead = conversation.portal_leads;
    
    const systemPrompt = `You are a conversation analyst extracting critical information from ${channel} conversations.

Your task is to:
1. Create a concise narrative summary (2-3 sentences)
2. Extract critical structured information

Extract these fields when present:
- appointments: Any scheduled meetings/calls (datetime, type, confirmed)
- commitments: Promises made by either party
- preferences: Stated preferences, interests, requirements
- objections: Concerns or objections raised
- next_steps: Agreed next actions
- sentiment: Overall conversation sentiment (positive/neutral/negative)
- key_topics: Main discussion topics
- contact_preferences: Preferred contact methods/times
- decision_timeline: When they plan to make decisions
- budget_indicators: Any budget/pricing discussions

Return JSON format:
{
  "narrative": "Brief 2-3 sentence summary",
  "criticalInfo": {
    "appointments": [...],
    "commitments": [...],
    // ... other fields only if found
  }
}`;

    const userPrompt = `Conversation Context:
- Agent: ${agent.name}
- Lead: ${lead.contact_name || 'Unknown'} (${lead.organization_name || 'N/A'})
- Channel: ${channel}
- Duration: ${conversation.duration_seconds || 'ongoing'} seconds
- Message Count: ${messages.length}

Conversation Transcript:
${messages.map(m => `${m.role}: ${m.content}`).join('\n\n')}

Generate a summary with critical information extraction.`;

    const completion = await callOpenRouter([
      { role: 'system', content: systemPrompt },
      { role: 'user', content: userPrompt }
    ], {
      model: 'anthropic/claude-sonnet-4-5-20250514',
      temperature: 0.3,
      max_tokens: 1000,
      response_format: { type: 'json_object' }
    });
    
    const result = JSON.parse(completion.choices[0].message.content);
    
    return {
      narrative: result.narrative || 'No summary available',
      criticalInfo: result.criticalInfo || {}
    };
  }
  
  /**
   * Get conversation summary for AI context
   */
  static async getSummaryForContext(conversationId) {
    try {
      const { data: conversation, error } = await supabase
        .from('agent_conversations')
        .select('summary, metadata, status, duration_seconds')
        .eq('conversation_id', conversationId)
        .single();
      
      if (error) throw error;
      
      return {
        summary: conversation.summary,
        criticalInfo: conversation.metadata?.critical_info || {},
        status: conversation.status,
        durationSeconds: conversation.duration_seconds
      };
      
    } catch (error) {
      console.error('[ConversationSummary] Failed to get summary:', error);
      return null;
    }
  }
  
  /**
   * Get all summaries for a lead (cross-channel memory)
   */
  static async getLeadConversationHistory(leadId, masterAgentId) {
    try {
      const { data: conversations, error } = await supabase
        .from('agent_conversations')
        .select('conversation_id, channel, summary, metadata, started_at, ended_at, status')
        .eq('lead_id', leadId)
        .eq('master_agent_id', masterAgentId)
        .order('started_at', { ascending: false })
        .limit(10);
      
      if (error) throw error;
      
      return conversations.map(conv => ({
        conversationId: conv.conversation_id,
        channel: conv.channel,
        summary: conv.summary,
        criticalInfo: conv.metadata?.critical_info || {},
        startedAt: conv.started_at,
        endedAt: conv.ended_at,
        status: conv.status
      }));
      
    } catch (error) {
      console.error('[ConversationSummary] Failed to get lead history:', error);
      return [];
    }
  }
}
