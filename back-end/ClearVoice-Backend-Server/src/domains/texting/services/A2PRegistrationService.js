import { createClient } from '@supabase/supabase-js';
import { getTwilioClientForOrganization } from '../../telephony/services/dids.js';
import { logInfo, logError, logWarn, logDebug } from '../../../shared/logger.js';
import TwilioMessagingService from './TwilioMessagingService.js';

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
                brandType = 'standard'
            } = businessInfo;

            if (!businessName || !ein || !address || !city || !state || !postalCode || !website || !vertical) {
                throw new Error('Missing required business information fields');
            }

            const existingRegistration = await this._getRegistration(organizationId);
            
            if (existingRegistration?.trust_hub_brand_sid) {
                logWarn('A2PRegistration', 'Business already registered', {
                    organizationId,
                    brandSid: existingRegistration.trust_hub_brand_sid
                });
                
                return {
                    success: true,
                    brandSid: existingRegistration.trust_hub_brand_sid,
                    status: existingRegistration.trust_hub_brand_status,
                    message: 'Business already registered'
                };
            }

            const twilioClient = await getTwilioClientForOrganization(organizationId);

            const customerProfile = await twilioClient.trusthub.v1.customerProfiles.create({
                friendlyName: `${businessName} - Business Profile`,
                email: businessInfo.email || 'compliance@example.com',
                policyId: 'RNaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
                statusCallback: `${process.env.BASE_URL}/webhooks/twilio/trusthub/status`
            });

            logDebug('A2PRegistration', 'Customer profile created', {
                profileSid: customerProfile.sid
            });

            const endUserType = brandType === 'sole_proprietor' ? 'sole_proprietor' : 'business';
            
            const endUser = await twilioClient.trusthub.v1.endUsers.create({
                friendlyName: businessName,
                type: endUserType,
                attributes: {
                    business_name: businessName,
                    business_identity: ein,
                    business_industry: vertical,
                    website_url: website,
                    business_regions_of_operation: country,
                    ...(businessInfo.phoneNumber && { phone_number: businessInfo.phoneNumber })
                }
            });

            logDebug('A2PRegistration', 'End user created', {
                endUserSid: endUser.sid
            });

            const address_creation = await twilioClient.trusthub.v1.addresses.create({
                friendlyName: `${businessName} Business Address`,
                street: address,
                city,
                region: state,
                postalCode,
                isoCountry: country
            });

            logDebug('A2PRegistration', 'Address created', {
                addressSid: address_creation.sid
            });

            await twilioClient.trusthub.v1
                .customerProfiles(customerProfile.sid)
                .customerProfilesEntityAssignments
                .create({
                    objectSid: endUser.sid
                });

            await twilioClient.trusthub.v1
                .customerProfiles(customerProfile.sid)
                .customerProfilesEntityAssignments
                .create({
                    objectSid: address_creation.sid
                });

            const submittedProfile = await twilioClient.trusthub.v1
                .customerProfiles(customerProfile.sid)
                .update({ status: 'pending-review' });

            logInfo('A2PRegistration', 'Business profile submitted to Twilio', {
                profileSid: submittedProfile.sid,
                status: submittedProfile.status
            });

            const { data: registration, error: dbError } = await supabase
                .from('texting_a2p_registrations')
                .upsert({
                    organization_id: organizationId,
                    trust_hub_business_name: businessName,
                    trust_hub_brand_sid: customerProfile.sid,
                    trust_hub_brand_status: 'pending',
                    trust_hub_ein: ein,
                    trust_hub_website: website,
                    trust_hub_vertical: vertical,
                    trust_hub_brand_type: brandType,
                    overall_status: 'brand_submitted',
                    brand_submitted_at: new Date().toISOString()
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
                brandSid: customerProfile.sid
            });

            return {
                success: true,
                brandSid: customerProfile.sid,
                status: 'pending',
                message: 'Business profile submitted to Twilio for review (2-3 business days)',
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
                optInKeywords = ['START', 'YES', 'SUBSCRIBE'],
                optOutKeywords = ['STOP', 'END', 'QUIT', 'UNSUBSCRIBE'],
                helpKeywords = ['HELP', 'INFO'],
                helpMessage = 'Reply HELP for assistance or STOP to opt out.',
                stopMessage = 'You have been unsubscribed. Reply START to opt back in.'
            } = campaignInfo;

            if (!useCase || !description || !sampleMessages || sampleMessages.length < 1) {
                throw new Error('Missing required campaign information fields');
            }

            if (sampleMessages.length < 3) {
                logWarn('A2PRegistration', 'Less than 3 sample messages provided', {
                    count: sampleMessages.length
                });
            }

            const registration = await this._getRegistration(organizationId);

            if (!registration) {
                throw new Error('No A2P registration found. Please register business first.');
            }

            if (!registration.trust_hub_brand_sid) {
                throw new Error('Business registration not complete. Please register business first.');
            }

            if (registration.trust_hub_brand_status !== 'twilio-approved' && registration.trust_hub_brand_status !== 'in-review') {
                throw new Error(`Business brand must be approved first. Current status: ${registration.trust_hub_brand_status}`);
            }

            const twilioClient = await getTwilioClientForOrganization(organizationId);

            const useCaseMap = {
                'marketing': '2FA',
                'account_notifications': 'ACCOUNT_NOTIFICATION',
                'customer_care': 'CUSTOMER_CARE',
                'delivery_notifications': 'DELIVERY_NOTIFICATION',
                'fraud_alerts': 'FRAUD_ALERT',
                'higher_education': 'HIGHER_EDUCATION',
                'polling_voting': 'POLLING_VOTING',
                'public_service_announcement': 'PUBLIC_SERVICE_ANNOUNCEMENT',
                'security_alert': 'SECURITY_ALERT',
                'two_factor_authentication': '2FA'
            };

            const twilioUseCase = useCaseMap[useCase] || 'MIXED';

            const brandRegistration = await twilioClient.messaging.v1.a2p.brandRegistrations.create({
                customerProfileBundleSid: registration.trust_hub_brand_sid,
                a2pProfileBundleSid: registration.trust_hub_brand_sid,
                brandType: registration.trust_hub_brand_type || 'STANDARD',
                mock: process.env.NODE_ENV === 'development'
            });

            logDebug('A2PRegistration', 'Brand registration created', {
                brandSid: brandRegistration.sid
            });

            const messagingService = await TwilioMessagingService.createMessagingService(
                organizationId,
                `${registration.trust_hub_business_name} - SMS Service`
            );

            logDebug('A2PRegistration', 'Messaging service created', {
                serviceSid: messagingService.serviceSid
            });

            const campaign = await twilioClient.messaging.v1.services(messagingService.serviceSid)
                .usAppToPerson
                .create({
                    brandRegistrationSid: brandRegistration.sid,
                    description,
                    messageFlow: description,
                    messageSamples: sampleMessages,
                    usAppToPersonUsecase: twilioUseCase,
                    hasEmbeddedLinks: sampleMessages.some(msg => msg.includes('http')),
                    hasEmbeddedPhone: sampleMessages.some(msg => /\d{3}[-.\s]?\d{3}[-.\s]?\d{4}/.test(msg)),
                    optInMessage: optInMethod,
                    optInKeywords: optInKeywords.join(','),
                    optOutMessage: stopMessage,
                    optOutKeywords: optOutKeywords.join(','),
                    helpMessage,
                    helpKeywords: helpKeywords.join(',')
                });

            logInfo('A2PRegistration', 'A2P campaign submitted', {
                campaignSid: campaign.sid,
                status: campaign.campaignStatus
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
                    campaign_stop_message: stopMessage,
                    messaging_service_sid: messagingService.serviceSid,
                    messaging_service_name: messagingService.friendlyName,
                    overall_status: 'campaign_submitted',
                    campaign_submitted_at: new Date().toISOString()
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
                campaignSid: campaign.sid,
                messagingServiceSid: messagingService.serviceSid,
                status: 'pending',
                message: 'A2P campaign submitted for review (3-7 business days)',
                registration: updatedRegistration
            };

        } catch (error) {
            logError('A2PRegistration', 'Campaign submission failed', {
                error: error.message,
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
            const updates = {};

            if (registration.trust_hub_brand_sid) {
                const profile = await twilioClient.trusthub.v1
                    .customerProfiles(registration.trust_hub_brand_sid)
                    .fetch();

                const statusMap = {
                    'draft': 'pending',
                    'pending-review': 'in-review',
                    'in-review': 'in-review',
                    'twilio-approved': 'twilio-approved',
                    'twilio-rejected': 'twilio-rejected'
                };

                const newStatus = statusMap[profile.status] || profile.status;

                if (newStatus !== registration.trust_hub_brand_status) {
                    updates.trust_hub_brand_status = newStatus;
                    
                    if (newStatus === 'twilio-approved') {
                        updates.brand_approved_at = new Date().toISOString();
                    } else if (newStatus === 'twilio-rejected') {
                        updates.trust_hub_brand_failure_reason = profile.failureReason || 'Unknown';
                    }
                }
            }

            if (registration.campaign_sid) {
                const campaignStatus = await twilioClient.messaging.v1
                    .services(registration.messaging_service_sid)
                    .usAppToPerson
                    .list({ limit: 1 });

                if (campaignStatus && campaignStatus.length > 0) {
                    const campaign = campaignStatus[0];
                    
                    if (campaign.campaignStatus !== registration.campaign_status) {
                        updates.campaign_status = campaign.campaignStatus;

                        if (campaign.campaignStatus === 'verified') {
                            updates.overall_status = 'approved';
                            updates.texting_enabled = true;
                            updates.campaign_approved_at = new Date().toISOString();

                            if (campaign.messageThroughput) {
                                updates.throughput_messages_per_second = campaign.messageThroughput;
                            }
                        } else if (campaign.campaignStatus === 'failed' || campaign.campaignStatus === 'suspended') {
                            updates.overall_status = 'campaign_failed';
                        }
                    }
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

        timeline.push({
            step: 'business_registration',
            label: 'Business Registration',
            status: registration.trust_hub_brand_sid ? 'completed' : 'pending',
            completed_at: registration.brand_submitted_at,
            description: 'Submit business information to Twilio Trust Hub'
        });

        timeline.push({
            step: 'brand_review',
            label: 'Brand Review',
            status: registration.trust_hub_brand_status === 'twilio-approved' ? 'completed' :
                    registration.trust_hub_brand_status === 'in-review' ? 'in_progress' :
                    registration.trust_hub_brand_status === 'twilio-rejected' ? 'failed' : 'pending',
            completed_at: registration.brand_approved_at,
            description: 'Twilio reviews business information (2-3 business days)',
            failure_reason: registration.trust_hub_brand_failure_reason
        });

        timeline.push({
            step: 'campaign_submission',
            label: 'Campaign Submission',
            status: registration.campaign_sid ? 'completed' : 'pending',
            completed_at: registration.campaign_submitted_at,
            description: 'Submit A2P campaign use case and sample messages'
        });

        timeline.push({
            step: 'campaign_review',
            label: 'Campaign Review',
            status: registration.campaign_status === 'verified' ? 'completed' :
                    registration.campaign_status === 'pending' ? 'in_progress' :
                    registration.campaign_status === 'failed' ? 'failed' : 'pending',
            completed_at: registration.campaign_approved_at,
            description: 'Carrier consortium reviews campaign (3-7 business days)'
        });

        timeline.push({
            step: 'ready',
            label: 'Ready to Send',
            status: registration.texting_enabled ? 'completed' : 'pending',
            completed_at: registration.campaign_approved_at,
            description: 'Messaging service ready for high-volume SMS'
        });

        return timeline;
    }

    _getNextSteps(registration) {
        if (!registration.trust_hub_brand_sid) {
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
                description: 'Please review campaign requirements and resubmit'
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
}

export default new A2PRegistrationService();
