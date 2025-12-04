/**
 * GoHighLevel Webhook Service
 * Sends lead data to configured GoHighLevel endpoints on call transfer
 * Works alongside Vicidial - organizations can have BOTH active simultaneously
 * 
 * Features:
 * - Automatic webhook delivery on call transfer
 * - Complete delivery tracking and audit logging
 * - Enhanced logging for debugging transfer issues
 * - Error handling and status updates
 * - Same 11 fields as Vicidial: first_name, last_name, phone_number, email,
 *   property_address, city, state, postal_code, credit_score, ssn, ai_summary
 */

import { createClient } from '@supabase/supabase-js';
import { logInfo, logError, logDebug, logWarn } from '../../../../logger.js';

const supabaseServiceRole = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
);

/**
 * Mask sensitive data for logging (show first 2 and last 2 chars)
 */
function maskSensitive(value, showChars = 2) {
  if (!value || typeof value !== 'string') return '[empty]';
  if (value.length <= showChars * 2) return '***';
  return value.substring(0, showChars) + '***' + value.substring(value.length - showChars);
}

/**
 * Mask phone number for logging (show last 4 digits)
 */
function maskPhone(phone) {
  if (!phone || typeof phone !== 'string') return '[empty]';
  if (phone.length < 4) return '***';
  return '***' + phone.substring(phone.length - 4);
}

export class GoHighLevelWebhookService {
  /**
   * Send call transfer data to GoHighLevel webhook with complete lead information
   * @param {Object} params
   * @param {string} params.organizationId - Organization UUID
   * @param {Object} params.leadData - Complete lead data with all GoHighLevel fields (optional for backward compatibility)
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
    logInfo('GOHIGHLEVEL', `🚀 Starting webhook delivery for org ${organizationId?.substring(0, 8)}...`, {
      hasLeadData: !!leadData,
      leadDataKeys: leadData ? Object.keys(leadData) : [],
      phoneNumber: maskPhone(phoneNumber),
      summaryLength: aiSummary?.length || 0,
      callId,
      ultravoxCallId
    });

    try {
      // 1. Get GoHighLevel integration configuration for organization
      const integration = await this.getIntegrationConfig(organizationId);
      if (!integration || !integration.is_active) {
        logDebug('GOHIGHLEVEL', `Integration not configured or inactive for org ${organizationId?.substring(0, 8)}... - skipping webhook`);
        return {
          success: false,
          reason: 'integration_not_active',
          message: 'GoHighLevel integration not configured or inactive'
        };
      }

      logInfo('GOHIGHLEVEL', `✅ Found active integration: ${integration.endpoint_url}`);

      // 2. Build webhook payload with all 11 required fields
      // Format matches: first_name, last_name, phone_number, email,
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

      // Count populated vs empty fields for debugging
      const fieldStatus = {
        first_name: payload.first_name ? '✅' : '❌',
        last_name: payload.last_name ? '✅' : '❌',
        phone_number: payload.phone_number ? '✅' : '❌',
        email: payload.email ? '✅' : '❌',
        property_address: payload.property_address ? '✅' : '❌',
        city: payload.city ? '✅' : '❌',
        state: payload.state ? '✅' : '❌',
        postal_code: payload.postal_code ? '✅' : '❌',
        credit_score: payload.credit_score ? '✅' : '❌',
        ssn: payload.ssn ? '✅' : '❌',
        ai_summary: payload.ai_summary ? '✅' : '❌'
      };

      const populatedCount = Object.values(payload).filter(v => v !== '').length;
      const totalFields = Object.keys(payload).length;

      logInfo('GOHIGHLEVEL', `📋 Payload field status (${populatedCount}/${totalFields} populated):`, {
        fieldStatus: Object.entries(fieldStatus).map(([k, v]) => `${k}: ${v}`).join(', '),
        first_name: maskSensitive(payload.first_name),
        last_name: maskSensitive(payload.last_name),
        phone_number: maskPhone(payload.phone_number),
        email: maskSensitive(payload.email, 3),
        city: payload.city || '[empty]',
        state: payload.state || '[empty]',
        postal_code: payload.postal_code || '[empty]',
        credit_score: payload.credit_score ? 'provided' : '[empty]',
        ssn: payload.ssn ? 'provided (masked)' : '[empty]',
        ai_summary_length: payload.ai_summary?.length || 0
      });

      if (populatedCount < 3) {
        logWarn('GOHIGHLEVEL', `⚠️ Only ${populatedCount} fields populated - webhook may have incomplete data`);
      }

      // 3. Create webhook log entry (pending)
      const logEntry = await this.createWebhookLog({
        gohighlevelIntegrationId: integration.id,
        organizationId,
        callId,
        ultravoxCallId,
        endpointUrl: integration.endpoint_url,
        payload
      });

      logInfo('GOHIGHLEVEL', `📝 Created webhook log entry: ${logEntry.id}`);

      // 4. Send POST request to GoHighLevel endpoint
      const startTime = Date.now();
      let httpStatus = null;
      let responseBody = null;
      let deliveryStatus = 'failed';
      let errorMessage = null;

      logInfo('GOHIGHLEVEL', `📤 Sending POST to: ${integration.endpoint_url}`);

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
          logInfo('GOHIGHLEVEL', `✅ Webhook delivered successfully - HTTP ${httpStatus} in ${responseTime}ms`, {
            endpoint: integration.endpoint_url,
            responsePreview: responseBody?.substring(0, 100) || '[empty response]'
          });
        } else {
          deliveryStatus = 'failed';
          errorMessage = `HTTP ${httpStatus}: ${responseBody.substring(0, 200)}`;
          logError('GOHIGHLEVEL', `❌ Webhook delivery failed - HTTP ${httpStatus}`, {
            endpoint: integration.endpoint_url,
            responseBody: responseBody.substring(0, 200)
          });
        }
      } catch (fetchError) {
        deliveryStatus = 'failed';
        errorMessage = fetchError.message;
        logError('GOHIGHLEVEL', `❌ Webhook delivery error: ${fetchError.message}`, {
          endpoint: integration.endpoint_url,
          errorType: fetchError.name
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

      logInfo('GOHIGHLEVEL', `🏁 Webhook delivery complete - Status: ${deliveryStatus.toUpperCase()}`, {
        logId: logEntry.id,
        httpStatus,
        fieldsPopulated: populatedCount,
        totalFields
      });

      return {
        success: deliveryStatus === 'success',
        httpStatus,
        deliveryStatus,
        errorMessage,
        logId: logEntry.id,
        fieldsPopulated: populatedCount,
        totalFields
      };

    } catch (error) {
      logError('GOHIGHLEVEL', `💥 Unexpected error in webhook service: ${error.message}`, {
        organizationId,
        stack: error.stack?.split('\n').slice(0, 3).join(' | ')
      });

      return {
        success: false,
        error: error.message
      };
    }
  }

  /**
   * Get GoHighLevel integration configuration for organization
   */
  static async getIntegrationConfig(organizationId) {
    const { data, error } = await supabaseServiceRole
      .from('gohighlevel_integrations')
      .select('*')
      .eq('organization_id', organizationId)
      .eq('is_active', true)
      .single();

    if (error) {
      if (error.code === 'PGRST116') {
        // No rows returned - integration not configured
        logDebug('GOHIGHLEVEL', `No active integration found for org ${organizationId?.substring(0, 8)}...`);
        return null;
      }
      logError('GOHIGHLEVEL', `Error fetching integration config: ${error.message}`);
      return null;
    }

    return data;
  }

  /**
   * Create webhook delivery log entry
   */
  static async createWebhookLog(params) {
    const { data, error } = await supabaseServiceRole
      .from('gohighlevel_webhook_log')
      .insert({
        gohighlevel_integration_id: params.gohighlevelIntegrationId,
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
      logError('GOHIGHLEVEL', `Error creating webhook log: ${error.message}`);
      throw error;
    }

    return data;
  }

  /**
   * Update webhook log with delivery results
   */
  static async updateWebhookLog(logId, updates) {
    const { error } = await supabaseServiceRole
      .from('gohighlevel_webhook_log')
      .update(updates)
      .eq('id', logId);

    if (error) {
      logError('GOHIGHLEVEL', `Error updating webhook log ${logId}: ${error.message}`);
    }
  }

  /**
   * Update integration status with last delivery info
   */
  static async updateIntegrationStatus(integrationId, updates) {
    const { error } = await supabaseServiceRole
      .from('gohighlevel_integrations')
      .update(updates)
      .eq('id', integrationId);

    if (error) {
      logError('GOHIGHLEVEL', `Error updating integration status: ${error.message}`);
    }
  }

  /**
   * Test webhook delivery with sample data (for debugging)
   * @param {string} organizationId - Organization UUID
   * @param {Object} testData - Optional test data to override defaults
   * @returns {Promise<Object>} Test result
   */
  static async testWebhookDelivery(organizationId, testData = {}) {
    logInfo('GOHIGHLEVEL', `🧪 Starting TEST webhook delivery for org ${organizationId?.substring(0, 8)}...`);

    const sampleLeadData = {
      first_name: testData.first_name || 'Test',
      last_name: testData.last_name || 'User',
      phone_number: testData.phone_number || '+15551234567',
      email_address: testData.email || 'test@example.com',
      property_address: testData.property_address || '123 Test Street',
      city: testData.city || 'Test City',
      state: testData.state || 'MI',
      postal_code: testData.postal_code || '48000',
      credit_score: testData.credit_score || '750',
      ssn: testData.ssn || ''
    };

    const sampleSummary = testData.ai_summary || 'TEST WEBHOOK - This is a test delivery to verify GoHighLevel integration is working correctly. Timestamp: ' + new Date().toISOString();

    return this.sendTransferWebhook({
      organizationId,
      leadData: sampleLeadData,
      phoneNumber: sampleLeadData.phone_number,
      aiSummary: sampleSummary,
      callId: testData.callId || null,
      ultravoxCallId: testData.ultravoxCallId || 'test-' + Date.now()
    });
  }

  /**
   * Get recent webhook logs for an organization
   * @param {string} organizationId - Organization UUID
   * @param {number} limit - Number of logs to return (default 10)
   * @returns {Promise<Array>} Recent webhook logs
   */
  static async getRecentWebhookLogs(organizationId, limit = 10) {
    const { data, error } = await supabaseServiceRole
      .from('gohighlevel_webhook_log')
      .select('id, delivery_status, http_status, created_at, error_message, payload')
      .eq('organization_id', organizationId)
      .order('created_at', { ascending: false })
      .limit(limit);

    if (error) {
      logError('GOHIGHLEVEL', `Error fetching webhook logs: ${error.message}`);
      return [];
    }

    return data || [];
  }
}
