import express from 'express';
import multer from 'multer';
import { createClient } from '@supabase/supabase-js';
import { authenticateToken, requireMasterAdmin, requirePromptEngineer } from '../../../shared/middleware/auth.js';
import AdminCampaignService from '../services/AdminCampaignService.js';
import AILeadParsingService from '../../../shared/services/AILeadParsingService.js';
import promptManagementService from '../../organizations/services/PromptManagementService.js';
import { INDUSTRY_TEMPLATES } from '../../../../config/industryTemplates.js';
import { getTwilioClientForOrganization, getMatchingDID } from '../../telephony/services/dids.js';
import callTracker from '../../telephony/services/transfers.js';
import campaignMessagingService from '../../campaigns/services/CampaignMessagingService.js';

const router = express.Router();
const campaignService = new AdminCampaignService();
const aiParsingService = new AILeadParsingService();

// Create Supabase client for campaign prompt operations
const supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, {
  auth: {
    autoRefreshToken: false,
    persistSession: false
  }
});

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

// ==================== PROMPT MANAGEMENT ENDPOINTS ====================

// GET /api/v1/admin/campaigns/:campaignId/prompt - Retrieve current prompt for a campaign
router.get('/:campaignId/prompt', authenticateToken, requirePromptEngineer, async (req, res) => {
  try {
    const { campaignId } = req.params;

    // First, get the campaign to verify it exists and get the organization_id and prompt_id
    const { data: campaign, error: campaignError } = await supabase
      .from('campaigns')
      .select(`
        id,
        organization_id,
        name,
        description,
        voice_config,
        prompt_id,
        organizations!inner(id, name, industry)
      `)
      .eq('id', campaignId)
      .single();

    if (campaignError || !campaign) {
      return res.status(404).json({
        success: false,
        error: 'Campaign not found'
      });
    }

    // Get the prompt using the prompt_id foreign key relationship
    let prompt = null;
    
    if (campaign.prompt_id) {
      // Use direct ID lookup instead of naming convention
      const { data: promptData } = await supabase
        .from('organization_prompts')
        .select('*')
        .eq('id', campaign.prompt_id)
        .single();
      
      prompt = promptData;
    } else {
      // Legacy fallback: try naming convention if prompt_id not set
      console.warn(`[Campaign Prompt] Campaign ${campaignId} has no prompt_id - using legacy naming convention`);
      prompt = await promptManagementService.getActivePrompt(campaign.organization_id, `campaign_${campaignId}`);
    }

    res.json({
      success: true,
      prompt: prompt ? {
        id: prompt.id,
        prompt_name: prompt.prompt_name,
        prompt_content: prompt.prompt_content || prompt.prompt, // Handle both field names
        prompt_type: prompt.prompt_type,
        agent_type: prompt.agent_type,
        template_variables: prompt.template_variables,
        is_active: prompt.is_active,
        prompt_injections_enabled: prompt.prompt_injections_enabled ?? true, // Default to true only if null/undefined
        created_at: prompt.created_at,
        updated_at: prompt.updated_at
      } : null,
      voice_config: campaign.voice_config || null,
      campaign: {
        id: campaign.id,
        name: campaign.name,
        description: campaign.description,
        organization: campaign.organizations
      }
    });
  } catch (error) {
    console.error('Error retrieving campaign prompt:', error);
    res.status(500).json({ 
      success: false,
      error: 'Failed to retrieve campaign prompt' 
    });
  }
});

// POST /api/v1/admin/campaigns/:campaignId/prompt - Create/update prompt for a campaign
router.post('/:campaignId/prompt', authenticateToken, requirePromptEngineer, async (req, res) => {
  try {
    const { campaignId } = req.params;
    const { 
      prompt_content, 
      prompt_type = 'outbound', 
      agent_type = 'sales',
      template_variables = {},
      voice_config = null,
      prompt_injections_enabled = true
    } = req.body;

    if (!prompt_content) {
      return res.status(400).json({
        success: false,
        error: 'prompt_content is required'
      });
    }

    // First, get the campaign to verify it exists and get the organization_id and prompt_id
    const { data: campaign, error: campaignError } = await supabase
      .from('campaigns')
      .select(`
        id,
        organization_id,
        name,
        prompt_id,
        organizations!inner(id, name, industry)
      `)
      .eq('id', campaignId)
      .single();

    if (campaignError || !campaign) {
      return res.status(404).json({
        success: false,
        error: 'Campaign not found'
      });
    }

    let promptResult;
    
    if (campaign.prompt_id) {
      // Update existing prompt using direct ID lookup
      const { data: updatedPrompt, error: updateError } = await supabase
        .from('organization_prompts')
        .update({
          prompt_content,
          prompt_type,
          agent_type,
          template_variables,
          prompt_injections_enabled,
          is_active: true,
          updated_at: new Date().toISOString()
        })
        .eq('id', campaign.prompt_id)
        .select()
        .single();
      
      if (updateError) {
        throw new Error(`Failed to update prompt: ${updateError.message}`);
      }
      
      promptResult = updatedPrompt;
    } else {
      // Create new prompt and link it to the campaign
      const promptName = `campaign_${campaignId}`;
      
      const { data: newPrompt, error: createError } = await supabase
        .from('organization_prompts')
        .insert({
          organization_id: campaign.organization_id,
          prompt_name: promptName,
          prompt_content,
          prompt_type,
          agent_type,
          template_variables,
          prompt_injections_enabled,
          is_active: true
        })
        .select()
        .single();
      
      if (createError) {
        throw new Error(`Failed to create prompt: ${createError.message}`);
      }
      
      promptResult = newPrompt;
      
      // Link the new prompt to the campaign
      const { error: linkError } = await supabase
        .from('campaigns')
        .update({ prompt_id: newPrompt.id })
        .eq('id', campaignId);
      
      if (linkError) {
        console.error(`[Campaign Prompt] Failed to link prompt ${newPrompt.id} to campaign ${campaignId}:`, linkError);
      }
    }

    // Update campaign with voice_config and configuration_status
    const campaignUpdates = {
      configuration_status: 'draft',
      last_configured_by: req.user.id,
      ...(voice_config && { voice_config })
    };
    
    const { error: campaignUpdateError } = await supabase
      .from('campaigns')
      .update(campaignUpdates)
      .eq('id', campaignId);
    
    if (campaignUpdateError) {
      console.error('Error updating campaign:', campaignUpdateError);
      // Don't fail the whole operation, just log the error
    }

    // NOTE: We do NOT set agent_configured=true here (on save draft)
    // agent_configured is only set to true when PE publishes (POST /publish endpoint)
    // This allows intermediate "configuration in progress" state

    res.json({
      success: true,
      message: campaign.prompt_id ? 'Prompt updated successfully' : 'Prompt created successfully',
      prompt: {
        id: promptResult.id,
        prompt_name: promptResult.prompt_name,
        prompt_content: promptResult.prompt_content || promptResult.prompt,
        prompt_type: promptResult.prompt_type,
        agent_type: promptResult.agent_type,
        template_variables: promptResult.template_variables,
        is_active: promptResult.is_active,
        created_at: promptResult.created_at,
        updated_at: promptResult.updated_at
      },
      campaign: {
        id: campaign.id,
        name: campaign.name,
        organization: campaign.organizations
      }
    });
  } catch (error) {
    console.error('Error saving campaign prompt:', error);
    res.status(500).json({ 
      success: false,
      error: 'Failed to save campaign prompt' 
    });
  }
});

// PATCH /api/v1/admin/campaigns/:campaignId/progress - Update campaign progress flags
router.patch('/:campaignId/progress', authenticateToken, requirePromptEngineer, async (req, res) => {
  try {
    const { campaignId } = req.params;
    const { agent_configured, agent_tested, ready_for_launch } = req.body;

    // Validate that at least one progress field is provided
    if (agent_configured === undefined && agent_tested === undefined && ready_for_launch === undefined) {
      return res.status(400).json({
        success: false,
        error: 'At least one progress field (agent_configured, agent_tested, ready_for_launch) is required'
      });
    }

    const result = await campaignService.updateCampaignProgress(
      campaignId, 
      { agent_configured, agent_tested, ready_for_launch },
      req.user.id
    );

    res.json({
      success: true,
      message: 'Campaign progress updated successfully',
      campaign: {
        id: result.id,
        name: result.name,
        agent_configured: result.agent_configured,
        agent_tested: result.agent_tested,
        ready_for_launch: result.ready_for_launch,
        setup_progress: result.setup_progress,
        configuration_completed_at: result.configuration_completed_at,
        testing_completed_at: result.testing_completed_at,
        updated_at: result.updated_at,
        organization: result.organizations
      }
    });
  } catch (error) {
    console.error('Error updating campaign progress:', error);
    res.status(500).json({ 
      success: false,
      error: 'Failed to update campaign progress' 
    });
  }
});

// POST /api/v1/admin/campaigns/:campaignId/publish - Mark configuration as ready for customer testing
router.post('/:campaignId/publish', authenticateToken, requirePromptEngineer, async (req, res) => {
  console.log('🔵 [PUBLISH] Endpoint hit! CampaignId:', req.params.campaignId, 'User:', req.user?.email);
  try {
    const { campaignId } = req.params;
    const { notes } = req.body;
    console.log('🔵 [PUBLISH] Request body:', { notes });

    // Verify campaign exists (use service role to bypass RLS for admin operations)
    const { data: campaign, error: campaignError } = await supabase
      .from('campaigns')
      .select('id, name, organization_id, agent_configured, organizations(id, name)')
      .eq('id', campaignId)
      .single();

    console.log('🔵 [PUBLISH] Campaign query result:', { campaign, campaignError });

    if (campaignError || !campaign) {
      console.error('🔴 [PUBLISH] Campaign not found. Error:', campaignError);
      return res.status(404).json({
        success: false,
        error: 'Campaign not found',
        details: campaignError?.message || 'No campaign data returned'
      });
    }

    // Check if prompt exists before publishing
    const promptName = `campaign_${campaignId}`;
    const existingPrompt = await promptManagementService.getPrompt(campaign.organization_id, promptName);
    
    if (!existingPrompt) {
      return res.status(400).json({
        success: false,
        error: 'Campaign must have a saved prompt before publishing. Please save your configuration first.'
      });
    }

    // Mark campaign as configured (step 2 complete) and ready for customer testing
    // agent_configured=true: Shows step 2 complete, enables step 3 testing
    // agent_tested remains false until customer actually tests
    // NOTE: Despite the confusing name "agent_tested", we only set it after customer tests,
    // not when PE publishes. This allows proper workflow progression.
    await campaignService.updateCampaignProgress(
      campaignId,
      { 
        agent_configured: true,
        configuration_status: 'published',
        published_at: new Date().toISOString()
      },
      req.user.id
    );

    // Send notification message to customer via campaign messaging system
    try {
      await campaignMessagingService.createMessage(
        campaignId,
        req.user.id,
        'prompt_engineer',
        `Your AI agent for campaign "${campaign.name}" has been configured and is ready for testing.${notes ? '\n\nNotes: ' + notes : ''}`
      );
    } catch (messageError) {
      console.error('Error sending publish notification to customer:', messageError);
      // Don't fail the whole operation if messaging fails
    }

    res.json({
      success: true,
      message: 'Campaign published successfully - customer can now test the agent',
      notification: {
        recipient: campaign.organizations?.name || 'customer',
        campaignName: campaign.name
      }
    });
  } catch (error) {
    console.error('Error publishing campaign:', error);
    res.status(500).json({ 
      success: false,
      error: 'Failed to publish campaign' 
    });
  }
});

// GET /api/v1/admin/prompt-templates/:industry - Get industry-specific prompt templates
router.get('/prompt-templates/:industry', authenticateToken, requirePromptEngineer, async (req, res) => {
  try {
    const { industry } = req.params;

    // Check if the industry template exists
    const template = INDUSTRY_TEMPLATES[industry];
    
    if (!template) {
      const availableIndustries = Object.keys(INDUSTRY_TEMPLATES);
      return res.status(404).json({
        success: false,
        error: `Industry template '${industry}' not found`,
        available_industries: availableIndustries
      });
    }

    // Structure the response to provide useful template data
    const templateData = {
      industry: industry,
      name: template.name,
      personality: template.personality,
      greetings: template.greetings,
      common_faqs: template.commonFAQs || [],
      transfer_rules: template.transferRules || [],
      compliance: template.compliance || {},
      ui_hints: template.uiHints || {},
      // Generate a base prompt template that can be customized
      base_prompt_template: generateBasePromptTemplate(template),
      template_variables: extractTemplateVariables(template)
    };

    res.json({
      success: true,
      template: templateData,
      available_industries: Object.keys(INDUSTRY_TEMPLATES)
    });
  } catch (error) {
    console.error('Error retrieving industry template:', error);
    res.status(500).json({ 
      success: false,
      error: 'Failed to retrieve industry template' 
    });
  }
});

// Helper function to generate a base prompt template from industry config
function generateBasePromptTemplate(template) {
  const { personality, greetings, commonFAQs, transferRules, compliance } = template;
  
  let promptTemplate = `You are an AI assistant for [COMPANY_NAME], specializing in ${template.name.toLowerCase()} services.\n\n`;
  
  // Add personality traits
  if (personality) {
    promptTemplate += `PERSONALITY TRAITS:\n`;
    promptTemplate += `- Tone: ${personality.tone}\n`;
    promptTemplate += `- Formality: ${personality.formality}\n`;
    promptTemplate += `- Enthusiasm: ${personality.enthusiasm}\n`;
    promptTemplate += `- Helpfulness: ${personality.helpfulness}\n`;
    promptTemplate += `- Patience: ${personality.patience}\n\n`;
  }
  
  // Add primary greeting
  if (greetings?.primary) {
    promptTemplate += `GREETING:\n${greetings.primary}\n\n`;
  }
  
  // Add common FAQs
  if (commonFAQs && commonFAQs.length > 0) {
    promptTemplate += `COMMON QUESTIONS TO HANDLE:\n`;
    commonFAQs.slice(0, 5).forEach((faq, index) => {
      promptTemplate += `${index + 1}. ${faq.question}\n   Answer: ${faq.answer}\n\n`;
    });
  }
  
  // Add transfer rules
  if (transferRules && transferRules.length > 0) {
    promptTemplate += `TRANSFER SCENARIOS:\n`;
    transferRules.slice(0, 3).forEach((rule, index) => {
      promptTemplate += `- ${rule.trigger}: ${rule.greeting}\n`;
    });
    promptTemplate += `\n`;
  }
  
  // Add compliance notes
  if (compliance && Object.keys(compliance).length > 0) {
    promptTemplate += `COMPLIANCE REQUIREMENTS:\n`;
    Object.entries(compliance).forEach(([key, value]) => {
      promptTemplate += `- ${key}: ${value}\n`;
    });
    promptTemplate += `\n`;
  }
  
  promptTemplate += `INSTRUCTIONS:\n`;
  promptTemplate += `- Always be helpful and professional\n`;
  promptTemplate += `- Follow the personality traits outlined above\n`;
  promptTemplate += `- Use the provided greetings and responses as a guide\n`;
  promptTemplate += `- Transfer calls when appropriate based on the scenarios listed\n`;
  promptTemplate += `- Ensure compliance with all requirements\n`;
  promptTemplate += `- Customize this template for the specific campaign needs\n`;
  
  return promptTemplate;
}

// Helper function to extract template variables from industry config
function extractTemplateVariables(template) {
  const variables = new Set();
  
  // Extract variables from greetings
  if (template.greetings) {
    Object.values(template.greetings).forEach(greeting => {
      const matches = greeting.match(/\[([^\]]+)\]/g);
      if (matches) {
        matches.forEach(match => {
          variables.add(match.slice(1, -1)); // Remove brackets
        });
      }
    });
  }
  
  // Extract variables from FAQs
  if (template.commonFAQs) {
    template.commonFAQs.forEach(faq => {
      const matches = faq.answer.match(/\[([^\]]+)\]/g);
      if (matches) {
        matches.forEach(match => {
          variables.add(match.slice(1, -1));
        });
      }
    });
  }
  
  // Add common variables
  variables.add('COMPANY_NAME');
  variables.add('AGENT_NAME');
  variables.add('BUSINESS_HOURS');
  
  // Add industry-specific suggested fields
  if (template.uiHints?.suggestedFields) {
    template.uiHints.suggestedFields.forEach(field => {
      variables.add(field.toUpperCase());
    });
  }
  
  return Array.from(variables).sort();
}

// Test call endpoint - allows prompt engineers and customers (once PE publishes)
router.post('/:campaignId/test-call', authenticateToken, async (req, res) => {
  try {
    const { campaignId } = req.params;
    const { phone_number } = req.body;

    if (!phone_number) {
      return res.status(400).json({
        success: false,
        error: 'phone_number is required'
      });
    }

    // Get campaign and its organization including voice_config, agent_tested status, and campaign_agent_id
    const { data: campaign, error: campaignError } = await supabase
      .from('campaigns')
      .select(`
        id,
        name,
        description,
        organization_id,
        voice_config,
        agent_tested,
        campaign_agent_id,
        organizations!inner(id, name, industry)
      `)
      .eq('id', campaignId)
      .single();

    if (campaignError || !campaign) {
      return res.status(404).json({
        success: false,
        error: 'Campaign not found'
      });
    }

    // Authorization: Allow admins, prompt engineers, org admins, or customers (if agent is published OR using saved agent)
    const isMasterAdmin = req.user.email === 'zoomvoice@clearvoice.ai';
    const isPromptEngineer = req.user.system_role === 'prompt_engineer' || isMasterAdmin;
    
    // Check if user has organization_admin role in this organization
    // NOTE: organization_admin is an ORG-SCOPED role stored in user_roles table, NOT a system_role
    const { data: orgAdminRoles } = await supabase
      .from('user_roles')
      .select(`
        roles!inner(
          slug
        )
      `)
      .eq('user_id', req.user.id)
      .eq('organization_id', campaign.organization_id)
      .eq('is_active', true)
      .in('roles.slug', ['organization_admin', 'org_admin']);
    
    const isOrgAdmin = orgAdminRoles && orgAdminRoles.length > 0;
    
    // Check if user belongs to the campaign's organization (may have multiple roles)
    const { data: userRoles } = await supabase
      .from('user_roles')
      .select('organization_id')
      .eq('user_id', req.user.id)
      .eq('organization_id', campaign.organization_id);
    
    const isCustomer = userRoles && userRoles.length > 0;
    const agentPublished = campaign.agent_tested === true;
    const usingSavedAgent = !!campaign.campaign_agent_id; // Using saved agent from library

    console.log(`[TestCall] Authorization check:`, {
      user: {
        id: req.user.id,
        email: req.user.email,
        system_role: req.user.system_role
      },
      campaign: {
        id: campaign.id,
        organization_id: campaign.organization_id,
        agent_tested: campaign.agent_tested,
        campaign_agent_id: campaign.campaign_agent_id
      },
      checks: {
        isMasterAdmin,
        isPromptEngineer,
        isOrgAdmin,
        isCustomer,
        agentPublished,
        usingSavedAgent,
        userRolesCount: userRoles?.length || 0
      }
    });

    // Allow if: admin/PE/org admin OR (customer AND (agent published OR using saved agent from library))
    if (!isMasterAdmin && !isPromptEngineer && !isOrgAdmin && (!isCustomer || (!agentPublished && !usingSavedAgent))) {
      return res.status(403).json({
        success: false,
        error: 'Forbidden: Only admins, prompt engineers, or customers (using published or saved agents) can test campaigns'
      });
    }

    // Get the campaign's configured prompt
    const prompt = await promptManagementService.getActivePrompt(campaign.organization_id, `campaign_${campaignId}`);
    
    if (!prompt) {
      return res.status(400).json({
        success: false,
        error: 'Campaign prompt must be configured before testing'
      });
    }

    // Import ultravox service dynamically
    const { createUltravoxCall } = await import('../../telephony/services/ultravox.js');

    // Get voice from campaign config or use default
    const voiceConfig = campaign.voice_config || {};
    const agentVoice = voiceConfig.voice_id || voiceConfig.voice_name || 'Conversationalist-English';

    console.log(`[TestCall] Using voice configuration:`, voiceConfig);

    // Create test call configuration
    const testCallDetails = {
      call_type: 'manual', // Use manual call type for test calls
      organization_id: campaign.organization_id,
      called_number: phone_number,
      prompt_content: prompt.prompt_content || prompt.prompt,
      lead: {
        id: 'test_lead',
        full_name: 'Test Lead',
        phone_number: phone_number,
        organization_id: campaign.organization_id
      },
      agent: {
        agent_id: 'test_agent',
        agent_name: 'Test Agent',
        agent_role: 'sales',
        organization_id: campaign.organization_id,
        voice: agentVoice
      }
    };

    console.log(`[TestCall] Initiating test call for campaign ${campaignId} to ${phone_number}`);

    // Create the Ultravox call first (test calls skip AMD - we know a human is answering)
    let callResult;
    try {
      callResult = await createUltravoxCall(testCallDetails);
      
      // Validate the Ultravox response
      if (!callResult || !callResult.callId || !callResult.joinUrl) {
        console.error('[TestCall] ❌ ULTRAVOX CALL CREATION FAILED: Invalid response from Ultravox', {
          hasCallResult: !!callResult,
          hasCallId: !!callResult?.callId,
          hasJoinUrl: !!callResult?.joinUrl,
          callResult: callResult
        });
        throw new Error('Ultravox call creation returned invalid data (missing callId or joinUrl)');
      }
      
      console.log('[TestCall] ✅ Ultravox call created successfully:', {
        callId: callResult.callId,
        hasJoinUrl: !!callResult.joinUrl,
        campaignId: campaignId
      });
    } catch (ultravoxError) {
      console.error('[TestCall] ❌ ULTRAVOX CALL CREATION ERROR:', {
        error: ultravoxError.message,
        stack: ultravoxError.stack,
        campaignId: campaignId,
        organizationId: campaign.organization_id,
        phone_number: phone_number
      });
      
      return res.status(500).json({
        success: false,
        error: 'Failed to create AI call session',
        details: ultravoxError.message
      });
    }

    // Now make the actual Twilio call using TwiML App (like Mike Morse)
    try {
      // Get a DID for this organization
      console.log('[TestCall] 🔍 Looking up DID for test call:', {
        phone_number: phone_number,
        organization_id: campaign.organization_id
      });
      
      const fromDID = await getMatchingDID(phone_number, campaign.organization_id);
      
      console.log('[TestCall] 🔍 DID lookup result:', {
        fromDID: fromDID,
        organization_id: campaign.organization_id,
        found: !!fromDID
      });
      
      if (!fromDID) {
        // Debug: Check what phone numbers exist for this org
        const { data: orgPhones, error: phoneErr } = await supabase
          .from('phone_numbers')
          .select('phone_number, area_code, is_active, status, organization_id')
          .eq('organization_id', campaign.organization_id);
        
        console.log('[TestCall] ❌ No DID found. Debug - Phone numbers for this org:', {
          organization_id: campaign.organization_id,
          phoneError: phoneErr?.message,
          phoneCount: orgPhones?.length || 0,
          phones: orgPhones?.map(p => ({
            number: p.phone_number,
            area_code: p.area_code,
            is_active: p.is_active,
            status: p.status
          }))
        });
        
        throw new Error('No suitable DID found for this organization. Please configure phone numbers in the system.');
      }

      // Get organization's TwiML App SID
      const { data: orgData, error: orgError } = await supabase
        .from('organizations')
        .select('twiml_app_sid')
        .eq('id', campaign.organization_id)
        .single();

      if (orgError || !orgData?.twiml_app_sid) {
        throw new Error('Organization TwiML App SID not configured. Please contact support.');
      }

      // Get Twilio client for this organization
      const twilioClient = await getTwilioClientForOrganization(campaign.organization_id);
      
      if (!twilioClient) {
        throw new Error('Twilio client not available for this organization.');
      }

      // Create temp call details BEFORE Twilio call (race condition fix)
      const tempCallDetails = {
        organization_id: campaign.organization_id,
        ultravox_call_id: callResult.callId,
        from_did: fromDID,
        to_number: phone_number,
        campaign_id: campaignId,
        transfer_mode: 'softphone',
        transfer_number: null,
        expires_at: new Date(Date.now() + 30 * 60 * 1000).toISOString() // 30 minutes
      };
      
      const { data: tempRecord, error: tempError } = await supabase
        .from('temp_call_details')
        .insert(tempCallDetails)
        .select('id')
        .single();
      
      if (tempError) {
        console.error('[TestCall] Error creating temp call details:', tempError);
        throw new Error('Failed to prepare call details');
      }
      
      console.log(`[TestCall] Temp call details created with id ${tempRecord.id}`);

      // Place the Twilio call using TwiML App (routes to /api/v1/voice)
      // /api/v1/voice will look up the joinUrl from callTracker metadata
      const callOptions = {
        to: phone_number,
        from: fromDID,
        applicationSid: orgData.twiml_app_sid, // Uses /api/v1/voice endpoint
        statusCallback: `${process.env.BASE_URL || 'https://clearaivoice.com'}/api/v1/call-status?temp_id=${tempRecord.id}`,
        statusCallbackEvent: ['initiated', 'ringing', 'answered', 'completed']
        // No AMD for test calls - we know a human is answering
      };

      console.log(`[TestCall] Placing Twilio call from ${fromDID} to ${phone_number} using TwiML App`);
      const twilioCall = await twilioClient.calls.create(callOptions);
      console.log(`[TestCall] Twilio call placed successfully. CallSid: ${twilioCall.sid}`);

      // Create a call record in the calls table BEFORE /api/v1/connect-action is called
      // This prevents 404 errors when Twilio sends the connect-action webhook
      const callRecord = {
        call_sid: twilioCall.sid,
        organization_id: campaign.organization_id,
        to_number: phone_number,
        from_number: fromDID,
        ultravox_call_id: callResult.callId,
        status: 'initiated',
        call_type: 'test_call',
        created_at: new Date().toISOString(),
        campaign_id: campaignId
      };

      const { error: callRecordError } = await supabase
        .from('calls')
        .insert(callRecord);

      if (callRecordError) {
        console.error(`[TestCall] Error creating call record:`, callRecordError);
        // Don't fail the whole request - call is already placed
      } else {
        console.log(`[TestCall] Call record created for CallSid: ${twilioCall.sid}`);
      }

      // Store the call in callTracker with joinUrl in metadata
      // The /api/v1/voice endpoint will look this up
      const testLead = {
        id: 'test_lead',
        phone_number: phone_number,
        full_name: 'Test Lead',
        organization_id: campaign.organization_id,
        _campaign_id: campaignId,
        _campaign_name: campaign.name
      };

      const transferSettings = {
        transfer_mode: 'softphone',
        transfer_number: null
      };

      await callTracker.addCall(
        twilioCall.sid,
        phone_number,
        callResult.joinUrl, // Store joinUrl for /api/v1/voice to find
        testLead,
        callResult.callId,
        campaign.organization_id,
        transferSettings
      );

      console.log(`[TestCall] Call mapping stored in callTracker for CallSid: ${twilioCall.sid}`);

      // Log the test call
      try {
        const { data: testCallLog, error: logError } = await supabase
          .from('test_calls')
          .insert({
            campaign_id: campaignId,
            phone_number: phone_number,
            call_sid: twilioCall.sid,
            ultravox_call_id: callResult.callId,
            status: 'initiated',
            created_by: req.user.id,
            created_at: new Date().toISOString()
          })
          .select()
          .single();

        if (logError) {
          console.error('Error logging test call (table may not exist):', logError);
        }
      } catch (logError) {
        console.error('Error logging test call:', logError);
      }

      res.json({
        success: true,
        message: 'Test call initiated successfully',
        call_id: twilioCall.sid, // Frontend expects 'call_id'
        call_sid: twilioCall.sid, // Keep for backward compatibility
        ultravox_call_id: callResult.callId
      });

    } catch (twilioError) {
      console.error('[TestCall] Error placing Twilio call:', twilioError);
      res.status(500).json({
        success: false,
        error: twilioError.message || 'Failed to place Twilio call'
      });
    }

  } catch (error) {
    console.error('Error initiating test call:', error);
    res.status(500).json({
      success: false,
      error: error.message || 'Failed to initiate test call'
    });
  }
});

// ============================================================================
// VOICE CONFIGURATION ENDPOINTS
// ============================================================================

// Get campaign voice configuration
router.get('/:campaignId/voice-config', authenticateToken, async (req, res) => {
  try {
    const { campaignId } = req.params;

    const { data: campaign, error } = await supabase
      .from('campaigns')
      .select('voice_config, organization_id')
      .eq('id', campaignId)
      .single();

    if (error || !campaign) {
      return res.status(404).json({
        success: false,
        error: 'Campaign not found'
      });
    }

    // Verify user has access to this campaign
    const { data: user } = await supabase
      .from('users')
      .select('system_role')
      .eq('id', req.user.id)
      .single();

    const isMasterAdmin = user?.system_role === 'master_admin' || user?.system_role === 'prompt_engineer';

    // Check organization membership via user_roles table if not already authorized
    let isOrgMember = false;
    if (!isMasterAdmin) {
      const { data: userRole } = await supabase
        .from('user_roles')
        .select('organization_id')
        .eq('user_id', req.user.id)
        .eq('organization_id', campaign.organization_id)
        .single();
      
      isOrgMember = !!userRole;
    }

    const hasAccess = isMasterAdmin || isOrgMember;

    if (!hasAccess) {
      return res.status(403).json({
        success: false,
        error: 'Access denied'
      });
    }

    res.json({
      success: true,
      voice_config: campaign.voice_config || {}
    });

  } catch (error) {
    console.error('Error fetching voice config:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to fetch voice configuration'
    });
  }
});

// Update campaign voice configuration
router.patch('/:campaignId/voice-config', authenticateToken, async (req, res) => {
  try {
    const { campaignId } = req.params;
    const { voice_config } = req.body;

    if (!voice_config) {
      return res.status(400).json({
        success: false,
        error: 'voice_config is required'
      });
    }

    // Verify campaign exists and user has access
    const { data: campaign, error: campaignError } = await supabase
      .from('campaigns')
      .select('organization_id, assigned_prompt_engineer_id')
      .eq('id', campaignId)
      .single();

    if (campaignError || !campaign) {
      return res.status(404).json({
        success: false,
        error: 'Campaign not found'
      });
    }

    // Check authorization
    const isAssignedEngineer = req.user.id === campaign.assigned_prompt_engineer_id;
    
    const { data: user } = await supabase
      .from('users')
      .select('system_role')
      .eq('id', req.user.id)
      .single();

    const isMasterAdmin = user?.system_role === 'master_admin' || user?.system_role === 'prompt_engineer';

    // Check organization membership via user_roles table if not already authorized
    let isOrgMember = false;
    if (!isAssignedEngineer && !isMasterAdmin) {
      const { data: userRole } = await supabase
        .from('user_roles')
        .select('organization_id')
        .eq('user_id', req.user.id)
        .eq('organization_id', campaign.organization_id)
        .single();
      
      isOrgMember = !!userRole;
    }

    const hasAccess = isAssignedEngineer || isMasterAdmin || isOrgMember;

    if (!hasAccess) {
      return res.status(403).json({
        success: false,
        error: 'Access denied'
      });
    }

    // Update voice config
    const { data: updated, error: updateError } = await supabase
      .from('campaigns')
      .update({ 
        voice_config,
        updated_at: new Date().toISOString()
      })
      .eq('id', campaignId)
      .select()
      .single();

    if (updateError) throw updateError;

    res.json({
      success: true,
      message: 'Voice configuration updated successfully',
      voice_config: updated.voice_config
    });

  } catch (error) {
    console.error('Error updating voice config:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to update voice configuration'
    });
  }
});

// ============================================================================
// MESSAGING ENDPOINTS
// ============================================================================

// Get messages for a campaign
router.get('/:campaignId/messages', authenticateToken, async (req, res) => {
  try {
    const { campaignId } = req.params;
    const { since } = req.query;

    // Get campaign details to include recipient info
    const { data: campaign, error: campaignError } = await supabase
      .from('campaigns')
      .select('assigned_prompt_engineer_id, created_by')
      .eq('id', campaignId)
      .single();

    if (campaignError || !campaign) {
      return res.status(404).json({
        success: false,
        error: 'Campaign not found'
      });
    }

    const messages = await campaignMessagingService.getMessages(
      campaignId,
      req.user.id,
      since
    );

    // Map 'body' field to 'message' for frontend compatibility
    const mappedMessages = messages.map(msg => ({
      ...msg,
      message: msg.body,
      sender_name: msg.sender?.full_name || msg.sender?.email || 'Unknown',
      sender_role: msg.sender_role === 'customer' ? 'user' : msg.sender_role,
      is_read: !!msg.read_at
    }));

    // Determine recipient based on current user
    // Get user's system role
    const { data: user } = await supabase
      .from('users')
      .select('system_role')
      .eq('id', req.user.id)
      .single();

    const isPromptEngineer = user?.system_role === 'prompt_engineer' || user?.system_role === 'master_admin';
    const recipientId = isPromptEngineer ? campaign.created_by : campaign.assigned_prompt_engineer_id;

    // Check if recipient exists
    if (!recipientId) {
      return res.status(400).json({
        success: false,
        error: isPromptEngineer 
          ? 'Campaign creator not found' 
          : 'No prompt engineer assigned to this campaign yet. Please wait for a prompt engineer to be assigned before sending messages.',
        messages: mappedMessages,
        recipient_id: null
      });
    }

    res.json({
      success: true,
      messages: mappedMessages,
      recipient_id: recipientId
    });

  } catch (error) {
    console.error('Error fetching messages:', error);
    res.status(error.message.includes('Unauthorized') ? 403 : 500).json({
      success: false,
      error: error.message || 'Failed to fetch messages'
    });
  }
});

// Send a message
router.post('/:campaignId/messages', authenticateToken, async (req, res) => {
  try {
    const { campaignId } = req.params;
    const { body, recipient_id, sender_interface } = req.body;

    if (!body || !recipient_id) {
      return res.status(400).json({
        success: false,
        error: 'body and recipient_id are required'
      });
    }

    if (!sender_interface || !['organization', 'prompt_engineer'].includes(sender_interface)) {
      return res.status(400).json({
        success: false,
        error: 'sender_interface is required and must be "organization" or "prompt_engineer"'
      });
    }

    // Determine sender role
    const { data: user } = await supabase
      .from('users')
      .select('system_role')
      .eq('id', req.user.id)
      .single();

    let senderRole = 'customer';
    if (user.system_role === 'prompt_engineer') senderRole = 'prompt_engineer';
    if (user.system_role === 'master_admin') senderRole = 'master_admin';

    const message = await campaignMessagingService.sendMessage(
      campaignId,
      req.user.id,
      recipient_id,
      senderRole,
      body,
      sender_interface
    );

    // Map 'body' field to 'message' for frontend compatibility
    const mappedMessage = {
      ...message,
      message: message.body,
      sender_name: message.sender?.full_name || message.sender?.email || 'Unknown',
      sender_role: message.sender_role === 'customer' ? 'user' : message.sender_role,
      is_read: !!message.read_at
    };

    // Emit Socket.IO event for real-time delivery
    if (req.app.io) {
      req.app.io.to(`campaign:${campaignId}`).emit('campaign:message', mappedMessage);
      req.app.io.to(`user:${recipient_id}`).emit('notification:message', {
        campaign_id: campaignId,
        message_id: message.id,
        sender: message.sender
      });
    }

    res.json({
      success: true,
      message: mappedMessage
    });

  } catch (error) {
    console.error('Error sending message:', error);
    res.status(error.message.includes('Unauthorized') ? 403 : 500).json({
      success: false,
      error: error.message || 'Failed to send message'
    });
  }
});

// Mark messages as read
router.patch('/:campaignId/messages/read', authenticateToken, async (req, res) => {
  try {
    const { campaignId } = req.params;

    const result = await campaignMessagingService.markAsRead(
      campaignId,
      req.user.id
    );

    // Emit Socket.IO event to update read status
    if (req.app.io) {
      req.app.io.to(`campaign:${campaignId}`).emit('message:read', {
        campaign_id: campaignId,
        user_id: req.user.id,
        marked_count: result.markedCount
      });
    }

    res.json(result);

  } catch (error) {
    console.error('Error marking messages as read:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to mark messages as read'
    });
  }
});

// Get unread message counts
router.get('/messages/unread-counts', authenticateToken, async (req, res) => {
  try {
    const counts = await campaignMessagingService.getUnreadCounts(req.user.id);

    res.json({
      success: true,
      counts
    });

  } catch (error) {
    console.error('Error fetching unread counts:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to fetch unread counts'
    });
  }
});

// Get conversation participants
router.get('/:campaignId/participants', authenticateToken, async (req, res) => {
  try {
    const { campaignId } = req.params;

    const participants = await campaignMessagingService.getConversationParticipants(campaignId);

    res.json({
      success: true,
      participants
    });

  } catch (error) {
    console.error('Error fetching participants:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to fetch conversation participants'
    });
  }
});

// ============================================================================
// APPROVAL WORKFLOW ENDPOINTS
// ============================================================================

// Approve campaign agent (marks as tested and ready for launch)
// Auto-saves to agent library when customers accept (not when PE/admin approves)
router.post('/:campaignId/approve', authenticateToken, async (req, res) => {
  try {
    const { campaignId } = req.params;
    // save_to_library: null means auto-decide based on user role (customers auto-save, PE/admins don't)
    // agent_name: Custom name for the agent (from AI intake or user input)
    const { save_to_library = null, agent_name } = req.body;

    // Get campaign and verify access (include intake_session_id for agent name lookup)
    const { data: campaign, error: campaignError } = await supabase
      .from('campaigns')
      .select('organization_id, name, assigned_prompt_engineer_id, agent_tested, agent_configured, intake_session_id')
      .eq('id', campaignId)
      .single();

    if (campaignError || !campaign) {
      return res.status(404).json({
        success: false,
        error: 'Campaign not found'
      });
    }

    // Verify user has access: assigned prompt engineer, master admin, OR customer (if agent configured/published by PE)
    const isAssignedEngineer = campaign.assigned_prompt_engineer_id === req.user.id;
    const isMasterAdmin = req.user.system_role === 'master_admin' || req.user.system_role === 'prompt_engineer';
    
    // Check if user is a customer (organization member) - may have multiple roles
    const { data: userRoles } = await supabase
      .from('user_roles')
      .select('organization_id')
      .eq('user_id', req.user.id)
      .eq('organization_id', campaign.organization_id);
    
    const isCustomer = userRoles && userRoles.length > 0;
    const agentPublished = campaign.agent_configured === true; // PE has published for customer testing
    const agentTested = campaign.agent_tested === true;

    // Allow: PE, Admin, OR Customer (only if agent is configured/published)
    // Customers can approve once PE publishes (agent_configured=true), they don't need to wait for agent_tested
    if (!isAssignedEngineer && !isMasterAdmin && (!isCustomer || !agentPublished)) {
      return res.status(403).json({
        success: false,
        error: 'Access denied: Only assigned prompt engineers, admins, or customers (after agent is published) can approve campaigns'
      });
    }

    // Update campaign status
    const { data: updated, error: updateError } = await supabase
      .from('campaigns')
      .update({
        agent_tested: true,
        ready_for_launch: true,
        testing_completed_at: new Date().toISOString(),
        setup_progress: 'ready',
        updated_at: new Date().toISOString()
      })
      .eq('id', campaignId)
      .select()
      .single();

    if (updateError) throw updateError;

    console.log(`[Approval] Campaign ${campaign.name} (${campaignId}) approved by user ${req.user.id}`);
    
    // Determine if we should auto-save to library:
    // - If save_to_library is explicitly set (true/false), use that
    // - Otherwise, auto-save only when CUSTOMERS approve (not PE/admins)
    const shouldSaveToLibrary = save_to_library !== null 
      ? save_to_library 
      : (isCustomer && !isAssignedEngineer && !isMasterAdmin);
    
    console.log(`[Approval] Save to library: ${shouldSaveToLibrary} (explicit: ${save_to_library !== null}, isCustomer: ${isCustomer})`);

    // Track library save result
    let librarySaved = false;
    let libraryError = null;

    // Save campaign agent to library for reuse (auto-save for customers, or explicit request)
    if (shouldSaveToLibrary) {
      try {
        // Use supabase (already has SERVICE_ROLE_KEY) for ALL library queries to bypass RLS
        // (customers may not have read permissions on organization_prompts)
        
        // First get the campaign's prompt_id
        const { data: campaignWithPrompt } = await supabase
          .from('campaigns')
          .select('prompt_id')
          .eq('id', campaignId)
          .single();

        let promptData = null;
        let promptError = null;

        if (campaignWithPrompt?.prompt_id) {
          // Get prompt using the prompt_id relationship
          const result = await supabase
            .from('organization_prompts')
            .select('prompt_content')
            .eq('id', campaignWithPrompt.prompt_id)
            .single();
          
          promptData = result.data;
          promptError = result.error;
        } else {
          console.error(`[Agent Library] Campaign ${campaignId} has no prompt_id reference`);
          libraryError = 'Campaign has no associated prompt';
        }

        if (promptError) {
          console.error(`[Agent Library] Error fetching prompt for campaign ${campaignId}:`, promptError.message);
          libraryError = 'Failed to retrieve campaign prompt';
        }

        // Get voice configuration using service role
        const { data: voiceConfig, error: voiceError } = await supabase
          .from('campaigns')
          .select('voice_config')
          .eq('id', campaignId)
          .single();

        if (voiceError) {
          console.error(`[Agent Library] Error fetching voice config:`, voiceError.message);
          libraryError = libraryError || 'Failed to retrieve voice configuration';
        }

        if (promptData && voiceConfig && voiceConfig.voice_config) {
          // Try to get agent name from:
          // 1. Directly provided agent_name
          // 2. Intake session extracted data
          // 3. Fallback to campaign name + "Agent"
          let libraryAgentName = agent_name;
          
          if (!libraryAgentName && campaign.intake_session_id) {
            // Try to get agent name from intake session
            const { data: intakeSession } = await supabase
              .from('campaign_intake_sessions')
              .select('extracted_data')
              .eq('id', campaign.intake_session_id)
              .single();
            
            if (intakeSession?.extracted_data?.agentName) {
              libraryAgentName = intakeSession.extracted_data.agentName;
              console.log(`[Agent Library] Retrieved agent name from intake session: "${libraryAgentName}"`);
            }
          }
          
          // Fallback to campaign name if no agent name found
          libraryAgentName = libraryAgentName || `${campaign.name} Agent`;
          console.log(`[Agent Library] Using agent name: "${libraryAgentName}" (custom: ${!!agent_name})`);
          
          // Check if this campaign is already in the library (prevent duplicates on re-approval)
          const { data: existingEntry } = await supabase
            .from('campaign_agent_library')
            .select('id')
            .eq('source_campaign_id', campaignId)
            .maybeSingle();
          
          if (existingEntry) {
            console.log(`[Agent Library] Campaign ${campaignId} already exists in library (id: ${existingEntry.id}), skipping duplicate`);
            librarySaved = true; // Consider it saved since it already exists
          } else {
            const { error: insertError } = await supabase
              .from('campaign_agent_library')
              .insert({
                organization_id: campaign.organization_id,
                name: libraryAgentName,
                prompt: promptData.prompt_content,
                voice_config: voiceConfig.voice_config,
                source_campaign_id: campaignId,
                created_by: req.user.id,
                approved_at: new Date().toISOString()
              });

            if (insertError) {
              console.error(`[Agent Library] Failed to insert agent:`, insertError);
              libraryError = 'Failed to save agent to library';
            } else {
              console.log(`[Agent Library] ✅ Saved agent from campaign ${campaign.name} to library`);
              librarySaved = true;
            }
          }
        } else {
          console.log(`[Agent Library] Skipping save - missing data:`, {
            hasPrompt: !!promptData,
            hasVoiceConfig: !!(voiceConfig && voiceConfig.voice_config),
            campaignId,
            promptError: promptError?.message,
            voiceError: voiceError?.message
          });
          libraryError = 'Missing required data (prompt or voice configuration)';
        }
      } catch (error) {
        // Log but don't fail the approval - this is an enhancement
        console.error('[Agent Library] Non-critical error saving to library:', error.message);
        libraryError = error.message;
      }
    } else {
      console.log(`[Agent Library] User opted not to save agent to library for campaign ${campaignId}`);
    }

    // Emit Socket.IO event
    if (req.app.io) {
      req.app.io.to(`campaign:${campaignId}`).emit('campaign:approved', {
        campaign_id: campaignId,
        approved_by: req.user.id
      });
    }

    // Build response message with library save status
    let message = 'Campaign agent approved successfully';
    if (shouldSaveToLibrary) {
      if (librarySaved) {
        message += ' and saved to agent library';
      } else {
        message += ` but could not save to library: ${libraryError}`;
      }
    }

    res.json({
      success: true,
      message,
      campaign: updated,
      library_saved: librarySaved,
      library_error: libraryError
    });

  } catch (error) {
    console.error('Error approving campaign:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to approve campaign'
    });
  }
});

// Request changes to campaign agent
router.post('/:campaignId/request-changes', authenticateToken, async (req, res) => {
  try {
    const { campaignId } = req.params;

    // Get campaign and verify access
    const { data: campaign, error: campaignError } = await supabase
      .from('campaigns')
      .select('organization_id, assigned_prompt_engineer_id, name, created_by')
      .eq('id', campaignId)
      .single();

    if (campaignError || !campaign) {
      return res.status(404).json({
        success: false,
        error: 'Campaign not found'
      });
    }

    // Verify user has access using three-tier pattern:
    // 1. Campaign creator
    // 2. Assigned prompt engineer
    // 3. System role (master_admin/prompt_engineer)
    const isCampaignCreator = campaign.created_by === req.user.id;
    const isAssignedEngineer = campaign.assigned_prompt_engineer_id === req.user.id;
    const hasSystemRole = req.user.system_role === 'master_admin' || req.user.system_role === 'prompt_engineer';

    // Also check organization membership (may have multiple roles)
    const { data: userRoles } = await supabase
      .from('user_roles')
      .select('organization_id')
      .eq('user_id', req.user.id)
      .eq('organization_id', campaign.organization_id);

    const hasOrgMembership = userRoles && userRoles.length > 0;

    const isAuthorized = isCampaignCreator || isAssignedEngineer || hasSystemRole || hasOrgMembership;

    if (!isAuthorized) {
      return res.status(403).json({
        success: false,
        error: 'Access denied: You do not have permission to request changes for this campaign'
      });
    }

    // Check if messages already exist for this campaign
    const { data: existingMessages, error: messagesError } = await supabase
      .from('prompt_engineering_messages')
      .select('id')
      .eq('campaign_id', campaignId)
      .limit(1);

    if (messagesError) {
      console.error('Error checking existing messages:', messagesError);
    }

    const chatAlreadyActive = existingMessages && existingMessages.length > 0;

    // Update campaign status
    const { data: updated, error: updateError } = await supabase
      .from('campaigns')
      .update({
        agent_tested: false,
        ready_for_launch: false,
        setup_progress: 'in_review',
        updated_at: new Date().toISOString()
      })
      .eq('id', campaignId)
      .select()
      .single();

    if (updateError) throw updateError;

    // Only send initial message if chat doesn't already exist
    if (!chatAlreadyActive && campaign.assigned_prompt_engineer_id) {
      const sentMessage = await campaignMessagingService.sendMessage(
        campaignId,
        req.user.id,
        campaign.assigned_prompt_engineer_id,
        'customer',
        'Hi, I need assistance with modifying my AI Agent.',
        'organization'
      );

      // Emit Socket.IO events
      if (req.app.io) {
        req.app.io.to(`campaign:${campaignId}`).emit('message:new', sentMessage);
        req.app.io.to(`user:${campaign.assigned_prompt_engineer_id}`).emit('notification:message', {
          campaign_id: campaignId,
          message_id: sentMessage.id,
          sender: sentMessage.sender
        });
      }

      console.log(`[RequestChanges] Initial chat message sent for campaign ${campaign.name} (${campaignId})`);
    } else if (chatAlreadyActive) {
      console.log(`[RequestChanges] Chat already active for campaign ${campaign.name} (${campaignId}), skipping initial message`);
    }

    console.log(`[RequestChanges] Campaign ${campaign.name} (${campaignId}) changes requested by user ${req.user.id}`);

    // Emit Socket.IO event
    if (req.app.io) {
      req.app.io.to(`campaign:${campaignId}`).emit('campaign:changes_requested', {
        campaign_id: campaignId,
        requested_by: req.user.id
      });
    }

    res.json({
      success: true,
      message: chatAlreadyActive 
        ? 'Changes requested - chat session is active' 
        : 'Chat session started successfully',
      campaign: updated,
      chatAlreadyActive: chatAlreadyActive
    });

  } catch (error) {
    console.error('Error requesting changes:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to request changes'
    });
  }
});

export default router;