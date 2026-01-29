import { logInfo, logError, logWarn } from '../../../shared/logger.js';
import { createClient } from '@supabase/supabase-js';
import { getTwilioClientForOrganization } from './dids.js';
import crypto from 'crypto';

// Create logger object for compatibility
const logger = {
  info: (message, data) => logInfo('VoicemailService', message, data),
  error: (message, data) => logError('VoicemailService', message, data),
  warn: (message, data) => logWarn('VoicemailService', message, data)
};

class VoicemailService {
  constructor() {
    this.supabaseUrl = process.env.SUPABASE_URL;
    this.supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    this.supabaseClient = createClient(this.supabaseUrl, this.supabaseServiceKey);
    
    // Lazy load notification service to avoid circular dependencies
    this._voicemailNotificationService = null;
  }

  /**
   * Get VoicemailNotificationService instance (lazy loaded)
   */
  async getVoicemailNotificationService() {
    if (!this._voicemailNotificationService) {
      try {
        const { default: VoicemailNotificationService } = await import('../../notifications/services/VoicemailNotificationService.js');
        this._voicemailNotificationService = VoicemailNotificationService;
      } catch (error) {
        logger.warn('VoicemailNotificationService not available:', error.message);
        return null;
      }
    }
    return this._voicemailNotificationService;
  }

  /**
   * Create a new voicemail record
   */
  async createVoicemail(voicemailData) {
    try {
      const { data, error } = await this.supabaseClient
        .from('voicemails')
        .insert([voicemailData])
        .select(`
          id,
          organization_id,
          caller_phone_number,
          caller_name,
          voicemail_number,
          twilio_call_sid,
          status,
          priority,
          created_at,
          updated_at
        `)
        .single();

      if (error) {
        logger.error('Error creating voicemail:', error);
        throw new Error(`Failed to create voicemail: ${error.message}`);
      }

      logger.info('Voicemail created successfully:', { voicemailId: data.id });
      
      // Trigger new voicemail notification if recording is complete and organization info is available
      if (data.status === 'new' && data.recording_url) {
        this.sendNewVoicemailNotification(data).catch(error => {
          logger.error('Failed to send new voicemail notification:', error);
        });
      }
      
      return data;
    } catch (error) {
      logger.error('VoicemailService.createVoicemail error:', error);
      throw error;
    }
  }

  /**
   * Get voicemails with filtering and pagination
   */
  async getVoicemails(organizationId, filters = {}, pagination = {}) {
    try {
      const { 
        status, 
        startDate, 
        endDate, 
        callerNumber,
        priority,
        searchTerm,
        agentId
      } = filters;
      
      const { 
        page = 1, 
        limit = 20, 
        sortBy = 'created_at', 
        sortOrder = 'desc' 
      } = pagination;

      let query = this.supabaseClient
        .from('voicemails')
        .select(`
          id,
          organization_id,
          caller_phone_number,
          caller_name,
          caller_id,
          voicemail_number,
          twilio_call_sid,
          recording_url,
          recording_duration,
          transcription,
          transcription_status,
          transcription_confidence,
          status,
          priority,
          listened_at,
          listened_by,
          created_at,
          updated_at,
          metadata,
          tags
        `, { count: 'exact' })
        .eq('organization_id', organizationId)
        .neq('status', 'deleted');

      // Apply filters
      if (status) {
        query = query.eq('status', status);
      }

      if (startDate) {
        query = query.gte('created_at', startDate);
      }

      if (endDate) {
        query = query.lte('created_at', endDate);
      }

      if (callerNumber) {
        query = query.eq('caller_phone_number', callerNumber);
      }

      if (priority) {
        query = query.eq('priority', priority);
      }

      if (searchTerm) {
        query = query.or(`transcription.ilike.%${searchTerm}%,caller_name.ilike.%${searchTerm}%,caller_phone_number.ilike.%${searchTerm}%`);
      }

      if (agentId) {
        // Look up the agent to get their phone number for fallback matching
        const { data: agentData } = await this.supabaseClient
          .from('ai_agents')
          .select('phone_number')
          .eq('id', agentId)
          .single();
        
        if (agentData?.phone_number) {
          // Match by either FK or phone number (for legacy voicemails without FK)
          const cleanPhone = agentData.phone_number.replace(/\D/g, '');
          query = query.or(`receptionist_agent_id.eq.${agentId},voicemail_number.ilike.%${cleanPhone}%`);
        } else {
          // No phone number - just filter by FK
          query = query.eq('receptionist_agent_id', agentId);
        }
      }

      // Apply sorting
      query = query.order(sortBy, { ascending: sortOrder === 'asc' });

      // Apply pagination
      const offset = (page - 1) * limit;
      query = query.range(offset, offset + limit - 1);

      const { data, error, count } = await query;

      if (error) {
        logger.error('Error fetching voicemails:', error);
        throw new Error(`Failed to fetch voicemails: ${error.message}`);
      }

      return {
        voicemails: data || [],
        pagination: {
          page,
          limit,
          total: count,
          totalPages: Math.ceil(count / limit)
        }
      };
    } catch (error) {
      logger.error('VoicemailService.getVoicemails error:', error);
      throw error;
    }
  }

  /**
   * Get a specific voicemail by ID
   */
  async getVoicemailById(voicemailId, organizationId) {
    try {
      const { data, error } = await this.supabaseClient
        .from('voicemails')
        .select(`
          id,
          organization_id,
          caller_phone_number,
          caller_name,
          caller_id,
          voicemail_number,
          receptionist_agent_id,
          twilio_call_sid,
          twilio_recording_sid,
          recording_url,
          recording_duration,
          audio_file_path,
          audio_file_size,
          audio_format,
          transcription,
          transcription_confidence,
          transcription_status,
          transcription_error,
          deepgram_request_id,
          status,
          priority,
          metadata,
          tags,
          created_at,
          updated_at,
          listened_at,
          listened_by,
          archived_at,
          archived_by
        `)
        .eq('id', voicemailId)
        .eq('organization_id', organizationId)
        .neq('status', 'deleted')
        .single();

      if (error) {
        if (error.code === 'PGRST116') {
          return null; // Not found
        }
        logger.error('Error fetching voicemail:', error);
        throw new Error(`Failed to fetch voicemail: ${error.message}`);
      }

      return data;
    } catch (error) {
      logger.error('VoicemailService.getVoicemailById error:', error);
      throw error;
    }
  }

  /**
   * Update voicemail status
   */
  async updateVoicemailStatus(voicemailId, organizationId, status, additionalData = {}) {
    try {
      const updateData = {
        status,
        updated_at: new Date().toISOString(),
        ...additionalData
      };

      if (status === 'listened') {
        updateData.listened_at = new Date().toISOString();
      } else if (status === 'archived') {
        updateData.archived_at = new Date().toISOString();
      }

      const { data, error } = await this.supabaseClient
        .from('voicemails')
        .update(updateData)
        .eq('id', voicemailId)
        .eq('organization_id', organizationId)
        .select()
        .single();

      if (error) {
        logger.error('Error updating voicemail status:', error);
        throw new Error(`Failed to update voicemail status: ${error.message}`);
      }

      logger.info('Voicemail status updated:', { voicemailId, status });
      return data;
    } catch (error) {
      logger.error('VoicemailService.updateVoicemailStatus error:', error);
      throw error;
    }
  }

  /**
   * Delete/archive voicemail
   */
  async deleteVoicemail(voicemailId, organizationId, userId = null) {
    try {
      const updateData = {
        status: 'archived',
        archived_at: new Date().toISOString(),
        updated_at: new Date().toISOString()
      };

      if (userId) {
        updateData.archived_by = userId;
      }

      const { data, error } = await this.supabaseClient
        .from('voicemails')
        .update(updateData)
        .eq('id', voicemailId)
        .eq('organization_id', organizationId)
        .select()
        .single();

      if (error) {
        logger.error('Error archiving voicemail:', error);
        throw new Error(`Failed to archive voicemail: ${error.message}`);
      }

      logger.info('Voicemail archived:', { voicemailId });
      return data;
    } catch (error) {
      logger.error('VoicemailService.deleteVoicemail error:', error);
      throw error;
    }
  }

  /**
   * Trigger transcription for a voicemail
   */
  async triggerTranscription(voicemailId, organizationId) {
    try {
      // Update status to transcribing
      const { data, error } = await this.supabaseClient
        .from('voicemails')
        .update({
          transcription_status: 'processing',
          updated_at: new Date().toISOString()
        })
        .eq('id', voicemailId)
        .eq('organization_id', organizationId)
        .select()
        .single();

      if (error) {
        logger.error('Error updating voicemail for transcription:', error);
        throw new Error(`Failed to trigger transcription: ${error.message}`);
      }

      // Here you would typically trigger the actual transcription service (Deepgram)
      // For now, we'll just log and return the updated record
      logger.info('Transcription triggered for voicemail:', { voicemailId });
      
      return data;
    } catch (error) {
      logger.error('VoicemailService.triggerTranscription error:', error);
      throw error;
    }
  }

  /**
   * Update transcription status and content
   */
  async updateTranscriptionStatus(voicemailId, organizationId, status, transcriptionData = {}) {
    try {
      const updateData = {
        transcription_status: status,
        updated_at: new Date().toISOString(),
        ...transcriptionData
      };

      const { data, error } = await this.supabaseClient
        .from('voicemails')
        .update(updateData)
        .eq('id', voicemailId)
        .eq('organization_id', organizationId)
        .select()
        .single();

      if (error) {
        logger.error('Error updating transcription status:', error);
        throw new Error(`Failed to update transcription status: ${error.message}`);
      }

      logger.info('Transcription status updated:', { voicemailId, status });

      // Trigger appropriate notifications based on status
      if (status === 'completed' && data.transcription) {
        this.sendTranscriptionCompletedNotification(data).catch(error => {
          logger.error('Failed to send transcription completed notification:', error);
        });
      } else if (status === 'failed') {
        const failureReason = transcriptionData.transcription_error || 'Unknown transcription error';
        this.sendTranscriptionFailedNotification(data, failureReason).catch(error => {
          logger.error('Failed to send transcription failed notification:', error);
        });
      }

      return data;
    } catch (error) {
      logger.error('VoicemailService.updateTranscriptionStatus error:', error);
      throw error;
    }
  }

  /**
   * Get organization voicemail settings from receptionist_configs
   */
  async getVoicemailSettings(organizationId) {
    try {
      const { data, error } = await this.supabaseClient
        .from('receptionist_configs')
        .select(`
          voicemail_enabled,
          voicemail_number,
          voicemail_greeting,
          voicemail_max_duration
        `)
        .eq('organization_id', organizationId)
        .eq('voicemail_enabled', true)
        .single();

      if (error) {
        if (error.code === 'PGRST116') {
          // No settings found, return defaults
          return this.getDefaultVoicemailSettings();
        }
        logger.error('Error fetching voicemail settings:', error);
        throw new Error(`Failed to fetch voicemail settings: ${error.message}`);
      }

      return data;
    } catch (error) {
      logger.error('VoicemailService.getVoicemailSettings error:', error);
      throw error;
    }
  }

  /**
   * Update organization voicemail settings in receptionist_configs
   */
  async updateVoicemailSettings(organizationId, settings) {
    try {
      const { data, error } = await this.supabaseClient
        .from('receptionist_configs')
        .update({
          voicemail_enabled: settings.enabled,
          voicemail_greeting: settings.greeting_message,
          voicemail_max_duration: settings.max_recording_duration,
          updated_at: new Date().toISOString()
        })
        .eq('organization_id', organizationId)
        .select()
        .single();

      if (error) {
        logger.error('Error updating voicemail settings:', error);
        throw new Error(`Failed to update voicemail settings: ${error.message}`);
      }

      logger.info('Voicemail settings updated:', { organizationId });
      return data;
    } catch (error) {
      logger.error('VoicemailService.updateVoicemailSettings error:', error);
      throw error;
    }
  }

  /**
   * Handle Twilio recording completion webhook
   */
  async handleRecordingCompletion(recordingData) {
    try {
      const {
        CallSid,
        RecordingUrl,
        RecordingDuration,
        RecordingSid
      } = recordingData;

      // Find the voicemail by call SID
      const { data: voicemail, error: findError } = await this.supabaseClient
        .from('voicemails')
        .select('*')
        .eq('twilio_call_sid', CallSid)
        .single();

      if (findError) {
        logger.error('Error finding voicemail for recording:', findError);
        throw new Error(`Failed to find voicemail: ${findError.message}`);
      }

      // Update voicemail with recording information
      const { data, error } = await this.supabaseClient
        .from('voicemails')
        .update({
          recording_url: RecordingUrl,
          recording_duration: parseInt(RecordingDuration),
          twilio_recording_sid: RecordingSid,
          status: 'new', // Set to new so it shows up in dashboard
          transcription_status: 'pending', // Ready for transcription
          updated_at: new Date().toISOString()
        })
        .eq('id', voicemail.id)
        .select()
        .single();

      if (error) {
        logger.error('Error updating voicemail with recording:', error);
        throw new Error(`Failed to update voicemail: ${error.message}`);
      }

      logger.info('Voicemail recording updated:', { voicemailId: data.id, recordingSid: RecordingSid });
      
      // Trigger new voicemail notification now that recording is complete
      this.sendNewVoicemailNotification(data).catch(error => {
        logger.error('Failed to send new voicemail notification:', error);
      });
      
      return data;
    } catch (error) {
      logger.error('VoicemailService.handleRecordingCompletion error:', error);
      throw error;
    }
  }

  /**
   * Get default voicemail settings
   */
  getDefaultVoicemailSettings() {
    return {
      voicemail_enabled: true,
      voicemail_max_duration: 180, // 3 minutes
      voicemail_greeting: "Please leave your message after the tone, and we will get back to you as soon as possible."
    };
  }

  /**
   * Mark voicemail as listened
   */
  async markAsListened(voicemailId, organizationId, userId = null) {
    const additionalData = {
      listened_at: new Date().toISOString()
    };
    
    if (userId) {
      additionalData.listened_by = userId;
    }

    return await this.updateVoicemailStatus(voicemailId, organizationId, 'listened', additionalData);
  }

  /**
   * Get voicemail by Twilio call SID
   */
  async getVoicemailByCallSid(callSid) {
    try {
      const { data, error } = await this.supabaseClient
        .from('voicemails')
        .select('*')
        .eq('twilio_call_sid', callSid)
        .single();

      if (error) {
        if (error.code === 'PGRST116') {
          return null; // Not found
        }
        logger.error('Error fetching voicemail by call SID:', error);
        throw new Error(`Failed to fetch voicemail: ${error.message}`);
      }

      return data;
    } catch (error) {
      logger.error('VoicemailService.getVoicemailByCallSid error:', error);
      throw error;
    }
  }

  /**
   * Transfer call to voicemail (called from Ultravox tool)
   */
  async transferToVoicemail(transferData) {
    try {
      const {
        callSid,
        organizationId,
        callerNumber,
        callerName,
        voicemailNumber,
        receptionistAgentId,
        priority = 'normal'
      } = transferData;

      const voicemailData = {
        organization_id: organizationId,
        caller_phone_number: callerNumber,
        caller_name: callerName,
        voicemail_number: voicemailNumber,
        twilio_call_sid: callSid,
        receptionist_agent_id: receptionistAgentId,
        status: 'new', // Will be updated when recording completes
        transcription_status: 'pending',
        priority,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString()
      };

      const voicemail = await this.createVoicemail(voicemailData);
      
      logger.info('Call transferred to voicemail:', {
        callSid,
        voicemailId: voicemail.id
      });

      return voicemail;
    } catch (error) {
      logger.error('VoicemailService.transferToVoicemail error:', error);
      throw error;
    }
  }

  /**
   * Handle voicemail transfer request from Ultravox tool
   * This performs the actual Twilio call redirect to voicemail
   */
  async handleVoicemailTransfer(callId, organizationId, reason = null, callerContext = null) {
    try {
      logger.info('Processing voicemail transfer request:', {
        callId,
        organizationId,
        reason,
        callerContext
      });

      // Get organization's voicemail settings
      const voicemailSettings = await this.getVoicemailSettings(organizationId);
      
      if (!voicemailSettings || !voicemailSettings.voicemail_enabled) {
        throw new Error('Voicemail not enabled for this organization');
      }

      if (!voicemailSettings.voicemail_number) {
        throw new Error('No voicemail number configured for this organization');
      }

      // Get organization-scoped Twilio client
      const twilioClient = await this.getTwilioClientForOrganization(organizationId);
      
      // Get the Twilio call SID - might be the same as callId or need mapping
      let twilioCallSid = callId;
      
      // Check if this is an Ultravox call ID that needs mapping to Twilio SID
      const validTwilioSid = /^CA[a-f0-9]{32}$/;
      if (!validTwilioSid.test(callId)) {
        // Try to find the Twilio call SID by Ultravox call ID
        const { data: callRecord } = await this.supabaseClient
          .from('calls')
          .select('call_sid')
          .eq('ultravox_call_id', callId)
          .eq('organization_id', organizationId)
          .single();
          
        if (callRecord?.call_sid) {
          twilioCallSid = callRecord.call_sid;
          logger.info('Mapped Ultravox call ID to Twilio SID:', {
            ultravoxCallId: callId,
            twilioCallSid
          });
        } else {
          throw new Error(`Could not find Twilio call SID for Ultravox call ID: ${callId}`);
        }
      }

      // Create the TwiML to redirect to voicemail greeting endpoint
      const baseUrl = process.env.BASE_URL || 'https://clearaivoice.com';
      const voicemailTwiML = `
        <Response>
          <Say voice="alice">Transferring you to voicemail. Please hold.</Say>
          <Redirect method="POST">${baseUrl}/api/v1/twiml/voicemail/greeting/${encodeURIComponent(voicemailSettings.voicemail_number)}</Redirect>
        </Response>
      `;

      // Update the Twilio call to redirect to voicemail
      await twilioClient.calls(twilioCallSid).update({
        twiml: voicemailTwiML
      });

      logger.info('Successfully redirected call to voicemail:', {
        twilioCallSid,
        voicemailNumber: voicemailSettings.voicemail_number,
        organizationId
      });

      // Update call status in database
      await this.supabaseClient
        .from('calls')
        .update({
          status: 'transferred_to_voicemail',
          transfer_status: 'voicemail_redirect',
          metadata: {
            transfer_reason: reason,
            caller_context: callerContext,
            voicemail_number: voicemailSettings.voicemail_number,
            transfer_timestamp: new Date().toISOString()
          },
          updated_at: new Date().toISOString()
        })
        .eq('call_sid', twilioCallSid)
        .eq('organization_id', organizationId);

      return {
        success: true,
        twilioCallSid,
        voicemailNumber: voicemailSettings.voicemail_number,
        message: 'Call successfully transferred to voicemail'
      };

    } catch (error) {
      logger.error('VoicemailService.handleVoicemailTransfer error:', error);
      throw error;
    }
  }

  /**
   * Get voicemail summary for dashboard
   */
  async getVoicemailSummary(organizationId) {
    try {
      const { data, error } = await this.supabaseClient
        .from('voicemail_summary')
        .select('*')
        .eq('organization_id', organizationId)
        .single();

      if (error) {
        if (error.code === 'PGRST116') {
          // No data found, return empty summary
          return {
            total_voicemails: 0,
            new_voicemails: 0,
            listened_voicemails: 0,
            archived_voicemails: 0,
            transcribed_voicemails: 0,
            avg_duration: 0,
            voicemails_today: 0,
            voicemails_this_week: 0
          };
        }
        logger.error('Error fetching voicemail summary:', error);
        throw new Error(`Failed to fetch voicemail summary: ${error.message}`);
      }

      return data;
    } catch (error) {
      logger.error('VoicemailService.getVoicemailSummary error:', error);
      throw error;
    }
  }

  /**
   * Get organization ID by voicemail number
   */
  async getOrganizationByVoicemailNumber(voicemailNumber) {
    try {
      // First check receptionist_configs for the voicemail number
      const { data: configData, error: configError } = await this.supabaseClient
        .from('receptionist_configs')
        .select('organization_id')
        .eq('voicemail_number', voicemailNumber)
        .eq('voicemail_enabled', true)
        .single();

      if (!configError && configData) {
        logger.info('Found organization for voicemail number via receptionist_configs:', {
          voicemailNumber,
          organizationId: configData.organization_id
        });
        return configData.organization_id;
      }

      // Fallback: check organizations table for default_voicemail_number
      const { data: orgData, error: orgError } = await this.supabaseClient
        .from('organizations')
        .select('id')
        .eq('default_voicemail_number', voicemailNumber)
        .single();

      if (!orgError && orgData) {
        logger.info('Found organization for voicemail number via organizations table:', {
          voicemailNumber,
          organizationId: orgData.id
        });
        return orgData.id;
      }

      logger.warn('No organization found for voicemail number:', voicemailNumber);
      return null;
    } catch (error) {
      logger.error('VoicemailService.getOrganizationByVoicemailNumber error:', error);
      return null;
    }
  }

  /**
   * Handle recording failure
   */
  async handleRecordingFailure(failureData) {
    try {
      const {
        CallSid,
        RecordingSid,
        ErrorCode,
        ErrorMessage
      } = failureData;

      logger.error('Voicemail recording failed:', {
        callSid: CallSid,
        recordingSid: RecordingSid,
        errorCode: ErrorCode,
        errorMessage: ErrorMessage
      });

      // Update voicemail record with failure information
      const { data, error } = await this.supabaseClient
        .from('voicemails')
        .update({
          transcription_status: 'failed',
          transcription_error: `Recording failed: ${ErrorMessage} (Code: ${ErrorCode})`,
          status: 'archived', // Archive failed recordings
          updated_at: new Date().toISOString()
        })
        .eq('twilio_call_sid', CallSid)
        .select()
        .single();

      if (error) {
        logger.error('Error updating voicemail with failure info:', error);
        throw new Error(`Failed to update voicemail failure: ${error.message}`);
      }

      logger.info('Voicemail recording failure processed:', {
        voicemailId: data.id,
        callSid: CallSid
      });
      
      // Trigger recording failed notification
      this.sendRecordingFailedNotification(data, ErrorMessage, ErrorCode, CallSid).catch(error => {
        logger.error('Failed to send recording failed notification:', error);
      });
      
      return data;
    } catch (error) {
      logger.error('VoicemailService.handleRecordingFailure error:', error);
      throw error;
    }
  }

  /**
   * Get organization-scoped Twilio client for webhook validation
   */
  async getTwilioClientForOrganization(organizationId) {
    try {
      return await getTwilioClientForOrganization(organizationId);
    } catch (error) {
      logger.error('Error getting Twilio client for organization:', error);
      throw error;
    }
  }

  /**
   * Validate Twilio webhook signature for organization
   */
  async validateTwilioWebhookForOrg(organizationId, signature, url, body) {
    try {
      // Get organization's Twilio auth token
      const { data: orgData, error: orgError } = await this.supabaseClient
        .from('organizations')
        .select('twilio_auth_token')
        .eq('id', organizationId)
        .single();

      if (orgError || !orgData || !orgData.twilio_auth_token) {
        throw new Error(`Organization Twilio auth token not found for org ${organizationId}`);
      }

      // Decrypt the auth token if needed
      let authToken = orgData.twilio_auth_token;
      try {
        const { decrypt } = await import('../../../shared/encryption.js');
        if (typeof decrypt === 'function') {
          authToken = decrypt(orgData.twilio_auth_token);
        }
      } catch (decryptError) {
        logger.warn('Encryption module not available, using auth token as-is');
      }

      // Create expected signature using organization's auth token
      const expectedSignature = crypto
        .createHmac('sha1', authToken)
        .update(url + Object.keys(body).sort().map(key => `${key}=${body[key]}`).join('&'))
        .digest('base64');

      return signature === expectedSignature;
    } catch (error) {
      logger.error('Error validating Twilio webhook for organization:', error);
      return false;
    }
  }

  /**
   * Send new voicemail notification
   * @private
   */
  async sendNewVoicemailNotification(voicemailData) {
    try {
      const notificationService = await this.getVoicemailNotificationService();
      if (!notificationService) return;

      // Get organization name
      const { data: orgData } = await this.supabaseClient
        .from('organizations')
        .select('name')
        .eq('id', voicemailData.organization_id)
        .single();

      const organizationName = orgData?.name || 'Your Organization';

      // Determine priority and if it should be high priority alert
      const isHighPriority = voicemailData.priority === 'high' || voicemailData.priority === 'urgent';
      
      // Get transcription preview if available
      const transcriptionPreview = voicemailData.transcription
        ? voicemailData.transcription.substring(0, 100)
        : '';

      const durationMinutes = voicemailData.recording_duration
        ? (voicemailData.recording_duration / 60)
        : 0;

      if (isHighPriority) {
        // Send high priority alert
        await notificationService.sendHighPriorityVoicemailAlert({
          organizationId: voicemailData.organization_id,
          organizationName,
          voicemailId: voicemailData.id,
          callerName: voicemailData.caller_name,
          callerPhoneNumber: voicemailData.caller_phone_number,
          durationMinutes,
          transcriptionPreview,
          priorityReason: `${voicemailData.priority} priority voicemail`
        });
      } else {
        // Send standard new voicemail notification
        await notificationService.sendNewVoicemailNotification({
          organizationId: voicemailData.organization_id,
          organizationName,
          voicemailId: voicemailData.id,
          callerName: voicemailData.caller_name,
          callerPhoneNumber: voicemailData.caller_phone_number,
          durationMinutes,
          transcriptionPreview,
          priority: voicemailData.priority || 'normal'
        });
      }

      logger.info('Voicemail notification sent successfully', {
        voicemailId: voicemailData.id,
        organizationId: voicemailData.organization_id,
        isHighPriority
      });
    } catch (error) {
      logger.error('Failed to send voicemail notification:', error);
    }
  }

  /**
   * Send recording failed notification
   * @private
   */
  async sendRecordingFailedNotification(voicemailData, errorMessage, errorCode, callSid) {
    try {
      const notificationService = await this.getVoicemailNotificationService();
      if (!notificationService) return;

      // Get organization name
      const { data: orgData } = await this.supabaseClient
        .from('organizations')
        .select('name')
        .eq('id', voicemailData.organization_id)
        .single();

      const organizationName = orgData?.name || 'Your Organization';

      await notificationService.sendRecordingFailedNotification({
        organizationId: voicemailData.organization_id,
        organizationName,
        callerPhoneNumber: voicemailData.caller_phone_number,
        errorMessage,
        errorCode,
        callSid
      });

      logger.info('Recording failed notification sent successfully', {
        voicemailId: voicemailData.id,
        organizationId: voicemailData.organization_id,
        callSid
      });
    } catch (error) {
      logger.error('Failed to send recording failed notification:', error);
    }
  }

  /**
   * Send transcription completed notification
   * @private
   */
  async sendTranscriptionCompletedNotification(voicemailData) {
    try {
      const notificationService = await this.getVoicemailNotificationService();
      if (!notificationService) return;

      // Get organization name
      const { data: orgData } = await this.supabaseClient
        .from('organizations')
        .select('name')
        .eq('id', voicemailData.organization_id)
        .single();

      const organizationName = orgData?.name || 'Your Organization';

      const transcriptionPreview = voicemailData.transcription
        ? voicemailData.transcription.substring(0, 100)
        : '';

      const confidencePercentage = (voicemailData.transcription_confidence || 0) * 100;

      await notificationService.sendTranscriptionCompletedNotification({
        organizationId: voicemailData.organization_id,
        organizationName,
        voicemailId: voicemailData.id,
        callerName: voicemailData.caller_name,
        callerPhoneNumber: voicemailData.caller_phone_number,
        confidencePercentage,
        transcriptionPreview
      });

      logger.info('Transcription completed notification sent successfully', {
        voicemailId: voicemailData.id,
        organizationId: voicemailData.organization_id,
        confidencePercentage
      });
    } catch (error) {
      logger.error('Failed to send transcription completed notification:', error);
    }
  }

  /**
   * Send transcription failed notification
   * @private
   */
  async sendTranscriptionFailedNotification(voicemailData, failureReason) {
    try {
      const notificationService = await this.getVoicemailNotificationService();
      if (!notificationService) return;

      // Get organization name
      const { data: orgData } = await this.supabaseClient
        .from('organizations')
        .select('name')
        .eq('id', voicemailData.organization_id)
        .single();

      const organizationName = orgData?.name || 'Your Organization';

      await notificationService.sendTranscriptionFailedNotification({
        organizationId: voicemailData.organization_id,
        organizationName,
        voicemailId: voicemailData.id,
        callerName: voicemailData.caller_name,
        callerPhoneNumber: voicemailData.caller_phone_number,
        failureReason
      });

      logger.info('Transcription failed notification sent successfully', {
        voicemailId: voicemailData.id,
        organizationId: voicemailData.organization_id,
        failureReason
      });
    } catch (error) {
      logger.error('Failed to send transcription failed notification:', error);
    }
  }

  /**
   * Send voicemail system error notification
   * @private
   */
  async sendVoicemailSystemErrorNotification(organizationId, errorMessage, errorCode = 'UNKNOWN') {
    try {
      const notificationService = await this.getVoicemailNotificationService();
      if (!notificationService) return;

      // Get organization name
      const { data: orgData } = await this.supabaseClient
        .from('organizations')
        .select('name')
        .eq('id', organizationId)
        .single();

      const organizationName = orgData?.name || 'Your Organization';

      await notificationService.sendVoicemailErrorNotification({
        organizationId,
        organizationName,
        errorMessage,
        errorCode,
        timestamp: new Date().toISOString()
      });

      logger.info('Voicemail system error notification sent successfully', {
        organizationId,
        errorMessage,
        errorCode
      });
    } catch (error) {
      logger.error('Failed to send voicemail system error notification:', error);
    }
  }
}

export default VoicemailService;