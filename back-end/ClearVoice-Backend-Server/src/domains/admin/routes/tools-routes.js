/**
 * Tools Management Routes
 * 
 * API endpoints for managing UltraVox tools configuration for AI agents and campaigns.
 * Master admins and prompt engineers can configure which tools are available to specific agents.
 */

import express from 'express';
import { createClient } from '@supabase/supabase-js';
import { authenticateToken, requireMasterAdmin, requireAnyPermission } from '../../../shared/middleware/auth.js';
import { logError, logInfo } from '../../../shared/logger.js';
import ToolRegistry from '../../telephony/services/ToolRegistry.js';

const router = express.Router();

const supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, {
  auth: {
    autoRefreshToken: false,
    persistSession: false
  }
});

/**
 * GET /api/v1/admin/tools/library
 * Get all available UltraVox tools
 * 
 * Returns the complete tool library with metadata for building UI
 */
router.get('/library', authenticateToken, requireAnyPermission(['master_admin', 'prompt_engineer']), async (req, res) => {
  try {
    const tools = ToolRegistry.getAllTools();
    
    res.json({
      success: true,
      tools: tools.map(tool => ({
        id: tool.id,
        name: tool.name,
        category: tool.category,
        description: tool.description
      }))
    });
  } catch (error) {
    logError('ToolsRoutes', `Failed to fetch tool library: ${error.message}`);
    res.status(500).json({
      success: false,
      error: 'Failed to fetch tool library',
      message: error.message
    });
  }
});

/**
 * GET /api/v1/admin/tools/agents/:agentId
 * Get tools configuration for a specific agent
 */
router.get('/agents/:agentId', authenticateToken, requireAnyPermission(['master_admin', 'prompt_engineer']), async (req, res) => {
  try {
    const { agentId } = req.params;
    
    const { data: agent, error } = await supabase
      .from('legacy_ai_agents')
      .select('tools')
      .eq('agent_id', agentId)
      .single();
    
    if (error) {
      throw error;
    }
    
    res.json({
      success: true,
      tools: agent?.tools || null, // null = use defaults
      toolIds: agent?.tools ? agent.tools.map(t => t.temporaryTool?.modelToolName || t.toolName).filter(Boolean) : null
    });
  } catch (error) {
    logError('ToolsRoutes', `Failed to fetch agent tools: ${error.message}`);
    res.status(500).json({
      success: false,
      error: 'Failed to fetch agent tools',
      message: error.message
    });
  }
});

/**
 * PUT /api/v1/admin/tools/agents/:agentId
 * Update tools configuration for a specific agent
 * 
 * Body: { toolIds: ['hangUp', 'initiateTransfer', ...] }
 * - If toolIds is null or empty, agent will use default tools
 * - If toolIds is an array, agent will use only those tools
 */
router.put('/agents/:agentId', authenticateToken, requireAnyPermission(['master_admin', 'prompt_engineer']), async (req, res) => {
  try {
    const { agentId } = req.params;
    const { toolIds } = req.body;
    
    // Validate tool IDs if provided
    if (toolIds && Array.isArray(toolIds) && toolIds.length > 0) {
      const validation = ToolRegistry.validateToolIds(toolIds);
      if (!validation.valid) {
        return res.status(400).json({
          success: false,
          error: 'Invalid tool IDs',
          invalidIds: validation.invalidIds
        });
      }
    }
    
    // Build UltraVox tool definitions from tool IDs
    const toolsConfig = ToolRegistry.buildSelectedTools(toolIds);
    
    // Update agent in database
    const { data: agent, error } = await supabase
      .from('ai_agents').update({ 
        tools: toolsConfig,
        updated_at: new Date().toISOString()
      })
      .eq('agent_id', agentId)
      .select()
      .single();
    
    if (error) {
      throw error;
    }
    
    logInfo('ToolsRoutes', `Updated tools for agent ${agentId}: ${toolIds ? toolIds.join(', ') : 'default'}`);
    
    res.json({
      success: true,
      message: 'Agent tools updated successfully',
      tools: agent.tools,
      toolIds: toolIds || null
    });
  } catch (error) {
    logError('ToolsRoutes', `Failed to update agent tools: ${error.message}`);
    res.status(500).json({
      success: false,
      error: 'Failed to update agent tools',
      message: error.message
    });
  }
});

/**
 * GET /api/v1/admin/tools/campaigns/:campaignId
 * Get tools configuration for a specific campaign
 */
router.get('/campaigns/:campaignId', authenticateToken, requireAnyPermission(['master_admin', 'prompt_engineer']), async (req, res) => {
  try {
    const { campaignId } = req.params;
    
    const { data: campaign, error } = await supabase
      .from('campaigns')
      .select('tools')
      .eq('id', campaignId)
      .single();
    
    if (error) {
      throw error;
    }
    
    res.json({
      success: true,
      tools: campaign?.tools || null, // null = use defaults
      toolIds: campaign?.tools ? campaign.tools.map(t => t.temporaryTool?.modelToolName || t.toolName).filter(Boolean) : null
    });
  } catch (error) {
    logError('ToolsRoutes', `Failed to fetch campaign tools: ${error.message}`);
    res.status(500).json({
      success: false,
      error: 'Failed to fetch campaign tools',
      message: error.message
    });
  }
});

/**
 * PUT /api/v1/admin/tools/campaigns/:campaignId
 * Update tools configuration for a specific campaign
 * 
 * Body: { toolIds: ['hangUp', 'updateInterestLevel', ...] }
 */
router.put('/campaigns/:campaignId', authenticateToken, requireAnyPermission(['master_admin', 'prompt_engineer']), async (req, res) => {
  try {
    const { campaignId } = req.params;
    const { toolIds } = req.body;
    
    // Validate tool IDs if provided
    if (toolIds && Array.isArray(toolIds) && toolIds.length > 0) {
      const validation = ToolRegistry.validateToolIds(toolIds);
      if (!validation.valid) {
        return res.status(400).json({
          success: false,
          error: 'Invalid tool IDs',
          invalidIds: validation.invalidIds
        });
      }
    }
    
    // Build UltraVox tool definitions from tool IDs
    const toolsConfig = ToolRegistry.buildSelectedTools(toolIds);
    
    // Update campaign in database
    const { data: campaign, error } = await supabase
      .from('campaigns')
      .update({ 
        tools: toolsConfig,
        updated_at: new Date().toISOString()
      })
      .eq('id', campaignId)
      .select()
      .single();
    
    if (error) {
      throw error;
    }
    
    logInfo('ToolsRoutes', `Updated tools for campaign ${campaignId}: ${toolIds ? toolIds.join(', ') : 'default'}`);
    
    res.json({
      success: true,
      message: 'Campaign tools updated successfully',
      tools: campaign.tools,
      toolIds: toolIds || null
    });
  } catch (error) {
    logError('ToolsRoutes', `Failed to update campaign tools: ${error.message}`);
    res.status(500).json({
      success: false,
      error: 'Failed to update campaign tools',
      message: error.message
    });
  }
});

export default router;
