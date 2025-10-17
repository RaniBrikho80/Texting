/**
 * Smart Follow-up Scheduler
 * Intelligently schedules next document collection outreach based on:
 * - Conversation memory insights
 * - Customer commitments and trust level
 * - Previous attempt history
 * - Escalation rules
 */

import { createClient } from '@supabase/supabase-js';

const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
);

export class SmartFollowupScheduler {
  
  /**
   * Schedule next outreach attempt based on conversation insights
   * @param {string} documentRequestId - Document request ID
   * @param {Object} conversationInsights - Insights from ConversationMemoryExtractor
   */
  static async scheduleNextFollowup(documentRequestId, conversationInsights) {
    try {
      console.log('[SmartFollowup] Analyzing conversation for next outreach:', documentRequestId);
      
      // Get current request data
      const { data: request, error: requestError } = await supabase
        .from('document_requests')
        .select('*')
        .eq('id', documentRequestId)
        .single();
      
      if (requestError || !request) {
        throw new Error(`Failed to fetch document request: ${requestError?.message}`);
      }
      
      // Analyze the conversation to determine next action
      const nextAction = this.determineNextAction(request, conversationInsights);
      
      console.log('[SmartFollowup] Determined next action:', nextAction);
      
      // Schedule or update the request based on next action
      const updates = {
        status: nextAction.status,
        next_attempt_at: nextAction.nextAttemptAt,
        intensity_level: nextAction.intensityLevel,
        auto_retry_enabled: nextAction.autoRetryEnabled,
        last_ai_recommendation: nextAction.recommendation,
        updated_at: new Date().toISOString()
      };
      
      const { error: updateError } = await supabase
        .from('document_requests')
        .update(updates)
        .eq('id', documentRequestId);
      
      if (updateError) {
        throw new Error(`Failed to update request: ${updateError.message}`);
      }
      
      console.log('[SmartFollowup] Successfully scheduled next followup:', {
        documentRequestId,
        nextAttemptAt: nextAction.nextAttemptAt,
        intensityLevel: nextAction.intensityLevel,
        status: nextAction.status
      });
      
      return nextAction;
      
    } catch (error) {
      console.error('[SmartFollowup] Error scheduling followup:', error);
      throw error;
    }
  }
  
  /**
   * Determine next action based on conversation insights and request history
   */
  static determineNextAction(request, insights) {
    const {
      conversationSummary,
      sentimentScore,
      trustLevel,
      commitmentsMade = [],
      objectionsRaised = [],
      nextRecommendedAction,
      recommendedApproach
    } = insights;
    
    const attemptCount = request.total_call_attempts || 0;
    const currentIntensity = request.intensity_level || 'low';
    
    // === SCENARIO 1: Customer made a commitment ===
    if (commitmentsMade && commitmentsMade.length > 0) {
      const primaryCommitment = commitmentsMade[0];
      
      // If they committed to a specific time
      if (primaryCommitment.deadline) {
        const deadlineDate = new Date(primaryCommitment.deadline);
        const followupDate = new Date(deadlineDate.getTime() + 24 * 60 * 60 * 1000); // Day after deadline
        
        return {
          status: 'awaiting_customer_action',
          nextAttemptAt: followupDate.toISOString(),
          intensityLevel: 'low', // Respectful follow-up
          autoRetryEnabled: true,
          recommendation: `Customer committed to upload by ${primaryCommitment.deadline}. Follow up politely the next day.`,
          reason: 'commitment_made'
        };
      }
      
      // Generic commitment (e.g., "I'll do it later")
      if (primaryCommitment.likelihood === 'high') {
        return {
          status: 'awaiting_customer_action',
          nextAttemptAt: this.calculateNextAttempt(2), // 2 days
          intensityLevel: 'low',
          autoRetryEnabled: true,
          recommendation: `Customer seems committed. Give them 2 days before gentle follow-up.`,
          reason: 'high_commitment_likelihood'
        };
      }
      
      // Low commitment likelihood
      return {
        status: 'pending_retry',
        nextAttemptAt: this.calculateNextAttempt(1), // 1 day
        intensityLevel: 'medium',
        autoRetryEnabled: true,
        recommendation: `Customer's commitment was uncertain. Follow up tomorrow to reinforce importance.`,
        reason: 'low_commitment_likelihood'
      };
    }
    
    // === SCENARIO 2: High trust level, no immediate commitment ===
    if (trustLevel === 'highly_trusting' || trustLevel === 'trusting') {
      return {
        status: 'awaiting_customer_action',
        nextAttemptAt: this.calculateNextAttempt(2), // 2 days
        intensityLevel: 'low',
        autoRetryEnabled: true,
        recommendation: `Customer is trusting and understood the request. Give them time before gentle reminder.`,
        reason: 'high_trust'
      };
    }
    
    // === SCENARIO 3: Skeptical or cautious ===
    if (trustLevel === 'skeptical' || trustLevel === 'cautious') {
      // Check if objections were resolved
      const unresolvedObjections = objectionsRaised.filter(obj => !obj.resolved);
      
      if (unresolvedObjections.length > 0) {
        return {
          status: 'requires_attention',
          nextAttemptAt: this.calculateNextAttempt(3), // 3 days, give them space
          intensityLevel: 'high', // Next attempt should be voice call with human touch
          autoRetryEnabled: false, // Needs manual review
          recommendation: `Customer has unresolved concerns: ${unresolvedObjections.map(o => o.objection).join(', ')}. Consider human intervention or different approach.`,
          reason: 'unresolved_objections'
        };
      }
      
      // Skeptical but objections addressed
      return {
        status: 'pending_retry',
        nextAttemptAt: this.calculateNextAttempt(2),
        intensityLevel: 'medium',
        autoRetryEnabled: true,
        recommendation: `Customer was skeptical but we addressed concerns. Follow up in 2 days to reinforce trust.`,
        reason: 'skeptical_objections_resolved'
      };
    }
    
    // === SCENARIO 4: No answer or failed call ===
    if (sentimentScore === null || conversationSummary?.includes('no answer') || conversationSummary?.includes('voicemail')) {
      // Escalate intensity after 2 failed attempts
      const nextIntensity = attemptCount >= 2 ? this.escalateIntensity(currentIntensity) : currentIntensity;
      
      return {
        status: 'pending_retry',
        nextAttemptAt: this.calculateNextAttempt(1), // Try again tomorrow
        intensityLevel: nextIntensity,
        autoRetryEnabled: attemptCount < 5, // Stop auto-retry after 5 attempts
        recommendation: `No answer. Retry with ${nextIntensity} intensity.`,
        reason: 'no_answer'
      };
    }
    
    // === SCENARIO 5: Negative sentiment ===
    if (sentimentScore && sentimentScore < -0.3) {
      return {
        status: 'requires_attention',
        nextAttemptAt: this.calculateNextAttempt(7), // Wait a week
        intensityLevel: 'low',
        autoRetryEnabled: false,
        recommendation: `Customer expressed frustration or negativity. Pause automated outreach and consider human review.`,
        reason: 'negative_sentiment'
      };
    }
    
    // === SCENARIO 6: Busy/not ready ===
    if (conversationSummary?.toLowerCase().includes('busy') || conversationSummary?.toLowerCase().includes('not a good time')) {
      return {
        status: 'pending_retry',
        nextAttemptAt: this.calculateNextAttempt(3), // Give them space
        intensityLevel: 'low',
        autoRetryEnabled: true,
        recommendation: `Customer was busy. Respectful follow-up in 3 days.`,
        reason: 'customer_busy'
      };
    }
    
    // === DEFAULT: Standard retry logic ===
    const nextIntensity = attemptCount >= 3 ? this.escalateIntensity(currentIntensity) : currentIntensity;
    
    return {
      status: 'pending_retry',
      nextAttemptAt: this.calculateNextAttempt(2),
      intensityLevel: nextIntensity,
      autoRetryEnabled: attemptCount < 5,
      recommendation: nextRecommendedAction || `Standard follow-up after ${attemptCount + 1} attempts.`,
      reason: 'standard_retry'
    };
  }
  
  /**
   * Calculate next attempt timestamp
   * @param {number} daysFromNow - How many days from now to schedule
   */
  static calculateNextAttempt(daysFromNow) {
    const nextDate = new Date();
    nextDate.setDate(nextDate.getDate() + daysFromNow);
    nextDate.setHours(10, 0, 0, 0); // Schedule for 10 AM
    return nextDate.toISOString();
  }
  
  /**
   * Escalate intensity level
   */
  static escalateIntensity(currentIntensity) {
    const intensityLevels = ['low', 'medium', 'high', 'urgent'];
    const currentIndex = intensityLevels.indexOf(currentIntensity);
    const nextIndex = Math.min(currentIndex + 1, intensityLevels.length - 1);
    return intensityLevels[nextIndex];
  }
  
  /**
   * Process all pending document requests that are due for retry
   * Called by a cron job or scheduled task
   */
  static async processScheduledFollowups() {
    try {
      const now = new Date().toISOString();
      
      // Get all requests due for retry
      const { data: dueRequests, error } = await supabase
        .from('document_requests')
        .select('*')
        .eq('status', 'pending_retry')
        .lte('next_attempt_at', now)
        .eq('auto_retry_enabled', true);
      
      if (error) {
        throw new Error(`Failed to fetch due requests: ${error.message}`);
      }
      
      console.log(`[SmartFollowup] Processing ${dueRequests?.length || 0} scheduled followups`);
      
      // Process each request
      for (const request of dueRequests || []) {
        try {
          // Trigger outreach via document-request-routes
          const { performDocumentOutreach } = await import('../routes/document-request-routes.js');
          await performDocumentOutreach(request);
          
          console.log(`[SmartFollowup] ✅ Processed followup for request ${request.id}`);
        } catch (error) {
          console.error(`[SmartFollowup] Failed to process followup for ${request.id}:`, error);
        }
      }
      
      return { processed: dueRequests?.length || 0 };
      
    } catch (error) {
      console.error('[SmartFollowup] Error processing scheduled followups:', error);
      throw error;
    }
  }
}

export default SmartFollowupScheduler;
