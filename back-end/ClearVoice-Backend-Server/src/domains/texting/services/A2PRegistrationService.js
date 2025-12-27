import { createClient } from '@supabase/supabase-js';
import twilio from 'twilio';
import { getTwilioClientForOrganization } from '../../telephony/services/dids.js';
import { logInfo, logError, logWarn, logDebug } from '../../../shared/logger.js';
import TwilioMessagingService from './TwilioMessagingService.js';
import { decrypt } from '../../../shared/encryption.js';

// Master Twilio client for A2P BrandRegistrations API (sub-accounts don't have access)
const TWILIO_MASTER_ACCOUNT_SID = process.env.TWILIO_MASTER_ACCOUNT_SID;
const TWILIO_MASTER_AUTH_TOKEN = process.env.TWILIO_MASTER_AUTH_TOKEN;
let masterTwilioClient = null;

function getMasterTwilioClient() {
    if (!masterTwilioClient && TWILIO_MASTER_ACCOUNT_SID && TWILIO_MASTER_AUTH_TOKEN) {
        masterTwilioClient = twilio(TWILIO_MASTER_ACCOUNT_SID, TWILIO_MASTER_AUTH_TOKEN);
    }
    return masterTwilioClient;
}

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

class A2PRegistrationService {
    /**
     * Detect existing approved Customer Profile and A2P Trust Product on the sub-account
     * This allows the frontend to skip business info collection if profiles already exist
     */
    async detectExistingProfile(organizationId) {
        try {
            logInfo('A2PRegistration', 'Detecting existing profiles on sub-account', {
                organizationId
            });

            const twilioClient = await getTwilioClientForOrganization(organizationId);
            if (!twilioClient) {
                return {
                    success: false,
                    error: 'Twilio credentials not configured for this organization'
                };
            }

            const SECONDARY_CUSTOMER_PROFILE_POLICY_SID = 'RNdfbf3fae0e1107f8aded0e7cead80bf5';
            const A2P_MESSAGING_TRUST_PRODUCT_POLICY_SID = 'RNb0d4771c2c98518d916a3d4cd70a8f8b';

            let existingCustomerProfile = null;
            let existingA2pTrustProduct = null;

            // Scan for existing Customer Profiles on the sub-account
            try {
                const profiles = await twilioClient.trusthub.v1.customerProfiles.list({
                    policySid: SECONDARY_CUSTOMER_PROFILE_POLICY_SID,
                    limit: 20
                });

                // Find approved or in-review profiles
                const approvedProfile = profiles.find(p => p.status === 'twilio-approved');
                const inReviewProfile = profiles.find(p => 
                    p.status === 'in-review' || p.status === 'pending-review'
                );

                existingCustomerProfile = approvedProfile || inReviewProfile;

                if (existingCustomerProfile) {
                    logInfo('A2PRegistration', 'Found existing Customer Profile on sub-account', {
                        sid: existingCustomerProfile.sid,
                        status: existingCustomerProfile.status,
                        friendlyName: existingCustomerProfile.friendlyName
                    });
                }
            } catch (error) {
                logWarn('A2PRegistration', 'Error scanning for customer profiles', {
                    error: error.message
                });
            }

            // Scan for existing A2P Trust Products on the sub-account
            try {
                const trustProducts = await twilioClient.trusthub.v1.trustProducts.list({
                    policySid: A2P_MESSAGING_TRUST_PRODUCT_POLICY_SID,
                    limit: 20
                });

                // Find approved or in-review trust products
                const approvedProduct = trustProducts.find(p => p.status === 'twilio-approved');
                const inReviewProduct = trustProducts.find(p => 
                    p.status === 'in-review' || p.status === 'pending-review'
                );

                existingA2pTrustProduct = approvedProduct || inReviewProduct;

                if (existingA2pTrustProduct) {
                    logInfo('A2PRegistration', 'Found existing A2P Trust Product on sub-account', {
                        sid: existingA2pTrustProduct.sid,
                        status: existingA2pTrustProduct.status,
                        friendlyName: existingA2pTrustProduct.friendlyName
                    });
                }
            } catch (error) {
                logWarn('A2PRegistration', 'Error scanning for A2P trust products', {
                    error: error.message
                });
            }

            // If we found existing profiles, update our database with them
            if (existingCustomerProfile || existingA2pTrustProduct) {
                const updates = {};
                if (existingCustomerProfile) {
                    updates.customer_profile_sid = existingCustomerProfile.sid;
                }
                if (existingA2pTrustProduct) {
                    updates.a2p_trust_product_sid = existingA2pTrustProduct.sid;
                }

                // Check if a registration record exists first
                const { data: existingReg } = await supabase
                    .from('texting_a2p_registrations')
                    .select('id')
                    .eq('organization_id', organizationId)
                    .single();

                if (existingReg) {
                    await supabase
                        .from('texting_a2p_registrations')
                        .update(updates)
                        .eq('organization_id', organizationId);
                }

                logInfo('A2PRegistration', 'Updated database with existing profile SIDs', updates);
            }

            // Determine if we can skip business info
            // If we have an approved Customer Profile, the user can skip business info
            // The backend will handle creating the A2P Trust Product using the existing Customer Profile
            const customerProfileApproved = existingCustomerProfile && 
                existingCustomerProfile.status === 'twilio-approved';
            
            const a2pTrustProductValid = existingA2pTrustProduct && 
                (existingA2pTrustProduct.status === 'twilio-approved' || 
                 existingA2pTrustProduct.status === 'in-review' || 
                 existingA2pTrustProduct.status === 'pending-review');

            return {
                success: true,
                hasExistingCustomerProfile: !!existingCustomerProfile,
                hasExistingA2pTrustProduct: !!existingA2pTrustProduct,
                customerProfile: existingCustomerProfile ? {
                    sid: existingCustomerProfile.sid,
                    status: existingCustomerProfile.status,
                    friendlyName: existingCustomerProfile.friendlyName
                } : null,
                a2pTrustProduct: existingA2pTrustProduct ? {
                    sid: existingA2pTrustProduct.sid,
                    status: existingA2pTrustProduct.status,
                    friendlyName: existingA2pTrustProduct.friendlyName
                } : null,
                // Can skip business info if Customer Profile is APPROVED (we'll create A2P Trust Product on backend)
                // OR if both are already valid
                canSkipBusinessInfo: !!(customerProfileApproved || a2pTrustProductValid)
            };

        } catch (error) {
            logError('A2PRegistration', 'Failed to detect existing profiles', {
                error: error.message
            });
            return {
                success: false,
                error: error.message
            };
        }
    }

    /**
     * Create an A2P Trust Product using an existing approved Customer Profile
     * This is for organizations that already have an approved Customer Profile in Trust Hub
     * and just need to register for A2P 10DLC
     */
    async createA2pTrustProductFromExistingProfile(organizationId) {
        try {
            logInfo('A2PRegistration', 'Creating A2P Trust Product from existing Customer Profile', {
                organizationId
            });

            // First, detect existing profiles
            const detectResult = await this.detectExistingProfile(organizationId);
            
            if (!detectResult.success) {
                throw new Error('Failed to detect existing profiles: ' + (detectResult.error || 'Unknown error'));
            }

            if (!detectResult.hasExistingCustomerProfile) {
                throw new Error('No existing Customer Profile found. Please complete business registration first.');
            }

            if (detectResult.customerProfile.status !== 'twilio-approved') {
                throw new Error(`Customer Profile is not approved (status: ${detectResult.customerProfile.status}). Please wait for approval.`);
            }

            // Check if A2P Trust Product already exists
            if (detectResult.hasExistingA2pTrustProduct) {
                logInfo('A2PRegistration', 'A2P Trust Product already exists', {
                    sid: detectResult.a2pTrustProduct.sid,
                    status: detectResult.a2pTrustProduct.status
                });

                // If it's in draft status, try to add missing components and submit for review
                if (detectResult.a2pTrustProduct.status === 'draft') {
                    logInfo('A2PRegistration', 'Existing A2P Trust Product is in draft, attempting to complete and submit for review', {
                        sid: detectResult.a2pTrustProduct.sid
                    });

                    const twilioClient = await getTwilioClientForOrganization(organizationId);
                    if (!twilioClient) {
                        throw new Error('Twilio credentials not configured for this organization. Please contact support.');
                    }

                    const A2P_MESSAGING_TRUST_PRODUCT_POLICY_SID = 'RNb0d4771c2c98518d916a3d4cd70a8f8b';

                    // Get org info and website URL
                    const { data: org } = await supabase
                        .from('organizations')
                        .select('name')
                        .eq('id', organizationId)
                        .single();
                    
                    const { data: regData } = await supabase
                        .from('texting_a2p_registrations')
                        .select('trust_hub_website')
                        .eq('organization_id', organizationId)
                        .single();

                    const orgName = org?.name || 'Organization';
                    const websiteUrl = regData?.trust_hub_website || 'https://lojiq.ai';

                    // Check existing entity assignments to see if A2P EndUser is already attached
                    const assignments = await twilioClient.trusthub.v1
                        .trustProducts(detectResult.a2pTrustProduct.sid)
                        .trustProductsEntityAssignments.list();
                    
                    const hasA2pEndUser = assignments.some(a => 
                        a.objectSid && a.objectSid.startsWith('IT')
                    );

                    // Add A2P Messaging Profile EndUser if missing
                    if (!hasA2pEndUser) {
                        logInfo('A2PRegistration', 'Adding missing A2P Messaging Profile EndUser to draft Trust Product');

                        const a2pEndUser = await twilioClient.trusthub.v1.endUsers.create({
                            type: 'us_a2p_messaging_profile_information',
                            friendlyName: `${orgName} A2P Profile`,
                            attributes: {
                                website: websiteUrl
                            }
                        });

                        await twilioClient.trusthub.v1.trustProducts(detectResult.a2pTrustProduct.sid)
                            .trustProductsEntityAssignments.create({
                                objectSid: a2pEndUser.sid
                            });

                        logInfo('A2PRegistration', 'Added A2P EndUser to draft Trust Product', {
                            endUserSid: a2pEndUser.sid
                        });
                    }

                    // Run evaluation
                    const evaluation = await twilioClient.trusthub.v1.trustProducts(detectResult.a2pTrustProduct.sid)
                        .trustProductsEvaluations.create({
                            policySid: A2P_MESSAGING_TRUST_PRODUCT_POLICY_SID
                        });

                    logInfo('A2PRegistration', 'Draft Trust Product evaluation result', {
                        evaluationSid: evaluation.sid,
                        status: evaluation.status,
                        results: evaluation.results
                    });

                    if (evaluation.status === 'compliant') {
                        const updatedTrustProduct = await twilioClient.trusthub.v1.trustProducts(detectResult.a2pTrustProduct.sid)
                            .update({ status: 'pending-review' });

                        logInfo('A2PRegistration', 'Draft A2P Trust Product submitted for review', {
                            sid: updatedTrustProduct.sid,
                            status: updatedTrustProduct.status
                        });

                        // Update database
                        await supabase
                            .from('texting_a2p_registrations')
                            .update({
                                a2p_trust_product_sid: detectResult.a2pTrustProduct.sid,
                                overall_status: 'brand_submitted',
                                updated_at: new Date().toISOString()
                            })
                            .eq('organization_id', organizationId);

                        return {
                            success: true,
                            a2pTrustProductSid: detectResult.a2pTrustProduct.sid,
                            status: updatedTrustProduct.status,
                            message: 'Existing A2P Trust Product submitted for review (2-3 business days)'
                        };
                    } else {
                        logWarn('A2PRegistration', 'Draft Trust Product evaluation not compliant', {
                            status: evaluation.status,
                            results: evaluation.results
                        });
                        throw new Error(`A2P Trust Product evaluation failed (status: ${evaluation.status}). Please ensure business information is complete.`);
                    }
                }

                return {
                    success: true,
                    a2pTrustProductSid: detectResult.a2pTrustProduct.sid,
                    status: detectResult.a2pTrustProduct.status,
                    message: 'A2P Trust Product already exists'
                };
            }

            const twilioClient = await getTwilioClientForOrganization(organizationId);
            if (!twilioClient) {
                throw new Error('Twilio credentials not configured for this organization. Please contact support.');
            }

            const A2P_MESSAGING_TRUST_PRODUCT_POLICY_SID = 'RNb0d4771c2c98518d916a3d4cd70a8f8b';

            // Get org info and existing registration data for business details
            const { data: org } = await supabase
                .from('organizations')
                .select('name')
                .eq('id', organizationId)
                .single();

            const orgName = org?.name || 'Organization';

            // Get existing registration for website URL (required for A2P)
            const { data: existingReg } = await supabase
                .from('texting_a2p_registrations')
                .select('trust_hub_website, trust_hub_business_name')
                .eq('organization_id', organizationId)
                .single();

            const websiteUrl = existingReg?.trust_hub_website || 'https://lojiq.ai';
            
            logInfo('A2PRegistration', 'Retrieved business info for A2P profile', {
                websiteUrl,
                businessName: existingReg?.trust_hub_business_name || orgName
            });

            // Create A2P Messaging Trust Product
            logInfo('A2PRegistration', 'Creating A2P Messaging Trust Product', {
                organizationId,
                customerProfileSid: detectResult.customerProfile.sid
            });

            const a2pTrustProduct = await twilioClient.trusthub.v1.trustProducts.create({
                friendlyName: `${orgName} - A2P Messaging`,
                policySid: A2P_MESSAGING_TRUST_PRODUCT_POLICY_SID,
                email: 'support@lojiq.ai'
            });

            logInfo('A2PRegistration', 'A2P Trust Product created', {
                sid: a2pTrustProduct.sid,
                status: a2pTrustProduct.status
            });

            // Create A2P Messaging Profile EndUser (REQUIRED for A2P Trust Product evaluation)
            // This contains A2P-specific information like website
            const a2pEndUser = await twilioClient.trusthub.v1.endUsers.create({
                type: 'us_a2p_messaging_profile_information',
                friendlyName: `${orgName} A2P Profile`,
                attributes: {
                    website: websiteUrl
                }
            });

            logInfo('A2PRegistration', 'Created A2P Messaging Profile EndUser', {
                endUserSid: a2pEndUser.sid,
                websiteUrl
            });

            // Attach Customer Profile to A2P Trust Product via Entity Assignment
            await twilioClient.trusthub.v1.trustProducts(a2pTrustProduct.sid)
                .trustProductsEntityAssignments.create({
                    objectSid: detectResult.customerProfile.sid
                });

            logInfo('A2PRegistration', 'Attached Customer Profile to A2P Trust Product', {
                a2pTrustProductSid: a2pTrustProduct.sid,
                customerProfileSid: detectResult.customerProfile.sid
            });

            // Attach the A2P Messaging Profile EndUser to the Trust Product
            await twilioClient.trusthub.v1.trustProducts(a2pTrustProduct.sid)
                .trustProductsEntityAssignments.create({
                    objectSid: a2pEndUser.sid
                });

            logInfo('A2PRegistration', 'Attached A2P Messaging Profile EndUser to Trust Product', {
                a2pTrustProductSid: a2pTrustProduct.sid,
                endUserSid: a2pEndUser.sid
            });

            // Run evaluation to check if the Trust Product is ready for submission
            const evaluation = await twilioClient.trusthub.v1.trustProducts(a2pTrustProduct.sid)
                .trustProductsEvaluations.create({
                    policySid: A2P_MESSAGING_TRUST_PRODUCT_POLICY_SID
                });

            logInfo('A2PRegistration', 'A2P Trust Product evaluation result', {
                evaluationSid: evaluation.sid,
                status: evaluation.status
            });

            // If evaluation passed, submit the Trust Product for review
            if (evaluation.status === 'compliant') {
                const updatedTrustProduct = await twilioClient.trusthub.v1.trustProducts(a2pTrustProduct.sid)
                    .update({ status: 'pending-review' });

                logInfo('A2PRegistration', 'A2P Trust Product submitted for review', {
                    sid: updatedTrustProduct.sid,
                    status: updatedTrustProduct.status
                });
            } else {
                // Log detailed evaluation results for debugging
                logWarn('A2PRegistration', 'A2P Trust Product evaluation not compliant', {
                    evaluationStatus: evaluation.status,
                    results: evaluation.results
                });
            }

            // Update the database with the new A2P Trust Product SID
            const { data: dbRegistration } = await supabase
                .from('texting_a2p_registrations')
                .select('id')
                .eq('organization_id', organizationId)
                .single();

            if (dbRegistration) {
                await supabase
                    .from('texting_a2p_registrations')
                    .update({
                        a2p_trust_product_sid: a2pTrustProduct.sid,
                        overall_status: 'brand_submitted',
                        updated_at: new Date().toISOString()
                    })
                    .eq('organization_id', organizationId);
            } else {
                // Create a new registration record
                await supabase
                    .from('texting_a2p_registrations')
                    .insert({
                        organization_id: organizationId,
                        customer_profile_sid: detectResult.customerProfile.sid,
                        a2p_trust_product_sid: a2pTrustProduct.sid,
                        overall_status: 'brand_submitted'
                    });
            }

            return {
                success: true,
                a2pTrustProductSid: a2pTrustProduct.sid,
                status: a2pTrustProduct.status,
                message: 'A2P Trust Product created and submitted for review (2-3 business days)'
            };

        } catch (error) {
            logError('A2PRegistration', 'Failed to create A2P Trust Product from existing profile', {
                error: error.message,
                organizationId
            });
            throw error;
        }
    }

    async registerBusiness(organizationId, businessInfo) {
        try {
            logInfo('A2PRegistration', 'Starting business registration', {
                organizationId,
                businessName: businessInfo.businessName
            });

            const {
                businessName,
                ein,
                address,
                city,
                state,
                postalCode,
                country = 'US',
                website,
                vertical,
                brandType = 'standard',
                email,
                representativeFirstName,
                representativeLastName,
                representativeEmail,
                representativePhone,
                representativeJobTitle
            } = businessInfo;

            if (!businessName || !ein || !address || !city || !state || !postalCode || !website || !vertical) {
                throw new Error('Missing required business information fields');
            }

            if (!email) {
                throw new Error('Email is required for Trust Hub registration');
            }

            if (!representativeFirstName || !representativeLastName || !representativeEmail || !representativePhone || !representativeJobTitle) {
                throw new Error('Authorized Representative information is required (first name, last name, email, phone, job title)');
            }

            const existingRegistration = await this._getRegistration(organizationId);
            
            // Only skip registration if BOTH sids exist and are valid Twilio SIDs
            const hasValidCustomerProfile = existingRegistration?.customer_profile_sid && 
                existingRegistration.customer_profile_sid.startsWith('BU');
            const hasValidA2pTrustProduct = existingRegistration?.a2p_trust_product_sid && 
                existingRegistration.a2p_trust_product_sid.startsWith('BU');
            
            if (hasValidCustomerProfile && hasValidA2pTrustProduct) {
                logInfo('A2PRegistration', 'Business already registered', {
                    organizationId,
                    customerProfileSid: existingRegistration.customer_profile_sid,
                    a2pTrustProductSid: existingRegistration.a2p_trust_product_sid
                });
                
                return {
                    success: true,
                    customerProfileSid: existingRegistration.customer_profile_sid,
                    a2pTrustProductSid: existingRegistration.a2p_trust_product_sid,
                    status: existingRegistration.trust_hub_brand_status,
                    message: 'Business already registered'
                };
            }
            
            // Log partial registration state for debugging
            if (existingRegistration) {
                logInfo('A2PRegistration', 'Found partial registration, will complete missing components', {
                    organizationId,
                    hasCustomerProfile: hasValidCustomerProfile,
                    hasA2pTrustProduct: hasValidA2pTrustProduct,
                    customerProfileSid: existingRegistration.customer_profile_sid,
                    a2pTrustProductSid: existingRegistration.a2p_trust_product_sid
                });
            }

            // Use the SUB-ACCOUNT Twilio client for Trust Hub operations
            // Per Twilio ISV docs: "use the Account SID and Auth Token for the Account your customer will use for A2P 10DLC messaging"
            // https://www.twilio.com/docs/messaging/compliance/a2p-10dlc/onboarding-isv-api#use-the-correct-account-sid
            const twilioClient = await getTwilioClientForOrganization(organizationId);
            if (!twilioClient) {
                throw new Error('Twilio credentials not configured for this organization. Please contact support.');
            }
            
            logInfo('A2PRegistration', 'Using sub-account Twilio client for Trust Hub operations', {
                organizationId
            });

            // IMPORTANT: Twilio specifies hardcoded PolicySids for A2P 10DLC ISV registration
            // These are fixed values from Twilio's official documentation:
            // https://www.twilio.com/docs/messaging/compliance/a2p-10dlc/onboarding-isv-api
            // "Do not change the policy_sid in the API request below"
            const SECONDARY_CUSTOMER_PROFILE_POLICY_SID = 'RNdfbf3fae0e1107f8aded0e7cead80bf5';
            // A2P Messaging Trust Product Policy SID for Standard/Low-Volume Standard brands (ISV flow)
            // https://www.twilio.com/docs/messaging/compliance/a2p-10dlc/onboarding-isv-api
            const A2P_MESSAGING_TRUST_PRODUCT_POLICY_SID = 'RNb0d4771c2c98518d916a3d4cd70a8f8b';
            
            logDebug('A2PRegistration', 'Using hardcoded Twilio A2P 10DLC policy SIDs', {
                customerProfilePolicySid: SECONDARY_CUSTOMER_PROFILE_POLICY_SID,
                a2pTrustProductPolicySid: A2P_MESSAGING_TRUST_PRODUCT_POLICY_SID
            });

            // Check for existing Customer Profile on the sub-account
            // First try to use the one stored in our database
            let customerProfile;
            
            if (hasValidCustomerProfile) {
                // This organization already has a Customer Profile stored - fetch it from Twilio to verify
                try {
                    customerProfile = await twilioClient.trusthub.v1.customerProfiles(existingRegistration.customer_profile_sid).fetch();
                    logInfo('A2PRegistration', 'Reusing organization\'s existing customer profile', {
                        profileSid: customerProfile.sid,
                        status: customerProfile.status,
                        friendlyName: customerProfile.friendlyName
                    });
                } catch (fetchError) {
                    logError('A2PRegistration', 'Failed to fetch stored customer profile', {
                        profileSid: existingRegistration.customer_profile_sid,
                        error: fetchError.message
                    });
                    customerProfile = null;
                }
            }
            
            // If no stored profile, scan the sub-account for any existing approved/in-review Customer Profiles
            if (!customerProfile) {
                try {
                    const existingProfiles = await twilioClient.trusthub.v1.customerProfiles.list({
                        policySid: SECONDARY_CUSTOMER_PROFILE_POLICY_SID,
                        limit: 20
                    });
                    
                    // Prefer approved profiles, then in-review, then pending-review
                    const approvedProfile = existingProfiles.find(p => p.status === 'twilio-approved');
                    const inReviewProfile = existingProfiles.find(p => p.status === 'in-review' || p.status === 'pending-review');
                    
                    if (approvedProfile) {
                        customerProfile = approvedProfile;
                        logInfo('A2PRegistration', 'Found existing APPROVED customer profile on sub-account', {
                            profileSid: customerProfile.sid,
                            status: customerProfile.status,
                            friendlyName: customerProfile.friendlyName
                        });
                    } else if (inReviewProfile) {
                        customerProfile = inReviewProfile;
                        logInfo('A2PRegistration', 'Found existing IN-REVIEW customer profile on sub-account', {
                            profileSid: customerProfile.sid,
                            status: customerProfile.status,
                            friendlyName: customerProfile.friendlyName
                        });
                    }
                    
                    if (customerProfile) {
                        // Update our database with this existing profile
                        await supabase
                            .from('texting_a2p_registrations')
                            .update({ customer_profile_sid: customerProfile.sid })
                            .eq('organization_id', organizationId);
                    }
                } catch (scanError) {
                    logWarn('A2PRegistration', 'Could not scan for existing customer profiles', {
                        error: scanError.message
                    });
                }
            }
            
            // Only create a new Customer Profile if none exists
            if (!customerProfile) {
                customerProfile = await twilioClient.trusthub.v1.customerProfiles.create({
                    friendlyName: `${businessName} - Customer Profile (${organizationId.substring(0, 8)})`,
                    email,
                    policySid: SECONDARY_CUSTOMER_PROFILE_POLICY_SID,
                    statusCallback: `${process.env.BASE_URL}/webhooks/twilio/trusthub/status`
                });

                logInfo('A2PRegistration', 'Created new customer profile for organization', {
                    profileSid: customerProfile.sid,
                    organizationId
                });
            }

            // Check if the profile already has entity assignments
            const existingAssignments = await twilioClient.trusthub.v1
                .customerProfiles(customerProfile.sid)
                .customerProfilesEntityAssignments
                .list({ limit: 20 });
            
            logDebug('A2PRegistration', 'Checking existing entity assignments', {
                profileSid: customerProfile.sid,
                assignmentCount: existingAssignments.length,
                assignments: existingAssignments.map(a => ({ sid: a.sid, objectSid: a.objectSid }))
            });

            // Only create end user, address, and assignments if profile has no existing assignments
            const profileNeedsSetup = existingAssignments.length === 0;

            if (profileNeedsSetup) {
                // Twilio requires specific attributes for customer_profile_business_information
                // See: https://www.twilio.com/docs/messaging/compliance/a2p-10dlc/onboarding-isv-api
                const endUser = await twilioClient.trusthub.v1.endUsers.create({
                    friendlyName: businessName,
                    type: 'customer_profile_business_information',
                    attributes: {
                        business_name: businessName,
                        business_identity: 'direct_customer',
                        business_industry: vertical.toUpperCase(),
                        business_type: businessInfo.businessType || 'Corporation',
                        business_registration_identifier: 'EIN',
                        business_registration_number: ein,
                        business_regions_of_operation: 'USA_AND_CANADA',
                        website_url: website,
                        ...(businessInfo.socialMediaUrl && { social_media_profile_urls: businessInfo.socialMediaUrl })
                    }
                });

                logDebug('A2PRegistration', 'End user created', {
                    endUserSid: endUser.sid
                });

                // Step 1: Create a Twilio Address via the main API
                const twilioAddress = await twilioClient.addresses.create({
                    friendlyName: `${businessName} Business Address`,
                    street: address,
                    city: city,
                    region: state,
                    postalCode: postalCode,
                    isoCountry: country,
                    customerName: businessName
                });

                logDebug('A2PRegistration', 'Twilio Address created', {
                    addressSid: twilioAddress.sid
                });

                // Step 2: Create a supporting document that references the Address SID
                const addressDocument = await twilioClient.trusthub.v1.supportingDocuments.create({
                    friendlyName: `${businessName} Business Address Document`,
                    type: 'customer_profile_address',
                    attributes: {
                        address_sids: twilioAddress.sid
                    }
                });

                logDebug('A2PRegistration', 'Address supporting document created', {
                    documentSid: addressDocument.sid,
                    addressSid: twilioAddress.sid
                });

                // Assign end user to customer profile
                await twilioClient.trusthub.v1
                    .customerProfiles(customerProfile.sid)
                    .customerProfilesEntityAssignments
                    .create({ objectSid: endUser.sid });

                // Assign address document to customer profile
                await twilioClient.trusthub.v1
                    .customerProfiles(customerProfile.sid)
                    .customerProfilesEntityAssignments
                    .create({ objectSid: addressDocument.sid });

                // Format phone number to E.164 format for Twilio
                const formatPhoneE164 = (phone) => {
                    const digits = phone.replace(/\D/g, '');
                    if (digits.length === 10) {
                        return `+1${digits}`;
                    } else if (digits.length === 11 && digits.startsWith('1')) {
                        return `+${digits}`;
                    }
                    return phone.startsWith('+') ? phone : `+${digits}`;
                };

                // Create Authorized Representative end user (REQUIRED by Twilio)
                const authorizedRep = await twilioClient.trusthub.v1.endUsers.create({
                    friendlyName: `${representativeFirstName} ${representativeLastName}`,
                    type: 'authorized_representative_1',
                    attributes: {
                        first_name: representativeFirstName,
                        last_name: representativeLastName,
                        email: representativeEmail,
                        phone_number: formatPhoneE164(representativePhone),
                        job_position: representativeJobTitle,
                        business_title: representativeJobTitle
                    }
                });

                logDebug('A2PRegistration', 'Authorized Representative created', {
                    authorizedRepSid: authorizedRep.sid,
                    name: `${representativeFirstName} ${representativeLastName}`
                });

                // Assign authorized representative to customer profile
                await twilioClient.trusthub.v1
                    .customerProfiles(customerProfile.sid)
                    .customerProfilesEntityAssignments
                    .create({ objectSid: authorizedRep.sid });

                logDebug('A2PRegistration', 'Authorized Representative assigned to customer profile');

                const submittedProfile = await twilioClient.trusthub.v1
                    .customerProfiles(customerProfile.sid)
                    .update({ status: 'pending-review' });

                logInfo('A2PRegistration', 'Customer profile submitted', {
                    profileSid: submittedProfile.sid,
                    status: submittedProfile.status
                });
            } else {
                logInfo('A2PRegistration', 'Skipping profile setup - reusing existing approved/pending profile', {
                    profileSid: customerProfile.sid,
                    status: customerProfile.status
                });
            }

            // Check for existing A2P Trust Product on the sub-account
            // First try to use the one stored in our database
            let a2pTrustProduct;
            let isNewTrustProduct = false;
            
            if (hasValidA2pTrustProduct) {
                // This organization already has an A2P Trust Product stored - fetch it from Twilio to verify
                try {
                    a2pTrustProduct = await twilioClient.trusthub.v1.trustProducts(existingRegistration.a2p_trust_product_sid).fetch();
                    logInfo('A2PRegistration', 'Reusing organization\'s existing A2P trust product', {
                        trustProductSid: a2pTrustProduct.sid,
                        status: a2pTrustProduct.status,
                        friendlyName: a2pTrustProduct.friendlyName
                    });
                } catch (fetchError) {
                    logError('A2PRegistration', 'Failed to fetch stored A2P trust product', {
                        trustProductSid: existingRegistration.a2p_trust_product_sid,
                        error: fetchError.message
                    });
                    a2pTrustProduct = null;
                }
            }
            
            // If no stored trust product, scan the sub-account for any existing A2P Trust Products
            if (!a2pTrustProduct) {
                try {
                    const existingTrustProducts = await twilioClient.trusthub.v1.trustProducts.list({
                        policySid: A2P_MESSAGING_TRUST_PRODUCT_POLICY_SID,
                        limit: 20
                    });
                    
                    // Prefer approved products, then in-review, then pending-review
                    const approvedProduct = existingTrustProducts.find(p => p.status === 'twilio-approved');
                    const inReviewProduct = existingTrustProducts.find(p => p.status === 'in-review' || p.status === 'pending-review');
                    
                    if (approvedProduct) {
                        a2pTrustProduct = approvedProduct;
                        logInfo('A2PRegistration', 'Found existing APPROVED A2P trust product on sub-account', {
                            trustProductSid: a2pTrustProduct.sid,
                            status: a2pTrustProduct.status,
                            friendlyName: a2pTrustProduct.friendlyName
                        });
                    } else if (inReviewProduct) {
                        a2pTrustProduct = inReviewProduct;
                        logInfo('A2PRegistration', 'Found existing IN-REVIEW A2P trust product on sub-account', {
                            trustProductSid: a2pTrustProduct.sid,
                            status: a2pTrustProduct.status,
                            friendlyName: a2pTrustProduct.friendlyName
                        });
                    }
                    
                    if (a2pTrustProduct) {
                        // Update our database with this existing trust product
                        await supabase
                            .from('texting_a2p_registrations')
                            .update({ a2p_trust_product_sid: a2pTrustProduct.sid })
                            .eq('organization_id', organizationId);
                    }
                } catch (scanError) {
                    logWarn('A2PRegistration', 'Could not scan for existing A2P trust products', {
                        error: scanError.message
                    });
                }
            }
            
            // IMPORTANT: Per Twilio ISV docs, A2P Trust Product can only be submitted AFTER Customer Profile is approved
            // Check Customer Profile status before proceeding
            const customerProfileApproved = customerProfile.status === 'twilio-approved';
            const customerProfilePending = customerProfile.status === 'pending-review' || customerProfile.status === 'in-review';
            
            // If Customer Profile is still pending review, we need to wait before creating A2P Trust Product
            if (customerProfilePending && !a2pTrustProduct) {
                logInfo('A2PRegistration', 'Customer Profile pending approval - A2P Trust Product creation deferred', {
                    customerProfileSid: customerProfile.sid,
                    customerProfileStatus: customerProfile.status,
                    organizationId
                });
                
                // Save progress - we have the Customer Profile, waiting for approval
                const { data: registration, error: dbError } = await supabase
                    .from('texting_a2p_registrations')
                    .upsert({
                        organization_id: organizationId,
                        trust_hub_business_name: businessName,
                        customer_profile_sid: customerProfile.sid,
                        trust_hub_brand_status: 'pending',
                        trust_hub_ein: ein,
                        trust_hub_website: website,
                        trust_hub_vertical: vertical,
                        trust_hub_brand_type: brandType,
                        overall_status: 'brand_submitted',
                        submitted_at: new Date().toISOString()
                    }, {
                        onConflict: 'organization_id'
                    })
                    .select()
                    .single();
                
                if (dbError) {
                    logError('A2PRegistration', 'Failed to save registration to database', {
                        error: dbError.message
                    });
                }
                
                return {
                    success: true,
                    customerProfileSid: customerProfile.sid,
                    a2pTrustProductSid: null,
                    status: 'pending',
                    message: 'Business profile submitted to Twilio for review. Once approved (2-3 business days), the A2P Trust Product will be created automatically.',
                    waitingForApproval: true,
                    registration
                };
            }
            
            // Only create a new A2P Trust Product if Customer Profile is approved and none exists
            if (!a2pTrustProduct) {
                if (!customerProfileApproved) {
                    logWarn('A2PRegistration', 'Cannot create A2P Trust Product - Customer Profile not yet approved', {
                        customerProfileSid: customerProfile.sid,
                        customerProfileStatus: customerProfile.status
                    });
                    throw new Error(`Customer Profile not yet approved (current status: ${customerProfile.status}). Please wait for approval before proceeding.`);
                }
                
                a2pTrustProduct = await twilioClient.trusthub.v1.trustProducts.create({
                    friendlyName: `${businessName} - A2P Messaging Profile (${organizationId.substring(0, 8)})`,
                    policySid: A2P_MESSAGING_TRUST_PRODUCT_POLICY_SID,
                    email,
                    statusCallback: `${process.env.BASE_URL}/webhooks/twilio/trusthub/status`
                });

                logInfo('A2PRegistration', 'Created new A2P trust product for organization', {
                    trustProductSid: a2pTrustProduct.sid,
                    organizationId
                });
                isNewTrustProduct = true;
            }

            // For A2P 10DLC, we just need to attach the Customer Profile to the A2P Trust Product
            // No separate EndUser is needed - the business info comes from the Customer Profile
            // See: https://www.twilio.com/docs/messaging/compliance/a2p-10dlc/onboarding-isv-api
            const trustProductNeedsSetup = isNewTrustProduct || a2pTrustProduct.status === 'draft';

            if (trustProductNeedsSetup) {
                logDebug('A2PRegistration', 'Setting up A2P Trust Product', {
                    trustProductSid: a2pTrustProduct.sid,
                    customerProfileSid: customerProfile.sid
                });
                
                // Attach the customer profile to the A2P trust product
                await twilioClient.trusthub.v1
                    .trustProducts(a2pTrustProduct.sid)
                    .trustProductsEntityAssignments
                    .create({ objectSid: customerProfile.sid });
                
                logDebug('A2PRegistration', 'Customer profile attached to A2P trust product');

                // Submit the A2P trust product for approval
                const submittedTrustProduct = await twilioClient.trusthub.v1
                    .trustProducts(a2pTrustProduct.sid)
                    .update({ status: 'pending-review' });

                logInfo('A2PRegistration', 'A2P Trust Product submitted', {
                    trustProductSid: submittedTrustProduct.sid,
                    status: submittedTrustProduct.status
                });
            } else {
                logInfo('A2PRegistration', 'Skipping A2P trust product setup - reusing existing approved/pending product', {
                    trustProductSid: a2pTrustProduct.sid,
                    status: a2pTrustProduct.status
                });
            }

            const { data: registration, error: dbError } = await supabase
                .from('texting_a2p_registrations')
                .upsert({
                    organization_id: organizationId,
                    trust_hub_business_name: businessName,
                    customer_profile_sid: customerProfile.sid,
                    a2p_trust_product_sid: a2pTrustProduct.sid,
                    trust_hub_brand_status: 'pending',
                    trust_hub_ein: ein,
                    trust_hub_website: website,
                    trust_hub_vertical: vertical,
                    trust_hub_brand_type: brandType,
                    overall_status: 'brand_submitted',
                    submitted_at: new Date().toISOString()
                }, {
                    onConflict: 'organization_id'
                })
                .select()
                .single();

            if (dbError) {
                logError('A2PRegistration', 'Failed to save registration to database', {
                    error: dbError.message
                });
                throw new Error(`Database error: ${dbError.message}`);
            }

            logInfo('A2PRegistration', 'Business registration completed', {
                organizationId,
                customerProfileSid: customerProfile.sid,
                a2pTrustProductSid: a2pTrustProduct.sid
            });

            return {
                success: true,
                customerProfileSid: customerProfile.sid,
                a2pTrustProductSid: a2pTrustProduct.sid,
                status: 'pending',
                message: 'Business profile and A2P Trust Product submitted to Twilio for review (2-3 business days)',
                registration
            };

        } catch (error) {
            logError('A2PRegistration', 'Business registration failed', {
                error: error.message,
                organizationId
            });

            throw error;
        }
    }

    async submitCampaign(organizationId, campaignInfo) {
        try {
            logInfo('A2PRegistration', 'Submitting A2P campaign', {
                organizationId,
                useCase: campaignInfo.useCase
            });

            const {
                useCase,
                description,
                sampleMessages,
                optInMethod,
                optInMessage = 'You are now opted in to receive messages from us. Reply STOP to unsubscribe.',
                optOutMessage = 'You have been unsubscribed. No more messages will be sent. Reply START to opt back in.',
                helpMessage = 'Reply HELP for assistance or STOP to opt out.'
            } = campaignInfo;

            if (!useCase || !description || !sampleMessages || sampleMessages.length < 1) {
                throw new Error('Missing required campaign information fields');
            }

            if (!optInMethod) {
                throw new Error('optInMethod is required - describe how users opt in to receive messages');
            }

            if (sampleMessages.length < 2) {
                logWarn('A2PRegistration', 'Less than 2 sample messages provided', {
                    count: sampleMessages.length
                });
            }

            const registration = await this._getRegistration(organizationId);

            if (!registration) {
                throw new Error('No A2P registration found. Please register business first.');
            }

            // Validate that both SIDs exist and are valid Twilio SIDs
            const hasValidCustomerProfile = registration.customer_profile_sid && 
                registration.customer_profile_sid.startsWith('BU');
            const hasValidA2pTrustProduct = registration.a2p_trust_product_sid && 
                registration.a2p_trust_product_sid.startsWith('BU');
                
            if (!hasValidCustomerProfile || !hasValidA2pTrustProduct) {
                logError('A2PRegistration', 'Incomplete registration detected', {
                    organizationId,
                    customerProfileSid: registration.customer_profile_sid,
                    a2pTrustProductSid: registration.a2p_trust_product_sid,
                    hasValidCustomerProfile,
                    hasValidA2pTrustProduct
                });
                throw new Error('Business registration not complete. Please register business first (missing A2P Trust Product).');
            }

            const twilioClient = await getTwilioClientForOrganization(organizationId);
            
            // IMPORTANT: Verify the A2P Trust Product is approved before proceeding with campaign
            // Per Twilio ISV docs, brand registration requires approved A2P Trust Product
            try {
                const a2pTrustProduct = await twilioClient.trusthub.v1.trustProducts(registration.a2p_trust_product_sid).fetch();
                const isApproved = a2pTrustProduct.status === 'twilio-approved';
                const isPending = a2pTrustProduct.status === 'pending-review' || a2pTrustProduct.status === 'in-review';
                
                if (!isApproved && !registration.brand_registration_sid) {
                    logWarn('A2PRegistration', 'A2P Trust Product not yet approved', {
                        organizationId,
                        a2pTrustProductSid: registration.a2p_trust_product_sid,
                        status: a2pTrustProduct.status
                    });
                    
                    if (isPending) {
                        throw new Error(`Your business profile is still being reviewed by Twilio (status: ${a2pTrustProduct.status}). Please wait for approval before submitting your campaign. This typically takes 2-3 business days.`);
                    } else {
                        throw new Error(`A2P Trust Product status is ${a2pTrustProduct.status}. Cannot proceed with campaign submission until approved.`);
                    }
                }
                
                logInfo('A2PRegistration', 'A2P Trust Product status verified', {
                    a2pTrustProductSid: registration.a2p_trust_product_sid,
                    status: a2pTrustProduct.status,
                    isApproved
                });
            } catch (fetchError) {
                if (fetchError.message.includes('still being reviewed') || fetchError.message.includes('A2P Trust Product status is')) {
                    throw fetchError;
                }
                logError('A2PRegistration', 'Failed to fetch A2P Trust Product status', {
                    a2pTrustProductSid: registration.a2p_trust_product_sid,
                    error: fetchError.message
                });
            }

            if (registration.brand_registration_sid && registration.campaign_sid) {
                logWarn('A2PRegistration', 'Campaign already submitted', {
                    organizationId,
                    campaignSid: registration.campaign_sid
                });
                return {
                    success: true,
                    campaignSid: registration.campaign_sid,
                    messagingServiceSid: registration.messaging_service_sid,
                    status: registration.campaign_status,
                    message: 'Campaign already submitted'
                };
            }

            // twilioClient already declared above for A2P Trust Product status check

            const useCaseMap = {
                'marketing': 'MARKETING',
                'account_notifications': 'ACCOUNT_NOTIFICATION',
                'customer_care': 'CUSTOMER_CARE',
                'delivery_notifications': 'DELIVERY_NOTIFICATION',
                'fraud_alerts': 'FRAUD_ALERT',
                'higher_education': 'HIGHER_EDUCATION',
                'polling_voting': 'POLLING_VOTING',
                'public_service_announcement': 'PUBLIC_SERVICE_ANNOUNCEMENT',
                'security_alert': 'SECURITY_ALERT',
                'two_factor_authentication': '2FA',
                '2fa': '2FA',
                'mixed': 'MIXED',
                'low_volume': 'LOW_VOLUME_MIXED'
            };

            const twilioUseCase = useCaseMap[useCase.toLowerCase()] || 'MIXED';

            let brandRegistration;
            if (registration.brand_registration_sid) {
                logInfo('A2PRegistration', 'Using existing brand registration', {
                    brandSid: registration.brand_registration_sid
                });
                brandRegistration = { sid: registration.brand_registration_sid };
            } else {
                // Per Twilio ISV docs: Brand Registrations should use the sub-account client
                // https://www.twilio.com/docs/messaging/compliance/a2p-10dlc/onboarding-isv-api#use-the-correct-account-sid
                const brandType = (registration.trust_hub_brand_type || 'standard').toUpperCase();
                
                const brandRegParams = {
                    customerProfileBundleSid: registration.customer_profile_sid,
                    a2PProfileBundleSid: registration.a2p_trust_product_sid,
                    brandType: brandType === 'STANDARD' || brandType === 'SOLE_PROPRIETOR' ? brandType : 'STANDARD',
                    skipAutomaticSecVet: brandType === 'LOW_VOLUME' || brandType === 'SOLE_PROPRIETOR'
                };
                
                logInfo('A2PRegistration', 'Creating brand registration using sub-account client', {
                    customerProfileSid: registration.customer_profile_sid,
                    a2pTrustProductSid: registration.a2p_trust_product_sid,
                    brandType: brandRegParams.brandType
                });

                // Use sub-account client for brand registration
                brandRegistration = await twilioClient.messaging.v1.brandRegistrations.create(brandRegParams);

                logInfo('A2PRegistration', 'Brand registration created', {
                    brandSid: brandRegistration.sid,
                    brandType: brandType
                });

                await supabase
                    .from('texting_a2p_registrations')
                    .update({ brand_registration_sid: brandRegistration.sid })
                    .eq('organization_id', organizationId);
            }

            let messagingServiceSid = registration.messaging_service_sid;
            if (!messagingServiceSid) {
                const messagingService = await TwilioMessagingService.createMessagingService(
                    organizationId,
                    `${registration.trust_hub_business_name} - SMS Service`
                );

                messagingServiceSid = messagingService.serviceSid;

                logInfo('A2PRegistration', 'Messaging service created', {
                    serviceSid: messagingServiceSid
                });

                await supabase
                    .from('texting_a2p_registrations')
                    .update({
                        messaging_service_sid: messagingServiceSid,
                        messaging_service_name: messagingService.friendlyName
                    })
                    .eq('organization_id', organizationId);
            }

            const hasLinks = sampleMessages.some(msg => msg.toLowerCase().includes('http'));
            const hasPhone = sampleMessages.some(msg => /\d{3}[-.\s]?\d{3}[-.\s]?\d{4}/.test(msg));

            const campaign = await twilioClient.messaging.v1
                .services(messagingServiceSid)
                .usAppToPerson
                .create({
                    brandRegistrationSid: brandRegistration.sid,
                    description: description,
                    messageFlow: optInMethod,
                    usAppToPersonUsecase: twilioUseCase,
                    hasEmbeddedLinks: hasLinks,
                    hasEmbeddedPhone: hasPhone,
                    messageSamples: sampleMessages,
                    optInMessage: optInMessage,
                    optOutMessage: optOutMessage,
                    helpMessage: helpMessage
                });

            logInfo('A2PRegistration', 'A2P campaign submitted', {
                campaignSid: campaign.sid,
                status: campaign.campaignStatus,
                useCase: twilioUseCase
            });

            const { data: updatedRegistration, error: dbError } = await supabase
                .from('texting_a2p_registrations')
                .update({
                    campaign_sid: campaign.sid,
                    campaign_status: 'pending',
                    campaign_use_case: useCase,
                    campaign_description: description,
                    campaign_sample_messages: sampleMessages,
                    campaign_opt_in_method: optInMethod,
                    campaign_help_message: helpMessage,
                    campaign_stop_message: optOutMessage,
                    overall_status: 'campaign_submitted'
                })
                .eq('organization_id', organizationId)
                .select()
                .single();

            if (dbError) {
                logError('A2PRegistration', 'Failed to update campaign in database', {
                    error: dbError.message
                });
                throw new Error(`Database error: ${dbError.message}`);
            }

            logInfo('A2PRegistration', 'A2P campaign registration completed', {
                organizationId,
                campaignSid: campaign.sid
            });

            return {
                success: true,
                brandRegistrationSid: brandRegistration.sid,
                campaignSid: campaign.sid,
                messagingServiceSid: messagingServiceSid,
                status: 'pending',
                message: 'A2P campaign submitted for carrier review (typically 3-7 business days)',
                registration: updatedRegistration
            };

        } catch (error) {
            logError('A2PRegistration', 'Campaign submission failed', {
                error: error.message,
                stack: error.stack,
                organizationId
            });

            throw error;
        }
    }

    async getRegistrationStatus(organizationId) {
        try {
            const registration = await this._getRegistration(organizationId);

            if (!registration) {
                return {
                    exists: false,
                    overall_status: 'not_started',
                    message: 'No A2P registration found. Start by registering your business.'
                };
            }

            const timeline = this._buildTimeline(registration);

            return {
                exists: true,
                registration,
                timeline,
                next_steps: this._getNextSteps(registration)
            };

        } catch (error) {
            logError('A2PRegistration', 'Failed to get registration status', {
                error: error.message,
                organizationId
            });
            throw error;
        }
    }

    async pollTwilioStatus(organizationId) {
        try {
            const registration = await this._getRegistration(organizationId);

            if (!registration) {
                logWarn('A2PRegistration', 'No registration to poll', { organizationId });
                return null;
            }

            const twilioClient = await getTwilioClientForOrganization(organizationId);
            if (!twilioClient) {
                logError('A2PRegistration', 'Twilio client not available for organization', { organizationId });
                return null;
            }
            const updates = {};

            if (registration.customer_profile_sid) {
                try {
                    const customerProfile = await twilioClient.trusthub.v1
                        .customerProfiles(registration.customer_profile_sid)
                        .fetch();

                    logDebug('A2PRegistration', 'Customer Profile status', {
                        status: customerProfile.status
                    });
                } catch (error) {
                    logWarn('A2PRegistration', 'Failed to fetch customer profile', {
                        error: error.message
                    });
                }
            }

            if (registration.a2p_trust_product_sid) {
                try {
                    const trustProduct = await twilioClient.trusthub.v1
                        .trustProducts(registration.a2p_trust_product_sid)
                        .fetch();

                    console.log('[A2P_POLL] Trust Product fetched:', {
                        sid: trustProduct.sid,
                        status: trustProduct.status,
                        failureReason: trustProduct.failureReason,
                        friendlyName: trustProduct.friendlyName
                    });

                    // AUTO-REPAIR: If Trust Product is stuck in draft but DB says brand_submitted,
                    // attempt to complete the submission automatically
                    if (trustProduct.status === 'draft' && registration.overall_status === 'brand_submitted') {
                        console.log('[A2P_POLL] Detected inconsistency: Trust Product in draft but overall_status is brand_submitted. Attempting repair...');
                        
                        try {
                            // Get org info and full registration data for A2P profile
                            const { data: org } = await supabase
                                .from('organizations')
                                .select('name')
                                .eq('id', organizationId)
                                .single();
                            
                            const { data: regData } = await supabase
                                .from('texting_a2p_registrations')
                                .select('*')
                                .eq('organization_id', organizationId)
                                .single();

                            const orgName = org?.name || 'Organization';

                            // Check existing entity assignments
                            const assignments = await twilioClient.trusthub.v1
                                .trustProducts(trustProduct.sid)
                                .trustProductsEntityAssignments.list();
                            
                            console.log('[A2P_POLL] Current trust product assignments:', 
                                assignments.map(a => ({ sid: a.sid, objectSid: a.objectSid })));
                            
                            // Check if Customer Profile is attached
                            const hasCustomerProfile = assignments.some(a => 
                                a.objectSid && a.objectSid.startsWith('BU')
                            );

                            // Attach Customer Profile if missing
                            if (!hasCustomerProfile && registration.customer_profile_sid) {
                                console.log('[A2P_POLL] Attaching Customer Profile to Trust Product');
                                await twilioClient.trusthub.v1.trustProducts(trustProduct.sid)
                                    .trustProductsEntityAssignments.create({
                                        objectSid: registration.customer_profile_sid
                                    });
                                console.log('[A2P_POLL] Attached Customer Profile:', registration.customer_profile_sid);
                            }

                            // Check if A2P Messaging Profile EndUser is attached
                            const hasA2pEndUser = assignments.some(a => 
                                a.objectSid && a.objectSid.startsWith('IT')
                            );

                            // Create and attach A2P Messaging Profile EndUser if missing
                            if (!hasA2pEndUser && regData) {
                                console.log('[A2P_POLL] Creating A2P Messaging Profile EndUser with full business data');
                                
                                // Map company type to Twilio format
                                const companyTypeMap = {
                                    'public': 'public',
                                    'private': 'private',
                                    'non-profit': 'non_profit',
                                    'nonprofit': 'non_profit',
                                    'government': 'government'
                                };
                                const twilioCompanyType = companyTypeMap[(regData.trust_hub_company_type || 'private').toLowerCase()] || 'private';

                                // Parse address if stored as JSON string
                                let address = regData.trust_hub_business_address || {};
                                if (typeof address === 'string') {
                                    try { address = JSON.parse(address); } catch (e) { address = {}; }
                                }

                                const a2pProfileAttributes = {
                                    company_type: twilioCompanyType,
                                    brand_name: regData.trust_hub_business_name || orgName,
                                    business_registration_number: regData.trust_hub_ein || '',
                                    website: regData.trust_hub_website || 'https://lojiq.ai',
                                    business_identity: 'reseller',
                                    first_name: regData.trust_hub_rep_first_name || 'Admin',
                                    last_name: regData.trust_hub_rep_last_name || 'User',
                                    email: regData.trust_hub_rep_email || regData.trust_hub_contact_email || 'admin@example.com',
                                    phone_number: regData.trust_hub_rep_phone || regData.trust_hub_business_phone || '+15555551234',
                                    job_title: regData.trust_hub_rep_title || 'Owner',
                                    business_street: address.street || regData.trust_hub_street || '123 Main St',
                                    business_city: address.city || regData.trust_hub_city || 'San Francisco',
                                    business_state: address.state || regData.trust_hub_state || 'CA',
                                    business_postal_code: address.postal_code || regData.trust_hub_postal_code || '94105',
                                    business_country: 'US',
                                    business_regions_of_operation: 'US'
                                };

                                console.log('[A2P_POLL] A2P Profile attributes:', a2pProfileAttributes);

                                try {
                                    const a2pEndUser = await twilioClient.trusthub.v1.endUsers.create({
                                        type: 'us_a2p_messaging_profile_information',
                                        friendlyName: `${orgName} A2P Messaging Profile`,
                                        attributes: a2pProfileAttributes
                                    });

                                    console.log('[A2P_POLL] Created A2P EndUser:', a2pEndUser.sid);

                                    await twilioClient.trusthub.v1.trustProducts(trustProduct.sid)
                                        .trustProductsEntityAssignments.create({
                                            objectSid: a2pEndUser.sid
                                        });

                                    console.log('[A2P_POLL] Attached A2P EndUser to Trust Product');
                                } catch (endUserError) {
                                    console.error('[A2P_POLL] Failed to create A2P EndUser:', endUserError.message);
                                }
                            }

                            const A2P_MESSAGING_TRUST_PRODUCT_POLICY_SID = 'RNb0d4771c2c98518d916a3d4cd70a8f8b';

                            // Run evaluation to see what's missing
                            const evaluation = await twilioClient.trusthub.v1.trustProducts(trustProduct.sid)
                                .trustProductsEvaluations.create({
                                    policySid: A2P_MESSAGING_TRUST_PRODUCT_POLICY_SID
                                });

                            console.log('[A2P_POLL] Draft Trust Product evaluation result:', {
                                evaluationSid: evaluation.sid,
                                status: evaluation.status,
                                results: evaluation.results
                            });

                            if (evaluation.status === 'compliant') {
                                const updatedTrustProduct = await twilioClient.trusthub.v1.trustProducts(trustProduct.sid)
                                    .update({ status: 'pending-review' });

                                console.log('[A2P_POLL] Successfully repaired: Trust Product now in pending-review');
                                
                                // Update our local reference for the rest of this poll
                                trustProduct.status = updatedTrustProduct.status;
                                
                                updates.trust_hub_brand_status = 'in-review';
                            } else {
                                console.log('[A2P_POLL] Repair failed: Evaluation not compliant', {
                                    status: evaluation.status,
                                    results: evaluation.results
                                });
                                
                                // Store the evaluation failure details
                                if (evaluation.results && evaluation.results.length > 0) {
                                    const failedRequirements = evaluation.results
                                        .filter(r => r.status !== 'passed' && r.status !== 'compliant')
                                        .map(r => r.requirement_friendly_name || r.friendly_name || r.field_type || 'Unknown requirement')
                                        .join('; ');
                                    
                                    if (failedRequirements) {
                                        updates.trust_hub_brand_failure_reason = `Missing requirements: ${failedRequirements}`;
                                    }
                                }
                            }
                        } catch (repairError) {
                            console.error('[A2P_POLL] Auto-repair failed:', repairError.message);
                            // Continue with normal polling - don't throw
                        }
                    }

                    const statusMap = {
                        'draft': 'pending',
                        'pending-review': 'in-review',
                        'in-review': 'in-review',
                        'twilio-approved': 'twilio-approved',
                        'twilio-rejected': 'twilio-rejected'
                    };

                    const newStatus = statusMap[trustProduct.status] || trustProduct.status;

                    if (newStatus !== registration.trust_hub_brand_status) {
                        updates.trust_hub_brand_status = newStatus;
                        
                        if (newStatus === 'twilio-approved') {
                            updates.approved_at = new Date().toISOString();
                            if (registration.overall_status !== 'campaign_submitted' && 
                                registration.overall_status !== 'approved' &&
                                registration.overall_status !== 'active') {
                                updates.overall_status = 'brand_approved';
                            }
                        }
                    }
                    
                    const isRejected = newStatus === 'twilio-rejected';
                    const defaultFallbackMessage = 'Registration was rejected by Twilio. Common reasons include:';
                    const hasGenericReason = !registration.trust_hub_brand_failure_reason || 
                        registration.trust_hub_brand_failure_reason === 'Unknown' ||
                        registration.trust_hub_brand_failure_reason.startsWith(defaultFallbackMessage);
                    const needsFailureReason = isRejected && hasGenericReason;
                    
                    if (isRejected && (newStatus !== registration.trust_hub_brand_status || needsFailureReason)) {
                        let failureReason = trustProduct.failureReason;
                        
                        const isGenericFailureReason = !failureReason || 
                            failureReason === 'Unknown' || 
                            failureReason.toLowerCase() === 'unknown';
                        
                        if (isGenericFailureReason) {
                            console.log('[A2P_POLL] Twilio failureReason is generic/missing, fetching evaluations via REST API...');
                            try {
                                const axios = (await import('axios')).default;
                                const trustProductSid = registration.a2p_trust_product_sid;
                                
                                const { data: org } = await supabase
                                    .from('organizations')
                                    .select('twilio_account_sid, twilio_auth_token')
                                    .eq('id', organizationId)
                                    .single();
                                
                                if (!org?.twilio_account_sid || !org?.twilio_auth_token) {
                                    console.log('[A2P_POLL] No sub-account credentials found for org');
                                    throw new Error('Organization Twilio credentials not found');
                                }
                                
                                let authToken = org.twilio_auth_token;
                                if (typeof decrypt === 'function') {
                                    try {
                                        authToken = decrypt(org.twilio_auth_token);
                                        console.log('[A2P_POLL] Auth token decrypted successfully');
                                    } catch (e) {
                                        console.log('[A2P_POLL] Auth token not encrypted or decrypt failed, using raw value');
                                    }
                                }
                                
                                console.log('[A2P_POLL] Using org sub-account credentials for evaluations API');
                                
                                const evalUrl = `https://trusthub.twilio.com/v1/TrustProducts/${trustProductSid}/Evaluations`;
                                console.log('[A2P_POLL] Fetching evaluations from:', evalUrl);
                                
                                const response = await axios.get(evalUrl, {
                                    auth: {
                                        username: org.twilio_account_sid,
                                        password: authToken
                                    }
                                });
                                
                                console.log('[A2P_POLL] Evaluations API response status:', response.status);
                                const evaluations = response.data?.evaluations || [];
                                console.log('[A2P_POLL] Evaluations count:', evaluations.length);
                                
                                if (evaluations.length > 0) {
                                    const latestEval = evaluations[0];
                                    console.log('[A2P_POLL] Latest evaluation:', {
                                        sid: latestEval.sid,
                                        status: latestEval.status,
                                        results: JSON.stringify(latestEval.results).substring(0, 500)
                                    });
                                    
                                    if (latestEval.status === 'noncompliant' && latestEval.results) {
                                        const invalidItems = latestEval.results.invalid || [];
                                        if (invalidItems.length > 0) {
                                            const reasons = invalidItems.map(item => 
                                                item.failure_reason || item.failureReason || 'Verification failed'
                                            );
                                            failureReason = reasons.join('; ');
                                            console.log('[A2P_POLL] Extracted failure reason from evaluations:', failureReason);
                                        }
                                    }
                                }
                            } catch (evalError) {
                                console.log('[A2P_POLL] Error fetching evaluations via REST:', evalError.message);
                                if (evalError.response) {
                                    console.log('[A2P_POLL] Response status:', evalError.response.status);
                                    console.log('[A2P_POLL] Response data:', JSON.stringify(evalError.response.data).substring(0, 500));
                                }
                                logWarn('A2PRegistration', 'Failed to fetch trust product evaluations for rejection reason', {
                                    error: evalError.message
                                });
                            }
                        }
                        
                        let stillNeedsReason = !failureReason || 
                            failureReason === 'Unknown' || 
                            failureReason.toLowerCase() === 'unknown';
                        
                        // Check Brand Registration for failure details (using sub-account client)
                        if (stillNeedsReason) {
                            try {
                                let brandSid = registration.brand_registration_sid || registration.legacy_trust_hub_brand_sid;
                                
                                // If no brand SID stored, try to find it by listing brand registrations
                                if (!brandSid) {
                                    console.log('[A2P_POLL] No brand SID stored, listing brand registrations on sub-account...');
                                    
                                    // List brand registrations on the sub-account (twilioClient is sub-account client)
                                    const brandRegs = await twilioClient.messaging.v1.brandRegistrations.list({ limit: 50 });
                                    console.log('[A2P_POLL] Found', brandRegs.length, 'brand registrations on sub-account');
                                    
                                    // Find one linked to the trust product or matching by customer profile
                                    for (const brand of brandRegs) {
                                        const brandData = {
                                            sid: brand.sid,
                                            status: brand.status,
                                            customerProfileBundleSid: brand.customerProfileBundleSid,
                                            a2pProfileBundleSid: brand.a2pProfileBundleSid,
                                            failureReason: brand.failureReason
                                        };
                                        console.log('[A2P_POLL] Brand:', brandData);
                                        
                                        // Match by trust product SID or customer profile SID
                                        if (brandData.a2pProfileBundleSid === registration.a2p_trust_product_sid ||
                                            brandData.customerProfileBundleSid === registration.customer_profile_sid) {
                                            brandSid = brand.sid;
                                            console.log('[A2P_POLL] Found matching brand registration:', brandSid);
                                            
                                            // Check failure reason directly
                                            if (brandData.failureReason && 
                                                brandData.failureReason !== 'Unknown' &&
                                                brandData.failureReason.toLowerCase() !== 'unknown') {
                                                failureReason = brandData.failureReason;
                                                console.log('[A2P_POLL] Found failure reason from listed brand:', failureReason);
                                                stillNeedsReason = false;
                                            }
                                            break;
                                        }
                                    }
                                }
                                
                                // If we have a brand SID and still need reason, fetch full details
                                if (stillNeedsReason && brandSid) {
                                    console.log('[A2P_POLL] Fetching Brand Registration details:', brandSid);
                                    
                                    const brandRegistration = await twilioClient.messaging.v1
                                        .brandRegistrations(brandSid)
                                        .fetch();
                                    
                                    console.log('[A2P_POLL] Brand Registration response:', {
                                        sid: brandRegistration.sid,
                                        status: brandRegistration.status,
                                        failureReason: brandRegistration.failureReason,
                                        identityStatus: brandRegistration.identityStatus,
                                        brandScore: brandRegistration.brandScore
                                    });
                                    
                                    if (brandRegistration.failureReason && 
                                        brandRegistration.failureReason !== 'Unknown' &&
                                        brandRegistration.failureReason.toLowerCase() !== 'unknown') {
                                        failureReason = brandRegistration.failureReason;
                                        console.log('[A2P_POLL] Found failure reason from Brand Registration:', failureReason);
                                        stillNeedsReason = false;
                                    }
                                }
                            } catch (brandError) {
                                console.log('[A2P_POLL] Error checking Brand Registration:', brandError.message);
                            }
                        }
                        
                        // Check Customer Profile evaluations if we still need a reason
                        if (stillNeedsReason && registration.customer_profile_sid) {
                            try {
                                const axios = (await import('axios')).default;
                                const customerProfileSid = registration.customer_profile_sid;
                                
                                console.log('[A2P_POLL] Checking Customer Profile evaluations:', customerProfileSid);
                                
                                const { data: org } = await supabase
                                    .from('organizations')
                                    .select('twilio_account_sid, twilio_auth_token')
                                    .eq('id', organizationId)
                                    .single();
                                
                                if (org?.twilio_account_sid && org?.twilio_auth_token) {
                                    let authToken = org.twilio_auth_token;
                                    try {
                                        authToken = decrypt(org.twilio_auth_token);
                                    } catch (e) { /* use raw */ }
                                    
                                    const profileEvalUrl = `https://trusthub.twilio.com/v1/CustomerProfiles/${customerProfileSid}/Evaluations`;
                                    console.log('[A2P_POLL] Fetching customer profile evaluations from:', profileEvalUrl);
                                    
                                    const evalResponse = await axios.get(profileEvalUrl, {
                                        auth: {
                                            username: org.twilio_account_sid,
                                            password: authToken
                                        }
                                    });
                                    
                                    const profileEvals = evalResponse.data?.results || [];
                                    console.log('[A2P_POLL] Customer Profile evaluations count:', profileEvals.length);
                                    
                                    if (profileEvals.length > 0) {
                                        const latestEval = profileEvals[0];
                                        console.log('[A2P_POLL] Latest profile evaluation:', JSON.stringify(latestEval).substring(0, 500));
                                        
                                        if (latestEval.status === 'noncompliant' && latestEval.results) {
                                            const invalidItems = latestEval.results.invalid || [];
                                            if (invalidItems.length > 0) {
                                                const reasons = invalidItems.map(item => 
                                                    item.failure_reason || item.failureReason || 'Verification failed'
                                                );
                                                failureReason = reasons.join('; ');
                                                console.log('[A2P_POLL] Extracted failure reason from customer profile:', failureReason);
                                                stillNeedsReason = false;
                                            }
                                        }
                                    }
                                }
                            } catch (profileError) {
                                console.log('[A2P_POLL] Error checking Customer Profile evaluations:', profileError.message);
                            }
                        }
                        
                        if (stillNeedsReason) {
                            try {
                                const trustProductResource = twilioClient.trusthub.v1
                                    .trustProducts(registration.a2p_trust_product_sid);
                                
                                if (!trustProductResource || !trustProductResource.trustProductsEntityAssignments) {
                                    logDebug('A2PRegistration', 'Entity assignments API not available on this client');
                                } else {
                                    const entityAssignments = await trustProductResource.trustProductsEntityAssignments.list({ limit: 20 });
                                
                                    for (const assignment of entityAssignments) {
                                        if (assignment.objectSid?.startsWith('BU')) {
                                            try {
                                                const endUser = await twilioClient.trusthub.v1
                                                    .endUsers(assignment.objectSid)
                                                    .fetch();
                                                if (endUser.failureReason && 
                                                    endUser.failureReason !== 'Unknown' && 
                                                    endUser.failureReason.toLowerCase() !== 'unknown') {
                                                    failureReason = endUser.failureReason;
                                                    break;
                                                }
                                            } catch (e) { /* ignore */ }
                                        }
                                    }
                                }
                            } catch (assignError) {
                                logWarn('A2PRegistration', 'Failed to fetch entity assignments for rejection reason', {
                                    error: assignError.message
                                });
                            }
                        }
                        
                        const finalReason = (failureReason && 
                            failureReason !== 'Unknown' && 
                            failureReason.toLowerCase() !== 'unknown') 
                            ? failureReason 
                            : null;
                        
                        const trustProductSidForMessage = registration.a2p_trust_product_sid || 'N/A';
                        const newFailureReason = finalReason || 
                            `Your A2P registration was not approved. Our team is investigating the specific reason. ` +
                            `Reference ID: ${trustProductSidForMessage}. ` +
                            `Please contact lojiq support or use the "Re-Submit Registration" option to start fresh.`;
                        
                        if (newFailureReason !== registration.trust_hub_brand_failure_reason) {
                            updates.trust_hub_brand_failure_reason = newFailureReason;
                        }
                        
                        if (registration.overall_status !== 'campaign_submitted' && 
                            registration.overall_status !== 'approved' &&
                            registration.overall_status !== 'active' &&
                            registration.overall_status !== 'failed') {
                            updates.overall_status = 'failed';
                        }
                    }

                    logDebug('A2PRegistration', 'Trust Product status', {
                        status: trustProduct.status,
                        mappedStatus: newStatus,
                        failureReason: trustProduct.failureReason,
                        needsFailureReason
                    });
                } catch (error) {
                    logWarn('A2PRegistration', 'Failed to fetch trust product', {
                        error: error.message
                    });
                }
            }

            if (registration.brand_registration_sid) {
                try {
                    const brand = await twilioClient.messaging.v1.a2p
                        .brandRegistrations(registration.brand_registration_sid)
                        .fetch();

                    logDebug('A2PRegistration', 'Brand Registration status', {
                        status: brand.status,
                        identityStatus: brand.identityStatus
                    });

                    if (brand.status === 'APPROVED' && 
                        registration.overall_status !== 'campaign_submitted' && 
                        registration.overall_status !== 'approved' &&
                        registration.overall_status !== 'active') {
                        updates.overall_status = 'brand_approved';
                    }
                } catch (error) {
                    logWarn('A2PRegistration', 'Failed to fetch brand registration', {
                        error: error.message
                    });
                }
            }

            if (registration.campaign_sid && registration.messaging_service_sid) {
                const brandRejected = registration.trust_hub_brand_status === 'twilio-rejected';
                const overallStatusIsFailed = registration.overall_status === 'failed' || registration.overall_status === 'suspended';

                if (!brandRejected && !overallStatusIsFailed) {
                    try {
                        const campaign = await twilioClient.messaging.v1
                            .services(registration.messaging_service_sid)
                            .compliance
                            .usa2p(registration.campaign_sid)
                            .fetch();

                        logDebug('A2PRegistration', 'Campaign status', {
                            sid: campaign.sid,
                            status: campaign.campaignStatus
                        });

                        const campaignStatusMap = {
                            'IN_PROGRESS': 'pending',
                            'VERIFIED': 'verified',
                            'FAILED': 'failed',
                            'SUSPENDED': 'suspended'
                        };

                        const mappedStatus = campaignStatusMap[campaign.campaignStatus] || campaign.campaignStatus.toLowerCase();

                        if (mappedStatus !== registration.campaign_status) {
                            updates.campaign_status = mappedStatus;

                            if (mappedStatus === 'verified') {
                                updates.overall_status = 'approved';
                                updates.texting_enabled = true;
                                updates.approved_at = new Date().toISOString();
                            } else if (mappedStatus === 'failed') {
                                updates.overall_status = 'failed';
                                updates.campaign_failure_reason = campaign.failureReason || 'Campaign verification failed';
                            } else if (mappedStatus === 'suspended') {
                                updates.overall_status = 'suspended';
                                updates.texting_enabled = false;
                            }
                        }
                    } catch (error) {
                        logWarn('A2PRegistration', 'Failed to fetch campaign status', {
                            error: error.message
                        });
                    }
                } else {
                    logDebug('A2PRegistration', 'Skipping campaign poll - brand rejected or overall status is failed', {
                        brandRejected,
                        overallStatus: registration.overall_status
                    });
                }
            }

            if (Object.keys(updates).length > 0) {
                updates.last_polled_at = new Date().toISOString();

                const { data: updated } = await supabase
                    .from('texting_a2p_registrations')
                    .update(updates)
                    .eq('organization_id', organizationId)
                    .select()
                    .single();

                logInfo('A2PRegistration', 'Status updated from Twilio poll', {
                    organizationId,
                    updates
                });

                return updated;
            }

            await supabase
                .from('texting_a2p_registrations')
                .update({ last_polled_at: new Date().toISOString() })
                .eq('organization_id', organizationId);

            logInfo('A2PRegistration', 'Poll completed - no status changes', {
                organizationId
            });

            return registration;

        } catch (error) {
            logError('A2PRegistration', 'Failed to poll Twilio status', {
                error: error.message,
                organizationId
            });
            throw error;
        }
    }

    async _getRegistration(organizationId) {
        const { data, error } = await supabase
            .from('texting_a2p_registrations')
            .select('*')
            .eq('organization_id', organizationId)
            .single();

        if (error && error.code !== 'PGRST116') {
            throw error;
        }

        return data;
    }

    _buildTimeline(registration) {
        const timeline = [];

        const hasBusinessRegistration = registration.customer_profile_sid && registration.a2p_trust_product_sid;

        timeline.push({
            step: 'business_registration',
            label: 'Business Registration',
            status: hasBusinessRegistration ? 'completed' : 'pending',
            completed_at: registration.submitted_at,
            description: 'Submit business information to Twilio Trust Hub'
        });

        timeline.push({
            step: 'brand_review',
            label: 'Brand Review',
            status: registration.trust_hub_brand_status === 'twilio-approved' ? 'completed' :
                    registration.trust_hub_brand_status === 'in-review' ? 'in_progress' :
                    registration.trust_hub_brand_status === 'twilio-rejected' ? 'failed' : 'pending',
            completed_at: registration.approved_at,
            description: 'Twilio reviews business information (2-3 business days)',
            failure_reason: registration.trust_hub_brand_failure_reason
        });

        timeline.push({
            step: 'campaign_submission',
            label: 'Campaign Submission',
            status: registration.brand_registration_sid && registration.campaign_sid ? 'completed' : 'pending',
            completed_at: registration.campaign_sid ? registration.updated_at : null,
            description: 'Submit A2P campaign use case and sample messages'
        });

        timeline.push({
            step: 'campaign_review',
            label: 'Campaign Review',
            status: registration.campaign_status === 'verified' ? 'completed' :
                    registration.campaign_status === 'pending' ? 'in_progress' :
                    registration.campaign_status === 'failed' ? 'failed' : 'pending',
            completed_at: registration.campaign_status === 'verified' ? registration.approved_at : null,
            description: 'Carrier consortium reviews campaign (3-7 business days)',
            failure_reason: registration.campaign_failure_reason
        });

        timeline.push({
            step: 'ready',
            label: 'Ready to Send',
            status: registration.texting_enabled ? 'completed' : 'pending',
            completed_at: registration.texting_enabled ? registration.approved_at : null,
            description: 'Messaging service ready for high-volume SMS'
        });

        return timeline;
    }

    _getNextSteps(registration) {
        const hasBusinessRegistration = registration.customer_profile_sid && registration.a2p_trust_product_sid;

        if (!hasBusinessRegistration) {
            return {
                action: 'register_business',
                message: 'Complete business registration form',
                description: 'Provide business name, EIN, address, and website to create Trust Hub profile'
            };
        }

        if (registration.trust_hub_brand_status === 'pending' || registration.trust_hub_brand_status === 'in-review') {
            return {
                action: 'wait_brand_approval',
                message: 'Waiting for brand approval',
                description: 'Twilio is reviewing your business information. This typically takes 2-3 business days.',
                estimated_completion: '2-3 business days'
            };
        }

        if (registration.trust_hub_brand_status === 'twilio-rejected') {
            return {
                action: 'fix_brand_rejection',
                message: 'Business registration rejected',
                description: registration.trust_hub_brand_failure_reason || 'Please contact support to resolve issues',
                failure_reason: registration.trust_hub_brand_failure_reason
            };
        }

        if (!registration.campaign_sid && registration.trust_hub_brand_status === 'twilio-approved') {
            return {
                action: 'submit_campaign',
                message: 'Submit A2P campaign',
                description: 'Provide use case, sample messages, and opt-in method to register your campaign'
            };
        }

        if (registration.campaign_status === 'pending') {
            return {
                action: 'wait_campaign_approval',
                message: 'Waiting for campaign approval',
                description: 'Carrier consortium is reviewing your campaign. This typically takes 3-7 business days.',
                estimated_completion: '3-7 business days'
            };
        }

        if (registration.campaign_status === 'failed' || registration.campaign_status === 'suspended') {
            return {
                action: 'fix_campaign_rejection',
                message: 'Campaign registration failed',
                description: registration.campaign_failure_reason || 'Please review campaign requirements and resubmit',
                failure_reason: registration.campaign_failure_reason
            };
        }

        if (registration.campaign_status === 'verified' && registration.texting_enabled) {
            return {
                action: 'ready',
                message: 'Ready to send SMS',
                description: 'Your messaging service is approved and ready for high-volume SMS sending',
                messaging_service_sid: registration.messaging_service_sid,
                throughput: `${registration.throughput_messages_per_second || 1} messages/second`
            };
        }

        return {
            action: 'unknown',
            message: 'Status unknown',
            description: 'Please contact support for assistance'
        };
    }

    async resubmitRegistration(organizationId) {
        logInfo('A2PRegistration', 'Re-submit registration requested', { organizationId });

        const { data: registration, error: fetchError } = await supabase
            .from('texting_a2p_registrations')
            .select('*')
            .eq('organization_id', organizationId)
            .single();

        if (fetchError || !registration) {
            throw new Error('No existing registration found');
        }

        const twilioClient = await getTwilioClientForOrganization(organizationId);
        let trustProductDeleted = !registration.a2p_trust_product_sid;
        let brandRegistrationDeleted = !registration.brand_registration_sid;

        // Delete Trust Product from Twilio if it exists
        if (registration.a2p_trust_product_sid) {
            try {
                logInfo('A2PRegistration', 'Deleting Trust Product from Twilio', {
                    sid: registration.a2p_trust_product_sid
                });
                await twilioClient.trusthub.v1
                    .trustProducts(registration.a2p_trust_product_sid)
                    .remove();
                logInfo('A2PRegistration', 'Trust Product deleted successfully');
                trustProductDeleted = true;
            } catch (error) {
                // 404 means already deleted - that's okay
                if (error.status === 404 || error.code === 20404) {
                    logInfo('A2PRegistration', 'Trust Product already deleted (404)', {
                        sid: registration.a2p_trust_product_sid
                    });
                    trustProductDeleted = true;
                } else {
                    logError('A2PRegistration', 'Failed to delete Trust Product from Twilio', {
                        sid: registration.a2p_trust_product_sid,
                        error: error.message,
                        status: error.status
                    });
                    throw new Error(`Failed to delete Trust Product: ${error.message}. Please try again or contact support.`);
                }
            }
        }

        // Delete Brand Registration from Twilio if it exists (using sub-account client)
        if (registration.brand_registration_sid) {
            try {
                logInfo('A2PRegistration', 'Deleting Brand Registration from Twilio', {
                    sid: registration.brand_registration_sid
                });
                await twilioClient.messaging.v1
                    .brandRegistrations(registration.brand_registration_sid)
                    .remove();
                logInfo('A2PRegistration', 'Brand Registration deleted successfully');
                brandRegistrationDeleted = true;
            } catch (error) {
                // 404 means already deleted - that's okay
                if (error.status === 404 || error.code === 20404) {
                    logInfo('A2PRegistration', 'Brand Registration already deleted (404)', {
                        sid: registration.brand_registration_sid
                    });
                    brandRegistrationDeleted = true;
                } else {
                    logError('A2PRegistration', 'Failed to delete Brand Registration from Twilio', {
                        sid: registration.brand_registration_sid,
                        error: error.message,
                        status: error.status
                    });
                    throw new Error(`Failed to delete Brand Registration: ${error.message}. Please try again or contact support.`);
                }
            }
        }

        // Only clear the database if both deletions were successful
        if (!trustProductDeleted || !brandRegistrationDeleted) {
            throw new Error('Cleanup incomplete. Please try again or contact support.');
        }

        // Clear the registration record in database but preserve business info for re-entry
        // Use 'draft' status so frontend knows this is a reset (not brand new)
        const { error: updateError } = await supabase
            .from('texting_a2p_registrations')
            .update({
                a2p_trust_product_sid: null,
                brand_registration_sid: null,
                campaign_sid: null,
                messaging_service_sid: null,
                trust_hub_brand_status: null,
                trust_hub_brand_failure_reason: null,
                campaign_status: null,
                campaign_failure_reason: null,
                overall_status: 'draft',
                texting_enabled: false
            })
            .eq('organization_id', organizationId);

        if (updateError) {
            logError('A2PRegistration', 'Failed to reset registration in database', {
                error: updateError.message
            });
            throw new Error('Failed to reset registration');
        }

        logInfo('A2PRegistration', 'Registration reset successfully, ready for re-submission', {
            organizationId
        });

        return {
            success: true,
            message: 'Registration has been reset. You can now re-submit your business information.'
        };
    }
}

export default new A2PRegistrationService();
