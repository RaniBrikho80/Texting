import express from 'express';
import { createClient } from '@supabase/supabase-js';
import A2PRegistrationService from '../services/A2PRegistrationService.js';
import { logInfo, logError, logWarn } from '../../../shared/logger.js';

const router = express.Router();

const supabase = createClient(
    process.env.SUPABASE_URL,
    process.env.SUPABASE_SERVICE_ROLE_KEY,
    {
        auth: {
            autoRefreshToken: false,
            persistSession: false
        }
    }
);

router.post('/register', async (req, res) => {
    try {
        const organizationId = req.user?.organization_id;
        
        if (!organizationId) {
            return res.status(401).json({
                success: false,
                error: 'Unauthorized - organization ID required'
            });
        }

        const {
            businessName,
            ein,
            address,
            city,
            state,
            postalCode,
            country,
            website,
            vertical,
            brandType,
            email,
            phoneNumber,
            representativeFirstName,
            representativeLastName,
            representativeEmail,
            representativePhone,
            representativeJobTitle
        } = req.body;

        if (!businessName || !ein || !address || !city || !state || !postalCode || !website || !vertical) {
            return res.status(400).json({
                success: false,
                error: 'Missing required fields',
                required: ['businessName', 'ein', 'address', 'city', 'state', 'postalCode', 'website', 'vertical']
            });
        }

        if (!representativeFirstName || !representativeLastName || !representativeEmail || !representativePhone || !representativeJobTitle) {
            return res.status(400).json({
                success: false,
                error: 'Missing authorized representative fields',
                required: ['representativeFirstName', 'representativeLastName', 'representativeEmail', 'representativePhone', 'representativeJobTitle']
            });
        }

        logInfo('A2PRoutes', 'Business registration request', {
            organizationId,
            businessName
        });

        const result = await A2PRegistrationService.registerBusiness(organizationId, {
            businessName,
            ein,
            address,
            city,
            state,
            postalCode,
            country: country || 'US',
            website,
            vertical,
            brandType: brandType || 'standard',
            email,
            phoneNumber,
            representativeFirstName,
            representativeLastName,
            representativeEmail,
            representativePhone,
            representativeJobTitle
        });

        return res.status(200).json(result);

    } catch (error) {
        logError('A2PRoutes', 'Business registration failed', {
            error: error.message,
            stack: error.stack
        });

        return res.status(500).json({
            success: false,
            error: error.message
        });
    }
});

router.post('/campaign', async (req, res) => {
    try {
        const organizationId = req.user?.organization_id;
        
        if (!organizationId) {
            return res.status(401).json({
                success: false,
                error: 'Unauthorized - organization ID required'
            });
        }

        const {
            useCase,
            description,
            sampleMessages,
            optInMethod,
            optInKeywords,
            optOutKeywords,
            helpKeywords,
            helpMessage,
            stopMessage
        } = req.body;

        if (!useCase || !description || !sampleMessages || !Array.isArray(sampleMessages) || sampleMessages.length < 1) {
            return res.status(400).json({
                success: false,
                error: 'Missing required fields',
                required: ['useCase', 'description', 'sampleMessages (array, min 1)']
            });
        }

        if (sampleMessages.length < 3) {
            logWarn('A2PRoutes', 'Less than 3 sample messages provided', {
                organizationId,
                count: sampleMessages.length
            });
        }

        logInfo('A2PRoutes', 'Campaign submission request', {
            organizationId,
            useCase
        });

        const result = await A2PRegistrationService.submitCampaign(organizationId, {
            useCase,
            description,
            sampleMessages,
            optInMethod: optInMethod || 'Double opt-in via web form',
            optInKeywords,
            optOutKeywords,
            helpKeywords,
            helpMessage,
            stopMessage
        });

        return res.status(200).json(result);

    } catch (error) {
        logError('A2PRoutes', 'Campaign submission failed', {
            error: error.message,
            stack: error.stack
        });

        return res.status(500).json({
            success: false,
            error: error.message
        });
    }
});

router.get('/status', async (req, res) => {
    try {
        const organizationId = req.user?.organization_id;
        
        if (!organizationId) {
            return res.status(401).json({
                success: false,
                error: 'Unauthorized - organization ID required'
            });
        }

        logInfo('A2PRoutes', 'Status request', { organizationId });

        const result = await A2PRegistrationService.getRegistrationStatus(organizationId);

        return res.status(200).json({
            success: true,
            ...result
        });

    } catch (error) {
        logError('A2PRoutes', 'Status fetch failed', {
            error: error.message,
            stack: error.stack
        });

        return res.status(500).json({
            success: false,
            error: error.message
        });
    }
});

router.post('/poll', async (req, res) => {
    console.log('[A2PRoutes] POST /poll received', { 
        user: req.user?.email, 
        org: req.user?.organization_id 
    });
    
    try {
        const organizationId = req.user?.organization_id;
        
        if (!organizationId) {
            console.log('[A2PRoutes] No organization ID in request');
            return res.status(401).json({
                success: false,
                error: 'Unauthorized - organization ID required'
            });
        }

        logInfo('A2PRoutes', 'Manual poll request', { organizationId });
        console.log('[A2PRoutes] Starting poll for org:', organizationId);

        const updated = await A2PRegistrationService.pollTwilioStatus(organizationId);

        return res.status(200).json({
            success: true,
            registration: updated,
            message: 'Status updated from Twilio'
        });

    } catch (error) {
        logError('A2PRoutes', 'Poll failed', {
            error: error.message,
            stack: error.stack
        });

        return res.status(500).json({
            success: false,
            error: error.message
        });
    }
});

router.post('/resubmit', async (req, res) => {
    try {
        const organizationId = req.user?.organization_id;
        
        if (!organizationId) {
            return res.status(401).json({
                success: false,
                error: 'Unauthorized - organization ID required'
            });
        }

        logInfo('A2PRoutes', 'Re-submit registration request', { organizationId });

        const result = await A2PRegistrationService.resubmitRegistration(organizationId);

        return res.status(200).json(result);

    } catch (error) {
        logError('A2PRoutes', 'Re-submit registration failed', {
            error: error.message,
            stack: error.stack
        });

        return res.status(500).json({
            success: false,
            error: error.message
        });
    }
});

router.get('/timeline', async (req, res) => {
    try {
        const organizationId = req.user?.organization_id;
        
        if (!organizationId) {
            return res.status(401).json({
                success: false,
                error: 'Unauthorized - organization ID required'
            });
        }

        const statusResult = await A2PRegistrationService.getRegistrationStatus(organizationId);

        if (!statusResult.exists) {
            return res.status(404).json({
                success: false,
                error: 'No A2P registration found',
                message: 'Start by registering your business'
            });
        }

        return res.status(200).json({
            success: true,
            timeline: statusResult.timeline,
            next_steps: statusResult.next_steps,
            overall_status: statusResult.registration.overall_status,
            texting_enabled: statusResult.registration.texting_enabled
        });

    } catch (error) {
        logError('A2PRoutes', 'Timeline fetch failed', {
            error: error.message,
            stack: error.stack
        });

        return res.status(500).json({
            success: false,
            error: error.message
        });
    }
});

router.delete('/reset', async (req, res) => {
    try {
        const userOrgId = req.user?.organization_id;
        const userRole = req.user?.system_role;
        const targetOrgId = req.query.organization_id;
        
        let organizationId;
        if (userRole === 'master_admin' && targetOrgId) {
            organizationId = targetOrgId;
            logInfo('A2PRoutes', 'Master admin resetting registration for organization', {
                masterAdminEmail: req.user?.email,
                targetOrganizationId: organizationId
            });
        } else if (userOrgId) {
            organizationId = userOrgId;
        } else {
            return res.status(401).json({
                success: false,
                error: 'Unauthorized - organization ID required'
            });
        }

        logInfo('A2PRoutes', 'Reset registration request', { organizationId });

        const { data: existingReg, error: fetchError } = await supabase
            .from('texting_a2p_registrations')
            .select('*')
            .eq('organization_id', organizationId)
            .single();

        if (fetchError && fetchError.code !== 'PGRST116') {
            throw new Error(`Failed to fetch registration: ${fetchError.message}`);
        }

        if (!existingReg) {
            return res.status(404).json({
                success: false,
                error: 'No registration found for this organization'
            });
        }

        const { error: deleteError } = await supabase
            .from('texting_a2p_registrations')
            .delete()
            .eq('organization_id', organizationId);

        if (deleteError) {
            throw new Error(`Failed to delete registration: ${deleteError.message}`);
        }

        logInfo('A2PRoutes', 'Registration reset successful', {
            organizationId,
            deletedCustomerProfileSid: existingReg.customer_profile_sid,
            deletedA2pTrustProductSid: existingReg.a2p_trust_product_sid
        });

        return res.status(200).json({
            success: true,
            message: 'Registration reset successfully. You can now start a new registration.',
            deleted: {
                customerProfileSid: existingReg.customer_profile_sid,
                a2pTrustProductSid: existingReg.a2p_trust_product_sid
            }
        });

    } catch (error) {
        logError('A2PRoutes', 'Reset registration failed', {
            error: error.message,
            stack: error.stack
        });

        return res.status(500).json({
            success: false,
            error: error.message
        });
    }
});

// New endpoint to detect existing approved profiles on the sub-account
// This allows the frontend to skip business info collection if a profile already exists
router.get('/detect-existing-profile', async (req, res) => {
    try {
        const organizationId = req.user?.organization_id;
        
        if (!organizationId) {
            return res.status(401).json({
                success: false,
                error: 'Unauthorized - organization ID required'
            });
        }

        logInfo('A2PRoutes', 'Detecting existing profile on sub-account', {
            organizationId
        });

        const result = await A2PRegistrationService.detectExistingProfile(organizationId);

        return res.status(200).json(result);

    } catch (error) {
        logError('A2PRoutes', 'Detect existing profile failed', {
            error: error.message,
            stack: error.stack
        });

        return res.status(500).json({
            success: false,
            error: error.message
        });
    }
});

// Create A2P Trust Product using an existing approved Customer Profile
// This allows organizations with pre-existing profiles to register for A2P 10DLC
router.post('/create-trust-product', async (req, res) => {
    try {
        const organizationId = req.user?.organization_id;
        
        if (!organizationId) {
            return res.status(401).json({
                success: false,
                error: 'Unauthorized - organization ID required'
            });
        }

        logInfo('A2PRoutes', 'Creating A2P Trust Product from existing Customer Profile', {
            organizationId
        });

        const result = await A2PRegistrationService.createA2pTrustProductFromExistingProfile(organizationId);

        return res.status(200).json(result);

    } catch (error) {
        logError('A2PRoutes', 'Create A2P Trust Product failed', {
            error: error.message,
            stack: error.stack
        });

        return res.status(500).json({
            success: false,
            error: error.message
        });
    }
});

export default router;
