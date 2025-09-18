// Memory Service - Handles short and long-term memory for chat sessions
import { createClient } from '@supabase/supabase-js';
import { logInfo, logError, logWarn, logDebug } from '../../logger.js';
import crypto from 'crypto';

// Use logger functions directly
const logger = {
    info: logInfo,
    error: logError,
    warn: logWarn,
    debug: logDebug
};

class MemoryService {
    constructor() {
        this.supabase = createClient(
            process.env.SUPABASE_URL,
            process.env.SUPABASE_SERVICE_ROLE_KEY
        );
        
        // Cache for frequently accessed memories
        this.memoryCache = new Map();
        
        // Default memory expiration times
        this.SHORT_TERM_EXPIRY = 24 * 60 * 60 * 1000; // 24 hours
        this.CACHE_EXPIRY = 60 * 60 * 1000; // 1 hour
        
        // Clean up expired memories periodically
        setInterval(() => this.cleanupExpiredMemories(), 60 * 60 * 1000); // Every hour
    }

    /**
     * Store a memory for a user
     * @param {String} userId - User ID
     * @param {String} content - Memory content
     * @param {String} type - 'short_term' or 'long_term'
     * @param {Object} metadata - Additional metadata
     * @returns {Object} Created memory
     */
    async storeMemory(userId, content, type = 'short_term', metadata = {}) {
        try {
            const memoryData = {
                id: this.generateMemoryId(),
                user_id: userId,
                memory_type: type,
                content,
                metadata: {
                    ...metadata,
                    source: metadata.source || 'chat',
                    importance: metadata.importance || 'normal',
                    category: metadata.category || 'general',
                    keywords: metadata.keywords || []
                },
                created_at: new Date().toISOString(),
                updated_at: new Date().toISOString(),
                is_active: true
            };

            // Set expiration for short-term memories
            if (type === 'short_term') {
                memoryData.expires_at = new Date(Date.now() + this.SHORT_TERM_EXPIRY).toISOString();
            }

            // Generate embedding if content is substantial
            if (content.length > 50) {
                memoryData.embedding = await this.generateEmbedding(content);
                memoryData.embedding_model = 'text-embedding-ada-002';
            }

            const { data, error } = await this.supabase
                .from('user_memories')
                .insert(memoryData)
                .select()
                .single();

            if (error) throw error;

            logger.info('[Memory] Stored memory', {
                memoryId: data.id,
                userId,
                type,
                category: metadata.category
            });

            return data;
        } catch (error) {
            logger.error('[Memory] Error storing memory', {
                userId,
                type,
                error: error.message
            });
            throw error;
        }
    }

    /**
     * Retrieve relevant memories for a context
     * @param {String} userId - User ID
     * @param {String} query - Query text to find relevant memories
     * @param {Object} options - Query options
     * @returns {Array} Relevant memories
     */
    async retrieveMemories(userId, query, options = {}) {
        const {
            type = null, // Filter by memory type
            limit = 10,
            includeExpired = false,
            minRelevance = 0.7
        } = options;

        try {
            // First, get candidate memories
            let memoryQuery = this.supabase
                .from('user_memories')
                .select('*')
                .eq('user_id', userId)
                .eq('is_active', true);

            if (type) {
                memoryQuery = memoryQuery.eq('memory_type', type);
            }

            if (!includeExpired) {
                memoryQuery = memoryQuery.or('expires_at.is.null,expires_at.gt.' + new Date().toISOString());
            }

            const { data: memories, error } = await memoryQuery;

            if (error) throw error;

            // If we have embeddings, calculate relevance
            if (query && memories.length > 0) {
                const queryEmbedding = await this.generateEmbedding(query);
                
                // Calculate cosine similarity for each memory
                const scoredMemories = memories.map(memory => {
                    let relevanceScore = 0;
                    
                    if (memory.embedding && queryEmbedding) {
                        relevanceScore = this.cosineSimilarity(queryEmbedding, memory.embedding);
                    } else {
                        // Fallback to simple text matching
                        relevanceScore = this.textSimilarity(query, memory.content);
                    }
                    
                    return {
                        ...memory,
                        relevance_score: relevanceScore
                    };
                });

                // Filter by minimum relevance and sort by score
                return scoredMemories
                    .filter(m => m.relevance_score >= minRelevance)
                    .sort((a, b) => b.relevance_score - a.relevance_score)
                    .slice(0, limit);
            }

            // Return most recent memories if no query
            return memories
                .sort((a, b) => new Date(b.created_at) - new Date(a.created_at))
                .slice(0, limit);

        } catch (error) {
            logger.error('[Memory] Error retrieving memories', {
                userId,
                error: error.message
            });
            throw error;
        }
    }

    /**
     * Cache memories for active session
     * @param {String} sessionId - Session ID
     * @param {String} userId - User ID
     * @param {String} context - Context or query
     * @returns {Array} Cached memories
     */
    async cacheSessionMemories(sessionId, userId, context) {
        try {
            // Retrieve relevant memories
            const memories = await this.retrieveMemories(userId, context, {
                limit: 20,
                minRelevance: 0.6
            });

            // Store in session memory cache
            const sessionMemories = [];
            
            for (const memory of memories) {
                const sessionMemory = {
                    id: this.generateMemoryId(),
                    session_id: sessionId,
                    content: memory.content,
                    embedding: memory.embedding,
                    embedding_model: memory.embedding_model,
                    relevance_score: memory.relevance_score,
                    created_at: new Date().toISOString()
                };

                const { data, error } = await this.supabase
                    .from('session_memories')
                    .insert(sessionMemory)
                    .select()
                    .single();

                if (!error) {
                    sessionMemories.push(data);
                }
            }

            // Cache in memory for fast access
            this.memoryCache.set(`session_${sessionId}`, {
                memories: sessionMemories,
                timestamp: Date.now()
            });

            logger.info('[Memory] Cached session memories', {
                sessionId,
                count: sessionMemories.length
            });

            return sessionMemories;
        } catch (error) {
            logger.error('[Memory] Error caching session memories', {
                sessionId,
                userId,
                error: error.message
            });
            throw error;
        }
    }

    /**
     * Get cached memories for session
     * @param {String} sessionId - Session ID
     * @returns {Array} Session memories
     */
    async getSessionMemories(sessionId) {
        // Check in-memory cache first
        const cached = this.memoryCache.get(`session_${sessionId}`);
        if (cached && Date.now() - cached.timestamp < this.CACHE_EXPIRY) {
            return cached.memories;
        }

        try {
            const { data, error } = await this.supabase
                .from('session_memories')
                .select('*')
                .eq('session_id', sessionId)
                .order('relevance_score', { ascending: false });

            if (error) throw error;

            // Update cache
            if (data && data.length > 0) {
                this.memoryCache.set(`session_${sessionId}`, {
                    memories: data,
                    timestamp: Date.now()
                });
            }

            return data || [];
        } catch (error) {
            logger.error('[Memory] Error getting session memories', {
                sessionId,
                error: error.message
            });
            throw error;
        }
    }

    /**
     * Update memory importance or metadata
     * @param {String} memoryId - Memory ID
     * @param {Object} updates - Updates to apply
     * @returns {Object} Updated memory
     */
    async updateMemory(memoryId, updates) {
        try {
            const { data, error } = await this.supabase
                .from('user_memories')
                .update({
                    ...updates,
                    updated_at: new Date().toISOString()
                })
                .eq('id', memoryId)
                .select()
                .single();

            if (error) throw error;

            logger.info('[Memory] Updated memory', {
                memoryId,
                updates: Object.keys(updates)
            });

            return data;
        } catch (error) {
            logger.error('[Memory] Error updating memory', {
                memoryId,
                error: error.message
            });
            throw error;
        }
    }

    /**
     * Promote short-term memory to long-term
     * @param {String} memoryId - Memory ID to promote
     * @returns {Object} Updated memory
     */
    async promoteToLongTerm(memoryId) {
        try {
            const memory = await this.updateMemory(memoryId, {
                memory_type: 'long_term',
                expires_at: null,
                metadata: {
                    promoted_at: new Date().toISOString()
                }
            });

            logger.info('[Memory] Promoted memory to long-term', {
                memoryId
            });

            return memory;
        } catch (error) {
            logger.error('[Memory] Error promoting memory', {
                memoryId,
                error: error.message
            });
            throw error;
        }
    }

    /**
     * Generate embedding for text (placeholder - integrate with embedding service)
     * @param {String} text - Text to embed
     * @returns {Array} Embedding vector
     */
    async generateEmbedding(text) {
        // TODO: Integrate with actual embedding service (OpenAI, Cohere, etc.)
        // For now, return a mock embedding
        const hash = crypto.createHash('sha256').update(text).digest();
        const embedding = [];
        
        // Generate a deterministic 1536-dimensional vector (matching ada-002)
        for (let i = 0; i < 1536; i++) {
            embedding.push(hash[i % hash.length] / 255.0 - 0.5);
        }
        
        return embedding;
    }

    /**
     * Calculate cosine similarity between two vectors
     * @param {Array} vec1 - First vector
     * @param {Array} vec2 - Second vector
     * @returns {Number} Similarity score (0-1)
     */
    cosineSimilarity(vec1, vec2) {
        if (!vec1 || !vec2 || vec1.length !== vec2.length) return 0;
        
        let dotProduct = 0;
        let norm1 = 0;
        let norm2 = 0;
        
        for (let i = 0; i < vec1.length; i++) {
            dotProduct += vec1[i] * vec2[i];
            norm1 += vec1[i] * vec1[i];
            norm2 += vec2[i] * vec2[i];
        }
        
        if (norm1 === 0 || norm2 === 0) return 0;
        
        return dotProduct / (Math.sqrt(norm1) * Math.sqrt(norm2));
    }

    /**
     * Simple text similarity fallback
     * @param {String} text1 - First text
     * @param {String} text2 - Second text
     * @returns {Number} Similarity score (0-1)
     */
    textSimilarity(text1, text2) {
        const words1 = text1.toLowerCase().split(/\s+/);
        const words2 = text2.toLowerCase().split(/\s+/);
        const set1 = new Set(words1);
        const set2 = new Set(words2);
        
        const intersection = new Set([...set1].filter(x => set2.has(x)));
        const union = new Set([...set1, ...set2]);
        
        return intersection.size / union.size;
    }

    /**
     * Clean up expired memories
     */
    async cleanupExpiredMemories() {
        try {
            const { data, error } = await this.supabase
                .from('user_memories')
                .update({ is_active: false })
                .lt('expires_at', new Date().toISOString())
                .select();

            if (!error && data) {
                logger.info('[Memory] Cleaned up expired memories', {
                    count: data.length
                });
            }

            // Clean up old cache entries
            for (const [key, value] of this.memoryCache.entries()) {
                if (Date.now() - value.timestamp > this.CACHE_EXPIRY) {
                    this.memoryCache.delete(key);
                }
            }
        } catch (error) {
            logger.error('[Memory] Error cleaning up memories', {
                error: error.message
            });
        }
    }

    /**
     * Generate unique memory ID
     * @returns {String} Memory ID
     */
    generateMemoryId() {
        return `mem_${Date.now()}_${crypto.randomBytes(8).toString('hex')}`;
    }

    /**
     * Extract important information from a conversation using LLM
     * @param {Array} messages - Array of messages
     * @param {String} userId - User ID
     * @returns {Array} Extracted memories
     */
    async extractMemoriesFromConversation(messages, userId) {
        if (!messages || messages.length === 0) return [];

        try {
            // Use LLM to analyze conversation and extract important information
            const openRouterService = require('./OpenRouterService');
            
            const analysisPrompt = {
                role: 'system',
                content: `You are a memory extraction system. Analyze the following conversation and extract important information that should be remembered about the user.

Your response must be a JSON array of memory objects with the following structure:
{
    "content": "The actual information to remember",
    "type": "short_term" or "long_term",
    "category": "personal_info", "preferences", "context", "goals", "relationships", or "other",
    "importance": "low", "normal", "high", or "critical",
    "keywords": ["relevant", "searchable", "keywords"],
    "reasoning": "Why this information is important to remember"
}

Extract information such as:
- Personal details (name, occupation, location, etc.)
- Preferences and opinions
- Goals and intentions
- Important relationships
- Recurring topics or concerns
- Specific requests to remember something

Only extract meaningful information that would be useful in future conversations.`
            };

            // Prepare conversation for analysis
            const conversationText = messages
                .filter(m => m.role === 'user' || m.role === 'assistant')
                .map(m => `${m.role.toUpperCase()}: ${m.content}`)
                .join('\n\n');

            const extractionMessages = [
                analysisPrompt,
                {
                    role: 'user',
                    content: `Analyze this conversation and extract memories:\n\n${conversationText}`
                }
            ];

            // Use a more efficient model for analysis
            const response = await new Promise((resolve, reject) => {
                let fullResponse = '';
                
                openRouterService.createChatCompletionStream({
                    messages: extractionMessages,
                    model: 'anthropic/claude-3-haiku',
                    temperature: 0.3,
                    onChunk: (chunk) => {
                        if (chunk.type === 'content') {
                            fullResponse += chunk.content;
                        }
                    },
                    onComplete: (result) => {
                        resolve(fullResponse);
                    },
                    onError: (error) => {
                        reject(error);
                    }
                });
            });

            // Parse the LLM response
            let extractedMemories = [];
            try {
                // Extract JSON from the response
                const jsonMatch = response.match(/\[[\s\S]*\]/);
                if (jsonMatch) {
                    extractedMemories = JSON.parse(jsonMatch[0]);
                }
            } catch (parseError) {
                logger.error('[Memory] Error parsing LLM memory extraction', {
                    error: parseError.message,
                    response: response.substring(0, 200)
                });
                return [];
            }

            // Store the extracted memories
            const storedMemories = [];
            for (const memory of extractedMemories) {
                if (!memory.content || !memory.type) continue;

                const stored = await this.storeMemory(
                    userId,
                    memory.content,
                    memory.type,
                    {
                        category: memory.category || 'general',
                        importance: memory.importance || 'normal',
                        keywords: memory.keywords || [],
                        extracted_by_llm: true,
                        extraction_reasoning: memory.reasoning
                    }
                );

                storedMemories.push(stored);
            }

            logger.info('[Memory] Extracted memories from conversation', {
                userId,
                extractedCount: storedMemories.length
            });

            return storedMemories;
        } catch (error) {
            logger.error('[Memory] Error extracting memories with LLM', {
                userId,
                error: error.message
            });
            
            // Fallback to basic extraction for critical information
            return this.basicMemoryExtraction(messages, userId);
        }
    }

    /**
     * Basic memory extraction fallback
     * @param {Array} messages - Array of messages
     * @param {String} userId - User ID
     * @returns {Array} Basic extracted memories
     */
    async basicMemoryExtraction(messages, userId) {
        const memories = [];
        
        for (const message of messages) {
            if (message.role !== 'user') continue;
            
            const content = message.content.toLowerCase();
            
            // Store messages that explicitly ask to remember something
            if (content.includes('remember') || content.includes("don't forget")) {
                await this.storeMemory(userId, message.content, 'long_term', {
                    category: 'explicit_memory_request',
                    importance: 'high',
                    keywords: ['user_requested']
                });
            }
            
            // Store substantive messages as short-term context
            else if (message.content.length > 100) {
                await this.storeMemory(userId, message.content, 'short_term', {
                    category: 'conversation_context',
                    importance: 'normal'
                });
            }
        }
        
        return memories;
    }

    /**
     * Use LLM to determine memory relevance and importance
     * @param {String} memory - Memory content
     * @param {String} context - Current context or query
     * @returns {Object} Relevance analysis
     */
    async analyzeMemoryRelevance(memory, context) {
        try {
            const openRouterService = require('./OpenRouterService');
            
            const analysisMessages = [
                {
                    role: 'system',
                    content: `Analyze the relevance of a stored memory to the current context.
                    
Response format:
{
    "relevance_score": 0.0 to 1.0,
    "reasoning": "Why this memory is or isn't relevant",
    "suggested_use": "How this memory could be used in the current context" or null
}`
                },
                {
                    role: 'user',
                    content: `Memory: "${memory}"
                    
Current Context: "${context}"

Analyze the relevance of this memory to the current context.`
                }
            ];

            const response = await new Promise((resolve, reject) => {
                let fullResponse = '';
                
                openRouterService.createChatCompletionStream({
                    messages: analysisMessages,
                    model: 'anthropic/claude-3-haiku',
                    temperature: 0.2,
                    onChunk: (chunk) => {
                        if (chunk.type === 'content') {
                            fullResponse += chunk.content;
                        }
                    },
                    onComplete: () => {
                        resolve(fullResponse);
                    },
                    onError: (error) => {
                        reject(error);
                    }
                });
            });

            const jsonMatch = response.match(/\{[\s\S]*\}/);
            if (jsonMatch) {
                return JSON.parse(jsonMatch[0]);
            }

            return {
                relevance_score: 0.5,
                reasoning: 'Unable to analyze',
                suggested_use: null
            };

        } catch (error) {
            logger.error('[Memory] Error analyzing memory relevance', {
                error: error.message
            });
            
            // Fallback to simple text similarity
            return {
                relevance_score: this.textSimilarity(memory, context),
                reasoning: 'Fallback text similarity',
                suggested_use: null
            };
        }
    }
}

// Export singleton instance
export default new MemoryService();