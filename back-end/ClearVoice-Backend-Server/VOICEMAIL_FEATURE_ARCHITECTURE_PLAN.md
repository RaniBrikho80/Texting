# Voicemail Feature Architecture Plan

## Overview
Implementation of a voicemail feature for the ClearVoice receptionist system that allows callers to leave messages when requested. The system will use dedicated Twilio phone numbers per organization, integrate with Deepgram for transcription, and provide dashboard access to voicemails.

## System Architecture

### High-Level Flow
1. **Caller Request**: Caller asks to leave a message during conversation with AI receptionist
2. **AI Decision**: Receptionist AI uses `transferToVoicemail` tool based on prompt logic and configuration
3. **Transfer Execution**: Call transferred to organization's dedicated voicemail number via Twilio
4. **Recording**: Twilio records the voicemail message with configured TwiML
5. **Webhook Processing**: Recording completion webhook triggers download and processing
6. **Transcription**: Audio file sent to Deepgram API for transcription
7. **Storage**: Recording and transcription stored in database with metadata
8. **Notification**: Organization notified via existing notification system
9. **Dashboard Access**: Voicemails accessible through frontend dashboard with playback

### Architecture Diagram
```
┌─────────┐    ┌──────────────┐    ┌─────────────────┐    ┌─────────────────┐
│ Caller  │───▶│ AI           │───▶│ transferTo      │───▶│ Dedicated       │
│         │    │ Receptionist │    │ Voicemail Tool  │    │ Voicemail #     │
└─────────┘    └──────────────┘    └─────────────────┘    └─────────────────┘
                                                                    │
┌─────────────────────────────────────────────────────────────────┘
│
▼
┌─────────────────┐    ┌──────────────┐    ┌─────────────────┐
│ Twilio          │───▶│ Recording    │───▶│ VoicemailService│
│ Records Message │    │ Webhook      │    │ Downloads Audio │
└─────────────────┘    └──────────────┘    └─────────────────┘
                                                    │
┌───────────────────────────────────────────────────┘
│
▼
┌─────────────────┐    ┌──────────────┐    ┌─────────────────┐
│ Deepgram API    │───▶│ Transcription│───▶│ Database        │
│ Transcribes     │    │ Processing   │    │ Storage         │
└─────────────────┘    └──────────────┘    └─────────────────┘
                                                    │
┌───────────────────────────────────────────────────┘
│
▼
┌─────────────────┐    ┌──────────────┐
│ Notification    │───▶│ Frontend     │
│ System          │    │ Dashboard    │
└─────────────────┘    └──────────────┘
```

## Database Schema

### 1. New Tables

#### voicemails
```sql
CREATE TABLE voicemails (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    
    -- Caller Information
    caller_phone_number VARCHAR(20) NOT NULL,
    caller_name VARCHAR(255),
    caller_id VARCHAR(50), -- Original Twilio From number
    
    -- Voicemail System Info
    voicemail_number VARCHAR(20) NOT NULL, -- The dedicated voicemail number called
    receptionist_agent_id UUID REFERENCES ai_agents(id), -- Which receptionist transferred
    
    -- Twilio Integration
    twilio_call_sid VARCHAR(50) UNIQUE NOT NULL,
    twilio_recording_sid VARCHAR(50) UNIQUE,
    recording_url TEXT, -- Twilio recording URL
    recording_duration INTEGER, -- Duration from Twilio
    
    -- File Storage
    audio_file_path TEXT, -- Local/S3 storage path
    audio_file_size BIGINT, -- File size in bytes
    audio_format VARCHAR(10) DEFAULT 'mp3',
    
    -- Transcription
    transcription TEXT,
    transcription_confidence DECIMAL(5,4), -- Deepgram confidence score (0-1)
    transcription_status VARCHAR(20) DEFAULT 'pending' 
        CHECK (transcription_status IN ('pending', 'processing', 'completed', 'failed', 'skipped')),
    transcription_error TEXT, -- Error message if transcription fails
    deepgram_request_id VARCHAR(100), -- Deepgram request tracking
    
    -- Management
    status VARCHAR(20) DEFAULT 'new' 
        CHECK (status IN ('new', 'listened', 'archived', 'deleted')),
    priority VARCHAR(10) DEFAULT 'normal' 
        CHECK (priority IN ('low', 'normal', 'high', 'urgent')),
    
    -- Metadata and Tracking
    metadata JSONB DEFAULT '{}',
    tags TEXT[], -- Searchable tags
    
    -- Timestamps
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW(),
    listened_at TIMESTAMPTZ,
    listened_by UUID REFERENCES users(id),
    archived_at TIMESTAMPTZ,
    archived_by UUID REFERENCES users(id)
);

-- Indexes for performance
CREATE INDEX idx_voicemails_organization_id ON voicemails(organization_id);
CREATE INDEX idx_voicemails_created_at ON voicemails(created_at DESC);
CREATE INDEX idx_voicemails_status ON voicemails(status);
CREATE INDEX idx_voicemails_caller_phone ON voicemails(caller_phone_number);
CREATE INDEX idx_voicemails_twilio_call_sid ON voicemails(twilio_call_sid);
CREATE INDEX idx_voicemails_transcription_search ON voicemails USING gin(to_tsvector('english', transcription));
```

#### voicemail_notifications (Optional - for advanced notification tracking)
```sql
CREATE TABLE voicemail_notifications (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    voicemail_id UUID NOT NULL REFERENCES voicemails(id) ON DELETE CASCADE,
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    notification_type VARCHAR(50) NOT NULL, -- 'new_voicemail', 'urgent_voicemail'
    notification_status VARCHAR(20) DEFAULT 'pending'
        CHECK (notification_status IN ('pending', 'sent', 'failed', 'skipped')),
    sent_at TIMESTAMPTZ,
    error_message TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW()
);
```

### 2. Table Updates

#### receptionist_configs
```sql
ALTER TABLE receptionist_configs 
ADD COLUMN voicemail_enabled BOOLEAN DEFAULT false,
ADD COLUMN voicemail_number VARCHAR(20),
ADD COLUMN voicemail_greeting TEXT DEFAULT 'Please leave your message after the tone, and we will get back to you as soon as possible.',
ADD COLUMN voicemail_max_duration INTEGER DEFAULT 180; -- 3 minutes max
```

#### organizations
```sql
ALTER TABLE organizations 
ADD COLUMN default_voicemail_number VARCHAR(20) UNIQUE,
ADD COLUMN voicemail_settings JSONB DEFAULT '{}';
```

## Technical Components

### 1. VoicemailService Class

**Location**: `src/domains/telephony/services/VoicemailService.js`

**Key Methods**:
- `provisionVoicemailNumber(organization_id, area_code?)` - Purchase dedicated voicemail number
- `handleRecordingWebhook(payload)` - Process Twilio recording webhooks
- `downloadRecording(recording_url, voicemail_id)` - Download and store audio files
- `transcribeVoicemail(voicemail_id, audio_path)` - Send to Deepgram for transcription
- `getVoicemails(organization_id, filters)` - Retrieve voicemails with filtering
- `markAsListened(voicemail_id, user_id)` - Update voicemail status
- `deleteVoicemail(voicemail_id)` - Soft delete voicemail

### 2. Ultravox Tool Integration

**Location**: `src/domains/telephony/services/ultravox.js`

**New Tool**: Add to `selectedTools` array:
```javascript
{
    temporaryTool: {
        modelToolName: 'transferToVoicemail',
        description: 'Transfer caller to voicemail system when they want to leave a message',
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
                    description: 'Reason for voicemail transfer (e.g., "caller requested voicemail", "after hours")'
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

### 3. Voicemail Transfer Handler

**Location**: `src/domains/telephony/routes/voicemail-routes.js`

**Endpoints**:
- `POST /api/v1/voicemail/transfer` - Handle voicemail transfer requests from Ultravox
- `POST /api/v1/voicemail/recording-webhook` - Handle Twilio recording completion
- `GET /api/v1/voicemail/:organization_id` - List voicemails for organization
- `GET /api/v1/voicemail/:id/audio` - Stream voicemail audio
- `PATCH /api/v1/voicemail/:id/status` - Update voicemail status

### 4. TwiML Voicemail Handler

**Location**: `src/domains/telephony/routes/voicemail-twiml.js`

**Endpoint**: `POST /api/v1/voicemail/record/:organization_id`

**TwiML Response**:
```xml
<Response>
    <Say>Please leave your message after the tone, and we will get back to you as soon as possible.</Say>
    <Record
        action="/api/v1/voicemail/recording-webhook"
        method="POST"
        maxLength="180"
        transcribe="false"
        recordingStatusCallback="/api/v1/voicemail/recording-status"
        recordingStatusCallbackMethod="POST"
        playBeep="true"
    />
    <Say>Thank you for your message. Goodbye.</Say>
</Response>
```

### 5. Deepgram Integration

**Location**: `src/domains/telephony/services/DeepgramService.js`

**Features**:
- Audio file transcription
- Confidence scoring
- Webhook handling for async transcription
- Error handling and retry logic

## Implementation Strategy

### Phase 1: Core Infrastructure
1. Database migrations and schema updates
2. VoicemailService basic implementation
3. Voicemail number provisioning logic

### Phase 2: Twilio Integration
1. TwiML voicemail recording handlers
2. Recording webhook processing
3. Audio file download and storage

### Phase 3: Transcription Service
1. Deepgram API integration
2. Async transcription processing
3. Transcription webhook handling

### Phase 4: Tool Integration
1. Add transferToVoicemail tool to Ultravox
2. Update transfer system for voicemail mode
3. Prompt template enhancements

### Phase 5: Frontend Integration
1. Voicemail API endpoints
2. Dashboard components
3. Notification integration

## Configuration Options

### Organization Level
```json
{
  "voicemail_settings": {
    "enabled": true,
    "default_greeting": "Custom greeting message",
    "max_duration": 180,
    "transcription_enabled": true,
    "notification_preferences": {
      "immediate": true,
      "digest": "daily",
      "urgent_keywords": ["urgent", "emergency"]
    }
  }
}
```

### Receptionist Level
```json
{
  "voicemail_enabled": true,
  "voicemail_number": "+15551234567",
  "voicemail_greeting": "Thank you for calling [business_name]. Please leave your message after the tone."
}
```

## Security Considerations

- **Audio Storage**: Encrypted storage for sensitive voicemail content
- **Access Control**: Role-based access to voicemails within organization
- **Transcription Privacy**: Secure Deepgram API key management
- **Webhook Security**: Signature verification for all webhooks
- **Data Retention**: Configurable retention policies for voicemails

## Cost Optimization

- **Smart Transcription**: Only transcribe voicemails above minimum duration
- **Compression**: Audio file compression to reduce storage costs
- **Batch Processing**: Batch transcription requests to Deepgram
- **Cache Strategy**: Cache frequently accessed voicemails

## Monitoring and Analytics

- **Voicemail Metrics**: Track voicemail volume, listen rates, response times
- **Quality Monitoring**: Transcription accuracy, audio quality metrics
- **Usage Analytics**: Popular times, caller patterns, resolution tracking

## Error Handling

- **Recording Failures**: Fallback mechanisms and retry logic
- **Transcription Errors**: Graceful degradation when transcription fails
- **Storage Issues**: Multiple storage backends and failover
- **Notification Failures**: Retry mechanisms for critical notifications

## Future Enhancements

- **Smart Categorization**: AI-powered voicemail categorization
- **Auto-Response**: Generate suggested responses based on transcription
- **Integration APIs**: Third-party CRM integration for voicemail data
- **Advanced Analytics**: Sentiment analysis and call intent detection

This architecture provides a robust, scalable voicemail system that integrates seamlessly with your existing receptionist infrastructure while maintaining the flexibility for future enhancements.

## Implementation Details

### Database Migration (migrations/032_add_voicemail_system.sql)

```sql
-- =====================================================
-- VOICEMAIL SYSTEM MIGRATION
-- =====================================================
-- This migration adds voicemail functionality to the receptionist system

-- 1. Create voicemails table for storing voicemail messages
CREATE TABLE IF NOT EXISTS voicemails (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    
    -- Caller Information
    caller_phone_number VARCHAR(20) NOT NULL,
    caller_name VARCHAR(255),
    caller_id VARCHAR(50), -- Original Twilio From number
    
    -- Voicemail System Info
    voicemail_number VARCHAR(20) NOT NULL, -- The dedicated voicemail number called
    receptionist_agent_id UUID REFERENCES ai_agents(id), -- Which receptionist transferred
    
    -- Twilio Integration
    twilio_call_sid VARCHAR(50) UNIQUE NOT NULL,
    twilio_recording_sid VARCHAR(50) UNIQUE,
    recording_url TEXT, -- Twilio recording URL
    recording_duration INTEGER, -- Duration from Twilio in seconds
    
    -- File Storage
    audio_file_path TEXT, -- Local/S3 storage path
    audio_file_size BIGINT, -- File size in bytes
    audio_format VARCHAR(10) DEFAULT 'mp3',
    
    -- Transcription (Deepgram)
    transcription TEXT,
    transcription_confidence DECIMAL(5,4), -- Deepgram confidence score (0-1)
    transcription_status VARCHAR(20) DEFAULT 'pending'
        CHECK (transcription_status IN ('pending', 'processing', 'completed', 'failed', 'skipped')),
    transcription_error TEXT, -- Error message if transcription fails
    deepgram_request_id VARCHAR(100), -- Deepgram request tracking
    
    -- Management
    status VARCHAR(20) DEFAULT 'new'
        CHECK (status IN ('new', 'listened', 'archived', 'deleted')),
    priority VARCHAR(10) DEFAULT 'normal'
        CHECK (priority IN ('low', 'normal', 'high', 'urgent')),
    
    -- Metadata and Tracking
    metadata JSONB DEFAULT '{}',
    tags TEXT[], -- Searchable tags
    
    -- Timestamps
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW(),
    listened_at TIMESTAMPTZ,
    listened_by UUID REFERENCES users(id),
    archived_at TIMESTAMPTZ,
    archived_by UUID REFERENCES users(id)
);

-- 2. Add voicemail-related columns to receptionist_configs
ALTER TABLE receptionist_configs
ADD COLUMN IF NOT EXISTS voicemail_enabled BOOLEAN DEFAULT false,
ADD COLUMN IF NOT EXISTS voicemail_number VARCHAR(20),
ADD COLUMN IF NOT EXISTS voicemail_greeting TEXT DEFAULT 'Please leave your message after the tone, and we will get back to you as soon as possible.',
ADD COLUMN IF NOT EXISTS voicemail_max_duration INTEGER DEFAULT 180; -- 3 minutes max

-- 3. Add voicemail number to organizations table
ALTER TABLE organizations
ADD COLUMN IF NOT EXISTS default_voicemail_number VARCHAR(20) UNIQUE,
ADD COLUMN IF NOT EXISTS voicemail_settings JSONB DEFAULT '{}';

-- 4. Create indexes for performance
CREATE INDEX IF NOT EXISTS idx_voicemails_organization_id ON voicemails(organization_id);
CREATE INDEX IF NOT EXISTS idx_voicemails_created_at ON voicemails(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_voicemails_status ON voicemails(status);
CREATE INDEX IF NOT EXISTS idx_voicemails_caller_phone ON voicemails(caller_phone_number);
CREATE INDEX IF NOT EXISTS idx_voicemails_twilio_call_sid ON voicemails(twilio_call_sid);
CREATE INDEX IF NOT EXISTS idx_voicemails_transcription_status ON voicemails(transcription_status);
CREATE INDEX IF NOT EXISTS idx_voicemails_priority ON voicemails(priority);

-- 5. Create full-text search index for transcriptions
CREATE INDEX IF NOT EXISTS idx_voicemails_transcription_search
ON voicemails USING gin(to_tsvector('english', transcription));

-- 6. Add RLS policies for voicemails
ALTER TABLE voicemails ENABLE ROW LEVEL SECURITY;

-- Service role bypass for voicemails
CREATE POLICY "voicemails_service_role_all" ON voicemails
FOR ALL
USING (auth.role() = 'service_role')
WITH CHECK (auth.role() = 'service_role');

-- Organization members can access voicemails for their organization
CREATE POLICY "voicemails_organization_access" ON voicemails
FOR ALL
USING (
    auth.role() = 'authenticated'
    AND organization_id IN (
        SELECT organization_id
        FROM user_roles
        WHERE user_id = auth.uid()
    )
)
WITH CHECK (
    auth.role() = 'authenticated'
    AND organization_id IN (
        SELECT organization_id
        FROM user_roles
        WHERE user_id = auth.uid()
    )
);

-- 7. Grant permissions
GRANT ALL ON voicemails TO service_role;
GRANT SELECT, INSERT, UPDATE ON voicemails TO authenticated;

-- 8. Add updated_at trigger for voicemails
CREATE TRIGGER update_voicemails_updated_at
    BEFORE UPDATE ON voicemails
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

-- 9. Create function to get organization voicemail settings
CREATE OR REPLACE FUNCTION get_organization_voicemail_settings(org_id UUID)
RETURNS TABLE (
    voicemail_enabled BOOLEAN,
    voicemail_number VARCHAR(20),
    voicemail_greeting TEXT,
    max_duration INTEGER
) AS $$
BEGIN
    RETURN QUERY
    SELECT
        rc.voicemail_enabled,
        rc.voicemail_number,
        rc.voicemail_greeting,
        rc.voicemail_max_duration
    FROM receptionist_configs rc
    WHERE rc.organization_id = org_id
    AND rc.voicemail_enabled = true
    LIMIT 1;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 10. Create function to provision voicemail number for organization
CREATE OR REPLACE FUNCTION provision_voicemail_number(org_id UUID, phone_number VARCHAR(20))
RETURNS BOOLEAN AS $$
BEGIN
    -- Update organization's default voicemail number
    UPDATE organizations
    SET default_voicemail_number = phone_number,
        voicemail_settings = COALESCE(voicemail_settings, '{}') || '{"provisioned_at": "' || NOW() || '"}'
    WHERE id = org_id;
    
    -- Update receptionist configs to use this number
    UPDATE receptionist_configs
    SET voicemail_number = phone_number,
        voicemail_enabled = true
    WHERE organization_id = org_id;
    
    RETURN true;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

COMMENT ON TABLE voicemails IS 'Stores voicemail messages with recordings and transcriptions';
COMMENT ON COLUMN voicemails.transcription_confidence IS 'Deepgram transcription confidence score (0-1)';
COMMENT ON COLUMN voicemails.metadata IS 'Additional metadata including caller context, transfer reason, etc.';
COMMENT ON COLUMN receptionist_configs.voicemail_enabled IS 'Whether voicemail feature is enabled for this receptionist';
COMMENT ON COLUMN organizations.default_voicemail_number IS 'Dedicated phone number for organization voicemails';
```

### VoicemailService Implementation (src/domains/telephony/services/VoicemailService.js)

```javascript
import { createClient } from '@supabase/supabase-js';
import https from 'https';
import fs from 'fs/promises';
import path from 'path';
import { logInfo, logError, logWarn } from '../../../shared/logger.js';
import { getTwilioClientForOrganization } from './dids.js';
import { purchaseNewDID } from './dids.js';

export class VoicemailService {
    constructor() {
        this.supabase = createClient(
            process.env.SUPABASE_URL,
            process.env.SUPABASE_SERVICE_ROLE_KEY,
            {
                auth: {
                    autoRefreshToken: false,
                    persistSession: false
                }
            }
        );
        this.deepgramApiKey = process.env.DEEPGRAM_API_KEY;
        this.storageBasePath = process.env.VOICEMAIL_STORAGE_PATH || './storage/voicemails';
        this.baseUrl = process.env.BASE_URL || 'https://clearaivoice.com';
    }

    /**
     * Provision a dedicated voicemail number for an organization
     */
    async provisionVoicemailNumber(organization_id, area_code = null) {
        try {
            logInfo('VoicemailService', `Provisioning voicemail number for org ${organization_id}`);
            
            // Check if organization already has a voicemail number
            const { data: existing, error: existingError } = await this.supabase
                .from('organizations')
                .select('default_voicemail_number')
                .eq('id', organization_id)
                .single();
                
            if (existingError) {
                throw new Error(`Failed to check existing voicemail number: ${existingError.message}`);
            }
            
            if (existing.default_voicemail_number) {
                logInfo('VoicemailService', `Organization ${organization_id} already has voicemail number: ${existing.default_voicemail_number}`);
                return existing.default_voicemail_number;
            }
            
            // Purchase new number for voicemail
            const voicemailNumber = await purchaseNewDID(area_code || '555', organization_id);
            
            if (!voicemailNumber) {
                throw new Error('Failed to purchase voicemail number');
            }
            
            // Configure the number for voicemail recording
            await this.configureVoicemailNumber(voicemailNumber, organization_id);
            
            // Update organization and receptionist configs
            await this.supabase.rpc('provision_voicemail_number', {
                org_id: organization_id,
                phone_number: voicemailNumber
            });
            
            logInfo('VoicemailService', `Successfully provisioned voicemail number ${voicemailNumber} for org ${organization_id}`);
            return voicemailNumber;
            
        } catch (error) {
            logError('VoicemailService', `Failed to provision voicemail number for org ${organization_id}`, error);
            throw error;
        }
    }

    /**
     * Configure Twilio number for voicemail recording
     */
    async configureVoicemailNumber(phoneNumber, organization_id) {
        try {
            const twilioClient = await getTwilioClientForOrganization(organization_id);
            const voicemailUrl = `${this.baseUrl}/api/v1/voicemail/record/${organization_id}`;
            
            // Find and configure the phone number
            const numbers = await twilioClient.incomingPhoneNumbers.list({
                phoneNumber: phoneNumber,
                limit: 1
            });
            
            if (numbers.length === 0) {
                throw new Error(`Phone number ${phoneNumber} not found in Twilio account`);
            }
            
            await twilioClient.incomingPhoneNumbers(numbers[0].sid).update({
                voiceUrl: voicemailUrl,
                voiceMethod: 'POST'
            });
            
            logInfo('VoicemailService', `Configured voicemail number ${phoneNumber} with URL ${voicemailUrl}`);
            
        } catch (error) {
            logError('VoicemailService', `Failed to configure voicemail number ${phoneNumber}`, error);
            throw error;
        }
    }

    /**
     * Handle transfer to voicemail request from Ultravox
     */
    async handleVoicemailTransfer(callId, organization_id, reason = null, caller_context = null) {
        try {
            logInfo('VoicemailService', `Processing voicemail transfer for call ${callId}`);
            
            // Get organization's voicemail settings
            const { data: settings, error: settingsError } = await this.supabase
                .rpc('get_organization_voicemail_settings', { org_id: organization_id });
                
            if (settingsError || !settings || settings.length === 0) {
                throw new Error('Voicemail not enabled or configured for this organization');
            }
            
            const voicemailSettings = settings[0];
            
            if (!voicemailSettings.voicemail_enabled || !voicemailSettings.voicemail_number) {
                throw new Error('Voicemail not properly configured for organization');
            }
            
            // Transfer call to voicemail number using existing transfer system
            const transferResult = await this.initiateVoicemailTransfer(
                callId,
                voicemailSettings.voicemail_number,
                organization_id,
                reason,
                caller_context
            );
            
            return {
                success: true,
                voicemail_number: voicemailSettings.voicemail_number,
                transfer_id: transferResult.transferId,
                message: 'Call transferred to voicemail system'
            };
            
        } catch (error) {
            logError('VoicemailService', `Failed to transfer call ${callId} to voicemail`, error);
            throw error;
        }
    }

    /**
     * Process Twilio recording webhook
     */
    async handleRecordingWebhook(payload) {
        try {
            const { CallSid, RecordingSid, RecordingUrl, RecordingDuration } = payload;
            
            logInfo('VoicemailService', `Processing recording webhook for call ${CallSid}`);
            
            // Create voicemail record
            const voicemailData = {
                twilio_call_sid: CallSid,
                twilio_recording_sid: RecordingSid,
                recording_url: RecordingUrl,
                recording_duration: parseInt(RecordingDuration) || 0,
                caller_phone_number: payload.From || 'unknown',
                voicemail_number: payload.To || 'unknown',
                organization_id: await this.getOrganizationFromVoicemailNumber(payload.To)
            };
            
            const { data: voicemail, error: insertError } = await this.supabase
                .from('voicemails')
                .insert(voicemailData)
                .select()
                .single();
                
            if (insertError) {
                throw new Error(`Failed to create voicemail record: ${insertError.message}`);
            }
            
            // Queue for download and transcription
            await this.queueVoicemailProcessing(voicemail.id);
            
            return { success: true, voicemail_id: voicemail.id };
            
        } catch (error) {
            logError('VoicemailService', 'Failed to process recording webhook', error);
            throw error;
        }
    }

    /**
     * Download and transcribe voicemail
     */
    async processVoicemail(voicemail_id) {
        try {
            // Download audio file
            const audioPath = await this.downloadRecording(voicemail_id);
            
            // Transcribe with Deepgram
            await this.transcribeVoicemail(voicemail_id, audioPath);
            
            // Send notification
            await this.sendVoicemailNotification(voicemail_id);
            
        } catch (error) {
            logError('VoicemailService', `Failed to process voicemail ${voicemail_id}`, error);
            
            // Update transcription status to failed
            await this.supabase
                .from('voicemails')
                .update({
                    transcription_status: 'failed',
                    transcription_error: error.message
                })
                .eq('id', voicemail_id);
        }
    }

    /**
     * Retrieve voicemails for organization with filtering
     */
    async getVoicemails(organization_id, filters = {}) {
        try {
            let query = this.supabase
                .from('voicemails')
                .select(`
                    *,
                    listened_by_user:users!voicemails_listened_by_fkey(email, full_name)
                `)
                .eq('organization_id', organization_id);
                
            // Apply filters
            if (filters.status) {
                query = query.eq('status', filters.status);
            }
            if (filters.priority) {
                query = query.eq('priority', filters.priority);
            }
            if (filters.date_from) {
                query = query.gte('created_at', filters.date_from);
            }
            if (filters.date_to) {
                query = query.lte('created_at', filters.date_to);
            }
            if (filters.caller_phone) {
                query = query.eq('caller_phone_number', filters.caller_phone);
            }
            
            const { data, error } = await query
                .order('created_at', { ascending: false })
                .limit(filters.limit || 50);
                
            if (error) {
                throw new Error(`Failed to fetch voicemails: ${error.message}`);
            }
            
            return data;
            
        } catch (error) {
            logError('VoicemailService', `Failed to get voicemails for org ${organization_id}`, error);
            throw error;
        }
    }
}
```

### TwiML Voicemail Handler (src/domains/telephony/routes/voicemail-twiml.js)

```javascript
import express from 'express';
import twilio from 'twilio';
import { createClient } from '@supabase/supabase-js';
import { logInfo, logError } from '../../../shared/logger.js';

const router = express.Router();
const { VoiceResponse } = twilio.twiml;

const supabase = createClient(
    process.env.SUPABASE_URL,
    process.env.SUPABASE_SERVICE_ROLE_KEY,
    {
        auth: {
            autoRefreshToken: false,
            persistSession: false
        }
    }
);

/**
 * POST /api/v1/voicemail/record/:organization_id
 * TwiML endpoint for recording voicemails
 */
router.post('/record/:organization_id', async (req, res) => {
    try {
        const { organization_id } = req.params;
        const { From: callerNumber, To: voicemailNumber, CallSid } = req.body;
        
        logInfo('VoicemailTwiML', `Voicemail recording request for org ${organization_id}`, {
            caller: callerNumber,
            voicemail_number: voicemailNumber,
            call_sid: CallSid
        });
        
        // Get organization voicemail settings
        const { data: settings, error: settingsError } = await supabase
            .rpc('get_organization_voicemail_settings', { org_id: organization_id });
            
        if (settingsError || !settings || settings.length === 0) {
            logError('VoicemailTwiML', `Voicemail not configured for org ${organization_id}`);
            
            const twiml = new VoiceResponse();
            twiml.say('Voicemail is not available. Please try again later.');
            twiml.hangup();
            
            return res.type('text/xml').send(twiml.toString());
        }
        
        const voicemailConfig = settings[0];
        const greeting = voicemailConfig.voicemail_greeting ||
            'Please leave your message after the tone, and we will get back to you as soon as possible.';
        const maxDuration = voicemailConfig.max_duration || 180;
        
        // Generate TwiML for voicemail recording
        const twiml = new VoiceResponse();
        
        twiml.say({
            voice: 'alice'
        }, greeting);
        
        twiml.record({
            action: `${process.env.BASE_URL}/api/v1/voicemail/recording-webhook`,
            method: 'POST',
            maxLength: maxDuration,
            transcribe: false, // We'll use Deepgram instead
            recordingStatusCallback: `${process.env.BASE_URL}/api/v1/voicemail/recording-status`,
            recordingStatusCallbackMethod: 'POST',
            playBeep: true,
            finishOnKey: '#',
            timeout: 5
        });
        
        twiml.say({
            voice: 'alice'
        }, 'Thank you for your message. We will get back to you soon. Goodbye.');
        
        res.type('text/xml').send(twiml.toString());
        
    } catch (error) {
        logError('VoicemailTwiML', 'Error generating voicemail TwiML', error);
        
        const twiml = new VoiceResponse();
        twiml.say('Sorry, there was an error with the voicemail system. Please try again later.');
        twiml.hangup();
        
        res.type('text/xml').send(twiml.toString());
    }
});

export default router;
```

### Ultravox Tool Integration Update

Update `src/domains/telephony/services/ultravox.js` `selectedTools` array:

```javascript
// Add to selectedTools array in baseCallConfig
{
    temporaryTool: {
        modelToolName: 'transferToVoicemail',
        description: 'Transfer caller to the organization voicemail system when they want to leave a message. Use when caller explicitly requests to leave a voicemail, when no agents are available, or after business hours.',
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
                    description: 'Reason for voicemail transfer (e.g., "caller requested voicemail", "after hours", "no agents available")'
                },
                required: false
            },
            {
                name: 'caller_context',
                location: 'PARAMETER_LOCATION_BODY',
                schema: {
                    type: 'string',
                    description: 'Brief context about the caller or their inquiry to include in voicemail metadata'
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

### Prompt Template Updates

#### Enhanced Receptionist Behavior

Add to default receptionist prompts in `migrations/019_receptionist_system_revamp.sql`:

```
VOICEMAIL CAPABILITY:
When a caller wants to leave a message or when appropriate:
- Use the transferToVoicemail tool to send them to voicemail
- Explain: "I'll transfer you to our voicemail system where you can leave a detailed message"
- Appropriate times for voicemail transfer:
  * Caller explicitly asks: "Can I leave a message?" or "I'd like to leave a voicemail"
  * After hours when no staff available
  * All agents busy and caller doesn't want to wait
  * Caller has complex request better suited for detailed message
  * Emergency situations requiring detailed documentation

VOICEMAIL TRANSFER EXAMPLES:
- "I'll connect you to our voicemail system so you can leave a detailed message."
- "Let me transfer you to voicemail where you can explain everything in detail."
- "I'll put you through to our voicemail system right now."

Use transferToVoicemail tool with:
- reason: Brief explanation why voicemail is appropriate
- caller_context: Any relevant details about their inquiry or situation
```

### Environment Variables Required

```bash
# Deepgram Configuration
DEEPGRAM_API_KEY=your_deepgram_api_key_here
DEEPGRAM_MODEL=enhanced
DEEPGRAM_WEBHOOK_URL=https://yourapp.com/api/v1/voicemail/transcription-webhook

# Voicemail Storage
VOICEMAIL_STORAGE_PATH=./storage/voicemails
VOICEMAIL_STORAGE_TYPE=local
VOICEMAIL_MAX_FILE_SIZE=50000000

# S3 Configuration (if using S3 storage)
AWS_S3_BUCKET=your-voicemail-bucket
AWS_REGION=us-east-1
AWS_ACCESS_KEY_ID=your_access_key
AWS_SECRET_ACCESS_KEY=your_secret_key
```

### Frontend Integration Specifications

#### Voicemail Dashboard Component Structure

```typescript
// Voicemail Interface
interface Voicemail {
    id: string;
    caller_phone_number: string;
    caller_name?: string;
    voicemail_number: string;
    recording_duration: number;
    transcription?: string;
    transcription_confidence?: number;
    status: 'new' | 'listened' | 'archived' | 'deleted';
    priority: 'low' | 'normal' | 'high' | 'urgent';
    created_at: string;
    listened_at?: string;
    listened_by?: string;
    metadata: any;
    tags: string[];
}

// API Response Interface
interface VoicemailResponse {
    success: boolean;
    data: Voicemail[];
    total: number;
    page: number;
    limit: number;
}
```

#### Key Frontend Components Needed

1. **VoicemailInbox**: Main inbox component with list/grid view
2. **VoicemailPlayer**: Audio player with waveform visualization
3. **VoicemailTranscription**: Transcription display with confidence indicators
4. **VoicemailFilters**: Filter controls for status, date, caller
5. **VoicemailSearch**: Full-text search across transcriptions
6. **VoicemailActions**: Quick actions (listen, archive, delete, tag)

### API Routes Summary

```javascript
// Voicemail Management Routes
GET    /api/v1/voicemail/:organization_id           // List voicemails
GET    /api/v1/voicemail/:id/details                // Get specific voicemail
GET    /api/v1/voicemail/:id/audio                  // Stream audio file
PATCH  /api/v1/voicemail/:id/status                 // Update status
DELETE /api/v1/voicemail/:id                        // Delete voicemail
POST   /api/v1/voicemail/search/:organization_id    // Search transcriptions

// Transfer and Recording Routes
POST   /api/v1/voicemail/transfer                   // Handle Ultravox transfer
POST   /api/v1/voicemail/record/:organization_id    // TwiML recording endpoint
POST   /api/v1/voicemail/recording-webhook          // Twilio recording webhook
POST   /api/v1/voicemail/recording-status           // Twilio recording status
POST   /api/v1/voicemail/transcription-webhook      // Deepgram transcription webhook

// Configuration Routes
GET    /api/v1/voicemail/config/:organization_id    // Get voicemail config
POST   /api/v1/voicemail/provision/:organization_id // Provision voicemail number
PATCH  /api/v1/voicemail/config/:organization_id    // Update voicemail config
```

### Integration with Existing Systems

#### 1. Transfer System Integration
- Extend transfer modes in `transfers.js` to include 'voicemail'
- Add voicemail transfer logic to existing transfer queue system
- Update transfer tracking to record voicemail transfers

#### 2. Notification System Integration
- Add voicemail notification types to existing notification system
- Leverage existing email/SMS notification infrastructure
- Support immediate and digest notification options

#### 3. Organization Creation Integration
- Update organization creation process to provision voicemail number
- Add voicemail configuration options to organization setup
- Default voicemail settings based on industry type

#### 4. Receptionist Configuration Integration
- Add voicemail toggle to receptionist creation forms
- Include voicemail settings in receptionist configuration API
- Validate voicemail number ownership during configuration

This comprehensive implementation plan provides all the technical details needed to build a production-ready voicemail system that integrates seamlessly with your existing receptionist and transfer infrastructure.