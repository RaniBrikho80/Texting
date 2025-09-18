import { createClient } from '@supabase/supabase-js';

const SUPABASE_URL = process.env.SUPABASE_URL || 'https://tlknuakuqrqktrjrfogv.supabase.co';
const SUPABASE_ANON_KEY = process.env.SUPABASE_ANON_KEY || 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InRsa251YWt1cXJxa3RyanJmb2d2Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3MzQzMDkwODgsImV4cCI6MjA0OTg4NTA4OH0.ivLbkkOK2Ov_KBl0moW3QD7jLH0av9sLqE1KpMXGnik';

const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

class MasterOrganizationService {
  constructor() {
    // Using module-level supabase client
  }

  async getAllOrganizations({ page = 1, limit = 50, status, search }) {
    try {
      // For development, return mock data since local DB doesn't have organizations
      console.log('[MasterOrganizationService] Fetching organizations - using mock data for development');
      
      // Mock organizations data for testing
      const mockOrganizations = [
        {
          id: '72e3f313-208d-4f0b-835d-3378bd186243',
          name: 'Lithia Motors',
          industry: 'Automotive',
          status: 'active',
          plan: 'enterprise',
          users: 150,
          calls: 12500,
          revenue: 45000,
          created_at: '2025-08-11T11:36:00.037Z',
          owner_email: 'admin@lithiamotors.com',
          bypass_payment: false,
          owner_user_id: '23a6b0d1-3b5d-46b3-8d3f-85039e44fe4a',
        },
        {
          id: '557ae7df-4d6a-44c8-b69b-abcff23a2a88',
          name: 'Zoom Mortgage',
          industry: 'Financial Services',
          status: 'active',
          plan: 'professional',
          users: 85,
          calls: 8200,
          revenue: 28000,
          created_at: '2025-05-27T17:28:43.246Z',
          owner_email: 'contact@zoommortgage.com',
          bypass_payment: false,
          owner_user_id: '23a6b0d1-3b5d-46b3-8d3f-85039e44fe4b',
        },
        {
          id: '256fca45-7655-4a7c-8ea8-1516aa6dea19',
          name: 'TechCo Solutions',
          industry: 'Technology',
          status: 'active',
          plan: 'starter',
          users: 25,
          calls: 3500,
          revenue: 12000,
          created_at: '2025-09-01T09:15:00.000Z',
          owner_email: 'info@techco.com',
          bypass_payment: false,
          owner_user_id: '23a6b0d1-3b5d-46b3-8d3f-85039e44fe4c',
        },
        {
          id: 'cc3dae0b-b21c-4677-ae93-9d7201cde521',
          name: 'Healthcare Plus',
          industry: 'Healthcare',
          status: 'trial',
          plan: 'professional',
          users: 45,
          calls: 5600,
          revenue: 0,
          created_at: '2025-09-10T14:22:00.000Z',
          owner_email: 'admin@healthcareplus.org',
          bypass_payment: true,
          owner_user_id: '23a6b0d1-3b5d-46b3-8d3f-85039e44fe4d',
        },
        {
          id: 'cfd4c137-08f8-49ad-9e97-9997bbef7c3f',
          name: 'Law Partners LLC',
          industry: 'Legal',
          status: 'active',
          plan: 'custom',
          users: 120,
          calls: 15000,
          revenue: 52000,
          created_at: '2025-07-15T11:00:00.000Z',
          owner_email: 'partners@lawpartners.com',
          bypass_payment: false,
          owner_user_id: '23a6b0d1-3b5d-46b3-8d3f-85039e44fe4e',
        },
      ];

      // Apply filters if provided
      let filteredOrgs = [...mockOrganizations];
      
      if (status && status !== 'all') {
        filteredOrgs = filteredOrgs.filter(org => org.status === status);
      }
      
      if (search) {
        const searchLower = search.toLowerCase();
        filteredOrgs = filteredOrgs.filter(org => 
          org.name.toLowerCase().includes(searchLower) ||
          org.industry.toLowerCase().includes(searchLower) ||
          org.owner_email.toLowerCase().includes(searchLower)
        );
      }

      // Apply pagination
      const from = (page - 1) * limit;
      const to = from + limit;
      const paginatedOrgs = filteredOrgs.slice(from, to);

      // Get additional metrics for each organization
      const orgsWithMetrics = await Promise.all(paginatedOrgs.map(async (org) => {
        const metrics = await this.getOrganizationMetrics(org.id);
        return { ...org, ...metrics };
      }));

      return {
        organizations: orgsWithMetrics,
        pagination: {
          page,
          limit,
          total: count,
          totalPages: Math.ceil(count / limit)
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
      const users = await this.getOrganizationUsers(id);
      const billing = await this.getOrganizationBilling(id);

      return {
        ...org,
        ...metrics,
        users,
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
      const { data, error } = await supabase
        .from('organizations')
        .insert({
          ...orgData,
          status: 'active',
          created_by: adminId,
          created_at: new Date().toISOString()
        })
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
      // Soft delete by setting status
      const { error } = await supabase
        .from('organizations')
        .update({
          status: 'deleted',
          deleted_at: new Date().toISOString(),
          deleted_by: adminId
        })
        .eq('id', id);

      if (error) throw error;

      // Log the action
      await this.logAdminAction(adminId, 'delete_organization', 'organization', id, { status: 'deleted' });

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