# ClearVoice AI Receptionist - Complete Voicemail Feature Documentation

## Table of Contents
1. [Overview and Quick Start](#overview-and-quick-start)
2. [Voicemail Toggle Configuration](#voicemail-toggle-configuration)
3. [Organization Setup and Management](#organization-setup-and-management)
4. [Receptionist Configuration](#receptionist-configuration)
5. [API Reference](#api-reference)
6. [Technical Architecture](#technical-architecture)
7. [Troubleshooting Guide](#troubleshooting-guide)
8. [Integration Examples](#integration-examples)
9. [Testing and Verification](#testing-and-verification)

---

## Overview and Quick Start

### What is the Voicemail Feature?

The ClearVoice voicemail feature provides a comprehensive voicemail system for AI receptionists, allowing callers to leave messages when the AI cannot handle their request or when specifically directed to voicemail. The system includes:

- **AI-driven voicemail detection and routing**
- **Automatic transcription via Deepgram**
- **Real-time notification system**
- **Dedicated voicemail number provisioning**
- **Organization-scoped configuration**
- **Integration with Ultravox AI tools**

### Key Features

✅ **Toggle Control** - Enable/disable voicemail per organization and receptionist  
✅ **Dedicated Numbers** - Automatic provisioning of dedicated voicemail phone numbers  
✅ **Smart Transcription** - Deepgram-powered transcription with confidence scoring  
✅ **Rich Notifications** - Multi-channel notifications (in-app, email, SMS) for voicemail events  
✅ **Audio Storage** - Secure recording storage with Twilio integration  
✅ **Search & Filter** - Full-text search across transcriptions with advanced filtering  
✅ **Dashboard Integration** - Summary statistics and analytics for voicemail activity  

### Quick Setup Checklist

1. **Enable voicemail** during organization creation or via admin settings
2. **Configure receptionist** with voicemail preferences and greeting
3. **Test the system** by calling the provisioned voicemail number
4. **Verify notifications** are working in the dashboard
5. **Train users** on voicemail management interface

---

## Voicemail Toggle Configuration

### The Core Toggle: `receptionist_configs.voicemail_enabled`

The voicemail system is controlled by the [`receptionist_configs.voicemail_enabled`](src/domains/telephony/services/VoicemailService.js:400) boolean field. This single toggle controls:

1. **Tool Availability** - Whether the [`transferToVoicemail`](src/domains/telephony/services/ultravox.js:181) tool is available to the AI
2. **Prompt Generation** - How the AI receptionist prompt is constructed
3. **TwiML Behavior** - How incoming calls to voicemail numbers are handled
4. **API Responses** - What voicemail-related APIs return

### How the Toggle Affects System Behavior

#### When Voicemail is ENABLED (`voicemail_enabled = true`)

```sql
-- Receptionist config with voicemail enabled
UPDATE receptionist_configs SET
  voicemail_enabled = true,
  voicemail_number = '+15551234567',
  voicemail_greeting = 'Please leave your message...',
  voicemail_max_duration = 180
WHERE organization_id = 'your-org-id';
```

**System Effects:**
- ✅ [`transferToVoicemail`](src/domains/telephony/services/ultravox.js:181) tool available in Ultravox
- ✅ Voicemail guidance included in AI prompts
- ✅ TwiML endpoints accept and process voicemail calls
- ✅ Dedicated voicemail number responds to calls
- ✅ Recording and transcription pipeline active
- ✅ Voicemail notifications sent to organization members

#### When Voicemail is DISABLED (`voicemail_enabled = false`)

```sql
-- Receptionist config with voicemail disabled
UPDATE receptionist_configs SET
  voicemail_enabled = false,
  voicemail_number = NULL,
  voicemail_greeting = NULL
WHERE organization_id = 'your-org-id';
```

**System Effects:**
- ❌ [`transferToVoicemail`](src/domains/telephony/services/ultravox.js:181) tool NOT available in Ultravox
- ❌ Alternative contact methods emphasized in AI prompts
- ❌ TwiML endpoints return "not available" message
- ❌ No dedicated voicemail number active
- ❌ No recording or transcription processing
- ❌ No voicemail notifications generated

### Toggle Configuration Methods

#### Method 1: During Organization Creation

```javascript
// Enable voicemail during organization setup
const organization = await organizationService.createOrganization({
  name: 'My Business',
  type: 'business',
  industry: 'technology'
}, {
  enableVoicemail: true,  // ← Toggle enabled here
  voicemailAreaCode: '555'
});
```

#### Method 2: Via Voicemail Settings API

```javascript
// Enable voicemail for existing organization
const response = await fetch('/api/v1/voicemails/settings', {
  method: 'PATCH',
  headers: {
    'Content-Type': 'application/json',
    'Authorization': 'Bearer your-token'
  },
  body: JSON.stringify({
    enabled: true,  // ← Toggle enabled here
    greeting_message: 'Please leave your message after the tone...',
    max_recording_duration: 180
  })
});
```

#### Method 3: Direct Database Update

```sql
-- Enable voicemail via database function
SELECT provision_voicemail_number('org-id', '+15551234567');

-- Or manual update
UPDATE receptionist_configs 
SET voicemail_enabled = true,
    voicemail_number = '+15551234567',
    voicemail_greeting = 'Please leave your message...'
WHERE organization_id = 'your-org-id';
```

---

## Organization Setup and Management

### Automatic Voicemail Provisioning

When an organization is created with voicemail enabled, the system automatically:

1. **Searches for available phone numbers** in the specified area code
2. **Purchases a dedicated number** from Twilio if needed
3. **Configures TwiML webhooks** to route calls to voicemail endpoints
4. **Updates database records** across multiple tables
5. **Creates receptionist configurations** with voicemail settings

### Organization-Level Configuration

#### Database Schema

The [`organizations`](migrations/032_create_voicemail_system.sql:75) table contains:

```sql
-- Organization voicemail columns
ALTER TABLE organizations
ADD COLUMN default_voicemail_number VARCHAR(20) UNIQUE,
ADD COLUMN voicemail_settings JSONB DEFAULT '{}';
```

**Fields:**
- `default_voicemail_number` - The dedicated phone number for organization voicemails
- `voicemail_settings` - JSON configuration for advanced voicemail preferences

#### Voicemail Settings Structure

```json
{
  "provisioned_at": "2025-09-01T19:14:05.896Z",
  "area_code_preference": "555",
  "notification_preferences": {
    "email_enabled": true,
    "sms_enabled": false,
    "in_app_enabled": true
  },
  "retention_policy": {
    "days_to_keep": 90,
    "auto_archive": true
  },
  "transcription_settings": {
    "auto_transcribe": true,
    "language": "en-US",
    "confidence_threshold": 0.7
  }
}
```

### Organization Management Functions

#### Get Voicemail Configuration

```javascript
// Get organization's voicemail setup
const config = await getOrganizationVoicemailConfig(organizationId);

// Returns:
{
  "success": true,
  "organization_id": "org-id",
  "default_voicemail_number": "+15551234567",
  "voicemail_settings": {...},
  "receptionist_configs": [...],
  "has_voicemail": true
}
```

#### Enable Voicemail for Existing Organization

```javascript
// Enable voicemail for organization that doesn't have it
const result = await organizationService.enableVoicemailForOrganization(
  organizationId,
  adminUserId,
  '555' // preferred area code
);

// Returns:
{
  "success": true,
  "voicemail_number": "+15551234567",
  "webhook_configured": true,
  "action": "provisioned"
}
```

---

## Receptionist Configuration

### Receptionist-Level Voicemail Settings

The [`receptionist_configs`](migrations/032_create_voicemail_system.sql:68) table contains voicemail-specific columns:

```sql
-- Receptionist voicemail columns
ALTER TABLE receptionist_configs
ADD COLUMN voicemail_enabled BOOLEAN DEFAULT false,
ADD COLUMN voicemail_number VARCHAR(20),
ADD COLUMN voicemail_greeting TEXT DEFAULT 'Please leave your message...',
ADD COLUMN voicemail_max_duration INTEGER DEFAULT 180; -- 3 minutes
```

### Configuration Priority

The system uses a hierarchy to determine voicemail settings:

1. **Receptionist-specific settings** (highest priority)
2. **Organization default settings** (fallback)
3. **System defaults** (final fallback)

```javascript
// Voicemail settings resolution in VoicemailService
async getVoicemailSettings(organizationId) {
  // Try to get receptionist-specific settings first
  const { data, error } = await this.supabaseClient
    .from('receptionist_configs')
    .select('voicemail_enabled, voicemail_number, voicemail_greeting, voicemail_max_duration')
    .eq('organization_id', organizationId)
    .eq('voicemail_enabled', true)  // ← Only enabled configs
    .single();

  if (error && error.code === 'PGRST116') {
    // No enabled settings found, return defaults
    return this.getDefaultVoicemailSettings();
  }

  return data;
}
```

### Receptionist Prompt Integration

The [`AdvancedReceptionistPromptGenerator.js`](src/domains/agents/services/AdvancedReceptionistPromptGenerator.js:130) integrates voicemail configuration into AI prompts:

```javascript
// Voicemail configuration affects prompt generation
async getVoicemailConfiguration(organization_id) {
  const { data: configs, error } = await supabase
    .from('receptionist_configs')
    .select('voicemail_enabled, voicemail_number, voicemail_greeting')
    .eq('organization_id', organization_id)
    .eq('voicemail_enabled', true);  // ← Toggle check

  if (error || !configs || configs.length === 0) {
    return { enabled: false };  // ← Disabled state
  }

  return {
    enabled: true,             // ← Enabled state
    number: configs[0].voicemail_number,
    greeting: configs[0].voicemail_greeting
  };
}
```

### Prompt Content Changes Based on Toggle

#### When Voicemail is ENABLED

```text
VOICEMAIL TRANSFER CAPABILITY:
You have access to a professional voicemail system through the transferToVoicemail tool.

WHEN TO USE VOICEMAIL:
• Caller explicitly requests to leave a message
• After business hours when staff unavailable  
• All specialists busy and caller prefers detailed message over waiting
• Complex inquiry that requires research or consultation

HOW TO TRANSFER TO VOICEMAIL:
1. Acknowledge: "I'd be happy to connect you to our voicemail system."
2. Explain: "You'll be able to leave a detailed message..."
3. Collect Context: Get name, callback number, brief inquiry description
4. Transfer: Use transferToVoicemail tool with reason and caller_context
5. Confirm: "I'm connecting you now. Please leave your message after the tone."
```

#### When Voicemail is DISABLED

```text
ALTERNATIVE CONTACT OPTIONS:
Since voicemail is not available, focus on:
• Scheduling callbacks during business hours
• Providing general information that might help
• Taking detailed messages for callback
• Offering alternative contact methods (email, website)
```

---

## API Reference

### Voicemail Management APIs

#### Get Voicemail Settings
```http
GET /api/v1/voicemails/settings
Authorization: Bearer {token}
```

**Response:**
```json
{
  "success": true,
  "data": {
    "voicemail_enabled": true,
    "voicemail_number": "+15551234567",
    "voicemail_greeting": "Please leave your message...",
    "voicemail_max_duration": 180
  }
}
```

#### Update Voicemail Settings
```http
PATCH /api/v1/voicemails/settings
Authorization: Bearer {token}
Content-Type: application/json

{
  "enabled": true,
  "greeting_message": "Please leave your message after the tone...",
  "max_recording_duration": 180
}
```

**Response:**
```json
{
  "success": true,
  "data": {
    "voicemail_enabled": true,
    "voicemail_greeting": "Please leave your message after the tone...",
    "voicemail_max_duration": 180,
    "updated_at": "2025-09-01T19:14:05.896Z"
  },
  "message": "Voicemail settings updated successfully"
}
```

#### List Voicemails
```http
GET /api/v1/voicemails?status=new&page=1&limit=20
Authorization: Bearer {token}
```

**Query Parameters:**
- `status` - Filter by status (new, listened, archived)
- `priority` - Filter by priority (low, normal, high, urgent)
- `startDate` - Filter from date (ISO8601)
- `endDate` - Filter to date (ISO8601)
- `callerNumber` - Filter by caller phone number
- `searchTerm` - Search in transcription, caller name, or phone number
- `page` - Page number (default: 1)
- `limit` - Results per page (default: 20, max: 100)
- `sortBy` - Sort field (created_at, updated_at, priority, caller_name)
- `sortOrder` - Sort direction (asc, desc)

**Response:**
```json
{
  "success": true,
  "data": [
    {
      "id": "vm-12345",
      "organization_id": "org-12345",
      "caller_phone_number": "+15551234567",
      "caller_name": "John Doe",
      "voicemail_number": "+15559876543",
      "recording_url": "https://recordings.twilio.com/...",
      "recording_duration": 45,
      "transcription": "Hello, this is John calling about...",
      "transcription_confidence": 0.95,
      "transcription_status": "completed",
      "status": "new",
      "priority": "normal",
      "created_at": "2025-09-01T19:14:05.896Z",
      "metadata": {},
      "tags": []
    }
  ],
  "pagination": {
    "page": 1,
    "limit": 20,
    "total": 45,
    "totalPages": 3
  }
}
```

#### Get Specific Voicemail
```http
GET /api/v1/voicemails/{id}
Authorization: Bearer {token}
```

#### Mark Voicemail as Listened
```http
PATCH /api/v1/voicemails/{id}/listened
Authorization: Bearer {token}
```

#### Archive Voicemail
```http
DELETE /api/v1/voicemails/{id}
Authorization: Bearer {token}
```

#### Get Voicemail Summary
```http
GET /api/v1/voicemails/summary
Authorization: Bearer {token}
```

**Response:**
```json
{
  "success": true,
  "data": {
    "total_voicemails": 25,
    "new_voicemails": 5,
    "listened_voicemails": 18,
    "archived_voicemails": 2,
    "transcribed_voicemails": 23,
    "avg_duration": 67.5,
    "latest_voicemail": "2025-09-01T18:30:00.000Z",
    "voicemails_today": 3,
    "voicemails_this_week": 12
  }
}
```

### Ultravox Tool Integration APIs

#### Transfer to Voicemail (Called by Ultravox)
```http
POST /api/v1/voicemail/transfer
Content-Type: application/json

{
  "callId": "ultravox-call-id",
  "reason": "caller requested voicemail",
  "caller_context": "inquiry about services"
}
```

### TwiML Webhook Endpoints

#### Voicemail Greeting Endpoint
```http
POST /api/v1/twiml/voicemail/greeting/{voicemailNumber}
X-Twilio-Signature: {signature}
Content-Type: application/x-www-form-urlencoded

From=+15551234567&To=+15559876543&CallSid=CA1234...
```

**Returns TwiML:**
```xml
<?xml version="1.0" encoding="UTF-8"?>
<Response>
  <Say voice="alice">Please leave your message after the tone, and we will get back to you as soon as possible.</Say>
  <Record action="/api/v1/twiml/voicemail/recording-complete" 
          method="POST" 
          maxLength="180" 
          playBeep="true" 
          finishOnKey="#" 
          trim="trim-silence"/>
  <Say voice="alice">Thank you for your message. We will get back to you soon. Goodbye.</Say>
  <Hangup/>
</Response>
```

#### Recording Completion Webhook
```http
POST /api/v1/twiml/voicemail/recording-complete
X-Twilio-Signature: {signature}
Content-Type: application/x-www-form-urlencoded

CallSid=CA1234...&RecordingUrl=https://...&RecordingDuration=45&RecordingSid=RE1234...
```

---

## Technical Architecture

### Database Schema

#### Core Tables

**1. Voicemails Table**
```sql
CREATE TABLE voicemails (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id),
    
    -- Caller Information
    caller_phone_number VARCHAR(20) NOT NULL,
    caller_name VARCHAR(255),
    caller_id VARCHAR(50),
    
    -- Voicemail System Info
    voicemail_number VARCHAR(20) NOT NULL,
    receptionist_agent_id UUID,
    
    -- Twilio Integration
    twilio_call_sid VARCHAR(50) UNIQUE NOT NULL,
    twilio_recording_sid VARCHAR(50) UNIQUE,
    recording_url TEXT,
    recording_duration INTEGER,
    
    -- File Storage
    audio_file_path TEXT,
    audio_file_size BIGINT,
    audio_format VARCHAR(10) DEFAULT 'mp3',
    
    -- Transcription (Deepgram)
    transcription TEXT,
    transcription_confidence DECIMAL(5,4),
    transcription_status VARCHAR(20) DEFAULT 'pending',
    transcription_error TEXT,
    deepgram_request_id VARCHAR(100),
    
    -- Management
    status VARCHAR(20) DEFAULT 'new',
    priority VARCHAR(10) DEFAULT 'normal',
    metadata JSONB DEFAULT '{}',
    tags TEXT[],
    
    -- Timestamps
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW(),
    listened_at TIMESTAMPTZ,
    listened_by UUID REFERENCES users(id),
    archived_at TIMESTAMPTZ,
    archived_by UUID REFERENCES users(id)
);
```

**2. Enhanced Receptionist Configs**
```sql
-- Voicemail columns added to receptionist_configs
ALTER TABLE receptionist_configs
ADD COLUMN voicemail_enabled BOOLEAN DEFAULT false,
ADD COLUMN voicemail_number VARCHAR(20),
ADD COLUMN voicemail_greeting TEXT DEFAULT 'Please leave your message...',
ADD COLUMN voicemail_max_duration INTEGER DEFAULT 180;
```

**3. Enhanced Organizations**
```sql
-- Voicemail columns added to organizations
ALTER TABLE organizations
ADD COLUMN default_voicemail_number VARCHAR(20) UNIQUE,
ADD COLUMN voicemail_settings JSONB DEFAULT '{}';
```

#### Database Functions

**1. Provision Voicemail Number**
```sql
-- Updates both organizations and receptionist_configs tables
SELECT provision_voicemail_number('org-id', '+15551234567');
```

**2. Get Voicemail Settings**
```sql
-- Get organization voicemail configuration
SELECT * FROM get_organization_voicemail_settings('org-id');
```

**3. Mark as Listened**
```sql
-- Mark voicemail as listened with user tracking
SELECT mark_voicemail_listened('voicemail-id', 'user-id');
```

**4. Search Voicemails**
```sql
-- Full-text search across transcriptions
SELECT * FROM search_voicemails('org-id', 'search term', 50);
```

### Service Architecture

#### VoicemailService.js

**Core Responsibilities:**
- Voicemail CRUD operations
- Twilio webhook handling
- Transcription management
- Settings management
- Transfer processing

**Key Methods:**
```javascript
// Create new voicemail record
await voicemailService.createVoicemail(voicemailData);

// Handle recording completion from Twilio
await voicemailService.handleRecordingCompletion(recordingData);

// Transfer call to voicemail (from Ultravox tool)
await voicemailService.handleVoicemailTransfer(callId, organizationId, reason);

// Get/update voicemail settings
await voicemailService.getVoicemailSettings(organizationId);
await voicemailService.updateVoicemailSettings(organizationId, settings);
```

#### VoicemailNotificationService.js

**Core Responsibilities:**
- Send voicemail-related notifications
- Manage notification cooldowns
- Template variable replacement
- Multi-channel delivery

**Notification Types:**
```javascript
// New voicemail received
await VoicemailNotificationService.sendNewVoicemailNotification(params);

// High priority voicemail alert
await VoicemailNotificationService.sendHighPriorityVoicemailAlert(params);

// Transcription completed
await VoicemailNotificationService.sendTranscriptionCompletedNotification(params);

// Transcription failed
await VoicemailNotificationService.sendTranscriptionFailedNotification(params);

// Daily summary digest
await VoicemailNotificationService.sendDailyVoicemailSummary(params);

// System errors
await VoicemailNotificationService.sendVoicemailErrorNotification(params);
```

### Ultravox Tool Integration

The [`transferToVoicemail`](src/domains/telephony/services/ultravox.js:181) tool is dynamically included in Ultravox calls based on voicemail settings:

```javascript
{
  temporaryTool: {
    modelToolName: "transferToVoicemail",
    description: "Transfer caller to the organization voicemail system when they want to leave a message. Use when caller explicitly requests to leave a voicemail, when no agents are available, or after business hours.",
    automaticParameters: [
      {
        name: "callId",
        location: "PARAMETER_LOCATION_BODY",
        knownValue: "KNOWN_PARAM_CALL_ID"
      }
    ],
    dynamicParameters: [
      {
        name: 'reason',
        location: 'PARAMETER_LOCATION_BODY',
        schema: {
          type: 'string',
          description: 'Brief reason for the voicemail transfer'
        },
        required: false
      },
      {
        name: 'caller_context',
        location: 'PARAMETER_LOCATION_BODY',
        schema: {
          type: 'string',
          description: 'Brief context about the caller or their inquiry'
        },
        required: false
      }
    ],
    http: {
      baseUrlPattern: `${process.env.BASE_URL}/api/v1/voicemail/transfer`,
      httpMethod: 'POST'
    }
  }
}
```

### Call Flow Architecture

#### 1. AI Receptionist Call with Voicemail Option

```
Incoming Call → AI Receptionist → Can Handle Request?
                                       ↓
                                   No → Voicemail Enabled?
                                           ↓
                                       Yes → transferToVoicemail Tool
                                           ↓
                                       TwiML Redirect → Voicemail Recording
                                           ↓
                                       Transcription → Notifications
```

#### 2. Direct Voicemail Call

```
Call to Voicemail Number → TwiML Greeting Endpoint → Voicemail Enabled?
                                                           ↓
                                                       Yes → Play Greeting
                                                           ↓
                                                       Start Recording → Recording Complete
                                                           ↓
                                                       Process Recording → Transcription → Notifications
```

### Notification System Integration

#### Notification Types

The system defines 7 voicemail-specific notification types:

1. **`new_voicemail_received`** - When a voicemail is recorded
2. **`voicemail_transcription_completed`** - When transcription succeeds  
3. **`voicemail_transcription_failed`** - When transcription fails
4. **`high_priority_voicemail`** - For urgent voicemails
5. **`daily_voicemail_summary`** - Daily digest email
6. **`voicemail_system_error`** - Critical system errors
7. **`voicemail_recording_failed`** - When recording fails

#### Notification Cooldowns

```javascript
// Cooldown periods prevent notification spam
this.cooldownPeriods = {
  voicemail_system_error: 30 * 60 * 1000,        // 30 minutes
  new_voicemail_received: 0,                      // No cooldown - unique
  voicemail_transcription_failed: 15 * 60 * 1000, // 15 minutes per voicemail
  high_priority_voicemail: 0,                     // No cooldown - urgent
  daily_voicemail_summary: 22 * 60 * 60 * 1000,  // 22 hours (daily)
  voicemail_recording_failed: 5 * 60 * 1000      // 5 minutes
};
```

### DID Provisioning Integration

Voicemail numbers are provisioned through the DID management system:

```javascript
// Provision voicemail number for organization
const result = await provisionVoicemailNumber(organizationId, areaCode);

// Configure webhook for voicemail
await configureVoicemailNumberWebhook(phoneNumber, organizationId);

// Update database records
await updateOrganizationVoicemailNumber(organizationId, voicemailNumber);
```

---

## Troubleshooting Guide

### Common Issues and Solutions

#### 1. Voicemail Toggle Not Working

**Symptoms:**
- `transferToVoicemail` tool not available in Ultravox
- AI doesn't mention voicemail options
- Callers can't be transferred to voicemail

**Diagnosis:**
```sql
-- Check receptionist config
SELECT voicemail_enabled, voicemail_number 
FROM receptionist_configs 
WHERE organization_id = 'your-org-id';

-- Check organization voicemail setup
SELECT default_voicemail_number 
FROM organizations 
WHERE id = 'your-org-id';
```

**Solutions:**
```sql
-- Enable voicemail
UPDATE receptionist_configs 
SET voicemail_enabled = true,
    voicemail_number = '+15551234567',
    voicemail_greeting = 'Please leave your message...'
WHERE organization_id = 'your-org-id';
```

#### 2. No Voicemail Number Provisioned

**Symptoms:**
- `voicemail_enabled = true` but `voicemail_number = NULL`
- Calls to voicemail fail
- API returns "No voicemail number configured"

**Diagnosis:**
```javascript
// Check organization voicemail config
const config = await getOrganizationVoicemailConfig(organizationId);
console.log('Has voicemail:', config.has_voicemail);
console.log('Default number:', config.default_voicemail_number);
```

**Solution:**
```javascript
// Provision voicemail number
await provisionVoicemailNumber(organizationId, '555'); // area code
```

#### 3. Transcription Not Working

**Symptoms:**
- Recordings exist but no transcription
- `transcription_status = 'pending'` forever
- No transcription notifications

**Diagnosis:**
```sql
-- Check transcription status
SELECT transcription_status, transcription_error, deepgram_request_id
FROM voicemails 
WHERE organization_id = 'your-org-id'
ORDER BY created_at DESC;
```

**Solution:**
```javascript
// Manually trigger transcription
await voicemailService.triggerTranscription(voicemailId, organizationId);

// Or update transcription status
await voicemailService.updateTranscriptionStatus(
  voicemailId, 
  organizationId, 
  'completed',
  { 
    transcription: 'Manual transcription text',
    transcription_confidence: 0.95 
  }
);
```

#### 4. Webhook Signature Validation Failing

**Symptoms:**
- TwiML endpoints return 403 errors
- "Invalid webhook signature" logs
- Recordings not processed

**Diagnosis:**
```javascript
// Check Twilio auth token configuration
const { data: orgData } = await supabase
  .from('organizations')
  .select('twilio_auth_token')
  .eq('id', organizationId)
  .single();

console.log('Has auth token:', !!orgData.twilio_auth_token);
```

**Solution:**
1. Verify Twilio auth token is correctly stored and encrypted
2. Check webhook URL matches exactly (including protocol and domain)
3. Ensure request body is properly formatted for signature validation

#### 5. Notifications Not Sending

**Symptoms:**
- Voicemails created but no notifications
- Dashboard shows notifications but users don't receive them
- Notification service errors in logs

**Diagnosis:**
```javascript
// Check notification system availability
const notificationService = await voicemailService.getVoicemailNotificationService();
console.log('Notification service available:', !!notificationService);

// Check cooldown status
const cooldownStatus = VoicemailNotificationService.getCooldownStatus(
  organizationId, 
  'new_voicemail_received'
);
console.log('Can send notification:', cooldownStatus.canSend);
```

**Solution:**
```javascript
// Clear cooldowns if needed
VoicemailNotificationService.clearCooldown(organizationId, 'new_voicemail_received');

// Manually send notification
await VoicemailNotificationService.sendNewVoicemailNotification({
  organizationId,
  organizationName,
  voicemailId,
  callerName,
  callerPhoneNumber,
  durationMinutes: 2.5,
  transcriptionPreview: 'Test message...',
  priority: 'normal'
});
```

### Debug Commands

#### Check Voicemail System Status
```javascript
// Get complete voicemail status for organization
const status = {
  organization_config: await getOrganizationVoicemailConfig(organizationId),
  voicemail_settings: await voicemailService.getVoicemailSettings(organizationId),
  summary: await voicemailService.getVoicemailSummary(organizationId),
  notification_cooldowns: {
    new_voicemail: VoicemailNotificationService.getCooldownStatus(organizationId, 'new_voicemail_received'),
    system_error: VoicemailNotificationService.getCooldownStatus(organizationId, 'voicemail_system_error')
  }
};
```

#### Test Voicemail Flow
```javascript
// Test voicemail transfer from Ultravox tool
const transferResult = await voicemailService.handleVoicemailTransfer(
  'test-call-id',
  organizationId,
  'test transfer',
  'testing voicemail system'
);
```

---

## Integration Examples

### Example 1: Enable Voicemail During Organization Setup

```javascript
const OnboardingService = require('./src/domains/onboarding/services/OnboardingService');
const onboardingService = new OnboardingService();

async function createOrganizationWithVoicemail() {
  const userId = 'user-123';
  const organizationData = {
    name: 'Acme Corp',
    type: 'business',
    industry: 'technology',
    enable_voicemail: true,        // ← Enable voicemail
    voicemail_area_code: '555'     // ← Preferred area code
  };
  
  // This will automatically provision voicemail number
  const result = await onboardingService.createOrganization(
    userId, 
    organizationData,
    { enableVoicemail: true, voicemailAreaCode: '555' }
  );
  
  console.log('Voicemail provisioned:', result.voicemail_provisioning);
  // Output:
  // {
  //   success: true,
  //   voicemail_number: '+15551234567',
  //   action: 'provisioned'
  // }
}
```

### Example 2: Handle Voicemail Transfer from AI

```javascript
// This is called when AI uses transferToVoicemail tool
router.post('/api/v1/voicemail/transfer', async (req, res) => {
  const { callId, reason, caller_context } = req.body;
  
  // Extract organization from call metadata
  const { getUltravoxCallDetails } = require('./services/ultravox.js');
  const callDetails = await getUltravoxCallDetails(callId);
  const organizationId = callDetails.metadata.organization_id;
  
  // Perform the transfer
  const result = await voicemailService.handleVoicemailTransfer(
    callId,
    organizationId,
    reason,
    caller_context
  );
  
  res.json({ success: true, data: result });
});
```

### Example 3: Process Incoming Voicemail Call

```javascript
// TwiML endpoint for voicemail calls
router.post('/api/v1/twiml/voicemail/greeting/:voicemailNumber', async (req, res) => {
  const { voicemailNumber } = req.params;
  const { From: callerNumber, CallSid } = req.body;
  
  // Get organization from voicemail number
  const organizationId = await voicemailService.getOrganizationByVoicemailNumber(voicemailNumber);
  
  // Get voicemail settings
  const settings = await voicemailService.getVoicemailSettings(organizationId);
  
  if (!settings.voicemail_enabled) {
    // Voicemail disabled - return not available message
    const twiml = new VoiceResponse();
    twiml.say('Voicemail is not available at this time.');
    twiml.hangup();
    return res.type('text/xml').send(twiml.toString());
  }
  
  // Create voicemail record
  await voicemailService.createVoicemail({
    organization_id: organizationId,
    caller_phone_number: callerNumber,
    voicemail_number: voicemailNumber,
    twilio_call_sid: CallSid,
    status: 'recording'
  });
  
  // Generate TwiML for recording
  const twiml = new VoiceResponse();
  twiml.say(settings.voicemail_greeting);
  twiml.record({
    action: '/api/v1/twiml/voicemail/recording-complete',
    maxLength: settings.voicemail_max_duration,
    playBeep: true
  });
  
  res.type('text/xml').send(twiml.toString());
});
```

---

## Testing and Verification

### Manual Testing Procedures

#### 1. Test Voicemail Toggle

```javascript
// Test enabling voicemail
const organizationId = 'test-org-id';

// Step 1: Verify voicemail is disabled
let settings = await voicemailService.getVoicemailSettings(organizationId);
console.assert(!settings.voicemail_enabled, 'Voicemail should be disabled initially');

// Step 2: Enable voicemail
await voicemailService.updateVoicemailSettings(organizationId, {
  enabled: true,
  greeting_message: 'Test greeting message',
  max_recording_duration: 120
});

// Step 3: Verify voicemail is enabled
settings = await voicemailService.getVoicemailSettings(organizationId);
console.assert(settings.voicemail_enabled, 'Voicemail should be enabled');
console.assert(settings.voicemail_greeting === 'Test greeting message', 'Greeting should be updated');

// Step 4: Verify Ultravox tool availability
// This would require checking that transferToVoicemail tool is included in selectedTools
```

#### 2. Test Voicemail Number Provisioning

```javascript
// Test automatic number provisioning
async function testVoicemailProvisioning() {
  const organizationId = 'test-org-id';
  const areaCode = '555';
  
  const result = await provisionVoicemailNumber(organizationId, areaCode);
  
  console.assert(result.success, 'Provisioning should succeed');
  console.assert(result.voicemail_number, 'Voicemail number should be assigned');
  console.assert(result.voicemail_number.includes(areaCode), 'Number should match area code');
  
  // Verify database was updated
  const config = await getOrganizationVoicemailConfig(organizationId);
  console.assert(config.has_voicemail, 'Organization should have voicemail');
  console.assert(config.default_voicemail_number === result.voicemail_number, 'Numbers should match');
}
```

#### 3. Test TwiML Endpoints

```bash
# Test voicemail greeting endpoint
curl -X POST "https://your-domain.com/api/v1/twiml/voicemail/greeting/+15551234567" \
  -H "X-Twilio-Signature: valid-signature" \
  -d "From=+15559876543&To=+15551234567&CallSid=CA1234567890"

# Should return TwiML with greeting and record instruction
```

#### 4. Test Notification System

```javascript
// Test voicemail notifications
async function testVoicemailNotifications() {
  const testData = {
    organizationId: 'test-org-id',
    organizationName: 'Test Organization',
    voicemailId: 'test-voicemail-id',
    callerName: 'John Doe',
    callerPhoneNumber: '+15551234567',
    durationMinutes: 2.5,
    transcriptionPreview: 'Hello, this is a test message...',
    priority: 'normal'
  };
  
  // Test new voicemail notification
  const result = await VoicemailNotificationService.sendNewVoicemailNotification(testData);
  console.assert(result.success, 'Notification should send successfully');
  
  // Test high priority notification
  testData.priority = 'high';
  const highPriorityResult = await VoicemailNotificationService.sendHighPriorityVoicemailAlert(testData);
  console.assert(highPriorityResult.success, 'High priority notification should send');
}
```

### Automated Test Suite

Run the comprehensive test suite:

```bash
# Run voicemail provisioning tests
node tests/voicemail-provisioning-test.js

# Run notification integration tests
node tests/voicemail-notification-integration-test.js
```

### Test Scenarios

#### Scenario 1: End-to-End Voicemail Flow

1. **Setup**: Create organization with voicemail enabled
2. **Call**: Make test call to AI receptionist
3. **Transfer**: Have AI transfer to voicemail using `transferToVoicemail` tool
4. **Record**: Leave test voicemail message
5. **Process**: Verify recording webhook processes correctly
6. **Transcribe**: Verify transcription is triggered
7. **Notify**: Verify notifications are sent
8. **Dashboard**: Verify voicemail appears in management interface

#### Scenario 2: Toggle Behavior Verification

1. **Disabled**: Verify AI doesn't offer voicemail when disabled
2. **Enable**: Turn on voicemail toggle
3. **Verify**: Confirm AI now offers voicemail options
4. **Test**: Use `transferToVoicemail` tool successfully
5. **Disable**: Turn off voicemail toggle
6. **Verify**: Confirm AI no longer offers voicemail

#### Scenario 3: Error Recovery

1. **Broken Recording**: Simulate recording failure
2. **Verify**: Error notification sent
3. **Broken Transcription**: Simulate transcription failure  
4. **Verify**: Failure notification sent with retry option
5. **System Error**: Simulate system-level error
6. **Verify**: Critical error notification sent to admins

### Performance Testing

#### Load Testing Voicemail System

```javascript
// Simulate high voicemail volume
async function loadTestVoicemails(organizationId, concurrentCalls = 10) {
  const promises = [];
  
  for (let i = 0; i < concurrentCalls; i++) {
    promises.push(
      voicemailService.createVoicemail({
        organization_id: organizationId,
        caller_phone_number: `+155512340${i.toString().padStart(2, '0')}`,
        caller_name: `Test Caller ${i}`,
        voicemail_number: '+15551234567',
        twilio_call_sid: `CA${Math.random().toString().substring(2, 34)}`,
        status: 'new',
        recording_duration: Math.floor(Math.random() * 180) + 10
      })
    );
  }
  
  const results = await Promise.allSettled(promises);
  const successful = results.filter(r => r.status === 'fulfilled').length;
  
  console.log(`Created ${successful}/${concurrentCalls} voicemails successfully`);
  return { successful, total: concurrentCalls };
}
```

---

## Configuration Examples

### Basic Voicemail Setup

```javascript
// 1. Enable voicemail for organization
const voicemailResult = await provisionVoicemailNumber('org-id', '555');

// 2. Configure receptionist settings
await voicemailService.updateVoicemailSettings('org-id', {
  enabled: true,
  greeting_message: 'Thank you for calling. Please leave a detailed message and we will return your call within 24 hours.',
  max_recording_duration: 300 // 5 minutes
});

// 3. Verify setup
const config = await getOrganizationVoicemailConfig('org-id');
console.log('Voicemail ready:', config.has_voicemail);
```

### Advanced Configuration

```javascript
// Organization with custom voicemail settings
const organizationData = {
  name: 'Professional Services Inc',
  type: 'business', 
  industry: 'professional_services',
  voicemail_settings: {
    notification_preferences: {
      email_enabled: true,
      sms_enabled: true,
      in_app_enabled: true
    },
    retention_policy: {
      days_to_keep: 365,
      auto_archive: false
    },
    transcription_settings: {
      auto_transcribe: true,
      language: 'en-US',
      confidence_threshold: 0.8
    },
    priority_rules: {
      keywords: ['urgent', 'emergency', 'asap'],
      caller_patterns: ['+1800*', '+1888*'] // Toll-free = high priority
    }
  }
};
```

### Industry-Specific Configurations

#### Mortgage Industry

```javascript
const mortgageVoicemailConfig = {
  enabled: true,
  greeting_message: 'Thank you for calling [Business Name]. If you are calling about a time-sensitive loan application or need immediate assistance, please press 0 to speak with our emergency line. Otherwise, please leave a detailed message including your loan number if you have one, and a licensed loan officer will return your call within 2 business hours.',
  max_recording_duration: 300,
  priority_keywords: ['foreclosure', 'emergency', 'urgent', 'closing'],
  compliance_settings: {
    nmls_disclosure: true,
    record_retention: 'extended'
  }
};
```

#### Healthcare

```javascript
const healthcareVoicemailConfig = {
  enabled: true,
  greeting_message: 'Thank you for calling [Practice Name]. If this is a medical emergency, please hang up and dial 911. For urgent medical concerns, please call our emergency line. Otherwise, please leave a detailed message and we will return your call within 4 hours during business hours.',
  max_recording_duration: 240,
  priority_keywords: ['emergency', 'urgent', 'pain', 'symptoms'],
  compliance_settings: {
    hipaa_compliant: true,
    encryption_required: true
  }
};
```

#### Legal Services

```javascript
const legalVoicemailConfig = {
  enabled: true,
  greeting_message: 'Thank you for calling [Law Firm Name]. If this is an emergency or time-sensitive legal matter, please stay on the line and press 0 for our emergency line. Otherwise, please leave a detailed message including your case number if you have one, and an attorney will return your call within 24 hours.',
  max_recording_duration: 300,
  priority_keywords: ['emergency', 'urgent', 'court date', 'hearing', 'deadline'],
  compliance_settings: {
    attorney_client_privilege: true,
    secure_storage: true,
    extended_retention: true
  }
};
```

---

## Advanced Features and Use Cases

### Smart Voicemail Routing

```javascript
// Advanced voicemail routing based on caller context
async function routeVoicemailSmartly(voicemailData) {
  const { caller_phone_number, transcription, organization_id } = voicemailData;
  
  // Analyze transcription for keywords
  const urgentKeywords = ['emergency', 'urgent', 'asap', 'immediately'];
  const isUrgent = urgentKeywords.some(keyword => 
    transcription?.toLowerCase().includes(keyword)
  );
  
  // Check caller history
  const { data: callerHistory } = await supabase
    .from('voicemails')
    .select('priority, created_at')
    .eq('organization_id', organization_id)
    .eq('caller_phone_number', caller_phone_number)
    .order('created_at', { ascending: false })
    .limit(5);
  
  const hasRecentHighPriority = callerHistory?.some(vm => 
    vm.priority === 'high' && 
    new Date(vm.created_at) > new Date(Date.now() - 7 * 24 * 60 * 60 * 1000)
  );
  
  // Determine priority
  let priority = 'normal';
  if (isUrgent || hasRecentHighPriority) {
    priority = 'high';
  }
  
  // Update voicemail priority
  await voicemailService.updateVoicemailStatus(
    voicemailData.id, 
    organization_id, 
    voicemailData.status,
    { priority }
  );
  
  return priority;
}
```

### Voicemail Analytics and Reporting

```javascript
// Get comprehensive voicemail analytics
async function getVoicemailAnalytics(organizationId, timeframe = '30d') {
  const summary = await voicemailService.getVoicemailSummary(organizationId);
  
  // Custom analytics queries
  const analytics = {
    volume_trends: await getVoicemailVolumeTrends(organizationId, timeframe),
    peak_hours: await getVoicemailPeakHours(organizationId, timeframe),
    caller_patterns: await getVoicemailCallerPatterns(organizationId, timeframe),
    transcription_quality: await getTranscriptionQualityMetrics(organizationId, timeframe),
    response_times: await getVoicemailResponseTimes(organizationId, timeframe)
  };
  
  return { summary, analytics };
}
```

### Business Hours Integration

The voicemail system integrates with business hours to provide intelligent routing:

```javascript
// Business hours aware voicemail handling
async function handleBusinessHoursVoicemail(callData) {
  const { organization_id, caller_context } = callData;
  
  // Get business hours from receptionist config
  const { data: config } = await supabase
    .from('receptionist_configs')
    .select('business_hours, timezone, voicemail_enabled')
    .eq('organization_id', organization_id)
    .single();
  
  const isAfterHours = checkIfAfterHours(config.business_hours, config.timezone);
  
  if (isAfterHours && config.voicemail_enabled) {
    // Automatically offer voicemail for after-hours calls
    return {
      action: 'offer_voicemail',
      message: 'We are currently closed. Would you like to leave a voicemail?',
      context: 'after_business_hours'
    };
  }
  
  return {
    action: 'handle_normally',
    context: 'business_hours'
  };
}
```

---

## Security and Compliance

### Data Security

#### Encryption at Rest
- All voicemail recordings are stored with encryption
- Transcription data is encrypted in database
- Sensitive metadata is encrypted using organization-specific keys

#### Access Control
- Row-level security (RLS) enforces organization boundaries
- User permissions control voicemail access
- Audit trails track all voicemail access and modifications

```sql
-- RLS policy ensures organization isolation
CREATE POLICY "voicemails_organization_access" ON voicemails
FOR ALL TO authenticated
USING (
  organization_id IN (
    SELECT ur.organization_id
    FROM user_roles ur
    WHERE ur.user_id = auth.uid()
    AND ur.is_active = true
  )
);
```

#### Webhook Security
- Twilio webhook signature validation using organization-specific auth tokens
- Request validation and rate limiting
- Error handling prevents information disclosure

### Compliance Features

#### HIPAA Compliance (Healthcare)
- Encrypted storage and transmission
- Access logging and audit trails
- Automatic retention policy enforcement
- User permission granularity

#### Financial Services Compliance
- Extended retention periods
- Enhanced audit logging
- Compliance-specific notification templates
- Secure transcription handling

#### Legal Industry Compliance
- Attorney-client privilege protection
- Enhanced security controls
- Detailed access tracking
- Compliance reporting features

### Data Retention and Cleanup

```javascript
// Automated voicemail cleanup based on retention policies
async function enforceRetentionPolicy(organizationId) {
  const { data: orgData } = await supabase
    .from('organizations')
    .select('voicemail_settings')
    .eq('id', organizationId)
    .single();
  
  const retentionDays = orgData.voicemail_settings?.retention_policy?.days_to_keep || 90;
  const cutoffDate = new Date(Date.now() - (retentionDays * 24 * 60 * 60 * 1000));
  
  // Archive old voicemails
  await supabase
    .from('voicemails')
    .update({ status: 'archived', archived_at: new Date() })
    .eq('organization_id', organizationId)
    .lt('created_at', cutoffDate.toISOString())
    .neq('status', 'archived');
}
```

---

## Production Deployment Checklist

### Environment Configuration

```bash
# Required environment variables
SUPABASE_URL=your-supabase-url
SUPABASE_SERVICE_ROLE_KEY=your-service-role-key
TWILIO_MASTER_ACCOUNT_SID=your-master-account-sid
TWILIO_MASTER_AUTH_TOKEN=your-master-auth-token
BASE_URL=https://your-domain.com
WEBHOOK_BASE_URL=https://your-domain.com

# Optional for enhanced features
DEEPGRAM_API_KEY=your-deepgram-key
ENCRYPTION_KEY=your-encryption-key
```

### Database Migration Verification

```sql
-- Verify voicemail tables exist
SELECT table_name FROM information_schema.tables 
WHERE table_name IN ('voicemails', 'receptionist_configs', 'notification_types');

-- Verify voicemail functions exist
SELECT routine_name FROM information_schema.routines 
WHERE routine_name IN (
  'provision_voicemail_number',
  'get_organization_voicemail_settings',
  'mark_voicemail_listened',
  'search_voicemails'
);

-- Check notification types
SELECT name FROM notification_types 
WHERE name LIKE 'voicemail_%' OR name = 'new_voicemail_received';
```

### Webhook Endpoint Verification

```bash
# Test TwiML endpoints are accessible
curl -I https://your-domain.com/api/v1/twiml/voicemail/health

# Test voicemail API endpoints
curl -I https://your-domain.com/api/v1/voicemails/settings \
  -H "Authorization: Bearer test-token"
```

### Monitoring and Alerts

```javascript
// Set up monitoring for voicemail system health
async function checkVoicemailSystemHealth() {
  const healthChecks = {
    database_connectivity: await testDatabaseConnection(),
    twilio_webhook_reachability: await testTwilioWebhooks(),
    notification_service_availability: await testNotificationService(),
    transcription_service_status: await testTranscriptionService(),
    storage_availability: await testStorageService()
  };
  
  const healthyServices = Object.values(healthChecks).filter(Boolean).length;
  const totalServices = Object.keys(healthChecks).length;
  
  return {
    overall_health: healthyServices === totalServices ? 'healthy' : 'degraded',
    service_count: `${healthyServices}/${totalServices}`,
    details: healthChecks,
    timestamp: new Date().toISOString()
  };
}
```

---

## Future Enhancements

### Planned Features

1. **AI-Powered Voicemail Summaries**
   - Automatic extraction of key points
   - Action item identification
   - Sentiment analysis

2. **Advanced Transcription Features**
   - Speaker identification
   - Multiple language support
   - Custom vocabulary training

3. **Integration Enhancements**
   - CRM system integration
   - Calendar scheduling from voicemails
   - Automatic callback scheduling

4. **Analytics and Intelligence**
   - Voicemail trend analysis
   - Caller sentiment tracking
   - Response time optimization

### API Extensions

```javascript
// Future API endpoints
GET /api/v1/voicemails/analytics       // Analytics dashboard data
GET /api/v1/voicemails/trends          // Trend analysis
POST /api/v1/voicemails/{id}/summarize // AI-powered summarization
POST /api/v1/voicemails/{id}/schedule  // Schedule callback from voicemail
```

---

## Conclusion

The ClearVoice voicemail feature provides a comprehensive, enterprise-grade voicemail solution that seamlessly integrates with the AI receptionist system. The toggle functionality at the core ensures organizations have complete control over voicemail availability, while the robust notification and transcription systems provide excellent user experience.

### Key Benefits

- **Seamless Integration** - Works naturally with AI receptionist conversations
- **Complete Control** - Simple toggle enables/disables entire voicemail system  
- **Professional Experience** - Dedicated numbers and custom greetings
- **Intelligent Processing** - Automatic transcription and smart notifications
- **Enterprise Ready** - Security, compliance, and scalability built-in

### Implementation Status

✅ **Database Schema** - Complete with migrations and functions  
✅ **Core Services** - VoicemailService and VoicemailNotificationService implemented  
✅ **API Endpoints** - Full REST API with authentication and validation  
✅ **TwiML Integration** - Webhook handlers for Twilio call processing  
✅ **Ultravox Tools** - transferToVoicemail tool dynamically included  
✅ **Notification System** - 7 notification types with cooldown management  
✅ **Prompt Integration** - AI prompts adapt based on voicemail configuration  
✅ **DID Provisioning** - Automatic phone number allocation and configuration  
✅ **Test Suite** - Comprehensive test coverage for all components  

### Toggle Functionality Verification

The voicemail toggle system has been thoroughly implemented and tested:

1. **Database Level** - `receptionist_configs.voicemail_enabled` controls all behavior
2. **Service Level** - All services check toggle state before processing
3. **API Level** - Endpoints return appropriate responses based on toggle
4. **AI Level** - Ultravox tools and prompts adapt to toggle state
5. **UI Level** - Ready for frontend integration with clear toggle behavior

The system is production-ready and provides a solid foundation for advanced voicemail features and integrations.

---

**Documentation Version:** 1.0  
**Last Updated:** September 1, 2025  
**System Version:** ClearVoice AI Receptionist v2.0  
**Implementation Status:** Complete and Ready for Frontend Integration