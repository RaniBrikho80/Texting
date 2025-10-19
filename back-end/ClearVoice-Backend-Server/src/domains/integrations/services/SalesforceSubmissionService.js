/**
 * Salesforce Submission Service
 * Handles intake data submission to Salesforce with field mapping transformation
 * 
 * Features:
 * - Multi-object support (Account, Lead, Intake custom object)
 * - Flexible field mapping per organization
 * - Person Account support for law firms
 * - Error handling and retry queue management
 */

import { createClient } from '@supabase/supabase-js';
import jsforce from 'jsforce';
import { decrypt, encrypt } from '../../../shared/encryption.js';

const supabaseServiceRole = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
);

export class SalesforceSubmissionService {
  /**
   * Submit intake data to Salesforce
   * @param {Object} params
   * @param {string} params.organizationId - Organization UUID
   * @param {string} params.aiAgentId - AI Agent ID
   * @param {Object} params.intakeData - Raw intake data from Ultravox
   * @param {string} params.callId - Call ID (optional)
   * @param {string} params.ultravoxCallId - Ultravox call ID (optional)
   * @param {string} params.submissionType - 'real_time' or 'post_call_qa'
   * @returns {Promise<Object>} Submission result
   */
  static async submitIntake({
    organizationId,
    aiAgentId,
    intakeData,
    callId = null,
    ultravoxCallId = null,
    submissionType = 'real_time'
  }) {
    console.log('[SalesforceSubmission] Starting intake submission:', {
      organizationId,
      aiAgentId,
      submissionType,
      intakeDataKeys: Object.keys(intakeData)
    });

    try {
      // 1. Get Salesforce credentials for organization
      const credentials = await this.getSalesforceCredentials(organizationId);
      if (!credentials) {
        throw new Error('Salesforce not connected for this organization');
      }

      // 2. Get integration configuration for this AI agent
      const integration = await this.getIntegrationConfig(aiAgentId);
      if (!integration || !integration.is_active) {
        throw new Error('Salesforce integration not configured or inactive for this AI agent');
      }

      // 3. Transform intake data using field mappings
      const salesforceData = this.transformIntakeData(intakeData, integration.field_mappings, integration.additional_fields);
      
      console.log('[SalesforceSubmission] Transformed data:', {
        objectType: integration.salesforce_object_type,
        fields: Object.keys(salesforceData)
      });

      // 4. Create submission record (pending)
      const submissionRecord = await this.createSubmissionRecord({
        salesforceIntegrationId: integration.id,
        organizationId,
        aiAgentId,
        callId,
        ultravoxCallId,
        salesforceObjectType: integration.salesforce_object_type,
        submissionData: salesforceData,
        submissionType
      });

      // 5. Connect to Salesforce
      const conn = await this.getSalesforceConnection(credentials);

      // 6. Submit to Salesforce based on object type
      let salesforceRecord;
      
      switch (integration.salesforce_object_type) {
        case 'Account':
          salesforceRecord = await this.createAccount(conn, salesforceData, integration);
          break;
        case 'Lead':
          salesforceRecord = await this.createLead(conn, salesforceData, integration);
          break;
        case 'Intake__c':
        case 'Intake':
          salesforceRecord = await this.createCustomObject(conn, 'Intake__c', salesforceData, integration);
          break;
        default:
          // Generic custom object
          salesforceRecord = await this.createCustomObject(conn, integration.salesforce_object_type, salesforceData, integration);
      }

      console.log('[SalesforceSubmission] Successfully created Salesforce record:', {
        id: salesforceRecord.id,
        objectType: integration.salesforce_object_type
      });

      // 7. Update submission record to success
      await this.updateSubmissionRecord(submissionRecord.id, {
        submission_status: 'success',
        salesforce_record_id: salesforceRecord.id
      });

      return {
        success: true,
        salesforceRecordId: salesforceRecord.id,
        submissionId: submissionRecord.id,
        objectType: integration.salesforce_object_type
      };

    } catch (error) {
      console.error('[SalesforceSubmission] Error submitting to Salesforce:', error);

      // If we created a submission record, mark it as failed
      if (submissionRecord) {
        await this.updateSubmissionRecord(submissionRecord.id, {
          submission_status: 'failed',
          error_message: error.message,
          error_code: error.errorCode || error.name
        });

        // Add to retry queue if not max retries
        await this.addToRetryQueue(submissionRecord.id);
      }

      return {
        success: false,
        error: error.message,
        errorCode: error.errorCode || error.name
      };
    }
  }

  /**
   * Transform intake data using field mappings
   * @param {Object} intakeData - Raw intake data from Ultravox
   * @param {Object} fieldMappings - Field mapping config from database
   * @param {Object} additionalFields - Static additional fields
   * @returns {Object} Transformed Salesforce data
   */
  static transformIntakeData(intakeData, fieldMappings = {}, additionalFields = {}) {
    const salesforceData = {};

    // Apply field mappings
    for (const [intakeField, salesforceField] of Object.entries(fieldMappings)) {
      if (intakeData[intakeField] !== undefined && intakeData[intakeField] !== null) {
        salesforceData[salesforceField] = intakeData[intakeField];
      }
    }

    // Add static additional fields
    Object.assign(salesforceData, additionalFields);

    return salesforceData;
  }

  /**
   * Create Account (Person Account) in Salesforce
   */
  static async createAccount(conn, data, integration) {
    const accountData = {
      ...data,
      RecordTypeId: integration.salesforce_record_type_id || undefined,
      OwnerId: integration.salesforce_owner_id || undefined
    };

    // Remove undefined fields
    Object.keys(accountData).forEach(key => 
      accountData[key] === undefined && delete accountData[key]
    );

    const result = await conn.sobject('Account').create(accountData);
    
    if (!result.success) {
      throw new Error(`Salesforce Account creation failed: ${result.errors.join(', ')}`);
    }

    return result;
  }

  /**
   * Create Lead in Salesforce
   */
  static async createLead(conn, data, integration) {
    const leadData = {
      ...data,
      RecordTypeId: integration.salesforce_record_type_id || undefined,
      OwnerId: integration.salesforce_owner_id || undefined,
      Status: data.Status || 'Open - Not Contacted' // Default Lead status
    };

    // Remove undefined fields
    Object.keys(leadData).forEach(key => 
      leadData[key] === undefined && delete leadData[key]
    );

    const result = await conn.sobject('Lead').create(leadData);
    
    if (!result.success) {
      throw new Error(`Salesforce Lead creation failed: ${result.errors.join(', ')}`);
    }

    return result;
  }

  /**
   * Create custom object (e.g., Intake__c) in Salesforce
   */
  static async createCustomObject(conn, objectType, data, integration) {
    const objectData = {
      ...data,
      RecordTypeId: integration.salesforce_record_type_id || undefined,
      OwnerId: integration.salesforce_owner_id || undefined
    };

    // Remove undefined fields
    Object.keys(objectData).forEach(key => 
      objectData[key] === undefined && delete objectData[key]
    );

    const result = await conn.sobject(objectType).create(objectData);
    
    if (!result.success) {
      throw new Error(`Salesforce ${objectType} creation failed: ${result.errors.join(', ')}`);
    }

    return result;
  }

  /**
   * Get Salesforce credentials for organization
   */
  static async getSalesforceCredentials(organizationId) {
    const { data, error } = await supabaseServiceRole
      .from('salesforce_credentials')
      .select('*')
      .eq('organization_id', organizationId)
      .eq('is_active', true)
      .single();

    if (error) {
      console.error('[SalesforceSubmission] Error fetching credentials:', error);
      return null;
    }

    return data;
  }

  /**
   * Get integration configuration for AI agent
   */
  static async getIntegrationConfig(aiAgentId) {
    const { data, error } = await supabaseServiceRole
      .from('salesforce_integrations')
      .select('*')
      .eq('ai_agent_id', aiAgentId)
      .single();

    if (error) {
      console.error('[SalesforceSubmission] Error fetching integration config:', error);
      return null;
    }

    return data;
  }

  /**
   * Get authenticated Salesforce connection
   */
  static async getSalesforceConnection(credentials) {
    const accessToken = decrypt(credentials.salesforce_access_token);
    const instanceUrl = credentials.salesforce_instance_url;

    const conn = new jsforce.Connection({
      instanceUrl,
      accessToken
    });

    // Test connection
    try {
      await conn.identity();
    } catch (error) {
      // Token might be expired, try refresh
      if (error.name === 'INVALID_SESSION_ID' && credentials.salesforce_refresh_token) {
        await this.refreshAccessToken(credentials);
        // Retry with new token
        return this.getSalesforceConnection(credentials);
      }
      throw error;
    }

    return conn;
  }

  /**
   * Refresh Salesforce access token
   */
  static async refreshAccessToken(credentials) {
    const clientId = decrypt(credentials.salesforce_client_id);
    const clientSecret = decrypt(credentials.salesforce_client_secret);
    const refreshToken = decrypt(credentials.salesforce_refresh_token);

    const conn = new jsforce.Connection({
      oauth2: {
        clientId,
        clientSecret
      }
    });

    const result = await conn.oauth2.refreshToken(refreshToken);

    // Update credentials with new access token
    const { error } = await supabaseServiceRole
      .from('salesforce_credentials')
      .update({
        salesforce_access_token: encrypt(result.access_token),
        token_expires_at: new Date(Date.now() + 7200 * 1000) // 2 hours
      })
      .eq('id', credentials.id);

    if (error) {
      console.error('[SalesforceSubmission] Error updating access token:', error);
      throw error;
    }
  }

  /**
   * Create submission record in database
   */
  static async createSubmissionRecord(params) {
    const { data, error } = await supabaseServiceRole
      .from('salesforce_submissions')
      .insert({
        salesforce_integration_id: params.salesforceIntegrationId,
        organization_id: params.organizationId,
        ai_agent_id: params.aiAgentId,
        call_id: params.callId,
        ultravox_call_id: params.ultravoxCallId,
        salesforce_object_type: params.salesforceObjectType,
        submission_data: params.submissionData,
        submission_type: params.submissionType,
        submission_status: 'pending'
      })
      .select()
      .single();

    if (error) {
      console.error('[SalesforceSubmission] Error creating submission record:', error);
      throw error;
    }

    return data;
  }

  /**
   * Update submission record
   */
  static async updateSubmissionRecord(submissionId, updates) {
    const { error } = await supabaseServiceRole
      .from('salesforce_submissions')
      .update(updates)
      .eq('id', submissionId);

    if (error) {
      console.error('[SalesforceSubmission] Error updating submission record:', error);
      throw error;
    }
  }

  /**
   * Add failed submission to retry queue
   */
  static async addToRetryQueue(submissionId) {
    const { error } = await supabaseServiceRole
      .from('salesforce_retry_queue')
      .insert({
        salesforce_submission_id: submissionId,
        next_retry_at: new Date(Date.now() + 60000), // Retry in 1 minute
        backoff_seconds: 60
      });

    if (error) {
      console.error('[SalesforceSubmission] Error adding to retry queue:', error);
    }
  }
}
