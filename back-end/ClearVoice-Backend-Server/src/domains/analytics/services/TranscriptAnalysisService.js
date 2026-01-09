import https from 'https';
import { logInfo, logError, logDebug } from '../../../../logger.js';

/**
 * TranscriptAnalysisService
 * Analyzes call transcripts to detect customer intent using OpenRouter
 */
class TranscriptAnalysisService {
    constructor() {
        this.apiKey = process.env.OPENROUTER_API_KEY;
        this.apiUrl = 'https://openrouter.ai/api/v1/chat/completions';
        this.httpReferer = 'https://clearvoice.ai';
        
        if (!this.apiKey) {
            logError('TranscriptAnalysisService', 'OPENROUTER_API_KEY not configured - intent analysis will use fallback patterns only');
        }
        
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

            // Use OpenRouter to analyze the transcript
            const messages = [
                {
                    role: 'system',
                    content: `You are an expert at analyzing OUTBOUND CAMPAIGN call transcripts to detect customer engagement and intent.

For outbound/cold calls, positive engagement is valuable because it indicates a warm lead worth following up with. Mark as INTENT DETECTED if ANY of these are true:

POSITIVE ENGAGEMENT (mark as TRUE):
1. Human answered and engaged in conversation (asked questions, showed interest, listened to pitch)
2. Asked for information: "what's your address?", "when are you open?", "how much?", "tell me more"
3. Expressed interest: "that sounds good", "interesting", "maybe", "I'll think about it"
4. Strong commitment: "I'll come by", "sign me up", "let's schedule", "I'm interested"
5. Polite conversation WITHOUT rejection (small talk, casual responses like "doing good, how are you?")

CLEAR REJECTION (mark as FALSE):
1. Explicit rejection: "no thanks", "not interested", "I can't", "don't call me", "remove me from list"
2. Voicemail/answering machine (no human interaction)
3. Immediate hangup or very brief call (<10 seconds with no real conversation)
4. Automated system responses only (press 1, leave message, etc.)

KEY PRINCIPLE: For outbound campaigns, if a human answered and didn't reject the pitch, mark as intent detected. These are warm leads.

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
            ];

            const result = await this._callOpenRouter(messages);
            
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
     * Call OpenRouter API
     * @param {Array} messages - Array of message objects
     * @returns {Promise<Object>} Parsed AI response
     */
    async _callOpenRouter(messages) {
        if (!this.apiKey) {
            throw new Error('OPENROUTER_API_KEY not configured');
        }

        const body = JSON.stringify({
            model: "anthropic/claude-sonnet-4-5-20250514",
            messages,
            max_tokens: 500,
            temperature: 0.3
        });

        return new Promise((resolve, reject) => {
            const req = https.request(
                this.apiUrl,
                {
                    method: "POST",
                    headers: {
                        "Content-Type": "application/json",
                        "Authorization": `Bearer ${this.apiKey}`,
                        "HTTP-Referer": this.httpReferer
                    }
                },
                (res) => {
                    let data = "";
                    res.on("data", (chunk) => { data += chunk; });
                    res.on("end", () => {
                        if (res.statusCode !== 200) {
                            return reject(new Error(`OpenRouter API error: ${res.statusCode} - ${data.substring(0, 500)}`));
                        }
                        try {
                            const parsed = JSON.parse(data);
                            const content = parsed.choices?.[0]?.message?.content;
                            if (!content) throw new Error("No content in OpenRouter response");
                            
                            // Try to parse JSON response
                            const match = content.match(/\{[\s\S]*\}/);
                            const json = match ? JSON.parse(match[0]) : JSON.parse(content);
                            
                            resolve(json);
                        } catch (err) {
                            reject(new Error("Failed to parse OpenRouter response: " + err.message));
                        }
                    });
                }
            );
            req.on("error", (err) => reject(err));
            req.write(body);
            req.end();
        });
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
