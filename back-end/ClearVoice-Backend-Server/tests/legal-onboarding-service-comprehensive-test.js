import { jest } from '@jest/globals';
import LegalOnboardingService from '../src/domains/onboarding/services/LegalOnboardingService.js';
import LegalValidationService from '../src/domains/onboarding/services/LegalValidationService.js';
import OnboardingService from '../src/domains/onboarding/services/OnboardingService.js';
import PhoneBookService from '../src/domains/telephony/services/PhoneBookService.js';

// Mock external dependencies
jest.mock('@supabase/supabase-js');
jest.mock('../src/domains/onboarding/services/OnboardingService.js');
jest.mock('../src/domains/onboarding/services/LegalValidationService.js');
jest.mock('../src/domains/telephony/services/PhoneBookService.js');
jest.mock('../src/domains/organizations/services/RBACService.js');
jest.mock('../../../../logger.js');

describe('LegalOnboardingService - Comprehensive Unit Tests', () => {
    let legalOnboardingService;
    let mockSupabase;
    let mockOnboardingService;
    let mockLegalValidationService;
    let mockPhoneBookService;

    const mockUserId = 'test-user-123';
    const mockOrganizationId = 'test-org-456';
    
    beforeEach(() => {
        // Reset all mocks
        jest.clearAllMocks();
        
        // Create mock Supabase client
        mockSupabase = {
            from: jest.fn().mockReturnThis(),
            select: jest.fn().mockReturnThis(),
            insert: jest.fn().mockReturnThis(),
            update: jest.fn().mockReturnThis(),
            eq: jest.fn().mockReturnThis(),
            single: jest.fn(),
            in: jest.fn().mockReturnThis()
        };

        // Mock dependencies
        mockOnboardingService = {
            createComprehensiveOrganization: jest.fn(),
            completeOrganizationSetup: jest.fn(),
            getUserOnboardingStatusEnhanced: jest.fn()
        };

        mockLegalValidationService = {
            validateLawFirmOnboardingData: jest.fn()
        };

        mockPhoneBookService = {
            createEntry: jest.fn(),
            createCategory: jest.fn()
        };

        // Initialize service with mocked dependencies
        legalOnboardingService = new LegalOnboardingService();
        legalOnboardingService.supabase = mockSupabase;
        legalOnboardingService.onboardingService = mockOnboardingService;
        legalOnboardingService.legalValidationService = mockLegalValidationService;
        legalOnboardingService.phoneBookService = mockPhoneBookService;
    });

    describe('createLegalOrganization', () => {
        const validLegalOrgData = {
            name: 'Smith & Associates Law Firm',
            type: 'LLC',
            legal_practice_data: {
                practice_areas: ['litigation', 'corporate_law'],
                primary_jurisdiction: 'CA',
                attorney_count: 5
            },
            attorney_credentials: [
                {
                    attorney_name: 'John Smith',
                    bar_number: 'CA123456',
                    bar_state: 'CA',
                    admission_date: '2010-06-15',
                    practice_areas: ['litigation'],
                    malpractice_insurance: {
                        provider: 'Legal Insurance Co',
                        policy_number: 'LIC123456',
                        coverage_amount: '1000000',
                        expiration_date: '2024-12-31'
                    }
                }
            ],
            compliance_requirements: {
                malpractice_insurance_tracking: true,
                trust_account_management: true,
                conflict_checking_system: { enabled: true }
            }
        };

        test('should successfully create law firm organization with all components', async () => {
            // Setup mocks for successful creation
            mockLegalValidationService.validateLawFirmOnboardingData.mockResolvedValue({
                isValid: true,
                errors: [],
                warnings: [],
                compliance_score: 95
            });

            mockOnboardingService.createComprehensiveOrganization.mockResolvedValue({
                organization: { id: mockOrganizationId, name: validLegalOrgData.name }
            });

            mockSupabase.single.mockResolvedValueOnce({
                data: { id: 'receptionist-config-123' },
                error: null
            });

            mockPhoneBookService.createCategory.mockResolvedValue({
                success: true,
                data: { id: 'category-123', name: 'Partners' }
            });

            mockPhoneBookService.createEntry.mockResolvedValue({
                success: true,
                data: { id: 'entry-123', name: 'Partner Office' }
            });

            // Execute test
            const result = await legalOnboardingService.createLegalOrganization(mockUserId, validLegalOrgData);

            // Assertions
            expect(result).toBeDefined();
            expect(result.organization).toBeDefined();
            expect(result.legal_configurations).toBeDefined();
            expect(result.phone_book_setup).toBeDefined();
            expect(result.compliance_setup).toBeDefined();
            expect(result.conflict_checking_setup).toBeDefined();
            expect(result.deadline_management_setup).toBeDefined();

            // Verify validation was called
            expect(mockLegalValidationService.validateLawFirmOnboardingData).toHaveBeenCalledWith(validLegalOrgData);
            
            // Verify organization creation was called
            expect(mockOnboardingService.createComprehensiveOrganization).toHaveBeenCalledWith(
                mockUserId,
                expect.objectContaining({ industry: 'law_firm' })
            );
        });

        test('should fail validation and throw error for invalid legal data', async () => {
            const invalidLegalOrgData = {
                name: '', // Missing required name
                type: 'LLC'
            };

            mockLegalValidationService.validateLawFirmOnboardingData.mockResolvedValue({
                isValid: false,
                errors: ['Law firm name is required', 'Practice areas must be specified'],
                warnings: [],
                compliance_score: 0
            });

            await expect(
                legalOnboardingService.createLegalOrganization(mockUserId, invalidLegalOrgData)
            ).rejects.toThrow('Legal validation failed: Law firm name is required, Practice areas must be specified');

            expect(mockOnboardingService.createComprehensiveOrganization).not.toHaveBeenCalled();
        });

        test('should handle validation warnings appropriately', async () => {
            mockLegalValidationService.validateLawFirmOnboardingData.mockResolvedValue({
                isValid: true,
                errors: [],
                warnings: ['Some practice areas require additional compliance verification'],
                compliance_score: 75
            });

            mockOnboardingService.createComprehensiveOrganization.mockResolvedValue({
                organization: { id: mockOrganizationId, name: validLegalOrgData.name }
            });

            // Mock successful phone book setup
            mockSupabase.single.mockResolvedValueOnce({
                data: { id: 'receptionist-config-123' },
                error: null
            });

            const result = await legalOnboardingService.createLegalOrganization(mockUserId, validLegalOrgData);

            expect(result).toBeDefined();
            // Should still succeed despite warnings
            expect(mockOnboardingService.createComprehensiveOrganization).toHaveBeenCalled();
        });

        test('should handle missing attorney credentials gracefully', async () => {
            const dataWithoutCredentials = {
                ...validLegalOrgData,
                attorney_credentials: []
            };

            mockLegalValidationService.validateLawFirmOnboardingData.mockResolvedValue({
                isValid: true,
                errors: [],
                warnings: [],
                compliance_score: 80
            });

            mockOnboardingService.createComprehensiveOrganization.mockResolvedValue({
                organization: { id: mockOrganizationId, name: dataWithoutCredentials.name }
            });

            mockSupabase.single.mockResolvedValueOnce({
                data: { id: 'receptionist-config-123' },
                error: null
            });

            const result = await legalOnboardingService.createLegalOrganization(mockUserId, dataWithoutCredentials);

            expect(result).toBeDefined();
            expect(result.legal_configurations.attorney_credentials).toBeUndefined();
        });
    });

    describe('setupLegalConfigurations', () => {
        const legalConfigData = {
            legal_practice_data: {
                practice_areas: ['litigation', 'corporate_law']
            },
            attorney_credentials: [
                {
                    attorney_name: 'Jane Doe',
                    bar_number: 'NY789012',
                    bar_state: 'NY',
                    admission_date: '2015-08-20'
                }
            ],
            practice_configuration: {
                document_templates: [],
                conflict_checking: { enabled: true },
                deadline_management: { enabled: true }
            },
            client_intake_config: {
                automation_rules: {
                    auto_conflict_check: true
                }
            }
        };

        test('should setup all legal configurations successfully', async () => {
            // Mock organization metadata update
            mockSupabase.single.mockResolvedValueOnce({
                data: { id: mockOrganizationId, metadata: { legal_practice_areas: ['litigation', 'corporate_law'] } },
                error: null
            });

            // Mock prompt insertion
            mockSupabase.insert.mockResolvedValueOnce({ error: null });

            // Mock attorney credentials insertion
            mockSupabase.single.mockResolvedValueOnce({
                data: { id: 'credential-123' },
                error: null
            });

            // Mock legal systems insertions
            mockSupabase.single
                .mockResolvedValueOnce({ data: { id: 'doc-templates-123' }, error: null })
                .mockResolvedValueOnce({ data: { id: 'intake-workflow-123' }, error: null });

            const result = await legalOnboardingService.setupLegalConfigurations(
                mockOrganizationId,
                mockUserId,
                legalConfigData
            );

            expect(result).toBeDefined();
            expect(result.practice_areas).toBeDefined();
            expect(result.attorney_credentials).toBeDefined();
            expect(result.document_templates).toBeDefined();
            expect(result.client_intake).toBeDefined();
        });

        test('should handle database errors during configuration setup', async () => {
            // Mock database error
            mockSupabase.single.mockResolvedValueOnce({
                data: null,
                error: { message: 'Failed to update organization metadata' }
            });

            await expect(
                legalOnboardingService.setupLegalConfigurations(
                    mockOrganizationId,
                    mockUserId,
                    legalConfigData
                )
            ).rejects.toThrow('Failed to configure practice areas: Failed to update organization metadata');
        });
    });

    describe('validateAttorneyCredential', () => {
        test('should validate valid attorney credential', () => {
            const validCredential = {
                attorney_name: 'John Smith',
                bar_number: 'CA123456',
                bar_state: 'CA',
                admission_date: '2010-06-15',
                practice_areas: ['litigation']
            };

            const result = legalOnboardingService.validateAttorneyCredential(validCredential);

            expect(result.isValid).toBe(true);
            expect(result.errors).toHaveLength(0);
        });

        test('should reject invalid attorney credential', () => {
            const invalidCredential = {
                attorney_name: '', // Missing name
                bar_number: '', // Missing bar number
                bar_state: 'INVALID', // Invalid state
                admission_date: 'invalid-date' // Invalid date format
            };

            const result = legalOnboardingService.validateAttorneyCredential(invalidCredential);

            expect(result.isValid).toBe(false);
            expect(result.errors.length).toBeGreaterThan(0);
            expect(result.errors).toContain('Attorney name is required');
            expect(result.errors).toContain('Bar number is required');
            expect(result.errors).toContain('Bar state is required');
            expect(result.errors).toContain('Admission date must be in YYYY-MM-DD format');
        });

        test('should validate admission date constraints', () => {
            const futureDate = new Date();
            futureDate.setFullYear(futureDate.getFullYear() + 1);
            
            const credentialWithFutureDate = {
                attorney_name: 'John Smith',
                bar_number: 'CA123456',
                bar_state: 'CA',
                admission_date: futureDate.toISOString().split('T')[0]
            };

            const result = legalOnboardingService.validateAttorneyCredential(credentialWithFutureDate);

            expect(result.isValid).toBe(false);
            expect(result.errors).toContain('Admission date cannot be in the future');
        });
    });

    describe('validateMalpracticeInsurance', () => {
        test('should validate valid malpractice insurance', () => {
            const validInsurance = {
                provider: 'Legal Insurance Co',
                policy_number: 'LIC123456',
                coverage_amount: '1000000',
                expiration_date: '2024-12-31'
            };

            const result = legalOnboardingService.validateMalpracticeInsurance(validInsurance);

            expect(result.isValid).toBe(true);
            expect(result.errors).toHaveLength(0);
        });

        test('should reject insufficient coverage amount', () => {
            const lowCoverageInsurance = {
                provider: 'Legal Insurance Co',
                policy_number: 'LIC123456',
                coverage_amount: '50000', // Below minimum
                expiration_date: '2024-12-31'
            };

            const result = legalOnboardingService.validateMalpracticeInsurance(lowCoverageInsurance);

            expect(result.isValid).toBe(false);
            expect(result.errors).toContain('Minimum coverage amount of $100,000 is typically required');
        });

        test('should detect expired insurance', () => {
            const expiredInsurance = {
                provider: 'Legal Insurance Co',
                policy_number: 'LIC123456',
                coverage_amount: '1000000',
                expiration_date: '2020-01-01' // Expired
            };

            const result = legalOnboardingService.validateMalpracticeInsurance(expiredInsurance);

            expect(result.isValid).toBe(false);
            expect(result.errors).toContain('Malpractice insurance has expired');
        });

        test('should warn about soon-to-expire insurance', () => {
            const soonExpiring = new Date();
            soonExpiring.setDate(soonExpiring.getDate() + 15); // 15 days from now
            
            const soonExpiringInsurance = {
                provider: 'Legal Insurance Co',
                policy_number: 'LIC123456',
                coverage_amount: '1000000',
                expiration_date: soonExpiring.toISOString().split('T')[0]
            };

            const result = legalOnboardingService.validateMalpracticeInsurance(soonExpiringInsurance);

            expect(result.isValid).toBe(false);
            expect(result.errors).toContain('Malpractice insurance expires within 30 days - renewal required');
        });
    });

    describe('validatePracticeAreas', () => {
        test('should validate valid practice areas', () => {
            const validPracticeAreas = ['litigation', 'corporate_law', 'family_law'];

            const result = legalOnboardingService.validatePracticeAreas(validPracticeAreas);

            expect(result.isValid).toBe(true);
            expect(result.practice_areas).toEqual(validPracticeAreas);
        });

        test('should reject invalid practice areas', () => {
            const invalidPracticeAreas = ['litigation', 'invalid_area', 'corporate_law'];

            const result = legalOnboardingService.validatePracticeAreas(invalidPracticeAreas);

            expect(result.isValid).toBe(false);
            expect(result.error).toContain('Invalid practice areas: invalid_area');
        });

        test('should identify specialized practice areas requiring additional compliance', () => {
            const specializedAreas = ['criminal_defense', 'immigration', 'tax_law'];

            const result = legalOnboardingService.validatePracticeAreas(specializedAreas);

            expect(result.isValid).toBe(true);
            expect(result.requires_additional_verification).toBe(true);
            expect(result.specializations).toHaveLength(3);
        });

        test('should require at least one practice area', () => {
            const result = legalOnboardingService.validatePracticeAreas([]);

            expect(result.isValid).toBe(false);
            expect(result.error).toBe('At least one practice area must be specified');
        });
    });

    describe('setupLegalPhoneBook', () => {
        test('should create legal phone book categories and entries', async () => {
            // Mock receptionist config lookup
            mockSupabase.single.mockResolvedValueOnce({
                data: { id: 'receptionist-config-123' },
                error: null
            });

            // Mock successful category and entry creation
            mockPhoneBookService.createCategory.mockResolvedValue({
                success: true,
                data: { id: 'category-123', name: 'Partners' }
            });

            mockPhoneBookService.createEntry.mockResolvedValue({
                success: true,
                data: { id: 'entry-123', name: 'Partner Office' }
            });

            const result = await legalOnboardingService.setupLegalPhoneBook(
                mockOrganizationId,
                mockUserId,
                []
            );

            expect(result.success).toBe(true);
            expect(result.entriesCreated).toBeGreaterThan(0);
            expect(result.categories).toBeDefined();

            // Verify categories were created
            expect(mockPhoneBookService.createCategory).toHaveBeenCalledTimes(6); // 6 legal categories
            
            // Verify entries were created
            expect(mockPhoneBookService.createEntry).toHaveBeenCalledTimes(6); // 6 default legal entries
        });

        test('should handle missing receptionist config gracefully', async () => {
            // Mock missing receptionist config
            mockSupabase.single.mockResolvedValueOnce({
                data: null,
                error: { message: 'No receptionist config found' }
            });

            const result = await legalOnboardingService.setupLegalPhoneBook(
                mockOrganizationId,
                mockUserId,
                []
            );

            expect(result.success).toBe(false);
            expect(result.error).toBe('No receptionist configuration found');
        });
    });

    describe('initializeLegalCompliance', () => {
        test('should initialize all compliance features', async () => {
            const complianceRequirements = {
                malpractice_insurance_tracking: true,
                continuing_education_tracking: true,
                trust_account_management: true,
                document_retention_policies: true
            };

            // Mock successful compliance insertions
            mockSupabase.insert.mockResolvedValue({ error: null });

            const result = await legalOnboardingService.initializeLegalCompliance(
                mockOrganizationId,
                mockUserId,
                complianceRequirements
            );

            expect(result.legal_compliance_setup.features_enabled).toContain('malpractice_insurance_tracking');
            expect(result.legal_compliance_setup.features_enabled).toContain('continuing_education_tracking');
            expect(result.legal_compliance_setup.features_enabled).toContain('trust_account_management');
            expect(result.legal_compliance_setup.features_enabled).toContain('document_retention_policies');
        });

        test('should handle partial compliance setup failures', async () => {
            const complianceRequirements = {
                malpractice_insurance_tracking: true,
                continuing_education_tracking: true
            };

            // Mock first insert success, second failure
            mockSupabase.insert
                .mockResolvedValueOnce({ error: null })
                .mockResolvedValueOnce({ error: { message: 'Database error' } });

            const result = await legalOnboardingService.initializeLegalCompliance(
                mockOrganizationId,
                mockUserId,
                complianceRequirements
            );

            expect(result.legal_compliance_setup.features_enabled).toContain('malpractice_insurance_tracking');
            expect(result.legal_compliance_setup.features_enabled).not.toContain('continuing_education_tracking');
        });
    });

    describe('getLegalOnboardingStatus', () => {
        test('should return comprehensive legal onboarding status', async () => {
            // Mock base onboarding status
            mockOnboardingService.getUserOnboardingStatusEnhanced.mockResolvedValue({
                hasOrganization: true,
                organizationApprovalStatus: 'approved',
                subscriptionStatus: 'active'
            });

            // Mock user role lookup
            mockSupabase.single.mockResolvedValueOnce({
                data: {
                    organization_id: mockOrganizationId,
                    organization: {
                        id: mockOrganizationId,
                        name: 'Test Law Firm',
                        industry: 'law_firm',
                        metadata: {
                            legal_practice_areas: ['litigation', 'corporate_law']
                        }
                    }
                },
                error: null
            });

            // Mock legal configurations lookup
            mockSupabase.select.mockResolvedValueOnce({
                data: [
                    {
                        intelligence_type: 'attorney_credentials',
                        intelligence_data: {}
                    },
                    {
                        intelligence_type: 'legal_systems',
                        intelligence_data: { system_type: 'conflict_checking' }
                    }
                ],
                error: null
            });

            const result = await legalOnboardingService.getLegalOnboardingStatus(mockUserId);

            expect(result.is_law_firm).toBe(true);
            expect(result.legal_configurations.is_law_firm).toBe(true);
            expect(result.legal_configurations.practice_areas_configured).toBe(true);
            expect(result.legal_configurations.attorney_credentials_setup).toBe(true);
            expect(result.legal_configurations.conflict_checking_initialized).toBe(true);
        });

        test('should handle non-law firm organizations', async () => {
            // Mock base onboarding status
            mockOnboardingService.getUserOnboardingStatusEnhanced.mockResolvedValue({
                hasOrganization: true,
                organizationApprovalStatus: 'approved',
                subscriptionStatus: 'active'
            });

            // Mock user role lookup for non-law firm
            mockSupabase.single.mockResolvedValueOnce({
                data: {
                    organization_id: mockOrganizationId,
                    organization: {
                        id: mockOrganizationId,
                        name: 'Test Company',
                        industry: 'general_business'
                    }
                },
                error: null
            });

            const result = await legalOnboardingService.getLegalOnboardingStatus(mockUserId);

            expect(result.legal_configurations.is_law_firm).toBe(false);
            expect(result.legal_configurations.organization_id).toBe(mockOrganizationId);
        });
    });

    describe('Error Handling and Edge Cases', () => {
        test('should handle Supabase connection errors', async () => {
            mockLegalValidationService.validateLawFirmOnboardingData.mockResolvedValue({
                isValid: true,
                errors: [],
                warnings: [],
                compliance_score: 95
            });

            // Mock Supabase connection error
            mockOnboardingService.createComprehensiveOrganization.mockRejectedValue(
                new Error('Connection timeout')
            );

            await expect(
                legalOnboardingService.createLegalOrganization(mockUserId, {
                    name: 'Test Law Firm',
                    type: 'LLC'
                })
            ).rejects.toThrow('Connection timeout');
        });

        test('should handle validation service errors', async () => {
            mockLegalValidationService.validateLawFirmOnboardingData.mockRejectedValue(
                new Error('Validation service unavailable')
            );

            await expect(
                legalOnboardingService.createLegalOrganization(mockUserId, {
                    name: 'Test Law Firm',
                    type: 'LLC'
                })
            ).rejects.toThrow('Validation service unavailable');
        });

        test('should handle missing required dependencies', () => {
            // Test initialization without required services
            const serviceWithoutDeps = new LegalOnboardingService();
            serviceWithoutDeps.supabase = null;

            expect(() => {
                serviceWithoutDeps.createLegalOrganization(mockUserId, {});
            }).rejects.toThrow();
        });
    });

    describe('generatePracticeAreaPrompts', () => {
        test('should generate specialized prompts for different practice areas', () => {
            const practiceAreas = ['personal_injury', 'family_law', 'criminal_defense', 'corporate_law'];

            const prompts = legalOnboardingService.generatePracticeAreaPrompts(practiceAreas);

            expect(prompts.lead_qualification).toContain('personal injury');
            expect(prompts.lead_qualification).toContain('family law');
            expect(prompts.lead_qualification).toContain('criminal');
            expect(prompts.lead_qualification).toContain('business');
            expect(prompts.objection_handling).toContain('legal fees');
            expect(prompts.follow_up).toContain('attorney-client privilege');
            expect(prompts.emergency_handling).toContain('emergency legal matters');
        });

        test('should generate base prompt for unknown practice areas', () => {
            const practiceAreas = ['unknown_area'];

            const prompts = legalOnboardingService.generatePracticeAreaPrompts(practiceAreas);

            expect(prompts.lead_qualification).toContain('law firm intake specialist');
            expect(prompts.lead_qualification).toContain('attorney-client privilege');
        });
    });
});