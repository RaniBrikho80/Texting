import express from 'express';
import { createClient } from '@supabase/supabase-js';
import { authenticateToken } from '../../../shared/middleware/auth.js';
import { AgentAnalysisService } from '../../campaigns/services/AgentAnalysisService.js';
import { KpiTrackingService } from '../../campaigns/services/KpiTrackingService.js';

const router = express.Router();

// Create Supabase client for agent library operations
const supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, {
  auth: {
    autoRefreshToken: false,
    persistSession: false
  }
});

// ============================================================================
// CAMPAIGN AGENT LIBRARY ENDPOINTS
// Organization-scoped reusable campaign agents
// ============================================================================

/**
 * GET /api/v1/campaign-agents
 * Get all saved campaign agents for the user's organization
 */
router.get('/', authenticateToken, async (req, res) => {
  try {
    const organizationId = req.headers['x-organization-id'];

    if (!organizationId) {
      return res.status(400).json({
        success: false,
        error: 'Organization ID is required'
      });
    }

    // Check if user is master admin or prompt engineer (system-level access)
    const isMasterAdmin = req.user.system_role === 'master_admin' || req.user.system_role === 'prompt_engineer';

    // Verify user has access to this organization (skip for master admins)
    if (!isMasterAdmin) {
      const { data: userRoles } = await supabase
        .from('user_roles')
        .select('organization_id')
        .eq('user_id', req.user.id)
        .eq('organization_id', organizationId);

      if (!userRoles || userRoles.length === 0) {
        return res.status(403).json({
          success: false,
          error: 'Access denied to this organization'
        });
      }
    }

    // Determine if user should see prompts (only master admins and prompt engineers)
    const canViewPrompts = isMasterAdmin;

    // Fetch agents for this organization (ordered by most recently approved)
    let selectFields = `
      id,
      name,
      description,
      ai_generated_summary,
      use_case_tags,
      custom_icon,
      voice_config,
      industry,
      source_campaign_id,
      approved_at,
      created_at,
      last_used_at,
      usage_count,
      performance_metrics,
      success_kpi_type
    `;

    if (canViewPrompts) {
      selectFields += ',prompt';
    }

    const { data: agents, error } = await supabase
      .from('campaign_agent_library')
      .select(selectFields)
      .eq('organization_id', organizationId)
      .order('approved_at', { ascending: false });

    if (error) throw error;

    res.json({
      success: true,
      agents: agents || [],
      canViewPrompts
    });

  } catch (error) {
    console.error('[Campaign Agents] Error fetching agents:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to fetch campaign agents'
    });
  }
});

/**
 * GET /api/v1/campaign-agents/:agentId
 * Get a specific campaign agent by ID
 */
router.get('/:agentId', authenticateToken, async (req, res) => {
  try {
    const { agentId } = req.params;
    const organizationId = req.headers['x-organization-id'];

    if (!organizationId) {
      return res.status(400).json({
        success: false,
        error: 'Organization ID is required'
      });
    }

    // Check if user is master admin or prompt engineer (system-level access)
    const isMasterAdmin = req.user.system_role === 'master_admin' || req.user.system_role === 'prompt_engineer';

    // Verify user has access to this organization (skip for master admins)
    if (!isMasterAdmin) {
      const { data: userRoles } = await supabase
        .from('user_roles')
        .select('organization_id')
        .eq('user_id', req.user.id)
        .eq('organization_id', organizationId);

      if (!userRoles || userRoles.length === 0) {
        return res.status(403).json({
          success: false,
          error: 'Access denied to this organization'
        });
      }
    }

    // Fetch agent with organization verification
    const { data: agent, error } = await supabase
      .from('campaign_agent_library')
      .select(`
        id,
        name,
        prompt,
        voice_config,
        industry,
        source_campaign_id,
        approved_at,
        created_at
      `)
      .eq('id', agentId)
      .eq('organization_id', organizationId)
      .single();

    if (error || !agent) {
      return res.status(404).json({
        success: false,
        error: 'Campaign agent not found'
      });
    }

    res.json({
      success: true,
      agent
    });

  } catch (error) {
    console.error('[Campaign Agents] Error fetching agent:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to fetch campaign agent'
    });
  }
});

/**
 * POST /api/v1/campaign-agents/:agentId/analyze
 * Trigger AI summary generation for an agent
 */
router.post('/:agentId/analyze', authenticateToken, async (req, res) => {
  try {
    const { agentId } = req.params;
    const organizationId = req.headers['x-organization-id'];

    if (!organizationId) {
      return res.status(400).json({
        success: false,
        error: 'Organization ID is required'
      });
    }

    // Check if user is master admin or prompt engineer
    const isMasterAdmin = req.user.system_role === 'master_admin' || req.user.system_role === 'prompt_engineer';

    // Verify user has access to this organization (skip for master admins)
    if (!isMasterAdmin) {
      const { data: userRoles } = await supabase
        .from('user_roles')
        .select('organization_id')
        .eq('user_id', req.user.id)
        .eq('organization_id', organizationId);

      if (!userRoles || userRoles.length === 0) {
        return res.status(403).json({
          success: false,
          error: 'Access denied to this organization'
        });
      }
    }

    console.log(`[Campaign Agents API] Analyzing agent ${agentId} for org ${organizationId}...`);

    const result = await AgentAnalysisService.generateAgentSummary(agentId, organizationId);

    if (!result.success) {
      return res.status(500).json({
        success: false,
        error: result.error || 'Failed to analyze agent'
      });
    }

    res.json({
      success: true,
      analysis: result.analysis,
      message: 'Agent analyzed successfully'
    });

  } catch (error) {
    console.error('[Campaign Agents API] Error analyzing agent:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to analyze agent'
    });
  }
});

/**
 * PATCH /api/v1/campaign-agents/:agentId
 * Update editable fields of a campaign agent
 */
router.patch('/:agentId', authenticateToken, async (req, res) => {
  try {
    const { agentId } = req.params;
    const organizationId = req.headers['x-organization-id'];
    const { name, description, custom_icon, use_case_tags, success_kpi_type } = req.body;

    if (!organizationId) {
      return res.status(400).json({
        success: false,
        error: 'Organization ID is required'
      });
    }

    // Check if user is master admin or prompt engineer
    const isMasterAdmin = req.user.system_role === 'master_admin' || req.user.system_role === 'prompt_engineer';

    // Verify user has access to this organization (skip for master admins)
    if (!isMasterAdmin) {
      const { data: userRoles } = await supabase
        .from('user_roles')
        .select('organization_id')
        .eq('user_id', req.user.id)
        .eq('organization_id', organizationId);

      if (!userRoles || userRoles.length === 0) {
        return res.status(403).json({
          success: false,
          error: 'Access denied to this organization'
        });
      }
    }

    // Validate success_kpi_type if provided
    const validKpiTypes = ['transfers_completed', 'interest_expressed', 'appointments_set', 'information_captured', 'positive_sentiment'];
    if (success_kpi_type !== undefined && !validKpiTypes.includes(success_kpi_type)) {
      return res.status(400).json({
        success: false,
        error: `Invalid success_kpi_type. Must be one of: ${validKpiTypes.join(', ')}`
      });
    }

    const updateData = {};
    if (name !== undefined) updateData.name = name;
    if (description !== undefined) updateData.description = description;
    if (custom_icon !== undefined) updateData.custom_icon = custom_icon;
    if (use_case_tags !== undefined) updateData.use_case_tags = use_case_tags;
    if (success_kpi_type !== undefined) updateData.success_kpi_type = success_kpi_type;

    if (Object.keys(updateData).length === 0) {
      return res.status(400).json({
        success: false,
        error: 'No update fields provided'
      });
    }

    updateData.updated_at = new Date().toISOString();

    const { data: agent, error } = await supabase
      .from('campaign_agent_library')
      .update(updateData)
      .eq('id', agentId)
      .eq('organization_id', organizationId)
      .select()
      .single();

    if (error || !agent) {
      return res.status(404).json({
        success: false,
        error: 'Campaign agent not found or update failed'
      });
    }

    console.log(`[Campaign Agents API] Updated agent ${agentId}:`, Object.keys(updateData));

    res.json({
      success: true,
      agent,
      message: 'Agent updated successfully'
    });

  } catch (error) {
    console.error('[Campaign Agents API] Error updating agent:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to update campaign agent'
    });
  }
});

/**
 * POST /api/v1/campaign-agents/:agentId/recalculate-performance
 * Recalculate performance metrics for an agent
 */
router.post('/:agentId/recalculate-performance', authenticateToken, async (req, res) => {
  try {
    const { agentId } = req.params;
    const organizationId = req.headers['x-organization-id'];

    if (!organizationId) {
      return res.status(400).json({
        success: false,
        error: 'Organization ID is required'
      });
    }

    // Check if user is master admin or prompt engineer
    const isMasterAdmin = req.user.system_role === 'master_admin' || req.user.system_role === 'prompt_engineer';

    // Verify user has access to this organization (skip for master admins)
    if (!isMasterAdmin) {
      const { data: userRoles } = await supabase
        .from('user_roles')
        .select('organization_id')
        .eq('user_id', req.user.id)
        .eq('organization_id', organizationId);

      if (!userRoles || userRoles.length === 0) {
        return res.status(403).json({
          success: false,
          error: 'Access denied to this organization'
        });
      }
    }

    console.log(`[Campaign Agents API] Recalculating performance for agent ${agentId}...`);

    const metrics = await KpiTrackingService.calculateAgentPerformance(agentId, organizationId);

    if (!metrics) {
      return res.status(500).json({
        success: false,
        error: 'Failed to calculate performance metrics'
      });
    }

    res.json({
      success: true,
      metrics,
      message: 'Performance metrics recalculated successfully'
    });

  } catch (error) {
    console.error('[Campaign Agents API] Error recalculating performance:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to recalculate performance metrics'
    });
  }
});

/**
 * DELETE /api/v1/campaign-agents/:agentId
 * Delete a campaign agent from the library
 * Only master admins and prompt engineers can delete agents
 */
router.delete('/:agentId', authenticateToken, async (req, res) => {
  try {
    const { agentId } = req.params;
    const organizationId = req.headers['x-organization-id'];

    if (!organizationId) {
      return res.status(400).json({
        success: false,
        error: 'Organization ID is required'
      });
    }

    // Check if user is master admin or prompt engineer (REQUIRED for delete)
    const isMasterAdmin = req.user.system_role === 'master_admin' || req.user.system_role === 'prompt_engineer';

    if (!isMasterAdmin) {
      return res.status(403).json({
        success: false,
        error: 'Only master admins and prompt engineers can delete campaign agents'
      });
    }

    // Verify user has access to this organization (skip for master admins)
    if (!isMasterAdmin) {
      const { data: userRoles } = await supabase
        .from('user_roles')
        .select('organization_id')
        .eq('user_id', req.user.id)
        .eq('organization_id', organizationId);

      if (!userRoles || userRoles.length === 0) {
        return res.status(403).json({
          success: false,
          error: 'Access denied to this organization'
        });
      }
    }

    // Verify the agent exists and belongs to this organization
    const { data: agent, error: fetchError } = await supabase
      .from('campaign_agent_library')
      .select('id, name')
      .eq('id', agentId)
      .eq('organization_id', organizationId)
      .single();

    if (fetchError || !agent) {
      return res.status(404).json({
        success: false,
        error: 'Campaign agent not found'
      });
    }

    // Check if any campaigns are currently using this agent
    const { data: campaigns, error: campaignsError } = await supabase
      .from('campaigns')
      .select('id, name')
      .eq('agent_library_id', agentId)
      .in('status', ['draft', 'active', 'paused']);

    if (campaignsError) {
      throw campaignsError;
    }

    if (campaigns && campaigns.length > 0) {
      return res.status(400).json({
        success: false,
        error: `Cannot delete agent "${agent.name}" because it is currently being used by ${campaigns.length} active campaign(s)`,
        activeCampaigns: campaigns
      });
    }

    // Delete the agent
    const { error: deleteError } = await supabase
      .from('campaign_agent_library')
      .delete()
      .eq('id', agentId)
      .eq('organization_id', organizationId);

    if (deleteError) {
      throw deleteError;
    }

    console.log(`[Campaign Agents API] Deleted agent ${agentId} (${agent.name}) from org ${organizationId}`);

    res.json({
      success: true,
      message: `Agent "${agent.name}" deleted successfully`
    });

  } catch (error) {
    console.error('[Campaign Agents API] Error deleting agent:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to delete campaign agent'
    });
  }
});

export default router;
