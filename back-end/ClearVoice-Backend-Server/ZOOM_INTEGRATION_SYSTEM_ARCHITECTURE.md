# Multi-Tenant Zoom API Integration System Architecture

## Executive Summary

This document outlines a comprehensive database schema and system architecture for integrating Zoom Phone API and Team Chat API into the existing multi-tenant ClearVoice telephony platform. The system provides secure credential management, call transfer routing to Zoom channels/queues, and rich call context transmission while maintaining seamless integration with existing transfer workflows, PhoneBookService, and CallTranscriptService.

## System Overview

### Core Requirements Met
- ✅ Multi-tenant Zoom credentials storage with encryption
- ✅ Zoom channel/queue transfer routing
- ✅ Rich call context transmission (caller info, conversation summary, urgency, value, AI notes)
- ✅ Integration with existing transfer system and PhoneBookService
- ✅ Organization-scoped access controls and security

### Key Integration Points
- **Transfer System**: Extends existing [`TransferQueue`](src/domains/telephony/services/transfers.js:85) with Zoom routing
- **PhoneBookService**: Leverages [`resolveTransferTarget()`](src/domains/telephony/services/PhoneBookService.js:612) for Zoom contact lookup
- **CallTranscriptService**: Uses [`getCallTranscript()`](src/domains/analytics/services/CallTranscriptService.js:30) for context enrichment
- **Organization Middleware**: Integrates with [`requireOrganization`](src/shared/middleware/organization.js:13) security patterns

---

## Database Schema Design

### 1. Zoom Credentials Storage (Encrypted)

```sql
-- Secure storage for organization Zoom API credentials
CREATE TABLE zoom_credentials (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    
    -- Zoom OAuth/API credentials (encrypted)
    zoom_account_id VARCHAR(255), -- Zoom Account ID
    zoom_client_id VARCHAR(255), -- OAuth Client ID  
    zoom_client_secret TEXT, -- Encrypted OAuth Client Secret
    zoom_secret_token TEXT, -- Encrypted Secret Token for webhooks
    zoom_access_token TEXT, -- Encrypted OAuth Access Token
    zoom_refresh_token TEXT, -- Encrypted OAuth Refresh Token
    
    -- Token management
    token_expires_at TIMESTAMP WITH TIME ZONE,
    last_token_refresh TIMESTAMP WITH TIME ZONE,
    refresh_attempts INTEGER DEFAULT 0,
    
    -- Configuration and status
    api_enabled BOOLEAN DEFAULT true,
    phone_api_enabled BOOLEAN DEFAULT false,
    team_chat_api_enabled BOOLEAN DEFAULT false,
    webhook_url VARCHAR(500), -- Webhook endpoint for this org
    webhook_verification_token TEXT, -- Encrypted webhook verification
    
    -- Audit and metadata
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    created_by UUID REFERENCES users(id),
    last_verified_at TIMESTAMP WITH TIME ZONE,
    verification_status VARCHAR(50) DEFAULT 'pending', -- pending, verified, failed, expired
    error_details JSONB,
    
    -- Ensure one credential set per organization
    UNIQUE(organization_id)
);

-- Indexes for performance and security
CREATE INDEX idx_zoom_credentials_org ON zoom_credentials(organization_id);
CREATE INDEX idx_zoom_credentials_status ON zoom_credentials(verification_status, api_enabled);
```

### 2. Zoom Channel/Queue Mapping

```sql
-- Maps internal transfer targets to Zoom channels/queues
CREATE TABLE zoom_transfer_channels (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    
    -- Channel identification
    channel_name VARCHAR(255) NOT NULL, -- e.g., "intake", "sales", "support"
    channel_display_name VARCHAR(255), -- User-friendly name
    zoom_channel_id VARCHAR(255), -- Zoom Team Chat channel ID
    zoom_channel_type VARCHAR(50) DEFAULT 'team_chat', -- team_chat, call_queue, phone_queue
    
    -- Routing configuration
    is_default_channel BOOLEAN DEFAULT false,
    priority INTEGER DEFAULT 5, -- 1-10, higher = higher priority
    transfer_mode VARCHAR(50) DEFAULT 'team_chat', -- team_chat, phone_call, hybrid
    
    -- Phone queue specific (if using Zoom Phone call queues)
    zoom_call_queue_id VARCHAR(255), -- Zoom Phone call queue ID
    queue_max_wait_time INTEGER DEFAULT 300, -- Max wait time in seconds
    queue_overflow_action VARCHAR(50) DEFAULT 'voicemail', -- voicemail, transfer, hangup
    
    -- Business rules
    business_hours_only BOOLEAN DEFAULT false,
    available_days INTEGER[] DEFAULT '{1,2,3,4,5}', -- Days of week (1=Monday)
    available_time_start TIME,
    available_time_end TIME,
    timezone VARCHAR(100) DEFAULT 'America/New_York',
    
    -- Integration with existing systems
    phone_book_category_id UUID REFERENCES phone_book_categories(id),
    receptionist_config_id UUID REFERENCES receptionist_configs(id),
    
    -- Metadata and status
    is_active BOOLEAN DEFAULT true,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    created_by UUID REFERENCES users(id),
    metadata JSONB DEFAULT '{}',
    
    -- Ensure unique channel names per organization
    UNIQUE(organization_id, channel_name)
);

-- Indexes
CREATE INDEX idx_zoom_channels_org ON zoom_transfer_channels(organization_id);
CREATE INDEX idx_zoom_channels_active ON zoom_transfer_channels(organization_id, is_active);
CREATE INDEX idx_zoom_channels_default ON zoom_transfer_channels(organization_id, is_default_channel) WHERE is_default_channel = true;
CREATE INDEX idx_zoom_channels_priority ON zoom_transfer_channels(organization_id, priority DESC);
```

### 3. Call Context and Transfer Tracking

```sql
-- Enhanced call context for Zoom transfers
CREATE TABLE zoom_call_transfers (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    
    -- Call identification and linking
    call_sid VARCHAR(255) NOT NULL, -- Links to calls.call_sid
    twilio_call_sid VARCHAR(255), -- Original Twilio call SID
    ultravox_call_id VARCHAR(255), -- Ultravox call ID if available
    
    -- Zoom transfer details
    zoom_channel_id UUID REFERENCES zoom_transfer_channels(id),
    zoom_target_type VARCHAR(50), -- team_chat, call_queue, direct_message
    zoom_target_id VARCHAR(255), -- Zoom channel/queue/user ID
    zoom_message_id VARCHAR(255), -- Message ID in Zoom chat (if applicable)
    
    -- Rich call context payload
    call_context JSONB NOT NULL DEFAULT '{}', -- See Call Context Schema below
    
    -- Transfer status and timing
    transfer_status VARCHAR(50) DEFAULT 'initiated', -- initiated, sent, delivered, acknowledged, failed
    initiated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    sent_at TIMESTAMP WITH TIME ZONE,
    delivered_at TIMESTAMP WITH TIME ZONE,
    acknowledged_at TIMESTAMP WITH TIME ZONE,
    completed_at TIMESTAMP WITH TIME ZONE,
    
    -- Response and follow-up
    zoom_response_message_id VARCHAR(255), -- Response message from Zoom user
    follow_up_required BOOLEAN DEFAULT false,
    follow_up_deadline TIMESTAMP WITH TIME ZONE,
    
    -- Analytics and performance
    response_time_seconds INTEGER, -- Time to first response
    resolution_time_seconds INTEGER, -- Time to resolution
    satisfaction_rating INTEGER, -- 1-5 if collected
    
    -- Error handling
    error_count INTEGER DEFAULT 0,
    last_error_message TEXT,
    last_error_at TIMESTAMP WITH TIME ZONE,
    retry_count INTEGER DEFAULT 0,
    max_retries INTEGER DEFAULT 3,
    
    -- Audit trail
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    created_by UUID REFERENCES users(id),
    
    -- Foreign key constraints
    FOREIGN KEY (organization_id, call_sid) REFERENCES calls(organization_id, call_sid)
);

-- Indexes for performance
CREATE INDEX idx_zoom_transfers_org_call ON zoom_call_transfers(organization_id, call_sid);
CREATE INDEX idx_zoom_transfers_status ON zoom_call_transfers(transfer_status, initiated_at);
CREATE INDEX idx_zoom_transfers_channel ON zoom_call_transfers(zoom_channel_id, initiated_at);
CREATE INDEX idx_zoom_transfers_follow_up ON zoom_call_transfers(organization_id, follow_up_required, follow_up_deadline) WHERE follow_up_required = true;
```

### 4. Call Context Schema (JSONB Structure)

The `call_context` JSONB field contains rich call information:

```json
{
  "caller_info": {
    "phone_number": "+15551234567",
    "caller_name": "John Smith",
    "caller_id_name": "SMITH JOHN",
    "caller_location": {
      "city": "Detroit",
      "state": "MI",
      "country": "US"
    },
    "is_known_contact": true,
    "contact_history_count": 3,
    "last_contact_date": "2024-09-10T14:30:00Z"
  },
  "conversation_analysis": {
    "summary": "Customer calling about auto accident claim, needs to speak with intake specialist",
    "urgency_level": "high", // low, medium, high, critical
    "estimated_value": 25000, // Estimated monetary value
    "confidence_score": 0.87, // AI confidence in analysis
    "key_topics": ["auto accident", "injury claim", "legal consultation"],
    "sentiment": "concerned", // positive, neutral, concerned, frustrated, angry
    "language": "en",
    "call_duration_seconds": 180
  },
  "ai_generated_notes": {
    "caller_intent": "Seeking legal representation for recent auto accident with injuries",
    "relevant_details": [
      "Accident occurred 3 days ago",
      "Multiple injuries including back pain",
      "Other driver ran red light",
      "Police report filed"
    ],
    "recommended_action": "Priority intake routing - potential high-value case",
    "suggested_department": "intake",
    "follow_up_required": true,
    "next_steps": "Schedule intake appointment within 24 hours"
  },
  "phone_book_context": {
    "matched_entry": {
      "id": "uuid",
      "name": "Intake Team",
      "department": "Legal Intake",
      "match_confidence": 0.92,
      "match_type": "ai_powered"
    },
    "search_query": "intake team auto accident",
    "fallback_used": false
  },
  "transfer_history": {
    "previous_transfers": [
      {
        "timestamp": "2024-09-15T14:25:00Z",
        "target_type": "softphone",
        "target_id": "agent@example.com",
        "result": "no_answer",
        "wait_time_seconds": 30
      }
    ],
    "total_transfer_attempts": 1,
    "escalation_level": 1
  },
  "technical_metadata": {
    "call_recording_url": "https://...",
    "transcript_available": true,
    "ai_agent_id": "uuid",
    "receptionist_config_id": "uuid",
    "original_twilio_call_sid": "CA123...",
    "call_start_time": "2024-09-15T14:22:00Z",
    "call_source": "inbound", // inbound, outbound, campaign
    "call_classification": "human" // human, voicemail, machine
  }
}
```

### 5. Zoom Channel Members and Permissions

```sql
-- Maps Zoom channel members and their availability status
CREATE TABLE zoom_channel_members (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    zoom_channel_id UUID NOT NULL REFERENCES zoom_transfer_channels(id) ON DELETE CASCADE,
    
    -- Member identification
    zoom_user_id VARCHAR(255) NOT NULL, -- Zoom user ID
    zoom_user_email VARCHAR(255), -- Zoom user email
    user_display_name VARCHAR(255), -- Display name in Zoom
    
    -- Internal user mapping (if applicable)
    internal_user_id UUID REFERENCES users(id), -- Link to internal user if exists
    phone_book_entry_id UUID REFERENCES phone_book_entries(id), -- Link to phone book
    
    -- Availability and status
    is_active BOOLEAN DEFAULT true,
    availability_status VARCHAR(50) DEFAULT 'available', -- available, busy, away, offline
    last_seen_at TIMESTAMP WITH TIME ZONE,
    response_time_avg_minutes INTEGER, -- Average response time
    
    -- Role and permissions in channel
    member_role VARCHAR(50) DEFAULT 'member', -- admin, moderator, member
    can_receive_transfers BOOLEAN DEFAULT true,
    priority_level INTEGER DEFAULT 5, -- 1-10 for routing priority
    max_concurrent_transfers INTEGER DEFAULT 3,
    
    -- Performance metrics
    total_transfers_received INTEGER DEFAULT 0,
    successful_transfers INTEGER DEFAULT 0,
    average_resolution_time_minutes INTEGER,
    
    -- Metadata
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    member_since TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    metadata JSONB DEFAULT '{}',
    
    -- Unique constraint
    UNIQUE(zoom_channel_id, zoom_user_id)
);

-- Indexes
CREATE INDEX idx_zoom_members_org_channel ON zoom_channel_members(organization_id, zoom_channel_id);
CREATE INDEX idx_zoom_members_active ON zoom_channel_members(zoom_channel_id, is_active, availability_status);
CREATE INDEX idx_zoom_members_priority ON zoom_channel_members(zoom_channel_id, priority_level DESC, can_receive_transfers) WHERE can_receive_transfers = true;
```

### 6. Zoom Transfer Templates and Rules

```sql
-- Predefined transfer templates and routing rules
CREATE TABLE zoom_transfer_templates (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    
    -- Template identification
    template_name VARCHAR(255) NOT NULL,
    template_type VARCHAR(50) NOT NULL, -- routing_rule, message_template, context_template
    
    -- Routing rules (when template_type = 'routing_rule')
    conditions JSONB, -- Conditions for applying this template
    target_channel_id UUID REFERENCES zoom_transfer_channels(id),
    priority_score INTEGER DEFAULT 5,
    
    -- Message templates (when template_type = 'message_template')
    message_template TEXT, -- Template with variables: {{caller_name}}, {{summary}}, etc.
    message_format VARCHAR(50) DEFAULT 'markdown', -- markdown, plain, rich
    
    -- Context templates (when template_type = 'context_template')
    context_fields JSONB, -- Which fields to include in context
    
    -- Business logic
    business_hours_only BOOLEAN DEFAULT false,
    minimum_urgency_level VARCHAR(20), -- low, medium, high, critical
    minimum_estimated_value INTEGER, -- Minimum value threshold
    
    -- Status and metadata
    is_active BOOLEAN DEFAULT true,
    is_default BOOLEAN DEFAULT false,
    usage_count INTEGER DEFAULT 0,
    last_used_at TIMESTAMP WITH TIME ZONE,
    
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    created_by UUID REFERENCES users(id),
    metadata JSONB DEFAULT '{}',
    
    UNIQUE(organization_id, template_name)
);

-- Indexes
CREATE INDEX idx_zoom_templates_org_type ON zoom_transfer_templates(organization_id, template_type);
CREATE INDEX idx_zoom_templates_active ON zoom_transfer_templates(organization_id, is_active);
CREATE INDEX idx_zoom_templates_default ON zoom_transfer_templates(organization_id, is_default) WHERE is_default = true;
```

### 7. Zoom Transfer Analytics and Logs

```sql
-- Comprehensive analytics and audit logging for Zoom transfers
CREATE TABLE zoom_transfer_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    zoom_transfer_id UUID REFERENCES zoom_call_transfers(id) ON DELETE CASCADE,
    
    -- Event details
    event_type VARCHAR(50) NOT NULL, -- transfer_initiated, message_sent, response_received, etc.
    event_timestamp TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    
    -- Zoom API interaction details
    zoom_api_endpoint VARCHAR(255), -- Which Zoom API was called
    zoom_request_id VARCHAR(255), -- Zoom's request tracking ID
    zoom_response_code INTEGER, -- HTTP response code
    zoom_response_time_ms INTEGER, -- Response time
    
    -- Event payload and context
    event_data JSONB, -- Full event data
    error_details JSONB, -- Error information if applicable
    
    -- User and automation context
    triggered_by VARCHAR(50), -- user, system, automation, webhook
    user_id UUID REFERENCES users(id), -- If triggered by user action
    
    -- Performance tracking
    processing_time_ms INTEGER,
    retry_attempt INTEGER DEFAULT 0,
    
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Indexes for analytics
CREATE INDEX idx_zoom_logs_org_event ON zoom_transfer_logs(organization_id, event_type, event_timestamp);
CREATE INDEX idx_zoom_logs_transfer ON zoom_transfer_logs(zoom_transfer_id, event_timestamp);
CREATE INDEX idx_zoom_logs_performance ON zoom_transfer_logs(organization_id, zoom_response_time_ms, event_timestamp);
```

### 8. Zoom Webhook Events Storage

```sql
-- Store and process Zoom webhook events
CREATE TABLE zoom_webhook_events (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    
    -- Webhook event details
    zoom_event_id VARCHAR(255), -- Zoom's event ID
    event_type VARCHAR(100) NOT NULL, -- chat_message.sent, channel.created, etc.
    event_timestamp TIMESTAMP WITH TIME ZONE NOT NULL,
    
    -- Source information
    zoom_account_id VARCHAR(255),
    zoom_user_id VARCHAR(255),
    zoom_channel_id VARCHAR(255),
    
    -- Event payload
    event_payload JSONB NOT NULL, -- Full webhook payload
    
    -- Processing status
    processing_status VARCHAR(50) DEFAULT 'pending', -- pending, processed, failed, ignored
    processed_at TIMESTAMP WITH TIME ZONE,
    processing_error TEXT,
    processing_attempts INTEGER DEFAULT 0,
    
    -- Related transfer context
    related_transfer_id UUID REFERENCES zoom_call_transfers(id),
    related_call_sid VARCHAR(255),
    
    -- Deduplication
    webhook_signature VARCHAR(255), -- For verification
    received_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    
    -- Ensure event uniqueness
    UNIQUE(organization_id, zoom_event_id)
);

-- Indexes
CREATE INDEX idx_zoom_webhooks_org_type ON zoom_webhook_events(organization_id, event_type, event_timestamp);
CREATE INDEX idx_zoom_webhooks_processing ON zoom_webhook_events(processing_status, received_at);
CREATE INDEX idx_zoom_webhooks_transfer ON zoom_webhook_events(related_transfer_id) WHERE related_transfer_id IS NOT NULL;
```

---

## Service Architecture Design

### Architecture Overview

```mermaid
graph TB
    subgraph "API Layer"
        ZoomAPI[Zoom API Endpoints]
        TransferAPI[Transfer API]
        PhoneBookAPI[Phone Book API]
    end
    
    subgraph "Service Layer"
        ZoomService[ZoomIntegrationService]
        ZoomCredService[ZoomCredentialService]
        ZoomTransferService[ZoomTransferService]
        TransferService[TransferService]
        PhoneBookService[PhoneBookService]
        TranscriptService[CallTranscriptService]
    end
    
    subgraph "Integration Layer"
        ZoomTransferQueue[ZoomTransferQueue]
        ContextEnricher[CallContextEnricher]
        RouteResolver[ZoomRouteResolver]
    end
    
    subgraph "Data Layer"
        ZoomCreds[(zoom_credentials)]
        ZoomChannels[(zoom_transfer_channels)]
        ZoomTransfers[(zoom_call_transfers)]
        ZoomLogs[(zoom_transfer_logs)]
        Calls[(calls)]
        PhoneBook[(phone_book_entries)]
    end
    
    subgraph "External Systems"
        ZoomPhoneAPI[Zoom Phone API]
        ZoomChatAPI[Zoom Team Chat API]
        ZoomWebhooks[Zoom Webhooks]
    end
    
    ZoomAPI --> ZoomService
    ZoomService --> ZoomCredService
    ZoomService --> ZoomTransferService
    
    TransferService --> ZoomTransferQueue
    ZoomTransferQueue --> RouteResolver
    RouteResolver --> ContextEnricher
    ContextEnricher --> PhoneBookService
    ContextEnricher --> TranscriptService
    
    ZoomTransferService --> ZoomPhoneAPI
    ZoomTransferService --> ZoomChatAPI
    ZoomWebhooks --> ZoomService
    
    ZoomCredService --> ZoomCreds
    ZoomTransferService --> ZoomChannels
    ZoomTransferService --> ZoomTransfers
    ZoomService --> ZoomLogs
```

### Core Service Components

#### 1. ZoomIntegrationService (Main Orchestrator)

**Location**: `src/domains/telephony/services/ZoomIntegrationService.js`

**Responsibilities**:
- Orchestrates all Zoom API interactions
- Manages OAuth token lifecycle
- Handles webhook event processing
- Coordinates with existing transfer system

**Key Methods**:
```javascript
class ZoomIntegrationService {
    async validateCredentials(organizationId)
    async refreshAccessToken(organizationId) 
    async processWebhookEvent(event, organizationId)
    async getAvailableChannels(organizationId)
    async testConnection(organizationId)
}
```

#### 2. ZoomCredentialService (Security & Authentication)

**Location**: `src/domains/telephony/services/ZoomCredentialService.js`

**Responsibilities**:
- Secure credential storage and retrieval
- OAuth token management and refresh
- Encryption/decryption of sensitive data
- Credential validation and testing

**Key Methods**:
```javascript
class ZoomCredentialService {
    async storeCredentials(organizationId, credentials)
    async getCredentials(organizationId)
    async encryptCredential(value)
    async decryptCredential(encryptedValue)
    async validateAndRefreshToken(organizationId)
}
```

#### 3. ZoomTransferService (Transfer Logic)

**Location**: `src/domains/telephony/services/ZoomTransferService.js`

**Responsibilities**:
- Execute call transfers to Zoom channels
- Generate rich call context messages
- Handle transfer status updates
- Integrate with existing transfer queue

**Key Methods**:
```javascript
class ZoomTransferService {
    async transferToZoomChannel(callId, channelName, organizationId)
    async sendCallContextMessage(transferId)
    async updateTransferStatus(transferId, status)
    async getChannelAvailability(channelId, organizationId)
}
```

#### 4. ZoomRouteResolver (Intelligent Routing)

**Location**: `src/domains/telephony/services/ZoomRouteResolver.js`

**Responsibilities**:
- Resolve transfer targets using AI and business rules
- Integrate with PhoneBookService for contact resolution
- Apply routing templates and fallback logic
- Handle business hours and availability

**Key Methods**:
```javascript
class ZoomRouteResolver {
    async resolveTransferTarget(query, callContext, organizationId)
    async applyRoutingRules(callContext, organizationId)
    async findBestAvailableChannel(requirements, organizationId)
    async getFallbackChannel(organizationId)
}
```

### Integration Points

#### Integration with TransferService

**File**: [`src/domains/telephony/services/transfers.js`](src/domains/telephony/services/transfers.js:2896)

**Enhancement**: Extend `_processTransferRequest()` method to support Zoom transfers:

```javascript
// In _processTransferRequest method
if (request.transferMode === 'zoom_channel') {
    const zoomResult = await this.zoomTransferService.transferToZoomChannel(
        request.callSid,
        request.zoomChannelName,
        request.organization_id
    );
    return zoomResult;
}
```

#### Integration with PhoneBookService

**File**: [`src/domains/telephony/services/PhoneBookService.js`](src/domains/telephony/services/PhoneBookService.js:612)

**Enhancement**: Extend `resolveTransferTarget()` to include Zoom channels:

```javascript
// In resolveTransferTarget method
const zoomChannelResult = await this.zoomRouteResolver.resolveTransferTarget(
    query, 
    callContext, 
    organizationId
);

if (zoomChannelResult) {
    return {
        transferMode: 'zoom_channel',
        zoomChannelId: zoomChannelResult.channelId,
        ...zoomChannelResult
    };
}
```

---

## API Endpoint Structure

### Zoom Credentials Management

```javascript
// POST /api/v1/organizations/:orgId/zoom/credentials
// PUT /api/v1/organizations/:orgId/zoom/credentials  
// GET /api/v1/organizations/:orgId/zoom/credentials/status
// DELETE /api/v1/organizations/:orgId/zoom/credentials
// POST /api/v1/organizations/:orgId/zoom/credentials/test
// POST /api/v1/organizations/:orgId/zoom/credentials/refresh
```

### Zoom Channel Management

```javascript
// GET /api/v1/organizations/:orgId/zoom/channels
// POST /api/v1/organizations/:orgId/zoom/channels
// PUT /api/v1/organizations/:orgId/zoom/channels/:channelId
// DELETE /api/v1/organizations/:orgId/zoom/channels/:channelId
// GET /api/v1/organizations/:orgId/zoom/channels/:channelId/members
// POST /api/v1/organizations/:orgId/zoom/channels/:channelId/test
```

### Zoom Transfer Operations

```javascript
// POST /api/v1/organizations/:orgId/zoom/transfers
// GET /api/v1/organizations/:orgId/zoom/transfers/:transferId
// PUT /api/v1/organizations/:orgId/zoom/transfers/:transferId/status
// GET /api/v1/organizations/:orgId/zoom/transfers/analytics
// POST /api/v1/zoom/webhooks/:orgId
```

---

## Security Considerations

### 1. Credential Security
- **Encryption**: All sensitive Zoom credentials encrypted using AES-256
- **Key Management**: Encryption keys stored separately from database
- **Access Control**: Organization-scoped access with RBAC integration
- **Audit Trail**: All credential access logged

### 2. API Security
- **Authentication**: JWT token validation via existing middleware
- **Authorization**: Organization membership and permission validation
- **Rate Limiting**: Prevent API abuse and Zoom rate limit violations
- **Input Validation**: Strict validation of all inputs

### 3. Data Privacy
- **PII Protection**: Call context sanitized before Zoom transmission
- **Retention Policies**: Configurable data retention for compliance
- **Cross-Tenant Isolation**: Strict organization boundaries
- **Webhook Verification**: Verify Zoom webhook signatures

---

## Data Flow Architecture

### Call Transfer to Zoom Flow

```mermaid
sequenceDiagram
    participant Caller
    participant AIAgent as AI Agent
    participant TransferSvc as TransferService
    participant ZoomResolver as ZoomRouteResolver  
    participant PhoneBook as PhoneBookService
    participant ZoomSvc as ZoomTransferService
    participant ZoomAPI as Zoom Team Chat API
    participant ZoomChannel as Zoom Channel
    
    Caller->>AIAgent: "Transfer me to intake team"
    AIAgent->>TransferSvc: initiateTransfer(callId, "intake team")
    TransferSvc->>ZoomResolver: resolveTransferTarget("intake team")
    ZoomResolver->>PhoneBook: resolveTransferTarget("intake team")
    PhoneBook-->>ZoomResolver: Contact info + Zoom channel mapping
    ZoomResolver-->>TransferSvc: Zoom channel details
    
    TransferSvc->>ZoomSvc: transferToZoomChannel(callId, channelId)
    ZoomSvc->>ZoomSvc: buildCallContext(callId)
    ZoomSvc->>ZoomAPI: POST /chat/channels/{channelId}/messages
    ZoomAPI-->>ZoomSvc: Message sent confirmation
    ZoomSvc-->>TransferSvc: Transfer initiated
    
    ZoomSvc->>ZoomChannel: Rich context message with call details
    ZoomChannel->>ZoomChannel: Team member acknowledges
    ZoomChannel-->>ZoomSvc: Webhook: message acknowledged
    ZoomSvc->>TransferSvc: updateTransferStatus("acknowledged")
```

### Call Context Message Format

The system sends rich context messages to Zoom channels in this format:

```markdown
🔄 **INCOMING CALL TRANSFER**

**Caller Information**
📞 **Phone**: +1 (555) 123-4567
👤 **Name**: John Smith  
📍 **Location**: Detroit, MI
🕐 **Call Duration**: 3m 15s

**Call Summary** 
🎯 **Intent**: Auto accident legal consultation
⚡ **Urgency**: HIGH
💰 **Estimated Value**: $25,000
🤖 **AI Confidence**: 87%

**Key Details**
• Accident occurred 3 days ago on I-75
• Multiple injuries including back pain  
• Other driver ran red light
• Police report filed (#2024-098765)
• Seeking immediate legal representation

**AI Analysis**
📝 **Recommendation**: Priority intake routing - potential high-value case
🎯 **Suggested Action**: Schedule intake appointment within 24 hours
📊 **Sentiment**: Concerned but cooperative

**Transfer Context**
🔄 **Previous Attempts**: 1 (softphone - no answer)
📈 **Escalation Level**: 1
⏱️ **Queue Time**: 45 seconds

**Actions**
[Accept Transfer] [Request Callback] [Send to Voicemail] [Escalate]

---
*Call ID: CA123abc456def* | *Transfer ID: #ZT789*
```

---

## Integration Specifications

### 1. Transfer System Integration

**Enhanced [`TransferQueue`](src/domains/telephony/services/transfers.js:85) class:**

```javascript
// Add Zoom transfer support to existing queue
class TransferQueue {
    async processZoomTransfer(transferRequest, organizationId) {
        const zoomChannel = await this.zoomRouteResolver.resolveTransferTarget(
            transferRequest.query,
            transferRequest.callContext,
            organizationId
        );
        
        if (zoomChannel) {
            return await this.zoomTransferService.transferToZoomChannel(
                transferRequest.callSid,
                zoomChannel.id,
                organizationId
            );
        }
        
        // Fallback to existing transfer logic
        return await this._processTransferRequest(transferRequest);
    }
}
```

### 2. PhoneBookService Integration

**Enhanced [`resolveTransferTarget()`](src/domains/telephony/services/PhoneBookService.js:612) method:**

```javascript
async resolveTransferTarget(query, organizationId, receptionistId) {
    // Existing phone book resolution logic...
    
    // NEW: Check for Zoom channel mapping
    const zoomChannel = await this.zoomRouteResolver.findZoomChannel(
        query, 
        organizationId, 
        receptionistId
    );
    
    if (zoomChannel) {
        return {
            transferMode: 'zoom_channel',
            zoomChannelId: zoomChannel.id,
            channelName: zoomChannel.channel_name,
            ...this._formatZoomChannelForTransfer(zoomChannel)
        };
    }
    
    // Continue with existing logic...
}
```

### 3. CallTranscriptService Integration  

**Enhanced call context generation using [`getCallTranscript()`](src/domains/analytics/services/CallTranscriptService.js:30):**

```javascript
// In ZoomTransferService
async buildCallContext(callId, organizationId) {
    const transcript = await this.callTranscriptService.getCallTranscript(
        callId, 
        organizationId
    );
    
    const aiAnalysis = await this.analyzeCallForZoom(transcript.transcript);
    
    return {
        caller_info: this.extractCallerInfo(callId),
        conversation_analysis: {
            summary: aiAnalysis.summary,
            urgency_level: aiAnalysis.urgency,
            estimated_value: aiAnalysis.estimatedValue,
            key_topics: aiAnalysis.topics,
            sentiment: aiAnalysis.sentiment
        },
        ai_generated_notes: aiAnalysis.notes,
        // ... rest of context
    };
}
```

---

## Security Implementation

### 1. Encryption Strategy

```javascript
// ZoomCredentialService encryption
import crypto from 'crypto';

class ZoomCredentialService {
    constructor() {
        this.algorithm = 'aes-256-gcm';
        this.keyDerivationRounds = 100000;
    }
    
    async encryptCredential(value) {
        const salt = crypto.randomBytes(16);
        const key = crypto.pbkdf2Sync(
            process.env.ZOOM_ENCRYPTION_KEY, 
            salt, 
            this.keyDerivationRounds, 
            32, 
            'sha256'
        );
        
        const iv = crypto.randomBytes(16);
        const cipher = crypto.createCipher(this.algorithm, key);
        cipher.setAAD(salt);
        
        let encrypted = cipher.update(value, 'utf8', 'hex');
        encrypted += cipher.final('hex');
        
        const authTag = cipher.getAuthTag();
        
        return {
            encrypted,
            salt: salt.toString('hex'),
            iv: iv.toString('hex'),
            authTag: authTag.toString('hex')
        };
    }
}
```

### 2. Access Control Matrix

| Role | Credentials | Channels | Transfers | Analytics |
|------|-------------|----------|-----------|-----------|
| **Organization Admin** | Full CRUD | Full CRUD | Full Access | Full Access |
| **Manager** | Read/Test | CRUD | Full Access | Read Access |
| **Agent** | None | Read | Own Transfers | Own Analytics |
| **Viewer** | None | Read | Read Only | Read Only |

### 3. API Security Headers

```javascript
// Enhanced middleware for Zoom endpoints
export const requireZoomAccess = async (req, res, next) => {
    // Existing organization validation
    await requireOrganization(req, res, async () => {
        // Check Zoom credentials exist and are valid
        const credentials = await zoomCredentialService.getCredentials(
            req.organization.id
        );
        
        if (!credentials || credentials.verification_status !== 'verified') {
            return res.status(428).json({
                error: 'Zoom integration not configured',
                code: 'ZOOM_NOT_CONFIGURED'
            });
        }
        
        req.zoomCredentials = credentials;
        next();
    });
};
```

---

## Fallback and Error Handling

### 1. Transfer Fallback Chain

```mermaid
graph TD
    A[Transfer Request] --> B{Zoom Available?}
    B -->|Yes| C[Zoom Channel Transfer]
    B -->|No| D[Phone Book Lookup]
    C --> E{Transfer Successful?}
    E -->|Yes| F[Success - Monitor in Zoom]
    E -->|No| D
    D --> G{Contact Found?}
    G -->|Yes| H[Softphone Transfer]
    G -->|No| I[Default Voicemail]
    H --> J{Agent Available?}
    J -->|Yes| K[Transfer Complete]
    J -->|No| I
```

### 2. Error Recovery Strategies

1. **API Failures**: Automatic retry with exponential backoff
2. **Token Expiry**: Transparent token refresh
3. **Channel Unavailable**: Fallback to alternative channels or phone
4. **Webhook Failures**: Queue for retry processing
5. **Context Generation Failures**: Send basic transfer info

---

## Performance and Scalability

### 1. Caching Strategy
- **Channel Status**: Cache availability for 30 seconds
- **Credential Validation**: Cache validation status for 5 minutes
- **Routing Rules**: Cache active rules for organization
- **Member Status**: Cache Zoom user availability

### 2. Database Optimizations
- **Partitioning**: Partition large logs by organization_id and date
- **Indexing**: Comprehensive indexes for all query patterns
- **Archival**: Archive old transfer logs to reduce table size
- **Connection Pooling**: Dedicated pool for Zoom API operations

### 3. API Rate Limiting
- **Zoom API Limits**: Respect Zoom's rate limits per organization
- **Internal Limits**: Prevent abuse of Zoom integration
- **Queue Management**: Batch operations when possible
- **Circuit Breaker**: Disable integration on repeated failures

---

## Monitoring and Analytics

### 1. Key Metrics
- **Transfer Success Rate**: Zoom vs traditional transfers
- **Response Time**: Average time to Zoom channel acknowledgment  
- **Channel Utilization**: Usage patterns by channel/team
- **Error Rates**: API failures and resolution times
- **Cost Analysis**: Zoom API usage costs

### 2. Alerting Rules
- **Credential Expiry**: Alert 7 days before token expiration
- **API Failures**: Alert on >5% failure rate in 1 hour
- **Response Delays**: Alert if average response time >2 minutes
- **Channel Unavailable**: Alert if default channels offline

---

## Implementation Priority

### Phase 1: Core Infrastructure (Week 1-2)
1. Database schema implementation
2. ZoomCredentialService with encryption
3. Basic API endpoints for credential management
4. Webhook receiver infrastructure

### Phase 2: Transfer Integration (Week 3-4) 
1. ZoomTransferService implementation
2. Integration with existing TransferQueue
3. Basic channel routing
4. Error handling and fallbacks

### Phase 3: Advanced Features (Week 5-6)
1. AI-powered routing with PhoneBookService integration
2. Rich call context generation
3. Advanced templates and rules
4. Analytics and monitoring

### Phase 4: Production Readiness (Week 7-8)
1. Comprehensive testing and validation
2. Performance optimization
3. Security audit and penetration testing
4. Documentation and training materials

This architecture provides a robust, secure, and scalable foundation for Zoom integration while maintaining seamless compatibility with your existing sophisticated telephony system.