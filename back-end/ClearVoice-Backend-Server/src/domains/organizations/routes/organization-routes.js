// organization-routes.js
// API endpoints for managing organizations (tenants)
// Base Path: /api/v1/organizations

import express from 'express';
import { createClient } from '@supabase/supabase-js';
import twilio from 'twilio';
import { v4 as uuidv4, validate as uuidValidate } from 'uuid'; // For generating unique names if needed or placeholder IDs
import crypto from 'crypto'; // For encryption
import { authenticateToken, requirePermission, requireAnyPermission, isMasterAdmin } from '../../../shared/middleware/auth.js'; // Import the centralized middleware
import {
  requireApprovedOrganization,
  allowPendingOrganization,
  organizationApprovalContext
} from '../../../shared/middleware/organization.js';
import autodialer from '../../campaigns/services/autodialer.js'; // Import autodialer instance

// --- Helper function for error responses ---
const handleError = (res, error, message = 'An error occurred', statusCode = 500) => {
    console.error(message, error);
    if (error && error.message && (error.status || error.statusCode)) { // Supabase errors often have .status
        return res.status(error.status || error.statusCode).json({ message: error.message, error: error.details || error.message });
    }
    if (error && error.code && error.details) { // PostgREST errors
        let httpStatus = statusCode;
        if (error.code === '23505') httpStatus = 409; // unique_violation
        else if (error.code === '23503') httpStatus = 400; // foreign_key_violation
        else if (error.code === 'PGRST116') httpStatus = 404; // Row not found
        return res.status(httpStatus).json({ message: error.message || message, error: error.details, code: error.code });
    }
    return res.status(statusCode).json({ message, error: error ? String(error) : 'Unknown error' });
};

const router = express.Router();

// --- Supabase Setup ---
const SUPABASE_URL = process.env.SUPABASE_URL;
// Backend services should ALWAYS use SERVICE_ROLE_KEY to bypass RLS
// The backend handles authentication and authorization through middleware
// Never use ANON_KEY in backend services
const SUPABASE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const supabase = createClient(SUPABASE_URL, SUPABASE_KEY);

// --- Twilio Setup ---
// Master Account Credentials (for creating subaccounts)
const TWILIO_MASTER_ACCOUNT_SID = process.env.TWILIO_MASTER_ACCOUNT_SID;
const TWILIO_MASTER_AUTH_TOKEN = process.env.TWILIO_MASTER_AUTH_TOKEN;

let masterTwilioClient = null;

if (!TWILIO_MASTER_ACCOUNT_SID || !TWILIO_MASTER_AUTH_TOKEN) {
  console.warn("Twilio Master Account SID or Auth Token is not configured in environment variables. Twilio-dependent features will be disabled in development mode.");
} else {
  try {
    masterTwilioClient = twilio(TWILIO_MASTER_ACCOUNT_SID, TWILIO_MASTER_AUTH_TOKEN);
    console.log('[Organization Routes] Master Twilio client initialized successfully');
  } catch (error) {
    console.warn('[Organization Routes] Failed to initialize Twilio client:', error.message);
  }
}

// --- Helper: Encryption ---
const ENCRYPTION_KEY_HEX = process.env.TWILIO_CREDENTIALS_ENCRYPTION_KEY; // Must be a 64-character hex string (32 bytes)
const ALGORITHM = 'aes-256-gcm';
const IV_LENGTH_BYTES = 12; // GCM recommended IV length is 12 bytes (96 bits)
const AUTH_TAG_LENGTH_BYTES = 16; // GCM produces a 16-byte auth tag by default

if (!ENCRYPTION_KEY_HEX || ENCRYPTION_KEY_HEX.length !== 64) {
  console.error(
    "FATAL: TWILIO_CREDENTIALS_ENCRYPTION_KEY environment variable is missing or not a 64-character hex string. " +
    "Encryption/decryption will not function correctly. Please set it in your .env file. " +
    "You can generate one using: crypto.randomBytes(32).toString('hex')"
  );
  // In a production app, you might want to throw an error here and prevent startup
  // or use a fallback mechanism if absolutely necessary and safe.
}

import { encrypt, decrypt } from '../../../shared/encryption.js';

// === CRUD Endpoints for Organizations ===

/**
 * @route POST /api/v1/organizations
 * @description Create a new organization, including provisioning Twilio resources.
 * @access Master Administrator
 */
router.post('/', requirePermission('organizations:create'), async (req, res) => {
  const { 
    name, 
    industry, 
    description, 
    organization_type, 
    logo_url,
    // Master Admin additional fields
    client_tier,
    ownerEmail,
    ownerName,
    phoneNumber,
    website,
    subscription,
    enterpriseConfig,
    customLimits
  } = req.body;
  const masterAdminUserId = req.user?.id; // Populated by auth middleware, checked by requirePermission('organizations:create')

  if (!masterAdminUserId) {
    // This should be caught by requirePermission, but as a safeguard for logic flow.
    console.error('POST /organizations: masterAdminUserId is missing after requirePermission middleware. This indicates an issue with auth flow.');
    return res.status(500).json({ error: 'Internal server error: User identification failed.' });
  }

  console.log(`[POST /organizations] Attempting to create organization with name: ${name}, type: ${organization_type}`);
  if (!name) {
    return res.status(400).json({ error: 'Organization name is required.' });
  }
  if (!organization_type) {
    return res.status(400).json({ error: 'Organization type is required.' });
  }

  let newSubaccountSid; // To track created resources for cleanup

  try {
    // 1. Database Pre-check for existing organization name
    const { data: existingOrg, error: checkError } = await supabase
      .from('organizations')
      .select('id')
      .eq('name', name)
      .maybeSingle();

    if (checkError && checkError.code !== 'PGRST116') { // PGRST116: no rows found (good)
      console.error('Error checking for existing organization:', checkError.message);
      throw new Error('Database error during pre-check.');
    }
    if (existingOrg) {
      return res.status(409).json({ error: `Organization with name "${name}" already exists.` }); // 409 Conflict
    }

    // 2. Create Twilio Subaccount
    console.log(`[POST /organizations] Creating Twilio subaccount with friendlyName: ${name}`);
    const subaccountData = await masterTwilioClient.api.v2010.accounts.create({
      friendlyName: name,
    });
    newSubaccountSid = subaccountData.sid;
    const subaccountAuthToken = subaccountData.authToken; // Only available at creation
    console.log(`[POST /organizations] Twilio subaccount created: ${newSubaccountSid}, Data:`, subaccountData);

    // Client for the newly created subaccount
    const subaccountTwilioClient = twilio(newSubaccountSid, subaccountAuthToken);

    // 3. Create Twilio API Key for the new subaccount
    console.log(`[POST /organizations] Creating Twilio API Key for subaccount ${newSubaccountSid} with friendlyName: ${name.substring(0, 50)} API Key`);
    const apiKeyData = await subaccountTwilioClient.newKeys.create({
      friendlyName: `${name.substring(0, 50)} API Key`, // Max length for friendly name
    });
    const apiKeySid = apiKeyData.sid;
    const apiKeySecret = apiKeyData.secret; // Only available at creation
    console.log(`[POST /organizations] Twilio API Key created for subaccount ${newSubaccountSid}: ${apiKeySid}, Data:`, apiKeyData);

    // 4. Create TwiML Application in the new subaccount
    const appBaseUrl = process.env.APP_BASE_URL || 'http://localhost:3000'; // Fallback for local dev
    const voiceUrl = `${appBaseUrl}/api/v1/voice`; // Correct voice URL endpoint
    
    console.log(`[POST /organizations] Creating TwiML Application for subaccount ${newSubaccountSid} with friendlyName: ${name.substring(0, 55)} TwiML App, voiceUrl: ${voiceUrl}`);
    const twimlAppData = await subaccountTwilioClient.applications.create({
      friendlyName: `${name.substring(0, 55)} TwiML App`,
      voiceUrl: voiceUrl,
      voiceMethod: 'POST',
    });
    const twimlAppSid = twimlAppData.sid;
    console.log(`[POST /organizations] TwiML Application created for subaccount ${newSubaccountSid}: ${twimlAppSid}, Data:`, twimlAppData);

    // 5. Store Organization Data in Supabase
    const encryptedAuthToken = encrypt(subaccountAuthToken);
    const encryptedApiSecret = encrypt(apiKeySecret);
    console.log(`[POST /organizations] Encrypted Auth Token (first 10 chars): ${encryptedAuthToken ? encryptedAuthToken.substring(0, 10) + '...' : 'null'}`);
    console.log(`[POST /organizations] Encrypted API Secret (first 10 chars): ${encryptedApiSecret ? encryptedApiSecret.substring(0, 10) + '...' : 'null'}`);

    if (!encryptedAuthToken || !encryptedApiSecret) {
        // Encryption failed, log and potentially try to clean up Twilio resources
        console.error('Failed to encrypt Twilio credentials. Aborting organization creation.');
        if (newSubaccountSid) {
            try {
                await masterTwilioClient.api.v2010.accounts(newSubaccountSid).update({ status: 'closed' });
                console.log(`Cleaned up (closed) Twilio subaccount ${newSubaccountSid} due to encryption failure.`);
            } catch (cleanupError) {
                console.error(`Error during cleanup of subaccount ${newSubaccountSid} after encryption failure:`, cleanupError);
            }
        }
        return res.status(500).json({ error: 'Failed to secure organization credentials. Organization not created.' });
    }

    // Handle enterprise configuration for billing
    const isEnterprise = subscription?.serviceType === 'enterprise' || enterpriseConfig;
    const billingModel = isEnterprise ? 'per_minute' : 'subscription';
    
    const organizationInsertData = {
        name: name,
        industry: industry,
        description: description,
        organization_type: organization_type || 'standard',
        owner_user_id: masterAdminUserId,
        twilio_account_sid: newSubaccountSid,
        twilio_auth_token: encryptedAuthToken, // Store encrypted
        twilio_api_key: apiKeySid,
        twilio_api_secret: encryptedApiSecret, // Store encrypted
        twiml_app_sid: twimlAppSid,
        status: 'active',
        video_logo_url: null, // Default to null for new organizations
        logo_url: logo_url || null, // Use provided logo_url or default to null
        // Master Admin additional fields
        client_tier: client_tier || null,
        owner_email: ownerEmail || null,
        owner_name: ownerName || null,
        phone_number: phoneNumber || null,
        website: website || null,
        billing_model: billingModel,
        is_enterprise: isEnterprise,
        stripe_price_id: subscription?.stripePriceId || null,
        service_type: subscription?.serviceType || null,
        plan_tier: subscription?.planTier || null,
        billing_cycle: subscription?.billingCycle || 'monthly',
        bypass_payment: subscription?.bypassPayment || false,
        // Enterprise-specific fields
        enterprise_info: enterpriseConfig ? {
          per_minute_rate_cents: enterpriseConfig.perMinuteRateCents || 0,
          services_included: enterpriseConfig.servicesIncluded || [],
          no_limits: enterpriseConfig.noLimits || false,
          billing_model: enterpriseConfig.billingModel || 'per_minute'
        } : null,
        // Custom limits
        custom_limits: customLimits ? {
          max_users: customLimits.maxUsers || 50,
          max_calls: customLimits.maxCalls || 1000
        } : null
    };
    console.log(`[POST /organizations] Inserting organization data into Supabase:`, organizationInsertData);

    const { data: organizationRecord, error: dbError } = await supabase
      .from('organizations')
      .insert(organizationInsertData)
      .select()
      .single();

    if (dbError) {
      console.error(`[POST /organizations] Database insertion failed:`, dbError);
      throw new Error(`Database insertion failed: ${dbError.message}`);
    }

    // 7. Create initial balance record for the organization
    console.log(`[POST /organizations] Creating balance record for organization ${organizationRecord.id}`);
    try {
      // Set balance and credit limit based on organization type
      let initialBalance = 0;
      let creditLimit = 0;
      
      if (isEnterprise) {
        // Enterprise accounts get higher starting balance and credit limits
        initialBalance = 1000; // $1000 starting balance for enterprise
        creditLimit = 5000; // $5000 credit limit for enterprise
      } else if (subscription?.bypassPayment) {
        // Organizations with bypassed payment get some initial balance
        initialBalance = 100; // $100 starting balance
        creditLimit = 500; // $500 credit limit
      }
      
      const { error: balanceError } = await supabase
        .from('organization_balances')
        .insert({
          organization_id: organizationRecord.id,
          balance: initialBalance,
          currency: 'USD', // Default currency
          credit_limit: creditLimit,
          low_balance_threshold: 10, // $10 default low balance threshold
          auto_recharge_enabled: true, // Enable auto-recharge by default
          auto_recharge_threshold: 10, // $10 default threshold
          auto_recharge_amount: 50, // $50 default recharge amount
          stripe_customer_id: null,
          billing_model: billingModel,
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString()
        });

      if (balanceError) {
        console.warn(`[POST /organizations] Failed to create balance record for organization ${organizationRecord.id}:`, balanceError);
      } else {
        console.log(`[POST /organizations] Successfully created balance record for organization ${organizationRecord.id}`);
      }
    } catch (balanceError) {
      console.error(`[POST /organizations] Error creating balance record for organization ${organizationRecord.id}:`, balanceError);
      // Continue with organization creation even if balance creation fails
    }

    // 8. Load the new organization's config into the autodialer
    console.log(`[POST /organizations] Loading new organization ${organizationRecord.id} into autodialer.`);
    await autodialer.loadOrganizationConfig(organizationRecord.id);

    // 9. Provision a phone number for the organization (trying area codes in order of preference)
    console.log(`[POST /organizations] Provisioning phone number for organization ${organizationRecord.id}`);
    try {
      const { purchaseNewDID } = await import('../../telephony/services/dids.js');
      // Try area codes in order of preference: 810, 586, 248, 313
      const preferredAreaCodes = ['810', '586', '248', '313'];
      let phoneNumber = null;
      
      for (const areaCode of preferredAreaCodes) {
        console.log(`[POST /organizations] Attempting to provision phone number with area code ${areaCode}`);
        phoneNumber = await purchaseNewDID(areaCode, organizationRecord.id);
        if (phoneNumber) {
          console.log(`[POST /organizations] Successfully provisioned phone number ${phoneNumber} with area code ${areaCode} for organization ${organizationRecord.id}`);
          break;
        }
      }
      
      if (!phoneNumber) {
        console.warn(`[POST /organizations] Failed to provision phone number with any preferred area code for organization ${organizationRecord.id}`);
      }
    } catch (phoneError) {
      console.error(`[POST /organizations] Error provisioning phone number for organization ${organizationRecord.id}:`, phoneError);
      // Continue with organization creation even if phone number provisioning fails
    }

    // 10. Create softphone extensions for the organization
    console.log(`[POST /organizations] Creating softphone extensions for organization ${organizationRecord.id}`);
    try {
      // Create a default extension for the master admin
      const { error: extensionError } = await supabase
        .from('softphone_extensions')
        .insert({
          organization_id: organizationRecord.id,
          extension: '100', // Default extension for master admin
          user_email: masterAdminUserId,
          client_name: `${name} Admin`,
          status: 'offline',
          created_at: new Date().toISOString(),
          last_seen: new Date().toISOString()
        });

      if (extensionError) {
        console.warn(`[POST /organizations] Failed to create softphone extension for master admin in organization ${organizationRecord.id}:`, extensionError);
      } else {
        console.log(`[POST /organizations] Successfully created softphone extension for master admin in organization ${organizationRecord.id}`);
      }
    } catch (extensionError) {
      console.error(`[POST /organizations] Error creating softphone extensions for organization ${organizationRecord.id}:`, extensionError);
      // Continue with organization creation even if extension creation fails
    }

    // 11. Create default prompts for the new organization based on its type
    await createDefaultOrganizationPrompts(organizationRecord.id, organizationRecord.organization_type, organizationRecord.name);

    // 12. Output (excluding sensitive credentials)
    const { twilio_auth_token, twilio_api_secret, ...responsePayload } = organizationRecord;
    res.status(201).json(responsePayload);

  } catch (error) {
    console.error('[POST /api/v1/organizations] Caught error:', error);
    console.error('Error message:', error.message);

    // Cleanup Twilio resources if creation failed partway
    if (newSubaccountSid) {
      try {
        console.log(`Attempting to close Twilio subaccount ${newSubaccountSid} due to error: ${error.message}`);
        const account = await masterTwilioClient.api.v2010.accounts(newSubaccountSid).fetch();
        if (account.status !== 'closed' && account.status !== 'suspended') {
          await masterTwilioClient.api.v2010.accounts(newSubaccountSid).update({ status: 'closed' });
          console.log(`Successfully closed Twilio subaccount ${newSubaccountSid}.`);
        } else {
          console.log(`Twilio subaccount ${newSubaccountSid} was already ${account.status}. No action taken.`);
        }
      } catch (cleanupError) {
        console.error(`Failed to cleanup (close) Twilio subaccount ${newSubaccountSid}: ${cleanupError.message}`);
        // Log this error, as manual cleanup might be required.
      }
    }
    // Determine appropriate status code based on error type
    if (error.message.startsWith('Database insertion failed') || error.message.startsWith('Database error during pre-check')) {
        res.status(500).json({ error: 'An internal database error occurred.', details: error.message });
    } else if (error.message.includes('Twilio')) { // Generic Twilio error
        res.status(502).json({ error: 'A Twilio API error occurred.', details: error.message }); // 502 Bad Gateway
    }
    else {
        res.status(500).json({ error: 'An unexpected error occurred while creating the organization.', details: error.message });
    }
  }
});

/**
 * Creates default prompts for a new organization based on system-wide defaults and organization type.
 * Only copies prompts relevant to the organization's type.
 * @param {string} newOrganizationId - The ID of the newly created organization.
 * @param {string} organizationType - The type of the new organization (e.g., 'Mortgage Company', 'Marijuana Dispensary').
 * @param {string} organizationName - The name of the new organization.
 */
async function createDefaultOrganizationPrompts(newOrganizationId, organizationType, organizationName) {
  console.log(`[Prompts] createDefaultOrganizationPrompts: Starting for org: ${newOrganizationId}, type: ${organizationType}`);
  try {
    // Normalize organizationType for consistent matching in switch statement
    // Example: "mortgage" -> "Mortgage" or "mortgage company" -> "Mortgage Company"
    const normalizedOrganizationType = organizationType
      .split(' ')
      .map(word => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
      .join(' ');
    console.log(`[Prompts] createDefaultOrganizationPrompts: Normalized organization type: ${normalizedOrganizationType}`);

    // Define the exact prompt_name and agent_type pairs that should be copied
    const requiredPrompts = [
      { prompt_name: 'SCHEDULER_PROMPT', agent_type: 'SCHEDULER_AGENT' },
      { prompt_name: 'AUTODIALER_PROMPT', agent_type: 'AUTODIALER_AGENT' },
      { prompt_name: 'MANUAL_DIALER_PROMPT', agent_type: 'MANUAL_DIALER_AGENT' },
    ];

    // Add inbound prompts based on normalized organization type
    switch (normalizedOrganizationType) {
      case 'Mortgage Company':
        requiredPrompts.push(
          { prompt_name: 'CUSTOMER_SERVICE_INBOUND_PROMPT', agent_type: 'MORTGAGE_CUSTOMER_SERVICE_AGENT' },
          { prompt_name: 'RECEPTIONIST_INBOUND_PROMPT', agent_type: 'MORTGAGE_RECEPTIONIST_AGENT' },
          { prompt_name: 'LOAN_SPECIALIST_INBOUND_PROMPT', agent_type: 'MORTGAGE_LOAN_SPECIALIST_AGENT' }
        );
        break;
      case 'Marijuana Dispensary':
        requiredPrompts.push(
          { prompt_name: 'CUSTOMER_SERVICE_INBOUND_PROMPT', agent_type: 'DISPENSARY_CUSTOMER_SERVICE_AGENT' },
          { prompt_name: 'RECEPTIONIST_INBOUND_PROMPT', agent_type: 'DISPENSARY_RECEPTIONIST_AGENT' }
        );
        break;
      case 'Hiring Company': // Assuming 'Hiring Company' as the type for hiring organizations
        requiredPrompts.push(
          { prompt_name: 'CUSTOMER_SERVICE_INBOUND_PROMPT', agent_type: 'HIRING_CUSTOMER_SERVICE_AGENT' },
          { prompt_name: 'RECEPTIONIST_INBOUND_PROMPT', agent_type: 'HIRING_RECEPTIONIST_AGENT' }
        );
        break;
      // Add more cases for other organization types as needed
      default:
        console.warn(`[Prompts] createDefaultOrganizationPrompts: No specific inbound prompts defined for organization type: ${normalizedOrganizationType}. Only common prompts will be created.`);
        break;
    }
    console.log(`[Prompts] createDefaultOrganizationPrompts: Required prompts for ${normalizedOrganizationType}:`, requiredPrompts);

    // Extract unique prompt_names and agent_types for the query
    const promptNamesToFetch = [...new Set(requiredPrompts.map(p => p.prompt_name))];
    const agentTypesToFetch = [...new Set(requiredPrompts.map(p => p.agent_type).filter(Boolean))]; // Filter out nulls
    console.log(`[Prompts] createDefaultOrganizationPrompts: Prompt names to fetch:`, promptNamesToFetch);
    console.log(`[Prompts] createDefaultOrganizationPrompts: Agent types to fetch:`, agentTypesToFetch);

    if (promptNamesToFetch.length === 0) {
      console.warn(`[Prompts] createDefaultOrganizationPrompts: No prompts to fetch for organization type: ${normalizedOrganizationType}.`);
      return;
    }

    // 1. Fetch system-wide default prompts (organization_id IS NULL) that match the required prompt_name and agent_type pairs
    const { data: systemDefaultPrompts, error: fetchError } = await supabase
      .from('organization_prompts')
      .select('prompt_name, prompt_content, agent_type')
      .is('organization_id', null)
      .in('prompt_name', promptNamesToFetch); // Fetch all system defaults with relevant names

    console.log(`[Prompts] createDefaultOrganizationPrompts: Fetched system defaults (data: ${systemDefaultPrompts?.length}, error: ${fetchError?.message})`);

    if (fetchError) {
      console.error(`[Prompts] createDefaultOrganizationPrompts: Error fetching system-wide default prompts:`, fetchError);
      return;
    }

    if (!systemDefaultPrompts || systemDefaultPrompts.length === 0) {
      console.warn(`[Prompts] createDefaultOrganizationPrompts: No system-wide default prompts found in DB for the required names for organization type: ${normalizedOrganizationType}.`);
      return;
    }

    // Filter systemDefaultPrompts to get only the exact required combinations of prompt_name and agent_type
    const promptsToInsert = [];
    for (const required of requiredPrompts) {
      const foundPrompt = systemDefaultPrompts.find(
        p => p.prompt_name === required.prompt_name && p.agent_type === required.agent_type
      );
      if (foundPrompt) {
        promptsToInsert.push(foundPrompt);
      } else {
        console.warn(`[Prompts] createDefaultOrganizationPrompts: System-wide default prompt not found for required combination: prompt_name='${required.prompt_name}', agent_type='${required.agent_type}'. This prompt will not be copied.`);
      }
    }
    console.log(`[Prompts] createDefaultOrganizationPrompts: Prompts to insert for ${newOrganizationId}:`, promptsToInsert.map(p => `${p.prompt_name} (${p.agent_type})`));

    if (promptsToInsert.length === 0) {
      console.warn(`[Prompts] createDefaultOrganizationPrompts: No matching system-wide default prompts found to copy for organization type: ${normalizedOrganizationType}.`);
      return;
    }

    // 2. Prepare new prompt records for the organization
    const newOrgPrompts = promptsToInsert.map(prompt => ({
      organization_id: newOrganizationId,
      organization_name: organizationName,
      prompt_name: prompt.prompt_name,
      prompt_content: prompt.prompt_content,
      agent_type: prompt.agent_type
    }));
    console.log(`[Prompts] createDefaultOrganizationPrompts: Prepared ${newOrgPrompts.length} new organization prompts.`);

    // 3. Insert these new prompts into the database
    const { error: defaultPromptInsertError } = await supabase
      .from('organization_prompts')
      .insert(newOrgPrompts);

    if (defaultPromptInsertError) {
      console.error(`[Prompts] createDefaultOrganizationPrompts: Error inserting default prompts for organization ${newOrganizationId}:`, defaultPromptInsertError);
    } else {
      console.log(`[Prompts] createDefaultOrganizationPrompts: Successfully created ${newOrgPrompts.length} default prompts for organization ${newOrganizationId} of type ${normalizedOrganizationType}.`);
    }
  } catch (error) {
    console.error(`[Prompts] createDefaultOrganizationPrompts: Unexpected error in createDefaultOrganizationPrompts for org ${newOrganizationId}:`, error);
  }
}

// TODO: Implement other CRUD endpoints as per organization_management_api_plan.md:

/**
 * @route GET /api/v1/organizations
 * @description List all organizations.
 * @access Master Administrator (primarily)
 */
router.get('/', requirePermission('organizations:read'), async (req, res) => {
  try {
    // TODO: Implement pagination (e.g., req.query.page, req.query.limit)
    // TODO: Implement filtering by status (e.g., req.query.status)
    const { data, error } = await supabase
      .from('organizations')
      .select('id, name, industry, status, created_at, owner_user_id, organization_type, video_logo_url, logo_url') // Select non-sensitive fields
      .eq('status', 'active'); // Only show active organizations by default

    if (error) {
      console.error('Error fetching organizations:', error.message);
      return res.status(500).json({ error: 'Failed to fetch organizations.', details: error.message });
    }

    res.json(data || []); // Return empty array if no data
  } catch (error) {
    console.error('Unhandled error in GET /api/v1/organizations:', error.message);
    res.status(500).json({ error: 'An unexpected error occurred while fetching organizations.', details: error.message });
  }
});

// --- Get organizations for the currently authenticated user ---
router.get('/me', authenticateToken, async (req, res) => {
    const userId = req.user.id; // User ID from the authenticated token (guaranteed by middleware)
    const userRole = req.user.system_role; // User system_role from the authenticated token (guaranteed by middleware)

    console.log(`[GET /organizations/me] Request received. req.user:`, req.user);
    console.log(`[GET /organizations/me] userRole: ${userRole}`);
    console.log(`[GET /organizations/me] userId: ${userId}`); // Added log

    try {
        let organizationsData;
        if (userRole === 'master_admin') {
            console.log(`[GET /organizations/me] Master admin branch: Fetching all organizations.`); // Added log
            // Master admin sees all organizations
            const { data, error } = await supabase
                .from('organizations')
                .select('id, name, industry, description, status, organization_type, created_at, updated_at, video_logo_url, logo_url, is_development_org'); // Select all relevant organization fields including logo_url and is_development_org

            if (error) {
                console.error(`Error fetching all organizations for master admin ${userId}:`, error.message);
                return handleError(res, error, 'Error fetching all organizations.');
            }
            organizationsData = data.map(org => {
                const response = {
                    user_role_id: null, // MIGRATION: No specific user_role for master admin viewing all
                    organization_id: org.id,
                    role: 'master_admin', // Indicate they are viewing as master admin
                    ...org
                };
                
                // Only include video_logo_url if it's not null
                if (!org.video_logo_url) {
                    delete response.video_logo_url;
                }
                
                // Only include logo_url if it's not null
                if (!org.logo_url) {
                    delete response.logo_url;
                }
                
                return response;
            });
        } else {
            console.log(`[GET /organizations/me] Regular user branch: Fetching organizations for userId: ${userId}`); // Added log
            // Regular user sees only organizations they have roles in
            const { data: userRoles, error } = await supabase
                .from('user_roles')
                .select(`
                    id,
                    organization_id,
                    roles!inner (
                        slug,
                        name
                    ),
                    organizations (
                        id,
                        name,
                        industry,
                        description,
                        status,
                        organization_type,
                        created_at,
                        updated_at,
                        video_logo_url,
                        logo_url,
                        is_development_org
                    )
                `)
                .eq('user_id', userId);

            if (error) {
                console.error(`Error fetching organizations for current user ${userId}:`, error.message);
                return handleError(res, error, 'Error fetching user organizations.');
            }

            organizationsData = userRoles.map(userRole => {
                const response = {
                    user_role_id: userRole.id, // MIGRATION: Using user_roles.id instead of organization_memberships.id
                    organization_id: userRole.organization_id,
                    role: userRole.roles?.slug || 'unknown',
                    role_display_name: userRole.roles?.name || 'Unknown Role',
                    ...userRole.organizations // Spread organization details
                };
                
                // Only include video_logo_url if it's not null
                if (!userRole.organizations?.video_logo_url) {
                    delete response.video_logo_url;
                }
                
                // Only include logo_url if it's not null
                if (!userRole.organizations?.logo_url) {
                    delete response.logo_url;
                }
                
                return response;
            });
        }

        res.status(200).json(organizationsData);
    } catch (error) {
        handleError(res, error, 'Unexpected error fetching user organizations.');
    }
});

/**
 * @route GET /api/v1/organizations/:orgId
 * @description Get details of a specific organization.
 * @access Master Administrator, or members of the organization (with proper checks)
 */
router.get('/:orgId', allowPendingOrganization, requireAnyPermission(['organizations:read', 'organizations:read_own']), async (req, res) => {
  const { orgId } = req.params;

  if (!uuidValidate(orgId) && !/^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/.test(orgId)) {
    return res.status(400).json({ error: 'Invalid organization ID format.' });
  }

  try {
    const { data: organization, error } = await supabase
      .from('organizations')
      .select('id, name, industry, description, status, owner_user_id, twilio_account_sid, twiml_app_sid, created_at, updated_at, organization_type, video_logo_url, logo_url') // Exclude sensitive tokens
      .eq('id', orgId)
      .single();

    if (error) {
      if (error.code === 'PGRST116') { // PostgREST code for "Searched for a single row, but found no rows"
        return res.status(404).json({ error: 'Organization not found.' });
      }
      console.error(`Error fetching organization ${orgId}:`, error.message);
      return res.status(500).json({ error: 'Failed to fetch organization.', details: error.message });
    }

    // The .single() method itself throws if no row is found and error.code isn't PGRST116,
    // or returns null if it is PGRST116 and no other error. So, an explicit !organization check might be redundant
    // if Supabase client handles this consistently. However, for clarity:
    if (!organization && !error) { // Should ideally not happen if .single() is used correctly with error checking
        return res.status(404).json({ error: 'Organization not found (unexpected state).' });
    }
    
    res.json(organization);
  } catch (error) {
    console.error(`Unhandled error in GET /api/v1/organizations/${orgId}:`, error.message);
    res.status(500).json({ error: 'An unexpected error occurred while fetching the organization.', details: error.message });
  }
});

/**
 * @route PUT /api/v1/organizations/:orgId
 * @description Update an organization's details.
 * @access Master Administrator
 */
router.put('/:orgId', requireApprovedOrganization, requireAnyPermission(['organizations:update', 'organizations:update_own']), async (req, res) => {
  const { orgId } = req.params;
  const { name, industry, description, status, owner_user_id, organization_type, video_logo_url, logo_url } = req.body;

  if (!uuidValidate(orgId) && !/^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/.test(orgId)) {
    return res.status(400).json({ error: 'Invalid organization ID format.' });
  }

  // Basic validation: ensure at least one updatable field is provided
  if (Object.keys(req.body).length === 0) {
    return res.status(400).json({ error: 'No update fields provided.' });
  }

  const updateFields = {};
  if (name !== undefined) updateFields.name = name;
  if (industry !== undefined) updateFields.industry = industry;
  if (description !== undefined) updateFields.description = description;
  if (status !== undefined) {
    // TODO: Validate allowed status values (e.g., ['active', 'suspended', 'pending_setup'])
    updateFields.status = status;
  }
  if (owner_user_id !== undefined) { // Allow changing owner, ensure new owner_user_id is valid
    // TODO: Validate owner_user_id exists in users table
    updateFields.owner_user_id = owner_user_id;
  }
  if (organization_type !== undefined) updateFields.organization_type = organization_type; // Added organization_type
  if (video_logo_url !== undefined) updateFields.video_logo_url = video_logo_url; // Added video_logo_url
  if (logo_url !== undefined) updateFields.logo_url = logo_url; // Added logo_url

  if (Object.keys(updateFields).length === 0) {
    return res.status(400).json({ error: 'No valid update fields provided.' });
  }
  updateFields.updated_at = new Date().toISOString();


  try {
    // Check if org name is being changed and if the new name is unique (if name is in updateFields)
    if (name) {
        const { data: existingOrgWithNewName, error: nameCheckError } = await supabase
            .from('organizations')
            .select('id')
            .eq('name', name)
            .not('id', 'eq', orgId) // Exclude the current organization
            .maybeSingle();

        if (nameCheckError) {
            console.error('Error checking for existing organization name during update:', nameCheckError.message);
            // Potentially continue if it's not critical, or return error
        }
        if (existingOrgWithNewName) {
            return res.status(409).json({ error: `Another organization with name "${name}" already exists.` });
        }
    }


    const { data: updatedOrganization, error } = await supabase
      .from('organizations')
      .update(updateFields)
      .eq('id', orgId)
      .select('id, name, industry, description, status, owner_user_id, twilio_account_sid, twiml_app_sid, created_at, updated_at, organization_type, video_logo_url, logo_url')
      .single();

    if (error) {
      if (error.code === 'PGRST116') {
        return res.status(404).json({ error: 'Organization not found to update.' });
      }
      console.error(`Error updating organization ${orgId}:`, error.message);
      return res.status(500).json({ error: 'Failed to update organization.', details: error.message });
    }
    if (!updatedOrganization && !error) {
        return res.status(404).json({ error: 'Organization not found to update (unexpected state).' });
    }

    res.json(updatedOrganization);
  } catch (error) {
    console.error(`Unhandled error in PUT /api/v1/organizations/${orgId}:`, error.message);
    res.status(500).json({ error: 'An unexpected error occurred while updating the organization.', details: error.message });
  }
});

/**
 * @route PUT /api/v1/organizations/:orgId/set-lojiq-internal
 * @description Mark an organization as the Lojiq Internal organization
 *              This enables billing bypass and pins the org in Master Admin
 * @access Master Administrator only
 */
router.put('/:orgId/set-lojiq-internal', isMasterAdmin, async (req, res) => {
  const { orgId } = req.params;
  const { setInternal = true } = req.body;
  
  if (!uuidValidate(orgId)) {
    return res.status(400).json({ error: 'Invalid organization ID format.' });
  }

  try {
    if (setInternal) {
      const { data: existingInternalOrg, error: checkError } = await supabase
        .from('organizations')
        .select('id, name')
        .eq('is_lojiq_internal', true)
        .maybeSingle();
      
      if (checkError) {
        console.error('[Set Lojiq Internal] Error checking existing internal org:', checkError.message);
        return res.status(500).json({ error: 'Failed to check for existing internal organization.' });
      }
      
      if (existingInternalOrg && existingInternalOrg.id !== orgId) {
        console.log(`[Set Lojiq Internal] Removing internal flag from ${existingInternalOrg.name}`);
        const { error: clearError } = await supabase
          .from('organizations')
          .update({ is_lojiq_internal: false, bypass_payment: false })
          .eq('id', existingInternalOrg.id);
        
        if (clearError) {
          console.error('[Set Lojiq Internal] Error clearing previous internal org:', clearError.message);
          return res.status(500).json({ 
            error: 'Failed to clear existing internal organization flag.', 
            details: clearError.message 
          });
        }
        console.log(`[Set Lojiq Internal] Cleared internal flag from ${existingInternalOrg.name}`);
      }
    }
    
    const { data: updatedOrg, error: updateError } = await supabase
      .from('organizations')
      .update({ 
        is_lojiq_internal: setInternal,
        bypass_payment: setInternal
      })
      .eq('id', orgId)
      .select('id, name, is_lojiq_internal, bypass_payment')
      .single();
    
    if (updateError) {
      if (updateError.code === 'PGRST116') {
        return res.status(404).json({ error: 'Organization not found.' });
      }
      console.error(`[Set Lojiq Internal] Error updating org ${orgId}:`, updateError.message);
      return res.status(500).json({ error: 'Failed to update organization.', details: updateError.message });
    }
    
    console.log(`[Set Lojiq Internal] ${setInternal ? 'Set' : 'Removed'} Lojiq Internal flag for ${updatedOrg.name}`);
    
    res.json({
      success: true,
      organization: updatedOrg,
      message: setInternal 
        ? `${updatedOrg.name} is now the Lojiq Internal organization with billing bypass enabled.`
        : `${updatedOrg.name} is no longer the Lojiq Internal organization.`
    });
  } catch (error) {
    console.error(`[Set Lojiq Internal] Unhandled error:`, error.message);
    res.status(500).json({ error: 'An unexpected error occurred.', details: error.message });
  }
});

/**
 * @route DELETE /api/v1/organizations/:orgId
 * @description Delete an organization with comprehensive cleanup
 * @access Master Administrator
 * @query {string} mode - 'soft' (default), 'hard', or 'archive'
 * @query {boolean} force - Skip safety checks (default: false)
 * @query {boolean} exportData - Export data before deletion (default: false for soft, true for hard)
 */
router.delete('/:orgId', requirePermission('organizations:delete'), async (req, res) => {
  const { orgId } = req.params;
  const {
    mode = 'soft',
    force = false,
    exportData = (mode === 'hard')
  } = req.query;
  
  const deletedBy = req.user?.id;

  // Validate parameters
  if (!uuidValidate(orgId) && !/^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/.test(orgId)) {
    return res.status(400).json({ error: 'Invalid organization ID format.' });
  }

  if (!['soft', 'hard', 'archive'].includes(mode)) {
    return res.status(400).json({ error: 'Invalid deletion mode. Must be: soft, hard, or archive' });
  }

  try {
    // Import the deletion service
    const OrganizationDeletionService = (await import('./services/OrganizationDeletionService.js')).default;
    const deletionService = new OrganizationDeletionService();

    let exportedData = null;
    
    // Export data if requested or in archive mode
    if (exportData || mode === 'archive') {
      console.log(`[DELETE /organizations/${orgId}] Exporting organization data before deletion`);
      exportedData = await deletionService.exportOrganizationData(orgId);
    }

    // For archive mode, just export and soft delete
    const actualMode = mode === 'archive' ? 'soft' : mode;

    // Perform the deletion
    console.log(`[DELETE /organizations/${orgId}] Starting ${actualMode} deletion (force: ${force})`);
    const deletionResults = await deletionService.deleteOrganization(orgId, {
      mode: actualMode,
      force: force === 'true' || force === true,
      deletedBy
    });

    // Check if deletion was successful
    if (!deletionResults.success) {
      console.error(`[DELETE /organizations/${orgId}] Deletion failed:`, deletionResults.errors);
      
      // Provide specific error messages based on failure type
      if (deletionResults.errors.some(e => e.stage === 'main' && e.error.includes('Safety check failed'))) {
        return res.status(409).json({
          error: 'Cannot delete organization due to active resources',
          details: deletionResults.steps.safetyChecks?.details,
          hint: 'Use force=true to override safety checks (not recommended)'
        });
      }

      return res.status(500).json({
        error: 'Failed to delete organization',
        details: deletionResults.errors,
        partialResults: deletionResults.steps
      });
    }

    // Prepare response
    const response = {
      success: true,
      message: `Organization ${deletionResults.organizationName} (${orgId}) has been ${actualMode} deleted`,
      deletionMode: actualMode,
      timestamp: deletionResults.timestamp,
      results: {
        steps: deletionResults.steps
      }
    };

    // Include exported data if available
    if (exportedData) {
      response.exportedData = exportedData;
      response.message += ' and data has been exported';
    }

    // Add summary statistics for hard delete
    if (mode === 'hard' && deletionResults.steps.databaseCleanup?.deletedCounts) {
      response.results.deletedRecords = deletionResults.steps.databaseCleanup.deletedCounts;
    }

    res.status(200).json(response);

  } catch (error) {
    console.error(`[DELETE /organizations/${orgId}] Unhandled error:`, error);
    res.status(500).json({
      error: 'An unexpected error occurred while deleting the organization',
      details: error.message
    });
  }
});

// === Organization Membership Management Endpoints ===

/**
 * @route POST /api/v1/organizations/:orgId/members
 * @description Add a user to an organization.
 * @access Master Administrator
 */
router.post('/:orgId/members', requireApprovedOrganization, requireAnyPermission(['organizations:manage_members', 'organizations:manage_members_own']), async (req, res) => {
  const { orgId } = req.params;
  const { user_id, role } = req.body;

  // Validate orgId format (consistent with existing validation in the file)
  if (orgId && (!uuidValidate(orgId) && !/^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/.test(orgId))) {
    return res.status(400).json({ error: 'Invalid organization ID format.' });
  }
  // Validate user_id format and presence
  if (!user_id || (!uuidValidate(user_id) && !/^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/.test(user_id))) {
    return res.status(400).json({ error: 'User ID is required and must be a valid UUID.' });
  }
  if (!role || typeof role !== 'string' || role.trim() === '') {
    return res.status(400).json({ error: 'Role is required and must be a non-empty string.' });
  }
  // TODO: Consider adding validation for allowed role values (e.g., ['org_admin', 'org_agent', 'org_viewer'])

  try {
    // Check if organization exists
    const { data: organization, error: orgError } = await supabase
      .from('organizations')
      .select('id')
      .eq('id', orgId)
      .single();

    if (orgError || !organization) {
      if ((orgError && orgError.code === 'PGRST116') || !organization) {
        return res.status(404).json({ error: 'Organization not found.' });
      }
      console.error(`Error checking organization ${orgId}:`, orgError?.message);
      return res.status(500).json({ error: 'Error checking organization existence.', details: orgError?.message });
    }

    // Check if user exists using service role client to bypass RLS
    const serviceRoleSupabase = createClient(
        process.env.SUPABASE_URL,
        process.env.SUPABASE_SERVICE_ROLE_KEY,
        {
            auth: {
                autoRefreshToken: false,
                persistSession: false
            }
        }
    );
    const { data: user, error: userError } = await serviceRoleSupabase
      .from('users') // Assuming public.users is referenced as 'users'
      .select('id')
      .eq('id', user_id)
      .single();

    if (userError || !user) {
      if ((userError && userError.code === 'PGRST116') || !user) {
        return res.status(404).json({ error: 'User not found.' });
      }
      console.error(`Error checking user ${user_id}:`, userError?.message);
      return res.status(500).json({ error: 'Error checking user existence.', details: userError?.message });
    }

    // MIGRATION: Assign role using RoleService instead of direct INSERT to organization_memberships
    try {
      // First, get the role ID from the role slug
      const { data: roleData, error: roleError } = await supabase
        .from('roles')
        .select('id, name')
        .eq('organization_id', orgId)
        .eq('slug', role.trim())
        .eq('is_active', true)
        .single();

      if (roleError || !roleData) {
        return res.status(400).json({ error: `Role "${role}" not found in organization.`, details: roleError?.message });
      }

      const RoleService = (await import('../services/RoleService.js')).default;
      const roleService = new RoleService();
      
      // Call the correct method with correct parameters
      const roleAssignment = await roleService.assignUserToRole(
        user_id,
        roleData.id,
        orgId,
        req.user.id, // assignedBy
        null, // expiresAt
        null  // notes
      );
      
      if (!roleAssignment) {
        return res.status(409).json({ error: 'User already has a role in this organization or role assignment failed.' });
      }

      res.status(201).json(roleAssignment);
    } catch (roleError) {
      if (roleError.message.includes('already has a role')) {
        return res.status(409).json({ error: 'User already has a role in this organization.', details: roleError.message });
      }
      console.error('Error adding user to organization via RoleService:', roleError.message);
      return res.status(500).json({ error: 'Failed to add user to organization.', details: roleError.message });
    }
  } catch (error) {
    console.error(`Unhandled error in POST /api/v1/organizations/${orgId}/members:`, error.message);
    res.status(500).json({ error: 'An unexpected error occurred while adding membership.', details: error.message });
  }
});

/**
 * @route GET /api/v1/organizations/:orgId/members
 * @description List all members of a specific organization.
 * @access Master Administrator
 */
router.get('/:orgId/members', requireApprovedOrganization, requireAnyPermission(['organizations:read_members', 'organizations:read_members_own']), async (req, res) => {
  const { orgId } = req.params;

  if (orgId && (!uuidValidate(orgId) && !/^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/.test(orgId))) {
    return res.status(400).json({ error: 'Invalid organization ID format.' });
  }

  try {
    // Check if organization exists
    const { data: organization, error: orgError } = await supabase
      .from('organizations')
      .select('id')
      .eq('id', orgId)
      .single();

    if (orgError || !organization) {
      if ((orgError && orgError.code === 'PGRST116') || !organization) {
        return res.status(404).json({ error: 'Organization not found.' });
      }
      console.error(`Error checking organization ${orgId}:`, orgError?.message);
      return res.status(500).json({ error: 'Error checking organization existence.', details: orgError?.message });
    }

    // MIGRATION: Query user_roles table instead of organization_memberships
    const { data: members, error: fetchError } = await supabase
      .from('user_roles')
      .select(`
        id,
        organization_id,
        user_id,
        created_at,
        updated_at,
        roles!inner (
          slug,
          display_name
        ),
        users (
          id,
          full_name,
          email,
          system_role,
          status
        )
      `)
      .eq('organization_id', orgId);

    if (fetchError) {
      console.error(`Error fetching members for organization ${orgId}:`, fetchError.message);
      return res.status(500).json({ error: 'Failed to fetch organization members.', details: fetchError.message });
    }

    res.json(members || []);
  } catch (error) {
    console.error(`Unhandled error in GET /api/v1/organizations/${orgId}/members:`, error.message);
    res.status(500).json({ error: 'An unexpected error occurred while fetching members.', details: error.message });
  }
});

/**
 * @route PUT /api/v1/organizations/:orgId/members/:userId
 * @description Update a user's role within an organization.
 * @access Master Administrator
 */
router.put('/:orgId/members/:userId', requireApprovedOrganization, requireAnyPermission(['organizations:manage_members', 'organizations:manage_members_own']), async (req, res) => {
  const { orgId, userId } = req.params;
  const { role } = req.body;

  if (orgId && (!uuidValidate(orgId) && !/^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/.test(orgId))) {
    return res.status(400).json({ error: 'Invalid organization ID format.' });
  }
  if (userId && (!uuidValidate(userId) && !/^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/.test(userId))) {
    return res.status(400).json({ error: 'Invalid user ID format.' });
  }
  if (!role || typeof role !== 'string' || role.trim() === '') {
    return res.status(400).json({ error: 'Role is required and must be a non-empty string.' });
  }
  // TODO: Consider adding validation for allowed role values

  try {
    // MIGRATION: Update role using RoleService instead of direct UPDATE to organization_memberships
    try {
      const RoleService = (await import('../services/RoleService.js')).default;
      const roleService = new RoleService();
      
      // First remove existing role, then assign new role
      const existingRole = await roleService.getUserRolesInOrganization(userId, orgId);
      if (!existingRole || existingRole.length === 0) {
        // Check if org and user exist separately for better error messaging
        const { data: organization } = await supabase.from('organizations').select('id').eq('id', orgId).single();
        if (!organization) return res.status(404).json({ error: 'Organization not found.' });
        
        const { data: user } = await supabase.from('users').select('id').eq('id', userId).single();
        if (!user) return res.status(404).json({ error: 'User not found.' });

        return res.status(404).json({ error: 'User role not found for this user in this organization.' });
      }

      // Remove existing role and assign new one
      await roleService.removeUserFromOrganization(userId, orgId);
      const updatedRole = await roleService.assignRole(userId, orgId, role.trim());
      
      if (!updatedRole) {
        return res.status(500).json({ error: 'Failed to update user role.' });
      }

      res.json(updatedRole);
    } catch (roleError) {
      console.error(`Error updating role for user ${userId} in org ${orgId} via RoleService:`, roleError.message);
      return res.status(500).json({ error: 'Failed to update user role.', details: roleError.message });
    }
  } catch (error) {
    console.error(`Unhandled error in PUT /api/v1/organizations/${orgId}/members/${userId}:`, error.message);
    res.status(500).json({ error: 'An unexpected error occurred while updating membership role.', details: error.message });
  }
});

/**
 * @route DELETE /api/v1/organizations/:orgId/members/:userId
 * @description Remove a user from an organization.
 * @access Master Administrator
 */
router.delete('/:orgId/members/:userId', requireApprovedOrganization, requireAnyPermission(['organizations:manage_members', 'organizations:manage_members_own']), async (req, res) => {
  const { orgId, userId } = req.params;

  if (orgId && (!uuidValidate(orgId) && !/^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/.test(orgId))) {
    return res.status(400).json({ error: 'Invalid organization ID format.' });
  }
  if (userId && (!uuidValidate(userId) && !/^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/.test(userId))) {
    return res.status(400).json({ error: 'Invalid user ID format.' });
  }

  try {
    // MIGRATION: Remove user from organization using RoleService instead of direct DELETE from organization_memberships
    try {
      const RoleService = (await import('../services/RoleService.js')).default;
      const roleService = new RoleService();
      
      const removeResult = await roleService.removeUserFromOrganization(userId, orgId);
      
      if (!removeResult) {
        // To provide a more specific 404, check if org and user exist.
        const { data: organization } = await supabase.from('organizations').select('id').eq('id', orgId).single();
        if (!organization) return res.status(404).json({ error: 'Organization not found.' });
        
        const { data: user } = await supabase.from('users').select('id').eq('id', userId).single();
        if (!user) return res.status(404).json({ error: 'User not found.' });
        
        return res.status(404).json({ error: 'User role not found, or user does not have a role in this organization.' });
      }
    } catch (roleError) {
      console.error(`Error removing user ${userId} from org ${orgId} via RoleService:`, roleError.message);
      return res.status(500).json({ error: 'Failed to remove user from organization.', details: roleError.message });
    }

    res.status(204).send(); // 204 No Content for successful deletion
  } catch (error) {
    console.error(`Unhandled error in DELETE /api/v1/organizations/${orgId}/members/${userId}:`, error.message);
    res.status(500).json({ error: 'An unexpected error occurred while removing membership.', details: error.message });
  }
});


export default router;

// === Organization Features Endpoint ===

/**
 * @route GET /api/v1/organizations/:orgId/features
 * @description Get enabled features for a specific organization.
 * @access Master Administrator or Member of the organization
 */
router.get('/:orgId/features', requireApprovedOrganization, async (req, res) => {
  const { orgId } = req.params;

  if (!uuidValidate(orgId) && !/^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/.test(orgId)) {
    return res.status(400).json({ error: 'Invalid organization ID format.' });
  }

  try {
    // 1. Fetch the organization_type for the given orgId
    const { data: organization, error: orgError } = await supabase
      .from('organizations')
      .select('organization_type')
      .eq('id', orgId)
      .single();

    if (orgError) {
      if (orgError.code === 'PGRST116') {
        return res.status(404).json({ error: 'Organization not found.' });
      }
      console.error(`Error fetching organization type for org ${orgId}:`, orgError.message);
      return res.status(500).json({ error: 'Failed to fetch organization details.', details: orgError.message });
    }

    if (!organization || !organization.organization_type) {
      // This case should ideally be covered by the PGRST116 check or if organization_type is nullable and not set
      return res.status(404).json({ error: 'Organization found, but organization type is not set.' });
    }

    const organizationType = organization.organization_type;

    // 2. Query organization_type_features joining with features
    const { data: features, error: featuresError } = await supabase
      .from('organization_type_features')
      .select(`
        features (
          feature_key,
          feature_name
        )
      `)
      .eq('organization_type', organizationType)
      .eq('is_enabled', true);

    if (featuresError) {
      console.error(`Error fetching features for organization type ${organizationType} (org ${orgId}):`, featuresError.message);
      return res.status(500).json({ error: 'Failed to fetch features for the organization.', details: featuresError.message });
    }

    // 3. Check for organization-specific overrides
    const { data: overrides, error: overridesError } = await supabase
      .from('organization_feature_overrides')
      .select(`
        feature_key,
        enabled,
        features (
          feature_key,
          feature_name
        )
      `)
      .eq('organization_id', orgId)
      .or('expires_at.is.null,expires_at.gt.now()'); // Include non-expired overrides only

    if (overridesError && overridesError.code !== 'PGRST116') {
      console.error(`Error fetching feature overrides for org ${orgId}:`, overridesError.message);
      // Don't fail the request if overrides fail, just use base features
    }

    // 4. Build the final feature list with overrides applied
    const baseFeatures = features ? features.map(item => item.features).filter(f => f) : [];
    const featureMap = new Map();
    
    // Add base features from organization type
    baseFeatures.forEach(feature => {
      if (feature) {
        featureMap.set(feature.feature_key, feature);
      }
    });

    // Apply overrides (add or remove features)
    if (overrides && overrides.length > 0) {
      overrides.forEach(override => {
        if (override.enabled && override.features) {
          // Add/ensure feature is enabled
          featureMap.set(override.feature_key, override.features);
        } else if (!override.enabled) {
          // Remove/disable feature
          featureMap.delete(override.feature_key);
        }
      });
    }

    // Convert map back to array
    const enabledFeatures = Array.from(featureMap.values());

    res.json(enabledFeatures);

  } catch (error) {
    console.error(`Unhandled error in GET /api/v1/organizations/${orgId}/features:`, error.message);
    res.status(500).json({ error: 'An unexpected error occurred while fetching organization features.', details: error.message });
  }
});

/**
 * @route GET /api/v1/organizations/admin/all-with-roles
 * @description Get all organizations with their available roles (Master Admin only)
 * @access Master Administrator
 */
router.get('/admin/all-with-roles', isMasterAdmin, async (req, res) => {
  try {
    // Fetch all organizations
    const { data: organizations, error: orgsError } = await supabase
      .from('organizations')
      .select('id, name, status, organization_type, created_at')
      .order('name');

    if (orgsError) {
      console.error('Error fetching organizations:', orgsError);
      return res.status(500).json({ 
        error: 'Failed to fetch organizations',
        details: orgsError.message 
      });
    }

    // Fetch all roles for these organizations
    const orgIds = organizations.map(org => org.id);
    const { data: roles, error: rolesError } = await supabase
      .from('roles')
      .select('id, name, slug, description, organization_id')
      .in('organization_id', orgIds)
      .order('name');

    if (rolesError) {
      console.error('Error fetching roles:', rolesError);
      return res.status(500).json({ 
        error: 'Failed to fetch roles',
        details: rolesError.message 
      });
    }

    // Combine organizations with their roles
    const orgsWithRoles = organizations.map(org => ({
      ...org,
      roles: roles?.filter(role => role.organization_id === org.id) || []
    }));

    res.json({
      data: orgsWithRoles,
      total: orgsWithRoles.length
    });

  } catch (error) {
    console.error('Unexpected error fetching organizations with roles:', error);
    res.status(500).json({ 
      error: 'An unexpected error occurred',
      details: error.message 
    });
  }
});

/**
 * @route GET /api/v1/organizations/:id/deal-notification-settings
 * @description Get deal notification email settings for organization
 * @access Organization admins or master admin only
 */
router.get('/:id/deal-notification-settings', authenticateToken, requireApprovedOrganization, async (req, res) => {
  const orgId = req.params.id;
  const userOrgId = req.user?.organizationId;
  const systemRole = req.user?.systemRole;
  const userRole = req.user?.role;

  // Check if user is an admin (master_admin or organization_admin only)
  const isUserAdmin = systemRole === 'master_admin' || 
                      systemRole === 'organization_admin' || 
                      userRole === 'organization_admin';

  if (!isUserAdmin) {
    return res.status(403).json({ error: 'Access denied. Organization admin privileges required.' });
  }

  // Ensure user can only access their own org's settings (unless master admin)
  if (systemRole !== 'master_admin' && orgId !== userOrgId) {
    return res.status(403).json({ error: 'Access denied. Cannot access other organization settings.' });
  }

  try {
    const { data, error } = await supabase
      .from('organizations')
      .select('deal_notification_email')
      .eq('id', orgId)
      .single();

    if (error) {
      if (error.code === 'PGRST116') {
        return res.status(404).json({ error: 'Organization not found' });
      }
      console.error('Error fetching deal notification settings:', error);
      return res.status(500).json({ error: 'Failed to fetch settings', details: error.message });
    }

    if (!data) {
      return res.status(404).json({ error: 'Organization not found' });
    }

    res.json({
      deal_notification_email: data.deal_notification_email || null
    });

  } catch (error) {
    console.error('Unexpected error fetching deal notification settings:', error);
    res.status(500).json({ error: 'An unexpected error occurred', details: error.message });
  }
});

/**
 * @route PATCH /api/v1/organizations/:id/deal-notification-settings
 * @description Update deal notification email settings for organization
 * @access Organization admins or master admin only
 */
router.patch('/:id/deal-notification-settings', authenticateToken, requireApprovedOrganization, async (req, res) => {
  const orgId = req.params.id;
  const userOrgId = req.user?.organizationId;
  const systemRole = req.user?.systemRole;
  const userRole = req.user?.role;
  const { deal_notification_email } = req.body;

  // Check if user is an admin (master_admin or organization_admin only)
  const isUserAdmin = systemRole === 'master_admin' || 
                      systemRole === 'organization_admin' || 
                      userRole === 'organization_admin';

  if (!isUserAdmin) {
    return res.status(403).json({ error: 'Access denied. Admin privileges required.' });
  }

  // Ensure user can only update their own org's settings (unless master admin)
  if (systemRole !== 'master_admin' && orgId !== userOrgId) {
    return res.status(403).json({ error: 'Access denied. Cannot modify other organization settings.' });
  }

  // Validate email format if provided
  if (deal_notification_email !== null && deal_notification_email !== '' && deal_notification_email !== undefined) {
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(deal_notification_email)) {
      return res.status(400).json({ error: 'Invalid email format.' });
    }
  }

  try {
    // First check if org exists
    const { data: orgCheck, error: checkError } = await supabase
      .from('organizations')
      .select('id')
      .eq('id', orgId)
      .single();

    if (checkError || !orgCheck) {
      return res.status(404).json({ error: 'Organization not found' });
    }

    const { data, error } = await supabase
      .from('organizations')
      .update({ 
        deal_notification_email: deal_notification_email || null 
      })
      .eq('id', orgId)
      .select('deal_notification_email')
      .single();

    if (error) {
      console.error('Error updating deal notification settings:', error);
      return res.status(500).json({ error: 'Failed to update settings', details: error.message });
    }

    console.log(`[Organizations] Updated deal notification email for org ${orgId}:`, deal_notification_email || '(disabled)');

    res.json({
      success: true,
      deal_notification_email: data?.deal_notification_email || null
    });

  } catch (error) {
    console.error('Unexpected error updating deal notification settings:', error);
    res.status(500).json({ error: 'An unexpected error occurred', details: error.message });
  }
});

/**
 * @route POST /api/v1/organizations/:id/provision-twilio
 * @description Provision Twilio resources for an existing organization (idempotent)
 * @access Master Administrator only
 */
router.post('/:id/provision-twilio', authenticateToken, isMasterAdmin, async (req, res) => {
  const orgId = req.params.id;
  const { force = false } = req.body;

  try {
    console.log(`[POST /organizations/${orgId}/provision-twilio] Starting Twilio provisioning request`);

    const { data: org, error: orgError } = await supabase
      .from('organizations')
      .select('id, name, twilio_account_sid, twilio_auth_token, status')
      .eq('id', orgId)
      .single();

    if (orgError || !org) {
      return res.status(404).json({ error: 'Organization not found' });
    }

    if (org.twilio_account_sid && org.twilio_auth_token && !force) {
      console.log(`[POST /organizations/${orgId}/provision-twilio] Organization already has Twilio credentials`);
      return res.status(200).json({
        success: true,
        message: 'Organization already has Twilio credentials configured',
        already_provisioned: true
      });
    }

    if (!masterTwilioClient) {
      return res.status(500).json({
        error: 'Twilio master client not initialized',
        details: 'Check TWILIO_MASTER_ACCOUNT_SID and TWILIO_MASTER_AUTH_TOKEN environment variables'
      });
    }

    console.log(`[POST /organizations/${orgId}/provision-twilio] Provisioning Twilio for: ${org.name}`);

    let newSubaccountSid = null;

    try {
      console.log(`[POST /organizations/${orgId}/provision-twilio] Creating Twilio subaccount`);
      const subaccountData = await masterTwilioClient.api.v2010.accounts.create({
        friendlyName: org.name,
      });
      newSubaccountSid = subaccountData.sid;
      const subaccountAuthToken = subaccountData.authToken;
      console.log(`[POST /organizations/${orgId}/provision-twilio] Subaccount created: ${newSubaccountSid}`);

      const subaccountTwilioClient = twilio(newSubaccountSid, subaccountAuthToken);

      console.log(`[POST /organizations/${orgId}/provision-twilio] Creating API Key`);
      const apiKeyData = await subaccountTwilioClient.newKeys.create({
        friendlyName: `${org.name.substring(0, 50)} API Key`,
      });
      const apiKeySid = apiKeyData.sid;
      const apiKeySecret = apiKeyData.secret;
      console.log(`[POST /organizations/${orgId}/provision-twilio] API Key created: ${apiKeySid}`);

      const appBaseUrl = process.env.APP_BASE_URL || 'http://localhost:3000';
      const voiceUrl = `${appBaseUrl}/api/v1/voice`;

      console.log(`[POST /organizations/${orgId}/provision-twilio] Creating TwiML App`);
      const twimlAppData = await subaccountTwilioClient.applications.create({
        friendlyName: `${org.name.substring(0, 55)} TwiML App`,
        voiceUrl: voiceUrl,
        voiceMethod: 'POST',
      });
      const twimlAppSid = twimlAppData.sid;
      console.log(`[POST /organizations/${orgId}/provision-twilio] TwiML App created: ${twimlAppSid}`);

      const encryptedAuthToken = encrypt(subaccountAuthToken);
      const encryptedApiSecret = encrypt(apiKeySecret);

      if (!encryptedAuthToken || !encryptedApiSecret) {
        throw new Error('Failed to encrypt Twilio credentials');
      }

      const { error: updateError } = await supabase
        .from('organizations')
        .update({
          twilio_account_sid: newSubaccountSid,
          twilio_auth_token: encryptedAuthToken,
          twilio_api_key: apiKeySid,
          twilio_api_secret: encryptedApiSecret,
          twiml_app_sid: twimlAppSid,
          status: 'active'
        })
        .eq('id', orgId);

      if (updateError) {
        throw new Error(`Failed to update organization: ${updateError.message}`);
      }

      console.log(`[POST /organizations/${orgId}/provision-twilio] Successfully provisioned Twilio`);

      res.json({
        success: true,
        message: 'Twilio resources provisioned successfully',
        subaccount_sid: newSubaccountSid,
        twiml_app_sid: twimlAppSid
      });

    } catch (twilioError) {
      console.error(`[POST /organizations/${orgId}/provision-twilio] Error:`, twilioError);

      if (newSubaccountSid) {
        try {
          const account = await masterTwilioClient.api.v2010.accounts(newSubaccountSid).fetch();
          if (account.status !== 'closed' && account.status !== 'suspended') {
            await masterTwilioClient.api.v2010.accounts(newSubaccountSid).update({ status: 'closed' });
            console.log(`[POST /organizations/${orgId}/provision-twilio] Cleaned up subaccount ${newSubaccountSid}`);
          }
        } catch (cleanupError) {
          console.error(`[POST /organizations/${orgId}/provision-twilio] Cleanup failed:`, cleanupError.message);
        }
      }

      throw twilioError;
    }

  } catch (error) {
    console.error(`[POST /organizations/${orgId}/provision-twilio] Unhandled error:`, error);
    res.status(500).json({
      error: 'Failed to provision Twilio resources',
      details: error.message
    });
  }
});