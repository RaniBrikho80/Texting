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

export default router;
