import express from 'express';
import { v4 as uuidv4 } from 'uuid';
import { createClient } from '@supabase/supabase-js';
import { differenceInMinutes } from 'date-fns'; // Import date-fns for time difference
import { authenticateToken, requirePermission, requireAnyPermission } from '../../../shared/middleware/auth.js';

// Use existing Supabase config from environment or fallback
const SUPABASE_URL = process.env.SUPABASE_URL || 'https://tlknuakuqrqktrjrfogv.supabase.co';
const SUPABASE_ANON_KEY = process.env.SUPABASE_ANON_KEY || 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InRsa251YWt1cXJxa3RyanJmb2d2Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3MzkzMDU1MjEsImV4cCI6MjA1NDg4MTUyMX0.BupFX99LZwtFu_6ZYXeHj8pFcZStey6rd9zjT81QJGI';
const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

const router = express.Router();

/**
 * POST /ai5/document-collection
 * Start a new document collection request.
 * - Instantiates AI follow-up engine (TODO)
 * - Sends SMS/voice (TODO)
 * - Generates upload link (TODO)
 * - Generates AI-enhanced messages (TODO)
 */
router.post('/', authenticateToken, requirePermission('documents:create'), async (req, res) => {
  try {
    const {
      borrower_name,
      borrower_phone,
      borrower_email,
      loan_number,
      documents_requested,
      ai_followup_intensity = 'normal',
      organization_id
    } = req.body;

    if (!borrower_name || !borrower_phone || !borrower_email || !documents_requested || !organization_id) {
      return res.status(400).json({ error: 'Missing required fields (including organization_id)' });
    }

    // Generate upload link (TODO: integrate S3/Cloud resolver)
    const documents_upload_link = 'https://example.com/upload/' + uuidv4();

    // Generate AI-enhanced messages (TODO: integrate AI/GPT)
    const ai_message = `Hello ${borrower_name}, please upload your documents using the secure link: ${documents_upload_link}`;

    // Insert new request into DB
    const { data, error } = await supabase
      .from('document_collection_requests')
      .insert([{
        request_id: uuidv4(),
        borrower_name,
        borrower_phone,
        borrower_email,
        loan_number,
        documents_requested,
        documents_received: [],
        ai_followup_intensity,
        status: 'active',
        timeline_logs: [{
          event: 'request_created',
          timestamp: new Date().toISOString(),
          message: ai_message
        }],
        organization_id
      }])
      .select()
      .single();

    if (error) {
      return res.status(500).json({ error: error.message });
    }

    // TODO: Trigger AI follow-up engine (SMS/voice)
    // TODO: Log all AI interactions in timeline_logs

    res.status(201).json({
      request: data,
      upload_link: documents_upload_link,
      ai_message
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

/**
 * GET /ai5/document-collection
 * Fetch all or filtered document collection requests.
 * Query params: status, borrower_email, loan_number, etc.
 */
router.get('/', authenticateToken, requireAnyPermission(['documents:read', 'documents:read_own']), async (req, res) => {
  try {
    const { status, borrower_email, loan_number, organization_id } = req.query;
    if (!organization_id) {
      return res.status(400).json({ error: 'organization_id is required' });
    }
    let query = supabase.from('document_collection_requests').select('*').eq('organization_id', organization_id);

    if (status) query = query.eq('status', status);
    if (borrower_email) query = query.eq('borrower_email', borrower_email);
    if (loan_number) query = query.eq('loan_number', loan_number);

    const { data, error } = await query.order('request_started_at', { ascending: false });

    if (error) {
      return res.status(500).json({ error: error.message });
    }

    // Output status and timelines for dashboard
    res.json({
      requests: data.map(req => ({
        request_id: req.request_id,
        borrower_name: req.borrower_name,
        status: req.status,
        request_started_at: req.request_started_at,
        last_client_interaction: req.last_client_interaction,
        timeline_logs: req.timeline_logs
      }))
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

/**
 * GET /ai5/document-collection/:id
 * Fetch detailed request with AI follow-up summary and timeline.
 */
router.get('/:id', authenticateToken, requireAnyPermission(['documents:read', 'documents:read_own']), async (req, res) => {
  try {
    const { id } = req.params;
    const { data, error } = await supabase
      .from('document_collection_requests')
      .select('*')
      .eq('request_id', id)
      .single();

    if (error) {
      return res.status(404).json({ error: 'Request not found' });
    }

    // AI follow-up summary (TODO: generate summary from timeline_logs)
    const ai_summary = `AI follow-up summary for request ${id}`;

    res.json({
      ...data,
      ai_summary,
      timeline_logs: data.timeline_logs
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

/**
 * PUT /ai5/document-collection/:id
 * Update request: modify follow-up intensity, resend, or mark completed.
 */
router.put('/:id', authenticateToken, requireAnyPermission(['documents:update', 'documents:update_own']), async (req, res) => {
  try {
    const { id } = req.params;
    const { ai_followup_intensity, status, manual_resend, organization_id } = req.body;

    if (!organization_id) {
      return res.status(400).json({ error: 'organization_id is required' });
    }

    // Build update object
    const update = {};
    if (ai_followup_intensity) update.ai_followup_intensity = ai_followup_intensity;
    if (status) update.status = status;

    // Optionally log manual resend in timeline_logs (TODO)
    if (manual_resend) {
      // TODO: Actually trigger resend logic (SMS/voice)
      update.timeline_logs = [
        ...(req.body.timeline_logs || []),
        {
          event: 'manual_resend',
          timestamp: new Date().toISOString(),
          message: 'Manual resend triggered'
        }
      ];
    }

    const { data, error } = await supabase
      .from('document_collection_requests')
      .update(update)
      .eq('request_id', id)
      .eq('organization_id', organization_id)
      .select()
      .single();

    if (error) {
      return res.status(500).json({ error: error.message });
    }

    res.json({ request: data });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

export default router;

// --- Reporting Implementation ---
export async function getDocumentCollectionMetrics(organization_id) {
  try {
    if (!organization_id) {
      throw new Error('organization_id is required for org-scoped metrics');
    }
    // Query document_collection_requests table
    // Using correct column names: 'status', 'request_started_at', and assume no updated_at column
    const { data, error, count } = await supabase
      .from('document_collection_requests')
      .select('status, request_started_at', { count: 'exact' })
      .eq('organization_id', organization_id);

    if (error) {
      console.error('Error fetching document collection metrics:', error);
      return { total_requests: 0, successful_requests: 0, failed_requests: 0 };
    }

    const total_requests = count || 0;
    let successful_requests = 0;
    let failed_requests = 0;

    if (data) {
      data.forEach(req => {
        if (req.status === 'completed') {
          successful_requests++;
        } else if (req.status === 'failed' || req.status === 'cancelled') {
          failed_requests++;
        }
        // Other statuses like 'active', 'pending' are not counted in success/failure
      });
    }

    return {
      total_requests: total_requests,
      successful_requests: successful_requests,
      failed_requests: failed_requests
    };

  } catch (err) {
    console.error('Unexpected error calculating document collection metrics:', err);
    return { total_requests: 0, successful_requests: 0, failed_requests: 0 };
  }
}
