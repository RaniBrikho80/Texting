// subscription-status-routes.js
import express from 'express';
import { authenticateToken } from '../../../shared/middleware/auth.js';
import { createClient } from '@supabase/supabase-js';
import { logInfo, logError } from '../../../../logger.js';

const router = express.Router();

// Initialize Supabase client
const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
);

/**
 * GET /api/auth/subscription-status
 * Check if user requires subscription flow
 * Returns whether user needs to go through subscription process
 */
router.get('/subscription-status', authenticateToken, async (req, res) => {
  try {
    const userId = req.user?.id;
    
    if (!userId) {
      return res.status(401).json({ 
        error: 'Unauthorized' 
      });
    }

    logInfo('SubscriptionStatus', 'Checking subscription requirement', { userId });

    // Get user profile with organizations and subscriptions
    const { data: userProfile, error: userError } = await supabase
      .from('users')
      .select(`
        id,
        email,
        system_role,
        status
      `)
      .eq('id', userId)
      .single();

    if (userError || !userProfile) {
      logError('SubscriptionStatus', 'Error fetching user profile', { 
        userId, 
        error: userError 
      });
      return res.status(500).json({ 
        error: 'Failed to fetch user profile' 
      });
    }

    // Check if user has system role that bypasses subscription
    const bypassRoles = ['admin', 'master_admin', 'developer'];
    if (bypassRoles.includes(userProfile.system_role)) {
      logInfo('SubscriptionStatus', 'User bypasses subscription due to system role', { 
        userId, 
        systemRole: userProfile.system_role 
      });
      return res.json({
        requiresSubscription: false,
        reason: null,
        userProfile: {
          system_role: userProfile.system_role,
          organizations: [],
          hasActiveSubscription: false,
          bypassedDueToRole: true
        }
      });
    }

    // Check if user belongs to any organizations
    const { data: memberships, error: membershipError } = await supabase
      .from('user_roles')
      .select(`
        role_id,
        organization_id,
        roles!inner(
          id,
          name,
          organization_id
        ),
        organizations!inner(
          id,
          name,
          organization_type,
          status
        )
      `)
      .eq('user_id', userId)
      .not('organization_id', 'is', null);

    if (membershipError) {
      logError('SubscriptionStatus', 'Error fetching memberships', { 
        userId, 
        error: membershipError 
      });
    }

    const organizations = memberships?.map(m => ({
      id: m.organizations.id,
      name: m.organizations.name,
      type: m.organizations.organization_type,
      status: m.organizations.status
    })) || [];

    // Check if user has any active subscriptions via their organizations
    let hasActiveSubscription = false;
    let subscriptions = [];

    if (organizations.length > 0) {
      const organizationIds = organizations.map(o => o.id);
      
      const { data: orgSubscriptions, error: subscriptionError } = await supabase
        .from('organization_subscriptions')
        .select(`
          id,
          subscription_plan_id,
          status,
          subscription_plans:subscription_plan_id (
            id,
            name,
            monthly_price_cents
          )
        `)
        .in('organization_id', organizationIds)
        .in('status', ['active', 'trialing']);

      if (subscriptionError) {
        logError('SubscriptionStatus', 'Error fetching organization subscriptions', { 
          userId, 
          error: subscriptionError 
        });
      }

      subscriptions = orgSubscriptions || [];
      hasActiveSubscription = subscriptions.length > 0;
    }

    // Determine if subscription is required
    // Required if: system_role is 'user' or 'beta_tester' AND no organizations AND no active subscription
    const requiresSubscription = 
      ['user', 'beta_tester'].includes(userProfile.system_role) && 
      organizations.length === 0 && 
      !hasActiveSubscription;

    let reason = null;
    if (requiresSubscription) {
      if (organizations.length === 0) {
        reason = 'no_organization';
      } else if (!hasActiveSubscription) {
        reason = 'no_subscription';
      }
    }

    logInfo('SubscriptionStatus', 'Subscription status checked', { 
      userId, 
      requiresSubscription,
      reason,
      organizationCount: organizations.length,
      hasActiveSubscription
    });

    res.json({
      requiresSubscription,
      reason,
      userProfile: {
        system_role: userProfile.system_role,
        organizations,
        hasActiveSubscription,
        bypassedDueToRole: false
      }
    });

  } catch (error) {
    logError('SubscriptionStatus', 'Unexpected error checking subscription status', { 
      userId: req.user?.id, 
      error: error.message 
    });
    res.status(500).json({ 
      error: 'Failed to check subscription status' 
    });
  }
});

export default router;