import { createClient } from '@supabase/supabase-js';
import LegalValidationService from './LegalValidationService.js';
import PhoneBookService from '../../telephony/services/PhoneBookService.js';
import RBACService from '../../organizations/services/RBACService.js';
import IndustryTemplateService from '../../organizations/services/IndustryTemplateService.js';
import OrganizationService from '../../organizations/services/OrganizationService.js';
import OrganizationAdminService from '../../organizations/services/OrganizationAdminService.js';
import SubscriptionService from '../../billing/services/SubscriptionService.js';
import EmailService from '../../notifications/services/EmailService.js';
import BusinessIntelligenceService from '../../organizations/services/BusinessIntelligenceService.js';
import { logInfo, logError, logWarn, logDebug } from '../../../../logger.js';
import {
    onboardingIntelligenceLog,
    businessIntelligenceStepLog,
    businessIntelligenceErrorLog
} from '../../../shared/logging-config.js';

/**
 * LegalOnboardingService - Specialized onboarding service for law firms
 * 
 * Handles legal practice-specific onboarding workflows including:
 * - Legal practice data collection (practice areas, bar admissions, jurisdictions)
 * - Attorney verification and credentials tracking
 * - Malpractice insurance and compliance requirements
 * - Legal document template setup
 * - Conflict checking system initialization
 * - Legal-specific phone book entries
 * - Client intake workflow configuration
 * - Court deadline management setup
 */
class LegalOnboardingService {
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
        
        // Break circular dependency by using core services directly
        this.organizationService = new OrganizationService();
        this.organizationAdminService = new OrganizationAdminService();
        this.subscriptionService = SubscriptionService;
        this.emailService = new EmailService();
        this.businessIntelligenceService = new BusinessIntelligenceService();
        
        this.legalValidationService = new LegalValidationService();
        this.phoneBookService = PhoneBookService;
        this.rbacService = new RBACService();
        this.industryTemplateService = new IndustryTemplateService();
    }

    /**
     * Create law firm organization with specialized legal workflows
     * @param {string} userId - User ID
     * @param {Object} legalOrganizationData - Legal organization data
     * @returns {Promise<Object>} Created organization with legal configurations
     */
    async createLegalOrganization(userId, legalOrganizationData) {
        try {
            logInfo('LegalOnboardingService', 'Creating law firm organization', { userId, firmName: legalOrganizationData.name });

            // Comprehensive legal validation using specialized service
            const validationResult = await this.legalValidationService.validateLawFirmOnboardingData(legalOrganizationData);
            if (!validationResult.isValid) {
                throw new Error(`Legal validation failed: ${validationResult.errors.join(', ')}`);
            }

            // Log validation warnings if any
            if (validationResult.warnings?.length > 0) {
                logWarn('LegalOnboardingService', 'Legal validation warnings detected', {
                    warnings: validationResult.warnings,
                    complianceScore: validationResult.compliance_score
                });
            }

            // Extract legal-specific data
            const {
                legal_practice_data = {},
                attorney_credentials = [],
                compliance_requirements = {},
                practice_configuration = {},
                client_intake_config = {},
                ...baseOrganizationData
            } = legalOrganizationData;

            // Ensure law firm industry
            baseOrganizationData.industry = 'law_firm';

            // Create base organization using core services directly
            const organizationResult = await this.createLegalBaseOrganization(
                userId,
                baseOrganizationData
            );

            logInfo('LegalOnboardingService', 'Base organization created, starting legal configuration', {
                organizationId: organizationResult.organization.id
            });

            // Apply legal-specific configurations
            const legalConfigurations = await this.setupLegalConfigurations(
                organizationResult.organization.id,
                userId,
                {
                    legal_practice_data,
                    attorney_credentials,
                    compliance_requirements,
                    practice_configuration,
                    client_intake_config
                }
            );

            // Set up legal phone book entries
            const phoneBookResult = await this.setupLegalPhoneBook(
                organizationResult.organization.id,
                userId,
                practice_configuration.phone_book_entries || []
            );

            // Initialize legal compliance tracking
            const complianceResult = await this.initializeLegalCompliance(
                organizationResult.organization.id,
                userId,
                compliance_requirements
            );

            // Set up conflict checking system
            const conflictCheckingResult = await this.initializeConflictChecking(
                organizationResult.organization.id,
                userId,
                practice_configuration.conflict_checking || {}
            );

            // Set up court deadline management
            const deadlineManagementResult = await this.initializeDeadlineManagement(
                organizationResult.organization.id,
                userId,
                practice_configuration.deadline_management || {}
            );

            // Log comprehensive legal onboarding completion
            await this.rbacService.logSystemUserAction(
                userId,
                'legal_organization_created',
                'organization',
                organizationResult.organization.id,
                {
                    firm_name: baseOrganizationData.name,
                    practice_areas: legal_practice_data.practice_areas || [],
                    attorney_count: attorney_credentials.length,
                    compliance_features_enabled: Object.keys(compliance_requirements).length,
                    phone_book_entries_created: phoneBookResult.entriesCreated || 0,
                    legal_configurations_applied: Object.keys(legalConfigurations).length
                }
            );

            logInfo('LegalOnboardingService', 'Legal organization creation completed successfully', {
                organizationId: organizationResult.organization.id,
                firmName: baseOrganizationData.name,
                practiceAreas: legal_practice_data.practice_areas?.length || 0,
                attorneyCount: attorney_credentials.length
            });

            return {
                ...organizationResult,
                legal_configurations: legalConfigurations,
                phone_book_setup: phoneBookResult,
                compliance_setup: complianceResult,
                conflict_checking_setup: conflictCheckingResult,
                deadline_management_setup: deadlineManagementResult
            };

        } catch (error) {
            logError('LegalOnboardingService', 'Error creating legal organization', {
                userId,
                error: error.message
            });
            
            // Log the failed attempt with legal context
            await this.rbacService.logSystemUserAction(
                userId,
                'legal_organization_creation_failed',
                'organization',
                null,
                {
                    error: error.message,
                    legal_organization_data: legalOrganizationData
                }
            );

            throw error;
        }
    }

    /**
     * Create legal base organization using core services (breaks circular dependency)
     * @param {string} userId - User ID
     * @param {Object} organizationData - Organization data
     * @returns {Promise<Object>} Created organization result
     */
    async createLegalBaseOrganization(userId, organizationData) {
        try {
            logInfo('LegalOnboardingService', 'Creating legal base organization', { userId, firmName: organizationData.name });

            // Validate user exists and is active
            const { data: user, error: userError } = await this.supabase
                .from('users')
                .select('id, email, full_name, status, onboarding_status, has_completed_onboarding')
                .eq('id', userId)
                .single();

            if (userError || !user) {
                throw new Error('User not found');
            }

            if (user.status !== 'active' && user.status !== 'pending_verification') {
                throw new Error('User account is not active');
            }

            // Check for active subscriptions
            const activeSubscriptions = await this.subscriptionService.getUserSubscriptions(userId, 'active');
            if (!activeSubscriptions || activeSubscriptions.length === 0) {
                throw new Error('User must have an active subscription to create an organization');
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

            // Create the organization
            const { data: organization, error: createError } = await this.supabase
                .from('organizations')
                .insert({
                    name,
                    organization_type: type,
                    industry: 'law_firm', // Ensure law firm industry
                    company_size,
                    annual_revenue,
                    website_url,
                    headquarters_location,
                    target_market,
                    company_description: company_description || null,
                    status: 'pending_approval',
                    owner_user_id: userId
                })
                .select()
                .single();

            if (createError) {
                throw new Error(`Failed to create organization: ${createError.message}`);
            }

            // Set up industry template roles
            try {
                await this.industryTemplateService.applyIndustryTemplate(organization.id, 'law_firm');
                logInfo('LegalOnboardingService', 'Applied law firm industry template', { organizationId: organization.id });
            } catch (templateError) {
                logWarn('LegalOnboardingService', 'Failed to apply industry template', { error: templateError.message });
            }

            // Setup RBAC system for new organization
            const adminAssignment = await this.organizationService.setupOrganizationRBAC(
                organization.id,
                userId,
                { enableVoicemail: false, voicemailAreaCode: null }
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

            // Create profiles if provided
            let customerProfileResult = null;
            if (Object.keys(customer_profile).length > 0) {
                const { data: customerProfile, error: customerError } = await this.supabase
                    .from('organization_customer_profiles')
                    .insert({
                        organization_id: organization.id,
                        ...customer_profile
                    })
                    .select()
                    .single();

                if (!customerError) {
                    customerProfileResult = customerProfile;
                }
            }

            let marketingProfileResult = null;
            if (Object.keys(marketing_profile).length > 0) {
                const { data: marketingProfile, error: marketingError } = await this.supabase
                    .from('organization_marketing_profiles')
                    .insert({
                        organization_id: organization.id,
                        ...marketing_profile
                    })
                    .select()
                    .single();

                if (!marketingError) {
                    marketingProfileResult = marketingProfile;
                }
            }

            return {
                organization,
                admin_assignment: adminAssignment,
                subscriptions: activeSubscriptions,
                customer_profile: customerProfileResult,
                marketing_profile: marketingProfileResult,
                template_applied: true,
                user_profile: {
                    id: user.id,
                    email: user.email,
                    full_name: user.full_name
                }
            };

        } catch (error) {
            logError('LegalOnboardingService', 'Error creating legal base organization', {
                userId,
                error: error.message
            });
            throw error;
        }
    }

    /**
     * Set up legal-specific configurations for the organization
     * @param {string} organizationId - Organization ID
     * @param {string} userId - User ID
     * @param {Object} legalData - Legal configuration data
     * @returns {Promise<Object>} Legal configuration results
     */
    async setupLegalConfigurations(organizationId, userId, legalData) {
        try {
            logInfo('LegalOnboardingService', 'Setting up legal configurations', { organizationId });

            const configurations = {};

            // Set up practice areas configuration
            if (legalData.legal_practice_data?.practice_areas) {
                configurations.practice_areas = await this.configurePracticeAreas(
                    organizationId,
                    legalData.legal_practice_data.practice_areas,
                    userId
                );
            }

            // Set up attorney credentials tracking
            if (legalData.attorney_credentials?.length > 0) {
                configurations.attorney_credentials = await this.setupAttorneyCredentials(
                    organizationId,
                    legalData.attorney_credentials,
                    userId
                );
            }

            // Set up legal document templates
            configurations.document_templates = await this.setupLegalDocumentTemplates(
                organizationId,
                legalData.practice_configuration?.document_templates || [],
                userId
            );

            // Set up client intake workflows
            if (legalData.client_intake_config) {
                configurations.client_intake = await this.setupClientIntakeWorkflows(
                    organizationId,
                    legalData.client_intake_config,
                    userId
                );
            }

            return configurations;

        } catch (error) {
            logError('LegalOnboardingService', 'Error setting up legal configurations', {
                organizationId,
                error: error.message
            });
            throw error;
        }
    }

    /**
     * Configure practice areas for the law firm
     * @param {string} organizationId - Organization ID
     * @param {Array} practiceAreas - Selected practice areas
     * @param {string} userId - User ID
     * @returns {Promise<Object>} Practice areas configuration result
     */
    async configurePracticeAreas(organizationId, practiceAreas, userId) {
        try {
            logInfo('LegalOnboardingService', 'Configuring practice areas', {
                organizationId,
                practiceAreas: practiceAreas.length
            });

            // Store practice areas in organization metadata
            const { data: updatedOrg, error: updateError } = await this.supabase
                .from('organizations')
                .update({
                    metadata: {
                        legal_practice_areas: practiceAreas,
                        practice_areas_configured_at: new Date().toISOString(),
                        practice_areas_configured_by: userId
                    }
                })
                .eq('id', organizationId)
                .select()
                .single();

            if (updateError) {
                throw new Error(`Failed to configure practice areas: ${updateError.message}`);
            }

            // Create legal-specific prompts based on practice areas
            const practiceAreaPrompts = this.generatePracticeAreaPrompts(practiceAreas);
            
            // Store practice area prompts
            const { error: promptError } = await this.supabase
                .from('organization_prompts')
                .insert({
                    organization_id: organizationId,
                    prompt_type: 'legal_practice_areas',
                    prompt_content: practiceAreaPrompts,
                    is_active: true,
                    created_by: userId,
                    metadata: {
                        practice_areas: practiceAreas,
                        prompt_type: 'legal_intake_specialization'
                    }
                });

            if (promptError) {
                logWarn('LegalOnboardingService', 'Failed to create practice area prompts', {
                    error: promptError.message
                });
            }

            return {
                success: true,
                practice_areas: practiceAreas,
                prompts_created: !promptError
            };

        } catch (error) {
            logError('LegalOnboardingService', 'Error configuring practice areas', {
                organizationId,
                error: error.message
            });
            throw error;
        }
    }

    /**
     * Set up attorney credentials tracking
     * @param {string} organizationId - Organization ID
     * @param {Array} attorneyCredentials - Attorney credentials data
     * @param {string} userId - User ID
     * @returns {Promise<Object>} Attorney credentials setup result
     */
    async setupAttorneyCredentials(organizationId, attorneyCredentials, userId) {
        try {
            logInfo('LegalOnboardingService', 'Setting up attorney credentials tracking', {
                organizationId,
                attorneyCount: attorneyCredentials.length
            });

            const processedCredentials = [];
            const errors = [];

            for (const credential of attorneyCredentials) {
                try {
                    const validation = this.validateAttorneyCredential(credential);
                    if (!validation.isValid) {
                        errors.push({
                            attorney: credential.attorney_name || 'Unknown',
                            errors: validation.errors
                        });
                        continue;
                    }

                    // Store attorney credential data
                    const { data: storedCredential, error: credentialError } = await this.supabase
                        .from('organization_business_intelligence')
                        .insert({
                            organization_id: organizationId,
                            intelligence_type: 'attorney_credentials',
                            intelligence_data: {
                                attorney_name: credential.attorney_name,
                                bar_number: credential.bar_number,
                                bar_state: credential.bar_state,
                                admission_date: credential.admission_date,
                                practice_areas: credential.practice_areas || [],
                                malpractice_insurance: credential.malpractice_insurance || {},
                                continuing_education_status: credential.continuing_education_status || {},
                                specializations: credential.specializations || [],
                                court_admissions: credential.court_admissions || []
                            },
                            confidence_score: 100, // Manual entry, high confidence
                            source: 'onboarding_manual_entry',
                            created_by: userId,
                            metadata: {
                                data_type: 'attorney_credentials',
                                verification_required: true,
                                compliance_tracking: true
                            }
                        })
                        .select()
                        .single();

                    if (credentialError) {
                        errors.push({
                            attorney: credential.attorney_name,
                            error: credentialError.message
                        });
                    } else {
                        processedCredentials.push(storedCredential);
                    }

                } catch (credentialProcessError) {
                    errors.push({
                        attorney: credential.attorney_name || 'Unknown',
                        error: credentialProcessError.message
                    });
                }
            }

            return {
                success: true,
                credentials_processed: processedCredentials.length,
                total_submitted: attorneyCredentials.length,
                errors: errors,
                credentials: processedCredentials
            };

        } catch (error) {
            logError('LegalOnboardingService', 'Error setting up attorney credentials', {
                organizationId,
                error: error.message
            });
            throw error;
        }
    }

    /**
     * Initialize legal compliance tracking
     * @param {string} organizationId - Organization ID
     * @param {string} userId - User ID
     * @param {Object} complianceRequirements - Compliance requirements configuration
     * @returns {Promise<Object>} Compliance setup result
     */
    async initializeLegalCompliance(organizationId, userId, complianceRequirements) {
        try {
            logInfo('LegalOnboardingService', 'Initializing legal compliance tracking', { organizationId });

            const complianceSetup = {
                features_enabled: [],
                tracking_initialized: [],
                notifications_configured: []
            };

            // Set up malpractice insurance tracking
            if (complianceRequirements.malpractice_insurance_tracking) {
                const { error: insuranceError } = await this.supabase
                    .from('organization_business_intelligence')
                    .insert({
                        organization_id: organizationId,
                        intelligence_type: 'legal_compliance',
                        intelligence_data: {
                            compliance_type: 'malpractice_insurance',
                            tracking_enabled: true,
                            requirements: complianceRequirements.malpractice_insurance_tracking,
                            monitoring_frequency: 'monthly',
                            renewal_notifications: true
                        },
                        confidence_score: 100,
                        source: 'onboarding_configuration',
                        created_by: userId,
                        metadata: {
                            compliance_category: 'insurance',
                            auto_monitoring: true
                        }
                    });

                if (!insuranceError) {
                    complianceSetup.features_enabled.push('malpractice_insurance_tracking');
                }
            }

            // Set up continuing education tracking
            if (complianceRequirements.continuing_education_tracking) {
                const { error: educationError } = await this.supabase
                    .from('organization_business_intelligence')
                    .insert({
                        organization_id: organizationId,
                        intelligence_type: 'legal_compliance',
                        intelligence_data: {
                            compliance_type: 'continuing_education',
                            tracking_enabled: true,
                            requirements: complianceRequirements.continuing_education_tracking,
                            monitoring_frequency: 'quarterly',
                            deadline_notifications: true
                        },
                        confidence_score: 100,
                        source: 'onboarding_configuration',
                        created_by: userId,
                        metadata: {
                            compliance_category: 'education',
                            auto_monitoring: true
                        }
                    });

                if (!educationError) {
                    complianceSetup.features_enabled.push('continuing_education_tracking');
                }
            }

            // Set up trust account management compliance
            if (complianceRequirements.trust_account_management) {
                const { error: trustError } = await this.supabase
                    .from('organization_business_intelligence')
                    .insert({
                        organization_id: organizationId,
                        intelligence_type: 'legal_compliance',
                        intelligence_data: {
                            compliance_type: 'trust_account_management',
                            tracking_enabled: true,
                            requirements: complianceRequirements.trust_account_management,
                            monitoring_frequency: 'monthly',
                            audit_notifications: true
                        },
                        confidence_score: 100,
                        source: 'onboarding_configuration',
                        created_by: userId,
                        metadata: {
                            compliance_category: 'financial',
                            audit_required: true
                        }
                    });

                if (!trustError) {
                    complianceSetup.features_enabled.push('trust_account_management');
                }
            }

            // Set up document retention policies
            if (complianceRequirements.document_retention_policies) {
                const { error: retentionError } = await this.supabase
                    .from('organization_business_intelligence')
                    .insert({
                        organization_id: organizationId,
                        intelligence_type: 'legal_compliance',
                        intelligence_data: {
                            compliance_type: 'document_retention',
                            tracking_enabled: true,
                            requirements: complianceRequirements.document_retention_policies,
                            monitoring_frequency: 'annually',
                            retention_notifications: true
                        },
                        confidence_score: 100,
                        source: 'onboarding_configuration',
                        created_by: userId,
                        metadata: {
                            compliance_category: 'documentation',
                            auto_cleanup: false
                        }
                    });

                if (!retentionError) {
                    complianceSetup.features_enabled.push('document_retention_policies');
                }
            }

            return {
                success: true,
                legal_compliance_setup: complianceSetup,
                legal_configurations_applied: true
            };

        } catch (error) {
            logError('LegalOnboardingService', 'Error initializing legal compliance', {
                organizationId,
                error: error.message
            });
            throw error;
        }
    }

    /**
     * Set up legal-specific phone book entries
     * @param {string} organizationId - Organization ID
     * @param {string} userId - User ID
     * @param {Array} customEntries - Custom phone book entries
     * @returns {Promise<Object>} Phone book setup result
     */
    async setupLegalPhoneBook(organizationId, userId, customEntries = []) {
        try {
            logInfo('LegalOnboardingService', 'Setting up legal phone book entries', { organizationId });

            // Get the receptionist config for this organization
            const { data: receptionistConfig, error: configError } = await this.supabase
                .from('receptionist_configs')
                .select('id')
                .eq('organization_id', organizationId)
                .single();

            if (configError || !receptionistConfig) {
                logWarn('LegalOnboardingService', 'No receptionist config found, skipping phone book setup', {
                    organizationId
                });
                return { success: false, error: 'No receptionist configuration found' };
            }

            const receptionistId = receptionistConfig.id;

            // Create legal department categories
            const legalCategories = await this.createLegalPhoneBookCategories(organizationId, receptionistId, userId);

            // Default legal phone book entries
            const defaultLegalEntries = [
                {
                    name: 'Partner Office',
                    department: 'Partners',
                    phoneNumber: '+15551234567', // Placeholder - to be updated
                    title: 'Managing Partner',
                    transferMode: 'phone',
                    transferPriority: 10,
                    isEmergencyContact: true,
                    emergencyKeywords: ['urgent', 'emergency', 'partner', 'managing partner'],
                    notes: 'Direct line to managing partner for urgent matters'
                },
                {
                    name: 'Associate Attorney Team',
                    department: 'Associates',
                    phoneNumber: '+15551234568', // Placeholder - to be updated
                    title: 'Associate Attorneys',
                    transferMode: 'phone',
                    transferPriority: 8,
                    emergencyKeywords: ['associate', 'attorney', 'lawyer'],
                    notes: 'General line for associate attorneys'
                },
                {
                    name: 'Paralegal Team',
                    department: 'Paralegals',
                    phoneNumber: '+15551234569', // Placeholder - to be updated
                    title: 'Paralegal Staff',
                    transferMode: 'phone',
                    transferPriority: 7,
                    emergencyKeywords: ['paralegal', 'legal assistant', 'document preparation'],
                    notes: 'Paralegal team for document preparation and case assistance'
                },
                {
                    name: 'Client Intake Team',
                    department: 'Intake',
                    phoneNumber: '+15551234570', // Placeholder - to be updated
                    title: 'Intake Specialists',
                    transferMode: 'phone',
                    transferPriority: 9,
                    emergencyKeywords: ['intake', 'new client', 'consultation', 'new case'],
                    notes: 'Specialized team for new client intake and consultations'
                },
                {
                    name: 'Legal Secretary',
                    department: 'Administration',
                    phoneNumber: '+15551234571', // Placeholder - to be updated
                    title: 'Legal Secretary',
                    transferMode: 'phone',
                    transferPriority: 6,
                    emergencyKeywords: ['secretary', 'scheduling', 'appointment'],
                    notes: 'Legal secretary for scheduling and administrative support'
                },
                {
                    name: 'Practice Manager',
                    department: 'Management',
                    phoneNumber: '+15551234572', // Placeholder - to be updated
                    title: 'Practice Manager',
                    transferMode: 'phone',
                    transferPriority: 8,
                    emergencyKeywords: ['manager', 'practice manager', 'billing', 'operations'],
                    notes: 'Practice manager for billing and operational matters'
                }
            ];

            // Combine default and custom entries
            const allEntries = [...defaultLegalEntries, ...customEntries];

            let entriesCreated = 0;
            const entryResults = [];

            for (const entry of allEntries) {
                try {
                    const entryData = {
                        ...entry,
                        receptionistConfigId: receptionistId
                    };

                    const result = await this.phoneBookService.createEntry(organizationId, entryData);
                    if (result.success) {
                        entriesCreated++;
                        entryResults.push(result.data);
                    } else {
                        logWarn('LegalOnboardingService', 'Failed to create phone book entry', {
                            entry: entry.name,
                            error: result.error
                        });
                    }
                } catch (entryError) {
                    logWarn('LegalOnboardingService', 'Error creating phone book entry', {
                        entry: entry.name,
                        error: entryError.message
                    });
                }
            }

            logInfo('LegalOnboardingService', 'Legal phone book setup completed', {
                organizationId,
                entriesCreated,
                totalEntries: allEntries.length
            });

            return {
                success: true,
                entriesCreated,
                totalEntries: allEntries.length,
                categories: legalCategories,
                entries: entryResults
            };

        } catch (error) {
            logError('LegalOnboardingService', 'Error setting up legal phone book', {
                organizationId,
                error: error.message
            });
            throw error;
        }
    }

    /**
     * Create legal department categories for phone book
     * @param {string} organizationId - Organization ID
     * @param {string} receptionistId - Receptionist ID
     * @param {string} userId - User ID
     * @returns {Promise<Array>} Created categories
     */
    async createLegalPhoneBookCategories(organizationId, receptionistId, userId) {
        try {
            const legalCategories = [
                {
                    name: 'Partners',
                    description: 'Senior partners and equity partners',
                    icon: 'user-tie',
                    color: '#1e40af',
                    displayOrder: 1
                },
                {
                    name: 'Associates',
                    description: 'Associate attorneys and junior lawyers',
                    icon: 'user-graduate',
                    color: '#7c3aed',
                    displayOrder: 2
                },
                {
                    name: 'Paralegals',
                    description: 'Paralegal staff and legal assistants',
                    icon: 'user-cog',
                    color: '#059669',
                    displayOrder: 3
                },
                {
                    name: 'Intake',
                    description: 'Client intake and consultation team',
                    icon: 'user-plus',
                    color: '#dc2626',
                    displayOrder: 4
                },
                {
                    name: 'Administration',
                    description: 'Administrative and support staff',
                    icon: 'users',
                    color: '#9333ea',
                    displayOrder: 5
                },
                {
                    name: 'Management',
                    description: 'Practice management and operations',
                    icon: 'user-shield',
                    color: '#ea580c',
                    displayOrder: 6
                }
            ];

            const createdCategories = [];

            for (const category of legalCategories) {
                const categoryData = {
                    ...category,
                    receptionistConfigId: receptionistId,
                    createdBy: userId
                };

                const result = await this.phoneBookService.createCategory(organizationId, categoryData);
                if (result.success) {
                    createdCategories.push(result.data);
                }
            }

            return createdCategories;

        } catch (error) {
            logError('LegalOnboardingService', 'Error creating legal phone book categories', {
                organizationId,
                error: error.message
            });
            throw error;
        }
    }

    /**
     * Initialize conflict checking system
     * @param {string} organizationId - Organization ID
     * @param {string} userId - User ID
     * @param {Object} conflictConfig - Conflict checking configuration
     * @returns {Promise<Object>} Conflict checking setup result
     */
    async initializeConflictChecking(organizationId, userId, conflictConfig) {
        try {
            logInfo('LegalOnboardingService', 'Initializing conflict checking system', { organizationId });

            const defaultConflictConfig = {
                enabled: true,
                check_frequency: 'per_case',
                notification_threshold: 'medium',
                auto_screening: true,
                manual_review_required: true,
                ...conflictConfig
            };

            // Store conflict checking configuration
            const { data: conflictSetup, error: conflictError } = await this.supabase
                .from('organization_business_intelligence')
                .insert({
                    organization_id: organizationId,
                    intelligence_type: 'legal_systems',
                    intelligence_data: {
                        system_type: 'conflict_checking',
                        configuration: defaultConflictConfig,
                        initialized_at: new Date().toISOString(),
                        status: 'active'
                    },
                    confidence_score: 100,
                    source: 'onboarding_configuration',
                    created_by: userId,
                    metadata: {
                        legal_system: 'conflict_checking',
                        compliance_required: true
                    }
                })
                .select()
                .single();

            if (conflictError) {
                throw new Error(`Failed to initialize conflict checking: ${conflictError.message}`);
            }

            return {
                success: true,
                conflict_checking_enabled: true,
                configuration: defaultConflictConfig,
                system_id: conflictSetup.id
            };

        } catch (error) {
            logError('LegalOnboardingService', 'Error initializing conflict checking', {
                organizationId,
                error: error.message
            });
            throw error;
        }
    }

    /**
     * Initialize court deadline management system
     * @param {string} organizationId - Organization ID
     * @param {string} userId - User ID
     * @param {Object} deadlineConfig - Deadline management configuration
     * @returns {Promise<Object>} Deadline management setup result
     */
    async initializeDeadlineManagement(organizationId, userId, deadlineConfig) {
        try {
            logInfo('LegalOnboardingService', 'Initializing court deadline management', { organizationId });

            const defaultDeadlineConfig = {
                enabled: true,
                notification_advance_days: [30, 14, 7, 3, 1],
                business_days_only: true,
                auto_calendar_integration: false,
                reminder_methods: ['email', 'notification'],
                ...deadlineConfig
            };

            // Store deadline management configuration
            const { data: deadlineSetup, error: deadlineError } = await this.supabase
                .from('organization_business_intelligence')
                .insert({
                    organization_id: organizationId,
                    intelligence_type: 'legal_systems',
                    intelligence_data: {
                        system_type: 'deadline_management',
                        configuration: defaultDeadlineConfig,
                        initialized_at: new Date().toISOString(),
                        status: 'active'
                    },
                    confidence_score: 100,
                    source: 'onboarding_configuration',
                    created_by: userId,
                    metadata: {
                        legal_system: 'deadline_management',
                        court_integration_ready: true
                    }
                })
                .select()
                .single();

            if (deadlineError) {
                throw new Error(`Failed to initialize deadline management: ${deadlineError.message}`);
            }

            return {
                success: true,
                deadline_management_enabled: true,
                configuration: defaultDeadlineConfig,
                system_id: deadlineSetup.id
            };

        } catch (error) {
            logError('LegalOnboardingService', 'Error initializing deadline management', {
                organizationId,
                error: error.message
            });
            throw error;
        }
    }

    /**
     * Set up legal document templates
     * @param {string} organizationId - Organization ID
     * @param {Array} documentTemplates - Document template configurations
     * @param {string} userId - User ID
     * @returns {Promise<Object>} Document templates setup result
     */
    async setupLegalDocumentTemplates(organizationId, documentTemplates, userId) {
        try {
            logInfo('LegalOnboardingService', 'Setting up legal document templates', { organizationId });

            // Default legal document templates
            const defaultTemplates = [
                {
                    template_name: 'Client Intake Form',
                    template_type: 'intake',
                    practice_areas: ['all'],
                    required_fields: ['client_name', 'matter_type', 'conflict_check', 'contact_information'],
                    compliance_tags: ['attorney_client_privilege', 'confidentiality']
                },
                {
                    template_name: 'Representation Agreement',
                    template_type: 'agreement',
                    practice_areas: ['all'],
                    required_fields: ['scope_of_representation', 'fee_structure', 'client_responsibilities'],
                    compliance_tags: ['fee_agreement', 'scope_limitation']
                },
                {
                    template_name: 'Conflict Check Request',
                    template_type: 'compliance',
                    practice_areas: ['all'],
                    required_fields: ['parties_involved', 'matter_description', 'opposing_counsel'],
                    compliance_tags: ['conflict_checking', 'ethical_compliance']
                },
                {
                    template_name: 'Court Filing Template',
                    template_type: 'filing',
                    practice_areas: ['litigation'],
                    required_fields: ['court_jurisdiction', 'case_number', 'filing_deadline'],
                    compliance_tags: ['court_deadline_tracking', 'filing_compliance']
                }
            ];

            // Combine default and custom templates
            const allTemplates = [...defaultTemplates, ...documentTemplates];

            // Store document templates configuration
            const { data: templatesSetup, error: templatesError } = await this.supabase
                .from('organization_business_intelligence')
                .insert({
                    organization_id: organizationId,
                    intelligence_type: 'legal_systems',
                    intelligence_data: {
                        system_type: 'document_templates',
                        templates: allTemplates,
                        configured_at: new Date().toISOString(),
                        status: 'active'
                    },
                    confidence_score: 100,
                    source: 'onboarding_configuration',
                    created_by: userId,
                    metadata: {
                        legal_system: 'document_management',
                        template_count: allTemplates.length
                    }
                })
                .select()
                .single();

            if (templatesError) {
                throw new Error(`Failed to setup document templates: ${templatesError.message}`);
            }

            return {
                success: true,
                templates_configured: allTemplates.length,
                default_templates: defaultTemplates.length,
                custom_templates: documentTemplates.length,
                system_id: templatesSetup.id
            };

        } catch (error) {
            logError('LegalOnboardingService', 'Error setting up legal document templates', {
                organizationId,
                error: error.message
            });
            throw error;
        }
    }

    /**
     * Set up client intake workflows
     * @param {string} organizationId - Organization ID
     * @param {Object} intakeConfig - Client intake configuration
     * @param {string} userId - User ID
     * @returns {Promise<Object>} Client intake setup result
     */
    async setupClientIntakeWorkflows(organizationId, intakeConfig, userId) {
        try {
            logInfo('LegalOnboardingService', 'Setting up client intake workflows', { organizationId });

            const defaultIntakeWorkflow = {
                steps: [
                    {
                        step: 'initial_contact',
                        description: 'Initial client contact and basic information gathering',
                        required_fields: ['client_name', 'contact_method', 'matter_type'],
                        estimated_duration: 5
                    },
                    {
                        step: 'conflict_check',
                        description: 'Conflict of interest screening',
                        required_fields: ['opposing_parties', 'related_parties', 'matter_details'],
                        estimated_duration: 10
                    },
                    {
                        step: 'consultation_scheduling',
                        description: 'Schedule initial consultation with attorney',
                        required_fields: ['preferred_times', 'consultation_type', 'assigned_attorney'],
                        estimated_duration: 5
                    },
                    {
                        step: 'document_collection',
                        description: 'Collect necessary documents and information',
                        required_fields: ['document_checklist', 'deadline_requirements'],
                        estimated_duration: 15
                    }
                ],
                automation_rules: {
                    auto_conflict_check: true,
                    auto_consultation_scheduling: false,
                    auto_document_requests: true,
                    priority_classification: true
                },
                ...intakeConfig
            };

            // Store intake workflow configuration
            const { data: intakeSetup, error: intakeError } = await this.supabase
                .from('organization_business_intelligence')
                .insert({
                    organization_id: organizationId,
                    intelligence_type: 'legal_systems',
                    intelligence_data: {
                        system_type: 'client_intake_workflow',
                        workflow: defaultIntakeWorkflow,
                        configured_at: new Date().toISOString(),
                        status: 'active'
                    },
                    confidence_score: 100,
                    source: 'onboarding_configuration',
                    created_by: userId,
                    metadata: {
                        legal_system: 'client_intake',
                        workflow_steps: defaultIntakeWorkflow.steps.length
                    }
                })
                .select()
                .single();

            if (intakeError) {
                throw new Error(`Failed to setup client intake workflow: ${intakeError.message}`);
            }

            return {
                success: true,
                workflow_configured: true,
                workflow_steps: defaultIntakeWorkflow.steps.length,
                automation_rules: defaultIntakeWorkflow.automation_rules,
                system_id: intakeSetup.id
            };

        } catch (error) {
            logError('LegalOnboardingService', 'Error setting up client intake workflows', {
                organizationId,
                error: error.message
            });
            throw error;
        }
    }

    /**
     * Generate AI prompts based on practice areas
     * @param {Array} practiceAreas - Selected practice areas
     * @returns {Object} Generated AI prompts
     */
    generatePracticeAreaPrompts(practiceAreas) {
        const basePrompt = "You are a law firm intake specialist. ";
        
        let specializedPrompt = basePrompt;
        
        if (practiceAreas.includes('personal_injury')) {
            specializedPrompt += "For personal injury cases, ask about the type of accident, injuries sustained, medical treatment received, and insurance information. ";
        }
        
        if (practiceAreas.includes('family_law')) {
            specializedPrompt += "For family law matters, ask about the type of family issue (divorce, custody, support), children involved, and any existing court orders. ";
        }
        
        if (practiceAreas.includes('criminal_defense')) {
            specializedPrompt += "For criminal matters, ask about charges, court dates, and whether the client is in custody. Handle with urgency and confidentiality. ";
        }
        
        if (practiceAreas.includes('corporate_law')) {
            specializedPrompt += "For business matters, ask about the company structure, transaction type, and deadlines involved. ";
        }

        specializedPrompt += "Always maintain attorney-client privilege, avoid giving legal advice, and ensure urgent matters are escalated immediately.";

        return {
            lead_qualification: specializedPrompt,
            objection_handling: "Address concerns about legal fees, case timelines, and success likelihood while emphasizing the firm's experience and the importance of proper legal representation. Never guarantee outcomes.",
            follow_up: "Create follow-up scripts maintaining attorney-client privilege: consultation scheduled, case evaluation completed, representation agreement, strategy discussion, and case updates.",
            emergency_handling: "For emergency legal matters, immediately escalate to available attorneys. Ask about deadlines, court dates, and custody issues that require immediate attention."
        };
    }

    /**
     * Validate legal organization data
     * @param {Object} legalOrganizationData - Legal organization data to validate
     * @returns {Object} Validation result
     */
    validateLegalOrganizationData(legalOrganizationData) {
        const errors = [];
        
        // Base validation
        if (!legalOrganizationData.name) {
            errors.push('Law firm name is required');
        }
        
        if (!legalOrganizationData.type) {
            errors.push('Organization type is required');
        }

        // Legal practice data validation
        const legalData = legalOrganizationData.legal_practice_data || {};
        
        if (legalData.practice_areas && !Array.isArray(legalData.practice_areas)) {
            errors.push('Practice areas must be an array');
        }
        
        if (legalData.primary_jurisdiction && typeof legalData.primary_jurisdiction !== 'string') {
            errors.push('Primary jurisdiction must be a string');
        }

        // Attorney credentials validation
        const credentials = legalOrganizationData.attorney_credentials || [];
        if (!Array.isArray(credentials)) {
            errors.push('Attorney credentials must be an array');
        } else {
            credentials.forEach((credential, index) => {
                const credentialValidation = this.validateAttorneyCredential(credential);
                if (!credentialValidation.isValid) {
                    errors.push(`Attorney credential ${index + 1}: ${credentialValidation.errors.join(', ')}`);
                }
            });
        }

        return {
            isValid: errors.length === 0,
            errors
        };
    }

    /**
     * Validate attorney credential data
     * @param {Object} credential - Attorney credential to validate
     * @returns {Object} Validation result
     */
    validateAttorneyCredential(credential) {
        const errors = [];

        if (!credential.attorney_name) {
            errors.push('Attorney name is required');
        }

        if (!credential.bar_number) {
            errors.push('Bar number is required');
        }

        if (!credential.bar_state) {
            errors.push('Bar state is required');
        }

        if (credential.admission_date && !/^\d{4}-\d{2}-\d{2}$/.test(credential.admission_date)) {
            errors.push('Admission date must be in YYYY-MM-DD format');
        }

        if (credential.practice_areas && !Array.isArray(credential.practice_areas)) {
            errors.push('Practice areas must be an array');
        }

        return {
            isValid: errors.length === 0,
            errors
        };
    }

    /**
     * Validate bar admission information
     * @param {Object} barAdmission - Bar admission data
     * @returns {Promise<Object>} Validation result with verification status
     */
    async validateBarAdmission(barAdmission) {
        try {
            logInfo('LegalOnboardingService', 'Validating bar admission', {
                barNumber: barAdmission.bar_number,
                state: barAdmission.bar_state
            });

            // Basic validation
            if (!barAdmission.bar_number || !barAdmission.bar_state) {
                return {
                    isValid: false,
                    error: 'Bar number and state are required'
                };
            }

            // Format validation
            if (!/^[A-Z0-9\-]{3,20}$/.test(barAdmission.bar_number)) {
                return {
                    isValid: false,
                    error: 'Invalid bar number format'
                };
            }

            // State validation (US states and territories)
            const validStates = [
                'AL', 'AK', 'AZ', 'AR', 'CA', 'CO', 'CT', 'DE', 'FL', 'GA',
                'HI', 'ID', 'IL', 'IN', 'IA', 'KS', 'KY', 'LA', 'ME', 'MD',
                'MA', 'MI', 'MN', 'MS', 'MO', 'MT', 'NE', 'NV', 'NH', 'NJ',
                'NM', 'NY', 'NC', 'ND', 'OH', 'OK', 'OR', 'PA', 'RI', 'SC',
                'SD', 'TN', 'TX', 'UT', 'VT', 'VA', 'WA', 'WV', 'WI', 'WY',
                'DC', 'PR', 'VI', 'GU', 'AS', 'MP'
            ];

            if (!validStates.includes(barAdmission.bar_state.toUpperCase())) {
                return {
                    isValid: false,
                    error: 'Invalid state or territory code'
                };
            }

            // Note: In a real implementation, this would connect to state bar APIs
            // For now, we'll mark as "pending_verification"
            return {
                isValid: true,
                verification_status: 'pending_verification',
                verified_at: null,
                notes: 'Bar admission validation requires manual verification or API integration'
            };

        } catch (error) {
            logError('LegalOnboardingService', 'Error validating bar admission', {
                barAdmission,
                error: error.message
            });
            return {
                isValid: false,
                error: error.message
            };
        }
    }

    /**
     * Validate malpractice insurance requirements
     * @param {Object} insuranceData - Malpractice insurance data
     * @returns {Object} Insurance validation result
     */
    validateMalpracticeInsurance(insuranceData) {
        const errors = [];

        if (!insuranceData.provider) {
            errors.push('Insurance provider is required');
        }

        if (!insuranceData.policy_number) {
            errors.push('Policy number is required');
        }

        if (!insuranceData.coverage_amount) {
            errors.push('Coverage amount is required');
        }

        if (!insuranceData.expiration_date) {
            errors.push('Expiration date is required');
        } else if (!/^\d{4}-\d{2}-\d{2}$/.test(insuranceData.expiration_date)) {
            errors.push('Expiration date must be in YYYY-MM-DD format');
        } else {
            const expirationDate = new Date(insuranceData.expiration_date);
            const today = new Date();
            const thirtyDaysFromNow = new Date(today.getTime() + (30 * 24 * 60 * 60 * 1000));

            if (expirationDate <= today) {
                errors.push('Malpractice insurance has expired');
            } else if (expirationDate <= thirtyDaysFromNow) {
                errors.push('Malpractice insurance expires within 30 days - renewal required');
            }
        }

        if (insuranceData.coverage_amount) {
            const amount = parseFloat(insuranceData.coverage_amount.replace(/[,$]/g, ''));
            if (isNaN(amount) || amount < 100000) {
                errors.push('Minimum coverage amount of $100,000 is typically required');
            }
        }

        return {
            isValid: errors.length === 0,
            errors,
            expiration_warning: errors.some(e => e.includes('expires within'))
        };
    }

    /**
     * Check practice area legitimacy and compliance
     * @param {Array} practiceAreas - Practice areas to validate
     * @returns {Object} Practice area validation result
     */
    validatePracticeAreas(practiceAreas) {
        if (!Array.isArray(practiceAreas) || practiceAreas.length === 0) {
            return {
                isValid: false,
                error: 'At least one practice area must be specified'
            };
        }

        // Valid practice areas from the industry template
        const validPracticeAreas = [
            'litigation',
            'corporate_law',
            'family_law',
            'criminal_defense',
            'personal_injury',
            'real_estate_law',
            'employment_law',
            'intellectual_property',
            'estate_planning',
            'bankruptcy',
            'immigration',
            'tax_law'
        ];

        const invalidAreas = practiceAreas.filter(area => !validPracticeAreas.includes(area));
        
        if (invalidAreas.length > 0) {
            return {
                isValid: false,
                error: `Invalid practice areas: ${invalidAreas.join(', ')}`,
                validOptions: validPracticeAreas
            };
        }

        // Check for specialized practice areas that require additional compliance
        const specializedAreas = {
            'criminal_defense': ['ethics_requirements', 'court_appointment_eligibility'],
            'immigration': ['federal_authorization', 'language_requirements'],
            'bankruptcy': ['trustee_certification', 'federal_court_admission'],
            'tax_law': ['tax_court_admission', 'cpa_license']
        };

        const specializations = practiceAreas
            .filter(area => specializedAreas[area])
            .map(area => ({
                practice_area: area,
                additional_requirements: specializedAreas[area]
            }));

        return {
            isValid: true,
            practice_areas: practiceAreas,
            specializations,
            requires_additional_verification: specializations.length > 0
        };
    }

    /**
     * Get law firm onboarding status with legal-specific details
     * @param {string} userId - User ID
     * @returns {Promise<Object>} Legal onboarding status
     */
    async getLegalOnboardingStatus(userId) {
        try {
            logInfo('LegalOnboardingService', 'Getting legal onboarding status', { userId });

            // Get base onboarding status
            const baseStatus = await this.getBaseOnboardingStatus(userId);

            // Get legal-specific configuration status
            const legalStatus = await this.getLegalConfigurationStatus(userId);

            return {
                ...baseStatus,
                legal_configurations: legalStatus,
                is_law_firm: true,
                legal_onboarding_complete: legalStatus.all_required_configurations_complete
            };

        } catch (error) {
            logError('LegalOnboardingService', 'Error getting legal onboarding status', {
                userId,
                error: error.message
            });
            throw error;
        }
    }

    /**
     * Get legal configuration status for user's organization
     * @param {string} userId - User ID
     * @returns {Promise<Object>} Legal configuration status
     */
    async getLegalConfigurationStatus(userId) {
        try {
            // Get user's organization
            const { data: userRole, error: roleError } = await this.supabase
                .from('user_roles')
                .select(`
                    organization_id,
                    organization:organizations(id, name, industry, metadata)
                `)
                .eq('user_id', userId)
                .single();

            if (roleError || !userRole) {
                return {
                    has_organization: false,
                    is_law_firm: false
                };
            }

            const organizationId = userRole.organization_id;
            const organization = userRole.organization;

            if (organization.industry !== 'law_firm') {
                return {
                    has_organization: true,
                    is_law_firm: false,
                    organization_id: organizationId
                };
            }

            // Check legal configurations
            const { data: legalConfigs, error: configError } = await this.supabase
                .from('organization_business_intelligence')
                .select('intelligence_type, intelligence_data, metadata')
                .eq('organization_id', organizationId)
                .in('intelligence_type', ['legal_systems', 'legal_compliance', 'attorney_credentials']);

            if (configError) {
                logWarn('LegalOnboardingService', 'Error fetching legal configurations', {
                    error: configError.message
                });
            }

            const configurations = legalConfigs || [];

            const status = {
                has_organization: true,
                is_law_firm: true,
                organization_id: organizationId,
                practice_areas_configured: !!organization.metadata?.legal_practice_areas,
                practice_areas: organization.metadata?.legal_practice_areas || [],
                attorney_credentials_setup: configurations.some(c => c.intelligence_type === 'attorney_credentials'),
                conflict_checking_initialized: configurations.some(c => 
                    c.intelligence_type === 'legal_systems' && 
                    c.intelligence_data?.system_type === 'conflict_checking'
                ),
                document_templates_setup: configurations.some(c => 
                    c.intelligence_type === 'legal_systems' && 
                    c.intelligence_data?.system_type === 'document_templates'
                ),
                client_intake_configured: configurations.some(c => 
                    c.intelligence_type === 'legal_systems' && 
                    c.intelligence_data?.system_type === 'client_intake_workflow'
                ),
                deadline_management_setup: configurations.some(c => 
                    c.intelligence_type === 'legal_systems' && 
                    c.intelligence_data?.system_type === 'deadline_management'
                ),
                compliance_tracking_enabled: configurations.some(c => c.intelligence_type === 'legal_compliance'),
                legal_configurations: configurations
            };

            // Determine if all required configurations are complete
            status.all_required_configurations_complete = 
                status.practice_areas_configured &&
                status.conflict_checking_initialized &&
                status.document_templates_setup &&
                status.client_intake_configured;

            return status;

        } catch (error) {
            logError('LegalOnboardingService', 'Error getting legal configuration status', {
                userId,
                error: error.message
            });
            throw error;
        }
    }

    /**
     * Complete legal organization setup with validation
     * @param {string} userId - User ID
     * @param {Object} legalData - Legal organization completion data
     * @param {string} subscriptionId - Subscription ID
     * @returns {Promise<Object>} Completed legal organization setup
     */
    async completeLegalOrganizationSetup(userId, legalData, subscriptionId) {
        try {
            logInfo('LegalOnboardingService', 'Completing legal organization setup', {
                userId,
                subscriptionId,
                firmName: legalData.name
            });

            // Validate legal data
            const validation = this.validateLegalOrganizationData(legalData);
            if (!validation.isValid) {
                throw new Error(`Legal validation failed: ${validation.errors.join(', ')}`);
            }

            // Complete legal organization setup using direct services
            const baseResult = await this.createLegalBaseOrganization(userId, legalData);

            // Apply legal enhancements if base setup succeeded
            if (baseResult.organization) {
                const legalEnhancements = await this.setupLegalConfigurations(
                    baseResult.organization.id,
                    userId,
                    legalData
                );

                return {
                    ...baseResult,
                    legal_configurations: legalEnhancements,
                    law_firm_setup_complete: true
                };
            }

            return baseResult;

        } catch (error) {
            logError('LegalOnboardingService', 'Error completing legal organization setup', {
                userId,
                subscriptionId,
                error: error.message
            });
            throw error;
        }
    }

    /**
     * Get available legal industry features and compliance requirements
     * @returns {Object} Legal industry features and requirements
     */
    getLegalIndustryFeatures() {
        return {
            practice_areas: [
                'litigation',
                'corporate_law',
                'family_law',
                'criminal_defense',
                'personal_injury',
                'real_estate_law',
                'employment_law',
                'intellectual_property',
                'estate_planning',
                'bankruptcy',
                'immigration',
                'tax_law'
            ],
            compliance_features: [
                'attorney_client_privilege',
                'conflict_checking',
                'trust_account_management',
                'court_deadline_tracking',
                'bar_admission_verification',
                'malpractice_insurance_tracking',
                'continuing_education_tracking',
                'document_retention_policies',
                'confidentiality_protocols'
            ],
            required_roles: [
                'partner',
                'senior_associate',
                'associate_attorney',
                'paralegal',
                'legal_secretary',
                'practice_manager'
            ],
            compliance_requirements: {
                bar_admission: {
                    required: true,
                    verification_method: 'state_bar_verification',
                    renewal_tracking: true
                },
                malpractice_insurance: {
                    required: true,
                    minimum_coverage: 100000,
                    renewal_notifications: true
                },
                continuing_education: {
                    required: true,
                    tracking_method: 'quarterly_check',
                    deadline_notifications: true
                },
                trust_account_compliance: {
                    required_for_practice_areas: ['personal_injury', 'real_estate_law', 'estate_planning'],
                    audit_frequency: 'annual',
                    regulatory_reporting: true
                }
            }
        };
    }

    /**
     * Get base onboarding status using direct database calls (avoids circular dependency)
     * @param {string} userId - User ID
     * @returns {Promise<Object>} Base onboarding status
     */
    async getBaseOnboardingStatus(userId) {
        try {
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
            logError('LegalOnboardingService', 'Error getting base onboarding status', {
                userId,
                error: error.message
            });
            throw error;
        }
    }
}

export default LegalOnboardingService;