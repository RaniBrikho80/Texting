import { createClient } from '@supabase/supabase-js';
import Stripe from 'stripe';
import { logInfo, logError, logWarn } from '../../../../logger.js';
import { analyzeInboundCallLegitimacy, analyzeOutboundCallType } from '../../analytics/services/ai-transcript-analyzer.js';
import organizationQuotaManagerService from './OrganizationQuotaManagerService.js';
import TwilioProvisioningService from '../../organizations/services/TwilioProvisioningService.js';

// Initialize Stripe with environment variable or fallback to sandbox key
const stripe = new Stripe(process.env.STRIPE_SECRET_KEY || 'sk_test_51RbRmKC4Buinh5QdFC0zvAhCuN2HAknfgkwTT6P0yvRTQuotjxsRTWqQLXN0GY7n2qXHhvj8cNhh7COZ7sAUjdC000uNJHYHiW');

// Validate required environment variables
const supabaseUrl = process.env.SUPABASE_URL;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!supabaseUrl || !serviceRoleKey) {
    throw new Error('SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set in environment variables');
}

// Initialize Supabase client with service role key for backend operations
const supabase = createClient(
    supabaseUrl,
    serviceRoleKey,
    {
        auth: {
            autoRefreshToken: false,
            persistSession: false
        }
    }
);

class SubscriptionService {
    /**
     * Get Supabase client instance
     */
    getSupabaseClient() {
        return supabase;
    }

    /**
     * Check if user is master admin (bypasses all subscription requirements)
     */
    isMasterAdmin(user) {
        return user && user.system_role === 'master_admin';
    }

    /**
     * Get all available subscription plans
     */
    async getAvailablePlans(serviceType = null) {
        try {
            logInfo('SubscriptionService', 'Fetching available subscription plans', { serviceType });

            let query = supabase
                .from('subscription_plans')
                .select('*')
                .eq('is_active', true)
                .order('service_type')
                .order('monthly_price_cents');

            if (serviceType) {
                query = query.eq('service_type', serviceType);
            }

            const { data: plans, error } = await query;

            if (error) {
                logError('SubscriptionService', 'Error fetching subscription plans', { error: error.message });
                throw new Error(`Failed to fetch subscription plans: ${error.message}`);
            }

            // Filter out Custom Agents plans (inbound service_type) as they're disabled
            const activePlans = plans?.filter(plan => plan.service_type !== 'inbound') || [];

            logInfo('SubscriptionService', 'Successfully fetched subscription plans', {
                planCount: activePlans.length,
                serviceType
            });
            
            return activePlans;
        } catch (error) {
            logError('SubscriptionService', 'Error in getAvailablePlans', { error: error.message });
            throw error;
        }
    }

    /**
     * Get subscription plan by ID
     */
    async getPlanById(planId) {
        try {
            const { data: plan, error } = await supabase
                .from('subscription_plans')
                .select('*')
                .eq('id', planId)
                .eq('is_active', true)
                .single();

            if (error) {
                if (error.code === 'PGRST116') {
                    return null; // Plan not found
                }
                throw new Error(`Failed to fetch subscription plan: ${error.message}`);
            }

            // Don't allow Custom Agents plans
            if (plan && plan.service_type === 'inbound') {
                return null;
            }

            return plan;
        } catch (error) {
            logError('SubscriptionService', 'Error in getPlanById', { planId, error: error.message });
            throw error;
        }
    }

    /**
     * Create a new subscription with Stripe integration
     */
    async createSubscriptionWithStripe(userId, planId, organizationId = null) {
        try {
            logInfo('SubscriptionService', 'Creating new subscription with Stripe', {
                userId,
                planId,
                organizationId
            });

            // Get the plan details including Stripe price ID
            const plan = await this.getPlanById(planId);
            if (!plan || !plan.stripe_price_id) {
                throw new Error('Invalid plan or missing Stripe integration');
            }

            // Get user details
            const { data: user, error: userError } = await supabase
                .from('users')
                .select('id, email, full_name')
                .eq('id', userId)
                .single();

            if (userError || !user) {
                throw new Error('User not found');
            }

            // Get or create organization if organizationId provided
            let organization = null;
            if (organizationId) {
                const { data: org, error: orgError } = await supabase
                    .from('organizations')
                    .select('id, name, stripe_customer_id')
                    .eq('id', organizationId)
                    .single();

                if (orgError) {
                    throw new Error('Organization not found');
                }
                organization = org;
            }

            // Create or get Stripe customer
            let stripeCustomerId = organization?.stripe_customer_id;
            
            if (!stripeCustomerId) {
                const customer = await stripe.customers.create({
                    email: user.email,
                    name: user.full_name,
                    metadata: {
                        user_id: userId,
                        organization_id: organizationId || 'pending'
                    }
                });
                stripeCustomerId = customer.id;

                // Update organization with Stripe customer ID if organization exists
                if (organization) {
                    await supabase
                        .from('organizations')
                        .update({ stripe_customer_id: stripeCustomerId })
                        .eq('id', organizationId);
                }
            }

            // Create Stripe subscription
            const stripeSubscription = await stripe.subscriptions.create({
                customer: stripeCustomerId,
                items: [{ price: plan.stripe_price_id }],
                metadata: {
                    user_id: userId,
                    plan_id: planId,
                    organization_id: organizationId || 'pending',
                    plan_name: plan.name,
                    service_type: plan.service_type
                },
                expand: ['latest_invoice.payment_intent']
            });

            // Create subscription record directly in organization_subscriptions
            // (No longer using user_subscriptions for org billing - that table is for future consumer subscriptions)
            if (!organizationId) {
                // Rollback Stripe subscription if no organization
                await stripe.subscriptions.cancel(stripeSubscription.id);
                throw new Error('Organization ID is required for subscription creation');
            }

            const orgSubscriptionData = {
                organization_id: organizationId,
                subscription_plan_id: planId,
                status: stripeSubscription.status,
                stripe_subscription_id: stripeSubscription.id,
                stripe_customer_id: stripeCustomerId,
                current_period_start: new Date(stripeSubscription.current_period_start * 1000).toISOString(),
                current_period_end: new Date(stripeSubscription.current_period_end * 1000).toISOString(),
                calls_used_this_period: 0,
                is_primary: true,
                metadata: {
                    plan_name: plan.name,
                    service_type: plan.service_type,
                    call_limits: plan.metadata?.call_limits || {}
                }
            };

            const { data: subscription, error } = await supabase
                .from('organization_subscriptions')
                .insert(orgSubscriptionData)
                .select('*')
                .single();

            if (error) {
                // Rollback Stripe subscription if DB insert fails
                await stripe.subscriptions.cancel(stripeSubscription.id);
                logError('SubscriptionService', 'Error creating subscription record', { error: error.message });
                throw new Error(`Failed to create subscription: ${error.message}`);
            }

            logInfo('SubscriptionService', 'Successfully created subscription with Stripe', {
                subscriptionId: subscription.id,
                stripeSubscriptionId: stripeSubscription.id
            });

            return {
                subscription,
                stripe_subscription: stripeSubscription,
                client_secret: stripeSubscription.latest_invoice?.payment_intent?.client_secret,
                requires_action: stripeSubscription.latest_invoice?.payment_intent?.status === 'requires_action'
            };

        } catch (error) {
            logError('SubscriptionService', 'Error in createSubscriptionWithStripe', {
                userId,
                planId,
                error: error.message
            });
            throw error;
        }
    }

    /**
     * Create a new subscription with organization creation (Frontend API)
     * This method handles the frontend subscription flow that creates an organization automatically
     * Supports trial_days for promotional code free trials
     */
    async createSubscriptionWithOrganization({ user_id, service_type, plan_tier, billing_cycle, payment_method_id, trial_days = null, promo_code_id = null }) {
        try {
            logInfo('SubscriptionService', 'Creating subscription with organization for new user', {
                userId: user_id,
                serviceType: service_type,
                planTier: plan_tier,
                billingCycle: billing_cycle,
                trialDays: trial_days,
                hasPromoCode: !!promo_code_id
            });

            // Find the plan based on service type, tier, and billing cycle
            const { data: plans, error: planError } = await supabase
                .from('subscription_plans')
                .select('*')
                .eq('service_type', service_type)
                .eq('is_active', true);

            if (planError) {
                throw new Error(`Failed to fetch plans: ${planError.message}`);
            }

            // Find the matching plan for tier and billing cycle
            const plan = plans?.find(p => {
                const tierMatches = p.name.toLowerCase().includes(plan_tier.toLowerCase());
                const cycleMatches = billing_cycle === 'annual' ?
                    p.name.toLowerCase().includes('annual') :
                    !p.name.toLowerCase().includes('annual');
                return tierMatches && cycleMatches;
            });

            if (!plan || !plan.stripe_price_id) {
                throw new Error(`No matching plan found for ${service_type} ${plan_tier} ${billing_cycle}`);
            }

            logInfo('SubscriptionService', 'Found matching plan', {
                planId: plan.id,
                planName: plan.name,
                stripePriceId: plan.stripe_price_id
            });

            // Get user details
            const { data: user, error: userError } = await supabase
                .from('users')
                .select('id, email, full_name')
                .eq('id', user_id)
                .single();

            if (userError || !user) {
                throw new Error('User not found');
            }

            // === STEP 1: CREATE STRIPE CUSTOMER FIRST ===
            // This must happen before org creation so we have stripe_customer_id available
            logInfo('SubscriptionService', 'Creating Stripe customer first', {
                userId: user_id,
                email: user.email
            });

            const stripeCustomer = await stripe.customers.create({
                email: user.email,
                name: user.full_name,
                metadata: {
                    user_id: user_id
                }
            });

            logInfo('SubscriptionService', 'Created Stripe customer', {
                stripeCustomerId: stripeCustomer.id
            });

            // === STEP 2: ATTACH AND VALIDATE PAYMENT METHOD ===
            if (payment_method_id) {
                try {
                    await stripe.paymentMethods.attach(payment_method_id, {
                        customer: stripeCustomer.id,
                    });

                    // Set as default payment method
                    await stripe.customers.update(stripeCustomer.id, {
                        invoice_settings: {
                            default_payment_method: payment_method_id,
                        },
                    });

                    logInfo('SubscriptionService', 'Payment method attached successfully', {
                        stripeCustomerId: stripeCustomer.id
                    });
                } catch (paymentMethodError) {
                    logError('SubscriptionService', 'Error attaching payment method', {
                        error: paymentMethodError.message,
                        paymentMethodId: payment_method_id,
                        customerId: stripeCustomer.id
                    });
                    
                    // Cleanup: Delete the Stripe customer
                    try {
                        await stripe.customers.del(stripeCustomer.id);
                    } catch (cleanupError) {
                        logError('SubscriptionService', 'Error during Stripe customer cleanup', {
                            error: cleanupError.message
                        });
                    }
                    
                    throw new Error(`Invalid payment method: ${paymentMethodError.message}`);
                }
            }

            // === STEP 3: CREATE STRIPE SUBSCRIPTION ===
            // Build Stripe subscription options
            const subscriptionOptions = {
                customer: stripeCustomer.id,
                items: [{ price: plan.stripe_price_id }],
                metadata: {
                    user_id: user_id,
                    plan_id: plan.id,
                    plan_name: plan.name,
                    service_type: service_type,
                    plan_tier: plan_tier,
                    billing_cycle: billing_cycle,
                    promo_code_id: promo_code_id || undefined
                },
                expand: ['latest_invoice.payment_intent']
            };

            // Add payment method if provided
            if (payment_method_id) {
                subscriptionOptions.default_payment_method = payment_method_id;
            }

            // Add trial period if promo code provides one
            if (trial_days && trial_days > 0) {
                subscriptionOptions.trial_period_days = trial_days;
                logInfo('SubscriptionService', 'Creating subscription with trial period', {
                    trialDays: trial_days
                });
            }

            // Create Stripe subscription
            let stripeSubscription;
            try {
                stripeSubscription = await stripe.subscriptions.create(subscriptionOptions);
                logInfo('SubscriptionService', 'Created Stripe subscription', {
                    stripeSubscriptionId: stripeSubscription.id,
                    status: stripeSubscription.status
                });
            } catch (stripeSubError) {
                logError('SubscriptionService', 'Error creating Stripe subscription', {
                    error: stripeSubError.message
                });
                
                // Cleanup: Delete the Stripe customer
                try {
                    await stripe.customers.del(stripeCustomer.id);
                } catch (cleanupError) {
                    logError('SubscriptionService', 'Error during Stripe cleanup after subscription failure', {
                        error: cleanupError.message
                    });
                }
                
                throw new Error(`Failed to create subscription: ${stripeSubError.message}`);
            }

            // === STEP 4: NOW CREATE ORGANIZATION (after Stripe is confirmed) ===
            // Create organization for the user with unique name handling
            const baseName = `${user.full_name || user.email}'s Organization`;
            let orgName = baseName;
            let organization = null;
            let orgError = null;
            let attemptCount = 0;
            const maxAttempts = 50;

            // Try to create organization with unique name
            while (!organization && attemptCount < maxAttempts) {
                const { data: org, error: err } = await supabase
                    .from('organizations')
                    .insert({
                        name: orgName,
                        owner_user_id: user_id,
                        industry: 'general',
                        status: 'active', // Self-service subscriptions are auto-approved (skip pending_approval)
                        setup_completed: false, // Start as false - wizard will set to true on completion
                        billing_model: 'subscription', // Mark as subscription-based (first DID is free, no balance billing)
                        organization_type: 'business',
                        max_users: 50,
                        autodialer_is_active: false,
                        autodialer_dial_rate: 1.0,
                        autodialer_max_concurrent_calls: 5,
                        stripe_customer_id: stripeCustomer.id // Set Stripe ID during creation
                    })
                    .select('*')
                    .single();

                if (err && err.code === '23505' && err.message.includes('organizations_name_key')) {
                    // Duplicate name constraint violation, try with incremented name
                    attemptCount++;
                    orgName = `${baseName} (${attemptCount})`;
                    logInfo('SubscriptionService', 'Organization name collision, trying new name', {
                        originalName: baseName,
                        newName: orgName,
                        attempt: attemptCount
                    });
                } else if (err) {
                    // Other error, break the loop
                    orgError = err;
                    break;
                } else {
                    // Success
                    organization = org;
                }
            }

            if (!organization) {
                const errorMessage = orgError ? orgError.message : 'Failed to create unique organization name after multiple attempts';
                logError('SubscriptionService', 'Error creating organization', { error: errorMessage });
                
                // Cleanup: Cancel Stripe subscription and delete customer
                try {
                    await stripe.subscriptions.cancel(stripeSubscription.id);
                    await stripe.customers.del(stripeCustomer.id);
                } catch (cleanupError) {
                    logError('SubscriptionService', 'Error during cleanup after org creation failure', {
                        error: cleanupError.message
                    });
                }
                
                throw new Error(`Failed to create organization: ${errorMessage}`);
            }

            logInfo('SubscriptionService', 'Created subscription organization with active status', {
                organizationId: organization.id,
                organizationName: organization.name,
                status: organization.status,
                billingModel: organization.billing_model,
                setupCompleted: organization.setup_completed
            });

            // Update Stripe subscription metadata with organization_id
            try {
                await stripe.subscriptions.update(stripeSubscription.id, {
                    metadata: {
                        ...stripeSubscription.metadata,
                        organization_id: organization.id
                    }
                });
            } catch (metadataError) {
                logWarn('SubscriptionService', 'Failed to update Stripe subscription metadata with org ID', {
                    error: metadataError.message
                });
            }

            // === STEP 5: CREATE ORGANIZATION_SUBSCRIPTIONS RECORD ===
            // Create subscription record directly in organization_subscriptions
            // (No longer using user_subscriptions for org billing - that table is for future consumer subscriptions)
            const subscriptionMetadata = {
                plan_name: plan.name,
                service_type: service_type,
                plan_tier: plan_tier,
                billing_cycle: billing_cycle,
                call_limits: plan.metadata?.call_limits || {}
            };

            // Add trial info to metadata if applicable
            if (trial_days && stripeSubscription.trial_end) {
                subscriptionMetadata.trial_info = {
                    trial_days: trial_days,
                    trial_start: new Date().toISOString(),
                    trial_end: new Date(stripeSubscription.trial_end * 1000).toISOString(),
                    promo_code_id: promo_code_id || null
                };
            }

            const orgSubscriptionData = {
                organization_id: organization.id,
                subscription_plan_id: plan.id,
                status: stripeSubscription.status, // Will be 'trialing' if trial period is set
                stripe_subscription_id: stripeSubscription.id,
                stripe_customer_id: stripeCustomer.id,
                current_period_start: new Date(stripeSubscription.current_period_start * 1000).toISOString(),
                current_period_end: new Date(stripeSubscription.current_period_end * 1000).toISOString(),
                calls_used_this_period: 0,
                is_primary: true,
                metadata: subscriptionMetadata
            };

            const { data: subscription, error: subError } = await supabase
                .from('organization_subscriptions')
                .insert(orgSubscriptionData)
                .select('*')
                .single();

            if (subError) {
                // Rollback: Cancel Stripe subscription and delete organization
                try {
                    await stripe.subscriptions.cancel(stripeSubscription.id);
                    await supabase.from('organizations').delete().eq('id', organization.id);
                } catch (rollbackError) {
                    logError('SubscriptionService', 'Error during rollback', { error: rollbackError.message });
                }
                
                logError('SubscriptionService', 'Error creating subscription record', { error: subError.message });
                throw new Error(`Failed to create subscription: ${subError.message}`);
            }

            // === STEP 6: ASSIGN USER ADMIN ROLE ===
            // Make user an admin of the organization - THIS IS CRITICAL for onboarding to work
            // Note: The role slug is 'organization_admin', not 'admin'
            const { data: adminRoles, error: roleError } = await supabase
                .from('roles')
                .select('id')
                .eq('slug', 'organization_admin')
                .limit(1);

            const adminRole = adminRoles && adminRoles.length > 0 ? adminRoles[0] : null;

            if (roleError || !adminRole) {
                logError('SubscriptionService', 'CRITICAL: Failed to find organization_admin role', {
                    error: roleError?.message,
                    userId: user_id,
                    organizationId: organization.id
                });
                // Don't throw here - the admin role should exist, but proceed anyway
            }

            if (adminRole) {
                const { error: userRoleError } = await supabase
                    .from('user_roles')
                    .insert({
                        user_id: user_id,
                        organization_id: organization.id,
                        role_id: adminRole.id
                    });

                if (userRoleError) {
                    // This is critical - if user_roles insertion fails, onboarding will break
                    logError('SubscriptionService', 'CRITICAL: Failed to assign admin role to user', {
                        error: userRoleError.message,
                        userId: user_id,
                        organizationId: organization.id,
                        roleId: adminRole.id
                    });
                    // Rollback: Cancel subscription and delete organization
                    try {
                        await stripe.subscriptions.cancel(stripeSubscription.id);
                        await supabase.from('organization_subscriptions').delete().eq('id', subscription.id);
                        await supabase.from('organizations').delete().eq('id', organization.id);
                    } catch (rollbackError) {
                        logError('SubscriptionService', 'Error during user_roles rollback', { error: rollbackError.message });
                    }
                    throw new Error(`Failed to assign admin role: ${userRoleError.message}`);
                }

                logInfo('SubscriptionService', 'Successfully assigned admin role to user', {
                    userId: user_id,
                    organizationId: organization.id,
                    roleId: adminRole.id
                });
            }

            // Apply industry template (optional, can be done later)
            // For now, we'll just log that this could be done
            logInfo('SubscriptionService', 'Industry template application can be implemented here', {
                organizationId: organization.id,
                industry: organization.industry
            });

            // === PROVISION INITIAL QUOTA FOR RECEPTIONIST SUBSCRIPTIONS ===
            if (service_type === 'receptionist') {
                try {
                    const periodStart = new Date(stripeSubscription.current_period_start * 1000);
                    const periodEnd = new Date(stripeSubscription.current_period_end * 1000);
                    
                    logInfo('SubscriptionService', 'Provisioning initial receptionist quota', {
                        organizationId: organization.id,
                        planId: plan.id,
                        planTier: plan_tier,
                        callsIncluded: plan.monthly_calls_included,
                        periodStart: periodStart.toISOString(),
                        periodEnd: periodEnd.toISOString()
                    });

                    // Use the quota manager to create the initial quota record
                    const quotaResult = await organizationQuotaManagerService.provisionInitialQuota(
                        organization.id,
                        plan.id,
                        periodStart,
                        periodEnd
                    );

                    logInfo('SubscriptionService', 'Initial receptionist quota provisioned', {
                        organizationId: organization.id,
                        quotaId: quotaResult?.id,
                        callsIncluded: plan.monthly_calls_included
                    });
                } catch (quotaError) {
                    // Log error but don't fail subscription creation
                    // Quota will be auto-created on first call if missing
                    logWarn('SubscriptionService', 'Failed to provision initial quota, will be created on first call', {
                        organizationId: organization.id,
                        error: quotaError.message
                    });
                }
            }
            // === END QUOTA PROVISIONING ===

            // === STEP 7: PROVISION TWILIO RESOURCES (AFTER STRIPE IS CONFIRMED) ===
            // This happens at the end because Twilio provisioning may need stripe_customer_id for billing
            let twilioProvisioningResult = null;
            try {
                if (TwilioProvisioningService.isAvailable()) {
                    logInfo('SubscriptionService', 'Provisioning Twilio resources for new subscription organization', {
                        organizationId: organization.id,
                        organizationName: organization.name
                    });

                    twilioProvisioningResult = await TwilioProvisioningService.fullProvisionOrganization(
                        organization.id,
                        organization.name,
                        {
                            provisionPhoneNumber: true,
                            createBalance: true,
                            billingModel: 'subscription',
                            stripeCustomerId: stripeCustomer.id // Pass stripe customer ID for balance record
                        }
                    );

                    logInfo('SubscriptionService', 'Twilio provisioning completed for subscription organization', {
                        organizationId: organization.id,
                        twilioSuccess: !!twilioProvisioningResult.twilio?.success,
                        phoneNumber: twilioProvisioningResult.phoneNumber || 'none',
                        balanceCreated: twilioProvisioningResult.balance
                    });
                } else {
                    logWarn('SubscriptionService', 'Twilio provisioning service not available - organization will need manual Twilio setup', {
                        organizationId: organization.id
                    });
                }
            } catch (twilioError) {
                // Log error but don't fail subscription creation
                // Organization can still be used, but phone features will be limited
                logError('SubscriptionService', 'Failed to provision Twilio resources for subscription organization', {
                    organizationId: organization.id,
                    error: twilioError.message
                });
                // Continue - Twilio can be set up later via admin panel
            }
            // === END TWILIO PROVISIONING ===

            logInfo('SubscriptionService', 'Successfully created subscription with organization', {
                subscriptionId: subscription.id,
                stripeSubscriptionId: stripeSubscription.id,
                organizationId: organization.id
            });

            return {
                subscription,
                stripe_subscription: stripeSubscription,
                organization,
                client_secret: stripeSubscription.latest_invoice?.payment_intent?.client_secret,
                requires_action: stripeSubscription.latest_invoice?.payment_intent?.status === 'requires_action',
                twilio_provisioning: twilioProvisioningResult
            };

        } catch (error) {
            logError('SubscriptionService', 'Error in createSubscriptionWithOrganization', {
                userId: user_id,
                error: error.message
            });
            throw error;
        }
    }

    /**
     * Renew subscription for existing organization (Frontend API)
     * This method handles subscription renewal for existing organization admins
     */
    async renewOrganizationSubscription({ user_id, organization_id, service_type, plan_tier, billing_cycle, payment_method_id }) {
        try {
            logInfo('SubscriptionService', 'Renewing subscription for existing organization', {
                userId: user_id,
                organizationId: organization_id,
                serviceType: service_type,
                planTier: plan_tier,
                billingCycle: billing_cycle
            });

            // Find the plan based on service type, tier, and billing cycle
            const { data: plans, error: planError } = await supabase
                .from('subscription_plans')
                .select('*')
                .eq('service_type', service_type)
                .eq('is_active', true);

            if (planError) {
                throw new Error(`Failed to fetch plans: ${planError.message}`);
            }

            // Find the matching plan for tier and billing cycle
            const plan = plans?.find(p => {
                const tierMatches = p.name.toLowerCase().includes(plan_tier.toLowerCase());
                const cycleMatches = billing_cycle === 'annual' ?
                    p.name.toLowerCase().includes('annual') :
                    !p.name.toLowerCase().includes('annual');
                return tierMatches && cycleMatches;
            });

            if (!plan || !plan.stripe_price_id) {
                throw new Error(`No matching plan found for ${service_type} ${plan_tier} ${billing_cycle}`);
            }

            logInfo('SubscriptionService', 'Found matching plan for renewal', {
                planId: plan.id,
                planName: plan.name,
                stripePriceId: plan.stripe_price_id
            });

            // Get user details
            const { data: user, error: userError } = await supabase
                .from('users')
                .select('id, email, full_name')
                .eq('id', user_id)
                .single();

            if (userError || !user) {
                throw new Error('User not found');
            }

            // Get organization details
            const { data: organization, error: orgError } = await supabase
                .from('organizations')
                .select('id, name, stripe_customer_id')
                .eq('id', organization_id)
                .single();

            if (orgError || !organization) {
                throw new Error('Organization not found');
            }

            // Get or create Stripe customer for organization
            let stripeCustomerId = organization.stripe_customer_id;
            
            if (!stripeCustomerId) {
                const stripeCustomer = await stripe.customers.create({
                    email: user.email,
                    name: user.full_name,
                    metadata: {
                        user_id: user_id,
                        organization_id: organization_id,
                        organization_name: organization.name
                    }
                });
                stripeCustomerId = stripeCustomer.id;

                // Update organization with Stripe customer ID
                await supabase
                    .from('organizations')
                    .update({ stripe_customer_id: stripeCustomerId })
                    .eq('id', organization_id);
            }

            // Attach payment method to customer with error handling
            try {
                await stripe.paymentMethods.attach(payment_method_id, {
                    customer: stripeCustomerId,
                });

                // Set as default payment method
                await stripe.customers.update(stripeCustomerId, {
                    invoice_settings: {
                        default_payment_method: payment_method_id,
                    },
                });
            } catch (paymentMethodError) {
                logError('SubscriptionService', 'Error attaching payment method for renewal', {
                    error: paymentMethodError.message,
                    paymentMethodId: payment_method_id,
                    customerId: stripeCustomerId
                });
                
                throw new Error(`Invalid payment method: ${paymentMethodError.message}`);
            }

            // Create Stripe subscription
            const stripeSubscription = await stripe.subscriptions.create({
                customer: stripeCustomerId,
                items: [{ price: plan.stripe_price_id }],
                default_payment_method: payment_method_id,
                metadata: {
                    user_id: user_id,
                    plan_id: plan.id,
                    organization_id: organization_id,
                    plan_name: plan.name,
                    service_type: service_type,
                    plan_tier: plan_tier,
                    billing_cycle: billing_cycle,
                    renewal: true
                },
                expand: ['latest_invoice.payment_intent']
            });

            logInfo('SubscriptionService', 'Created Stripe subscription for renewal', {
                stripeSubscriptionId: stripeSubscription.id,
                status: stripeSubscription.status
            });

            // Create subscription record in database
            const subscriptionData = {
                user_id: user_id,
                subscription_plan_id: plan.id,
                status: stripeSubscription.status,
                stripe_subscription_id: stripeSubscription.id,
                current_period_start: new Date(stripeSubscription.current_period_start * 1000).toISOString(),
                current_period_end: new Date(stripeSubscription.current_period_end * 1000).toISOString(),
                calls_used_this_period: 0,
                metadata: {
                    stripe_customer_id: stripeCustomerId,
                    plan_name: plan.name,
                    service_type: service_type,
                    plan_tier: plan_tier,
                    billing_cycle: billing_cycle,
                    call_limits: plan.metadata?.call_limits || {},
                    organization_id: organization_id,
                    renewal: true
                }
            };

            const { data: subscription, error: subError } = await supabase
                .from('user_subscriptions')
                .insert(subscriptionData)
                .select('*')
                .single();

            if (subError) {
                // Rollback: Cancel Stripe subscription
                try {
                    await stripe.subscriptions.cancel(stripeSubscription.id);
                } catch (rollbackError) {
                    logError('SubscriptionService', 'Error during rollback', { error: rollbackError.message });
                }
                
                logError('SubscriptionService', 'Error creating renewal subscription record', { error: subError.message });
                throw new Error(`Failed to create renewal subscription: ${subError.message}`);
            }

            // Link subscription to organization
            await supabase
                .from('organization_subscriptions')
                .insert({
                    organization_id: organization_id,
                    user_subscription_id: subscription.id,
                    is_primary: true
                });

            logInfo('SubscriptionService', 'Successfully renewed subscription for organization', {
                subscriptionId: subscription.id,
                stripeSubscriptionId: stripeSubscription.id,
                organizationId: organization_id
            });

            return {
                subscription,
                stripe_subscription: stripeSubscription,
                organization,
                client_secret: stripeSubscription.latest_invoice?.payment_intent?.client_secret,
                requires_action: stripeSubscription.latest_invoice?.payment_intent?.status === 'requires_action'
            };

        } catch (error) {
            logError('SubscriptionService', 'Error in renewOrganizationSubscription', {
                userId: user_id,
                organizationId: organization_id,
                error: error.message
            });
            throw error;
        }
    }

    /**
     * Create a new subscription for a user (legacy method)
     */
    async createSubscription(userId, planId, stripeSubscriptionId = null) {
        try {
            logInfo('SubscriptionService', 'Creating new subscription', { userId, planId, stripeSubscriptionId });

            // Verify the plan exists and is active
            const plan = await this.getPlanById(planId);
            if (!plan || !plan.is_active) {
                throw new Error('Invalid or inactive subscription plan');
            }

            // Create the subscription record
            const subscriptionData = {
                user_id: userId,
                subscription_plan_id: planId,
                status: stripeSubscriptionId ? 'active' : 'pending',
                stripe_subscription_id: stripeSubscriptionId,
                current_period_start: new Date().toISOString(),
                current_period_end: this.calculateNextBillingDate().toISOString(),
                calls_used_this_period: 0,
                metadata: {}
            };

            const { data: subscription, error } = await supabase
                .from('user_subscriptions')
                .insert(subscriptionData)
                .select('*')
                .single();

            if (error) {
                logError('SubscriptionService', 'Error creating subscription', { error: error.message });
                throw new Error(`Failed to create subscription: ${error.message}`);
            }

            // If this is an active subscription, load initial balance
            if (subscription.status === 'active') {
                await this.loadSubscriptionBalance(subscription.id);
            }

            logInfo('SubscriptionService', 'Successfully created subscription', { subscriptionId: subscription.id });
            return subscription;
        } catch (error) {
            logError('SubscriptionService', 'Error in createSubscription', { userId, planId, error: error.message });
            throw error;
        }
    }

    /**
     * Get user's active subscriptions with enhanced details
     * Queries organization_subscriptions via user's organization membership
     */
    async getUserSubscriptions(userId, status = null) {
        try {
            // First, get user's organization(s) via user_roles
            const { data: userOrgs, error: orgError } = await supabase
                .from('user_roles')
                .select('organization_id')
                .eq('user_id', userId);

            if (orgError) {
                logError('SubscriptionService', 'Error fetching user organizations', { error: orgError.message });
                throw new Error(`Failed to fetch user organizations: ${orgError.message}`);
            }

            if (!userOrgs || userOrgs.length === 0) {
                logInfo('SubscriptionService', 'User has no organizations', { userId });
                return [];
            }

            const organizationIds = userOrgs.map(o => o.organization_id);

            // Query organization_subscriptions for user's organizations
            let query = supabase
                .from('organization_subscriptions')
                .select(`
                    *,
                    subscription_plans:subscription_plan_id (*),
                    organizations:organization_id (
                        id,
                        name,
                        stripe_customer_id
                    )
                `)
                .in('organization_id', organizationIds)
                .order('created_at', { ascending: false });

            if (status) {
                if (Array.isArray(status)) {
                    query = query.in('status', status);
                } else {
                    query = query.eq('status', status);
                }
            }

            const { data: subscriptions, error } = await query;

            if (error) {
                logError('SubscriptionService', 'Error fetching organization subscriptions', { error: error.message });
                throw new Error(`Failed to fetch user subscriptions: ${error.message}`);
            }

            return subscriptions || [];
        } catch (error) {
            logError('SubscriptionService', 'Error in getUserSubscriptions', { userId, error: error.message });
            throw error;
        }
    }

    /**
     * Check if plan is Enterprise (requires balance-based billing)
     */
    isEnterprisePlan(plan) {
        return plan && plan.name && plan.name.toLowerCase().includes('enterprise');
    }

    /**
     * Load monthly balance for Enterprise plans only
     * This integrates with your existing billing system by adding credits to the organization balance
     */
    async loadSubscriptionBalance(subscriptionId) {
        try {
            logInfo('SubscriptionService', 'Loading subscription balance', { subscriptionId });

            // Get subscription and plan details from organization_subscriptions
            const { data: subscription, error: subError } = await supabase
                .from('organization_subscriptions')
                .select(`
                    *,
                    subscription_plans:subscription_plan_id (*)
                `)
                .eq('id', subscriptionId)
                .single();

            if (subError || !subscription) {
                throw new Error(`Subscription not found: ${subError?.message}`);
            }

            const plan = subscription.subscription_plans;
            if (!plan) {
                throw new Error('Subscription plan not found');
            }

            // Only load balance for Enterprise plans
            if (!this.isEnterprisePlan(plan)) {
                logInfo('SubscriptionService', 'Skipping balance load for non-Enterprise plan', {
                    planName: plan.name,
                    subscriptionId
                });
                
                // For standard plans, just reset the call counter
                await supabase
                    .from('organization_subscriptions')
                    .update({
                        calls_used_this_period: 0,
                        updated_at: new Date().toISOString()
                    })
                    .eq('id', subscriptionId);
                
                return;
            }

            // Convert plan price from cents to dollars for balance
            const balanceToAdd = plan.monthly_price_cents / 100;

            // Use the organization_id from the subscription (organization_subscriptions already has it)
            const organizationId = subscription.organization_id;
            if (!organizationId) {
                logWarn('SubscriptionService', 'No organization found for subscription, skipping balance load', { subscriptionId });
                return;
            }

            // Add balance to organization using existing balance system
            const { error: balanceError } = await supabase
                .from('organization_balances')
                .upsert({
                    organization_id: organizationId,
                    balance: supabase.sql`balance + ${balanceToAdd}`,
                    updated_at: new Date().toISOString()
                }, {
                    onConflict: 'organization_id'
                });

            if (balanceError) {
                logError('SubscriptionService', 'Error updating organization balance', { error: balanceError.message });
                throw new Error(`Failed to load subscription balance: ${balanceError.message}`);
            }

            // Update subscription with reload timestamp
            await supabase
                .from('organization_subscriptions')
                .update({
                    last_balance_reload_at: new Date().toISOString(),
                    calls_used_this_period: 0, // Reset usage counter
                    updated_at: new Date().toISOString()
                })
                .eq('id', subscriptionId);

            // Create balance transaction record for tracking
            await supabase
                .from('balance_transactions')
                .insert({
                    organization_id: organizationId,
                    amount: balanceToAdd,
                    type: 'subscription_reload',
                    description: `Monthly subscription reload: ${plan.name}`,
                    reference_id: subscriptionId,
                    metadata: {
                        subscription_id: subscriptionId,
                        plan_id: plan.id,
                        plan_name: plan.name,
                        calls_included: plan.monthly_calls_included
                    }
                });

            logInfo('SubscriptionService', 'Successfully loaded subscription balance for Enterprise plan', {
                subscriptionId,
                organizationId: organizationId,
                balanceAdded: balanceToAdd
            });

        } catch (error) {
            logError('SubscriptionService', 'Error in loadSubscriptionBalance', { subscriptionId, error: error.message });
            throw error;
        }
    }

    /**
     * Process monthly subscription renewals
     * This should be called by a cron job or scheduled task
     */
    async processMonthlyRenewals() {
        try {
            logInfo('SubscriptionService', 'Processing monthly subscription renewals');

            // Find subscriptions that need renewal (current_period_end has passed)
            const { data: expiredSubscriptions, error } = await supabase
                .from('organization_subscriptions')
                .select(`
                    *,
                    subscription_plans:subscription_plan_id (*)
                `)
                .eq('status', 'active')
                .lt('current_period_end', new Date().toISOString());

            if (error) {
                throw new Error(`Failed to fetch expired subscriptions: ${error.message}`);
            }

            if (!expiredSubscriptions || expiredSubscriptions.length === 0) {
                logInfo('SubscriptionService', 'No subscriptions to renew');
                return;
            }

            logInfo('SubscriptionService', 'Processing renewals', { count: expiredSubscriptions.length });

            for (const subscription of expiredSubscriptions) {
                try {
                    // Update subscription period
                    await supabase
                        .from('organization_subscriptions')
                        .update({
                            current_period_start: new Date().toISOString(),
                            current_period_end: this.calculateNextBillingDate().toISOString(),
                            calls_used_this_period: 0,
                            updated_at: new Date().toISOString()
                        })
                        .eq('id', subscription.id);

                    // Load balance for new period
                    await this.loadSubscriptionBalance(subscription.id);

                    logInfo('SubscriptionService', 'Renewed subscription', { subscriptionId: subscription.id });
                } catch (renewError) {
                    logError('SubscriptionService', 'Error renewing individual subscription', {
                        subscriptionId: subscription.id,
                        error: renewError.message
                    });
                }
            }

            logInfo('SubscriptionService', 'Completed monthly renewal processing');
        } catch (error) {
            logError('SubscriptionService', 'Error in processMonthlyRenewals', { error: error.message });
            throw error;
        }
    }

    /**
     * Update subscription status (for Stripe webhook handling)
     */
    async updateSubscriptionStatus(stripeSubscriptionId, status, metadata = {}) {
        try {
            logInfo('SubscriptionService', 'Updating subscription status', { stripeSubscriptionId, status });

            const { data: subscription, error } = await supabase
                .from('organization_subscriptions')
                .update({
                    status,
                    metadata: { ...metadata },
                    updated_at: new Date().toISOString()
                })
                .eq('stripe_subscription_id', stripeSubscriptionId)
                .select('*')
                .single();

            if (error) {
                throw new Error(`Failed to update subscription status: ${error.message}`);
            }

            // If subscription is being activated, load initial balance (Enterprise only)
            if (status === 'active' && subscription) {
                await this.loadSubscriptionBalance(subscription.id);
            }

            return subscription;
        } catch (error) {
            logError('SubscriptionService', 'Error in updateSubscriptionStatus', { stripeSubscriptionId, status, error: error.message });
            throw error;
        }
    }

    /**
     * Cancel subscription
     */
    async cancelSubscription(subscriptionId, cancelAtPeriodEnd = true) {
        try {
            logInfo('SubscriptionService', 'Cancelling subscription', { subscriptionId, cancelAtPeriodEnd });

            const updateData = {
                cancel_at_period_end: cancelAtPeriodEnd,
                updated_at: new Date().toISOString()
            };

            if (!cancelAtPeriodEnd) {
                updateData.status = 'cancelled';
                updateData.cancelled_at = new Date().toISOString();
            }

            const { data: subscription, error } = await supabase
                .from('organization_subscriptions')
                .update(updateData)
                .eq('id', subscriptionId)
                .select('*')
                .single();

            if (error) {
                throw new Error(`Failed to cancel subscription: ${error.message}`);
            }

            logInfo('SubscriptionService', 'Successfully cancelled subscription', { subscriptionId });
            return subscription;
        } catch (error) {
            logError('SubscriptionService', 'Error in cancelSubscription', { subscriptionId, error: error.message });
            throw error;
        }
    }

    /**
     * Check if user has sufficient subscription allowance for service type
     */
    async checkSubscriptionAllowance(userId, serviceType) {
        try {
            // Check if user is master admin - they bypass all subscription requirements
            const { data: user, error: userError } = await supabase
                .from('users')
                .select('system_role')
                .eq('id', userId)
                .single();

            if (!userError && user && user.system_role === 'master_admin') {
                logInfo('SubscriptionService', 'Master admin detected - bypassing subscription allowance check', {
                    userId,
                    serviceType
                });
                return true;
            }

            // Get user's active subscription for service type
            const { data: result, error } = await supabase
                .rpc('user_has_active_subscription', {
                    p_user_id: userId,
                    p_service_type: serviceType
                });

            if (error) {
                logWarn('SubscriptionService', 'Error checking subscription allowance', { error: error.message });
                return false;
            }

            return result || false;
        } catch (error) {
            logError('SubscriptionService', 'Error in checkSubscriptionAllowance', { userId, serviceType, error: error.message });
            return false;
        }
    }

    /**
     * Get user's call allowance for service type
     */
    async getUserCallAllowance(userId, serviceType) {
        try {
            const { data: allowance, error } = await supabase
                .rpc('get_user_call_allowance', {
                    p_user_id: userId,
                    p_service_type: serviceType
                });

            if (error) {
                logWarn('SubscriptionService', 'Error getting call allowance', { error: error.message });
                return 0;
            }

            return allowance || 0;
        } catch (error) {
            logError('SubscriptionService', 'Error in getUserCallAllowance', { userId, serviceType, error: error.message });
            return 0;
        }
    }

    /**
     * Track call usage for subscription
     * Handles both Standard plans (call counting) and Enterprise plans (balance deduction)
     */
    async trackCallUsage(userId, serviceType, callCount = 1, callCost = null) {
        try {
            logInfo('SubscriptionService', 'Tracking call usage', { userId, serviceType, callCount, callCost });

            // Check if user is master admin - skip usage tracking for master admins
            const { data: user, error: userError } = await supabase
                .from('users')
                .select('system_role')
                .eq('id', userId)
                .single();

            if (!userError && user && user.system_role === 'master_admin') {
                logInfo('SubscriptionService', 'Master admin detected - skipping call usage tracking', {
                    userId,
                    serviceType,
                    callCount,
                    callCost
                });
                return; // Skip tracking for master admins
            }

            // First, get user's organization(s) - handle multiple org memberships
            const { data: userOrgs, error: orgError } = await supabase
                .from('user_roles')
                .select('organization_id')
                .eq('user_id', userId);

            if (orgError || !userOrgs || userOrgs.length === 0) {
                logWarn('SubscriptionService', 'No organization found for call tracking', { userId });
                return;
            }

            // Get organization IDs
            const organizationIds = userOrgs.map(o => o.organization_id);

            // Find active subscription for service type via user's organizations
            const { data: subscriptions, error } = await supabase
                .from('organization_subscriptions')
                .select(`
                    *,
                    subscription_plans:subscription_plan_id (*)
                `)
                .in('organization_id', organizationIds)
                .in('status', ['active', 'trialing']);

            if (error || !subscriptions || subscriptions.length === 0) {
                logWarn('SubscriptionService', 'No active subscription found for call tracking', { userId, serviceType });
                return;
            }

            // Find subscription matching the service type
            const subscription = subscriptions.find(s => s.subscription_plans?.service_type === serviceType);
            
            if (!subscription) {
                logWarn('SubscriptionService', 'No subscription found for service type', { userId, serviceType });
                return;
            }

            const plan = subscription.subscription_plans;
            const userOrg = { organization_id: subscription.organization_id };

            // For Enterprise plans, deduct from organization balance
            if (this.isEnterprisePlan(plan)) {
                if (!callCost) {
                    logWarn('SubscriptionService', 'Call cost not provided for Enterprise plan usage tracking', { userId, serviceType });
                    return;
                }

                try {
                    // Deduct cost from organization balance
                    const { error: balanceError } = await supabase
                        .from('organization_balances')
                        .update({
                            balance: supabase.sql`balance - ${callCost}`,
                            updated_at: new Date().toISOString()
                        })
                        .eq('organization_id', userOrg.organization_id);

                    if (balanceError) {
                        logError('SubscriptionService', 'Error deducting balance for Enterprise call', { error: balanceError.message });
                        return;
                    }

                    // Record the transaction
                    await supabase
                        .from('balance_transactions')
                        .insert({
                            organization_id: userOrg.organization_id,
                            amount: -callCost,
                            type: 'call_usage',
                            description: `${serviceType} call usage`,
                            reference_id: subscription.id,
                            metadata: {
                                subscription_id: subscription.id,
                                service_type: serviceType,
                                call_count: callCount,
                                call_cost: callCost
                            }
                        });

                    logInfo('SubscriptionService', 'Successfully tracked Enterprise call usage via balance deduction', {
                        subscriptionId: subscription.id,
                        callCount,
                        callCost,
                        organizationId: userOrg.organization_id
                    });

                } catch (balanceError) {
                    logError('SubscriptionService', 'Error processing Enterprise call usage', {
                        userId,
                        serviceType,
                        error: balanceError.message
                    });
                }
                return;
            }

            // For Standard plans, update usage counter
            await supabase
                .from('organization_subscriptions')
                .update({
                    calls_used_this_period: supabase.sql`calls_used_this_period + ${callCount}`,
                    updated_at: new Date().toISOString()
                })
                .eq('id', subscription.id);

            logInfo('SubscriptionService', 'Successfully tracked Standard plan call usage', {
                subscriptionId: subscription.id,
                callCount,
                planType: 'standard'
            });

        } catch (error) {
            logError('SubscriptionService', 'Error in trackCallUsage', { userId, serviceType, callCount, error: error.message });
        }
    }

    /**
     * Helper method to calculate next billing date (30 days from now)
     */
    calculateNextBillingDate() {
        const nextBilling = new Date();
        nextBilling.setDate(nextBilling.getDate() + 30);
        return nextBilling;
    }

    /**
     * Get subscription usage summary
     */
    async getSubscriptionUsageSummary(subscriptionId) {
        try {
            const { data: subscription, error } = await supabase
                .from('organization_subscriptions')
                .select(`
                    *,
                    subscription_plans:subscription_plan_id (*)
                `)
                .eq('id', subscriptionId)
                .single();

            if (error || !subscription) {
                throw new Error('Subscription not found');
            }

            const plan = subscription.subscription_plans;
            const usagePercentage = plan.monthly_calls_included > 0 
                ? (subscription.calls_used_this_period / plan.monthly_calls_included) * 100
                : 0;

            return {
                subscription_id: subscription.id,
                plan_name: plan.name,
                service_type: plan.service_type,
                calls_included: plan.monthly_calls_included,
                calls_used: subscription.calls_used_this_period,
                calls_remaining: Math.max(0, plan.monthly_calls_included - subscription.calls_used_this_period),
                usage_percentage: Math.min(100, usagePercentage),
                period_start: subscription.current_period_start,
                period_end: subscription.current_period_end,
                status: subscription.status
            };
        } catch (error) {
            logError('SubscriptionService', 'Error in getSubscriptionUsageSummary', { subscriptionId, error: error.message });
            throw error;
        }
    }

    /**
     * Handle Stripe webhook events
     */
    async handleStripeWebhook(event) {
        try {
            logInfo('SubscriptionService', 'Processing Stripe webhook', { type: event.type });

            switch (event.type) {
                case 'customer.subscription.created':
                case 'customer.subscription.updated':
                    await this.handleSubscriptionUpdated(event.data.object);
                    break;

                case 'customer.subscription.deleted':
                    await this.handleSubscriptionCancelled(event.data.object);
                    break;

                case 'invoice.payment_succeeded':
                    await this.handlePaymentSucceeded(event.data.object);
                    break;

                case 'invoice.payment_failed':
                    await this.handlePaymentFailed(event.data.object);
                    break;

                default:
                    logInfo('SubscriptionService', 'Unhandled webhook event type', { type: event.type });
            }

            return { received: true };
        } catch (error) {
            logError('SubscriptionService', 'Error handling Stripe webhook', {
                eventType: event.type,
                error: error.message
            });
            throw error;
        }
    }

    /**
     * Handle subscription status updates from Stripe
     * Updates organization_subscriptions table (the primary subscription table)
     */
    async handleSubscriptionUpdated(stripeSubscription) {
        try {
            logInfo('SubscriptionService', 'Processing subscription update webhook', {
                stripeSubscriptionId: stripeSubscription.id,
                status: stripeSubscription.status,
                currentPeriodStart: new Date(stripeSubscription.current_period_start * 1000).toISOString(),
                currentPeriodEnd: new Date(stripeSubscription.current_period_end * 1000).toISOString()
            });

            // Update organization_subscriptions (the primary subscription table)
            const { data: orgSubscription, error: orgError } = await supabase
                .from('organization_subscriptions')
                .update({
                    status: stripeSubscription.status,
                    current_period_start: new Date(stripeSubscription.current_period_start * 1000).toISOString(),
                    current_period_end: new Date(stripeSubscription.current_period_end * 1000).toISOString(),
                    cancel_at_period_end: stripeSubscription.cancel_at_period_end || false,
                    updated_at: new Date().toISOString()
                })
                .eq('stripe_subscription_id', stripeSubscription.id)
                .select('*')
                .single();

            if (orgError) {
                // Log but don't throw - subscription might not exist in organization_subscriptions
                logWarn('SubscriptionService', 'Could not update organization_subscriptions', {
                    stripeSubscriptionId: stripeSubscription.id,
                    error: orgError.message
                });
            } else {
                // Reset usage counter if subscription renewed (new period started)
                if (stripeSubscription.status === 'active' && orgSubscription) {
                    await supabase
                        .from('organization_subscriptions')
                        .update({ calls_used_this_period: 0 })
                        .eq('id', orgSubscription.id);
                    
                    logInfo('SubscriptionService', 'Reset usage counter for renewed subscription', {
                        subscriptionId: orgSubscription.id,
                        organizationId: orgSubscription.organization_id
                    });
                }

                logInfo('SubscriptionService', 'Updated organization subscription from Stripe webhook', {
                    subscriptionId: orgSubscription.id,
                    organizationId: orgSubscription.organization_id,
                    status: stripeSubscription.status
                });

                return orgSubscription;
            }

            // Fallback: Also try user_subscriptions for legacy records
            const { data: userSubscription, error: userError } = await supabase
                .from('user_subscriptions')
                .update({
                    status: stripeSubscription.status,
                    current_period_start: new Date(stripeSubscription.current_period_start * 1000).toISOString(),
                    current_period_end: new Date(stripeSubscription.current_period_end * 1000).toISOString(),
                    cancel_at_period_end: stripeSubscription.cancel_at_period_end,
                    updated_at: new Date().toISOString()
                })
                .eq('stripe_subscription_id', stripeSubscription.id)
                .select('*')
                .single();

            if (userError) {
                logWarn('SubscriptionService', 'Subscription not found in either table', {
                    stripeSubscriptionId: stripeSubscription.id
                });
                return null;
            }

            logInfo('SubscriptionService', 'Updated legacy user subscription from Stripe webhook', {
                subscriptionId: userSubscription.id,
                status: stripeSubscription.status
            });

            return userSubscription;
        } catch (error) {
            logError('SubscriptionService', 'Error updating subscription from webhook', {
                stripeSubscriptionId: stripeSubscription.id,
                error: error.message
            });
            throw error;
        }
    }

    /**
     * Handle subscription cancellation
     * Updates organization_subscriptions table (the primary subscription table)
     */
    async handleSubscriptionCancelled(stripeSubscription) {
        try {
            logInfo('SubscriptionService', 'Processing subscription cancellation webhook', {
                stripeSubscriptionId: stripeSubscription.id
            });

            // Update organization_subscriptions (the primary subscription table)
            const { data: orgSubscription, error: orgError } = await supabase
                .from('organization_subscriptions')
                .update({
                    status: 'cancelled',
                    cancelled_at: new Date().toISOString(),
                    cancel_at_period_end: false,
                    updated_at: new Date().toISOString()
                })
                .eq('stripe_subscription_id', stripeSubscription.id)
                .select('*')
                .single();

            if (orgError) {
                logWarn('SubscriptionService', 'Could not cancel organization_subscription', {
                    stripeSubscriptionId: stripeSubscription.id,
                    error: orgError.message
                });
            } else {
                logInfo('SubscriptionService', 'Cancelled organization subscription from Stripe webhook', {
                    subscriptionId: orgSubscription.id,
                    organizationId: orgSubscription.organization_id,
                    cancelledAt: new Date().toISOString()
                });
                return orgSubscription;
            }

            // Fallback: Also try user_subscriptions for legacy records
            const { data: userSubscription, error: userError } = await supabase
                .from('user_subscriptions')
                .update({
                    status: 'cancelled',
                    cancelled_at: new Date().toISOString(),
                    updated_at: new Date().toISOString()
                })
                .eq('stripe_subscription_id', stripeSubscription.id)
                .select('*')
                .single();

            if (userError) {
                logWarn('SubscriptionService', 'Subscription not found in either table for cancellation', {
                    stripeSubscriptionId: stripeSubscription.id
                });
                return null;
            }

            logInfo('SubscriptionService', 'Cancelled legacy user subscription from Stripe webhook', {
                subscriptionId: userSubscription.id
            });

            return userSubscription;
        } catch (error) {
            logError('SubscriptionService', 'Error cancelling subscription from webhook', {
                stripeSubscriptionId: stripeSubscription.id,
                error: error.message
            });
            throw error;
        }
    }

    /**
     * Handle successful payment
     * Fetches actual Stripe subscription status to sync accurately
     */
    async handlePaymentSucceeded(invoice) {
        try {
            const stripeSubscriptionId = invoice.subscription;
            const amountPaidCents = invoice.amount_paid;
            const customerEmail = invoice.customer_email;
            
            logInfo('SubscriptionService', 'Payment succeeded for subscription', {
                stripeSubscriptionId,
                invoiceId: invoice.id,
                amountPaidCents,
                customerEmail,
                billingReason: invoice.billing_reason
            });

            // Find and update the organization subscription based on actual Stripe status
            if (stripeSubscriptionId) {
                try {
                    // Fetch the actual subscription status from Stripe
                    const stripeSubscription = await stripe.subscriptions.retrieve(stripeSubscriptionId);
                    
                    const { data: orgSubscription, error: orgError } = await supabase
                        .from('organization_subscriptions')
                        .select('id, organization_id, status')
                        .eq('stripe_subscription_id', stripeSubscriptionId)
                        .single();

                    if (!orgError && orgSubscription) {
                        // Sync with authoritative Stripe status
                        await supabase
                            .from('organization_subscriptions')
                            .update({ 
                                status: stripeSubscription.status,
                                current_period_start: new Date(stripeSubscription.current_period_start * 1000).toISOString(),
                                current_period_end: new Date(stripeSubscription.current_period_end * 1000).toISOString(),
                                updated_at: new Date().toISOString()
                            })
                            .eq('id', orgSubscription.id);

                        logInfo('SubscriptionService', 'Synced organization subscription after payment success', {
                            subscriptionId: orgSubscription.id,
                            organizationId: orgSubscription.organization_id,
                            stripeStatus: stripeSubscription.status,
                            amountPaidCents
                        });
                    }
                } catch (stripeError) {
                    logError('SubscriptionService', 'Could not fetch Stripe subscription for payment success', {
                        stripeSubscriptionId,
                        error: stripeError.message
                    });
                }
            }

        } catch (error) {
            logError('SubscriptionService', 'Error handling payment success', {
                invoiceId: invoice.id,
                error: error.message
            });
            throw error;
        }
    }

    /**
     * Handle failed payment
     * Fetches actual Stripe subscription status to sync accurately
     */
    async handlePaymentFailed(invoice) {
        try {
            const stripeSubscriptionId = invoice.subscription;
            const amountDueCents = invoice.amount_due;
            const customerEmail = invoice.customer_email;
            const attemptCount = invoice.attempt_count;
            
            logError('SubscriptionService', 'Payment failed for subscription', {
                stripeSubscriptionId,
                invoiceId: invoice.id,
                amountDueCents,
                customerEmail,
                attemptCount,
                billingReason: invoice.billing_reason
            });

            // Find and update the organization subscription based on actual Stripe status
            if (stripeSubscriptionId) {
                try {
                    // Fetch the actual subscription status from Stripe
                    const stripeSubscription = await stripe.subscriptions.retrieve(stripeSubscriptionId);
                    
                    const { data: orgSubscription, error: orgError } = await supabase
                        .from('organization_subscriptions')
                        .select('id, organization_id, status')
                        .eq('stripe_subscription_id', stripeSubscriptionId)
                        .single();

                    if (!orgError && orgSubscription) {
                        // Sync with authoritative Stripe status (could be past_due, unpaid, etc.)
                        await supabase
                            .from('organization_subscriptions')
                            .update({ 
                                status: stripeSubscription.status,
                                updated_at: new Date().toISOString()
                            })
                            .eq('id', orgSubscription.id);

                        logWarn('SubscriptionService', 'Synced organization subscription status after payment failure', {
                            subscriptionId: orgSubscription.id,
                            organizationId: orgSubscription.organization_id,
                            stripeStatus: stripeSubscription.status,
                            amountDueCents,
                            attemptCount
                        });
                    }
                } catch (stripeError) {
                    logError('SubscriptionService', 'Could not fetch Stripe subscription for payment failure', {
                        stripeSubscriptionId,
                        error: stripeError.message
                    });
                }
            }

        } catch (error) {
            logError('SubscriptionService', 'Error handling payment failure', {
                invoiceId: invoice.id,
                error: error.message
            });
            throw error;
        }
    }

    /**
     * Check if user has sufficient call allowance for service type
     * Handles both Standard plans (fixed allowances) and Enterprise plans (balance-based)
     */
    async checkCallAllowance(userId, serviceType) {
        try {
            // First check if user is master admin - they get unlimited access
            const { data: user, error: userError } = await supabase
                .from('users')
                .select('system_role')
                .eq('id', userId)
                .single();

            if (!userError && user && user.system_role === 'master_admin') {
                logInfo('SubscriptionService', 'Master admin detected - granting unlimited call allowance', {
                    userId,
                    serviceType
                });
                return {
                    hasAllowance: true,
                    remaining: 'unlimited',
                    total: 'unlimited',
                    used: 0,
                    planType: 'master_admin',
                    bypass_subscription: true
                };
            }

            // Get user's organization(s) - handle multiple org memberships
            const { data: userOrgs, error: orgError } = await supabase
                .from('user_roles')
                .select(`
                    organization_id,
                    organizations!inner (
                        id,
                        name,
                        organization_balances (balance)
                    )
                `)
                .eq('user_id', userId);

            if (orgError || !userOrgs || userOrgs.length === 0) {
                return { hasAllowance: false, remaining: 0, total: 0, planType: 'none' };
            }

            const organizationIds = userOrgs.map(o => o.organization_id);

            // Get user's active subscriptions for service type via organizations
            const { data: subscriptions, error } = await supabase
                .from('organization_subscriptions')
                .select(`
                    *,
                    subscription_plans:subscription_plan_id (*)
                `)
                .in('organization_id', organizationIds)
                .in('status', ['active', 'trialing']);

            if (error || !subscriptions || subscriptions.length === 0) {
                return { hasAllowance: false, remaining: 0, total: 0, planType: 'none' };
            }

            // Find subscription matching the service type
            const subscription = subscriptions.find(s => s.subscription_plans?.service_type === serviceType);
            
            if (!subscription) {
                return { hasAllowance: false, remaining: 0, total: 0, planType: 'none' };
            }

            const plan = subscription.subscription_plans;
            const userOrg = userOrgs.find(o => o.organization_id === subscription.organization_id);
            
            // For Enterprise plans, check organization balance instead of call limits
            if (this.isEnterprisePlan(plan)) {
                const balance = userOrg?.organizations?.organization_balances?.[0]?.balance || 0;
                
                return {
                    hasAllowance: balance > 0,
                    remaining: balance,
                    total: 'unlimited', // Enterprise plans have no fixed limits
                    used: 'pay-per-use',
                    planType: 'enterprise',
                    balance: balance
                };
            }

            // For Standard plans (Starter, Basic, Professional), check call limits
            const used = subscription.calls_used_this_period || 0;
            const total = plan.metadata?.call_limits?.receptionist_calls || plan.monthly_calls_included || 0;
            const remaining = Math.max(0, total - used);

            return {
                hasAllowance: remaining > 0 || total === 0, // 0 means unlimited
                remaining,
                total,
                used,
                planType: 'standard'
            };

        } catch (error) {
            logError('SubscriptionService', 'Error checking call allowance', {
                userId,
                serviceType,
                error: error.message
            });
            return { hasAllowance: false, remaining: 0, total: 0, planType: 'error' };
        }
    }

    /**
     * Validate if user can make a call before initiating (pre-call validation)
     */
    async validateCallAllowance(userId, serviceType) {
        try {
            logInfo('SubscriptionService', 'Validating call allowance before call initiation', {
                userId,
                serviceType
            });

            const allowance = await this.checkCallAllowance(userId, serviceType);
            
            return {
                canMakeCall: allowance.hasAllowance,
                reason: allowance.hasAllowance ? 'sufficient_allowance' : 'insufficient_allowance',
                allowanceDetails: allowance
            };

        } catch (error) {
            logError('SubscriptionService', 'Error validating call allowance', {
                userId,
                serviceType,
                error: error.message
            });
            return {
                canMakeCall: false,
                reason: 'validation_error',
                allowanceDetails: { hasAllowance: false, remaining: 0, total: 0, planType: 'error' }
            };
        }
    }

    /**
     * Process intelligent call billing with transcript analysis
     * This integrates with the AI transcript analyzer for legitimate call validation
     */
    async processCallBilling({ call_id, user_id, organization_id, service_type, transcript, call_duration }) {
        try {
            logInfo('SubscriptionService', 'Processing intelligent call billing', {
                callId: call_id,
                userId: user_id,
                organizationId: organization_id,
                serviceType: service_type,
                duration: call_duration
            });

            // Check if user is master admin - skip billing for master admins
            const { data: user, error: userError } = await supabase
                .from('users')
                .select('system_role')
                .eq('id', user_id)
                .single();

            if (!userError && user && user.system_role === 'master_admin') {
                logInfo('SubscriptionService', 'Master admin detected - skipping call billing', {
                    userId: user_id,
                    callId: call_id
                });
                return {
                    billed: false,
                    reason: 'master_admin_bypass',
                    cost: 0,
                    legitimate: true
                };
            }

            // Get user's active subscription via organization
            let subscription = null;
            let plan = null;
            let targetOrganizationId = organization_id;

            if (!organization_id) {
                // Get organization(s) via user_roles - must resolve to single org for billing
                const { data: userOrgs } = await supabase
                    .from('user_roles')
                    .select('organization_id')
                    .eq('user_id', user_id);

                if (!userOrgs || userOrgs.length === 0) {
                    logWarn('SubscriptionService', 'No organization found for call billing', { userId: user_id, callId: call_id });
                    return { billed: false, reason: 'no_organization', cost: 0, legitimate: false };
                }
                
                if (userOrgs.length > 1) {
                    // Multi-org user without explicit org_id - fail closed to prevent mis-billing
                    logWarn('SubscriptionService', 'Multi-org user without explicit organization_id - cannot bill', { 
                        userId: user_id, 
                        callId: call_id,
                        orgCount: userOrgs.length,
                        serviceType: service_type
                    });
                    return { billed: false, reason: 'ambiguous_organization', cost: 0, legitimate: false };
                }
                
                // Single org user - safe to use
                targetOrganizationId = userOrgs[0].organization_id;
            }

            // Get subscription for the target organization
            const { data: orgSubs, error: subError } = await supabase
                .from('organization_subscriptions')
                .select(`
                    *,
                    subscription_plans:subscription_plan_id (*)
                `)
                .eq('organization_id', targetOrganizationId)
                .in('status', ['active', 'trialing']);

            if (!subError && orgSubs && orgSubs.length > 0) {
                // Find subscription matching the service type - must match exactly
                subscription = orgSubs.find(s => s.subscription_plans?.service_type === service_type);
                plan = subscription?.subscription_plans;
            }

            if (!subscription || !plan) {
                logWarn('SubscriptionService', 'No active subscription found for call billing', {
                    userId: user_id,
                    serviceType: service_type
                });
                return {
                    billed: false,
                    reason: 'no_active_subscription',
                    cost: 0,
                    legitimate: false
                };
            }

            // Analyze call legitimacy using AI transcript analyzer
            let isLegitimate = true;
            let legitimacyScore = 1.0;

            try {
                if (service_type === 'receptionist') {
                    const analysis = await analyzeInboundCallLegitimacy(transcript);
                    isLegitimate = analysis.isLegitimate;
                    legitimacyScore = analysis.legitimacyScore;
                    
                    logInfo('SubscriptionService', 'Inbound call legitimacy analysis', {
                        callId: call_id,
                        isLegitimate,
                        legitimacyScore,
                        analysis: analysis
                    });
                } else if (service_type === 'outbound') {
                    const analysis = await analyzeOutboundCallType(transcript);
                    // For outbound, we assume legitimate unless analysis indicates otherwise
                    isLegitimate = analysis.callType !== 'spam' && analysis.callType !== 'invalid';
                    legitimacyScore = analysis.confidence || 1.0;
                    
                    logInfo('SubscriptionService', 'Outbound call type analysis', {
                        callId: call_id,
                        callType: analysis.callType,
                        isLegitimate,
                        confidence: legitimacyScore
                    });
                }
            } catch (analysisError) {
                logWarn('SubscriptionService', 'AI analysis failed, defaulting to legitimate', {
                    callId: call_id,
                    error: analysisError.message
                });
                // Default to legitimate if AI analysis fails
                isLegitimate = true;
                legitimacyScore = 1.0;
            }

            // For non-legitimate calls on Standard plans, don't bill
            if (!isLegitimate && !this.isEnterprisePlan(plan)) {
                logInfo('SubscriptionService', 'Non-legitimate call detected on Standard plan - not billing', {
                    callId: call_id,
                    planType: 'standard',
                    legitimacyScore
                });
                
                return {
                    billed: false,
                    reason: 'illegitimate_call_standard_plan',
                    cost: 0,
                    legitimate: false,
                    legitimacyScore
                };
            }

            // Calculate cost and process billing
            let cost = 0;
            let billingResult = null;

            if (this.isEnterprisePlan(plan)) {
                // Enterprise: Pay-per-minute billing regardless of legitimacy
                // Base rate: $0.50 per minute, with legitimacy adjustments
                const baseRatePerMinute = 0.50;
                const minutes = Math.ceil(call_duration / 60);
                
                // Adjust cost based on legitimacy for Enterprise
                const legitimacyMultiplier = isLegitimate ? 1.0 : 0.5; // 50% discount for non-legitimate calls
                cost = minutes * baseRatePerMinute * legitimacyMultiplier;
                
                logInfo('SubscriptionService', 'Enterprise billing calculation', {
                    callId: call_id,
                    minutes,
                    baseRate: baseRatePerMinute,
                    legitimacyMultiplier,
                    totalCost: cost
                });

                // Deduct from organization balance
                try {
                    await this.trackCallUsage(user_id, service_type, 1, cost);
                    billingResult = 'balance_deducted';
                } catch (billingError) {
                    logError('SubscriptionService', 'Error deducting Enterprise balance', {
                        callId: call_id,
                        error: billingError.message
                    });
                    billingResult = 'billing_failed';
                }
            } else {
                // Standard plans: Count legitimate calls only
                if (isLegitimate) {
                    try {
                        await this.trackCallUsage(user_id, service_type, 1);
                        billingResult = 'call_counted';
                        cost = 0; // Standard plans don't have per-call costs
                    } catch (billingError) {
                        logError('SubscriptionService', 'Error counting Standard plan call', {
                            callId: call_id,
                            error: billingError.message
                        });
                        billingResult = 'counting_failed';
                    }
                } else {
                    billingResult = 'illegitimate_not_counted';
                }
            }

            // Record the billing event
            const billingRecord = {
                call_id,
                user_id,
                organization_id,
                subscription_id: subscription.id,
                service_type,
                call_duration,
                cost,
                is_legitimate: isLegitimate,
                legitimacy_score: legitimacyScore,
                billing_result: billingResult,
                plan_type: this.isEnterprisePlan(plan) ? 'enterprise' : 'standard',
                metadata: {
                    plan_name: plan.name,
                    transcript_analyzed: true,
                    ai_analysis_success: true
                }
            };

            // Store billing record (this would go to a billing_events table if you have one)
            // For now, we'll log it
            logInfo('SubscriptionService', 'Call billing processed', billingRecord);

            return {
                billed: billingResult === 'balance_deducted' || billingResult === 'call_counted',
                reason: billingResult,
                cost,
                legitimate: isLegitimate,
                legitimacyScore,
                billingDetails: billingRecord
            };

        } catch (error) {
            logError('SubscriptionService', 'Error processing call billing', {
                callId: call_id,
                userId: user_id,
                error: error.message
            });
            
            return {
                billed: false,
                reason: 'billing_error',
                cost: 0,
                legitimate: false,
                error: error.message
            };
        }
    }

    /**
     * Submit enterprise interest form for sales follow-up
     */
    async submitEnterpriseInterest(data) {
        try {
            const {
                user_id,
                organization_name,
                contact_name,
                email,
                phone,
                company_size,
                expected_call_volume,
                use_case,
                additional_notes
            } = data;

            logInfo('SubscriptionService', 'Submitting enterprise interest', {
                userId: user_id,
                organizationName: organization_name,
                email
            });

            const { data: result, error } = await supabase
                .from('enterprise_interest')
                .insert({
                    user_id,
                    organization_name,
                    contact_name,
                    email,
                    phone,
                    company_size,
                    expected_call_volume,
                    use_case,
                    additional_notes,
                    status: 'pending',
                    created_at: new Date().toISOString()
                })
                .select()
                .single();

            if (error) {
                logError('SubscriptionService', 'Error inserting enterprise interest', { 
                    error: error.message,
                    code: error.code
                });
                throw new Error(`Failed to submit enterprise interest: ${error.message}`);
            }

            logInfo('SubscriptionService', 'Enterprise interest submitted successfully', {
                interestId: result.id,
                organizationName: organization_name
            });

            return result;
        } catch (error) {
            logError('SubscriptionService', 'Error in submitEnterpriseInterest', { 
                error: error.message 
            });
            throw error;
        }
    }
}

export default new SubscriptionService();