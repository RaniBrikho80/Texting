# Transcript Analytics System - Architecture Documentation

## Overview

The Transcript Analytics System enables organizations to access, analyze, and derive insights from call transcripts generated during Ultravox voice AI conversations. This system has been designed with a **webhook-based storage architecture** that automatically captures transcripts when calls end, providing efficient access to transcript data through the analytics dashboard.

## Key Architecture Correction

**⚠️ Important**: The initial implementation incorrectly assumed transcript retrieval should be done via Ultravox API calls. However, **Ultravox API does not provide methods to retrieve transcripts**. Instead, Ultravox uses a webhook-based approach where transcript data is pushed to our system when calls end.

### Correct Data Flow:
1. **Call Ends** → Ultravox fires `call.ended` webhook
2. **Webhook Processing** → Transcript data extracted and stored in database
3. **Analytics Access** → Frontend retrieves transcripts from database
4. **Fallback Support** → API fallback available for legacy calls

## Database Schema

### Calls Table Enhancement

The `calls` table has been enhanced with a `transcript` column to store call transcripts:

```sql
-- Migration 045: Add transcript column to calls table
ALTER TABLE calls ADD COLUMN transcript TEXT;

-- Create GIN index for full-text search capabilities
CREATE INDEX IF NOT EXISTS idx_calls_transcript_gin 
ON calls USING gin(to_tsvector('english', transcript));

-- Add comment for documentation
COMMENT ON COLUMN calls.transcript IS 'Full transcript of the call conversation, stored when Ultravox webhook fires';
```

### Schema Details:
- **Column**: `transcript` 
- **Type**: `TEXT` (nullable)
- **Index**: GIN index for full-text search using PostgreSQL's `to_tsvector`
- **Source**: Populated automatically via Ultravox webhooks
- **Scope**: Organization-scoped for security

## System Components

### 1. Webhook Infrastructure (`index.js`)

**Ultravox Call-Ended Webhook**: `/api/v1/webhooks/ultravox/call-ended`

The existing webhook has been enhanced to store transcripts:

```javascript
// Location: index.js lines 6181-6257
// Enhanced webhook processing with transcript storage

// 1. Extract transcript from webhook payload
const transcript = details.summary || details.shortSummary || '';

// 2. Validate transcript content
if (!transcript || transcript.length <= 50) {
    return res.sendStatus(200); // Skip short/empty transcripts
}

// 3. Store transcript asynchronously (non-blocking)
setImmediate(async () => {
    // Retry mechanism for race conditions
    // Dual lookup strategy: Twilio SID primary, Ultravox ID fallback
    // Comprehensive error handling and logging
});
```

**Key Features**:
- **Non-blocking storage** using `setImmediate()` 
- **Retry logic** (3 attempts) for race condition handling
- **Dual lookup strategy** for robust call record identification
- **Comprehensive error handling** with detailed logging
- **Organization-scoped security** validation

### 2. Analytics Service (`CallTranscriptService.js`)

**Updated Architecture**: Database-first with API fallback

```javascript
async getCallTranscript(callId, organizationId) {
    // 1. Primary: Read from database transcript column
    if (callRecord.transcript) {
        return { transcript: callRecord.transcript, source: 'database' };
    }
    
    // 2. Fallback: Try Ultravox API for legacy calls
    if (callRecord.ultravox_call_id) {
        const apiData = await getUltravoxCallDetails(callRecord.ultravox_call_id);
        return { transcript: apiData.summary, source: 'ultravox_api_fallback' };
    }
    
    // 3. No transcript available
    return { transcript: null, error: 'No transcript available' };
}
```

**Enhanced Features**:
- **Database-first approach** for optimal performance
- **PostgreSQL full-text search** using GIN indexes
- **Smart fallback system** for legacy call support
- **Detailed source tracking** (database vs API)
- **Organization-scoped security** for all operations

### 3. API Endpoints (`transcript-routes.js`)

**Available Endpoints**:
- `GET /api/v1/analytics/transcripts/:callId` - Get specific call transcript
- `GET /api/v1/analytics/transcripts/` - Get paginated transcript list
- `GET /api/v1/analytics/transcripts/search` - Search transcripts by content
- `GET /api/v1/analytics/transcripts/analytics` - Get transcript analytics

**Organization Security**: All endpoints require organization-scoped authentication via `X-Organization-ID` header.

## Data Flow Architecture

### Webhook-Based Storage Flow

```mermaid
sequenceDiagram
    participant UV as Ultravox
    participant WH as Webhook Endpoint
    participant DB as Database
    participant API as Analytics API
    participant FE as Frontend

    UV->>WH: call.ended webhook (transcript data)
    WH->>WH: Extract transcript + metadata
    WH->>WH: Validate transcript length > 50
    WH-->>DB: Store transcript (async, non-blocking)
    WH->>UV: 200 OK (acknowledge webhook)
    
    FE->>API: Request transcript analytics
    API->>DB: Query calls.transcript column
    DB->>API: Return transcript data
    API->>FE: Transcript analytics response
```

### Fallback Support Flow

```mermaid
sequenceDiagram
    participant FE as Frontend
    participant API as Analytics API
    participant DB as Database
    participant UV as Ultravox API

    FE->>API: Request specific transcript
    API->>DB: Query calls.transcript
    
    alt Transcript in Database
        DB->>API: Return stored transcript
        API->>FE: Database transcript (fast)
    else No Database Transcript
        API->>UV: Fallback API call
        UV->>API: Legacy transcript data
        API->>FE: API transcript (slower)
    end
```

## Performance Optimizations

### 1. Database Storage Benefits
- **Elimination of API Rate Limits**: No dependency on Ultravox API rate limits
- **Instant Access**: Direct database queries vs external API calls
- **Full-Text Search**: PostgreSQL GIN indexes enable fast content searching
- **Pagination Support**: Efficient large dataset handling
- **Organization Isolation**: Security built into database queries

### 2. Webhook Processing
- **Non-blocking Storage**: `setImmediate()` prevents webhook delays
- **Retry Logic**: 3-attempt strategy handles race conditions
- **Error Resilience**: Storage failures don't break webhook processing
- **Comprehensive Logging**: Detailed success/failure tracking

### 3. Search Capabilities
- **PostgreSQL Full-Text Search**: `to_tsvector` and `plainto_tsquery`
- **Relevance Scoring**: Advanced ranking algorithms
- **Context Extraction**: Smart snippet generation around matches
- **Multi-source Search**: Database transcripts + API fallback

## Security Implementation

### Organization Scoping
All transcript operations are organization-scoped:

```javascript
// Database queries always include organization_id filter
.eq('organization_id', organizationId)

// Webhook processing validates organization context
const current_organization_id = organization_id; // From webhook metadata
```

### Access Control
- **Authentication**: JWT token validation required
- **Authorization**: Organization membership verification
- **Data Isolation**: Cross-organization data leakage prevention
- **Audit Logging**: Comprehensive access tracking

## API Response Formats

### Transcript Data Structure
```json
{
  "call_id": "306630",
  "ultravox_call_id": "73707f7f-75a6-4e46-a955-ef5515a77dd5",
  "call_metadata": {
    "created_at": "2025-08-01T18:55:12.313Z",
    "duration": 120,
    "to_number": "+15551234567",
    "status": "completed",
    "call_sid": "CAafa7a8a21bc1c7ebafa3ef1d9abf193c"
  },
  "transcript": "Full conversation transcript text...",
  "summary": "AI-generated call summary",
  "has_transcript": true,
  "transcript_length": 1250,
  "source": "database" // or "ultravox_api_fallback"
}
```

### Analytics Response Structure
```json
{
  "summary": {
    "total_calls_with_transcripts": 1358,
    "calls_with_stored_transcripts": 1200,
    "transcript_availability_rate": 95.2,
    "database_transcript_rate": 88.4,
    "avg_call_duration": 95
  },
  "campaign_metrics": {
    "total_campaign_transcripts": 800,
    "successful_campaign_transcripts": 650,
    "campaign_success_rate": 81.3
  },
  "quality_indicators": {
    "calls_with_analysis": 1100,
    "avg_confidence_score": 78,
    "disposition_breakdown": { "completed": 1000, "transferred": 200 }
  }
}
```

## Error Handling & Resilience

### Webhook Processing Errors
- **Storage Failures**: Logged as non-blocking alerts, don't break webhook
- **Race Conditions**: Retry mechanism with exponential backoff
- **Missing Call Records**: Graceful handling with detailed logging
- **Organization Validation**: Required before any transcript storage

### Service Layer Errors
- **Database Unavailable**: Graceful fallback to API calls
- **API Rate Limits**: Cached responses and intelligent retry logic
- **Missing Transcripts**: Clear error messaging with alternative suggestions
- **Permission Errors**: Detailed access denied responses

## Monitoring & Observability

### Webhook Monitoring
```javascript
// Detailed logging for webhook processing
console.log(`[TranscriptStorage] ✅ Successfully stored transcript via Twilio SID`);
console.log(`[TranscriptStorage] ⚠️ Could not find call record after 3 attempts`);
console.log(`[TranscriptStorage] 🚨 TRANSCRIPT STORAGE ALERT: Failed to store transcript`);
```

### Analytics Monitoring
- **Performance Metrics**: Query timing and response sizes
- **Source Tracking**: Database vs API usage statistics
- **Error Rates**: Failure tracking for proactive maintenance
- **Usage Analytics**: Feature adoption and user behavior

## Future Enhancements

### Short-term Improvements
1. **Real-time Updates**: WebSocket support for live transcript streaming
2. **Advanced Search**: Semantic search using vector embeddings
3. **Transcript Summarization**: AI-powered conversation summaries
4. **Export Features**: CSV/PDF export capabilities

### Long-term Roadmap
1. **Multi-language Support**: Transcript analysis in multiple languages
2. **Sentiment Analysis**: Emotion and tone detection in conversations
3. **Topic Modeling**: Automatic categorization of conversation themes
4. **Predictive Analytics**: Success probability scoring based on transcript patterns

## Integration Points

### Frontend Integration
- **Dashboard Components**: Transcript analytics widgets
- **Search Interface**: Real-time transcript search functionality
- **Export Features**: Bulk transcript download capabilities
- **Performance Indicators**: Real-time availability metrics

### Third-party Integrations
- **CRM Systems**: Transcript data export to customer management systems
- **Business Intelligence**: Integration with reporting and analytics platforms
- **Compliance Tools**: Automated compliance checking and reporting
- **Quality Assurance**: Call quality scoring and agent training insights

## Deployment Notes

### Database Migration
- **Migration**: `045_add_transcript_to_calls.sql` ✅ Applied
- **Index Creation**: GIN index for full-text search ✅ Created
- **Backward Compatibility**: Existing calls remain functional ✅ Verified

### Environment Requirements
- **Supabase Service Role**: Required for webhook transcript storage
- **Organization Context**: Webhook metadata must include organization_id
- **Logging Configuration**: DISABLE_WEBHOOK_DEBUG_LOGS controls verbosity

### Performance Considerations
- **Transcript Size**: TEXT column supports large transcript storage
- **Search Performance**: GIN index enables sub-second full-text searches
- **Concurrent Access**: Database connection pooling handles multiple requests
- **Memory Usage**: Streaming responses prevent memory exhaustion

---

**Last Updated**: 2025-09-09
**Architecture Version**: 2.0 (Webhook-based)
**Status**: ✅ Production Ready