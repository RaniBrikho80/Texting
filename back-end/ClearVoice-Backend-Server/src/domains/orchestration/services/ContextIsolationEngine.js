/**
 * Context Isolation Engine
 * Builds lead-scoped context for sub-agents with cross-channel memory aggregation
 * Ensures efficient context retrieval at scale with importance weighting
 */

import { createClient } from '@supabase/supabase-js';

const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

export default class ContextIsolationEngine {
  
  /**
   * Build complete context for a sub-agent
   * Includes: lead history, prior conversations, active sessions, master agent personality
   */
  static async buildContextForSubAgent({
    masterAgentId,
    leadId,
    channel,
    includeActiveConversations = true,
    contextWindowSize = 50
  }) {
    
    try {
      // Fetch all context in parallel
      const [
        masterAgent,
        lead,
        memoryEvents,
        activeConversations,
        conversationHistory
      ] = await Promise.all([
        this.getMasterAgent(masterAgentId),
        this.getLead(leadId),
        this.getLeadMemoryEvents(leadId, masterAgentId, contextWindowSize),
        includeActiveConversations ? this.getActiveConversations(masterAgentId, leadId) : Promise.resolve([]),
        this.getConversationHistory(leadId, masterAgentId, 10)
      ]);
      
      // Build structured context
      const context = {
        masterAgent: {
          id: masterAgent.id,
          name: masterAgent.agent_name,
          role: masterAgent.agent_role,
          personality: masterAgent.orchestration_config?.personality || {},
          objectives: masterAgent.orchestration_config?.objectives || [],
          guidelines: masterAgent.orchestration_config?.guidelines || []
        },
        lead: {
          id: lead.id,
          name: lead.contact_name,
          organization: lead.organization_name,
          email: lead.email,
          phone: lead.phone,
          stage: lead.stage,
          lastInteraction: lead.last_agent_interaction
        },
        memory: this.structureMemoryEvents(memoryEvents),
        activeConversations: activeConversations.map(conv => ({
          conversationId: conv.conversation_id,
          channel: conv.channel,
          startedAt: conv.started_at,
          durationSeconds: Math.floor((Date.now() - new Date(conv.started_at)) / 1000)
        })),
        conversationHistory: this.formatConversationHistory(conversationHistory),
        channel,
        timestamp: new Date().toISOString()
      };
      
      return context;
      
    } catch (error) {
      console.error('[ContextIsolationEngine] buildContextForSubAgent failed:', error);
      throw error;
    }
  }
  
  /**
   * Get memory events for a lead with importance weighting
   */
  static async getLeadMemoryEvents(leadId, masterAgentId, limit = 50) {
    try {
      const { data, error } = await supabase
        .rpc('get_lead_context_for_agent', {
          p_lead_id: leadId,
          p_master_agent_id: masterAgentId,
          p_limit: limit
        });
      
      if (error) throw error;
      
      return data || [];
      
    } catch (error) {
      console.error('[ContextIsolationEngine] getLeadMemoryEvents failed:', error);
      return [];
    }
  }
  
  /**
   * Structure memory events into categories for easy consumption
   */
  static structureMemoryEvents(events) {
    const structured = {
      keyFacts: [],
      preferences: [],
      objections: [],
      commitments: [],
      sentimentShifts: [],
      summaries: []
    };
    
    events.forEach(event => {
      const item = {
        content: event.content,
        channel: event.channel,
        importance: event.importance_score,
        timestamp: event.created_at
      };
      
      switch (event.event_type) {
        case 'key_fact':
          structured.keyFacts.push(item);
          break;
        case 'preference':
          structured.preferences.push(item);
          break;
        case 'objection':
          structured.objections.push(item);
          break;
        case 'commitment':
          structured.commitments.push(item);
          break;
        case 'sentiment_shift':
          structured.sentimentShifts.push(item);
          break;
        case 'summary':
          structured.summaries.push(item);
          break;
      }
    });
    
    return structured;
  }
  
  /**
   * Get active conversations for context awareness
   */
  static async getActiveConversations(masterAgentId, leadId) {
    try {
      const { data, error } = await supabase
        .from('agent_conversations')
        .select('*')
        .eq('master_agent_id', masterAgentId)
        .eq('lead_id', leadId)
        .eq('status', 'active')
        .order('started_at', { ascending: false });
      
      if (error) throw error;
      
      return data || [];
      
    } catch (error) {
      console.error('[ContextIsolationEngine] getActiveConversations failed:', error);
      return [];
    }
  }
  
  /**
   * Get conversation history
   */
  static async getConversationHistory(leadId, masterAgentId, limit = 10) {
    try {
      const { data, error } = await supabase
        .from('agent_conversations')
        .select('*')
        .eq('master_agent_id', masterAgentId)
        .eq('lead_id', leadId)
        .in('status', ['completed', 'escalated'])
        .order('started_at', { ascending: false })
        .limit(limit);
      
      if (error) throw error;
      
      return data || [];
      
    } catch (error) {
      console.error('[ContextIsolationEngine] getConversationHistory failed:', error);
      return [];
    }
  }
  
  /**
   * Format conversation history for context
   */
  static formatConversationHistory(conversations) {
    return conversations.map(conv => ({
      channel: conv.channel,
      startedAt: conv.started_at,
      endedAt: conv.ended_at,
      durationSeconds: conv.duration_seconds,
      status: conv.status
    }));
  }
  
  /**
   * Get master agent
   */
  static async getMasterAgent(masterAgentId) {
    const { data, error } = await supabase
      .from('orchestrated_ai_agents')
      .select('*')
      .eq('id', masterAgentId)
      .single();
    
    if (error) throw error;
    return data;
  }
  
  /**
   * Get lead
   */
  static async getLead(leadId) {
    const { data, error } = await supabase
      .from('portal_leads')
      .select('*')
      .eq('id', leadId)
      .single();
    
    if (error) throw error;
    return data;
  }
  
  /**
   * Get unified timeline for a lead (all channels)
   */
  static async getUnifiedTimeline(leadId, limit = 100) {
    try {
      const { data, error } = await supabase
        .rpc('get_lead_unified_timeline', {
          p_lead_id: leadId,
          p_limit: limit
        });
      
      if (error) throw error;
      
      return data || [];
      
    } catch (error) {
      console.error('[ContextIsolationEngine] getUnifiedTimeline failed:', error);
      return [];
    }
  }
}
