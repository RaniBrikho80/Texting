import express from 'express';
import { createClient } from '@supabase/supabase-js';
import { authenticateToken } from '../../../shared/middleware/auth.js';
import DocumentStorageService from '../services/storage-service.js';
import DocumentCollectionPromptGenerator from '../services/ai-prompt-generator.js';
import { createUltravoxCall } from '../../telephony/services/ultravox.js';
import { getMatchingDID, getTwilioClientForOrganization } from '../../telephony/services/dids.js';

const router = express.Router();

const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const APP_BASE_URL = process.env.APP_BASE_URL || process.env.DEV_BACKEND_URL || 'http://localhost:3000';

const supabaseServiceRole = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

/**
 * Trigger document collection outreach (SMS + optional call)
 */
async function triggerDocumentOutreach(request, organizationId) {
  try {
    console.log('[DocumentOutreach] Starting outreach for request:', request.id);

    // Get Twilio client for organization
    const twilioClient = await getTwilioClientForOrganization(organizationId);
    if (!twilioClient) {
      throw new Error('Failed to get Twilio client for organization');
    }

    // Get a phone number for this organization
    const fromNumber = await getMatchingDID(organizationId, request.phone_number);
    if (!fromNumber) {
      throw new Error('No available phone number for organization');
    }

    // Generate upload link
    const uploadUrl = `${APP_BASE_URL}/upload/${request.upload_token}`;
    
    // Send SMS first
    const smsMessage = `Hi ${request.contact_name}! We need your ${request.document_type}. Please upload it here: ${uploadUrl}`;
    
    try {
      await twilioClient.messages.create({
        body: smsMessage,
        from: fromNumber,
        to: request.phone_number
      });

      console.log('[DocumentOutreach] SMS sent successfully to:', request.phone_number);

      // Update SMS attempt count
      await supabaseServiceRole
        .from('document_requests')
        .update({
          total_sms_attempts: (request.total_sms_attempts || 0) + 1,
          last_contact_at: new Date().toISOString()
        })
        .eq('id', request.id);

    } catch (smsError) {
      console.error('[DocumentOutreach] SMS failed:', smsError);
    }

    // For high/urgent intensity, also make an AI voice call with Ultravox
    if (request.intensity_level === 'high' || request.intensity_level === 'urgent') {
      try {
        // Get organization details for the prompt
        const { data: orgData } = await supabaseServiceRole
          .from('organizations')
          .select('name')
          .eq('id', organizationId)
          .single();

        const organizationName = orgData?.name || 'our office';

        // Get conversation memory for personalization
        const { ConversationMemoryService } = await import('../services/conversation-memory-service.js');
        const memoryContext = await ConversationMemoryService.getMemoryContext(
          organizationId,
          request.phone_number
        );

        // Generate AI system prompt for document collection with memory and verification
        const systemPrompt = DocumentCollectionPromptGenerator.generateSystemPrompt({
          contactName: request.contact_name,
          documentType: request.document_type,
          documentDescription: request.document_description || '',
          organizationName: organizationName,
          uploadUrl: uploadUrl,
          rejectionContext: request.ai_rejection_reason,
          isRetry: (request.total_call_attempts || 0) > 0,
          attemptNumber: (request.total_call_attempts || 0) + 1,
          memoryContext: memoryContext,
          companyPhone: request.company_phone_number,
          companyWebsite: request.company_website,
          transferNumber: request.transfer_phone_number,
          transferContact: request.transfer_contact_name || 'our team'
        });

        // Prepare call details for Ultravox
        const callDetails = {
          call_type: 'document_collection',
          prompt_content: systemPrompt,
          organization_id: organizationId,
          // Store request ID for webhook tracking
          document_request_id: request.id,
          // Include contact info
          lead: {
            name: request.contact_name,
            phone_number: request.phone_number
          }
        };

        // Create Ultravox call
        const ultravoxResponse = await createUltravoxCall(callDetails);
        const ultravoxCallId = ultravoxResponse.callId;
        const ultravoxJoinUrl = ultravoxResponse.joinUrl;

        console.log('[DocumentOutreach] Ultravox call created:', ultravoxCallId);

        // Create TwiML to connect to Ultravox
        const twiml = `
          <Response>
            <Connect>
              <Stream url="${ultravoxJoinUrl}" />
            </Connect>
          </Response>
        `;

        // Initiate the Twilio call with Ultravox connection
        await twilioClient.calls.create({
          to: request.phone_number,
          from: fromNumber,
          twiml: twiml
        });

        console.log('[DocumentOutreach] AI voice call initiated to:', request.phone_number);

        // Update call attempt count and store Ultravox call ID
        await supabaseServiceRole
          .from('document_requests')
          .update({
            total_call_attempts: (request.total_call_attempts || 0) + 1,
            last_contact_at: new Date().toISOString(),
            last_ultravox_call_id: ultravoxCallId
          })
          .eq('id', request.id);

      } catch (callError) {
        console.error('[DocumentOutreach] AI voice call failed:', callError);
      }
    }

    console.log('[DocumentOutreach] Outreach completed for request:', request.id);

  } catch (error) {
    console.error('[DocumentOutreach] Error:', error);
    throw error;
  }
}

/**
 * GET /api/v1/document-collection/templates
 * Get available document templates for organization
 */
router.get('/templates', authenticateToken, async (req, res) => {
  try {
    const organizationId = req.headers['x-organization-id'];

    // Fetch system templates and organization-specific templates
    const { data: templates, error } = await supabaseServiceRole
      .from('document_templates')
      .select('*')
      .or(`is_system_template.eq.true,organization_id.eq.${organizationId}`)
      .order('name');

    if (error) {
      console.error('[DocumentTemplates] Fetch error:', error);
      return res.status(500).json({
        error: 'Failed to fetch templates',
        message: error.message
      });
    }

    res.json({
      success: true,
      templates: templates.map(t => ({
        id: t.id,
        name: t.name,
        description: t.description,
        category: t.category,
        verificationPrompt: t.verification_prompt,
        requiredFields: t.required_fields,
        qualityRequirements: t.quality_requirements,
        collectionHints: t.collection_hints,
        isSystemTemplate: t.is_system_template
      }))
    });

  } catch (error) {
    console.error('[DocumentTemplates] Error:', error);
    res.status(500).json({
      error: 'Server error',
      message: 'Failed to fetch document templates'
    });
  }
});

/**
 * POST /api/v1/document-collection/requests
 * Create a new document collection request
 */
router.post('/requests', authenticateToken, async (req, res) => {
  try {
    const {
      phoneNumber,
      contactName,
      documentType,
      documentDescription,
      intensityLevel = 'medium',
      templateId,
      internalNotes
    } = req.body;

    const userId = req.user?.id;
    const organizationId = req.headers['x-organization-id'];

    console.log('[DocumentRequests] Creating new request:', {
      phoneNumber,
      contactName,
      documentType,
      organizationId,
      userId
    });

    // Validate required fields
    if (!phoneNumber || !contactName || !documentType || !organizationId) {
      return res.status(400).json({
        error: 'Missing required fields',
        message: 'phoneNumber, contactName, documentType are required'
      });
    }

    // Validate intensity level
    const validIntensityLevels = ['low', 'medium', 'high', 'urgent'];
    if (!validIntensityLevels.includes(intensityLevel)) {
      return res.status(400).json({
        error: 'Invalid intensity level',
        message: `Intensity must be one of: ${validIntensityLevels.join(', ')}`
      });
    }

    // Generate unique upload token
    const uploadToken = DocumentStorageService.generateUploadToken();
    const uploadUrl = `${APP_BASE_URL}/upload/${uploadToken}`;
    
    // Set expiration to 30 days from now
    const expiresAt = new Date();
    expiresAt.setDate(expiresAt.getDate() + 30);

    // Calculate next contact time based on intensity
    const nextContactAt = new Date();
    if (intensityLevel === 'low') {
      nextContactAt.setHours(nextContactAt.getHours() + 24);
    } else if (intensityLevel === 'medium') {
      nextContactAt.setHours(nextContactAt.getHours() + 12);
    } else if (intensityLevel === 'high') {
      nextContactAt.setHours(nextContactAt.getHours() + 6);
    } else if (intensityLevel === 'urgent') {
      nextContactAt.setHours(nextContactAt.getHours() + 2);
    }

    // Create document request
    const { data: request, error } = await supabaseServiceRole
      .from('document_requests')
      .insert({
        organization_id: organizationId,
        phone_number: phoneNumber,
        contact_name: contactName,
        document_type: documentType,
        document_description: documentDescription,
        template_id: templateId,
        intensity_level: intensityLevel,
        status: 'pending',
        upload_token: uploadToken,
        upload_link_expires_at: expiresAt.toISOString(),
        next_contact_at: nextContactAt.toISOString(),
        created_by: userId,
        internal_notes: internalNotes
      })
      .select()
      .single();

    if (error) {
      console.error('[DocumentRequests] Database error:', error);
      return res.status(500).json({
        error: 'Failed to create request',
        message: error.message
      });
    }

    // Log activity
    await supabaseServiceRole
      .from('document_collection_activity_log')
      .insert({
        request_id: request.id,
        activity_type: 'request_created',
        activity_description: `Document collection request created for ${documentType}`,
        performed_by: userId,
        performed_by_type: 'user',
        metadata: {
          document_type: documentType,
          intensity_level: intensityLevel,
          contact_name: contactName
        }
      });

    console.log('[DocumentRequests] Request created successfully:', request.id);

    res.status(201).json({
      success: true,
      request: {
        id: request.id,
        phoneNumber: request.phone_number,
        contactName: request.contact_name,
        documentType: request.document_type,
        status: request.status,
        intensityLevel: request.intensity_level,
        uploadUrl,
        expiresAt: request.upload_link_expires_at,
        createdAt: request.created_at
      }
    });

  } catch (error) {
    console.error('[DocumentRequests] Create request error:', error);
    res.status(500).json({
      error: 'Server error',
      message: 'Failed to create document request'
    });
  }
});

/**
 * POST /api/v1/document-collection/requests/:id/start
 * Start the document collection workflow (calls + SMS)
 */
router.post('/requests/:id/start', authenticateToken, async (req, res) => {
  try {
    const { id } = req.params;
    const organizationId = req.headers['x-organization-id'];
    const userId = req.user?.id;

    // Fetch the request
    const { data: request, error: fetchError } = await supabaseServiceRole
      .from('document_requests')
      .select('*')
      .eq('id', id)
      .eq('organization_id', organizationId)
      .single();

    if (fetchError || !request) {
      return res.status(404).json({ error: 'Request not found' });
    }

    if (request.status !== 'pending') {
      return res.status(400).json({ error: 'Request is not in pending status' });
    }

    // Update status to in_progress
    const { error: updateError } = await supabaseServiceRole
      .from('document_requests')
      .update({
        status: 'in_progress',
        last_contact_at: new Date().toISOString()
      })
      .eq('id', id);

    if (updateError) {
      console.error('[DocumentRequests] Failed to update status:', updateError);
      return res.status(500).json({ error: 'Failed to start workflow' });
    }

    // Log activity
    await supabaseServiceRole
      .from('document_collection_activity_log')
      .insert({
        request_id: id,
        activity_type: 'workflow_started',
        activity_description: 'Document collection workflow started',
        performed_by: userId,
        performed_by_type: 'user'
      });

    console.log('[DocumentRequests] Workflow started for request:', id);

    // Trigger outreach asynchronously (don't wait for it to complete)
    triggerDocumentOutreach(request, organizationId).catch(err => {
      console.error('[DocumentRequests] Outreach failed:', err);
    });

    res.json({
      success: true,
      message: 'Document collection workflow started'
    });

  } catch (error) {
    console.error('[DocumentRequests] Start workflow error:', error);
    res.status(500).json({ error: 'Server error' });
  }
});

/**
 * GET /api/v1/document-collection/requests
 * List document requests for organization (with filters)
 */
router.get('/requests', authenticateToken, async (req, res) => {
  try {
    const organizationId = req.headers['x-organization-id'];
    const { status, documentType, search } = req.query;

    let query = supabaseServiceRole
      .from('document_requests')
      .select('*, document_submissions(id, ai_verification_status, submitted_at)')
      .eq('organization_id', organizationId)
      .order('created_at', { ascending: false });

    if (status) {
      query = query.eq('status', status);
    }

    if (documentType) {
      query = query.eq('document_type', documentType);
    }

    if (search) {
      query = query.or(`contact_name.ilike.%${search}%,phone_number.ilike.%${search}%`);
    }

    const { data: requests, error } = await query;

    if (error) {
      console.error('[DocumentRequests] List error:', error);
      return res.status(500).json({
        error: 'Failed to fetch requests',
        message: error.message
      });
    }

    res.json({
      success: true,
      requests: requests.map(req => ({
        id: req.id,
        phoneNumber: req.phone_number,
        contactName: req.contact_name,
        documentType: req.document_type,
        documentDescription: req.document_description,
        status: req.status,
        intensityLevel: req.intensity_level,
        totalCallAttempts: req.total_call_attempts,
        totalSmsAttempts: req.total_sms_attempts,
        lastContactAt: req.last_contact_at,
        nextContactAt: req.next_contact_at,
        createdAt: req.created_at,
        completedAt: req.completed_at,
        submissions: req.document_submissions
      }))
    });

  } catch (error) {
    console.error('[DocumentRequests] List requests error:', error);
    res.status(500).json({
      error: 'Server error',
      message: 'Failed to fetch document requests'
    });
  }
});

/**
 * GET /api/v1/document-collection/requests/:id
 * Get detailed information about a specific request
 */
router.get('/requests/:id', authenticateToken, async (req, res) => {
  try {
    const { id } = req.params;
    const organizationId = req.user?.organizationId;

    const { data: request, error } = await supabaseServiceRole
      .from('document_requests')
      .select(`
        *,
        document_submissions(*),
        document_collection_calls(*),
        document_collection_activity_log(*)
      `)
      .eq('id', id)
      .eq('organization_id', organizationId)
      .single();

    if (error || !request) {
      return res.status(404).json({
        error: 'Request not found',
        message: 'Document request not found or access denied'
      });
    }

    res.json({
      success: true,
      request
    });

  } catch (error) {
    console.error('[DocumentRequests] Get request error:', error);
    res.status(500).json({
      error: 'Server error',
      message: 'Failed to fetch request details'
    });
  }
});

/**
 * POST /api/v1/document-collection/requests/:id/initiate
 * Start document collection (make AI call)
 */
router.post('/requests/:id/initiate', authenticateToken, async (req, res) => {
  try {
    const { id } = req.params;
    const organizationId = req.user?.organizationId;

    // Fetch request
    const { data: request, error: fetchError } = await supabaseServiceRole
      .from('document_requests')
      .select('*, organizations(name)')
      .eq('id', id)
      .eq('organization_id', organizationId)
      .single();

    if (fetchError || !request) {
      return res.status(404).json({
        error: 'Request not found',
        message: 'Document request not found or access denied'
      });
    }

    // Check if request is in valid state
    if (!['pending', 'failed'].includes(request.status)) {
      return res.status(400).json({
        error: 'Invalid status',
        message: `Cannot initiate collection - request status is ${request.status}`
      });
    }

    console.log('[DocumentRequests] Initiating collection:', {
      requestId: id,
      contactName: request.contact_name,
      phoneNumber: request.phone_number
    });

    // Get organization's phone number for outbound call
    const outboundDID = await getMatchingDID(organizationId, request.phone_number);
    
    if (!outboundDID) {
      return res.status(500).json({
        error: 'No phone number available',
        message: 'Organization has no phone number configured for outbound calls'
      });
    }

    // Generate upload URL
    const uploadUrl = `${APP_BASE_URL}/upload/${request.upload_token}`;

    // Generate AI prompt and call parameters
    const callParams = DocumentCollectionPromptGenerator.generateCallParameters({
      contactName: request.contact_name,
      phoneNumber: request.phone_number,
      documentType: request.document_type,
      documentDescription: request.document_description,
      organizationName: request.organizations?.name || 'our organization',
      uploadUrl,
      rejectionContext: request.rejection_context,
      isRetry: request.total_call_attempts > 0,
      attemptNumber: request.total_call_attempts + 1
    });

    // Add tools configuration
    const tools = DocumentCollectionPromptGenerator.getToolConfiguration();

    // Create Ultravox call
    const ultravoxCall = await createUltravoxCall({
      phoneNumber: request.phone_number,
      systemPrompt: callParams.systemPrompt,
      voice: callParams.voice,
      temperature: callParams.temperature,
      model: callParams.model,
      timeExceededMessage: callParams.timeExceededMessage,
      maxDuration: callParams.maxDuration,
      firstSpeaker: callParams.firstSpeaker,
      initialOutputMedium: callParams.initialOutputMedium,
      tools,
      organizationId
    });

    if (!ultravoxCall || !ultravoxCall.joinUrl) {
      throw new Error('Failed to create Ultravox call');
    }

    console.log('[DocumentRequests] Ultravox call created:', ultravoxCall.callId);

    // Update request status
    await supabaseServiceRole
      .from('document_requests')
      .update({
        status: 'in_progress',
        last_contact_at: new Date().toISOString(),
        total_call_attempts: request.total_call_attempts + 1
      })
      .eq('id', id);

    // Log activity
    await supabaseServiceRole
      .from('document_collection_activity_log')
      .insert({
        request_id: id,
        activity_type: 'collection_started',
        activity_description: `AI agent initiated call to ${request.phone_number}`,
        performed_by: req.user?.id,
        performed_by_type: 'user',
        metadata: {
          ultravox_call_id: ultravoxCall.callId,
          phone_number: request.phone_number
        }
      });

    res.json({
      success: true,
      message: 'Document collection initiated',
      callId: ultravoxCall.callId,
      status: 'in_progress'
    });

  } catch (error) {
    console.error('[DocumentRequests] Initiate error:', error);
    res.status(500).json({
      error: 'Failed to initiate collection',
      message: error.message
    });
  }
});

/**
 * POST /api/v1/document-collection/requests/:id/verify-rejection
 * Human verification when AI rejects document
 */
router.post('/requests/:id/verify-rejection', authenticateToken, async (req, res) => {
  try {
    const { id } = req.params;
    const { submissionId, isCorrect, notes } = req.body;
    const organizationId = req.user?.organizationId;
    const userId = req.user?.id;

    // Fetch request and submission
    const { data: request, error: requestError } = await supabaseServiceRole
      .from('document_requests')
      .select('*')
      .eq('id', id)
      .eq('organization_id', organizationId)
      .single();

    if (requestError || !request) {
      return res.status(404).json({
        error: 'Request not found'
      });
    }

    const { data: submission, error: submissionError } = await supabaseServiceRole
      .from('document_submissions')
      .select('*')
      .eq('id', submissionId)
      .eq('request_id', id)
      .single();

    if (submissionError || !submission) {
      return res.status(404).json({
        error: 'Submission not found'
      });
    }

    if (isCorrect) {
      // Human verified - document is actually correct
      await supabaseServiceRole
        .from('document_submissions')
        .update({
          ai_verification_status: 'verified',
          human_verified: true,
          human_verified_by: userId,
          human_verified_at: new Date().toISOString(),
          human_review_notes: notes
        })
        .eq('id', submissionId);

      await supabaseServiceRole
        .from('document_requests')
        .update({
          status: 'verified',
          completed_at: new Date().toISOString()
        })
        .eq('id', id);

      // Log activity
      await supabaseServiceRole
        .from('document_collection_activity_log')
        .insert({
          request_id: id,
          activity_type: 'human_reviewed',
          activity_description: 'Human verified document as correct (AI rejection overridden)',
          performed_by: userId,
          performed_by_type: 'user',
          metadata: { submission_id: submissionId, notes }
        });

      res.json({
        success: true,
        message: 'Document verified as correct',
        status: 'verified'
      });

    } else {
      // Human confirmed - document is actually incorrect
      // Update submission and prepare for retry
      await supabaseServiceRole
        .from('document_submissions')
        .update({
          human_verified: true,
          human_verified_by: userId,
          human_verified_at: new Date().toISOString(),
          human_review_notes: notes
        })
        .eq('id', submissionId);

      res.json({
        success: true,
        message: 'Rejection confirmed - ready to resume collection',
        status: 'ai_rejected'
      });
    }

  } catch (error) {
    console.error('[DocumentRequests] Verify rejection error:', error);
    res.status(500).json({
      error: 'Failed to verify rejection',
      message: error.message
    });
  }
});

/**
 * POST /api/v1/document-collection/requests/:id/resume
 * Resume collection with rejection context
 */
router.post('/requests/:id/resume', authenticateToken, async (req, res) => {
  try {
    const { id } = req.params;
    const { rejectionFeedback } = req.body;
    const organizationId = req.user?.organizationId;

    // Update request with rejection context
    const { error } = await supabaseServiceRole
      .from('document_requests')
      .update({
        status: 'pending',
        rejection_context: rejectionFeedback,
        rejection_count: supabaseServiceRole.raw('rejection_count + 1')
      })
      .eq('id', id)
      .eq('organization_id', organizationId);

    if (error) {
      return res.status(500).json({
        error: 'Failed to resume collection',
        message: error.message
      });
    }

    // Log activity
    await supabaseServiceRole
      .from('document_collection_activity_log')
      .insert({
        request_id: id,
        activity_type: 'collection_resumed',
        activity_description: 'Collection resumed with rejection context',
        performed_by: req.user?.id,
        performed_by_type: 'user',
        metadata: { rejection_feedback: rejectionFeedback }
      });

    res.json({
      success: true,
      message: 'Collection resumed - ready to initiate new attempt',
      status: 'pending'
    });

  } catch (error) {
    console.error('[DocumentRequests] Resume error:', error);
    res.status(500).json({
      error: 'Failed to resume collection',
      message: error.message
    });
  }
});

/**
 * DELETE /api/v1/document-collection/requests/:id
 * Cancel/delete a document request
 */
router.delete('/requests/:id', authenticateToken, async (req, res) => {
  try {
    const { id } = req.params;
    const organizationId = req.user?.organizationId;

    // Update status to cancelled (soft delete)
    const { error } = await supabaseServiceRole
      .from('document_requests')
      .update({
        status: 'cancelled',
        completed_at: new Date().toISOString()
      })
      .eq('id', id)
      .eq('organization_id', organizationId);

    if (error) {
      return res.status(500).json({
        error: 'Failed to cancel request',
        message: error.message
      });
    }

    // Log activity
    await supabaseServiceRole
      .from('document_collection_activity_log')
      .insert({
        request_id: id,
        activity_type: 'request_cancelled',
        activity_description: 'Document collection request cancelled',
        performed_by: req.user?.id,
        performed_by_type: 'user'
      });

    res.json({
      success: true,
      message: 'Request cancelled successfully'
    });

  } catch (error) {
    console.error('[DocumentRequests] Cancel error:', error);
    res.status(500).json({
      error: 'Failed to cancel request',
      message: error.message
    });
  }
});

/**
 * GET /api/v1/document-collection/requests/:id/conversation-history
 * Get conversation history for a document request contact
 */
router.get('/requests/:id/conversation-history', authenticateToken, async (req, res) => {
  try {
    const { id } = req.params;
    const organizationId = req.headers['x-organization-id'];

    // Get the document request to get contact phone number
    const { data: request, error: requestError } = await supabaseServiceRole
      .from('document_requests')
      .select('phone_number, contact_name')
      .eq('id', id)
      .eq('organization_id', organizationId)
      .single();

    if (requestError || !request) {
      return res.status(404).json({
        error: 'Document request not found'
      });
    }

    // Fetch conversation history from universal memory system
    const { data: conversationHistory, error: historyError } = await supabaseServiceRole
      .from('agent_conversation_memory')
      .select('*')
      .eq('organization_id', organizationId)
      .eq('contact_phone_number', request.phone_number)
      .order('conversation_timestamp', { ascending: false })
      .limit(10);

    if (historyError) {
      return res.status(500).json({
        error: 'Failed to fetch conversation history',
        message: historyError.message
      });
    }

    // Format the response
    const formattedHistory = (conversationHistory || []).map(conv => ({
      id: conv.id,
      agentType: conv.agent_type,
      agentName: conv.agent_name,
      timestamp: conv.conversation_timestamp,
      summary: conv.conversation_summary,
      sentimentScore: conv.sentiment_score,
      trustLevel: conv.trust_level,
      callDuration: conv.call_duration_seconds,
      commitments: conv.commitments_made,
      objections: conv.objections_raised,
      memoryContext: conv.memory_context,
      nextRecommendedAction: conv.next_recommended_action
    }));

    res.json({
      success: true,
      contactName: request.contact_name,
      contactPhone: request.phone_number,
      totalInteractions: formattedHistory.length,
      conversationHistory: formattedHistory
    });

  } catch (error) {
    console.error('[DocumentRequests] Conversation history error:', error);
    res.status(500).json({
      error: 'Failed to fetch conversation history',
      message: error.message
    });
  }
});

export default router;
