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

            const { firstName, lastName, company, phone, email, ...otherFields } = leadData;

            // Validate required fields
            if (!lastName || !company) {
                throw new Error('LastName and Company are required for Lead creation');
            }

            const payload = {
                LastName: lastName,
                Company: company,
                ...(firstName && { FirstName: firstName }),
                ...(phone && { Phone: phone }),
                ...(email && { Email: email }),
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
     * Submit intake data to Salesforce based on integration configuration
     */
    async submitIntakeData(organizationId, integrationConfig, intakeData) {
        try {
            logInfo('SalesforceApiService', 'Submitting intake data', { 
                organizationId, 
                objectType: integrationConfig.salesforce_object_type 
            });

            const { salesforce_object_type, field_mappings, additional_fields } = integrationConfig;

            // Map intake data to Salesforce fields using field_mappings
            const salesforceData = {};
            
            // Apply field mappings
            if (field_mappings && typeof field_mappings === 'object') {
                Object.keys(field_mappings).forEach(intakeField => {
                    const salesforceField = field_mappings[intakeField];
                    if (intakeData[intakeField] !== undefined && intakeData[intakeField] !== null) {
                        salesforceData[salesforceField] = intakeData[intakeField];
                    }
                });
            }

            // Add additional static fields
            if (additional_fields && typeof additional_fields === 'object') {
                Object.assign(salesforceData, additional_fields);
            }

            // Route to appropriate method based on object type
            let result;
            switch (salesforce_object_type) {
                case 'Lead':
                    result = await this.createLead(organizationId, salesforceData);
                    break;
                case 'Case':
                    result = await this.createCase(organizationId, salesforceData);
                    break;
                case 'Contact':
                    result = await this.createContact(organizationId, salesforceData);
                    break;
                default:
                    // Custom object
                    result = await this.createCustomObject(organizationId, salesforce_object_type, salesforceData);
                    break;
            }

            if (!result.success) {
                throw new Error(result.error);
            }

            logInfo('SalesforceApiService', 'Intake data submitted successfully', { 
                organizationId,
                objectType: salesforce_object_type,
                recordId: result.recordId 
            });

            return {
                success: true,
                recordId: result.recordId,
                objectType: salesforce_object_type,
                submittedData: salesforceData
            };
        } catch (error) {
            logError('SalesforceApiService', 'Failed to submit intake data', { organizationId, error });
            return { success: false, error: error.message };
        }
    }
}

export default new SalesforceApiService();
