import { createClient } from '@supabase/supabase-js';
import { logInfo, logError, logWarn, logDebug } from '../../../shared/logger.js';
import fetch from 'node-fetch';
import FormData from 'form-data';

class CallRecordingService {
  constructor() {
    this.supabaseUrl = process.env.SUPABASE_URL;
    this.supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    this.ultravoxApiKey = process.env.ULTRAVOX_API_KEY;
    
    if (!this.supabaseUrl || !this.supabaseServiceKey) {
      throw new Error('SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set');
    }
    
    if (!this.ultravoxApiKey) {
      console.warn('[CallRecordingService] ULTRAVOX_API_KEY not configured. Call recording features will be limited in development mode.');
    }
    
    this.supabaseClient = createClient(this.supabaseUrl, this.supabaseServiceKey);
    this.bucketName = 'call-recordings';
    
    // Initialize the bucket on startup
    this.initializeBucket();
  }

  /**
   * Initialize the Supabase storage bucket for call recordings
   */
  async initializeBucket() {
    try {
      // Check if bucket exists
      const { data: buckets, error: listError } = await this.supabaseClient.storage.listBuckets();
      
      if (listError) {
        logError('CallRecordingService', 'Error listing buckets:', listError);
        return;
      }

      const bucketExists = buckets.some(bucket => bucket.name === this.bucketName);
      
      if (!bucketExists) {
        // Create the bucket
        const { data, error } = await this.supabaseClient.storage.createBucket(this.bucketName, {
          public: false,
          allowedMimeTypes: ['audio/mpeg', 'audio/mp3', 'audio/wav'],
          fileSizeLimit: 50 * 1024 * 1024 // 50MB limit
        });
        
        if (error) {
          logError('CallRecordingService', 'Error creating bucket:', error);
        } else {
          logInfo('CallRecordingService', `Created bucket: ${this.bucketName}`);
        }
      } else {
        logDebug('CallRecordingService', `Bucket ${this.bucketName} already exists`);
      }
    } catch (error) {
      logError('CallRecordingService', 'Error initializing bucket:', error);
    }
  }

  /**
   * Download recording from Ultravox API
   */
  async downloadRecordingFromUltravox(callId) {
    try {
      const url = `https://api.ultravox.ai/api/calls/${callId}/recording`;
      const headers = {
        'X-API-Key': this.ultravoxApiKey
      };

      logDebug('CallRecordingService', `Downloading recording for call ${callId} from Ultravox`);
      
      const response = await fetch(url, { headers });
      
      if (response.status === 404) {
        logWarn('CallRecordingService', `No recording found for call ${callId}`);
        return null;
      }
      
      if (response.status === 302) {
        // Handle redirect
        const redirectUrl = response.headers.get('Location');
        if (redirectUrl) {
          const redirectResponse = await fetch(redirectUrl, { headers });
          if (redirectResponse.status === 200) {
            return await redirectResponse.buffer();
          }
        }
      }
      
      if (response.status === 200) {
        return await response.buffer();
      }
      
      throw new Error(`Failed to download recording: ${response.status} ${response.statusText}`);
    } catch (error) {
      logError('CallRecordingService', `Error downloading recording for call ${callId}:`, error);
      throw error;
    }
  }

  /**
   * Convert WAV to MP3 using FFmpeg (if available)
   * For now, we'll store the original format and add conversion later
   */
  async convertToMp3(audioBuffer, callId) {
    // For now, return the original buffer
    // TODO: Implement FFmpeg conversion if needed
    return audioBuffer;
  }

  /**
   * Upload recording to Supabase storage
   */
  async uploadToSupabaseStorage(audioBuffer, organizationId, callId, fileExtension = 'mp3') {
    try {
      const fileName = `${organizationId}/${callId}.${fileExtension}`;
      
      logDebug('CallRecordingService', `Uploading recording to: ${fileName}`);
      
      const { data, error } = await this.supabaseClient.storage
        .from(this.bucketName)
        .upload(fileName, audioBuffer, {
          contentType: fileExtension === 'mp3' ? 'audio/mpeg' : 'audio/wav',
          upsert: true // Allow overwriting if file exists
        });

      if (error) {
        logError('CallRecordingService', `Error uploading file ${fileName}:`, error);
        throw error;
      }

      // Get the public URL (for organization access)
      const { data: urlData } = this.supabaseClient.storage
        .from(this.bucketName)
        .getPublicUrl(fileName);

      return {
        path: fileName,
        publicUrl: urlData.publicUrl
      };
    } catch (error) {
      logError('CallRecordingService', `Error uploading recording for call ${callId}:`, error);
      throw error;
    }
  }

  /**
   * Store recording reference in database
   */
  async storeRecordingReference(callId, recordingUrl, organizationId) {
    try {
      const { data, error } = await this.supabaseClient
        .from('calls')
        .update({ recording_url: recordingUrl })
        .eq('ultravox_call_id', callId)
        .eq('organization_id', organizationId);

      if (error) {
        logError('CallRecordingService', `Error storing recording reference for call ${callId}:`, error);
        throw error;
      }

      logInfo('CallRecordingService', `Stored recording reference for call ${callId}`);
      return data;
    } catch (error) {
      logError('CallRecordingService', `Error storing recording reference:`, error);
      throw error;
    }
  }

  /**
   * Process call recording - main entry point
   * This will be called when a call ends
   */
  async processCallRecording(ultravoxCallId, organizationId) {
    try {
      logInfo('CallRecordingService', `Processing recording for call ${ultravoxCallId}, org ${organizationId}`);

      // Download recording from Ultravox
      const audioBuffer = await this.downloadRecordingFromUltravox(ultravoxCallId);
      
      if (!audioBuffer) {
        logWarn('CallRecordingService', `No recording available for call ${ultravoxCallId}`);
        return null;
      }

      // Convert to MP3 if needed (for now, assuming it's already in a good format)
      const mp3Buffer = await this.convertToMp3(audioBuffer, ultravoxCallId);

      // Upload to Supabase storage
      const uploadResult = await this.uploadToSupabaseStorage(mp3Buffer, organizationId, ultravoxCallId, 'mp3');

      // Store reference in database
      await this.storeRecordingReference(ultravoxCallId, uploadResult.path, organizationId);

      logInfo('CallRecordingService', `Successfully processed recording for call ${ultravoxCallId}`);
      
      return {
        success: true,
        recordingUrl: uploadResult.path,
        publicUrl: uploadResult.publicUrl
      };
    } catch (error) {
      logError('CallRecordingService', `Failed to process recording for call ${ultravoxCallId}:`, error);
      return {
        success: false,
        error: error.message
      };
    }
  }

  /**
   * Get recording URL for a call from database call ID (with organization access control)
   * @param {string} databaseCallId - The database call ID (numeric ID from calls table)
   * @param {string} organizationId - Organization ID for access control
   * @returns {Object|null} Recording URL and expiry information
   */
  async getCallRecordingByDatabaseId(databaseCallId, organizationId) {
    try {
      // First, lookup the ultravox_call_id from the database call ID
      const { data: callData, error: lookupError } = await this.supabaseClient
        .from('calls')
        .select('ultravox_call_id')
        .eq('id', databaseCallId)
        .eq('organization_id', organizationId)
        .single();
      
      if (lookupError || !callData) {
        logError('CallRecordingService', `Call not found: ${databaseCallId}`, lookupError);
        return null;
      }
      
      if (!callData.ultravox_call_id) {
        logWarn('CallRecordingService', `No ultravox_call_id for call ${databaseCallId}`);
        return null;
      }
      
      // Now get the recording using the ultravox_call_id
      return await this.getCallRecording(callData.ultravox_call_id, organizationId);
    } catch (error) {
      logError('CallRecordingService', `Error getting recording by database ID:`, error);
      throw error;
    }
  }
  
  /**
   * Get signed URL for a recording path (without organization check)
   * Used for generating fresh signed URLs during retries
   * @param {string} recordingPath - The storage path (e.g., "org123/call456.mp3")
   * @param {number} expiresIn - Expiry time in seconds (default: 3600 = 1 hour)
   * @returns {string|null} Signed URL or null if error
   */
  async getSignedUrlForRecordingPath(recordingPath, expiresIn = 3600) {
    try {
      if (!recordingPath) {
        return null;
      }

      logDebug('CallRecordingService', `Creating signed URL for path: ${recordingPath}`);
      
      const { data, error } = await this.supabaseClient.storage
        .from(this.bucketName)
        .createSignedUrl(recordingPath, expiresIn);

      if (error) {
        logError('CallRecordingService', 'Error creating signed URL for path', {
          path: recordingPath,
          error: error.message
        });
        return null;
      }

      if (!data || !data.signedUrl) {
        logWarn('CallRecordingService', `Signed URL creation returned no URL for path: ${recordingPath}`);
        return null;
      }

      logDebug('CallRecordingService', `Signed URL created successfully for path: ${recordingPath}`);
      return data.signedUrl;
    } catch (error) {
      logError('CallRecordingService', 'Exception creating signed URL', {
        path: recordingPath,
        error: error.message
      });
      return null;
    }
  }

  /**
   * Get recording path from ultravox_call_id and organization_id
   * @param {string} ultravoxCallId - The Ultravox call ID
   * @param {string} organizationId - Organization ID for access control
   * @returns {string|null} Recording path or null if not found
   */
  async getRecordingPathForCall(ultravoxCallId, organizationId) {
    try {
      const { data, error } = await this.supabaseClient
        .from('calls')
        .select('recording_url')
        .eq('ultravox_call_id', ultravoxCallId)
        .eq('organization_id', organizationId)
        .single();

      if (error || !data || !data.recording_url) {
        logDebug('CallRecordingService', `No recording path found for call ${ultravoxCallId}`);
        return null;
      }

      return data.recording_url;
    } catch (error) {
      logError('CallRecordingService', 'Error getting recording path', {
        ultravoxCallId,
        error: error.message
      });
      return null;
    }
  }

  /**
   * Get recording URL for a call (with organization access control)
   */
  async getCallRecording(callId, organizationId) {
    try {
      const { data, error } = await this.supabaseClient
        .from('calls')
        .select('recording_url, ultravox_call_id')
        .eq('ultravox_call_id', callId)
        .eq('organization_id', organizationId)
        .single();

      if (error) {
        logError('CallRecordingService', `Error fetching recording for call ${callId}:`, error);
        throw error;
      }

      if (!data || !data.recording_url) {
        return null;
      }

      // Generate signed URL for secure access
      logInfo('CallRecordingService', `Creating signed URL for: ${data.recording_url} in bucket: ${this.bucketName}`);
      
      const { data: urlData, error: urlError } = await this.supabaseClient.storage
        .from(this.bucketName)
        .createSignedUrl(data.recording_url, 3600); // 1 hour expiry

      if (urlError) {
        logError('CallRecordingService', `Error creating signed URL:`, urlError);
        throw urlError;
      }

      if (!urlData || !urlData.signedUrl) {
        logError('CallRecordingService', `Signed URL creation returned no URL:`, urlData);
        return null;
      }

      logInfo('CallRecordingService', `Signed URL created successfully`);
      
      return {
        recordingUrl: urlData.signedUrl,
        expiresAt: new Date(Date.now() + 3600000).toISOString() // 1 hour from now
      };
    } catch (error) {
      logError('CallRecordingService', `Error getting recording:`, error);
      throw error;
    }
  }

  /**
   * Get all recordings for an organization (with pagination)
   */
  async getOrganizationRecordings(organizationId, options = {}) {
    try {
      const { page = 1, pageSize = 50, startDate, endDate } = options;
      const offset = (page - 1) * pageSize;

      let query = this.supabaseClient
        .from('calls')
        .select('ultravox_call_id, recording_url, created_at, duration, to_number, status')
        .eq('organization_id', organizationId)
        .not('recording_url', 'is', null)
        .order('created_at', { ascending: false })
        .range(offset, offset + pageSize - 1);

      if (startDate) {
        query = query.gte('created_at', startDate);
      }
      if (endDate) {
        query = query.lte('created_at', endDate);
      }

      const { data, error, count } = await query;

      if (error) {
        logError('CallRecordingService', `Error fetching organization recordings:`, error);
        throw error;
      }

      // Generate signed URLs for each recording
      const recordingsWithUrls = await Promise.all(
        data.map(async (call) => {
          if (call.recording_url) {
            const { data: urlData } = await this.supabaseClient.storage
              .from(this.bucketName)
              .createSignedUrl(call.recording_url, 3600);
            
            return {
              ...call,
              signedUrl: urlData?.signedUrl
            };
          }
          return call;
        })
      );

      return {
        recordings: recordingsWithUrls,
        pagination: {
          page,
          pageSize,
          total: count
        }
      };
    } catch (error) {
      logError('CallRecordingService', `Error getting organization recordings:`, error);
      throw error;
    }
  }

  /**
   * Check if call recording is enabled for a receptionist
   */
  async isCallRecordingEnabled(receptionistConfigId) {
    try {
      const { data, error } = await this.supabaseClient
        .from('receptionist_configs')
        .select('call_recording_enabled')
        .eq('id', receptionistConfigId)
        .single();

      if (error) {
        logError('CallRecordingService', `Error checking recording status:`, error);
        return false;
      }

      return data?.call_recording_enabled || false;
    } catch (error) {
      logError('CallRecordingService', `Error checking recording status:`, error);
      return false;
    }
  }

  /**
   * Enable/disable call recording for a receptionist
   */
  async setCallRecordingEnabled(receptionistConfigId, enabled, organizationId) {
    try {
      const { data, error } = await this.supabaseClient
        .from('receptionist_configs')
        .update({ call_recording_enabled: enabled })
        .eq('id', receptionistConfigId)
        .eq('organization_id', organizationId);

      if (error) {
        logError('CallRecordingService', `Error updating recording setting:`, error);
        throw error;
      }

      logInfo('CallRecordingService', `${enabled ? 'Enabled' : 'Disabled'} call recording for receptionist ${receptionistConfigId}`);
      return data;
    } catch (error) {
      logError('CallRecordingService', `Error updating recording setting:`, error);
      throw error;
    }
  }
}

export default CallRecordingService;