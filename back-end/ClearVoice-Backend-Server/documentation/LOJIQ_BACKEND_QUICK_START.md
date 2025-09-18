# Lojiq Backend Quick Start Guide

## Prerequisites

- Node.js 18+ installed
- PostgreSQL database (via Supabase)
- OpenRouter API key
- pnpm package manager installed
- Redis (optional, for production)

## Quick Setup

### 1. Environment Configuration

Ensure your `.env` file has these required variables:

```bash
# Required - Core Services
OPENROUTER_API_KEY=sk-or-v1-xxxxx
SUPABASE_URL=https://xxxxx.supabase.co
SUPABASE_SERVICE_KEY=eyJxxxxx
DATABASE_URL=postgresql://user:pass@host:5432/dbname

# Optional but recommended
REDIS_URL=redis://localhost:6379
OPENAI_API_KEY=sk-xxxxx  # For embeddings
APP_URL=http://localhost:6000
PORT=6000  # Server runs on port 6000
```

### 2. Install Dependencies

```bash
# Using pnpm (required)
pnpm install
```

### 3. Run Database Migrations

The chat system uses the existing Supabase database. Run these migrations to add chat-specific tables:

```bash
# Option 1: Using psql directly
psql $DATABASE_URL -f migrations/add_chat_system_tables.sql
psql $DATABASE_URL -f migrations/add_chat_system_enhancements.sql

# Option 2: Using Supabase dashboard
# Go to SQL Editor in Supabase dashboard and run the migration files
```

### 4. Verify Route Integration

The chat routes are automatically mounted in `index.js`. No manual changes needed - they're included via:
- Chat routes: `/api/v1/chat/*`
- WebSocket handlers: Integrated with existing Socket.IO setup

### 5. Start the Server

```bash
# Start the server (runs on port 6000)
pnpm start

# The server will display:
# [Server] ClearVoice Backend Server listening on port 6000
# [Server] Access locally at http://localhost:6000
```

## API Integration

### Testing Connection

```bash
# Health check
curl http://localhost:6000/api/v1/chat/health

# Expected response:
{
  "status": "healthy",
  "version": "1.0.0",
  "timestamp": "2025-01-28T12:00:00.000Z"
}
```

### Authentication

All chat endpoints use the existing ClearVoice authentication:
- Pass the auth token in the `Authorization` header
- Organization context is automatically handled by middleware

### Create a Chat Session

```bash
curl -X POST http://localhost:6000/api/v1/chat/sessions \
  -H "Authorization: Bearer YOUR_AUTH_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "metadata": {
      "title": "Customer Onboarding Chat",
      "model": "anthropic/claude-3-opus-20240229",
      "purpose": "lead_qualification"
    }
  }'
```

## WebSocket Connection

### JavaScript Example

```javascript
import io from 'socket.io-client';

// Connect to the ClearVoice server
const socket = io('http://localhost:6000', {
  auth: {
    token: 'YOUR_AUTH_TOKEN'
  }
});

// Handle connection
socket.on('connect', () => {
  console.log('Connected to chat server');
  
  // Join a chat session
  socket.emit('join', { sessionId: 'SESSION_ID' });
});

// Send a message for lead qualification
socket.emit('chat:message', {
  sessionId: 'SESSION_ID',
  content: 'Hi, I want to learn more about your AI calling platform',
  metadata: {
    streaming: true,
    context: 'lead_qualification'
  }
});

// Handle streaming responses
socket.on('stream:token', (data) => {
  process.stdout.write(data.content);
});
```

## Database Integration

The chat system integrates seamlessly with the existing Supabase database:

### Key Tables Added

1. **chat_sessions** - Stores conversation sessions
2. **chat_messages** - Stores individual messages
3. **chat_memory** - Stores conversation memory and context
4. **lead_profiles** - Stores extracted lead information

### Data Collection During Conversations

The system automatically extracts and stores:
- Company information
- Use case details
- Budget indicators
- Timeline expectations
- Contact information
- Industry vertical
- Team size
- Current pain points

### Query Lead Data

```javascript
// Get lead profile data
const { data: leadProfile } = await supabase
  .from('lead_profiles')
  .select('*')
  .eq('session_id', sessionId)
  .single();

// Get conversation insights
const { data: insights } = await supabase
  .from('chat_analysis')
  .select('*')
  .eq('session_id', sessionId);
```

## Tool Integration for Lead Qualification

The chat system includes specialized tools for lead qualification:

### 1. Email Validation
Automatically validates and stores email addresses provided during conversation.

### 2. Company Lookup
Enriches company data when prospects mention their organization.

### 3. Lead Scoring
Automatically scores leads based on conversation signals.

### 4. CRM Integration
Creates leads in the ClearVoice CRM system.

## Monitoring & Analytics

### Session Metrics

Track conversation performance:

```javascript
// Get session analytics
const { data: metrics } = await supabase
  .from('chat_metrics')
  .select('*')
  .eq('session_id', sessionId);

// Metrics include:
// - conversation_duration
// - messages_exchanged
// - lead_score
// - qualification_status
// - data_points_collected
```

### Lead Quality Indicators

The system tracks:
- Engagement level (response time, message length)
- Information depth (number of questions answered)
- Intent signals (specific product interest)
- Qualification criteria met

## Production Deployment

### 1. Environment Variables

```bash
# Production settings
NODE_ENV=production
PORT=6000
REDIS_URL=redis://your-redis-instance:6379
SENTRY_DSN=your-sentry-dsn
```

### 2. Process Management

```bash
# Using PM2
pm2 start index.js --name clearvoice-backend
pm2 save
pm2 startup
```

### 3. Monitoring

- Check logs: `pm2 logs clearvoice-backend`
- Monitor metrics: Built-in OpenTelemetry integration
- Track conversions: Lead qualification dashboard

## Troubleshooting

### Common Issues

1. **Port 6000 already in use**
   ```bash
   # Find process using port 6000
   lsof -i :6000
   # Kill the process or use a different port
   ```

2. **Database connection issues**
   - Verify DATABASE_URL is correct
   - Check Supabase project is active
   - Ensure migrations were run successfully

3. **WebSocket connection fails**
   - Check CORS settings allow your frontend domain
   - Verify authentication token is valid
   - Ensure Socket.IO client version matches server

### Debug Mode

Enable detailed logging:

```bash
DEBUG=chat:*,clearvoice:* pnpm start
```

## Next Steps

1. Set up the frontend using the FRONTEND_CHAT_IMPLEMENTATION_PROMPT.md
2. Configure lead qualification rules for your use case
3. Integrate with your CRM/sales tools
4. Set up analytics dashboards
5. Train your team on conversation insights

For the frontend implementation focused on lead generation and data collection, see the dedicated frontend prompt guide.