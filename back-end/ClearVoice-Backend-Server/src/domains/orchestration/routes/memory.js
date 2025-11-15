/**
 * Memory Streaming API Routes
 * Real-time conversation context retrieval and memory management
 */

import express from 'express';
import ConversationSummaryService from '../services/ConversationSummaryService.js';
import ContextIsolationEngine from '../services/ContextIsolationEngine.js';
import { createClient } from '@supabase/supabase-js';

const router = express.Router();

const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
);

/**
 * GET /api/v1/orchestration/memory/conversation/:conversationId
 * Get full memory context for a specific conversation
 */
router.get('/conversation/:conversationId', async (req, res) => {
  try {
    const { conversationId } = req.params;
    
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
          stage
        ),
        ai_agents!master_agent_id(
          id,
          name,
          personality
        )
      `)
      .eq('conversation_id', conversationId)
      .single();
    
    if (error) throw error;
    if (!conversation) {
      return res.status(404).json({
        success: false,
        error: 'Conversation not found'
      });
    }
    
    const summary = await ConversationSummaryService.getSummaryForContext(conversationId);
    
    res.json({
      success: true,
      data: {
        conversation: {
          id: conversation.conversation_id,
          channel: conversation.channel,
          status: conversation.status,
          startedAt: conversation.started_at,
          endedAt: conversation.ended_at,
          durationSeconds: conversation.duration_seconds
        },
        lead: conversation.portal_leads,
        agent: conversation.ai_agents,
        memory: {
          summary: summary?.summary,
          criticalInfo: summary?.criticalInfo || {},
          metadata: conversation.metadata
        }
      }
    });
    
  } catch (error) {
    console.error('[MemoryAPI] Get conversation context failed:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to retrieve conversation context'
    });
  }
});

/**
 * GET /api/v1/orchestration/memory/lead/:leadId/history
 * Get conversation history for a lead across all channels
 */
router.get('/lead/:leadId/history', async (req, res) => {
  try {
    const { leadId } = req.params;
    const { masterAgentId, limit = 10 } = req.query;
    
    if (!masterAgentId) {
      return res.status(400).json({
        success: false,
        error: 'masterAgentId query parameter required'
      });
    }
    
    const history = await ConversationSummaryService.getLeadConversationHistory(
      leadId,
      masterAgentId
    );
    
    res.json({
      success: true,
      data: {
        leadId,
        masterAgentId,
        conversationCount: history.length,
        conversations: history.slice(0, parseInt(limit))
      }
    });
    
  } catch (error) {
    console.error('[MemoryAPI] Get lead history failed:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to retrieve lead conversation history'
    });
  }
});

/**
 * POST /api/v1/orchestration/memory/conversation/:conversationId/summary
 * Manually trigger summary generation for a conversation
 */
router.post('/conversation/:conversationId/summary', async (req, res) => {
  try {
    const { conversationId } = req.params;
    const { channel } = req.body;
    
    if (!channel) {
      return res.status(400).json({
        success: false,
        error: 'channel field required in request body'
      });
    }
    
    const summary = await ConversationSummaryService.generateSummary(
      conversationId,
      channel,
      { trigger: 'manual' }
    );
    
    res.json({
      success: true,
      data: {
        conversationId,
        summary: summary?.narrative,
        criticalInfo: summary?.criticalInfo || {}
      }
    });
    
  } catch (error) {
    console.error('[MemoryAPI] Generate summary failed:', error);
    res.status(500).json({
      success: false,
      error: error.message || 'Failed to generate summary'
    });
  }
});

/**
 * GET /api/v1/orchestration/memory/lead/:leadId/context
 * Get full isolated context for a lead (for building sub-agent prompts)
 */
router.get('/lead/:leadId/context', async (req, res) => {
  try {
    const { leadId } = req.params;
    const { masterAgentId, channel } = req.query;
    
    if (!masterAgentId) {
      return res.status(400).json({
        success: false,
        error: 'masterAgentId query parameter required'
      });
    }
    
    const context = await ContextIsolationEngine.buildContextForSubAgent({
      masterAgentId,
      leadId,
      channel: channel || 'sms',
      includeActiveConversations: true
    });
    
    res.json({
      success: true,
      data: context
    });
    
  } catch (error) {
    console.error('[MemoryAPI] Get lead context failed:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to retrieve lead context'
    });
  }
});

/**
 * GET /api/v1/orchestration/memory/agent/:masterAgentId/active
 * Get all active conversations for an agent with memory summaries
 */
router.get('/agent/:masterAgentId/active', async (req, res) => {
  try {
    const { masterAgentId } = req.params;
    const { channel } = req.query;
    
    let query = supabase
      .from('agent_conversations')
      .select(`
        *,
        portal_leads(
          id,
          organization_name,
          contact_name,
          phone,
          email
        )
      `)
      .eq('master_agent_id', masterAgentId)
      .eq('status', 'active')
      .order('started_at', { ascending: false });
    
    if (channel) {
      query = query.eq('channel', channel);
    }
    
    const { data: conversations, error } = await query;
    
    if (error) throw error;
    
    const enrichedConversations = conversations.map(conv => ({
      conversationId: conv.conversation_id,
      channel: conv.channel,
      lead: conv.portal_leads,
      startedAt: conv.started_at,
      durationSeconds: conv.duration_seconds,
      summary: conv.summary,
      criticalInfo: conv.metadata?.critical_info || {},
      lastActivity: conv.metadata?.last_message_at,
      messageCount: conv.metadata?.message_count || 0
    }));
    
    res.json({
      success: true,
      data: {
        masterAgentId,
        activeConversationCount: enrichedConversations.length,
        conversations: enrichedConversations
      }
    });
    
  } catch (error) {
    console.error('[MemoryAPI] Get active conversations failed:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to retrieve active conversations'
    });
  }
});

export default router;
