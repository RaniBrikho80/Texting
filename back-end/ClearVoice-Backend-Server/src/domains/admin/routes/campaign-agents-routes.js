import express from 'express';
import { createClient } from '@supabase/supabase-js';
import { authenticateToken } from '../../../shared/middleware/auth.js';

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

    // Fetch agents for this organization (ordered by most recently approved)
    const { data: agents, error } = await supabase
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
      .eq('organization_id', organizationId)
      .order('approved_at', { ascending: false });

    if (error) throw error;

    res.json({
      success: true,
      agents: agents || []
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

export default router;
