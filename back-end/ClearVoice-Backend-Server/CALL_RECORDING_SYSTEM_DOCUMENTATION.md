# Call Recording System Documentation

## Overview

The Call Recording System provides automatic call recording capabilities for all Ultravox calls with organization-based access control and frontend toggle functionality.

## Architecture

### Key Components

1. **Automatic Recording Storage** - All calls are automatically recorded and stored in Supabase buckets
2. **Database Integration** - Recording references stored in the `calls` table
3. **Frontend Toggle** - Per-receptionist call recording access control
4. **Organization-based Access** - Recordings only accessible to their respective organizations

### Database Schema

#### New Fields Added

**calls table:**
- `recording_url` (TEXT) - Path to the recording in Supabase storage

**receptionist_configs table:**
- `call_recording_enabled` (BOOLEAN) - Whether call recordings are accessible for this receptionist (default: false)

#### Storage Structure

**Supabase Bucket:** `call-recordings`
**File Structure:** `{organization_id}/{call_id}.mp3`

## How It Works

### 1. Automatic Recording Process

When an Ultravox call ends, the system automatically:

1. **Downloads** the WAV recording from Ultravox API
2. **Converts** to MP3 format (if needed)
3. **Uploads** to Supabase storage bucket with organization-based folder structure
4. **Updates** the calls table with the recording URL reference

This happens for **ALL** calls regardless of frontend settings.

### 2. Access Control

- **Storage Level**: Organization-based folder structure prevents cross-organization access
- **Database Level**: RLS policies ensure organizations only see their own call records
- **Frontend Level**: `call_recording_enabled` flag controls UI visibility per receptionist

### 3. Frontend Integration

When creating/editing a receptionist:
- Toggle "Enable Call Recordings" checkbox
- This controls whether recordings are shown in the frontend
- Does NOT affect automatic recording storage (always happens)

## API Endpoints

### Recording Management

#### Get Recording URL
```http
GET /api/v1/telephony/recordings/:callId
Headers: Authorization: Bearer <token>, X-Organization-ID: <org-id>
```

#### Get Organization Recordings
```http
GET /api/v1/telephony/recordings?page=1&pageSize=50
Headers: Authorization: Bearer <token>, X-Organization-ID: <org-id>
```

#### Enable/Disable Recording Access
```http
PUT /api/v1/telephony/recordings/receptionist/:receptionistId/settings
Headers: Authorization: Bearer <token>, X-Organization-ID: <org-id>
Body: { "enabled": true }
```

#### Get Recording Settings
```http
GET /api/v1/telephony/recordings/receptionist/:receptionistId/settings
Headers: Authorization: Bearer <token>, X-Organization-ID: <org-id>
```

### Processing Webhook
```http
POST /api/v1/telephony/recordings/webhook/ultravox
Body: { "callId": "uuid", "status": "ended", "organizationId": "uuid" }
```

## Python Script Usage

The enhanced Python script [`ultravox_supabase_recorder.py`](recordingdownloader/ultravox_supabase_recorder.py) provides CLI access:

### Basic Usage

```bash
# Process single recording
python ultravox_supabase_recorder.py CALL_ID

# Process with specific organization
python ultravox_supabase_recorder.py CALL_ID --org-id ORG_UUID

# List all recordings for organization
python ultravox_supabase_recorder.py --list-org ORG_UUID

# Get signed URL for recording
python ultravox_supabase_recorder.py --get-url CALL_ID --org-id ORG_UUID
```

### Installation

```bash
cd recordingdownloader
pip install -r requirements.txt
```

### Environment Variables Required

```env
ULTRAVOX_API_KEY=your_ultravox_api_key
SUPABASE_URL=your_supabase_url
SUPABASE_SERVICE_ROLE_KEY=your_service_role_key
```

## Implementation Details

### CallRecordingService Class

**Location:** [`src/domains/telephony/services/CallRecordingService.js`](src/domains/telephony/services/CallRecordingService.js)

**Key Methods:**
- `processCallRecording(ultravoxCallId, organizationId)` - Main processing entry point
- `downloadRecordingFromUltravox(callId)` - Download from Ultravox API
- `uploadToSupabaseStorage(audioBuffer, organizationId, callId)` - Upload to Supabase
- `getCallRecording(callId, organizationId)` - Get signed URL for access
- `getOrganizationRecordings(organizationId, options)` - List recordings with pagination

### Automatic Integration

The system integrates with the existing Ultravox webhook at [`index.js:5845`](index.js:5845) and automatically processes recordings when calls end.

### Security Features

1. **Organization Isolation** - Recordings stored in organization-specific folders
2. **Signed URLs** - Temporary access URLs with 1-hour expiry
3. **RLS Policies** - Database-level access control
4. **Permission Checks** - API endpoints require proper authentication

## Frontend Integration Guide

### 1. Receptionist Creation/Edit Form

Add checkbox for call recording:

```jsx
<FormField>
  <label>
    <input 
      type="checkbox" 
      checked={callRecordingEnabled}
      onChange={(e) => setCallRecordingEnabled(e.target.checked)}
    />
    Enable Call Recordings
  </label>
</FormField>
```

### 2. Save Receptionist Settings

```javascript
const updateRecordingSettings = async (receptionistId, enabled) => {
  const response = await fetch(`/api/v1/telephony/recordings/receptionist/${receptionistId}/settings`, {
    method: 'PUT',
    headers: {
      'Authorization': `Bearer ${token}`,
      'X-Organization-ID': organizationId,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({ enabled })
  });
  
  return response.json();
};
```

### 3. Display Call Recordings

```javascript
const getCallRecordings = async (page = 1, pageSize = 50) => {
  const response = await fetch(`/api/v1/telephony/recordings?page=${page}&pageSize=${pageSize}`, {
    headers: {
      'Authorization': `Bearer ${token}`,
      'X-Organization-ID': organizationId
    }
  });
  
  const data = await response.json();
  return data.recordings;
};

const getRecordingUrl = async (callId) => {
  const response = await fetch(`/api/v1/telephony/recordings/${callId}`, {
    headers: {
      'Authorization': `Bearer ${token}`,
      'X-Organization-ID': organizationId
    }
  });
  
  const data = await response.json();
  return data.recordingUrl; // Signed URL, expires in 1 hour
};
```

## Database Migration

Run the migration to add required fields:

```sql
-- Run this migration
\i migrations/036_create_call_recording_system.sql
```

## Testing

### Test Recording Processing

```bash
# Test with a real Ultravox call ID
python recordingdownloader/ultravox_supabase_recorder.py YOUR_CALL_ID
```

### Test API Endpoints

```bash
# Get recordings for organization
curl -H "Authorization: Bearer $TOKEN" \
     -H "X-Organization-ID: $ORG_ID" \
     "http://localhost:6000/api/v1/telephony/recordings"

# Enable recording for receptionist
curl -X PUT \
     -H "Authorization: Bearer $TOKEN" \
     -H "X-Organization-ID: $ORG_ID" \
     -H "Content-Type: application/json" \
     -d '{"enabled": true}' \
     "http://localhost:6000/api/v1/telephony/recordings/receptionist/$RECEPTIONIST_ID/settings"
```

## Troubleshooting

### Common Issues

1. **Missing ffmpeg**: Install ffmpeg for audio conversion
2. **Supabase permissions**: Ensure service role key has storage access
3. **Bucket creation**: Service automatically creates bucket on first use
4. **Rate limiting**: Built-in retry logic for API calls

### Logs to Monitor

```javascript
// Recording processing logs
[CallRecording] Processing recording for Ultravox call
[CallRecording] ✅ Successfully processed recording
[CallRecording] ❌ Failed to process recording

// Webhook integration logs  
[UltravoxWebhook] Starting recording processing
```

## File Structure

```
recordingdownloader/
├── ultravox_recorder_gui.py          # Original GUI script
├── ultravox_supabase_recorder.py     # New Supabase-integrated script
├── requirements.txt                  # Python dependencies
├── run_supabase_recorder.bat         # Windows batch file
└── run_ultravox_gui.bat             # Original batch file

src/domains/telephony/
├── services/CallRecordingService.js  # Main service class
└── routes/call-recording-routes.js   # API endpoints

migrations/
└── 036_create_call_recording_system.sql  # Database schema
```

## Security Considerations

1. **Storage Access**: Only service role can write to bucket
2. **URL Expiry**: Signed URLs expire after 1 hour
3. **Organization Scoping**: All operations are organization-scoped
4. **RLS Policies**: Database-level row-level security

## Performance Notes

1. **Async Processing**: Recording processing happens asynchronously after call ends
2. **Webhook Optimization**: Non-blocking implementation prevents webhook delays
3. **Signed URLs**: Generated on-demand to avoid storage costs
4. **Pagination**: Large recording lists use pagination for performance

## Future Enhancements

1. **Audio Format Options** - Support for different audio formats
2. **Batch Processing** - Process multiple recordings simultaneously  
3. **Transcription Integration** - Link recordings with call transcripts
4. **Analytics Integration** - Recording-based analytics and insights
5. **Retention Policies** - Automatic cleanup of old recordings