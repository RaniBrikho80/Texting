import OpenAI from 'openai';
import { logInfo, logError, logWarn, logDebug } from '../../../shared/logger.js';

const openai = new OpenAI({
    apiKey: process.env.OPENROUTER_API_KEY,
    baseURL: 'https://openrouter.ai/api/v1',
    defaultHeaders: {
        'HTTP-Referer': process.env.APP_BASE_URL || 'https://lojiq.ai',
        'X-Title': 'lojiq AI Journeys'
    }
});

const INTENT_PROMPTS = {
    initial_outreach: `Generate an initial outreach message that:
- Introduces yourself/brand naturally
- References why you're reaching out
- Asks an engaging opening question
- Includes compliance text (Reply STOP to opt out)`,

    follow_up: `Generate a follow-up message that:
- Acknowledges the previous attempt without being pushy
- Provides additional value or reason to respond
- Asks a simple yes/no question`,

    value_proposition: `Generate a value proposition message that:
- Highlights a specific benefit relevant to the lead
- Uses concrete numbers or outcomes when possible
- Creates curiosity without being salesy`,

    schedule_call: `Generate a message to schedule a call that:
- Suggests specific times if available
- Makes it easy to confirm or propose alternatives
- Emphasizes the value of the conversation`,

    answer_questions: `Generate a message that:
- Addresses common concerns proactively
- Provides helpful information
- Invites them to share any questions`,

    urgency: `Generate a message with appropriate urgency that:
- Mentions a time-sensitive opportunity
- Avoids being overly pushy or fake
- Gives a clear reason to act now`,

    social_proof: `Generate a social proof message that:
- Shares a relevant success story or testimonial
- Relates it to the lead's situation
- Suggests they could achieve similar results`,

    final_attempt: `Generate a respectful final attempt message that:
- Acknowledges this is the last outreach
- Leaves the door open for future contact
- Makes it easy to re-engage if interested`
};

const BRAND_VOICE_MODIFIERS = {
    professional: 'Use a professional, competent tone. Be clear and direct without being cold.',
    friendly: 'Use a warm, approachable tone. Be personable and conversational.',
    casual: 'Use a relaxed, easy-going tone. Keep it light and natural.',
    formal: 'Use a respectful, polished tone. Maintain appropriate formality.',
    empathetic: 'Use an understanding, supportive tone. Show genuine care and consideration.'
};

class AIJourneyMessageService {
    constructor() {
        this.openai = openai;
        this.model = 'google/gemini-2.0-flash-exp';
        this.promptCache = new Map();
        this.cacheExpiry = 60 * 60 * 1000;
    }

    async generateJourneyMessage({
        journeyId,
        stepIndex,
        intent,
        goal,
        brandVoice = 'professional',
        industry,
        organizationName,
        brandName,
        leadContext,
        conversationHistory = [],
        customInstructions = ''
    }) {
        const startTime = Date.now();
        
        try {
            logDebug('AIJourneyMessage', 'Generating journey message', {
                journeyId,
                stepIndex,
                intent,
                brandVoice,
                leadName: leadContext?.firstName
            });

            const systemPrompt = this._buildSystemPrompt({
                goal,
                brandVoice,
                industry,
                organizationName,
                brandName
            });

            const userPrompt = this._buildUserPrompt({
                intent,
                stepIndex,
                leadContext,
                conversationHistory,
                customInstructions
            });

            const messages = [
                { role: 'system', content: systemPrompt },
                { role: 'user', content: userPrompt }
            ];

            const response = await this.openai.chat.completions.create({
                model: this.model,
                messages,
                temperature: 0.7,
                max_tokens: 200
            });

            const messageText = response.choices[0].message.content.trim();
            const cleanedMessage = this._cleanMessage(messageText);

            if (!cleanedMessage || cleanedMessage.length < 10 || cleanedMessage.length > 320) {
                throw new Error(`Invalid message length: ${cleanedMessage?.length || 0}`);
            }

            const generationTime = Date.now() - startTime;
            
            logInfo('AIJourneyMessage', 'Message generated successfully', {
                journeyId,
                stepIndex,
                intent,
                messageLength: cleanedMessage.length,
                generationTimeMs: generationTime,
                tokensUsed: response.usage?.total_tokens
            });

            return {
                message: cleanedMessage,
                metadata: {
                    model: this.model,
                    intent,
                    generationTimeMs: generationTime,
                    tokensUsed: response.usage?.total_tokens,
                    promptTokens: response.usage?.prompt_tokens,
                    completionTokens: response.usage?.completion_tokens
                }
            };

        } catch (error) {
            logError('AIJourneyMessage', 'Failed to generate journey message', {
                journeyId,
                stepIndex,
                intent,
                error: error.message,
                stack: error.stack
            });
            throw new Error(`Journey message generation failed: ${error.message}`);
        }
    }

    async generatePreviewMessages({
        goal,
        brandVoice,
        industry,
        organizationName,
        steps
    }) {
        try {
            logDebug('AIJourneyMessage', 'Generating preview messages', {
                stepsCount: steps.length,
                brandVoice
            });

            const previews = await Promise.all(
                steps.map(async (step, index) => {
                    try {
                        const result = await this.generateJourneyMessage({
                            journeyId: 'preview',
                            stepIndex: index,
                            intent: step.intent,
                            goal,
                            brandVoice,
                            industry,
                            organizationName,
                            brandName: organizationName,
                            leadContext: {
                                firstName: '{{first_name}}',
                                lastName: '{{last_name}}',
                                phone: '{{phone}}',
                                email: '{{email}}'
                            },
                            conversationHistory: [],
                            customInstructions: step.description
                        });
                        
                        return {
                            stepIndex: index,
                            intent: step.intent,
                            message: result.message,
                            success: true
                        };
                    } catch (error) {
                        logWarn('AIJourneyMessage', 'Failed to generate preview for step', {
                            stepIndex: index,
                            intent: step.intent,
                            error: error.message
                        });
                        return {
                            stepIndex: index,
                            intent: step.intent,
                            message: null,
                            success: false,
                            error: error.message
                        };
                    }
                })
            );

            logInfo('AIJourneyMessage', 'Preview messages generated', {
                total: previews.length,
                successful: previews.filter(p => p.success).length
            });

            return previews;

        } catch (error) {
            logError('AIJourneyMessage', 'Failed to generate preview messages', {
                error: error.message
            });
            throw error;
        }
    }

    async classifyLeadResponse({
        responseText,
        journeyContext,
        conversationHistory = []
    }) {
        try {
            logDebug('AIJourneyMessage', 'Classifying lead response', {
                responsePreview: responseText.substring(0, 50),
                journeyId: journeyContext?.journeyId
            });

            const systemPrompt = `You are an expert at analyzing SMS replies in the context of an AI-powered conversation journey.

Journey Goal: ${journeyContext?.goal || 'Engage with the lead'}
Industry: ${journeyContext?.industry || 'General'}

Classify the lead's response into one of these categories:

**POSITIVE**: Interested, engaged, wants to continue
Examples: "Yes", "Tell me more", "Sounds good", "When can we talk?"

**NEGATIVE**: Not interested, declining
Examples: "No thanks", "Not interested", "I already have one"

**STOP**: Wants to opt out
Examples: "STOP", "Unsubscribe", "Don't text me"

**QUESTION**: Asking for more information
Examples: "What are the rates?", "How does it work?", "Who is this?"

**BOOKING**: Ready to schedule/commit
Examples: "Let's do it", "Sign me up", "Tomorrow works"

**NEUTRAL**: Ambiguous or needs clarification
Examples: "Maybe", "K", "???"

Return JSON:
{
    "classification": "POSITIVE|NEGATIVE|STOP|QUESTION|BOOKING|NEUTRAL",
    "confidence": 0.0-1.0,
    "suggestedNextIntent": "follow_up|value_proposition|schedule_call|answer_questions|final_attempt|null",
    "extractedInfo": { "any relevant info from their response" }
}`;

            const messages = [
                { role: 'system', content: systemPrompt },
                { role: 'user', content: `Classify this response: "${responseText}"` }
            ];

            const response = await this.openai.chat.completions.create({
                model: this.model,
                messages,
                temperature: 0.3,
                max_tokens: 300
            });

            const responseContent = response.choices[0].message.content.trim();
            
            let classification;
            try {
                const jsonMatch = responseContent.match(/\{[\s\S]*\}/);
                const jsonStr = jsonMatch ? jsonMatch[0] : responseContent;
                classification = JSON.parse(jsonStr);
            } catch (parseError) {
                logWarn('AIJourneyMessage', 'Failed to parse classification, using fallback', {
                    response: responseContent
                });
                classification = {
                    classification: 'NEUTRAL',
                    confidence: 0.5,
                    suggestedNextIntent: 'follow_up',
                    extractedInfo: {}
                };
            }

            logInfo('AIJourneyMessage', 'Response classified', {
                classification: classification.classification,
                confidence: classification.confidence,
                suggestedNextIntent: classification.suggestedNextIntent
            });

            return classification;

        } catch (error) {
            logError('AIJourneyMessage', 'Failed to classify response', {
                error: error.message
            });
            return {
                classification: 'NEUTRAL',
                confidence: 0.0,
                suggestedNextIntent: 'follow_up',
                extractedInfo: {},
                error: error.message
            };
        }
    }

    _buildSystemPrompt({ goal, brandVoice, industry, organizationName, brandName }) {
        const displayName = brandName || organizationName;
        const cacheKey = `${goal}_${brandVoice}_${industry}_${organizationName}_${displayName}`;
        const cached = this.promptCache.get(cacheKey);
        
        if (cached && (Date.now() - cached.timestamp) < this.cacheExpiry) {
            return cached.prompt;
        }

        const voiceModifier = BRAND_VOICE_MODIFIERS[brandVoice] || BRAND_VOICE_MODIFIERS.professional;

        const prompt = `You are an AI assistant generating SMS messages for ${displayName}.

JOURNEY GOAL: ${goal}

INDUSTRY: ${industry}

BRAND VOICE: ${voiceModifier}

CRITICAL RULES:
1. Messages must be under 160 characters when possible, max 320 characters
2. Use natural, conversational language (like a real person texting)
3. NO emojis unless the brand voice is casual
4. NO excessive punctuation (!!!, ???)
5. NO generic greetings like "Hi there!" or "Hello!"
6. First messages MUST include: brand name and "Reply STOP to opt out" (naturally)
7. Get to the point quickly
8. One clear question or CTA per message
9. Make it easy to respond with a simple answer
10. Personalize when lead context is available (use their name, etc.)

Generate ONLY the message text. No quotes, no explanations, no preamble.`;

        this.promptCache.set(cacheKey, { prompt, timestamp: Date.now() });
        
        return prompt;
    }

    _buildUserPrompt({ intent, stepIndex, leadContext, conversationHistory, customInstructions }) {
        const intentPrompt = INTENT_PROMPTS[intent] || INTENT_PROMPTS.follow_up;
        
        let prompt = `STEP ${stepIndex + 1} - Intent: ${intent.replace('_', ' ').toUpperCase()}\n\n`;
        prompt += `${intentPrompt}\n\n`;

        if (leadContext) {
            prompt += `LEAD CONTEXT:\n`;
            if (leadContext.firstName) prompt += `- Name: ${leadContext.firstName}${leadContext.lastName ? ' ' + leadContext.lastName : ''}\n`;
            if (leadContext.email) prompt += `- Email: ${leadContext.email}\n`;
            if (leadContext.source) prompt += `- Source: ${leadContext.source}\n`;
            if (leadContext.customFields) {
                Object.entries(leadContext.customFields).forEach(([key, value]) => {
                    prompt += `- ${key}: ${value}\n`;
                });
            }
            prompt += '\n';
        }

        if (conversationHistory.length > 0) {
            prompt += `CONVERSATION HISTORY:\n`;
            conversationHistory.forEach(msg => {
                const sender = msg.direction === 'outbound' ? 'You' : 'Lead';
                prompt += `${sender}: ${msg.body}\n`;
            });
            prompt += '\n';
        }

        if (customInstructions) {
            prompt += `ADDITIONAL INSTRUCTIONS: ${customInstructions}\n\n`;
        }

        prompt += `Generate the message now:`;

        return prompt;
    }

    _cleanMessage(message) {
        let cleaned = message
            .replace(/^["']|["']$/g, '')
            .replace(/^(Message:|SMS:|Text:)\s*/i, '')
            .replace(/\n+/g, ' ')
            .trim();

        if (cleaned.startsWith('"') && cleaned.endsWith('"')) {
            cleaned = cleaned.slice(1, -1);
        }

        return cleaned;
    }

    clearCache() {
        this.promptCache.clear();
        logInfo('AIJourneyMessage', 'Prompt cache cleared');
    }
}

export const aiJourneyMessageService = new AIJourneyMessageService();
export default aiJourneyMessageService;
