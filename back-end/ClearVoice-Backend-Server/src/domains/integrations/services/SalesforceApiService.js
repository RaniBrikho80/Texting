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
     * Complete intake has 8 required fields (matches intake agent prompt)
     * Additional optional fields: treatment, lead_source, police_report_number, kluiq_id
     */
    isCompleteIntake(intakeData) {
        const requiredFields = [
            'full_legal_name',
            'phone_number',
            'email_address',
            'text_permissions',
            'case_type',
            'incident_date',
            'incident_summary',
            'injured'
        ];

        const missingFields = requiredFields.filter(field => 
            intakeData[field] === undefined || 
            intakeData[field] === null || 
            intakeData[field] === ''
        );

        return {
            isComplete: missingFields.length === 0,
            missingFields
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
     * Uses field mappings to dynamically build the Salesforce payload
     * Gracefully handles fields that don't exist in Salesforce
     */
    async createPartialIntakeLead(organizationId, intakeData, fieldMappings = {}) {
        try {
            // Split name into first and last
            const fullName = intakeData.full_legal_name || 'Unknown Caller';
            const nameParts = fullName.trim().split(' ');
            const firstName = nameParts.slice(0, -1).join(' ') || '';
            const lastName = nameParts.slice(-1)[0] || fullName;

            // Build Lead payload with standard fields
            const leadData = {
                FirstName: firstName || undefined,
                LastName: lastName,
                Company: 'Mike Morse Law Firm - Intake', // Required for Lead
                Phone: intakeData.phone_number,
                Email: intakeData.email_address,
                LeadSource: intakeData.lead_source || 'AI Receptionist',
                Description: this.buildLeadDescription(intakeData)
            };

            // Dynamically add custom fields based on field mappings
            const customFields = {};
            for (const [intakeField, salesforceField] of Object.entries(fieldMappings)) {
                // Skip standard fields we already set above
                if (['full_legal_name', 'phone_number', 'email_address', 'lead_source'].includes(intakeField)) {
                    continue;
                }

                // Skip incident_summary - we build it into Description
                if (intakeField === 'incident_summary') {
                    continue;
                }

                // Add the field if it exists in intake data
                if (intakeData[intakeField] !== undefined && intakeData[intakeField] !== null) {
                    customFields[salesforceField] = intakeData[intakeField];
                }
            }

            // Try to create Lead with custom fields, falling back to standard fields if custom fields don't exist
            const fieldsToTry = { ...leadData, ...customFields };
            
            // Remove undefined fields
            Object.keys(fieldsToTry).forEach(key => 
                fieldsToTry[key] === undefined && delete fieldsToTry[key]
            );

            let result = await this.createLead(organizationId, fieldsToTry);
            
            // If failed due to missing custom fields, retry with only standard Lead fields
            if (!result.success && result.error && result.error.includes('No such column')) {
                logInfo('SalesforceApiService', 'Custom fields not available on Lead object, retrying with standard fields only', {
                    organizationId,
                    attemptedFields: Object.keys(fieldsToTry),
                    error: result.error
                });

                // Retry with only standard Lead fields
                const standardLeadData = { ...leadData };
                Object.keys(standardLeadData).forEach(key => 
                    standardLeadData[key] === undefined && delete standardLeadData[key]
                );

                result = await this.createLead(organizationId, standardLeadData);
                
                if (result.success) {
                    logInfo('SalesforceApiService', 'Lead created successfully with standard fields only', {
                        organizationId,
                        submittedFields: Object.keys(standardLeadData)
                    });
                }

                return {
                    success: result.success,
                    recordId: result.recordId,
                    submittedData: standardLeadData,
                    error: result.error,
                    warning: 'Custom fields not available on Lead object - submitted with standard fields only'
                };
            }
            
            return {
                success: result.success,
                recordId: result.recordId,
                submittedData: fieldsToTry,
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
     */
    buildOpportunityData(intakeData, accountId) {
        // Split name for Name field (Opportunity uses "Name" not FirstName/LastName)
        const fullName = intakeData.full_legal_name || 'Intake';
        
        return {
            // Standard Opportunity fields
            Name: `${fullName} - ${intakeData.case_type || 'Intake'}`,
            AccountId: accountId,
            CloseDate: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString().split('T')[0], // 30 days from now
            StageName: 'Initial Contact',
            LeadSource: intakeData.lead_source || 'AI Receptionist',
            Type: intakeData.case_type,

            // Mike Morse custom fields
            MM_Incident_Date__c: intakeData.incident_date,
            mm_Additional_Notes__c: intakeData.incident_summary,
            mm_Injured_2__c: intakeData.injured === true ? 'Yes' : 'No',
            MM_Injury_Details__c: intakeData.treatment,
            MM_Phone__c: intakeData.phone_number,
            Person_Email__c: intakeData.email_address,
            MM_Police_Report_Number__c: intakeData.police_report_number,
            Kluiq_ID__c: intakeData.kluiq_id,
            Text_Permission__c: intakeData.text_permissions === true ? 'Yes' : 'No',
            mm_Intake_Agent__c: null, // Will be set by workflow/automation if needed
            mm_Primary_Contact__c: null // Contact lookup - can be set later
        };
    }

    /**
     * Build description field for Lead from available intake data
     */
    buildLeadDescription(intakeData) {
        const parts = [];
        
        if (intakeData.case_type) {
            parts.push(`Case Type: ${intakeData.case_type}`);
        }
        if (intakeData.incident_date) {
            parts.push(`Incident Date: ${intakeData.incident_date}`);
        }
        if (intakeData.incident_summary) {
            parts.push(`Incident: ${intakeData.incident_summary}`);
        }
        if (intakeData.injured !== undefined) {
            parts.push(`Injured: ${intakeData.injured ? 'Yes' : 'No'}`);
        }
        if (intakeData.treatment) {
            parts.push(`Treatment: ${intakeData.treatment}`);
        }
        if (intakeData.police_report_number) {
            parts.push(`Police Report: ${intakeData.police_report_number}`);
        }
        if (intakeData.kluiq_id) {
            parts.push(`Kluiq ID: ${intakeData.kluiq_id}`);
        }
        if (intakeData.text_permissions !== undefined) {
            parts.push(`Text Permission: ${intakeData.text_permissions ? 'Yes' : 'No'}`);
        }

        return parts.join('\n') || 'Intake information collected via AI Receptionist';
    }
}

export default new SalesforceApiService();
