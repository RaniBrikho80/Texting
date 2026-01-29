import { createClient } from '@supabase/supabase-js';
import twilio from 'twilio';
const { VoiceResponse } = twilio.twiml;
import { debugLog, shouldLog, LOG_LEVELS } from '../../../shared/logging-config.js';
import VoicemailService from './VoicemailService.js';
import { getTwilioClientForOrganization, getMatchingDID } from './dids.js';
import { createUltravoxCall } from './ultravox.js';

/**
 * ActionExecutionService
 * 
 * Converts routing decisions from TimeBasedRoutingService into appropriate TwiML responses.
 * Handles all 8 action types defined in the time-based routing system with organization-scoped
 * operations and comprehensive error handling.
 */
class ActionExecutionService {
  constructor() {
    // Initialize Supabase client with service role key
    this.supabase = createClient(
      process.env.SUPABASE_URL,
      process.env.SUPABASE_SERVICE_ROLE_KEY,
      {
        auth: {
          autoRefreshToken: false,
          persistSession: false
        }
      }
    );
    
    // Initialize VoicemailService for voicemail actions
    this.voicemailService = new VoicemailService();
    
    // Base webhook URL for callbacks
    this.baseUrl = process.env.BASE_URL || 'https://clearaivoice.com';
    
    debugLog('ActionExecutionService initialized');
  }

  /**
   * Main action execution engine - converts routing decisions to TwiML
   * 
   * @param {Object} actionConfig - Action configuration from TimeBasedRoutingService
   * @param {string} actionConfig.actionType - Type of action to execute
   * @param {Object} actionConfig.actionConfig - Action-specific configuration
   * @param {Object} callContext - Call context information
   * @param {string} callContext.organizationId - Organization ID for scoped operations
   * @param {string} callContext.receptionistConfigId - Receptionist config ID
   * @param {string} callContext.callerNumber - Caller's phone number
   * @param {string} callContext.calledNumber - Number that was called
   * @param {string} callContext.callSid - Twilio call SID
   * @param {Object} callContext.callerInfo - Additional caller information
   * @returns {Promise<string>} Generated TwiML response
   */
  async executeAction(actionConfig, callContext) {
    const startTime = Date.now();
    
    try {
      console.log('\n=== ACTION EXECUTION START ===');
      console.log('Executing routing action:', {
        actionType: actionConfig.actionType,
        organizationId: callContext.organizationId,
        callerNumber: callContext.callerNumber,
        calledNumber: callContext.calledNumber,
        callSid: callContext.callSid,
        receptionistConfigId: callContext.receptionistConfigId,
        timestamp: new Date().toISOString()
      });

      // Validate required context
      if (!callContext.organizationId) {
        console.error('CRITICAL: Organization ID missing in call context');
        throw new Error('Organization ID is required for action execution');
      }

      // Validate action configuration
      this._validateActionConfig(actionConfig, callContext);
      console.log('Action configuration validated successfully');

      // Route to appropriate action handler
      let twiml;
      console.log(`Routing to ${actionConfig.actionType} handler...`);
      
      switch (actionConfig.actionType) {
        case 'ai_receptionist':
          twiml = await this.generateAIReceptionistTwiML(actionConfig, callContext);
          break;
        case 'direct_transfer':
          twiml = await this.generateDirectTransferTwiML(actionConfig, callContext);
          break;
        case 'voicemail':
          twiml = await this.generateVoicemailTwiML(actionConfig, callContext);
          break;
        case 'message_hangup':
          twiml = await this.generateMessageHangupTwiML(actionConfig, callContext);
          break;
        case 'message_transfer':
          twiml = await this.generateMessageTransferTwiML(actionConfig, callContext);
          break;
        case 'ring_forward':
          twiml = await this.generateRingForwardTwiML(actionConfig, callContext);
          break;
        case 'queue_hold':
          twiml = await this.generateQueueHoldTwiML(actionConfig, callContext);
          break;
        case 'conditional':
          twiml = await this.generateConditionalTwiML(actionConfig, callContext);
          break;
        default:
          debugLog('Unknown action type, using fallback', {
            actionType: actionConfig.actionType,
            organizationId: callContext.organizationId
          });
          twiml = await this.generateFallbackTwiML(callContext, new Error(`Unknown action type: ${actionConfig.actionType}`));
      }

      const executionTime = Date.now() - startTime;
      
      console.log('=== ACTION EXECUTION SUCCESS ===');
      console.log('Action execution completed successfully:', {
        actionType: actionConfig.actionType,
        organizationId: callContext.organizationId,
        executionTime: `${executionTime}ms`,
        twimlLength: twiml.length,
        callSid: callContext.callSid,
        timestamp: new Date().toISOString()
      });
      console.log('Generated TwiML preview:', twiml.substring(0, 200) + (twiml.length > 200 ? '...' : ''));
      console.log('=== ACTION EXECUTION END ===\n');

      // Log action execution for analytics
      await this._logActionExecution(actionConfig, callContext, executionTime, true);

      return twiml;

    } catch (error) {
      const executionTime = Date.now() - startTime;
      
      console.error('\n=== ACTION EXECUTION ERROR ===');
      console.error('Error executing routing action:', {
        error: error.message,
        stack: error.stack,
        actionType: actionConfig.actionType,
        organizationId: callContext.organizationId,
        callSid: callContext.callSid,
        executionTime: `${executionTime}ms`,
        timestamp: new Date().toISOString()
      });

      // Log failed action execution for analytics
      await this._logActionExecution(actionConfig, callContext, executionTime, false, error);

      console.error('Generating fallback TwiML due to error...');
      
      // Generate fallback TwiML on error
      const fallbackTwiml = await this.generateFallbackTwiML(callContext, error);
      
      console.error('Fallback TwiML generated, length:', fallbackTwiml.length);
      console.error('=== ACTION EXECUTION ERROR END ===\n');
      
      return fallbackTwiml;
    }
  }

  /**
   * Generate TwiML for AI receptionist routing
   * Routes call to AI agent with optional time-specific prompts
   * 
   * @param {Object} actionConfig - AI receptionist action configuration
   * @param {Object} callContext - Call context information
   * @returns {Promise<string>} Generated TwiML
   */
  async generateAIReceptionistTwiML(actionConfig, callContext) {
    try {
      console.log('\n--- AI RECEPTIONIST TwiML GENERATION ---');
      console.log('Generating AI receptionist TwiML:', {
        organizationId: callContext.organizationId,
        hasTimePrompt: !!actionConfig.actionConfig?.timeSpecificPrompt,
        hasCustomGreeting: !!actionConfig.actionConfig?.greeting,
        callSid: callContext.callSid
      });

      // Get organization and receptionist data
      const { data: receptionistData, error: receptionistError } = await this.supabase
        .from('receptionist_configs')
        .select(`
          *,
          organizations!inner(*)
        `)
        .eq('id', callContext.receptionistConfigId)
        .eq('organization_id', callContext.organizationId)
        .single();

      if (receptionistError || !receptionistData) {
        throw new Error(`Receptionist config not found: ${receptionistError?.message}`);
      }

      // Determine AI agent to use
      let aiAgentId = actionConfig.actionConfig?.aiAgentId;
      if (!aiAgentId) {
        // Find default AI agent for organization
        const { data: defaultAgent } = await this.supabase
          .from('ai_agents')
          .select('agent_id')
          .eq('organization_id', callContext.organizationId)
          .eq('agent_role', 'RECEPTIONIST')
          .limit(1)
          .single();

        aiAgentId = defaultAgent?.agent_id;
      }

      if (!aiAgentId) {
        throw new Error('No AI agent configured for receptionist routing');
      }

      // Create call details for Ultravox
      const callDetails = {
        call_type: 'inbound',
        caller_id: callContext.callerNumber,
        called_number: callContext.calledNumber,
        organization_id: callContext.organizationId,
        ai_agent_id: aiAgentId,
        twilio_call_sid: callContext.callSid,
        // Add time-specific prompt if configured
        ...(actionConfig.actionConfig?.timeSpecificPrompt && {
          prompt_content: actionConfig.actionConfig.timeSpecificPrompt
        }),
        lead: {
          phone_number: callContext.callerNumber,
          organization_id: callContext.organizationId,
          metadata: {
            routing_source: 'time_based_routing',
            receptionist_config_id: callContext.receptionistConfigId,
            caller_info: callContext.callerInfo
          }
        }
      };

      // Create Ultravox call session
      const { joinUrl } = await createUltravoxCall(callDetails);

      // Generate TwiML to connect to Ultravox stream
      const twiml = new VoiceResponse();
      
      // Optional greeting before connecting to AI
      if (actionConfig.actionConfig?.greeting) {
        twiml.say({
          voice: actionConfig.actionConfig?.voice || 'alice'
        }, actionConfig.actionConfig.greeting);
      }

      // Connect to Ultravox stream
      const connect = twiml.connect();
      connect.stream({
        url: joinUrl,
        name: 'ultravox_ai_receptionist'
      });

      debugLog('AI receptionist TwiML generated', {
        organizationId: callContext.organizationId,
        aiAgentId,
        hasGreeting: !!actionConfig.actionConfig?.greeting
      });

      return twiml.toString();

    } catch (error) {
      console.error('Error generating AI receptionist TwiML:', {
        error: error.message,
        organizationId: callContext.organizationId
      });
      throw error;
    }
  }

  /**
   * Generate TwiML for direct transfer to a phone number
   * Supports warm, cold, and screened transfer types
   * 
   * @param {Object} actionConfig - Direct transfer action configuration
   * @param {Object} callContext - Call context information
   * @returns {Promise<string>} Generated TwiML
   */
  async generateDirectTransferTwiML(actionConfig, callContext) {
    try {
      debugLog('Generating direct transfer TwiML', {
        organizationId: callContext.organizationId,
        transferNumber: actionConfig.actionConfig?.transferNumber,
        transferType: actionConfig.actionConfig?.transferType || 'cold'
      });

      const transferNumber = actionConfig.actionConfig?.transferNumber;
      if (!transferNumber) {
        throw new Error('Transfer number not specified in action configuration');
      }

      const transferType = actionConfig.actionConfig?.transferType || 'cold';
      const timeout = actionConfig.actionConfig?.timeout || 30;
      const maxRingTime = actionConfig.actionConfig?.maxRingTime || 60;

      // Get caller ID to use for transfer (use organization's DID)
      let callerId = callContext.calledNumber; // Default to called number
      try {
        const matchingDID = await getMatchingDID(callContext.callerNumber, callContext.organizationId);
        if (matchingDID) {
          callerId = matchingDID;
        }
      } catch (didError) {
        debugLog('Failed to get matching DID for transfer, using called number', {
          error: didError.message,
          organizationId: callContext.organizationId
        });
      }

      const twiml = new VoiceResponse();

      // Add pre-transfer message if configured
      if (actionConfig.actionConfig?.preTransferMessage) {
        twiml.say({
          voice: actionConfig.actionConfig?.voice || 'alice'
        }, actionConfig.actionConfig.preTransferMessage);
      } else {
        twiml.say({
          voice: actionConfig.actionConfig?.voice || 'alice'
        }, 'Please hold while we connect you.');
      }

      // Configure dial based on transfer type
      const dial = twiml.dial({
        callerId: callerId,
        timeout: maxRingTime,
        action: `${this.baseUrl}/api/v1/twiml/transfer-status`,
        method: 'POST'
      });

      // Add transfer number
      const numberConfig = {
        url: transferType === 'screened' ? `${this.baseUrl}/api/v1/twiml/screening` : undefined,
        method: transferType === 'screened' ? 'POST' : undefined
      };

      if (transferType === 'screened') {
        dial.number(numberConfig, transferNumber);
      } else {
        dial.number(transferNumber);
      }

      // Add fallback action if no answer
      if (actionConfig.actionConfig?.onNoAnswer) {
        const { actionType: fallbackType, actionConfig: fallbackConfig } = actionConfig.actionConfig.onNoAnswer;
        
        // Generate fallback TwiML based on type
        if (fallbackType === 'voicemail') {
          twiml.say('The person you are trying to reach is not available. Transferring you to voicemail.');
          twiml.redirect(`${this.baseUrl}/api/v1/twiml/voicemail/greeting/${encodeURIComponent(callContext.calledNumber)}`);
        } else if (fallbackType === 'message_hangup') {
          twiml.say({
            voice: actionConfig.actionConfig?.voice || 'alice'
          }, fallbackConfig?.message || 'Thank you for calling. Please try again later.');
          twiml.hangup();
        }
      }

      console.log('Direct transfer TwiML generated successfully:', {
        organizationId: callContext.organizationId,
        transferNumber,
        transferType,
        callerId,
        twimlLength: twiml.toString().length,
        callSid: callContext.callSid
      });
      console.log('Direct Transfer TwiML preview:', twiml.toString().substring(0, 150) + '...');

      return twiml.toString();

    } catch (error) {
      console.error('ERROR: Failed to generate direct transfer TwiML:', {
        error: error.message,
        stack: error.stack,
        organizationId: callContext.organizationId,
        callSid: callContext.callSid,
        transferNumber: actionConfig.actionConfig?.transferNumber
      });
      throw error;
    }
  }

  /**
   * Generate TwiML for voicemail routing
   * Routes call to organization's voicemail system
   * 
   * @param {Object} actionConfig - Voicemail action configuration
   * @param {Object} callContext - Call context information
   * @returns {Promise<string>} Generated TwiML
   */
  async generateVoicemailTwiML(actionConfig, callContext) {
    try {
      console.log('\n--- VOICEMAIL TwiML GENERATION ---');
      console.log('Generating voicemail TwiML:', {
        organizationId: callContext.organizationId,
        hasCustomGreeting: !!actionConfig.actionConfig?.customGreeting,
        hasPreMessage: !!actionConfig.actionConfig?.preVoicemailMessage,
        callSid: callContext.callSid
      });

      // Get organization voicemail settings
      const voicemailSettings = await this.voicemailService.getVoicemailSettings(callContext.organizationId);
      
      if (!voicemailSettings || !voicemailSettings.voicemail_enabled) {
        throw new Error('Voicemail not enabled for organization');
      }

      const voicemailNumber = voicemailSettings.voicemail_number || callContext.calledNumber;

      const twiml = new VoiceResponse();

      // Add pre-voicemail message if configured
      if (actionConfig.actionConfig?.preVoicemailMessage) {
        twiml.say({
          voice: actionConfig.actionConfig?.voice || 'alice'
        }, actionConfig.actionConfig.preVoicemailMessage);
      }

      // Redirect to voicemail greeting endpoint
      twiml.redirect({
        method: 'POST'
      }, `${this.baseUrl}/api/v1/twiml/voicemail/greeting/${encodeURIComponent(voicemailNumber)}`);

      console.log('Voicemail TwiML generated successfully:', {
        organizationId: callContext.organizationId,
        voicemailNumber,
        twimlLength: twiml.toString().length,
        callSid: callContext.callSid
      });
      console.log('Voicemail TwiML preview:', twiml.toString().substring(0, 150) + '...');

      return twiml.toString();

    } catch (error) {
      console.error('ERROR: Failed to generate voicemail TwiML:', {
        error: error.message,
        stack: error.stack,
        organizationId: callContext.organizationId,
        callSid: callContext.callSid,
        voicemailEnabled: error.message.includes('not enabled')
      });
      throw error;
    }
  }

  /**
   * Generate TwiML for message and hangup
   * Plays a custom message and ends the call
   * 
   * @param {Object} actionConfig - Message hangup action configuration
   * @param {Object} callContext - Call context information
   * @returns {Promise<string>} Generated TwiML
   */
  async generateMessageHangupTwiML(actionConfig, callContext) {
    try {
      debugLog('Generating message hangup TwiML', {
        organizationId: callContext.organizationId,
        hasCustomMessage: !!actionConfig.actionConfig?.message
      });

      const message = actionConfig.actionConfig?.message || 
        'Thank you for calling. We are currently closed. Please call back during business hours.';
      
      const voice = actionConfig.actionConfig?.voice || 'alice';
      const repeatCount = actionConfig.actionConfig?.repeatCount || 1;

      const twiml = new VoiceResponse();

      // Play message (potentially multiple times)
      for (let i = 0; i < repeatCount; i++) {
        twiml.say({ voice }, message);
        
        // Add pause between repeats if more than one
        if (i < repeatCount - 1) {
          twiml.pause({ length: actionConfig.actionConfig?.pauseBetweenRepeats || 1 });
        }
      }

      // Add goodbye message if configured
      if (actionConfig.actionConfig?.goodbyeMessage) {
        twiml.pause({ length: 1 });
        twiml.say({ voice }, actionConfig.actionConfig.goodbyeMessage);
      }

      twiml.hangup();

      debugLog('Message hangup TwiML generated', {
        organizationId: callContext.organizationId,
        messageLength: message.length,
        repeatCount
      });

      return twiml.toString();

    } catch (error) {
      console.error('Error generating message hangup TwiML:', {
        error: error.message,
        organizationId: callContext.organizationId
      });
      throw error;
    }
  }

  /**
   * Generate TwiML for message then transfer
   * Plays a message then transfers to a number
   * 
   * @param {Object} actionConfig - Message transfer action configuration
   * @param {Object} callContext - Call context information
   * @returns {Promise<string>} Generated TwiML
   */
  async generateMessageTransferTwiML(actionConfig, callContext) {
    try {
      debugLog('Generating message transfer TwiML', {
        organizationId: callContext.organizationId,
        transferNumber: actionConfig.actionConfig?.transferNumber
      });

      const message = actionConfig.actionConfig?.message || 'Please hold while we connect you.';
      const transferNumber = actionConfig.actionConfig?.transferNumber;
      const voice = actionConfig.actionConfig?.voice || 'alice';
      const timeout = actionConfig.actionConfig?.timeout || 30;

      if (!transferNumber) {
        throw new Error('Transfer number not specified in message transfer configuration');
      }

      // Get caller ID for transfer
      let callerId = callContext.calledNumber;
      try {
        const matchingDID = await getMatchingDID(callContext.callerNumber, callContext.organizationId);
        if (matchingDID) {
          callerId = matchingDID;
        }
      } catch (didError) {
        debugLog('Failed to get matching DID, using called number', {
          error: didError.message,
          organizationId: callContext.organizationId
        });
      }

      const twiml = new VoiceResponse();

      // Play message
      twiml.say({ voice }, message);

      // Add pause if configured
      if (actionConfig.actionConfig?.pauseBeforeTransfer) {
        twiml.pause({ length: actionConfig.actionConfig.pauseBeforeTransfer });
      }

      // Transfer call
      const dial = twiml.dial({
        callerId: callerId,
        timeout: timeout,
        action: `${this.baseUrl}/api/v1/twiml/transfer-status`,
        method: 'POST'
      });

      dial.number(transferNumber);

      // Add no-answer fallback if configured
      if (actionConfig.actionConfig?.onNoAnswer) {
        const noAnswerTwiml = await this._generateNoAnswerFallback(
          actionConfig.actionConfig.onNoAnswer,
          callContext
        );
        twiml.append(noAnswerTwiml);
      }

      debugLog('Message transfer TwiML generated', {
        organizationId: callContext.organizationId,
        transferNumber,
        messageLength: message.length
      });

      return twiml.toString();

    } catch (error) {
      console.error('Error generating message transfer TwiML:', {
        error: error.message,
        organizationId: callContext.organizationId
      });
      throw error;
    }
  }

  /**
   * Generate TwiML for ring forward (multi-number ringing)
   * Rings multiple numbers with fallback strategies
   * 
   * @param {Object} actionConfig - Ring forward action configuration
   * @param {Object} callContext - Call context information
   * @returns {Promise<string>} Generated TwiML
   */
  async generateRingForwardTwiML(actionConfig, callContext) {
    try {
      debugLog('Generating ring forward TwiML', {
        organizationId: callContext.organizationId,
        numbersCount: actionConfig.actionConfig?.numbers?.length || 0,
        strategy: actionConfig.actionConfig?.strategy || 'sequential'
      });

      const numbers = actionConfig.actionConfig?.numbers || [];
      const strategy = actionConfig.actionConfig?.strategy || 'sequential';
      const timeout = actionConfig.actionConfig?.timeout || 20;
      const voice = actionConfig.actionConfig?.voice || 'alice';

      if (!numbers || numbers.length === 0) {
        throw new Error('No numbers specified for ring forward');
      }

      // Get caller ID for transfers
      let callerId = callContext.calledNumber;
      try {
        const matchingDID = await getMatchingDID(callContext.callerNumber, callContext.organizationId);
        if (matchingDID) {
          callerId = matchingDID;
        }
      } catch (didError) {
        debugLog('Failed to get matching DID, using called number', {
          error: didError.message,
          organizationId: callContext.organizationId
        });
      }

      const twiml = new VoiceResponse();

      // Add initial message if configured
      if (actionConfig.actionConfig?.initialMessage) {
        twiml.say({ voice }, actionConfig.actionConfig.initialMessage);
      }

      if (strategy === 'simultaneous') {
        // Ring all numbers simultaneously
        const dial = twiml.dial({
          callerId: callerId,
          timeout: timeout,
          action: `${this.baseUrl}/api/v1/twiml/ring-forward-status`,
          method: 'POST'
        });

        numbers.forEach(numberConfig => {
          const number = typeof numberConfig === 'string' ? numberConfig : numberConfig.number;
          dial.number(number);
        });

      } else {
        // Sequential ringing strategy
        let currentTwiml = twiml;
        
        numbers.forEach((numberConfig, index) => {
          const number = typeof numberConfig === 'string' ? numberConfig : numberConfig.number;
          const ringTimeout = typeof numberConfig === 'object' ? numberConfig.timeout || timeout : timeout;
          
          const dial = currentTwiml.dial({
            callerId: callerId,
            timeout: ringTimeout,
            action: index < numbers.length - 1 ? 
              `${this.baseUrl}/api/v1/twiml/ring-forward-next?index=${index + 1}` :
              `${this.baseUrl}/api/v1/twiml/ring-forward-complete`,
            method: 'POST'
          });

          dial.number(number);

          // Add try-next message between attempts
          if (index < numbers.length - 1 && actionConfig.actionConfig?.betweenAttemptsMessage) {
            currentTwiml.say({ voice }, actionConfig.actionConfig.betweenAttemptsMessage);
          }
        });
      }

      // Add final fallback if no answer
      if (actionConfig.actionConfig?.onNoAnswer) {
        const noAnswerTwiml = await this._generateNoAnswerFallback(
          actionConfig.actionConfig.onNoAnswer,
          callContext
        );
        twiml.append(noAnswerTwiml);
      } else {
        // Default no-answer message
        twiml.say({ voice }, 'We are unable to connect your call at this time. Please try again later.');
        twiml.hangup();
      }

      debugLog('Ring forward TwiML generated', {
        organizationId: callContext.organizationId,
        numbersCount: numbers.length,
        strategy
      });

      return twiml.toString();

    } catch (error) {
      console.error('Error generating ring forward TwiML:', {
        error: error.message,
        organizationId: callContext.organizationId
      });
      throw error;
    }
  }

  /**
   * Generate TwiML for queue with hold music
   * Holds caller with music and periodic messages
   * 
   * @param {Object} actionConfig - Queue hold action configuration
   * @param {Object} callContext - Call context information
   * @returns {Promise<string>} Generated TwiML
   */
  async generateQueueHoldTwiML(actionConfig, callContext) {
    try {
      console.log('\n--- QUEUE HOLD TwiML GENERATION ---');
      console.log('Generating queue hold TwiML:', {
        organizationId: callContext.organizationId,
        maxWaitTime: actionConfig.actionConfig?.maxWaitTime || 600,
        queueName: actionConfig.actionConfig?.queueName,
        hasHoldMusic: !!actionConfig.actionConfig?.holdMusicUrl,
        hasPeriodicMessages: !!actionConfig.actionConfig?.periodicMessages,
        callSid: callContext.callSid
      });

      const maxWaitTime = actionConfig.actionConfig?.maxWaitTime || 600; // 10 minutes default
      const voice = actionConfig.actionConfig?.voice || 'alice';
      const holdMusicUrl = actionConfig.actionConfig?.holdMusicUrl || 
        'http://twimlets.com/holdmusic?Bucket=com.twilio.music.electronica';

      const twiml = new VoiceResponse();

      // Initial hold message
      const initialMessage = actionConfig.actionConfig?.initialMessage || 
        'All of our representatives are currently busy. Please hold and the next available representative will be with you shortly.';
      
      twiml.say({ voice }, initialMessage);

      // Set up queue with hold music
      const enqueue = twiml.enqueue({
        action: `${this.baseUrl}/api/v1/twiml/queue-complete`,
        method: 'POST',
        waitUrl: holdMusicUrl,
        waitUrlMethod: 'GET'
      }, actionConfig.actionConfig?.queueName || `queue_${callContext.organizationId}`);

      // Configure periodic announcements if specified
      if (actionConfig.actionConfig?.periodicMessages) {
        const announcements = actionConfig.actionConfig.periodicMessages;
        announcements.forEach((announcement, index) => {
          // These would be handled by queue webhook callbacks
          // For now, we set up the basic queue structure
        });
      }

      // Add timeout handling
      setTimeout(async () => {
        try {
          // This would typically be handled by queue monitoring
          // For now, we set up the TwiML structure
          debugLog('Queue timeout would trigger here', {
            organizationId: callContext.organizationId,
            callSid: callContext.callSid,
            maxWaitTime
          });
        } catch (timeoutError) {
          console.error('Queue timeout handling error:', timeoutError);
        }
      }, maxWaitTime * 1000);

      console.log('Queue hold TwiML generated successfully:', {
        organizationId: callContext.organizationId,
        maxWaitTime,
        holdMusicUrl,
        queueName: actionConfig.actionConfig?.queueName || `queue_${callContext.organizationId}`,
        twimlLength: twiml.toString().length,
        callSid: callContext.callSid
      });
      console.log('Queue Hold TwiML preview:', twiml.toString().substring(0, 150) + '...');

      return twiml.toString();

    } catch (error) {
      console.error('ERROR: Failed to generate queue hold TwiML:', {
        error: error.message,
        stack: error.stack,
        organizationId: callContext.organizationId,
        callSid: callContext.callSid,
        maxWaitTime: actionConfig.actionConfig?.maxWaitTime,
        queueName: actionConfig.actionConfig?.queueName
      });
      throw error;
    }
  }

  /**
   * Generate TwiML for conditional routing
   * Routes based on caller characteristics or input
   * 
   * @param {Object} actionConfig - Conditional action configuration
   * @param {Object} callContext - Call context information
   * @returns {Promise<string>} Generated TwiML
   */
  async generateConditionalTwiML(actionConfig, callContext) {
    try {
      console.log('\n--- CONDITIONAL TwiML GENERATION ---');
      console.log('Generating conditional TwiML:', {
        organizationId: callContext.organizationId,
        conditionsCount: actionConfig.actionConfig?.conditions?.length || 0,
        hasDefaultAction: !!actionConfig.actionConfig?.defaultAction,
        conditions: actionConfig.actionConfig?.conditions?.map(c => ({
          type: c.type,
          operator: c.operator
        })),
        callSid: callContext.callSid
      });

      const conditions = actionConfig.actionConfig?.conditions || [];
      const defaultAction = actionConfig.actionConfig?.defaultAction;
      const voice = actionConfig.actionConfig?.voice || 'alice';

      if (conditions.length === 0 && !defaultAction) {
        throw new Error('No conditions or default action specified for conditional routing');
      }

      // Evaluate conditions
      let selectedAction = null;
      
      console.log('Evaluating conditions for conditional routing...');
      for (const condition of conditions) {
        console.log(`Checking condition: ${condition.type} ${condition.operator}`, {
          conditionValue: condition.value,
          organizationId: callContext.organizationId
        });
        
        if (await this._evaluateCondition(condition, callContext)) {
          selectedAction = condition.action;
          console.log('CONDITION MATCHED:', {
            conditionType: condition.type,
            conditionOperator: condition.operator,
            selectedActionType: selectedAction.actionType,
            organizationId: callContext.organizationId,
            callSid: callContext.callSid
          });
          break;
        } else {
          console.log('Condition did not match:', {
            conditionType: condition.type,
            conditionOperator: condition.operator
          });
        }
      }

      // Use default action if no conditions matched
      if (!selectedAction && defaultAction) {
        selectedAction = defaultAction;
        console.log('NO CONDITIONS MATCHED - Using default action:', {
          defaultActionType: defaultAction.actionType,
          organizationId: callContext.organizationId,
          callSid: callContext.callSid
        });
      }

      if (!selectedAction) {
        throw new Error('No matching conditions and no default action configured');
      }

      // Execute the selected action recursively
      console.log('Executing selected action for conditional routing:', {
        selectedActionType: selectedAction.actionType,
        organizationId: callContext.organizationId
      });
      
      const resultTwiML = await this.executeAction(selectedAction, callContext);
      
      console.log('Conditional TwiML generated successfully:', {
        organizationId: callContext.organizationId,
        selectedActionType: selectedAction.actionType,
        resultTwimlLength: resultTwiML.length,
        callSid: callContext.callSid
      });

      return resultTwiML;

    } catch (error) {
      console.error('ERROR: Failed to generate conditional TwiML:', {
        error: error.message,
        stack: error.stack,
        organizationId: callContext.organizationId,
        callSid: callContext.callSid,
        conditionsCount: actionConfig.actionConfig?.conditions?.length || 0,
        hasDefaultAction: !!actionConfig.actionConfig?.defaultAction
      });
      throw error;
    }
  }

  /**
   * Generate fallback TwiML for action failures
   * Provides graceful error handling with fallback behavior
   * 
   * @param {Object} callContext - Call context information
   * @param {Error} error - The error that occurred
   * @returns {Promise<string>} Generated fallback TwiML
   */
  async generateFallbackTwiML(callContext, error) {
    try {
      console.log('\n--- FALLBACK TwiML GENERATION ---');
      console.log('GENERATING FALLBACK TwiML due to error:', {
        organizationId: callContext.organizationId,
        originalError: error.message,
        callSid: callContext.callSid,
        callerNumber: callContext.callerNumber,
        timestamp: new Date().toISOString()
      });

      const twiml = new VoiceResponse();

      // Try to get organization-specific fallback message
      let fallbackMessage = 'We apologize, but we are experiencing technical difficulties. Please try your call again later.';
      
      try {
        console.log('Fetching organization-specific fallback settings...');
        const { data: orgData } = await this.supabase
          .from('organizations')
          .select('name, fallback_message')
          .eq('id', callContext.organizationId)
          .single();

        if (orgData?.fallback_message) {
          fallbackMessage = orgData.fallback_message;
          console.log('Using organization-specific fallback message');
        } else if (orgData?.name) {
          fallbackMessage = `Thank you for calling ${orgData.name}. We are experiencing technical difficulties. Please try your call again later.`;
          console.log('Using organization name in fallback message:', orgData.name);
        }
      } catch (orgError) {
        console.warn('WARNING: Failed to get organization fallback message:', {
          error: orgError.message,
          organizationId: callContext.organizationId,
          usingDefault: true
        });
      }

      // Play fallback message
      twiml.say({
        voice: 'alice'
      }, fallbackMessage);

      // Try to route to voicemail as final fallback
      console.log('Attempting voicemail fallback...');
      try {
        const voicemailSettings = await this.voicemailService.getVoicemailSettings(callContext.organizationId);
        
        if (voicemailSettings?.voicemail_enabled && voicemailSettings?.voicemail_number) {
          console.log('VOICEMAIL FALLBACK AVAILABLE:', {
            voicemailNumber: voicemailSettings.voicemail_number,
            organizationId: callContext.organizationId
          });
          
          twiml.say({
            voice: 'alice'
          }, 'You may leave a message and we will return your call as soon as possible.');
          
          twiml.redirect({
            method: 'POST'
          }, `${this.baseUrl}/api/v1/twiml/voicemail/greeting/${encodeURIComponent(voicemailSettings.voicemail_number)}`);
        } else {
          console.log('NO VOICEMAIL AVAILABLE - Hanging up:', {
            voicemailEnabled: voicemailSettings?.voicemail_enabled,
            hasVoicemailNumber: !!voicemailSettings?.voicemail_number,
            organizationId: callContext.organizationId
          });
          twiml.hangup();
        }
      } catch (voicemailError) {
        console.error('CRITICAL: Voicemail fallback also failed:', {
          voicemailError: voicemailError.message,
          originalError: error.message,
          organizationId: callContext.organizationId,
          callSid: callContext.callSid
        });
        twiml.hangup();
      }

      console.log('FALLBACK TwiML COMPLETED:', {
        originalError: error.message,
        organizationId: callContext.organizationId,
        callSid: callContext.callSid,
        fallbackMessage: fallbackMessage.substring(0, 100) + '...',
        twimlLength: twiml.toString().length,
        timestamp: new Date().toISOString()
      });

      return twiml.toString();

    } catch (fallbackError) {
      console.error('Error generating fallback TwiML:', {
        originalError: error.message,
        fallbackError: fallbackError.message,
        organizationId: callContext.organizationId
      });

      // Ultimate fallback - simple error message
      const emergencyTwiml = new VoiceResponse();
      emergencyTwiml.say({
        voice: 'alice'
      }, 'We apologize for the inconvenience. Please try your call again later.');
      emergencyTwiml.hangup();
      
      return emergencyTwiml.toString();
    }
  }

  /**
   * Evaluate a condition for conditional routing
   * @private
   * 
   * @param {Object} condition - Condition to evaluate
   * @param {Object} callContext - Call context information
   * @returns {Promise<boolean>} Whether condition is met
   */
  async _evaluateCondition(condition, callContext) {
    try {
      switch (condition.type) {
        case 'caller_number':
          return this._evaluateCallerNumberCondition(condition, callContext);
        
        case 'time_range':
          return this._evaluateTimeRangeCondition(condition, callContext);
        
        case 'caller_input':
          // This would require gathering DTMF input
          return await this._evaluateCallerInputCondition(condition, callContext);
        
        case 'call_count':
          return await this._evaluateCallCountCondition(condition, callContext);
        
        case 'business_hours':
          return await this._evaluateBusinessHoursCondition(condition, callContext);
        
        default:
          debugLog('Unknown condition type', {
            type: condition.type,
            organizationId: callContext.organizationId
          });
          return false;
      }
    } catch (error) {
      console.error('Error evaluating condition:', {
        error: error.message,
        conditionType: condition.type,
        organizationId: callContext.organizationId
      });
      return false;
    }
  }

  /**
   * Evaluate caller number condition
   * @private
   */
  _evaluateCallerNumberCondition(condition, callContext) {
    const callerNumber = callContext.callerNumber;
    const { operator, value } = condition;

    switch (operator) {
      case 'equals':
        return callerNumber === value;
      case 'contains':
        return callerNumber.includes(value);
      case 'starts_with':
        return callerNumber.startsWith(value);
      case 'in_list':
        return Array.isArray(value) && value.includes(callerNumber);
      case 'area_code':
        const areaCode = callerNumber.replace(/\D/g, '').substring(1, 4);
        return areaCode === value;
      default:
        return false;
    }
  }

  /**
   * Evaluate time range condition
   * @private
   */
  _evaluateTimeRangeCondition(condition, callContext) {
    const now = new Date();
    const { startTime, endTime, timezone } = condition;

    // Convert current time to specified timezone if provided
    if (timezone) {
      // Basic timezone handling - in production would use proper timezone library
      const offset = this._getTimezoneOffset(timezone);
      now.setHours(now.getHours() + offset);
    }

    const currentTime = now.getHours() * 60 + now.getMinutes();
    const start = this._timeToMinutes(startTime);
    const end = this._timeToMinutes(endTime);

    if (start <= end) {
      return currentTime >= start && currentTime <= end;
    } else {
      // Spans midnight
      return currentTime >= start || currentTime <= end;
    }
  }

  /**
   * Evaluate caller input condition (requires DTMF collection)
   * @private
   */
  async _evaluateCallerInputCondition(condition, callContext) {
    // This would require setting up a Gather TwiML to collect input
    // For now, return false as this needs more complex implementation
    debugLog('Caller input condition not yet implemented', {
      organizationId: callContext.organizationId
    });
    return false;
  }

  /**
   * Evaluate call count condition
   * @private
   */
  async _evaluateCallCountCondition(condition, callContext) {
    try {
      const { operator, value, timeframe } = condition;
      const now = new Date();
      let startTime;

      switch (timeframe) {
        case 'today':
          startTime = new Date(now.getFullYear(), now.getMonth(), now.getDate());
          break;
        case 'hour':
          startTime = new Date(now.getTime() - 60 * 60 * 1000);
          break;
        case 'week':
          startTime = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
          break;
        default:
          startTime = new Date(now.getTime() - 24 * 60 * 60 * 1000);
      }

      // Get call count from database
      const { data, error } = await this.supabase
        .from('calls')
        .select('id', { count: 'exact' })
        .eq('organization_id', callContext.organizationId)
        .gte('created_at', startTime.toISOString());

      if (error) {
        throw new Error(`Failed to get call count: ${error.message}`);
      }

      const callCount = data?.length || 0;

      switch (operator) {
        case 'greater_than':
          return callCount > value;
        case 'less_than':
          return callCount < value;
        case 'equals':
          return callCount === value;
        default:
          return false;
      }
    } catch (error) {
      debugLog('Error evaluating call count condition', {
        error: error.message,
        organizationId: callContext.organizationId
      });
      return false;
    }
  }

  /**
   * Evaluate business hours condition
   * Uses receptionist_operation_hours (grid format) if available, falls back to business_hours (legacy)
   * @private
   */
  async _evaluateBusinessHoursCondition(condition, callContext) {
    try {
      // Get operation hours from receptionist config (prefer new grid format)
      const { data: receptionistData } = await this.supabase
        .from('receptionist_configs')
        .select('receptionist_operation_hours, business_hours, timezone')
        .eq('id', callContext.receptionistConfigId)
        .single();

      const timezone = receptionistData?.timezone || 'America/New_York';
      
      // Use grid-based receptionist_operation_hours if available
      if (receptionistData?.receptionist_operation_hours) {
        const isOpen = this._isWithinOperationHoursGrid(
          receptionistData.receptionist_operation_hours,
          timezone
        );
        return condition.operator === 'open' ? isOpen : !isOpen;
      }

      // Fallback to legacy business_hours format
      if (!receptionistData?.business_hours) {
        return false;
      }

      const businessHours = receptionistData.business_hours;
      
      const now = new Date();
      const dayOfWeek = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'][now.getDay()];
      
      const todayHours = businessHours[dayOfWeek];
      if (!todayHours || todayHours.closed) {
        return condition.operator === 'closed';
      }

      const currentTime = now.getHours() * 60 + now.getMinutes();
      const openTime = this._timeToMinutes(todayHours.open);
      const closeTime = this._timeToMinutes(todayHours.close);

      const isOpen = openTime <= closeTime ? 
        (currentTime >= openTime && currentTime <= closeTime) :
        (currentTime >= openTime || currentTime <= closeTime);

      return condition.operator === 'open' ? isOpen : !isOpen;

    } catch (error) {
      debugLog('Error evaluating business hours condition', {
        error: error.message,
        organizationId: callContext.organizationId
      });
      return false;
    }
  }

  /**
   * Check if current time falls within operation hours grid
   * Grid format: 7 days x 32 half-hour slots (7am-11pm)
   * @private
   */
  _isWithinOperationHoursGrid(operationHoursGrid, timezone) {
    try {
      if (!operationHoursGrid || !Array.isArray(operationHoursGrid)) {
        return true; // Default to always available if not configured
      }

      // Get current time in organization's timezone
      const now = new Date();
      const orgTime = new Date(now.toLocaleString('en-US', { timeZone: timezone }));
      const dayIndex = orgTime.getDay(); // 0 = Sunday
      const hours = orgTime.getHours();
      const minutes = orgTime.getMinutes();

      // Grid covers 7am-11pm (16 hours = 32 half-hour slots)
      // Slot 0 = 7:00-7:30am, Slot 31 = 10:30-11:00pm
      const gridStartHour = 7;
      const gridEndHour = 23;

      // Check if current time is outside grid range
      if (hours < gridStartHour || hours >= gridEndHour) {
        // Outside grid hours, check for overnight settings or default to closed
        return false;
      }

      // Calculate slot index within day (0-31 for 7am-11pm)
      const slotIndex = (hours - gridStartHour) * 2 + (minutes >= 30 ? 1 : 0);

      // Get day's grid data
      const dayGrid = operationHoursGrid[dayIndex];
      if (!dayGrid || !Array.isArray(dayGrid)) {
        return false;
      }

      // Check if slot is active
      return dayGrid[slotIndex] === true;

    } catch (error) {
      debugLog('Error checking operation hours grid', { error: error.message });
      return true; // Default to available on error
    }
  }

  /**
   * Generate no-answer fallback TwiML
   * @private
   */
  async _generateNoAnswerFallback(fallbackConfig, callContext) {
    const { actionType, actionConfig } = fallbackConfig;
    
    // Recursively execute the fallback action
    return await this.executeAction({
      actionType,
      actionConfig
    }, callContext);
  }

  /**
   * Convert time string to minutes since midnight
   * @private
   */
  _timeToMinutes(timeString) {
    const [hours, minutes] = timeString.split(':').map(Number);
    return hours * 60 + minutes;
  }

  /**
   * Get timezone offset (simplified - production would use proper timezone library)
   * @private
   */
  _getTimezoneOffset(timezone) {
    // Simplified timezone handling
    const offsets = {
      'America/New_York': -5,
      'America/Chicago': -6,
      'America/Denver': -7,
      'America/Los_Angeles': -8,
      'America/Phoenix': -7
    };
    return offsets[timezone] || 0;
  }

  /**
   * Validate action configuration
   * @private
   */
  _validateActionConfig(actionConfig, callContext) {
    if (!actionConfig) {
      throw new Error('Action configuration is required');
    }

    if (!actionConfig.actionType) {
      throw new Error('Action type is required');
    }

    const validActionTypes = [
      'ai_receptionist',
      'direct_transfer',
      'voicemail',
      'message_hangup',
      'message_transfer',
      'ring_forward',
      'queue_hold',
      'conditional'
    ];

    if (!validActionTypes.includes(actionConfig.actionType)) {
      throw new Error(`Invalid action type: ${actionConfig.actionType}`);
    }

    // Type-specific validation
    switch (actionConfig.actionType) {
      case 'direct_transfer':
        if (!actionConfig.actionConfig?.transferNumber) {
          throw new Error('Transfer number is required for direct transfer');
        }
        break;
      
      case 'message_transfer':
        if (!actionConfig.actionConfig?.transferNumber) {
          throw new Error('Transfer number is required for message transfer');
        }
        break;
      
      case 'ring_forward':
        if (!actionConfig.actionConfig?.numbers || actionConfig.actionConfig.numbers.length === 0) {
          throw new Error('Numbers list is required for ring forward');
        }
        break;
      
      case 'conditional':
        if (!actionConfig.actionConfig?.conditions && !actionConfig.actionConfig?.defaultAction) {
          throw new Error('Conditions or default action required for conditional routing');
        }
        break;
    }
  }

  /**
   * Log action execution for analytics
   * @private
   */
  async _logActionExecution(actionConfig, callContext, executionTime, success = true, error = null) {
    try {
      await this.supabase
        .from('routing_action_log')
        .insert({
          organization_id: callContext.organizationId,
          receptionist_config_id: callContext.receptionistConfigId,
          call_sid: callContext.callSid,
          action_type: actionConfig.actionType,
          action_config_used: actionConfig.actionConfig || {},
          caller_number: callContext.callerNumber,
          called_number: callContext.calledNumber,
          execution_time_ms: executionTime,
          success: success,
          error_message: error?.message || null,
          created_at: new Date().toISOString()
        });
    } catch (logError) {
      // Non-critical error - don't throw
      debugLog('Failed to log action execution', {
        error: logError.message,
        organizationId: callContext.organizationId
      });
    }
  }

  /**
   * Get organization configuration for action execution
   * @private
   */
  async _getOrganizationConfig(organizationId) {
    try {
      const { data: orgData, error } = await this.supabase
        .from('organizations')
        .select(`
          id,
          name,
          timezone,
          default_voice,
          fallback_message,
          default_voicemail_number
        `)
        .eq('id', organizationId)
        .single();

      if (error) {
        throw new Error(`Failed to get organization config: ${error.message}`);
      }

      return orgData;
    } catch (error) {
      debugLog('Error getting organization config', {
        error: error.message,
        organizationId
      });
      return null;
    }
  }

  /**
   * Health check method for monitoring
   */
  async healthCheck() {
    try {
      const { data, error } = await this.supabase
        .from('organizations')
        .select('count')
        .limit(1);

      if (error) {
        throw new Error(`Database connectivity failed: ${error.message}`);
      }

      return {
        status: 'healthy',
        database_connected: true,
        voicemail_service_ready: !!this.voicemailService,
        timestamp: new Date().toISOString()
      };

    } catch (error) {
      console.error('ActionExecutionService health check failed:', { error: error.message });
      return {
        status: 'unhealthy',
        database_connected: false,
        error: error.message,
        timestamp: new Date().toISOString()
      };
    }
  }
}

export default ActionExecutionService;