import express from 'express';
import CampaignDispatchService from '../services/CampaignDispatchService.js';
import { authenticateToken } from '../../../shared/middleware/auth.js';
import { requireOrganization } from '../../../shared/middleware/organization.js';
import { logError } from '../../../shared/logger.js';

const router = express.Router();

router.get('/dashboard', authenticateToken, requireOrganization, async (req, res) => {
  try {
    const organizationId = req.organizationId;
    const result = await CampaignDispatchService.getDashboardSummary(organizationId);
    
    if (!result.success) {
      return res.status(500).json({ error: result.error });
    }
    
    res.json(result.data);
  } catch (error) {
    logError('DispatchRoutes', 'Failed to get dashboard', { error: error.message });
    res.status(500).json({ error: 'Failed to load dashboard' });
  }
});

router.get('/configs', authenticateToken, requireOrganization, async (req, res) => {
  try {
    const organizationId = req.organizationId;
    const result = await CampaignDispatchService.getDispatchConfigs(organizationId);
    
    if (!result.success) {
      return res.status(500).json({ error: result.error });
    }
    
    res.json(result.data);
  } catch (error) {
    logError('DispatchRoutes', 'Failed to get configs', { error: error.message });
    res.status(500).json({ error: 'Failed to load dispatch configs' });
  }
});

router.get('/configs/:id', authenticateToken, requireOrganization, async (req, res) => {
  try {
    const organizationId = req.organizationId;
    const configId = req.params.id;
    const result = await CampaignDispatchService.getDispatchConfig(organizationId, configId);
    
    if (!result.success) {
      return res.status(404).json({ error: result.error });
    }
    
    res.json(result.data);
  } catch (error) {
    logError('DispatchRoutes', 'Failed to get config', { error: error.message });
    res.status(500).json({ error: 'Failed to load dispatch config' });
  }
});

router.post('/configs', authenticateToken, requireOrganization, async (req, res) => {
  try {
    const organizationId = req.organizationId;
    const result = await CampaignDispatchService.createDispatchConfig(organizationId, req.body);
    
    if (!result.success) {
      return res.status(400).json({ error: result.error });
    }
    
    res.status(201).json(result.data);
  } catch (error) {
    logError('DispatchRoutes', 'Failed to create config', { error: error.message });
    res.status(500).json({ error: 'Failed to create dispatch config' });
  }
});

router.patch('/configs/:id', authenticateToken, requireOrganization, async (req, res) => {
  try {
    const organizationId = req.organizationId;
    const configId = req.params.id;
    const result = await CampaignDispatchService.updateDispatchConfig(organizationId, configId, req.body);
    
    if (!result.success) {
      return res.status(400).json({ error: result.error });
    }
    
    res.json(result.data);
  } catch (error) {
    logError('DispatchRoutes', 'Failed to update config', { error: error.message });
    res.status(500).json({ error: 'Failed to update dispatch config' });
  }
});

router.post('/configs/:id/pause', authenticateToken, requireOrganization, async (req, res) => {
  try {
    const organizationId = req.organizationId;
    const configId = req.params.id;
    const reason = req.body.reason || 'User paused';
    const result = await CampaignDispatchService.pauseDispatch(organizationId, configId, reason);
    
    if (!result.success) {
      return res.status(400).json({ error: result.error });
    }
    
    res.json(result.data);
  } catch (error) {
    logError('DispatchRoutes', 'Failed to pause dispatch', { error: error.message });
    res.status(500).json({ error: 'Failed to pause dispatch' });
  }
});

router.post('/configs/:id/resume', authenticateToken, requireOrganization, async (req, res) => {
  try {
    const organizationId = req.organizationId;
    const configId = req.params.id;
    const result = await CampaignDispatchService.resumeDispatch(organizationId, configId);
    
    if (!result.success) {
      return res.status(400).json({ error: result.error });
    }
    
    res.json(result.data);
  } catch (error) {
    logError('DispatchRoutes', 'Failed to resume dispatch', { error: error.message });
    res.status(500).json({ error: 'Failed to resume dispatch' });
  }
});

router.get('/queue/stats', authenticateToken, requireOrganization, async (req, res) => {
  try {
    const organizationId = req.organizationId;
    const configId = req.query.configId;
    const result = await CampaignDispatchService.getQueueStats(organizationId, configId);
    
    if (!result.success) {
      return res.status(500).json({ error: result.error });
    }
    
    res.json(result.data);
  } catch (error) {
    logError('DispatchRoutes', 'Failed to get queue stats', { error: error.message });
    res.status(500).json({ error: 'Failed to load queue stats' });
  }
});

router.get('/queue/messages', authenticateToken, requireOrganization, async (req, res) => {
  try {
    const organizationId = req.organizationId;
    const configId = req.query.configId;
    const limit = parseInt(req.query.limit) || 50;
    const result = await CampaignDispatchService.getRecentMessages(organizationId, configId, limit);
    
    if (!result.success) {
      return res.status(500).json({ error: result.error });
    }
    
    res.json(result.data);
  } catch (error) {
    logError('DispatchRoutes', 'Failed to get queue messages', { error: error.message });
    res.status(500).json({ error: 'Failed to load queue messages' });
  }
});

router.get('/dids/utilization', authenticateToken, requireOrganization, async (req, res) => {
  try {
    const organizationId = req.organizationId;
    const result = await CampaignDispatchService.getDIDUtilization(organizationId);
    
    if (!result.success) {
      return res.status(500).json({ error: result.error });
    }
    
    res.json(result.data);
  } catch (error) {
    logError('DispatchRoutes', 'Failed to get DID utilization', { error: error.message });
    res.status(500).json({ error: 'Failed to load DID utilization' });
  }
});

router.post('/dids/calculate', authenticateToken, requireOrganization, async (req, res) => {
  try {
    const { messagesPerHour, providerLimits } = req.body;
    const result = CampaignDispatchService.calculateDIDRequirements(messagesPerHour, providerLimits);
    res.json(result);
  } catch (error) {
    logError('DispatchRoutes', 'Failed to calculate DID requirements', { error: error.message });
    res.status(500).json({ error: 'Failed to calculate DID requirements' });
  }
});

router.get('/activity/heatmap', authenticateToken, requireOrganization, async (req, res) => {
  try {
    const organizationId = req.organizationId;
    const days = parseInt(req.query.days) || 7;
    const result = await CampaignDispatchService.getActivityHeatmap(organizationId, days);
    
    if (!result.success) {
      return res.status(500).json({ error: result.error });
    }
    
    res.json(result.data);
  } catch (error) {
    logError('DispatchRoutes', 'Failed to get activity heatmap', { error: error.message });
    res.status(500).json({ error: 'Failed to load activity heatmap' });
  }
});

export default router;
