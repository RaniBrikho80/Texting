import axios from 'axios';
import { logInfo, logError, logWarn, logDebug } from '../../../../logger.js';

const OPENROUTER_API_KEY = process.env.OPENROUTER_API_KEY;
const OPENROUTER_BASE_URL = 'https://openrouter.ai/api/v1';
const IDENTITY_EXTRACTION_MODEL = 'anthropic/claude-sonnet-4-5-20250514';

class IdentityExtractor {
    static async extractIdentity(originalPrompt, options = {}) {
        const startTime = Date.now();
        
        if (!originalPrompt || originalPrompt.trim().length === 0) {
            logDebug('IDENTITY_EXTRACTOR', 'No original prompt provided, returning default identity');
            return this.getDefaultIdentity();
        }

        if (!OPENROUTER_API_KEY) {
            logWarn('IDENTITY_EXTRACTOR', 'OPENROUTER_API_KEY not configured, using default identity');
            return this.getDefaultIdentity();
        }

        try {
            const extractionPrompt = this.buildExtractionPrompt(originalPrompt);
            
            const response = await axios.post(
                `${OPENROUTER_BASE_URL}/chat/completions`,
                {
                    model: IDENTITY_EXTRACTION_MODEL,
                    messages: [
                        {
                            role: 'system',
                            content: 'You are an expert at analyzing AI agent prompts and extracting personality/identity characteristics. Always respond with valid JSON only.'
                        },
                        {
                            role: 'user',
                            content: extractionPrompt
                        }
                    ],
                    temperature: 0.2,
                    max_tokens: 500,
                    response_format: { type: 'json_object' }
                },
                {
                    headers: {
                        'Authorization': `Bearer ${OPENROUTER_API_KEY}`,
                        'HTTP-Referer': process.env.APP_URL || 'https://lojiq.ai',
                        'X-Title': 'lojiq AI - Identity Extraction',
                        'Content-Type': 'application/json'
                    },
                    timeout: 5000
                }
            );

            const elapsed = Date.now() - startTime;
            
            if (!response.data?.choices?.[0]?.message?.content) {
                logWarn('IDENTITY_EXTRACTOR', 'Empty response from OpenRouter', { elapsed });
                return this.getDefaultIdentity();
            }

            const content = response.data.choices[0].message.content;
            let identity;
            
            try {
                identity = JSON.parse(content);
            } catch (parseError) {
                logWarn('IDENTITY_EXTRACTOR', 'Failed to parse identity JSON', { 
                    content: content.substring(0, 200),
                    elapsed 
                });
                return this.getDefaultIdentity();
            }

            const validatedIdentity = this.validateAndNormalize(identity);
            
            logInfo('IDENTITY_EXTRACTOR', `Successfully extracted identity in ${elapsed}ms`, {
                personaName: validatedIdentity.personaName,
                speakingStyle: validatedIdentity.speakingStyle,
                toneCount: validatedIdentity.toneDescriptors?.length || 0,
                elapsed
            });

            return validatedIdentity;

        } catch (error) {
            const elapsed = Date.now() - startTime;
            logError('IDENTITY_EXTRACTOR', `Failed to extract identity: ${error.message}`, {
                elapsed,
                error: error.response?.data || error.message
            });
            return this.getDefaultIdentity();
        }
    }

    static buildExtractionPrompt(originalPrompt) {
        return `Analyze this AI agent system prompt and extract the identity characteristics. Be concise.

ORIGINAL PROMPT:
"""
${originalPrompt.substring(0, 3000)}
"""

Extract and return JSON with these fields:
{
  "personaName": "The agent's name/identity (e.g., 'Sarah', 'Mike from ABC Company')",
  "role": "Their role/position (e.g., 'sales representative', 'customer service agent')",
  "companyContext": "Company/brand they represent",
  "speakingStyle": "Brief description of how they speak (e.g., 'warm and conversational', 'professional and efficient')",
  "toneDescriptors": ["array", "of", "3-5", "tone", "words"],
  "keyPhrases": ["signature", "phrases", "they", "use"],
  "personalityTraits": ["friendly", "helpful", "professional"],
  "approachStyle": "How they approach conversations (e.g., 'consultative', 'direct', 'empathetic')"
}

Only include what's clearly present in the prompt. Use reasonable defaults for missing info.`;
    }

    static validateAndNormalize(identity) {
        return {
            personaName: identity.personaName || 'AI Assistant',
            role: identity.role || 'representative',
            companyContext: identity.companyContext || '',
            speakingStyle: identity.speakingStyle || 'professional and friendly',
            toneDescriptors: Array.isArray(identity.toneDescriptors) 
                ? identity.toneDescriptors.slice(0, 5) 
                : ['professional', 'friendly', 'helpful'],
            keyPhrases: Array.isArray(identity.keyPhrases) 
                ? identity.keyPhrases.slice(0, 5) 
                : [],
            personalityTraits: Array.isArray(identity.personalityTraits) 
                ? identity.personalityTraits.slice(0, 5) 
                : ['professional', 'helpful'],
            approachStyle: identity.approachStyle || 'consultative'
        };
    }

    static getDefaultIdentity() {
        return {
            personaName: 'AI Assistant',
            role: 'representative',
            companyContext: '',
            speakingStyle: 'professional and friendly',
            toneDescriptors: ['professional', 'friendly', 'helpful'],
            keyPhrases: [],
            personalityTraits: ['professional', 'helpful'],
            approachStyle: 'consultative'
        };
    }

    static formatIdentityForPrompt(identity) {
        if (!identity) return '';

        let formatted = '';

        if (identity.personaName && identity.personaName !== 'AI Assistant') {
            formatted += `You are ${identity.personaName}`;
            if (identity.role) {
                formatted += `, a ${identity.role}`;
            }
            if (identity.companyContext) {
                formatted += ` at ${identity.companyContext}`;
            }
            formatted += '. ';
        }

        if (identity.speakingStyle) {
            formatted += `Your speaking style is ${identity.speakingStyle}. `;
        }

        if (identity.toneDescriptors && identity.toneDescriptors.length > 0) {
            formatted += `Your tone is ${identity.toneDescriptors.join(', ')}. `;
        }

        if (identity.personalityTraits && identity.personalityTraits.length > 0) {
            formatted += `You are ${identity.personalityTraits.join(', ')}. `;
        }

        if (identity.keyPhrases && identity.keyPhrases.length > 0) {
            formatted += `You often use phrases like: "${identity.keyPhrases.join('", "')}". `;
        }

        if (identity.approachStyle) {
            formatted += `Your approach is ${identity.approachStyle}. `;
        }

        return formatted.trim();
    }
}

export default IdentityExtractor;
