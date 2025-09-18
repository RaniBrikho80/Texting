# 📧 Voicemail Notification System Documentation

## 📋 Overview

The Voicemail Notification System provides comprehensive notification capabilities for all voicemail-related events in the ClearVoice AI receptionist platform. This system seamlessly integrates with the existing notification infrastructure to deliver real-time alerts for new voicemails, transcription events, and system errors.

## 🏗️ Architecture

### System Components

1. **VoicemailNotificationService** - Core service handling voicemail notifications
2. **Notification Types** - Database-defined voicemail notification templates
3. **Integration Points** - Hooks in VoicemailService for automatic notification triggers
4. **API Routes** - REST endpoints for managing voicemail notifications
5. **Cooldown Management** - Intelligent spam prevention system

### Integration Flow

```
Voicemail Event → VoicemailService → VoicemailNotificationService → NotificationService → Delivery Channels
```

## 📨 Notification Types

### 1. New Voicemail Received (`new_voicemail_received`)
- **Trigger**: When a new voicemail recording is completed and ready for review
- **Severity**: `info`
- **Default Channels**: `in_app`, `email`
- **Cooldown**: None (each voicemail is unique)
- **Template Variables**:
  - `organization_name` - Organization name
  - `caller_name` - Caller's name
  - `caller_phone_number` - Caller's phone number
  - `duration_minutes` - Voicemail duration in minutes
  - `transcription_preview` - First 100 characters of transcription
  - `voicemail_id` - Unique voicemail ID
  - `priority` - Voicemail priority level

### 2. High Priority Voicemail (`high_priority_voicemail`)
- **Trigger**: When a voicemail is marked as high priority or urgent
- **Severity**: `warning`
- **Default Channels**: `in_app`, `email`, `sms`
- **Cooldown**: None (always urgent)
- **Template Variables**:
  - `organization_name` - Organization name
  - `caller_name` - Caller's name
  - `caller_phone_number` - Caller's phone number
  - `duration_minutes` - Voicemail duration in minutes
  - `transcription_preview` - First 100 characters of transcription
  - `voicemail_id` - Unique voicemail ID
  - `priority_reason` - Reason for high priority designation

### 3. Voicemail Transcription Completed (`voicemail_transcription_completed`)
- **Trigger**: When voicemail transcription is successfully completed
- **Severity**: `success`
- **Default Channels**: `in_app`
- **Cooldown**: None
- **Template Variables**:
  - `organization_name` - Organization name
  - `caller_name` - Caller's name
  - `caller_phone_number` - Caller's phone number
  - `confidence_percentage` - Transcription confidence percentage
  - `transcription_preview` - First 100 characters of transcription
  - `voicemail_id` - Unique voicemail ID

### 4. Voicemail Transcription Failed (`voicemail_transcription_failed`)
- **Trigger**: When voicemail transcription fails
- **Severity**: `warning`
- **Default Channels**: `in_app`
- **Cooldown**: 15 minutes per voicemail
- **Template Variables**:
  - `organization_name` - Organization name
  - `caller_name` - Caller's name
  - `caller_phone_number` - Caller's phone number
  - `failure_reason` - Reason for transcription failure
  - `voicemail_id` - Unique voicemail ID

### 5. Daily Voicemail Summary (`daily_voicemail_summary`)
- **Trigger**: Daily digest of voicemail activity
- **Severity**: `info`
- **Default Channels**: `email`
- **Cooldown**: 22 hours (once per day)
- **Template Variables**:
  - `organization_name` - Organization name
  - `total_voicemails` - Total voicemails received today
  - `new_count` - Number of unread voicemails
  - `transcribed_count` - Number of transcribed voicemails
  - `high_priority_count` - Number of high priority voicemails
  - `summary_date` - Date for the summary

### 6. Voicemail System Error (`voicemail_system_error`)
- **Trigger**: Critical errors in the voicemail system
- **Severity**: `critical`
- **Default Channels**: `in_app`, `email`
- **Cooldown**: 30 minutes
- **Template Variables**:
  - `organization_name` - Organization name
  - `error_message` - Error message
  - `error_code` - Error code
  - `timestamp` - Error timestamp

### 7. Voicemail Recording Failed (`voicemail_recording_failed`)
- **Trigger**: When voicemail recording fails
- **Severity**: `warning`
- **Default Channels**: `in_app`
- **Cooldown**: 5 minutes per call
- **Template Variables**:
  - `organization_name` - Organization name
  - `caller_phone_number` - Caller's phone number
  - `error_message` - Error message
  - `error_code` - Error code
  - `call_sid` - Twilio call SID

## 🔧 Integration Points

### VoicemailService Integration

The following VoicemailService methods automatically trigger notifications:

#### 1. `createVoicemail()`
- Triggers: New voicemail notification when status is 'new' and recording_url exists

#### 2. `handleRecordingCompletion()`
- Triggers: New voicemail notification when recording is completed

#### 3. `handleRecordingFailure()`
- Triggers: Recording failed notification

#### 4. `updateTranscriptionStatus()`
- Triggers: Transcription completed/failed notifications based on status

### Automatic Notification Triggers

```javascript
// New voicemail (in VoicemailService)
if (data.status === 'new' && data.recording_url) {
    this.sendNewVoicemailNotification(data).catch(error => {
        logger.error('Failed to send new voicemail notification:', error);
    });
}

// Transcription completed
if (status === 'completed' && data.transcription) {
    this.sendTranscriptionCompletedNotification(data).catch(error => {
        logger.error('Failed to send transcription completed notification:', error);
    });
}
```

## 🛠️ API Endpoints

### System/Admin Endpoints

All voicemail notification endpoints require `notifications:system` permission.

#### POST `/api/v1/notifications/integrations/new-voicemail`
Trigger new voicemail notification.

**Request Body:**
```json
{
    "organizationId": "uuid",
    "organizationName": "string",
    "voicemailId": "uuid",
    "callerName": "string",
    "callerPhoneNumber": "string",
    "durationMinutes": 2.5,
    "transcriptionPreview": "string",
    "priority": "normal|high|urgent",
    "userId": "uuid" // optional
}
```

#### POST `/api/v1/notifications/integrations/voicemail-transcription-completed`
Trigger transcription completed notification.

**Request Body:**
```json
{
    "organizationId": "uuid",
    "organizationName": "string",
    "voicemailId": "uuid",
    "callerName": "string",
    "callerPhoneNumber": "string",
    "confidencePercentage": 95.5,
    "transcriptionPreview": "string",
    "userId": "uuid" // optional
}
```

#### POST `/api/v1/notifications/integrations/high-priority-voicemail`
Trigger high priority voicemail alert.

**Request Body:**
```json
{
    "organizationId": "uuid",
    "organizationName": "string",
    "voicemailId": "uuid",
    "callerName": "string",
    "callerPhoneNumber": "string",
    "durationMinutes": 1.5,
    "transcriptionPreview": "string",
    "priorityReason": "string",
    "userId": "uuid" // optional
}
```

#### POST `/api/v1/notifications/integrations/daily-voicemail-summary`
Trigger daily voicemail summary.

**Request Body:**
```json
{
    "organizationId": "uuid",
    "organizationName": "string",
    "totalVoicemails": 10,
    "newCount": 3,
    "transcribedCount": 8,
    "highPriorityCount": 1,
    "summaryDate": "2025-09-01",
    "userId": "uuid" // optional
}
```

#### POST `/api/v1/notifications/integrations/voicemail-system-error`
Trigger system error notification.

**Request Body:**
```json
{
    "organizationId": "uuid",
    "organizationName": "string",
    "errorMessage": "string",
    "errorCode": "string",
    "timestamp": "2025-09-01T18:00:00Z",
    "userId": "uuid" // optional
}
```

### Management Endpoints

#### GET `/api/v1/notifications/integrations/voicemail-cooldown-status/:organizationId/:notificationType`
Get cooldown status for a voicemail notification type.

**Query Parameters:**
- `uniqueKey` (optional) - Unique key for per-item cooldowns

**Response:**
```json
{
    "success": true,
    "status": {
        "canSend": false,
        "lastSentAt": "2025-09-01T18:00:00Z",
        "nextAllowedAt": "2025-09-01T18:30:00Z",
        "remainingCooldown": 1800000
    }
}
```

#### POST `/api/v1/notifications/integrations/clear-voicemail-cooldown`
Clear cooldown for a voicemail notification type.

**Request Body:**
```json
{
    "organizationId": "uuid",
    "notificationType": "string",
    "uniqueKey": "string" // optional
}
```

## 🕐 Cooldown Management

### Cooldown Periods

| Notification Type | Cooldown Period | Purpose |
|-------------------|-----------------|---------|
| `new_voicemail_received` | None | Each voicemail is unique |
| `high_priority_voicemail` | None | Always urgent |
| `voicemail_transcription_completed` | None | Per-voicemail event |
| `voicemail_transcription_failed` | 15 minutes | Prevent spam per voicemail |
| `daily_voicemail_summary` | 22 hours | Once per day |
| `voicemail_system_error` | 30 minutes | Prevent error spam |
| `voicemail_recording_failed` | 5 minutes | Per-call cooldown |

### Cooldown Keys

Cooldowns are tracked using keys in the format:
```
{organizationId}-{notificationType}-{uniqueKey}
```

Where `uniqueKey` is optional and used for per-item cooldowns (e.g., per voicemail or per call).

## 🎛️ Service Usage

### VoicemailNotificationService

```javascript
import VoicemailNotificationService from '../services/VoicemailNotificationService.js';

// Send new voicemail notification
const result = await VoicemailNotificationService.sendNewVoicemailNotification({
    organizationId: 'org-123',
    organizationName: 'ACME Corp',
    voicemailId: 'vm-456',
    callerName: 'John Doe',
    callerPhoneNumber: '+1234567890',
    durationMinutes: 2.5,
    transcriptionPreview: 'Hello, this is a test message...',
    priority: 'normal'
});

// Check cooldown status
const cooldownStatus = VoicemailNotificationService.getCooldownStatus(
    'org-123', 
    'voicemail_system_error'
);

// Clear cooldown
VoicemailNotificationService.clearCooldown('org-123', 'voicemail_system_error');
```

### VoicemailService Integration

The VoicemailService automatically handles notification triggers:

```javascript
// In VoicemailService
class VoicemailService {
    async createVoicemail(voicemailData) {
        // ... create voicemail logic
        
        // Automatic notification trigger
        if (data.status === 'new' && data.recording_url) {
            this.sendNewVoicemailNotification(data).catch(error => {
                logger.error('Failed to send new voicemail notification:', error);
            });
        }
        
        return data;
    }
}
```

## 🧪 Testing

### Running Tests

```bash
# Run voicemail notification integration tests
node tests/voicemail-notification-integration-test.js
```

### Test Coverage

The test suite covers:
- ✅ Notification type existence in database
- ✅ VoicemailNotificationService functionality
- ✅ Cooldown management
- ✅ Database notification creation
- ✅ Template variable replacement
- ✅ Error handling and edge cases

### Manual Testing

```bash
# Test new voicemail notification via API
curl -X POST http://localhost:3000/api/v1/notifications/integrations/new-voicemail \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer YOUR_TOKEN" \
  -d '{
    "organizationId": "your-org-id",
    "organizationName": "Test Org",
    "voicemailId": "test-vm-123",
    "callerName": "John Doe",
    "callerPhoneNumber": "+1234567890",
    "durationMinutes": 2.5,
    "transcriptionPreview": "Hello, this is a test message...",
    "priority": "normal"
  }'
```

## 📊 Notification Content Examples

### New Voicemail Notification
**Subject:** `New Voicemail from John Doe - ACME Corp`
**Message:** `You have received a new voicemail from John Doe (+1234567890) with duration 2.5 minutes. Transcription: "Hello, this is a test message..."`

### High Priority Voicemail
**Subject:** `URGENT: High Priority Voicemail - ACME Corp`
**Message:** `URGENT VOICEMAIL: John Doe (+1234567890) left a high priority message. Duration: 1.5 minutes. "URGENT: This is a high priority test message..."`

### Daily Summary
**Subject:** `Daily Voicemail Summary - ACME Corp`
**Message:** `Daily Summary: You received 10 voicemails today. 3 unread, 8 transcribed. 1 marked as high priority.`

## 🔧 Configuration

### Environment Variables

```bash
# Required for notification system
SUPABASE_URL=your_supabase_url
SUPABASE_SERVICE_ROLE_KEY=your_service_role_key

# Optional for testing
BASE_URL=http://localhost:3000
```

### Database Setup

1. Run the voicemail notification types migration:
```bash
psql -f migrations/033_add_voicemail_notification_types.sql
```

2. Verify notification types are created:
```sql
SELECT name, display_name, severity FROM notification_types 
WHERE name LIKE 'voicemail_%' OR name IN ('new_voicemail_received', 'high_priority_voicemail', 'daily_voicemail_summary');
```

## 🚀 Deployment

### Migration Order

1. `027_create_notification_system.sql` - Base notification system
2. `032_create_voicemail_system.sql` - Voicemail system
3. `033_add_voicemail_notification_types.sql` - Voicemail notification types

### Production Considerations

1. **Cooldown Tuning** - Adjust cooldown periods based on organization size and activity
2. **Template Customization** - Organizations may want custom notification templates
3. **Channel Preferences** - Users should be able to configure notification channels
4. **Monitoring** - Monitor notification delivery rates and failures
5. **Rate Limiting** - Consider API rate limits for notification triggers

## 📈 Monitoring and Analytics

### Key Metrics

- Notification delivery rates by type
- Cooldown trigger frequency
- Template variable replacement errors
- User engagement with voicemail notifications
- Channel preference distributions

### Logging

All voicemail notifications are logged with the following information:
- Organization ID
- Notification type
- Success/failure status
- Cooldown information
- Template variables used

## 🔒 Security

### Permissions

- `notifications:system` - Required for triggering voicemail notifications
- `notifications:manage` - Required for cooldown management
- Organization membership - Required for viewing notifications

### Data Privacy

- Transcription previews are limited to 100 characters
- Caller information is only shared within organization scope
- Sensitive data is not stored in notification metadata

## 🆘 Troubleshooting

### Common Issues

1. **Notifications not being triggered**
   - Check VoicemailService integration points
   - Verify notification types exist in database
   - Check service availability and imports

2. **Template variables not replaced**
   - Verify variable names match template schema
   - Check for null/undefined values in notification data

3. **Cooldown issues**
   - Use cooldown status endpoint to check current state
   - Clear cooldowns manually if needed for testing

4. **Database errors**
   - Verify organization and user IDs exist
   - Check RLS policies and permissions

### Debug Commands

```bash
# Check notification types
SELECT * FROM notification_types WHERE name LIKE 'voicemail_%';

# Check recent notifications
SELECT * FROM notifications WHERE created_at > NOW() - INTERVAL '1 hour';

# Check notification delivery logs
SELECT * FROM notification_delivery_log WHERE created_at > NOW() - INTERVAL '1 hour';
```

This comprehensive voicemail notification system provides robust, scalable, and user-friendly notification capabilities for all voicemail-related events in the ClearVoice platform.