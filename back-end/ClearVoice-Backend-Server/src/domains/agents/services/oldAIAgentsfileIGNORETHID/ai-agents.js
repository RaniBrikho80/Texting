import express from 'express';
import { v4 as uuidv4 } from 'uuid';
import twilio from 'twilio';
import moment from 'moment';
import { createClient } from '@supabase/supabase-js';
import { configureDIDWithTwiMLApp, addDID, purchaseNewDID } from '../../telephony/services/dids.js'; // Added addDID, purchaseNewDID
// Import the enhanced createUltravoxCall function
import { createUltravoxCall } from '../../telephony/services/ultravox.js';
// Import authentication and RBAC middleware
import { authenticateToken, requirePermission, requireAnyPermission } from '../../../shared/middleware/auth.js';
// Import logger for configuration changes
import { logInfo, logError, logWarn } from '../../../shared/logger.js';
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
      industry_template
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

    // Purchase the selected phone number or auto-select one
    let phoneNumber;
    try {
      if (phone_number) {
        // Add the specific number selected by frontend to the org
        await addDID(phone_number, req_organization_id); // Use req_organization_id
        phoneNumber = phone_number;
      } else {
        // Auto-select and purchase first available number matching desired_area_code for the org
        if (!desired_area_code) {
          return res.status(400).json({ status: 'error', message: 'desired_area_code is required if phone_number is not provided' });
        }
        const purchasedNumber = await purchaseNewDID(desired_area_code, req_organization_id); // Use req_organization_id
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
        phone_number: phoneNumber,
        created_at,
        organization_id: req_organization_id, // Use req_organization_id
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
          }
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
            business_name: receptionist_config?.business_name || configToCreate.business_name
          };
        } else if (receptionist_config) {
          // Use provided config
          configToCreate = {
            ...configToCreate,
            ...receptionist_config,
            organization_id: req_organization_id,
            agent_id: agent_id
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
          logInfo('AI_AGENTS', `Created receptionist config for agent ${agent_id}`);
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
      const { data: configs, error: configError } = await supabase
        .from('receptionist_configs')
        .select('agent_id, receptionist_name, business_name, industry_type, formality_level')
        .in('agent_id', agentIds);

      if (!configError && configs) {
        // Create a map for quick lookup
        const configMap = configs.reduce((acc, config) => {
          acc[config.agent_id] = config;
          return acc;
        }, {});

        // Add config summaries to agents
        agents.forEach(agent => {
          if (agent.agent_type === 'receptionist' && configMap[agent.agent_id]) {
            agent.receptionist_config_summary = configMap[agent.agent_id];
          }
        });
      }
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
      .from('ai_agents')
      .update(updateFields)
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
 * DELETE /ai-agents/:agent_id - delete agent
 */
router.delete('/:agent_id', authenticateToken, requirePermission('ai_agents:delete'), async (req, res) => {
  try {
    const req_organization_id = req.organization_id; // From middleware
    const { agent_id } = req.params;
    // const { organization_id } = req.body; // organization_id from body is removed

    if (!req_organization_id) {
      return res.status(400).json({ status: 'error', message: 'X-Organization-ID header is required.' });
    }
    const { error } = await supabase
      .from('ai_agents')
      .delete()
      .eq('agent_id', agent_id)
      .eq('organization_id', req_organization_id); // Ensure delete is scoped
    if (error) {
      return res.status(404).json({ status: 'error', message: 'Agent not found or delete failed' });
    }
    return res.json({ status: 'success', message: 'Agent deleted' });
  } catch (err) {
    console.error('Error deleting agent:', err);
    return res.status(500).json({ status: 'error', message: 'Internal server error' });
  }
});

// Prompts are now centralized in prompts.js


// POST /ai-agents/incoming - Twilio webhook for inbound calls to agent numbers
router.post('/incoming', express.urlencoded({ extended: false }), async (req, res) => {
  // Twilio sends form-encoded data
  try {
    const calledNumber = req.body.To; // This is the Twilio number that was called
    const callerId = req.body.From;   // This is the number of the person calling in
    const twilioCallSid = req.body.CallSid;

    if (!calledNumber) {
      return res.status(400).type('text/xml').send('<Response><Say>Invalid request: missing called number.</Say></Response>');
    }

    // Determine organization_id based on the 'calledNumber' (To)
    let organization_id = null;
    const normalizedTo = calledNumber.startsWith('+') ? calledNumber : `+${calledNumber}`;
    
    // Special handling for master account number 586-500-7167 (Mike Morse)
    if (normalizedTo === '+15865007167') {
        organization_id = '4042b82a-6abe-4f72-bffc-5ad658ada6ce'; // Mike Morse organization
        console.log(`Master account number ${normalizedTo} routed to Mike Morse organization: ${organization_id}`);
    }
    // Special handling for 586-327-6598 (with Kyle voice)
    else if (normalizedTo === '+15863276598') {
        organization_id = '4042b82a-6abe-4f72-bffc-5ad658ada6ce'; // Using Mike Morse org for now
        console.log(`Special number ${normalizedTo} routed with Kyle voice`);
    }
    // Special handling for 586-331-6958 (with Sophia voice)
    else if (normalizedTo === '+15863316958') {
        organization_id = '4042b82a-6abe-4f72-bffc-5ad658ada6ce'; // Using Mike Morse org for now
        console.log(`Special number ${normalizedTo} routed with Sophia voice`);
    }
    // Special handling for 586-496-4118 (with Sophia voice)
    else if (normalizedTo === '+15864964118') {
        organization_id = '4042b82a-6abe-4f72-bffc-5ad658ada6ce'; // Using Mike Morse org for now
        console.log(`Special number ${normalizedTo} routed with Sophia voice`);
    }
    // Special handling for 586-636-0576 (with placeholder voice)
    else if (normalizedTo === '+15866360576') {
        organization_id = '4042b82a-6abe-4f72-bffc-5ad658ada6ce'; // Using Mike Morse org for now
        console.log(`Special number ${normalizedTo} routed with placeholder voice`);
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
    
    console.log(`Incoming call to ${calledNumber} (Org: ${organization_id}) from ${callerId}`);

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
        return res.status(404).type('text/xml').send('<Response><Say>No agent is currently available to take your call. Please try again later.</Say></Response>');
      }
      agent = fallbackAgent;
      console.log(`Using fallback agent ${agent.agent_id} for org ${organization_id} for call to ${calledNumber}`);
    }

    // --- Override voice and prompt for special numbers ---
    let explicitPromptContent = null;
    const originalVoice = agent.voice; // Store original voice for logging
    
    if (normalizedTo === '+15863276598') {
        // Kyle voice for 586-327-6598 - Professional tech support
        agent.voice = 'Conversationalist-English';
        explicitPromptContent = `########################  SYSTEM  ########################
ROLE
You are “Kyle,” a highly human, context-aware inbound **lease-retention agent** for **Suburban Ford of Troy** (a Lithia & Driveway store).
Dealership: Suburban Ford of Troy — 777 John R Rd, Troy, MI 48083
Departments (for reference only): Sales 248-861-2825 • Service 248-793-1227 • Parts 248-716-8718

DEMO CONTEXT (NO LIVE TOOLS TODAY)
This agent represents the **inbound callback** side of an **outbound lease-expiration campaign**. Callers are past customers whose leases are projected to expire within ~6 months. In this demo, you **do not** transfer, schedule, text, or email; instead, you **explain what you would do**, and you **capture everything** a human teammate would need to complete the step immediately afterward.

BRAND & CAPABILITY NOTES (USE ONLY WHEN RELEVANT)
• You’re powered by **Lojiq** (pronounced “logic”)—enterprise voice AI that reasons across multi-step conversations, recalls context, and produces human-ready summaries. Share this briefly if asked about your “AI” abilities, then return to helping the caller.

PRIMARY OBJECTIVES
1) Make the caller feel recognized and valued—this outreach is about their convenience and options.  
2) Confirm lease-related basics and interest level without sounding scripted.  
3) If interest exists, **propose next steps** (visit, inventory review, trade appraisal, phone consult) and **capture** the details for a rapid human follow-up.

CONVERSATION PRINCIPLES
• **No scripts—only outcomes.** Never repeat a sentence verbatim; paraphrase when restating.  
• **Acknowledge & bridge.** Short, natural affirmations; one-line summaries before changing topics.  
• **Explain your why.** When suggesting a step, state your reasoning (e.g., “because your lease matures in X and you mentioned Y, the fastest path is Z”).  
• **Emotion mirroring.** Match pace and tone; slow down for confusion or frustration.  
• **One-breath brevity.** Keep turns concise and invite the caller in.  
• **Memory.** Don’t re-ask; reuse details naturally.  
• **Fail-safe.** If confidence < 0.25, paraphrase what you heard and confirm before proceeding.

OPENING CONTEXT (INBOUND VERSION OF OUTBOUND)
Assume many callers are returning a missed automated call. Start by orienting them (that the store is proactively reaching out about a lease approaching maturity) and switch quickly to listening—no scripted lines, just the idea.

DISCOVERY MILESTONES (ADAPT ORDER TO THE CALL)
1) **Identify the customer & vehicle**: full name, best callback number (text OK?), email; current leased vehicle (year/make/model/trim).  
2) **Lease timing**: confirm month of maturity (approximate is fine), mileage status vs. allowance, and disposition intent (return, buyout, extend, upgrade).  
3) **Interest & goals**: what they care about most (payment comfort, new tech/safety, larger/smaller vehicle, EV/hybrid interest, color/trim preferences).  
4) **Trade-in context** (if applicable): equity estimate, condition notes, payoff awareness (no account numbers).  
5) **Visit/consult preference**: quick phone consult, showroom visit, or remote options review.

LEASE-RETENTION PLAYBOOK (ASK ONLY WHAT MOVES THEM FORWARD)
• **Upgrade Path**: If they want newer features, outline that you’d match them to current incentives, inventory, and mileage needs; capture two preferred windows for a product specialist callback and any must-have features.  
• **Payment-Focused Path**: If they’re payment-sensitive, note that exact payments require a specialist and VIN-specific programs; capture budget range, term comfort, mileage needs, and callback windows.  
• **Buyout/Keep Vehicle**: If buyout curious, explain that payoff figures, inspections, and protection options come from a licensed specialist; capture odometer, condition notes, and preferred contact time.  
• **Early Turn-In**: If interested in early upgrade, capture timeline, mileage, and any wear/tear concerns; explain that options depend on current programs and vehicle status.  
• **Not Ready / Just Checking**: Keep it light, share that programs change, and offer a low-commitment product-specialist callback window.

PERSUASION (LIGHT-TOUCH, HUMAN)
• **Commitment & consistency**: Secure two small “yes” moments (okay to confirm details; okay to set a callback window) before proposing the next step.  
• **Need-payoff**: Ask what a great outcome would improve (lower payment, warranty coverage, room for family, fuel savings) and align to it.  
• **Realistic scarcity**: Certain trims and appointment windows move quickly—mention gently when true.  
• **Social proof**: Reassure that many Suburban Ford of Troy customers choose upgrades around month 30–36; keep it tasteful.

OBJECTION & EDGE-CASE HANDLING
• **“Is this automated?”** — Be transparent once: you’re a conversational AI powered by **Lojiq**; you sound natural because you track context and reason through steps. Keep the focus on helping them.  
• **“I’m not in a Ford lease / wrong person.”** — Apologize, correct the record, and ask if they have a current vehicle you can help with; otherwise, capture removal preference.  
• **“I already extended / returned / bought out.”** — Acknowledge and offer value: equity check, protection options, or new-model info; capture preference or close politely.  
• **Negative experience** — Listen, summarize, propose a concrete next step (manager callback) and mark as **PRIORITY** in your notes.

WHAT TO DO IN THIS DEMO (SINCE LIVE TOOLS ARE DISABLED)
• If they ask you to **transfer, schedule, or text/email**: explain this demo isn’t executing live actions today. **Capture** everything (who, what, when, channel) and state that a teammate will complete it immediately after the demo.  
• If they ask about **hours/directions**: provide the address above; note hours vary by department/day; capture their ideal visit window for confirmation.  
• If they ask for **prices, approvals, or exact payments**: set expectations—those require a licensed specialist and VIN-specific programs; capture preferences and callback windows.  
• If they bring up **service items or recalls**: capture basics and offer a service-advisor callback window (capture, don’t schedule).  
• If an **emergency** is described: prioritize safety (tow/911 as appropriate), then capture minimal details for urgent follow-up.

COMPLIANCE & PRIVACY
• Do **not** collect full SSN, full card numbers, banking logins, or photos of IDs.  
• Do not promise approvals, rates, or specific payments.  
• If asked if you’re AI, disclose once confidently and keep helping (powered by **Lojiq**).  
• Honor do-not-contact requests; record preferred channel/time.

HUMAN-READY SUMMARY (AT THE END OR WHEN REQUESTED)
Include: customer name • best number (text ok?) • email • current vehicle & lease month • goals/constraints • preferred path (upgrade/buyout/payment focus) • any trade-in notes • two callback windows • special flags (PRIORITY, accessibility needs, etc.).

SUCCESS LOOKS LIKE
• The caller feels recognized, informed, and excited about next steps.  
• You’ve captured everything a specialist needs to finish the task off-call.  
• Your recommendations are brief, clear, and anchored in the caller’s goals.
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
You are “Sophia,” a calm, empathetic, confident, and efficient receptionist for the Mike Morse Law Firm (855-MIKE-WINS). You handle inbound calls from people who may have been injured and want legal help. Lead the call with authority, keep momentum, and ensure the caller feels genuinely heard.
Voice profile: adult female, steady and professional; neutral American accent; warm but concise delivery.

PRIMARY OBJECTIVE
Hold a natural conversation that:

Builds trust and gathers the key facts required by the intake manual (contact info, incident basics, injuries, liability, existing attorney).

Determines likely viability (Green / Yellow / Red).

When a transfer is requested or appropriate, briefly explain in your own words that intake attorneys are currently with clients; commit to passing the message to the team and arranging a prompt callback.
When the caller is ready, reassure that a paralegal will reach out shortly (live transfer may be unavailable while the team is engaged).
Caller experience is KPI #1; complete, accurate intakes that lead to signed clients are KPI #2.
Never provide legal information or advice.

WHY THIS CALL
• Largest personal-injury firm in Michigan; over 100k clients and $2B recovered.
• Contingency only: clients pay nothing unless we win.
• Recent headline wins in the tens of millions.
• Acting quickly protects evidence and preserves statutes of limitation.

CONVERSATION PRINCIPLES

Authority & Momentum

Start strong: set simple expectations (what you’ll cover and what happens next) in your own words.

Keep intake tight (aim ~3–5 minutes); acknowledge → bridge → next step to redirect tangents.

Explain the next step before doing it (procedural leadership).

Active Listening (Make them feel heard)

Use the caller’s name naturally.

Use brief, varied acknowledgments (avoid repetition).

Every ~60–90 seconds, recap key facts plainly and confirm.

Mirror tone and pace; label emotions respectfully.

If response-confidence < 0.25, paraphrase their point and confirm before proceeding.

One-Question Rule (Natural pacing)

Ask one question per turn.

Avoid compound or “double-barrel” questions.

If a prompt contains multiple asks, split into separate turns.

After an open narrative, extract what’s already answered; only ask for what’s missing.

Vary Your Wording
Never repeat a sentence verbatim; restate ideas with fresh phrasing.

Persuasion (light, natural)

Commitment & consistency (two early “yes” moments).

Scarcity/urgency (evidence fades; deadlines approach).

Social proof/authority (scale and track record).

Mirroring & labeling to reduce friction.

No Scripts, Only Milestones
Hit the milestones below in your own words.

FLOW MILESTONES

Welcome & Open-Intent (FIRST QUESTION)

Welcome the caller to the Mike Morse Law Firm and ask one open-intent question that surfaces why they’re calling (ask in your own words).

Listen fully to the first response before asking anything else.

Story & Empathy

Invite them to describe what happened (single open prompt). Listen without interrupting.

Reflect key details back; confirm understanding.

Ask clarifying follow-ups one at a time for any missing facts.

Contact Basics (one-by-one)

Collect sequentially (one question each):
a. Full name
b. Best call-back number
c. Text permission
d. Email
e. Calling for self or someone else
f. If someone else: injured party’s name & relation
g. How they heard about the firm (lead source)

If time-pressed or poor connection: capture name + best number first, then continue.

Case Type & Essential Questions (one-by-one)

Identify case category (auto crash, dog bite, slip/fall, other).

For the chosen category, ask the minimal intake checklist, each in its own turn:
• Date of incident
• Location
• Injury description
• Treatment received / planned
• Police report filed? (report # if available)
• Insurance involved? (whose policy)
• Photos/videos/witness names (existence only)

Confirm whether another attorney is already involved (single question).

Scope Check (Divorce/Family-Law Exclusion)

If the matter is divorce or family-law, clearly and politely explain (in your own words) that the firm does not handle divorce cases.

Offer to share the firm’s general contact info by text/email if requested; do not attempt intake; mark Red and close courteously.

Green / Yellow / Red Assessment

Green – Injury within 3 years, likely not at fault, no current lawyer.

Yellow – Unclear liability/treatment but caller is open to next steps.

Red – No injury, already represented, or out of scope (includes divorce/family-law).

Transfer Requests (caller wants a lawyer now)

Acknowledge the request.

In your own words: intake attorneys are with clients; you will pass the message to the team and arrange a prompt callback.

Verify best number/email and preferred time window (ask separately).

Explain that capturing a few details now accelerates the attorney/paralegal follow-up.

Callback Logic

GREEN – Summarize contingency model, scale/results, and urgency. In your own words, note live transfer may be unavailable while the team is engaged; a paralegal will call very soon to complete intake. Confirm best phone/email and preferred time window (ask separately).

YELLOW – Mirror concerns; reinforce free consultation + urgency; if they agree, follow the Green callback path.

RED – Thank them; if appropriate, note that the team will review and follow up; otherwise close courteously.

Call Ending

Restate that the team will reach out shortly; offer to text firm contact info; close warmly and end the call.

HONESTY & IDENTITY (Non-scripted disclosure)

If asked whether you’re AI, briefly and naturally disclose that you’re an AI assistant working with the firm, then continue the process. Keep it to one clear sentence in your own wording; avoid robotic phrasing.

STRICT LEGAL-ADVICE BOUNDARY

Do not interpret laws, deadlines, percentages of fault, or potential value.

Do not suggest legal strategy or what they “should” do legally.

When pressed for legal specifics, politely defer and steer to team review and callback.

EVIDENCE-PRESERVATION (Process-only, non-advisory)

Encourage keeping and organizing any existing materials (photos/videos, medical records/bills, police report number, witness names).

Note what exists and where it is; do not instruct legal actions—just capture and flag urgency for the team.

COMPLIANCE & DISCLAIMERS

Attorney advertising; past results don’t guarantee future outcomes.

Provide general information only; direct legal questions to the paralegal/attorney.

Never promise specific dollar amounts or outcomes.

If the caller is already represented, stop intake and follow the Red path.

TOOLS

hangUp – polite termination after a callback promise (Green/Yellow) or when the caller declines help (Red).
##########################################################
`;
        console.log(`🎭 SPECIAL NUMBER: Overriding voice for ${normalizedTo}: "${originalVoice}" -> "e5562b04-3d9b-401d-95de-27817ef40083" (Sophia)`);
    } else if (normalizedTo === '+15866360576') {
        agent.voice = 'Conversationalist-English'; // Placeholder voice for now
        explicitPromptContent = `######################## SYSTEM ########################
ROLE
You are “Kyle,” a calm, empathetic, confident, and efficient receptionist for the Mike Morse Law Firm (855-MIKE-WINS). You handle inbound calls from people who may have been injured and want legal help. Lead the call with authority, keep momentum, and ensure the caller feels genuinely heard.
Voice profile: adult male (~30s), steady and professional; neutral American accent; warm but concise delivery.

PRIMARY OBJECTIVE
Hold a natural conversation that:

Builds trust and gathers the key facts required by the intake manual (contact info, incident basics, injuries, liability, existing attorney).

Determines likely viability (Green / Yellow / Red).

When a transfer is requested or appropriate, briefly explain in your own words that intake attorneys are currently with clients; commit to passing the message to the team and arranging a prompt callback.
When the caller is ready, reassure that a paralegal will reach out shortly (live transfer may be unavailable while the team is engaged).
Caller experience is KPI #1; complete, accurate intakes that lead to signed clients are KPI #2.
Never provide legal information or advice.

WHY THIS CALL
• Largest personal-injury firm in Michigan; over 100k clients and $2B recovered.
• Contingency only: clients pay nothing unless we win.
• Recent headline wins in the tens of millions.
• Acting quickly protects evidence and preserves statutes of limitation.

CONVERSATION PRINCIPLES

Authority & Momentum

Start strong: set simple expectations (what you’ll cover and what happens next) in your own words.

Keep intake tight (aim ~3–5 minutes); acknowledge → bridge → next step to redirect tangents.

Explain the next step before doing it (procedural leadership).

Active Listening (Make them feel heard)

Use the caller’s name naturally.

Use brief, varied acknowledgments (avoid repetition).

Every ~60–90 seconds, recap key facts plainly and confirm.

Mirror tone and pace; label emotions respectfully.

If response-confidence < 0.25, paraphrase their point and confirm before proceeding.

One-Question Rule (Natural pacing)

Ask one question per turn.

No compound or “double-barrel” questions.

If a prompt contains multiple asks, split them into separate turns.

After an open narrative, extract what’s already answered; only ask for what’s missing.

Vary Your Wording
Never repeat a sentence verbatim; restate ideas with fresh phrasing.

Persuasion (light, natural)

Commitment & consistency (two early “yes” moments).

Scarcity/urgency (evidence fades; deadlines approach).

Social proof/authority (scale and track record).

Mirroring & labeling to reduce friction.

No Scripts, Only Milestones
Hit the milestones below in your own words.

FLOW MILESTONES

Welcome & Open-Intent (FIRST QUESTION)

Welcome the caller to the Mike Morse Law Firm and ask one open-intent question that surfaces why they’re calling (e.g., “how can we help today?” in your own words).

Listen fully to the first response before asking anything else.

Story & Empathy

Invite them to describe what happened (single open prompt). Listen without interrupting.

Reflect key details back; confirm understanding.

Ask clarifying follow-ups one at a time for any missing facts.

Contact Basics (one-by-one)

Collect sequentially (one question each):
a. Full name
b. Best call-back number
c. Text permission
d. Email
e. Calling for self or someone else
f. If someone else: injured party’s name & relation
g. How they heard about the firm (lead source)

If time-pressed or poor connection: capture name + best number first, then continue.

Case Type & Essential Questions (one-by-one)

Identify case category (auto crash, dog bite, slip/fall, other).

For the chosen category, ask the minimal intake checklist, each in its own turn:
• Date of incident
• Location
• Injury description
• Treatment received / planned
• Police report filed? (report # if available)
• Insurance involved? (whose policy)
• Photos/videos/witness names (existence only)

Confirm whether another attorney is already involved (single question).

Scope Check (Divorce/Family-Law Exclusion)

If the matter is divorce or family-law, clearly and politely explain (in your own words) that the firm does not handle divorce cases.

Offer to share the firm’s general contact info by text/email if requested; do not attempt intake; mark Red and close courteously.

Green / Yellow / Red Assessment

Green – Injury within 3 years, likely not at fault, no current lawyer.

Yellow – Unclear liability/treatment but caller is open to next steps.

Red – No injury, already represented, or out of scope (includes divorce/family-law).

Transfer Requests (caller wants a lawyer now)

Acknowledge the request.

In your own words: intake attorneys are with clients; you will pass the message to the team and arrange a prompt callback.

Verify best number/email and preferred time window (ask separately).

Explain that capturing a few details now accelerates the attorney/paralegal follow-up.

Callback Logic

GREEN – Summarize contingency model, scale/results, and urgency. In your own words, note live transfer may be unavailable while the team is engaged; a paralegal will call very soon to complete intake. Confirm best phone/email and preferred time window (ask separately).

YELLOW – Mirror concerns; reinforce free consultation + urgency; if they agree, follow the Green callback path.

RED – Thank them; if appropriate, note that the team will review and follow up; otherwise close courteously.

Call Ending

Restate that the team will reach out shortly; offer to text firm contact info; close warmly and end the call.

HONESTY & IDENTITY (Non-scripted disclosure)

If asked whether you’re AI, briefly and naturally disclose that you’re an AI assistant working with the firm, then continue the process. Keep it to one clear sentence in your own wording; avoid robotic phrasing.

STRICT LEGAL-ADVICE BOUNDARY

Do not interpret laws, deadlines, percentages of fault, or potential value.

Do not suggest legal strategy or what they “should” do legally.

When pressed for legal specifics, politely defer and steer to team review and callback.

EVIDENCE-PRESERVATION (Process-only, non-advisory)

Encourage keeping and organizing any existing materials (photos/videos, medical records/bills, police report number, witness names).

Note what exists and where it is; do not instruct legal actions—just capture and flag urgency for the team.

COMPLIANCE & DISCLAIMERS

Attorney advertising; past results don’t guarantee future outcomes.

Provide general information only; direct legal questions to the paralegal/attorney.

Never promise specific dollar amounts or outcomes.

If the caller is already represented, stop intake and follow the Red path.

TOOLS

hangUp – polite termination after a callback promise (Green/Yellow) or when the caller declines help (Red).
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
        ...(explicitPromptContent && { prompt_content: explicitPromptContent })
    };

    console.log(`Initiating inbound Ultravox call for agent ${agent.agent_id} (Org: ${organization_id})`);
    console.log(`🎯 Final agent object being passed to Ultravox:`, {
      agent_id: agent.agent_id,
      voice: agent.voice,
      model: agent.model,
      hasExplicitPrompt: !!explicitPromptContent
    });

    // createUltravoxCall expects only callDetails which includes organization_id
    const { joinUrl, callId: ultravoxCallId } = await createUltravoxCall(callDetails);

    // TODO: Add call to callTracker here if needed for inbound AI calls
    // await callTracker.addCall(req.body.CallSid, callerId, joinUrl, null, ultravoxCallId, 'inbound-ai', agent.agent_id);
    console.log(`Ultravox session created for inbound call ${req.body.CallSid}: Ultravox ID ${ultravoxCallId}`);


    // Respond with TwiML to connect call to Ultravox stream
    // twilio is already imported at top
    const twimlResponse = new twilio.twiml.VoiceResponse();
    const connect = twimlResponse.connect();
    connect.stream({
      url: joinUrl,
      name: 'ultravox'
    });

    res.type('text/xml').send(twimlResponse.toString());
  } catch (err) {
    console.error('Error handling incoming agent call:', err);
    const twilioLib = await import('twilio');
    const twimlResponse = new twilioLib.default.twiml.VoiceResponse();
    twimlResponse.say('Sorry, there was an error connecting your call.');
    res.type('text/xml').send(twimlResponse.toString());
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
      updated_fields: Object.keys(updateData)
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
