import express from 'express';
import { createClient } from '@supabase/supabase-js';
import { authenticateToken, requireMasterAdmin, requirePromptEngineer } from '../../../shared/middleware/auth.js';
import { logError, logInfo } from '../../../shared/logger.js';

const router = express.Router();

const supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, {
  auth: {
    autoRefreshToken: false,
    persistSession: false
  }
});

router.get('/all', authenticateToken, requirePromptEngineer, async (req, res) => {
  try {
    const { page = 1, limit = 50, status, organizationId } = req.query;
    const assignedEngineerId = req.user.id;

    let query = supabase
      .from('ai_agents')
      .select(`
        agent_id,
        agent_name,
        phone_number,
        organization_id,
        configuration_status,
        assigned_prompt_engineer_id,
        agent_configured,
        approval_notes,
        created_at,
        updated_at,
        organizations!inner(id, name, industry),
        receptionist_configs!left(custom_prompt)
      `)
      .eq('agent_type', 'receptionist')
      .eq('assigned_prompt_engineer_id', assignedEngineerId)
      .order('created_at', { ascending: false });

    if (status) {
      query = query.eq('configuration_status', status);
    }

    if (organizationId) {
      query = query.eq('organization_id', organizationId);
    }

    const offset = (parseInt(page) - 1) * parseInt(limit);
    const { data: receptionists, error, count } = await query
      .range(offset, offset + parseInt(limit) - 1);

    if (error) {
      logError('ReceptionistsRoutes', `Failed to fetch receptionists: ${error.message}`);
      throw error;
    }

    // Fetch assigned engineers separately
    const engineerIds = [...new Set(
      (receptionists || [])
        .map(r => r.assigned_prompt_engineer_id)
        .filter(Boolean)
    )];

    let engineersMap = {};
    if (engineerIds.length > 0) {
      const { data: engineers } = await supabase
        .from('users')
        .select('id, full_name')
        .in('id', engineerIds);
      
      if (engineers) {
        engineersMap = engineers.reduce((acc, eng) => {
          acc[eng.id] = eng.full_name;
          return acc;
        }, {});
      }
    }

    const transformedReceptionists = (receptionists || []).map(receptionist => ({
      agent_id: receptionist.agent_id,
      agent_name: receptionist.agent_name,
      phone_number: receptionist.phone_number,
      prompt: receptionist.receptionist_configs?.custom_prompt || null,
      organization_id: receptionist.organization_id,
      organization_name: receptionist.organizations?.name,
      industry: receptionist.organizations?.industry,
      configuration_status: receptionist.configuration_status,
      assigned_prompt_engineer_id: receptionist.assigned_prompt_engineer_id,
      assigned_engineer_name: engineersMap[receptionist.assigned_prompt_engineer_id] || null,
      agent_configured: receptionist.agent_configured,
      approval_notes: receptionist.approval_notes,
      created_at: receptionist.created_at,
      updated_at: receptionist.updated_at,
      assigned_at: receptionist.created_at
    }));

    res.json({
      success: true,
      receptionists: transformedReceptionists,
      pagination: {
        page: parseInt(page),
        limit: parseInt(limit),
        total: count || 0,
        totalPages: Math.ceil((count || 0) / parseInt(limit))
      }
    });
  } catch (error) {
    logError('ReceptionistsRoutes', `Error fetching all receptionists: ${error.message}`);
    res.status(500).json({ 
      success: false,
      error: 'Failed to fetch receptionists' 
    });
  }
});

router.get('/unassigned', authenticateToken, requireMasterAdmin, async (req, res) => {
  try {
    const { data: receptionists, error } = await supabase
      .from('ai_agents')
      .select(`
        agent_id,
        agent_name,
        phone_number,
        organization_id,
        configuration_status,
        created_at,
        organizations!inner(id, name)
      `)
      .eq('agent_type', 'receptionist')
      .is('assigned_prompt_engineer_id', null)
      .order('created_at', { ascending: false });

    if (error) {
      logError('ReceptionistsRoutes', `Failed to fetch unassigned receptionists: ${error.message}`);
      throw error;
    }

    const transformedReceptionists = (receptionists || []).map(receptionist => ({
      agent_id: receptionist.agent_id,
      agent_name: receptionist.agent_name,
      phone_number: receptionist.phone_number,
      organization_id: receptionist.organization_id,
      organization_name: receptionist.organizations?.name,
      configuration_status: receptionist.configuration_status,
      created_at: receptionist.created_at
    }));

    res.json({
      success: true,
      receptionists: transformedReceptionists
    });
  } catch (error) {
    logError('ReceptionistsRoutes', `Error fetching unassigned receptionists: ${error.message}`);
    res.status(500).json({ 
      success: false,
      error: 'Failed to fetch unassigned receptionists' 
    });
  }
});

router.post('/:receptionistId/assign', authenticateToken, requireMasterAdmin, async (req, res) => {
  try {
    const { receptionistId } = req.params;
    const { prompt_engineer_id, assignment_notes } = req.body;

    if (!prompt_engineer_id) {
      return res.status(400).json({
        success: false,
        error: 'prompt_engineer_id is required'
      });
    }

    const { data: receptionist, error: receptionistError } = await supabase
      .from('ai_agents')
      .select('agent_id, agent_name, organization_id')
      .eq('agent_id', receptionistId)
      .eq('agent_type', 'receptionist')
      .single();

    if (receptionistError || !receptionist) {
      return res.status(404).json({
        success: false,
        error: 'Receptionist not found'
      });
    }

    const { data: engineer, error: engineerError } = await supabase
      .from('users')
      .select('id, full_name, system_role')
      .eq('id', prompt_engineer_id)
      .single();

    if (engineerError || !engineer) {
      return res.status(404).json({
        success: false,
        error: 'Prompt engineer not found'
      });
    }

    if (engineer.system_role !== 'prompt_engineer' && engineer.system_role !== 'master_admin') {
      return res.status(400).json({
        success: false,
        error: 'User is not a prompt engineer'
      });
    }

    const { data: updated, error: updateError } = await supabase
      .from('ai_agents').update({
        assigned_prompt_engineer_id: prompt_engineer_id,
        configuration_status: 'pending_review'
      })
      .eq('agent_id', receptionistId)
      .select()
      .single();

    if (updateError) {
      logError('ReceptionistsRoutes', `Failed to assign engineer: ${updateError.message}`);
      throw updateError;
    }

    logInfo('ReceptionistsRoutes', `Assigned engineer ${engineer.full_name} to receptionist ${receptionist.agent_name}`);

    res.json({
      success: true,
      message: 'Prompt engineer assigned successfully',
      assignment: {
        receptionist_id: updated.agent_id,
        receptionist_name: updated.agent_name,
        engineer_id: engineer.id,
        engineer_name: engineer.full_name
      }
    });
  } catch (error) {
    logError('ReceptionistsRoutes', `Error assigning prompt engineer: ${error.message}`);
    res.status(500).json({ 
      success: false,
      error: 'Failed to assign prompt engineer' 
    });
  }
});

router.patch('/:receptionistId/status', authenticateToken, requireMasterAdmin, async (req, res) => {
  try {
    const { receptionistId } = req.params;
    const { status } = req.body;

    if (!status) {
      return res.status(400).json({
        success: false,
        error: 'status is required'
      });
    }

    const validStatuses = ['draft', 'pending_review', 'in_configuration', 'published', 'active', 'inactive', 'archived'];
    if (!validStatuses.includes(status)) {
      return res.status(400).json({
        success: false,
        error: `Invalid status. Must be one of: ${validStatuses.join(', ')}`
      });
    }

    const { data: updated, error } = await supabase
      .from('ai_agents').update({
        configuration_status: status,
        updated_at: new Date().toISOString()
      })
      .eq('agent_id', receptionistId)
      .eq('agent_type', 'receptionist')
      .select()
      .single();

    if (error) {
      logError('ReceptionistsRoutes', `Failed to update receptionist status: ${error.message}`);
      throw error;
    }

    if (!updated) {
      return res.status(404).json({
        success: false,
        error: 'Receptionist not found'
      });
    }

    res.json({
      success: true,
      message: 'Receptionist status updated successfully',
      receptionist: {
        agent_id: updated.agent_id,
        configuration_status: updated.configuration_status,
        updated_at: updated.updated_at
      }
    });
  } catch (error) {
    logError('ReceptionistsRoutes', `Error updating receptionist status: ${error.message}`);
    res.status(500).json({ 
      success: false,
      error: 'Failed to update receptionist status' 
    });
  }
});

router.patch('/:receptionistId/progress', authenticateToken, requirePromptEngineer, async (req, res) => {
  try {
    const { receptionistId } = req.params;
    const { agent_configured, agent_tested, ready_for_launch } = req.body;

    const updateData = {};
    if (agent_configured !== undefined) updateData.agent_configured = agent_configured;
    if (agent_tested !== undefined) updateData.agent_tested = agent_tested;
    if (ready_for_launch !== undefined) updateData.ready_for_launch = ready_for_launch;
    updateData.updated_at = new Date().toISOString();

    const { data: updated, error } = await supabase
      .from('ai_agents').update(updateData)
      .eq('agent_id', receptionistId)
      .eq('agent_type', 'receptionist')
      .select()
      .single();

    if (error) {
      logError('ReceptionistsRoutes', `Failed to update receptionist progress: ${error.message}`);
      throw error;
    }

    if (!updated) {
      return res.status(404).json({
        success: false,
        error: 'Receptionist not found'
      });
    }

    res.json({
      success: true,
      message: 'Receptionist progress updated successfully',
      receptionist: {
        agent_id: updated.agent_id,
        agent_configured: updated.agent_configured,
        agent_tested: updated.agent_tested,
        ready_for_launch: updated.ready_for_launch,
        updated_at: updated.updated_at
      }
    });
  } catch (error) {
    logError('ReceptionistsRoutes', `Error updating receptionist progress: ${error.message}`);
    res.status(500).json({ 
      success: false,
      error: 'Failed to update receptionist progress' 
    });
  }
});

/**
 * @route GET /api/v1/admin/receptionists/:agentId/prompt
 * @desc Get receptionist prompt configuration
 * @access Protected - Prompt Engineer
 */
router.get('/:agentId/prompt', authenticateToken, requirePromptEngineer, async (req, res) => {
  try {
    const { agentId } = req.params;

    // Get custom prompt from receptionist_configs
    const { data: config, error } = await supabase
      .from('receptionist_configs')
      .select('custom_prompt, voice_id, prompt_injections_enabled')
      .eq('agent_id', agentId)
      .single();

    if (error && error.code !== 'PGRST116') {
      logError('ReceptionistsRoutes', `Error loading prompt: ${error.message}`);
      throw error;
    }

    if (config && config.custom_prompt) {
      res.json({
        success: true,
        prompt: {
          prompt_content: config.custom_prompt,
          prompt_type: 'receptionist',
          agent_type: 'receptionist',
          template_variables: {},
          is_active: true,
          prompt_injections_enabled: config.prompt_injections_enabled ?? true // Default to true only if null/undefined
        }
      });
    } else {
      res.json({
        success: true,
        prompt: null
      });
    }
  } catch (error) {
    logError('ReceptionistsRoutes', `Error getting receptionist prompt: ${error.message}`);
    res.status(500).json({ 
      success: false,
      error: 'Failed to load prompt configuration' 
    });
  }
});

/**
 * @route POST /api/v1/admin/receptionists/:agentId/prompt
 * @desc Save receptionist prompt configuration (draft)
 * @access Protected - Prompt Engineer
 */
router.post('/:agentId/prompt', authenticateToken, requirePromptEngineer, async (req, res) => {
  try {
    const { agentId } = req.params;
    const { prompt_content, voice_config, prompt_injections_enabled = true } = req.body;

    if (!prompt_content) {
      return res.status(400).json({
        success: false,
        error: 'Prompt content is required'
      });
    }

    // Check if config exists for this agent
    const { data: existingConfig } = await supabase
      .from('receptionist_configs')
      .select('id')
      .eq('agent_id', agentId)
      .single();

    let configError;
    if (existingConfig) {
      // Update existing config
      const { error } = await supabase
        .from('receptionist_configs')
        .update({
          custom_prompt: prompt_content,
          voice_id: voice_config?.voice_id || null,
          prompt_injections_enabled: prompt_injections_enabled,
          updated_at: new Date().toISOString()
        })
        .eq('agent_id', agentId);
      configError = error;
    } else {
      // Insert new config (get required fields from ai_agents)
      const { data: agentData } = await supabase
        .from('ai_agents')
        .select('agent_name, organization_id')
        .eq('agent_id', agentId)
        .single();

      const { error } = await supabase
        .from('receptionist_configs')
        .insert({
          agent_id: agentId,
          organization_id: agentData?.organization_id,
          receptionist_name: agentData?.agent_name,
          custom_prompt: prompt_content,
          voice_id: voice_config?.voice_id || null,
          prompt_injections_enabled: prompt_injections_enabled,
          updated_at: new Date().toISOString()
        });
      configError = error;
    }

    if (configError) {
      logError('ReceptionistsRoutes', `Error saving prompt: ${configError.message}`);
      throw configError;
    }

    // Update ai_agents configuration_status to 'draft'
    // NOTE: We do NOT set agent_configured=true here (on save draft)
    // agent_configured is only set to true when PE publishes (POST /publish endpoint)
    // This allows intermediate "configuration in progress" state
    const { error: agentError } = await supabase
      .from('ai_agents').update({
        configuration_status: 'draft',
        updated_at: new Date().toISOString()
      })
      .eq('agent_id', agentId);

    if (agentError) {
      logError('ReceptionistsRoutes', `Error updating agent status: ${agentError.message}`);
      throw agentError;
    }

    res.json({
      success: true,
      notification: 'Configuration saved as draft. Organization will not be notified.'
    });
  } catch (error) {
    logError('ReceptionistsRoutes', `Error saving receptionist prompt: ${error.message}`);
    res.status(500).json({ 
      success: false,
      error: 'Failed to save prompt configuration' 
    });
  }
});

/**
 * @route GET /api/v1/admin/receptionists/:agentId/voice-config
 * @desc Get receptionist voice configuration
 * @access Protected - Prompt Engineer
 */
router.get('/:agentId/voice-config', authenticateToken, requirePromptEngineer, async (req, res) => {
  try {
    const { agentId } = req.params;

    const { data: config, error } = await supabase
      .from('receptionist_configs')
      .select('voice_id')
      .eq('agent_id', agentId)
      .single();

    if (error && error.code !== 'PGRST116') {
      logError('ReceptionistsRoutes', `Error loading voice config: ${error.message}`);
      throw error;
    }

    if (config && config.voice_id) {
      // Map voice_id to voice_name
      const voiceMap = {
        'kyle': 'Kyle',
        'sophia': 'Sophia',
        'ashley': 'Ashley',
        'deborah': 'Deborah'
      };

      res.json({
        success: true,
        voice_config: {
          voice_id: config.voice_id,
          voice_name: voiceMap[config.voice_id] || config.voice_id
        }
      });
    } else {
      res.json({
        success: true,
        voice_config: null
      });
    }
  } catch (error) {
    logError('ReceptionistsRoutes', `Error getting voice config: ${error.message}`);
    res.status(500).json({ 
      success: false,
      error: 'Failed to load voice configuration' 
    });
  }
});

/**
 * @route POST /api/v1/admin/receptionists/:agentId/publish
 * @desc Publish receptionist configuration to organization
 * @access Protected - Prompt Engineer
 */
router.post('/:agentId/publish', authenticateToken, requirePromptEngineer, async (req, res) => {
  try {
    const { agentId } = req.params;

    // CRITICAL: Fetch voice_id from receptionist_configs to sync to ai_agents.voice_persona
    // ai_agents.voice_persona is the source of truth for Ultravox calls
    const { data: config, error: configError } = await supabase
      .from('receptionist_configs')
      .select('voice_id')
      .eq('agent_id', agentId)
      .single();

    if (configError && configError.code !== 'PGRST116') {
      logError('ReceptionistsRoutes', `Error fetching receptionist config for voice sync: ${configError.message}`);
    }

    // Build update object with voice_persona sync
    const updateData = {
      agent_configured: true,
      configuration_status: 'published',
      updated_at: new Date().toISOString()
    };

    // Sync voice_id to voice_persona (source of truth for Ultravox)
    if (config?.voice_id) {
      updateData.voice_persona = config.voice_id;
      logInfo('ReceptionistsRoutes', `Syncing voice_id to voice_persona: ${config.voice_id} for agent ${agentId}`);
    }

    // Mark receptionist as configured (step 2 complete) and ready for customer testing
    // agent_configured=true: Shows step 2 complete, enables step 3 testing
    const { data: agent, error } = await supabase
      .from('ai_agents').update(updateData)
      .eq('agent_id', agentId)
      .select('agent_name, organization_id, organizations(name)')
      .single();

    if (error) {
      logError('ReceptionistsRoutes', `Error publishing receptionist: ${error.message}`);
      throw error;
    }

    res.json({
      success: true,
      notification: {
        recipient: agent.organizations?.name
      }
    });
  } catch (error) {
    logError('ReceptionistsRoutes', `Error publishing receptionist: ${error.message}`);
    res.status(500).json({ 
      success: false,
      error: 'Failed to publish receptionist configuration' 
    });
  }
});

/**
 * @route POST /api/v1/admin/receptionists/:agentId/test-call
 * @desc Initiate test call for receptionist
 * @access Protected - Prompt Engineer
 */
router.post('/:agentId/test-call', authenticateToken, requirePromptEngineer, async (req, res) => {
  try {
    const { agentId } = req.params;
    const { phone_number } = req.body;

    if (!phone_number) {
      return res.status(400).json({
        success: false,
        error: 'Phone number is required'
      });
    }

    // Get receptionist details
    const { data: agent, error: agentError } = await supabase
      .from('ai_agents')
      .select('agent_name, phone_number, organization_id')
      .eq('agent_id', agentId)
      .single();

    if (agentError || !agent) {
      throw new Error('Receptionist not found');
    }

    // For test calls, we'll use Twilio directly
    // TODO: Implement actual test call logic using Twilio
    // For now, return a mock response
    const mockCallId = `test_${Date.now()}`;
    
    res.json({
      success: true,
      call_id: mockCallId,
      join_url: '',
      message: 'Test call initiated (mock implementation)'
    });
  } catch (error) {
    logError('ReceptionistsRoutes', `Error initiating test call: ${error.message}`);
    res.status(500).json({ 
      success: false,
      error: 'Failed to initiate test call' 
    });
  }
});

/**
 * @route POST /api/v1/admin/receptionists/:agentId/approve
 * @desc Approve receptionist after testing
 * @access Protected - Prompt Engineer
 */
router.post('/:agentId/approve', authenticateToken, requirePromptEngineer, async (req, res) => {
  try {
    const { agentId } = req.params;

    // Mark receptionist as ready for launch
    const { data: agent, error } = await supabase
      .from('ai_agents').update({
        agent_configured: true,
        configuration_status: 'published',
        updated_at: new Date().toISOString()
      })
      .eq('agent_id', agentId)
      .select('agent_name')
      .single();

    if (error) {
      logError('ReceptionistsRoutes', `Error approving receptionist: ${error.message}`);
      throw error;
    }

    res.json({
      success: true,
      message: `${agent.agent_name} has been approved and is ready for launch`
    });
  } catch (error) {
    logError('ReceptionistsRoutes', `Error approving receptionist: ${error.message}`);
    res.status(500).json({ 
      success: false,
      error: 'Failed to approve receptionist' 
    });
  }
});

/**
 * @route POST /api/v1/admin/receptionists/:agentId/request-changes
 * @desc Request changes to receptionist configuration
 * @access Protected - Prompt Engineer
 */
router.post('/:agentId/request-changes', authenticateToken, requirePromptEngineer, async (req, res) => {
  try {
    const { agentId } = req.params;
    const { message } = req.body;

    // Mark receptionist back to pending_review with notes
    const { error } = await supabase
      .from('ai_agents').update({
        configuration_status: 'pending_review',
        approval_notes: message || 'Changes requested',
        updated_at: new Date().toISOString()
      })
      .eq('agent_id', agentId);

    if (error) {
      logError('ReceptionistsRoutes', `Error requesting changes: ${error.message}`);
      throw error;
    }

    res.json({
      success: true,
      chatAlreadyActive: false,
      message: 'Changes requested successfully'
    });
  } catch (error) {
    logError('ReceptionistsRoutes', `Error requesting changes: ${error.message}`);
    res.status(500).json({ 
      success: false,
      error: 'Failed to request changes' 
    });
  }
});

/**
 * @route GET /api/v1/admin/receptionists/:agentId/messages
 * @desc Get messages for a receptionist
 * @access Protected
 */
router.get('/:agentId/messages', authenticateToken, async (req, res) => {
  try {
    const { agentId } = req.params;
    const { since } = req.query;

    // Get receptionist details (which is an AI agent)
    const { data: agent, error: agentError } = await supabase
      .from('ai_agents')
      .select('assigned_prompt_engineer_id, organization_id')
      .eq('agent_id', agentId)
      .single();

    if (agentError || !agent) {
      return res.status(404).json({
        success: false,
        error: 'Receptionist not found'
      });
    }

    // Build query for receptionist messages (using entity pattern)
    let query = supabase
      .from('prompt_engineering_messages')
      .select(`
        *,
        sender:sender_id(id, email, full_name)
      `)
      .eq('entity_id', agentId)
      .eq('entity_type', 'receptionist')
      .order('created_at', { ascending: true });

    if (since) {
      query = query.gt('created_at', since);
    }

    const { data: messages, error: messagesError } = await query;

    if (messagesError) throw messagesError;

    // Map messages to frontend format
    const mappedMessages = (messages || []).map(msg => ({
      ...msg,
      message: msg.body,
      sender_name: msg.sender?.full_name || msg.sender?.email || 'Unknown',
      sender_role: msg.sender_role === 'customer' ? 'user' : msg.sender_role,
      is_read: !!msg.read_at
    }));

    // For receptionists, messaging is between prompt engineer and organization users
    // Since we don't have organization owner in many cases, we'll use the prompt engineer as recipient
    // and allow messaging to work (organization users will be added later)
    const recipientId = agent.assigned_prompt_engineer_id || req.user.id;

    res.json({
      success: true,
      messages: mappedMessages,
      recipient_id: recipientId
    });

  } catch (error) {
    logError('ReceptionistsRoutes', `Error fetching messages: ${error.message}`);
    res.status(500).json({
      success: false,
      error: 'Failed to fetch messages'
    });
  }
});

/**
 * @route POST /api/v1/admin/receptionists/:agentId/messages
 * @desc Send a message for a receptionist
 * @access Protected
 */
router.post('/:agentId/messages', authenticateToken, async (req, res) => {
  try {
    const { agentId } = req.params;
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

    // Insert message for receptionist
    const { data: message, error: messageError } = await supabase
      .from('prompt_engineering_messages')
      .insert({
        entity_id: agentId,
        entity_type: 'receptionist',
        sender_id: req.user.id,
        recipient_id,
        sender_role: senderRole,
        sender_interface,
        body,
        created_at: new Date().toISOString()
      })
      .select(`
        *,
        sender:sender_id(id, email, full_name)
      `)
      .single();

    if (messageError) throw messageError;

    // Map message to frontend format
    const mappedMessage = {
      ...message,
      message: message.body,
      sender_name: message.sender?.full_name || message.sender?.email || 'Unknown',
      sender_role: message.sender_role === 'customer' ? 'user' : message.sender_role,
      is_read: !!message.read_at
    };

    res.json({
      success: true,
      message: mappedMessage
    });

  } catch (error) {
    logError('ReceptionistsRoutes', `Error sending message: ${error.message}`);
    res.status(500).json({
      success: false,
      error: 'Failed to send message'
    });
  }
});

/**
 * @route PATCH /api/v1/admin/receptionists/:agentId/messages/:messageId/read
 * @desc Mark a message as read
 * @access Protected
 */
router.patch('/:agentId/messages/:messageId/read', authenticateToken, async (req, res) => {
  try {
    const { messageId } = req.params;

    const { data: message, error } = await supabase
      .from('prompt_engineering_messages')
      .update({ read_at: new Date().toISOString() })
      .eq('id', messageId)
      .eq('recipient_id', req.user.id)
      .select()
      .single();

    if (error) throw error;

    res.json({
      success: true,
      message
    });

  } catch (error) {
    logError('ReceptionistsRoutes', `Error marking message as read: ${error.message}`);
    res.status(500).json({
      success: false,
      error: 'Failed to mark message as read'
    });
  }
});

/**
 * @route PATCH /api/v1/admin/receptionists/:agentId/delete-permission
 * @desc Toggle whether an agent can be deleted (allow_delete flag)
 * @access Protected - Master Admin or Prompt Engineer only
 */
router.patch('/:agentId/delete-permission', authenticateToken, requirePromptEngineer, async (req, res) => {
  try {
    const { agentId } = req.params;
    const { allow_delete } = req.body;

    if (typeof allow_delete !== 'boolean') {
      return res.status(400).json({
        success: false,
        error: 'allow_delete must be a boolean value'
      });
    }

    logInfo('ReceptionistsRoutes', `Updating delete permission for agent ${agentId}`, {
      agentId,
      allow_delete,
      updatedBy: req.user.id
    });

    const { data: config, error } = await supabase
      .from('receptionist_configs')
      .update({ allow_delete })
      .eq('agent_id', agentId)
      .select('id, agent_id, allow_delete')
      .single();

    if (error) {
      logError('ReceptionistsRoutes', `Failed to update delete permission: ${error.message}`);
      throw error;
    }

    if (!config) {
      return res.status(404).json({
        success: false,
        error: 'Agent configuration not found'
      });
    }

    logInfo('ReceptionistsRoutes', `Delete permission updated successfully for agent ${agentId}`, {
      agentId,
      allow_delete: config.allow_delete
    });

    res.json({
      success: true,
      config: {
        agent_id: config.agent_id,
        allow_delete: config.allow_delete
      }
    });

  } catch (error) {
    logError('ReceptionistsRoutes', `Error updating delete permission: ${error.message}`);
    res.status(500).json({
      success: false,
      error: 'Failed to update delete permission'
    });
  }
});

/**
 * @route GET /api/v1/admin/receptionists/:agentId/delete-permission
 * @desc Get the current delete permission status for an agent
 * @access Protected - Authenticated users
 */
router.get('/:agentId/delete-permission', authenticateToken, async (req, res) => {
  try {
    const { agentId } = req.params;

    const { data: config, error } = await supabase
      .from('receptionist_configs')
      .select('agent_id, allow_delete')
      .eq('agent_id', agentId)
      .single();

    if (error) {
      logError('ReceptionistsRoutes', `Failed to fetch delete permission: ${error.message}`);
      throw error;
    }

    if (!config) {
      return res.status(404).json({
        success: false,
        error: 'Agent configuration not found'
      });
    }

    res.json({
      success: true,
      agent_id: config.agent_id,
      allow_delete: config.allow_delete !== false
    });

  } catch (error) {
    logError('ReceptionistsRoutes', `Error fetching delete permission: ${error.message}`);
    res.status(500).json({
      success: false,
      error: 'Failed to fetch delete permission'
    });
  }
});

export default router;
