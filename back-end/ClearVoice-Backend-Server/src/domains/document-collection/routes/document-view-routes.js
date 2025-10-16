import express from 'express';
import { createClient } from '@supabase/supabase-js';
import { authenticateToken } from '../../../shared/middleware/auth.js';
import DocumentStorageService from '../services/storage-service.js';

const router = express.Router();

const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

const supabaseServiceRole = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

/**
 * GET /api/v1/document-collection/submissions/:id/view
 * Get a signed URL to view a document submission
 */
router.get('/submissions/:id/view', authenticateToken, async (req, res) => {
  try {
    const { id } = req.params;
    const organizationId = req.user?.organizationId;

    // Fetch submission with request info for authorization
    const { data: submission, error } = await supabaseServiceRole
      .from('document_submissions')
      .select('*, document_requests(organization_id)')
      .eq('id', id)
      .single();

    if (error || !submission) {
      return res.status(404).json({
        error: 'Submission not found'
      });
    }

    // Verify user has access to this organization's documents
    if (submission.document_requests.organization_id !== organizationId) {
      return res.status(403).json({
        error: 'Access denied',
        message: 'You do not have permission to view this document'
      });
    }

    // Generate signed URL (1 hour expiry)
    const signedUrl = await DocumentStorageService.getSignedUrl(submission.file_url);

    res.json({
      success: true,
      signedUrl,
      fileName: submission.file_name,
      fileType: submission.file_type,
      expiresIn: 3600 // seconds
    });

  } catch (error) {
    console.error('[DocumentView] Get signed URL error:', error);
    res.status(500).json({
      error: 'Failed to generate view URL',
      message: error.message
    });
  }
});

/**
 * GET /api/v1/document-collection/submissions/:id/download
 * Download a document submission
 */
router.get('/submissions/:id/download', authenticateToken, async (req, res) => {
  try {
    const { id } = req.params;
    const organizationId = req.user?.organizationId;

    // Fetch submission
    const { data: submission, error } = await supabaseServiceRole
      .from('document_submissions')
      .select('*, document_requests(organization_id)')
      .eq('id', id)
      .single();

    if (error || !submission) {
      return res.status(404).json({
        error: 'Submission not found'
      });
    }

    // Verify access
    if (submission.document_requests.organization_id !== organizationId) {
      return res.status(403).json({
        error: 'Access denied'
      });
    }

    // Generate signed URL for download
    const signedUrl = await DocumentStorageService.getSignedUrl(submission.file_url);

    // Set download headers and redirect to signed URL
    res.setHeader('Content-Disposition', `attachment; filename="${submission.file_name}"`);
    res.redirect(signedUrl);

  } catch (error) {
    console.error('[DocumentView] Download error:', error);
    res.status(500).json({
      error: 'Failed to download document',
      message: error.message
    });
  }
});

export default router;
