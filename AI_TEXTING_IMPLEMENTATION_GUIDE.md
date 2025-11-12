# AI Texting Feature - Implementation Guide

## Overview

This guide covers the complete implementation of the AI Texting feature for the lojiq platform, including voice follow-up texting and standalone drip campaigns with A2P 10DLC compliance.

---

## 1. Database Migration

### Execution Instructions

**IMPORTANT**: You must execute the SQL migration in your Supabase SQL Editor:

1. Open Supabase Dashboard → SQL Editor
2. Open the file: `database_migrations/20250110_ai_texting_schema.sql`
3. Copy the entire contents
4. Execute in the SQL Editor

This will create:
- **9 new tables** for texting functionality
- **3 new columns** on existing `campaigns` table
- **Row Level Security (RLS)** policies for multi-tenant isolation
- **Indexes** for optimal query performance
- **Triggers** for automatic timestamp updates

### Schema Overview

#### Core Tables

**texting_conversations**
- Tracks SMS conversation threads with leads
- Links to campaigns (for voice follow-up) or standalone
- Stores classification status (INTERESTED, NOT_INTERESTED, STOP, etc.)
- Multi-tenant by `organization_id`

**texting_messages**
- Individual SMS messages (inbound/outbound)
- Delivery status tracking (queued → sent → delivered/failed)
- AI classification results with confidence scores
- LLM trace logging for audit

**texting_dnc**
- Organization-scoped do-not-contact list
- Tracks STOP replies, manual additions, carrier blocks
- Prevents future auto-messaging to opted-out numbers

**texting_a2p_registrations**
- Twilio Trust Hub Brand + A2P Campaign status per org
- Tracks approval state and throughput limits
- Gates texting feature until approved

**texting_message_queue**
- Intelligent queue for pacing outbound SMS
- Respects A2P throughput limits
- Background job locking mechanism
- Priority queuing (INTERESTED replies = high priority)

**texting_drip_campaigns**
- Multi-step text sequence definitions
- Approval workflow (draft → pending → approved)
- Links to voice campaigns or standalone

**texting_drip_steps**
- Individual messages in drip sequence
- Delay timing and conditional sending logic

**texting_drip_enrollments**
- Tracks leads enrolled in drip campaigns
- Manages sequence progression and completion

**texting_events**
- Comprehensive audit log for compliance
- Tracks: messages sent, classifications, DNC additions, call triggers, transfers

#### Extended Tables

**campaigns** (existing table extended with):
- `supercharge_with_texting` - Boolean flag to enable voice follow-up
- `texting_persona` - Industry persona name for AI messaging
- `texting_persona_config` - JSONB configuration

---

## 2. Backend Implementation Plan

### Phase 1: Core Texting Services (Foundation)

#### A. Texting Domain Structure

Create directory structure:
```
back-end/ClearVoice-Backend-Server/src/domains/texting/
├── services/
│   ├── TextingBrainService.js        # AI wrapper for SMS generation + classification
│   ├── ConversationService.js        # CRUD for conversations/messages
│   ├── TwilioMessagingService.js     # Twilio Messaging API wrapper
│   ├── A2PRegistrationService.js     # Trust Hub + Campaign management
│   ├── DNCService.js                 # Do-not-contact management
│   └── MessageQueueService.js        # Queue processing + pacing
├── routes/
│   ├── conversation-routes.js        # GET conversations, messages
│   ├── a2p-wizard-routes.js          # A2P registration wizard API
│   └── drip-campaign-routes.js       # Drip CRUD + approval
├── webhooks/
│   ├── twilio-inbound-sms.js         # Incoming SMS handler
│   └── twilio-sms-status.js          # Delivery status callbacks
└── middleware/
    └── texting-gate.js               # Verify A2P approval before sending
```

#### B. TextingBrainService (AI Wrapper)

**Purpose**: Wrap existing `OpenRouterService` for SMS-specific AI tasks

**Methods**:
```javascript
async generateOutboundSMS({
    industryPersona,      // e.g., "Mia - Mortgage Assistant"
    campaignContext,      // { orgName, brandName, transferDestination }
    conversationHistory,  // Last 1-3 messages
    isFirstMessage        // Include compliance text if true
})
```
- Uses Gemini 2.0 Flash via OpenRouter
- Returns natural, conversational SMS text
- Auto-includes brand identification + opt-out on first message
- Example prompt structure:
  ```
  You are ${industryPersona} sending a text message follow-up.
  Brand: ${orgName}
  Context: Following up on a voicemail from an AI voice campaign.
  
  Previous messages:
  ${conversationHistory}
  
  Generate a natural, human-sounding SMS (max 160 chars) that:
  - Is friendly and conversational
  - Asks if they're still interested
  - ${isFirstMessage ? 'Includes: "Reply STOP to opt out"' : ''}
  
  Return ONLY the message text, no explanations.
  ```

```javascript
async classifyInboundReply({
    messageText,
    conversationHistory
})
```
- Returns structured classification:
  ```javascript
  {
      classification: 'INTERESTED' | 'NOT_INTERESTED' | 'STOP' | 'UNKNOWN',
      confidence: 0.85,
      suggestedFollowup: 'Great! What type of property are you looking for?'  // Only if UNKNOWN
  }
  ```
- Example prompt:
  ```
  Classify this SMS reply into one of four categories:
  
  Reply: "${messageText}"
  Previous conversation: ${conversationHistory}
  
  Categories:
  - INTERESTED: User expresses interest, asks questions, wants to talk (e.g., "Yes", "Call me", "Tell me more")
  - NOT_INTERESTED: User declines, not interested (e.g., "No thanks", "Not now", "Already bought")
  - STOP: User wants to opt out (e.g., "STOP", "Unsubscribe", "Don't text me")
  - UNKNOWN: Ambiguous, needs clarification (e.g., "Maybe", "What's this about?")
  
  Return JSON: { "classification": "...", "confidence": 0.0-1.0, "suggestedFollowup": "..." }
  ```

#### C. ConversationService

**Purpose**: CRUD operations for conversations and messages

**Key Methods**:
```javascript
async getOrCreateConversation(orgId, campaignId, phoneNumber, persona)
async addMessage(conversationId, direction, body, metadata)
async updateDeliveryStatus(messageSid, status, statusCode)
async updateClassification(conversationId, classification, confidence)
async markAsInterested(conversationId)
async markAsDNC(conversationId, reason)
async getConversationThread(conversationId, limit, offset)
async listConversationsForCampaign(campaignId, filters)
```

**Integration Points**:
- Log all actions to `texting_events` table
- Invalidate conversation cache on updates
- Emit Socket.IO events for real-time UI updates

#### D. TwilioMessagingService

**Purpose**: Wrapper for Twilio Messaging API

**Key Methods**:
```javascript
async createMessagingService(orgId, friendlyName, a2pCampaignSid)
async assignPhoneNumbers(messagingServiceSid, phoneNumbers[])
async enableAdvancedOptOut(messagingServiceSid)
async sendSMS(messagingServiceSid, toPhone, body, fromPhone?)
async getDeliveryStatus(messageSid)
```

**Important**:
- All outbound SMS must go through Messaging Service (not raw numbers)
- Messaging Service must be linked to approved A2P Campaign
- Advanced Opt-Out must be enabled for automatic STOP/START/HELP handling

#### E. A2PRegistrationService

**Purpose**: Manage Twilio Trust Hub + A2P 10DLC lifecycle

**Wizard Flow**:
1. **Step 1: Business Info** → Create Trust Hub Brand
   ```javascript
   async submitBusinessInfo({
       orgId,
       businessName,
       ein,
       website,
       vertical,
       address,
       contactInfo,
       brandType  // 'standard' | 'low_volume' | 'sole_proprietor'
   })
   ```
   - Creates/updates record in `texting_a2p_registrations`
   - Calls Twilio Trust Hub API
   - Sets `overall_status = 'brand_submitted'`

2. **Step 2: Campaign Use Case** → Create A2P Campaign
   ```javascript
   async submitCampaignUseCase({
       orgId,
       useCase,           // 'CUSTOMER_CARE', 'MARKETING', etc.
       description,
       sampleMessages[],  // First message + follow-ups
       optInMethod,       // 'WEB_FORM', 'VOICE_CALL', etc.
       helpMessage,
       stopMessage,
       monthlyVolume
   })
   ```
   - Requires brand to be approved first
   - Calls Twilio A2P Campaign API
   - Sets `overall_status = 'campaign_submitted'`

3. **Step 3: Number Strategy** → Create Messaging Service
   ```javascript
   async setupMessagingService({
       orgId,
       phoneNumbers[],     // Existing or newly purchased
       areaCodePreference  // For new number purchase
   })
   ```
   - Creates Messaging Service
   - Assigns phone numbers
   - Enables Advanced Opt-Out
   - Links to A2P Campaign

4. **Step 4: Status Polling**
   ```javascript
   async pollRegistrationStatus(orgId)
   ```
   - Returns structured timeline:
     ```javascript
     {
         brandStatus: 'approved',
         campaignStatus: 'verified',
         overallStatus: 'active',
         textingEnabled: true,
         throughputLimits: {
             messagesPerSecond: 10,
             dailyLimit: 2000
         },
         timeline: [
             { step: 'Brand Submitted', completedAt: '2025-01-10T10:00:00Z', status: 'completed' },
             { step: 'Brand Verified', completedAt: '2025-01-10T14:00:00Z', status: 'completed' },
             { step: 'Campaign Submitted', completedAt: '2025-01-10T14:30:00Z', status: 'completed' },
             { step: 'Campaign Approved', completedAt: '2025-01-11T09:00:00Z', status: 'completed' }
         ]
     }
     ```

**Background Job**: Poll Twilio every 15 minutes for pending registrations
```javascript
async backgroundPollPendingRegistrations() {
    // Find all orgs with status = 'brand_submitted' or 'campaign_submitted'
    // Poll Twilio for updates
    // Update database + emit events
    // If approved → set texting_enabled = true
    // If failed → store failure_reason for UI display
}
```

#### F. DNCService

**Purpose**: Organization-scoped do-not-contact management

**Key Methods**:
```javascript
async addToDNC(orgId, phoneNumber, source, conversationId, reason)
async isOnDNC(orgId, phoneNumber)
async getDNCList(orgId, { limit, offset, search })
async handleStopReply(conversationId, messageText)
```

**STOP Reply Workflow**:
1. Receive inbound "STOP" (or variations)
2. Classify as STOP via TextingBrainService
3. Generate conversational confirmation:
   - "No problem! I've removed you from our list. You won't receive any more messages from us."
4. Add to `texting_dnc` with source = 'stop_reply'
5. Update conversation status to 'dnc'
6. Log to `texting_events`
7. Ensure Twilio Advanced Opt-Out also processes

#### G. MessageQueueService

**Purpose**: Intelligent queue processing with rate limiting

**Key Methods**:
```javascript
async enqueueMessage(orgId, conversationId, messageBody, {
    priority = 5,              // 1-10, higher = more urgent
    earliestSendAt = NOW()     // Delay sending
})

async processQueue(orgId) {
    // 1. Get org's A2P throughput limits
    // 2. Fetch pending messages respecting rate limit
    // 3. Lock messages for processing (prevent duplicates)
    // 4. Send via TwilioMessagingService
    // 5. Update delivery status
    // 6. Release lock
}
```

**Rate Limiting Logic**:
```javascript
const limits = await a2pService.getThroughputLimits(orgId);
const messagesPerSecond = limits.messagesPerSecond || 1;
const batchSize = messagesPerSecond * 5;  // 5-second batches

// Fetch with priority + time ordering
const messages = await db.query(`
    SELECT * FROM texting_message_queue
    WHERE organization_id = $1
      AND status = 'pending'
      AND earliest_send_at <= NOW()
      AND (locked_at IS NULL OR lock_expires_at < NOW())
    ORDER BY priority DESC, earliest_send_at ASC
    LIMIT $2
`, [orgId, batchSize]);

// Send with throttling
for (const msg of messages) {
    await this.sendMessage(msg);
    await sleep(1000 / messagesPerSecond);  // Respect rate limit
}
```

---

### Phase 2: Automation & Integration

#### H. Voice Follow-Up Integration

**Trigger Point**: Existing voice campaign call webhook

Extend existing webhook handler (likely in `src/domains/campaigns/webhooks/` or `src/domains/telephony/webhooks/`):

```javascript
// In call completion webhook
async function handleCallCompleted(callSid, outcome, campaignId, leadPhone) {
    const campaign = await CampaignService.getCampaign(campaignId);
    
    if (campaign.supercharge_with_texting && 
        (outcome === 'voicemail' || outcome === 'no_answer')) {
        
        // Trigger first follow-up text
        const conversation = await ConversationService.getOrCreateConversation(
            campaign.organization_id,
            campaignId,
            leadPhone,
            campaign.texting_persona
        );
        
        const messageText = await TextingBrainService.generateOutboundSMS({
            industryPersona: campaign.texting_persona,
            campaignContext: {
                orgName: campaign.organization.name,
                brandName: campaign.organization.brand_name
            },
            conversationHistory: [],
            isFirstMessage: true
        });
        
        await MessageQueueService.enqueueMessage(
            campaign.organization_id,
            conversation.id,
            messageText,
            { priority: 7 }  // High priority for voice follow-up
        );
        
        // Log event
        await logEvent(campaign.organization_id, conversation.id, 'VOICE_FOLLOWUP_TRIGGERED', {
            callSid,
            outcome,
            messagePreview: messageText.substring(0, 50)
        });
    }
}
```

#### I. Interested Reply → Auto-Call Workflow

**Trigger Point**: Inbound SMS webhook classification

```javascript
// In twilio-inbound-sms.js webhook
async function handleInboundSMS(req, res) {
    const { From, Body, MessageSid } = req.body;
    
    // 1. Find or create conversation
    const conversation = await ConversationService.findByPhone(From);
    
    // 2. Save inbound message
    const message = await ConversationService.addMessage(
        conversation.id,
        'inbound',
        Body,
        { twilioSid: MessageSid }
    );
    
    // 3. Classify with AI
    const classification = await TextingBrainService.classifyInboundReply({
        messageText: Body,
        conversationHistory: await ConversationService.getRecentMessages(conversation.id, 3)
    });
    
    // 4. Update conversation with classification
    await ConversationService.updateClassification(
        conversation.id,
        classification.classification,
        classification.confidence
    );
    
    // 5. Handle based on classification
    if (classification.classification === 'INTERESTED') {
        await ConversationService.markAsInterested(conversation.id);
        
        // Schedule AI call in ~3 minutes
        await scheduleInterestedFollowUpCall(conversation);
        
    } else if (classification.classification === 'STOP') {
        await DNCService.handleStopReply(conversation.id, Body);
        
    } else if (classification.classification === 'NOT_INTERESTED') {
        await ConversationService.updateStatus(conversation.id, 'not_interested');
        
    } else if (classification.classification === 'UNKNOWN') {
        // Send clarifying follow-up if we have a suggestion
        if (classification.suggestedFollowup) {
            await MessageQueueService.enqueueMessage(
                conversation.organization_id,
                conversation.id,
                classification.suggestedFollowup,
                { priority: 6 }
            );
        }
    }
    
    res.status(200).send('<Response></Response>');  // TwiML response
}

async function scheduleInterestedFollowUpCall(conversation) {
    const campaign = await CampaignService.getCampaign(conversation.campaign_id);
    
    // Use existing voice system to create outbound call
    const callTime = new Date(Date.now() + 3 * 60 * 1000);  // 3 minutes from now
    
    await VoiceService.scheduleOutboundCall({
        organizationId: conversation.organization_id,
        toPhone: conversation.external_phone,
        scheduledAt: callTime,
        transferDestination: campaign.transfer_phone_number,
        preTransferScript: "Hi, please hold on while I transfer your call.",
        metadata: {
            source: 'texting_interested_reply',
            conversationId: conversation.id
        }
    });
    
    // Log event
    await logEvent(conversation.organization_id, conversation.id, 'CALL_TRIGGERED', {
        scheduledAt: callTime,
        transferDestination: campaign.transfer_phone_number
    });
}
```

#### J. Drip Campaign Scheduler

**Background Job**: Process drip enrollments and send scheduled messages

```javascript
async function processDripCampaigns() {
    // Find enrollments ready to fire
    const readyEnrollments = await db.query(`
        SELECT e.*, d.messaging_service_sid, c.organization_id, c.external_phone
        FROM texting_drip_enrollments e
        JOIN texting_drip_campaigns d ON e.drip_campaign_id = d.id
        JOIN texting_conversations c ON e.conversation_id = c.id
        WHERE e.status IN ('scheduled', 'active')
          AND e.next_fire_at <= NOW()
          AND d.status = 'active'
        LIMIT 100
    `);
    
    for (const enrollment of readyEnrollments) {
        // Get next step
        const step = await db.queryOne(`
            SELECT * FROM texting_drip_steps
            WHERE drip_campaign_id = $1 AND id = $2
        `, [enrollment.drip_campaign_id, enrollment.next_step_id]);
        
        // Check if should send (e.g., only if no reply)
        if (step.send_only_if_no_reply) {
            const hasReplied = await ConversationService.hasInboundMessages(enrollment.conversation_id);
            if (hasReplied) {
                // Skip this step, move to next or complete
                await advanceDripEnrollment(enrollment.id, step);
                continue;
            }
        }
        
        // Generate and send message
        const messageText = await TextingBrainService.generateOutboundSMS({
            industryPersona: enrollment.drip_campaign.industry_persona,
            campaignContext: { /* ... */ },
            conversationHistory: [],
            isFirstMessage: enrollment.current_step_id === null
        });
        
        await MessageQueueService.enqueueMessage(
            enrollment.organization_id,
            enrollment.conversation_id,
            messageText,
            { priority: 5 }
        );
        
        // Advance to next step
        await advanceDripEnrollment(enrollment.id, step);
    }
}

async function advanceDripEnrollment(enrollmentId, currentStep) {
    // Get next step in sequence
    const nextStep = await db.queryOne(`
        SELECT * FROM texting_drip_steps
        WHERE drip_campaign_id = $1 AND step_order = $2
    `, [currentStep.drip_campaign_id, currentStep.step_order + 1]);
    
    if (nextStep) {
        // Schedule next step
        await db.query(`
            UPDATE texting_drip_enrollments
            SET current_step_id = $1,
                next_step_id = $2,
                next_fire_at = NOW() + INTERVAL '${nextStep.delay_minutes} minutes',
                status = 'active'
            WHERE id = $3
        `, [currentStep.id, nextStep.id, enrollmentId]);
    } else {
        // Sequence complete
        await db.query(`
            UPDATE texting_drip_enrollments
            SET status = 'completed',
                completed_at = NOW()
            WHERE id = $1
        `, [enrollmentId]);
    }
}
```

---

## 3. Frontend Implementation Plan

### Phase 3: User Interface

#### K. A2P Wizard UI

**Component**: `A2PWizardModal.tsx`

**4-Step Flow**:

**Step 1: Business Identity**
```tsx
<form>
    <Input name="businessName" label="Legal Business Name (match IRS)" required />
    <Input name="ein" label="EIN / Tax ID" required />
    <Input name="website" label="Business Website" required />
    <Select name="vertical" label="Industry" options={industries} required />
    <AddressInput name="address" required />
    <Select name="brandType" label="Brand Type" 
        options={['Standard', 'Low Volume', 'Sole Proprietor']} />
    <Input name="contactName" label="Contact Name" required />
    <Input name="contactEmail" label="Contact Email" required />
    <Input name="contactPhone" label="Contact Phone" required />
</form>
```

**Step 2: Campaign Use Case**
```tsx
<form>
    <Select name="useCase" label="Primary Use Case"
        options={['Conversational / Lead Follow-Up', 'Customer Care', 'Account Notifications']} />
    <Textarea name="description" label="Campaign Description" 
        placeholder="Describe how you'll use texting..." />
    <TextareaArray name="sampleMessages" label="Sample Messages"
        hint="First message + 2-3 follow-up examples" />
    <Select name="optInMethod" label="How do contacts opt-in?"
        options={['Voice call inquiry', 'Web form', 'Prior business relationship']} />
    <Textarea name="helpMessage" label="HELP Response" 
        defaultValue="Reply STOP to opt out or HELP for assistance." />
    <Textarea name="stopMessage" label="STOP Response"
        defaultValue="You have been unsubscribed." />
    <Input name="monthlyVolume" type="number" label="Estimated Monthly Volume" />
</form>
```

**Step 3: Number Strategy**
```tsx
<div>
    <h3>Phone Number Selection</h3>
    <RadioGroup name="numberStrategy">
        <Radio value="existing">Use existing number</Radio>
        <Radio value="purchase">Purchase new number</Radio>
    </RadioGroup>
    
    {strategy === 'existing' && (
        <Select name="phoneNumber" options={orgPhoneNumbers} />
    )}
    
    {strategy === 'purchase' && (
        <AreaCodePicker name="areaCode" onSearch={searchAvailableNumbers} />
    )}
    
    <InfoBox>
        This number will be assigned to a Messaging Service linked to your A2P campaign.
    </InfoBox>
</div>
```

**Step 4: Status Timeline**
```tsx
<Timeline>
    <TimelineItem status={brandStatus} 
        title="Brand Submitted" 
        timestamp={registration.submitted_at} />
    <TimelineItem status={brandStatus} 
        title="Brand Verified" 
        timestamp={registration.brand_approved_at} />
    <TimelineItem status={campaignStatus} 
        title="Campaign Submitted" 
        timestamp={registration.campaign_submitted_at} />
    <TimelineItem status={campaignStatus} 
        title="Campaign Approved" 
        timestamp={registration.approved_at}>
        {campaignStatus === 'needs_changes' && (
            <Alert variant="warning">
                <p>{registration.campaign_failure_reason}</p>
                <Button onClick={handleResubmit}>Resubmit</Button>
            </Alert>
        )}
    </TimelineItem>
</Timeline>

{textingEnabled && (
    <Alert variant="success">
        ✓ Texting is now enabled! Your throughput: {throughput.messagesPerSecond} msgs/sec, 
        {throughput.dailyLimit} msgs/day
    </Alert>
)}
```

#### L. iMessage-Style Conversations UI

**Component Structure**:
```
TextingDashboard.tsx
├── ConversationsSidebar.tsx
│   ├── SearchBar.tsx
│   ├── FilterTabs.tsx (All | Interested | DNC | Active)
│   └── ConversationRow.tsx (phone, preview, status, time)
└── ChatThread.tsx
    ├── CampaignHeader.tsx (name, persona, transfer#, A2P status)
    ├── MessageBubbles.tsx
    │   ├── OutboundBubble.tsx (blue, right-aligned)
    │   └── InboundBubble.tsx (gray, left-aligned)
    └── TypingIndicator.tsx
```

**ConversationRow.tsx**:
```tsx
<div className="conversation-row" onClick={() => selectConversation(id)}>
    <div className="avatar">{phoneNumber.slice(-4)}</div>
    <div className="content">
        <div className="header">
            <span className="phone">{formatPhone(phoneNumber)}</span>
            <span className="time">{formatRelativeTime(lastMessageAt)}</span>
        </div>
        <div className="preview">
            {lastMessage.substring(0, 60)}...
        </div>
    </div>
    <StatusPill status={status} />
</div>
```

**ChatThread.tsx**:
```tsx
<div className="chat-thread">
    <CampaignHeader 
        campaign={campaign} 
        a2pStatus={a2pStatus} 
        persona={persona} 
    />
    
    <div className="messages-container" ref={scrollRef}>
        {messages.map(msg => (
            msg.direction === 'outbound' ? (
                <OutboundBubble 
                    key={msg.id}
                    text={msg.body}
                    timestamp={msg.created_at}
                    deliveryStatus={msg.delivery_status}
                />
            ) : (
                <InboundBubble 
                    key={msg.id}
                    text={msg.body}
                    timestamp={msg.created_at}
                    classification={msg.classification}
                />
            )
        ))}
        
        {isTyping && <TypingIndicator />}
    </div>
    
    {/* Read-only in v1 - no composer */}
</div>
```

**OutboundBubble.tsx**:
```tsx
<div className="bubble-outbound">
    <div className="bubble-content bg-blue-500 text-white">
        {text}
    </div>
    <div className="bubble-meta">
        <span className="timestamp">{formatTime(timestamp)}</span>
        <DeliveryIndicator status={deliveryStatus} />
    </div>
</div>

// DeliveryIndicator
{status === 'delivered' && <Check className="text-green-500" />}
{status === 'sent' && <Check className="text-gray-400" />}
{status === 'failed' && <XCircle className="text-red-500" />}
{status === 'queued' && <Clock className="text-gray-400" />}
```

#### M. Campaign Texting Controls

**Add to Campaign Settings**:
```tsx
<SettingsSection title="Texting">
    <Toggle 
        name="supercharge_with_texting"
        label="Supercharge with Texting"
        description="Automatically send follow-up texts after voicemail/no-answer calls"
        disabled={!a2pApproved}
    />
    
    {!a2pApproved && (
        <Alert variant="info">
            Complete A2P registration to enable texting
            <Button onClick={openA2PWizard}>Get Started</Button>
        </Alert>
    )}
    
    {superchargeEnabled && (
        <PersonaSelector 
            name="texting_persona"
            label="Text Messaging Persona"
            options={industryPersonas}
            customizable
        />
    )}
</SettingsSection>
```

#### N. Drip Campaign Builder

**Component**: `DripCampaignBuilder.tsx`

```tsx
<form onSubmit={handleSubmit}>
    <Input name="name" label="Campaign Name" required />
    <Textarea name="description" label="Description" />
    
    <PersonaSelector 
        name="industryPersona" 
        label="Messaging Persona"
        required 
    />
    
    <MessageSequenceBuilder 
        value={steps}
        onChange={setSteps}
    />
    
    <Input name="estimatedMonthlyVolume" type="number" 
        label="Estimated Monthly Contacts" />
    
    <div className="actions">
        <Button type="button" onClick={saveDraft}>Save Draft</Button>
        <Button type="submit" variant="primary">Submit for Approval</Button>
    </div>
    
    {status === 'pending_approval' && (
        <Alert variant="warning">
            Awaiting internal approval before this campaign can launch.
        </Alert>
    )}
</form>
```

**MessageSequenceBuilder.tsx**:
```tsx
<div className="sequence-builder">
    {steps.map((step, index) => (
        <StepCard key={index}>
            <div className="step-header">
                <span className="step-number">Message {index + 1}</span>
                {index > 0 && (
                    <Input 
                        type="number" 
                        value={step.delay_minutes / 60} 
                        label="Hours after previous"
                        onChange={(v) => updateStep(index, 'delay_minutes', v * 60)}
                    />
                )}
            </div>
            
            <Textarea 
                value={step.message_template}
                onChange={(v) => updateStep(index, 'message_template', v)}
                placeholder="Enter message text..."
                maxLength={160}
            />
            
            <Checkbox 
                checked={step.send_only_if_no_reply}
                onChange={(v) => updateStep(index, 'send_only_if_no_reply', v)}
                label="Only send if no reply to previous messages"
            />
            
            <Button onClick={() => removeStep(index)} variant="ghost">Remove</Button>
        </StepCard>
    ))}
    
    <Button onClick={addStep} variant="outline">+ Add Message</Button>
</div>
```

---

## 4. API Endpoints Reference

### Conversations
- `GET /api/texting/conversations?campaign_id=xxx&status=interested` - List conversations
- `GET /api/texting/conversations/:id/messages` - Get message thread
- `POST /api/texting/conversations/:id/dnc` - Manually add to DNC

### A2P Wizard
- `POST /api/texting/a2p/business-info` - Submit Step 1
- `POST /api/texting/a2p/campaign-use-case` - Submit Step 2
- `POST /api/texting/a2p/number-strategy` - Submit Step 3
- `GET /api/texting/a2p/status` - Poll registration status

### Drip Campaigns
- `POST /api/texting/drip-campaigns` - Create draft
- `PUT /api/texting/drip-campaigns/:id` - Update draft
- `POST /api/texting/drip-campaigns/:id/submit` - Submit for approval
- `POST /api/texting/drip-campaigns/:id/approve` - Approve (admin only)
- `POST /api/texting/drip-campaigns/:id/reject` - Reject (admin only)

### Webhooks
- `POST /webhooks/twilio/sms/inbound` - Inbound SMS handler
- `POST /webhooks/twilio/sms/status` - Delivery status callback

---

## 5. Testing Acceptance Criteria

### Critical Flows to Test

**1. Voice Follow-Up → Text → Interested → Call → Transfer**
- [ ] Voice campaign call ends in voicemail
- [ ] First text queued and sent within 30 seconds
- [ ] Text includes brand name + opt-out language
- [ ] User replies "Yes, call me"
- [ ] Reply classified as INTERESTED with >80% confidence
- [ ] Conversation marked as interested
- [ ] Outbound call scheduled ~3 minutes later
- [ ] Call connects, plays "Hold while I transfer"
- [ ] Warm transfer to campaign's transfer_phone_number succeeds
- [ ] All events logged to texting_events

**2. Drip Campaign → Approval → Send → STOP → DNC**
- [ ] User creates drip with 3 messages
- [ ] Drip shows "Pending Approval" status
- [ ] Admin approves drip
- [ ] First message sends immediately upon enrollment
- [ ] Second message sends after delay
- [ ] User replies "STOP"
- [ ] Reply classified as STOP
- [ ] Conversational confirmation sent
- [ ] Phone added to texting_dnc
- [ ] No further messages sent
- [ ] Drip enrollment marked as stopped

**3. A2P Wizard → Approval → Gating**
- [ ] Org completes all 4 wizard steps
- [ ] Brand submission to Twilio succeeds
- [ ] Campaign submission to Twilio succeeds
- [ ] Background poller detects approval
- [ ] texting_enabled flag set to TRUE
- [ ] Throughput limits stored
- [ ] Texting features now accessible
- [ ] If campaign rejected, failure reason displayed

**4. Delivery Receipts & UI Updates**
- [ ] Message queued → shows clock icon
- [ ] Message sent → shows single checkmark
- [ ] Message delivered → shows double checkmark
- [ ] Message failed → shows error icon
- [ ] Delivery status visible in UI within 5 seconds

**5. Rate Limiting & Queue Pacing**
- [ ] Queue respects A2P throughput (e.g., 10 msgs/sec)
- [ ] Messages sent in priority order (INTERESTED = high)
- [ ] No duplicate sends (locking works)
- [ ] Failed messages retry with backoff

**6. DNC Enforcement**
- [ ] Phone on DNC cannot receive auto-texts
- [ ] DNC check happens before queueing
- [ ] Manual DNC addition works
- [ ] STOP reply DNC addition works
- [ ] DNC list visible to org users

---

## 6. Environment Variables

Add to `.env`:
```bash
# Existing (already set)
OPENROUTER_API_KEY=xxx
SUPABASE_URL=xxx
SUPABASE_SERVICE_ROLE_KEY=xxx
TWILIO_ACCOUNT_SID=xxx
TWILIO_AUTH_TOKEN=xxx

# New for texting
TWILIO_MESSAGING_SERVICE_SID=xxx  # Default fallback
TWILIO_A2P_BRAND_REGISTRATION_API_KEY=xxx  # If needed
```

---

## 7. Deployment Checklist

- [ ] Database migration executed in Supabase
- [ ] Environment variables set
- [ ] Background workers deployed (queue processor, A2P poller)
- [ ] Webhook endpoints configured in Twilio console
- [ ] Twilio webhooks using HTTPS with valid SSL
- [ ] Twilio signature validation enabled
- [ ] RLS policies tested
- [ ] Admin permissions assigned
- [ ] Test A2P registration in sandbox
- [ ] Monitor first production sends

---

## 8. Next Steps

1. **Execute Database Migration** (you must do this manually in Supabase)
2. **Backend Implementation** (agent will build services in phases)
3. **Frontend Implementation** (agent will build UI components)
4. **Testing** (agent will run integration tests)
5. **Documentation** (user guide for customers)

---

## Questions?

This is a comprehensive feature. The implementation will be done in phases to ensure each vertical slice works before moving to the next. The agent will build the backend services first, then integrate with existing voice campaigns, then build the frontend UI.

Ready to proceed with Phase 1: Core Texting Services implementation.
