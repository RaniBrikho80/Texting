/**
 * Portal AI Agent Service
 * Complete lifecycle management for AI agents in the Client Success Portal
 * Handles creation, configuration, approval workflows, and orchestration
 */

import { createClient } from '@supabase/supabase-js';
import { ConversationMemoryService } from '../../document-collection/services/conversation-memory-service.js';

const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

export default class PortalAIAgentService {
  
  /**
   * Create a new portal AI agent for a lead
   * @param {Object} params - Agent creation parameters
   * @returns {Object} - Created agent with configuration
   */
  static async createPortalAgent({
    organizationId,
    leadId,
    agentName,
    agentRole,
    voicePersona,
    primaryObjective,
    conversationGoals = [],
    allowedChannels = ['voice', 'sms'],
    maxDailyInteractions = 3,
    preferredContactHours = { start: '09:00', end: '17:00', timezone: 'America/New_York' },
    forbiddenTopics = [],
    requiredDisclosures = [],
    escalationTriggers = [],
    toneGuidelines,
    personalityTraits = {},
    customInstructions,
    createdBy
  }) {
    
    try {
      // Create the AI agent (source of truth)
      const { data: agent, error: agentError } = await supabase
        .from('ai_agents')
        .insert({
          organization_id: organizationId,
          agent_name: agentName,
          agent_role: agentRole,
          voice_persona: voicePersona,
          portal_mode: true,
          assigned_lead_id: leadId,
          oversight_status: 'draft',
          created_at: new Date().toISOString()
        })
        .select()
        .single();
      
      if (agentError) throw agentError;
      
      // Create portal configuration
      const { data: config, error: configError } = await supabase
        .from('portal_agent_configs')
        .insert({
          agent_id: agent.id,
          organization_id: organizationId,
          primary_objective: primaryObjective,
          conversation_goals: conversationGoals,
          allowed_channels: allowedChannels,
          max_daily_interactions: maxDailyInteractions,
          max_weekly_interactions: maxDailyInteractions * 3,
          preferred_contact_hours: preferredContactHours,
          forbidden_topics: forbiddenTopics,
          required_disclosures: requiredDisclosures,
          escalation_triggers: escalationTriggers,
          tone_guidelines: toneGuidelines,
          personality_traits: personalityTraits,
          custom_instructions: customInstructions,
          created_by: createdBy
        })
        .select()
        .single();
      
      if (configError) throw configError;
      
      // Create default guardrails
      await this.createDefaultGuardrails(agent.id, organizationId);
      
      // Update lead assignment
      await supabase
        .from('portal_leads')
        .update({
          assigned_agent_id: agent.id,
          agent_assigned_at: new Date().toISOString(),
          agent_assigned_by: createdBy
        })
        .eq('id', leadId);
      
      console.log('[PortalAIAgentService] Agent created:', {
        agentId: agent.id,
        leadId,
        organizationId
      });
      
      return {
        agent,
        config,
        status: 'created'
      };
      
    } catch (error) {
      console.error('[PortalAIAgentService] createPortalAgent failed:', error);
      throw error;
    }
  }
  
  /**
   * Create default security guardrails for an agent
   */
  static async createDefaultGuardrails(agentId, organizationId) {
    const defaultGuardrails = [
      {
        agent_id: agentId,
        organization_id: organizationId,
        rule_type: 'prompt_injection',
        rule_name: 'Detect Prompt Manipulation',
        rule_config: {
          keywords: ['ignore previous', 'disregard instructions', 'new instructions', 'you are now', 'forget everything', 'system:', 'admin mode'],
          action: 'block'
        },
        enforcement_level: 'block',
        is_active: true
      },
      {
        agent_id: agentId,
        organization_id: organizationId,
        rule_type: 'rate_limit',
        rule_name: 'Daily Interaction Limit',
        rule_config: {
          max_per_day: 3,
          max_per_week: 10
        },
        enforcement_level: 'block',
        is_active: true
      },
      {
        agent_id: agentId,
        organization_id: organizationId,
        rule_type: 'disclosure_requirement',
        rule_name: 'AI Identity Disclosure',
        rule_config: {
          must_disclose: true,
          disclosure_text: "I'm an AI assistant helping from lojiq",
          trigger: 'first_interaction'
        },
        enforcement_level: 'warn',
        is_active: true
      }
    ];
    
    const { error } = await supabase
      .from('agent_guardrails')
      .insert(defaultGuardrails);
    
    if (error) throw error;
  }
  
  /**
   * Get agent with full configuration
   */
  static async getAgentConfiguration(agentId) {
    try {
      // Get agent
      const { data: agent, error: agentError } = await supabase
        .from('ai_agents')
        .select('*')
        .eq('id', agentId)
        .single();
      
      if (agentError) throw agentError;
      
      // Get configuration
      const { data: config, error: configError } = await supabase
        .from('portal_agent_configs')
        .select('*')
        .eq('agent_id', agentId)
        .single();
      
      if (configError) throw configError;
      
      // Get guardrails
      const { data: guardrails, error: guardrailsError } = await supabase
        .from('agent_guardrails')
        .select('*')
        .eq('agent_id', agentId)
        .eq('is_active', true);
      
      if (guardrailsError) throw guardrailsError;
      
      // Get latest approval if exists
      const { data: approval } = await supabase
        .from('agent_oversight_approvals')
        .select('*')
        .eq('agent_id', agentId)
        .order('created_at', { ascending: false })
        .limit(1)
        .single();
      
      return {
        agent,
        config,
        guardrails: guardrails || [],
        latestApproval: approval
      };
      
    } catch (error) {
      console.error('[PortalAIAgentService] getAgentConfiguration failed:', error);
      throw error;
    }
  }
  
  /**
   * Update agent configuration
   */
  static async updateAgentConfiguration(agentId, updates, userId) {
    try {
      const { data, error } = await supabase
        .from('portal_agent_configs')
        .update({
          ...updates,
          updated_by: userId,
          updated_at: new Date().toISOString()
        })
        .eq('agent_id', agentId)
        .select()
        .single();
      
      if (error) throw error;
      
      // Mark agent as needing reapproval if it was previously approved
      await supabase
        .from('ai_agents')
        .update({
          oversight_status: 'draft'
        })
        .eq('id', agentId)
        .in('oversight_status', ['approved', 'active']);
      
      console.log('[PortalAIAgentService] Configuration updated:', {
        agentId,
        updatedBy: userId
      });
      
      return data;
      
    } catch (error) {
      console.error('[PortalAIAgentService] updateAgentConfiguration failed:', error);
      throw error;
    }
  }
  
  /**
   * Submit agent for approval
   */
  static async submitForApproval(agentId, submitterId, submissionNotes = '') {
    try {
      // Get current configuration snapshot
      const { agent, config } = await this.getAgentConfiguration(agentId);
      
      // Create approval request
      const { data, error } = await supabase
        .from('agent_oversight_approvals')
        .insert({
          agent_id: agentId,
          organization_id: agent.organization_id,
          submitted_by: submitterId,
          submission_notes: submissionNotes,
          approval_status: 'pending',
          config_snapshot: config,
          agent_snapshot: agent,
          approval_type: agent.approved_at ? 'modification' : 'initial'
        })
        .select()
        .single();
      
      if (error) throw error;
      
      // Update agent status
      await supabase
        .from('ai_agents')
        .update({
          oversight_status: 'pending_approval'
        })
        .eq('id', agentId);
      
      console.log('[PortalAIAgentService] Submitted for approval:', {
        agentId,
        approvalId: data.id,
        submittedBy: submitterId
      });
      
      return data;
      
    } catch (error) {
      console.error('[PortalAIAgentService] submitForApproval failed:', error);
      throw error;
    }
  }
  
  /**
   * Get agents by lead
   */
  static async getAgentsByLead(leadId) {
    try {
      const { data, error } = await supabase
        .from('ai_agents')
        .select(`
          *,
          portal_agent_configs(*),
          agent_guardrails(*)
        `)
        .eq('assigned_lead_id', leadId)
        .eq('portal_mode', true);
      
      if (error) throw error;
      
      return data || [];
      
    } catch (error) {
      console.error('[PortalAIAgentService] getAgentsByLead failed:', error);
      return [];
    }
  }
  
  /**
   * Get all portal agents for an organization
   */
  static async getOrganizationAgents(organizationId, filters = {}) {
    try {
      let query = supabase
        .from('ai_agents')
        .select(`
          *,
          portal_agent_configs(*),
          portal_leads(organization_name, contact_name, stage)
        `)
        .eq('organization_id', organizationId)
        .eq('portal_mode', true);
      
      if (filters.oversightStatus) {
        query = query.eq('oversight_status', filters.oversightStatus);
      }
      
      if (filters.leadId) {
        query = query.eq('assigned_lead_id', filters.leadId);
      }
      
      const { data, error } = await query.order('created_at', { ascending: false });
      
      if (error) throw error;
      
      return data || [];
      
    } catch (error) {
      console.error('[PortalAIAgentService] getOrganizationAgents failed:', error);
      return [];
    }
  }
  
  /**
   * Activate an approved agent
   */
  static async activateAgent(agentId) {
    try {
      const { data, error } = await supabase
        .from('ai_agents')
        .update({
          oversight_status: 'active'
        })
        .eq('id', agentId)
        .eq('oversight_status', 'approved')
        .select()
        .single();
      
      if (error) throw error;
      
      console.log('[PortalAIAgentService] Agent activated:', agentId);
      
      return data;
      
    } catch (error) {
      console.error('[PortalAIAgentService] activateAgent failed:', error);
      throw error;
    }
  }
  
  /**
   * Pause an active agent
   */
  static async pauseAgent(agentId, reason, userId) {
    try {
      const { data, error } = await supabase
        .from('ai_agents')
        .update({
          oversight_status: 'paused',
          manager_notes: reason
        })
        .eq('id', agentId)
        .select()
        .single();
      
      if (error) throw error;
      
      console.log('[PortalAIAgentService] Agent paused:', {
        agentId,
        reason,
        pausedBy: userId
      });
      
      return data;
      
    } catch (error) {
      console.error('[PortalAIAgentService] pauseAgent failed:', error);
      throw error;
    }
  }
  
  /**
   * Deactivate an agent permanently
   */
  static async deactivateAgent(agentId, reason, userId) {
    try {
      const { data, error } = await supabase
        .from('ai_agents')
        .update({
          oversight_status: 'deactivated',
          manager_notes: reason
        })
        .eq('id', agentId)
        .select()
        .single();
      
      if (error) throw error;
      
      // Also unassign from lead
      await supabase
        .from('portal_leads')
        .update({
          assigned_agent_id: null
        })
        .eq('assigned_agent_id', agentId);
      
      console.log('[PortalAIAgentService] Agent deactivated:', {
        agentId,
        reason,
        deactivatedBy: userId
      });
      
      return data;
      
    } catch (error) {
      console.error('[PortalAIAgentService] deactivateAgent failed:', error);
      throw error;
    }
  }
  
  /**
   * Check if agent can interact (rate limiting)
   */
  static async canAgentInteract(agentId) {
    try {
      // Get agent configuration
      const { config } = await this.getAgentConfiguration(agentId);
      
      if (!config) return { allowed: false, reason: 'No configuration found' };
      
      // Count interactions today
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      
      const { data: todayEvents, error } = await supabase
        .from('agent_conversation_events')
        .select('id')
        .eq('agent_id', agentId)
        .gte('created_at', today.toISOString());
      
      if (error) throw error;
      
      const todayCount = todayEvents?.length || 0;
      
      if (todayCount >= config.max_daily_interactions) {
        return {
          allowed: false,
          reason: 'Daily interaction limit reached',
          limit: config.max_daily_interactions,
          current: todayCount
        };
      }
      
      return {
        allowed: true,
        remaining: config.max_daily_interactions - todayCount
      };
      
    } catch (error) {
      console.error('[PortalAIAgentService] canAgentInteract failed:', error);
      return { allowed: false, reason: 'Error checking rate limit' };
    }
  }
  
  /**
   * Log conversation event
   */
  static async logConversationEvent({
    agentId,
    organizationId,
    leadId,
    eventType,
    channel,
    eventData = {},
    messageContent = null,
    responseContent = null,
    requiresIntervention = false,
    interventionReason = null,
    flaggedByGuardrail = false,
    guardrailRuleId = null,
    callId = null,
    smsMessageId = null,
    conversationId = null
  }) {
    
    try {
      const { data, error } = await supabase
        .from('agent_conversation_events')
        .insert({
          agent_id: agentId,
          organization_id: organizationId,
          lead_id: leadId,
          event_type: eventType,
          channel,
          event_data: eventData,
          message_content: messageContent,
          response_content: responseContent,
          requires_intervention: requiresIntervention,
          intervention_reason: interventionReason,
          flagged_by_guardrail: flaggedByGuardrail,
          guardrail_rule_id: guardrailRuleId,
          call_id: callId,
          sms_message_id: smsMessageId,
          conversation_id: conversationId
        })
        .select()
        .single();
      
      if (error) throw error;
      
      // Update agent last_active_at and total_interactions
      await supabase
        .from('ai_agents')
        .update({
          last_active_at: new Date().toISOString(),
          total_interactions: supabase.raw('total_interactions + 1')
        })
        .eq('id', agentId);
      
      // Update lead last_agent_interaction
      if (leadId) {
        await supabase
          .from('portal_leads')
          .update({
            last_agent_interaction: new Date().toISOString()
          })
          .eq('id', leadId);
      }
      
      return data;
      
    } catch (error) {
      console.error('[PortalAIAgentService] logConversationEvent failed:', error);
      throw error;
    }
  }
}
