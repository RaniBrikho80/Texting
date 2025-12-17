import express from 'express';
import cors from 'cors';
import multer from 'multer';
import { authenticateToken, requirePermission } from '../../../shared/middleware/auth.js';
import CampaignService from '../services/CampaignService.js';
import CampaignEngine from '../services/CampaignEngine.js';
import unifiedConcurrencyManager from '../../telephony/services/UnifiedConcurrencyManager.js';
import { logInfo, logError, logDebug } from '../../../shared/logger.js';
import { storeLeadsInSupabase } from '../../leads/services/leads.js';
import autodialer, { clearQueueForOrganization } from '../services/autodialer.js';
import AILeadParsingService from '../../../shared/services/AILeadParsingService.js';
import notificationService from '../../organizations/services/NotificationService.js';
import checkCampaignRequirements from '../middleware/checkCampaignRequirements.js';
import campaignSocketEmitter from '../services/CampaignSocketEmitter.js';
import LegalDocumentService from '../../legal/services/LegalDocumentService.js';

const router = express.Router();

// Initialize services
const campaignService = new CampaignService();
const campaignEngine = new CampaignEngine();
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

// Add CORS middleware for campaign routes
router.use(cors({
    origin: function (origin, callback) {
        // Allow requests with no origin (like mobile apps or curl requests)
        if (!origin) return callback(null, true);
        
        // Allow production domains
        const allowedOrigins = [
            'https://brilliant-bublanina-ad8817.netlify.app', 
            'https://clearaivoice.com',
            'https://app.lojiq.ai'
        ];
        
        // Allow development environments (localhost and Replit domains)
        if (origin.includes('localhost') || 
            origin.includes('replit.dev') || 
            allowedOrigins.includes(origin)) {
            return callback(null, true);
        }
        
        return callback(new Error('Not allowed by CORS'));
    },
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
    allowedHeaders: [
        'Content-Type',
        'Authorization',
        'Content-Length',
        'X-Requested-With',
        'X-Organization-ID',
        'Origin',
        'Accept',
        'Cache-Control',
        'X-Api-Key',
        'Pragma',
        'If-None-Match',
        'If-Modified-Since'
    ],
    credentials: true,
    preflightContinue: false,
    optionsSuccessStatus: 204
}));

// AI-powered lead list parsing endpoint for campaign creation
router.post('/parse-lead-list', authenticateToken, upload.single('leadList'), async (req, res) => {
  try {
    console.log(`[CampaignRoutes] AI lead parsing request from user: ${req.user?.id}`);
    
    if (!req.file) {
      return res.status(400).json({
        success: false,
        error: 'No file uploaded',
        leads: [],
        metadata: {}
      });
    }

    const { buffer, originalname, mimetype } = req.file;
    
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
    console.error('[CampaignRoutes] Error parsing lead list:', error);
    
    let errorMessage = 'Failed to parse lead list. Please try again.';
    if (error.message.includes('File size')) {
      errorMessage = 'File is too large. Please upload a file smaller than 10MB.';
    } else if (error.message.includes('File type not supported')) {
      errorMessage = 'Unsupported file type. Please upload CSV, Excel, TSV, or text files only.';
    } else if (error.message.includes('AI returned invalid')) {
      errorMessage = 'Unable to parse the file format. Please check that your file contains valid lead data.';
    } else if (error.message.includes('Failed to parse lead list')) {
      errorMessage = 'AI parsing service failed. Please try a different file format or check your data.';
    }

    res.status(500).json({
      success: false,
      error: errorMessage,
      leads: [],
      metadata: {}
    });
  }
});

// Create a new campaign (admin only)
router.post('/', authenticateToken, requirePermission('campaigns:create'), checkCampaignRequirements, async (req, res) => {
    const organization_id = req.organization_id;
    if (!organization_id) {
        return res.status(400).json({ success: false, message: 'X-Organization-ID header is required.' });
    }

    try {
        // Check campaign limit (1 active campaign per organization initially)
        // Only count active campaigns - completed campaigns don't count toward the limit
        const activeCampaigns = await campaignService.listCampaigns(organization_id, { status: 'active' });
        if (activeCampaigns.length >= 1) {
            return res.status(400).json({
                success: false,
                message: 'Campaign limit reached. Each organization can have a maximum of 1 active campaign.',
                limit: 1,
                current: activeCampaigns.length,
                note: 'You can create a new campaign once all existing campaigns are completed.'
            });
        }

        const campaign = await campaignService.createCampaign(organization_id, req.body, req.user?.id);
        
        logInfo('Campaign created', {
            campaign_id: campaign.id,
            organization_id,
            created_by: req.user?.id,
            user_role: req.user?.organization_role
        });

        res.status(201).json({
            success: true,
            message: 'Campaign created successfully',
            campaign: campaign
        });
    } catch (error) {
        logError('CampaignRoutes', `Error creating campaign for organization ${organization_id}`, error);
        res.status(500).json({
            success: false,
            message: 'Failed to create campaign',
            error: error.message
        });
    }
});

// Get all campaigns for organization (admin only - unrestricted)
router.get('/', authenticateToken, requirePermission('campaigns:read'), async (req, res) => {
    const organization_id = req.organization_id;
    
    if (!organization_id) {
        return res.status(400).json({ success: false, message: 'X-Organization-ID header is required.' });
    }

    try {
        const filters = {
            status: req.query.status,
            search: req.query.search,
            configuration_status: req.query.configuration_status
        };

        const campaigns = await campaignService.listCampaigns(organization_id, filters);
        
        res.json({
            success: true,
            campaigns: campaigns
        });
    } catch (error) {
        logError('CampaignRoutes', `Error listing campaigns for organization ${organization_id}`, error);
        res.status(500).json({
            success: false,
            message: 'Failed to list campaigns',
            error: error.message
        });
    }
});

// Get published campaigns for organization (customer view - no permission required)
router.get('/published', authenticateToken, async (req, res) => {
    const organization_id = req.organization_id;
    
    if (!organization_id) {
        return res.status(400).json({ success: false, message: 'X-Organization-ID header is required.' });
    }

    try {
        const filters = {
            status: req.query.status,
            search: req.query.search,
            configuration_status: 'published' // Always filter to published only
        };

        const campaigns = await campaignService.listCampaigns(organization_id, filters);
        
        logDebug('CampaignRoutes', `Customer view: listed ${campaigns.length} published campaigns for org ${organization_id}`);
        
        res.json({
            success: true,
            campaigns: campaigns
        });
    } catch (error) {
        logError('CampaignRoutes', `Error listing published campaigns for organization ${organization_id}`, error);
        res.status(500).json({
            success: false,
            message: 'Failed to list campaigns',
            error: error.message
        });
    }
});

// Get campaigns for dashboard selector (returns active campaign + 5 most recent)
router.get('/dashboard-list', authenticateToken, async (req, res) => {
    const organization_id = req.organization_id;
    
    if (!organization_id) {
        return res.status(400).json({ success: false, message: 'X-Organization-ID header is required.' });
    }

    try {
        // Get all campaigns ordered by status (active first) and creation date
        const allCampaigns = await campaignService.listCampaigns(organization_id, {});
        
        // Separate active and non-active campaigns
        const activeCampaigns = allCampaigns.filter(c => c.status === 'active');
        const otherCampaigns = allCampaigns.filter(c => c.status !== 'active')
            .sort((a, b) => new Date(b.created_at) - new Date(a.created_at))
            .slice(0, 5);
        
        // Combine: active campaign(s) first, then 5 most recent
        const dashboardCampaigns = [
            ...activeCampaigns,
            ...otherCampaigns
        ].slice(0, 6); // Maximum 6 campaigns total (1 active + 5 recent)
        
        res.json({
            success: true,
            campaigns: dashboardCampaigns.map(campaign => ({
                id: campaign.id,
                name: campaign.name,
                status: campaign.status,
                created_at: campaign.created_at
            })),
            hasActiveCampaign: activeCampaigns.length > 0
        });
    } catch (error) {
        logError('CampaignRoutes', `Error fetching dashboard campaigns for organization ${organization_id}`, error);
        res.status(500).json({
            success: false,
            message: 'Failed to fetch campaigns',
            error: error.message
        });
    }
});

// Get draft campaigns for organization with lead counts (admin only)
router.get('/draft/current', authenticateToken, requirePermission('campaigns:read'), async (req, res) => {
    const organization_id = req.organization_id;
    if (!organization_id) {
        return res.status(400).json({ success: false, message: 'X-Organization-ID header is required.' });
    }

    try {
        // Get draft campaigns
        const draftCampaigns = await campaignService.listCampaigns(organization_id, { status: 'draft' });
        
        // For each draft campaign, get lead count directly from database
        const campaignsWithLeadCounts = await Promise.all(
            draftCampaigns.map(async (campaign) => {
                try {
                    // Count leads for this campaign using campaignEngine's supabase client
                    const { count, error } = await campaignEngine.supabase
                        .from('leads')
                        .select('*', { count: 'exact', head: true })
                        .eq('campaign_id', campaign.id);
                    
                    if (error) {
                        logError('CampaignRoutes', `Error counting leads for campaign ${campaign.id}`, error);
                        return {
                            ...campaign,
                            leadCount: 0,
                            hasLeads: false
                        };
                    }
                    
                    const leadCount = count || 0;
                    return {
                        ...campaign,
                        leadCount: leadCount,
                        hasLeads: leadCount > 0
                    };
                } catch (error) {
                    logError('CampaignRoutes', `Error getting lead count for campaign ${campaign.id}`, error);
                    return {
                        ...campaign,
                        leadCount: 0,
                        hasLeads: false
                    };
                }
            })
        );

        res.json({
            success: true,
            draftCampaigns: campaignsWithLeadCounts
        });
    } catch (error) {
        logError('CampaignRoutes', `Error getting draft campaigns for organization ${organization_id}`, error);
        res.status(500).json({
            success: false,
            message: 'Failed to get draft campaigns',
            error: error.message
        });
    }
});

// Get organization CPS budget info
// NOTE: This route MUST be defined BEFORE /:campaignId to prevent "cps-budget" being treated as a campaignId
router.get('/cps-budget', authenticateToken, async (req, res) => {
    const organization_id = req.organization_id;

    if (!organization_id) {
        return res.status(400).json({ success: false, message: 'X-Organization-ID header is required.' });
    }

    try {
        const { data: org, error: orgError } = await campaignService.supabase
            .from('organizations')
            .select('twilio_cps_limit')
            .eq('id', organization_id)
            .single();

        if (orgError) throw orgError;

        const cpsLimit = org?.twilio_cps_limit || 1;

        const { data: activeCampaigns, error: campaignsError } = await campaignService.supabase
            .from('campaigns')
            .select('id, name, dial_rate, status')
            .eq('organization_id', organization_id)
            .eq('status', 'active');

        if (campaignsError) throw campaignsError;

        const usedCps = (activeCampaigns || []).reduce((sum, c) => sum + (parseFloat(c.dial_rate) || 0), 0);
        const availableCps = Math.max(cpsLimit - usedCps, 0);

        res.json({
            success: true,
            cps_limit: cpsLimit,
            used_cps: usedCps,
            available_cps: availableCps,
            active_campaigns: (activeCampaigns || []).map(c => ({
                id: c.id,
                name: c.name,
                dial_rate: parseFloat(c.dial_rate) || 0,
                status: c.status
            }))
        });
    } catch (error) {
        logError('CampaignRoutes', `Error fetching CPS budget for org ${organization_id}`, error);
        res.status(500).json({
            success: false,
            message: 'Failed to fetch CPS budget',
            error: error.message
        });
    }
});

// Get specific campaign (admin only)
router.get('/:campaignId', authenticateToken, requirePermission('campaigns:read'), async (req, res) => {
    const organization_id = req.organization_id;
    const { campaignId } = req.params;

    if (!organization_id) {
        return res.status(400).json({ success: false, message: 'X-Organization-ID header is required.' });
    }

    try {
        const campaign = await campaignService.getCampaign(organization_id, campaignId);
        res.json({
            success: true,
            campaign: campaign
        });
    } catch (error) {
        logError('CampaignRoutes', `Error getting campaign ${campaignId} for organization ${organization_id}`, error);
        
        if (error.message.includes('not found')) {
            res.status(404).json({
                success: false,
                message: 'Campaign not found'
            });
        } else {
            res.status(500).json({
                success: false,
                message: 'Failed to get campaign',
                error: error.message
            });
        }
    }
});

// Update campaign (admin only)
router.put('/:campaignId', authenticateToken, requirePermission('campaigns:update'), async (req, res) => {
    const organization_id = req.organization_id;
    const { campaignId } = req.params;

    if (!organization_id) {
        return res.status(400).json({ success: false, message: 'X-Organization-ID header is required.' });
    }

    try {
        const campaign = await campaignService.updateCampaign(organization_id, campaignId, req.body);
        
        // Clear cache for this campaign since it was updated
        campaignEngine.clearCampaignCache(organization_id, campaignId);
        logDebug('CampaignRoutes', `Cache cleared for updated campaign ${campaignId}`);
        
        res.json({
            success: true,
            message: 'Campaign updated successfully',
            campaign: campaign
        });
    } catch (error) {
        logError('CampaignRoutes', `Error updating campaign ${campaignId} for organization ${organization_id}`, error);
        
        if (error.message.includes('not found')) {
            res.status(404).json({
                success: false,
                message: 'Campaign not found'
            });
        } else {
            res.status(500).json({
                success: false,
                message: 'Failed to update campaign',
                error: error.message
            });
        }
    }
});

// Update campaign configuration (draft save - no customer notification)
router.patch('/:campaignId/config', authenticateToken, requirePermission('campaigns:update'), async (req, res) => {
    const organization_id = req.organization_id;
    const { campaignId } = req.params;

    if (!organization_id) {
        return res.status(400).json({ success: false, message: 'X-Organization-ID header is required.' });
    }

    try {
        // Prepare update data with workflow tracking
        const updateData = {
            ...req.body,
            configuration_status: 'draft',
            last_configured_by: req.user?.id,
            prompt_engineer_last_action_at: new Date().toISOString()
        };

        const campaign = await campaignService.updateCampaign(organization_id, campaignId, updateData);
        
        // Clear cache for this campaign since it was updated
        campaignEngine.clearCampaignCache(organization_id, campaignId);
        logInfo('CampaignRoutes', `Draft configuration saved for campaign ${campaignId} - no customer notification`);
        
        res.json({
            success: true,
            message: 'Configuration saved as draft',
            campaign: campaign,
            notification: 'Customer will not be notified until you publish'
        });
    } catch (error) {
        logError('CampaignRoutes', `Error saving draft config for campaign ${campaignId}`, error);
        
        if (error.message.includes('not found')) {
            res.status(404).json({
                success: false,
                message: 'Campaign not found'
            });
        } else {
            res.status(500).json({
                success: false,
                message: 'Failed to save configuration',
                error: error.message
            });
        }
    }
});

// Update campaign dial rate
router.patch('/:campaignId/dial-rate', authenticateToken, requirePermission('campaigns:update'), async (req, res) => {
    const organization_id = req.organization_id;
    const { campaignId } = req.params;
    const { dial_rate } = req.body;

    if (!organization_id) {
        return res.status(400).json({ success: false, message: 'X-Organization-ID header is required.' });
    }

    const parsedDialRate = Math.round(dial_rate);
    if (dial_rate === undefined || typeof dial_rate !== 'number' || parsedDialRate < 1 || parsedDialRate > 100) {
        return res.status(400).json({ 
            success: false, 
            message: 'dial_rate must be an integer between 1 and 100' 
        });
    }

    try {
        const { data: org, error: orgError } = await campaignService.supabase
            .from('organizations')
            .select('twilio_cps_limit')
            .eq('id', organization_id)
            .single();

        if (orgError) throw orgError;

        const cpsLimit = org?.twilio_cps_limit || 1;

        const { data: otherActiveCampaigns, error: campaignsError } = await campaignService.supabase
            .from('campaigns')
            .select('id, dial_rate')
            .eq('organization_id', organization_id)
            .eq('status', 'active')
            .neq('id', campaignId);

        if (campaignsError) throw campaignsError;

        const usedByOthers = (otherActiveCampaigns || []).reduce((sum, c) => sum + (parseFloat(c.dial_rate) || 0), 0);
        const availableCps = cpsLimit - usedByOthers;

        if (parsedDialRate > availableCps) {
            return res.status(400).json({
                success: false,
                message: `Requested dial rate (${parsedDialRate}) exceeds available CPS budget (${Math.floor(availableCps)}). Total org limit is ${cpsLimit} CPS.`,
                available_cps: Math.floor(availableCps),
                cps_limit: cpsLimit,
                used_by_others: usedByOthers
            });
        }

        const { data: updatedCampaign, error: updateError } = await campaignService.supabase
            .from('campaigns')
            .update({ dial_rate: parsedDialRate })
            .eq('id', campaignId)
            .eq('organization_id', organization_id)
            .select()
            .single();

        if (updateError) throw updateError;

        logInfo('CampaignRoutes', `Updated dial rate for campaign ${campaignId} to ${parsedDialRate} CPS`);

        // Refresh the autodialer's effective dial rate and max concurrent calls for this org
        try {
            await autodialer.refreshDialRate(organization_id);
            await autodialer.refreshMaxConcurrentCalls(organization_id);
        } catch (refreshError) {
            logError('CampaignRoutes', `Error refreshing autodialer config after update`, refreshError);
            // Don't fail the request if refresh fails
        }

        res.json({
            success: true,
            message: 'Dial rate updated successfully',
            campaign: {
                id: updatedCampaign.id,
                name: updatedCampaign.name,
                dial_rate: parseFloat(updatedCampaign.dial_rate)
            },
            cps_budget: {
                cps_limit: cpsLimit,
                used_cps: usedByOthers + dial_rate,
                available_cps: cpsLimit - usedByOthers - dial_rate
            }
        });
    } catch (error) {
        logError('CampaignRoutes', `Error updating dial rate for campaign ${campaignId}`, error);
        
        if (error.message?.includes('not found')) {
            res.status(404).json({ success: false, message: 'Campaign not found' });
        } else {
            res.status(500).json({
                success: false,
                message: 'Failed to update dial rate',
                error: error.message
            });
        }
    }
});

// Publish campaign to customer (triggers email notification)
router.post('/:campaignId/publish', authenticateToken, requirePermission('campaigns:update'), async (req, res) => {
    const organization_id = req.organization_id;
    const { campaignId } = req.params;
    const { notes } = req.body; // Optional notes from prompt engineer

    if (!organization_id) {
        return res.status(400).json({ success: false, message: 'X-Organization-ID header is required.' });
    }

    try {
        // Get current campaign to validate and get voice info
        const campaign = await campaignService.getCampaign(organization_id, campaignId);
        
        // Validation: Ensure agent is configured
        if (!campaign.voice_config) {
            return res.status(400).json({
                success: false,
                message: 'Cannot publish: Voice configuration is required'
            });
        }

        // Get organization details for email
        const { data: org, error: orgError } = await campaignService.supabase
            .from('organizations')
            .select('name, email, contact_email')
            .eq('id', organization_id)
            .single();

        if (orgError || !org) {
            throw new Error('Failed to fetch organization details');
        }

        // Determine recipient email (prefer contact_email, fallback to email)
        const recipientEmail = org.contact_email || org.email;
        
        if (!recipientEmail) {
            return res.status(400).json({
                success: false,
                message: 'Cannot publish: Organization email not configured'
            });
        }

        // Get voice name from voice_config
        const voiceName = campaign.voice_config?.voiceName || campaign.voice_config?.voice_id || 'AI Voice';

        // Update campaign to published status
        const updateData = {
            configuration_status: 'published',
            published_at: new Date().toISOString(),
            last_published_by: req.user?.id,
            agent_configured: true
        };

        const updatedCampaign = await campaignService.updateCampaign(organization_id, campaignId, updateData);
        
        // Send email notification to customer
        try {
            await notificationService.sendAgentPublishedEmail({
                organizationId: organization_id,
                organizationEmail: recipientEmail,
                organizationName: org.name,
                agentName: campaign.name,
                voiceName: voiceName,
                campaignId: campaignId,
                promptEngineerNotes: notes || null
            });
            
            logInfo('CampaignRoutes', `Agent published and email sent for campaign ${campaignId}`, {
                organization: org.name,
                email: recipientEmail,
                voice: voiceName
            });
        } catch (emailError) {
            logError('CampaignRoutes', `Published campaign but failed to send email for ${campaignId}`, emailError);
            // Don't fail the publish if email fails - campaign is still published
        }
        
        // Clear cache
        campaignEngine.clearCampaignCache(organization_id, campaignId);
        
        res.json({
            success: true,
            message: 'Campaign published successfully',
            campaign: updatedCampaign,
            notification: {
                sent: true,
                recipient: recipientEmail
            }
        });
    } catch (error) {
        logError('CampaignRoutes', `Error publishing campaign ${campaignId}`, error);
        
        if (error.message.includes('not found')) {
            res.status(404).json({
                success: false,
                message: 'Campaign not found'
            });
        } else {
            res.status(500).json({
                success: false,
                message: 'Failed to publish campaign',
                error: error.message
            });
        }
    }
});

// Delete campaign (admin only)
router.delete('/:campaignId', authenticateToken, requirePermission('campaigns:delete'), async (req, res) => {
    const organization_id = req.organization_id;
    const { campaignId } = req.params;

    if (!organization_id) {
        return res.status(400).json({ success: false, message: 'X-Organization-ID header is required.' });
    }

    try {
        await campaignService.deleteCampaign(organization_id, campaignId);
        
        // Clear the autodialer queue to prevent stale lead references
        logInfo('CampaignRoutes', `Clearing autodialer queue for organization ${organization_id} due to campaign deletion`);
        try {
            const clearedCount = clearQueueForOrganization(organization_id);
            logInfo('CampaignRoutes', `Cleared ${clearedCount} leads from autodialer queue for organization ${organization_id}`);
        } catch (queueError) {
            logError('CampaignRoutes', `Failed to clear autodialer queue for organization ${organization_id}`, queueError);
            // Don't fail the campaign deletion if queue clearing fails
        }
        
        // Automatically stop the autodialer when campaign is deleted
        logInfo('CampaignRoutes', `Stopping autodialer for organization ${organization_id} due to campaign deletion`);
        try {
            const autodialerStopped = await autodialer.stop(organization_id);
            if (autodialerStopped) {
                logInfo('CampaignRoutes', `Autodialer stopped successfully for organization ${organization_id}`);
            } else {
                logInfo('CampaignRoutes', `Autodialer was already stopped for organization ${organization_id}`);
            }
        } catch (autodialerError) {
            logError('CampaignRoutes', `Failed to stop autodialer for organization ${organization_id}`, autodialerError);
            // Don't fail the campaign deletion if autodialer fails to stop
        }
        
        res.json({
            success: true,
            message: 'Campaign deleted successfully'
        });
    } catch (error) {
        logError('CampaignRoutes', `Error deleting campaign ${campaignId} for organization ${organization_id}`, error);
        
        if (error.message.includes('not found')) {
            res.status(404).json({
                success: false,
                message: 'Campaign not found'
            });
        } else if (error.message.includes('Cannot delete active campaign')) {
            res.status(400).json({
                success: false,
                message: error.message
            });
        } else {
            res.status(500).json({
                success: false,
                message: 'Failed to delete campaign',
                error: error.message
            });
        }
    }
});

// Launch campaign (admin only)
router.post('/:campaignId/launch', authenticateToken, requirePermission('campaigns:manage'), checkCampaignRequirements, async (req, res) => {
    const organization_id = req.organization_id;
    const { campaignId } = req.params;

    if (!organization_id) {
        return res.status(400).json({ success: false, message: 'X-Organization-ID header is required.' });
    }

    try {
        try {
            const disclaimerStatus = await LegalDocumentService.hasCampaignAcknowledgement(campaignId);
            
            if (!disclaimerStatus.acknowledged) {
                if (disclaimerStatus.reason === 'NO_DISCLAIMER_CONFIGURED') {
                    logInfo('CampaignRoutes', `No disclaimer configured, allowing campaign ${campaignId} launch`);
                } else {
                    logInfo('CampaignRoutes', `Campaign launch blocked - disclaimer not acknowledged for campaign ${campaignId}`);
                    return res.status(409).json({
                        success: false,
                        message: 'Campaign launch disclaimer must be acknowledged before launching.',
                        code: 'DISCLAIMER_NOT_ACKNOWLEDGED'
                    });
                }
            }
        } catch (legalError) {
            if (legalError.code === '42P01' || legalError.message?.includes('does not exist')) {
                logInfo('CampaignRoutes', `Legal tables not configured, skipping disclaimer check for campaign ${campaignId}`);
            } else {
                throw legalError;
            }
        }

        const campaign = await campaignService.launchCampaign(organization_id, campaignId);
        
        // Start the autodialer asynchronously (don't wait for it to complete)
        logInfo('CampaignRoutes', `Starting autodialer for organization ${organization_id} due to campaign launch`);
        autodialer.start(organization_id).then(async autodialerStarted => {
            if (autodialerStarted) {
                logInfo('CampaignRoutes', `Autodialer started successfully for organization ${organization_id}`);
            } else {
                logInfo('CampaignRoutes', `Autodialer was already running for organization ${organization_id}`);
            }
            // Refresh dial rate and max concurrent calls after campaign launch
            try {
                await autodialer.refreshDialRate(organization_id);
                await autodialer.refreshMaxConcurrentCalls(organization_id);
                logInfo('CampaignRoutes', `Dial rate and max concurrent calls refreshed after campaign launch for organization ${organization_id}`);
            } catch (refreshError) {
                logError('CampaignRoutes', `Error refreshing autodialer config after campaign launch`, refreshError);
            }
        }).catch(autodialerError => {
            logError('CampaignRoutes', `Failed to start autodialer for organization ${organization_id}`, autodialerError);
            // Don't fail the campaign launch if autodialer fails to start
        });
        
        // Respond immediately without waiting for autodialer
        res.json({
            success: true,
            message: 'Campaign launched successfully',
            campaign: campaign
        });
    } catch (error) {
        logError('CampaignRoutes', `Error launching campaign ${campaignId} for organization ${organization_id}`, error);
        
        if (error.message.includes('not found')) {
            res.status(404).json({
                success: false,
                message: 'Campaign not found'
            });
        } else {
            res.status(500).json({
                success: false,
                message: 'Failed to launch campaign',
                error: error.message
            });
        }
    }
});

// Pause campaign (admin only)
router.post('/:campaignId/pause', authenticateToken, requirePermission('campaigns:manage'), async (req, res) => {
    const organization_id = req.organization_id;
    const { campaignId } = req.params;

    if (!organization_id) {
        return res.status(400).json({ success: false, message: 'X-Organization-ID header is required.' });
    }

    try {
        const campaign = await campaignService.pauseCampaign(organization_id, campaignId);
        
        // Automatically stop the autodialer when campaign is paused
        logInfo('CampaignRoutes', `Stopping autodialer for organization ${organization_id} due to campaign pause`);
        try {
            const autodialerStopped = await autodialer.stop(organization_id);
            if (autodialerStopped) {
                logInfo('CampaignRoutes', `Autodialer stopped successfully for organization ${organization_id}`);
            } else {
                logInfo('CampaignRoutes', `Autodialer was already stopped for organization ${organization_id}`);
            }
            // Refresh dial rate and max concurrent calls after campaign pause
            try {
                await autodialer.refreshDialRate(organization_id);
                await autodialer.refreshMaxConcurrentCalls(organization_id);
                logInfo('CampaignRoutes', `Dial rate and max concurrent calls refreshed after campaign pause for organization ${organization_id}`);
            } catch (refreshError) {
                logError('CampaignRoutes', `Error refreshing autodialer config after campaign pause`, refreshError);
            }
        } catch (autodialerError) {
            logError('CampaignRoutes', `Failed to stop autodialer for organization ${organization_id}`, autodialerError);
            // Don't fail the campaign pause if autodialer fails to stop
        }
        
        res.json({
            success: true,
            message: 'Campaign paused successfully',
            campaign: campaign
        });
    } catch (error) {
        logError('CampaignRoutes', `Error pausing campaign ${campaignId} for organization ${organization_id}`, error);
        
        if (error.message.includes('not found')) {
            res.status(404).json({
                success: false,
                message: 'Campaign not found'
            });
        } else {
            res.status(500).json({
                success: false,
                message: 'Failed to pause campaign',
                error: error.message
            });
        }
    }
});

// Resume campaign (admin only)
router.post('/:campaignId/resume', authenticateToken, requirePermission('campaigns:manage'), async (req, res) => {
    const organization_id = req.organization_id;
    const { campaignId } = req.params;

    if (!organization_id) {
        return res.status(400).json({ success: false, message: 'X-Organization-ID header is required.' });
    }

    try {
        const campaign = await campaignService.resumeCampaign(organization_id, campaignId);
        
        // Start the autodialer asynchronously (don't wait for it to complete)
        logInfo('CampaignRoutes', `Starting autodialer for organization ${organization_id} due to campaign resume`);
        autodialer.start(organization_id).then(async autodialerStarted => {
            if (autodialerStarted) {
                logInfo('CampaignRoutes', `Autodialer started successfully for organization ${organization_id}`);
            } else {
                logInfo('CampaignRoutes', `Autodialer was already running for organization ${organization_id}`);
            }
            // Refresh dial rate and max concurrent calls after campaign resume
            try {
                await autodialer.refreshDialRate(organization_id);
                await autodialer.refreshMaxConcurrentCalls(organization_id);
                logInfo('CampaignRoutes', `Dial rate and max concurrent calls refreshed after campaign resume for organization ${organization_id}`);
            } catch (refreshError) {
                logError('CampaignRoutes', `Error refreshing autodialer config after campaign resume`, refreshError);
            }
        }).catch(autodialerError => {
            logError('CampaignRoutes', `Failed to start autodialer for organization ${organization_id}`, autodialerError);
            // Don't fail the campaign resume if autodialer fails to start
        });
        
        // Respond immediately without waiting for autodialer
        res.json({
            success: true,
            message: 'Campaign resumed successfully',
            campaign: campaign
        });
    } catch (error) {
        logError('CampaignRoutes', `Error resuming campaign ${campaignId} for organization ${organization_id}`, error);
        
        if (error.message.includes('not found')) {
            res.status(404).json({
                success: false,
                message: 'Campaign not found'
            });
        } else if (error.message.includes('Insufficient balance')) {
            // Return 400 for balance errors so frontend can display the message
            res.status(400).json({
                success: false,
                message: error.message
            });
        } else {
            res.status(500).json({
                success: false,
                message: 'Failed to resume campaign',
                error: error.message
            });
        }
    }
});

// Complete campaign (admin only)
router.post('/:campaignId/complete', authenticateToken, requirePermission('campaigns:manage'), async (req, res) => {
    const organization_id = req.organization_id;
    const { campaignId } = req.params;

    if (!organization_id) {
        return res.status(400).json({ success: false, message: 'X-Organization-ID header is required.' });
    }

    try {
        const campaign = await campaignService.completeCampaign(organization_id, campaignId);
        
        // Automatically stop the autodialer when campaign is completed
        logInfo('CampaignRoutes', `Stopping autodialer for organization ${organization_id} due to campaign completion`);
        try {
            const autodialerStopped = await autodialer.stop(organization_id);
            if (autodialerStopped) {
                logInfo('CampaignRoutes', `Autodialer stopped successfully for organization ${organization_id}`);
            } else {
                logInfo('CampaignRoutes', `Autodialer was already stopped for organization ${organization_id}`);
            }
            // Refresh dial rate and max concurrent calls after campaign completion
            try {
                await autodialer.refreshDialRate(organization_id);
                await autodialer.refreshMaxConcurrentCalls(organization_id);
                logInfo('CampaignRoutes', `Dial rate and max concurrent calls refreshed after campaign completion for organization ${organization_id}`);
            } catch (refreshError) {
                logError('CampaignRoutes', `Error refreshing autodialer config after campaign completion`, refreshError);
            }
        } catch (autodialerError) {
            logError('CampaignRoutes', `Failed to stop autodialer for organization ${organization_id}`, autodialerError);
            // Don't fail the campaign completion if autodialer fails to stop
        }
        
        res.json({
            success: true,
            message: 'Campaign completed successfully',
            campaign: campaign
        });
    } catch (error) {
        logError('CampaignRoutes', `Error completing campaign ${campaignId} for organization ${organization_id}`, error);
        
        if (error.message.includes('not found')) {
            res.status(404).json({
                success: false,
                message: 'Campaign not found'
            });
        } else {
            res.status(500).json({
                success: false,
                message: 'Failed to complete campaign',
                error: error.message
            });
        }
    }
});

// Get campaign statistics (admin only)
router.get('/:campaignId/stats', authenticateToken, requirePermission('campaigns:read'), async (req, res) => {
    const organization_id = req.organization_id;
    const { campaignId } = req.params;

    if (!organization_id) {
        return res.status(400).json({ success: false, message: 'X-Organization-ID header is required.' });
    }

    try {
        const stats = await campaignEngine.getCampaignStats(organization_id, campaignId);
        
        // Emit real-time update to all clients listening to this campaign
        campaignSocketEmitter.emitCampaignStats(campaignId, organization_id, stats);
        
        res.json({
            success: true,
            stats: stats
        });
    } catch (error) {
        logError('CampaignRoutes', `Error getting campaign stats ${campaignId} for organization ${organization_id}`, error);
        
        if (error.message.includes('not found')) {
            res.status(404).json({
                success: false,
                message: 'Campaign not found'
            });
        } else {
            res.status(500).json({
                success: false,
                message: 'Failed to get campaign statistics',
                error: error.message
            });
        }
    }
});

// Get campaign analytics (admin only)
router.get('/:campaignId/analytics', authenticateToken, requirePermission('campaigns:read'), async (req, res) => {
    const organization_id = req.organization_id;
    const { campaignId } = req.params;

    if (!organization_id) {
        return res.status(400).json({ success: false, message: 'X-Organization-ID header is required.' });
    }

    try {
        const filters = {
            startDate: req.query.start_date,
            endDate: req.query.end_date
        };

        const analytics = await campaignService.getCampaignAnalytics(organization_id, campaignId, filters);
        res.json({
            success: true,
            analytics: analytics
        });
    } catch (error) {
        logError('CampaignRoutes', `Error getting campaign analytics ${campaignId} for organization ${organization_id}`, error);
        
        if (error.message.includes('not found')) {
            res.status(404).json({
                success: false,
                message: 'Campaign not found'
            });
        } else {
            res.status(500).json({
                success: false,
                message: 'Failed to get campaign analytics',
                error: error.message
            });
        }
    }
});

// Get comprehensive campaign analytics with success rates and progress (admin only)
router.get('/:campaignId/analytics/comprehensive', authenticateToken, requirePermission('campaigns:read'), async (req, res) => {
    const organization_id = req.organization_id;
    const { campaignId } = req.params;

    if (!organization_id) {
        return res.status(400).json({ success: false, message: 'X-Organization-ID header is required.' });
    }

    try {
        const filters = {
            startDate: req.query.start_date,
            endDate: req.query.end_date
        };

        const comprehensiveAnalytics = await campaignService.getCampaignAnalyticsWithSuccessRate(organization_id, campaignId, filters);
        
        res.json({
            success: true,
            analytics: comprehensiveAnalytics
        });
    } catch (error) {
        logError('CampaignRoutes', `Error getting comprehensive campaign analytics ${campaignId} for organization ${organization_id}`, error);
        
        if (error.message.includes('not found')) {
            res.status(404).json({
                success: false,
                message: 'Campaign not found'
            });
        } else {
            res.status(500).json({
                success: false,
                message: 'Failed to get comprehensive campaign analytics',
                error: error.message
            });
        }
    }
});

// Get campaign progress metrics (admin only)
router.get('/:campaignId/progress', authenticateToken, requirePermission('campaigns:read'), async (req, res) => {
    const organization_id = req.organization_id;
    const { campaignId } = req.params;

    if (!organization_id) {
        return res.status(400).json({ success: false, message: 'X-Organization-ID header is required.' });
    }

    try {
        const progress = await campaignService.getCampaignProgress(organization_id, campaignId);
        
        // Emit real-time update to all clients listening to this campaign
        campaignSocketEmitter.emitCampaignProgress(campaignId, organization_id, progress);
        
        res.json({
            success: true,
            progress: progress
        });
    } catch (error) {
        logError('CampaignRoutes', `Error getting campaign progress ${campaignId} for organization ${organization_id}`, error);
        
        if (error.message.includes('not found')) {
            res.status(404).json({
                success: false,
                message: 'Campaign not found'
            });
        } else {
            res.status(500).json({
                success: false,
                message: 'Failed to get campaign progress',
                error: error.message
            });
        }
    }
});

// Manually trigger campaign analytics update (admin only)
router.post('/:campaignId/analytics/update', authenticateToken, requirePermission('campaigns:manage'), async (req, res) => {
    const organization_id = req.organization_id;
    const { campaignId } = req.params;

    if (!organization_id) {
        return res.status(400).json({ success: false, message: 'X-Organization-ID header is required.' });
    }

    try {
        const date = req.body.date || new Date().toISOString().split('T')[0];
        
        const success = await campaignService.updateCampaignAnalyticsWithSuccessRate(organization_id, campaignId, date);
        
        if (success) {
            res.json({
                success: true,
                message: 'Campaign analytics updated successfully',
                date: date
            });
        } else {
            res.status(500).json({
                success: false,
                message: 'Failed to update campaign analytics'
            });
        }
    } catch (error) {
        logError('CampaignRoutes', `Error updating campaign analytics ${campaignId} for organization ${organization_id}`, error);
        
        res.status(500).json({
            success: false,
            message: 'Failed to update campaign analytics',
            error: error.message
        });
    }
});

// Check concurrency limits (admin only)
router.get('/:campaignId/concurrency', authenticateToken, requirePermission('campaigns:read'), async (req, res) => {
    const organization_id = req.organization_id;
    const { campaignId } = req.params;

    if (!organization_id) {
        return res.status(400).json({ success: false, message: 'X-Organization-ID header is required.' });
    }

    try {
        const availability = await campaignEngine.canMakeCallForCampaign(organization_id, campaignId);
        
        if (!availability.canMakeCall) {
            res.status(429).json({
                success: false,
                message: availability.reason,
                limits: availability.limits
            });
        } else {
            res.json({
                success: true,
                message: 'Call can be made',
                limits: availability.limits
            });
        }
    } catch (error) {
        logError('CampaignRoutes', `Error checking concurrency for campaign ${campaignId}`, error);
        res.status(500).json({
            success: false,
            message: 'Failed to check concurrency limits',
            error: error.message
        });
    }
});

// Get all leads for a campaign (admin only)
router.get('/:campaignId/leads', authenticateToken, requirePermission('campaigns:read_leads'), async (req, res) => {
    const organization_id = req.organization_id;
    const { campaignId } = req.params;

    if (!organization_id) {
        return res.status(400).json({ success: false, message: 'X-Organization-ID header is required.' });
    }

    try {
        const leads = await campaignService.getCampaignLeads(organization_id, campaignId);
        
        res.json({
            success: true,
            leads: leads,
            count: leads.length
        });
    } catch (error) {
        logError('CampaignRoutes', `Error getting leads for campaign ${campaignId}`, error);
        res.status(500).json({
            success: false,
            message: 'Failed to get campaign leads',
            error: error.message
        });
    }
});

// Get next leads to call (admin only)
router.get('/:campaignId/next-leads', authenticateToken, requirePermission('campaigns:read_leads'), async (req, res) => {
    const organization_id = req.organization_id;
    const { campaignId } = req.params;

    if (!organization_id) {
        return res.status(400).json({ success: false, message: 'X-Organization-ID header is required.' });
    }

    try {
        const limit = parseInt(req.query.limit) || 10;
        const leads = await campaignEngine.getNextLeadsToCall(organization_id, campaignId, limit);
        
        res.json({
            success: true,
            leads: leads,
            count: leads.length
        });
    } catch (error) {
        logError('CampaignRoutes', `Error getting next leads for campaign ${campaignId}`, error);
        res.status(500).json({
            success: false,
            message: 'Failed to get next leads',
            error: error.message
        });
    }
});

// Apply disposition to lead (admin only)
router.post('/:campaignId/leads/:leadId/disposition', authenticateToken, requirePermission('campaigns:manage_leads'), async (req, res) => {
    const organization_id = req.organization_id;
    const { campaignId, leadId } = req.params;
    const { disposition_id, call_id } = req.body;

    if (!organization_id) {
        return res.status(400).json({ success: false, message: 'X-Organization-ID header is required.' });
    }

    if (!disposition_id) {
        return res.status(400).json({ success: false, message: 'disposition_id is required.' });
    }

    try {
        const lead = await campaignEngine.applyDisposition(organization_id, campaignId, leadId, disposition_id, call_id);
        
        res.json({
            success: true,
            message: 'Disposition applied successfully',
            lead: lead
        });
    } catch (error) {
        logError('CampaignRoutes', `Error applying disposition to lead ${leadId}`, error);
        
        if (error.message.includes('not found')) {
            res.status(404).json({
                success: false,
                message: 'Lead or disposition not found'
            });
        } else {
            res.status(500).json({
                success: false,
                message: 'Failed to apply disposition',
                error: error.message
            });
        }
    }
});

// Clear campaign cache (admin only) - useful when campaign settings are updated directly in database
router.post('/:campaignId/clear-cache', authenticateToken, requirePermission('campaigns:manage'), async (req, res) => {
    const organization_id = req.organization_id;
    const { campaignId } = req.params;

    if (!organization_id) {
        return res.status(400).json({ success: false, message: 'X-Organization-ID header is required.' });
    }

    try {
        // Clear cache for this specific campaign
        campaignEngine.clearCampaignCache(organization_id, campaignId);
        
        logInfo('CampaignRoutes', `Cache cleared for campaign ${campaignId} in organization ${organization_id}`);
        
        res.json({
            success: true,
            message: 'Campaign cache cleared successfully'
        });
    } catch (error) {
        logError('CampaignRoutes', `Error clearing cache for campaign ${campaignId}`, error);
        res.status(500).json({
            success: false,
            message: 'Failed to clear campaign cache',
            error: error.message
        });
    }
});

// Get minimum balance requirement for campaigns
router.get('/minimum-balance', authenticateToken, async (req, res) => {
    try {
        const minimumBalance = campaignService.getMinimumCampaignBalance();
        res.json({
            success: true,
            minimumBalance: minimumBalance,
            message: `Minimum balance of $${minimumBalance.toFixed(2)} required to start campaigns`
        });
    } catch (error) {
        logError('CampaignRoutes', 'Error getting minimum balance requirement', error);
        res.status(500).json({
            success: false,
            message: 'Failed to get minimum balance requirement',
            error: error.message
        });
    }
});

// Upload leads to a specific campaign (admin only)
router.post('/:campaignId/leads', authenticateToken, requirePermission('campaigns:manage'), async (req, res) => {
    const organization_id = req.organization_id;
    const { campaignId } = req.params;

    if (!organization_id) {
        return res.status(400).json({ success: false, message: 'X-Organization-ID header is required.' });
    }

    if (!campaignId) {
        return res.status(400).json({ success: false, message: 'Campaign ID is required.' });
    }

    try {
        // Validate request body
        if (!req.body || !req.body.leads) {
            return res.status(400).json({
                success: false,
                message: 'Request body must contain a "leads" array.'
            });
        }

        if (!Array.isArray(req.body.leads)) {
            return res.status(400).json({
                success: false,
                message: 'Leads must be an array.'
            });
        }

        if (req.body.leads.length === 0) {
            return res.status(400).json({
                success: false,
                message: 'At least one lead is required.'
            });
        }

        // Verify that the campaign exists and belongs to this organization
        const campaign = await campaignService.getCampaign(organization_id, campaignId);
        
        if (campaign.status !== 'draft') {
            const statusMessage = campaign.status === 'completed' || campaign.status === 'cancelled'
                ? `Cannot upload leads to a ${campaign.status} campaign.`
                : `Cannot upload leads to a ${campaign.status} campaign.`;
            
            return res.status(400).json({
                success: false,
                message: `${statusMessage} Lead uploads are only allowed for campaigns in draft status.`
            });
        }

        // Transform frontend JSON format to colon-separated format expected by storeLeadsInSupabase
        // Frontend format: { name, phone_number, email, company, address, notes }
        // Expected format: "full_name:phone_number:credit_score:email_address:property_address:annual_income"
        const transformedLeads = req.body.leads
            .map((lead, index) => {
                // Validate required field: phone_number
                if (!lead.phone_number) {
                    logDebug('CampaignRoutes', `Skipping lead at index ${index}: missing phone_number`);
                    return null;
                }

                // Clean phone number: preserve leading +, remove all other non-digits
                let cleanedPhone = lead.phone_number.trim();
                const hasLeadingPlus = cleanedPhone.startsWith('+');
                cleanedPhone = cleanedPhone.replace(/\D/g, ''); // Remove all non-digits
                if (hasLeadingPlus && cleanedPhone.length > 0) {
                    cleanedPhone = '+' + cleanedPhone; // Re-add leading + if it was there
                }

                // Validate cleaned phone number
                if (!cleanedPhone || cleanedPhone.length < 10 || !/^\+?\d+$/.test(cleanedPhone)) {
                    logDebug('CampaignRoutes', `Skipping lead at index ${index}: invalid phone number after cleaning: ${lead.phone_number} -> ${cleanedPhone}`);
                    return null;
                }

                // Auto-generate name from phone number if not provided
                // IMPORTANT: Replace colons with spaces to prevent breaking the colon-separated format
                const full_name = (lead.name && lead.name.trim() ? lead.name.trim() : `Lead ${cleanedPhone}`).replace(/:/g, ' ');
                const credit_score = 'NO_CREDIT'; // Default since frontend doesn't provide this
                const email_address = (lead.email && lead.email.trim() ? lead.email.trim() : 'NO_EMAIL').replace(/:/g, ' ');
                const property_address = (lead.address && lead.address.trim() ? lead.address.trim() : 'NO_ADDRESS').replace(/:/g, ' ');
                const annual_income = 'NO_INCOME'; // Default since frontend doesn't provide this

                // Return colon-separated format
                return `${full_name}:${cleanedPhone}:${credit_score}:${email_address}:${property_address}:${annual_income}`;
            })
            .filter(lead => lead !== null); // Remove null entries (skipped leads)

        logInfo('CampaignRoutes', `Uploading ${transformedLeads.length} leads to campaign ${campaignId}`, {
            organization_id,
            campaign_id: campaignId,
            lead_count: transformedLeads.length,
            user_id: req.user?.id
        });

        // Store leads using the existing function
        const insertedLeads = await storeLeadsInSupabase(transformedLeads, organization_id, campaignId);

        logInfo('CampaignRoutes', `Successfully uploaded ${insertedLeads.length} leads to campaign ${campaignId}`);

        res.status(201).json({
            success: true,
            message: `Successfully uploaded ${insertedLeads.length} leads to campaign "${campaign.name}".`,
            campaign: {
                id: campaign.id,
                name: campaign.name,
                status: campaign.status
            },
            leads: {
                uploaded: insertedLeads.length,
                total: transformedLeads.length
            }
        });

    } catch (error) {
        logError('CampaignRoutes', `Error uploading leads to campaign ${campaignId}`, error);
        
        if (error.message.includes('not found')) {
            return res.status(404).json({
                success: false,
                message: 'Campaign not found or does not belong to this organization.'
            });
        }

        if (error.message.includes('missing required fields') || 
            error.message.includes('Invalid phone number format')) {
            return res.status(400).json({
                success: false,
                message: error.message
            });
        }

        res.status(500).json({
            success: false,
            message: 'Failed to upload leads to campaign.',
            error: error.message
        });
    }
});

// Estimate campaign cost based on lead count
router.post('/estimate-cost', authenticateToken, async (req, res) => {
    try {
        const { leadCount } = req.body;
        
        if (!leadCount || typeof leadCount !== 'number' || leadCount < 0) {
            return res.status(400).json({
                success: false,
                error: 'Valid lead count is required'
            });
        }

        // Cost per call in dollars
        const costPerCall = 0.13;
        
        // Calculate estimated cost
        const estimatedCost = leadCount * costPerCall;
        
        logDebug('CampaignRoutes', `Cost estimation: ${leadCount} leads × $${costPerCall}/call = $${estimatedCost.toFixed(2)}`);
        
        res.json({
            success: true,
            estimatedCost: parseFloat(estimatedCost.toFixed(2)),
            costPerCall,
            totalLeads: leadCount,
            breakdown: {
                leads: leadCount,
                costPerCallDollars: costPerCall,
                totalCostDollars: parseFloat(estimatedCost.toFixed(2))
            }
        });
        
    } catch (error) {
        logError('CampaignRoutes', 'Error estimating campaign cost', error);
        res.status(500).json({
            success: false,
            error: 'Failed to estimate campaign cost',
            message: error.message
        });
    }
});

// Get SuperCharge configuration for a campaign
router.get('/:campaignId/supercharge', authenticateToken, requirePermission('campaigns:read'), async (req, res) => {
    try {
        const { campaignId } = req.params;
        const organizationId = req.user.organization_id;

        const { data: campaign, error } = await supabase
            .from('campaigns')
            .select('id, name, sms_on_voicemail_enabled, sms_template, sms_ai_instructions')
            .eq('id', campaignId)
            .eq('organization_id', organizationId)
            .single();

        if (error || !campaign) {
            return res.status(404).json({
                success: false,
                error: 'Campaign not found'
            });
        }

        res.json({
            success: true,
            data: campaign
        });

    } catch (error) {
        logError('CampaignRoutes', 'Error fetching supercharge config', error);
        res.status(500).json({
            success: false,
            error: 'Failed to fetch supercharge configuration',
            message: error.message
        });
    }
});

// Generate SuperCharge SMS preview
router.post('/supercharge/preview', authenticateToken, async (req, res) => {
    try {
        const { campaign_name, ai_instructions } = req.body;

        if (!campaign_name || !ai_instructions) {
            return res.status(400).json({
                success: false,
                error: 'campaign_name and ai_instructions are required'
            });
        }

        const SuperChargeSMSService = (await import('../../../domains/texting/services/SuperChargeSMSService.js')).default;

        // Generate a preview SMS using AI (service is a singleton instance)
        const previewSms = await SuperChargeSMSService.generateAISMS({
            campaign_name,
            ai_instructions,
        });

        res.json({
            success: true,
            preview: previewSms
        });

    } catch (error) {
        logError('CampaignRoutes', 'Error generating supercharge preview', error);
        res.status(500).json({
            success: false,
            error: 'Failed to generate preview',
            message: error.message
        });
    }
});

// Update SuperCharge configuration for a campaign
router.put('/:campaignId/supercharge', authenticateToken, requirePermission('campaigns:update'), async (req, res) => {
    try {
        const { campaignId } = req.params;
        const organizationId = req.user.organization_id;
        const { sms_on_voicemail_enabled, sms_template, sms_ai_instructions, sms_generation_mode } = req.body;

        // Verify campaign belongs to organization
        const { data: campaign, error: fetchError } = await supabase
            .from('campaigns')
            .select('id, name')
            .eq('id', campaignId)
            .eq('organization_id', organizationId)
            .single();

        if (fetchError || !campaign) {
            return res.status(404).json({
                success: false,
                error: 'Campaign not found'
            });
        }

        // Build update object
        const updateData = {};
        
        if (typeof sms_on_voicemail_enabled === 'boolean') {
            updateData.sms_on_voicemail_enabled = sms_on_voicemail_enabled;
        }
        
        if (sms_template !== undefined) {
            updateData.sms_template = sms_template;
        }
        
        if (sms_ai_instructions !== undefined) {
            updateData.sms_ai_instructions = sms_ai_instructions;
        }

        if (sms_generation_mode !== undefined) {
            updateData.sms_generation_mode = sms_generation_mode;
        }

        // Update campaign
        const { data: updatedCampaign, error: updateError } = await supabase
            .from('campaigns')
            .update(updateData)
            .eq('id', campaignId)
            .eq('organization_id', organizationId)
            .select('id, name, sms_on_voicemail_enabled, sms_template, sms_ai_instructions, sms_generation_mode')
            .single();

        if (updateError) {
            throw updateError;
        }

        logInfo('CampaignRoutes', `SuperCharge config updated for campaign ${campaignId}: enabled=${sms_on_voicemail_enabled}, mode=${sms_generation_mode}`);

        res.json({
            success: true,
            data: updatedCampaign,
            message: 'SuperCharge configuration updated successfully'
        });

    } catch (error) {
        logError('CampaignRoutes', 'Error updating supercharge config', error);
        res.status(500).json({
            success: false,
            error: 'Failed to update supercharge configuration',
            message: error.message
        });
    }
});

export default router;