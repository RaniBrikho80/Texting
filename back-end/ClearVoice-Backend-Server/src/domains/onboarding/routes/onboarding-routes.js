import express from 'express';
import OnboardingService from '../services/OnboardingService.js';
import LegalOnboardingService from '../services/LegalOnboardingService.js';
import { authenticateToken, requireSystemPermission } from '../../../shared/middleware/auth.js';
import { allowPendingOrganization, organizationApprovalContext } from '../../../shared/middleware/organization.js';
import { logInfo, logError } from '../../../../logger.js';

const router = express.Router();
const onboardingService = new OnboardingService();
const legalOnboardingService = new LegalOnboardingService();

/**
 * POST /api/onboarding/create-organization
 * Create a new organization and assign user as admin
 */
router.post('/create-organization', authenticateToken, async (req, res) => {
    try {
        const userId = req.user.id;
        const { name, type, industry } = req.body;

        // Validate required fields
        if (!name || !type) {
            return res.status(400).json({
                success: false,
                error: 'Organization name and type are required'
            });
        }

        // Check if user has permission to create organizations
        if (!await requireSystemPermission(userId, 'organization:create')) {
            return res.status(403).json({
                success: false,
                error: 'Insufficient permissions to create organization'
            });
        }

        const result = await onboardingService.createOrganization(userId, {
            name,
            type,
            industry
        });

        logInfo('onboarding-routes', 'Organization created successfully', {
            userId,
            organizationId: result.organization.id,
            organizationName: name
        });

        res.status(201).json({
            success: true,
            data: result
        });

    } catch (error) {
        logError('onboarding-routes', 'Error creating organization', { error: error.message });
        res.status(500).json({
            success: false,
            error: error.message
        });
    }
});

/**
 * POST /api/onboarding/organization
 * Create a new organization with comprehensive customer data collection
 * This is the main endpoint for frontend organization creation
 */
router.post('/organization', authenticateToken, async (req, res) => {
    try {
        const userId = req.user.id;
        const organizationData = req.body;

        // Validate required fields
        if (!organizationData.name || !organizationData.type) {
            return res.status(400).json({
                success: false,
                error: 'Organization name and type are required'
            });
        }

        logInfo('onboarding-routes', 'Creating organization with comprehensive data', {
            userId,
            organizationName: organizationData.name,
            hasCustomerProfile: !!organizationData.customer_profile,
            hasMarketingProfile: !!organizationData.marketing_profile
        });

        const result = await onboardingService.createComprehensiveOrganization(userId, organizationData);

        logInfo('onboarding-routes', 'Organization created successfully with comprehensive data', {
            userId,
            organizationId: result.organization.id,
            organizationName: organizationData.name,
            customerProfileCreated: !!result.customer_profile,
            marketingProfileCreated: !!result.marketing_profile
        });

        res.status(201).json({
            success: true,
            data: result
        });

    } catch (error) {
        logError('onboarding-routes', 'Error creating organization with comprehensive data', {
            userId: req.user.id,
            organizationData: req.body,
            error: error.message
        });
        res.status(500).json({
            success: false,
            error: error.message
        });
    }
});

/**
 * POST /api/onboarding/join-by-invitation
 * Join organization using invitation token
 */
router.post('/join-by-invitation', authenticateToken, async (req, res) => {
    try {
        const userId = req.user.id;
        const { invitation_token } = req.body;

        if (!invitation_token) {
            return res.status(400).json({
                success: false,
                error: 'Invitation token is required'
            });
        }

        const result = await onboardingService.joinOrganizationByInvitation(
            userId,
            invitation_token
        );

        logInfo('onboarding-routes', 'User joined organization via invitation', {
            userId,
            organizationId: result.organization.id,
            organizationName: result.organization.name
        });

        res.status(200).json({
            success: true,
            data: result
        });

    } catch (error) {
        logError('onboarding-routes', 'Error joining organization by invitation', { error: error.message });
        res.status(500).json({
            success: false,
            error: error.message
        });
    }
});

/**
 * POST /api/onboarding/request-to-join
 * Request to join an organization
 */
router.post('/request-to-join', authenticateToken, async (req, res) => {
    try {
        const userId = req.user.id;
        const { organization_id, message } = req.body;

        if (!organization_id) {
            return res.status(400).json({
                success: false,
                error: 'Organization ID is required'
            });
        }

        const result = await onboardingService.requestToJoinOrganization(
            userId,
            organization_id,
            message || ''
        );

        logInfo('onboarding-routes', 'User requested to join organization', {
            userId,
            organizationId: organization_id,
            requestId: result.join_request.id
        });

        res.status(201).json({
            success: true,
            data: result
        });

    } catch (error) {
        logError('onboarding-routes', 'Error requesting to join organization', { error: error.message });
        res.status(500).json({
            success: false,
            error: error.message
        });
    }
});

/**
 * GET /api/onboarding/subscription-plans
 * Get available subscription plans for onboarding
 */
router.get('/subscription-plans', authenticateToken, async (req, res) => {
    try {
        const { service_type } = req.query;
        const plans = await onboardingService.getAvailableSubscriptionPlans(service_type);

        res.status(200).json({
            success: true,
            data: plans
        });

    } catch (error) {
        logError('onboarding-routes', 'Error getting subscription plans', { error: error.message });
        res.status(500).json({
            success: false,
            error: error.message
        });
    }
});

/**
 * POST /api/onboarding/select-plan
 * Select subscription plan during onboarding
 */
router.post('/select-plan', authenticateToken, async (req, res) => {
    try {
        const userId = req.user.id;
        const { plan_id, stripe_subscription_id } = req.body;

        if (!plan_id) {
            return res.status(400).json({
                success: false,
                error: 'Plan ID is required'
            });
        }

        const subscription = await onboardingService.selectSubscriptionPlan(
            userId,
            plan_id,
            stripe_subscription_id
        );

        logInfo('onboarding-routes', 'User selected subscription plan', {
            userId,
            planId: plan_id,
            subscriptionId: subscription.id
        });

        res.status(201).json({
            success: true,
            data: subscription
        });

    } catch (error) {
        logError('onboarding-routes', 'Error selecting subscription plan', { error: error.message });
        res.status(500).json({
            success: false,
            error: error.message
        });
    }
});

/**
 * GET /api/onboarding/industry-templates
 * Get available industry templates
 */
router.get('/industry-templates', authenticateToken, async (req, res) => {
    try {
        const templates = await onboardingService.getAvailableIndustryTemplates();

        res.status(200).json({
            success: true,
            data: templates
        });

    } catch (error) {
        logError('onboarding-routes', 'Error getting industry templates', { error: error.message });
        res.status(500).json({
            success: false,
            error: error.message
        });
    }
});

/**
 * GET /api/onboarding/status
 * Get user's onboarding status
 */
router.get('/status', authenticateToken, allowPendingOrganization, organizationApprovalContext, async (req, res) => {
    try {
        const userId = req.user.id;
        const status = await onboardingService.getUserOnboardingStatus(userId);

        res.status(200).json({
            success: true,
            data: status
        });

    } catch (error) {
        logError('onboarding-routes', 'Error getting onboarding status', { error: error.message });
        res.status(500).json({
            success: false,
            error: error.message
        });
    }
});

/**
 * GET /api/onboarding/organizations/search
 * Search for organizations to join (public organizations or by name)
 */
router.get('/organizations/search', authenticateToken, async (req, res) => {
    try {
        const { query, limit = 10 } = req.query;

        if (!query || query.length < 2) {
            return res.status(400).json({
                success: false,
                error: 'Search query must be at least 2 characters'
            });
        }

        // This would be implemented in OrganizationService
        // For now, return empty results
        res.status(200).json({
            success: true,
            data: {
                organizations: [],
                total: 0
            }
        });

    } catch (error) {
        logError('onboarding-routes', 'Error searching organizations', { error: error.message });
        res.status(500).json({
            success: false,
            error: error.message
        });
    }
});

/**
 * POST /api/onboarding/skip
 * Skip onboarding process (for special cases)
 */
router.post('/skip', authenticateToken, async (req, res) => {
    try {
        const userId = req.user.id;
        
        const user = await onboardingService.skipOnboarding(userId);

        logInfo('onboarding-routes', 'User skipped onboarding', { userId });

        res.status(200).json({
            success: true,
            data: user
        });

    } catch (error) {
        logError('onboarding-routes', 'Error skipping onboarding', { error: error.message });
        res.status(500).json({
            success: false,
            error: error.message
        });
    }
});

/**
 * POST /api/onboarding/create-subscription
 * Create subscription and initiate payment process
 */
router.post('/create-subscription', authenticateToken, async (req, res) => {
    try {
        const { plan_id } = req.body;
        
        if (!plan_id) {
            return res.status(400).json({
                success: false,
                error: 'Plan ID is required'
            });
        }

        logInfo('onboarding-routes', 'Creating subscription for onboarding', {
            userId: req.user.id,
            planId: plan_id
        });

        const result = await onboardingService.createSubscriptionAndInitiatePayment(
            req.user.id,
            plan_id
        );

        res.status(201).json({
            success: true,
            data: result
        });
    } catch (error) {
        logError('onboarding-routes', 'Error creating subscription', {
            userId: req.user.id,
            planId: req.body.plan_id,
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
 * POST /api/onboarding/complete-organization-setup
 * Complete organization setup after successful payment
 */
router.post('/complete-organization-setup', authenticateToken, async (req, res) => {
    try {
        const { organization_data, subscription_id, user_data } = req.body;
        
        if (!organization_data || !subscription_id) {
            return res.status(400).json({
                success: false,
                error: 'Organization data and subscription ID are required'
            });
        }

        // Validate required organization fields
        if (!organization_data.name || !organization_data.type) {
            return res.status(400).json({
                success: false,
                error: 'Organization name and type are required'
            });
        }

        logInfo('onboarding-routes', 'Completing organization setup', {
            userId: req.user.id,
            subscriptionId: subscription_id,
            organizationName: organization_data.name,
            hasUserData: !!user_data
        });

        const result = await onboardingService.completeOrganizationSetup(
            req.user.id,
            organization_data,
            subscription_id,
            user_data
        );

        res.status(201).json({
            success: true,
            data: result
        });
    } catch (error) {
        logError('onboarding-routes', 'Error completing organization setup', {
            userId: req.user.id,
            subscriptionId: req.body.subscription_id,
            error: error.message
        });
        res.status(500).json({
            success: false,
            error: 'Failed to complete organization setup',
            message: error.message
        });
    }
});

/**
 * POST /api/onboarding/complete-flow
 * Complete entire onboarding flow: subscription + payment + organization
 * This is the main endpoint for the enhanced onboarding flow
 */
router.post('/complete-flow', authenticateToken, async (req, res) => {
    try {
        const { plan_id, organization_data } = req.body;
        
        if (!plan_id || !organization_data) {
            return res.status(400).json({
                success: false,
                error: 'Plan ID and organization data are required'
            });
        }

        // Validate required organization fields
        if (!organization_data.name || !organization_data.type) {
            return res.status(400).json({
                success: false,
                error: 'Organization name and type are required'
            });
        }

        logInfo('onboarding-routes', 'Starting complete onboarding flow', {
            userId: req.user.id,
            planId: plan_id,
            organizationName: organization_data.name
        });

        const result = await onboardingService.completeOnboardingFlow(
            req.user.id,
            plan_id,
            organization_data
        );

        res.status(201).json({
            success: true,
            data: result
        });
    } catch (error) {
        logError('onboarding-routes', 'Error in complete onboarding flow', {
            userId: req.user.id,
            planId: req.body.plan_id,
            error: error.message
        });
        res.status(500).json({
            success: false,
            error: 'Failed to complete onboarding flow',
            message: error.message
        });
    }
});

/**
 * GET /api/onboarding/status-enhanced
 * Get user's onboarding status with enhanced details
 */
router.get('/status-enhanced', authenticateToken, allowPendingOrganization, organizationApprovalContext, async (req, res) => {
    try {
        logInfo('onboarding-routes', 'Getting enhanced user onboarding status', { userId: req.user.id });

        const status = await onboardingService.getUserOnboardingStatusEnhanced(req.user.id);

        res.json({
            success: true,
            data: status
        });
    } catch (error) {
        logError('onboarding-routes', 'Error getting enhanced onboarding status', {
            userId: req.user.id,
            error: error.message
        });
        res.status(500).json({
            success: false,
            error: 'Failed to get enhanced onboarding status',
            message: error.message
        });
    }
});

// ====================================
// LAW FIRM SPECIFIC ONBOARDING ROUTES
// ====================================

/**
 * POST /api/onboarding/law-firm/organization
 * Create a law firm organization with specialized legal workflows
 */
router.post('/law-firm/organization', authenticateToken, async (req, res) => {
    try {
        const userId = req.user.id;
        const legalOrganizationData = req.body;

        // Validate required fields
        if (!legalOrganizationData.name || !legalOrganizationData.type) {
            return res.status(400).json({
                success: false,
                error: 'Law firm name and organization type are required'
            });
        }

        // Ensure law firm industry
        legalOrganizationData.industry = 'law_firm';

        logInfo('onboarding-routes', 'Creating law firm organization', {
            userId,
            firmName: legalOrganizationData.name,
            practiceAreas: legalOrganizationData.legal_practice_data?.practice_areas || []
        });

        const result = await legalOnboardingService.createLegalOrganization(userId, legalOrganizationData);

        logInfo('onboarding-routes', 'Law firm organization created successfully', {
            userId,
            organizationId: result.organization.id,
            firmName: legalOrganizationData.name,
            legalConfigurationsApplied: result.legal_configurations_applied
        });

        res.status(201).json({
            success: true,
            data: result
        });

    } catch (error) {
        logError('onboarding-routes', 'Error creating law firm organization', {
            userId: req.user.id,
            legalOrganizationData: req.body,
            error: error.message
        });
        res.status(500).json({
            success: false,
            error: error.message
        });
    }
});

/**
 * POST /api/onboarding/law-firm/complete-setup
 * Complete law firm organization setup after successful payment
 */
router.post('/law-firm/complete-setup', authenticateToken, async (req, res) => {
    try {
        const { legal_organization_data, subscription_id } = req.body;
        
        if (!legal_organization_data || !subscription_id) {
            return res.status(400).json({
                success: false,
                error: 'Legal organization data and subscription ID are required'
            });
        }

        // Validate required law firm fields
        if (!legal_organization_data.name || !legal_organization_data.type) {
            return res.status(400).json({
                success: false,
                error: 'Law firm name and type are required'
            });
        }

        // Ensure law firm industry
        legal_organization_data.industry = 'law_firm';

        logInfo('onboarding-routes', 'Completing law firm organization setup', {
            userId: req.user.id,
            subscriptionId: subscription_id,
            firmName: legal_organization_data.name
        });

        const result = await legalOnboardingService.completeLegalOrganizationSetup(
            req.user.id,
            legal_organization_data,
            subscription_id
        );

        res.status(201).json({
            success: true,
            data: result
        });
    } catch (error) {
        logError('onboarding-routes', 'Error completing law firm organization setup', {
            userId: req.user.id,
            subscriptionId: req.body.subscription_id,
            error: error.message
        });
        res.status(500).json({
            success: false,
            error: 'Failed to complete law firm organization setup',
            message: error.message
        });
    }
});

/**
 * GET /api/onboarding/law-firm/status
 * Get law firm onboarding status with legal-specific details
 */
router.get('/law-firm/status', authenticateToken, allowPendingOrganization, organizationApprovalContext, async (req, res) => {
    try {
        const userId = req.user.id;

        logInfo('onboarding-routes', 'Getting law firm onboarding status', { userId });

        const status = await legalOnboardingService.getLegalOnboardingStatus(userId);

        res.status(200).json({
            success: true,
            data: status
        });

    } catch (error) {
        logError('onboarding-routes', 'Error getting law firm onboarding status', {
            userId: req.user.id,
            error: error.message
        });
        res.status(500).json({
            success: false,
            error: error.message
        });
    }
});

/**
 * GET /api/onboarding/law-firm/features
 * Get available legal industry features and compliance requirements
 */
router.get('/law-firm/features', authenticateToken, async (req, res) => {
    try {
        const features = legalOnboardingService.getLegalIndustryFeatures();

        res.status(200).json({
            success: true,
            data: features
        });

    } catch (error) {
        logError('onboarding-routes', 'Error getting legal industry features', {
            error: error.message
        });
        res.status(500).json({
            success: false,
            error: error.message
        });
    }
});

/**
 * POST /api/onboarding/law-firm/validate-attorney-credential
 * Validate attorney credential information
 */
router.post('/law-firm/validate-attorney-credential', authenticateToken, async (req, res) => {
    try {
        const { attorney_credential } = req.body;

        if (!attorney_credential) {
            return res.status(400).json({
                success: false,
                error: 'Attorney credential data is required'
            });
        }

        logInfo('onboarding-routes', 'Validating attorney credential', {
            userId: req.user.id,
            attorneyName: attorney_credential.attorney_name,
            barState: attorney_credential.bar_state
        });

        const validation = legalOnboardingService.validateAttorneyCredential(attorney_credential);
        
        // If basic validation passes, also validate bar admission
        let barValidation = null;
        if (validation.isValid && attorney_credential.bar_number && attorney_credential.bar_state) {
            barValidation = await legalOnboardingService.validateBarAdmission({
                bar_number: attorney_credential.bar_number,
                bar_state: attorney_credential.bar_state
            });
        }

        res.status(200).json({
            success: true,
            data: {
                credential_validation: validation,
                bar_admission_validation: barValidation
            }
        });

    } catch (error) {
        logError('onboarding-routes', 'Error validating attorney credential', {
            userId: req.user.id,
            error: error.message
        });
        res.status(500).json({
            success: false,
            error: error.message
        });
    }
});

/**
 * POST /api/onboarding/law-firm/validate-malpractice-insurance
 * Validate malpractice insurance information
 */
router.post('/law-firm/validate-malpractice-insurance', authenticateToken, async (req, res) => {
    try {
        const { insurance_data } = req.body;

        if (!insurance_data) {
            return res.status(400).json({
                success: false,
                error: 'Malpractice insurance data is required'
            });
        }

        logInfo('onboarding-routes', 'Validating malpractice insurance', {
            userId: req.user.id,
            provider: insurance_data.provider,
            expirationDate: insurance_data.expiration_date
        });

        const validation = legalOnboardingService.validateMalpracticeInsurance(insurance_data);

        res.status(200).json({
            success: true,
            data: validation
        });

    } catch (error) {
        logError('onboarding-routes', 'Error validating malpractice insurance', {
            userId: req.user.id,
            error: error.message
        });
        res.status(500).json({
            success: false,
            error: error.message
        });
    }
});

/**
 * POST /api/onboarding/law-firm/validate-practice-areas
 * Validate practice areas selection and compliance
 */
router.post('/law-firm/validate-practice-areas', authenticateToken, async (req, res) => {
    try {
        const { practice_areas } = req.body;

        if (!practice_areas || !Array.isArray(practice_areas)) {
            return res.status(400).json({
                success: false,
                error: 'Practice areas must be provided as an array'
            });
        }

        logInfo('onboarding-routes', 'Validating practice areas', {
            userId: req.user.id,
            practiceAreasCount: practice_areas.length,
            practiceAreas: practice_areas
        });

        const validation = legalOnboardingService.validatePracticeAreas(practice_areas);

        res.status(200).json({
            success: true,
            data: validation
        });

    } catch (error) {
        logError('onboarding-routes', 'Error validating practice areas', {
            userId: req.user.id,
            error: error.message
        });
        res.status(500).json({
            success: false,
            error: error.message
        });
    }
});

/**
 * POST /api/onboarding/law-firm/validate-organization-data
 * Validate complete legal organization data before creation
 */
router.post('/law-firm/validate-organization-data', authenticateToken, async (req, res) => {
    try {
        const legalOrganizationData = req.body;

        logInfo('onboarding-routes', 'Validating legal organization data', {
            userId: req.user.id,
            firmName: legalOrganizationData.name,
            hasLegalPracticeData: !!legalOrganizationData.legal_practice_data,
            hasAttorneyCredentials: Array.isArray(legalOrganizationData.attorney_credentials) && legalOrganizationData.attorney_credentials.length > 0
        });

        const validation = legalOnboardingService.validateLegalOrganizationData(legalOrganizationData);

        res.status(200).json({
            success: true,
            data: validation
        });

    } catch (error) {
        logError('onboarding-routes', 'Error validating legal organization data', {
            userId: req.user.id,
            error: error.message
        });
        res.status(500).json({
            success: false,
            error: error.message
        });
    }
});

export default router;