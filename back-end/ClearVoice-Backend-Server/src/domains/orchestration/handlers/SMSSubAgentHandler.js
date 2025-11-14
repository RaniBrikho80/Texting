import { createClient } from '@supabase/supabase-js';
import twilio from 'twilio';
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

const twilioClient = twilio(
  process.env.TWILIO_ACCOUNT_SID,
  process.env.TWILIO_AUTH_TOKEN
);

/**
 * SMS Channel Handler for Orchestrated AI Agents
 * Manages Twilio SMS conversations with dynamic prompt generation and memory streaming
 */
export default class SMSSubAgentHandler {
  
  /**
   * Handle incoming SMS for orchestrated agent
   */
  static async handleIncomingSMS({
    masterAgentId,
    fromNumber,
    toNumber,
    messageBody,
    leadId = null,
    organizationId,
    metadata = {}
  }) {
    
    try {
      console.log('[SMSSubAgentHandler] Incoming SMS:', {
        masterAgentId,
        fromNumber,
        toNumber,
        leadId,
        organizationId
      });
      
      // Resolve or create lead from phone number
      if (!leadId) {
        leadId = await MasterAgentOrchestrator.resolveLeadFromContact(
          organizationId,
          fromNumber,
          null
        });
      }
      
      if (!leadId) {
        throw new Error('Failed to resolve lead for conversation');
      }
      
      // Check if there's an existing active SMS conversation for this lead
      let conversation = await this.getActiveConversation(masterAgentId, leadId);
      
      // If no active conversation, spawn a new one
      if (!conversation) {
        conversation = await MasterAgentOrchestrator.spawnSubAgent({
          masterAgentId,
          leadId,
          channel: 'sms',
          contactInfo: { phone: fromNumber },
          metadata: {
            ...metadata,
            twilio_from: fromNumber,
            twilio_to: toNumber
          }
        });
        
        if (!conversation) {
          throw new Error('Failed to spawn conversation - rate limit or concurrency exceeded');
        }
      }
      
      // Get lead-scoped context
      const context = await ContextIsolationEngine.getLeadContext(
        masterAgentId,
        leadId
      );
      
      // Generate dynamic prompt with conversation history
      const prompt = await SubAgentFactory.generateSubAgentPrompt({
        masterAgentId,
        leadId,
        channel: 'sms',
        conversationHistory: context.conversationHistory,
        memoryEvents: context.memoryEvents,
        leadProfile: context.leadProfile,
        currentMessage: messageBody,
        metadata
      });
      
      // Generate AI response using OpenAI
      const response = await this.generateSMSResponse({
        prompt,
        messageBody,
        context
      });
      
      // Stream key facts if any were detected
      await this.extractAndStreamKeyFacts({
        masterAgentId,
        conversationId: conversation.conversation_id,
        leadId,
        organizationId,
        messageExchange: {
          user: messageBody,
          assistant: response
        }
      });
      
      // Send SMS response via Twilio
      await this.sendSMS({
        to: fromNumber,
        from: toNumber,
        body: response
      });
      
      // Update conversation metadata
      await supabase
        .from('agent_conversations')
        .update({
          metadata: {
            ...conversation.metadata,
            last_message_at: new Date().toISOString(),
            message_count: (conversation.metadata?.message_count || 0) + 2 // user + assistant
          }
        })
        .eq('id', conversation.id);
      
      return {
        success: true,
        conversation,
        response,
        context
      };
      
    } catch (error) {
      console.error('[SMSSubAgentHandler] handleIncomingSMS failed:', error);
      throw error;
    }
  }
  
  /**
   * Get active SMS conversation for lead
   */
  static async getActiveConversation(masterAgentId, leadId) {
    const { data, error } = await supabase
      .from('agent_conversations')
      .select('*')
      .eq('master_agent_id', masterAgentId)
      .eq('lead_id', leadId)
      .eq('channel', 'sms')
      .eq('status', 'active')
      .order('started_at', { ascending: false })
      .limit(1)
      .single();
    
    if (error && error.code !== 'PGRST116') { // PGRST116 = no rows
      throw error;
    }
    
    return data || null;
  }
  
  /**
   * Generate AI SMS response using OpenAI
   */
  static async generateSMSResponse({ prompt, messageBody, context }) {
    try {
      // Check if OpenAI integration is set up
      const openaiKey = process.env.OPENAI_API_KEY;
      
      if (!openaiKey) {
        throw new Error('OpenAI API key not configured');
      }
      
      const { default: OpenAI } = await import('openai');
      const openai = new OpenAI({ apiKey: openaiKey });
      
      // Build conversation history for context
      const messages = [
        {
          role: 'system',
          content: prompt
        },
        {
          role: 'user',
          content: messageBody
        }
      ];
      
      const completion = await openai.chat.completions.create({
        model: 'gpt-4',
        messages,
        temperature: 0.7,
        max_tokens: 300 // Keep SMS responses concise
      });
      
      return completion.choices[0].message.content;
      
    } catch (error) {
      console.error('[SMSSubAgentHandler] generateSMSResponse failed:', error);
      throw error;
    }
  }
  
  /**
   * Extract and stream key facts from message exchange
   */
  static async extractAndStreamKeyFacts({
    masterAgentId,
    conversationId,
    leadId,
    organizationId,
    messageExchange
  }) {
    try {
      // Simple keyword-based extraction for now
      // In production, you'd use NLP/LLM for better extraction
      
      const userMessage = messageExchange.user.toLowerCase();
      
      // Detect preferences
      if (userMessage.includes('prefer') || userMessage.includes('like')) {
        await MemoryWriteBackService.streamKeyFact({
          masterAgentId,
          conversationId,
          organizationId,
          leadId,
          channel: 'sms',
          eventType: 'preference',
          content: messageExchange.user,
          importanceScore: 0.7
        });
      }
      
      // Detect objections
      if (userMessage.includes('not interested') || userMessage.includes('no thanks') || userMessage.includes('busy')) {
        await MemoryWriteBackService.streamKeyFact({
          masterAgentId,
          conversationId,
          organizationId,
          leadId,
          channel: 'sms',
          eventType: 'objection',
          content: messageExchange.user,
          importanceScore: 0.8
        });
      }
      
      // Detect commitments
      if (userMessage.includes('yes') || userMessage.includes('sure') || userMessage.includes('okay') || userMessage.includes('schedule')) {
        await MemoryWriteBackService.streamKeyFact({
          masterAgentId,
          conversationId,
          organizationId,
          leadId,
          channel: 'sms',
          eventType: 'commitment',
          content: messageExchange.user,
          importanceScore: 0.9
        });
      }
      
    } catch (error) {
      console.error('[SMSSubAgentHandler] extractAndStreamKeyFacts failed:', error);
      // Don't throw - this is non-critical
    }
  }
  
  /**
   * Send SMS via Twilio
   */
  static async sendSMS({ to, from, body }) {
    try {
      const message = await twilioClient.messages.create({
        to,
        from,
        body
      });
      
      console.log('[SMSSubAgentHandler] SMS sent:', message.sid);
      
      return message;
      
    } catch (error) {
      console.error('[SMSSubAgentHandler] sendSMS failed:', error);
      throw error;
    }
  }
  
  /**
   * End SMS conversation (manual or auto-timeout)
   */
  static async endConversation({
    conversationId,
    masterAgentId,
    leadId,
    organizationId,
    reason = 'completed'
  }) {
    try {
      console.log('[SMSSubAgentHandler] Ending conversation:', conversationId);
      
      // Get conversation for transcript
      const { data: conversation, error } = await supabase
        .from('agent_conversations')
        .select('*')
        .eq('conversation_id', conversationId)
        .single();
      
      if (error || !conversation) {
        throw new Error('Conversation not found');
      }
      
      // Calculate duration
      const startedAt = new Date(conversation.started_at);
      const endedAt = new Date();
      const durationSeconds = Math.floor((endedAt - startedAt) / 1000);
      
      // End conversation atomically
      await MasterAgentOrchestrator.endConversation({
        conversationId,
        outcome: reason === 'completed' ? 'completed' : 'timeout',
        durationSeconds,
        metadata: {
          end_reason: reason,
          message_count: conversation.metadata?.message_count || 0
        }
      });
      
      // Write conversation summary
      // Note: For SMS, we don't have a full transcript in one place
      // In production, you'd aggregate messages from a message log
      await MemoryWriteBackService.writeConversationSummary({
        masterAgentId,
        conversationId,
        organizationId,
        leadId,
        channel: 'sms',
        conversationTranscript: `SMS conversation with ${conversation.metadata?.message_count || 0} messages`,
        metadata: {
          duration: durationSeconds,
          endReason: reason
        }
      });
      
      console.log('[SMSSubAgentHandler] Conversation ended:', conversationId);
      
    } catch (error) {
      console.error('[SMSSubAgentHandler] endConversation failed:', error);
      throw error;
    }
  }
  
  /**
   * Auto-timeout inactive SMS conversations
   * Call this periodically (e.g., every 5 minutes) to clean up stale conversations
   */
  static async timeoutInactiveConversations(timeoutMinutes = 30) {
    try {
      const cutoffTime = new Date();
      cutoffTime.setMinutes(cutoffTime.getMinutes() - timeoutMinutes);
      
      const { data: staleConversations, error } = await supabase
        .from('agent_conversations')
        .select('*')
        .eq('channel', 'sms')
        .eq('status', 'active')
        .lt('metadata->last_message_at', cutoffTime.toISOString());
      
      if (error) throw error;
      
      console.log('[SMSSubAgentHandler] Found', staleConversations?.length || 0, 'stale SMS conversations');
      
      if (staleConversations && staleConversations.length > 0) {
        for (const conversation of staleConversations) {
          await this.endConversation({
            conversationId: conversation.conversation_id,
            masterAgentId: conversation.master_agent_id,
            leadId: conversation.lead_id,
            organizationId: conversation.organization_id,
            reason: 'timeout'
          });
        }
      }
      
    } catch (error) {
      console.error('[SMSSubAgentHandler] timeoutInactiveConversations failed:', error);
    }
  }
}
