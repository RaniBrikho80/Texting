import { createClient } from '@supabase/supabase-js';
import OrganizationService from '../../organizations/services/OrganizationService.js';
import OrganizationAdminService from '../../organizations/services/OrganizationAdminService.js';
import IndustryTemplateService from '../../organizations/services/IndustryTemplateService.js';
import RBACService from '../../organizations/services/RBACService.js';
import emailService from '../../notifications/services/EmailService.js';
import SubscriptionService from '../../billing/services/SubscriptionService.js';
import BusinessIntelligenceService from '../../organizations/services/BusinessIntelligenceService.js';
import { provisionVoicemailNumber } from '../../telephony/services/dids.js';
import { logInfo, logError, logWarn } from '../../../../logger.js';
import {
    onboardingIntelligenceLog,
    businessIntelligenceStepLog,
    businessIntelligenceErrorLog
} from '../../../shared/logging-config.js';

// Import specialized onboarding services
import LegalOnboardingService from './LegalOnboardingService.js';

/**
 * OnboardingService - Handles user onboarding workflows for organization creation and joining
 */
class OnboardingService {
    constructor() {
        this.supabase = createClient(
            process.env.SUPABASE_URL,
            process.env.SUPABASE_SERVICE_ROLE_KEY,
            {
                auth: {
                    autoRefreshToken: false,
                    persistSession: false
                }
            }
        );
        
        this.organizationService = new OrganizationService();
        this.organizationAdminService = new OrganizationAdminService();
        this.industryTemplateService = new IndustryTemplateService();
        this.rbacService = new RBACService();
        this.emailService = emailService;
        this.subscriptionService = SubscriptionService;
        this.businessIntelligenceService = new BusinessIntelligenceService();
        this.legalOnboardingService = new LegalOnboardingService();
    }

    /**
     * Create a new organization and assign the user as admin
     * @param {string} userId - User ID
     * @param {Object} organizationData - Organization creation data
     * @param {Object} options - Additional options
     * @param {boolean} options.enableVoicemail - Whether to provision voicemail number
     * @param {string} options.voicemailAreaCode - Preferred area code for voicemail
     * @returns {Promise<Object>} Created organization and admin assignment
     */
    async createOrganization(userId, organizationData, options = {}) {
        try {
            logInfo('OnboardingService', 'Creating organization', { userId, organizationData, options });

            // Validate user exists and is active
            const { data: user, error: userError } = await this.supabase
                .from('users')
                .select('id, email, full_name, status, onboarding_status, has_completed_onboarding')
                .eq('id', userId)
                .single();

            if (userError || !user) {
                throw new Error('User not found');
            }

            if (user.status !== 'active') {
                throw new Error('User account is not active');
            }

            // Check if user has completed plan selection
            if (user.onboarding_status === 'pending_plan_selection') {
                throw new Error('User must select a subscription plan before creating an organization');
            }

            // Validate user has an active subscription
            const activeSubscriptions = await this.subscriptionService.getUserSubscriptions(userId, 'active');
            if (!activeSubscriptions || activeSubscriptions.length === 0) {
                throw new Error('User must have an active subscription to create an organization');
            }

            // Validate required organization data
            const { name, type, industry } = organizationData;
            if (!name || !type) {
                throw new Error('Organization name and type are required');
            }

            // Check if user already has organizations
            const { data: existingRoles } = await this.supabase
                .from('user_roles')
                .select('organization_id')
                .eq('user_id', userId)
                .limit(1);

            if (existingRoles && existingRoles.length > 0) {
                throw new Error('User is already part of an organization');
            }

            // Create the organization with voicemail options
            const organization = await this.organizationService.createOrganization({
                name,
                type,
                industry,
                created_by: userId,
                status: 'pending_setup'  // Start with pending_setup, not pending_approval
            }, {
                enableVoicemail: options.enableVoicemail,
                voicemailAreaCode: options.voicemailAreaCode
            });

            // Set up industry template roles if specified
            if (industry) {
                try {
                    await this.industryTemplateService.applyIndustryTemplate(organization.id, industry);
                } catch (templateError) {
                    console.warn(`Failed to apply industry template ${industry}:`, templateError);
                    // Don't fail the entire process if template application fails
                }
            }

            // Assign user as organization admin
            const adminAssignment = await this.organizationAdminService.assignOrganizationAdmin(
                organization.id,
                userId,
                userId // assignedBy same as user for self-creation
            );

            // Link active subscriptions to the organization
            for (const subscription of activeSubscriptions) {
                await this.supabase
                    .from('organization_subscriptions')
                    .insert({
                        organization_id: organization.id,
                        user_subscription_id: subscription.id,
                        is_primary: true
                    });
            }

            // Update user onboarding status
            await this.supabase
                .from('users')
                .update({
                    onboarding_status: 'completed',
                    has_completed_onboarding: true,
                    onboarding_completed_at: new Date().toISOString()
                })
                .eq('id', userId);

            // Log the onboarding event
            await this.rbacService.logSystemUserAction(
                userId,
                'organization_created',
                'organization',
                organization.id,
                {
                    organization_name: name,
                    organization_type: type,
                    industry: industry,
                    admin_assigned: true,
                    subscriptions_linked: activeSubscriptions.length,
                    voicemail_enabled: options.enableVoicemail || false,
                    voicemail_provisioned: organization.rbac_setup?.voicemailProvisioning?.success || false
                }
            );

            // Send welcome email
            try {
                await this.emailService.sendOrganizationWelcomeEmail(
                    user.email,
                    user.full_name,
                    organization.name
                );
            } catch (emailError) {
                logWarn('OnboardingService', 'Failed to send welcome email', { error: emailError.message });
            }

            logInfo('OnboardingService', 'Successfully created organization', {
                organizationId: organization.id,
                voicemailProvisioned: organization.rbac_setup?.voicemailProvisioning?.success || false
            });

            return {
                organization,
                admin_assignment: adminAssignment,
                subscriptions: activeSubscriptions,
                voicemail_provisioning: organization.rbac_setup?.voicemailProvisioning || null,
                user_profile: {
                    id: user.id,
                    email: user.email,
                    full_name: user.full_name
                }
            };

        } catch (error) {
            logError('OnboardingService', 'Error creating organization', { userId, error: error.message });
            
            // Log the failed attempt
            await this.rbacService.logSystemUserAction(
                userId,
                'organization_creation_failed',
                'organization',
                null,
                {
                    error: error.message,
                    organization_data: organizationData,
                    options: options
                }
            );

            throw error;
        }
    }

    /**
     * Create a new organization with comprehensive customer data collection
     * Enhanced to handle law firm-specific onboarding workflows
     * @param {string} userId - User ID
     * @param {Object} organizationData - Comprehensive organization data
     * @returns {Promise<Object>} Created organization with customer and marketing profiles
     */
    async createComprehensiveOrganization(userId, organizationData) {
        try {
            logInfo('OnboardingService', 'Creating comprehensive organization', { userId, organizationData });

            // Validate user exists and is active
            const { data: user, error: userError } = await this.supabase
                .from('users')
                .select('id, email, full_name, status, onboarding_status, has_completed_onboarding')
                .eq('id', userId)
                .single();

            if (userError || !user) {
                throw new Error('User not found');
            }

            // Allow users with active subscriptions even if they haven't completed email verification
            if (user.status !== 'active' && user.status !== 'pending_verification') {
                throw new Error('User account is not active');
            }
            
            // For pending_verification users, check if they have active subscriptions (indicating payment completed)
            if (user.status === 'pending_verification') {
                const userSubscriptions = await this.subscriptionService.getUserSubscriptions(userId, 'active');
                if (!userSubscriptions || userSubscriptions.length === 0) {
                    throw new Error('Account verification required before creating organization');
                }
                logInfo('OnboardingService', 'Allowing organization creation for verified payment user with pending verification', {
                    userId,
                    userStatus: user.status,
                    activeSubscriptions: userSubscriptions.length
                });
            }

            // First priority: Check if user has an active subscription
            const activeSubscriptions = await this.subscriptionService.getUserSubscriptions(userId, 'active');
            
            if (!activeSubscriptions || activeSubscriptions.length === 0) {
                throw new Error('User must have an active subscription to create an organization');
            }

            // User has active subscription - proceed regardless of onboarding_status
            // Auto-fix onboarding_status if it's incorrect
            if (user.onboarding_status === 'pending_plan_selection') {
                logInfo('OnboardingService', 'Auto-correcting onboarding status for user with active subscription', {
                    userId,
                    currentStatus: user.onboarding_status,
                    activeSubscriptions: activeSubscriptions.length
                });
                
                await this.supabase
                    .from('users')
                    .update({
                        onboarding_status: 'pending_organization_setup'
                    })
                    .eq('id', userId);
                    
                // Update the user object for later use
                user.onboarding_status = 'pending_organization_setup';
            }

            // Check if user already owns an organization (from payment process)
            const { data: ownedOrganizations } = await this.supabase
                .from('organizations')
                .select('id, name, status')
                .eq('owner_user_id', userId)
                .eq('status', 'active');

            let organization;
            let isUpdate = false;

            if (ownedOrganizations && ownedOrganizations.length > 0) {
                // User already owns an organization - update it instead of creating new one
                organization = ownedOrganizations[0];
                isUpdate = true;
                
                logInfo('OnboardingService', 'Updating existing organization with comprehensive data', {
                    userId,
                    organizationId: organization.id,
                    organizationName: organization.name
                });
            } else {
                // Check if user has roles in other organizations
                const { data: existingRoles } = await this.supabase
                    .from('user_roles')
                    .select('organization_id')
                    .eq('user_id', userId)
                    .limit(1);

                if (existingRoles && existingRoles.length > 0) {
                    throw new Error('User is already part of an organization');
                }
            }

            // Extract core organization data
            const {
                name,
                type,
                industry,
                company_size,
                annual_revenue,
                website_url,
                headquarters_location,
                target_market,
                company_description,
                customer_profile = {},
                marketing_profile = {}
            } = organizationData;

            // Validate required fields
            if (!name || !type) {
                throw new Error('Organization name and type are required');
            }

            // Check if this is a law firm and route to specialized service
            if (industry === 'law_firm') {
                logInfo('OnboardingService', 'Routing law firm organization to specialized legal onboarding', {
                    userId,
                    firmName: name
                });
                return await this.legalOnboardingService.createLegalOrganization(userId, organizationData);
            }

            // Create or update organization with enhanced data
            if (isUpdate) {
                // Update existing organization with comprehensive data
                const { data: updatedOrg, error: updateError } = await this.supabase
                    .from('organizations')
                    .update({
                        name,
                        organization_type: type,
                        industry,
                        company_size,
                        annual_revenue,
                        website_url,
                        headquarters_location,
                        target_market,
                        company_description: company_description || null,
                        updated_at: new Date().toISOString()
                    })
                    .eq('id', organization.id)
                    .select()
                    .single();
                    
                if (updateError) {
                    throw new Error(`Failed to update organization: ${updateError.message}`);
                }
                organization = updatedOrg;
            } else {
                // Create new organization
                const { data: newOrg, error: createError } = await this.supabase
                    .from('organizations')
                    .insert({
                        name,
                        organization_type: type,
                        industry,
                        company_size,
                        annual_revenue,
                        website_url,
                        headquarters_location,
                        target_market,
                        company_description: company_description || null,
                        status: 'pending_approval', // Will default to pending_approval now
                        owner_user_id: userId
                    })
                    .select()
                    .single();

                if (createError) {
                    throw new Error(`Failed to create organization: ${createError.message}`);
                }
                organization = newOrg;
            }

            logInfo('OnboardingService', 'Organization created with enhanced data', {
                organizationId: organization.id,
                hasCustomerProfile: Object.keys(customer_profile).length > 0,
                hasMarketingProfile: Object.keys(marketing_profile).length > 0
            });

            // Create customer profile if provided
            let customerProfileResult = null;
            if (Object.keys(customer_profile).length > 0) {
                const {
                    primary_contact_phone,
                    primary_contact_title,
                    expected_monthly_call_volume,
                    current_solution,
                    pain_points = [],
                    success_metrics = [],
                    primary_use_cases = [],
                    integration_needs = [],
                    expected_team_size,
                    technical_contact_email,
                    has_existing_phone_system
                } = customer_profile;

                const { data: customerProfile, error: customerError } = await this.supabase
                    .from('organization_customer_profiles')
                    .insert({
                        organization_id: organization.id,
                        primary_contact_phone,
                        primary_contact_title,
                        expected_monthly_call_volume,
                        current_solution,
                        pain_points: JSON.stringify(pain_points),
                        success_metrics: JSON.stringify(success_metrics),
                        primary_use_cases: JSON.stringify(primary_use_cases),
                        integration_needs: JSON.stringify(integration_needs),
                        expected_team_size,
                        technical_contact_email,
                        has_existing_phone_system
                    })
                    .select()
                    .single();

                if (customerError) {
                    logWarn('OnboardingService', 'Failed to create customer profile', { error: customerError.message });
                } else {
                    customerProfileResult = customerProfile;
                    logInfo('OnboardingService', 'Customer profile created', { profileId: customerProfile.id });
                }
            }

            // Create marketing profile if provided
            let marketingProfileResult = null;
            if (Object.keys(marketing_profile).length > 0) {
                const {
                    referral_source,
                    marketing_consent = false,
                    sales_follow_up_consent = false,
                    sms_consent = false,
                    acquisition_campaign,
                    utm_source,
                    utm_medium,
                    utm_campaign,
                    utm_content,
                    utm_term,
                    referral_partner,
                    referral_code
                } = marketing_profile;

                const { data: marketingProfile, error: marketingError } = await this.supabase
                    .from('organization_marketing_profiles')
                    .insert({
                        organization_id: organization.id,
                        referral_source,
                        marketing_consent,
                        sales_follow_up_consent,
                        sms_consent,
                        acquisition_campaign,
                        utm_source,
                        utm_medium,
                        utm_campaign,
                        utm_content,
                        utm_term,
                        referral_partner,
                        referral_code
                    })
                    .select()
                    .single();

                if (marketingError) {
                    logWarn('OnboardingService', 'Failed to create marketing profile', { error: marketingError.message });
                } else {
                    marketingProfileResult = marketingProfile;
                    logInfo('OnboardingService', 'Marketing profile created', { profileId: marketingProfile.id });
                }
            }

            // Set up industry template roles if specified
            let templateApplied = false;
            if (industry) {
                try {
                    await this.industryTemplateService.applyIndustryTemplate(organization.id, industry);
                    templateApplied = true;
                    logInfo('OnboardingService', 'Industry template applied', { organizationId: organization.id, industry });
                } catch (templateError) {
                    logWarn('OnboardingService', 'Failed to apply industry template', {
                        organizationId: organization.id,
                        industry,
                        error: templateError.message
                    });
                }
            }

            // Handle role assignment for organization admin
            let adminAssignment = null;
            
            if (!isUpdate) {
                // New organization - setup complete RBAC system with optional voicemail
                const voicemailOptions = {
                    enableVoicemail: organizationData.enable_voicemail || false,
                    voicemailAreaCode: organizationData.voicemail_area_code || null
                };
                
                try {
                    adminAssignment = await this.organizationService.setupOrganizationRBAC(
                        organization.id,
                        userId,
                        voicemailOptions
                    );
                    logInfo('OnboardingService', 'Set up RBAC system for new organization', {
                        userId,
                        organizationId: organization.id,
                        rolesCreated: adminAssignment.totalRolesCreated,
                        voicemailProvisioned: adminAssignment.voicemailProvisioning?.success || false
                    });
                } catch (rbacError) {
                    logError('OnboardingService', 'RBAC setup failed for new organization', {
                        organizationId: organization.id,
                        userId,
                        error: rbacError.message
                    });
                    
                    // Log the RBAC error but don't fail the entire organization creation
                    try {
                        await this.rbacService.logSystemUserAction(
                            userId,
                            'rbac_setup_failed',
                            'organization',
                            organization.id,
                            {
                                error: rbacError.message,
                                organization_name: organizationData.name,
                                voicemail_options: voicemailOptions
                            }
                        );
                    } catch (auditError) {
                        logWarn('OnboardingService', 'Failed to log RBAC setup error', {
                            error: auditError.message
                        });
                    }
                    
                    // Set a minimal admin assignment to continue
                    adminAssignment = {
                        rbac_setup_failed: true,
                        error: rbacError.message,
                        totalRolesCreated: 0,
                        voicemailProvisioning: { success: false, error: rbacError.message }
                    };
                    
                    logWarn('OnboardingService', 'Continuing organization creation despite RBAC setup failure', {
                        organizationId: organization.id,
                        userId
                    });
                }
            } else {
                // Existing organization - just assign user to existing admin role
                const { data: existingRole } = await this.supabase
                    .from('user_roles')
                    .select('id, roles(slug)')
                    .eq('user_id', userId)
                    .eq('organization_id', organization.id)
                    .single();

                if (!existingRole || !existingRole.roles || existingRole.roles.slug !== 'organization_admin') {
                    // Find existing admin role and assign user to it
                    const { data: adminRole } = await this.supabase
                        .from('roles')
                        .select('id, slug')
                        .eq('organization_id', organization.id)
                        .eq('slug', 'organization_admin')
                        .single();

                    if (adminRole) {
                        // Assign user to existing admin role
                        const { error: assignError } = await this.supabase
                            .from('user_roles')
                            .insert({
                                user_id: userId,
                                role_id: adminRole.id,
                                organization_id: organization.id,
                                is_active: true,
                                assigned_by: userId,
                                assigned_at: new Date().toISOString()
                            });

                        if (assignError) {
                            logWarn('OnboardingService', 'Failed to assign user to existing admin role', {
                                error: assignError.message,
                                userId,
                                organizationId: organization.id
                            });
                        } else {
                            adminAssignment = { role_assigned: true, role_id: adminRole.id };
                            logInfo('OnboardingService', 'Assigned user to existing admin role', {
                                userId,
                                organizationId: organization.id,
                                roleId: adminRole.id
                            });
                        }
                    } else {
                        logWarn('OnboardingService', 'No admin role found for existing organization', {
                            userId,
                            organizationId: organization.id
                        });
                    }
                } else {
                    // User already has admin role
                    adminAssignment = { existing: true, role: existingRole };
                    logInfo('OnboardingService', 'User already has admin role for organization', {
                        userId,
                        organizationId: organization.id
                    });
                }
            }

            // Link active subscriptions to the organization (avoid duplicates)
            for (const subscription of activeSubscriptions) {
                // Check if subscription is already linked to avoid duplicates
                const { data: existingLink } = await this.supabase
                    .from('organization_subscriptions')
                    .select('id')
                    .eq('organization_id', organization.id)
                    .eq('user_subscription_id', subscription.id)
                    .single();

                if (!existingLink) {
                    await this.supabase
                        .from('organization_subscriptions')
                        .insert({
                            organization_id: organization.id,
                            user_subscription_id: subscription.id,
                            is_primary: true
                        });
                    logInfo('OnboardingService', 'Linked subscription to organization', {
                        subscriptionId: subscription.id,
                        organizationId: organization.id
                    });
                } else {
                    logInfo('OnboardingService', 'Subscription already linked to organization', {
                        subscriptionId: subscription.id,
                        organizationId: organization.id
                    });
                }
            }

            // Update user onboarding status
            await this.supabase
                .from('users')
                .update({
                    onboarding_status: 'completed',
                    has_completed_onboarding: true,
                    onboarding_completed_at: new Date().toISOString()
                })
                .eq('id', userId);

            // Determine organization status based on billing model
            // Self-service subscription customers (billing_model === 'subscription') are auto-approved
            // Enterprise/non-subscription customers require manual approval (status: 'pending_approval')
            let finalStatus = 'pending_approval';
            let isSubscriptionOrg = false;
            
            // Fetch the organization's billing model to determine if auto-approval applies
            const { data: orgBillingData, error: billingQueryError } = await this.supabase
                .from('organizations')
                .select('billing_model')
                .eq('id', organization.id)
                .single();
            
            if (billingQueryError) {
                logWarn('OnboardingService', 'Failed to fetch billing model, checking fallback', {
                    organizationId: organization.id,
                    error: billingQueryError.message
                });
            }
            
            // Primary check: billing_model === 'subscription'
            if (orgBillingData?.billing_model === 'subscription') {
                isSubscriptionOrg = true;
            } else if (!orgBillingData?.billing_model || orgBillingData.billing_model === null) {
                // Fallback: Check if org has active subscription records when billing_model is not set
                // This handles legacy orgs or edge cases where billing_model wasn't populated
                try {
                    const { data: subscriptionRecords, error: subError } = await this.supabase
                        .from('organization_subscriptions')
                        .select('id, status')
                        .eq('organization_id', organization.id)
                        .in('status', ['active', 'trialing'])
                        .limit(1);
                    
                    if (subError) {
                        logWarn('OnboardingService', 'Fallback subscription query failed', {
                            organizationId: organization.id,
                            error: subError.message
                        });
                    } else if (subscriptionRecords && subscriptionRecords.length > 0) {
                        isSubscriptionOrg = true;
                        logInfo('OnboardingService', 'Detected subscription via fallback check', {
                            organizationId: organization.id,
                            subscriptionRecordId: subscriptionRecords[0].id,
                            subscriptionStatus: subscriptionRecords[0].status
                        });
                    }
                } catch (fallbackError) {
                    logWarn('OnboardingService', 'Fallback subscription check failed with exception', {
                        organizationId: organization.id,
                        error: fallbackError.message
                    });
                }
            }
            
            if (isSubscriptionOrg) {
                finalStatus = 'active';
                logInfo('OnboardingService', 'Auto-approving subscription customer organization', {
                    organizationId: organization.id,
                    billingModel: orgBillingData?.billing_model,
                    reason: 'Subscription org detected - no manual approval required'
                });
            } else {
                logInfo('OnboardingService', 'Requiring manual approval for non-subscription organization', {
                    organizationId: organization.id,
                    billingModel: orgBillingData?.billing_model || 'not_set',
                    reason: 'Enterprise or unknown billing model - requires manual review'
                });
            }

            // Mark organization setup as completed with appropriate status
            await this.supabase
                .from('organizations')
                .update({
                    setup_completed: true,
                    status: finalStatus,
                    approval_submitted_at: new Date().toISOString()
                })
                .eq('id', organization.id);

            // Log the comprehensive onboarding event
            await this.rbacService.logSystemUserAction(
                userId,
                isUpdate ? 'comprehensive_organization_updated' : 'comprehensive_organization_created',
                'organization',
                organization.id,
                {
                    organization_name: name,
                    organization_type: type,
                    industry: industry,
                    company_size: company_size,
                    annual_revenue: annual_revenue,
                    target_market: target_market,
                    has_customer_profile: !!customerProfileResult,
                    has_marketing_profile: !!marketingProfileResult,
                    template_applied: templateApplied,
                    admin_assigned: !!adminAssignment,
                    subscriptions_linked: activeSubscriptions.length,
                    is_update: isUpdate
                }
            );

            // Send welcome email
            try {
                await this.emailService.sendOrganizationWelcomeEmail(
                    user.email,
                    user.full_name,
                    organization.name
                );
            } catch (emailError) {
                logWarn('OnboardingService', 'Failed to send welcome email', { error: emailError.message });
            }

            // Trigger business intelligence gathering if website URL provided
            let businessIntelligenceResult = null;
            if (organization.website_url) {
                try {
                    onboardingIntelligenceLog('🚀 INITIATING business intelligence analysis during onboarding', {
                        organizationId: organization.id,
                        websiteUrl: organization.website_url,
                        businessName: organization.name,
                        industry: industry,
                        businessType: type
                    });

                    // Start business intelligence gathering (async, don't wait)
                    this.businessIntelligenceService.analyzeBusinessForAI(
                        organization.id,
                        organization.website_url,
                        organization.name,
                        {
                            industry: industry,
                            business_type: type,
                            company_size: company_size
                        }
                    ).then(intelResult => {
                        onboardingIntelligenceLog('✅ COMPLETED business intelligence analysis during onboarding', {
                            organizationId: organization.id,
                            confidenceScore: intelResult.confidence_score,
                            hasBusinessHours: !!intelResult.business_hours,
                            hasServices: !!intelResult.services_summary,
                            hasContactInfo: !!intelResult.contact_info,
                            businessName: organization.name
                        });
                    }).catch(intelError => {
                        onboardingIntelligenceLog('❌ FAILED business intelligence analysis during onboarding', {
                            organizationId: organization.id,
                            error: intelError.message,
                            businessName: organization.name,
                            websiteUrl: organization.website_url
                        });
                    });

                    businessIntelligenceResult = { status: 'initiated', message: 'Business intelligence analysis started' };
                } catch (intelError) {
                    onboardingIntelligenceLog('⚠️ FAILED to initiate business intelligence analysis', {
                        organizationId: organization.id,
                        error: intelError.message,
                        businessName: organization.name,
                        websiteUrl: organization.website_url
                    });
                    businessIntelligenceResult = { status: 'failed', error: intelError.message };
                }
            }

            logInfo('OnboardingService', 'Successfully created comprehensive organization', {
                organizationId: organization.id,
                customerProfile: !!customerProfileResult,
                marketingProfile: !!marketingProfileResult,
                templateApplied,
                businessIntelligenceInitiated: !!businessIntelligenceResult
            });

            return {
                organization,
                customer_profile: customerProfileResult,
                marketing_profile: marketingProfileResult,
                admin_assignment: adminAssignment,
                template_applied: templateApplied,
                subscriptions: activeSubscriptions,
                business_intelligence: businessIntelligenceResult,
                user_profile: {
                    id: user.id,
                    email: user.email,
                    full_name: user.full_name,
                    onboarding_completed: true
                }
            };

        } catch (error) {
            logError('OnboardingService', 'Error creating comprehensive organization', {
                userId,
                organizationData,
                error: error.message
            });
            
            // Log the failed attempt
            await this.rbacService.logSystemUserAction(
                userId,
                'comprehensive_organization_creation_failed',
                'organization',
                null,
                {
                    error: error.message,
                    organization_data: organizationData
                }
            );

            throw error;
        }
    }

    /**
     * Join an existing organization via invitation
     * @param {string} userId - User ID
     * @param {string} invitationToken - Invitation token
     * @returns {Promise<Object>} Organization and role assignment
     */
    async joinOrganizationByInvitation(userId, invitationToken) {
        try {
            // Validate user
            const { data: user, error: userError } = await this.supabase
                .from('users')
                .select('id, email, first_name, last_name, status')
                .eq('id', userId)
                .single();

            if (userError || !user || user.status !== 'active') {
                throw new Error('User not found or not active');
            }

            // Find valid invitation
            const { data: invitation, error: inviteError } = await this.supabase
                .from('organization_invitations')
                .select(`
                    id,
                    organization_id,
                    email,
                    role_slug,
                    status,
                    expires_at,
                    created_by,
                    organization:organizations(name, type)
                `)
                .eq('token', invitationToken)
                .eq('status', 'pending')
                .single();

            if (inviteError || !invitation) {
                throw new Error('Invalid or expired invitation');
            }

            // Check if invitation has expired
            if (new Date(invitation.expires_at) < new Date()) {
                await this.supabase
                    .from('organization_invitations')
                    .update({ status: 'expired' })
                    .eq('id', invitation.id);
                
                throw new Error('Invitation has expired');
            }

            // Verify email matches if specified in invitation
            if (invitation.email && invitation.email !== user.email) {
                throw new Error('This invitation is for a different email address');
            }

            // Check if user is already in this organization
            const { data: existingRole } = await this.supabase
                .from('user_roles')
                .select('id')
                .eq('user_id', userId)
                .eq('organization_id', invitation.organization_id)
                .single();

            if (existingRole) {
                throw new Error('User is already a member of this organization');
            }

            // Assign role to user
            const roleAssignment = await this.organizationAdminService.assignUserToRole(
                invitation.organization_id,
                userId,
                invitation.role_slug,
                invitation.created_by
            );

            // Mark invitation as accepted
            await this.supabase
                .from('organization_invitations')
                .update({ 
                    status: 'accepted',
                    accepted_at: new Date().toISOString(),
                    accepted_by: userId
                })
                .eq('id', invitation.id);

            // Log the event
            await this.rbacService.logSystemUserAction(
                userId,
                'organization_joined',
                'organization',
                invitation.organization_id,
                {
                    organization_name: invitation.organization.name,
                    role_assigned: invitation.role_slug,
                    invitation_id: invitation.id
                }
            );

            return {
                organization: invitation.organization,
                role_assignment: roleAssignment,
                invitation_accepted: true
            };

        } catch (error) {
            console.error('[OnboardingService] Error joining organization:', error);
            
            await this.rbacService.logSystemUserAction(
                userId,
                'organization_join_failed',
                'organization',
                null,
                {
                    error: error.message,
                    invitation_token: invitationToken
                }
            );

            throw error;
        }
    }

    /**
     * Request to join an organization
     * @param {string} userId - User ID
     * @param {string} organizationId - Organization ID
     * @param {string} message - Optional message to organization admins
     * @returns {Promise<Object>} Join request
     */
    async requestToJoinOrganization(userId, organizationId, message = '') {
        try {
            // Validate user
            const { data: user, error: userError } = await this.supabase
                .from('users')
                .select('id, email, first_name, last_name, status')
                .eq('id', userId)
                .single();

            if (userError || !user || user.status !== 'active') {
                throw new Error('User not found or not active');
            }

            // Validate organization exists
            const { data: organization, error: orgError } = await this.supabase
                .from('organizations')
                .select('id, name, type, status')
                .eq('id', organizationId)
                .single();

            if (orgError || !organization || organization.status !== 'active') {
                throw new Error('Organization not found or not active');
            }

            // Check if user is already in organization
            const { data: existingRole } = await this.supabase
                .from('user_roles')
                .select('id')
                .eq('user_id', userId)
                .eq('organization_id', organizationId)
                .single();

            if (existingRole) {
                throw new Error('User is already a member of this organization');
            }

            // Check for existing pending request
            const { data: existingRequest } = await this.supabase
                .from('organization_join_requests')
                .select('id')
                .eq('user_id', userId)
                .eq('organization_id', organizationId)
                .eq('status', 'pending')
                .single();

            if (existingRequest) {
                throw new Error('A join request is already pending for this organization');
            }

            // Create join request
            const { data: joinRequest, error: requestError } = await this.supabase
                .from('organization_join_requests')
                .insert({
                    user_id: userId,
                    organization_id: organizationId,
                    message: message,
                    status: 'pending',
                    created_at: new Date().toISOString()
                })
                .select()
                .single();

            if (requestError) {
                throw new Error('Failed to create join request');
            }

            // Notify organization admins
            const { data: admins } = await this.supabase
                .from('user_roles')
                .select(`
                    user:users(email, first_name),
                    role:roles(slug)
                `)
                .eq('organization_id', organizationId)
                .eq('role.slug', 'organization_admin');

            // Send notification emails to admins
            if (admins && admins.length > 0) {
                for (const admin of admins) {
                    try {
                        await this.emailService.sendJoinRequestNotification(
                            admin.user.email,
                            admin.user.first_name,
                            organization.name,
                            `${user.first_name} ${user.last_name}`,
                            user.email,
                            message
                        );
                    } catch (emailError) {
                        console.warn('Failed to send join request notification:', emailError);
                    }
                }
            }

            // Log the event
            await this.rbacService.logSystemUserAction(
                userId,
                'organization_join_requested',
                'organization',
                organizationId,
                {
                    organization_name: organization.name,
                    request_id: joinRequest.id,
                    message: message
                }
            );

            return {
                join_request: joinRequest,
                organization: organization,
                notification_sent: admins ? admins.length : 0
            };

        } catch (error) {
            console.error('[OnboardingService] Error requesting to join organization:', error);
            
            await this.rbacService.logSystemUserAction(
                userId,
                'organization_join_request_failed',
                'organization',
                organizationId,
                {
                    error: error.message,
                    message: message
                }
            );

            throw error;
        }
    }

    /**
     * Get available subscription plans for plan selection
     * @param {string} serviceType - Optional service type filter
     * @returns {Promise<Array>} Available subscription plans
     */
    async getAvailableSubscriptionPlans(serviceType = null) {
        try {
            logInfo('OnboardingService', 'Getting available subscription plans', { serviceType });
            return await this.subscriptionService.getAvailablePlans(serviceType);
        } catch (error) {
            logError('OnboardingService', 'Error getting subscription plans', { error: error.message });
            return [];
        }
    }

    /**
     * Select subscription plan for user (part of onboarding)
     * @param {string} userId - User ID
     * @param {string} planId - Subscription plan ID
     * @param {string} stripeSubscriptionId - Optional Stripe subscription ID
     * @returns {Promise<Object>} Created subscription
     */
    async selectSubscriptionPlan(userId, planId, stripeSubscriptionId = null) {
        try {
            logInfo('OnboardingService', 'User selecting subscription plan', { userId, planId });

            // Verify user exists and is in correct onboarding state
            const { data: user, error: userError } = await this.supabase
                .from('users')
                .select('id, onboarding_status, status')
                .eq('id', userId)
                .single();

            if (userError || !user) {
                throw new Error('User not found');
            }

            if (user.status !== 'active') {
                throw new Error('User account is not active');
            }

            if (user.onboarding_status !== 'pending_plan_selection') {
                throw new Error('User is not in plan selection stage');
            }

            // Create subscription
            const subscription = await this.subscriptionService.createSubscription(
                userId,
                planId,
                stripeSubscriptionId
            );

            // Update user onboarding status to next stage
            await this.supabase
                .from('users')
                .update({
                    onboarding_status: 'pending_organization_setup'
                })
                .eq('id', userId);

            // Log the event
            await this.rbacService.logSystemUserAction(
                userId,
                'subscription_plan_selected',
                'subscription',
                subscription.id,
                {
                    plan_id: planId,
                    stripe_subscription_id: stripeSubscriptionId
                }
            );

            logInfo('OnboardingService', 'Successfully selected subscription plan', { userId, subscriptionId: subscription.id });

            return subscription;
        } catch (error) {
            logError('OnboardingService', 'Error selecting subscription plan', { userId, planId, error: error.message });
            throw error;
        }
    }

    /**
     * Get available industry templates for organization setup
     * @returns {Promise<Array>} Available industry templates
     */
    async getAvailableIndustryTemplates() {
        try {
            return await this.industryTemplateService.getAllIndustryTemplates();
        } catch (error) {
            logError('OnboardingService', 'Error getting industry templates', { error: error.message });
            return [];
        }
    }

    /**
     * Get user's onboarding status including subscription information
     * @param {string} userId - User ID
     * @returns {Promise<Object>} Onboarding status
     */
    async getUserOnboardingStatus(userId) {
        try {
            logInfo('OnboardingService', 'Getting user onboarding status', { userId });

            // Get user info including onboarding status
            const { data: user, error: userError } = await this.supabase
                .from('users')
                .select('id, email, onboarding_status, has_completed_onboarding')
                .eq('id', userId)
                .single();

            if (userError || !user) {
                throw new Error('User not found');
            }

            // Get user's subscriptions
            const subscriptions = await this.subscriptionService.getUserSubscriptions(userId);
            const activeSubscriptions = subscriptions.filter(sub => sub.status === 'active');

            // Get user's organizations
            const { data: userRoles } = await this.supabase
                .from('user_roles')
                .select(`
                    organization_id,
                    organization:organizations(name, type, status),
                    role:roles(name, slug)
                `)
                .eq('user_id', userId);

            // Get pending join requests
            const { data: joinRequests } = await this.supabase
                .from('organization_join_requests')
                .select(`
                    id,
                    organization_id,
                    status,
                    created_at,
                    organization:organizations(name, type)
                `)
                .eq('user_id', userId)
                .eq('status', 'pending');

            // Get pending invitations
            let pendingInvitations = [];
            if (user.email) {
                const { data: invitations } = await this.supabase
                    .from('organization_invitations')
                    .select(`
                        id,
                        organization_id,
                        role_slug,
                        expires_at,
                        organization:organizations(name, type)
                    `)
                    .eq('email', user.email)
                    .eq('status', 'pending')
                    .gt('expires_at', new Date().toISOString());

                pendingInvitations = invitations || [];
            }

            const hasOrganizations = userRoles && userRoles.length > 0;
            const isAdmin = userRoles && userRoles.some(role =>
                role.role.slug === 'organization_admin'
            );

            // Determine next onboarding step
            let nextStep = null;
            let canProceed = false;

            switch (user.onboarding_status) {
                case 'pending_plan_selection':
                    nextStep = 'select_subscription_plan';
                    canProceed = true;
                    break;
                case 'pending_organization_setup':
                    nextStep = 'create_organization';
                    canProceed = activeSubscriptions.length > 0;
                    break;
                case 'completed':
                    nextStep = null;
                    canProceed = true;
                    break;
                default:
                    nextStep = 'select_subscription_plan';
                    canProceed = true;
            }

            return {
                onboarding_status: user.onboarding_status,
                has_completed_onboarding: user.has_completed_onboarding,
                next_step: nextStep,
                can_proceed: canProceed,
                subscriptions: {
                    total: subscriptions.length,
                    active: activeSubscriptions.length,
                    subscriptions: subscriptions
                },
                organizations: {
                    total: userRoles ? userRoles.length : 0,
                    is_admin: isAdmin,
                    organizations: userRoles || []
                },
                pending_actions: {
                    join_requests: joinRequests || [],
                    invitations: pendingInvitations
                },
                // Legacy fields for backward compatibility
                has_organizations: hasOrganizations,
                is_admin: isAdmin,
                pending_join_requests: joinRequests || [],
                pending_invitations: pendingInvitations,
                onboarding_complete: user.has_completed_onboarding
            };

        } catch (error) {
            logError('OnboardingService', 'Error getting onboarding status', { userId, error: error.message });
            throw error;
        }
    }

    /**
     * Skip onboarding (for existing users or special cases)
     * @param {string} userId - User ID
     * @returns {Promise<Object>} Updated user
     */
    async skipOnboarding(userId) {
        try {
            logInfo('OnboardingService', 'Skipping onboarding for user', { userId });

            const { data: user, error } = await this.supabase
                .from('users')
                .update({
                    onboarding_status: 'completed',
                    has_completed_onboarding: true,
                    onboarding_completed_at: new Date().toISOString()
                })
                .eq('id', userId)
                .select('*')
                .single();

            if (error) {
                throw new Error(`Failed to skip onboarding: ${error.message}`);
            }

            // Log the event
            await this.rbacService.logSystemUserAction(
                userId,
                'onboarding_skipped',
                'user',
                userId,
                { reason: 'manual_skip' }
            );

            return user;
        } catch (error) {
            logError('OnboardingService', 'Error skipping onboarding', { userId, error: error.message });
            throw error;
        }
    }

    /**
     * Create subscription and initiate payment process
     */
    async createSubscriptionAndInitiatePayment(userId, planId) {
        try {
            logInfo('OnboardingService', 'Creating subscription and initiating payment', { userId, planId });

            // Validate user exists and is in correct onboarding state
            const { data: user, error: userError } = await this.supabase
                .from('users')
                .select('id, email, full_name, onboarding_status, status')
                .eq('id', userId)
                .single();

            if (userError || !user) {
                throw new Error('User not found');
            }

            if (user.status !== 'active') {
                throw new Error('User account is not active');
            }

            // Create subscription with Stripe integration
            const result = await this.subscriptionService.createSubscriptionWithStripe(
                userId,
                planId,
                null // No organization yet
            );

            // Update user onboarding status to next stage
            await this.supabase
                .from('users')
                .update({
                    onboarding_status: 'pending_organization_setup'
                })
                .eq('id', userId);

            // Log the event
            await this.rbacService.logSystemUserAction(
                userId,
                'subscription_created_onboarding',
                'subscription',
                result.subscription.id,
                {
                    plan_id: planId,
                    stripe_subscription_id: result.stripe_subscription.id,
                    requires_action: result.requires_action
                }
            );

            logInfo('OnboardingService', 'Successfully created subscription and initiated payment', {
                userId,
                subscriptionId: result.subscription.id,
                requiresAction: result.requires_action
            });

            return result;
        } catch (error) {
            logError('OnboardingService', 'Error creating subscription and initiating payment', {
                userId,
                planId,
                error: error.message
            });
            throw error;
        }
    }

    /**
     * Complete organization setup after successful payment
     * @param {string} userId - User ID
     * @param {Object} organizationData - Organization data
     * @param {string} subscriptionId - Subscription ID
     * @param {Object} userData - Optional user personal data (first_name, last_name)
     */
    async completeOrganizationSetup(userId, organizationData, subscriptionId, userData = null) {
        try {
            logInfo('OnboardingService', 'Completing organization setup', {
                userId,
                organizationData,
                subscriptionId,
                hasUserData: !!userData
            });

            // Validate user exists and has paid subscription
            const { data: user, error: userError } = await this.supabase
                .from('users')
                .select('id, email, full_name, status, onboarding_status')
                .eq('id', userId)
                .single();

            if (userError || !user) {
                throw new Error('User not found');
            }

            if (user.status !== 'active') {
                throw new Error('User account is not active');
            }

            // Update user personal info if provided (first_name, last_name)
            if (userData && (userData.first_name || userData.last_name)) {
                const fullName = [userData.first_name, userData.last_name].filter(Boolean).join(' ');
                const userUpdateData = {
                    updated_at: new Date().toISOString()
                };
                
                if (fullName) {
                    userUpdateData.full_name = fullName;
                }
                
                const { error: userUpdateError } = await this.supabase
                    .from('users')
                    .update(userUpdateData)
                    .eq('id', userId);
                
                if (userUpdateError) {
                    logWarn('OnboardingService', 'Failed to update user personal info', {
                        userId,
                        error: userUpdateError.message
                    });
                    // Don't fail the entire process if user update fails
                } else {
                    logInfo('OnboardingService', 'Updated user personal info', {
                        userId,
                        fullName
                    });
                }
            }

            // Verify subscription exists and is active or trialing (trial promo codes create trialing subscriptions)
            let userSubscriptions = await this.subscriptionService.getUserSubscriptions(userId, 'active');
            let subscription = userSubscriptions.find(sub => sub.id === subscriptionId);
            
            // If not found in active, check for trialing subscriptions (free trial promo codes)
            if (!subscription) {
                const trialingSubscriptions = await this.subscriptionService.getUserSubscriptions(userId, 'trialing');
                subscription = trialingSubscriptions.find(sub => sub.id === subscriptionId);
            }
            
            // If still not found, check organization_subscriptions directly
            // (subscriptions created via promo code flow are stored directly in organization_subscriptions)
            if (!subscription) {
                const { data: orgSubscription, error: orgSubError } = await this.supabase
                    .from('organization_subscriptions')
                    .select('id, status, metadata, organization_id')
                    .eq('id', subscriptionId)
                    .in('status', ['active', 'trialing'])
                    .single();
                
                if (orgSubscription) {
                    logInfo('OnboardingService', 'Found subscription in organization_subscriptions', {
                        subscriptionId,
                        status: orgSubscription.status,
                        organizationId: orgSubscription.organization_id
                    });
                    subscription = orgSubscription;
                }
            }
            
            if (!subscription) {
                throw new Error('Active subscription not found. Please complete payment first.');
            }

            // Validate required organization data
            const { 
                name, 
                type, 
                industry, 
                description,
                // Marketing/consent data
                marketing_consent = false,
                sales_follow_up_consent = false,
                sms_consent = false,
                referral_source,
                utm_source,
                utm_medium,
                utm_campaign,
                utm_term,
                utm_content,
                // Customer profile data
                customer_profile = {}
            } = organizationData;
            if (!name || !type) {
                throw new Error('Organization name and type are required');
            }

            // Check if user already has organizations
            const { data: existingRoles } = await this.supabase
                .from('user_roles')
                .select(`
                    organization_id,
                    organizations!inner(
                        id,
                        name,
                        status,
                        setup_completed,
                        industry_template_id
                    )
                `)
                .eq('user_id', userId)
                .limit(1);

            let organization;

            if (existingRoles && existingRoles.length > 0) {
                const existingOrg = existingRoles[0].organizations;
                
                // If organization is already active AND setup is completed, don't allow creating another
                // But if active with setup_completed=false, this means subscription was created but wizard not finished
                if (existingOrg.status === 'active' && existingOrg.setup_completed === true) {
                    throw new Error('User is already part of an active organization');
                }
                
                // If organization is active but setup not completed, this can happen for subscription orgs
                // Subscription orgs are set to 'active' immediately, but wizard hasn't finished yet
                if (existingOrg.status === 'active' && existingOrg.setup_completed !== true) {
                    // Check if this is a subscription organization - they should stay active
                    const { data: orgBillingData } = await this.supabase
                        .from('organizations')
                        .select('billing_model')
                        .eq('id', existingOrg.id)
                        .single();
                    
                    const isSubscriptionOrg = orgBillingData?.billing_model === 'subscription';
                    
                    if (isSubscriptionOrg) {
                        logInfo('OnboardingService', 'Subscription org completing wizard - keeping active status', {
                            userId,
                            organizationId: existingOrg.id,
                            currentStatus: existingOrg.status,
                            billingModel: orgBillingData?.billing_model
                        });
                        
                        // Keep the organization active since it's a subscription customer
                        const { data: updatedOrg, error: updateError } = await this.supabase
                            .from('organizations')
                            .update({
                                name,
                                organization_type: type,
                                industry,
                                description,
                                status: 'active', // Keep active for subscription customers
                                setup_completed: true,
                                updated_at: new Date().toISOString()
                            })
                            .eq('id', existingOrg.id)
                            .select()
                            .single();

                        if (updateError || !updatedOrg) {
                            throw new Error('Failed to update existing organization');
                        }

                        organization = updatedOrg;
                    } else {
                        logWarn('OnboardingService', 'UNEXPECTED: Found active non-subscription organization with incomplete setup - transitioning to pending_approval', {
                            userId,
                            organizationId: existingOrg.id,
                            currentStatus: existingOrg.status,
                            setupCompleted: existingOrg.setup_completed,
                            billingModel: orgBillingData?.billing_model,
                            action: 'Transitioning to pending_approval for admin review'
                        });

                        // Update the existing organization and transition to pending_approval (not keeping active)
                        const { data: updatedOrg, error: updateError } = await this.supabase
                            .from('organizations')
                            .update({
                                name,
                                organization_type: type,
                                industry,
                                description,
                                status: 'pending_approval', // Transition to pending_approval for admin review
                                setup_completed: true,
                                updated_at: new Date().toISOString()
                            })
                            .eq('id', existingOrg.id)
                            .select()
                            .single();

                        if (updateError || !updatedOrg) {
                            throw new Error('Failed to update existing organization');
                        }

                        organization = updatedOrg;
                    }
                } else if (existingOrg.status === 'pending_setup') {
                    logInfo('OnboardingService', 'Updating existing organization from pending_setup to pending_approval', {
                        userId,
                        organizationId: existingOrg.id,
                        currentStatus: existingOrg.status
                    });

                    // Update the existing organization with complete setup data and move to pending approval
                    const { data: updatedOrg, error: updateError } = await this.supabase
                        .from('organizations')
                        .update({
                            name,
                            organization_type: type,
                            industry,
                            description,
                            status: 'pending_approval', // Move to pending approval for admin review
                            setup_completed: true,
                            updated_at: new Date().toISOString()
                        })
                        .eq('id', existingOrg.id)
                        .select()
                        .single();

                    if (updateError || !updatedOrg) {
                        throw new Error('Failed to update existing organization');
                    }

                    organization = updatedOrg;
                } else if (existingOrg.status === 'pending_approval') {
                    // Organization is already pending approval - allow updates to the submission
                    logInfo('OnboardingService', 'Updating organization already in pending_approval', {
                        userId,
                        organizationId: existingOrg.id,
                        currentStatus: existingOrg.status
                    });

                    // Update the existing organization data while keeping pending_approval status
                    const { data: updatedOrg, error: updateError } = await this.supabase
                        .from('organizations')
                        .update({
                            name,
                            organization_type: type,
                            industry,
                            description,
                            status: 'pending_approval', // Keep pending approval status
                            setup_completed: true,
                            updated_at: new Date().toISOString()
                        })
                        .eq('id', existingOrg.id)
                        .select()
                        .single();

                    if (updateError || !updatedOrg) {
                        throw new Error('Failed to update existing organization');
                    }

                    organization = updatedOrg;
                } else {
                    throw new Error('User is already part of an organization');
                }
            } else {
                // No existing user_roles found - this is unexpected if subscriptionId was provided
                // because SubscriptionService should have created the org and user_roles
                logWarn('OnboardingService', 'UNEXPECTED: No user_roles found during organization setup', {
                    userId,
                    subscriptionId,
                    hasSubscription: !!subscription,
                    action: 'Checking if subscription org exists before creating new one'
                });

                // Check if there's an organization linked to this subscription that we should use
                if (subscription && subscription.organization_id) {
                    logError('OnboardingService', 'CRITICAL: Subscription has org but user has no role - possible role insertion failure', {
                        userId,
                        subscriptionId,
                        subscriptionOrgId: subscription.organization_id
                    });
                    throw new Error('Organization setup failed: User role not found for subscription organization. Please contact support.');
                }

                // Legacy fallback: Create new organization with pending_approval status (NOT active)
                // Since wizard is being completed, go directly to pending_approval for admin review
                // This should rarely happen - only for edge cases without subscriptions
                logWarn('OnboardingService', 'Creating new organization via fallback path with pending_approval status', {
                    userId,
                    subscriptionId,
                    reason: 'No existing organization or subscription organization found'
                });

                organization = await this.organizationService.createOrganization({
                    name,
                    type,
                    industry,
                    description,
                    created_by: userId,
                    status: 'pending_approval', // Wizard complete, requires admin approval (never active)
                    setup_completed: true,
                    owner_user_id: userId,
                    industry_template_id: null
                });
            }

            // Apply industry template if specified
            let templateApplied = false;
            if (industry) {
                try {
                    const template = await this.industryTemplateService.applyIndustryTemplate(organization.id, industry);
                    if (template) {
                        // Update organization with template ID
                        await this.supabase
                            .from('organizations')
                            .update({ industry_template_id: template.id })
                            .eq('id', organization.id);
                        templateApplied = true;
                        logInfo('OnboardingService', 'Applied industry template', {
                            organizationId: organization.id,
                            templateId: template.id
                        });
                    }
                } catch (templateError) {
                    logWarn('OnboardingService', 'Failed to apply industry template', {
                        organizationId: organization.id,
                        industry,
                        error: templateError.message
                    });
                    // Don't fail the entire process if template application fails
                }
            }

            // Admin assignment is already handled by OrganizationService.setupOrganizationRBAC()
            // No need to assign admin role again here

            // Link active subscription to the organization
            await this.supabase
                .from('organization_subscriptions')
                .insert({
                    organization_id: organization.id,
                    user_subscription_id: subscription.id,
                    is_primary: true
                });

            // Update organization with Stripe customer ID from subscription
            if (subscription.metadata?.stripe_customer_id) {
                await this.supabase
                    .from('organizations')
                    .update({
                        stripe_customer_id: subscription.metadata.stripe_customer_id
                    })
                    .eq('id', organization.id);
            }

            // Update user onboarding status to completed
            await this.supabase
                .from('users')
                .update({
                    onboarding_status: 'completed',
                    has_completed_onboarding: true,
                    onboarding_completed_at: new Date().toISOString()
                })
                .eq('id', userId);

            // Save marketing profile with consent data (including SMS consent for 10DLC compliance)
            const hasMarketingData = marketing_consent || sales_follow_up_consent || sms_consent || 
                                     referral_source || utm_source || utm_medium || utm_campaign;
            
            if (hasMarketingData) {
                try {
                    // Check if marketing profile already exists
                    const { data: existingProfile } = await this.supabase
                        .from('organization_marketing_profiles')
                        .select('id')
                        .eq('organization_id', organization.id)
                        .single();

                    if (existingProfile) {
                        // Update existing profile
                        await this.supabase
                            .from('organization_marketing_profiles')
                            .update({
                                marketing_consent,
                                sales_follow_up_consent,
                                sms_consent,
                                referral_source,
                                utm_source,
                                utm_medium,
                                utm_campaign,
                                utm_term,
                                utm_content,
                                updated_at: new Date().toISOString()
                            })
                            .eq('id', existingProfile.id);
                    } else {
                        // Insert new profile
                        await this.supabase
                            .from('organization_marketing_profiles')
                            .insert({
                                organization_id: organization.id,
                                marketing_consent,
                                sales_follow_up_consent,
                                sms_consent,
                                referral_source,
                                utm_source,
                                utm_medium,
                                utm_campaign,
                                utm_term,
                                utm_content
                            });
                    }
                    
                    logInfo('OnboardingService', 'Saved marketing/consent profile', {
                        organizationId: organization.id,
                        smsConsent: sms_consent,
                        marketingConsent: marketing_consent
                    });
                } catch (marketingError) {
                    logWarn('OnboardingService', 'Failed to save marketing profile', {
                        organizationId: organization.id,
                        error: marketingError.message
                    });
                    // Don't fail the entire process if marketing profile fails
                }
            }

            // Save customer profile data if provided
            if (Object.keys(customer_profile).length > 0) {
                try {
                    const { data: existingCustomerProfile } = await this.supabase
                        .from('organization_customer_profiles')
                        .select('id')
                        .eq('organization_id', organization.id)
                        .single();

                    if (existingCustomerProfile) {
                        await this.supabase
                            .from('organization_customer_profiles')
                            .update({
                                ...customer_profile,
                                updated_at: new Date().toISOString()
                            })
                            .eq('id', existingCustomerProfile.id);
                    } else {
                        await this.supabase
                            .from('organization_customer_profiles')
                            .insert({
                                organization_id: organization.id,
                                ...customer_profile
                            });
                    }
                    
                    logInfo('OnboardingService', 'Saved customer profile', {
                        organizationId: organization.id
                    });
                } catch (customerError) {
                    logWarn('OnboardingService', 'Failed to save customer profile', {
                        organizationId: organization.id,
                        error: customerError.message
                    });
                }
            }

            // Log the onboarding completion event
            await this.rbacService.logSystemUserAction(
                userId,
                'onboarding_completed',
                'organization',
                organization.id,
                {
                    organization_name: name,
                    organization_type: type,
                    industry: industry,
                    industry_template_applied: templateApplied,
                    admin_assigned: true,
                    subscription_linked: true,
                    subscription_id: subscription.id,
                    voicemail_enabled: organizationData.enable_voicemail || false,
                    voicemail_provisioned: organization.rbac_setup?.voicemailProvisioning?.success || false
                }
            );

            // Send welcome email
            try {
                await this.emailService.sendOrganizationWelcomeEmail(
                    user.email,
                    user.full_name,
                    organization.name
                );
            } catch (emailError) {
                logWarn('OnboardingService', 'Failed to send welcome email', { error: emailError.message });
            }

            logInfo('OnboardingService', 'Successfully completed organization setup', {
                organizationId: organization.id,
                userId,
                templateApplied
            });

            return {
                organization,
                admin_assignment: { success: true, handled_by_rbac_setup: true },
                subscription,
                template_applied: templateApplied,
                user_profile: {
                    id: user.id,
                    email: user.email,
                    full_name: user.full_name,
                    onboarding_completed: true
                }
            };

        } catch (error) {
            logError('OnboardingService', 'Error completing organization setup', {
                userId,
                organizationData,
                subscriptionId,
                error: error.message
            });
            
            // Log the failed attempt
            await this.rbacService.logSystemUserAction(
                userId,
                'organization_setup_failed',
                'organization',
                null,
                {
                    error: error.message,
                    organization_data: organizationData,
                    subscription_id: subscriptionId
                }
            );

            throw error;
        }
    }

    /**
     * Complete onboarding flow: subscription -> payment -> organization
     * This is the main method for the new enhanced flow
     */
    async completeOnboardingFlow(userId, planId, organizationData) {
        try {
            logInfo('OnboardingService', 'Starting complete onboarding flow', {
                userId,
                planId,
                organizationData
            });

            // Step 1: Create subscription and initiate payment
            const subscriptionResult = await this.createSubscriptionAndInitiatePayment(userId, planId);

            // If payment requires action (3D Secure, etc.), return early for client to handle
            if (subscriptionResult.requires_action) {
                return {
                    step: 'payment_action_required',
                    subscription: subscriptionResult.subscription,
                    client_secret: subscriptionResult.client_secret,
                    next_step: 'complete_organization_setup'
                };
            }

            // Step 2: If payment succeeded immediately, complete organization setup
            const organizationResult = await this.completeOrganizationSetup(
                userId,
                organizationData,
                subscriptionResult.subscription.id
            );

            return {
                step: 'completed',
                subscription: organizationResult.subscription,
                organization: organizationResult.organization,
                template_applied: organizationResult.template_applied,
                user_profile: organizationResult.user_profile
            };

        } catch (error) {
            logError('OnboardingService', 'Error in complete onboarding flow', {
                userId,
                planId,
                error: error.message
            });
            throw error;
        }
    }

    /**
     * Get user's onboarding status with enhanced details
     */
    async getUserOnboardingStatusEnhanced(userId) {
        try {
            logInfo('OnboardingService', 'Getting enhanced user onboarding status', { userId });

            // Get user info including onboarding status
            const { data: user, error: userError } = await this.supabase
                .from('users')
                .select('id, email, full_name, onboarding_status, has_completed_onboarding')
                .eq('id', userId)
                .single();

            if (userError || !user) {
                throw new Error('User not found');
            }

            // Get user's subscriptions
            const subscriptions = await this.subscriptionService.getUserSubscriptions(userId);
            const activeSubscriptions = subscriptions.filter(sub => sub.status === 'active');
            const pendingSubscriptions = subscriptions.filter(sub =>
                ['incomplete', 'incomplete_expired', 'trialing'].includes(sub.status)
            );

            // Get user's organizations
            const { data: userRoles } = await this.supabase
                .from('user_roles')
                .select(`
                    organization_id,
                    organization:organizations(id, name, type, status, industry, industry_template_id),
                    role:roles(name, slug)
                `)
                .eq('user_id', userId);

            // Determine next onboarding step
            let nextStep = null;
            let canProceed = false;

            switch (user.onboarding_status) {
                case 'pending_plan_selection':
                    nextStep = 'select_subscription_plan';
                    canProceed = true;
                    break;
                case 'pending_organization_setup':
                    nextStep = 'create_organization';
                    canProceed = activeSubscriptions.length > 0;
                    break;
                case 'completed':
                    nextStep = null;
                    canProceed = true;
                    break;
                default:
                    nextStep = 'select_subscription_plan';
                    canProceed = true;
            }

            const hasOrganizations = userRoles && userRoles.length > 0;
            const isAdmin = userRoles && userRoles.some(role =>
                role.role.slug === 'organization_admin'
            );

            return {
                onboarding_status: user.onboarding_status,
                has_completed_onboarding: user.has_completed_onboarding,
                next_step: nextStep,
                can_proceed: canProceed,
                user_profile: {
                    id: user.id,
                    email: user.email,
                    full_name: user.full_name
                },
                subscriptions: {
                    total: subscriptions.length,
                    active: activeSubscriptions.length,
                    pending: pendingSubscriptions.length,
                    subscriptions: subscriptions
                },
                organizations: {
                    total: userRoles ? userRoles.length : 0,
                    is_admin: isAdmin,
                    organizations: userRoles || []
                },
                // Legacy fields for backward compatibility
                has_organizations: hasOrganizations,
                onboarding_complete: user.has_completed_onboarding
            };

        } catch (error) {
            logError('OnboardingService', 'Error getting enhanced onboarding status', { userId, error: error.message });
            throw error;
        }
    }

    /**
     * Create law firm organization (delegates to LegalOnboardingService)
     * @param {string} userId - User ID
     * @param {Object} legalOrganizationData - Legal organization data
     * @returns {Promise<Object>} Created law firm organization
     */
    async createLawFirmOrganization(userId, legalOrganizationData) {
        try {
            logInfo('OnboardingService', 'Delegating law firm creation to LegalOnboardingService', {
                userId,
                firmName: legalOrganizationData.name
            });

            return await this.legalOnboardingService.createLegalOrganization(userId, legalOrganizationData);

        } catch (error) {
            logError('OnboardingService', 'Error creating law firm organization', {
                userId,
                error: error.message
            });
            throw error;
        }
    }

    /**
     * Complete law firm organization setup (delegates to LegalOnboardingService)
     * @param {string} userId - User ID
     * @param {Object} legalData - Legal organization data
     * @param {string} subscriptionId - Subscription ID
     * @returns {Promise<Object>} Completed law firm setup
     */
    async completeLawFirmOrganizationSetup(userId, legalData, subscriptionId) {
        try {
            logInfo('OnboardingService', 'Delegating law firm setup completion to LegalOnboardingService', {
                userId,
                subscriptionId,
                firmName: legalData.name
            });

            return await this.legalOnboardingService.completeLegalOrganizationSetup(userId, legalData, subscriptionId);

        } catch (error) {
            logError('OnboardingService', 'Error completing law firm organization setup', {
                userId,
                subscriptionId,
                error: error.message
            });
            throw error;
        }
    }

    /**
     * Get law firm onboarding status (delegates to LegalOnboardingService)
     * @param {string} userId - User ID
     * @returns {Promise<Object>} Legal onboarding status
     */
    async getLawFirmOnboardingStatus(userId) {
        try {
            logInfo('OnboardingService', 'Getting law firm onboarding status', { userId });

            return await this.legalOnboardingService.getLegalOnboardingStatus(userId);

        } catch (error) {
            logError('OnboardingService', 'Error getting law firm onboarding status', {
                userId,
                error: error.message
            });
            throw error;
        }
    }

    /**
     * Validate legal organization data (delegates to LegalOnboardingService)
     * @param {Object} legalOrganizationData - Legal organization data
     * @returns {Object} Validation result
     */
    validateLegalOrganizationData(legalOrganizationData) {
        return this.legalOnboardingService.validateLegalOrganizationData(legalOrganizationData);
    }

    /**
     * Get available legal industry features
     * @returns {Object} Legal industry features and requirements
     */
    getLegalIndustryFeatures() {
        return this.legalOnboardingService.getLegalIndustryFeatures();
    }

    /**
     * Enhanced getUserOnboardingStatusEnhanced with law firm detection
     * Overrides the original method to include legal context
     * @param {string} userId - User ID
     * @returns {Promise<Object>} Enhanced onboarding status with legal context
     */
    async getUserOnboardingStatusEnhanced(userId) {
        try {
            logInfo('OnboardingService', 'Getting enhanced user onboarding status with legal detection', { userId });

            // Get user info including onboarding status
            const { data: user, error: userError } = await this.supabase
                .from('users')
                .select('id, email, full_name, onboarding_status, has_completed_onboarding')
                .eq('id', userId)
                .single();

            if (userError || !user) {
                throw new Error('User not found');
            }

            // Get user's subscriptions
            const subscriptions = await this.subscriptionService.getUserSubscriptions(userId);
            const activeSubscriptions = subscriptions.filter(sub => sub.status === 'active');
            const pendingSubscriptions = subscriptions.filter(sub =>
                ['incomplete', 'incomplete_expired', 'trialing'].includes(sub.status)
            );

            // Get user's organizations with industry information
            const { data: userRoles } = await this.supabase
                .from('user_roles')
                .select(`
                    organization_id,
                    organization:organizations(id, name, type, status, industry, industry_template_id, metadata),
                    role:roles(name, slug)
                `)
                .eq('user_id', userId);

            // Determine next onboarding step
            let nextStep = null;
            let canProceed = false;

            switch (user.onboarding_status) {
                case 'pending_plan_selection':
                    nextStep = 'select_subscription_plan';
                    canProceed = true;
                    break;
                case 'pending_organization_setup':
                    nextStep = 'create_organization';
                    canProceed = activeSubscriptions.length > 0;
                    break;
                case 'completed':
                    nextStep = null;
                    canProceed = true;
                    break;
                default:
                    nextStep = 'select_subscription_plan';
                    canProceed = true;
            }

            const hasOrganizations = userRoles && userRoles.length > 0;
            const isAdmin = userRoles && userRoles.some(role =>
                role.role.slug === 'organization_admin'
            );

            // Check if user is part of a law firm
            const isLawFirm = userRoles && userRoles.some(role =>
                role.organization?.industry === 'law_firm'
            );

            const baseStatus = {
                onboarding_status: user.onboarding_status,
                has_completed_onboarding: user.has_completed_onboarding,
                next_step: nextStep,
                can_proceed: canProceed,
                user_profile: {
                    id: user.id,
                    email: user.email,
                    full_name: user.full_name
                },
                subscriptions: {
                    total: subscriptions.length,
                    active: activeSubscriptions.length,
                    pending: pendingSubscriptions.length,
                    subscriptions: subscriptions
                },
                organizations: {
                    total: userRoles ? userRoles.length : 0,
                    is_admin: isAdmin,
                    organizations: userRoles || []
                },
                // Legacy fields for backward compatibility
                has_organizations: hasOrganizations,
                onboarding_complete: user.has_completed_onboarding
            };

            if (isLawFirm) {
                // Get legal-specific status
                const legalStatus = await this.legalOnboardingService.getLegalConfigurationStatus(userId);
                
                return {
                    ...baseStatus,
                    is_law_firm: true,
                    legal_configurations: legalStatus,
                    legal_onboarding_complete: legalStatus.all_required_configurations_complete
                };
            }

            return {
                ...baseStatus,
                is_law_firm: false
            };

        } catch (error) {
            logError('OnboardingService', 'Error getting enhanced onboarding status with legal detection', {
                userId,
                error: error.message
            });
            throw error;
        }
    }
}

export default OnboardingService;