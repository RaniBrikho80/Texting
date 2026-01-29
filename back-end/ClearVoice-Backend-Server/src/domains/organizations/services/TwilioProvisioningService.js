import twilio from 'twilio';
import { encrypt } from '../../../shared/encryption.js';
import { createClient } from '@supabase/supabase-js';

const TWILIO_MASTER_ACCOUNT_SID = process.env.TWILIO_MASTER_ACCOUNT_SID;
const TWILIO_MASTER_AUTH_TOKEN = process.env.TWILIO_MASTER_AUTH_TOKEN;

let masterTwilioClient = null;

if (!TWILIO_MASTER_ACCOUNT_SID || !TWILIO_MASTER_AUTH_TOKEN) {
  console.warn("[TwilioProvisioningService] Twilio Master credentials not configured. Provisioning will be disabled.");
} else {
  try {
    masterTwilioClient = twilio(TWILIO_MASTER_ACCOUNT_SID, TWILIO_MASTER_AUTH_TOKEN);
    console.log('[TwilioProvisioningService] Master Twilio client initialized successfully');
  } catch (error) {
    console.warn('[TwilioProvisioningService] Failed to initialize Twilio client:', error.message);
  }
}

class TwilioProvisioningService {
  constructor() {
    const supabaseUrl = process.env.SUPABASE_URL;
    const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    
    if (!supabaseUrl || !serviceRoleKey) {
      throw new Error('SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set');
    }
    
    this.supabase = createClient(supabaseUrl, serviceRoleKey, {
      auth: {
        autoRefreshToken: false,
        persistSession: false
      }
    });
  }

  async provisionTwilioForOrganization(organizationId, organizationName) {
    if (!masterTwilioClient) {
      throw new Error('Twilio client not initialized. Cannot provision Twilio resources.');
    }

    let newSubaccountSid = null;

    try {
      console.log(`[TwilioProvisioningService] Starting Twilio provisioning for org ${organizationId}: ${organizationName}`);

      const subaccountData = await masterTwilioClient.api.v2010.accounts.create({
        friendlyName: organizationName,
      });
      newSubaccountSid = subaccountData.sid;
      const subaccountAuthToken = subaccountData.authToken;
      console.log(`[TwilioProvisioningService] Created subaccount: ${newSubaccountSid}`);

      const subaccountTwilioClient = twilio(newSubaccountSid, subaccountAuthToken);

      const apiKeyData = await subaccountTwilioClient.newKeys.create({
        friendlyName: `${organizationName.substring(0, 50)} API Key`,
      });
      const apiKeySid = apiKeyData.sid;
      const apiKeySecret = apiKeyData.secret;
      console.log(`[TwilioProvisioningService] Created API Key: ${apiKeySid}`);

      const appBaseUrl = process.env.APP_BASE_URL || 'http://localhost:3000';
      const voiceUrl = `${appBaseUrl}/api/v1/voice`;
      
      const twimlAppData = await subaccountTwilioClient.applications.create({
        friendlyName: `${organizationName.substring(0, 55)} TwiML App`,
        voiceUrl: voiceUrl,
        voiceMethod: 'POST',
      });
      const twimlAppSid = twimlAppData.sid;
      console.log(`[TwilioProvisioningService] Created TwiML App: ${twimlAppSid}`);

      const encryptedAuthToken = encrypt(subaccountAuthToken);
      const encryptedApiSecret = encrypt(apiKeySecret);

      if (!encryptedAuthToken || !encryptedApiSecret) {
        throw new Error('Failed to encrypt Twilio credentials');
      }

      const { error: updateError } = await this.supabase
        .from('organizations')
        .update({
          twilio_account_sid: newSubaccountSid,
          twilio_auth_token: encryptedAuthToken,
          twilio_api_key: apiKeySid,
          twilio_api_secret: encryptedApiSecret,
          twiml_app_sid: twimlAppSid,
          status: 'active'
        })
        .eq('id', organizationId);

      if (updateError) {
        throw new Error(`Failed to update organization with Twilio credentials: ${updateError.message}`);
      }

      console.log(`[TwilioProvisioningService] Successfully provisioned Twilio for org ${organizationId}`);

      return {
        success: true,
        subaccountSid: newSubaccountSid,
        apiKeySid: apiKeySid,
        twimlAppSid: twimlAppSid
      };

    } catch (error) {
      console.error(`[TwilioProvisioningService] Error provisioning Twilio for org ${organizationId}:`, error);

      if (newSubaccountSid) {
        try {
          console.log(`[TwilioProvisioningService] Cleaning up subaccount ${newSubaccountSid}`);
          const account = await masterTwilioClient.api.v2010.accounts(newSubaccountSid).fetch();
          if (account.status !== 'closed' && account.status !== 'suspended') {
            await masterTwilioClient.api.v2010.accounts(newSubaccountSid).update({ status: 'closed' });
            console.log(`[TwilioProvisioningService] Cleaned up subaccount ${newSubaccountSid}`);
          }
        } catch (cleanupError) {
          console.error(`[TwilioProvisioningService] Failed to cleanup subaccount:`, cleanupError.message);
        }
      }

      throw error;
    }
  }

  async provisionPhoneNumber(organizationId, preferredAreaCodes = ['810', '586', '248', '313']) {
    try {
      console.log(`[TwilioProvisioningService] Provisioning phone number for org ${organizationId}`);
      
      const { purchaseNewDID } = await import('../../telephony/services/dids.js');
      
      for (const areaCode of preferredAreaCodes) {
        console.log(`[TwilioProvisioningService] Trying area code ${areaCode}`);
        const phoneNumber = await purchaseNewDID(areaCode, organizationId);
        if (phoneNumber) {
          console.log(`[TwilioProvisioningService] Provisioned phone number ${phoneNumber} for org ${organizationId}`);
          return phoneNumber;
        }
      }
      
      console.warn(`[TwilioProvisioningService] Failed to provision phone number for org ${organizationId}`);
      return null;
    } catch (error) {
      console.error(`[TwilioProvisioningService] Error provisioning phone number:`, error);
      return null;
    }
  }

  async createBalanceRecord(organizationId, options = {}) {
    const {
      initialBalance = 0,
      creditLimit = 0,
      billingModel = 'subscription',
      stripeCustomerId = null
    } = options;

    try {
      console.log(`[TwilioProvisioningService] Creating balance record for org ${organizationId}`);
      
      const { error: balanceError } = await this.supabase
        .from('organization_balances')
        .insert({
          organization_id: organizationId,
          balance: initialBalance,
          currency: 'USD',
          credit_limit: creditLimit,
          low_balance_threshold: 10,
          auto_recharge_enabled: true,
          auto_recharge_threshold: 10,
          auto_recharge_amount: 50,
          stripe_customer_id: stripeCustomerId, // Use passed stripe customer ID
          billing_model: billingModel,
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString()
        });

      if (balanceError) {
        console.warn(`[TwilioProvisioningService] Failed to create balance record:`, balanceError);
        return false;
      }

      console.log(`[TwilioProvisioningService] Created balance record for org ${organizationId}`);
      return true;
    } catch (error) {
      console.error(`[TwilioProvisioningService] Error creating balance record:`, error);
      return false;
    }
  }

  async fullProvisionOrganization(organizationId, organizationName, options = {}) {
    const {
      provisionPhoneNumber = true,
      createBalance = true,
      billingModel = 'subscription',
      stripeCustomerId = null,
      preferredAreaCodes = ['810', '586', '248', '313']
    } = options;

    const results = {
      twilio: null,
      phoneNumber: null,
      balance: false
    };

    try {
      results.twilio = await this.provisionTwilioForOrganization(organizationId, organizationName);

      if (provisionPhoneNumber) {
        results.phoneNumber = await this.provisionPhoneNumber(organizationId, preferredAreaCodes);
      }

      if (createBalance) {
        results.balance = await this.createBalanceRecord(organizationId, { billingModel, stripeCustomerId });
      }

      console.log(`[TwilioProvisioningService] Full provisioning complete for org ${organizationId}:`, {
        twilioSuccess: !!results.twilio?.success,
        phoneNumber: results.phoneNumber || 'none',
        balanceCreated: results.balance
      });

      return results;
    } catch (error) {
      console.error(`[TwilioProvisioningService] Full provisioning failed for org ${organizationId}:`, error);
      throw error;
    }
  }

  isAvailable() {
    return !!masterTwilioClient;
  }
}

export default new TwilioProvisioningService();
