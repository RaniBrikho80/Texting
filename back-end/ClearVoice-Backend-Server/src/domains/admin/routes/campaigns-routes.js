import express from 'express';
import { authenticateToken, requireMasterAdmin, requirePromptEngineer } from '../../../shared/middleware/auth.js';
import AdminCampaignService from '../services/AdminCampaignService.js';

const router = express.Router();
const campaignService = new AdminCampaignService();

// Get all campaigns across all organizations (for master admin campaign management and prompt engineer workspace)
router.get('/all', authenticateToken, requirePromptEngineer, async (req, res) => {
  try {
    const { page = 1, limit = 50, status, organizationId, assignedEngineerId } = req.query;
    const campaigns = await campaignService.getAllCampaigns({
      page: parseInt(page),
      limit: parseInt(limit),
      status,
      organizationId,
      assignedEngineerId
    });
    res.json({
      success: true,
      campaigns: campaigns.data,
      pagination: campaigns.pagination
    });
  } catch (error) {
    console.error('Error fetching all campaigns:', error);
    res.status(500).json({ 
      success: false,
      error: 'Failed to fetch campaigns' 
    });
  }
});

// Get unassigned campaigns (campaigns without prompt engineers)
router.get('/unassigned', authenticateToken, requireMasterAdmin, async (req, res) => {
  try {
    const campaigns = await campaignService.getUnassignedCampaigns();
    res.json({
      success: true,
      campaigns
    });
  } catch (error) {
    console.error('Error fetching unassigned campaigns:', error);
    res.status(500).json({ 
      success: false,
      error: 'Failed to fetch unassigned campaigns' 
    });
  }
});

// Assign a prompt engineer to a campaign
router.post('/:campaignId/assign', authenticateToken, requireMasterAdmin, async (req, res) => {
  try {
    const { campaignId } = req.params;
    const { prompt_engineer_id, assignment_notes } = req.body;

    if (!prompt_engineer_id) {
      return res.status(400).json({
        success: false,
        error: 'prompt_engineer_id is required'
      });
    }

    const result = await campaignService.assignPromptEngineer(
      campaignId, 
      prompt_engineer_id, 
      assignment_notes,
      req.user.id
    );

    res.json({
      success: true,
      message: 'Prompt engineer assigned successfully',
      assignment: result
    });
  } catch (error) {
    console.error('Error assigning prompt engineer:', error);
    res.status(500).json({ 
      success: false,
      error: 'Failed to assign prompt engineer' 
    });
  }
});

// Update campaign status (for admin management)
router.patch('/:campaignId/status', authenticateToken, requireMasterAdmin, async (req, res) => {
  try {
    const { campaignId } = req.params;
    const { status } = req.body;

    if (!status) {
      return res.status(400).json({
        success: false,
        error: 'status is required'
      });
    }

    const result = await campaignService.updateCampaignStatus(campaignId, status, req.user.id);

    res.json({
      success: true,
      message: 'Campaign status updated successfully',
      campaign: result
    });
  } catch (error) {
    console.error('Error updating campaign status:', error);
    res.status(500).json({ 
      success: false,
      error: 'Failed to update campaign status' 
    });
  }
});

// Update campaign setup progress (for prompt engineers working on their assigned campaigns)
router.patch('/:campaignId/progress', authenticateToken, requirePromptEngineer, async (req, res) => {
  try {
    const { campaignId } = req.params;
    const { agent_configured, agent_tested, ready_for_launch } = req.body;

    const result = await campaignService.updateCampaignProgress(
      campaignId, 
      { agent_configured, agent_tested, ready_for_launch },
      req.user.id
    );

    res.json({
      success: true,
      message: 'Campaign progress updated successfully',
      campaign: result
    });
  } catch (error) {
    console.error('Error updating campaign progress:', error);
    res.status(500).json({ 
      success: false,
      error: 'Failed to update campaign progress' 
    });
  }
});

export default router;