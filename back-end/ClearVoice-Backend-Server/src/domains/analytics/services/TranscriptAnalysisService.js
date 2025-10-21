import OpenAI from 'openai';
import { logInfo, logError, logDebug } from '../../../../logger.js';

/**
 * TranscriptAnalysisService
 * Analyzes call transcripts to detect customer intent using OpenAI
 */
class TranscriptAnalysisService {
    constructor() {
        this.openai = new OpenAI({
            apiKey: process.env.OPENAI_API_KEY
        });
        
        // Intent detection patterns for different campaign types
        this.intentPatterns = {
            visit: [
                "I'll come visit",
                "I'll stop by",
                "I'll come in",
                "I'll be there",
                "see you soon",
                "when are you open",
                "what's your address",
                "how do I get there",
                "directions to"
            ],
            business: [
                "I'm interested",
                "let's do business",
                "sounds good",
                "I'd like to",
                "sign me up",
                "let's schedule",
                "book an appointment",
                "set up a meeting"
            ],
            positive: [
                "that sounds great",
                "perfect",
                "excellent",
                "I love it",
                "absolutely",
                "definitely"
            ]
        };
    }

    /**
     * Analyze call transcript to detect customer intent
     * @param {string} transcript - Full call transcript
     * @param {string} campaignType - Type of campaign (optional, for context)
     * @returns {Promise<Object>} Intent analysis result
     */
    async analyzeIntent(transcript, campaignType = 'general') {
        try {
            if (!transcript || transcript.trim().length < 50) {
                logDebug('TranscriptAnalysisService', 'Transcript too short for intent analysis');
                return {
                    intent_identified: false,
                    intent_confidence: 0,
                    reason: 'Transcript too short'
                };
            }

            logInfo('TranscriptAnalysisService', `Analyzing transcript for intent (${transcript.length} chars)`);

            // Use OpenAI to analyze the transcript
            const response = await this.openai.chat.completions.create({
                model: 'gpt-4o-mini',
                messages: [
                    {
                        role: 'system',
                        content: `You are an expert at analyzing sales call transcripts to detect customer intent. 
Your job is to determine if the customer expressed GENUINE, ACTIONABLE intent to visit a business location or do business with the company.

STRICT CRITERIA - At least ONE of these must be present:
1. Explicit visit commitment: "I'll come by", "I'll stop by", "see you soon", "I'll be there"
2. Location/directions request: "what's your address", "how do I get there", "when are you open"
3. Appointment/scheduling: "let's schedule", "book an appointment", "set up a meeting", "what times work"
4. Clear business commitment: "sign me up", "I'd like to purchase", "let's move forward", "I'm ready to buy"

DO NOT mark as intent detected for:
- Generic positivity alone ("that sounds good", "great", "perfect") without action
- Polite acknowledgments ("thank you", "I appreciate it")
- Passive interest ("maybe", "I'll think about it", "possibly")
- Questions without commitment ("how much does it cost", "what do you offer")

REQUIRE: An explicit action verb (visit, come, schedule, buy, purchase) OR a concrete request (address, hours, appointment time).

Respond with a JSON object:
{
  "intent_detected": boolean,
  "confidence": number (0-100),
  "reasoning": "brief explanation",
  "key_phrases": ["relevant phrases from transcript"]
}`
                    },
                    {
                        role: 'user',
                        content: `Analyze this call transcript for customer intent:\n\n${transcript}`
                    }
                ],
                temperature: 0.3,
                response_format: { type: "json_object" }
            });

            const result = JSON.parse(response.choices[0].message.content);
            
            logInfo('TranscriptAnalysisService', 'Intent analysis complete', {
                intent_detected: result.intent_detected,
                confidence: result.confidence,
                key_phrases: result.key_phrases
            });

            return {
                intent_identified: result.intent_detected,
                intent_confidence: result.confidence,
                reasoning: result.reasoning,
                key_phrases: result.key_phrases
            };

        } catch (error) {
            logError('TranscriptAnalysisService', 'Failed to analyze intent', error);
            
            // Fallback to pattern matching if OpenAI fails
            return this.fallbackPatternAnalysis(transcript);
        }
    }

    /**
     * Fallback pattern-based analysis if OpenAI is unavailable
     * @param {string} transcript - Call transcript
     * @returns {Object} Intent analysis result
     */
    fallbackPatternAnalysis(transcript) {
        try {
            logDebug('TranscriptAnalysisService', 'Using fallback pattern analysis');
            
            const lowerTranscript = transcript.toLowerCase();
            let matchCount = 0;
            const foundPhrases = [];

            // Check all intent patterns
            for (const [category, patterns] of Object.entries(this.intentPatterns)) {
                for (const pattern of patterns) {
                    if (lowerTranscript.includes(pattern.toLowerCase())) {
                        matchCount++;
                        foundPhrases.push(pattern);
                    }
                }
            }

            // Calculate confidence based on number of matches
            const intent_identified = matchCount >= 2; // At least 2 matching phrases
            const intent_confidence = Math.min(matchCount * 25, 95); // Cap at 95%

            return {
                intent_identified,
                intent_confidence,
                reasoning: intent_identified 
                    ? `Found ${matchCount} intent indicators via pattern matching`
                    : 'Insufficient intent indicators',
                key_phrases: foundPhrases,
                fallback: true
            };

        } catch (error) {
            logError('TranscriptAnalysisService', 'Fallback analysis failed', error);
            return {
                intent_identified: false,
                intent_confidence: 0,
                reasoning: 'Analysis error',
                error: error.message
            };
        }
    }

    /**
     * Batch analyze multiple transcripts
     * @param {Array<Object>} transcripts - Array of {id, transcript} objects
     * @returns {Promise<Array<Object>>} Array of analysis results
     */
    async batchAnalyzeIntents(transcripts) {
        logInfo('TranscriptAnalysisService', `Starting batch analysis of ${transcripts.length} transcripts`);
        
        const results = [];
        
        // Process in batches to avoid rate limits
        const BATCH_SIZE = 5;
        for (let i = 0; i < transcripts.length; i += BATCH_SIZE) {
            const batch = transcripts.slice(i, i + BATCH_SIZE);
            
            const batchPromises = batch.map(async ({ id, transcript, campaignType }) => {
                const analysis = await this.analyzeIntent(transcript, campaignType);
                return { id, ...analysis };
            });
            
            const batchResults = await Promise.all(batchPromises);
            results.push(...batchResults);
            
            // Small delay between batches
            if (i + BATCH_SIZE < transcripts.length) {
                await new Promise(resolve => setTimeout(resolve, 100));
            }
        }
        
        logInfo('TranscriptAnalysisService', `Batch analysis complete: ${results.length} results`);
        return results;
    }
}

// Export singleton instance
export default new TranscriptAnalysisService();
