/**
 * Vicidial Webhook Service
 * Sends phone number and AI summary to configured Vicidial endpoints on call transfer
 * 
 * Features:
 * - Automatic webhook delivery on call transfer
 * - Complete delivery tracking and audit logging
 * - Error handling and status updates
 */

import { createClient } from '@supabase/supabase-js';
import { logInfo, logError, logDebug } from '../../../../logger.js';

const supabaseServiceRole = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
);

export class VicidialWebhookService {
  /**
   * Send call transfer data to Vicidial webhook with complete lead information
   * @param {Object} params
   * @param {string} params.organizationId - Organization UUID
   * @param {Object} params.leadData - Complete lead data with all Vicidial fields (optional for backward compatibility)
   * @param {string} params.phoneNumber - Phone number being transferred to (fallback if leadData not provided)
   * @param {string} params.aiSummary - AI-generated summary of the call
   * @param {number} params.callId - Internal call ID (optional)
   * @param {string} params.ultravoxCallId - Ultravox call ID (optional)
   * @returns {Promise<Object>} Delivery result
   */
  static async sendTransferWebhook({
    organizationId,
    leadData = null,
    phoneNumber,
    aiSummary,
    callId = null,
    ultravoxCallId = null
  }) {
    logInfo('[VicidialWebhook] Starting webhook delivery', {
      organizationId,
      hasLeadData: !!leadData,
      phoneNumber: phoneNumber?.substring(0, 6) + '...',
      summaryLength: aiSummary?.length || 0,
      callId,
      ultravoxCallId
    });

    try {
      // 1. Get Vicidial integration configuration for organization
      const integration = await this.getIntegrationConfig(organizationId);
      if (!integration || !integration.is_active) {
        logDebug('[VicidialWebhook] Vicidial integration not configured or inactive - skipping');
        return {
          success: false,
          reason: 'integration_not_active',
          message: 'Vicidial integration not configured or inactive'
        };
      }

      // 2. Build webhook payload with all 11 required Vicidial fields
      // Format matches the test payload: first_name, last_name, phone_number, email,
      // property_address, city, state, postal_code, credit_score, ssn, ai_summary
      const payload = {
        first_name: leadData?.first_name || '',
        last_name: leadData?.last_name || '',
        phone_number: leadData?.phone_number || phoneNumber || '',
        email: leadData?.email_address || '',
        property_address: leadData?.property_address || '',
        city: leadData?.city || '',
        state: leadData?.state || '',
        postal_code: leadData?.postal_code || '',
        credit_score: leadData?.credit_score?.toString() || '',
        ssn: leadData?.ssn || '',
        ai_summary: aiSummary || ''
      };

      logInfo('[VicidialWebhook] Sending webhook to endpoint', {
        endpoint: integration.endpoint_url,
        payloadKeys: Object.keys(payload),
        hasAllFields: Object.values(payload).every(val => val !== '')
      });

      // 3. Create webhook log entry (pending)
      const logEntry = await this.createWebhookLog({
        vicidialIntegrationId: integration.id,
        organizationId,
        callId,
        ultravoxCallId,
        endpointUrl: integration.endpoint_url,
        payload
      });

      // 4. Send POST request to Vicidial endpoint
      const startTime = Date.now();
      let httpStatus = null;
      let responseBody = null;
      let deliveryStatus = 'failed';
      let errorMessage = null;

      try {
        const response = await fetch(integration.endpoint_url, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'User-Agent': 'lojiq-AI/1.0'
          },
          body: JSON.stringify(payload),
          signal: AbortSignal.timeout(10000) // 10 second timeout
        });

        httpStatus = response.status;
        responseBody = await response.text();
        const responseTime = Date.now() - startTime;

        if (response.ok) {
          deliveryStatus = 'success';
          logInfo('[VicidialWebhook] Webhook delivered successfully', {
            endpoint: integration.endpoint_url,
            httpStatus,
            responseTime: `${responseTime}ms`
          });
        } else {
          deliveryStatus = 'failed';
          errorMessage = `HTTP ${httpStatus}: ${responseBody.substring(0, 200)}`;
          logError('[VicidialWebhook] Webhook delivery failed with non-200 status', {
            endpoint: integration.endpoint_url,
            httpStatus,
            responseBody: responseBody.substring(0, 200)
          });
        }
      } catch (fetchError) {
        deliveryStatus = 'failed';
        errorMessage = fetchError.message;
        logError('[VicidialWebhook] Webhook delivery failed with error', {
          endpoint: integration.endpoint_url,
          error: fetchError.message
        });
      }

      // 5. Update webhook log with results
      await this.updateWebhookLog(logEntry.id, {
        http_status: httpStatus,
        response_body: responseBody?.substring(0, 1000), // Limit response body size
        delivery_status: deliveryStatus,
        error_message: errorMessage,
        response_received_at: new Date().toISOString()
      });

      // 6. Update integration status
      await this.updateIntegrationStatus(integration.id, {
        last_webhook_sent_at: new Date().toISOString(),
        last_webhook_status: deliveryStatus,
        last_webhook_error: errorMessage
      });

      return {
        success: deliveryStatus === 'success',
        httpStatus,
        deliveryStatus,
        errorMessage,
        logId: logEntry.id
      };

    } catch (error) {
      logError('[VicidialWebhook] Unexpected error in webhook service', {
        error: error.message,
        organizationId
      });

      return {
        success: false,
        error: error.message
      };
    }
  }

  /**
   * Get Vicidial integration configuration for organization
   */
  static async getIntegrationConfig(organizationId) {
    const { data, error } = await supabaseServiceRole
      .from('vicidial_integrations')
      .select('*')
      .eq('organization_id', organizationId)
      .eq('is_active', true)
      .single();

    if (error) {
      if (error.code === 'PGRST116') {
        // No rows returned - integration not configured
        return null;
      }
      logError('[VicidialWebhook] Error fetching integration config', { error: error.message });
      return null;
    }

    return data;
  }

  /**
   * Create webhook delivery log entry
   */
  static async createWebhookLog(params) {
    const { data, error } = await supabaseServiceRole
      .from('vicidial_webhook_log')
      .insert({
        vicidial_integration_id: params.vicidialIntegrationId,
        organization_id: params.organizationId,
        call_id: params.callId,
        ultravox_call_id: params.ultravoxCallId,
        endpoint_url: params.endpointUrl,
        payload: params.payload,
        delivery_status: 'pending'
      })
      .select()
      .single();

    if (error) {
      logError('[VicidialWebhook] Error creating webhook log', { error: error.message });
      throw error;
    }

    return data;
  }

  /**
   * Update webhook log with delivery results
   */
  static async updateWebhookLog(logId, updates) {
    const { error } = await supabaseServiceRole
      .from('vicidial_webhook_log')
      .update(updates)
      .eq('id', logId);

    if (error) {
      logError('[VicidialWebhook] Error updating webhook log', { error: error.message });
    }
  }

  /**
   * Update integration status with last delivery info
   */
  static async updateIntegrationStatus(integrationId, updates) {
    const { error } = await supabaseServiceRole
      .from('vicidial_integrations')
      .update(updates)
      .eq('id', integrationId);

    if (error) {
      logError('[VicidialWebhook] Error updating integration status', { error: error.message });
    }
  }
}
