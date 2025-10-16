import express from 'express';
import multer from 'multer';
import { createClient } from '@supabase/supabase-js';
import DocumentStorageService from '../services/storage-service.js';
import AIVisionVerifier from '../services/ai-vision-verifier.js';

const router = express.Router();

const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

const supabaseServiceRole = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

// Configure multer for memory storage (file buffer)
const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 10 * 1024 * 1024, // 10MB
    files: 1 // Only allow 1 file per upload
  }
});

/**
 * POST /api/v1/document-collection/upload/:token
 * Public endpoint for document submission via unique token
 * No authentication required - token validation provides security
 */
router.post('/upload/:token', upload.single('document'), async (req, res) => {
  try {
    const { token } = req.params;
    const file = req.file;

    console.log('[DocumentUpload] Upload request received:', {
      token,
      hasFile: !!file,
      fileName: file?.originalname,
      fileSize: file?.size,
      ip: req.ip
    });

    // Validate file exists
    if (!file) {
      return res.status(400).json({ 
        error: 'No file uploaded',
        message: 'Please select a file to upload' 
      });
    }

    // Validate file type and size
    const validation = DocumentStorageService.validateFile(file);
    if (!validation.valid) {
      return res.status(400).json({ 
        error: 'Invalid file',
        message: validation.errors.join('; ')
      });
    }

    // Find document request by upload token
    const { data: request, error: requestError } = await supabaseServiceRole
      .from('document_requests')
      .select('*')
      .eq('upload_token', token)
      .single();

    if (requestError || !request) {
      console.error('[DocumentUpload] Invalid token:', token);
      return res.status(404).json({ 
        error: 'Invalid upload link',
        message: 'This upload link is not valid or has expired' 
      });
    }

    // Check if link has expired
    const now = new Date();
    const expiresAt = new Date(request.upload_link_expires_at);
    
    if (expiresAt < now) {
      console.log('[DocumentUpload] Token expired:', {
        token,
        expiresAt,
        now
      });
      
      // Update request status to failed
      await supabaseServiceRole
        .from('document_requests')
        .update({ status: 'failed' })
        .eq('id', request.id);

      return res.status(410).json({ 
        error: 'Upload link expired',
        message: 'This upload link has expired. Please contact the organization for a new link.' 
      });
    }

    // Check if request is in valid state for upload
    if (!['pending', 'in_progress', 'awaiting_upload', 'ai_rejected'].includes(request.status)) {
      return res.status(400).json({ 
        error: 'Invalid request status',
        message: 'This request is no longer accepting uploads' 
      });
    }

    console.log('[DocumentUpload] Token validated, uploading file:', {
      requestId: request.id,
      organizationId: request.organization_id
    });

    // Upload file to Supabase Storage
    const uploadResult = await DocumentStorageService.uploadFile(
      file.buffer,
      file.originalname,
      request.organization_id,
      request.id
    );

    console.log('[DocumentUpload] File uploaded to storage:', uploadResult);

    // Create document submission record
    const { data: submission, error: submissionError } = await supabaseServiceRole
      .from('document_submissions')
      .insert({
        request_id: request.id,
        file_url: uploadResult.path, // Store storage path, not public URL
        file_name: uploadResult.fileName,
        file_size: file.size,
        file_type: file.mimetype,
        ai_verification_status: 'pending',
        ip_address: req.ip,
        user_agent: req.get('user-agent')
      })
      .select()
      .single();

    if (submissionError) {
      console.error('[DocumentUpload] Failed to create submission record:', submissionError);
      
      // Clean up uploaded file
      await DocumentStorageService.deleteFile(uploadResult.path);
      
      return res.status(500).json({ 
        error: 'Failed to save submission',
        message: 'An error occurred while processing your upload' 
      });
    }

    // Update request status to submitted
    const { error: updateError } = await supabaseServiceRole
      .from('document_requests')
      .update({ 
        status: 'submitted',
        updated_at: new Date().toISOString()
      })
      .eq('id', request.id);

    if (updateError) {
      console.error('[DocumentUpload] Failed to update request status:', updateError);
    }

    // Log activity
    await supabaseServiceRole
      .from('document_collection_activity_log')
      .insert({
        request_id: request.id,
        activity_type: 'document_uploaded',
        activity_description: `Document uploaded: ${uploadResult.fileName}`,
        performed_by_type: 'system',
        metadata: {
          file_name: uploadResult.fileName,
          file_size: file.size,
          file_type: file.mimetype,
          submission_id: submission.id
        }
      });

    console.log('[DocumentUpload] Upload successful:', {
      requestId: request.id,
      submissionId: submission.id,
      fileName: uploadResult.fileName
    });

    // Trigger AI Vision verification (async, don't wait for completion)
    // This runs in background to avoid delaying the response to user
    AIVisionVerifier.verifyDocument({
      submissionId: submission.id,
      requestId: request.id,
      documentType: request.document_type,
      filePath: uploadResult.path
    }).catch(error => {
      console.error('[DocumentUpload] AI Vision verification failed:', error);
    });

    res.status(200).json({
      success: true,
      message: 'Document uploaded successfully',
      submission: {
        id: submission.id,
        fileName: uploadResult.fileName,
        status: 'pending_verification'
      }
    });

  } catch (error) {
    console.error('[DocumentUpload] Upload failed:', error);
    res.status(500).json({ 
      error: 'Upload failed',
      message: 'An unexpected error occurred. Please try again.' 
    });
  }
});

/**
 * GET /api/v1/document-collection/upload/:token/info
 * Get information about upload request (for displaying to user before upload)
 */
router.get('/upload/:token/info', async (req, res) => {
  try {
    const { token } = req.params;

    // Find document request by upload token
    const { data: request, error } = await supabaseServiceRole
      .from('document_requests')
      .select('id, contact_name, document_type, document_description, upload_link_expires_at, status')
      .eq('upload_token', token)
      .single();

    if (error || !request) {
      return res.status(404).json({ 
        error: 'Invalid upload link',
        message: 'This upload link is not valid' 
      });
    }

    // Check if expired
    const now = new Date();
    const expiresAt = new Date(request.upload_link_expires_at);
    const isExpired = expiresAt < now;

    // Calculate days until expiration
    const daysUntilExpiry = Math.ceil((expiresAt - now) / (1000 * 60 * 60 * 24));

    res.json({
      contactName: request.contact_name,
      documentType: request.document_type,
      documentDescription: request.document_description,
      expiresAt: request.upload_link_expires_at,
      daysUntilExpiry: isExpired ? 0 : daysUntilExpiry,
      isExpired,
      status: request.status,
      canUpload: !isExpired && ['pending', 'in_progress', 'awaiting_upload', 'ai_rejected'].includes(request.status)
    });

  } catch (error) {
    console.error('[DocumentUpload] Info request failed:', error);
    res.status(500).json({ 
      error: 'Failed to retrieve upload information' 
    });
  }
});

export default router;
