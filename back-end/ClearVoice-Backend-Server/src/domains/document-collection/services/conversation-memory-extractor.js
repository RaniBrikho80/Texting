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
        model: 'anthropic/claude-sonnet-4-5-20250514',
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
        recommendedApproach: extracted.recommended_approach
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
        recommendedApproach: 'Standard professional approach.'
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
  
  "recommended_approach": "How should the next agent approach this person? (tone, style, what to emphasize)"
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
   * Build memory context summary from previous conversations
   * @param {Array} previousConversations - Array of previous conversation records
   * @returns {string} - Context summary for prompt injection
   */
  static buildMemoryPromptContext(previousConversations) {
    if (!previousConversations || previousConversations.length === 0) {
      return null;
    }

    const contextParts = [];
    
    contextParts.push(`## CONVERSATION HISTORY WITH THIS CONTACT\n`);
    contextParts.push(`This person has interacted with us ${previousConversations.length} time(s) before:\n`);
    
    previousConversations.forEach((conv, index) => {
      const interactionNum = previousConversations.length - index;
      const agentTypeLabel = conv.agent_type.replace('_', ' ').toUpperCase();
      const date = new Date(conv.conversation_timestamp).toLocaleDateString();
      
      contextParts.push(`\n**Interaction #${interactionNum}** (${agentTypeLabel} - ${date}):`);
      contextParts.push(`- Summary: ${conv.conversation_summary || 'No summary'}`);
      
      if (conv.sentiment_score !== null) {
        const sentiment = conv.sentiment_score > 0.3 ? 'Positive' : conv.sentiment_score < -0.3 ? 'Negative' : 'Neutral';
        contextParts.push(`- Sentiment: ${sentiment} (${conv.sentiment_score})`);
      }
      
      if (conv.trust_level) {
        contextParts.push(`- Trust Level: ${conv.trust_level}`);
      }
      
      if (conv.memory_context) {
        contextParts.push(`- Key Insight: ${conv.memory_context}`);
      }
    });
    
    // Add aggregated insights
    const latestConv = previousConversations[0];
    if (latestConv.key_details && Object.keys(latestConv.key_details).length > 0) {
      contextParts.push(`\n**Known Facts About This Person:**`);
      Object.entries(latestConv.key_details).forEach(([key, value]) => {
        contextParts.push(`- ${key.replace('_', ' ')}: ${value}`);
      });
    }
    
    return contextParts.join('\n');
  }

  /**
   * Quick sentiment analysis without full extraction (for real-time use)
   */
  static async quickSentimentAnalysis(transcript) {
    try {
      const response = await openai.chat.completions.create({
        model: 'anthropic/claude-sonnet-4-5-20250514',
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
