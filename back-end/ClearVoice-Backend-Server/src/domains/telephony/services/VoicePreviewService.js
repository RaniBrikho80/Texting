import https from 'https';
import { logInfo, logError, logWarn } from '../../../shared/logger.js';

const ULTRAVOX_API_KEY = process.env.ULTRAVOX_API_KEY;
const ULTRAVOX_VOICE_PREVIEW_URL = 'https://api.ultravox.ai/api/voice_preview';

class VoicePreviewService {
    constructor() {
        this.cache = new Map();
        this.cacheExpiry = 24 * 60 * 60 * 1000; // 24 hours
    }

    /**
     * Generate a voice preview audio sample using Ultravox API
     * @param {string} voiceId - The Ultravox voice ID
     * @param {string} text - The text to speak (optional, defaults to sample text)
     * @returns {Promise<{success: boolean, audio?: Buffer, contentType?: string, error?: string}>}
     */
    async generateVoicePreview(voiceId, text = "Hello! I'm here to help you today. How can I assist you?") {
        try {
            logInfo('VoicePreviewService', `Generating voice preview for voice: ${voiceId}`);

            // Check cache first
            const cacheKey = `${voiceId}-${text}`;
            const cached = this.cache.get(cacheKey);
            if (cached && Date.now() - cached.timestamp < this.cacheExpiry) {
                logInfo('VoicePreviewService', `Returning cached preview for voice: ${voiceId}`);
                return { success: true, audio: cached.audio, contentType: 'audio/wav' };
            }

            const requestBody = {
                name: `preview-${voiceId.substring(0, 20)}`,
                definition: {
                    voiceId: voiceId
                },
                text: text
            };

            const result = await this.makeUltravoxRequest(requestBody);

            if (result.success && result.audio) {
                // Cache the result
                this.cache.set(cacheKey, {
                    audio: result.audio,
                    timestamp: Date.now()
                });
            }

            return result;
        } catch (error) {
            logError('VoicePreviewService', `Error generating voice preview: ${error.message}`);
            return { success: false, error: error.message };
        }
    }

    /**
     * Make the actual Ultravox API request
     * @private
     */
    makeUltravoxRequest(requestBody) {
        return new Promise((resolve, reject) => {
            const postData = JSON.stringify(requestBody);
            
            const urlObj = new URL(ULTRAVOX_VOICE_PREVIEW_URL);
            
            const options = {
                hostname: urlObj.hostname,
                port: 443,
                path: urlObj.pathname,
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'X-API-Key': ULTRAVOX_API_KEY,
                    'Content-Length': Buffer.byteLength(postData)
                }
            };

            const request = https.request(options, (response) => {
                const chunks = [];
                
                response.on('data', (chunk) => {
                    chunks.push(chunk);
                });
                
                response.on('end', () => {
                    const buffer = Buffer.concat(chunks);
                    
                    if (response.statusCode === 200) {
                        // Check if response is audio
                        const contentType = response.headers['content-type'];
                        if (contentType && contentType.includes('audio')) {
                            resolve({ 
                                success: true, 
                                audio: buffer, 
                                contentType: contentType 
                            });
                        } else {
                            // Response might be JSON with audio data or error
                            try {
                                const jsonResponse = JSON.parse(buffer.toString());
                                if (jsonResponse.audio) {
                                    // Audio might be base64 encoded
                                    const audioBuffer = Buffer.from(jsonResponse.audio, 'base64');
                                    resolve({ 
                                        success: true, 
                                        audio: audioBuffer, 
                                        contentType: 'audio/wav' 
                                    });
                                } else {
                                    resolve({ success: false, error: 'No audio in response' });
                                }
                            } catch (parseError) {
                                // Assume it's binary audio
                                resolve({ 
                                    success: true, 
                                    audio: buffer, 
                                    contentType: 'audio/wav' 
                                });
                            }
                        }
                    } else {
                        let errorMessage = `Ultravox API error: ${response.statusCode}`;
                        try {
                            const errorBody = JSON.parse(buffer.toString());
                            errorMessage = errorBody.message || errorBody.error || errorMessage;
                        } catch (e) {
                            errorMessage = buffer.toString().substring(0, 200) || errorMessage;
                        }
                        logError('VoicePreviewService', errorMessage);
                        resolve({ success: false, error: errorMessage });
                    }
                });
            });

            request.on('error', (error) => {
                logError('VoicePreviewService', `Request error: ${error.message}`);
                resolve({ success: false, error: error.message });
            });

            request.write(postData);
            request.end();
        });
    }

    /**
     * Clear the cache for a specific voice or all voices
     * @param {string} voiceId - Optional voice ID to clear specific cache
     */
    clearCache(voiceId = null) {
        if (voiceId) {
            for (const key of this.cache.keys()) {
                if (key.startsWith(voiceId)) {
                    this.cache.delete(key);
                }
            }
        } else {
            this.cache.clear();
        }
    }
}

export default new VoicePreviewService();
