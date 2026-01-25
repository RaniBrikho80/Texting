/**
 * Conversation Memory Service
 * Stores and retrieves conversation memory across all AI agent types
 * Provides universal memory access for receptionists, campaigns, document collection, etc.
 */

import { createClient } from '@supabase/supabase-js';
import ConversationMemoryExtractor from './conversation-memory-extractor.js';

const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

export class ConversationMemoryService {
  
  /**
   * Store conversation memory after a call
   * @param {Object} params - Memory storage parameters
   */
  static async storeConversationMemory({
    organizationId,
    agentType,
    agentId,
    agentName,
    contactPhone,
    contactName,
    contactEmail = null,
    callId,
    twilioCallSid = null,
    callDuration = null,
    callStatus,
    transcript,
    conversationSummary,
    keyDetails = {},
    sentimentScore,
    trustLevel,
    commitmentsMade = [],
    objectionsRaised = [],
    questionsAsked = [],
    memoryContext,
    nextRecommendedAction,
    recommendedApproach,
    fullTranscript = null,
    customData = {},
    emotionalTone = null,
    communicationPreferences = {},
    memorableDetails = []
  }) {
    
    try {
      // Get interaction number
      const interactionNumber = await this.getNextInteractionNumber(organizationId, contactPhone);
      const isFirstInteraction = interactionNumber === 1;
      
      // Get previous interaction for linking
      let previousInteractionId = null;
      if (!isFirstInteraction) {
        const { data: previousConv } = await supabase
          .from('agent_conversation_memory')
          .select('id')
          .eq('organization_id', organizationId)
          .eq('contact_phone_number', contactPhone)
          .order('conversation_timestamp', { ascending: false })
          .limit(1)
          .single();
        
        previousInteractionId = previousConv?.id || null;
      }
      
      // Insert memory record
      const { data, error } = await supabase
        .from('agent_conversation_memory')
        .insert({
          organization_id: organizationId,
          agent_type: agentType,
          agent_id: agentId,
          agent_name: agentName,
          contact_phone_number: contactPhone,
          contact_name: contactName,
          contact_email: contactEmail,
          call_id: callId,
          twilio_call_sid: twilioCallSid,
          call_duration_seconds: callDuration,
          call_status: callStatus,
          conversation_summary: conversationSummary,
          key_details: keyDetails,
          sentiment_score: sentimentScore,
          trust_level: trustLevel,
          commitments_made: commitmentsMade,
          objections_raised: objectionsRaised,
          questions_asked: questionsAsked,
          memory_context: memoryContext,
          next_recommended_action: nextRecommendedAction,
          recommended_approach: recommendedApproach,
          interaction_number: interactionNumber,
          is_first_interaction: isFirstInteraction,
          previous_interaction_id: previousInteractionId,
          full_transcript: fullTranscript,
          custom_data: {
            ...customData,
            emotional_tone: emotionalTone,
            communication_preferences: communicationPreferences,
            memorable_details: memorableDetails
          }
        })
        .select()
        .single();
      
      if (error) {
        console.error('[ConversationMemoryService] Store error:', error);
        throw error;
      }
      
      console.log('[ConversationMemoryService] Memory stored successfully:', {
        id: data.id,
        organizationId,
        agentType,
        contactPhone,
        interactionNumber,
        trustLevel,
        sentimentScore
      });
      
      // Refresh materialized view (async, don't wait)
      this.refreshContactProfiles().catch(err => {
        console.error('[ConversationMemoryService] Profile refresh failed:', err);
      });
      
      return data;
      
    } catch (error) {
      console.error('[ConversationMemoryService] storeConversationMemory failed:', error);
      throw error;
    }
  }

  /**
   * Extract and store memory from transcript automatically
   * @param {Object} params - Parameters including transcript
   */
  static async extractAndStore({
    organizationId,
    agentType,
    agentId,
    agentName,
    contactPhone,
    contactName,
    contactEmail = null,
    callId,
    twilioCallSid = null,
    callDuration = null,
    callStatus,
    transcript
  }) {
    
    try {
      // Get previous memory for context
      const previousMemory = await this.getMemoryContext(organizationId, contactPhone);
      
      // Extract insights from transcript
      const extracted = await ConversationMemoryExtractor.extractMemory({
        transcript,
        agentType,
        contactName,
        contactPhone,
        previousMemory
      });
      
      // Store the extracted memory
      return await this.storeConversationMemory({
        organizationId,
        agentType,
        agentId,
        agentName,
        contactPhone,
        contactName,
        contactEmail,
        callId,
        twilioCallSid,
        callDuration,
        callStatus,
        transcript,
        conversationSummary: extracted.conversationSummary,
        keyDetails: extracted.keyDetails,
        sentimentScore: extracted.sentimentScore,
        trustLevel: extracted.trustLevel,
        commitmentsMade: extracted.commitmentsMade,
        objectionsRaised: extracted.objectionsRaised,
        questionsAsked: extracted.questionsAsked,
        memoryContext: extracted.memoryContext,
        nextRecommendedAction: extracted.nextRecommendedAction,
        recommendedApproach: extracted.recommendedApproach,
        fullTranscript: transcript,
        emotionalTone: extracted.emotionalTone,
        communicationPreferences: extracted.communicationPreferences,
        memorableDetails: extracted.memorableDetails
      });
      
    } catch (error) {
      console.error('[ConversationMemoryService] extractAndStore failed:', error);
      throw error;
    }
  }

  /**
   * Get conversation history for a contact
   * @param {string} organizationId - Organization ID
   * @param {string} contactPhone - Contact phone number
   * @param {number} limit - Number of conversations to retrieve
   */
  static async getConversationHistory(organizationId, contactPhone, limit = 5) {
    try {
      const { data, error } = await supabase
        .from('agent_conversation_memory')
        .select('*')
        .eq('organization_id', organizationId)
        .eq('contact_phone_number', contactPhone)
        .order('conversation_timestamp', { ascending: false })
        .limit(limit);
      
      if (error) throw error;
      
      return data || [];
      
    } catch (error) {
      console.error('[ConversationMemoryService] getConversationHistory failed:', error);
      return [];
    }
  }

  /**
   * Get memory context for injecting into AI prompts
   * @param {string} organizationId - Organization ID
   * @param {string} contactPhone - Contact phone number
   * @returns {string} - Formatted memory context for prompt
   */
  static async getMemoryContext(organizationId, contactPhone) {
    try {
      const history = await this.getConversationHistory(organizationId, contactPhone, 3);
      
      if (!history || history.length === 0) {
        return null;
      }
      
      return ConversationMemoryExtractor.buildMemoryPromptContext(history);
      
    } catch (error) {
      console.error('[ConversationMemoryService] getMemoryContext failed:', error);
      return null;
    }
  }

  /**
   * Get contact profile across all agents
   */
  static async getContactProfile(organizationId, contactPhone) {
    try {
      const { data, error } = await supabase
        .from('contact_memory_profiles')
        .select('*')
        .eq('organization_id', organizationId)
        .eq('contact_phone_number', contactPhone)
        .single();
      
      if (error && error.code !== 'PGRST116') throw error; // Ignore not found
      
      return data;
      
    } catch (error) {
      console.error('[ConversationMemoryService] getContactProfile failed:', error);
      return null;
    }
  }

  /**
   * Get next interaction number for a contact
   */
  static async getNextInteractionNumber(organizationId, contactPhone) {
    try {
      const { data, error } = await supabase
        .rpc('get_next_interaction_number', {
          p_organization_id: organizationId,
          p_contact_phone: contactPhone
        });
      
      if (error) throw error;
      
      return data || 1;
      
    } catch (error) {
      console.error('[ConversationMemoryService] getNextInteractionNumber failed:', error);
      return 1; // Default to first interaction
    }
  }

  /**
   * Refresh contact profiles materialized view
   */
  static async refreshContactProfiles() {
    try {
      const { error } = await supabase.rpc('refresh_contact_memory_profiles');
      
      if (error) throw error;
      
      console.log('[ConversationMemoryService] Contact profiles refreshed');
      
    } catch (error) {
      console.error('[ConversationMemoryService] refreshContactProfiles failed:', error);
    }
  }

  /**
   * Update trust level for a contact (used when verification happens)
   */
  static async updateTrustLevel(organizationId, contactPhone, newTrustLevel) {
    try {
      const history = await this.getConversationHistory(organizationId, contactPhone, 1);
      
      if (!history || history.length === 0) {
        return null;
      }
      
      const latestConversation = history[0];
      
      const { data, error } = await supabase
        .from('agent_conversation_memory')
        .update({ trust_level: newTrustLevel })
        .eq('id', latestConversation.id)
        .select()
        .single();
      
      if (error) throw error;
      
      console.log('[ConversationMemoryService] Trust level updated:', {
        contactPhone,
        oldTrust: latestConversation.trust_level,
        newTrust: newTrustLevel
      });
      
      return data;
      
    } catch (error) {
      console.error('[ConversationMemoryService] updateTrustLevel failed:', error);
      return null;
    }
  }

  /**
   * Get aggregated insights for a contact
   * Useful for displaying in UI
   */
  static async getContactInsights(organizationId, contactPhone) {
    try {
      const history = await this.getConversationHistory(organizationId, contactPhone, 10);
      
      if (!history || history.length === 0) {
        return {
          totalInteractions: 0,
          averageSentiment: 0,
          currentTrustLevel: 'neutral',
          allObjections: [],
          allCommitments: [],
          knownFacts: {},
          conversationTimeline: []
        };
      }
      
      // Calculate aggregated insights
      const sentiments = history.map(h => h.sentiment_score).filter(s => s !== null);
      const averageSentiment = sentiments.reduce((a, b) => a + b, 0) / sentiments.length;
      
      const currentTrustLevel = history[0].trust_level || 'neutral';
      
      const allObjections = history
        .flatMap(h => h.objections_raised || [])
        .filter(obj => obj.resolved === false);
      
      const allCommitments = history
        .flatMap(h => h.commitments_made || []);
      
      const knownFacts = history[0].key_details || {};
      
      const conversationTimeline = history.map(h => ({
        date: h.conversation_timestamp,
        agentType: h.agent_type,
        summary: h.conversation_summary,
        sentiment: h.sentiment_score
      }));
      
      return {
        totalInteractions: history.length,
        averageSentiment,
        currentTrustLevel,
        allObjections,
        allCommitments,
        knownFacts,
        conversationTimeline
      };
      
    } catch (error) {
      console.error('[ConversationMemoryService] getContactInsights failed:', error);
      return null;
    }
  }
}

export default ConversationMemoryService;
