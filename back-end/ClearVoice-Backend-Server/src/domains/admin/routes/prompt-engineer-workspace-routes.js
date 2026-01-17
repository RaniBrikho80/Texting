import express from 'express';
import { authenticateToken, requirePromptEngineer } from '../../../shared/middleware/auth.js';
import PromptEngineerWorkspaceService from '../services/PromptEngineerWorkspaceService.js';

const router = express.Router();
const workspaceService = new PromptEngineerWorkspaceService();

router.get('/organizations', authenticateToken, requirePromptEngineer, async (req, res) => {
  try {
    const organizations = await workspaceService.getAllOrganizationsWithWorkQueue();
    res.json({ organizations });
  } catch (error) {
    console.error('Error fetching organizations with work queue:', error);
    res.status(500).json({ error: 'Failed to fetch organizations' });
  }
});

router.get('/organizations/:organizationId/work-queue', authenticateToken, requirePromptEngineer, async (req, res) => {
  try {
    const { organizationId } = req.params;
    const workQueue = await workspaceService.getOrganizationWorkQueue(organizationId);
    res.json(workQueue);
  } catch (error) {
    console.error('Error fetching organization work queue:', error);
    res.status(500).json({ error: 'Failed to fetch work queue' });
  }
});

router.get('/organizations/:organizationId/agent-history', authenticateToken, requirePromptEngineer, async (req, res) => {
  try {
    const { organizationId } = req.params;
    const { type, status, search, limit, offset } = req.query;
    
    const agents = await workspaceService.getOrganizationAgentHistory(organizationId, {
      type,
      status,
      search,
      limit: limit ? parseInt(limit) : 50,
      offset: offset ? parseInt(offset) : 0
    });
    
    res.json({ agents });
  } catch (error) {
    console.error('Error fetching organization agent history:', error);
    res.status(500).json({ error: 'Failed to fetch agent history' });
  }
});

router.get('/organizations/:organizationId/work-queue-counts', authenticateToken, requirePromptEngineer, async (req, res) => {
  try {
    const { organizationId } = req.params;
    const counts = await workspaceService.getWorkQueueCounts(organizationId);
    res.json(counts);
  } catch (error) {
    console.error('Error fetching work queue counts:', error);
    res.status(500).json({ error: 'Failed to fetch work queue counts' });
  }
});

router.get('/organizations/:organizationId/agent-library', authenticateToken, requirePromptEngineer, async (req, res) => {
  try {
    const { organizationId } = req.params;
    const agents = await workspaceService.getOrganizationAgentLibrary(organizationId);
    res.json({ agents });
  } catch (error) {
    console.error('Error fetching organization agent library:', error);
    res.status(500).json({ error: 'Failed to fetch agent library' });
  }
});

router.get('/organizations/:organizationId/agents/:agentId/full-prompt', authenticateToken, requirePromptEngineer, async (req, res) => {
  try {
    const { organizationId, agentId } = req.params;
    const { type } = req.query;
    
    if (!type || !['campaign', 'receptionist', 'custom_agent'].includes(type)) {
      return res.status(400).json({ error: 'Valid agent type required (campaign, receptionist, custom_agent)' });
    }
    
    const prompt = await workspaceService.getAgentFullPrompt(agentId, type, organizationId);
    res.json({ prompt });
  } catch (error) {
    console.error('Error fetching agent full prompt:', error);
    res.status(500).json({ error: 'Failed to fetch agent prompt' });
  }
});

export default router;
