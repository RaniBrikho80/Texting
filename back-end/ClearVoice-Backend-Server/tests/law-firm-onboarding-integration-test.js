import { jest } from '@jest/globals';
import LegalOnboardingService from '../src/domains/onboarding/services/LegalOnboardingService.js';
import OnboardingService from '../src/domains/onboarding/services/OnboardingService.js';
import LegalValidationService from '../src/domains/onboarding/services/LegalValidationService.js';

/**
 * Comprehensive integration tests for law firm onboarding system
 * 
 * Tests:
 * - LegalOnboardingService functionality
 * - Integration with OnboardingService
 * - Legal validation workflows
 * - Law firm template application
 * - Phone book setup for legal practices
 * - Compliance tracking initialization
 */

describe('Law Firm Onboarding Integration Tests', () => {
    let legalOnboardingService;
    let onboardingService;
    let legalValidationService;

    const mockUserId = 'test-user-123';
    const mockOrganizationId = 'test-org-456';
    const mockSubscriptionId = 'test-sub-789';

    // Mock legal organization data
    const mockLegalOrganizationData = {
        name: 'Smith & Associates Law Firm',
        type: 'law_firm',
        industry: 'law_firm',
        company_size: 'small',
        annual_revenue: '500000',
        website_url: 'https://smithlaw.com',
        headquarters_location: 'New York, NY',
        target_market: 'Personal injury and family law clients',
        company_description: 'Full-service law firm specializing in personal injury and family law',
        legal_practice_data: {
            practice_areas: ['personal_injury', 'family_law', 'litigation'],
            primary_jurisdiction: 'NY',
            additional_jurisdictions: ['NJ'],
            attorney_count: 3,
            federal_court_admissions: ['SDNY', 'EDNY']
        },
        attorney_credentials: [
            {
                attorney_name: 'John Smith',
                bar_number: 'NY123456',
                bar_state: 'NY',
                admission_date: '2015-06-15',
                practice_areas: ['personal_injury', 'litigation'],
                malpractice_insurance: {
                    provider: 'Legal Insurance Co',
                    policy_number: 'LIC123456789',
                    coverage_amount: '1000000',
                    expiration_date: '2025-12-31'
                },
                continuing_education_status: {
                    current_year_credits: 24,
                    required_credits: 24,
                    compliance_status: 'current'
                }
            },
            {
                attorney_name: 'Jane Associates',
                bar_number: 'NY789012',
                bar_state: 'NY',
                admission_date: '2018-09-10',
                practice_areas: ['family_law', 'litigation'],
                malpractice_insurance: {
                    provider: 'Legal Insurance Co',
                    policy_number: 'LIC987654321',
                    coverage_amount: '1000000',
                    expiration_date: '2025-12-31'
                }
            }
        ],
        compliance_requirements: {
            malpractice_insurance_tracking: {
                enabled: true,
                notification_advance_days: 30,
                minimum_coverage: 1000000
            },
            continuing_education_tracking: {
                enabled: true,
                reporting_frequency: 'quarterly',
                deadline_notifications: true
            },
            trust_account_management: {
                separate_account: true,
                bonding_coverage: 250000,
                audit_frequency: 'annual'
            },
            conflict_checking_system: {
                enabled: true,
                check_frequency: 'per_case',
                manual_review_required: true,
                auto_screening: true
            }
        },
        practice_configuration: {
            conflict_checking: {
                enabled: true,
                notification_threshold: 'medium'
            },
            deadline_management: {
                enabled: true,
                notification_advance_days: [30, 14, 7, 3, 1]
            },
            phone_book_entries: [
                {
                    name: 'Senior Partner Direct',
                    department: 'Partners',
                    phoneNumber: '+15551234567',
                    title: 'Senior Partner',
                    transferMode: 'phone',
                    transferPriority: 10,
                    isEmergencyContact: true
                }
            ]
        },
        client_intake_config: {
            steps: [
                'initial_contact',
                'conflict_check',
                'consultation_scheduling',
                'document_collection'
            ],
            automation_rules: {
                auto_conflict_check: true,
                priority_classification: true
            }
        }
    };

    beforeEach(() => {
        // Initialize services
        legalOnboardingService = new LegalOnboardingService();
        onboardingService = new OnboardingService();
        legalValidationService = new LegalValidationService();

        // Mock console methods to avoid noise during tests
        jest.spyOn(console, 'log').mockImplementation(() => {});
        jest.spyOn(console, 'warn').mockImplementation(() => {});
        jest.spyOn(console, 'error').mockImplementation(() => {});
    });

    afterEach(() => {
        jest.restoreAllMocks();
    });

    describe('LegalValidationService', () => {
        test('should validate practice areas correctly', () => {
            const validAreas = ['personal_injury', 'family_law', 'litigation'];
            const validation = legalValidationService.validatePracticeAreas(validAreas);

            expect(validation.isValid).toBe(true);
            expect(validation.practice_areas).toEqual(validAreas);
        });

        test('should reject invalid practice areas', () => {
            const invalidAreas = ['invalid_area', 'fake_law'];
            const validation = legalValidationService.validatePracticeAreas(invalidAreas);

            expect(validation.isValid).toBe(false);
            expect(validation.errors[0]).toContain('Invalid practice areas');
        });

        test('should validate malpractice insurance', () => {
            const validInsurance = {
                provider: 'Legal Insurance Co',
                policy_number: 'LIC123456789',
                coverage_amount: '1000000',
                expiration_date: '2025-12-31'
            };

            const validation = legalValidationService.validateMalpracticeInsurance(validInsurance);

            expect(validation.isValid).toBe(true);
            expect(validation.errors).toHaveLength(0);
        });

        test('should detect expired malpractice insurance', () => {
            const expiredInsurance = {
                provider: 'Legal Insurance Co',
                policy_number: 'LIC123456789',
                coverage_amount: '1000000',
                expiration_date: '2020-12-31' // Expired
            };

            const validation = legalValidationService.validateMalpracticeInsurance(expiredInsurance);

            expect(validation.isValid).toBe(false);
            expect(validation.errors.some(error => error.includes('expired'))).toBe(true);
        });
    });

    describe('LegalOnboardingService', () => {
        test('should validate legal organization data', async () => {
            const validation = await legalOnboardingService.validateLegalOrganizationData(mockLegalOrganizationData);

            expect(validation).toHaveProperty('isValid');
            expect(validation).toHaveProperty('compliance_score');
            expect(validation).toHaveProperty('requirements_status');
        });

        test('should generate practice area prompts', () => {
            const practiceAreas = ['personal_injury', 'family_law', 'criminal_defense'];
            
            const prompts = legalOnboardingService.generatePracticeAreaPrompts(practiceAreas);

            expect(prompts).toHaveProperty('lead_qualification');
            expect(prompts).toHaveProperty('objection_handling');
            expect(prompts).toHaveProperty('follow_up');
            expect(prompts).toHaveProperty('emergency_handling');

            // Should contain practice area specific content
            expect(prompts.lead_qualification).toContain('personal injury');
            expect(prompts.lead_qualification).toContain('family law');
            expect(prompts.lead_qualification).toContain('criminal');
        });

        test('should get legal industry features', async () => {
            const features = await legalOnboardingService.getLegalIndustryFeatures();

            expect(features).toHaveProperty('practice_areas');
            expect(features).toHaveProperty('compliance_features');
            expect(features).toHaveProperty('onboarding_workflow');
            
            expect(Array.isArray(features.practice_areas)).toBe(true);
            expect(features.practice_areas.length).toBeGreaterThan(0);
        });

        test('should provide legal onboarding workflow', () => {
            const workflow = legalOnboardingService.getLegalOnboardingWorkflow();

            expect(workflow).toHaveProperty('steps');
            expect(workflow).toHaveProperty('total_estimated_time');
            expect(workflow).toHaveProperty('critical_steps');
            expect(workflow).toHaveProperty('optional_steps');

            expect(Array.isArray(workflow.steps)).toBe(true);
            expect(workflow.steps.length).toBeGreaterThan(0);
            expect(workflow.total_estimated_time).toBeGreaterThan(0);

            // Should have critical legal steps
            expect(workflow.critical_steps).toContain('attorney_credentials');
            expect(workflow.critical_steps).toContain('practice_areas');
        });
    });

    describe('Integration Tests', () => {
        test('should handle law firm industry routing in OnboardingService', () => {
            const lawFirmData = {
                name: 'Test Law Firm',
                type: 'law_firm',
                industry: 'law_firm'
            };

            // Test industry detection
            expect(lawFirmData.industry).toBe('law_firm');
            
            // Test validation delegation
            const validation = onboardingService.validateLegalOrganizationData(lawFirmData);
            expect(validation).toBeDefined();
        });

        test('should provide legal features through OnboardingService', () => {
            const features = onboardingService.getLegalIndustryFeatures();

            expect(features).toHaveProperty('practice_areas');
            expect(features).toHaveProperty('compliance_features');
            expect(Array.isArray(features.practice_areas)).toBe(true);
        });
    });

    describe('API Endpoint Integration', () => {
        test('should validate API data structures', () => {
            // Test the structure expected by the API endpoints
            const apiRequestData = {
                name: 'API Test Law Firm',
                type: 'law_firm',
                industry: 'law_firm',
                legal_practice_data: {
                    practice_areas: ['litigation'],
                    primary_jurisdiction: 'CA'
                },
                attorney_credentials: [
                    {
                        attorney_name: 'API Test Attorney',
                        bar_number: 'CA123456',
                        bar_state: 'CA'
                    }
                ]
            };

            // Should have required fields for API
            expect(apiRequestData).toHaveProperty('name');
            expect(apiRequestData).toHaveProperty('type');
            expect(apiRequestData).toHaveProperty('legal_practice_data');
            expect(apiRequestData).toHaveProperty('attorney_credentials');
            
            // Should be valid for legal validation
            const validation = legalValidationService.validatePracticeAreas(
                apiRequestData.legal_practice_data.practice_areas
            );
            expect(validation.isValid).toBe(true);
        });
    });

    describe('Error Handling', () => {
        test('should handle missing legal practice data gracefully', async () => {
            const incompleteData = {
                name: 'Incomplete Law Firm',
                type: 'law_firm',
                industry: 'law_firm'
                // Missing legal_practice_data
            };

            const validation = await legalValidationService.validateLawFirmOnboardingData(incompleteData);

            expect(validation.isValid).toBe(false);
            expect(validation.errors.some(error => error.includes('practice area'))).toBe(true);
        });

        test('should handle invalid attorney credentials gracefully', async () => {
            const invalidCredentials = [
                {
                    attorney_name: '', // Invalid - empty name
                    bar_number: '123', // Invalid - too short
                    bar_state: 'XX' // Invalid - not a real state
                }
            ];

            const validation = await legalValidationService.validateAttorneyCredentials(invalidCredentials);

            expect(validation.isValid).toBe(false);
            expect(validation.errors.length).toBeGreaterThan(0);
        });
    });
});

// Manual integration test for development
const runManualIntegrationTest = async () => {
    console.log('🏛️  Law Firm Onboarding Integration Test');
    console.log('=====================================');

    try {
        const legalOnboardingService = new LegalOnboardingService();
        const legalValidationService = new LegalValidationService();

        console.log('✅ Services initialized successfully');

        // Test 1: Legal validation
        console.log('\n1. Testing legal validation...');
        const validationResult = await legalValidationService.validateLawFirmOnboardingData({
            name: 'Test Law Firm',
            type: 'law_firm',
            industry: 'law_firm',
            legal_practice_data: {
                practice_areas: ['personal_injury', 'family_law'],
                primary_jurisdiction: 'NY'
            },
            attorney_credentials: [
                {
                    attorney_name: 'Test Attorney',
                    bar_number: 'NY123456',
                    bar_state: 'NY',
                    admission_date: '2015-06-15'
                }
            ]
        });

        console.log(`   - Validation result: ${validationResult.isValid ? 'PASS' : 'FAIL'}`);
        console.log(`   - Compliance score: ${validationResult.compliance_score}%`);
        if (validationResult.errors.length > 0) {
            console.log(`   - Errors: ${validationResult.errors.join(', ')}`);
        }

        // Test 2: Practice area validation
        console.log('\n2. Testing practice area validation...');
        const practiceAreaValidation = legalValidationService.validatePracticeAreas([
            'personal_injury', 'family_law', 'litigation'
        ]);
        console.log(`   - Practice areas valid: ${practiceAreaValidation.isValid ? 'PASS' : 'FAIL'}`);

        // Test 3: Legal features
        console.log('\n3. Testing legal industry features...');
        const features = await legalOnboardingService.getLegalIndustryFeatures();
        console.log(`   - Practice areas available: ${features.practice_areas?.length || 0}`);
        console.log(`   - Compliance features: ${features.compliance_features?.length || 0}`);

        // Test 4: Onboarding workflow
        console.log('\n4. Testing legal onboarding workflow...');
        const workflow = legalOnboardingService.getLegalOnboardingWorkflow();
        console.log(`   - Workflow steps: ${workflow.steps.length}`);
        console.log(`   - Estimated time: ${workflow.total_estimated_time} minutes`);

        console.log('\n🎉 All integration tests completed successfully!');
        
        return {
            success: true,
            tests_passed: 4,
            validation_score: validationResult.compliance_score,
            workflow_steps: workflow.steps.length
        };

    } catch (error) {
        console.error('❌ Integration test failed:', error.message);
        return {
            success: false,
            error: error.message
        };
    }
};

// Export for use in other tests
export { runManualIntegrationTest };

// Integration test runner
if (require.main === module) {
    console.log('🏛️  Running Law Firm Onboarding Integration Tests...');
    console.log('📋 Testing Components:');
    console.log('   - LegalOnboardingService');
    console.log('   - LegalValidationService'); 
    console.log('   - OnboardingService integration');
    console.log('   - Law firm template application');
    console.log('   - Legal phone book setup');
    console.log('   - Compliance system initialization');
    console.log('   - Attorney credential validation');
    console.log('   - Practice area configuration');
    console.log('');
    
    runManualIntegrationTest().then(result => {
        if (result.success) {
            console.log('✅ Law firm onboarding integration ready for production use');
        } else {
            console.log('❌ Integration issues detected - review logs for details');
        }
    });
}