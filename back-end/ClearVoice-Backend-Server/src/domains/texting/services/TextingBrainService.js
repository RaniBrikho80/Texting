import OpenAI from 'openai';
import { logInfo, logError, logWarn, logDebug } from '../../../shared/logger.js';

const openai = new OpenAI({
    apiKey: process.env.OPENROUTER_API_KEY,
    baseURL: 'https://openrouter.ai/api/v1',
    defaultHeaders: {
        'HTTP-Referer': process.env.APP_BASE_URL || 'https://lojiq.ai',
        'X-Title': 'lojiq AI Texting'
    }
});

class TextingBrainService {
    constructor() {
        this.openai = openai;
        this.model = 'anthropic/claude-sonnet-4-5-20250514';
    }

    async generateOutboundSMS({
        industryPersona,
        campaignContext,
        conversationHistory = [],
        isFirstMessage = false
    }) {
        try {
            logDebug('TextingBrain', 'Generating outbound SMS', {
                persona: industryPersona,
                isFirstMessage,
                historyLength: conversationHistory.length
            });

            const systemPrompt = this._buildGenerationPrompt(
                industryPersona,
                campaignContext,
                conversationHistory,
                isFirstMessage
            );

            const messages = [
                {
                    role: 'system',
                    content: systemPrompt
                },
                {
                    role: 'user',
                    content: 'Generate the SMS message now.'
                }
            ];

            const response = await this.openai.chat.completions.create({
                model: this.model,
                messages: messages,
                temperature: 0.7,
                max_tokens: 200
            });

            const messageText = response.choices[0].message.content.trim();

            if (!messageText || messageText.length > 320) {
                throw new Error(`Generated message invalid length: ${messageText.length}`);
            }

            logInfo('TextingBrain', 'SMS generated successfully', {
                messageLength: messageText.length,
                preview: messageText.substring(0, 50)
            });

            return messageText;

        } catch (error) {
            logError('TextingBrain', 'Failed to generate outbound SMS', {
                error: error.message,
                stack: error.stack
            });
            throw new Error(`SMS generation failed: ${error.message}`);
        }
    }

    async classifyInboundReply({
        messageText,
        conversationHistory = []
    }) {
        try {
            logDebug('TextingBrain', 'Classifying inbound reply', {
                messagePreview: messageText.substring(0, 50),
                historyLength: conversationHistory.length
            });

            const systemPrompt = this._buildClassificationPrompt(messageText, conversationHistory);

            const messages = [
                {
                    role: 'system',
                    content: systemPrompt
                },
                {
                    role: 'user',
                    content: `Classify this reply and return ONLY valid JSON: "${messageText}"`
                }
            ];

            const response = await this.openai.chat.completions.create({
                model: this.model,
                messages: messages,
                temperature: 0.3,
                max_tokens: 300
            });

            const responseText = response.choices[0].message.content.trim();
            
            let classification;
            try {
                const jsonMatch = responseText.match(/\{[\s\S]*\}/);
                const jsonStr = jsonMatch ? jsonMatch[0] : responseText;
                classification = JSON.parse(jsonStr);
            } catch (parseError) {
                logWarn('TextingBrain', 'Failed to parse classification JSON, using fallback', {
                    response: responseText
                });
                classification = {
                    classification: 'UNKNOWN',
                    confidence: 0.5,
                    suggestedFollowup: null
                };
            }

            if (!['INTERESTED', 'NOT_INTERESTED', 'STOP', 'UNKNOWN', 'HELP'].includes(classification.classification)) {
                logWarn('TextingBrain', 'Invalid classification category, defaulting to UNKNOWN', {
                    received: classification.classification
                });
                classification.classification = 'UNKNOWN';
            }

            classification.confidence = Math.max(0, Math.min(1, classification.confidence || 0.5));

            logInfo('TextingBrain', 'Reply classified successfully', {
                classification: classification.classification,
                confidence: classification.confidence
            });

            return classification;

        } catch (error) {
            logError('TextingBrain', 'Failed to classify inbound reply', {
                error: error.message,
                messagePreview: messageText.substring(0, 50)
            });
            
            return {
                classification: 'UNKNOWN',
                confidence: 0.0,
                suggestedFollowup: null,
                error: error.message
            };
        }
    }

    async generateClarifyingFollowup({ conversationHistory, lastReply }) {
        try {
            const prompt = `You are a friendly assistant following up via SMS.
The person replied: "${lastReply}"
But their intent is unclear.

Previous conversation:
${conversationHistory.map(msg => `${msg.direction}: ${msg.body}`).join('\n')}

Generate a brief, friendly clarifying question (max 160 chars) to understand if they're interested.
Return ONLY the message text, nothing else.`;

            const messages = [
                { role: 'system', content: prompt },
                { role: 'user', content: 'Generate the clarifying message now.' }
            ];

            const response = await this.openai.chat.completions.create({
                model: this.model,
                messages: messages,
                temperature: 0.7,
                max_tokens: 150
            });

            const messageText = response.choices[0].message.content.trim();

            logInfo('TextingBrain', 'Generated clarifying follow-up', {
                preview: messageText.substring(0, 50)
            });

            return messageText;

        } catch (error) {
            logError('TextingBrain', 'Failed to generate clarifying follow-up', {
                error: error.message
            });
            return null;
        }
    }

    async generateStopConfirmation({ brandName }) {
        const confirmations = [
            `No problem! You won't receive any more messages from ${brandName}. Thank you.`,
            `Got it. I've removed you from our list. You won't hear from ${brandName} again.`,
            `Understood. You've been unsubscribed from ${brandName} messages. Take care!`,
            `No worries! You're all set and won't get any more texts from ${brandName}.`
        ];

        return confirmations[Math.floor(Math.random() * confirmations.length)];
    }

    async generateHelpResponse({ brandName, supportPhone }) {
        return `This is ${brandName}. We're following up on your inquiry. Reply with questions or STOP to opt out. ${supportPhone ? `Call ${supportPhone} for help.` : ''}`.trim();
    }

    _buildGenerationPrompt(industryPersona, campaignContext, conversationHistory, isFirstMessage) {
        const { orgName, brandName, transferRole } = campaignContext;

        let prompt = `You are ${industryPersona} sending a text message on behalf of ${brandName || orgName}.

Context:
- You are following up with a lead who previously expressed interest
- Your goal is to start a natural, friendly conversation
- Keep messages conversational and brief (ideally under 160 characters, max 320)
- Be professional but warm and approachable
- DO NOT use emojis or excessive punctuation
- DO NOT apologize or be overly formal
`;

        if (isFirstMessage) {
            prompt += `\nIMPORTANT: This is the FIRST message in this conversation.
You MUST include:
1. Brief brand identification: "${orgName}" or "${brandName}"
2. Compliance text: "Reply STOP to opt out" (can be natural, like "Reply STOP if not interested")

Example first message:
"Hey, this is Mia from Zoom Mortgage. Are you still interested in getting a mortgage? Reply STOP if not interested."
`;
        } else {
            prompt += `\nThis is a FOLLOW-UP message in an ongoing conversation.

Previous conversation:
${conversationHistory.map(msg => `${msg.direction === 'outbound' ? 'You' : 'Them'}: ${msg.body}`).join('\n')}

Continue the conversation naturally based on their responses.
`;
        }

        prompt += `\nRules:
1. One clear question or statement per message
2. Natural, conversational tone (like a real person texting)
3. No greetings like "Hi there!" unless it's the absolute first message
4. Get to the point quickly
5. Make it easy for them to respond with yes/no or a simple answer

Generate ONLY the message text, nothing else. No quotes, no explanations.`;

        return prompt;
    }

    _buildClassificationPrompt(messageText, conversationHistory) {
        return `You are an expert at analyzing SMS replies to determine customer intent.

Reply to classify: "${messageText}"

${conversationHistory.length > 0 ? `Previous conversation:\n${conversationHistory.map(msg => `${msg.direction}: ${msg.body}`).join('\n')}\n` : ''}

Your task: Classify this reply into exactly ONE of these categories:

**INTERESTED**: The person wants to proceed, learn more, or engage further.
Examples: "Yes", "Call me", "Tell me more", "I'm interested", "What are the rates?", "When can we talk?", "Sure", "Okay"

**NOT_INTERESTED**: The person is clearly declining or not interested.
Examples: "No thanks", "Not interested", "I already found one", "No longer looking", "Not now", "I'm good", "Pass"

**STOP**: The person wants to opt out or stop receiving messages.
Examples: "STOP", "Unsubscribe", "Don't text me", "Remove me", "Stop messaging", "Leave me alone", "STOP TEXTING ME"

**HELP**: The person is confused or asking who this is.
Examples: "Who is this?", "What's this about?", "HELP", "?", "Who are you?", "I didn't sign up", "Wrong number?"

**UNKNOWN**: The reply is ambiguous, unclear, or needs more context.
Examples: "Maybe", "Possibly", "Idk", "Hmm", "Later", "???", "Call", "Info"

Important:
- If ANY form of "stop", "unsubscribe", "opt out", "don't contact" appears, classify as STOP
- If they're asking genuine questions about the service/product, that's INTERESTED
- If response is very short and ambiguous (e.g., "k", "ok", "yeah"), classify as UNKNOWN and suggest clarification
- Be conservative: when in doubt between INTERESTED and UNKNOWN, choose UNKNOWN

Return response as JSON with this exact structure:
{
    "classification": "INTERESTED|NOT_INTERESTED|STOP|HELP|UNKNOWN",
    "confidence": 0.0-1.0,
    "suggestedFollowup": "optional clarifying question if classification is UNKNOWN, null otherwise"
}

Example output:
{
    "classification": "INTERESTED",
    "confidence": 0.9,
    "suggestedFollowup": null
}`;
    }

    async generateVoicemailFollowup({
        campaignName,
        leadName = 'there',
        callOutcome = 'voicemail',
        callSummary = '',
        organizationId,
        campaignId
    }) {
        try {
            logDebug('TextingBrain', 'Generating voicemail follow-up message', {
                campaignName,
                callOutcome,
                hasSummary: !!callSummary
            });

            const systemPrompt = `You are an AI assistant helping with SMS follow-ups for sales calls.

TASK: Generate a natural, conversational text message to follow up after a ${callOutcome === 'voicemail' ? 'voicemail' : 'missed call'}.

CONTEXT:
- Campaign: ${campaignName}
- Lead name: ${leadName}
- Call outcome: ${callOutcome}
${callSummary ? `- Call summary: ${callSummary}` : ''}

REQUIREMENTS:
- Keep it under 160 characters (SMS length)
- Be friendly and conversational, not corporate
- Reference the missed call naturally
- Include a clear call-to-action (reply or callback)
- Use proper capitalization and punctuation
- Do NOT include emojis or special characters
- Do NOT sound like marketing spam
- Sound like a real person following up

GOOD EXAMPLES:
"Hey ${leadName}, I just tried calling about ${campaignName} but missed you. Quick question - do you have 2 mins tomorrow to chat?"
"${leadName} - called earlier about ${campaignName}. Left a voicemail but figured I'd text too. Got 5 mins this week?"

GENERATE: Write ONLY the SMS text, nothing else.`;

            const messages = [
                {
                    role: 'system',
                    content: systemPrompt
                },
                {
                    role: 'user',
                    content: 'Generate the voicemail follow-up SMS now.'
                }
            ];

            const response = await this.openai.chat.completions.create({
                model: this.model,
                messages: messages,
                temperature: 0.8,
                max_tokens: 150
            });

            let messageText = response.choices[0].message.content.trim();

            messageText = messageText.replace(/^["']|["']$/g, '');

            if (messageText.length > 320) {
                messageText = messageText.substring(0, 317) + '...';
            }

            logInfo('TextingBrain', 'Voicemail follow-up generated', {
                messageLength: messageText.length,
                preview: messageText.substring(0, 50)
            });

            return messageText;

        } catch (error) {
            logError('TextingBrain', 'Failed to generate voicemail follow-up', {
                error: error.message
            });

            const fallbackMessage = `Hi ${leadName}, I tried calling about ${campaignName} but missed you. Can you reply with a good time to connect?`;
            logWarn('TextingBrain', 'Using fallback message due to generation error');
            return fallbackMessage;
        }
    }
}

export default new TextingBrainService();
