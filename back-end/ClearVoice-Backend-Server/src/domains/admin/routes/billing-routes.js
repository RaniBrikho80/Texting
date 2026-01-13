import express from 'express';
import { requireMasterAdmin } from '../../../shared/middleware/auth.js';
import AdminBillingService from '../services/AdminBillingService.js';

const router = express.Router();
const billingService = new AdminBillingService();

// Debug middleware to log incoming requests
router.use((req, res, next) => {
  console.log('[Admin Billing Routes] Request:', req.method, req.path, 'User:', req.user?.id || 'NO USER');
  next();
});

// Get billing overview
router.get('/overview', requireMasterAdmin, async (req, res) => {
  try {
    const { dateRange = '30d' } = req.query;
    const overview = await billingService.getBillingOverview(dateRange);
    res.json(overview);
  } catch (error) {
    console.error('Error fetching billing overview:', error);
    res.status(500).json({ error: 'Failed to fetch billing overview' });
  }
});

// Get all subscription plans
router.get('/plans', requireMasterAdmin, async (req, res) => {
  try {
    const plans = await billingService.getSubscriptionPlans();
    res.json(plans);
  } catch (error) {
    console.error('Error fetching subscription plans:', error);
    res.status(500).json({ error: 'Failed to fetch subscription plans' });
  }
});

// Create new plan
router.post('/plans', requireMasterAdmin, async (req, res) => {
  try {
    const plan = await billingService.createSubscriptionPlan(req.body, req.user.id);
    res.status(201).json(plan);
  } catch (error) {
    console.error('Error creating subscription plan:', error);
    res.status(500).json({ error: 'Failed to create subscription plan' });
  }
});

// Update plan
router.put('/plans/:id', requireMasterAdmin, async (req, res) => {
  try {
    const plan = await billingService.updateSubscriptionPlan(
      req.params.id,
      req.body,
      req.user.id
    );
    res.json(plan);
  } catch (error) {
    console.error('Error updating subscription plan:', error);
    res.status(500).json({ error: 'Failed to update subscription plan' });
  }
});

// Delete plan
router.delete('/plans/:id', requireMasterAdmin, async (req, res) => {
  try {
    await billingService.deleteSubscriptionPlan(req.params.id, req.user.id);
    res.status(204).send();
  } catch (error) {
    console.error('Error deleting subscription plan:', error);
    res.status(500).json({ error: 'Failed to delete subscription plan' });
  }
});

// Get all transactions
router.get('/transactions', requireMasterAdmin, async (req, res) => {
  try {
    const { page = 1, limit = 50, status, type } = req.query;
    const transactions = await billingService.getTransactions({
      page: parseInt(page),
      limit: parseInt(limit),
      status,
      type
    });
    res.json(transactions);
  } catch (error) {
    console.error('Error fetching transactions:', error);
    res.status(500).json({ error: 'Failed to fetch transactions' });
  }
});

// Get revenue analytics
router.get('/revenue', requireMasterAdmin, async (req, res) => {
  try {
    const { startDate, endDate, groupBy = 'month' } = req.query;
    const revenue = await billingService.getRevenueAnalytics({
      startDate,
      endDate,
      groupBy
    });
    res.json(revenue);
  } catch (error) {
    console.error('Error fetching revenue analytics:', error);
    res.status(500).json({ error: 'Failed to fetch revenue analytics' });
  }
});

// Issue refund
router.post('/refunds', requireMasterAdmin, async (req, res) => {
  try {
    const { transactionId, amount, reason } = req.body;
    const refund = await billingService.issueRefund({
      transactionId,
      amount,
      reason,
      adminId: req.user.id
    });
    res.json(refund);
  } catch (error) {
    console.error('Error issuing refund:', error);
    res.status(500).json({ error: 'Failed to issue refund' });
  }
});

// ============================================================================
// BILLING ACTIONS - Credits, Manual Charges, Miscellaneous Fees
// ============================================================================

// Get organizations list for billing actions dropdown
router.get('/actions/organizations', requireMasterAdmin, async (req, res) => {
  try {
    const organizations = await billingService.getOrganizationsForBilling();
    res.json({ success: true, organizations });
  } catch (error) {
    console.error('Error fetching organizations for billing:', error);
    res.status(500).json({ success: false, error: 'Failed to fetch organizations' });
  }
});

// Get organization balance
router.get('/actions/organizations/:org_id/balance', requireMasterAdmin, async (req, res) => {
  try {
    const balance = await billingService.getOrganizationBalance(req.params.org_id);
    res.json({ success: true, ...balance });
  } catch (error) {
    console.error('Error fetching organization balance:', error);
    res.status(500).json({ success: false, error: 'Failed to fetch organization balance' });
  }
});

// Apply credit to organization
router.post('/actions/credit', requireMasterAdmin, async (req, res) => {
  try {
    const { organizationId, amount, description } = req.body;
    
    if (!organizationId || !amount || amount <= 0) {
      return res.status(400).json({ 
        success: false, 
        error: 'Organization ID and positive amount are required' 
      });
    }

    const result = await billingService.applyCredit({
      organizationId,
      amount: parseFloat(amount),
      description,
      adminId: req.user.id
    });

    res.json(result);
  } catch (error) {
    console.error('Error applying credit:', error);
    res.status(500).json({ success: false, error: error.message || 'Failed to apply credit' });
  }
});

// Apply manual charge to organization
router.post('/actions/charge', requireMasterAdmin, async (req, res) => {
  try {
    const { organizationId, amount, description } = req.body;
    
    if (!organizationId || !amount || amount <= 0) {
      return res.status(400).json({ 
        success: false, 
        error: 'Organization ID and positive amount are required' 
      });
    }

    const result = await billingService.applyManualCharge({
      organizationId,
      amount: parseFloat(amount),
      description,
      adminId: req.user.id
    });

    res.json(result);
  } catch (error) {
    console.error('Error applying manual charge:', error);
    res.status(500).json({ success: false, error: error.message || 'Failed to apply manual charge' });
  }
});

// Apply miscellaneous fee to organization
router.post('/actions/fee', requireMasterAdmin, async (req, res) => {
  try {
    const { organizationId, amount, description, feeType } = req.body;
    
    if (!organizationId || !amount || amount <= 0) {
      return res.status(400).json({ 
        success: false, 
        error: 'Organization ID and positive amount are required' 
      });
    }

    const result = await billingService.applyMiscFee({
      organizationId,
      amount: parseFloat(amount),
      description,
      feeType: feeType || 'other',
      adminId: req.user.id
    });

    res.json(result);
  } catch (error) {
    console.error('Error applying miscellaneous fee:', error);
    res.status(500).json({ success: false, error: error.message || 'Failed to apply miscellaneous fee' });
  }
});

// Get billing action history
router.get('/actions/history', requireMasterAdmin, async (req, res) => {
  try {
    const { organizationId, page = 1, limit = 50, actionType } = req.query;
    
    const result = await billingService.getBillingActionHistory({
      organizationId,
      page: parseInt(page),
      limit: parseInt(limit),
      actionType
    });

    res.json({ success: true, ...result });
  } catch (error) {
    console.error('Error fetching billing action history:', error);
    res.status(500).json({ success: false, error: 'Failed to fetch billing action history' });
  }
});

export default router;