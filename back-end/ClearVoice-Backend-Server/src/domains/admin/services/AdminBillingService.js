import { createClient } from '@supabase/supabase-js';
import { BillingService } from '../../billing/services/BillingService.js';

const SUPABASE_URL = process.env.SUPABASE_URL || 'https://tlknuakuqrqktrjrfogv.supabase.co';
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const SUPABASE_ANON_KEY = process.env.SUPABASE_ANON_KEY || 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InRsa251YWt1cXJxa3RyanJmb2d2Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3MzQzMDkwODgsImV4cCI6MjA0OTg4NTA4OH0.ivLbkkOK2Ov_KBl0moW3QD7jLH0av9sLqE1KpMXGnik';

const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
const supabaseAdmin = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

class AdminBillingService {
  constructor() {
    // Using module-level supabase client
  }

  async getBillingOverview(dateRange) {
    try {
      // Mock billing overview for development
      return {
        totalRevenue: 124465,
        monthlyRecurringRevenue: 89456,
        averageRevenuePerUser: 678,
        churnRate: 2.3,
        growthRate: 15.7,
        lifetimeValue: 24567,
        paymentSuccessRate: 98.5,
        pendingInvoices: 12,
        overdueAmount: 4567,
        dateRange
      };
    } catch (error) {
      console.error('Error fetching billing overview:', error);
      throw error;
    }
  }

  async getSubscriptionPlans() {
    try {
      const { data, error } = await supabase
        .from('subscription_plans')
        .select('*')
        .order('price', { ascending: true });

      if (error) throw error;

      // Add mock subscriber counts for development
      const plansWithMetrics = (data || []).map(plan => ({
        ...plan,
        subscriberCount: Math.floor(Math.random() * 100) + 10,
        revenue: plan.price * (Math.floor(Math.random() * 100) + 10)
      }));

      return plansWithMetrics;
    } catch (error) {
      console.error('Error fetching subscription plans:', error);
      // Return mock data for development
      return [
        {
          id: '1',
          name: 'Starter',
          description: 'Perfect for small businesses',
          price: 299,
          billing_cycle: 'monthly',
          features: ['5 users', '1000 calls', '1 AI agent'],
          subscriberCount: 45,
          revenue: 13455
        },
        {
          id: '2',
          name: 'Professional',
          description: 'For growing companies',
          price: 799,
          billing_cycle: 'monthly',
          features: ['20 users', '10000 calls', '5 AI agents'],
          subscriberCount: 67,
          revenue: 53533
        },
        {
          id: '3',
          name: 'Enterprise',
          description: 'Complete solution',
          price: 2499,
          billing_cycle: 'monthly',
          features: ['Unlimited users', 'Unlimited calls', 'Unlimited AI agents'],
          subscriberCount: 23,
          revenue: 57477
        }
      ];
    }
  }

  async createSubscriptionPlan(planData, adminId) {
    try {
      const { data, error } = await supabase
        .from('subscription_plans')
        .insert({
          ...planData,
          created_by: adminId,
          created_at: new Date().toISOString()
        })
        .select()
        .single();

      if (error) throw error;

      // Log the action
      await this.logAdminAction(adminId, 'create_plan', 'subscription_plan', data.id, planData);

      return data;
    } catch (error) {
      console.error('Error creating subscription plan:', error);
      throw error;
    }
  }

  async updateSubscriptionPlan(id, updates, adminId) {
    try {
      const { data, error } = await supabase
        .from('subscription_plans')
        .update({
          ...updates,
          updated_at: new Date().toISOString()
        })
        .eq('id', id)
        .select()
        .single();

      if (error) throw error;

      // Log the action
      await this.logAdminAction(adminId, 'update_plan', 'subscription_plan', id, updates);

      return data;
    } catch (error) {
      console.error('Error updating subscription plan:', error);
      throw error;
    }
  }

  async deleteSubscriptionPlan(id, adminId) {
    try {
      const { error } = await supabase
        .from('subscription_plans')
        .delete()
        .eq('id', id);

      if (error) throw error;

      // Log the action
      await this.logAdminAction(adminId, 'delete_plan', 'subscription_plan', id, { deleted: true });

      return { success: true };
    } catch (error) {
      console.error('Error deleting subscription plan:', error);
      throw error;
    }
  }

  async getTransactions({ page = 1, limit = 50, status, type }) {
    try {
      // Mock transactions for development
      const mockTransactions = [
        {
          id: '1',
          organization_id: 'org-1',
          organization_name: 'Acme Healthcare',
          amount: 799,
          status: 'success',
          type: 'subscription',
          date: new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString(),
          description: 'Professional Plan - Monthly',
          payment_method: 'Visa ****4242'
        },
        {
          id: '2',
          organization_id: 'org-2',
          organization_name: 'Global Realty',
          amount: 2499,
          status: 'success',
          type: 'subscription',
          date: new Date(Date.now() - 48 * 60 * 60 * 1000).toISOString(),
          description: 'Enterprise Plan - Monthly',
          payment_method: 'Mastercard ****8888'
        },
        {
          id: '3',
          organization_id: 'org-3',
          organization_name: 'Premier Law',
          amount: 156,
          status: 'pending',
          type: 'usage',
          date: new Date(Date.now() - 72 * 60 * 60 * 1000).toISOString(),
          description: 'Additional calls overage',
          payment_method: 'Invoice'
        }
      ];

      const filtered = mockTransactions.filter(t => 
        (!status || t.status === status) &&
        (!type || t.type === type)
      );

      const start = (page - 1) * limit;
      const end = start + limit;

      return {
        transactions: filtered.slice(start, end),
        pagination: {
          page,
          limit,
          total: filtered.length,
          totalPages: Math.ceil(filtered.length / limit)
        }
      };
    } catch (error) {
      console.error('Error fetching transactions:', error);
      throw error;
    }
  }

  async getRevenueAnalytics({ startDate, endDate, groupBy }) {
    try {
      // Mock revenue analytics for development
      const mockData = [];
      const start = startDate ? new Date(startDate) : new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
      const end = endDate ? new Date(endDate) : new Date();
      
      const days = Math.floor((end - start) / (24 * 60 * 60 * 1000));
      
      for (let i = 0; i <= days; i++) {
        const date = new Date(start);
        date.setDate(date.getDate() + i);
        
        mockData.push({
          date: date.toISOString().split('T')[0],
          revenue: Math.floor(Math.random() * 5000) + 2000,
          transactions: Math.floor(Math.random() * 50) + 10
        });
      }

      return {
        data: mockData,
        summary: {
          totalRevenue: mockData.reduce((sum, d) => sum + d.revenue, 0),
          totalTransactions: mockData.reduce((sum, d) => sum + d.transactions, 0),
          averageDaily: Math.floor(mockData.reduce((sum, d) => sum + d.revenue, 0) / mockData.length)
        }
      };
    } catch (error) {
      console.error('Error fetching revenue analytics:', error);
      throw error;
    }
  }

  async issueRefund({ transactionId, amount, reason, adminId }) {
    try {
      // Mock refund for development
      const refund = {
        id: `refund-${Date.now()}`,
        transaction_id: transactionId,
        amount,
        reason,
        status: 'processed',
        processed_at: new Date().toISOString(),
        processed_by: adminId
      };

      // Log the action
      await this.logAdminAction(adminId, 'issue_refund', 'transaction', transactionId, { amount, reason });

      return refund;
    } catch (error) {
      console.error('Error issuing refund:', error);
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

  /**
   * Apply a credit to an organization's balance
   * @param {Object} params - Credit parameters
   * @param {string} params.organizationId - Target organization ID
   * @param {number} params.amount - Credit amount in dollars
   * @param {string} params.description - Description/reason for the credit
   * @param {string} params.adminId - Admin user ID applying the credit
   * @returns {Promise<Object>} Transaction result
   */
  async applyCredit({ organizationId, amount, description, adminId }) {
    try {
      if (!organizationId || !amount || amount <= 0) {
        throw new Error('Invalid organization ID or amount');
      }

      const billingService = new BillingService();
      
      const result = await billingService.addCredit(
        organizationId,
        amount,
        description || 'Admin credit adjustment',
        'admin_credit',
        null,
        adminId,
        {
          applied_by: adminId,
          action_type: 'admin_credit',
          applied_at: new Date().toISOString()
        }
      );

      await this.logAdminAction(adminId, 'apply_credit', 'organization', organizationId, {
        amount,
        description,
        transactionId: result.transactionId
      });

      console.log(`[AdminBilling] ✅ Applied $${amount} credit to org ${organizationId} by admin ${adminId}`);
      
      return {
        success: true,
        transactionId: result.transactionId,
        amount,
        organizationId,
        description,
        type: 'credit'
      };
    } catch (error) {
      console.error('[AdminBilling] Error applying credit:', error);
      throw error;
    }
  }

  /**
   * Apply a manual charge to an organization's balance
   * @param {Object} params - Charge parameters
   * @param {string} params.organizationId - Target organization ID
   * @param {number} params.amount - Charge amount in dollars
   * @param {string} params.description - Description/reason for the charge
   * @param {string} params.adminId - Admin user ID applying the charge
   * @returns {Promise<Object>} Transaction result
   */
  async applyManualCharge({ organizationId, amount, description, adminId }) {
    try {
      if (!organizationId || !amount || amount <= 0) {
        throw new Error('Invalid organization ID or amount');
      }

      const billingService = new BillingService();
      
      const result = await billingService.debitBalance(
        organizationId,
        amount,
        description || 'Manual charge by admin',
        'admin_charge',
        null,
        {
          applied_by: adminId,
          action_type: 'admin_manual_charge',
          applied_at: new Date().toISOString()
        },
        { allowNegativeBalance: true }
      );

      await this.logAdminAction(adminId, 'apply_manual_charge', 'organization', organizationId, {
        amount,
        description,
        transactionId: result.transactionId
      });

      console.log(`[AdminBilling] ✅ Applied $${amount} manual charge to org ${organizationId} by admin ${adminId}`);
      
      return {
        success: true,
        transactionId: result.transactionId,
        amount,
        organizationId,
        description,
        type: 'charge'
      };
    } catch (error) {
      console.error('[AdminBilling] Error applying manual charge:', error);
      throw error;
    }
  }

  /**
   * Apply a miscellaneous fee to an organization's balance
   * @param {Object} params - Fee parameters
   * @param {string} params.organizationId - Target organization ID
   * @param {number} params.amount - Fee amount in dollars
   * @param {string} params.description - Description/reason for the fee
   * @param {string} params.feeType - Type of fee (setup, service, penalty, other)
   * @param {string} params.adminId - Admin user ID applying the fee
   * @returns {Promise<Object>} Transaction result
   */
  async applyMiscFee({ organizationId, amount, description, feeType = 'other', adminId }) {
    try {
      if (!organizationId || !amount || amount <= 0) {
        throw new Error('Invalid organization ID or amount');
      }

      const billingService = new BillingService();
      
      const result = await billingService.debitBalance(
        organizationId,
        amount,
        description || `Miscellaneous fee: ${feeType}`,
        'fee',
        null,
        {
          applied_by: adminId,
          action_type: 'admin_misc_fee',
          fee_type: feeType,
          applied_at: new Date().toISOString()
        },
        { allowNegativeBalance: true }
      );

      await this.logAdminAction(adminId, 'apply_misc_fee', 'organization', organizationId, {
        amount,
        description,
        feeType,
        transactionId: result.transactionId
      });

      console.log(`[AdminBilling] ✅ Applied $${amount} misc fee (${feeType}) to org ${organizationId} by admin ${adminId}`);
      
      return {
        success: true,
        transactionId: result.transactionId,
        amount,
        organizationId,
        description,
        feeType,
        type: 'fee'
      };
    } catch (error) {
      console.error('[AdminBilling] Error applying misc fee:', error);
      throw error;
    }
  }

  /**
   * Get billing action history for an organization or all organizations
   * @param {Object} params - Query parameters
   * @param {string} [params.organizationId] - Optional filter by organization
   * @param {number} params.page - Page number
   * @param {number} params.limit - Items per page
   * @param {string} [params.actionType] - Filter by action type (credit, charge, fee)
   * @returns {Promise<Object>} Paginated billing action history
   */
  async getBillingActionHistory({ organizationId, page = 1, limit = 50, actionType }) {
    try {
      let query = supabaseAdmin
        .from('balance_transactions')
        .select(`
          id,
          organization_id,
          transaction_type,
          amount,
          currency,
          description,
          reference_type,
          processed_by,
          metadata,
          created_at,
          organizations!inner(name)
        `, { count: 'exact' })
        .in('reference_type', ['admin_credit', 'admin_charge', 'fee', 'manual_adjustment'])
        .order('created_at', { ascending: false });

      if (organizationId) {
        query = query.eq('organization_id', organizationId);
      }

      if (actionType) {
        if (actionType === 'credit') {
          query = query.eq('reference_type', 'admin_credit');
        } else if (actionType === 'charge') {
          query = query.eq('reference_type', 'admin_charge');
        } else if (actionType === 'fee') {
          query = query.eq('reference_type', 'fee');
        }
      }

      const offset = (page - 1) * limit;
      query = query.range(offset, offset + limit - 1);

      const { data, error, count } = await query;

      if (error) {
        console.error('[AdminBilling] Error fetching billing action history:', error);
        throw error;
      }

      const actions = (data || []).map(tx => ({
        id: tx.id,
        organizationId: tx.organization_id,
        organizationName: tx.organizations?.name || 'Unknown',
        type: tx.transaction_type,
        amount: Math.abs(tx.amount),
        description: tx.description,
        referenceType: tx.reference_type,
        processedBy: tx.processed_by,
        feeType: tx.metadata?.fee_type || null,
        actionType: tx.metadata?.action_type || tx.reference_type,
        appliedAt: tx.created_at,
        metadata: tx.metadata
      }));

      return {
        actions,
        pagination: {
          page,
          limit,
          total: count || 0,
          totalPages: Math.ceil((count || 0) / limit)
        }
      };
    } catch (error) {
      console.error('[AdminBilling] Error in getBillingActionHistory:', error);
      throw error;
    }
  }

  /**
   * Get organization balance for display in billing actions panel
   * @param {string} organizationId - Organization ID
   * @returns {Promise<Object>} Organization balance info
   */
  async getOrganizationBalance(organizationId) {
    try {
      const billingService = new BillingService();
      const balance = await billingService.getOrganizationBalance(organizationId);
      
      const { data: org } = await supabaseAdmin
        .from('organizations')
        .select('name')
        .eq('id', organizationId)
        .single();

      return {
        organizationId,
        organizationName: org?.name || 'Unknown',
        balance: balance.balance,
        currency: balance.currency || 'USD'
      };
    } catch (error) {
      console.error('[AdminBilling] Error fetching organization balance:', error);
      throw error;
    }
  }

  /**
   * Get list of organizations for billing action dropdown
   * @returns {Promise<Array>} List of organizations with balance info
   */
  async getOrganizationsForBilling() {
    try {
      const { data, error } = await supabaseAdmin
        .from('organizations')
        .select(`
          id,
          name,
          organization_balances(balance)
        `)
        .order('name', { ascending: true });

      if (error) throw error;

      return (data || []).map(org => ({
        id: org.id,
        name: org.name,
        balance: org.organization_balances?.[0]?.balance || 0
      }));
    } catch (error) {
      console.error('[AdminBilling] Error fetching organizations for billing:', error);
      throw error;
    }
  }
}

export default AdminBillingService;