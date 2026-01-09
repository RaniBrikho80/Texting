import express from 'express';
import { intakeSummaryService } from '../services/IntakeSummaryService.js';

const router = express.Router();

router.get('/agents/:agentId/intake-summary', async (req, res) => {
  try {
    const { agentId } = req.params;
    
    if (!agentId) {
      return res.status(400).json({ success: false, error: 'Agent ID is required' });
    }

    const result = await intakeSummaryService.getAgentIntakeSummary(agentId);
    
    return res.json(result);
  } catch (error) {
    console.error('[IntakeSummaryRoutes] Error fetching agent intake summary:', error);
    return res.status(500).json({ success: false, error: 'Failed to fetch intake summary' });
  }
});

router.get('/campaigns/:campaignId/intake-summary', async (req, res) => {
  try {
    const { campaignId } = req.params;
    
    if (!campaignId) {
      return res.status(400).json({ success: false, error: 'Campaign ID is required' });
    }

    const result = await intakeSummaryService.getCampaignIntakeSummary(campaignId);
    
    return res.json(result);
  } catch (error) {
    console.error('[IntakeSummaryRoutes] Error fetching campaign intake summary:', error);
    return res.status(500).json({ success: false, error: 'Failed to fetch intake summary' });
  }
});

router.get('/intake-sessions/:sessionId/summary', async (req, res) => {
  try {
    const { sessionId } = req.params;
    const { entityType = 'agent' } = req.query;
    
    if (!sessionId) {
      return res.status(400).json({ success: false, error: 'Session ID is required' });
    }

    const result = await intakeSummaryService.getIntakeSummaryBySessionId(sessionId, entityType);
    
    return res.json(result);
  } catch (error) {
    console.error('[IntakeSummaryRoutes] Error fetching intake summary by session:', error);
    return res.status(500).json({ success: false, error: 'Failed to fetch intake summary' });
  }
});

export default router;
