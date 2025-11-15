/**
 * Conversation Escalation API Routes
 * Handle human handoff and escalation workflows
 */

import express from 'express';
import { createClient } from '@supabase/supabase-js';
import MasterAgentOrchestrator from '../services/MasterAgentOrchestrator.js';
import ConversationSummaryService from '../services/ConversationSummaryService.js';

const router = express.Router();

const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
);

/**
 * POST /api/v1/orchestration/escalation/conversation/:conversationId/escalate
 * Escalate a conversation to human handoff
 */
router.post('/conversation/:conversationId/escalate', async (req, res) => {
  try {
    const { conversationId } = req.params;
    const { reason, urgency = 'normal', notes } = req.body;
    
    // Get conversation details
    const { data: conversation, error: fetchError } = await supabase
      .from('agent_conversations')
      .select(`
        *,
        portal_leads(id, contact_name, phone, email, organization_name),
        ai_agents!master_agent_id(id, name)
      `)
      .eq('conversation_id', conversationId)
      .single();
    
    if (fetchError) throw fetchError;
    if (!conversation) {
      return res.status(404).json({
        success: false,
        error: 'Conversation not found'
      });
    }
    
    // Generate conversation summary before escalation
    const summary = await ConversationSummaryService.generateSummary(
      conversationId,
      conversation.channel,
      { trigger: 'escalation' }
    );
    
    // End the AI conversation
    await MasterAgentOrchestrator.endConversation(conversationId, 'escalated');
    
    // Create escalation record
    const { data: escalation, error: escalationError } = await supabase
      .from('conversation_escalations')
      .insert({
        conversation_id: conversationId,
        master_agent_id: conversation.master_agent_id,
        organization_id: conversation.organization_id,
        lead_id: conversation.lead_id,
        channel: conversation.channel,
        reason,
        urgency,
        notes,
        status: 'pending',
        conversation_summary: summary?.narrative,
        critical_info: summary?.criticalInfo,
        metadata: {
          escalated_at: new Date().toISOString(),
          conversation_duration: conversation.duration_seconds,
          message_count: conversation.metadata?.message_count
        }
      })
      .select()
      .single();
    
    if (escalationError) throw escalationError;
    
    // TODO: Trigger notifications to human agents (Slack, email, etc.)
    
    res.json({
      success: true,
      data: {
        escalationId: escalation.id,
        conversationId,
        status: 'escalated',
        summary: summary?.narrative,
        assignedTo: null,
        urgency
      }
    });
    
  } catch (error) {
    console.error('[EscalationAPI] Escalate conversation failed:', error);
    res.status(500).json({
      success: false,
      error: error.message || 'Failed to escalate conversation'
    });
  }
});

/**
 * GET /api/v1/orchestration/escalation/pending
 * Get all pending escalations for an organization
 */
router.get('/pending', async (req, res) => {
  try {
    const { organizationId, channel, urgency } = req.query;
    
    if (!organizationId) {
      return res.status(400).json({
        success: false,
        error: 'organizationId query parameter required'
      });
    }
    
    let query = supabase
      .from('conversation_escalations')
      .select(`
        *,
        portal_leads(id, contact_name, phone, email, organization_name),
        ai_agents!master_agent_id(id, name)
      `)
      .eq('organization_id', organizationId)
      .eq('status', 'pending')
      .order('created_at', { ascending: true });
    
    if (channel) {
      query = query.eq('channel', channel);
    }
    
    if (urgency) {
      query = query.eq('urgency', urgency);
    }
    
    const { data: escalations, error } = await query;
    
    if (error) throw error;
    
    res.json({
      success: true,
      data: {
        organizationId,
        pendingCount: escalations.length,
        escalations: escalations.map(esc => ({
          escalationId: esc.id,
          conversationId: esc.conversation_id,
          channel: esc.channel,
          lead: esc.portal_leads,
          agent: esc.ai_agents,
          reason: esc.reason,
          urgency: esc.urgency,
          notes: esc.notes,
          summary: esc.conversation_summary,
          criticalInfo: esc.critical_info,
          escalatedAt: esc.created_at
        }))
      }
    });
    
  } catch (error) {
    console.error('[EscalationAPI] Get pending escalations failed:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to retrieve pending escalations'
    });
  }
});

/**
 * POST /api/v1/orchestration/escalation/:escalationId/assign
 * Assign an escalation to a human agent
 */
router.post('/:escalationId/assign', async (req, res) => {
  try {
    const { escalationId } = req.params;
    const { assignedTo, assignedToEmail } = req.body;
    
    const { data: escalation, error } = await supabase
      .from('conversation_escalations')
      .update({
        status: 'assigned',
        assigned_to: assignedTo,
        assigned_to_email: assignedToEmail,
        assigned_at: new Date().toISOString()
      })
      .eq('id', escalationId)
      .select()
      .single();
    
    if (error) throw error;
    
    res.json({
      success: true,
      data: {
        escalationId: escalation.id,
        status: escalation.status,
        assignedTo: escalation.assigned_to,
        assignedAt: escalation.assigned_at
      }
    });
    
  } catch (error) {
    console.error('[EscalationAPI] Assign escalation failed:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to assign escalation'
    });
  }
});

/**
 * POST /api/v1/orchestration/escalation/:escalationId/resolve
 * Mark an escalation as resolved
 */
router.post('/:escalationId/resolve', async (req, res) => {
  try {
    const { escalationId } = req.params;
    const { resolution, resolutionNotes } = req.body;
    
    const { data: escalation, error } = await supabase
      .from('conversation_escalations')
      .update({
        status: 'resolved',
        resolution,
        resolution_notes: resolutionNotes,
        resolved_at: new Date().toISOString()
      })
      .eq('id', escalationId)
      .select()
      .single();
    
    if (error) throw error;
    
    res.json({
      success: true,
      data: {
        escalationId: escalation.id,
        status: escalation.status,
        resolution: escalation.resolution,
        resolvedAt: escalation.resolved_at
      }
    });
    
  } catch (error) {
    console.error('[EscalationAPI] Resolve escalation failed:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to resolve escalation'
    });
  }
});

export default router;
