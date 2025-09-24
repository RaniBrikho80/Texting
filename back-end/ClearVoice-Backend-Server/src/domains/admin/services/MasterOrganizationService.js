import { createClient } from '@supabase/supabase-js';

const SUPABASE_URL = process.env.SUPABASE_URL || 'https://tlknuakuqrqktrjrfogv.supabase.co';
// Use service role key for full database access
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!SUPABASE_SERVICE_ROLE_KEY) {
  console.error('[MasterOrganizationService] WARNING: SUPABASE_SERVICE_ROLE_KEY is not set - using anon key as fallback');
}

const supabase = createClient(
  SUPABASE_URL, 
  SUPABASE_SERVICE_ROLE_KEY || 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InRsa251YWt1cXJxa3RyanJmb2d2Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3MzQzMDkwODgsImV4cCI6MjA0OTg4NTA4OH0.ivLbkkOK2Ov_KBl0moW3QD7jLH0av9sLqE1KpMXGnik',
  {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  }
);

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
    try {
      // Map frontend field names to database field names and filter out unsupported fields
      const { 
        customLimits, 
        enterpriseConfig, 
        subscription,
        ownerEmail,
        ownerName,
        phoneNumber,
        website,
        ...otherData 
      } = orgData;
      
      const dbData = {
        ...otherData,
        status: 'active',
        created_at: new Date().toISOString(),
        organization_type: otherData.serviceType || 'receptionist' // Map serviceType to organization_type
      };

      // Add custom_limits if customLimits is provided
      if (customLimits) {
        dbData.custom_limits = customLimits;
      }

      // Add enterprise_config if enterpriseConfig is provided
      if (enterpriseConfig) {
        dbData.enterprise_config = enterpriseConfig;
      }

      const { data, error } = await supabase
        .from('organizations')
        .insert(dbData)
        .select()
        .single();

      if (error) throw error;

      // Log the action
      await this.logAdminAction(adminId, 'create_organization', 'organization', data.id, orgData);

      return data;
    } catch (error) {
      console.error('Error creating organization:', error);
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