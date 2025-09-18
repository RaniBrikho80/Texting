# Lojiq Backend - Complete Implementation Guide

## Overview

The Lojiq backend is a comprehensive, enterprise-grade AI chat system built for ClearVoice.AI. It provides real-time streaming responses, tool/function calling for lead generation, session management, and advanced features like message editing, branching, and memory systems.

## Architecture

### Core Components

1. **OpenRouter Integration** (`chatbot/services/OpenRouterService.js`)
   - Handles AI model API calls through OpenRouter
   - Supports streaming responses and function calling
   - Includes retry logic and rate limiting

2. **Chat Session Management** (`chatbot/services/ChatSessionService.js`)
   - Manages conversation sessions and message history
   - Supports message branching and editing
   - Tracks message states and metadata

3. **Tool Execution System** (`chatbot/services/ToolExecutor.js`)
   - Executes AI function calls for lead generation
   - Email validation, company lookup, account creation
   - Secure execution with user context

4. **Memory System** (`chatbot/services/MemoryService.js`)
   - Short-term and long-term conversation memory
   - Semantic search and context retrieval
   - Automatic memory extraction and caching

5. **Real-time Communication** (`chatbot/websocket-handlers/chat-handler.js`)
   - Socket.IO based WebSocket handler
   - Real-time streaming and state updates
   - Connection management and error handling

## Database Schema

### Core Tables

```sql
-- Chat sessions table
CREATE TABLE chat_sessions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES users(id),
    organization_id UUID REFERENCES organizations(id),
    title TEXT,
    metadata JSONB DEFAULT '{}',
    is_active BOOLEAN DEFAULT true,
    last_activity_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Messages table with advanced features
CREATE TABLE chat_messages (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    session_id UUID NOT NULL REFERENCES chat_sessions(id) ON DELETE CASCADE,
    parent_message_id UUID REFERENCES chat_messages(id),
    branch_id UUID DEFAULT gen_random_uuid(),
    role TEXT NOT NULL CHECK (role IN ('user', 'assistant', 'system', 'tool')),
    content TEXT NOT NULL,
    content_type TEXT DEFAULT 'text',
    tool_calls JSONB,
    tool_call_id TEXT,
    state TEXT DEFAULT 'done' CHECK (state IN ('queued', 'first_token', 'streaming', 'done', 'error', 'aborted')),
    completion_id TEXT,
    token_count INTEGER DEFAULT 0,
    first_token_time_ms INTEGER,
    generation_time_ms INTEGER,
    error_message TEXT,
    metadata JSONB DEFAULT '{}',
    file_metadata JSONB,
    edited_at TIMESTAMP WITH TIME ZONE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Memory storage
CREATE TABLE chat_memories (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES users(id),
    session_id UUID REFERENCES chat_sessions(id),
    content TEXT NOT NULL,
    memory_type TEXT NOT NULL CHECK (memory_type IN ('fact', 'preference', 'context', 'relationship')),
    importance_score FLOAT DEFAULT 0.5,
    embedding VECTOR(1536),
    metadata JSONB DEFAULT '{}',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);
```

## API Endpoints

### Chat Routes (`/api/v1/chat`)

```javascript
// Session management
POST   /api/v1/chat/sessions              - Create new chat session
GET    /api/v1/chat/sessions              - List user sessions
GET    /api/v1/chat/sessions/:id          - Get session details
PUT    /api/v1/chat/sessions/:id          - Update session
DELETE /api/v1/chat/sessions/:id          - Delete session
POST   /api/v1/chat/sessions/:id/end      - End session

// Message management
GET    /api/v1/chat/sessions/:id/messages - Get session messages
POST   /api/v1/chat/sessions/:id/messages - Send message (non-streaming)
PUT    /api/v1/chat/messages/:id          - Edit message
DELETE /api/v1/chat/messages/:id          - Delete message
POST   /api/v1/chat/messages/:id/regenerate - Regenerate message
POST   /api/v1/chat/messages/:id/branch   - Create branch from message

// Memory management
GET    /api/v1/chat/memories              - Get user memories
POST   /api/v1/chat/memories/search       - Search memories
DELETE /api/v1/chat/memories/:id          - Delete memory

// Analytics
GET    /api/v1/chat/analytics             - Get chat analytics
```

## Real-time WebSocket Events

### Client → Server Events

```javascript
// Connection and session
'create_session'     - Create new chat session
'send_message'       - Send message with streaming response
'end_session'        - End current session
'get_session_info'   - Get session information

// Message operations
'abort_generation'   - Abort current AI generation
'regenerate_message' - Regenerate specific message
'edit_message'       - Edit existing message

// Branching
'create_branch'      - Create new conversation branch
'switch_branch'      - Switch to different branch

// Memory
'load_memories'      - Load relevant memories
```

### Server → Client Events

```javascript
// Connection
'connected'          - Connection established
'error'              - Error occurred

// Session events
'session_started'    - Session created successfully
'session_ended'      - Session ended
'session_info'       - Session information

// Message events
'message_added'      - User message added
'message_edited'     - Message was edited
'message_state_update' - Message state changed

// Streaming events
'stream_chunk'       - Content chunk received
'stream_complete'    - Streaming finished
'generation_aborted' - Generation was aborted

// Tool execution
'tool_call'          - AI is calling a tool
'tool_execution_start' - Tool execution started
'tool_execution_complete' - Tool execution finished

// Advanced features
'branch_created'     - New branch created
'branch_switched'    - Switched to different branch
'memories_loaded'    - Memories loaded
'final_response_start' - Final response after tools
```

## Tool System

### Available Tools

1. **Email Validation**
   ```javascript
   {
     name: 'validate_email',
     description: 'Validate email address format and deliverability',
     parameters: {
       email: 'string' // Email to validate
     }
   }
   ```

2. **Company Lookup**
   ```javascript
   {
     name: 'lookup_company',
     description: 'Look up company information by domain or name',
     parameters: {
       domain: 'string',    // Company domain
       company_name: 'string' // Or company name
     }
   }
   ```

3. **Account Creation**
   ```javascript
   {
     name: 'create_account',
     description: 'Create new user account for lead generation',
     parameters: {
       email: 'string',
       company_name: 'string',
       first_name: 'string',
       last_name: 'string',
       phone: 'string'      // Optional
     }
   }
   ```

### Tool Execution Flow

1. AI decides to use a tool based on conversation context
2. Tool call is sent to client via WebSocket
3. Tool is executed server-side with user context
4. Tool result is saved as message and sent to client
5. AI processes tool result and provides final response

## Authentication & Authorization

### Anonymous Access
- Supports anonymous users for lead generation
- Creates temporary user records for session tracking
- Converts to full accounts when lead information is captured

### User Context
```javascript
// Authenticated user
{
  id: 'uuid',
  email: 'user@example.com',
  organization_id: 'uuid',
  permissions: ['chat:read', 'chat:write'],
  is_admin: false
}

// Anonymous user
{
  id: null,
  isAnonymous: true,
  sessionData: { /* temporary data */ }
}
```

## Configuration

### Environment Variables

```bash
# OpenRouter API
OPENROUTER_API_KEY=your_api_key_here
OPENROUTER_API_URL=https://openrouter.ai/api/v1

# Default AI Model Settings
DEFAULT_AI_MODEL=anthropic/claude-3.5-sonnet
DEFAULT_TEMPERATURE=0.7
DEFAULT_MAX_TOKENS=4000

# WebSocket Configuration
SOCKET_IO_CORS_ORIGIN=http://localhost:3000
SOCKET_IO_PATH=/socket.io

# Rate Limiting
CHAT_RATE_LIMIT_WINDOW=900000  # 15 minutes
CHAT_RATE_LIMIT_MAX=100        # requests per window

# Memory System
MEMORY_EMBEDDING_MODEL=text-embedding-3-small
MEMORY_MAX_RESULTS=10
MEMORY_SIMILARITY_THRESHOLD=0.7
```

### Industry Templates

```javascript
// config/industryTemplates.js
export const industryTemplates = {
  real_estate: {
    systemPrompt: "You are a helpful real estate assistant...",
    tools: ['validate_email', 'lookup_company', 'create_account'],
    model: 'anthropic/claude-3.5-sonnet',
    temperature: 0.7
  },
  // ... other industries
};
```

## Advanced Features

### Message States
- `queued`: Message is waiting to be processed
- `first_token`: First token received from AI
- `streaming`: AI is actively generating response
- `done`: Generation completed successfully
- `error`: Error occurred during generation
- `aborted`: Generation was manually aborted

### Message Branching
- Create alternative conversation paths
- Switch between different branches
- Compare different AI responses
- Useful for A/B testing and exploration

### Memory System
- **Short-term**: Recent conversation context
- **Long-term**: Important facts, preferences, relationships
- **Semantic search**: Find relevant memories by meaning
- **Auto-extraction**: Automatically identify important information

### Rich Content Support
- Text formatting and markdown
- File attachments and metadata
- Structured data and JSON responses
- Custom content types

### Error Handling
- Comprehensive error taxonomy
- Graceful degradation
- Retry logic with exponential backoff
- User-friendly error messages

## Security Features

### Rate Limiting
- Per-user and per-IP rate limits
- Configurable windows and thresholds
- Redis-based distributed limiting

### Input Validation
- Sanitize all user inputs
- Validate message content and metadata
- Check file uploads and attachments

### Access Control
- Organization-based isolation
- Permission-based feature access
- Admin vs. user capabilities

### Abuse Prevention
- Content filtering and moderation
- Spam detection and prevention
- Suspicious activity monitoring

## Monitoring & Observability

### Metrics Collection
```javascript
// Automatic metrics collection
- Message processing time
- Token usage and costs
- Error rates and types
- User engagement patterns
- Tool execution statistics
```

### Logging
```javascript
// Structured logging with context
{
  level: 'info',
  timestamp: '2025-01-15T10:30:00Z',
  service: 'chat-service',
  operation: 'send_message',
  user_id: 'uuid',
  session_id: 'uuid',
  duration_ms: 1250,
  tokens_used: 450,
  model: 'anthropic/claude-3.5-sonnet'
}
```

### Health Checks
- Service availability monitoring
- Database connection health
- External API status (OpenRouter)
- WebSocket connection status

## Performance Optimization

### Caching Strategy
- Session and message caching
- Memory search result caching
- Tool result caching
- Configuration caching

### Database Optimization
- Proper indexing on frequently queried columns
- Connection pooling and management
- Query optimization and monitoring
- Automated cleanup of old data

### Streaming Optimization
- Efficient token streaming
- Connection state management
- Memory usage optimization
- Graceful error recovery

## Deployment

### Docker Configuration
```dockerfile
FROM node:18-alpine
WORKDIR /app
COPY package*.json ./
RUN npm ci --only=production
COPY . .
EXPOSE 8080
CMD ["npm", "start"]
```

### Environment Setup
1. Install dependencies: `npm install`
2. Set up environment variables
3. Run database migrations
4. Start the server: `npm start`

### Production Considerations
- Use process managers (PM2, Docker)
- Set up load balancing
- Configure SSL/TLS termination
- Monitor resource usage
- Set up backup and recovery

## Integration Points

### Frontend Integration
- Socket.IO client connection
- Real-time event handling
- State management integration
- Error boundary implementation

### External Services
- OpenRouter AI API
- Email validation services
- Company data providers
- Analytics platforms

### Webhook Support
- Session events
- Message events
- Tool execution events
- Error notifications

## Testing

### Unit Tests
- Service method testing
- Tool execution testing
- Validation logic testing
- Error handling testing

### Integration Tests
- API endpoint testing
- WebSocket event testing
- Database integration testing
- External service mocking

### Performance Tests
- Load testing with simulated users
- Streaming performance testing
- Memory usage profiling
- Database query performance

## Troubleshooting

### Common Issues

1. **WebSocket Connection Failures**
   - Check CORS configuration
   - Verify Socket.IO path settings
   - Monitor connection limits

2. **OpenRouter API Errors**
   - Validate API key configuration
   - Check rate limiting status
   - Monitor usage quotas

3. **Database Performance**
   - Review query execution plans
   - Check index usage
   - Monitor connection pool

4. **Memory System Issues**
   - Verify embedding model availability
   - Check vector database connectivity
   - Monitor memory usage patterns

### Debug Mode
```bash
# Enable debug logging
DEBUG=chat:* npm start

# Or for specific components
DEBUG=chat:websocket,chat:openrouter npm start
```

### Health Check Endpoints
```bash
# Check service health
GET /health

# Check detailed status
GET /health/detailed

# Check external dependencies
GET /health/dependencies
```

## Future Enhancements

### Planned Features
- Multi-modal support (images, audio)
- Advanced analytics dashboard
- A/B testing framework
- Custom tool development SDK
- Advanced security features

### Extensibility Points
- Plugin system for custom tools
- Custom model provider support
- Webhook system expansion
- Advanced monitoring integration

This comprehensive implementation provides a solid foundation for enterprise-grade AI chat functionality with room for future expansion and customization.