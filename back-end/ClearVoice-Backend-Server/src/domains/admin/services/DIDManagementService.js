import { createClient } from '@supabase/supabase-js';
import twilio from 'twilio';
import { decrypt } from '../../../shared/encryption.js';

const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const TWILIO_MASTER_ACCOUNT_SID = process.env.TWILIO_MASTER_ACCOUNT_SID;
const TWILIO_MASTER_AUTH_TOKEN = process.env.TWILIO_MASTER_AUTH_TOKEN;
const TWILIO_MASTER_API_KEY = process.env.TWILIO_MASTER_API_KEY;
const TWILIO_MASTER_API_SECRET = process.env.TWILIO_MASTER_API_SECRET;

if (!SUPABASE_SERVICE_ROLE_KEY) {
  throw new Error('[DIDManagementService] FATAL: SUPABASE_SERVICE_ROLE_KEY is required');
}

const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false }
});

class DIDManagementService {
  constructor() {
    this.masterClient = null;
    this.initMasterClient();
  }

  initMasterClient() {
    if (TWILIO_MASTER_ACCOUNT_SID && TWILIO_MASTER_AUTH_TOKEN) {
      this.masterClient = twilio(TWILIO_MASTER_ACCOUNT_SID, TWILIO_MASTER_AUTH_TOKEN);
      console.log('[DIDManagement] Master Twilio client initialized');
    } else {
      console.warn('[DIDManagement] Master Twilio credentials not configured');
    }
  }

  async getTwilioClientForOrg(orgId) {
    const { data: org, error } = await supabase
      .from('organizations')
      .select('twilio_account_sid, twilio_auth_token, twilio_api_key, twilio_api_secret')
      .eq('id', orgId)
      .single();

    if (error || !org) {
      throw new Error(`Failed to fetch Twilio credentials for org ${orgId}`);
    }

    // Prefer API Key/Secret
    if (org.twilio_api_key && org.twilio_api_secret) {
      const decryptedSecret = decrypt(org.twilio_api_secret);
      return twilio(org.twilio_api_key, decryptedSecret, {
        accountSid: org.twilio_account_sid
      });
    }

    // Fallback to Auth Token
    if (org.twilio_auth_token) {
      const decryptedToken = decrypt(org.twilio_auth_token);
      return twilio(org.twilio_account_sid, decryptedToken);
    }

    throw new Error(`No valid Twilio credentials for org ${orgId}`);
  }

  /**
   * Get all DIDs from master account and all sub-accounts
   */
  async getAllDIDs({ search, organizationId, status, page = 1, limit = 100 }) {
    try {
      const allDIDs = [];

      // Optimization: If filtering by a specific organization, ONLY fetch from that org's Twilio
      if (organizationId) {
        console.log(`[DIDManagement] Fetching DIDs for specific organization: ${organizationId}`);
        
        const { data: org, error: orgError } = await supabase
          .from('organizations')
          .select('id, name, twilio_account_sid, twilio_auth_token, twilio_api_key, twilio_api_secret')
          .eq('id', organizationId)
          .single();

        if (orgError) {
          console.error(`[DIDManagement] Error fetching org ${organizationId}:`, orgError);
          throw orgError;
        }

        if (!org || !org.twilio_account_sid) {
          console.log(`[DIDManagement] Organization ${organizationId} has no Twilio credentials`);
          return { dids: [], total: 0, page, limit };
        }

        try {
          const client = await this.getTwilioClientForOrg(org.id);
          const numbers = await client.incomingPhoneNumbers.list({ limit: 1000 });
          
          numbers.forEach(number => {
            allDIDs.push({
              phoneNumber: number.phoneNumber,
              friendlyName: number.friendlyName,
              sid: number.sid,
              accountSid: org.twilio_account_sid,
              organizationId: org.id,
              organizationName: org.name,
              capabilities: number.capabilities,
              addressRequirements: number.addressRequirements,
              beta: number.beta,
              voiceUrl: number.voiceUrl,
              smsUrl: number.smsUrl,
              statusCallback: number.statusCallback,
              dateCreated: number.dateCreated,
              dateUpdated: number.dateUpdated
            });
          });
          console.log(`[DIDManagement] Fetched ${numbers.length} DIDs from ${org.name}`);
        } catch (error) {
          console.error(`[DIDManagement] Error fetching DIDs for ${org.name}:`, error.message);
        }
      } else {
        // Fetch from all accounts when no specific org filter
        console.log('[DIDManagement] Fetching all DIDs across all accounts');

        // Get all organizations with Twilio credentials
        const { data: orgs, error: orgError } = await supabase
          .from('organizations')
          .select('id, name, twilio_account_sid, twilio_auth_token, twilio_api_key, twilio_api_secret')
          .not('twilio_account_sid', 'is', null);

        if (orgError) throw orgError;

        // Fetch DIDs from master account
        if (this.masterClient) {
          try {
            const masterNumbers = await this.masterClient.incomingPhoneNumbers.list({ limit: 1000 });
            masterNumbers.forEach(number => {
              allDIDs.push({
                phoneNumber: number.phoneNumber,
                friendlyName: number.friendlyName,
                sid: number.sid,
                accountSid: TWILIO_MASTER_ACCOUNT_SID,
                organizationId: null,
                organizationName: 'Master Account',
                capabilities: number.capabilities,
                addressRequirements: number.addressRequirements,
                beta: number.beta,
                voiceUrl: number.voiceUrl,
                smsUrl: number.smsUrl,
                statusCallback: number.statusCallback,
                dateCreated: number.dateCreated,
                dateUpdated: number.dateUpdated
              });
            });
            console.log(`[DIDManagement] Fetched ${masterNumbers.length} DIDs from master account`);
          } catch (error) {
            console.error('[DIDManagement] Error fetching master account DIDs:', error.message);
          }
        }

        // Fetch DIDs from each sub-account
        for (const org of orgs) {
          try {
            const client = await this.getTwilioClientForOrg(org.id);
            const numbers = await client.incomingPhoneNumbers.list({ limit: 1000 });
            
            numbers.forEach(number => {
              allDIDs.push({
                phoneNumber: number.phoneNumber,
                friendlyName: number.friendlyName,
                sid: number.sid,
                accountSid: org.twilio_account_sid,
                organizationId: org.id,
                organizationName: org.name,
                capabilities: number.capabilities,
                addressRequirements: number.addressRequirements,
                beta: number.beta,
                voiceUrl: number.voiceUrl,
                smsUrl: number.smsUrl,
                statusCallback: number.statusCallback,
                dateCreated: number.dateCreated,
                dateUpdated: number.dateUpdated
              });
            });
            console.log(`[DIDManagement] Fetched ${numbers.length} DIDs from ${org.name}`);
          } catch (error) {
            console.error(`[DIDManagement] Error fetching DIDs for ${org.name}:`, error.message);
          }
        }
      }

      // Apply filters
      let filteredDIDs = allDIDs;

      if (search) {
        const searchLower = search.toLowerCase();
        filteredDIDs = filteredDIDs.filter(did =>
          did.phoneNumber.includes(search) ||
          (did.friendlyName && did.friendlyName.toLowerCase().includes(searchLower)) ||
          (did.organizationName && did.organizationName.toLowerCase().includes(searchLower))
        );
      }

      if (organizationId) {
        if (organizationId === 'master') {
          filteredDIDs = filteredDIDs.filter(did => did.organizationId === null);
        } else {
          filteredDIDs = filteredDIDs.filter(did => did.organizationId === organizationId);
        }
      }

      // Sort by organization name, then by phone number
      filteredDIDs.sort((a, b) => {
        if (a.organizationName !== b.organizationName) {
          return a.organizationName.localeCompare(b.organizationName);
        }
        return a.phoneNumber.localeCompare(b.phoneNumber);
      });

      // Pagination
      const total = filteredDIDs.length;
      const start = (page - 1) * limit;
      const end = start + limit;
      const paginatedDIDs = filteredDIDs.slice(start, end);

      console.log(`[DIDManagement] Returning ${paginatedDIDs.length} of ${total} DIDs (page ${page})`);

      return {
        dids: paginatedDIDs,
        pagination: {
          page,
          limit,
          total,
          totalPages: Math.ceil(total / limit)
        },
        summary: {
          totalDIDs: allDIDs.length,
          masterAccountDIDs: allDIDs.filter(d => d.organizationId === null).length,
          subAccountDIDs: allDIDs.filter(d => d.organizationId !== null).length,
          organizationCount: organizationId ? 1 : allDIDs.length
        }
      };
    } catch (error) {
      console.error('[DIDManagement] Error in getAllDIDs:', error);
      throw error;
    }
  }

  /**
   * Move a DID from one account to another
   * Security: Verifies ownership by fetching the DID first to ensure it belongs to the source account
   * Uses Twilio's atomic account transfer via parent account update (not release/repurchase)
   */
  async moveDID({ phoneNumberSid, fromOrgId, toOrgId }) {
    try {
      console.log(`[DIDManagement] Moving DID ${phoneNumberSid} from ${fromOrgId || 'master'} to ${toOrgId || 'master'}`);

      // Validate that source and destination are different
      if (fromOrgId === toOrgId) {
        throw new Error('Source and destination accounts must be different');
      }

      // Ensure master client is available (required for account transfers)
      if (!this.masterClient) {
        throw new Error('Master Twilio client not initialized. Cannot perform account transfers.');
      }

      // Get source client and verify ownership
      const sourceClient = fromOrgId 
        ? await this.getTwilioClientForOrg(fromOrgId)
        : this.masterClient;

      // Fetch the phone number to verify it exists and belongs to source account
      const phoneNumber = await sourceClient.incomingPhoneNumbers(phoneNumberSid).fetch();
      const number = phoneNumber.phoneNumber;
      const sourceAccountSid = phoneNumber.accountSid;
      console.log(`[DIDManagement] Verified ownership of ${number} (SID: ${phoneNumberSid}) in account ${sourceAccountSid}`);

      // Check if this DID has any active calls - prevent transfer during active conversation
      try {
        // Query for active calls using proper Twilio API (status must be individual values, not array)
        const inProgressCalls = await sourceClient.calls.list({ to: number, status: 'in-progress', limit: 1 });
        const ringingCalls = await sourceClient.calls.list({ to: number, status: 'ringing', limit: 1 });
        const queuedCalls = await sourceClient.calls.list({ to: number, status: 'queued', limit: 1 });
        
        const activeCallCount = inProgressCalls.length + ringingCalls.length + queuedCalls.length;
        
        if (activeCallCount > 0) {
          throw new Error(`Cannot transfer DID ${number} - it has ${activeCallCount} active call(s). Please wait for calls to complete.`);
        }
        console.log(`[DIDManagement] No active calls detected for ${number}`);
      } catch (callCheckError) {
        if (callCheckError.message.includes('Cannot transfer DID')) {
          throw callCheckError; // Re-throw our active call error
        }
        // CRITICAL: Fail closed - don't allow transfer if we can't verify no active calls
        console.error(`[DIDManagement] CRITICAL: Cannot verify active call status for ${number}:`, callCheckError.message);
        throw new Error(`Cannot transfer DID ${number} - unable to verify active call status. This is a safety measure to prevent disrupting active conversations.`);
      }

      // Get destination account SID and TwiML App SID
      let destAccountSid;
      let destTwimlAppSid = null;
      if (toOrgId) {
        const { data: destOrg, error } = await supabase
          .from('organizations')
          .select('twilio_account_sid, twiml_app_sid')
          .eq('id', toOrgId)
          .single();
        
        if (error || !destOrg) {
          throw new Error(`Destination organization not found: ${toOrgId}`);
        }
        destAccountSid = destOrg.twilio_account_sid;
        destTwimlAppSid = destOrg.twiml_app_sid;
        
        if (!destTwimlAppSid) {
          console.warn(`[DIDManagement] WARNING: Destination organization ${toOrgId} has no TwiML app configured. Incoming calls may not route correctly.`);
        }
      } else {
        destAccountSid = TWILIO_MASTER_ACCOUNT_SID;
        // Master account may not use TwiML app - this is expected
        console.log(`[DIDManagement] Transferring to master account - TwiML app will not be set`);
      }

      console.log(`[DIDManagement] Transferring ${number} from ${sourceAccountSid} to ${destAccountSid}`);
      if (destTwimlAppSid) {
        console.log(`[DIDManagement] Will configure TwiML app: ${destTwimlAppSid}`);
      } else {
        console.log(`[DIDManagement] Will clear TwiML app (destination has none configured)`);
      }

      // Store original configuration for potential rollback
      const originalConfig = {
        accountSid: sourceAccountSid,
        voiceApplicationSid: phoneNumber.voiceApplicationSid || '',
        smsApplicationSid: phoneNumber.smsApplicationSid || '',
        voiceUrl: phoneNumber.voiceUrl || '',
        smsUrl: phoneNumber.smsUrl || '',
        statusCallback: phoneNumber.statusCallback || ''
      };
      console.log(`[DIDManagement] Stored original config for rollback:`, originalConfig);

      // ATOMIC TRANSFER: Use master client to update the phone number's account SID and ALL webhook configurations
      // CRITICAL: Always update ALL application/webhook settings to prevent calls/SMS routing to wrong organization
      const updateParams = {
        accountSid: destAccountSid,
        voiceApplicationSid: destTwimlAppSid || '',  // Set to destination's TwiML app or clear it
        smsApplicationSid: '',  // Clear SMS application to prevent SMS routing issues
        voiceUrl: '',  // Clear voice webhook URL
        smsUrl: '',  // Clear SMS webhook URL
        statusCallback: ''  // Clear status callback URL
      };
      
      const updatedNumber = await this.masterClient
        .incomingPhoneNumbers(phoneNumberSid)
        .update(updateParams);

      console.log(`[DIDManagement] Successfully transferred ${number} to account ${destAccountSid}`);
      if (destTwimlAppSid) {
        console.log(`[DIDManagement] TwiML app configured: ${updatedNumber.voiceApplicationSid}`);
      } else {
        console.log(`[DIDManagement] TwiML app cleared (was: ${phoneNumber.voiceApplicationSid || 'none'})`);
      }
      console.log(`[DIDManagement] Phone number SID remains: ${updatedNumber.sid}`);

      // Update database to reflect new ownership
      // CRITICAL: If database update fails, attempt to rollback the Twilio transfer
      const { error: dbError } = await supabase
        .from('phone_numbers')
        .update({ 
          organization_id: toOrgId,
          updated_at: new Date().toISOString()
        })
        .eq('phone_number', number);

      if (dbError) {
        console.error(`[DIDManagement] CRITICAL: Database update failed for ${number}:`, dbError);
        console.error(`[DIDManagement] Attempting to rollback Twilio transfer to maintain data consistency...`);
        
        // Attempt rollback: transfer the number back to source account with ALL original settings
        try {
          await this.masterClient
            .incomingPhoneNumbers(phoneNumberSid)
            .update(originalConfig);
          console.log(`[DIDManagement] Successfully rolled back Twilio transfer for ${number} with full configuration`);
          throw new Error(`Database update failed and Twilio transfer was rolled back. Please try again or contact support.`);
        } catch (rollbackError) {
          console.error(`[DIDManagement] CRITICAL: Rollback failed for ${number}:`, rollbackError);
          console.error(`[DIDManagement] DATA INCONSISTENCY: ${number} is in account ${destAccountSid} in Twilio but database still shows ${fromOrgId || 'master'}. Manual intervention required.`);
          throw new Error(`Database update failed and rollback also failed. DID ${number} is now in an inconsistent state and requires manual intervention.`);
        }
      } else {
        console.log(`[DIDManagement] Database updated for ${number}`);
      }

      // Log audit trail for DID transfer
      try {
        await supabase
          .from('audit_logs')
          .insert({
            action: 'DID_TRANSFERRED',
            resource_type: 'phone_number',
            resource_id: phoneNumberSid,
            details: {
              phoneNumber: number,
              fromOrganization: fromOrgId || 'master',
              toOrganization: toOrgId || 'master',
              fromAccountSid: sourceAccountSid,
              toAccountSid: destAccountSid,
              twimlAppConfigured: !!destTwimlAppSid
            },
            created_at: new Date().toISOString()
          });
        console.log(`[DIDManagement] Audit log created for DID transfer: ${number}`);
      } catch (auditError) {
        // Don't fail the operation if audit logging fails
        console.error(`[DIDManagement] Failed to create audit log for ${number}:`, auditError);
      }

      return {
        success: true,
        phoneNumber: number,
        sid: phoneNumberSid,
        fromOrganization: fromOrgId,
        toOrganization: toOrgId,
        fromAccountSid: sourceAccountSid,
        toAccountSid: destAccountSid
      };
    } catch (error) {
      console.error('[DIDManagement] Error moving DID:', error);
      
      // Provide more specific error messages
      if (error.code === 20404) {
        throw new Error(`Phone number not found in source account. It may have already been moved.`);
      } else if (error.code === 20003) {
        throw new Error(`Authentication failed. Master account credentials may be invalid.`);
      } else if (error.code === 21608) {
        throw new Error(`Destination account cannot accept this phone number.`);
      }
      
      throw new Error(`Failed to move DID: ${error.message}`);
    }
  }

  /**
   * Release/deprovision a DID
   * Security: Verifies ownership by fetching the DID first to ensure it belongs to the specified account
   */
  async releaseDID({ phoneNumberSid, organizationId }) {
    try {
      console.log(`[DIDManagement] Releasing DID ${phoneNumberSid} from ${organizationId || 'master'}`);

      // First, verify ownership by fetching the number
      // This prevents releasing numbers from wrong accounts
      let verifiedClient;
      let verifiedNumber;
      let actualOrgId = null;

      // Try to find the number in the specified account
      if (organizationId) {
        try {
          const client = await this.getTwilioClientForOrg(organizationId);
          verifiedNumber = await client.incomingPhoneNumbers(phoneNumberSid).fetch();
          verifiedClient = client;
          actualOrgId = organizationId;
          console.log(`[DIDManagement] Verified ${verifiedNumber.phoneNumber} belongs to organization ${organizationId}`);
        } catch (error) {
          // If not found in specified org, check master account
          if (error.code === 20404) {
            console.log(`[DIDManagement] Number not found in org ${organizationId}, checking master account...`);
            try {
              verifiedNumber = await this.masterClient.incomingPhoneNumbers(phoneNumberSid).fetch();
              verifiedClient = this.masterClient;
              actualOrgId = null;
              console.log(`[DIDManagement] Found ${verifiedNumber.phoneNumber} in master account`);
            } catch (masterError) {
              throw new Error(`Phone number ${phoneNumberSid} not found in specified account or master account`);
            }
          } else {
            throw error;
          }
        }
      } else {
        // Check master account
        try {
          verifiedNumber = await this.masterClient.incomingPhoneNumbers(phoneNumberSid).fetch();
          verifiedClient = this.masterClient;
          actualOrgId = null;
          console.log(`[DIDManagement] Verified ${verifiedNumber.phoneNumber} in master account`);
        } catch (error) {
          throw new Error(`Phone number ${phoneNumberSid} not found in master account`);
        }
      }

      const number = verifiedNumber.phoneNumber;

      // Check if this DID has any active calls - prevent release during active conversation
      try {
        // Query for active calls using proper Twilio API (status must be individual values, not array)
        const inProgressCalls = await verifiedClient.calls.list({ to: number, status: 'in-progress', limit: 1 });
        const ringingCalls = await verifiedClient.calls.list({ to: number, status: 'ringing', limit: 1 });
        const queuedCalls = await verifiedClient.calls.list({ to: number, status: 'queued', limit: 1 });
        
        const activeCallCount = inProgressCalls.length + ringingCalls.length + queuedCalls.length;
        
        if (activeCallCount > 0) {
          throw new Error(`Cannot release DID ${number} - it has ${activeCallCount} active call(s). Please wait for calls to complete.`);
        }
        console.log(`[DIDManagement] No active calls detected for ${number}`);
      } catch (callCheckError) {
        if (callCheckError.message.includes('Cannot release DID')) {
          throw callCheckError; // Re-throw our active call error
        }
        // CRITICAL: Fail closed - don't allow release if we can't verify no active calls
        console.error(`[DIDManagement] CRITICAL: Cannot verify active call status for ${number}:`, callCheckError.message);
        throw new Error(`Cannot release DID ${number} - unable to verify active call status. This is a safety measure to prevent disrupting active conversations.`);
      }

      // Release the number from Twilio
      await verifiedClient.incomingPhoneNumbers(phoneNumberSid).remove();
      console.log(`[DIDManagement] Released ${number} from Twilio account`);

      // Remove from database
      const { error: dbError } = await supabase
        .from('phone_numbers')
        .delete()
        .eq('phone_number', number);

      if (dbError) {
        console.error(`[DIDManagement] Database deletion failed for ${number}:`, dbError);
        // Continue anyway - Twilio number is already released
      } else {
        console.log(`[DIDManagement] Removed ${number} from database`);
      }

      // Log audit trail for DID release
      try {
        await supabase
          .from('audit_logs')
          .insert({
            action: 'DID_RELEASED',
            resource_type: 'phone_number',
            resource_id: phoneNumberSid,
            details: {
              phoneNumber: number,
              organization: actualOrgId || 'master'
            },
            created_at: new Date().toISOString()
          });
        console.log(`[DIDManagement] Audit log created for DID release: ${number}`);
      } catch (auditError) {
        // Don't fail the operation if audit logging fails
        console.error(`[DIDManagement] Failed to create audit log for ${number}:`, auditError);
      }

      return {
        success: true,
        phoneNumber: number,
        organizationId: actualOrgId,
        sid: phoneNumberSid
      };
    } catch (error) {
      console.error('[DIDManagement] Error releasing DID:', error);
      
      // Provide specific error messages
      if (error.code === 20404) {
        throw new Error(`Phone number not found. It may have already been released.`);
      }
      
      throw new Error(`Failed to release DID: ${error.message}`);
    }
  }

  /**
   * Get statistics about DID distribution
   */
  async getDIDStatistics() {
    try {
      const result = await this.getAllDIDs({ limit: 10000 });
      
      const stats = {
        total: result.summary.totalDIDs,
        masterAccount: result.summary.masterAccountDIDs,
        subAccounts: result.summary.subAccountDIDs,
        organizations: result.summary.organizationCount,
        byOrganization: {}
      };

      // Count DIDs by organization
      result.dids.forEach(did => {
        const orgName = did.organizationName || 'Master Account';
        if (!stats.byOrganization[orgName]) {
          stats.byOrganization[orgName] = 0;
        }
        stats.byOrganization[orgName]++;
      });

      return stats;
    } catch (error) {
      console.error('[DIDManagement] Error getting statistics:', error);
      throw error;
    }
  }

  /**
   * Bulk move multiple DIDs to a new organization
   */
  async bulkMoveDIDs({ phoneNumberSids, toOrgId }) {
    console.log(`[DIDManagement] Bulk moving ${phoneNumberSids.length} DIDs to ${toOrgId || 'master'}`);
    
    const results = {
      successful: [],
      failed: []
    };

    for (const sid of phoneNumberSids) {
      try {
        // Get current owner by checking all accounts
        let fromOrgId = null;
        
        // Try master account first
        if (this.masterClient) {
          try {
            await this.masterClient.incomingPhoneNumbers(sid).fetch();
            fromOrgId = null; // It's in master
          } catch (error) {
            // Not in master, will search sub-accounts
          }
        }

        // If not in master, search sub-accounts
        if (fromOrgId === undefined) {
          const { data: orgs } = await supabase
            .from('organizations')
            .select('id, twilio_account_sid, twilio_auth_token, twilio_api_key, twilio_api_secret')
            .not('twilio_account_sid', 'is', null);

          for (const org of orgs) {
            try {
              const client = await this.getTwilioClientForOrg(org.id);
              await client.incomingPhoneNumbers(sid).fetch();
              fromOrgId = org.id;
              break;
            } catch (error) {
              // Not in this account, continue searching
            }
          }
        }

        if (fromOrgId === undefined) {
          throw new Error(`Could not find phone number ${sid} in any account`);
        }

        // Move the DID
        const result = await this.moveDID({
          phoneNumberSid: sid,
          fromOrgId,
          toOrgId
        });

        results.successful.push({
          sid,
          phoneNumber: result.phoneNumber,
          fromOrganization: fromOrgId,
          toOrganization: toOrgId
        });
      } catch (error) {
        console.error(`[DIDManagement] Failed to move ${sid}:`, error.message);
        results.failed.push({
          sid,
          error: error.message
        });
      }
    }

    console.log(`[DIDManagement] Bulk move complete: ${results.successful.length} successful, ${results.failed.length} failed`);

    return {
      totalRequested: phoneNumberSids.length,
      successful: results.successful.length,
      failed: results.failed.length,
      results
    };
  }

  /**
   * Bulk release multiple DIDs
   */
  async bulkReleaseDIDs({ phoneNumberSids }) {
    console.log(`[DIDManagement] Bulk releasing ${phoneNumberSids.length} DIDs`);
    
    const results = {
      successful: [],
      failed: []
    };

    for (const sid of phoneNumberSids) {
      try {
        // Find which account owns this DID
        // Use undefined to indicate "not found yet", null means "found in master"
        let organizationId = undefined;
        
        // Try master account first
        if (this.masterClient) {
          try {
            await this.masterClient.incomingPhoneNumbers(sid).fetch();
            organizationId = null; // It's in master
            console.log(`[DIDManagement] Found ${sid} in master account`);
          } catch (error) {
            // Not in master, will search sub-accounts
            console.log(`[DIDManagement] ${sid} not in master, searching sub-accounts...`);
          }
        }

        // If not in master, search sub-accounts
        if (organizationId === undefined) {
          const { data: orgs } = await supabase
            .from('organizations')
            .select('id, twilio_account_sid, twilio_auth_token, twilio_api_key, twilio_api_secret')
            .not('twilio_account_sid', 'is', null);

          for (const org of orgs) {
            try {
              const client = await this.getTwilioClientForOrg(org.id);
              await client.incomingPhoneNumbers(sid).fetch();
              organizationId = org.id;
              break;
            } catch (error) {
              // Not in this account, continue searching
            }
          }
        }

        if (organizationId === undefined) {
          throw new Error(`Could not find phone number ${sid} in any account`);
        }

        // Release the DID
        const result = await this.releaseDID({
          phoneNumberSid: sid,
          organizationId
        });

        results.successful.push({
          sid,
          phoneNumber: result.phoneNumber,
          organizationId: result.organizationId
        });
      } catch (error) {
        console.error(`[DIDManagement] Failed to release ${sid}:`, error.message);
        results.failed.push({
          sid,
          error: error.message
        });
      }
    }

    console.log(`[DIDManagement] Bulk release complete: ${results.successful.length} successful, ${results.failed.length} failed`);

    return {
      totalRequested: phoneNumberSids.length,
      successful: results.successful.length,
      failed: results.failed.length,
      results
    };
  }
}

export default new DIDManagementService();
