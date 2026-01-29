import { createClient } from '@supabase/supabase-js';
import { encrypt, decrypt } from '../../../shared/encryption.js';

const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

// Security: Never use anon key for admin operations
if (!SUPABASE_SERVICE_ROLE_KEY) {
  throw new Error('[MasterOrganizationService] FATAL: SUPABASE_SERVICE_ROLE_KEY is required for admin operations. Never use anon key.');
}

if (!SUPABASE_URL) {
  throw new Error('[MasterOrganizationService] FATAL: SUPABASE_URL is required.');
}

const supabase = createClient(
  SUPABASE_URL, 
  SUPABASE_SERVICE_ROLE_KEY,
  {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  }
);

// Twilio Master Account Setup - lazy initialization to avoid runtime errors
const TWILIO_MASTER_ACCOUNT_SID = process.env.TWILIO_MASTER_ACCOUNT_SID;
const TWILIO_MASTER_AUTH_TOKEN = process.env.TWILIO_MASTER_AUTH_TOKEN;

let masterTwilioClient = null;

// Lazy initialization function for master Twilio client
async function getTwilioMasterClient() {
  if (!masterTwilioClient && TWILIO_MASTER_ACCOUNT_SID && TWILIO_MASTER_AUTH_TOKEN) {
    try {
      const twilio = (await import('twilio')).default;
      masterTwilioClient = twilio(TWILIO_MASTER_ACCOUNT_SID, TWILIO_MASTER_AUTH_TOKEN);
      console.log('[MasterOrganizationService] Twilio master client initialized');
    } catch (error) {
      console.error('[MasterOrganizationService] Failed to initialize Twilio client:', error.message);
      throw error;
    }
  }
  if (!masterTwilioClient) {
    throw new Error('Twilio master client not available - credentials not configured');
  }
  return masterTwilioClient;
}

class MasterOrganizationService {
  constructor() {
    // Using module-level supabase client
  }

  async getAllOrganizations({ page = 1, limit = 50, status, search }) {
    try {
      console.log('[MasterOrganizationService] Fetching organizations from Supabase');
      
      let query = supabase
        .from('organizations')
        .select(`
          *,
          users!owner_user_id(email, full_name)
        `, { count: 'exact' });

      if (status) {
        query = query.eq('status', status);
      }

      if (search) {
        query = query.or(`name.ilike.%${search}%,industry.ilike.%${search}%`);
      }

      const from = (page - 1) * limit;
      const to = from + limit - 1;
      
      const { data, error, count } = await query
        .range(from, to)
        .order('created_at', { ascending: false });

      if (error) {
        console.error('[MasterOrganizationService] Error fetching organizations:', error);
        throw error;
      }

      console.log(`[MasterOrganizationService] Successfully fetched ${data?.length || 0} organizations`);

      // Get additional metrics for each organization
      const orgsWithMetrics = await Promise.all((data || []).map(async (org) => {
        const metrics = await this.getOrganizationMetrics(org.id);
        // Extract owner email from the users object
        const owner_email = org.users ? org.users.email : 'No owner';
        const owner_name = org.users ? org.users.full_name : 'Unknown';
        const { users, ...orgData } = org;
        return { ...orgData, owner_email, owner_name, ...metrics };
      }));

      return {
        organizations: orgsWithMetrics,
        pagination: {
          page,
          limit,
          total: count || 0,
          totalPages: Math.ceil((count || 0) / limit)
        }
      };
    } catch (error) {
      console.error('Error fetching organizations:', error);
      throw error;
    }
  }

  async getOrganizationById(id) {
    try {
      const { data: org, error } = await supabase
        .from('organizations')
        .select(`
          *,
          users!owner_user_id(email, full_name)
        `)
        .eq('id', id)
        .single();

      if (error) throw error;

      // Get additional details
      const metrics = await this.getOrganizationMetrics(id);
      const orgUsers = await this.getOrganizationUsers(id);
      const billing = await this.getOrganizationBilling(id);

      // Extract owner email from the users object
      const owner_email = org.users ? org.users.email : 'No owner';
      const owner_name = org.users ? org.users.full_name : 'Unknown';
      const { users, ...orgData } = org;

      return {
        ...orgData,
        owner_email,
        owner_name,
        ...metrics,
        users: orgUsers,
        billing
      };
    } catch (error) {
      console.error('Error fetching organization:', error);
      throw error;
    }
  }

  async getOrganizationMetrics(organizationId) {
    // Mock metrics for development
    return {
      totalCalls: Math.floor(Math.random() * 10000),
      totalMinutes: Math.floor(Math.random() * 50000),
      activeUsers: Math.floor(Math.random() * 20),
      aiAgents: Math.floor(Math.random() * 5),
      monthlySpend: Math.floor(Math.random() * 2000) + 299
    };
  }

  async getOrganizationUsers(organizationId) {
    try {
      const { data, error } = await supabase
        .from('user_organization_roles')
        .select(`
          users(id, email, full_name, last_login),
          role,
          created_at
        `)
        .eq('organization_id', organizationId);

      if (error) throw error;
      return data || [];
    } catch (error) {
      console.error('Error fetching organization users:', error);
      return [];
    }
  }

  async getOrganizationBilling(organizationId) {
    // Mock billing data for development
    return {
      currentPlan: 'Professional',
      planPrice: 799,
      billingCycle: 'monthly',
      nextBillingDate: new Date(Date.now() + 15 * 24 * 60 * 60 * 1000).toISOString(),
      paymentMethod: 'Visa ****4242',
      balance: 0,
      usageCharges: 156
    };
  }

  async createOrganization(orgData, adminId) {
    const { 
      name,
      industry,
      description,
      organization_type,
      client_tier,
      ownerEmail,
      ownerName,
      phoneNumber,
      website,
      subscription,
      enterpriseConfig,
      customLimits
    } = orgData;

    console.log(`[MasterOrganizationService] Creating organization: ${name}, type: ${organization_type}`);
    
    if (!name) {
      throw new Error('Organization name is required.');
    }
    if (!organization_type) {
      throw new Error('Organization type is required.');
    }

    let newSubaccountSid = null;
    
    try {
      // 1. Database pre-check for existing organization
      const { data: existingOrg, error: checkError } = await supabase
        .from('organizations')
        .select('id')
        .eq('name', name)
        .maybeSingle();

      if (checkError && checkError.code !== 'PGRST116') {
        console.error('Error checking for existing organization:', checkError.message);
        throw new Error('Database error during pre-check.');
      }
      if (existingOrg) {
        throw new Error(`Organization with name "${name}" already exists.`);
      }

      // 2. Twilio Provisioning (if Twilio is configured)
      let twilioData = {};
      try {
        const masterTwilioClient = await getTwilioMasterClient();
        if (masterTwilioClient) {
          const twilio = (await import('twilio')).default;
        console.log(`[MasterOrganizationService] Creating Twilio subaccount for: ${name}`);
        
        // Create Twilio subaccount
        const subaccountData = await masterTwilioClient.api.v2010.accounts.create({
          friendlyName: name,
        });
        newSubaccountSid = subaccountData.sid;
        const subaccountAuthToken = subaccountData.authToken;
        
        // Create subaccount client
        const subaccountTwilioClient = twilio(newSubaccountSid, subaccountAuthToken);
        
        // Create API Key
        const apiKeyData = await subaccountTwilioClient.newKeys.create({
          friendlyName: `${name.substring(0, 50)} API Key`,
        });
        const apiKeySid = apiKeyData.sid;
        const apiKeySecret = apiKeyData.secret;
        
        // Create TwiML Application
        const appBaseUrl = process.env.APP_BASE_URL || 'http://localhost:6000';
        const voiceUrl = `${appBaseUrl}/api/v1/voice`;
        const twimlAppData = await subaccountTwilioClient.applications.create({
          friendlyName: `${name.substring(0, 55)} TwiML App`,
          voiceUrl: voiceUrl,
          voiceMethod: 'POST',
        });
        const twimlAppSid = twimlAppData.sid;
        
        // Encrypt credentials
        const encryptedAuthToken = encrypt(subaccountAuthToken);
        const encryptedApiSecret = encrypt(apiKeySecret);
        
        if (!encryptedAuthToken || !encryptedApiSecret) {
          // Cleanup on encryption failure
          if (newSubaccountSid) {
            try {
              await masterTwilioClient.api.v2010.accounts(newSubaccountSid).update({ status: 'closed' });
              console.log(`Cleaned up subaccount ${newSubaccountSid} due to encryption failure`);
            } catch (cleanupError) {
              console.error(`Error cleaning up subaccount:`, cleanupError);
            }
          }
          throw new Error('Failed to encrypt Twilio credentials.');
        }
        
        twilioData = {
          twilio_account_sid: newSubaccountSid,
          twilio_auth_token: encryptedAuthToken,
          twilio_api_key: apiKeySid,
          twilio_api_secret: encryptedApiSecret,
          twiml_app_sid: twimlAppSid
        };
        
        console.log(`[MasterOrganizationService] Twilio resources created for ${name}`);
        } else {
          console.warn('[MasterOrganizationService] Twilio not configured - skipping Twilio provisioning');
        }
      } catch (twilioError) {
        console.error('[MasterOrganizationService] Error during Twilio provisioning:', twilioError);
        console.warn('[MasterOrganizationService] Continuing organization creation without Twilio provisioning');
      }

      // 3. Determine billing configuration
      const isEnterprise = subscription?.serviceType === 'enterprise' || enterpriseConfig;
      const billingModel = isEnterprise ? 'enterprise' : 'subscription';
      
      console.log(`[MasterOrganizationService] Billing configuration: isEnterprise=${isEnterprise}, billingModel=${billingModel}`);
      
      // Validate enterprise configuration
      if (isEnterprise) {
        if (!subscription?.bypassPayment) {
          throw new Error('Enterprise accounts require payment bypass.');
        }
        if (subscription?.stripePriceId) {
          throw new Error('Enterprise accounts should not have Stripe Price IDs.');
        }
      } else {
        if (!subscription?.stripePriceId && !subscription?.bypassPayment) {
          throw new Error('Non-enterprise accounts require either Stripe Price ID or payment bypass.');
        }
      }

      // 4. Resolve actual owner user ID (look up or create owner by email)
      let actualOwnerId = adminId; // Fallback to admin
      
      if (ownerEmail) {
        console.log(`[MasterOrganizationService] Looking up owner by email: ${ownerEmail}`);
        try {
          // Look up existing user by email
          const { data: existingUser, error: userLookupError } = await supabase
            .from('users')
            .select('id')
            .eq('email', ownerEmail)
            .maybeSingle();

          if (userLookupError && userLookupError.code !== 'PGRST116') {
            console.error('Error looking up user by email:', userLookupError);
          } else if (existingUser) {
            actualOwnerId = existingUser.id;
            console.log(`[MasterOrganizationService] Found existing owner: ${actualOwnerId}`);
          } else {
            console.log(`[MasterOrganizationService] Owner email ${ownerEmail} not found in users table, using admin as owner`);
            // For now, continue using admin as owner if user doesn't exist
            // In production, you might want to create the user or handle this differently
          }
        } catch (ownerLookupError) {
          console.error('Error during owner lookup:', ownerLookupError);
          // Continue using admin as fallback
        }
      }
      
      console.log(`[MasterOrganizationService] Using owner_user_id: ${actualOwnerId}`);

      // 5. Insert organization record (only with fields that exist in schema)
      const organizationData = {
        name,
        industry,
        description,
        organization_type,
        owner_user_id: actualOwnerId,
        status: 'active',
        client_tier: client_tier || 'standard',
        // New billing model columns
        billing_model: isEnterprise ? 'enterprise' : 'subscription',
        // Enterprise info JSONB for additional configuration
        enterprise_info: isEnterprise ? {
          services_available: ['ai_receptionist', 'outbound_campaigns', 'custom_agents'],
          includes_all_services: true,
          no_call_limits: enterpriseConfig?.noLimits || true
        } : null,
        // Handle enterprise configuration using existing schema structure (backward compatibility)
        enterprise_billing_config: enterpriseConfig ? {
          no_limits: enterpriseConfig.noLimits || false,
          billing_model: 'itemized',
          services_included: enterpriseConfig.servicesIncluded || []
        } : {
          no_limits: false,
          billing_model: isEnterprise ? 'itemized' : 'subscription',
          services_included: []
        },
        custom_limits: customLimits ? {
          maxUsers: customLimits.maxUsers || 50,
          maxCalls: customLimits.maxCalls || 1000
        } : null,
        enterprise_config: enterpriseConfig || null,
        // Payment bypass for enterprise orgs
        bypass_payment: isEnterprise ? true : (subscription?.bypassPayment || false),
        // Stripe fields
        stripe_price_id: isEnterprise ? null : (subscription?.stripePriceId || null),
        service_type: isEnterprise ? null : (subscription?.serviceType || null),
        plan_tier: isEnterprise ? null : (subscription?.planTier || null),
        ...twilioData, // Add Twilio credentials if available
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString()
      };

      const { data: organizationRecord, error: dbError } = await supabase
        .from('organizations')
        .insert(organizationData)
        .select()
        .single();

      if (dbError) {
        console.error(`[MasterOrganizationService] Database insertion failed:`, dbError);
        throw new Error(`Database insertion failed: ${dbError.message}`);
      }

      // 5. Create organization balance record
      console.log(`[MasterOrganizationService] Creating balance record for organization ${organizationRecord.id}`);
      try {
        // Note: balance column uses DECIMAL(12,4) for USD dollars, not cents
        let initialBalance = 0.00; // Default $0.00
        let creditLimit = 0.00; // Default $0.00
        
        if (isEnterprise) {
          initialBalance = 100.00; // $100.00 for enterprise
          creditLimit = 500.00; // $500.00 credit limit
        } else if (subscription?.bypassPayment) {
          initialBalance = 100.00; // $100.00 for bypassed payment
          creditLimit = 250.00; // $250.00 credit limit
        }
        
        const { error: balanceError } = await supabase
          .from('organization_balances')
          .insert({
            organization_id: organizationRecord.id,
            balance: initialBalance, // Stored as dollars (DECIMAL)
            currency: 'USD',
            credit_limit: creditLimit, // Stored as dollars (DECIMAL)
            low_balance_threshold: 10.00, // $10.00 threshold
            auto_recharge_enabled: false,
            auto_recharge_threshold: 10.00, // $10.00 threshold
            auto_recharge_amount: 50.00, // $50.00 recharge amount
            stripe_customer_id: null,
            created_at: new Date().toISOString(),
            updated_at: new Date().toISOString()
          });

        if (balanceError) {
          console.error(`[MasterOrganizationService] ❌ FAILED to create balance record for organization ${organizationRecord.id}:`, balanceError);
          console.error(`[MasterOrganizationService] Balance error details:`, JSON.stringify(balanceError, null, 2));
        } else {
          console.log(`[MasterOrganizationService] ✅ Balance record created successfully with initial balance: $${initialBalance}`);
        }
      } catch (balanceError) {
        console.error(`[MasterOrganizationService] ❌ EXCEPTION creating balance record for organization ${organizationRecord.id}:`, balanceError);
        console.error(`[MasterOrganizationService] This means the organization will not be able to create campaigns or receptionists!`);
        // Continue - don't fail organization creation for balance issues, but log prominently
      }

      // 6. Load organization into autodialer (if available)
      try {
        const autodialer = (await import('../../campaigns/services/autodialer.js')).default;
        await autodialer.loadOrganizationConfig(organizationRecord.id);
        console.log(`[MasterOrganizationService] Organization loaded into autodialer`);
      } catch (autodialerError) {
        console.warn(`[MasterOrganizationService] Failed to load into autodialer:`, autodialerError.message);
      }

      // 7. Create default prompts based on organization type
      try {
        await this.createDefaultOrganizationPrompts(organizationRecord.id, organization_type, name);
        console.log(`[MasterOrganizationService] Default prompts created`);
      } catch (promptError) {
        console.warn(`[MasterOrganizationService] Failed to create default prompts:`, promptError.message);
      }

      // 8. Provision phone number for the organization
      console.log(`[MasterOrganizationService] Provisioning phone number for organization ${organizationRecord.id}`);
      try {
        const { purchaseNewDID } = await import('../../telephony/services/dids.js');
        // Try area codes in order of preference: 810, 586, 248, 313
        const preferredAreaCodes = ['810', '586', '248', '313'];
        let phoneNumber = null;
        
        for (const areaCode of preferredAreaCodes) {
          console.log(`[MasterOrganizationService] Attempting to provision phone number with area code ${areaCode}`);
          phoneNumber = await purchaseNewDID(areaCode, organizationRecord.id);
          if (phoneNumber) {
            console.log(`[MasterOrganizationService] Successfully provisioned phone number ${phoneNumber} with area code ${areaCode} for organization ${organizationRecord.id}`);
            break;
          }
        }
        
        if (!phoneNumber) {
          console.warn(`[MasterOrganizationService] Failed to provision phone number with any preferred area code for organization ${organizationRecord.id}`);
        }
      } catch (phoneError) {
        console.error(`[MasterOrganizationService] Error provisioning phone number for organization ${organizationRecord.id}:`, phoneError);
        // Continue with organization creation even if phone number provisioning fails
      }

      // 9. Create softphone extensions for the organization
      console.log(`[MasterOrganizationService] Creating softphone extensions for organization ${organizationRecord.id}`);
      try {
        // Create a default extension for the master admin
        const { error: extensionError } = await supabase
          .from('softphone_extensions')
          .insert({
            organization_id: organizationRecord.id,
            extension: '100', // Default extension for master admin
            user_email: ownerEmail || 'zoomvoice@clearvoice.ai', // Use owner email or admin fallback
            client_name: `${name} Admin`,
            status: 'offline',
            created_at: new Date().toISOString(),
            last_seen: new Date().toISOString()
          });

        if (extensionError) {
          console.warn(`[MasterOrganizationService] Failed to create softphone extension for master admin in organization ${organizationRecord.id}:`, extensionError);
        } else {
          console.log(`[MasterOrganizationService] Successfully created softphone extension for master admin in organization ${organizationRecord.id}`);
        }
      } catch (extensionError) {
        console.error(`[MasterOrganizationService] Error creating softphone extensions for organization ${organizationRecord.id}:`, extensionError);
        // Continue with organization creation even if extension creation fails
      }

      // 10. Create organization subscription for non-enterprise organizations
      // This is critical for billing/quota enforcement to work
      if (!isEnterprise && subscription) {
        console.log(`[MasterOrganizationService] Creating subscription record for organization ${organizationRecord.id}`);
        try {
          // Look up the plan based on service_type and plan_tier
          const { data: plan, error: planError } = await supabase
            .from('subscription_plans')
            .select('*')
            .eq('service_type', subscription.serviceType)
            .eq('plan_tier', subscription.planTier)
            .eq('is_active', true)
            .single();

          if (planError || !plan) {
            console.error(`[MasterOrganizationService] Failed to find plan for ${subscription.serviceType}/${subscription.planTier}:`, planError?.message);
          } else {
            // Calculate billing period dates
            const now = new Date();
            const periodStart = now.toISOString();
            const periodEnd = new Date(now.getFullYear(), now.getMonth() + 1, now.getDate()).toISOString();

            // Create subscription record directly in organization_subscriptions
            const subscriptionData = {
              organization_id: organizationRecord.id,
              subscription_plan_id: plan.id,
              status: subscription.bypassPayment ? 'active' : 'pending', // Active if bypass, pending if awaiting Stripe checkout
              stripe_subscription_id: null, // Will be set when Stripe subscription is created
              stripe_customer_id: null, // Will be set when Stripe customer is created
              current_period_start: periodStart,
              current_period_end: periodEnd,
              cancel_at_period_end: false,
              calls_used_this_period: 0,
              is_primary: true,
              metadata: {
                plan_name: plan.name,
                service_type: subscription.serviceType,
                plan_tier: subscription.planTier,
                billing_cycle: subscription.billingCycle || 'monthly',
                call_limits: plan.metadata?.call_limits || {},
                created_via: 'master_admin',
                bypass_payment: subscription.bypassPayment || false
              }
            };

            const { data: subscriptionRecord, error: subError } = await supabase
              .from('organization_subscriptions')
              .insert(subscriptionData)
              .select('*')
              .single();

            if (subError) {
              console.error(`[MasterOrganizationService] Failed to create subscription record:`, subError.message);
            } else {
              console.log(`[MasterOrganizationService] ✅ Subscription record created for organization ${organizationRecord.id}, plan: ${plan.name}, status: ${subscriptionData.status}`);
            }
          }
        } catch (subscriptionError) {
          console.error(`[MasterOrganizationService] Error creating subscription record:`, subscriptionError);
          // Continue - don't fail org creation for subscription issues
        }
      }

      // 11. Log the admin action
      await this.logAdminAction(adminId, 'create_organization', 'organization', organizationRecord.id, orgData);

      // 12. Return organization data (excluding sensitive credentials)
      const { twilio_auth_token, twilio_api_secret, ...responsePayload } = organizationRecord;
      console.log(`[MasterOrganizationService] Organization ${name} created successfully`);
      return responsePayload;
      
    } catch (error) {
      console.error('[MasterOrganizationService] Organization creation failed:', error);
      
      // Cleanup Twilio resources on failure
      if (newSubaccountSid && masterTwilioClient) {
        try {
          await masterTwilioClient.api.v2010.accounts(newSubaccountSid).update({ status: 'closed' });
          console.log(`Cleaned up Twilio subaccount ${newSubaccountSid}`);
        } catch (cleanupError) {
          console.error(`Failed to cleanup subaccount ${newSubaccountSid}:`, cleanupError);
        }
      }
      
      throw error;
    }
  }

  async updateOrganization(id, updates, adminId) {
    try {
      const { data, error } = await supabase
        .from('organizations')
        .update({
          ...updates,
          updated_at: new Date().toISOString()
        })
        .eq('id', id)
        .select()
        .single();

      if (error) throw error;

      // Log the action
      await this.logAdminAction(adminId, 'update_organization', 'organization', id, updates);

      return data;
    } catch (error) {
      console.error('Error updating organization:', error);
      throw error;
    }
  }

  async convertToEnterprise(id, adminId) {
    try {
      console.log(`[MasterOrganizationService] Converting organization ${id} to Enterprise billing`);

      // Fetch current organization to validate
      const { data: currentOrg, error: fetchError } = await supabase
        .from('organizations')
        .select('*')
        .eq('id', id)
        .single();

      if (fetchError || !currentOrg) {
        throw new Error(`Organization not found: ${id}`);
      }

      console.log(`[MasterOrganizationService] Current organization: ${currentOrg.name}`);

      // Enterprise configuration - itemized billing (Ultravox + Twilio + connection fee)
      const enterpriseUpdates = {
        billing_model: 'enterprise',
        enterprise_info: {
          services_available: ['ai_receptionist', 'outbound_campaigns', 'custom_agents'],
          includes_all_services: true,
          no_call_limits: true
        },
        // Clear subscription-related fields
        stripe_price_id: null,
        service_type: null,
        plan_tier: null,
        bypass_payment: true,
        updated_at: new Date().toISOString()
      };

      // Update organization
      const { data: updatedOrg, error: updateError } = await supabase
        .from('organizations')
        .update(enterpriseUpdates)
        .eq('id', id)
        .select()
        .single();

      if (updateError) {
        console.error('[MasterOrganizationService] Error updating organization:', updateError);
        throw new Error(`Failed to update organization: ${updateError.message}`);
      }

      // Update organization balance if it exists, or create one
      const { data: existingBalance } = await supabase
        .from('organization_balances')
        .select('*')
        .eq('organization_id', id)
        .maybeSingle();

      if (existingBalance) {
        // Update existing balance record
        const { error: balanceUpdateError } = await supabase
          .from('organization_balances')
          .update({
            credit_limit: 50000, // $500.00 credit limit for enterprise
            billing_model: 'enterprise',
            updated_at: new Date().toISOString()
          })
          .eq('organization_id', id);

        if (balanceUpdateError) {
          console.warn('[MasterOrganizationService] Failed to update balance record:', balanceUpdateError);
        } else {
          console.log('[MasterOrganizationService] Balance record updated with enterprise credit limit');
        }
      } else {
        // Create new balance record
        const { error: balanceCreateError } = await supabase
          .from('organization_balances')
          .insert({
            organization_id: id,
            balance: 10000, // $100.00 initial balance
            currency: 'USD',
            credit_limit: 50000, // $500.00 credit limit
            low_balance_threshold: 1000, // $10.00
            auto_recharge_enabled: false,
            auto_recharge_threshold: 1000,
            auto_recharge_amount: 5000,
            billing_model: 'enterprise',
            created_at: new Date().toISOString(),
            updated_at: new Date().toISOString()
          });

        if (balanceCreateError) {
          console.warn('[MasterOrganizationService] Failed to create balance record:', balanceCreateError);
        } else {
          console.log('[MasterOrganizationService] Balance record created with enterprise settings');
        }
      }

      // Log the admin action
      await this.logAdminAction(adminId, 'convert_to_enterprise', 'organization', id, {
        previous_billing_model: currentOrg.billing_model,
        new_billing_model: 'enterprise'
      });

      console.log(`[MasterOrganizationService] Successfully converted ${currentOrg.name} to Enterprise billing`);

      return {
        success: true,
        organization: updatedOrg,
        message: `Organization converted to Enterprise billing (itemized: Ultravox + Twilio + connection fee)`
      };
    } catch (error) {
      console.error('[MasterOrganizationService] Enterprise conversion failed:', error);
      throw error;
    }
  }

  async deleteOrganization(id, adminId) {
    try {
      console.log(`[MasterOrganizationService] Starting deletion of organization ${id} by admin ${adminId}`);
      
      // First, fetch organization details for cleanup
      const { data: organization, error: fetchError } = await supabase
        .from('organizations')
        .select('*')
        .eq('id', id)
        .single();

      if (fetchError || !organization) {
        throw new Error(`Organization not found: ${id}`);
      }
      
      console.log(`[MasterOrganizationService] Found organization: ${organization.name}`);
      
      // Step 1: Clean up Twilio resources if they exist
      if (organization.twilio_account_sid) {
        console.log(`[MasterOrganizationService] Cleaning up Twilio resources for ${organization.name}`);
        try {
          const twilio = (await import('twilio')).default;
          const masterClient = twilio(
            process.env.TWILIO_MASTER_ACCOUNT_SID,
            process.env.TWILIO_MASTER_AUTH_TOKEN
          );

          // Get organization's Twilio credentials
          const { decrypt } = await import('../../../shared/encryption.js');
          const authToken = decrypt(organization.twilio_auth_token);
          const orgClient = twilio(organization.twilio_account_sid, authToken);

          // Release phone numbers
          try {
            const phoneNumbers = await orgClient.incomingPhoneNumbers.list();
            for (const phoneNumber of phoneNumbers) {
              await phoneNumber.remove();
              console.log(`[MasterOrganizationService] Released phone number ${phoneNumber.phoneNumber}`);
            }
          } catch (error) {
            console.error(`[MasterOrganizationService] Error releasing phone numbers:`, error.message);
          }

          // Delete TwiML app
          if (organization.twiml_app_sid) {
            try {
              await orgClient.applications(organization.twiml_app_sid).remove();
              console.log(`[MasterOrganizationService] Deleted TwiML app`);
            } catch (error) {
              console.error(`[MasterOrganizationService] Error deleting TwiML app:`, error.message);
            }
          }

          // Delete API key
          if (organization.twilio_api_key) {
            try {
              await orgClient.keys(organization.twilio_api_key).remove();
              console.log(`[MasterOrganizationService] Deleted API key`);
            } catch (error) {
              console.error(`[MasterOrganizationService] Error deleting API key:`, error.message);
            }
          }

          // Close subaccount
          try {
            await masterClient.api.v2010.accounts(organization.twilio_account_sid).update({ status: 'closed' });
            console.log(`[MasterOrganizationService] Closed Twilio subaccount`);
          } catch (error) {
            console.error(`[MasterOrganizationService] Error closing subaccount:`, error.message);
          }

        } catch (error) {
          console.error(`[MasterOrganizationService] Error during Twilio cleanup:`, error.message);
        }
      }
      
      // Step 2: Delete related database records (hard delete)
      const tablesToClean = [
        'campaign_calls',
        'campaign_lead_assignments', 
        'campaigns',
        'softphone_extensions',
        'organization_prompts',
        'phone_numbers',
        'organization_balances',
        'user_roles',
        'roles',
        'ai_agents',
        'calls',
        'leads'
      ];

      console.log(`[MasterOrganizationService] Cleaning up database records`);
      for (const table of tablesToClean) {
        try {
          const { error } = await supabase
            .from(table)
            .delete()
            .eq('organization_id', id);
            
          if (error) {
            console.error(`[MasterOrganizationService] Error deleting from ${table}:`, error.message);
          } else {
            console.log(`[MasterOrganizationService] Cleaned up ${table}`);
          }
        } catch (error) {
          console.error(`[MasterOrganizationService] Error with table ${table}:`, error.message);
        }
      }

      // Step 3: Delete the organization record itself
      const { error: orgError } = await supabase
        .from('organizations')
        .delete()
        .eq('id', id);

      if (orgError) {
        throw new Error(`Failed to delete organization record: ${orgError.message}`);
      }

      // Step 4: Log the action
      await this.logAdminAction(adminId, 'delete_organization', 'organization', id, { 
        organizationName: organization.name,
        twilioCleanup: !!organization.twilio_account_sid
      });

      console.log(`[MasterOrganizationService] Successfully deleted organization ${organization.name}`);
      return { success: true };
      
    } catch (error) {
      console.error('Error deleting organization:', error);
      throw error;
    }
  }

  async approveOrganization(id, adminId) {
    try {
      const { data, error } = await supabase
        .from('organizations')
        .update({
          status: 'active',
          approved_at: new Date().toISOString(),
          approved_by: adminId
        })
        .eq('id', id)
        .eq('status', 'pending_approval')
        .select()
        .single();

      if (error) throw error;

      // Log the action
      await this.logAdminAction(adminId, 'approve_organization', 'organization', id, { status: 'active' });

      return data;
    } catch (error) {
      console.error('Error approving organization:', error);
      throw error;
    }
  }

  async rejectOrganization(id, reason, adminId) {
    try {
      const { data, error } = await supabase
        .from('organizations')
        .update({
          status: 'rejected',
          rejection_reason: reason,
          rejected_at: new Date().toISOString(),
          rejected_by: adminId
        })
        .eq('id', id)
        .eq('status', 'pending_approval')
        .select()
        .single();

      if (error) throw error;

      await this.logAdminAction(adminId, 'reject_organization', 'organization', id, { status: 'rejected', reason });

      return data;
    } catch (error) {
      console.error('Error rejecting organization:', error);
      throw error;
    }
  }

  async getPendingApprovals() {
    try {
      const { data, error } = await supabase
        .from('organizations')
        .select(`
          id,
          name,
          organization_type,
          industry,
          status,
          setup_completed,
          website_url,
          company_size,
          created_at,
          users!owner_user_id(email, full_name),
          organization_subscriptions(
            status,
            subscription_plans(name)
          )
        `)
        .eq('status', 'pending_approval')
        .order('created_at', { ascending: false });

      if (error) throw error;

      return (data || []).map(org => ({
        id: org.id,
        name: org.name,
        organization_type: org.organization_type,
        industry: org.industry,
        status: org.status,
        setup_completed: org.setup_completed,
        owner_email: org.users?.email,
        owner_name: org.users?.full_name,
        website_url: org.website_url,
        company_size: org.company_size,
        created_at: org.created_at,
        subscription_plan: org.organization_subscriptions?.[0]?.subscription_plans?.name,
        subscription_status: org.organization_subscriptions?.[0]?.status
      }));
    } catch (error) {
      console.error('Error fetching pending approvals:', error);
      throw error;
    }
  }

  async getEnterpriseInquiries() {
    try {
      const { data, error } = await supabase
        .from('enterprise_interest')
        .select('*')
        .order('created_at', { ascending: false });

      if (error) throw error;

      return data || [];
    } catch (error) {
      console.error('Error fetching enterprise inquiries:', error);
      throw error;
    }
  }

  async updateEnterpriseInquiryStatus(id, status, adminId) {
    try {
      const { data, error } = await supabase
        .from('enterprise_interest')
        .update({
          status,
          updated_at: new Date().toISOString(),
          updated_by: adminId
        })
        .eq('id', id)
        .select()
        .single();

      if (error) throw error;

      await this.logAdminAction(adminId, 'update_enterprise_inquiry', 'enterprise_interest', id, { status });

      return data;
    } catch (error) {
      console.error('Error updating enterprise inquiry:', error);
      throw error;
    }
  }

  async suspendOrganization(id, reason, adminId) {
    try {
      const { data, error } = await supabase
        .from('organizations')
        .update({
          status: 'suspended',
          suspension_reason: reason,
          suspended_at: new Date().toISOString(),
          suspended_by: adminId
        })
        .eq('id', id)
        .select()
        .single();

      if (error) throw error;

      // Log the action
      await this.logAdminAction(adminId, 'suspend_organization', 'organization', id, { status: 'suspended', reason });

      return data;
    } catch (error) {
      console.error('Error suspending organization:', error);
      throw error;
    }
  }

  async reactivateOrganization(id, adminId) {
    try {
      const { data, error } = await supabase
        .from('organizations')
        .update({
          status: 'active',
          suspension_reason: null,
          suspended_at: null,
          suspended_by: null,
          reactivated_at: new Date().toISOString(),
          reactivated_by: adminId
        })
        .eq('id', id)
        .eq('status', 'suspended')
        .select()
        .single();

      if (error) throw error;

      // Log the action
      await this.logAdminAction(adminId, 'reactivate_organization', 'organization', id, { status: 'active' });

      return data;
    } catch (error) {
      console.error('Error reactivating organization:', error);
      throw error;
    }
  }

  async updateOrganizationBilling(id, billingData, adminId) {
    try {
      // Mock billing update for development
      const result = {
        success: true,
        organizationId: id,
        billing: billingData,
        updatedAt: new Date().toISOString()
      };

      // Log the action
      await this.logAdminAction(adminId, 'update_billing', 'organization', id, billingData);

      return result;
    } catch (error) {
      console.error('Error updating organization billing:', error);
      throw error;
    }
  }

  async createDefaultOrganizationPrompts(organizationId, organizationType, organizationName) {
    console.log(`[MasterOrganizationService] Creating default prompts for org: ${organizationId}, type: ${organizationType}`);
    try {
      // Normalize organization type
      const normalizedOrganizationType = organizationType
        .split(' ')
        .map(word => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
        .join(' ');

      // Define required prompts
      const requiredPrompts = [
        { prompt_name: 'SCHEDULER_PROMPT', agent_type: 'SCHEDULER_AGENT' },
        { prompt_name: 'AUTODIALER_PROMPT', agent_type: 'AUTODIALER_AGENT' },
        { prompt_name: 'MANUAL_DIALER_PROMPT', agent_type: 'MANUAL_DIALER_AGENT' },
      ];

      // Add type-specific prompts
      switch (normalizedOrganizationType) {
        case 'Law':
        case 'Legal':
          requiredPrompts.push(
            { prompt_name: 'CUSTOMER_SERVICE_INBOUND_PROMPT', agent_type: 'LAW_CUSTOMER_SERVICE_AGENT' },
            { prompt_name: 'RECEPTIONIST_INBOUND_PROMPT', agent_type: 'LAW_RECEPTIONIST_AGENT' }
          );
          break;
        case 'Mortgage':
          requiredPrompts.push(
            { prompt_name: 'CUSTOMER_SERVICE_INBOUND_PROMPT', agent_type: 'MORTGAGE_CUSTOMER_SERVICE_AGENT' },
            { prompt_name: 'RECEPTIONIST_INBOUND_PROMPT', agent_type: 'MORTGAGE_RECEPTIONIST_AGENT' },
            { prompt_name: 'LOAN_SPECIALIST_INBOUND_PROMPT', agent_type: 'MORTGAGE_LOAN_SPECIALIST_AGENT' }
          );
          break;
        case 'Healthcare':
          requiredPrompts.push(
            { prompt_name: 'CUSTOMER_SERVICE_INBOUND_PROMPT', agent_type: 'HEALTHCARE_CUSTOMER_SERVICE_AGENT' },
            { prompt_name: 'RECEPTIONIST_INBOUND_PROMPT', agent_type: 'HEALTHCARE_RECEPTIONIST_AGENT' }
          );
          break;
        default:
          // Generic business prompts
          requiredPrompts.push(
            { prompt_name: 'CUSTOMER_SERVICE_INBOUND_PROMPT', agent_type: 'BUSINESS_CUSTOMER_SERVICE_AGENT' },
            { prompt_name: 'RECEPTIONIST_INBOUND_PROMPT', agent_type: 'BUSINESS_RECEPTIONIST_AGENT' }
          );
          break;
      }

      // Fetch system default prompts
      const promptNamesToFetch = [...new Set(requiredPrompts.map(p => p.prompt_name))];
      const { data: systemDefaultPrompts, error: fetchError } = await supabase
        .from('organization_prompts')
        .select('prompt_name, prompt_content, agent_type')
        .is('organization_id', null)
        .in('prompt_name', promptNamesToFetch);

      if (fetchError) {
        console.error('Error fetching system default prompts:', fetchError);
        return;
      }

      if (!systemDefaultPrompts || systemDefaultPrompts.length === 0) {
        console.warn('No system default prompts found');
        return;
      }

      // Insert organization-specific prompts
      const promptsToInsert = [];
      for (const required of requiredPrompts) {
        const foundPrompt = systemDefaultPrompts.find(
          p => p.prompt_name === required.prompt_name && p.agent_type === required.agent_type
        );
        
        if (foundPrompt) {
          promptsToInsert.push({
            organization_id: organizationId,
            prompt_name: foundPrompt.prompt_name,
            prompt_content: foundPrompt.prompt_content.replace(/\[ORGANIZATION_NAME\]/g, organizationName),
            agent_type: foundPrompt.agent_type
          });
        }
      }

      if (promptsToInsert.length > 0) {
        const { error: insertError } = await supabase
          .from('organization_prompts')
          .insert(promptsToInsert);

        if (insertError) {
          console.error('Error inserting default prompts:', insertError);
        } else {
          console.log(`Created ${promptsToInsert.length} default prompts for organization ${organizationId}`);
        }
      }
    } catch (error) {
      console.error('Error creating default organization prompts:', error);
    }
  }

  async logAdminAction(adminId, actionType, targetType, targetId, changes) {
    try {
      const { error } = await supabase
        .from('admin_audit_log')
        .insert({
          admin_user_id: adminId,
          action_type: actionType,
          target_type: targetType,
          target_id: targetId,
          changes: changes,
          timestamp: new Date().toISOString()
        });

      if (error) console.error('Failed to log admin action:', error);
    } catch (error) {
      console.error('Error logging admin action:', error);
    }
  }
}

export default MasterOrganizationService;