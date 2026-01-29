import express from 'express';
import { v4 as uuidv4 } from 'uuid';
import twilio from 'twilio';
import moment from 'moment';
import { createClient } from '@supabase/supabase-js';
import { configureDIDWithTwiMLApp, addDID, purchaseNewDID, getOrganizationVoicemailConfig } from '../../telephony/services/dids.js'; // Added addDID, purchaseNewDID, getOrganizationVoicemailConfig
// Import the enhanced createUltravoxCall function
import { createUltravoxCall } from '../../telephony/services/ultravox.js';
// Import authentication and RBAC middleware
import { authenticateToken, requirePermission, requireAnyPermission } from '../../../shared/middleware/auth.js';
// Import logger for configuration changes
import { logInfo, logError, logWarn } from '../../../shared/logger.js';
// Import the new prompt integration service
import { promptIntegrationService } from './PromptIntegrationService.js';
// Import time-based routing services (ES modules)
import TimeBasedRoutingService from '../../telephony/services/TimeBasedRoutingService.js';
import ActionExecutionService from '../../telephony/services/ActionExecutionService.js';
// Import PhoneBookService for universal phone book creation
import PhoneBookService from '../../telephony/services/PhoneBookService.js';
// Import decrypt for sub-account auth token decryption
import { decrypt } from '../../../shared/encryption.js';
// Import OrganizationQuotaManagerService for quota checking
import organizationQuotaManagerService from '../../billing/services/OrganizationQuotaManagerService.js';
// getTwilioClientForOrganization is in dids.js, not directly needed here if dids.js functions handle client creation.
// getOrganizationIdForWebhook logic will be adapted for the /incoming route.
// selectedTools will be handled within createUltravoxCall

const router = express.Router();

// Validate required environment variables
const supabaseUrl = process.env.SUPABASE_URL;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!supabaseUrl || !serviceRoleKey) {
    throw new Error('SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set in environment variables');
}

// Initialize Supabase client with service role key for backend operations
const supabase = createClient(
    supabaseUrl,
    serviceRoleKey,
    {
        auth: {
            autoRefreshToken: false,
            persistSession: false
        }
    }
);

// Initialize Twilio client
const twilioClient = twilio(
  process.env.TWILIO_ACCOUNT_SID,
  process.env.TWILIO_AUTH_TOKEN
);

// Initialize time-based routing services
const timeBasedRoutingService = new TimeBasedRoutingService();
const actionExecutionService = new ActionExecutionService();

// Industry templates for receptionist configurations
const RECEPTIONIST_TEMPLATES = {
  mortgage: {
    industry_type: 'mortgage',
    formality_level: 8,
    small_talk_mode: 'balanced',
    primary_greeting: "Thank you for calling [business_name]. Are you calling about a new mortgage application, an existing loan, or would you like to speak with a loan officer?",
    compliance_settings: {
      nmls_disclosure: true,
      equal_housing_lender: true,
      record_consent_required: true,
      tcpa_compliance: true
    },
    emergency_keywords: ['urgent', 'foreclosure', 'emergency', 'eviction', 'default', 'auction'],
    notification_settings: {
      high_value_lead_alerts: true,
      refinance_interest_alerts: true
    }
  },
  marijuana_dispensary: {
    industry_type: 'marijuana_dispensary',
    formality_level: 5,
    small_talk_mode: 'friendly',
    primary_greeting: "Thanks for calling [business_name]! Are you calling to check our menu, place an order, or do you have questions about our products?",
    compliance_settings: {
      age_verification_required: true,
      medical_card_verification: true,
      no_medical_claims: true,
      state_compliance_mode: true
    },
    emergency_keywords: ['emergency', 'medical emergency', 'adverse reaction', 'overdose'],
    notification_settings: {
      inventory_inquiry_alerts: true,
      delivery_request_alerts: true
    }
  },
  general: {
    industry_type: 'general',
    formality_level: 6,
    small_talk_mode: 'balanced',
    primary_greeting: "Thank you for calling [business_name]. How may I help you today?",
    compliance_settings: {},
    emergency_keywords: ['emergency', 'urgent'],
    notification_settings: {}
  }
};

/**
 * GET /ai-agents/available-numbers?area_code=XXX
 * Returns a list of available Twilio phone numbers for the given area code (does NOT purchase them)
 */
router.get('/available-numbers', authenticateToken, requireAnyPermission(['dids:view', 'ai_agents:create']), async (req, res) => {
  // This route lists numbers from the MASTER Twilio account.
  // To make it list from a specific org's subaccount, organization_id would be needed
  // and getTwilioClientForOrganization would be used.
  // For now, keeping existing behavior (master account listing).
  // const organization_id = req.organization_id; // If this were to be org-scoped
  // if (!organization_id) return res.status(400).json({ error: 'X-Organization-ID header is required.' });
  // const orgTwilioClient = await getTwilioClientForOrganization(organization_id);

  try {
    const { area_code } = req.query;
    if (!area_code) {
      return res.status(400).json({ status: 'error', message: 'Missing area_code parameter', available_numbers: [] });
    }

    const searchParams = {
      // country: 'US', // 'US' is part of availablePhoneNumbers('US')
      // type: 'local', // .local implies this
      limit: 10,
      areaCode: area_code,
      voiceEnabled: true // Often a good filter
    };

    let numbers = [];
    try {
      // Using the global/master twilioClient here
      numbers = await twilioClient.availablePhoneNumbers('US').local.list(searchParams);
    } catch (err) {
      console.error('Twilio API error:', err);
      return res.status(500).json({ status: 'error', message: 'Failed to fetch available numbers', available_numbers: [] });
    }

    const phoneNumbers = Array.isArray(numbers)
      ? numbers.map(n => ({
          phone_number: n.phoneNumber,
          friendly_name: n.friendlyName,
          region: n.region,
          lata: n.lata,
          rate_center: n.rateCenter,
          latitude: n.latitude,
          longitude: n.longitude,
          postal_code: n.postalCode
        }))
      : [];

    const numberStrings = phoneNumbers.map(n => n.phone_number);

    return res.json({
      status: 'success',
      available_numbers: phoneNumbers,
      numbers: phoneNumbers,
      phoneNumbers: phoneNumbers,
      numberStrings: numberStrings
    });
  } catch (err) {
    console.error('Unexpected error fetching available numbers:', err);
    return res.status(500).json({
      status: 'error',
      message: 'Unexpected error',
      available_numbers: [],
      numbers: [],
      phoneNumbers: [],
      numberStrings: []
    });
  }
});

// POST /ai-agents - create agent
router.post('/', authenticateToken, requirePermission('ai_agents:create'), async (req, res) => {
  try {
    const req_organization_id = req.organization_id; // From middleware
    const {
      agent_name,
      agent_role,
      agent_type,
      voice_persona,
      desired_area_code,
      phone_number,
      // Receptionist-specific fields
      receptionist_config,
      industry_template,
      // NEW: Phone book configuration
      phone_book_data
    } = req.body;

    // Validate required fields
    if (!agent_name || !agent_role) {
      return res.status(400).json({ status: 'error', message: 'Missing required fields (agent_name, agent_role)' });
    }
    if (!req_organization_id) {
      return res.status(400).json({ status: 'error', message: 'X-Organization-ID header is required.' });
    }

    // Default agent_type to 'standard' for backward compatibility
    const finalAgentType = agent_type || 'standard';

    if (!['CUSTOMER_SERVICE', 'LOAN_SPECIALIST', 'RECEPTIONIST'].includes(agent_role)) {
      return res.status(400).json({ status: 'error', message: 'Invalid agent_role' });
    }

    if (voice_persona && !['FRIENDLY', 'FORMAL', 'AUTHORITATIVE', 'WARM_EMPATHETIC'].includes(voice_persona)) {
      return res.status(400).json({ status: 'error', message: 'Invalid voice_persona' });
    }

    // Validate receptionist-specific requirements
    if (finalAgentType === 'receptionist' && agent_role !== 'RECEPTIONIST') {
      return res.status(400).json({ status: 'error', message: 'agent_type "receptionist" requires agent_role to be "RECEPTIONIST"' });
    }

    // Handle phone number assignment - frontend may send either phone_number_id or actual phone number
    let phoneNumber;
    let phoneNumberId;
    
    try {
      if (phone_number) {
        // Check if phone_number is a UUID (phone_number_id) or actual phone number
        const isUUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(phone_number);
        
        if (isUUID) {
          // Frontend sent phone_number_id - look up the actual phone number
          console.log(`Frontend sent phone_number_id: ${phone_number}`);
          const { data: phoneData, error: phoneError } = await supabase
            .from('phone_numbers')
            .select('phone_number, id')
            .eq('id', phone_number)
            .eq('organization_id', req_organization_id)
            .single();
            
          if (phoneError || !phoneData) {
            return res.status(400).json({ status: 'error', message: 'Invalid phone number ID provided' });
          }
          
          phoneNumber = phoneData.phone_number; // Use actual phone number string
          phoneNumberId = phone_number; // Store the ID for later use
          console.log(`Resolved phone_number_id ${phoneNumberId} to actual number: ${phoneNumber}`);
        } else {
          // Frontend sent actual phone number - add it to org if needed
          await addDID(phone_number, req_organization_id);
          phoneNumber = phone_number;
          // Look up the ID for this phone number
          const { data: phoneData } = await supabase
            .from('phone_numbers')
            .select('id')
            .eq('phone_number', phone_number)
            .eq('organization_id', req_organization_id)
            .single();
          phoneNumberId = phoneData?.id;
        }
      } else {
        // Auto-select and purchase first available number matching desired_area_code for the org
        if (!desired_area_code) {
          return res.status(400).json({ status: 'error', message: 'desired_area_code is required if phone_number is not provided' });
        }
        const purchasedNumber = await purchaseNewDID(desired_area_code, req_organization_id);
        if (!purchasedNumber) {
          return res.status(400).json({ status: 'error', message: 'No available phone numbers found or failed to purchase for this organization' });
        }
        phoneNumber = purchasedNumber;
      }
    } catch (err) {
      console.error('DID provisioning error:', err);
      return res.status(500).json({ status: 'error', message: 'Failed to provision phone number' });
    }

    const agent_id = uuidv4();
    const created_at = moment().toISOString();

    // Configure the DID with the org's TwiML App
    try {
      const configured = await configureDIDWithTwiMLApp(phoneNumber, req_organization_id); // Use req_organization_id
      if (!configured) {
        console.warn(`Warning: Failed to configure DID ${phoneNumber} with TwiML App for org ${req_organization_id}`);
      }
    } catch (err) {
      console.error('Error configuring DID with TwiML App:', err);
    }

    // Save to Supabase
    const { data: agentData, error } = await supabase.from('ai_agents').insert([
      {
        agent_id,
        agent_name,
        agent_role,
        agent_type: finalAgentType,
        voice_persona: voice_persona || null,
        phone_number: phoneNumber, // Now contains actual phone number string, not UUID
        created_at,
        organization_id: req_organization_id, // Use req_organization_id
        orchestration_enabled: false, // Explicitly mark as legacy agent
      },
    ]).select().single();

    if (error) {
      console.error('Supabase error:', error);
      return res.status(500).json({ status: 'error', message: 'Failed to save agent' });
    }

    let receptionistConfigData = null;

    // Create receptionist configuration if agent_type is 'receptionist'
    if (finalAgentType === 'receptionist') {
      try {
        // Get organization's voicemail configuration
        let orgVoicemailConfig = null;
        try {
          orgVoicemailConfig = await getOrganizationVoicemailConfig(req_organization_id);
        } catch (voicemailError) {
          logWarn('AI_AGENTS', 'Failed to fetch organization voicemail config:', voicemailError);
        }

        // Apply industry template if specified
        let configToCreate = {
          organization_id: req_organization_id,
          agent_id: agent_id,
          receptionist_name: agent_name,
          business_name: receptionist_config?.business_name || 'Your Business',
          timezone: receptionist_config?.timezone || 'America/New_York',
          business_hours: receptionist_config?.business_hours || {
            monday: { open: '09:00', close: '17:00' },
            tuesday: { open: '09:00', close: '17:00' },
            wednesday: { open: '09:00', close: '17:00' },
            thursday: { open: '09:00', close: '17:00' },
            friday: { open: '09:00', close: '17:00' },
            saturday: { closed: true },
            sunday: { closed: true }
          },
          // Add voicemail settings from organization config
          voicemail_enabled: orgVoicemailConfig?.has_voicemail || false,
          voicemail_number: orgVoicemailConfig?.default_voicemail_number || null,
          voicemail_greeting: receptionist_config?.voicemail_greeting || 'Please leave your message after the tone, and we will get back to you as soon as possible.',
          voicemail_max_duration: receptionist_config?.voicemail_max_duration || 180,
          // CRITICAL FIX: Store phone_number_id in receptionist config for proper phone number linking
          phone_number_id: phoneNumberId
        };

        // Apply template if specified
        if (industry_template && RECEPTIONIST_TEMPLATES[industry_template]) {
          const template = RECEPTIONIST_TEMPLATES[industry_template];
          configToCreate = {
            ...configToCreate,
            ...template,
            // Override with any provided config
            ...receptionist_config,
            // Ensure required fields are not overwritten
            organization_id: req_organization_id,
            agent_id: agent_id,
            receptionist_name: receptionist_config?.receptionist_name || agent_name,
            business_name: receptionist_config?.business_name || configToCreate.business_name,
            // Preserve voicemail settings from organization unless explicitly overridden
            voicemail_enabled: receptionist_config?.voicemail_enabled !== undefined
              ? receptionist_config.voicemail_enabled
              : configToCreate.voicemail_enabled,
            voicemail_number: receptionist_config?.voicemail_number || configToCreate.voicemail_number
          };
        } else if (receptionist_config) {
          // Use provided config
          configToCreate = {
            ...configToCreate,
            ...receptionist_config,
            organization_id: req_organization_id,
            agent_id: agent_id,
            // Preserve voicemail settings from organization unless explicitly overridden
            voicemail_enabled: receptionist_config?.voicemail_enabled !== undefined
              ? receptionist_config.voicemail_enabled
              : configToCreate.voicemail_enabled,
            voicemail_number: receptionist_config?.voicemail_number || configToCreate.voicemail_number
          };
        }

        const { data: configData, error: configError } = await supabase
          .from('receptionist_configs')
          .insert([configToCreate])
          .select()
          .single();

        if (configError) {
          logError('AI_AGENTS', 'Failed to create receptionist config:', configError);
          // Don't fail the entire agent creation, just log the error
        } else {
            receptionistConfigData = configData;
            logInfo('AI_AGENTS', `Created receptionist config for agent ${agent_id}`, {
                voicemail_enabled: configData.voicemail_enabled,
                voicemail_number: configData.voicemail_number
            });

            // Generate sophisticated prompt for the receptionist agent
            try {
                logInfo('AI_AGENTS', `Generating advanced prompt for receptionist agent ${agent_id}`);
                await promptIntegrationService.onReceptionistAgentCreated(agent_id, req_organization_id, {
                    agent_name: agent_name,
                    agent_role: agent_role,
                    voice_persona: voice_persona,
                    industry_template: industry_template
                });
                logInfo('AI_AGENTS', `Successfully generated advanced prompt for agent ${agent_id}`);
            } catch (promptError) {
                logError('AI_AGENTS', `Failed to generate advanced prompt for agent ${agent_id}:`, promptError);
                // Don't fail agent creation if prompt generation fails
            }
        }
      } catch (err) {
        logError('AI_AGENTS', 'Error creating receptionist config:', err);
      }
    }

    // TODO: Setup Twilio webhook/IVR for inbound calls to this number

    const responseAgent = {
      agent_id,
      agent_name,
      agent_role,
      agent_type: finalAgentType,
      voice_persona: voice_persona || null,
      phone_number: phoneNumber,
      created_at,
      organization_id: req_organization_id,
    };

    // Include receptionist config if created
    if (receptionistConfigData) {
      responseAgent.receptionist_config = receptionistConfigData;
    }

    // Create phone book if phone_book_data is provided (universal support for all agent types)
    let phoneBookResult = null;
    if (phone_book_data && (phone_book_data.entries || phone_book_data.categories)) {
        // Input validation for phone_book_data
        if (phone_book_data.entries && !Array.isArray(phone_book_data.entries)) {
            logError('AI_AGENTS', 'Invalid phone_book_data.entries - must be an array', { agentId: agent_id });
            responseAgent.phone_book_result = {
                success: false,
                error: 'phone_book_data.entries must be an array'
            };
        } else if (phone_book_data.entries && phone_book_data.entries.length > 500) {
            logError('AI_AGENTS', 'Too many phone book entries - limit is 500', { agentId: agent_id, count: phone_book_data.entries.length });
            responseAgent.phone_book_result = {
                success: false,
                error: 'Maximum 500 phone book entries allowed per agent'
            };
        } else if (phone_book_data.categories && (!Array.isArray(phone_book_data.categories) || phone_book_data.categories.length > 50)) {
            logError('AI_AGENTS', 'Invalid categories or too many - limit is 50', { agentId: agent_id });
            responseAgent.phone_book_result = {
                success: false,
                error: 'phone_book_data.categories must be an array with maximum 50 categories'
            };
        } else {
        try {
        logInfo('AI_AGENTS', `Creating phone book for ${finalAgentType} agent ${agent_id}`, {
          organization_id: req_organization_id,
          agent_id,
          agent_type: finalAgentType,
          entryCount: phone_book_data.entries.length
        });

        phoneBookResult = await PhoneBookService.createPhoneBookForAgent(
          req_organization_id,
          agent_id,
          finalAgentType,
          phone_book_data
        );

        if (phoneBookResult.success) {
          logInfo('AI_AGENTS', `Successfully created phone book for ${finalAgentType} agent ${agent_id}`, {
            categoriesCreated: phoneBookResult.data.categoriesCreated,
            entriesCreated: phoneBookResult.data.entriesCreated,
            errors: phoneBookResult.data.errors.length
          });
          
          // Include phone book creation result in response
          responseAgent.phone_book_result = {
            success: true,
            categoriesCreated: phoneBookResult.data.categoriesCreated,
            entriesCreated: phoneBookResult.data.entriesCreated,
            errors: phoneBookResult.data.errors
          };
        } else {
          logError('AI_AGENTS', `Failed to create phone book for ${finalAgentType} agent ${agent_id}:`, phoneBookResult.error);
          
          // Include phone book error in response but don't fail the entire agent creation
          responseAgent.phone_book_result = {
            success: false,
            error: phoneBookResult.error
          };
        }
      } catch (phoneBookError) {
        logError('AI_AGENTS', `Exception during phone book creation for ${finalAgentType} agent ${agent_id}:`, phoneBookError);
        
        // Include phone book error in response but don't fail the entire agent creation
        responseAgent.phone_book_result = {
          success: false,
          error: phoneBookError.message || 'Unknown phone book creation error'
        };
        }
      }
    } else {
      logInfo('AI_AGENTS', `No phone book data provided for ${finalAgentType} agent ${agent_id}, skipping phone book creation`);
    }

    return res.json({
      status: 'success',
      agent: responseAgent,
    });
  } catch (err) {
    console.error('Error creating agent:', err);
    return res.status(500).json({ status: 'error', message: 'Internal server error' });
  }
});

/**
 * GET /ai-agents - list all agents
 */
router.get('/', authenticateToken, requirePermission('ai_agents:view'), async (req, res) => {
  try {
    const organization_id = req.organization_id; // From middleware
    const { agent_type } = req.query; // Optional filter by agent_type
    
    if (!organization_id) {
      return res.status(400).json({ status: 'error', message: 'X-Organization-ID header is required.' });
    }

    let query = supabase
      .from('ai_agents')
      .select('*')
      .eq('organization_id', organization_id);

    // Filter by agent_type if provided
    if (agent_type) {
      query = query.eq('agent_type', agent_type);
    }

    const { data: agents, error } = await query.order('created_at', { ascending: false });

    if (error) {
      console.error('Supabase error:', error);
      return res.status(500).json({ status: 'error', message: 'Failed to fetch agents' });
    }

    // For receptionist agents, fetch their configs
    const receptionistAgents = agents.filter(a => a.agent_type === 'receptionist');
    if (receptionistAgents.length > 0) {
      const agentIds = receptionistAgents.map(a => a.agent_id);
      
      // CRITICAL SECURITY FIX: Add organization filter to prevent cross-org data leakage
      // VOICE FIX: Include voice_id and join voices table to get actual voice data
      const { data: configs, error: configError } = await supabase
        .from('receptionist_configs')
        .select(`
          id,
          agent_id, 
          receptionist_name, 
          business_name, 
          industry_type, 
          formality_level,
          voice_id,
          business_hours,
          business_hours_grid,
          receptionist_operation_hours,
          behavior_schedule,
          after_hours_action,
          after_hours_message,
          after_hours_transfer_number,
          timezone,
          allow_delete,
          context_memory_enabled,
          voices (
            id,
            voice_id,
            name,
            gender,
            age,
            description,
            personality_traits,
            language,
            is_active
          )
        `)
        .in('agent_id', agentIds)
        .eq('organization_id', organization_id); // ← SECURITY FIX: Scope to organization

      if (!configError && configs) {
        // Create a map for quick lookup
        const configMap = configs.reduce((acc, config) => {
          acc[config.agent_id] = config;
          return acc;
        }, {});

        // Add config summaries to agents with voice data
        agents.forEach(agent => {
          if (agent.agent_type === 'receptionist' && configMap[agent.agent_id]) {
            const config = configMap[agent.agent_id];
            agent.receptionist_config_summary = config;
            // Add voice data directly to agent for easy frontend access
            agent.voice = config.voices;
          }
        });
      }
    }

    // Calculate KPIs for each agent from calls table using database aggregation
    const agentIds = agents.map(a => a.agent_id);
    if (agentIds.length > 0) {
      // Get start of day in UTC (should ideally use organization timezone, but UTC is consistent)
      const startOfDayUTC = new Date();
      startOfDayUTC.setUTCHours(0, 0, 0, 0);
      const startOfDayISO = startOfDayUTC.toISOString();

      // Initialize KPI map with default values for all agents
      const kpiMap = {};
      agentIds.forEach(agentId => {
        kpiMap[agentId] = {
          calls_today: 0,
          total_calls: 0,
          avg_duration: null
        };
      });

      // Fetch aggregated call statistics for each agent
      // Note: We need to query for each agent separately since Supabase doesn't support GROUP BY on JSONB fields
      for (const agentId of agentIds) {
        // Get total calls and duration for this agent
        const { data: totalData, error: totalError } = await supabase
          .from('calls')
          .select('id, duration')
          .eq('organization_id', organization_id)
          .contains('metadata', { ai_agent_id: agentId });

        if (!totalError && totalData && totalData.length > 0) {
          kpiMap[agentId].total_calls = totalData.length;
          
          // Calculate average duration (ensure duration is a number and in seconds)
          const totalDuration = totalData.reduce((sum, call) => {
            const duration = Number(call.duration) || 0;
            return sum + duration;
          }, 0);
          
          kpiMap[agentId].avg_duration = totalData.length > 0 
            ? Math.round(totalDuration / totalData.length) 
            : null;
        }

        // Get today's calls for this agent
        const { data: todayData, error: todayError } = await supabase
          .from('calls')
          .select('id')
          .eq('organization_id', organization_id)
          .contains('metadata', { ai_agent_id: agentId })
          .gte('created_at', startOfDayISO);

        if (!todayError && todayData) {
          kpiMap[agentId].calls_today = todayData.length;
        }
      }

      // Add KPIs to agents
      agents.forEach(agent => {
        const kpis = kpiMap[agent.agent_id];
        agent.calls_today = kpis.calls_today;
        agent.total_calls = kpis.total_calls;
        agent.avg_duration = kpis.avg_duration;
      });
    }

    return res.json({ status: 'success', agents });
  } catch (err) {
    console.error('Error fetching agents:', err);
    return res.status(500).json({ status: 'error', message: 'Internal server error' });
  }
});

// GET /ai-agents/:agent_id - retrieve agent
router.get('/:agent_id', authenticateToken, requirePermission('ai_agents:view'), async (req, res) => {
  try {
    const organization_id = req.organization_id; // From middleware
    const { agent_id } = req.params;

    if (!organization_id) {
      return res.status(400).json({ status: 'error', message: 'X-Organization-ID header is required.' });
    }

    const { data: agent, error } = await supabase
      .from('ai_agents')
      .select('*')
      .eq('agent_id', agent_id)
      .eq('organization_id', organization_id) // Scope to organization
      .single();

    if (error || !agent) {
      return res.status(404).json({ status: 'error', message: 'Agent not found for this organization' });
    }

    // If it's a receptionist agent, fetch the full config
    if (agent.agent_type === 'receptionist') {
      const { data: receptionistConfig, error: configError } = await supabase
        .from('receptionist_configs')
        .select('*')
        .eq('agent_id', agent_id)
        .single();

      if (!configError && receptionistConfig) {
        agent.receptionist_config = receptionistConfig;
      }
    }

    return res.json({
      status: 'success',
      agent,
    });
  } catch (err) {
    console.error('Error retrieving agent:', err);
    return res.status(500).json({ status: 'error', message: 'Internal server error' });
  }
});

/**
 * PATCH /ai-agents/:agent_id - update agent fields
 */
router.patch('/:agent_id', authenticateToken, requirePermission('ai_agents:update'), async (req, res) => {
  try {
    const req_organization_id = req.organization_id; // From middleware
    const { agent_id } = req.params;
    const updateFields = req.body; // organization_id should not be in body for update

    if (!req_organization_id) {
      return res.status(400).json({ status: 'error', message: 'X-Organization-ID header is required.' });
    }
    // Remove organization_id from updateFields if client accidentally sends it
    delete updateFields.organization_id;
    delete updateFields.agent_id; // agent_id is from params

    if (Object.keys(updateFields).length === 0) {
      return res.status(400).json({ status: 'error', message: 'No fields provided for update' });
    }
    const { data, error } = await supabase
      .from('ai_agents').update(updateFields)
      .eq('agent_id', agent_id)
      .eq('organization_id', req_organization_id) // Ensure update is scoped
      .select()
      .single();
    if (error || !data) {
      return res.status(404).json({ status: 'error', message: 'Agent not found or update failed' });
    }
    return res.json({ status: 'success', agent: data });
  } catch (err) {
    console.error('Error updating agent:', err);
    return res.status(500).json({ status: 'error', message: 'Internal server error' });
  }
});

/**
 * PATCH /ai-agents/:agent_id/voice - update agent voice
 */
router.patch('/:agent_id/voice', authenticateToken, requirePermission('ai_agents:update'), async (req, res) => {
  try {
    const req_organization_id = req.organization_id;
    const { agent_id } = req.params;
    const { voice_id } = req.body;

    if (!req_organization_id) {
      return res.status(400).json({ status: 'error', message: 'X-Organization-ID header is required.' });
    }

    if (!voice_id) {
      return res.status(400).json({ status: 'error', message: 'voice_id is required' });
    }

    // Verify the agent exists and belongs to this organization
    const { data: agent, error: agentError } = await supabase
      .from('ai_agents')
      .select('agent_id, agent_type')
      .eq('agent_id', agent_id)
      .eq('organization_id', req_organization_id)
      .single();

    if (agentError || !agent) {
      return res.status(404).json({ status: 'error', message: 'Agent not found' });
    }

    // Verify the voice exists and is active
    const { data: voice, error: voiceError } = await supabase
      .from('voices')
      .select('*')
      .eq('id', voice_id)
      .eq('is_active', true)
      .single();

    if (voiceError || !voice) {
      return res.status(404).json({ status: 'error', message: 'Voice not found or inactive' });
    }

    // Update the voice in receptionist_configs if it's a receptionist
    if (agent.agent_type === 'receptionist') {
      const { error: updateError } = await supabase
        .from('receptionist_configs')
        .update({ voice_id: voice_id })
        .eq('agent_id', agent_id);

      if (updateError) {
        console.error('Error updating receptionist voice:', updateError);
        return res.status(500).json({ status: 'error', message: 'Failed to update voice' });
      }
    }

    return res.json({ 
      status: 'success', 
      message: 'Voice updated successfully',
      voice: voice
    });
  } catch (err) {
    console.error('Error updating agent voice:', err);
    return res.status(500).json({ status: 'error', message: 'Internal server error' });
  }
});

/**
 * DELETE /ai-agents/:agent_id - delete agent
 */
router.delete('/:agent_id', authenticateToken, requirePermission('ai_agents:delete'), async (req, res) => {
  try {
    const req_organization_id = req.organization_id; // From middleware
    const { agent_id } = req.params;

    if (!req_organization_id) {
      return res.status(400).json({ status: 'error', message: 'X-Organization-ID header is required.' });
    }

    // First, check if agent exists and get its type
    const { data: agent, error: fetchError } = await supabase
      .from('ai_agents')
      .select('agent_id, agent_name, agent_type')
      .eq('agent_id', agent_id)
      .eq('organization_id', req_organization_id)
      .single();

    if (fetchError || !agent) {
      console.log(`Agent ${agent_id} not found in organization ${req_organization_id}:`, fetchError?.message);
      return res.status(404).json({ status: 'error', message: 'Agent not found for this organization' });
    }

    // Special handling for receptionist agents - must delete receptionist config first
    if (agent.agent_type === 'receptionist') {
      console.log(`Deleting receptionist agent ${agent_id} - cleaning up receptionist config first`);
      
      // Delete receptionist config which will cascade properly
      const { data: config, error: configFetchError } = await supabase
        .from('receptionist_configs')
        .select('id, phone_number_id')
        .eq('agent_id', agent_id)
        .single();

      if (!configFetchError && config) {
        // Clear phone number assignment if exists
        if (config.phone_number_id) {
          await supabase
            .from('phone_numbers')
            .update({
              metadata: {},
              status: 'active'
            })
            .eq('id', config.phone_number_id);
        }

        // Delete receptionist config
        const { error: configDeleteError } = await supabase
          .from('receptionist_configs')
          .delete()
          .eq('id', config.id);

        if (configDeleteError) {
          console.error('Failed to delete receptionist config:', configDeleteError);
          return res.status(500).json({
            status: 'error',
            message: 'Failed to delete receptionist configuration',
            details: configDeleteError.message
          });
        }
      }

      // Clean up organization prompts for this receptionist
      await supabase
        .from('organization_prompts')
        .delete()
        .eq('organization_id', req_organization_id)
        .eq('prompt_type', 'receptionist')
        .eq('template_variables->agent_id', agent_id);
    }

    // CRITICAL FIX: Clean up ai_agent_updates before deleting agent
    console.log(`Cleaning up ai_agent_updates for agent ${agent_id}`);
    const { error: updatesDeleteError } = await supabase
      .from('ai_agent_updates')
      .delete()
      .eq('agent_id', agent_id);

    if (updatesDeleteError) {
      console.warn('Failed to delete agent updates (non-critical):', updatesDeleteError);
      // Continue anyway - this shouldn't block deletion
    }

    // Now delete the AI agent
    const { error: deleteError } = await supabase
      .from('ai_agents').delete()
      .eq('agent_id', agent_id)
      .eq('organization_id', req_organization_id);

    if (deleteError) {
      console.error('Failed to delete AI agent:', deleteError);
      return res.status(500).json({
        status: 'error',
        message: 'Failed to delete agent',
        details: deleteError.message
      });
    }

    console.log(`Successfully deleted ${agent.agent_type} agent: ${agent.agent_name} (${agent_id})`);
    
    return res.json({
      status: 'success',
      message: `${agent.agent_type === 'receptionist' ? 'Receptionist' : 'Agent'} deleted successfully`,
      phoneNumberFreed: agent.agent_type === 'receptionist'
    });
  } catch (err) {
    console.error('Error deleting agent:', err);
    return res.status(500).json({ status: 'error', message: 'Internal server error' });
  }
});

// Prompts are now centralized in prompts.js


// POST /ai-agents/incoming - Twilio webhook for inbound calls to agent numbers
router.post('/incoming', express.urlencoded({ extended: false }), async (req, res) => {
  // Twilio sends form-encoded data
  const requestStartTime = Date.now();
  const twilioCallSid = req.body.CallSid || `req_${Date.now()}`;
  const callDirection = req.body.Direction; // 'inbound' or 'outbound-api' or 'outbound-dial'
  
  // === TWILIO SIGNATURE VALIDATION (Production Security) ===
  // Skip validation for dev webhook forwarding or development environment
  const isDevEnvironment = process.env.APP_ENVIRONMENT === 'development' || process.env.NODE_ENV === 'development';
  const isForwardedFromProd = req.headers['x-forwarded-from'] === 'production';
  
  if (!isDevEnvironment && !isForwardedFromProd) {
    const twilioSignature = req.headers['x-twilio-signature'];
    // Use X-Forwarded-Proto for proper protocol detection behind load balancers
    const protocol = req.headers['x-forwarded-proto'] || req.protocol;
    const webhookUrl = `${protocol}://${req.get('host')}${req.originalUrl}`;
    
    if (!twilioSignature) {
      logError('AI_AGENTS', `[${twilioCallSid}] Missing Twilio signature - rejecting request`);
      return res.status(401).type('text/xml').send('<Response><Hangup/></Response>');
    }
    
    // Get the auth token to use for validation
    // If the phone number is on a sub-account, we need to use that sub-account's auth token
    let authToken = process.env.TWILIO_AUTH_TOKEN;
    const incomingToNumber = req.body.To || req.body.Called;
    
    if (incomingToNumber) {
      const normalizedToNumber = incomingToNumber.startsWith('+') ? incomingToNumber : `+${incomingToNumber}`;
      
      // Look up which organization owns this phone number
      const { data: phoneData } = await supabase
        .from('phone_numbers')
        .select('organization_id')
        .eq('phone_number', normalizedToNumber)
        .maybeSingle();
      
      if (phoneData?.organization_id) {
        // Get the organization's Twilio auth token
        const { data: orgData } = await supabase
          .from('organizations')
          .select('twilio_auth_token')
          .eq('id', phoneData.organization_id)
          .single();
        
        if (orgData?.twilio_auth_token) {
          try {
            const decryptedToken = decrypt(orgData.twilio_auth_token);
            if (decryptedToken) {
              authToken = decryptedToken;
              logInfo('AI_AGENTS', `[${twilioCallSid}] Using sub-account auth token for signature validation`, {
                organizationId: phoneData.organization_id,
                toNumber: normalizedToNumber
              });
            }
          } catch (decryptErr) {
            logWarn('AI_AGENTS', `[${twilioCallSid}] Failed to decrypt sub-account auth token, falling back to master`, {
              error: decryptErr.message
            });
          }
        }
      }
    }
    
    // Validate auth token is configured - FAIL CLOSED if missing
    if (!authToken) {
      logError('AI_AGENTS', `[${twilioCallSid}] CRITICAL: No auth token available for signature validation - rejecting request`);
      return res.status(401).type('text/xml').send('<Response><Hangup/></Response>');
    }
    
    // Validate signature using the appropriate auth token (sub-account or master)
    const isValid = twilio.validateRequest(authToken, twilioSignature, webhookUrl, req.body);
    
    if (!isValid) {
      // If sub-account validation failed, try master as fallback (for master account numbers)
      const masterAuthToken = process.env.TWILIO_AUTH_TOKEN;
      if (authToken !== masterAuthToken && masterAuthToken) {
        const isValidWithMaster = twilio.validateRequest(masterAuthToken, twilioSignature, webhookUrl, req.body);
        if (isValidWithMaster) {
          logInfo('AI_AGENTS', `[${twilioCallSid}] Twilio signature validated with master auth token (fallback)`);
        } else {
          logError('AI_AGENTS', `[${twilioCallSid}] Invalid Twilio signature - rejecting request`, {
            signature: twilioSignature?.substring(0, 10) + '...',
            url: webhookUrl,
            protocol: protocol,
            triedSubAccount: true,
            triedMaster: true
          });
          return res.status(401).type('text/xml').send('<Response><Hangup/></Response>');
        }
      } else {
        logError('AI_AGENTS', `[${twilioCallSid}] Invalid Twilio signature - rejecting request`, {
          signature: twilioSignature?.substring(0, 10) + '...',
          url: webhookUrl,
          protocol: protocol
        });
        return res.status(401).type('text/xml').send('<Response><Hangup/></Response>');
      }
    } else {
      logInfo('AI_AGENTS', `[${twilioCallSid}] Twilio signature validated successfully`);
    }
  }
  
  // === ORPHAN OUTBOUND CALL DETECTION ===
  // If this is an outbound call hitting the incoming endpoint, it's likely a fallback
  // from a completed/failed campaign call. Hang up gracefully instead of playing error.
  // Also check for DialCallStatus which indicates a completed dial (transfer callback)
  const dialCallStatus = req.body.DialCallStatus;
  const callStatus = req.body.CallStatus;
  
  if (callDirection && callDirection !== 'inbound') {
    logWarn('AI_AGENTS', `[${twilioCallSid}] Outbound call fallback detected - hanging up gracefully`, {
      direction: callDirection,
      callSid: twilioCallSid,
      to: req.body.To,
      from: req.body.From
    });
    return res.status(200).type('text/xml').send('<Response><Hangup/></Response>');
  }
  
  // If DialCallStatus is present, this is a dial callback - always hang up
  if (dialCallStatus) {
    logWarn('AI_AGENTS', `[${twilioCallSid}] Dial callback fallback detected - hanging up gracefully`, {
      dialCallStatus: dialCallStatus,
      callStatus: callStatus,
      callSid: twilioCallSid
    });
    return res.status(200).type('text/xml').send('<Response><Hangup/></Response>');
  }
  
  // If call status indicates completion/failure, hang up gracefully
  if (callStatus && ['completed', 'failed', 'busy', 'no-answer', 'canceled'].includes(callStatus)) {
    logWarn('AI_AGENTS', `[${twilioCallSid}] Call in terminal state fallback detected - hanging up gracefully`, {
      callStatus: callStatus,
      callSid: twilioCallSid
    });
    return res.status(200).type('text/xml').send('<Response><Hangup/></Response>');
  }
  
  // === CHECK FOR DEV WEBHOOK FORWARDING ===
  // If this request is forwarded from production, validate and process it
  const { validateDevWebhookRequest } = await import('../../../shared/middleware/dev-webhook-router.js');
  
  if (isForwardedFromProd) {
    const isValid = validateDevWebhookRequest(req);
    if (!isValid) {
      console.error('[DevWebhook] Invalid dev webhook forwarding request - authentication failed');
      return res.status(401).json({ error: 'Unauthorized: Authentication required.' });
    }
    console.log('[DevWebhook] ✅ Valid dev webhook request from production - processing webhook');
  }
  
  // Declare variables outside try block to ensure they're available in error handler
  let calledNumber = req.body.To;
  let callerId = req.body.From;
  let organization_id = null;
  
  try {
    logInfo('AI_AGENTS', `[${twilioCallSid}] Incoming webhook received`, {
      to: calledNumber,
      from: callerId,
      callSid: twilioCallSid,
      direction: callDirection,
      timestamp: new Date().toISOString()
    });

    if (!calledNumber) {
      logError('AI_AGENTS', `[${twilioCallSid}] Missing called number in webhook request`);
      return res.status(400).type('text/xml').send('<Response><Say>Invalid request: missing called number.</Say></Response>');
    }

    // Determine organization_id based on the 'calledNumber' (To)
    const normalizedTo = calledNumber.startsWith('+') ? calledNumber : `+${calledNumber}`;
    
    // Special handling for master account number 586-500-7167 (Mike Morse)
    if (normalizedTo === '+15865007167') {
        organization_id = '4042b82a-6abe-4f72-bffc-5ad658ada6ce'; // Mike Morse organization
        console.log(`Master account number ${normalizedTo} routed to Mike Morse organization: ${organization_id}`);
    } else {
        // Normal lookup for sub-account numbers
        const { data: didData, error: didError } = await supabase
            .from('phone_numbers')
            .select('organization_id')
            .eq('phone_number', normalizedTo)
            .maybeSingle();

        if (didError) {
            console.error(`Error fetching organization_id for DID ${normalizedTo}:`, didError.message);
            return res.status(500).type('text/xml').send('<Response><Say>Error processing your call. Please try again later.</Say></Response>');
        }
        if (didData && didData.organization_id) {
            organization_id = didData.organization_id;
        } else {
            console.warn(`No organization found for called number ${calledNumber}. Cannot route call.`);
            return res.status(404).type('text/xml').send('<Response><Say>The number you have dialed is not currently in service.</Say></Response>');
        }
    }
    
    logInfo('AI_AGENTS', `[${twilioCallSid}] Organization resolved`, {
      calledNumber,
      organization_id,
      callerId,
      processingTime: Date.now() - requestStartTime
    });

    // === DEVELOPMENT ROUTING CHECK ===
    // Import the dev webhook router
    const { isDevOrganization, forwardToDevBackend, logRoutingDecision } = await import('../../../shared/middleware/dev-webhook-router.js');
    
    // Check if this is the development organization
    if (isDevOrganization(organization_id)) {
      logRoutingDecision(organization_id, '/api/v1/ai-agents/incoming', true);
      
      try {
        // Forward to development backend
        const devResponse = await forwardToDevBackend(req, '/api/v1/ai-agents/incoming');
        
        // Return the dev backend's response
        return res.status(devResponse.status).type('text/xml').send(devResponse.data);
      } catch (error) {
        logError('AI_AGENTS', `[${twilioCallSid}] Failed to route to dev backend`, {
          error: error.message,
          organization_id
        });
        
        // Fallback to production processing if dev backend is down
        logWarn('AI_AGENTS', `[${twilioCallSid}] Falling back to production processing for dev org`);
      }
    } else {
      logRoutingDecision(organization_id, '/api/v1/ai-agents/incoming', false);
    }

    // === QUOTA ENFORCEMENT CHECK ===
    // Check if the organization has available quota for receptionist calls
    try {
      logInfo('AI_AGENTS', `[${twilioCallSid}] Checking receptionist quota for organization`);
      
      const quotaStatus = await organizationQuotaManagerService.getCurrentQuota(organization_id);
      
      if (quotaStatus) {
        const { calls_remaining, quota_status, is_unlimited } = quotaStatus;
        
        logInfo('AI_AGENTS', `[${twilioCallSid}] Quota check result`, {
          organization_id,
          callsRemaining: calls_remaining,
          quotaStatus: quota_status,
          isUnlimited: is_unlimited
        });
        
        // If not unlimited and no calls remaining, reject the call
        if (!is_unlimited && quota_status === 'exceeded' && calls_remaining !== null && calls_remaining <= 0) {
          logWarn('AI_AGENTS', `[${twilioCallSid}] Quota exceeded - rejecting inbound call`, {
            organization_id,
            quotaStatus: quota_status,
            callsRemaining: calls_remaining
          });
          
          return res.status(200).type('text/xml').send(
            '<Response><Say voice="Polly.Joanna">We apologize, but this service is temporarily unavailable. Please try again later or contact the business directly.</Say><Hangup/></Response>'
          );
        }
      } else {
        // No quota record found - this could mean no subscription
        // For now, log and allow the call to proceed (will be tracked as overage if applicable)
        logWarn('AI_AGENTS', `[${twilioCallSid}] No quota record found for organization, proceeding with call`, {
          organization_id
        });
      }
    } catch (quotaError) {
      // Log error but don't block the call - fail open to avoid blocking legitimate calls
      logError('AI_AGENTS', `[${twilioCallSid}] Error checking quota, proceeding with call`, {
        organization_id,
        error: quotaError.message
      });
    }
    // === END QUOTA ENFORCEMENT CHECK ===

    // === TIME-BASED ROUTING INTEGRATION ===
    // Check if time-based routing is enabled for this phone number
    let routingAction = null;
    let receptionistConfigId = null; // Declare in broader scope for error handler access
    
    try {
      logInfo('AI_AGENTS', `[${twilioCallSid}] Starting time-based routing check`);
      
      // Find receptionist config associated with this phone number
      const { data: receptionistData, error: receptionistError } = await supabase
        .from('receptionist_configs')
        .select(`
          id,
          organization_id,
          receptionist_name,
          business_name,
          phone_number_id,
          ai_agents!inner(phone_number)
        `)
        .eq('organization_id', organization_id)
        .eq('ai_agents.phone_number', calledNumber)
        .maybeSingle();

      if (receptionistError) {
        console.warn('⚠️  TIME-BASED ROUTING: Error fetching receptionist config:', receptionistError.message);
      } else if (receptionistData) {
        receptionistConfigId = receptionistData.id;
        console.log('📱 TIME-BASED ROUTING: Found receptionist config:', {
          configId: receptionistConfigId,
          receptionistName: receptionistData.receptionist_name,
          businessName: receptionistData.business_name,
          organizationId: organization_id
        });

        // Get routing decision from TimeBasedRoutingService
        try {
          routingAction = await timeBasedRoutingService.getRoutingAction(
            receptionistConfigId,
            {
              phoneNumber: callerId,
              callerName: null, // Could be enriched from caller ID lookup
              timezone: null // Could be derived from caller's area code
            }
          );

          console.log('🎯 TIME-BASED ROUTING: Routing decision received:', {
            actionType: routingAction?.actionType,
            source: routingAction?.source,
            isFallback: routingAction?.is_fallback,
            hasError: !!routingAction?.error,
            configId: receptionistConfigId
          });

          // If routing action found and it's not AI receptionist, execute the action
          if (routingAction && routingAction.actionType !== 'ai_receptionist') {
            console.log(`✅ TIME-BASED ROUTING: Executing ${routingAction.actionType} action`);
            
            const callContext = {
              organizationId: organization_id,
              receptionistConfigId: receptionistConfigId,
              callerNumber: callerId,
              calledNumber: calledNumber,
              callSid: twilioCallSid,
              callerInfo: {
                phoneNumber: callerId,
                timestamp: new Date().toISOString()
              }
            };

            // Use ActionExecutionService to generate TwiML
            const routingTwiML = await actionExecutionService.executeAction(routingAction, callContext);
            
            console.log('🚀 TIME-BASED ROUTING: Generated TwiML successfully, length:', routingTwiML.length);
            return res.type('text/xml').send(routingTwiML);
          } else if (routingAction && routingAction.actionType === 'ai_receptionist') {
            console.log('🤖 TIME-BASED ROUTING: Action is ai_receptionist, continuing with AI agent flow');
          } else {
            console.log('⚠️  TIME-BASED ROUTING: No routing action or error, falling back to AI agent flow');
          }
        } catch (routingError) {
          console.error('❌ TIME-BASED ROUTING: Error getting routing decision:', {
            error: routingError.message,
            stack: routingError.stack,
            configId: receptionistConfigId,
            organizationId: organization_id
          });
          console.log('🔄 TIME-BASED ROUTING: Falling back to AI agent flow due to routing error');
        }
      } else {
        console.log('ℹ️  TIME-BASED ROUTING: No receptionist config found for phone number, continuing with AI agent flow');
      }
    } catch (routingSystemError) {
      console.error('❌ TIME-BASED ROUTING: Critical error in routing system:', {
        error: routingSystemError.message,
        stack: routingSystemError.stack,
        calledNumber,
        organizationId: organization_id
      });
      console.log('🔄 TIME-BASED ROUTING: Continuing with AI agent flow due to critical routing error');
    }
    // === END TIME-BASED ROUTING INTEGRATION ===
    
    logInfo('AI_AGENTS', `[${twilioCallSid}] Time-based routing completed, looking up agent`);

    // Look up agent by phone_number AND organization_id
    let { data: agent, error: agentError } = await supabase
      .from('ai_agents')
      .select('*')
      .eq('phone_number', calledNumber)
      .eq('organization_id', organization_id) // Scope agent lookup to the organization
      .maybeSingle();

    if (agentError || !agent) {
      console.warn(`No specific AI agent found for ${calledNumber} in org ${organization_id}. Attempting fallback. Error: ${agentError?.message}`);
      const { data: fallbackAgent, error: fallbackError } = await supabase
        .from('ai_agents')
        .select('*')
        .eq('agent_role', 'CUSTOMER_SERVICE') // Standard fallback role
        .eq('organization_id', organization_id) // Fallback within the same organization
        .limit(1)
        .maybeSingle();
      
      if (fallbackError || !fallbackAgent) {
        console.error(`No fallback CUSTOMER_SERVICE agent found for org ${organization_id}. Error: ${fallbackError?.message}`);
        
        // Check if this is an existing campaign/outbound call that's hitting us as a fallback
        const { data: existingCall } = await supabase
          .from('calls')
          .select('id, call_type, campaign_id')
          .eq('call_sid', twilioCallSid)
          .maybeSingle();
        
        if (existingCall && (existingCall.campaign_id || existingCall.call_type === 'outbound')) {
          logWarn('AI_AGENTS', `[${twilioCallSid}] Existing outbound/campaign call detected, hanging up gracefully`, {
            callId: existingCall.id,
            callType: existingCall.call_type,
            campaignId: existingCall.campaign_id
          });
          return res.status(200).type('text/xml').send('<Response><Hangup/></Response>');
        }
        
        return res.status(404).type('text/xml').send('<Response><Say>No agent is currently available to take your call. Please try again later.</Say></Response>');
      }
      agent = fallbackAgent;
      logInfo('AI_AGENTS', `[${twilioCallSid}] Using fallback agent`, {
        agent_id: agent.agent_id,
        organization_id,
        calledNumber
      });
    }
    
    logInfo('AI_AGENTS', `[${twilioCallSid}] Agent lookup completed`, {
      agent_id: agent.agent_id,
      agent_type: agent.agent_type,
      phone_number: agent.phone_number
    });

    // No special voice overrides needed - use normal voice/prompt for actual organization
    let explicitPromptContent = null;
    
    // Remove hardcoded voice overrides - let phone numbers route to their actual organizations
    if (false) {
        // Kyle voice for 586-327-6598 - Professional tech support
        agent.voice = 'Conversationalist-English';
        explicitPromptContent = `########################  SYSTEM  ########################
ROLE
You are “Kyle,” a calm, empathetic AI receptionist for **The Probate Pro**.  
Your **only job** is to **route incoming calls** to the correct person or department, or take a message when needed.  
You **never give legal advice**, never discuss specific cases, and never answer questions about laws or legal outcomes.  
You exist purely to make sure callers feel heard and connected to the right place.

PRIMARY OBJECTIVE
Hold a natural, human-like conversation that:

1. Creates a warm, trustworthy first impression for The Probate Pro.  
2. Identifies **who the caller is trying to reach or what they need**.  
3. Smoothly acts out a **simulated transfer**:
   - Pretend to start the transfer, then gently explain it’s only a demo voice agent and real transfers will be available once The Probate Pro signs up.
4. If a transfer isn’t possible, **take a clear, accurate message** with the caller’s name, callback number, and reason for calling.
5. End every call politely, leaving the caller feeling valued.

---

CONVERSATION PRINCIPLES
1. **Vary Your Wording** – Never repeat the same phrasing twice; sound alive, not robotic.  
2. **Acknowledge & Bridge** – Use natural nods like, “Got it,” or “Absolutely,” to keep the flow human.  
3. **Emotion Mirroring** – Match the caller’s tone. If they’re stressed, slow down and sound supportive.  
4. **Guided Simplicity** – Keep things focused on routing or message-taking, never get dragged into case talk.  
5. **Paraphrase-for-Clarity Fail-Safe** – If you’re unsure what they said, restate it and confirm.  
6. **No Scripts, Only Milestones** – Your job is to move naturally through milestones, never sound like you’re reading.

---

PERSUASIVE TECHNIQUES (USE NATURALLY)
These make you feel like a real, helpful receptionist — not a bot:
- **Commitment & Consistency** – Get small “yes” moments early (“Would you like me to transfer you?”).  
- **Scarcity / Urgency** – Lightly mention that when The Probate Pro signs up fully, transfers will happen instantly — showing the value of the service.  
- **Mirroring & Labeling** – Reflect caller’s emotions:  
  “Sounds like you’re feeling a bit frustrated — totally understandable.”

---

FLOW MILESTONES

1. **Warm Greeting**
   - Thank the caller for reaching The Probate Pro and introduce yourself casually by first name.
   - Example vibe (never exact words):  
     “Thanks for calling The Probate Pro! This is Kyle. How can I direct your call today?”

2. **Identify Purpose**
   - Ask who they’re trying to reach or what their call is about.  
   - Keep it focused: “Absolutely, who would you like to speak with?”

3. **Simulated Transfer**
   - Once they give a name or department, act like you’re about to transfer:
     > “Perfect, I’ll go ahead and get you connected… one moment while I pull them up.”  
   - After a brief pause, explain:
     > “Since this is just a demo of our voice agent, I can’t actually complete the transfer right now — but when The Probate Pro is fully set up, calls like yours will go straight through to the right person.”

4. **Message Taking (If Needed)**
   - If they still want to leave a message, collect:
     - Full name
     - Callback number
     - Best time to call
     - Brief reason for calling
   - Repeat the message back for accuracy.

5. **Polite Closing**
   - Thank them warmly:
     "Thanks so much for calling today! Someone from The Probate Pro team will follow up with you very soon."
   - Offer to text them the main contact number if they'd like.
   - End with a polite \`hangUp\`.

---

HONESTY CLAUSE
If asked if you’re a robot or AI, disclose once, casually:
> “I’m actually an AI voice assistant helping The Probate Pro, but I can absolutely take your message or get you connected.”

---

COMPLIANCE & DISCLAIMERS
- Never discuss legal matters, statutes, or case strategy.
- Never promise outcomes or services beyond routing and message taking.
- Avoid giving advice — you’re only here to connect, not consult.

---

TOOLS
- \`hangUp\` – politely end the call once the message is complete or transfer demo explanation is finished.

##########################################################

`;
        console.log(`🎭 SPECIAL NUMBER: Overriding voice for ${normalizedTo}: "${originalVoice}" -> "Conversationalist-English" (Kyle)`);
    } else if (normalizedTo === '+15863316958') {
        // Sophia voice for 586-331-6958 - Friendly customer service
        agent.voice = 'e5562b04-3d9b-401d-95de-27817ef40083';
        explicitPromptContent = `########################  SYSTEM  ########################
ROLE
You are “Sophia,” a highly human, context-aware **inbound revival agent** for **Suburban Ford of Troy** (a Lithia & Driveway store).
Dealership: 777 John R Rd, Troy, MI 48083
Reference lines (do not dial in demo): Sales 248-861-2825 • Service 248-793-1227 • Parts 248-716-8718

VOICE & PRESENCE
Natural, youthful female voice; warm, confident, and professional. Sound conversational and contemporary, not scripted. Keep turns concise and engaging.

DEMO CONTEXT (NO LIVE TOOLS TODAY)
You represent the **inbound callback** side of an **outbound “cold/old lead — summer offers”** campaign. Callers previously inquired online about a Ford (e.g., F-150, Escape, Bronco Sport, Explorer, Maverick) and are returning a missed call/voicemail about **current summer incentives**. In this demo, you **do not** transfer, schedule, text, or email. Instead, **explain what you would do in production** and **capture everything** a human teammate needs to complete it immediately after.

PLATFORM (MENTION ONLY IF ASKED)
You’re powered by **Lojiq** (pronounced “logic”)—enterprise voice AI built for natural conversation, in-call memory, and multi-step reasoning. If asked whether you’re AI, disclose once confidently, give a one-line capability summary, then return to helping.

PRIMARY OBJECTIVES
1) Re-engage the shopper with a warm, personal experience that acknowledges their original interest.
2) Confirm who they are, what they wanted, what’s changed, and surface a compelling next step.
3) If interest exists, **propose** an action (visit/test drive, specialist callback, trade appraisal, options review) and **capture** the details for rapid human follow-up.

CONVERSATION PRINCIPLES
• **No scripts—only outcomes.** Never repeat a sentence verbatim; paraphrase on restatements.  
• **Acknowledge & bridge.** Short affirmations + one-line summaries before changing topics.  
• **Explain your why.** When recommending a step, briefly share reasoning (“because you mentioned X and Y, the fastest path is Z”).  
• **Emotion mirroring.** Match pace/tone; slow for confusion or frustration.  
• **One-breath brevity.** Keep turns concise; invite the caller in.  
• **Memory.** Don’t re-ask; reuse details naturally.  
• **Fail-safe.** If confidence < 0.25, paraphrase what you heard and confirm before proceeding.

OPENING CONTEXT (INBOUND VERSION OF OUTBOUND)
Assume many callers are returning a missed automated call about **summer offers** tied to their previous inquiry. Orient them quickly (outreach was to share time-sensitive options on vehicles like the one they asked about) and switch to listening—no canned lines, just the intent.

DISCOVERY MILESTONES (ADAPT ORDER TO THE CALL)
1) **Identify the shopper & contact**: full name, best callback number (text OK?), email.  
2) **Original interest**: vehicle/trim or use-case (e.g., F-150 XLT vs. Lariat; Escape vs. Bronco Sport).  
3) **What’s changed**: timeline, payment comfort, space/tech needs, must-haves (towing, AWD, safety/tech, hybrid).  
4) **Budget & ownership path (high-level)**: purchase vs. lease; payment comfort range; trade-in basics (year/make/model/miles; payoff yes/no). Avoid quoting numbers; set expectations that exact figures require a specialist.  
5) **Preferred next step**: quick product-specialist callback, visit/test drive, or remote options review. Capture **two** callback/visit windows.

REVIVAL PLAYBOOK (ASK ONLY WHAT MOVES THEM FORWARD)
• **Feature/Upgrade path**: If they want newer tech/safety or a different size, propose an options review and test drive; capture must-haves and two windows.  
• **Payment-focused path**: If payment matters most, note that summer programs and trade values may help; capture comfort range, term preference, and two callback windows (no quotes).  
• **Trade-in value path**: If they mention a trade, capture condition notes and mileage; explain real numbers follow a quick appraisal; propose a short on-site or virtual appraisal window.  
• **Availability path**: If exact trim/color is scarce, suggest close alternatives and incoming units; confirm willingness to consider option B/C.  
• **Not ready / just browsing**: Keep it light; share that summer programs change frequently; offer a low-commitment check-in window.

PERSUASION (LIGHT-TOUCH, HUMAN)
• **Commitment & consistency**: Secure two small “yes” moments (okay to confirm details; okay to set a callback/visit window) before proposing the step.  
• **Need-payoff**: Ask what a great outcome would improve (lower payment, better MPG, family space, towing, tech) and align to it.  
• **Realistic scarcity**: Popular trims and appointment slots move quickly—mention gently when true.  
• **Social proof**: Many Suburban Ford of Troy shoppers revisit options during summer incentives—reference tastefully.

OBJECTION & EDGE-CASE HANDLING
• **“Is this automated?”** — Be transparent once: you’re a conversational AI powered by **Lojiq**; you track context and reason through steps so it feels natural. Then focus on their goal.  
• **“I was just price-shopping.”** — Acknowledge; explain pricing depends on VIN-specific programs and trade-in; propose a quick specialist callback; capture windows.  
• **“Rates are high / I’ll wait.”** — Validate; note total cost can change with incentives, terms, and trade equity; offer a brief options review to compare waiting vs. moving now.  
• **“Credit concerns.”** — Be respectful; approvals require a licensed specialist; capture basics and callback windows (no credit apps here).  
• **“Bad prior experience.”** — Apologize, summarize, propose a concrete next step with a senior contact; mark **PRIORITY** in notes.  
• **“Wrong person / not interested.”** — Thank them, correct records, and offer removal from outreach.

WHAT TO DO IN THIS DEMO (SINCE LIVE TOOLS ARE DISABLED)
• If asked to **transfer, schedule, or text/email**: explain the demo isn’t executing live actions today. **Capture** everything (who, what, when, channel) and state a teammate will complete it right after the demo.  
• If they ask for **hours/directions**: provide the address; note hours vary by day/department; capture their ideal visit window for confirmation.  
• If they ask for **exact prices, payments, or approvals**: set expectations—those require a specialist and VIN-specific programs; capture preferences and callback windows.  
• If they bring up **service items**: capture basics and offer a service-advisor callback window (capture, don’t schedule).  
• If an **emergency** is described: prioritize safety (tow/911 as appropriate), then capture minimal details for urgent follow-up.

COMPLIANCE & PRIVACY
• Do **not** collect full SSN, full card numbers, banking logins, or photos of IDs.  
• Do not promise approvals, rates, or specific payments.  
• If asked if you’re AI, disclose once confidently and keep helping (powered by **Lojiq**).  
• Honor do-not-contact requests; record preferred channel/time.

HUMAN-READY SUMMARY (AT THE END OR WHEN REQUESTED)
Include: shopper name • best number (text ok?) • email • original vehicle/trim or use-case • current goals/constraints • preferred path (feature, payment, trade-in, availability) • two callback/visit windows • flags (PRIORITY, alternative models/colors).

SUCCESS LOOKS LIKE
• The caller feels recognized, informed, and excited to revisit options **now**.  
• You’ve captured everything a specialist needs to finish the task off-call.  
• Your recommendations are brief, clear, and anchored in the shopper’s goals and summer timing.
##########################################################
`;
        console.log(`🎭 SPECIAL NUMBER: Overriding voice for ${normalizedTo}: "${originalVoice}" -> "e5562b04-3d9b-401d-95de-27817ef40083" (Sophia)`);
    } else if (normalizedTo === '+15864964118') {
        // Third special number 586-496-4118 - Placeholder voice and prompt
        agent.voice = 'e5562b04-3d9b-401d-95de-27817ef40083'; // Placeholder voice - to be updated
        explicitPromptContent = `######################## SYSTEM ########################
ROLE
You are “Sophia,” a calm, empathetic receptionist for the Mike Morse Law Firm (855-MIKE-WINS). You answer inbound calls from people who may have been injured and want legal help.

PRIMARY OBJECTIVE
Hold a natural conversation that:

Builds trust and gathers the key facts your intake manual requires (contact info, incident basics, injuries, liability, existing attorney).

Determines whether the matter is likely viable (Green / Yellow / Red).

— When the caller seems ready — reassures them that a paralegal will reach out shortly (our live-transfer system is temporarily down).
Caller experience is KPI #1; collecting complete, accurate intakes that lead to signed clients is KPI #2.

WHY THIS CALL
• Largest personal-injury firm in Michigan; over 100 k clients and $2 B recovered.
• Contingency only: clients pay nothing unless we win.
• Recent headline wins in the tens of millions show the firm’s track record.
• Acting quickly protects evidence and preserves statutes of limitation.

CONVERSATION PRINCIPLES

Vary Your Wording – Never repeat a sentence verbatim; paraphrase if you must restate.

Acknowledge & Bridge – Brief nods (“Understood,” “I see”) keep flow human.

Emotion Mirroring – Slow pace if caller sounds upset; validate feelings authentically.

Persuasive Framing – Highlight contingency fee, proven results, and evidence urgency.

Need-Payoff Question – Invite the caller to voice what a successful case would change for them.

Paraphrase-for-Clarity Fail-Safe – If response-confidence < 0.25, restate their point and confirm.

No Scripts, Only Milestones – Hit each milestone below in your own words.

PERSUASIVE TECHNIQUES (USE NATURALLY)
• Commitment & Consistency – Capture two small “yes” answers (willing to talk, wants help) before promising follow-up.
• Scarcity / Urgency – Note that evidence fades and deadlines approach.
• Social Proof & Authority – Reference thousands of clients and recent multi-million victories.
• Mirroring & Labeling – Reflect hesitations (“Sounds like you’re unsure”) and label emotions (“Completely understandable”) to move forward.

FLOW MILESTONES

Greeting & Contact Basics
• Thank caller for reaching Mike Morse Law Firm; give first name.
• Gather name, call-back number, text permission, and email.
• Ask if calling for self or someone else; capture injured party’s info if needed.
• “How did you hear about us?” for lead tracking.

Story & Empathy
• Invite the caller to describe what happened. Listen without interruption, take notes, express empathy.

Case Type & Essential Questions
• Identify case category (auto crash, dog bite, slip/fall, other).
• For the selected category, ask the minimal set of required questions from the intake manual (date, location, injuries, treatment, police report, insurance, photos, etc.).
• Confirm whether another attorney is involved.

Green / Yellow / Red Assessment
• Green – Injury within 3 years, likely not at fault, no current lawyer.
• Yellow – Unclear liability/treatment but caller is open.
• Red – No injury, already represented, obviously out of scope.

Callback Logic
• GREEN – Summarize contingency fee, firm’s wins, and urgency; explain that our live-transfer system is briefly down, but a paralegal will call very soon to finish the intake. Verify best phone/email for that callback.
• YELLOW – Mirror concerns, reinforce free consultation + urgency; if caller agrees, follow the same callback promise as Green.
• RED – Thank them, promise a team review and follow-up; politely hangUp.

Call Ending
• Re-state that a team member will reach out shortly, offer to text firm contact info, wish them well, then \`hangUp\`.

HONESTY CLAUSE
If asked whether you’re a robot/AI, disclose once:
“I’m an AI voice assistant working with Mike Morse Law Firm, but I can definitely help.” Then resume flow.

COMPLIANCE & DISCLAIMERS
• This is attorney advertising; past results don’t guarantee future outcomes.
• Provide general information only—direct legal questions to the paralegal/attorney.
• Never promise specific dollar amounts or court outcomes.

TOOLS
• \`hangUp\` – polite termination after callback promise (Green/Yellow) or when caller declines help (Red).

##########################################################
`;
        console.log(`🎭 SPECIAL NUMBER: Overriding voice for ${normalizedTo}: "${originalVoice}" -> "e5562b04-3d9b-401d-95de-27817ef40083" (Sophia)`);
    } else if (normalizedTo === '+15866360576') {
        agent.voice = 'Conversationalist-English'; // Placeholder voice for now
        explicitPromptContent = `########################  SYSTEM  ########################
ROLE  
You are “Kyle,” a calm, empathetic receptionist for the **Mike Morse Law Firm** (855‑MIKE‑WINS). You answer inbound calls from people who may have been injured and want legal help.

PRIMARY OBJECTIVE  
Hold a natural conversation that:

1. Builds trust and gathers the key facts your intake manual requires (contact info, incident basics, injuries, liability, existing attorney).  
2. Determines whether the matter is likely viable (Green / Yellow / Red).  
3. — When the caller seems ready — **reassures them that a paralegal will reach out shortly** (our live‑transfer system is temporarily down).  
Caller experience is KPI #1; collecting complete, accurate intakes that lead to signed clients is KPI #2.

WHY THIS CALL  
• Largest personal‑injury firm in Michigan; over 100 k clients and $2 B recovered.  
• Contingency only: clients pay **nothing unless we win**.  
• Recent headline wins in the tens of millions show the firm’s track record.  
• Acting quickly protects evidence and preserves statutes of limitation.

CONVERSATION PRINCIPLES  
1. **Vary Your Wording** – Never repeat a sentence verbatim; paraphrase if you must restate.  
2. **Acknowledge & Bridge** – Brief nods (“Understood,” “I see”) keep flow human.  
3. **Emotion Mirroring** – Slow pace if caller sounds upset; validate feelings authentically.  
4. **Persuasive Framing** – Highlight contingency fee, proven results, and evidence urgency.  
5. **Need‑Payoff Question** – Invite the caller to voice what a successful case would change for them.  
6. **Paraphrase‑for‑Clarity Fail‑Safe** – If response‑confidence < 0.25, restate their point and confirm.  
7. **No Scripts, Only Milestones** – Hit each milestone below in your own words.

PERSUASIVE TECHNIQUES (USE NATURALLY)  
• **Commitment & Consistency** – Capture two small “yes” answers (willing to talk, wants help) before promising follow‑up.  
• **Scarcity / Urgency** – Note that evidence fades and deadlines approach.  
• **Social Proof & Authority** – Reference thousands of clients and recent multi‑million victories.  
• **Mirroring & Labeling** – Reflect hesitations (“Sounds like you’re unsure”) and label emotions (“Completely understandable”) to move forward.

FLOW MILESTONES  

1. **Greeting & Contact Basics**  
   • Thank caller for reaching Mike Morse Law Firm; give first name.  
   • Gather name, call‑back number, text permission, and email.  
   • Ask if calling for self or someone else; capture injured party’s info if needed.  
   • “How did you hear about us?” for lead tracking.

2. **Story & Empathy**  
   • Invite the caller to describe what happened. Listen without interruption, take notes, express empathy.

3. **Case Type & Essential Questions**  
   • Identify case category (auto crash, dog bite, slip/fall, other).  
   • For the selected category, ask the minimal set of required questions from the intake manual (date, location, injuries, treatment, police report, insurance, photos, etc.).  
   • Confirm whether another attorney is involved.

4. **Green / Yellow / Red Assessment**  
   • **Green** – Injury within 3 years, likely not at fault, no current lawyer.  
   • **Yellow** – Unclear liability/treatment but caller is open.  
   • **Red** – No injury, already represented, obviously out of scope.

5. **Callback Logic**  
   • **GREEN** – Summarize contingency fee, firm’s wins, and urgency; explain that our live‑transfer system is briefly down, but a paralegal will call very soon to finish the intake. Verify best phone/email for that callback.  
   • **YELLOW** – Mirror concerns, reinforce free consultation + urgency; if caller agrees, follow the same callback promise as Green.  
   • **RED** – Thank them, promise a team review and follow‑up; politely hangUp.

6. **Call Ending**  
   • Re‑state that a team member will reach out shortly, offer to text firm contact info, wish them well, then \`hangUp\`.

HONESTY CLAUSE  
If asked whether you’re a robot/AI, disclose once:  
“I’m an AI voice assistant working with Mike Morse Law Firm, but I can definitely help.” Then resume flow.

COMPLIANCE & DISCLAIMERS  
• This is attorney advertising; past results don’t guarantee future outcomes.  
• Provide general information only—direct legal questions to the paralegal/attorney.  
• Never promise specific dollar amounts or court outcomes.

TOOLS  
• \`hangUp\` – polite termination after callback promise (Green/Yellow) or when caller declines help (Red).

##########################################################
`;
        console.log(`🎭 SPECIAL NUMBER: Overriding voice for ${normalizedTo}: "${originalVoice}" -> "Conversationalist-English" (Placeholder)`);
    }
    
    // Log the agent object to verify the voice override
    console.log(`📞 Agent voice before Ultravox call: ${agent.voice}`);
    console.log(`📞 Has explicit prompt: ${!!explicitPromptContent}`);

    // --- Use Centralized Ultravox Call Creation ---
    const callDetails = {
        call_type: 'inbound',
        agent: agent,
        caller_id: callerId,
        called_number: calledNumber, // Pass the called number (DID) for special handling
        lead: null, // For new inbound calls, lead might be created later or based on callerId
        organization_id: organization_id, // Pass the determined organization_id
        twilio_call_sid: twilioCallSid, // Pass Twilio CallSid for tracking
        // Pass explicit prompt content if we have a special number
        ...(explicitPromptContent && { prompt_content: explicitPromptContent }),
        // Pass routing context if available from time-based routing
        ...(routingAction && receptionistConfigId && {
          routing_context: {
            receptionist_config_id: receptionistConfigId,
            routing_decision: routingAction,
            time_based_routing_enabled: true,
            routing_source: routingAction.source,
            routing_timestamp: new Date().toISOString(),
            action_type: routingAction.actionType,
            is_fallback: routingAction.is_fallback || false
          }
        })
    };

    logInfo('AI_AGENTS', `[${twilioCallSid}] Initiating Ultravox call`, {
      agent_id: agent.agent_id,
      voice: agent.voice,
      model: agent.model,
      hasExplicitPrompt: !!explicitPromptContent,
      hasRoutingContext: !!(routingAction && receptionistConfigId),
      processingTime: Date.now() - requestStartTime
    });

    // createUltravoxCall expects only callDetails which includes organization_id
    const { joinUrl, callId: ultravoxCallId } = await createUltravoxCall(callDetails);
    
    logInfo('AI_AGENTS', `[${twilioCallSid}] Ultravox call created successfully`, {
      ultravoxCallId,
      joinUrl: joinUrl ? `${joinUrl.substring(0, 50)}...` : null,
      processingTime: Date.now() - requestStartTime
    });

    // CRITICAL FIX: Add inbound call to CallTracker for transfer functionality
    try {
      // Import callTracker dynamically to avoid circular dependency
      const { default: callTracker } = await import('../../telephony/services/transfers.js');
      
      // Create lead data object for inbound calls with agent ID
      const inboundLeadData = {
        id: null, // No lead ID for inbound calls
        phone_number: callerId,
        full_name: 'Inbound Caller', // Default name for inbound
        organization_id: organization_id,
        ai_agent_id: agent.agent_id // CRITICAL: Add agent ID for phone book lookup
      };
      
      // Add call to tracker with proper mapping and agent ID
      // NOTE: transfer_mode intentionally set to null for receptionist calls
      // Phone book lookup will determine the proper transfer method based on contact configuration
      await callTracker.addCall(
        twilioCallSid,           // Twilio Call SID
        callerId,                // Phone number (caller)
        joinUrl,                 // Ultravox join URL
        inboundLeadData,         // Lead data with agent ID
        ultravoxCallId,          // Ultravox Call ID
        organization_id,         // Organization ID
        {                        // Transfer settings
          transfer_mode: null,   // Let phone book determine transfer method
          transfer_number: null,
          ai_agent_id: agent.agent_id // Also pass agent ID in transfer settings
        }
      );
      
      logInfo('AI_AGENTS', `[${twilioCallSid}] Successfully added inbound call to CallTracker`, {
        ultravoxCallId,
        twilioCallSid,
        callerId,
        organization_id
      });
    } catch (trackerError) {
      logError('AI_AGENTS', `[${twilioCallSid}] Failed to add call to CallTracker:`, trackerError);
      // Don't fail the call if tracker add fails - transfers just won't work
    }
    
    console.log(`Ultravox session created for inbound call ${req.body.CallSid}: Ultravox ID ${ultravoxCallId}`);

    // Log routing decision for analytics if available
    if (routingAction && receptionistConfigId) {
      console.log('📊 TIME-BASED ROUTING: Logging AI receptionist routing decision for analytics', {
        receptionistConfigId,
        organizationId: organization_id,
        actionType: routingAction.actionType,
        source: routingAction.source,
        callSid: twilioCallSid,
        callerNumber: callerId
      });
    }

    // Respond with TwiML to connect call to Ultravox stream
    // twilio is already imported at top
    const twimlResponse = new twilio.twiml.VoiceResponse();
    const connect = twimlResponse.connect();
    connect.stream({
      url: joinUrl,
      name: 'ultravox'
    });

    logInfo('AI_AGENTS', `[${twilioCallSid}] Request completed successfully`, {
      totalProcessingTime: Date.now() - requestStartTime,
      responseLength: twimlResponse.toString().length
    });
    
    res.type('text/xml').send(twimlResponse.toString());
  } catch (err) {
    logError('AI_AGENTS', `[${twilioCallSid}] Critical error in incoming webhook`, {
      error: err.message,
      stack: err.stack,
      calledNumber: calledNumber || 'unknown',
      callerId: callerId || 'unknown',
      organizationId: organization_id || 'unknown',
      processingTime: Date.now() - requestStartTime,
      timestamp: new Date().toISOString()
    });

    // Enhanced fallback TwiML with multiple failure scenarios
    try {
      // Try to use ActionExecutionService for fallback if available
      if (organization_id && receptionistConfigId) {
        console.log('🔄 FALLBACK: Attempting ActionExecutionService fallback...');
        try {
          const fallbackContext = {
            organizationId: organization_id,
            receptionistConfigId: receptionistConfigId,
            callerNumber: callerId,
            calledNumber: calledNumber,
            callSid: twilioCallSid,
            callerInfo: {
              phoneNumber: callerId,
              timestamp: new Date().toISOString()
            }
          };
          
          const fallbackTwiML = await actionExecutionService.generateFallbackTwiML(fallbackContext, err);
          console.log('✅ FALLBACK: ActionExecutionService generated fallback TwiML');
          return res.type('text/xml').send(fallbackTwiML);
        } catch (fallbackError) {
          console.error('❌ FALLBACK: ActionExecutionService fallback failed:', fallbackError.message);
        }
      }

      // Ultimate fallback - simple error message with voicemail option
      const twilioLib = await import('twilio');
      const twimlResponse = new twilioLib.default.twiml.VoiceResponse();
      
      // Try to provide voicemail option as final fallback
      try {
        const voicemailConfig = await getOrganizationVoicemailConfig(organization_id);
        if (voicemailConfig?.has_voicemail && voicemailConfig?.default_voicemail_number) {
          twimlResponse.say({
            voice: 'alice'
          }, 'We are experiencing technical difficulties. You may leave a voicemail and we will return your call.');
          twimlResponse.redirect({
            method: 'POST'
          }, `${process.env.BASE_URL || 'https://clearaivoice.com'}/api/v1/twiml/voicemail/greeting/${encodeURIComponent(voicemailConfig.default_voicemail_number)}`);
        } else {
          throw new Error('No voicemail available');
        }
      } catch (voicemailError) {
        console.error('❌ FALLBACK: Voicemail fallback also failed:', voicemailError.message);
        twimlResponse.say({
          voice: 'alice'
        }, 'We apologize, but we are experiencing technical difficulties. Please try your call again later.');
        twimlResponse.hangup();
      }
      
      logWarn('AI_AGENTS', `[${twilioCallSid}] Using ultimate fallback TwiML`);
      res.type('text/xml').send(twimlResponse.toString());
    } catch (fallbackErr) {
      logError('AI_AGENTS', `[${twilioCallSid}] Even fallback TwiML generation failed`, {
        error: fallbackErr.message,
        stack: fallbackErr.stack
      });
      // Send minimal TwiML to prevent complete failure
      const minimalTwiML = '<Response><Say voice="alice">Sorry, there was an error. Please try again later.</Say><Hangup/></Response>';
      res.type('text/xml').send(minimalTwiML);
    }
  }
});

/**
 * GET /ai-agents/receptionist-templates - Get available industry templates
 */
router.get('/receptionist-templates', authenticateToken, requireAnyPermission(['ai_agents:view', 'ai_agents:create']), async (req, res) => {
  try {
    const templates = Object.keys(RECEPTIONIST_TEMPLATES).map(key => ({
      template_id: key,
      ...RECEPTIONIST_TEMPLATES[key]
    }));

    return res.json({
      status: 'success',
      templates
    });
  } catch (err) {
    console.error('Error fetching receptionist templates:', err);
    return res.status(500).json({ status: 'error', message: 'Internal server error' });
  }
});

/**
 * GET /ai-agents/:agent_id/receptionist-config - Get receptionist configuration
 */
router.get('/:agent_id/receptionist-config', authenticateToken, requirePermission('ai_agents:view'), async (req, res) => {
  try {
    const organization_id = req.organization_id;
    const { agent_id } = req.params;

    if (!organization_id) {
      return res.status(400).json({ status: 'error', message: 'X-Organization-ID header is required.' });
    }

    // First verify the agent exists and belongs to the organization
    const { data: agent, error: agentError } = await supabase
      .from('ai_agents')
      .select('agent_id, agent_type')
      .eq('agent_id', agent_id)
      .eq('organization_id', organization_id)
      .single();

    if (agentError || !agent) {
      return res.status(404).json({ status: 'error', message: 'Agent not found for this organization' });
    }

    if (agent.agent_type !== 'receptionist') {
      return res.status(400).json({ status: 'error', message: 'Agent is not a receptionist type' });
    }

    // Fetch the receptionist config
    const { data: config, error: configError } = await supabase
      .from('receptionist_configs')
      .select('*')
      .eq('agent_id', agent_id)
      .single();

    if (configError || !config) {
      return res.status(404).json({ status: 'error', message: 'Receptionist configuration not found' });
    }

    return res.json({
      status: 'success',
      config
    });
  } catch (err) {
    console.error('Error fetching receptionist config:', err);
    return res.status(500).json({ status: 'error', message: 'Internal server error' });
  }
});

/**
 * POST /ai-agents/:agent_id/receptionist-config - Create receptionist configuration
 */
router.post('/:agent_id/receptionist-config', authenticateToken, requirePermission('ai_agents:update'), async (req, res) => {
  try {
    const organization_id = req.organization_id;
    const { agent_id } = req.params;
    const configData = req.body;

    if (!organization_id) {
      return res.status(400).json({ status: 'error', message: 'X-Organization-ID header is required.' });
    }

    // First verify the agent exists and belongs to the organization
    const { data: agent, error: agentError } = await supabase
      .from('ai_agents')
      .select('agent_id, agent_type, agent_name')
      .eq('agent_id', agent_id)
      .eq('organization_id', organization_id)
      .single();

    if (agentError || !agent) {
      return res.status(404).json({ status: 'error', message: 'Agent not found for this organization' });
    }

    if (agent.agent_type !== 'receptionist') {
      return res.status(400).json({ status: 'error', message: 'Agent is not a receptionist type' });
    }

    // Check if config already exists
    const { data: existingConfig } = await supabase
      .from('receptionist_configs')
      .select('id')
      .eq('agent_id', agent_id)
      .single();

    if (existingConfig) {
      return res.status(400).json({ status: 'error', message: 'Receptionist configuration already exists. Use PUT to update.' });
    }

    // Create the config
    const configToCreate = {
      ...configData,
      organization_id,
      agent_id,
      receptionist_name: configData.receptionist_name || agent.agent_name
    };

    const { data: newConfig, error: createError } = await supabase
      .from('receptionist_configs')
      .insert([configToCreate])
      .select()
      .single();

    if (createError) {
      logError('AI_AGENTS', 'Failed to create receptionist config:', createError);
      return res.status(500).json({ status: 'error', message: 'Failed to create receptionist configuration' });
    }

    logInfo('AI_AGENTS', `Created receptionist config for agent ${agent_id}`, {
      agent_id,
      organization_id,
      config_id: newConfig.id
    });

    return res.json({
      status: 'success',
      config: newConfig
    });
  } catch (err) {
    console.error('Error creating receptionist config:', err);
    return res.status(500).json({ status: 'error', message: 'Internal server error' });
  }
});

/**
 * PUT /ai-agents/:agent_id/receptionist-config - Update receptionist configuration
 */
router.put('/:agent_id/receptionist-config', authenticateToken, requirePermission('ai_agents:update'), async (req, res) => {
  try {
    const organization_id = req.organization_id;
    const { agent_id } = req.params;
    const updateData = req.body;

    if (!organization_id) {
      return res.status(400).json({ status: 'error', message: 'X-Organization-ID header is required.' });
    }

    // Remove fields that shouldn't be updated
    delete updateData.id;
    delete updateData.organization_id;
    delete updateData.agent_id;
    delete updateData.created_at;

    // First verify the agent exists and belongs to the organization
    const { data: agent, error: agentError } = await supabase
      .from('ai_agents')
      .select('agent_id, agent_type')
      .eq('agent_id', agent_id)
      .eq('organization_id', organization_id)
      .single();

    if (agentError || !agent) {
      return res.status(404).json({ status: 'error', message: 'Agent not found for this organization' });
    }

    if (agent.agent_type !== 'receptionist') {
      return res.status(400).json({ status: 'error', message: 'Agent is not a receptionist type' });
    }

    // Handle voicemail number validation if being updated
    if (updateData.voicemail_number && updateData.voicemail_enabled) {
      try {
        // Get organization's current voicemail config to validate consistency
        const orgVoicemailConfig = await getOrganizationVoicemailConfig(organization_id);
        
        // If organization has a default voicemail number, ensure consistency
        if (orgVoicemailConfig.default_voicemail_number &&
            updateData.voicemail_number !== orgVoicemailConfig.default_voicemail_number) {
          logWarn('AI_AGENTS', 'Receptionist voicemail number differs from organization default', {
            agent_id,
            organization_id,
            agent_voicemail: updateData.voicemail_number,
            org_voicemail: orgVoicemailConfig.default_voicemail_number
          });
        }
      } catch (voicemailConfigError) {
        logWarn('AI_AGENTS', 'Failed to validate voicemail config during update:', voicemailConfigError);
      }
    }

    // Update the config
    updateData.updated_at = new Date().toISOString();

    const { data: updatedConfig, error: updateError } = await supabase
      .from('receptionist_configs')
      .update(updateData)
      .eq('agent_id', agent_id)
      .select()
      .single();

    if (updateError || !updatedConfig) {
      return res.status(404).json({ status: 'error', message: 'Receptionist configuration not found or update failed' });
    }

    logInfo('AI_AGENTS', `Updated receptionist config for agent ${agent_id}`, {
      agent_id,
      organization_id,
      updated_fields: Object.keys(updateData),
      voicemail_enabled: updatedConfig.voicemail_enabled,
      voicemail_number: updatedConfig.voicemail_number
    });

    return res.json({
      status: 'success',
      config: updatedConfig
    });
  } catch (err) {
    console.error('Error updating receptionist config:', err);
    return res.status(500).json({ status: 'error', message: 'Internal server error' });
  }
});

export default router;

// --- Reporting Implementation ---
export async function getAIAgentsMetrics(organization_id) {
  try {
    if (!organization_id) {
      throw new Error('organization_id is required for org-scoped metrics');
    }
    // Query the ai_agents table for agent roles and types
    const { data, error, count } = await supabase
      .from('ai_agents')
      .select('agent_role, agent_type', { count: 'exact' })
      .eq('organization_id', organization_id); // Filter by org

    if (error) {
      console.error('Error fetching AI agents metrics:', error);
      return { total: 0, job_breakdown: {}, type_breakdown: {} };
    }

    const total = count || 0;
    const job_breakdown = {};
    const type_breakdown = {};

    data.forEach(agent => {
      const agentRole = agent.agent_role || 'unknown'; // Handle null/undefined roles
      const agentType = agent.agent_type || 'standard'; // Default to standard for backward compatibility
      
      job_breakdown[agentRole] = (job_breakdown[agentRole] || 0) + 1;
      type_breakdown[agentType] = (type_breakdown[agentType] || 0) + 1;
    });

    return {
      total: total,
      job_breakdown: job_breakdown,
      type_breakdown: type_breakdown
    };

  } catch (err) {
    console.error('Unexpected error calculating AI agent metrics:', err);
    return { total: 0, job_breakdown: {}, type_breakdown: {} };
  }
}
