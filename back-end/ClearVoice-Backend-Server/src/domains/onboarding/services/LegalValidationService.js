import { createClient } from '@supabase/supabase-js';
import { logInfo, logError, logWarn, logDebug } from '../../../../logger.js';

/**
 * LegalValidationService - Specialized validation service for legal industry requirements
 * 
 * Handles:
 * - Bar admission verification
 * - Malpractice insurance requirements
 * - Practice area legitimacy checking
 * - Professional compliance validation
 * - Legal ethical requirements
 */
class LegalValidationService {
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

        // Legal compliance requirements cache
        this.complianceCache = new Map();
        
        // Valid jurisdictions for bar admissions
        this.validJurisdictions = this.getValidJurisdictions();
        
        // Minimum compliance requirements
        this.minimumRequirements = this.getMinimumComplianceRequirements();
    }

    /**
     * Comprehensive validation for law firm onboarding data
     * @param {Object} legalData - Complete legal organization data
     * @returns {Promise<Object>} Comprehensive validation result
     */
    async validateLawFirmOnboardingData(legalData) {
        try {
            logInfo('LegalValidationService', 'Starting comprehensive law firm validation', {
                firmName: legalData.name
            });

            const validationResult = {
                isValid: true,
                errors: [],
                warnings: [],
                requirements_status: {},
                compliance_score: 0,
                next_steps: []
            };

            // Base organization validation
            const baseValidation = this.validateBaseOrganizationData(legalData);
            if (!baseValidation.isValid) {
                validationResult.isValid = false;
                validationResult.errors.push(...baseValidation.errors);
            }

            // Legal practice data validation
            const practiceValidation = await this.validateLegalPracticeData(legalData.legal_practice_data || {});
            if (!practiceValidation.isValid) {
                validationResult.isValid = false;
                validationResult.errors.push(...practiceValidation.errors);
            }
            validationResult.requirements_status.practice_data = practiceValidation;

            // Attorney credentials validation
            const credentialsValidation = await this.validateAttorneyCredentials(legalData.attorney_credentials || []);
            if (!credentialsValidation.isValid) {
                validationResult.warnings.push(...credentialsValidation.errors);
            }
            validationResult.requirements_status.attorney_credentials = credentialsValidation;

            // Compliance requirements validation
            const complianceValidation = await this.validateComplianceRequirements(legalData.compliance_requirements || {});
            validationResult.requirements_status.compliance = complianceValidation;
            if (complianceValidation.warnings?.length > 0) {
                validationResult.warnings.push(...complianceValidation.warnings);
            }

            // Calculate compliance score
            validationResult.compliance_score = this.calculateComplianceScore(validationResult.requirements_status);

            // Generate next steps
            validationResult.next_steps = this.generateNextSteps(validationResult);

            logInfo('LegalValidationService', 'Law firm validation completed', {
                isValid: validationResult.isValid,
                complianceScore: validationResult.compliance_score,
                errorsCount: validationResult.errors.length,
                warningsCount: validationResult.warnings.length
            });

            return validationResult;

        } catch (error) {
            logError('LegalValidationService', 'Error in comprehensive law firm validation', {
                error: error.message
            });
            return {
                isValid: false,
                errors: [`Validation process failed: ${error.message}`],
                warnings: [],
                requirements_status: {},
                compliance_score: 0,
                next_steps: ['Fix validation errors and try again']
            };
        }
    }

    /**
     * Validate base organization data
     * @param {Object} orgData - Organization data
     * @returns {Object} Validation result
     */
    validateBaseOrganizationData(orgData) {
        const errors = [];

        if (!orgData.name || typeof orgData.name !== 'string' || orgData.name.trim().length < 2) {
            errors.push('Law firm name is required and must be at least 2 characters');
        }

        if (!orgData.type || typeof orgData.type !== 'string') {
            errors.push('Organization type is required');
        }

        if (orgData.industry && orgData.industry !== 'law_firm') {
            errors.push('Industry must be set to "law_firm" for legal organizations');
        }

        // Legal-specific organization name validation
        if (orgData.name) {
            const legalSuffixes = ['LLC', 'LLP', 'PC', 'P.C.', 'P.A.', 'Inc.', 'PLLC', 'P.L.L.C.'];
            const nameUpper = orgData.name.toUpperCase();
            const hasLegalSuffix = legalSuffixes.some(suffix => nameUpper.includes(suffix));
            
            if (!hasLegalSuffix) {
                // This is a warning, not an error
                // Some firms may not include legal suffixes in their display name
            }
        }

        return {
            isValid: errors.length === 0,
            errors
        };
    }

    /**
     * Validate legal practice data
     * @param {Object} practiceData - Legal practice data
     * @returns {Promise<Object>} Validation result
     */
    async validateLegalPracticeData(practiceData) {
        try {
            const errors = [];
            const warnings = [];

            // Practice areas validation
            if (!practiceData.practice_areas || !Array.isArray(practiceData.practice_areas) || practiceData.practice_areas.length === 0) {
                errors.push('At least one practice area must be specified');
            } else {
                const practiceAreaValidation = this.validatePracticeAreas(practiceData.practice_areas);
                if (!practiceAreaValidation.isValid) {
                    errors.push(...practiceAreaValidation.errors);
                }
                if (practiceAreaValidation.requires_additional_verification) {
                    warnings.push('Some practice areas require additional compliance verification');
                }
            }

            // Primary jurisdiction validation
            if (!practiceData.primary_jurisdiction) {
                errors.push('Primary jurisdiction is required');
            } else if (!this.validJurisdictions.includes(practiceData.primary_jurisdiction.toUpperCase())) {
                errors.push('Invalid primary jurisdiction code');
            }

            // Additional jurisdictions validation
            if (practiceData.additional_jurisdictions && Array.isArray(practiceData.additional_jurisdictions)) {
                const invalidJurisdictions = practiceData.additional_jurisdictions.filter(
                    jurisdiction => !this.validJurisdictions.includes(jurisdiction.toUpperCase())
                );
                if (invalidJurisdictions.length > 0) {
                    errors.push(`Invalid jurisdiction codes: ${invalidJurisdictions.join(', ')}`);
                }
            }

            // Federal court admissions validation
            if (practiceData.federal_court_admissions && !Array.isArray(practiceData.federal_court_admissions)) {
                errors.push('Federal court admissions must be an array');
            }

            // Firm size validation for legal practices
            if (practiceData.attorney_count !== undefined) {
                if (!Number.isInteger(practiceData.attorney_count) || practiceData.attorney_count < 1) {
                    errors.push('Attorney count must be a positive integer');
                }
                if (practiceData.attorney_count > 100) {
                    warnings.push('Large law firms may require enterprise compliance features');
                }
            }

            return {
                isValid: errors.length === 0,
                errors,
                warnings,
                specialization_requirements: this.getSpecializationRequirements(practiceData.practice_areas || [])
            };

        } catch (error) {
            logError('LegalValidationService', 'Error validating legal practice data', { error: error.message });
            return {
                isValid: false,
                errors: [`Practice data validation failed: ${error.message}`],
                warnings: []
            };
        }
    }

    /**
     * Validate attorney credentials
     * @param {Array} credentials - Array of attorney credentials
     * @returns {Promise<Object>} Validation result
     */
    async validateAttorneyCredentials(credentials) {
        try {
            const validationResult = {
                isValid: true,
                errors: [],
                warnings: [],
                validated_credentials: [],
                verification_pending: []
            };

            if (!Array.isArray(credentials)) {
                return {
                    isValid: false,
                    errors: ['Attorney credentials must be provided as an array']
                };
            }

            for (let i = 0; i < credentials.length; i++) {
                const credential = credentials[i];
                const credentialValidation = await this.validateSingleAttorneyCredential(credential, i + 1);
                
                if (!credentialValidation.isValid) {
                    validationResult.isValid = false;
                    validationResult.errors.push(...credentialValidation.errors.map(
                        error => `Attorney ${i + 1}: ${error}`
                    ));
                }

                if (credentialValidation.warnings?.length > 0) {
                    validationResult.warnings.push(...credentialValidation.warnings.map(
                        warning => `Attorney ${i + 1}: ${warning}`
                    ));
                }

                if (credentialValidation.bar_verification) {
                    if (credentialValidation.bar_verification.verification_status === 'verified') {
                        validationResult.validated_credentials.push({
                            attorney_name: credential.attorney_name,
                            bar_number: credential.bar_number,
                            bar_state: credential.bar_state,
                            verification: credentialValidation.bar_verification
                        });
                    } else {
                        validationResult.verification_pending.push({
                            attorney_name: credential.attorney_name,
                            bar_number: credential.bar_number,
                            bar_state: credential.bar_state,
                            verification_status: credentialValidation.bar_verification.verification_status
                        });
                    }
                }
            }

            // At least one attorney required for law firms
            if (credentials.length === 0) {
                validationResult.warnings.push('No attorney credentials provided - at least one licensed attorney is recommended');
            }

            return validationResult;

        } catch (error) {
            logError('LegalValidationService', 'Error validating attorney credentials', { error: error.message });
            return {
                isValid: false,
                errors: [`Attorney credentials validation failed: ${error.message}`]
            };
        }
    }

    /**
     * Validate single attorney credential
     * @param {Object} credential - Single attorney credential
     * @param {number} index - Credential index for error reporting
     * @returns {Promise<Object>} Single credential validation result
     */
    async validateSingleAttorneyCredential(credential, index) {
        try {
            const errors = [];
            const warnings = [];

            // Required fields validation
            if (!credential.attorney_name || credential.attorney_name.trim().length < 2) {
                errors.push('Attorney name is required');
            }

            if (!credential.bar_number || credential.bar_number.trim().length < 3) {
                errors.push('Bar number is required');
            }

            if (!credential.bar_state || !this.validJurisdictions.includes(credential.bar_state.toUpperCase())) {
                errors.push('Valid bar state is required');
            }

            // Bar admission date validation
            if (credential.admission_date) {
                if (!/^\d{4}-\d{2}-\d{2}$/.test(credential.admission_date)) {
                    errors.push('Admission date must be in YYYY-MM-DD format');
                } else {
                    const admissionDate = new Date(credential.admission_date);
                    const now = new Date();
                    const tenYearsAgo = new Date(now.getFullYear() - 10, now.getMonth(), now.getDate());
                    const fiftyYearsAgo = new Date(now.getFullYear() - 50, now.getMonth(), now.getDate());

                    if (admissionDate > now) {
                        errors.push('Admission date cannot be in the future');
                    } else if (admissionDate < fiftyYearsAgo) {
                        warnings.push('Admission date is very old - please verify accuracy');
                    } else if (admissionDate > tenYearsAgo) {
                        // Recent admission - might need additional verification
                        warnings.push('Recent bar admission - additional verification may be required');
                    }
                }
            }

            // Practice areas validation
            if (credential.practice_areas && !Array.isArray(credential.practice_areas)) {
                errors.push('Practice areas must be an array');
            }

            // Malpractice insurance validation
            if (credential.malpractice_insurance) {
                const insuranceValidation = this.validateMalpracticeInsurance(credential.malpractice_insurance);
                if (!insuranceValidation.isValid) {
                    errors.push(...insuranceValidation.errors.map(error => `Malpractice insurance: ${error}`));
                }
                if (insuranceValidation.warnings?.length > 0) {
                    warnings.push(...insuranceValidation.warnings.map(warning => `Malpractice insurance: ${warning}`));
                }
            }

            // Bar verification (would integrate with state bar APIs in production)
            let barVerification = null;
            if (errors.length === 0 && credential.bar_number && credential.bar_state) {
                barVerification = await this.verifyBarAdmission(credential.bar_number, credential.bar_state);
            }

            return {
                isValid: errors.length === 0,
                errors,
                warnings,
                bar_verification: barVerification
            };

        } catch (error) {
            logError('LegalValidationService', 'Error validating single attorney credential', {
                index,
                error: error.message
            });
            return {
                isValid: false,
                errors: [`Credential validation failed: ${error.message}`]
            };
        }
    }

    /**
     * Validate compliance requirements
     * @param {Object} complianceReqs - Compliance requirements
     * @returns {Promise<Object>} Compliance validation result
     */
    async validateComplianceRequirements(complianceReqs) {
        try {
            const validationResult = {
                isValid: true,
                errors: [],
                warnings: [],
                compliance_features: {},
                recommendations: []
            };

            // Trust account management validation
            if (complianceReqs.trust_account_management) {
                const trustValidation = this.validateTrustAccountRequirements(complianceReqs.trust_account_management);
                validationResult.compliance_features.trust_account = trustValidation;
                if (!trustValidation.meets_requirements) {
                    validationResult.warnings.push('Trust account management requirements not fully met');
                }
            }

            // Document retention validation
            if (complianceReqs.document_retention_policies) {
                const retentionValidation = this.validateDocumentRetentionPolicies(complianceReqs.document_retention_policies);
                validationResult.compliance_features.document_retention = retentionValidation;
                if (!retentionValidation.meets_requirements) {
                    validationResult.warnings.push('Document retention policies need attention');
                }
            }

            // Continuing education validation
            if (complianceReqs.continuing_education_tracking) {
                const educationValidation = this.validateContinuingEducationRequirements(complianceReqs.continuing_education_tracking);
                validationResult.compliance_features.continuing_education = educationValidation;
                if (!educationValidation.meets_requirements) {
                    validationResult.warnings.push('Continuing education tracking should be configured');
                }
            }

            // Conflict checking validation
            if (complianceReqs.conflict_checking_system) {
                const conflictValidation = this.validateConflictCheckingRequirements(complianceReqs.conflict_checking_system);
                validationResult.compliance_features.conflict_checking = conflictValidation;
                if (!conflictValidation.meets_requirements) {
                    validationResult.warnings.push('Conflict checking system needs configuration');
                }
            }

            // Generate recommendations based on practice areas and compliance features
            validationResult.recommendations = this.generateComplianceRecommendations(
                complianceReqs,
                validationResult.compliance_features
            );

            return validationResult;

        } catch (error) {
            logError('LegalValidationService', 'Error validating compliance requirements', {
                error: error.message
            });
            return {
                isValid: false,
                errors: [`Compliance validation failed: ${error.message}`]
            };
        }
    }

    /**
     * Validate practice areas selection
     * @param {Array} practiceAreas - Selected practice areas
     * @returns {Object} Practice areas validation result
     */
    validatePracticeAreas(practiceAreas) {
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
            'tax_law',
            'environmental_law',
            'healthcare_law',
            'securities_law',
            'antitrust_law',
            'administrative_law',
            'constitutional_law',
            'contract_law',
            'tort_law'
        ];

        const errors = [];
        const warnings = [];

        if (!Array.isArray(practiceAreas) || practiceAreas.length === 0) {
            errors.push('At least one practice area must be specified');
            return { isValid: false, errors };
        }

        // Check for invalid practice areas
        const invalidAreas = practiceAreas.filter(area => !validPracticeAreas.includes(area));
        if (invalidAreas.length > 0) {
            errors.push(`Invalid practice areas: ${invalidAreas.join(', ')}`);
        }

        // Check for specialized areas requiring additional compliance
        const specializedRequirements = this.getSpecializationRequirements(practiceAreas);
        if (specializedRequirements.length > 0) {
            warnings.push(`Specialized practice areas detected requiring additional compliance: ${specializedRequirements.map(r => r.practice_area).join(', ')}`);
        }

        // Check for conflicting practice areas
        const conflicts = this.checkPracticeAreaConflicts(practiceAreas);
        if (conflicts.length > 0) {
            warnings.push(`Potential practice area conflicts detected: ${conflicts.join(', ')}`);
        }

        return {
            isValid: errors.length === 0,
            errors,
            warnings,
            requires_additional_verification: specializedRequirements.length > 0,
            specialization_requirements: specializedRequirements,
            conflicts: conflicts
        };
    }

    /**
     * Validate malpractice insurance
     * @param {Object} insuranceData - Malpractice insurance data
     * @returns {Object} Insurance validation result
     */
    validateMalpracticeInsurance(insuranceData) {
        const errors = [];
        const warnings = [];

        if (!insuranceData.provider || insuranceData.provider.trim().length < 2) {
            errors.push('Insurance provider is required');
        }

        if (!insuranceData.policy_number || insuranceData.policy_number.trim().length < 5) {
            errors.push('Policy number is required');
        }

        if (!insuranceData.coverage_amount) {
            errors.push('Coverage amount is required');
        } else {
            const amount = this.parseCoverageAmount(insuranceData.coverage_amount);
            if (isNaN(amount)) {
                errors.push('Coverage amount must be a valid number');
            } else if (amount < 100000) {
                errors.push('Minimum coverage amount of $100,000 is typically required');
            } else if (amount < 1000000) {
                warnings.push('Consider increasing coverage to at least $1,000,000 for better protection');
            }
        }

        if (!insuranceData.expiration_date) {
            errors.push('Insurance expiration date is required');
        } else {
            const expirationValidation = this.validateInsuranceExpiration(insuranceData.expiration_date);
            if (!expirationValidation.isValid) {
                errors.push(...expirationValidation.errors);
            }
            if (expirationValidation.warnings?.length > 0) {
                warnings.push(...expirationValidation.warnings);
            }
        }

        // Validate coverage limits
        if (insuranceData.per_claim_limit && insuranceData.aggregate_limit) {
            const perClaim = this.parseCoverageAmount(insuranceData.per_claim_limit);
            const aggregate = this.parseCoverageAmount(insuranceData.aggregate_limit);
            
            if (!isNaN(perClaim) && !isNaN(aggregate) && aggregate < perClaim) {
                errors.push('Aggregate limit must be greater than or equal to per-claim limit');
            }
        }

        return {
            isValid: errors.length === 0,
            errors,
            warnings,
            expiration_warning: warnings.some(w => w.includes('expir'))
        };
    }

    /**
     * Verify bar admission with state bar (simulated for now)
     * @param {string} barNumber - Bar number
     * @param {string} barState - Bar state
     * @returns {Promise<Object>} Verification result
     */
    async verifyBarAdmission(barNumber, barState) {
        try {
            logDebug('LegalValidationService', 'Verifying bar admission', { barNumber, barState });

            // In a real implementation, this would integrate with state bar APIs
            // For now, we simulate the verification process

            // Basic format validation
            if (!/^[A-Z0-9\-]{3,20}$/.test(barNumber)) {
                return {
                    verification_status: 'invalid_format',
                    verified: false,
                    error: 'Invalid bar number format',
                    verified_at: null
                };
            }

            if (!this.validJurisdictions.includes(barState.toUpperCase())) {
                return {
                    verification_status: 'invalid_jurisdiction',
                    verified: false,
                    error: 'Invalid state or jurisdiction',
                    verified_at: null
                };
            }

            // Simulate verification result
            // In production, this would make actual API calls to state bar associations
            const simulatedResults = this.simulateBarVerification(barNumber, barState);

            return {
                verification_status: simulatedResults.status,
                verified: simulatedResults.verified,
                attorney_name: simulatedResults.attorney_name || null,
                admission_date: simulatedResults.admission_date || null,
                status: simulatedResults.bar_status || 'unknown',
                verified_at: simulatedResults.verified ? new Date().toISOString() : null,
                verification_method: 'simulated_api_check',
                notes: simulatedResults.notes || 'Verification requires manual confirmation or API integration'
            };

        } catch (error) {
            logError('LegalValidationService', 'Error verifying bar admission', {
                barNumber,
                barState,
                error: error.message
            });
            return {
                verification_status: 'verification_failed',
                verified: false,
                error: error.message,
                verified_at: null
            };
        }
    }

    /**
     * Get specialization requirements for practice areas
     * @param {Array} practiceAreas - Practice areas
     * @returns {Array} Specialization requirements
     */
    getSpecializationRequirements(practiceAreas) {
        const requirements = {
            'criminal_defense': [
                'criminal_law_certification',
                'court_appointment_eligibility',
                'ethics_training_criminal'
            ],
            'immigration': [
                'federal_authorization',
                'language_requirements',
                'immigration_court_admission'
            ],
            'bankruptcy': [
                'trustee_certification',
                'federal_court_admission',
                'bankruptcy_continuing_education'
            ],
            'tax_law': [
                'tax_court_admission',
                'cpa_license_preferred',
                'tax_law_certification'
            ],
            'securities_law': [
                'series_7_license',
                'sec_registration',
                'securities_law_certification'
            ],
            'patent_law': [
                'patent_bar_admission',
                'technical_background_verification',
                'uspto_registration'
            ]
        };

        return practiceAreas
            .filter(area => requirements[area])
            .map(area => ({
                practice_area: area,
                additional_requirements: requirements[area],
                priority: 'high'
            }));
    }

    /**
     * Check for conflicting practice areas
     * @param {Array} practiceAreas - Practice areas
     * @returns {Array} Potential conflicts
     */
    checkPracticeAreaConflicts(practiceAreas) {
        const conflicts = [];

        // Check for prosecutor/defense conflicts
        if (practiceAreas.includes('criminal_defense') && practiceAreas.includes('prosecution')) {
            conflicts.push('Criminal defense and prosecution may create ethical conflicts');
        }

        // Check for plaintiff/defense conflicts in civil matters
        if (practiceAreas.includes('personal_injury') && practiceAreas.includes('insurance_defense')) {
            conflicts.push('Personal injury plaintiff work and insurance defense may create conflicts');
        }

        // Check for corporate/individual conflicts
        if (practiceAreas.includes('corporate_law') && practiceAreas.includes('employment_law')) {
            conflicts.push('Corporate representation and employee representation may create conflicts');
        }

        return conflicts;
    }

    /**
     * Validate trust account requirements
     * @param {Object} trustAccountReqs - Trust account requirements
     * @returns {Object} Trust account validation
     */
    validateTrustAccountRequirements(trustAccountReqs) {
        const requirements = {
            separate_account_required: true,
            bonding_required: true,
            audit_frequency: 'annual',
            record_keeping_period: 5, // years
            interest_handling: 'required'
        };

        const meetsRequirements = 
            trustAccountReqs.separate_account === true &&
            trustAccountReqs.bonding_coverage >= 100000 &&
            trustAccountReqs.audit_frequency === 'annual';

        return {
            meets_requirements: meetsRequirements,
            minimum_requirements: requirements,
            current_setup: trustAccountReqs,
            recommendations: meetsRequirements ? [] : [
                'Separate trust account required',
                'Minimum $100,000 bonding coverage required',
                'Annual audit required'
            ]
        };
    }

    /**
     * Validate document retention policies
     * @param {Object} retentionPolicies - Document retention policies
     * @returns {Object} Retention policies validation
     */
    validateDocumentRetentionPolicies(retentionPolicies) {
        const minimumRetentionPeriods = {
            client_files: 7, // years
            correspondence: 5,
            financial_records: 7,
            court_documents: 10,
            conflict_checks: 10
        };

        const meetsRequirements = Object.keys(minimumRetentionPeriods).every(docType => {
            const required = minimumRetentionPeriods[docType];
            const current = retentionPolicies[docType];
            return current && current >= required;
        });

        return {
            meets_requirements: meetsRequirements,
            minimum_periods: minimumRetentionPeriods,
            current_policies: retentionPolicies,
            recommendations: meetsRequirements ? [] : [
                'Review retention periods to meet minimum requirements',
                'Implement automated retention policy enforcement',
                'Set up secure document destruction procedures'
            ]
        };
    }

    /**
     * Validate continuing education requirements
     * @param {Object} educationReqs - Continuing education requirements
     * @returns {Object} Education validation
     */
    validateContinuingEducationRequirements(educationReqs) {
        const recommendations = [];

        if (!educationReqs.tracking_enabled) {
            recommendations.push('Enable continuing education tracking');
        }

        if (!educationReqs.deadline_notifications) {
            recommendations.push('Set up deadline notifications for CLE requirements');
        }

        if (!educationReqs.reporting_frequency || educationReqs.reporting_frequency !== 'quarterly') {
            recommendations.push('Quarterly CLE reporting recommended');
        }

        return {
            meets_requirements: recommendations.length === 0,
            current_setup: educationReqs,
            recommendations
        };
    }

    /**
     * Validate conflict checking requirements
     * @param {Object} conflictReqs - Conflict checking requirements
     * @returns {Object} Conflict checking validation
     */
    validateConflictCheckingRequirements(conflictReqs) {
        const recommendations = [];

        if (!conflictReqs.enabled) {
            recommendations.push('Conflict checking system must be enabled');
        }

        if (!conflictReqs.check_frequency || conflictReqs.check_frequency !== 'per_case') {
            recommendations.push('Conflict checks should be performed for every new case');
        }

        if (!conflictReqs.manual_review_required) {
            recommendations.push('Manual review should be required for conflict checking');
        }

        return {
            meets_requirements: recommendations.length === 0,
            current_setup: conflictReqs,
            recommendations
        };
    }

    /**
     * Calculate overall compliance score
     * @param {Object} requirementsStatus - All requirements status
     * @returns {number} Compliance score (0-100)
     */
    calculateComplianceScore(requirementsStatus) {
        let totalScore = 0;
        let maxScore = 0;

        // Base organization data (20 points)
        maxScore += 20;
        if (requirementsStatus.practice_data?.isValid) {
            totalScore += 20;
        }

        // Attorney credentials (30 points)
        maxScore += 30;
        if (requirementsStatus.attorney_credentials?.isValid) {
            totalScore += 30;
        } else if (requirementsStatus.attorney_credentials?.validated_credentials?.length > 0) {
            totalScore += 15; // Partial credit
        }

        // Compliance features (50 points)
        maxScore += 50;
        const complianceFeatures = requirementsStatus.compliance?.compliance_features || {};
        const featureCount = Object.keys(complianceFeatures).length;
        
        if (featureCount > 0) {
            const meetingRequirements = Object.values(complianceFeatures).filter(
                feature => feature.meets_requirements
            ).length;
            totalScore += Math.round((meetingRequirements / featureCount) * 50);
        }

        return Math.round((totalScore / maxScore) * 100);
    }

    /**
     * Generate next steps based on validation results
     * @param {Object} validationResult - Complete validation result
     * @returns {Array} Next steps recommendations
     */
    generateNextSteps(validationResult) {
        const nextSteps = [];

        if (!validationResult.isValid) {
            nextSteps.push('Fix validation errors before proceeding');
            return nextSteps;
        }

        if (validationResult.compliance_score < 80) {
            nextSteps.push('Improve compliance score by addressing missing requirements');
        }

        if (validationResult.requirements_status.attorney_credentials?.verification_pending?.length > 0) {
            nextSteps.push('Complete attorney bar admission verification');
        }

        if (validationResult.warnings.length > 0) {
            nextSteps.push('Review and address compliance warnings');
        }

        if (nextSteps.length === 0) {
            nextSteps.push('Ready to proceed with law firm organization creation');
        }

        return nextSteps;
    }

    // ===========================================
    // HELPER METHODS
    // ===========================================

    /**
     * Get valid US jurisdictions for bar admission
     * @returns {Array} Valid jurisdiction codes
     */
    getValidJurisdictions() {
        return [
            // US States
            'AL', 'AK', 'AZ', 'AR', 'CA', 'CO', 'CT', 'DE', 'FL', 'GA',
            'HI', 'ID', 'IL', 'IN', 'IA', 'KS', 'KY', 'LA', 'ME', 'MD',
            'MA', 'MI', 'MN', 'MS', 'MO', 'MT', 'NE', 'NV', 'NH', 'NJ',
            'NM', 'NY', 'NC', 'ND', 'OH', 'OK', 'OR', 'PA', 'RI', 'SC',
            'SD', 'TN', 'TX', 'UT', 'VT', 'VA', 'WA', 'WV', 'WI', 'WY',
            // Federal jurisdictions
            'DC', 'PR', 'VI', 'GU', 'AS', 'MP'
        ];
    }

    /**
     * Get minimum compliance requirements
     * @returns {Object} Minimum compliance requirements
     */
    getMinimumComplianceRequirements() {
        return {
            malpractice_insurance: {
                minimum_coverage: 100000,
                required_for_practice: true,
                renewal_tracking: true
            },
            trust_account: {
                required_for_practice_areas: ['personal_injury', 'real_estate_law', 'estate_planning'],
                separate_account_required: true,
                bonding_required: true
            },
            continuing_education: {
                required: true,
                tracking_recommended: true,
                deadline_monitoring: true
            },
            conflict_checking: {
                required: true,
                per_case_check: true,
                manual_review: true
            }
        };
    }

    /**
     * Parse coverage amount from string
     * @param {string|number} coverageAmount - Coverage amount
     * @returns {number} Parsed amount
     */
    parseCoverageAmount(coverageAmount) {
        if (typeof coverageAmount === 'number') {
            return coverageAmount;
        }
        
        if (typeof coverageAmount === 'string') {
            // Remove currency symbols and commas
            const cleaned = coverageAmount.replace(/[$,]/g, '');
            return parseFloat(cleaned);
        }
        
        return NaN;
    }

    /**
     * Validate insurance expiration date
     * @param {string} expirationDate - Expiration date
     * @returns {Object} Expiration validation result
     */
    validateInsuranceExpiration(expirationDate) {
        const errors = [];
        const warnings = [];

        if (!/^\d{4}-\d{2}-\d{2}$/.test(expirationDate)) {
            errors.push('Expiration date must be in YYYY-MM-DD format');
            return { isValid: false, errors };
        }

        const expiration = new Date(expirationDate);
        const today = new Date();
        const thirtyDaysFromNow = new Date(today.getTime() + (30 * 24 * 60 * 60 * 1000));
        const ninetyDaysFromNow = new Date(today.getTime() + (90 * 24 * 60 * 60 * 1000));

        if (expiration <= today) {
            errors.push('Malpractice insurance has expired');
        } else if (expiration <= thirtyDaysFromNow) {
            warnings.push('Malpractice insurance expires within 30 days - immediate renewal required');
        } else if (expiration <= ninetyDaysFromNow) {
            warnings.push('Malpractice insurance expires within 90 days - renewal recommended');
        }

        return {
            isValid: errors.length === 0,
            errors,
            warnings,
            days_until_expiration: Math.ceil((expiration - today) / (24 * 60 * 60 * 1000))
        };
    }

    /**
     * Simulate bar verification (placeholder for real API integration)
     * @param {string} barNumber - Bar number
     * @param {string} barState - Bar state
     * @returns {Object} Simulated verification result
     */
    simulateBarVerification(barNumber, barState) {
        // This is a simulation - in production, integrate with actual state bar APIs
        
        // For demo purposes, we'll simulate some results
        const isValidFormat = /^[A-Z0-9\-]{5,15}$/.test(barNumber);
        
        if (!isValidFormat) {
            return {
                status: 'invalid_format',
                verified: false,
                notes: 'Bar number format does not match expected pattern'
            };
        }

        // Simulate different verification outcomes
        const hash = this.simpleHash(barNumber + barState);
        const outcomes = ['verified', 'pending_verification', 'not_found', 'inactive'];
        const outcome = outcomes[hash % outcomes.length];

        switch (outcome) {
            case 'verified':
                return {
                    status: 'verified',
                    verified: true,
                    attorney_name: 'Verified Attorney',
                    admission_date: '2015-06-15',
                    bar_status: 'active',
                    notes: 'Bar admission verified through simulated API check'
                };
            case 'pending_verification':
                return {
                    status: 'pending_verification',
                    verified: false,
                    notes: 'Bar verification pending - manual confirmation required'
                };
            case 'not_found':
                return {
                    status: 'not_found',
                    verified: false,
                    notes: 'Bar number not found in state records'
                };
            case 'inactive':
                return {
                    status: 'inactive',
                    verified: false,
                    notes: 'Bar admission found but status is inactive'
                };
            default:
                return {
                    status: 'verification_failed',
                    verified: false,
                    notes: 'Unable to verify bar admission'
                };
        }
    }

    /**
     * Generate compliance recommendations
     * @param {Object} complianceReqs - Current compliance requirements
     * @param {Object} complianceFeatures - Validated compliance features
     * @returns {Array} Recommendations
     */
    generateComplianceRecommendations(complianceReqs, complianceFeatures) {
        const recommendations = [];

        // Malpractice insurance recommendations
        if (!complianceFeatures.malpractice_insurance?.meets_requirements) {
            recommendations.push({
                category: 'insurance',
                priority: 'high',
                description: 'Set up adequate malpractice insurance coverage',
                action_items: [
                    'Obtain minimum $1M coverage',
                    'Set up renewal notifications',
                    'Verify coverage includes all practice areas'
                ]
            });
        }

        // Trust account recommendations
        if (!complianceFeatures.trust_account?.meets_requirements) {
            recommendations.push({
                category: 'trust_account',
                priority: 'high',
                description: 'Configure trust account management',
                action_items: [
                    'Open separate IOLTA account',
                    'Obtain required bonding',
                    'Set up proper record keeping'
                ]
            });
        }

        // Conflict checking recommendations
        if (!complianceFeatures.conflict_checking?.meets_requirements) {
            recommendations.push({
                category: 'conflict_checking',
                priority: 'critical',
                description: 'Implement conflict checking system',
                action_items: [
                    'Enable per-case conflict checks',
                    'Set up manual review process',
                    'Create conflict database'
                ]
            });
        }

        // Document retention recommendations
        if (!complianceFeatures.document_retention?.meets_requirements) {
            recommendations.push({
                category: 'document_retention',
                priority: 'medium',
                description: 'Update document retention policies',
                action_items: [
                    'Set minimum retention periods',
                    'Implement secure destruction procedures',
                    'Create retention schedule'
                ]
            });
        }

        return recommendations;
    }

    /**
     * Simple hash function for simulation
     * @param {string} str - String to hash
     * @returns {number} Hash value
     */
    simpleHash(str) {
        let hash = 0;
        for (let i = 0; i < str.length; i++) {
            const char = str.charCodeAt(i);
            hash = ((hash << 5) - hash) + char;
            hash = hash & hash; // Convert to 32-bit integer
        }
        return Math.abs(hash);
    }

    /**
     * Validate ethical compliance requirements
     * @param {Object} ethicalReqs - Ethical requirements
     * @returns {Object} Ethical compliance validation
     */
    validateEthicalCompliance(ethicalReqs) {
        const requirements = {
            client_confidentiality_protocols: true,
            conflict_avoidance_procedures: true,
            fee_agreement_standards: true,
            communication_guidelines: true,
            professional_conduct_training: true
        };

        const validationResult = {
            meets_requirements: true,
            missing_requirements: [],
            recommendations: []
        };

        Object.keys(requirements).forEach(requirement => {
            if (!ethicalReqs[requirement]) {
                validationResult.meets_requirements = false;
                validationResult.missing_requirements.push(requirement);
                validationResult.recommendations.push(`Implement ${requirement.replace(/_/g, ' ')}`);
            }
        });

        return validationResult;
    }

    /**
     * Get jurisdiction-specific requirements
     * @param {string} jurisdiction - Jurisdiction code
     * @returns {Object} Jurisdiction requirements
     */
    getJurisdictionRequirements(jurisdiction) {
        // Jurisdiction-specific requirements would be loaded from a database or configuration
        // This is a simplified example
        const specialRequirements = {
            'CA': {
                name: 'California',
                special_requirements: ['California Rules of Professional Conduct', 'MCLE requirements'],
                trust_account_rules: 'California IOLTA rules apply',
                additional_insurance: 'Consider errors and omissions coverage'
            },
            'NY': {
                name: 'New York',
                special_requirements: ['New York Rules of Professional Conduct', 'CLE requirements'],
                trust_account_rules: 'New York IOLA rules apply',
                additional_insurance: 'Professional liability insurance required'
            },
            'FL': {
                name: 'Florida',
                special_requirements: ['Florida Rules of Professional Conduct', 'Trust accounting rules'],
                trust_account_rules: 'Florida trust accounting requirements',
                additional_insurance: 'Professional liability coverage recommended'
            }
        };

        return specialRequirements[jurisdiction.toUpperCase()] || {
            name: 'General',
            special_requirements: ['State-specific professional conduct rules'],
            trust_account_rules: 'State-specific trust account rules apply',
            additional_insurance: 'Professional liability insurance recommended'
        };
    }

    /**
     * Validate complete law firm setup readiness
     * @param {Object} legalData - Complete legal data
     * @returns {Promise<Object>} Setup readiness validation
     */
    async validateSetupReadiness(legalData) {
        try {
            const readinessChecks = {
                basic_info: false,
                attorney_verification: false,
                compliance_setup: false,
                insurance_coverage: false,
                practice_areas: false
            };

            const blockers = [];
            const warnings = [];

            // Check basic information
            if (legalData.name && legalData.type) {
                readinessChecks.basic_info = true;
            } else {
                blockers.push('Complete basic firm information');
            }

            // Check attorney verification
            const credentialsValidation = await this.validateAttorneyCredentials(legalData.attorney_credentials || []);
            if (credentialsValidation.validated_credentials?.length > 0) {
                readinessChecks.attorney_verification = true;
            } else {
                warnings.push('No verified attorney credentials - manual verification may be required');
            }

            // Check practice areas
            if (legalData.legal_practice_data?.practice_areas?.length > 0) {
                readinessChecks.practice_areas = true;
            } else {
                blockers.push('Select at least one practice area');
            }

            // Check compliance setup
            const complianceValidation = await this.validateComplianceRequirements(legalData.compliance_requirements || {});
            if (complianceValidation.compliance_features && Object.keys(complianceValidation.compliance_features).length > 0) {
                readinessChecks.compliance_setup = true;
            } else {
                warnings.push('Compliance features not configured - can be set up after organization creation');
            }

            // Check insurance coverage
            if (legalData.attorney_credentials?.some(cred => cred.malpractice_insurance)) {
                readinessChecks.insurance_coverage = true;
            } else {
                warnings.push('Malpractice insurance not provided - recommended for legal practice');
            }

            const readyToCreateOrganization = readinessChecks.basic_info && readinessChecks.practice_areas && blockers.length === 0;

            return {
                ready: readyToCreateOrganization,
                readiness_checks: readinessChecks,
                blockers,
                warnings,
                recommendation: readyToCreateOrganization ? 
                    'Ready to create law firm organization' : 
                    'Address blocking issues before proceeding'
            };

        } catch (error) {
            logError('LegalValidationService', 'Error validating setup readiness', { error: error.message });
            return {
                ready: false,
                readiness_checks: {},
                blockers: ['Validation error occurred'],
                warnings: [],
                recommendation: 'Fix validation errors and try again'
            };
        }
    }
}

export default LegalValidationService;