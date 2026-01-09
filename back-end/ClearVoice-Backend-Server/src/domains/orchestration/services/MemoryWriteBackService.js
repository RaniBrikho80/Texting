/**
 * Memory Write-Back Service
 * Hybrid strategy for efficient memory persistence:
 * - Streaming: Real-time key facts during conversation
 * - Batch: Summaries and aggregations at conversation end
 */

import { createClient } from '@supabase/supabase-js';
import OpenAI from 'openai';

const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

const openai = new OpenAI({
  apiKey: process.env.OPENROUTER_API_KEY,
  baseURL: 'https://openrouter.ai/api/v1'
});

export default class MemoryWriteBackService {
  
  /**
   * Stream a key fact during conversation (real-time)
   */
  static async streamKeyFact({
    masterAgentId,
    conversationId,
    leadId,
    organizationId,
    channel,
    factContent,
    importance = 0.7,
    sentiment = null,
    entities = {}
  }) {
    
    try {
      // Get conversation UUID from string ID
      const { data: conversationUuid, error: uuidError } = await supabase
        .rpc('get_conversation_uuid', {
          p_conversation_id: conversationId
        });
      
      if (uuidError) throw uuidError;
      
      if (!conversationUuid) {
        throw new Error(`Conversation not found: ${conversationId}`);
      }
      
      const { data, error } = await supabase
        .from('agent_memory_events')
        .insert({
          master_agent_id: masterAgentId,
          conversation_uuid: conversationUuid,
          organization_id: organizationId,
          lead_id: leadId,
          event_type: 'key_fact',
          content: factContent,
          channel,
          importance_score: importance,
          sentiment,
          extracted_entities: entities,
          write_strategy: 'streaming'
        })
        .select()
        .single();
      
      if (error) throw error;
      
      console.log('[MemoryWriteBackService] Key fact streamed:', {
        masterAgentId,
        conversationId,
        factContent: factContent.substring(0, 50)
      });
      
      return data;
      
    } catch (error) {
      console.error('[MemoryWriteBackService] streamKeyFact failed:', error);
      throw error;
    }
  }
  
  /**
   * Batch write conversation summary at end
   */
  static async writeConversationSummary({
    masterAgentId,
    conversationId,
    leadId,
    organizationId,
    channel,
    conversationTranscript,
    metadata = {}
  }) {
    
    try {
      // Get conversation UUID from string ID
      const { data: conversationUuid, error: uuidError } = await supabase
        .rpc('get_conversation_uuid', {
          p_conversation_id: conversationId
        });
      
      if (uuidError) throw uuidError;
      
      if (!conversationUuid) {
        throw new Error(`Conversation not found: ${conversationId}`);
      }
      
      // Generate AI summary
      const summary = await this.generateConversationSummary(conversationTranscript, channel);
      
      // Extract structured information
      const extracted = await this.extractStructuredMemory(conversationTranscript, summary);
      
      // Write summary
      const { data: summaryData, error: summaryError } = await supabase
        .from('agent_memory_events')
        .insert({
          master_agent_id: masterAgentId,
          conversation_uuid: conversationUuid,
          organization_id: organizationId,
          lead_id: leadId,
          event_type: 'summary',
          content: summary.text,
          channel,
          importance_score: 0.9,
          sentiment: summary.sentiment,
          extracted_entities: extracted.entities,
          write_strategy: 'batch'
        })
        .select()
        .single();
      
      if (summaryError) throw summaryError;
      
      // Write extracted memories in batch
      const memories = [];
      
      if (extracted.preferences && extracted.preferences.length > 0) {
        extracted.preferences.forEach(pref => {
          memories.push({
            master_agent_id: masterAgentId,
            conversation_uuid: conversationUuid,
            organization_id: organizationId,
            lead_id: leadId,
            event_type: 'preference',
            content: pref,
            channel,
            importance_score: 0.8,
            write_strategy: 'batch'
          });
        });
      }
      
      if (extracted.objections && extracted.objections.length > 0) {
        extracted.objections.forEach(obj => {
          memories.push({
            master_agent_id: masterAgentId,
            conversation_uuid: conversationUuid,
            organization_id: organizationId,
            lead_id: leadId,
            event_type: 'objection',
            content: obj,
            channel,
            importance_score: 0.85,
            write_strategy: 'batch'
          });
        });
      }
      
      if (extracted.commitments && extracted.commitments.length > 0) {
        extracted.commitments.forEach(commitment => {
          memories.push({
            master_agent_id: masterAgentId,
            conversation_uuid: conversationUuid,
            organization_id: organizationId,
            lead_id: leadId,
            event_type: 'commitment',
            content: commitment,
            channel,
            importance_score: 0.95,
            write_strategy: 'batch'
          });
        });
      }
      
      // Bulk insert
      if (memories.length > 0) {
        const { error: batchError } = await supabase
          .from('agent_memory_events')
          .insert(memories);
        
        if (batchError) throw batchError;
      }
      
      console.log('[MemoryWriteBackService] Conversation summary written:', {
        masterAgentId,
        conversationId,
        memoriesWritten: memories.length + 1
      });
      
      return {
        summary: summaryData,
        memoriesWritten: memories.length
      };
      
    } catch (error) {
      console.error('[MemoryWriteBackService] writeConversationSummary failed:', error);
      throw error;
    }
  }
  
  /**
   * Generate AI conversation summary
   */
  static async generateConversationSummary(transcript, channel) {
    try {
      const response = await openai.chat.completions.create({
        model: 'anthropic/claude-sonnet-4-5-20250514',
        messages: [
          {
            role: 'system',
            content: `Summarize this ${channel} conversation. Include:
- Main topics discussed
- Key decisions or outcomes
- Next steps or action items
- Overall sentiment

Keep it concise (2-3 paragraphs max).`
          },
          {
            role: 'user',
            content: `Conversation:\n\n${transcript}`
          }
        ],
        temperature: 0.3
      });
      
      const summaryText = response.choices[0].message.content;
      
      // Detect sentiment
      const sentiment = this.detectSentiment(summaryText);
      
      return {
        text: summaryText,
        sentiment
      };
      
    } catch (error) {
      console.error('[MemoryWriteBackService] generateConversationSummary failed:', error);
      return {
        text: 'Summary generation failed',
        sentiment: 'neutral'
      };
    }
  }
  
  /**
   * Extract structured memory from conversation
   */
  static async extractStructuredMemory(transcript, summary) {
    try {
      const response = await openai.chat.completions.create({
        model: 'anthropic/claude-sonnet-4-5-20250514',
        messages: [
          {
            role: 'system',
            content: `Extract structured information from this conversation. Return JSON with:
{
  "preferences": ["array of stated preferences"],
  "objections": ["array of concerns or objections"],
  "commitments": ["array of promises or agreements"],
  "entities": {"people": [], "organizations": [], "products": []}
}

Only include items that are explicitly stated or strongly implied.`
          },
          {
            role: 'user',
            content: `Conversation:\n\n${transcript}\n\nSummary:\n${summary.text}`
          }
        ],
        response_format: { type: 'json_object' },
        temperature: 0.1
      });
      
      const extracted = JSON.parse(response.choices[0].message.content);
      
      return extracted;
      
    } catch (error) {
      console.error('[MemoryWriteBackService] extractStructuredMemory failed:', error);
      return {
        preferences: [],
        objections: [],
        commitments: [],
        entities: {}
      };
    }
  }
  
  /**
   * Simple sentiment detection
   */
  static detectSentiment(text) {
    const textLower = text.toLowerCase();
    
    const positiveWords = ['great', 'excellent', 'happy', 'excited', 'interested', 'agree', 'perfect', 'wonderful'];
    const negativeWords = ['concern', 'worried', 'not sure', 'hesitant', 'problem', 'issue', 'disappointed', 'frustrated'];
    
    let positiveCount = 0;
    let negativeCount = 0;
    
    positiveWords.forEach(word => {
      if (textLower.includes(word)) positiveCount++;
    });
    
    negativeWords.forEach(word => {
      if (textLower.includes(word)) negativeCount++;
    });
    
    if (positiveCount > negativeCount) return 'positive';
    if (negativeCount > positiveCount) return 'negative';
    return 'neutral';
  }
  
  /**
   * Bulk write memories (for batch processing)
   */
  static async bulkWriteMemories(memories) {
    try {
      const { data, error } = await supabase
        .from('agent_memory_events')
        .insert(memories)
        .select();
      
      if (error) throw error;
      
      console.log('[MemoryWriteBackService] Bulk memories written:', data?.length);
      
      return data;
      
    } catch (error) {
      console.error('[MemoryWriteBackService] bulkWriteMemories failed:', error);
      throw error;
    }
  }
}
