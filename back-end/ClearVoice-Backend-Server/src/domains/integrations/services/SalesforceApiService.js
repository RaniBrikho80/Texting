import { logInfo, logError, logWarn, logDebug } from '../../../../logger.js';
import SalesforceCredentialsService from './SalesforceCredentialsService.js';

/**
 * SalesforceApiService
 * Handles all Salesforce API operations with organization-aware credentials
 */
class SalesforceApiService {
    constructor() {
        this.apiVersion = 'v58.0'; // Salesforce API version
    }

    /**
     * Make authenticated request to Salesforce API
     */
    async makeRequest(organizationId, endpoint, options = {}) {
        try {
            // Get valid access token (auto-refreshes if needed)
            const tokenResult = await SalesforceCredentialsService.getValidAccessToken(organizationId);
            if (!tokenResult.success) {
                throw new Error(`Failed to get access token: ${tokenResult.error}`);
            }

            const { accessToken } = tokenResult;

            // Get instance URL
            const credResult = await SalesforceCredentialsService.getCredentials(organizationId);
            if (!credResult.success) {
                throw new Error(`Failed to get credentials: ${credResult.error}`);
            }

            const { instanceUrl } = credResult.credentials;

            // Construct full URL
            const url = `${instanceUrl}/services/data/${this.apiVersion}${endpoint}`;

            // Make request
            const response = await fetch(url, {
                ...options,
                headers: {
                    'Authorization': `Bearer ${accessToken}`,
                    'Content-Type': 'application/json',
                    ...options.headers
                }
            });

            // Handle response
            if (!response.ok) {
                const errorData = await response.json().catch(() => ({ error: response.statusText }));
                
                // If unauthorized, token might have expired mid-request
                if (response.status === 401) {
                    logWarn('SalesforceApiService', 'Received 401, attempting token refresh', { organizationId });
                    await SalesforceCredentialsService.refreshAccessToken(organizationId);
                    throw new Error('Token expired, please retry request');
                }
                
                throw new Error(errorData[0]?.message || errorData.error || `Salesforce API error: ${response.status}`);
            }

            const data = await response.json();
            return { success: true, data };
        } catch (error) {
            logError('SalesforceApiService', 'API request failed', { organizationId, endpoint, error });
            return { success: false, error: error.message };
        }
    }

    /**
     * Create a Lead in Salesforce
     */
    async createLead(organizationId, leadData) {
        try {
            logInfo('SalesforceApiService', 'Creating Lead', { organizationId, leadData });

            const { FirstName, LastName, Company, Phone, Email, ...otherFields } = leadData;

            // Validate required fields
            if (!LastName || !Company) {
                throw new Error('LastName and Company are required for Lead creation');
            }

            const payload = {
                LastName,
                Company,
                ...(FirstName && { FirstName }),
                ...(Phone && { Phone }),
                ...(Email && { Email }),
                ...otherFields // Additional custom fields
            };

            const result = await this.makeRequest(organizationId, '/sobjects/Lead', {
                method: 'POST',
                body: JSON.stringify(payload)
            });

            if (!result.success) {
                throw new Error(result.error);
            }

            logInfo('SalesforceApiService', 'Lead created successfully', { 
                organizationId, 
                leadId: result.data.id 
            });

            return {
                success: true,
                recordId: result.data.id,
                data: result.data
            };
        } catch (error) {
            logError('SalesforceApiService', 'Failed to create Lead', { organizationId, error });
            return { success: false, error: error.message };
        }
    }

    /**
     * Create a Case in Salesforce
     */
    async createCase(organizationId, caseData) {
        try {
            logInfo('SalesforceApiService', 'Creating Case', { organizationId, caseData });

            const { subject, description, origin, priority, status, ...otherFields } = caseData;

            // Validate required fields
            if (!subject) {
                throw new Error('Subject is required for Case creation');
            }

            const payload = {
                Subject: subject,
                ...(description && { Description: description }),
                ...(origin && { Origin: origin }),
                ...(priority && { Priority: priority }),
                ...(status && { Status: status }),
                ...otherFields // Additional custom fields
            };

            const result = await this.makeRequest(organizationId, '/sobjects/Case', {
                method: 'POST',
                body: JSON.stringify(payload)
            });

            if (!result.success) {
                throw new Error(result.error);
            }

            logInfo('SalesforceApiService', 'Case created successfully', { 
                organizationId, 
                caseId: result.data.id 
            });

            return {
                success: true,
                recordId: result.data.id,
                data: result.data
            };
        } catch (error) {
            logError('SalesforceApiService', 'Failed to create Case', { organizationId, error });
            return { success: false, error: error.message };
        }
    }

    /**
     * Create a Contact in Salesforce
     */
    async createContact(organizationId, contactData) {
        try {
            logInfo('SalesforceApiService', 'Creating Contact', { organizationId, contactData });

            const { firstName, lastName, phone, email, accountId, ...otherFields } = contactData;

            // Validate required fields
            if (!lastName) {
                throw new Error('LastName is required for Contact creation');
            }

            const payload = {
                LastName: lastName,
                ...(firstName && { FirstName: firstName }),
                ...(phone && { Phone: phone }),
                ...(email && { Email: email }),
                ...(accountId && { AccountId: accountId }),
                ...otherFields // Additional custom fields
            };

            const result = await this.makeRequest(organizationId, '/sobjects/Contact', {
                method: 'POST',
                body: JSON.stringify(payload)
            });

            if (!result.success) {
                throw new Error(result.error);
            }

            logInfo('SalesforceApiService', 'Contact created successfully', { 
                organizationId, 
                contactId: result.data.id 
            });

            return {
                success: true,
                recordId: result.data.id,
                data: result.data
            };
        } catch (error) {
            logError('SalesforceApiService', 'Failed to create Contact', { organizationId, error });
            return { success: false, error: error.message };
        }
    }

    /**
     * Create a custom object record in Salesforce
     */
    async createCustomObject(organizationId, objectType, objectData) {
        try {
            logInfo('SalesforceApiService', 'Creating custom object', { organizationId, objectType, objectData });

            const result = await this.makeRequest(organizationId, `/sobjects/${objectType}`, {
                method: 'POST',
                body: JSON.stringify(objectData)
            });

            if (!result.success) {
                throw new Error(result.error);
            }

            logInfo('SalesforceApiService', 'Custom object created successfully', { 
                organizationId, 
                objectType,
                recordId: result.data.id 
            });

            return {
                success: true,
                recordId: result.data.id,
                data: result.data
            };
        } catch (error) {
            logError('SalesforceApiService', 'Failed to create custom object', { organizationId, objectType, error });
            return { success: false, error: error.message };
        }
    }

    /**
     * Update a record in Salesforce
     */
    async updateRecord(organizationId, objectType, recordId, updateData) {
        try {
            logInfo('SalesforceApiService', 'Updating record', { organizationId, objectType, recordId });

            const result = await this.makeRequest(organizationId, `/sobjects/${objectType}/${recordId}`, {
                method: 'PATCH',
                body: JSON.stringify(updateData)
            });

            if (!result.success) {
                throw new Error(result.error);
            }

            logInfo('SalesforceApiService', 'Record updated successfully', { organizationId, objectType, recordId });
            return { success: true };
        } catch (error) {
            logError('SalesforceApiService', 'Failed to update record', { organizationId, objectType, recordId, error });
            return { success: false, error: error.message };
        }
    }

    /**
     * Query Salesforce using SOQL
     */
    async query(organizationId, soqlQuery) {
        try {
            logDebug('SalesforceApiService', 'Executing SOQL query', { organizationId, soqlQuery });

            const encodedQuery = encodeURIComponent(soqlQuery);
            const result = await this.makeRequest(organizationId, `/query?q=${encodedQuery}`, {
                method: 'GET'
            });

            if (!result.success) {
                throw new Error(result.error);
            }

            logDebug('SalesforceApiService', 'Query executed successfully', { 
                organizationId, 
                recordCount: result.data.totalSize 
            });

            return {
                success: true,
                records: result.data.records,
                totalSize: result.data.totalSize,
                done: result.data.done
            };
        } catch (error) {
            logError('SalesforceApiService', 'Query failed', { organizationId, soqlQuery, error });
            return { success: false, error: error.message };
        }
    }

    /**
     * Get available Salesforce objects (for field mapping UI)
     */
    async getAvailableObjects(organizationId) {
        try {
            logDebug('SalesforceApiService', 'Fetching available objects', { organizationId });

            const result = await this.makeRequest(organizationId, '/sobjects', {
                method: 'GET'
            });

            if (!result.success) {
                throw new Error(result.error);
            }

            // Filter to commonly used objects
            const commonObjects = result.data.sobjects.filter(obj => 
                ['Lead', 'Contact', 'Case', 'Account', 'Opportunity'].includes(obj.name) ||
                obj.name.endsWith('__c') // Custom objects
            );

            logDebug('SalesforceApiService', 'Available objects retrieved', { 
                organizationId, 
                objectCount: commonObjects.length 
            });

            return {
                success: true,
                objects: commonObjects.map(obj => ({
                    name: obj.name,
                    label: obj.label,
                    custom: obj.custom
                }))
            };
        } catch (error) {
            logError('SalesforceApiService', 'Failed to get available objects', { organizationId, error });
            return { success: false, error: error.message };
        }
    }

    /**
     * Get fields for a specific Salesforce object (for field mapping UI)
     */
    async getObjectFields(organizationId, objectType) {
        try {
            logDebug('SalesforceApiService', 'Fetching object fields', { organizationId, objectType });

            const result = await this.makeRequest(organizationId, `/sobjects/${objectType}/describe`, {
                method: 'GET'
            });

            if (!result.success) {
                throw new Error(result.error);
            }

            const fields = result.data.fields.map(field => ({
                name: field.name,
                label: field.label,
                type: field.type,
                required: !field.nillable && !field.defaultedOnCreate,
                updateable: field.updateable,
                custom: field.custom
            }));

            logDebug('SalesforceApiService', 'Object fields retrieved', { 
                organizationId, 
                objectType,
                fieldCount: fields.length 
            });

            return {
                success: true,
                fields
            };
        } catch (error) {
            logError('SalesforceApiService', 'Failed to get object fields', { organizationId, objectType, error });
            return { success: false, error: error.message };
        }
    }

    /**
     * Check if intake data is complete for Mike Morse Law Firm
     * Complete intake requires key mandatory fields to be present
     * 
     * Philosophy: We distinguish between:
     * - Truly required fields (name, phone, case type, incident details)
     * - Fields that should be collected but can be "Unknown" or "None" (email, medical info)
     * - Optional contextual fields that enrich the intake but aren't blockers
     * 
     * This ensures legitimate complete intakes reach the Opportunity path
     */
    isCompleteIntake(intakeData) {
        // Absolutely required fields - must have actual values (not just present)
        const criticalRequiredFields = [
            'full_legal_name',
            'phone_number',
            'case_type',
            'incident_date',
            'incident_summary',
            'injured'  // Boolean, so undefined/null check is fine
        ];

        // Important fields that should be present (can be "Unknown", "None", empty string is OK if explicitly set)
        // These indicate the agent ASKED but caller may not have provided details
        const importantFields = [
            'text_permissions',  // Boolean
            'incident_location',
            'medical_facility',
            'treatment',
            'insurance_status',
            'lead_source'
        ];

        // Check critical fields - must have actual values
        const missingCriticalFields = criticalRequiredFields.filter(field => {
            const value = intakeData[field];
            // For booleans, check undefined/null only. For strings, check for actual content
            if (typeof value === 'boolean') {
                return value === undefined || value === null;
            }
            return !value || (typeof value === 'string' && value.trim() === '');
        });

        // Check important fields - must be present (even if "Unknown")
        const missingImportantFields = importantFields.filter(field => {
            const value = intakeData[field];
            // Just check if defined - "Unknown", "None", "" are all acceptable
            return value === undefined || value === null;
        });

        // Check dog bite specific fields ONLY if this is a dog bite case
        let missingDogBiteFields = [];
        const isDogBiteCase = intakeData.case_type && 
                              (intakeData.case_type.toLowerCase().includes('dog') || 
                               intakeData.case_type.toLowerCase().includes('bite'));
        
        if (isDogBiteCase) {
            const dogBiteFields = [
                'dog_owner_name',
                'dog_vaccination_status',
                'police_report_filed'
            ];
            missingDogBiteFields = dogBiteFields.filter(field => 
                intakeData[field] === undefined || intakeData[field] === null
            );
        }

        const allMissingFields = [...missingCriticalFields, ...missingImportantFields, ...missingDogBiteFields];

        return {
            isComplete: allMissingFields.length === 0,
            missingFields: allMissingFields,
            isDogBiteCase
        };
    }

    /**
     * Create Person Account in Salesforce
     * Person Accounts combine Account and Contact into one record
     * Note: Person Accounts are enabled by default in Mike Morse's org
     */
    async createPersonAccount(organizationId, contactData) {
        try {
            logInfo('SalesforceApiService', 'Creating Person Account', { organizationId });

            // Split name into first and last
            const fullName = contactData.full_legal_name || '';
            const nameParts = fullName.trim().split(' ').filter(Boolean); // Remove empty parts
            
            // Handle edge cases for name parsing
            let firstName = '';
            let lastName = 'Unknown';
            
            if (nameParts.length === 0) {
                // No name provided
                firstName = '';
                lastName = 'Unknown';
            } else if (nameParts.length === 1) {
                // Only one name part (could be first or last)
                firstName = '';
                lastName = nameParts[0];
            } else {
                // Multiple name parts
                firstName = nameParts.slice(0, -1).join(' ');
                lastName = nameParts[nameParts.length - 1];
            }

            const payload = {
                FirstName: firstName || undefined, // Don't send empty string
                LastName: lastName, // Required field
                PersonEmail: contactData.email_address,
                Phone: contactData.phone_number || contactData.MM_Phone__c
            };

            // Remove undefined fields
            Object.keys(payload).forEach(key => 
                payload[key] === undefined && delete payload[key]
            );

            const result = await this.makeRequest(organizationId, '/sobjects/Account', {
                method: 'POST',
                body: JSON.stringify(payload)
            });

            if (!result.success) {
                throw new Error(result.error);
            }

            logInfo('SalesforceApiService', 'Person Account created successfully', { 
                organizationId, 
                accountId: result.data.id 
            });

            return {
                success: true,
                recordId: result.data.id,
                data: result.data
            };
        } catch (error) {
            logError('SalesforceApiService', 'Failed to create Person Account', { organizationId, error });
            return { success: false, error: error.message };
        }
    }

    /**
     * Create Opportunity (Intake) in Salesforce
     */
    async createOpportunity(organizationId, opportunityData) {
        try {
            logInfo('SalesforceApiService', 'Creating Opportunity (Intake)', { organizationId });

            const result = await this.makeRequest(organizationId, '/sobjects/Opportunity', {
                method: 'POST',
                body: JSON.stringify(opportunityData)
            });

            if (!result.success) {
                throw new Error(result.error);
            }

            logInfo('SalesforceApiService', 'Opportunity created successfully', { 
                organizationId, 
                opportunityId: result.data.id 
            });

            return {
                success: true,
                recordId: result.data.id,
                data: result.data
            };
        } catch (error) {
            logError('SalesforceApiService', 'Failed to create Opportunity', { organizationId, error });
            return { success: false, error: error.message };
        }
    }

    /**
     * Submit intake data to Salesforce based on integration configuration
     * Implements hybrid Lead/Opportunity routing for Mike Morse Law Firm:
     * - Partial intake (missing any of 12 required fields) → Create Lead
     * - Complete intake (all 12 fields present) → Create Person Account + Opportunity
     */
    async submitIntakeData(organizationId, integrationConfig, intakeData) {
        try {
            logInfo('SalesforceApiService', 'Submitting intake data', { 
                organizationId, 
                objectType: integrationConfig.salesforce_object_type 
            });

            // Check if this is a complete or partial intake
            const { isComplete, missingFields } = this.isCompleteIntake(intakeData);
            
            logInfo('SalesforceApiService', 'Intake completeness check', {
                isComplete,
                missingFields,
                providedFields: Object.keys(intakeData)
            });

            let result;

            if (!isComplete) {
                // PARTIAL INTAKE → Create Lead
                logInfo('SalesforceApiService', 'Creating Lead for partial intake', { 
                    missingFields 
                });

                result = await this.createPartialIntakeLead(organizationId, intakeData, integrationConfig.field_mappings);
                
                if (!result.success) {
                    throw new Error(result.error);
                }

                return {
                    success: true,
                    recordId: result.recordId,
                    objectType: 'Lead',
                    submissionPath: 'partial_intake',
                    missingFields,
                    submittedData: result.submittedData
                };

            } else {
                // COMPLETE INTAKE → Create Person Account + Opportunity
                logInfo('SalesforceApiService', 'Creating Person Account + Opportunity for complete intake');

                result = await this.createCompleteIntakeOpportunity(organizationId, intakeData, integrationConfig.field_mappings);
                
                if (!result.success) {
                    throw new Error(result.error);
                }

                return {
                    success: true,
                    recordId: result.opportunityId,
                    accountId: result.accountId,
                    objectType: 'Opportunity',
                    submissionPath: 'complete_intake',
                    submittedData: result.submittedData
                };
            }

        } catch (error) {
            logError('SalesforceApiService', 'Failed to submit intake data', { organizationId, error });
            return { success: false, error: error.message };
        }
    }

    /**
     * Create Lead for partial intake (missing some required fields)
     * Uses ONLY standard Lead fields to avoid "No such column" errors
     * Custom fields exist on Intake__c object, not on Lead object
     */
    async createPartialIntakeLead(organizationId, intakeData, fieldMappings = {}) {
        try {
            // Split name into first and last
            const fullName = intakeData.full_legal_name || 'Unknown Caller';
            const nameParts = fullName.trim().split(' ');
            const firstName = nameParts.slice(0, -1).join(' ') || '';
            const lastName = nameParts.slice(-1)[0] || fullName;

            // Build Lead payload with ONLY standard Salesforce Lead fields
            // Custom fields (Injured__c, Case_Type__c, etc.) exist on Intake__c, not Lead
            const leadData = {
                FirstName: firstName || undefined,
                LastName: lastName,
                Company: 'Mike Morse Law Firm - Intake', // Required for Lead
                Phone: intakeData.phone_number,
                Email: intakeData.email_address,
                LeadSource: intakeData.lead_source || undefined, // Must come from caller's response to "How did you hear about us?"
                Description: this.buildLeadDescription(intakeData)
            };
            
            // Remove undefined fields
            Object.keys(leadData).forEach(key => 
                leadData[key] === undefined && delete leadData[key]
            );

            const result = await this.createLead(organizationId, leadData);
            
            if (result.success) {
                logInfo('SalesforceApiService', 'Lead created successfully with standard fields', {
                    organizationId,
                    submittedFields: Object.keys(leadData)
                });
            }
            
            return {
                success: result.success,
                recordId: result.recordId,
                submittedData: leadData,
                error: result.error
            };

        } catch (error) {
            logError('SalesforceApiService', 'Failed to create partial intake Lead', { organizationId, error });
            return { success: false, error: error.message };
        }
    }

    /**
     * Create Person Account + Opportunity for complete intake
     */
    async createCompleteIntakeOpportunity(organizationId, intakeData, fieldMappings = {}) {
        try {
            // Step 1: Create Person Account
            const accountResult = await this.createPersonAccount(organizationId, intakeData);
            
            if (!accountResult.success) {
                throw new Error(`Failed to create Person Account: ${accountResult.error}`);
            }

            const accountId = accountResult.recordId;

            // Step 2: Create Opportunity (Intake) linked to Person Account
            const opportunityData = this.buildOpportunityData(intakeData, accountId);
            
            const oppResult = await this.createOpportunity(organizationId, opportunityData);
            
            if (!oppResult.success) {
                // Account created but Opportunity failed - log for manual cleanup
                logError('SalesforceApiService', 'Opportunity creation failed after Account created', {
                    organizationId,
                    accountId,
                    error: oppResult.error
                });
                throw new Error(`Opportunity creation failed: ${oppResult.error}`);
            }

            return {
                success: true,
                accountId,
                opportunityId: oppResult.recordId,
                submittedData: {
                    account: accountResult.data,
                    opportunity: opportunityData
                }
            };

        } catch (error) {
            logError('SalesforceApiService', 'Failed to create complete intake', { organizationId, error });
            return { success: false, error: error.message };
        }
    }

    /**
     * Build Opportunity data payload for Mike Morse Law Firm
     * Includes comprehensive intake fields for complete case documentation
     */
    buildOpportunityData(intakeData, accountId) {
        // Split name for Name field (Opportunity uses "Name" not FirstName/LastName)
        const fullName = intakeData.full_legal_name || 'Intake';
        
        // Build comprehensive additional notes including all intake details
        const comprehensiveNotes = this.buildComprehensiveNotes(intakeData);
        
        const payload = {
            // Standard Opportunity fields
            Name: `${fullName} - ${intakeData.case_type || 'Intake'}`,
            AccountId: accountId,
            // CloseDate intentionally omitted - filled when intake is fully processed by Mike Morse team
            StageName: 'Initial Contact',
            LeadSource: intakeData.lead_source || undefined,
            Type: intakeData.case_type,

            // Mike Morse custom fields (only fields that exist on Opportunity object)
            // Core intake fields
            MM_Incident_Date__c: intakeData.incident_date,
            mm_Additional_Notes__c: comprehensiveNotes, // Now includes ALL intake details
            mm_Injured_2__c: intakeData.injured === true ? 'Yes' : 'No',
            MM_Injury_Details__c: intakeData.treatment,
            MM_Phone__c: intakeData.phone_number,
            Person_Email__c: intakeData.email_address,
            MM_Police_Report_Number__c: intakeData.police_report_number,
            mm_Texting_Allowed__c: intakeData.text_permissions === true ? 'Yes' : 'No',
            Kluiq_ID__c: intakeData.kluiq_id,
            
            // New comprehensive fields
            // Note: These field names are placeholders - adjust to match actual Salesforce custom field names
            Intake_Category__c: intakeData.intake_category,
            Incident_Location__c: intakeData.incident_location,
            Medical_Facility__c: intakeData.medical_facility,
            Follow_Up_Appointments__c: intakeData.follow_up_appointments,
            Has_Photos__c: intakeData.has_photos === true ? 'Yes' : 'No',
            Impact_on_Work__c: intakeData.impact_on_work,
            Impact_on_Daily_Life__c: intakeData.impact_on_daily_life,
            Insurance_Status__c: intakeData.insurance_status,
            
            // Dog bite specific fields
            Dog_Owner_Name__c: intakeData.dog_owner_name,
            Dog_Owner_Address__c: intakeData.dog_owner_address,
            Dog_Vaccination_Status__c: intakeData.dog_vaccination_status,
            Police_Report_Filed__c: intakeData.police_report_filed,
            
            mm_Intake_Agent__c: null, // Will be set by workflow/automation if needed
            mm_Primary_Contact__c: null // Contact lookup - can be set later
        };

        // Remove null/undefined fields to avoid Salesforce errors
        Object.keys(payload).forEach(key => 
            (payload[key] === null || payload[key] === undefined) && delete payload[key]
        );

        return payload;
    }

    /**
     * Build comprehensive notes including all intake details
     * Used when custom fields don't exist in Salesforce or for additional context
     */
    buildComprehensiveNotes(intakeData) {
        const sections = [];
        
        // Basic incident details
        if (intakeData.incident_summary) {
            sections.push(`INCIDENT DETAILS:\n${intakeData.incident_summary}`);
        }
        
        if (intakeData.incident_location) {
            sections.push(`Location: ${intakeData.incident_location}`);
        }
        
        if (intakeData.incident_date) {
            sections.push(`Date: ${intakeData.incident_date}`);
        }
        
        if (intakeData.intake_category) {
            sections.push(`Category: ${intakeData.intake_category}`);
        }
        
        // Medical information
        const medicalInfo = [];
        if (intakeData.medical_facility) {
            medicalInfo.push(`Facility: ${intakeData.medical_facility}`);
        }
        if (intakeData.treatment) {
            medicalInfo.push(`Treatment: ${intakeData.treatment}`);
        }
        if (intakeData.follow_up_appointments) {
            medicalInfo.push(`Follow-up: ${intakeData.follow_up_appointments}`);
        }
        if (medicalInfo.length > 0) {
            sections.push(`MEDICAL INFORMATION:\n${medicalInfo.join('\n')}`);
        }
        
        // Impact assessment
        const impactInfo = [];
        if (intakeData.impact_on_work) {
            impactInfo.push(`Work Impact: ${intakeData.impact_on_work}`);
        }
        if (intakeData.impact_on_daily_life) {
            impactInfo.push(`Daily Life Impact: ${intakeData.impact_on_daily_life}`);
        }
        if (impactInfo.length > 0) {
            sections.push(`IMPACT ASSESSMENT:\n${impactInfo.join('\n')}`);
        }
        
        // Dog bite specific
        const dogBiteInfo = [];
        if (intakeData.dog_owner_name) {
            dogBiteInfo.push(`Owner Name: ${intakeData.dog_owner_name}`);
        }
        if (intakeData.dog_owner_address) {
            dogBiteInfo.push(`Owner Address: ${intakeData.dog_owner_address}`);
        }
        if (intakeData.dog_vaccination_status) {
            dogBiteInfo.push(`Vaccination Status: ${intakeData.dog_vaccination_status}`);
        }
        if (dogBiteInfo.length > 0) {
            sections.push(`DOG OWNER INFORMATION:\n${dogBiteInfo.join('\n')}`);
        }
        
        // Documentation and reports
        const docInfo = [];
        if (intakeData.has_photos !== undefined) {
            docInfo.push(`Photos Available: ${intakeData.has_photos ? 'Yes' : 'No'}`);
        }
        if (intakeData.police_report_filed) {
            docInfo.push(`Police Report: ${intakeData.police_report_filed}`);
        }
        if (intakeData.police_report_number) {
            docInfo.push(`Report Number: ${intakeData.police_report_number}`);
        }
        if (docInfo.length > 0) {
            sections.push(`DOCUMENTATION:\n${docInfo.join('\n')}`);
        }
        
        // Insurance
        if (intakeData.insurance_status) {
            sections.push(`INSURANCE STATUS:\n${intakeData.insurance_status}`);
        }
        
        // Additional notes
        if (intakeData.additional_notes) {
            sections.push(`ADDITIONAL NOTES:\n${intakeData.additional_notes}`);
        }
        
        return sections.join('\n\n') || intakeData.incident_summary || 'Intake information collected via AI Receptionist';
    }

    /**
     * Build description field for Lead from available intake data
     * Uses comprehensive notes to capture all intake details since Leads
     * don't have the custom fields that Opportunities have
     */
    buildLeadDescription(intakeData) {
        // For partial intakes (Leads), use the comprehensive notes format
        // to ensure no data is lost even if intake is incomplete
        return this.buildComprehensiveNotes(intakeData);
    }
}

export default new SalesforceApiService();
