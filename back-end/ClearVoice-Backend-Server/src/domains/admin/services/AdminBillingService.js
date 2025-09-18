import { createClient } from '@supabase/supabase-js';

const SUPABASE_URL = process.env.SUPABASE_URL || 'https://tlknuakuqrqktrjrfogv.supabase.co';
const SUPABASE_ANON_KEY = process.env.SUPABASE_ANON_KEY || 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InRsa251YWt1cXJxa3RyanJmb2d2Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3MzQzMDkwODgsImV4cCI6MjA0OTg4NTA4OH0.ivLbkkOK2Ov_KBl0moW3QD7jLH0av9sLqE1KpMXGnik';

const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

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
}

export default AdminBillingService;