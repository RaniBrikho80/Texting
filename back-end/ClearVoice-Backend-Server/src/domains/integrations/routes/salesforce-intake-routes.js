/**
 * Salesforce Intake Webhook Routes
 * Receives intake data from Ultravox during calls and submits to Salesforce
 */

import express from 'express';
import { SalesforceSubmissionService } from '../services/SalesforceSubmissionService.js';
import { createClient } from '@supabase/supabase-js';

const supabaseServiceRole = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
);

const router = express.Router();

/**
 * POST /api/v1/salesforce/intake-webhook
 * 
 * Webhook endpoint called by Ultravox during call when intake data is collected
 * 
 * Request body:
 * {
 *   "organizationId": "uuid",
 *   "aiAgentId": "123",
 *   "callId": "456",  // optional
 *   "ultravoxCallId": "uv_xyz",  // optional
 *   "intakeData": {
 *     "full_name": "John Doe",
 *     "phone": "555-1234",
 *     "email": "john@example.com",
 *     "case_type": "Personal Injury",
 *     "incident_date": "2025-01-15",
 *     "incident_summary": "Car accident on I-94",
 *     "injured": true,
 *     "treatment": "ER visit, ongoing physical therapy",
 *     "text_permission": true,
 *     "lead_source": "AI Receptionist",
 *     "police_report_number": "PR-2025-12345",
 *     "kluiq_id": "KLQ-789"
 *   }
 * }
 */
router.post('/intake-webhook', async (req, res) => {
  console.log('[SalesforceIntakeWebhook] Received intake submission:', {
    organizationId: req.body.organizationId,
    aiAgentId: req.body.aiAgentId,
    intakeDataKeys: Object.keys(req.body.intakeData || {})
  });

  try {
    const {
      organizationId,
      aiAgentId,
      callId,
      ultravoxCallId,
      intakeData
    } = req.body;

    // Validation
    if (!organizationId || !aiAgentId || !intakeData) {
      return res.status(400).json({
        success: false,
        error: 'Missing required fields: organizationId, aiAgentId, intakeData'
      });
    }

    // Submit to Salesforce
    const result = await SalesforceSubmissionService.submitIntake({
      organizationId,
      aiAgentId,
      intakeData,
      callId,
      ultravoxCallId,
      submissionType: 'real_time'
    });

    if (result.success) {
      console.log('[SalesforceIntakeWebhook] Successfully submitted to Salesforce:', {
        salesforceRecordId: result.salesforceRecordId,
        objectType: result.objectType
      });

      return res.status(200).json({
        success: true,
        message: 'Intake data successfully submitted to Salesforce',
        salesforceRecordId: result.salesforceRecordId,
        submissionId: result.submissionId,
        objectType: result.objectType
      });
    } else {
      console.error('[SalesforceIntakeWebhook] Submission failed:', result.error);

      return res.status(500).json({
        success: false,
        error: result.error,
        errorCode: result.errorCode,
        message: 'Failed to submit intake data to Salesforce. Will retry automatically.'
      });
    }

  } catch (error) {
    console.error('[SalesforceIntakeWebhook] Error processing webhook:', error);
    
    return res.status(500).json({
      success: false,
      error: error.message,
      message: 'Internal server error processing intake webhook'
    });
  }
});

/**
 * POST /api/v1/salesforce/test-submission
 * 
 * Test endpoint for manually testing Salesforce submissions
 * Only accessible by master admins
 */
router.post('/test-submission', async (req, res) => {
  console.log('[SalesforceTestSubmission] Testing Salesforce submission');

  try {
    const result = await SalesforceSubmissionService.submitIntake(req.body);

    return res.status(200).json({
      success: true,
      result
    });

  } catch (error) {
    console.error('[SalesforceTestSubmission] Error:', error);
    
    return res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

/**
 * GET /api/v1/salesforce/submissions
 * 
 * Get submission history for an organization
 */
router.get('/submissions', async (req, res) => {
  const organizationId = req.headers['x-organization-id'];
  
  if (!organizationId) {
    return res.status(400).json({
      success: false,
      error: 'Missing X-Organization-ID header'
    });
  }

  try {
    const { limit = 50, offset = 0, status } = req.query;

    let query = supabaseServiceRole
      .from('salesforce_submissions')
      .select('*')
      .eq('organization_id', organizationId)
      .order('submitted_at', { ascending: false })
      .range(offset, offset + limit - 1);

    if (status) {
      query = query.eq('submission_status', status);
    }

    const { data, error, count } = await query;

    if (error) throw error;

    return res.status(200).json({
      success: true,
      data,
      count,
      pagination: {
        limit: parseInt(limit),
        offset: parseInt(offset)
      }
    });

  } catch (error) {
    console.error('[SalesforceSubmissions] Error fetching submissions:', error);
    
    return res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

export default router;
