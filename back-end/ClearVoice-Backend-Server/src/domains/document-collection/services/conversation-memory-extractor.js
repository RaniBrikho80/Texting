/**
 * Conversation Memory Extractor
 * Analyzes call transcripts using AI to extract actionable intelligence
 * for the universal conversation memory system
 */

import OpenAI from 'openai';

const openai = new OpenAI({
  apiKey: process.env.OPENROUTER_API_KEY,
  baseURL: 'https://openrouter.ai/api/v1'
});

export class ConversationMemoryExtractor {
  
  /**
   * Analyze call transcript and extract conversation insights
   * @param {Object} params - Analysis parameters
   * @param {string} params.transcript - Full call transcript
   * @param {string} params.agentType - Type of agent (receptionist, campaign, document_collection)
   * @param {string} params.contactName - Contact's name
   * @param {string} params.contactPhone - Contact's phone number
   * @param {Object} params.previousMemory - Optional previous conversation context
   * @returns {Object} - Structured conversation insights
   */
  static async extractMemory({
    transcript,
    agentType,
    contactName,
    contactPhone,
    previousMemory = null
  }) {
    
    try {
      const systemPrompt = this.buildExtractionPrompt(agentType, previousMemory);
      
      const response = await openai.chat.completions.create({
        model: 'google/gemini-3-flash-preview',
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: `Analyze this conversation transcript:\n\n${transcript}` }
        ],
        response_format: { type: 'json_object' },
        temperature: 0.3 // Low temperature for consistent extraction
      });

      const extracted = JSON.parse(response.choices[0].message.content);
      
      // Convert snake_case to camelCase for JavaScript compatibility
      const camelCaseInsights = {
        conversationSummary: extracted.conversation_summary,
        keyDetails: extracted.key_details,
        sentimentScore: extracted.sentiment_score,
        trustLevel: extracted.trust_level,
        commitmentsMade: extracted.commitments_made || [],
        objectionsRaised: extracted.objections_raised || [],
        questionsAsked: extracted.questions_asked || [],
        memoryContext: extracted.memory_context,
        nextRecommendedAction: extracted.next_recommended_action,
        recommendedApproach: extracted.recommended_approach,
        emotionalTone: extracted.emotional_tone || 'neutral',
        communicationPreferences: extracted.communication_preferences || {},
        memorableDetails: extracted.memorable_details || []
      };
      
      console.log('[MemoryExtractor] Successfully extracted insights:', {
        contactPhone,
        sentiment: camelCaseInsights.sentimentScore,
        trustLevel: camelCaseInsights.trustLevel,
        commitmentsCount: camelCaseInsights.commitmentsMade?.length || 0,
        objectionsCount: camelCaseInsights.objectionsRaised?.length || 0
      });
      
      return camelCaseInsights;
      
    } catch (error) {
      console.error('[MemoryExtractor] Extraction failed:', error);
      
      // Return minimal structure on failure (camelCase for JavaScript)
      return {
        conversationSummary: 'Call completed (extraction failed)',
        keyDetails: {},
        sentimentScore: 0,
        trustLevel: 'neutral',
        commitmentsMade: [],
        objectionsRaised: [],
        questionsAsked: [],
        memoryContext: 'No detailed context available from this call.',
        nextRecommendedAction: 'Follow up as planned.',
        recommendedApproach: 'Standard professional approach.',
        emotionalTone: 'neutral',
        communicationPreferences: {},
        memorableDetails: []
      };
    }
  }

  /**
   * Extract conversation insights (wrapper method for webhook compatibility)
   * @param {string} transcript - Full call transcript
   * @param {string} agentType - Type of agent
   * @param {string} organizationId - Organization ID
   * @returns {Object} - Conversation insights in camelCase
   */
  static async extractConversationInsights(transcript, agentType, organizationId) {
    // Call the main extraction method with minimal params
    // Note: contactName and contactPhone can be enriched from metadata if needed
    return await this.extractMemory({
      transcript,
      agentType,
      contactName: null,
      contactPhone: null,
      previousMemory: null
    });
  }

  /**
   * Build the AI extraction prompt based on agent type
   */
  static buildExtractionPrompt(agentType, previousMemory) {
    const basePrompt = `You are an expert conversation analyst. Extract actionable intelligence from AI agent call transcripts.

Your job is to analyze the conversation and extract structured insights that will help future AI agents have better, more personalized interactions with this contact.

## EXTRACTION REQUIREMENTS

You must return a JSON object with these exact fields:

{
  "conversation_summary": "Brief 1-2 sentence summary of what happened in this call",
  
  "key_details": {
    // Extract personal details mentioned (work, family, preferences, schedule, etc.)
    // Examples: {"works_in": "healthcare", "has_kids": true, "prefers_evening_calls": true}
  },
  
  "sentiment_score": -1 to 1,  // -1 = very negative, 0 = neutral, 1 = very positive
  
  "trust_level": "skeptical" | "cautious" | "neutral" | "trusting" | "highly_trusting",
  
  "commitments_made": [
    {
      "action": "what they committed to do",
      "deadline": "when (if mentioned)",
      "likelihood": "high" | "medium" | "low" - your assessment of follow-through
    }
  ],
  
  "objections_raised": [
    {
      "objection": "concern or objection raised",
      "category": "security" | "time" | "understanding" | "legitimacy" | "technical" | "other",
      "severity": "high" | "medium" | "low",
      "resolved": true | false
    }
  ],
  
  "questions_asked": [
    {
      "question": "question customer asked",
      "topic": "category of question",
      "answered": true | false
    }
  ],
  
  "memory_context": "A 2-3 sentence note for the NEXT agent who talks to this person. What should they know? What approach worked? What to avoid?",
  
  "next_recommended_action": "What should happen next and when?",
  
  "recommended_approach": "How should the next agent approach this person? (tone, style, what to emphasize)",
  
  "emotional_tone": "warm" | "friendly" | "professional" | "reserved" | "frustrated" | "anxious" | "enthusiastic" | "neutral",
  // Overall emotional quality of the conversation - how did it FEEL?
  
  "communication_preferences": {
    // How does this person like to communicate?
    // Examples: {"pace": "fast", "detail_level": "brief", "prefers_texts": true, "best_time": "mornings", "tone_preference": "casual"}
  },
  
  "memorable_details": [
    // Small personal details that would impress if remembered
    // Examples: "mentioned daughter starting college in fall", "said they're training for a marathon", "mentioned vacation to Hawaii next month"
  ]
}

## ANALYSIS GUIDELINES

**Sentiment Scoring:**
- Very negative (-0.8 to -1): Angry, hostile, hung up
- Negative (-0.3 to -0.7): Frustrated, skeptical, resistant  
- Neutral (-0.2 to 0.2): Professional, matter-of-fact
- Positive (0.3 to 0.7): Friendly, cooperative, engaged
- Very positive (0.8 to 1): Enthusiastic, grateful, highly engaged

**Trust Level Assessment:**
- Skeptical: Questions legitimacy, resistant to requests, suspicious
- Cautious: Wants verification, needs reassurance, hesitant
- Neutral: Professional baseline, no strong signals either way
- Trusting: Cooperative, accepts explanations, willing to proceed
- Highly Trusting: Completely confident, no verification needed, very cooperative

**Memory Context Examples:**
- "Customer was initially skeptical about legitimacy but after we provided company phone number and offered transfer, trust increased significantly. Be upfront about verification options in future calls."
- "Customer is very busy with work deadlines. Keep calls brief and to the point. They prefer evening calls after 6 PM."
- "Customer has security background - appreciates technical explanations. Don't oversimplify. They value transparency."

${agentType === 'document_collection' ? `
## DOCUMENT COLLECTION SPECIFIC INSIGHTS

Also identify:
- Barriers to document submission (technical issues, lack of access, confusion)
- Verification concerns (how seriously do they doubt legitimacy?)
- Upload readiness (do they have the document now? when will they?)
- Preferred communication channel (call vs text vs email)
` : ''}

${previousMemory ? `
## PREVIOUS INTERACTION CONTEXT

This person has interacted with us before:
${previousMemory}

Pay attention to:
- How their sentiment/trust changed from last time
- Whether they followed through on previous commitments  
- New information that updates our understanding
- Progression of the relationship
` : ''}

## CRITICAL
- Be objective and evidence-based
- Extract actual facts from the conversation, don't invent
- If unsure, use neutral values
- Memory context should be actionable for the next agent`;

    return basePrompt;
  }

  /**
   * Calculate relative time description
   * @param {Date} timestamp - The timestamp to describe
   * @returns {string} - Human-readable relative time
   */
  static getRelativeTimeDescription(timestamp) {
    const now = new Date();
    const then = new Date(timestamp);
    const diffMs = now - then;
    const diffMinutes = Math.floor(diffMs / (1000 * 60));
    const diffHours = Math.floor(diffMs / (1000 * 60 * 60));
    const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));
    const diffWeeks = Math.floor(diffDays / 7);
    const diffMonths = Math.floor(diffDays / 30);
    
    if (diffMinutes < 60) {
      return 'earlier today';
    } else if (diffHours < 24) {
      return 'earlier today';
    } else if (diffDays === 1) {
      return 'yesterday';
    } else if (diffDays < 7) {
      const dayName = then.toLocaleDateString('en-US', { weekday: 'long' });
      return `last ${dayName}`;
    } else if (diffWeeks === 1) {
      return 'about a week ago';
    } else if (diffWeeks < 4) {
      return `about ${diffWeeks} weeks ago`;
    } else if (diffMonths === 1) {
      return 'about a month ago';
    } else if (diffMonths < 12) {
      return `about ${diffMonths} months ago`;
    } else {
      return 'over a year ago';
    }
  }

  /**
   * Build memory context summary from previous conversations
   * @param {Array} previousConversations - Array of previous conversation records
   * @returns {string} - Context summary for prompt injection
   */
  static buildMemoryPromptContext(previousConversations) {
    if (!previousConversations || previousConversations.length === 0) {
      return null;
    }

    const contextParts = [];
    const interactionCount = previousConversations.length;
    const latestConv = previousConversations[0];
    const timeSinceLastContact = this.getRelativeTimeDescription(latestConv.conversation_timestamp);
    
    // Behavioral instructions section
    contextParts.push(`## YOU HAVE MEMORY OF THIS CALLER - USE IT ACTIVELY`);
    contextParts.push(``);
    contextParts.push(`This is a RETURNING caller. You've spoken with them ${interactionCount} time(s) before. Your last conversation was ${timeSinceLastContact}.`);
    contextParts.push(``);
    contextParts.push(`### HOW TO USE YOUR MEMORY NATURALLY:`);
    contextParts.push(`- **Imperfect recall**: Use phrases like "If I remember correctly...", "I believe last time...", "I think you mentioned..."  - this sounds more human than perfect recall`);
    contextParts.push(`- **Emotional connection**: Reference how previous conversations went: "It was great chatting with you last time" or "I hope things have improved since we spoke"`);
    
    // Progressive familiarity based on interaction count
    if (interactionCount === 1) {
      contextParts.push(`- **Familiarity level**: This is their second call. Be warm but still somewhat professional. Acknowledge you've spoken before.`);
    } else if (interactionCount === 2) {
      contextParts.push(`- **Familiarity level**: You're becoming acquainted. Be warmer and more casual. Reference previous conversations naturally.`);
    } else if (interactionCount >= 3) {
      contextParts.push(`- **Familiarity level**: This is a regular caller! Be friendly and familiar. Use their name, reference past topics, build on the relationship.`);
    }
    
    contextParts.push(`- **Small details impress**: If you remember personal details (family, hobbies, work), mention them naturally - this shows you care`);
    contextParts.push(`- **Preference awareness**: Adapt to how they like to communicate (fast/slow, detailed/brief, casual/formal)`);
    contextParts.push(``);
    
    // Conversation history section
    contextParts.push(`### CONVERSATION HISTORY:`);
    contextParts.push(``);
    
    previousConversations.forEach((conv, index) => {
      const interactionNum = previousConversations.length - index;
      const timestamp = new Date(conv.conversation_timestamp);
      const fullDateTime = timestamp.toLocaleString('en-US', { 
        weekday: 'long',
        year: 'numeric', 
        month: 'long', 
        day: 'numeric',
        hour: 'numeric',
        minute: '2-digit',
        hour12: true
      });
      const relativeTime = this.getRelativeTimeDescription(timestamp);
      
      contextParts.push(`**Conversation ${interactionNum}** - ${fullDateTime} (${relativeTime})`);
      contextParts.push(`Summary: ${conv.conversation_summary || 'No summary available'}`);
      
      // Emotional tone from custom_data
      const customData = conv.custom_data || {};
      if (customData.emotional_tone) {
        contextParts.push(`Emotional Tone: ${customData.emotional_tone}`);
      }
      
      if (conv.trust_level) {
        contextParts.push(`Trust Level: ${conv.trust_level}`);
      }
      
      if (conv.memory_context) {
        contextParts.push(`Key Insight: ${conv.memory_context}`);
      }
      
      // Memorable details from custom_data
      if (customData.memorable_details && customData.memorable_details.length > 0) {
        contextParts.push(`Personal Details Mentioned: ${customData.memorable_details.join('; ')}`);
      }
      
      contextParts.push(``);
    });
    
    // Known facts section
    if (latestConv.key_details && Object.keys(latestConv.key_details).length > 0) {
      contextParts.push(`### KNOWN FACTS ABOUT THIS PERSON:`);
      Object.entries(latestConv.key_details).forEach(([key, value]) => {
        const formattedKey = key.replace(/_/g, ' ').replace(/\b\w/g, l => l.toUpperCase());
        contextParts.push(`- ${formattedKey}: ${value}`);
      });
      contextParts.push(``);
    }
    
    // Communication preferences from latest conversation
    const latestCustomData = latestConv.custom_data || {};
    if (latestCustomData.communication_preferences && Object.keys(latestCustomData.communication_preferences).length > 0) {
      contextParts.push(`### COMMUNICATION PREFERENCES:`);
      Object.entries(latestCustomData.communication_preferences).forEach(([key, value]) => {
        const formattedKey = key.replace(/_/g, ' ').replace(/\b\w/g, l => l.toUpperCase());
        contextParts.push(`- ${formattedKey}: ${value}`);
      });
      contextParts.push(``);
    }
    
    // Memorable details aggregated
    const allMemorableDetails = previousConversations
      .map(conv => conv.custom_data?.memorable_details || [])
      .flat()
      .filter((detail, index, arr) => arr.indexOf(detail) === index);
    
    if (allMemorableDetails.length > 0) {
      contextParts.push(`### MEMORABLE PERSONAL DETAILS (impress by remembering these):`);
      allMemorableDetails.forEach(detail => {
        contextParts.push(`- ${detail}`);
      });
      contextParts.push(``);
    }
    
    return contextParts.join('\n');
  }

  /**
   * Quick sentiment analysis without full extraction (for real-time use)
   */
  static async quickSentimentAnalysis(transcript) {
    try {
      const response = await openai.chat.completions.create({
        model: 'google/gemini-3-flash-preview',
        messages: [
          { 
            role: 'system', 
            content: 'Analyze sentiment. Return JSON: {"sentiment_score": -1 to 1, "trust_level": "skeptical|cautious|neutral|trusting|highly_trusting"}' 
          },
          { role: 'user', content: transcript }
        ],
        response_format: { type: 'json_object' },
        temperature: 0.3
      });

      const result = JSON.parse(response.choices[0].message.content);
      // Convert to camelCase for consistency
      return {
        sentimentScore: result.sentiment_score,
        trustLevel: result.trust_level
      };
    } catch (error) {
      console.error('[MemoryExtractor] Quick sentiment failed:', error);
      return { sentimentScore: 0, trustLevel: 'neutral' };
    }
  }
}

export default ConversationMemoryExtractor;
