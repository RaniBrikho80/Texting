import { createClient } from '@supabase/supabase-js';
import crypto from 'crypto';
import path from 'path';

const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
  throw new Error('Missing Supabase credentials for storage service');
}

const supabaseServiceRole = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

const BUCKET_NAME = 'document-collection';
const MAX_FILE_SIZE = 10 * 1024 * 1024; // 10MB

const ALLOWED_MIME_TYPES = [
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/heic',
  'image/heif',
  'application/pdf'
];

const ALLOWED_EXTENSIONS = ['.jpg', '.jpeg', '.png', '.heic', '.heif', '.pdf'];

export class DocumentStorageService {
  
  /**
   * Validate uploaded file
   */
  static validateFile(file) {
    const errors = [];

    if (!file) {
      return { valid: false, errors: ['No file provided'] };
    }

    // Check file size
    if (file.size > MAX_FILE_SIZE) {
      errors.push(`File size exceeds maximum of ${MAX_FILE_SIZE / (1024 * 1024)}MB`);
    }

    // Check MIME type
    if (!ALLOWED_MIME_TYPES.includes(file.mimetype)) {
      errors.push(`File type ${file.mimetype} is not allowed. Allowed types: ${ALLOWED_MIME_TYPES.join(', ')}`);
    }

    // Check file extension
    const ext = path.extname(file.originalname).toLowerCase();
    if (!ALLOWED_EXTENSIONS.includes(ext)) {
      errors.push(`File extension ${ext} is not allowed. Allowed extensions: ${ALLOWED_EXTENSIONS.join(', ')}`);
    }

    return {
      valid: errors.length === 0,
      errors
    };
  }

  /**
   * Generate unique upload token for secure submissions
   */
  static generateUploadToken() {
    return crypto.randomBytes(32).toString('hex');
  }

  /**
   * Upload file to Supabase Storage
   * @param {Buffer} fileBuffer - File buffer
   * @param {string} fileName - Original file name
   * @param {string} organizationId - Organization UUID
   * @param {string} requestId - Request UUID
   * @returns {Promise<{url: string, path: string}>}
   */
  static async uploadFile(fileBuffer, fileName, organizationId, requestId) {
    try {
      // Generate unique filename with timestamp
      const timestamp = Date.now();
      const ext = path.extname(fileName);
      const baseName = path.basename(fileName, ext).replace(/[^a-zA-Z0-9-_]/g, '_');
      const uniqueFileName = `${timestamp}_${baseName}${ext}`;

      // Construct file path: {org_id}/{request_id}/{timestamp_filename}
      const filePath = `${organizationId}/${requestId}/${uniqueFileName}`;

      console.log('[DocumentStorage] Uploading file:', {
        fileName: uniqueFileName,
        path: filePath,
        size: fileBuffer.length
      });

      // Upload to Supabase Storage
      const { data, error } = await supabaseServiceRole
        .storage
        .from(BUCKET_NAME)
        .upload(filePath, fileBuffer, {
          contentType: this.getMimeType(ext),
          cacheControl: '3600',
          upsert: false
        });

      if (error) {
        console.error('[DocumentStorage] Upload error:', error);
        throw new Error(`Failed to upload file: ${error.message}`);
      }

      console.log('[DocumentStorage] File uploaded successfully:', data);

      // Return storage path (not public URL, since bucket is private)
      // Signed URLs will be generated on-demand when needed
      return {
        path: filePath,
        fileName: uniqueFileName
      };
    } catch (error) {
      console.error('[DocumentStorage] Upload failed:', error);
      throw error;
    }
  }

  /**
   * Generate signed URL for secure temporary access (1 hour expiry)
   * @param {string} filePath - File path in storage
   * @returns {Promise<string>}
   */
  static async getSignedUrl(filePath) {
    try {
      const { data, error } = await supabaseServiceRole
        .storage
        .from(BUCKET_NAME)
        .createSignedUrl(filePath, 3600); // 1 hour expiry

      if (error) {
        throw new Error(`Failed to generate signed URL: ${error.message}`);
      }

      return data.signedUrl;
    } catch (error) {
      console.error('[DocumentStorage] Failed to generate signed URL:', error);
      throw error;
    }
  }

  /**
   * Delete file from storage
   * @param {string} filePath - File path in storage
   */
  static async deleteFile(filePath) {
    try {
      const { error } = await supabaseServiceRole
        .storage
        .from(BUCKET_NAME)
        .remove([filePath]);

      if (error) {
        throw new Error(`Failed to delete file: ${error.message}`);
      }

      console.log('[DocumentStorage] File deleted:', filePath);
    } catch (error) {
      console.error('[DocumentStorage] Delete failed:', error);
      throw error;
    }
  }

  /**
   * Get MIME type from extension
   */
  static getMimeType(ext) {
    const mimeTypes = {
      '.jpg': 'image/jpeg',
      '.jpeg': 'image/jpeg',
      '.png': 'image/png',
      '.heic': 'image/heic',
      '.heif': 'image/heif',
      '.pdf': 'application/pdf'
    };
    return mimeTypes[ext.toLowerCase()] || 'application/octet-stream';
  }

  /**
   * List files for a specific request
   * @param {string} organizationId - Organization UUID
   * @param {string} requestId - Request UUID
   */
  static async listRequestFiles(organizationId, requestId) {
    try {
      const prefix = `${organizationId}/${requestId}/`;
      
      const { data, error } = await supabaseServiceRole
        .storage
        .from(BUCKET_NAME)
        .list(prefix);

      if (error) {
        throw new Error(`Failed to list files: ${error.message}`);
      }

      return data || [];
    } catch (error) {
      console.error('[DocumentStorage] List files failed:', error);
      throw error;
    }
  }
}

export default DocumentStorageService;
