/**
 * Master Agent Orchestrator
 * Core orchestration engine for spawning and managing sub-agents across channels
 * Maintains unified agent consciousness via shared memory
 */

import { createClient } from '@supabase/supabase-js';
import { v4 as uuidv4 } from 'uuid';
import ContextIsolationEngine from './ContextIsolationEngine.js';
import SubAgentFactory from './SubAgentFactory.js';

const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

export default class MasterAgentOrchestrator {
  
  /**
   * Spawn a sub-agent for a specific conversation
   * @param {Object} params - Orchestration parameters
   * @returns {Object} - Sub-agent configuration and conversation tracking
   */
  static async spawnSubAgent({
    masterAgentId,
    leadId,
    channel,
    contactInfo = {},
    conversationMetadata = {}
  }) {
    
    try {
      // 1. Verify master agent exists and orchestration is enabled
      const masterAgent = await this.getMasterAgent(masterAgentId);
      
      if (!masterAgent) {
        throw new Error(`Master agent ${masterAgentId} not found`);
      }
      
      if (!masterAgent.orchestration_enabled) {
        throw new Error(`Agent ${masterAgentId} does not have orchestration enabled`);
      }
      
      if (!masterAgent.enabled_channels?.includes(channel)) {
        throw new Error(`Agent ${masterAgentId} is not enabled for ${channel} channel`);
      }
      
      // 2. Check concurrent conversation limits
      if (masterAgent.active_conversation_count >= masterAgent.max_concurrent_conversations) {
        throw new Error(`Master agent ${masterAgentId} has reached max concurrent conversations (${masterAgent.max_concurrent_conversations})`);
      }
      
      // 3. Resolve lead_id if not provided (via phone/email)
      let resolvedLeadId = leadId;
      if (!resolvedLeadId) {
        resolvedLeadId = await this.resolveLeadFromContact(
          masterAgent.organization_id,
          contactInfo.phone,
          contactInfo.email
        );
      }
      
      if (!resolvedLeadId) {
        throw new Error('Could not resolve lead from contact information');
      }
      
      // 4. Get context for this lead
      const context = await ContextIsolationEngine.buildContextForSubAgent({
        masterAgentId,
        leadId: resolvedLeadId,
        channel,
        includeActiveConversations: true
      });
      
      // 5. Generate conversation ID
      const conversationId = `conv_${channel}_${Date.now()}_${uuidv4().slice(0, 8)}`;
      
      // 6. Create sub-agent configuration
      const subAgentConfig = await SubAgentFactory.createSubAgent({
        masterAgent,
        lead: context.lead,
        channel,
        conversationContext: context,
        conversationId
      });
      
      // 7. Atomically create conversation (with concurrency lock)
      const { data: spawnResult, error } = await supabase
        .rpc('atomic_spawn_conversation', {
          p_master_agent_id: masterAgentId,
          p_organization_id: masterAgent.organization_id,
          p_lead_id: resolvedLeadId,
          p_conversation_id: conversationId,
          p_channel: channel,
          p_contact_phone: contactInfo.phone,
          p_contact_email: contactInfo.email,
          p_metadata: conversationMetadata
        });
      
      if (error) throw error;
      
      const result = spawnResult[0];
      if (!result.allowed) {
        throw new Error(`Failed to spawn conversation: ${result.reason}`);
      }
      
      const conversation = result.conversation_record;
      
      console.log('[MasterAgentOrchestrator] Sub-agent spawned:', {
        masterAgentId,
        conversationId,
        channel,
        leadId: resolvedLeadId
      });
      
      return {
        conversation,
        subAgentConfig,
        context,
        conversationId
      };
      
    } catch (error) {
      console.error('[MasterAgentOrchestrator] spawnSubAgent failed:', error);
      throw error;
    }
  }
  
  /**
   * End a conversation and trigger memory write-back
   */
  static async endConversation(conversationId, endReason = 'completed') {
    try {
      // Atomically end conversation (with counter decrement)
      const { data: conversation, error } = await supabase
        .rpc('atomic_end_conversation', {
          p_conversation_id: conversationId,
          p_end_status: endReason === 'escalated' ? 'escalated' : 'completed'
        });
      
      if (error) throw error;
      
      console.log('[MasterAgentOrchestrator] Conversation ended:', {
        conversationId,
        durationSeconds: conversation.duration_seconds,
        endReason
      });
      
      return {
        conversationId,
        durationSeconds: conversation.duration_seconds,
        status: conversation.status
      };
      
    } catch (error) {
      console.error('[MasterAgentOrchestrator] endConversation failed:', error);
      throw error;
    }
  }
  
  /**
   * Get all active conversations for a master agent
   */
  static async getActiveConversations(masterAgentId) {
    try {
      const { data, error } = await supabase
        .from('agent_conversations')
        .select(`
          *,
          portal_leads(organization_name, contact_name, stage)
        `)
        .eq('master_agent_id', masterAgentId)
        .eq('status', 'active')
        .order('started_at', { ascending: false });
      
      if (error) throw error;
      
      return data || [];
      
    } catch (error) {
      console.error('[MasterAgentOrchestrator] getActiveConversations failed:', error);
      return [];
    }
  }
  
  /**
   * Get conversation details
   */
  static async getConversation(conversationId) {
    try {
      const { data, error } = await supabase
        .from('agent_conversations')
        .select(`
          *,
          ai_agents!agent_conversations_master_agent_id_fkey(agent_name, agent_role),
          portal_leads(organization_name, contact_name, email, phone, stage)
        `)
        .eq('conversation_id', conversationId)
        .single();
      
      if (error) throw error;
      
      return data;
      
    } catch (error) {
      console.error('[MasterAgentOrchestrator] getConversation failed:', error);
      return null;
    }
  }
  
  /**
   * Check if agent can handle another conversation (rate limiting)
   */
  static async canSpawnSubAgent(masterAgentId, leadId) {
    try {
      const masterAgent = await this.getMasterAgent(masterAgentId);
      
      if (!masterAgent) {
        return { allowed: false, reason: 'Master agent not found' };
      }
      
      if (!masterAgent.orchestration_enabled) {
        return { allowed: false, reason: 'Orchestration not enabled' };
      }
      
      // Check concurrent limit
      if (masterAgent.active_conversation_count >= masterAgent.max_concurrent_conversations) {
        return {
          allowed: false,
          reason: 'Max concurrent conversations reached',
          limit: masterAgent.max_concurrent_conversations,
          current: masterAgent.active_conversation_count
        };
      }
      
      // Check daily interaction limit (if configured)
      if (masterAgent.orchestration_config?.max_daily_interactions) {
        const todayCount = await this.getTodayInteractionCount(masterAgentId, leadId);
        const maxDaily = masterAgent.orchestration_config.max_daily_interactions;
        
        if (todayCount >= maxDaily) {
          return {
            allowed: false,
            reason: 'Daily interaction limit reached',
            limit: maxDaily,
            current: todayCount
          };
        }
      }
      
      return {
        allowed: true,
        remaining: masterAgent.max_concurrent_conversations - masterAgent.active_conversation_count
      };
      
    } catch (error) {
      console.error('[MasterAgentOrchestrator] canSpawnSubAgent failed:', error);
      return { allowed: false, reason: 'Error checking limits' };
    }
  }
  
  /**
   * Get today's interaction count for rate limiting
   */
  static async getTodayInteractionCount(masterAgentId, leadId) {
    try {
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      
      const { data, error } = await supabase
        .from('agent_conversations')
        .select('id')
        .eq('master_agent_id', masterAgentId)
        .eq('lead_id', leadId)
        .gte('started_at', today.toISOString());
      
      if (error) throw error;
      
      return data?.length || 0;
      
    } catch (error) {
      console.error('[MasterAgentOrchestrator] getTodayInteractionCount failed:', error);
      return 0;
    }
  }
  
  /**
   * Get master agent details
   */
  static async getMasterAgent(masterAgentId) {
    try {
      const { data, error } = await supabase
        .from('orchestrated_ai_agents')
        .select('*')
        .eq('id', masterAgentId)
        .single();
      
      if (error) throw error;
      
      return data;
      
    } catch (error) {
      console.error('[MasterAgentOrchestrator] getMasterAgent failed:', error);
      return null;
    }
  }
  
  /**
   * Resolve lead from contact info
   */
  static async resolveLeadFromContact(organizationId, phone, email) {
    try {
      const { data, error } = await supabase
        .rpc('resolve_lead_from_contact', {
          p_organization_id: organizationId,
          p_phone_number: phone,
          p_email_address: email
        });
      
      if (error) throw error;
      
      return data;
      
    } catch (error) {
      console.error('[MasterAgentOrchestrator] resolveLeadFromContact failed:', error);
      return null;
    }
  }
  
  /**
   * Escalate conversation to human
   */
  static async escalateConversation(conversationId, reason) {
    try {
      const { data, error } = await supabase
        .from('agent_conversations')
        .update({
          status: 'escalated',
          metadata: supabase.raw(`metadata || '{"escalation_reason": "${reason}"}'::jsonb`)
        })
        .eq('conversation_id', conversationId)
        .select()
        .single();
      
      if (error) throw error;
      
      console.log('[MasterAgentOrchestrator] Conversation escalated:', {
        conversationId,
        reason
      });
      
      return data;
      
    } catch (error) {
      console.error('[MasterAgentOrchestrator] escalateConversation failed:', error);
      throw error;
    }
  }
  
  /**
   * Get orchestration statistics for a master agent
   */
  static async getOrchestrationStats(masterAgentId) {
    try {
      const { data: conversations, error } = await supabase
        .from('agent_conversations')
        .select('status, channel, duration_seconds')
        .eq('master_agent_id', masterAgentId);
      
      if (error) throw error;
      
      const stats = {
        total: conversations?.length || 0,
        active: 0,
        completed: 0,
        escalated: 0,
        byChannel: {
          voice: 0,
          sms: 0,
          email: 0
        },
        avgDuration: 0
      };
      
      let totalDuration = 0;
      let completedCount = 0;
      
      conversations?.forEach(conv => {
        stats[conv.status] = (stats[conv.status] || 0) + 1;
        stats.byChannel[conv.channel] = (stats.byChannel[conv.channel] || 0) + 1;
        
        if (conv.duration_seconds) {
          totalDuration += conv.duration_seconds;
          completedCount++;
        }
      });
      
      if (completedCount > 0) {
        stats.avgDuration = Math.round(totalDuration / completedCount);
      }
      
      return stats;
      
    } catch (error) {
      console.error('[MasterAgentOrchestrator] getOrchestrationStats failed:', error);
      return null;
    }
  }
}
