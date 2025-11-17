/**
 * Agent Management API Routes
 * CRUD operations for orchestrated AI agents
 */

import express from 'express';
import { createClient } from '@supabase/supabase-js';

const router = express.Router();

const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
);

/**
 * GET /api/v1/orchestration/agents
 * List all orchestrated agents for an organization
 */
router.get('/', async (req, res) => {
  try {
    const { organizationId, orchestrationEnabled } = req.query;
    
    if (!organizationId) {
      return res.status(400).json({
        success: false,
        error: 'organizationId query parameter required'
      });
    }
    
    let query = supabase
      .from('ai_agents')
      .select('*')
      .eq('organization_id', organizationId)
      .order('created_at', { ascending: false });
    
    if (orchestrationEnabled !== undefined) {
      query = query.eq('orchestration_enabled', orchestrationEnabled === 'true');
    }
    
    const { data: agents, error } = await query;
    
    if (error) throw error;
    
    res.json({
      success: true,
      data: {
        organizationId,
        agentCount: agents.length,
        agents: agents.map(agent => ({
          id: agent.id,
          name: agent.name,
          personality: agent.personality,
          objectives: agent.objectives,
          orchestrationEnabled: agent.orchestration_enabled,
          enabledChannels: agent.enabled_channels || [],
          maxConcurrentConversations: agent.max_concurrent_conversations,
          activeConversationCount: agent.active_conversation_count || 0,
          createdAt: agent.created_at
        }))
      }
    });
    
  } catch (error) {
    console.error('[AgentManagementAPI] List agents failed:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to retrieve agents'
    });
  }
});

/**
 * GET /api/v1/orchestration/agents/:agentId
 * Get details for a specific agent
 */
router.get('/:agentId', async (req, res) => {
  try {
    const { agentId } = req.params;
    
    const { data: agent, error } = await supabase
      .from('ai_agents')
      .select('*')
      .eq('id', agentId)
      .single();
    
    if (error) throw error;
    if (!agent) {
      return res.status(404).json({
        success: false,
        error: 'Agent not found'
      });
    }
    
    res.json({
      success: true,
      data: agent
    });
    
  } catch (error) {
    console.error('[AgentManagementAPI] Get agent failed:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to retrieve agent'
    });
  }
});

/**
 * POST /api/v1/orchestration/agents
 * Create a new orchestrated agent
 */
router.post('/', async (req, res) => {
  try {
    const {
      organizationId,
      name,
      personality,
      objectives,
      enabledChannels = ['sms'],
      maxConcurrentConversations = 10
    } = req.body;
    
    if (!organizationId || !name) {
      return res.status(400).json({
        success: false,
        error: 'organizationId and name are required'
      });
    }
    
    const { data: agent, error } = await supabase
      .from('ai_agents')
      .insert({
        organization_id: organizationId,
        name,
        personality,
        objectives,
        orchestration_enabled: true,
        enabled_channels: enabledChannels,
        max_concurrent_conversations: maxConcurrentConversations,
        active_conversation_count: 0
      })
      .select()
      .single();
    
    if (error) throw error;
    
    res.status(201).json({
      success: true,
      data: agent
    });
    
  } catch (error) {
    console.error('[AgentManagementAPI] Create agent failed:', error);
    res.status(500).json({
      success: false,
      error: error.message || 'Failed to create agent'
    });
  }
});

/**
 * PATCH /api/v1/orchestration/agents/:agentId
 * Update an existing agent
 */
router.patch('/:agentId', async (req, res) => {
  try {
    const { agentId } = req.params;
    const {
      name,
      personality,
      objectives,
      orchestrationEnabled,
      enabledChannels,
      maxConcurrentConversations
    } = req.body;
    
    const updates = {};
    if (name !== undefined) updates.name = name;
    if (personality !== undefined) updates.personality = personality;
    if (objectives !== undefined) updates.objectives = objectives;
    if (orchestrationEnabled !== undefined) updates.orchestration_enabled = orchestrationEnabled;
    if (enabledChannels !== undefined) updates.enabled_channels = enabledChannels;
    if (maxConcurrentConversations !== undefined) updates.max_concurrent_conversations = maxConcurrentConversations;
    
    const { data: agent, error } = await supabase
      .from('ai_agents')
      .update(updates)
      .eq('id', agentId)
      .select()
      .single();
    
    if (error) throw error;
    
    res.json({
      success: true,
      data: agent
    });
    
  } catch (error) {
    console.error('[AgentManagementAPI] Update agent failed:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to update agent'
    });
  }
});

/**
 * DELETE /api/v1/orchestration/agents/:agentId
 * Delete an agent (soft delete - set orchestration_enabled to false)
 */
router.delete('/:agentId', async (req, res) => {
  try {
    const { agentId } = req.params;
    
    // Soft delete - disable orchestration instead of deleting the record
    const { data: agent, error } = await supabase
      .from('ai_agents')
      .update({ orchestration_enabled: false })
      .eq('id', agentId)
      .select()
      .single();
    
    if (error) throw error;
    
    res.json({
      success: true,
      message: 'Agent orchestration disabled',
      data: agent
    });
    
  } catch (error) {
    console.error('[AgentManagementAPI] Delete agent failed:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to delete agent'
    });
  }
});

/**
 * GET /api/v1/orchestration/agents/:agentId/conversations
 * Get all conversations for a specific agent
 */
router.get('/:agentId/conversations', async (req, res) => {
  try {
    const { agentId } = req.params;
    const { status, channel, limit = 50 } = req.query;
    
    let query = supabase
      .from('agent_conversations')
      .select(`
        *,
        portal_leads(id, contact_name, phone, email, organization_name)
      `)
      .eq('master_agent_id', agentId)
      .order('started_at', { ascending: false })
      .limit(parseInt(limit));
    
    if (status) {
      query = query.eq('status', status);
    }
    
    if (channel) {
      query = query.eq('channel', channel);
    }
    
    const { data: conversations, error } = await query;
    
    if (error) throw error;
    
    res.json({
      success: true,
      data: {
        agentId,
        conversationCount: conversations.length,
        conversations: conversations.map(conv => ({
          conversationId: conv.conversation_id,
          channel: conv.channel,
          status: conv.status,
          lead: conv.portal_leads,
          startedAt: conv.started_at,
          endedAt: conv.ended_at,
          durationSeconds: conv.duration_seconds,
          summary: conv.summary,
          messageCount: conv.metadata?.message_count || 0
        }))
      }
    });
    
  } catch (error) {
    console.error('[AgentManagementAPI] Get agent conversations failed:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to retrieve conversations'
    });
  }
});

/**
 * GET /api/v1/orchestration/agents/:agentId/analytics
 * Get analytics for a specific agent
 */
router.get('/:agentId/analytics', async (req, res) => {
  try {
    const { agentId } = req.params;
    const { timeRange = '7d' } = req.query;
    
    // Calculate date range
    const now = new Date();
    const startDate = new Date();
    switch (timeRange) {
      case '24h':
        startDate.setHours(now.getHours() - 24);
        break;
      case '7d':
        startDate.setDate(now.getDate() - 7);
        break;
      case '30d':
        startDate.setDate(now.getDate() - 30);
        break;
      default:
        startDate.setDate(now.getDate() - 7);
    }
    
    // Get conversation stats
    const { data: conversations, error } = await supabase
      .from('agent_conversations')
      .select('*')
      .eq('master_agent_id', agentId)
      .gte('started_at', startDate.toISOString());
    
    if (error) throw error;
    
    const analytics = {
      totalConversations: conversations.length,
      activeConversations: conversations.filter(c => c.status === 'active').length,
      completedConversations: conversations.filter(c => c.status === 'completed').length,
      escalatedConversations: conversations.filter(c => c.status === 'escalated').length,
      byChannel: {
        voice: conversations.filter(c => c.channel === 'voice').length,
        sms: conversations.filter(c => c.channel === 'sms').length,
        email: conversations.filter(c => c.channel === 'email').length
      },
      averageDurationSeconds: conversations.filter(c => c.duration_seconds).reduce((sum, c) => sum + c.duration_seconds, 0) / conversations.filter(c => c.duration_seconds).length || 0,
      timeRange
    };
    
    res.json({
      success: true,
      data: {
        agentId,
        analytics,
        timeRange
      }
    });
    
  } catch (error) {
    console.error('[AgentManagementAPI] Get agent analytics failed:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to retrieve analytics'
    });
  }
});

export default router;
