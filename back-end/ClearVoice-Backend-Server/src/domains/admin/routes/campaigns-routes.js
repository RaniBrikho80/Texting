import express from 'express';
import multer from 'multer';
import { authenticateToken, requireMasterAdmin, requirePromptEngineer } from '../../../shared/middleware/auth.js';
import AdminCampaignService from '../services/AdminCampaignService.js';
import AILeadParsingService from '../../../shared/services/AILeadParsingService.js';

const router = express.Router();
const campaignService = new AdminCampaignService();
const aiParsingService = new AILeadParsingService();

// Configure multer for file uploads
const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 10 * 1024 * 1024 // 10MB limit
  },
  fileFilter: (req, file, cb) => {
    const allowedMimes = [
      'text/csv',
      'application/vnd.ms-excel',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'text/tab-separated-values',
      'text/plain'
    ];
    
    if (allowedMimes.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error('File type not supported. Please upload CSV, Excel, TSV, or text files.'), false);
    }
  }
});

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

// AI-powered lead list parsing endpoint
router.post('/parse-lead-list', authenticateToken, upload.single('leadList'), async (req, res) => {
  try {
    console.log('[CampaignRoutes] AI lead parsing request received');
    
    if (!req.file) {
      return res.status(400).json({
        success: false,
        error: 'No file uploaded. Please select a lead list file.'
      });
    }

    const { originalname, mimetype, buffer } = req.file;
    
    console.log(`[CampaignRoutes] Processing file: ${originalname}, type: ${mimetype}, size: ${buffer.length} bytes`);

    // Check if file type is supported
    if (!aiParsingService.isFileSupported(mimetype)) {
      return res.status(400).json({
        success: false,
        error: 'File type not supported. Please upload CSV, Excel, TSV, or text files.'
      });
    }

    // Parse the lead list using AI
    const parseResult = await aiParsingService.parseLeadList(buffer, originalname, mimetype);
    
    // Check if parsing was successful
    if (!parseResult.success) {
      console.error(`[CampaignRoutes] AI parsing failed for ${originalname}:`, parseResult.error);
      return res.status(500).json({
        success: false,
        error: parseResult.error,
        leads: [],
        metadata: parseResult.metadata || {}
      });
    }
    
    const totalCount = parseResult.metadata?.totalCount || parseResult.leads?.length || 0;
    console.log(`[CampaignRoutes] Successfully parsed ${totalCount} leads from ${originalname}`);

    // Return parseResult fields directly at top level (no wrapping in 'data')
    res.json({
      success: true,
      message: `Successfully parsed ${totalCount} leads from ${originalname}`,
      leads: parseResult.leads,
      metadata: parseResult.metadata
    });

  } catch (error) {
    console.error('[CampaignRoutes] Error in AI lead parsing:', error);
    
    let errorMessage = 'Failed to parse lead list';
    if (error.message.includes('File type not supported')) {
      errorMessage = error.message;
    } else if (error.message.includes('No data found')) {
      errorMessage = 'The uploaded file appears to be empty or contains no valid data';
    } else if (error.message.includes('AI returned invalid')) {
      errorMessage = 'Unable to parse the file format. Please check that your file contains valid lead data.';
    } else if (error.message.includes('Failed to parse lead list')) {
      errorMessage = 'AI parsing service failed. Please try a different file format or check your data.';
    }

    res.status(500).json({
      success: false,
      error: errorMessage,
      details: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  }
});

export default router;