// OpenRouter Service - Handles AI chat functionality with OpenRouter API
import axios from 'axios';
import { EventEmitter } from 'events';
import { v4 as uuidv4 } from 'uuid';
import { logInfo, logError, logWarn, logDebug } from '../../logger.js';

// Use logger functions directly
const logger = {
    info: logInfo,
    error: logError,
    warn: logWarn,
    debug: logDebug
};

class OpenRouterService extends EventEmitter {
  constructor() {
    super();
    this.apiKey = process.env.OPENROUTER_API_KEY;
    this.baseURL = 'https://openrouter.ai/api/v1';
    this.activeRequests = new Map(); // Track active requests for abort functionality
  }

  // Create streaming chat completion with abort support
  async createChatCompletionStream({
    messages,
    model = 'anthropic/claude-3.5-sonnet',
    temperature = 0.7,
    tools = [],
    onChunk,
    onComplete,
    onError,
    onAbort,
    signal // AbortController signal
  }) {
    const requestId = uuidv4();
    const startTime = Date.now();
    let firstTokenTime = null;
    let totalTokens = 0;

    try {
      const response = await axios({
        method: 'post',
        url: `${this.baseURL}/chat/completions`,
        headers: {
          'Authorization': `Bearer ${this.apiKey}`,
          'HTTP-Referer': process.env.APP_URL || 'https://clearvoice.ai',
          'X-Title': 'ClearVoice AI Chat',
          'Content-Type': 'application/json'
        },
        data: {
          model,
          messages,
          temperature,
          stream: true,
          tools: tools.length > 0 ? tools : undefined
        },
        responseType: 'stream',
        signal
      });

      // Store the request for potential abort
      this.activeRequests.set(requestId, {
        response,
        startTime
      });

      let buffer = '';
      let content = '';
      let toolCalls = [];
      let currentToolCall = null;

      response.data.on('data', (chunk) => {
        try {
          buffer += chunk.toString();
          const lines = buffer.split('\n');
          buffer = lines.pop(); // Keep incomplete line in buffer

          for (const line of lines) {
            if (line.trim() === '') continue;
            if (!line.startsWith('data: ')) continue;

            const data = line.slice(6);
            if (data === '[DONE]') {
              this.activeRequests.delete(requestId);
              const completionTime = Date.now() - startTime;
              
              if (onComplete) {
                onComplete({
                  content,
                  toolCalls: toolCalls.length > 0 ? toolCalls : undefined,
                  usage: {
                    total_tokens: totalTokens,
                    generation_time_ms: completionTime,
                    first_token_time_ms: firstTokenTime ? firstTokenTime - startTime : null
                  }
                });
              }
              continue;
            }

            const parsed = JSON.parse(data);
            const choice = parsed.choices?.[0];
            
            if (!choice) continue;

            // Track first token time
            if (!firstTokenTime && choice.delta?.content) {
              firstTokenTime = Date.now();
            }

            // Handle content chunks
            if (choice.delta?.content) {
              content += choice.delta.content;
              if (onChunk) {
                onChunk({
                  type: 'content',
                  content: choice.delta.content,
                  accumulated: content
                });
              }
            }

            // Handle tool calls
            if (choice.delta?.tool_calls) {
              for (const toolCall of choice.delta.tool_calls) {
                if (toolCall.index !== undefined) {
                  if (!toolCalls[toolCall.index]) {
                    toolCalls[toolCall.index] = {
                      id: toolCall.id,
                      type: 'function',
                      function: {
                        name: toolCall.function?.name || '',
                        arguments: ''
                      }
                    };
                  }
                  currentToolCall = toolCalls[toolCall.index];
                }

                if (toolCall.function?.name) {
                  currentToolCall.function.name = toolCall.function.name;
                }

                if (toolCall.function?.arguments) {
                  currentToolCall.function.arguments += toolCall.function.arguments;
                }

                if (onChunk) {
                  onChunk({
                    type: 'tool_call',
                    toolCall: currentToolCall,
                    index: toolCall.index
                  });
                }
              }
            }

            // Track token usage
            if (parsed.usage) {
              totalTokens = parsed.usage.total_tokens || totalTokens;
            }
          }
        } catch (error) {
          logger.error('Error processing stream chunk:', error);
        }
      });

      response.data.on('error', (error) => {
        this.activeRequests.delete(requestId);
        if (onError) {
          onError(this.categorizeError(error));
        }
      });

      response.data.on('end', () => {
        this.activeRequests.delete(requestId);
      });

      // Handle abort
      if (signal) {
        signal.addEventListener('abort', () => {
          this.activeRequests.delete(requestId);
          response.data.destroy();
          if (onAbort) {
            onAbort({
              requestId,
              content,
              duration: Date.now() - startTime
            });
          }
        });
      }

      return requestId;

    } catch (error) {
      this.activeRequests.delete(requestId);
      const categorizedError = this.categorizeError(error);
      
      if (onError) {
        onError(categorizedError);
      } else {
        throw categorizedError;
      }
    }
  }

  // Abort an active request
  abortRequest(requestId) {
    const request = this.activeRequests.get(requestId);
    if (request) {
      request.response.data.destroy();
      this.activeRequests.delete(requestId);
      return true;
    }
    return false;
  }

  // Categorize errors for structured error handling
  categorizeError(error) {
    let errorType = 'network_error';
    let errorCode = 'unknown_error';
    let retryAfter = null;
    let details = {};

    if (error.response) {
      const status = error.response.status;
      const data = error.response.data;

      if (status === 429) {
        errorType = 'rate_limited';
        errorCode = 'rate_limit_exceeded';
        retryAfter = parseInt(error.response.headers['retry-after'] || '60');
        details = {
          limit: error.response.headers['x-ratelimit-limit'],
          remaining: error.response.headers['x-ratelimit-remaining'],
          reset: error.response.headers['x-ratelimit-reset']
        };
      } else if (status === 400) {
        errorType = 'model_error';
        errorCode = data.error?.code || 'invalid_request';
        details = data.error || {};
      } else if (status === 401) {
        errorType = 'model_error';
        errorCode = 'authentication_failed';
      } else if (status === 403) {
        errorType = 'policy_error';
        errorCode = 'forbidden';
        details = data.error || {};
      } else if (status >= 500) {
        errorType = 'network_error';
        errorCode = 'server_error';
      }
    } else if (error.code === 'ECONNABORTED' || error.message?.includes('abort')) {
      errorType = 'network_error';
      errorCode = 'request_aborted';
    } else if (error.code === 'ECONNREFUSED' || error.code === 'ENOTFOUND') {
      errorType = 'network_error';
      errorCode = 'connection_failed';
    }

    return {
      type: errorType,
      code: errorCode,
      message: error.message || 'An error occurred',
      retryAfter,
      details,
      originalError: error
    };
  }

  // Get available models
  async getAvailableModels() {
    try {
      const response = await axios.get(`${this.baseURL}/models`, {
        headers: {
          'Authorization': `Bearer ${this.apiKey}`
        }
      });

      return response.data.data.filter(model => 
        model.id.includes('claude') || 
        model.id.includes('gpt') || 
        model.id.includes('mistral')
      );
    } catch (error) {
      logger.error('Failed to fetch available models:', error);
      throw this.categorizeError(error);
    }
  }

  // Get model pricing information
  async getModelPricing(modelId) {
    try {
      const models = await this.getAvailableModels();
      const model = models.find(m => m.id === modelId);
      
      if (!model) {
        throw new Error(`Model ${modelId} not found`);
      }

      return {
        modelId: model.id,
        promptPrice: model.pricing?.prompt || 0,
        completionPrice: model.pricing?.completion || 0,
        currency: 'USD',
        per: 1000000 // per million tokens
      };
    } catch (error) {
      logger.error('Failed to get model pricing:', error);
      throw this.categorizeError(error);
    }
  }

  // Validate and prepare tools for OpenRouter format
  prepareTools(tools) {
    if (!tools || tools.length === 0) return [];

    return tools.map(tool => {
      // If tool is already in OpenAI format, use it directly
      if (tool.type === 'function' && tool.function) {
        return tool;
      }

      // Convert from simple format to OpenAI format
      return {
        type: 'function',
        function: {
          name: tool.name,
          description: tool.description,
          parameters: tool.parameters || {
            type: 'object',
            properties: {},
            required: []
          }
        }
      };
    });
  }

  // Create non-streaming chat completion (for modular chatbot system)
  async createChatCompletion(messages, options = {}) {
    const {
      model = 'anthropic/claude-3.5-sonnet',
      temperature = 0.7,
      tools = [],
      maxTokens = 4000
    } = options;

    try {
      const response = await axios({
        method: 'post',
        url: `${this.baseURL}/chat/completions`,
        headers: {
          'Authorization': `Bearer ${this.apiKey}`,
          'HTTP-Referer': process.env.APP_URL || 'https://clearvoice.ai',
          'X-Title': 'ClearVoice AI Chat',
          'Content-Type': 'application/json'
        },
        data: {
          model,
          messages,
          temperature,
          max_tokens: maxTokens,
          tools: tools.length > 0 ? this.prepareTools(tools) : undefined
        }
      });

      logger.info('[OpenRouter] Non-streaming completion created', {
        model,
        messageCount: messages.length,
        toolCount: tools.length,
        usage: response.data.usage
      });

      return response.data;
    } catch (error) {
      logger.error('[OpenRouter] Non-streaming completion failed', {
        model,
        error: error.message,
        status: error.response?.status,
        statusText: error.response?.statusText,
        responseData: error.response?.data,
        requestURL: error.config?.url,
        requestData: error.config?.data
      });
      throw this.categorizeError(error);
    }
  }
}

// Export singleton instance
export default new OpenRouterService();