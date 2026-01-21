import express from 'express';
import { createClient } from '@supabase/supabase-js';
import SubscriptionService from '../services/SubscriptionService.js';
import promotionalCodeService from '../services/PromotionalCodeService.js';
import { BillingService } from '../services/BillingService.js';
import { authenticateToken, requireSystemAdmin } from '../../../shared/middleware/auth.js';
import { logInfo, logError, logWarn } from '../../../../logger.js';
import Stripe from 'stripe';

// Initialize Stripe with environment variable
if (!process.env.STRIPE_SECRET_KEY) {
    console.warn('[SubscriptionRoutes] STRIPE_SECRET_KEY not set - Stripe features will be unavailable');
}
const stripe = process.env.STRIPE_SECRET_KEY ? new Stripe(process.env.STRIPE_SECRET_KEY) : null;

// Initialize Supabase for org membership checks
const supabase = createClient(
    process.env.SUPABASE_URL,
    process.env.SUPABASE_SERVICE_ROLE_KEY,
    { auth: { autoRefreshToken: false, persistSession: false } }
);

/**
 * Check if a user is a member of an organization
 */
async function verifyOrgMembership(userId, organizationId) {
    const { data, error } = await supabase
        .from('user_roles')
        .select('id')
        .eq('user_id', userId)
        .eq('organization_id', organizationId)
        .limit(1);
    
    if (error) {
        console.error('[SubscriptionRoutes] Error checking org membership:', error);
        return false;
    }
    
    return data && data.length > 0;
}

const router = express.Router();

/**
 * GET /api/subscriptions/plans
 * Get available subscription plans
 */
router.get('/plans', authenticateToken, async (req, res) => {
    try {
        const { service_type } = req.query;
        
        logInfo('SubscriptionRoutes', 'Getting available subscription plans', { 
            userId: req.user.id, 
            serviceType: service_type 
        });

        const plans = await SubscriptionService.getAvailablePlans(service_type);

        res.json({
            success: true,
            data: plans
        });
    } catch (error) {
        logError('SubscriptionRoutes', 'Error getting subscription plans', { error: error.message });
        res.status(500).json({
            success: false,
            error: 'Failed to get subscription plans',
            message: error.message
        });
    }
});

/**
 * POST /api/subscriptions
 * Create a new subscription for user (for new organizations)
 * Supports promotional codes for free trials
 */
router.post('/', authenticateToken, async (req, res) => {
    try {
        const { service_type, plan_tier, billing_cycle, payment_method_id, promo_code } = req.body;
        
        // If promo code is provided with a trial, payment_method_id is optional
        let promoValidation = null;
        let trialDays = null;
        
        if (promo_code) {
            promoValidation = await promotionalCodeService.validateCode(promo_code, {
                serviceType: service_type,
                planTier: plan_tier,
                userId: req.user.id
            });
            
            if (!promoValidation.valid) {
                return res.status(400).json({
                    success: false,
                    error: promoValidation.error
                });
            }
            
            // If it's a trial promo, set trial days
            if (promoValidation.promoCode.promotionType === 'trial') {
                trialDays = promoValidation.promoCode.trialDays;
                logInfo('SubscriptionRoutes', 'Promo code validated for trial', {
                    code: promo_code,
                    trialDays
                });
            }
        }
        
        // Validate required fields for frontend flow
        // For trial promos, payment_method_id is optional (card saved for after trial)
        const requiresPaymentMethod = !trialDays;
        if (!service_type || !plan_tier || !billing_cycle || (requiresPaymentMethod && !payment_method_id)) {
            return res.status(400).json({
                success: false,
                error: requiresPaymentMethod 
                    ? 'service_type, plan_tier, billing_cycle, and payment_method_id are required'
                    : 'service_type, plan_tier, and billing_cycle are required'
            });
        }

        // Validate field values
        if (!['receptionist', 'inbound', 'outbound'].includes(service_type)) {
            return res.status(400).json({
                success: false,
                error: 'Invalid service_type. Must be receptionist, inbound, or outbound'
            });
        }

        if (!['starter', 'basic', 'professional'].includes(plan_tier)) {
            return res.status(400).json({
                success: false,
                error: 'Invalid plan_tier. Must be starter, basic, or professional'
            });
        }

        if (!['monthly', 'annual'].includes(billing_cycle)) {
            return res.status(400).json({
                success: false,
                error: 'Invalid billing_cycle. Must be monthly or annual'
            });
        }

        logInfo('SubscriptionRoutes', 'Creating new subscription and organization', {
            userId: req.user.id,
            serviceType: service_type,
            planTier: plan_tier,
            billingCycle: billing_cycle,
            hasPromoCode: !!promo_code,
            trialDays
        });

        // Create subscription with organization (for new users)
        const result = await SubscriptionService.createSubscriptionWithOrganization({
            user_id: req.user.id,
            service_type,
            plan_tier,
            billing_cycle,
            payment_method_id: payment_method_id || null,
            trial_days: trialDays,
            promo_code_id: promoValidation?.promoCode?.id || null
        });

        // If promo code was used and subscription created successfully, redeem the code
        if (promoValidation?.promoCode && result.organization?.id) {
            try {
                await promotionalCodeService.redeemCode(promo_code, {
                    userId: req.user.id,
                    organizationId: result.organization.id,
                    subscriptionId: result.subscription?.id,
                    stripeSubscriptionId: result.stripe_subscription?.id
                });
                logInfo('SubscriptionRoutes', 'Promo code redeemed successfully', {
                    code: promo_code,
                    organizationId: result.organization.id
                });
            } catch (redeemError) {
                logWarn('SubscriptionRoutes', 'Failed to redeem promo code but subscription created', {
                    code: promo_code,
                    error: redeemError.message
                });
            }
        }

        // Return structure expected by frontend
        res.status(201).json({
            success: true,
            data: {
                subscription_id: result.subscription?.id,
                stripe_subscription_id: result.stripe_subscription?.id,
                organization_id: result.organization?.id,
                client_secret: result.client_secret,
                requires_action: result.requires_action,
                trial_end: trialDays ? new Date(Date.now() + trialDays * 24 * 60 * 60 * 1000).toISOString() : null,
                promo_applied: !!promoValidation?.promoCode
            }
        });

    } catch (error) {
        logError('SubscriptionRoutes', 'Error creating subscription', {
            userId: req.user.id,
            error: error.message
        });
        res.status(500).json({
            success: false,
            error: 'Failed to create subscription',
            message: error.message
        });
    }
});

/**
 * POST /api/subscriptions/renew
 * Renew subscription for existing organization (for org admins with expired subscriptions)
 */
router.post('/renew', authenticateToken, async (req, res) => {
    try {
        const { organization_id, service_type, plan_tier, billing_cycle, payment_method_id } = req.body;
        
        // Validate required fields
        if (!organization_id || !service_type || !plan_tier || !billing_cycle || !payment_method_id) {
            return res.status(400).json({
                success: false,
                error: 'organization_id, service_type, plan_tier, billing_cycle, and payment_method_id are required'
            });
        }

        // Verify user is admin of the organization using user_roles table
        const { data: userRole } = await SubscriptionService.getSupabaseClient()
            .from('user_roles')
            .select(`
                roles (
                    slug
                )
            `)
            .eq('user_id', req.user.id)
            .eq('organization_id', organization_id)
            .single();

        if (!userRole || !userRole.roles || userRole.roles.slug !== 'admin') {
            return res.status(403).json({
                success: false,
                error: 'User must be an admin of the organization to renew subscription'
            });
        }

        // Validate field values
        if (!['receptionist', 'inbound', 'outbound'].includes(service_type)) {
            return res.status(400).json({
                success: false,
                error: 'Invalid service_type. Must be receptionist, inbound, or outbound'
            });
        }

        if (!['starter', 'basic', 'professional'].includes(plan_tier)) {
            return res.status(400).json({
                success: false,
                error: 'Invalid plan_tier. Must be starter, basic, or professional'
            });
        }

        if (!['monthly', 'annual'].includes(billing_cycle)) {
            return res.status(400).json({
                success: false,
                error: 'Invalid billing_cycle. Must be monthly or annual'
            });
        }

        logInfo('SubscriptionRoutes', 'Renewing subscription for existing organization', {
            userId: req.user.id,
            organizationId: organization_id,
            serviceType: service_type,
            planTier: plan_tier,
            billingCycle: billing_cycle
        });

        // Renew subscription for existing organization
        const result = await SubscriptionService.renewOrganizationSubscription({
            user_id: req.user.id,
            organization_id,
            service_type,
            plan_tier,
            billing_cycle,
            payment_method_id
        });

        // Return structure expected by frontend
        res.status(201).json({
            success: true,
            data: {
                subscription_id: result.subscription?.id,
                stripe_subscription_id: result.stripe_subscription?.id,
                organization_id: organization_id,
                client_secret: result.client_secret,
                requires_action: result.requires_action
            }
        });

    } catch (error) {
        logError('SubscriptionRoutes', 'Error renewing subscription', {
            userId: req.user.id,
            organizationId: req.body.organization_id,
            error: error.message
        });
        res.status(500).json({
            success: false,
            error: 'Failed to renew subscription',
            message: error.message
        });
    }
});

/**
 * GET /api/subscriptions/status
 * Check user's subscription status to determine which flow to show
 */
router.get('/status', authenticateToken, async (req, res) => {
    try {
        logInfo('SubscriptionRoutes', 'Checking subscription status', {
            userId: req.user.id,
            systemRole: req.user.system_role
        });

        // Check if user is master_admin - they bypass all subscription requirements
        if (req.user.system_role === 'master_admin') {
            logInfo('SubscriptionRoutes', 'Master admin detected - bypassing subscription requirements', {
                userId: req.user.id
            });
            return res.json({
                success: true,
                data: {
                    status: 'master_admin_access',
                    message: 'Master admin - full system access without subscription requirements',
                    bypass_subscription: true,
                    is_master_admin: true
                }
            });
        }

        // STEP 1: Check if user has any organization roles using user_roles table
        const { data: userRoles } = await SubscriptionService.getSupabaseClient()
            .from('user_roles')
            .select(`
                organization_id,
                is_active,
                roles (
                    slug
                ),
                organizations (
                    id,
                    name,
                    status,
                    created_at,
                    approval_submitted_at,
                    rejection_reason,
                    enterprise_billing_config,
                    setup_completed
                )
            `)
            .eq('user_id', req.user.id)
            .eq('is_active', true);

        // STEP 2: PRIORITY CHECK - Organization Status (Takes precedence over everything else)
        if (userRoles && userRoles.length > 0) {
            for (const userRole of userRoles) {
                const org = userRole.organizations;
                
                // Check organization status AND setup completion - this takes priority over subscription status
                if (org.status === 'pending_approval' && org.setup_completed) {
                    logInfo('SubscriptionRoutes', 'Found organization pending approval with completed setup - returning requires_org_approval', {
                        userId: req.user.id,
                        organizationId: org.id,
                        organizationName: org.name,
                        status: org.status,
                        setupCompleted: org.setup_completed
                    });
                    
                    return res.json({
                        success: true,
                        data: {
                            status: 'requires_org_approval',
                            message: 'Organization is pending approval. Please wait for administrative review.',
                            organization_id: org.id,
                            organization_name: org.name,
                            is_admin: userRole.roles?.slug === 'organization_admin',
                            approval_status: 'pending_approval',
                            submitted_at: org.approval_submitted_at
                        }
                    });
                } else if (org.status === 'pending_setup' || (org.status === 'pending_approval' && !org.setup_completed) || (org.status === 'active' && !org.setup_completed)) {
                    // Organization exists but setup is not complete - return setup status
                    // This includes: pending_setup, pending_approval without setup, OR active without setup
                    
                    // CRITICAL FIX: Check for enterprise billing FIRST - enterprise orgs bypass setup_completed check
                    const billingModel = org.enterprise_billing_config?.billing_model;
                    if (['per_minute', 'itemized', 'enterprise'].includes(billingModel)) {
                        logInfo('SubscriptionRoutes', 'Enterprise billing detected - bypassing setup_completed check', {
                            userId: req.user.id,
                            organizationId: org.id,
                            organizationName: org.name,
                            billingModel: billingModel,
                            setupCompleted: org.setup_completed
                        });
                        // Skip this block - let the code continue to the enterprise bypass section
                        continue;
                    }
                    
                    // ALSO INCLUDE SUBSCRIPTION INFORMATION so frontend can access subscription ID
                    
                    // Fetch organization subscriptions to include in response
                    const { data: orgSubscriptions, error: subscriptionError } = await SubscriptionService.getSupabaseClient()
                        .from('organization_subscriptions')
                        .select('id, status, metadata')
                        .eq('organization_id', org.id)
                        .in('status', ['active', 'trialing']);
                    
                    logInfo('SubscriptionRoutes', 'Found organization with incomplete setup - returning incomplete_organization_setup', {
                        userId: req.user.id,
                        organizationId: org.id,
                        organizationName: org.name,
                        status: org.status,
                        setupCompleted: org.setup_completed,
                        subscriptionCount: orgSubscriptions?.length || 0
                    });
                    
                    return res.json({
                        success: true,
                        data: {
                            status: 'incomplete_organization_setup',
                            message: 'Organization setup is incomplete. Complete organization setup to continue.',
                            organization_id: org.id,
                            organization_name: org.name,
                            is_admin: userRole.roles?.slug === 'organization_admin',
                            setup_completed: org.setup_completed,
                            active_subscriptions: (orgSubscriptions || []).map(s => ({
                                service_type: s.metadata?.service_type,
                                plan_tier: s.metadata?.plan_tier,
                                subscription_id: s.id
                            }))
                        }
                    });
                } else if (org.status === 'rejected') {
                    logInfo('SubscriptionRoutes', 'Found organization approval rejected - returning org_approval_rejected', {
                        userId: req.user.id,
                        organizationId: org.id,
                        organizationName: org.name,
                        status: org.status
                    });
                    
                    return res.json({
                        success: true,
                        data: {
                            status: 'org_approval_rejected',
                            message: 'Organization approval was rejected. Please contact support.',
                            organization_id: org.id,
                            organization_name: org.name,
                            is_admin: userRole.roles?.slug === 'organization_admin',
                            approval_status: 'rejected',
                            rejection_reason: org.rejection_reason || 'Please contact support for details'
                        }
                    });
                }
            }
        }

        // STEP 2.5: Check for enterprise billing FIRST - enterprise organizations bypass subscription requirements
        if (userRoles && userRoles.length > 0) {
            for (const userRole of userRoles) {
                const org = userRole.organizations;
                
                // Check if organization has enterprise billing enabled (per_minute, itemized, or enterprise)
                const billingModel = org.enterprise_billing_config?.billing_model;
                if (['per_minute', 'itemized', 'enterprise'].includes(billingModel)) {
                    logInfo('SubscriptionRoutes', 'Enterprise billing detected - granting access', {
                        userId: req.user.id,
                        organizationId: org.id,
                        organizationName: org.name,
                        billingModel: billingModel
                    });
                    
                    return res.json({
                        success: true,
                        data: {
                            status: 'active_subscriber',
                            message: 'Enterprise billing organization - full access granted',
                            organization_id: org.id,
                            organization_name: org.name,
                            is_admin: userRole.roles?.slug === 'organization_admin' || userRole.roles?.slug === 'law_firm_admin',
                            is_enterprise: true,
                            billing_model: billingModel,
                            bypass_subscription: true,
                            active_subscriptions: [{
                                service_type: 'all_services',
                                plan_tier: 'enterprise'
                            }]
                        }
                    });
                }
            }
        }

        // STEP 3: Now check subscription status only after approval status is confirmed OK
        // Check for both active and trialing subscriptions in user_subscriptions table
        const activeUserSubscriptions = await SubscriptionService.getUserSubscriptions(req.user.id, 'active');
        const trialingUserSubscriptions = await SubscriptionService.getUserSubscriptions(req.user.id, 'trialing');
        const userSubscriptions = [...(activeUserSubscriptions || []), ...(trialingUserSubscriptions || [])];
        const hasActiveSubscriptions = userSubscriptions && userSubscriptions.length > 0;

        // STEP 3.5: For each approved organization, get organization subscriptions directly
        // Note: organization_subscriptions stores subscriptions directly (not just as a linking table)
        if (userRoles && userRoles.length > 0) {
            for (const userRole of userRoles) {
                // Get organization subscriptions directly from organization_subscriptions table
                const { data: orgSubscriptions } = await SubscriptionService.getSupabaseClient()
                    .from('organization_subscriptions')
                    .select(`
                        id,
                        status,
                        metadata
                    `)
                    .eq('organization_id', userRole.organization_id)
                    .in('status', ['active', 'trialing']); // Accept both active and trialing subscriptions

                // Add subscription data to organization
                userRole.organizations.organization_subscriptions = orgSubscriptions
                    ?.filter(sub => sub && ['active', 'trialing'].includes(sub.status))
                    .map(sub => ({
                        id: sub.id,
                        status: sub.status,
                        service_type: sub.metadata?.service_type,
                        plan_tier: sub.metadata?.plan_tier
                    })) || [];
            }
        }

        // STEP 4: Check for organizations user owns (in case role assignment failed)
        const { data: ownedOrganizations } = await SubscriptionService.getSupabaseClient()
            .from('organizations')
            .select('id, name, status, setup_completed, created_at, approval_submitted_at, rejection_reason, enterprise_billing_config')
            .eq('owner_user_id', req.user.id);

        // STEP 5: Handle subscription-related status checks (only for approved organizations)
        
        // Case 1: User has active subscriptions but no organization roles - BROKEN STATE
        if (hasActiveSubscriptions && (!userRoles || userRoles.length === 0)) {
            if (ownedOrganizations && ownedOrganizations.length > 0) {
                const org = ownedOrganizations[0];
                
                // Check if owned organization needs approval first
                if (org.status === 'pending_approval') {
                    return res.json({
                        success: true,
                        data: {
                            status: 'requires_org_approval',
                            message: 'Organization is pending approval. Please wait for administrative review.',
                            organization_id: org.id,
                            organization_name: org.name,
                            is_admin: true,
                            approval_status: 'pending_approval',
                            submitted_at: org.approval_submitted_at
                        }
                    });
                } else if (org.status === 'rejected') {
                    return res.json({
                        success: true,
                        data: {
                            status: 'org_approval_rejected',
                            message: 'Organization approval was rejected. Please contact support.',
                            organization_id: org.id,
                            organization_name: org.name,
                            is_admin: true,
                            approval_status: 'rejected',
                            rejection_reason: org.rejection_reason
                        }
                    });
                }
                
                // Check if owned organization setup is incomplete (active org but setup not done)
                if (org.status === 'active' && !org.setup_completed) {
                    // Fetch organization subscriptions for this owned org
                    const { data: ownedOrgSubs } = await SubscriptionService.getSupabaseClient()
                        .from('organization_subscriptions')
                        .select('id, status, metadata')
                        .eq('organization_id', org.id)
                        .in('status', ['active', 'trialing']);
                    
                    logInfo('SubscriptionRoutes', 'Owned organization has incomplete setup - returning incomplete_organization_setup', {
                        userId: req.user.id,
                        organizationId: org.id,
                        organizationName: org.name,
                        status: org.status,
                        setupCompleted: org.setup_completed
                    });
                    
                    return res.json({
                        success: true,
                        data: {
                            status: 'incomplete_organization_setup',
                            message: 'Organization setup is incomplete. Complete organization setup to continue.',
                            organization_id: org.id,
                            organization_name: org.name,
                            is_admin: true,
                            setup_completed: org.setup_completed,
                            active_subscriptions: (ownedOrgSubs || []).map(s => ({
                                service_type: s.metadata?.service_type,
                                plan_tier: s.metadata?.plan_tier,
                                subscription_id: s.id
                            }))
                        }
                    });
                }
                
                // Check if owned organization has enterprise billing (per_minute, itemized, or enterprise)
                const ownedBillingModel = org.enterprise_billing_config?.billing_model;
                if (['per_minute', 'itemized', 'enterprise'].includes(ownedBillingModel)) {
                    logInfo('SubscriptionRoutes', 'Owned organization has enterprise billing - granting access', {
                        userId: req.user.id,
                        organizationId: org.id,
                        organizationName: org.name,
                        billingModel: ownedBillingModel
                    });
                    
                    return res.json({
                        success: true,
                        data: {
                            status: 'active_subscriber',
                            message: 'Enterprise billing organization owner - full access granted',
                            organization_id: org.id,
                            organization_name: org.name,
                            is_admin: true,
                            is_enterprise: true,
                            billing_model: ownedBillingModel,
                            bypass_subscription: true,
                            active_subscriptions: [{
                                service_type: 'all_services',
                                plan_tier: 'enterprise'
                            }]
                        }
                    });
                }
                
                // User has paid and owns approved organization but missing role assignment - needs completion
                logWarn('SubscriptionRoutes', 'User has subscription and organization but missing role assignment', {
                    userId: req.user.id,
                    organizationId: org.id,
                    subscriptionCount: userSubscriptions.length
                });
                
                return res.json({
                    success: true,
                    data: {
                        status: 'incomplete_organization_setup',
                        message: 'User has paid and organization exists but setup is incomplete. Complete organization setup.',
                        organization_id: org.id,
                        organization_name: org.name,
                        is_admin: true,
                        needs_role_assignment: true,
                        active_subscriptions: userSubscriptions.map(s => ({
                            service_type: s.metadata?.service_type,
                            plan_tier: s.metadata?.plan_tier,
                            subscription_id: s.id
                        }))
                    }
                });
            } else {
                // User has subscription but no organization - needs organization creation
                return res.json({
                    success: true,
                    data: {
                        status: 'paid_needs_organization',
                        message: 'User has paid but needs to create organization. Show organization creation form.',
                        organization_id: null,
                        is_admin: false,
                        active_subscriptions: userSubscriptions.map(s => ({
                            service_type: s.metadata?.service_type,
                            plan_tier: s.metadata?.plan_tier,
                            subscription_id: s.id
                        }))
                    }
                });
            }
        }

        // Case 2: User has no subscriptions and no organizations - check for promo signup first
        if (!hasActiveSubscriptions && (!userRoles || userRoles.length === 0) && (!ownedOrganizations || ownedOrganizations.length === 0)) {
            // Check if this is a promo signup user - they should skip to payment step
            const { data: userData } = await SubscriptionService.getSupabaseClient()
                .from('users')
                .select('promo_signup, promo_code, desired_plan, promo_source')
                .eq('id', req.user.id)
                .single();
            
            if (userData?.promo_signup && userData?.desired_plan) {
                // Parse desired_plan to extract service_type and plan_tier
                // Format: "receptionist-starter", "receptionist-basic", "outbound-starter", etc.
                const planParts = userData.desired_plan.split('-');
                const serviceType = planParts[0]; // e.g., "receptionist"
                const planTier = planParts[1]; // e.g., "starter"
                
                logInfo('SubscriptionRoutes', 'Promo signup user detected - skipping to payment step', {
                    userId: req.user.id,
                    promoCode: userData.promo_code,
                    desiredPlan: userData.desired_plan,
                    serviceType,
                    planTier,
                    promoSource: userData.promo_source
                });
                
                return res.json({
                    success: true,
                    data: {
                        status: 'promo_signup_pending_payment',
                        message: 'Promo signup user - skip to payment step with promo code pre-applied.',
                        organization_id: null,
                        is_admin: false,
                        promo_signup: true,
                        promo_code: userData.promo_code,
                        desired_plan: userData.desired_plan,
                        service_type: serviceType,
                        plan_tier: planTier,
                        promo_source: userData.promo_source
                    }
                });
            }
            
            // Regular new user - show full subscription flow
            return res.json({
                success: true,
                data: {
                    status: 'new_user',
                    message: 'User has no organizations or subscriptions. Show new subscription flow.',
                    organization_id: null,
                    is_admin: false
                }
            });
        }

        // Case 3: Check for proper admin roles with approved organizations
        const adminRoles = userRoles ? userRoles.filter(ur => ur.roles && ur.roles.slug === 'organization_admin') : [];
        
        if (adminRoles.length === 0 && !hasActiveSubscriptions) {
            // First check if user owns an org that already has an active/trialing subscription
            // This handles the broken state where subscription exists but role wasn't assigned
            if (ownedOrganizations && ownedOrganizations.length > 0) {
                const ownedOrg = ownedOrganizations[0];
                
                // Check if this owned org has active subscriptions
                const { data: ownedOrgSubs } = await SubscriptionService.getSupabaseClient()
                    .from('organization_subscriptions')
                    .select('id, status, metadata')
                    .eq('organization_id', ownedOrg.id)
                    .in('status', ['active', 'trialing']);
                
                if (ownedOrgSubs && ownedOrgSubs.length > 0) {
                    // User owns an org with active subscription but has no role - grant access
                    logInfo('SubscriptionRoutes', 'User owns org with active subscription but missing role - granting access', {
                        userId: req.user.id,
                        organizationId: ownedOrg.id,
                        organizationName: ownedOrg.name,
                        subscriptionCount: ownedOrgSubs.length,
                        subscriptionStatus: ownedOrgSubs[0].status
                    });
                    
                    return res.json({
                        success: true,
                        data: {
                            status: 'active_subscriber',
                            message: 'User owns organization with active subscription - full access granted.',
                            organization_id: ownedOrg.id,
                            organization_name: ownedOrg.name,
                            is_admin: true,
                            setup_completed: ownedOrg.setup_completed,
                            active_subscriptions: ownedOrgSubs.map(s => ({
                                service_type: s.metadata?.service_type,
                                plan_tier: s.metadata?.plan_tier,
                                subscription_id: s.id
                            }))
                        }
                    });
                }
                
                // User owns org but no subscription - check if promo signup
                const { data: userData } = await SubscriptionService.getSupabaseClient()
                    .from('users')
                    .select('promo_signup, promo_code, desired_plan, promo_source')
                    .eq('id', req.user.id)
                    .single();
                
                if (userData?.promo_signup && userData?.desired_plan) {
                    // Parse desired_plan to extract service_type and plan_tier
                    const planParts = userData.desired_plan.split('-');
                    const serviceType = planParts[0];
                    const planTier = planParts[1];
                    
                    logInfo('SubscriptionRoutes', 'Promo signup user with owned org but no subscription - directing to payment', {
                        userId: req.user.id,
                        promoCode: userData.promo_code,
                        desiredPlan: userData.desired_plan,
                        serviceType,
                        planTier,
                        ownedOrgId: ownedOrg.id,
                        promoSource: userData.promo_source
                    });
                    
                    return res.json({
                        success: true,
                        data: {
                            status: 'promo_signup_pending_payment',
                            message: 'Promo signup user with owned org but no subscription - skip to payment step.',
                            organization_id: ownedOrg.id,
                            organization_name: ownedOrg.name,
                            is_admin: true,
                            promo_signup: true,
                            promo_code: userData.promo_code,
                            desired_plan: userData.desired_plan,
                            service_type: serviceType,
                            plan_tier: planTier,
                            promo_source: userData.promo_source
                        }
                    });
                }
            }
            
            // Regular new user - show full subscription flow
            return res.json({
                success: true,
                data: {
                    status: 'new_user',
                    message: 'User is not an admin of any organization and has no subscriptions. Show new subscription flow.',
                    organization_id: null,
                    is_admin: false
                }
            });
        }

        // Case 4: Check subscription status for admin organizations (only approved ones reach here)
        if (adminRoles.length > 0) {
            for (const userRole of adminRoles) {
                const org = userRole.organizations;
                const subscriptions = org.organization_subscriptions || [];
                
                // Check for active or trialing subscriptions (only for approved organizations)
                const activeSubscriptions = subscriptions.filter(s => ['active', 'trialing'].includes(s.status));
                
                if (activeSubscriptions.length > 0) {
                    // User has active subscriptions and proper roles - they're good to go
                    return res.json({
                        success: true,
                        data: {
                            status: 'active_subscriber',
                            message: 'User has active subscriptions and organization access.',
                            organization_id: org.id,
                            organization_name: org.name,
                            is_admin: true,
                            approval_status: org.status === 'active' ? 'approved' : org.status,
                            active_subscriptions: activeSubscriptions.map(s => ({
                                service_type: s.service_type,
                                plan_tier: s.plan_tier
                            }))
                        }
                    });
                }
            }

            // User is admin but has no active subscriptions
            // Check if they have any subscriptions at all (expired/cancelled)
            const hasAnySubscriptions = adminRoles.some(ur =>
                ur.organizations.organization_subscriptions &&
                ur.organizations.organization_subscriptions.length > 0
            );

            if (hasAnySubscriptions) {
                // User is admin with expired/cancelled subscriptions - show renewal flow
                const primaryOrg = adminRoles[0].organizations;
                return res.json({
                    success: true,
                    data: {
                        status: 'needs_renewal',
                        message: 'User is admin with expired subscriptions. Show renewal flow.',
                        organization_id: primaryOrg.id,
                        organization_name: primaryOrg.name,
                        is_admin: true
                    }
                });
            } else {
                // User is admin but organization has no subscriptions - show new user flow
                return res.json({
                    success: true,
                    data: {
                        status: 'new_user',
                        message: 'User is admin but organization has no subscriptions. Show new subscription flow.',
                        organization_id: adminRoles[0].organizations.id,
                        is_admin: true
                    }
                });
            }
        }

        // Case 5: Fallback - if we get here, something is unusual
        if (hasActiveSubscriptions) {
            // User has subscriptions but we couldn't determine proper organization access
            logWarn('SubscriptionRoutes', 'User has subscriptions but unclear organization status', {
                userId: req.user.id,
                subscriptionCount: userSubscriptions.length,
                hasRoles: userRoles ? userRoles.length : 0,
                hasOwnedOrgs: ownedOrganizations ? ownedOrganizations.length : 0
            });
            
            return res.json({
                success: true,
                data: {
                    status: 'needs_organization_access',
                    message: 'User has paid subscriptions but unclear organization access. Contact support.',
                    organization_id: null,
                    is_admin: false,
                    active_subscriptions: userSubscriptions.map(s => ({
                        service_type: s.metadata?.service_type,
                        plan_tier: s.metadata?.plan_tier,
                        subscription_id: s.id
                    }))
                }
            });
        }

        // Final fallback - treat as new user
        return res.json({
            success: true,
            data: {
                status: 'new_user',
                message: 'Unable to determine user status. Show new subscription flow.',
                organization_id: null,
                is_admin: false
            }
        });

    } catch (error) {
        logError('SubscriptionRoutes', 'Error checking subscription status', {
            userId: req.user.id,
            error: error.message
        });
        res.status(500).json({
            success: false,
            error: 'Failed to check subscription status',
            message: error.message
        });
    }
});

/**
 * GET /api/subscriptions/my
 * Get user's subscriptions
 */
router.get('/my', authenticateToken, async (req, res) => {
    try {
        const { status } = req.query;
        
        logInfo('SubscriptionRoutes', 'Getting user subscriptions', { 
            userId: req.user.id, 
            status 
        });

        const subscriptions = await SubscriptionService.getUserSubscriptions(req.user.id, status);

        res.json({
            success: true,
            data: subscriptions
        });
    } catch (error) {
        logError('SubscriptionRoutes', 'Error getting user subscriptions', { 
            userId: req.user.id, 
            error: error.message 
        });
        res.status(500).json({
            success: false,
            error: 'Failed to get user subscriptions',
            message: error.message
        });
    }
});

/**
 * GET /api/subscriptions/:id/usage
 * Get subscription usage summary
 */
router.get('/:id/usage', authenticateToken, async (req, res) => {
    try {
        const { id } = req.params;
        
        logInfo('SubscriptionRoutes', 'Getting subscription usage', { 
            userId: req.user.id, 
            subscriptionId: id 
        });

        // Verify user owns this subscription
        const userSubscriptions = await SubscriptionService.getUserSubscriptions(req.user.id);
        const subscription = userSubscriptions.find(sub => sub.id === id);
        
        if (!subscription) {
            return res.status(404).json({
                success: false,
                error: 'Subscription not found'
            });
        }

        const usage = await SubscriptionService.getSubscriptionUsageSummary(id);

        res.json({
            success: true,
            data: usage
        });
    } catch (error) {
        logError('SubscriptionRoutes', 'Error getting subscription usage', { 
            userId: req.user.id, 
            subscriptionId: req.params.id,
            error: error.message 
        });
        res.status(500).json({
            success: false,
            error: 'Failed to get subscription usage',
            message: error.message
        });
    }
});

/**
 * PUT /api/subscriptions/:stripe_subscription_id/status
 * Update subscription status (for Stripe webhooks)
 */
router.put('/:stripe_subscription_id/status', requireSystemAdmin, async (req, res) => {
    try {
        const { stripe_subscription_id } = req.params;
        const { status, metadata = {} } = req.body;
        
        if (!status) {
            return res.status(400).json({
                success: false,
                error: 'Status is required'
            });
        }

        logInfo('SubscriptionRoutes', 'Updating subscription status via webhook', { 
            stripeSubscriptionId: stripe_subscription_id, 
            status,
            userId: req.user?.id
        });

        const subscription = await SubscriptionService.updateSubscriptionStatus(
            stripe_subscription_id,
            status,
            metadata
        );

        res.json({
            success: true,
            data: subscription
        });
    } catch (error) {
        logError('SubscriptionRoutes', 'Error updating subscription status', { 
            stripeSubscriptionId: req.params.stripe_subscription_id,
            error: error.message 
        });
        res.status(500).json({
            success: false,
            error: 'Failed to update subscription status',
            message: error.message
        });
    }
});

/**
 * POST /api/subscriptions/process-renewals
 * Process monthly subscription renewals (admin only)
 */
router.post('/process-renewals', requireSystemAdmin, async (req, res) => {
    try {
        logInfo('SubscriptionRoutes', 'Processing monthly renewals', { 
            userId: req.user.id 
        });

        await SubscriptionService.processMonthlyRenewals();

        res.json({
            success: true,
            message: 'Monthly renewals processed successfully'
        });
    } catch (error) {
        logError('SubscriptionRoutes', 'Error processing monthly renewals', { 
            userId: req.user.id,
            error: error.message 
        });
        res.status(500).json({
            success: false,
            error: 'Failed to process monthly renewals',
            message: error.message
        });
    }
});

/**
 * POST /api/subscriptions/:id/reload-balance
 * Manually reload subscription balance (admin only)
 */
router.post('/:id/reload-balance', requireSystemAdmin, async (req, res) => {
    try {
        const { id } = req.params;
        
        logInfo('SubscriptionRoutes', 'Manually reloading subscription balance', { 
            userId: req.user.id, 
            subscriptionId: id 
        });

        await SubscriptionService.loadSubscriptionBalance(id);

        res.json({
            success: true,
            message: 'Subscription balance reloaded successfully'
        });
    } catch (error) {
        logError('SubscriptionRoutes', 'Error reloading subscription balance', { 
            userId: req.user.id,
            subscriptionId: req.params.id,
            error: error.message 
        });
        res.status(500).json({
            success: false,
            error: 'Failed to reload subscription balance',
            message: error.message
        });
    }
});

/**
 * GET /api/subscriptions/allowance/:service_type
 * Check call allowance for a service type
 */
router.get('/allowance/:service_type', authenticateToken, async (req, res) => {
    try {
        const { service_type } = req.params;
        
        if (!['receptionist', 'inbound', 'outbound'].includes(service_type)) {
            return res.status(400).json({
                success: false,
                error: 'Invalid service type. Must be receptionist or outbound'
            });
        }

        logInfo('SubscriptionRoutes', 'Checking call allowance', {
            userId: req.user.id,
            serviceType: service_type
        });

        const allowance = await SubscriptionService.checkCallAllowance(req.user.id, service_type);

        res.json({
            success: true,
            data: allowance
        });
    } catch (error) {
        logError('SubscriptionRoutes', 'Error checking call allowance', {
            userId: req.user.id,
            serviceType: req.params.service_type,
            error: error.message
        });
        res.status(500).json({
            success: false,
            error: 'Failed to check call allowance',
            message: error.message
        });
    }
});

/**
 * POST /api/subscriptions/track-usage
 * Track call usage for a subscription (legacy - simple counting)
 */
router.post('/track-usage', authenticateToken, async (req, res) => {
    try {
        const { service_type, call_count = 1, call_cost } = req.body;
        
        if (!['receptionist', 'inbound', 'outbound'].includes(service_type)) {
            return res.status(400).json({
                success: false,
                error: 'Invalid service type. Must be receptionist or outbound'
            });
        }

        logInfo('SubscriptionRoutes', 'Tracking call usage', {
            userId: req.user.id,
            serviceType: service_type,
            callCount: call_count,
            callCost: call_cost
        });

        await SubscriptionService.trackCallUsage(
            req.user.id,
            service_type,
            call_count,
            call_cost
        );

        res.json({
            success: true,
            data: { tracked: true }
        });
    } catch (error) {
        logError('SubscriptionRoutes', 'Error tracking call usage', {
            userId: req.user.id,
            error: error.message
        });
        res.status(500).json({
            success: false,
            error: 'Failed to track call usage',
            message: error.message
        });
    }
});

/**
 * POST /api/subscriptions/process-call-billing
 * Process intelligent call billing with transcript analysis
 */
router.post('/process-call-billing', authenticateToken, async (req, res) => {
    try {
        const {
            call_id,
            organization_id,
            service_type,
            transcript,
            call_duration
        } = req.body;

        if (!call_id || !service_type || !transcript || call_duration === undefined) {
            return res.status(400).json({
                success: false,
                error: 'call_id, service_type, transcript, and call_duration are required'
            });
        }

        if (!['receptionist', 'inbound', 'outbound'].includes(service_type)) {
            return res.status(400).json({
                success: false,
                error: 'Invalid service type. Must be receptionist or outbound'
            });
        }

        logInfo('SubscriptionRoutes', 'Processing intelligent call billing', {
            userId: req.user.id,
            callId: call_id,
            serviceType: service_type,
            duration: call_duration
        });

        const result = await SubscriptionService.processCallBilling({
            call_id,
            user_id: req.user.id,
            organization_id,
            service_type,
            transcript,
            call_duration
        });

        res.json({
            success: true,
            data: result
        });
    } catch (error) {
        logError('SubscriptionRoutes', 'Error processing call billing', {
            userId: req.user.id,
            error: error.message
        });
        res.status(500).json({
            success: false,
            error: 'Failed to process call billing',
            message: error.message
        });
    }
});

/**
 * POST /api/subscriptions/validate-call-allowance
 * Validate if user can make a call before initiating
 */
router.post('/validate-call-allowance', authenticateToken, async (req, res) => {
    try {
        const { service_type } = req.body;

        if (!['receptionist', 'inbound', 'outbound'].includes(service_type)) {
            return res.status(400).json({
                success: false,
                error: 'Invalid service type. Must be receptionist or outbound'
            });
        }

        logInfo('SubscriptionRoutes', 'Validating call allowance', {
            userId: req.user.id,
            serviceType: service_type
        });

        const validation = await SubscriptionService.validateCallAllowance(req.user.id, service_type);

        res.json({
            success: true,
            data: validation
        });
    } catch (error) {
        logError('SubscriptionRoutes', 'Error validating call allowance', {
            userId: req.user.id,
            serviceType: req.body.service_type,
            error: error.message
        });
        res.status(500).json({
            success: false,
            error: 'Failed to validate call allowance',
            message: error.message
        });
    }
});

/**
 * POST /api/subscriptions/webhook
 * Handle Stripe webhooks for subscription events
 */
router.post('/webhook', express.raw({ type: 'application/json' }), async (req, res) => {
    const sig = req.headers['stripe-signature'];
    const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;

    try {
        if (!webhookSecret) {
            logError('SubscriptionRoutes', 'Stripe webhook secret not configured');
            return res.status(400).json({ error: 'Webhook secret not configured' });
        }

        // Verify webhook signature
        const event = stripe.webhooks.constructEvent(req.body, sig, webhookSecret);
        
        logInfo('SubscriptionRoutes', 'Processing Stripe webhook', {
            type: event.type,
            id: event.id
        });

        // Handle the event
        await SubscriptionService.handleStripeWebhook(event);

        res.json({ received: true });
    } catch (error) {
        if (error.type === 'StripeSignatureVerificationError') {
            logError('SubscriptionRoutes', 'Invalid Stripe webhook signature', { error: error.message });
            return res.status(400).json({ error: 'Invalid signature' });
        }

        logError('SubscriptionRoutes', 'Error processing Stripe webhook', { error: error.message });
        res.status(500).json({
            success: false,
            error: 'Failed to process webhook',
            message: error.message
        });
    }
});

/**
 * GET /api/subscriptions/:id/details
 * Get detailed subscription information including Stripe data
 */
router.get('/:id/details', authenticateToken, async (req, res) => {
    try {
        const { id } = req.params;
        
        // Verify user owns this subscription
        const userSubscriptions = await SubscriptionService.getUserSubscriptions(req.user.id);
        const subscription = userSubscriptions.find(sub => sub.id === id);
        
        if (!subscription) {
            return res.status(404).json({
                success: false,
                error: 'Subscription not found'
            });
        }

        // Get additional Stripe details if available
        let stripeSubscription = null;
        if (subscription.stripe_subscription_id) {
            try {
                stripeSubscription = await stripe.subscriptions.retrieve(subscription.stripe_subscription_id);
            } catch (stripeError) {
                logWarn('SubscriptionRoutes', 'Could not retrieve Stripe subscription details', {
                    stripeSubscriptionId: subscription.stripe_subscription_id,
                    error: stripeError.message
                });
            }
        }

        res.json({
            success: true,
            data: {
                subscription,
                stripe_details: stripeSubscription
            }
        });
    } catch (error) {
        logError('SubscriptionRoutes', 'Error getting subscription details', {
            userId: req.user.id,
            subscriptionId: req.params.id,
            error: error.message
        });
        res.status(500).json({
            success: false,
            error: 'Failed to get subscription details',
            message: error.message
        });
    }
});

/**
 * PUT /api/subscriptions/:id/cancel
 * Cancel a subscription (enhanced version with Stripe integration)
 */
router.put('/:id/cancel', authenticateToken, async (req, res) => {
    try {
        const { id } = req.params;
        const { cancel_at_period_end = true } = req.body;
        
        logInfo('SubscriptionRoutes', 'Cancelling subscription', {
            userId: req.user.id,
            subscriptionId: id,
            cancelAtPeriodEnd: cancel_at_period_end
        });

        // Verify user owns this subscription
        const userSubscriptions = await SubscriptionService.getUserSubscriptions(req.user.id);
        const subscription = userSubscriptions.find(sub => sub.id === id);
        
        if (!subscription) {
            return res.status(404).json({
                success: false,
                error: 'Subscription not found'
            });
        }

        // If it has Stripe integration, cancel in Stripe
        if (subscription.stripe_subscription_id) {
            const stripeSubscription = await stripe.subscriptions.update(subscription.stripe_subscription_id, {
                cancel_at_period_end
            });

            res.json({
                success: true,
                data: {
                    cancelled: true,
                    cancel_at_period_end: stripeSubscription.cancel_at_period_end,
                    current_period_end: new Date(stripeSubscription.current_period_end * 1000).toISOString()
                }
            });
        } else {
            // Legacy cancellation
            const updatedSubscription = await SubscriptionService.cancelSubscription(id, cancel_at_period_end);
            res.json({
                success: true,
                data: updatedSubscription
            });
        }
    } catch (error) {
        logError('SubscriptionRoutes', 'Error cancelling subscription', {
            userId: req.user.id,
            subscriptionId: req.params.id,
            error: error.message
        });
        res.status(500).json({
            success: false,
            error: 'Failed to cancel subscription',
            message: error.message
        });
    }
});

/**
 * POST /api/subscriptions/enterprise-interest
 * Submit enterprise interest form for sales follow-up
 */
router.post('/enterprise-interest', authenticateToken, async (req, res) => {
    try {
        const { 
            organizationName, 
            contactName, 
            email, 
            phone, 
            companySize, 
            expectedCallVolume, 
            useCase, 
            additionalNotes 
        } = req.body;
        
        if (!organizationName || !contactName || !email || !companySize || !expectedCallVolume || !useCase) {
            return res.status(400).json({
                success: false,
                error: 'Missing required fields: organizationName, contactName, email, companySize, expectedCallVolume, useCase'
            });
        }

        logInfo('SubscriptionRoutes', 'Enterprise interest submission received', {
            userId: req.user.id,
            organizationName,
            contactName,
            email,
            companySize,
            expectedCallVolume,
            useCase
        });

        const result = await SubscriptionService.submitEnterpriseInterest({
            user_id: req.user.id,
            organization_name: organizationName,
            contact_name: contactName,
            email,
            phone: phone || null,
            company_size: companySize,
            expected_call_volume: expectedCallVolume,
            use_case: useCase,
            additional_notes: additionalNotes || null
        });

        res.json({
            success: true,
            data: result,
            message: 'Thank you for your interest! Our enterprise team will contact you within 24-48 hours.'
        });
    } catch (error) {
        logError('SubscriptionRoutes', 'Error submitting enterprise interest', {
            userId: req.user.id,
            error: error.message
        });
        res.status(500).json({
            success: false,
            error: 'Failed to submit enterprise interest',
            message: error.message
        });
    }
});

/**
 * GET /api/subscriptions/did-pricing/:organizationId
 * Get DID pricing info for subscription organizations
 * Shows first-number-free eligibility and pricing breakdown
 */
router.get('/did-pricing/:organizationId', authenticateToken, async (req, res) => {
    try {
        const { organizationId } = req.params;
        const { count } = req.query;
        const numberOfDIDs = parseInt(count) || 1;

        // Verify user is a member of this organization
        const isMember = await verifyOrgMembership(req.user.id, organizationId);
        if (!isMember && req.user.system_role !== 'master_admin') {
            logWarn('SubscriptionRoutes', 'Unauthorized DID pricing access attempt', {
                userId: req.user.id,
                organizationId
            });
            return res.status(403).json({
                success: false,
                error: 'Access denied: you are not a member of this organization'
            });
        }

        logInfo('SubscriptionRoutes', 'Getting DID pricing', { 
            userId: req.user.id, 
            organizationId,
            numberOfDIDs
        });

        const billingService = new BillingService();
        const pricing = await billingService.getSubscriptionDIDPricing(organizationId, numberOfDIDs);

        res.json({
            success: true,
            data: pricing
        });
    } catch (error) {
        logError('SubscriptionRoutes', 'Error getting DID pricing', { 
            error: error.message,
            organizationId: req.params.organizationId
        });
        res.status(500).json({
            success: false,
            error: 'Failed to get DID pricing',
            message: error.message
        });
    }
});

/**
 * POST /api/subscriptions/charge-did-upfront
 * Charge subscription organization upfront for DID provisioning
 * First number is free, subsequent numbers cost $1.50/month
 */
router.post('/charge-did-upfront', authenticateToken, async (req, res) => {
    try {
        const { organization_id, number_of_dids } = req.body;

        if (!organization_id) {
            return res.status(400).json({
                success: false,
                error: 'organization_id is required'
            });
        }

        // Verify user is a member of this organization
        const isMember = await verifyOrgMembership(req.user.id, organization_id);
        if (!isMember && req.user.system_role !== 'master_admin') {
            logWarn('SubscriptionRoutes', 'Unauthorized DID charge attempt', {
                userId: req.user.id,
                organizationId: organization_id
            });
            return res.status(403).json({
                success: false,
                error: 'Access denied: you are not a member of this organization'
            });
        }

        const numberOfDIDs = parseInt(number_of_dids) || 1;

        logInfo('SubscriptionRoutes', 'Charging DID upfront', { 
            userId: req.user.id, 
            organizationId: organization_id,
            numberOfDIDs
        });

        const billingService = new BillingService();
        const result = await billingService.chargeSubscriptionDIDUpfront(organization_id, numberOfDIDs);

        if (result.success) {
            res.json({
                success: true,
                data: result
            });
        } else {
            res.status(402).json({
                success: false,
                error: result.error,
                requiresPaymentMethod: result.requiresPaymentMethod
            });
        }
    } catch (error) {
        logError('SubscriptionRoutes', 'Error charging DID upfront', { 
            error: error.message,
            organizationId: req.body.organization_id
        });
        res.status(500).json({
            success: false,
            error: 'Failed to process DID charge',
            message: error.message
        });
    }
});

export default router;