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
      const now = new Date();
      
      // Calculate date ranges
      const startOfWeek = new Date(now);
      startOfWeek.setDate(now.getDate() - now.getDay()); // Start of current week (Sunday)
      startOfWeek.setHours(0, 0, 0, 0);
      
      const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
      const startOfLastMonth = new Date(now.getFullYear(), now.getMonth() - 1, 1);
      const endOfLastMonth = new Date(now.getFullYear(), now.getMonth(), 0);
      
      const startOfLastWeek = new Date(startOfWeek);
      startOfLastWeek.setDate(startOfLastWeek.getDate() - 7);
      const endOfLastWeek = new Date(startOfWeek);
      endOfLastWeek.setMilliseconds(-1);

      // 1. Get Weekly Top-Up Revenue (credits from balance_transactions this week)
      const { data: weeklyTopUps, error: weeklyError } = await supabaseAdmin
        .from('balance_transactions')
        .select('amount')
        .eq('transaction_type', 'credit')
        .gte('created_at', startOfWeek.toISOString())
        .lte('created_at', now.toISOString());

      if (weeklyError) {
        console.error('Error fetching weekly top-ups:', weeklyError);
      }

      const weeklyTopUpRevenue = (weeklyTopUps || []).reduce((sum, tx) => sum + (tx.amount || 0), 0);

      // 2. Get Last Week's Top-Up Revenue (for comparison)
      const { data: lastWeekTopUps, error: lastWeekError } = await supabaseAdmin
        .from('balance_transactions')
        .select('amount')
        .eq('transaction_type', 'credit')
        .gte('created_at', startOfLastWeek.toISOString())
        .lte('created_at', endOfLastWeek.toISOString());

      if (lastWeekError) {
        console.error('Error fetching last week top-ups:', lastWeekError);
      }

      const lastWeekTopUpRevenue = (lastWeekTopUps || []).reduce((sum, tx) => sum + (tx.amount || 0), 0);
      const weeklyGrowthRate = lastWeekTopUpRevenue > 0 
        ? ((weeklyTopUpRevenue - lastWeekTopUpRevenue) / lastWeekTopUpRevenue * 100).toFixed(1)
        : 0;

      // 3. Get Monthly Top-Up Revenue (month to date)
      const { data: monthlyTopUps, error: monthlyError } = await supabaseAdmin
        .from('balance_transactions')
        .select('amount')
        .eq('transaction_type', 'credit')
        .gte('created_at', startOfMonth.toISOString())
        .lte('created_at', now.toISOString());

      if (monthlyError) {
        console.error('Error fetching monthly top-ups:', monthlyError);
      }

      const monthlyTopUpRevenue = (monthlyTopUps || []).reduce((sum, tx) => sum + (tx.amount || 0), 0);

      // 4. Get Last Month's Top-Up Revenue (for comparison)
      const { data: lastMonthTopUps, error: lastMonthError } = await supabaseAdmin
        .from('balance_transactions')
        .select('amount')
        .eq('transaction_type', 'credit')
        .gte('created_at', startOfLastMonth.toISOString())
        .lte('created_at', endOfLastMonth.toISOString());

      if (lastMonthError) {
        console.error('Error fetching last month top-ups:', lastMonthError);
      }

      const lastMonthTopUpRevenue = (lastMonthTopUps || []).reduce((sum, tx) => sum + (tx.amount || 0), 0);
      const monthlyGrowthRate = lastMonthTopUpRevenue > 0 
        ? ((monthlyTopUpRevenue - lastMonthTopUpRevenue) / lastMonthTopUpRevenue * 100).toFixed(1)
        : 0;

      // 5. Get MRR from active subscriptions
      const { data: activeSubscriptions, error: subError } = await supabaseAdmin
        .from('organization_subscriptions')
        .select(`
          id,
          status,
          subscription_plans (
            price,
            billing_cycle
          )
        `)
        .eq('status', 'active');

      if (subError) {
        console.error('Error fetching subscriptions:', subError);
      }

      // Calculate MRR (monthly price for each active subscription)
      let monthlyRecurringRevenue = 0;
      (activeSubscriptions || []).forEach(sub => {
        const plan = sub.subscription_plans;
        if (plan && plan.price) {
          // Convert yearly to monthly if needed
          const monthlyPrice = plan.billing_cycle === 'yearly' ? plan.price / 12 : plan.price;
          monthlyRecurringRevenue += monthlyPrice;
        }
      });

      // 6. Get organization count for average revenue calculation
      const { count: orgCount, error: orgError } = await supabaseAdmin
        .from('organizations')
        .select('id', { count: 'exact', head: true })
        .eq('approval_status', 'approved');

      if (orgError) {
        console.error('Error fetching org count:', orgError);
      }

      const totalOrganizations = orgCount || 1;
      const averageRevenuePerOrg = Math.round((monthlyTopUpRevenue + monthlyRecurringRevenue) / totalOrganizations);

      // 7. Calculate Total Revenue (this month: MRR + top-ups)
      const totalRevenue = monthlyTopUpRevenue + monthlyRecurringRevenue;

      // 8. Get churn data (subscriptions that became inactive this month)
      const { count: churnedCount, error: churnError } = await supabaseAdmin
        .from('organization_subscriptions')
        .select('id', { count: 'exact', head: true })
        .eq('status', 'cancelled')
        .gte('updated_at', startOfMonth.toISOString());

      if (churnError) {
        console.error('Error fetching churn count:', churnError);
      }

      const totalActiveSubscriptions = (activeSubscriptions || []).length;
      const churnRate = totalActiveSubscriptions > 0 
        ? ((churnedCount || 0) / (totalActiveSubscriptions + (churnedCount || 0)) * 100).toFixed(1)
        : 0;

      // 9. Get Weekly Top-Up Breakdown by Organization
      const { data: weeklyTopUpDetails, error: detailsError } = await supabaseAdmin
        .from('balance_transactions')
        .select(`
          id,
          amount,
          created_at,
          description,
          organization_id,
          organizations (
            id,
            name
          )
        `)
        .eq('transaction_type', 'credit')
        .gte('created_at', startOfWeek.toISOString())
        .lte('created_at', now.toISOString())
        .order('amount', { ascending: false });

      if (detailsError) {
        console.error('Error fetching weekly top-up details:', detailsError);
      }

      // Aggregate by organization
      const orgBreakdown = {};
      (weeklyTopUpDetails || []).forEach(tx => {
        const orgId = tx.organization_id;
        const orgName = tx.organizations?.name || 'Unknown Organization';
        
        if (!orgBreakdown[orgId]) {
          orgBreakdown[orgId] = {
            organizationId: orgId,
            organizationName: orgName,
            totalAmount: 0,
            transactionCount: 0,
            lastTopUp: tx.created_at
          };
        }
        orgBreakdown[orgId].totalAmount += tx.amount || 0;
        orgBreakdown[orgId].transactionCount += 1;
        if (new Date(tx.created_at) > new Date(orgBreakdown[orgId].lastTopUp)) {
          orgBreakdown[orgId].lastTopUp = tx.created_at;
        }
      });

      // Convert to array and sort by total amount descending
      const weeklyTopUpBreakdown = Object.values(orgBreakdown)
        .sort((a, b) => b.totalAmount - a.totalAmount)
        .map(org => ({
          ...org,
          totalAmount: Math.round(org.totalAmount * 100) / 100
        }));

      console.log('[AdminBilling] Revenue overview:', {
        weeklyTopUpRevenue,
        monthlyTopUpRevenue,
        monthlyRecurringRevenue,
        totalRevenue,
        weeklyGrowthRate,
        monthlyGrowthRate,
        weeklyTopUpBreakdownCount: weeklyTopUpBreakdown.length
      });

      return {
        totalRevenue: Math.round(totalRevenue),
        monthlyRecurringRevenue: Math.round(monthlyRecurringRevenue),
        weeklyTopUpRevenue: Math.round(weeklyTopUpRevenue),
        monthlyTopUpRevenue: Math.round(monthlyTopUpRevenue),
        averageRevenuePerUser: averageRevenuePerOrg,
        churnRate: parseFloat(churnRate),
        growthRate: parseFloat(monthlyGrowthRate),
        weeklyGrowthRate: parseFloat(weeklyGrowthRate),
        lifetimeValue: 0, // TODO: Calculate from historical data
        paymentSuccessRate: 98.5, // TODO: Calculate from Stripe data
        pendingInvoices: 0, // TODO: Count pending invoices
        overdueAmount: 0, // TODO: Sum overdue amounts
        activeSubscriptions: totalActiveSubscriptions,
        totalOrganizations,
        weeklyTopUpBreakdown,
        dateRange,
        period: {
          weekStart: startOfWeek.toISOString(),
          monthStart: startOfMonth.toISOString(),
          now: now.toISOString()
        }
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

  async getRevenueAnalytics({ startDate, endDate, groupBy = 'month' }) {
    try {
      const now = new Date();
      const start = startDate ? new Date(startDate) : new Date(now.getFullYear(), 0, 1); // Default to start of year
      const end = endDate ? new Date(endDate) : now;

      // Get all credit transactions in the date range
      const { data: transactions, error: txError } = await supabaseAdmin
        .from('balance_transactions')
        .select('amount, created_at')
        .eq('transaction_type', 'credit')
        .gte('created_at', start.toISOString())
        .lte('created_at', end.toISOString())
        .order('created_at', { ascending: true });

      if (txError) {
        console.error('Error fetching revenue analytics:', txError);
      }

      // Group by month or week
      const grouped = {};
      const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
      
      (transactions || []).forEach(tx => {
        const date = new Date(tx.created_at);
        let key;
        
        if (groupBy === 'week') {
          const weekStart = new Date(date);
          weekStart.setDate(date.getDate() - date.getDay());
          key = weekStart.toISOString().split('T')[0];
        } else {
          key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
        }
        
        if (!grouped[key]) {
          grouped[key] = { revenue: 0, transactions: 0 };
        }
        grouped[key].revenue += tx.amount || 0;
        grouped[key].transactions += 1;
      });

      // Convert to array format for charts
      const data = Object.entries(grouped).map(([key, values]) => {
        let label;
        if (groupBy === 'week') {
          const date = new Date(key);
          label = `${monthNames[date.getMonth()]} ${date.getDate()}`;
        } else {
          const [year, month] = key.split('-');
          label = monthNames[parseInt(month) - 1];
        }
        
        return {
          date: key,
          month: label,
          revenue: Math.round(values.revenue),
          transactions: values.transactions,
          target: Math.round(values.revenue * 0.9) // Show target as 90% of actual for visual comparison
        };
      });

      // Sort by date
      data.sort((a, b) => a.date.localeCompare(b.date));

      const totalRevenue = data.reduce((sum, d) => sum + d.revenue, 0);
      const totalTransactions = data.reduce((sum, d) => sum + d.transactions, 0);

      console.log('[AdminBilling] Revenue analytics:', { periods: data.length, totalRevenue, groupBy });

      return {
        data,
        summary: {
          totalRevenue,
          totalTransactions,
          averageDaily: data.length > 0 ? Math.round(totalRevenue / data.length) : 0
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
        'stripe_payment',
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
        'usage_record',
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
        'usage_record',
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
        .in('reference_type', ['stripe_payment', 'usage_record', 'auto_recharge', 'admin_credit', 'admin_charge', 'fee', 'manual_adjustment', 'manual'])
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