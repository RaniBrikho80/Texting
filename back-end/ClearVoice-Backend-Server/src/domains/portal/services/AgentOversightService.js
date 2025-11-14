/**
 * Agent Oversight Service
 * Human approval workflows for AI agents with role-based access control
 * Ensures agents cannot activate without manager review
 */

import { createClient } from '@supabase/supabase-js';

const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

export default class AgentOversightService {
  
  /**
   * Get pending approvals for an organization
   */
  static async getPendingApprovals(organizationId, filters = {}) {
    try {
      let query = supabase
        .from('agent_oversight_approvals')
        .select(`
          *,
          ai_agents!agent_oversight_approvals_agent_id_fkey(
            id,
            agent_name,
            agent_role,
            voice_persona
          ),
          submitted_by_user:users!agent_oversight_approvals_submitted_by_fkey(
            id,
            email,
            name
          )
        `)
        .eq('organization_id', organizationId)
        .eq('approval_status', 'pending')
        .order('submitted_at', { ascending: true });
      
      const { data, error } = await query;
      
      if (error) throw error;
      
      return data || [];
      
    } catch (error) {
      console.error('[AgentOversightService] getPendingApprovals failed:', error);
      return [];
    }
  }
  
  /**
   * Approve an agent configuration
   */
  static async approveAgent(approvalId, reviewerId, reviewNotes = '') {
    try {
      // Get the approval record
      const { data: approval, error: fetchError } = await supabase
        .from('agent_oversight_approvals')
        .select('*, ai_agents(*)')
        .eq('id', approvalId)
        .single();
      
      if (fetchError) throw fetchError;
      
      if (approval.approval_status !== 'pending') {
        throw new Error(`Approval is not pending - current status: ${approval.approval_status}`);
      }
      
      // Update approval record
      const { data: updatedApproval, error: approvalError } = await supabase
        .from('agent_oversight_approvals')
        .update({
          approval_status: 'approved',
          reviewed_by: reviewerId,
          reviewed_at: new Date().toISOString(),
          review_notes: reviewNotes,
          workflow_step: 'approved',
          can_activate: true
        })
        .eq('id', approvalId)
        .select()
        .single();
      
      if (approvalError) throw approvalError;
      
      // Update agent status to approved
      const { data: agent, error: agentError } = await supabase
        .from('ai_agents')
        .update({
          oversight_status: 'approved',
          approved_by: reviewerId,
          approved_at: new Date().toISOString(),
          manager_notes: reviewNotes
        })
        .eq('id', approval.agent_id)
        .select()
        .single();
      
      if (agentError) throw agentError;
      
      console.log('[AgentOversightService] Agent approved:', {
        approvalId,
        agentId: approval.agent_id,
        reviewedBy: reviewerId
      });
      
      return {
        approval: updatedApproval,
        agent,
        status: 'approved',
        canActivate: true
      };
      
    } catch (error) {
      console.error('[AgentOversightService] approveAgent failed:', error);
      throw error;
    }
  }
  
  /**
   * Reject an agent configuration
   */
  static async rejectAgent(approvalId, reviewerId, rejectionReason) {
    try {
      // Get the approval record
      const { data: approval, error: fetchError } = await supabase
        .from('agent_oversight_approvals')
        .select('*')
        .eq('id', approvalId)
        .single();
      
      if (fetchError) throw fetchError;
      
      if (approval.approval_status !== 'pending') {
        throw new Error(`Approval is not pending - current status: ${approval.approval_status}`);
      }
      
      if (!rejectionReason || rejectionReason.trim().length === 0) {
        throw new Error('Rejection reason is required');
      }
      
      // Update approval record
      const { data: updatedApproval, error: approvalError } = await supabase
        .from('agent_oversight_approvals')
        .update({
          approval_status: 'rejected',
          reviewed_by: reviewerId,
          reviewed_at: new Date().toISOString(),
          review_notes: rejectionReason,
          workflow_step: 'rejected',
          can_activate: false
        })
        .eq('id', approvalId)
        .select()
        .single();
      
      if (approvalError) throw approvalError;
      
      // Update agent status back to draft
      const { data: agent, error: agentError } = await supabase
        .from('ai_agents')
        .update({
          oversight_status: 'draft',
          manager_notes: `Rejected: ${rejectionReason}`
        })
        .eq('id', approval.agent_id)
        .select()
        .single();
      
      if (agentError) throw agentError;
      
      console.log('[AgentOversightService] Agent rejected:', {
        approvalId,
        agentId: approval.agent_id,
        reviewedBy: reviewerId,
        reason: rejectionReason
      });
      
      return {
        approval: updatedApproval,
        agent,
        status: 'rejected'
      };
      
    } catch (error) {
      console.error('[AgentOversightService] rejectAgent failed:', error);
      throw error;
    }
  }
  
  /**
   * Request revision to an agent (feedback without full rejection)
   */
  static async requestRevision(approvalId, reviewerId, revisionNotes) {
    try {
      // Similar to reject but less severe
      const { data: approval, error: fetchError } = await supabase
        .from('agent_oversight_approvals')
        .select('*')
        .eq('id', approvalId)
        .single();
      
      if (fetchError) throw fetchError;
      
      // Update approval with revision request
      const { data: updatedApproval, error: approvalError } = await supabase
        .from('agent_oversight_approvals')
        .update({
          workflow_step: 'revision_requested',
          review_notes: revisionNotes,
          reviewed_by: reviewerId,
          reviewed_at: new Date().toISOString()
        })
        .eq('id', approvalId)
        .select()
        .single();
      
      if (approvalError) throw approvalError;
      
      // Keep agent in pending state but add notes
      await supabase
        .from('ai_agents')
        .update({
          manager_notes: `Revision requested: ${revisionNotes}`
        })
        .eq('id', approval.agent_id);
      
      console.log('[AgentOversightService] Revision requested:', {
        approvalId,
        agentId: approval.agent_id,
        reviewedBy: reviewerId
      });
      
      return updatedApproval;
      
    } catch (error) {
      console.error('[AgentOversightService] requestRevision failed:', error);
      throw error;
    }
  }
  
  /**
   * Get approval history for an agent
   */
  static async getApprovalHistory(agentId) {
    try {
      const { data, error } = await supabase
        .from('agent_oversight_approvals')
        .select(`
          *,
          submitted_by_user:users!agent_oversight_approvals_submitted_by_fkey(email, name),
          reviewed_by_user:users!agent_oversight_approvals_reviewed_by_fkey(email, name)
        `)
        .eq('agent_id', agentId)
        .order('submitted_at', { ascending: false });
      
      if (error) throw error;
      
      return data || [];
      
    } catch (error) {
      console.error('[AgentOversightService] getApprovalHistory failed:', error);
      return [];
    }
  }
  
  /**
   * Check if user has permission to approve agents
   */
  static async canUserApprove(userId, organizationId) {
    try {
      // Check if user has portal:approve_agents permission
      const { data, error } = await supabase
        .from('user_permissions')
        .select('permission_key')
        .eq('user_id', userId)
        .eq('organization_id', organizationId)
        .eq('permission_key', 'portal:approve_agents')
        .single();
      
      if (error && error.code !== 'PGRST116') throw error;
      
      return !!data;
      
    } catch (error) {
      console.error('[AgentOversightService] canUserApprove check failed:', error);
      return false;
    }
  }
  
  /**
   * Get approval statistics for an organization
   */
  static async getApprovalStats(organizationId) {
    try {
      const { data, error } = await supabase
        .rpc('get_approval_stats', { p_organization_id: organizationId });
      
      if (error) {
        // If function doesn't exist, compute manually
        const { data: approvals, error: fetchError } = await supabase
          .from('agent_oversight_approvals')
          .select('approval_status')
          .eq('organization_id', organizationId);
        
        if (fetchError) throw fetchError;
        
        const stats = {
          pending: 0,
          approved: 0,
          rejected: 0,
          total: approvals?.length || 0
        };
        
        approvals?.forEach(a => {
          stats[a.approval_status] = (stats[a.approval_status] || 0) + 1;
        });
        
        return stats;
      }
      
      return data;
      
    } catch (error) {
      console.error('[AgentOversightService] getApprovalStats failed:', error);
      return { pending: 0, approved: 0, rejected: 0, total: 0 };
    }
  }
  
  /**
   * Withdraw an approval request (by submitter before review)
   */
  static async withdrawApproval(approvalId, userId) {
    try {
      const { data: approval, error: fetchError } = await supabase
        .from('agent_oversight_approvals')
        .select('*')
        .eq('id', approvalId)
        .single();
      
      if (fetchError) throw fetchError;
      
      // Only submitter can withdraw
      if (approval.submitted_by !== userId) {
        throw new Error('Only the submitter can withdraw this approval request');
      }
      
      if (approval.approval_status !== 'pending') {
        throw new Error('Can only withdraw pending approvals');
      }
      
      // Update approval
      const { data, error } = await supabase
        .from('agent_oversight_approvals')
        .update({
          approval_status: 'withdrawn',
          workflow_step: 'withdrawn'
        })
        .eq('id', approvalId)
        .select()
        .single();
      
      if (error) throw error;
      
      // Update agent back to draft
      await supabase
        .from('ai_agents')
        .update({
          oversight_status: 'draft'
        })
        .eq('id', approval.agent_id);
      
      console.log('[AgentOversightService] Approval withdrawn:', {
        approvalId,
        userId
      });
      
      return data;
      
    } catch (error) {
      console.error('[AgentOversightService] withdrawApproval failed:', error);
      throw error;
    }
  }
  
  /**
   * Bulk approve multiple agents (for managers)
   */
  static async bulkApprove(approvalIds, reviewerId, reviewNotes = '') {
    try {
      const results = [];
      
      for (const approvalId of approvalIds) {
        try {
          const result = await this.approveAgent(approvalId, reviewerId, reviewNotes);
          results.push({ approvalId, status: 'approved', ...result });
        } catch (error) {
          results.push({ 
            approvalId, 
            status: 'error', 
            error: error.message 
          });
        }
      }
      
      console.log('[AgentOversightService] Bulk approval completed:', {
        total: approvalIds.length,
        successful: results.filter(r => r.status === 'approved').length,
        failed: results.filter(r => r.status === 'error').length
      });
      
      return results;
      
    } catch (error) {
      console.error('[AgentOversightService] bulkApprove failed:', error);
      throw error;
    }
  }
}
