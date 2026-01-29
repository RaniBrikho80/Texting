# lojiq AI - Technical Architecture Document

**Version:** 1.0  
**Last Updated:** January 29, 2026  
**Classification:** Internal Engineering Documentation

---

## Table of Contents

1. [System Overview](#1-system-overview)
   - [1.1 Platform Purpose](#11-platform-purpose)
   - [1.2 Core Value Propositions](#12-core-value-propositions)
   - [1.3 Technology Stack Summary](#13-technology-stack-summary)
   - [1.4 Core Feature Systems](#14-core-feature-systems)
     - [1.4.1 Warm Transfer V2 System](#141-warm-transfer-v2-system)
     - [1.4.2 Context Memory System](#142-context-memory-system)
     - [1.4.3 AI SMS Journeys](#143-ai-sms-journeys)
     - [1.4.4 Deal Detection System](#144-deal-detection-system)
     - [1.4.5 Prompt Conflict Analyzer](#145-prompt-conflict-analyzer)
     - [1.4.6 SLA Alert System](#146-sla-alert-system)
     - [1.4.7 AI Campaign Intake Chatbot](#147-ai-campaign-intake-chatbot)
     - [1.4.8 Live Chat Support System](#148-live-chat-support-system)
     - [1.4.9 Autodialer & Campaign Calling Engine](#149-autodialer--campaign-calling-engine)
    - [1.4.10 Concurrency & Throttling System](#1410-concurrency--throttling-system)
    - [1.4.11 Compliance Systems (TCPA/DNC/A2P)](#1411-compliance-systems-tcpadnca2p)
    - [1.4.12 Voicemail System](#1412-voicemail-system)
2. [Architecture Diagram](#2-architecture-diagram)
3. [Frontend Architecture](#3-frontend-architecture)
   - [3.1 Technology Stack](#31-technology-stack)
   - [3.2 Directory Structure](#32-directory-structure)
   - [3.3 Key Architectural Patterns](#33-key-architectural-patterns)
   - [3.4 Theme System](#34-theme-system)
   - [3.5 Page Components](#35-page-components)
   - [3.6 Key UI Components](#36-key-ui-components)
4. [Backend Architecture](#4-backend-architecture)
5. [Database Structure](#5-database-structure)
6. [Third-Party Integrations](#6-third-party-integrations)
7. [Authentication & Security](#7-authentication--security)
8. [Environment Variables & Configuration Management](#8-environment-variables--configuration-management)
9. [Deployment Process](#9-deployment-process)
10. [Scaling Considerations](#10-scaling-considerations)
11. [Future Architecture Goals](#11-future-architecture-goals)
12. [Real-time Architecture (Socket.IO)](#12-real-time-architecture-socketio)
13. [Background Jobs & Workers](#13-background-jobs--workers)
14. [AI Tool System (Ultravox)](#14-ai-tool-system-ultravox)

---

## 1. System Overview

### 1.1 Platform Purpose

lojiq AI is a multi-tenant, AI-powered communication platform designed for sales automation, lead engagement, and customer service. The platform leverages artificial intelligence to power voice calls and SMS messaging, enabling businesses to:

- **Automate Outbound Sales Campaigns** - AI-driven calling with intelligent conversation handling
- **Deploy AI Receptionists** - Inbound call handling with business hour routing, voicemail, and warm transfers
- **Run SMS Drip Campaigns** - Automated, personalized text messaging with AI-generated content
- **Capture and Manage Leads** - CRM integration with deal detection and pipeline management
- **Provide Real-Time Analytics** - Campaign performance, call transcripts, and business intelligence

### 1.2 Core Value Propositions

| Capability | Description |
|------------|-------------|
| **AI Voice Agents** | Ultravox-powered conversational AI for natural phone interactions |
| **Multi-Tenant SaaS** | Complete data isolation with organization-based access control |
| **Omnichannel Communication** | Unified voice and SMS capabilities across multiple providers |
| **Compliance-First Design** | TCPA, A2P 10DLC, DNC list management built-in |
| **Real-Time Operations** | Live dashboards, Socket.IO updates, instant notifications |

### 1.3 Technology Stack Summary

| Layer | Technology |
|-------|------------|
| **Frontend** | React 18, TypeScript, Vite, Tailwind CSS, Framer Motion |
| **Backend** | Node.js, Express.js, Socket.IO |
| **Database** | PostgreSQL (Supabase-hosted with Row-Level Security) |
| **AI/Voice** | Ultravox (voice agents), OpenRouter (LLM gateway) |
| **Telephony** | Twilio (voice/SMS primary), Telnyx (SMS failover) |
| **Payments** | Stripe (subscriptions, metered billing) |
| **Authentication** | Supabase Auth with JWT tokens |

### 1.4 Core Feature Systems

This section documents the major feature systems that power lojiq AI's platform capabilities.

#### 1.4.1 Warm Transfer V2 System

**Purpose:** Enables seamless live call transfers from AI agents to human operators with context briefing.

**Core Components:**
| Component | File | Responsibility |
|-----------|------|----------------|
| WarmTransferOrchestrator | `telephony/services/WarmTransferOrchestrator.js` | Coordinates end-to-end transfer flow |
| SmartTransferService | `telephony/services/SmartTransferService.js` | Intelligent routing and fallback logic |
| TransferEventLogsService | `telephony/services/TransferEventLogsService.js` | Audit trail for all transfer events |

**Transfer Modes:**
| Mode | Behavior |
|------|----------|
| **Cold Transfer** | Immediate handoff without agent briefing |
| **Warm Transfer** | AI whispers context to human before connecting caller |
| **Announce Transfer** | Full context briefing with hold music for caller |

**Technical Implementation:**

1. **Transfer Initiation Flow:**
   - AI triggers transfer via Ultravox tool call
   - System generates whisper prompt with call summary, caller name, and reason for transfer
   - Twilio conference bridge created with recording enabled

2. **Whisper Before Transfer:**
   - Uses WhisperPromptBuilder to generate context briefing
   - Includes: caller info, conversation summary, detected intent, any collected data
   - Configurable whisper duration (default: 15 seconds)

3. **Fallback Handling:**
   - Primary transfer timeout: 45 seconds (configurable per organization)
   - Fallback chain: Primary → Secondary → After-hours → Voicemail
   - Automatic retry on network failures
   - Graceful degradation to voicemail with callback notification

4. **Recording During Transfer:**
   - Dual-channel recording for compliance
   - Recording continues through warm handoff
   - Separate tracks for AI portion and human portion

**Database Schema:**
```sql
transfer_event_logs: id, call_id, event_type, transfer_target, status, 
                     duration_seconds, recording_url, created_at
```

---

#### 1.4.2 Context Memory System

**Purpose:** Enables AI receptionists to remember callers across multiple interactions, creating personalized experiences.

**Core Components:**
| Component | File | Responsibility |
|-----------|------|----------------|
| ConversationMemoryService | `document-collection/services/conversation-memory-service.js` | Memory CRUD operations |
| ConversationMemoryExtractor | `document-collection/services/conversation-memory-extractor.js` | AI-powered memory extraction from transcripts |
| MemoryWriteBackService | `document-collection/services/MemoryWriteBackService.js` | Async persistence of extracted memories |

**Memory Categories:**
| Category | Examples |
|----------|----------|
| **Personal Facts** | Name, company, role, preferences mentioned |
| **Communication Preferences** | Preferred contact method, best times to call |
| **Emotional Tone** | Frustrated customer, VIP treatment, friendly rapport |
| **Past Interactions** | Previous issues discussed, outcomes, promises made |
| **Business Context** | Products interested in, service history, account details |

**Technical Implementation:**

1. **Memory Extraction Pipeline:**
   - Post-call transcript analysis via OpenRouter (Gemini Flash model)
   - Structured extraction of facts, preferences, and emotional signals
   - Deduplication against existing caller memories
   - Confidence scoring for extracted facts

2. **Progressive Familiarity:**
   - Call count tracking per caller phone number
   - Familiarity levels: `new` (1-2 calls), `returning` (3-5), `regular` (6+)
   - AI prompt injection adjusts tone based on familiarity
   - Example: "Welcome back, Sarah! How can I help you today?"

3. **Memory Injection at Call Start:**
   - Caller identified by phone number lookup
   - Relevant memories fetched and formatted as context
   - Injected into AI agent system prompt dynamically

**Data Retention:**
- Memories tied to organization_id and caller_phone
- Configurable retention period (default: 12 months)
- GDPR-compliant deletion on request

**Database Schema:**
```sql
caller_memories: id, organization_id, caller_phone, memory_type, 
                 content, confidence, source_call_id, created_at, updated_at
```

---

#### 1.4.3 AI SMS Journeys

**Purpose:** Intelligent SMS drip campaigns with AI-generated responses based on recipient intent classification.

**Core Components:**
| Component | File | Responsibility |
|-----------|------|----------------|
| AIJourneyMessageService | `texting/services/AIJourneyMessageService.js` | Journey orchestration and message scheduling |
| TextingBrainService | `texting/services/TextingBrainService.js` | AI-powered message generation and reply classification |

**Journey Flow:**
```
Lead Added → Initial Outreach → Wait for Reply → Classify Intent → Branch Logic
                                     ↓
            ┌──────────────┬────────────────┬─────────────────┐
        INTERESTED    NOT_INTERESTED    UNKNOWN           STOP
            ↓              ↓                ↓                ↓
      Warm Handoff    Thank & Exit   Clarify Question   Opt-Out
```

**Intent Classification Categories:**
| Intent | Description | Action |
|--------|-------------|--------|
| `INTERESTED` | Lead wants to proceed | Trigger warm transfer or schedule callback |
| `NOT_INTERESTED` | Clear decline | Thank and exit journey |
| `STOP` | Opt-out request | Immediate unsubscribe + confirmation |
| `HELP` | Confused about sender | Provide brand identification |
| `UNKNOWN` | Ambiguous response | Generate clarifying follow-up |

**Technical Implementation:**

1. **Message Generation:**
   - Model: `google/gemini-3-flash-preview` via OpenRouter
   - Temperature: 0.7 for natural variation
   - Max length: 320 characters (2 SMS segments)
   - Industry persona injection for brand consistency

2. **Reply Classification:**
   - Real-time analysis of inbound SMS
   - Confidence scoring (0.0 - 1.0)
   - Suggested follow-up for UNKNOWN classifications
   - TCPA compliance: STOP keyword handling mandatory

3. **Voicemail Follow-Up:**
   - Automatic text after voicemail detection on outbound calls
   - Context-aware message referencing the missed call
   - Configurable delay (default: 5 minutes post-call)

**Compliance Features:**
- First message includes brand identification and opt-out instructions
- A2P 10DLC registration required for campaign numbers
- DNC list integration for suppression

---

#### 1.4.4 Deal Detection System

**Purpose:** AI-powered identification of sales opportunities from call transcripts with CRM pipeline integration.

**Core Components:**
| Component | File | Responsibility |
|-----------|------|----------------|
| EndOfDayDealsService | `notifications/services/EndOfDayDealsService.js` | Daily deal aggregation and notification |
| AI Transcript Analyzer | `analytics/services/ai-transcript-analyzer.js` | ML-based opportunity detection |
| OrganizationAlertService | `notifications/services/OrganizationAlertService.js` | Multi-channel alert delivery |

**Detection Criteria:**
| Signal | Weight | Examples |
|--------|--------|----------|
| **Explicit Interest** | High | "I'd like to move forward", "Send me a quote" |
| **Timeline Indicators** | Medium | "We're looking to decide by Friday" |
| **Pain Points** | Medium | "Our current solution doesn't..." |
| **Budget Signals** | High | "What's the pricing?", "We have budget for..." |
| **Authority Signals** | Medium | "I'm the decision maker", "I'll discuss with my team" |

**Confidence Scoring:**
| Score Range | Classification | Action |
|-------------|----------------|--------|
| 80-100% | High Confidence | Auto-create CRM opportunity |
| 50-79% | Medium Confidence | Include in daily summary |
| 20-49% | Low Confidence | Flag for review |
| <20% | Not a Deal | No action |

**Technical Implementation:**

1. **Post-Call Analysis:**
   - Transcript processed via OpenRouter LLM
   - Structured output: confidence, deal_value (high/medium/low), urgency, pain_points, next_steps
   - Results stored in `potential_deals` table

2. **End-of-Day Summary:**
   - Timezone-aware scheduling (triggers 30 minutes after org close time)
   - Aggregation by campaign with ranking
   - Top 10 deals highlighted with AI reasoning
   - Delivered via email with HTML-formatted report

3. **CRM Integration:**
   - Salesforce: Creates Opportunity record with call recording attached
   - GoHighLevel: Creates Contact + Opportunity
   - Custom webhooks for other CRMs

**Database Schema:**
```sql
potential_deals: id, organization_id, campaign_id, lead_name, lead_phone,
                 ai_confidence, deal_value, urgency, pain_points[], next_steps[],
                 reasoning, transcript, call_datetime, created_at
```

---

#### 1.4.5 Prompt Conflict Analyzer

**Purpose:** Pre-publish validation of AI agent prompts to detect conflicts with system injections and ensure reliable behavior.

**Core Components:**
| Component | File | Responsibility |
|-----------|------|----------------|
| PromptConflictAnalyzerService | `agents/services/PromptConflictAnalyzerService.js` | Conflict detection and severity scoring |

**Conflict Categories:**
| Category | Severity | Description |
|----------|----------|-------------|
| **Transfer Override** | Critical | User prompt attempts to disable or modify transfer behavior |
| **Tool Blocking** | Critical | Instructions that prevent tool execution |
| **Persona Conflict** | High | Contradictory personality/role definitions |
| **Instruction Shadowing** | Medium | User instructions that may be overridden by system |
| **Context Leakage** | High | Prompt may expose system instructions to caller |
| **Compliance Risk** | Critical | Potential TCPA/regulatory violations |

**Analysis Process:**

1. **Static Analysis:**
   - Keyword pattern matching for known conflicts
   - Instruction hierarchy validation
   - Tool availability verification

2. **LLM-Powered Analysis:**
   - Full prompt + system injections sent to analyzer
   - Model: Claude Sonnet 4.5 for nuanced understanding
   - Structured output with specific conflict locations

3. **Severity Levels:**
   | Level | Impact | Publish Action |
   |-------|--------|----------------|
   | `CRITICAL` | Breaks core functionality | Block publish |
   | `HIGH` | May cause unexpected behavior | Warning, require acknowledgment |
   | `MEDIUM` | Minor issues possible | Warning only |
   | `LOW` | Style/preference suggestions | Info only |

**Pre-Publish Checks:**
- Mandatory analysis before agent goes live
- Conflict history tracked per agent version
- Rollback available if issues discovered post-publish

---

#### 1.4.6 SLA Alert System

**Purpose:** Tracks pending work items for prompt engineers with escalating urgency based on age.

**Core Components:**
| Component | File | Responsibility |
|-----------|------|----------------|
| PromptEngineerWorkspaceService | `admin/services/PromptEngineerWorkspaceService.js` | SLA calculation and work queue management |
| PromptEngineerShiftService | `admin/services/PromptEngineerShiftService.js` | Engineer availability and assignment |

**SLA Thresholds:**
| Age (Hours) | Status | Priority | Action |
|-------------|--------|----------|--------|
| 0-24 | Normal | Normal | Standard queue |
| 24-48 | High Priority | High | Dashboard highlight |
| 48-72 | Urgent | Urgent | SMS alert to assigned engineer |
| 72+ | Breach | Critical | Escalation to supervisor |
| 120+ | Critical Breach | Emergency | Executive notification |

**Work Queue Items Tracked:**
- Pending campaign configurations
- Receptionist setup requests
- Custom agent configurations
- Change requests from customers
- Unread customer chat messages

**Technical Implementation:**

1. **SLA Calculation:**
   - Age computed from `created_at` timestamp
   - Real-time countdown to breach
   - Aggregated view per organization showing most urgent status

2. **Alert Delivery:**
   - SMS alerts via Twilio
   - Dashboard real-time updates via Socket.IO
   - Email escalation for critical breaches
   - Snooze capability (1hr, 4hr, until EOD)

3. **Metrics Dashboard:**
   - Overdue count by organization
   - Average resolution time
   - SLA compliance percentage
   - Engineer workload distribution

---

#### 1.4.7 AI Campaign Intake Chatbot

**Purpose:** Conversational interface for gathering campaign requirements without manual form filling.

**Core Components:**
| Component | File | Responsibility |
|-----------|------|----------------|
| AgentIntakeService | `onboarding/services/AgentIntakeService.js` | AI agent configuration intake |
| CampaignIntakeService | `campaigns/services/CampaignIntakeService.js` | Campaign setup conversation management |

**Intake Flow:**
```
Start Chat → Gather Purpose → Target Audience → Business Context → 
Agent Goals → Talking Points → Tone/Personality → Agent Name → 
Voice-Name Match Check → Summary Confirmation → Generate Config
```

**Information Gathered:**
| Field | Question Style | Example |
|-------|----------------|---------|
| Campaign Purpose | "What's the main goal?" | Lead generation, appointment setting |
| Target Audience | "Who are you reaching?" | Homeowners, B2B decision makers |
| Industry | "What industry?" | Real estate, healthcare, SaaS |
| Agent Goals | "What should AI accomplish?" | Schedule demo, qualify lead |
| Talking Points | "Key messages?" | Limited time offer, free consultation |
| Tone | "How should AI sound?" | Professional, friendly, authoritative |
| Agent Name | "Name for your AI?" | "Sarah", "Alex" |

**Technical Implementation:**

1. **Conversation Management:**
   - Session-based with persistence to `campaign_intake_sessions`
   - Model: Claude Sonnet 4.5 via OpenRouter
   - Streaming responses for natural feel
   - 5-8 exchanges typical for complete intake

2. **Voice-Name Matching:**
   - AI validates chosen name matches selected voice gender
   - Polite correction: "John is typically male, but you selected a female voice. Keep or change?"

3. **Data Extraction:**
   - Structured JSON output when conversation complete
   - Auto-generates campaign title and summary
   - Feeds directly into campaign creation workflow

**Output Schema:**
```json
{
  "complete": true,
  "suggestedTitle": "Solar Lead Generation Q1",
  "agentName": "Alex",
  "summary": "Outbound campaign targeting homeowners...",
  "extractedInfo": {
    "campaignPurpose": "lead generation",
    "targetAudience": "homeowners 35-65",
    "industry": "solar energy",
    "agentGoals": "qualify interest, schedule in-home consultation",
    "talkingPoints": ["federal tax credits", "free assessment"],
    "tone": "friendly and knowledgeable",
    "complianceNotes": "None specified"
  }
}
```

---

#### 1.4.8 Live Chat Support System

**Purpose:** AI-guided support ticket intake with intelligent routing and knowledge base integration.

**Core Components:**
| Component | File | Responsibility |
|-----------|------|----------------|
| AISupportChatService | `support/services/AISupportChatService.js` | AI conversation handling and ticket creation |
| PlatformKnowledgeService | `support/services/PlatformKnowledgeService.js` | Knowledge base search and retrieval |
| PhoneSupportService | `support/services/PhoneSupportService.js` | Phone-based support integration |

**Conversation Flow:**
```
User Opens Chat → AI Greeting → Issue Description → 
Context Gathering → Detail Collection → 
├── Simple Question? → Answer from Knowledge Base
└── Needs Ticket? → Create Ticket + Summary
```

**AI Capabilities:**
| Capability | Description |
|------------|-------------|
| **Issue Triage** | 3-question intake: What happened? What were you doing? Error messages? |
| **Knowledge Lookup** | Searches 12+ topic areas for self-service answers |
| **Ticket Creation** | Auto-generates subject, category, priority, and summary |
| **Priority Assessment** | System down = high, general questions = low |
| **Escalation** | Immediate human handoff when requested |

**Technical Implementation:**

1. **AI Model:**
   - Model: `anthropic/claude-sonnet-4.5` via OpenRouter
   - Temperature: 0.7 for natural conversation
   - Max tokens: 500 per response
   - Timeout: 25 seconds with graceful fallback

2. **Ticket Auto-Creation:**
   - AI includes `[TICKET_CREATE]` JSON block when ready
   - Parsed to extract: subject, category (billing/technical/general/feature_request), priority, summary
   - Ticket marked `needs_human_review: true` for follow-up

3. **Knowledge Base Topics:**
   - Getting Started, Campaigns, AI Agents, Receptionist Setup
   - Billing, Phone Numbers, Transfers, SMS
   - Analytics, Troubleshooting, Compliance, Team Management
   - Keyword-based relevance scoring with LLM synthesis

**Ticket Categories:**
| Category | Routing |
|----------|---------|
| `billing` | Finance team |
| `technical` | Engineering support |
| `general` | Customer success |
| `feature_request` | Product team |

---

#### 1.4.9 Autodialer & Campaign Calling Engine

**Purpose:** Enterprise-grade multi-tenant autodialer system that orchestrates outbound AI voice campaigns with intelligent call pacing, lead queue management, and compliance controls.

**Core Components:**
| Component | File | Responsibility |
|-----------|------|----------------|
| Autodialer | `campaigns/services/autodialer.js` | Core dialing engine with rate limiting and concurrency |
| CampaignEngine | `campaigns/services/CampaignEngine.js` | Lead selection, attempt scheduling, and campaign stats |
| CampaignAutodialerIntegration | `campaigns/services/campaign-autodialer-integration.js` | Bridges campaigns with autodialer infrastructure |
| CampaignAutoLaunchService | `campaigns/services/CampaignAutoLaunchService.js` | Scheduled campaign auto-start |
| ContextAwarenessEngine | `campaigns/services/ContextAwarenessEngine.js` | Time, business, and contextual awareness |
| KpiTrackingService | `campaigns/services/KpiTrackingService.js` | Success KPI evaluation and agent performance |

**Autodialer Architecture:**

```
┌─────────────────────────────────────────────────────────────────────────┐
│                        AUTODIALER SINGLETON                              │
├─────────────────────────────────────────────────────────────────────────┤
│  ┌─────────────────────┐    ┌─────────────────────────────────────────┐ │
│  │  Master Dial Loop   │    │         Per-Organization Config          │ │
│  │  (1s interval)      │───▶│  • isActive, dialingRate, maxConcurrent │ │
│  │                     │    │  • callQueue[], DIDs[], metrics{}       │ │
│  └──────────┬──────────┘    │  • queueMutex (thread safety)           │ │
│             │               └─────────────────────────────────────────┘ │
│             ▼                                                            │
│  ┌─────────────────────────────────────────────────────────────────┐    │
│  │                    Campaign Engine                               │    │
│  │  • getNextLeadsToCall() - Dialing window aware                  │    │
│  │  • canMakeCallForCampaign() - Concurrency check                 │    │
│  │  • recordCallAttempt() - Lead attempt tracking                  │    │
│  └─────────────────────────────────────────────────────────────────┘    │
│             │                                                            │
│             ▼                                                            │
│  ┌─────────────────────────────────────────────────────────────────┐    │
│  │              Twilio Voice + Ultravox AI                         │    │
│  │  • TwiML generation with AMD redirect                           │    │
│  │  • WebSocket stream to Ultravox joinUrl                         │    │
│  └─────────────────────────────────────────────────────────────────┘    │
└─────────────────────────────────────────────────────────────────────────┘
```

**Call Pacing Algorithms:**

| Parameter | Default | Description |
|-----------|---------|-------------|
| `DEFAULT_DIALING_RATE` | 1 CPS | Calls per second (matches Twilio sub-account default) |
| `DEFAULT_MAX_CONCURRENT_CALLS` | 50 | Maximum simultaneous calls per organization |
| `twilio_cps_limit` | 1 | Organization's Twilio CPS limit (set by admin) |

**Dynamic Dial Rate Calculation:**
```
Effective Dial Rate = min(
  SUM(active_campaign.dial_rate for all active campaigns),
  organization.twilio_cps_limit
)
```

The system automatically recalculates dial rates when campaigns are started, paused, or their dial_rate is changed via `refreshDialRate()`.

**Lead Queue Processing Pipeline:**

1. **Campaign Discovery:**
   - Fetch active campaigns for organization
   - Check dialing window (timezone-aware)
   - Verify concurrency limits

2. **Lead Selection:**
   - Query leads with `campaign_attempts < max_attempts`
   - Filter by `last_campaign_attempt_at` spacing (configurable per campaign)
   - Exclude `is_suppressed = true` and `status = 'contacted'`
   - Order by `last_campaign_attempt_at ASC NULLS FIRST`

3. **Pre-Validation:**
   - **DNC Check:** Verify lead not on Do-Not-Call list
   - **DID Availability:** Confirm suitable caller ID exists for area code
   - **TCPA Compliance:** Validate 8am-9pm recipient local time

4. **Queue Enrichment:**
   - Attach campaign metadata (_campaign_id, _transfer_mode, _enable_amd)
   - Deduplicate by phone number and lead ID
   - Priority queue: Call requests > Campaign leads

**Call State Management:**

| State | Description | Tracked By |
|-------|-------------|------------|
| `pending` | Lead in queue awaiting dial | callQueue[] |
| `processing` | Being processed, call initiating | processingLeadIds Set |
| `initiated` | Twilio call created, awaiting answer | calls table |
| `ringing` | Phone ringing at recipient | Twilio webhooks |
| `answered` | Recipient picked up | Twilio webhooks |
| `in-progress` | Connected to Ultravox AI | CallTracker |
| `completed` | Call ended successfully | calls table |
| `failed`/`busy`/`no-answer` | Terminal failure states | calls table |

**Orphaned Call Cleanup:**
- Calls stuck in `initiated` for >5 minutes are auto-marked as `failed`
- Cleanup runs every 5 minutes to prevent metric inflation

**AMD (Answering Machine Detection) Handling:**

AMD is handled synchronously via Twilio's MachineDetection feature:

```javascript
// Campaign-level AMD toggle (defaults to enabled)
const enableAMD = lead._campaign_enable_amd !== false;

// TwiML with AMD redirect
if (enableAMD) {
    twiml.redirect(`/api/v1/amd-result?ultravoxCallId=${callSid}`);
} else {
    // Skip AMD, connect directly to Ultravox
    twiml.connect().stream({ url: ultravoxJoinUrl });
}
```

| AMD Result | Action |
|------------|--------|
| `human` | Connect to Ultravox AI agent |
| `machine_start` | Play voicemail message or hang up |
| `fax` | Immediate hangup |
| `unknown` | Treat as human, connect to AI |

**Campaign Lifecycle States:**

| Status | Description | Dialing Behavior |
|--------|-------------|------------------|
| `draft` | Being configured | No dialing |
| `active` | Running campaign | Leads processed and called |
| `paused` | Temporarily stopped | Queue preserved, no new calls |
| `completed` | All leads processed | No dialing |
| `cancelled` | Manually terminated | No dialing |

**Campaign Start/Stop/Pause Flow:**

```
START Campaign:
1. Update campaigns.status = 'active'
2. autodialer.start(org_id) → config.isActive = true
3. refreshDialRate() → recalculate CPS
4. _fetchAndQueueLeads() → populate queue

PAUSE Campaign:
1. Update campaigns.status = 'paused'
2. Queue preserved (leads remain in callQueue)
3. Master dial loop skips paused campaign leads
4. On verify: discard queued leads for paused campaigns

STOP (Complete/Cancel):
1. Update campaigns.status = completed/cancelled
2. Clear leads from queue for this campaign
3. Log final statistics
```

**Auto-Launch Service:**

Campaigns can be scheduled for automatic launch:

```javascript
// CampaignAutoLaunchService checks every 60 seconds
const readyCampaigns = await supabase
    .from('campaigns')
    .select('*')
    .eq('status', 'draft')
    .eq('auto_start_enabled', true)
    .eq('agent_tested', true)  // Test call must pass
    .lte('scheduled_launch_date', now);
```

Requirements for auto-launch:
- Campaign in `draft` status
- `auto_start_enabled = true`
- `agent_tested = true` (test call approved)
- `scheduled_launch_date <= current time`

**Ultravox AI Voice Integration:**

1. **Call Initiation:**
   - Create Ultravox call with `createUltravoxCall()`
   - Receive `joinUrl` WebSocket endpoint

2. **TwiML Stream Connection:**
   ```xml
   <Connect action="/api/v1/connect-action">
     <Stream url="wss://ultravox.ai/join/...">
       <Track inbound_track/>
     </Stream>
   </Connect>
   ```

3. **Real-time Voice:**
   - Bidirectional audio stream via WebSocket
   - Ultravox handles STT → LLM → TTS pipeline
   - Call context injected via ContextAwarenessEngine

**Context Awareness Providers:**

| Provider | Context Data |
|----------|--------------|
| `time` | Local time, day of week, period (morning/afternoon/evening) |
| `business` | isOpen, business hours, next business day, holidays |
| `call` | Duration, previous interactions, first-time caller detection |
| `organization` | Business name, industry, receptionist persona |
| `seasonal` | Current season, upcoming holidays |
| `location` | Timezone region, state |

**KPI Tracking & Performance:**

KPIs are evaluated post-call based on campaign agent configuration:

| KPI Type | Criteria |
|----------|----------|
| `transfers_completed` | Transfer status = completed with timestamp |
| `interest_expressed` | interest_expressed = true |
| `appointments_set` | appointment_set = true |
| `information_captured` | Any meaningful data captured |
| `positive_sentiment` | sentiment.overall = positive OR score > 0.6 |

Performance metrics calculated per agent:
- Total calls, connected calls, KPI achieved calls
- Success rate = (KPI achieved / connected) × 100
- Connection rate = (connected / total) × 100

**Key Database Tables:**

| Table | Purpose |
|-------|---------|
| `campaigns` | Campaign configuration, status, dialing settings |
| `leads` | Lead data with campaign_attempts, last_attempt tracking |
| `calls` | Call records with status, AMD result, KPI achievement |
| `organizations` | Org-level autodialer settings (CPS, max concurrent) |
| `phone_numbers` | Available DIDs for caller ID selection |
| `autodialer_call_requests` | High-priority call requests (interested replies) |
| `campaign_agent_library` | AI agent templates with KPI definitions |
| `campaign_dispositions` | Lead outcome classifications |

**Database Schema (Key Fields):**
```sql
-- Campaign configuration
campaigns: id, organization_id, status, dial_rate, max_concurrent_calls,
           dialing_window_start, dialing_window_end, dialing_window_timezone,
           max_attempts, attempt_spacing_minutes, enable_amd, transfer_mode,
           scheduled_launch_date, auto_start_enabled, agent_tested

-- Lead tracking
leads: id, campaign_id, phone_number, campaign_attempts, 
       last_campaign_attempt_at, is_suppressed, status

-- Call records
calls: id, campaign_id, lead_id, call_sid, status, call_connected,
       call_outcome, kpi_achieved, transfer_status, amd_result
```

**Compliance Features:**

| Feature | Implementation |
|---------|----------------|
| **TCPA Calling Hours** | 8am-9pm recipient local time validation |
| **DNC List** | Pre-call suppression check via DNCService |
| **Attempt Limits** | Configurable max_attempts per campaign |
| **Attempt Spacing** | Minimum time between retry attempts |
| **Recording Disclosure** | Configurable announcement at call start |
| **A2P 10DLC** | Registered campaign numbers only |

---

#### 1.4.10 Concurrency & Throttling System

**Purpose:** Enterprise-grade rate limiting and concurrency management system that ensures compliance with Twilio CPS limits, prevents Ultravox API overload, and enables fair resource allocation across multi-tenant organizations.

**Core Components:**
| Component | File | Responsibility |
|-----------|------|----------------|
| UnifiedConcurrencyManager | `telephony/services/UnifiedConcurrencyManager.js` | Central orchestration of all concurrency and rate limiting |
| ConcurrencyGuard | `telephony/services/ConcurrencyGuard.js` | Guard mechanisms for call slot reservation and release |
| AdaptiveRateLimiter | `telephony/services/AdaptiveRateLimiter.js` | Dynamic rate adjustment with circuit breaker pattern |
| TwilioCPSService | `master-admin/services/TwilioCPSService.js` | Twilio sub-account CPS configuration and synchronization |

**System Architecture:**

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                    CONCURRENCY & THROTTLING LAYER                            │
├─────────────────────────────────────────────────────────────────────────────┤
│  ┌───────────────────────────────────────────────────────────────────────┐  │
│  │              UnifiedConcurrencyManager (Singleton)                     │  │
│  │  ┌─────────────────────────────────────────────────────────────────┐  │  │
│  │  │  Twilio Rate Limiter     │  Ultravox Limits      │  Statistics  │  │  │
│  │  │  • 1 CPS default         │  • 500 max concurrent │  • By org    │  │  │
│  │  │  • Per-org configurable  │  • 429 backoff logic  │  • By camp   │  │  │
│  │  │  • Queue processing      │  • Adaptive slowdown  │  • Metrics   │  │  │
│  │  └─────────────────────────────────────────────────────────────────┘  │  │
│  └───────────────────────────────────────────────────────────────────────┘  │
│                                    │                                         │
│         ┌──────────────────────────┼──────────────────────────┐             │
│         ▼                          ▼                          ▼             │
│  ┌─────────────────┐   ┌─────────────────────┐   ┌─────────────────────┐   │
│  │ ConcurrencyGuard│   │ AdaptiveRateLimiter │   │  TwilioCPSService   │   │
│  │ • Slot reserve  │   │ • Token bucket      │   │ • Sub-account sync  │   │
│  │ • Slot release  │   │ • Circuit breaker   │   │ • CPS push/pull     │   │
│  │ • Real-time     │   │ • Auto-recovery     │   │ • Audit logging     │   │
│  │   call counts   │   │ • Rate adjustment   │   │ • Verification      │   │
│  └─────────────────┘   └─────────────────────┘   └─────────────────────┘   │
└─────────────────────────────────────────────────────────────────────────────┘
```

**CPS (Calls Per Second) Throttling:**

| Level | Default | Configurable | Description |
|-------|---------|--------------|-------------|
| **Global Platform** | 1000 concurrent | `GLOBAL_MAX_CONCURRENT_CALLS` env | Maximum across all organizations |
| **Twilio Rate** | 1 CPS | Per-org in Twilio console | Twilio sub-account default limit |
| **Organization** | 50 concurrent | `autodialer_max_concurrent_calls` | Max simultaneous calls per org |
| **Campaign** | Inherits org | `max_concurrent_calls` on campaign | Optional campaign-level override |
| **Ultravox** | 500 concurrent | `ULTRAVOX_MAX_CONCURRENT_CALLS` env | Ultravox AI platform limit |

**Critical Twilio CPS Behavior:**
```
⚠️ IMPORTANT: Twilio sub-accounts default to 1 CPS (Calls Per Second).
The master account's CPS limit does NOT inherit to sub-accounts.
Each organization must request a CPS increase from Twilio for their sub-account.
Setting dial rate higher than actual sub-account CPS causes "initiated" call backlog.
```

**Rate Limiting Algorithms:**

1. **Token Bucket (AdaptiveRateLimiter):**
   - Tokens refill at `currentRate` per second
   - Each API call consumes 1 token
   - Requests blocked when tokens exhausted
   - Maximum tokens = current rate (prevents burst accumulation)

2. **Adaptive Rate Adjustment:**
   | Condition | Action | Factor |
   |-----------|--------|--------|
   | 10 consecutive successes | Increase rate | ×1.2 |
   | 2 consecutive failures | Decrease rate | ×0.5 |
   | 429 error received | Aggressive decrease | ×0.3 |
   | Circuit breaker opens | Block all requests | 30s timeout |

3. **Circuit Breaker States:**
   ```
   CLOSED (Normal) ─────► 5 consecutive failures ─────► OPEN (Blocking)
        ▲                                                     │
        │                                                     │ 30 second timeout
        │                                                     ▼
        └─────── Success in half-open ◄─────────────── HALF_OPEN (Testing)
                                           │
                                           │ Failure in half-open
                                           ▼
                                     OPEN (Blocking)
   ```

**Burst Handling & Queuing:**

The `UnifiedConcurrencyManager` implements a sophisticated call queue:

```javascript
// Queue processing runs every 1 second
_startTwilioRateLimiter() {
    setInterval(() => {
        // Apply slowdown factor if Ultravox is rate limiting
        const effectiveCallsPerSecond = Math.floor(
            TWILIO_CALLS_PER_SECOND * ultravoxLimits.slowdownFactor
        );
        
        // Process up to effectiveCallsPerSecond calls
        while (callsProcessed < effectiveCallsPerSecond && queue.length > 0) {
            const call = queue.shift();
            // Skip paused, expired, or stale calls
            if (call.pausedUntil > now) continue;
            if (now - call.timestamp > 300000) reject(); // 5 min expiry
            executeCall(call);
        }
    }, 1000);
}
```

**Queue Management Rules:**
| Rule | Threshold | Action |
|------|-----------|--------|
| Queue backup | >50 pending calls | Block new calls |
| Stale request | >5 minutes in queue | Auto-reject with expiry error |
| Initiated backlog | >50 "initiated" calls | Pause call creation |
| Initiated warning | >30 "initiated" calls | Log warning |

**Intelligent Initiated Call Throttling:**

When Twilio processes calls slower than the system creates them, calls stack up in "initiated" status:

```
Initiated Call Count:
├── 0-30: Normal operation
├── 30-50: Warning logged, continue cautiously
└── 50+: HALT call creation until queue drains
```

This prevents metric inflation and ensures Twilio can process the backlog before adding more calls.

**Ultravox 429 Handling:**

When Ultravox returns HTTP 429 (Too Many Requests):

1. **Immediate Response:**
   - Mark `is429Active = true`
   - Set `backoffUntil` from Retry-After header (default 60s)
   - Clear cache to ensure fresh counts

2. **Slowdown Escalation:**
   | Consecutive 429s | Slowdown Factor | Meaning |
   |------------------|-----------------|---------|
   | 1 | 0.8 | Light slowdown (80% speed) |
   | 2 | 0.5 | Moderate slowdown (50% speed) |
   | 3+ | 0.2 | Severe slowdown (20% speed) |

3. **Max Concurrent Reduction:**
   - Reduce `max` by 20% on each 429
   - Never go below 10 concurrent calls
   - Gradually recover after consecutive successes

4. **Recovery Logic:**
   - After 5 consecutive successes: Begin increasing limits
   - Slowdown factor increased by ×1.2 per success
   - After 10 consecutive successes: Clear `is429Active`

**ConcurrencyGuard - Slot Reservation:**

The ConcurrencyGuard provides atomic slot reservation:

```javascript
// Check availability (real-time query to calls table)
const canMake = await guard.canMakeCall(organizationId, campaignId);

// Reserve slot (atomic increment via RPC)
const reservation = await guard.reserveCallSlot(organizationId, campaignId);

// Execute call...

// Release slot (atomic decrement via RPC)
await guard.releaseCallSlot(organizationId);
```

**Real-Time vs Counter-Based Limits:**

| Approach | Used For | Implementation |
|----------|----------|----------------|
| **Real-time queries** | Current active calls | `SELECT COUNT(*) FROM calls WHERE status IN ('ringing', 'in-progress')` |
| **Atomic counters** | High-frequency operations | `increment_call_counter` / `decrement_call_counter` RPC functions |
| **Cached limits** | Organization/campaign settings | 5-second TTL cache for performance |

**TwilioCPSService - Sub-Account Management:**

| Operation | Description |
|-----------|-------------|
| `getCPSLimitFromTwilio(orgId)` | Fetch actual CPS limit from Twilio sub-account |
| `setCPSLimitInTwilio(orgId, limit)` | Update CPS limit on Twilio sub-account (1-100 range) |
| `syncAllOrganizationsCPS()` | Batch sync all orgs with their Twilio sub-accounts |
| `pushCPSToTwilio(orgId, limit, userId, reason)` | Admin action to update CPS with audit logging |

**Twilio Integration Flow:**

```
Master Account ──────► getCPSLimitFromTwilio() ──────► Sub-Account
     │                         │                           │
     │                         ▼                           │
     │              ┌──────────────────┐                   │
     │              │ account.fetch()  │                   │
     │              │ callsPerSecond   │                   │
     │              └──────────────────┘                   │
     │                         │                           │
     │                         ▼                           │
     │              ┌──────────────────┐                   │
     │              │ Sync to Database │                   │
     │              │ twilio_cps_limit │                   │
     │              └──────────────────┘                   │
     │                                                     │
     ▼                                                     ▼
setCPSLimitInTwilio() ──────────────────────────► account.update()
     │                                              CallsPerSecond
     ▼
┌──────────────────┐
│ cps_audit_log    │
│ • previous_cps   │
│ • new_cps        │
│ • changed_by     │
│ • change_reason  │
└──────────────────┘
```

**Database Tables:**

| Table | Purpose |
|-------|---------|
| `organizations` | Stores `twilio_cps_limit`, `autodialer_max_concurrent_calls`, `cps_verified_with_twilio` |
| `campaigns` | Stores `max_concurrent_calls` for campaign-level overrides |
| `global_call_counters` | Atomic counters for global and per-org call tracking |
| `cps_audit_log` | Audit trail for all CPS changes |
| `calls` | Real-time call status tracking (`initiated`, `ringing`, `in-progress`, etc.) |

**Database Schema:**
```sql
-- Organization CPS settings
organizations: twilio_cps_limit, autodialer_max_concurrent_calls, 
               cps_verified_with_twilio, cps_last_updated_at, cps_last_updated_by

-- Global counters (for atomic operations)
global_call_counters: id, organization_id, counter_type, current_calls, 
                      max_calls, last_updated

-- CPS audit trail
cps_audit_log: id, organization_id, previous_cps, new_cps, changed_by,
               change_reason, verified_with_twilio, created_at

-- Real-time call tracking
calls: id, organization_id, campaign_id, status, call_connected,
       created_at, updated_at
```

**RPC Functions for Atomic Operations:**
```sql
-- Atomic increment
CREATE FUNCTION increment_call_counter(org_id UUID, counter_type_param TEXT)
RETURNS TABLE(current_calls INT, max_calls INT) AS $$
    UPDATE global_call_counters 
    SET current_calls = current_calls + 1, last_updated = NOW()
    WHERE organization_id = org_id AND counter_type = counter_type_param
    RETURNING current_calls, max_calls;
$$ LANGUAGE SQL;

-- Atomic decrement (floor at 0)
CREATE FUNCTION decrement_call_counter(org_id UUID, counter_type_param TEXT)
RETURNS TABLE(current_calls INT, max_calls INT) AS $$
    UPDATE global_call_counters 
    SET current_calls = GREATEST(0, current_calls - 1), last_updated = NOW()
    WHERE organization_id = org_id AND counter_type = counter_type_param
    RETURNING current_calls, max_calls;
$$ LANGUAGE SQL;
```

**Monitoring & Statistics:**

The UnifiedConcurrencyManager provides comprehensive statistics:

```javascript
await manager.getStatistics();
// Returns:
{
    global: { active: 150, max: 1000, utilization: "15%" },
    ultravox: { active: 120, max: 500, is429Active: false, slowdownFactor: 1 },
    queue: { 
        length: 5, 
        totalQueued: 10000, 
        totalProcessed: 9800, 
        totalFailed: 50,
        total429s: 3 
    },
    byOrganization: { "org-123": 45, "org-456": 30 },
    byCampaign: { "camp-abc": 25, "camp-def": 20 }
}
```

**Environment Variables:**

| Variable | Default | Description |
|----------|---------|-------------|
| `GLOBAL_MAX_CONCURRENT_CALLS` | 1000 | Maximum concurrent calls across all organizations |
| `ULTRAVOX_MAX_CONCURRENT_CALLS` | 500 | Maximum concurrent Ultravox AI calls |
| `TWILIO_MASTER_ACCOUNT_SID` | - | Master Twilio account for sub-account management |
| `TWILIO_MASTER_AUTH_TOKEN` | - | Master Twilio auth token |

**Best Practices:**

1. **CPS Configuration:**
   - Always verify sub-account CPS with Twilio before increasing dial rates
   - Use `syncAllOrganizationsCPS()` on startup to ensure database matches Twilio
   - Monitor "initiated" call counts for CPS mismatch indicators

2. **Rate Limit Recovery:**
   - Allow automatic recovery - don't manually reset during 429 handling
   - Monitor consecutive 429s as indicator of capacity issues
   - Consider increasing Ultravox plan if persistent 429s

3. **Multi-Tenant Fairness:**
   - Set appropriate per-organization limits to prevent resource monopolization
   - Campaign-level limits for high-volume customers
   - Monitor utilization across tenants for capacity planning

---

#### 1.4.11 Compliance Systems (TCPA/DNC/A2P)

**Purpose:** Comprehensive regulatory compliance infrastructure ensuring all outbound communications (voice and SMS) adhere to TCPA calling hour restrictions, Do Not Call (DNC) list management, and A2P 10DLC registration requirements for SMS messaging.

**Core Components:**
| Component | File | Responsibility |
|-----------|------|----------------|
| TCPAComplianceService | `telephony/services/TCPAComplianceService.js` | Timezone-based calling hour enforcement |
| DNCService | `texting/services/DNCService.js` | Do Not Call list management and STOP/HELP handling |
| A2PRegistrationService | `texting/services/A2PRegistrationService.js` | A2P 10DLC business and campaign registration |

**System Architecture:**

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                        COMPLIANCE LAYER                                       │
├─────────────────────────────────────────────────────────────────────────────┤
│  ┌───────────────────────────────────────────────────────────────────────┐  │
│  │                    Pre-Communication Checks                            │  │
│  │  ┌─────────────────┐  ┌─────────────────┐  ┌─────────────────────┐   │  │
│  │  │ TCPA Compliance │  │  DNC Check      │  │  A2P Registration   │   │  │
│  │  │ • Time zone     │  │  • Phone lookup │  │  • Brand status     │   │  │
│  │  │ • Calling hours │  │  • Block if DNC │  │  • Campaign status  │   │  │
│  │  │ • 8AM-9PM local │  │  • Audit log    │  │  • Messaging svc    │   │  │
│  │  └─────────────────┘  └─────────────────┘  └─────────────────────┘   │  │
│  └───────────────────────────────────────────────────────────────────────┘  │
│                                    │                                         │
│         ┌──────────────────────────┼──────────────────────────────┐         │
│         ▼                          ▼                              ▼         │
│  ┌─────────────────┐   ┌─────────────────────┐   ┌─────────────────────┐   │
│  │   Voice Calls   │   │    SMS Messages     │   │   Audit Logging     │   │
│  │ • Autodialer    │   │ • AI SMS Journeys   │   │ • texting_events    │   │
│  │ • AI Receptionist│  │ • Campaign SMS      │   │ • DNC history       │   │
│  │ • Warm Transfer │   │ • STOP/HELP replies │   │ • A2P status logs   │   │
│  └─────────────────┘   └─────────────────────┘   └─────────────────────┘   │
└─────────────────────────────────────────────────────────────────────────────┘
```

---

**TCPA Compliance (TCPAComplianceService)**

The Telephone Consumer Protection Act (TCPA) requires telemarketing calls be made only between 8:00 AM and 9:00 PM in the **recipient's local time zone**.

**Timezone Detection:**

| Method | Implementation |
|--------|----------------|
| **Area Code Mapping** | 400+ US area codes mapped to IANA timezones |
| **Default Fallback** | `America/New_York` (Eastern Time) for unknown codes |
| **Time Calculation** | moment-timezone for DST-aware local time |

**Calling Hour Rules:**
```
TCPA Legal Hours: 8:00 AM - 8:59 PM (recipient's local time)
├── Hour >= 8 AND Hour < 21 → ALLOWED
├── Hour < 8 → BLOCKED (too early)
└── Hour >= 21 → BLOCKED (too late, next callable: 8 AM next day)
```

**Core Methods:**

| Method | Purpose |
|--------|---------|
| `canCallNumber(phoneNumber)` | Check if call is allowed, returns next callable time if blocked |
| `batchCheckNumbers(phoneNumbers[])` | Bulk check for campaign pre-filtering |
| `getCurrentCallingWindows()` | Status of all US timezones (open/closed, time until change) |
| `getRecipientLocalTime(phoneNumber)` | Get recipient's current local time and timezone |
| `getTimezoneForPhoneNumber(phoneNumber)` | Extract timezone from area code |

**Calling Window Status Example:**
```javascript
tcpaComplianceService.getCurrentCallingWindows();
// Returns:
{
    "America/New_York": { localTime: "2:30 PM", canCall: true, status: "open", closesIn: "6h 30m" },
    "America/Chicago": { localTime: "1:30 PM", canCall: true, status: "open", closesIn: "7h 30m" },
    "America/Los_Angeles": { localTime: "11:30 AM", canCall: true, status: "open", closesIn: "9h 30m" },
    "Pacific/Honolulu": { localTime: "8:30 AM", canCall: true, status: "open", closesIn: "12h 30m" }
}
```

**Statistics Tracking:**
```javascript
tcpaComplianceService.getStats();
// Returns:
{
    checksPerformed: 15420,
    callsBlocked: 2103,
    callsAllowed: 13317,
    blockRate: "13.64%",
    uptimeMinutes: 1440
}
```

---

**Do Not Call (DNC) Management (DNCService)**

Organization-scoped DNC lists prevent outreach to recipients who have opted out or been flagged.

**DNC Entry Sources:**
| Source | Description |
|--------|-------------|
| `stop_reply` | Recipient texted STOP, UNSUBSCRIBE, CANCEL, etc. |
| `manual` | Manually added by organization staff |
| `carrier_block` | Carrier rejected message (invalid number) |
| `import` | Bulk imported from external DNC list |
| `admin` | Added by system administrator |

**Core Methods:**

| Method | Purpose |
|--------|---------|
| `addToDNC(orgId, phone, source, conversationId, reason, addedBy)` | Add phone to organization's DNC list |
| `isOnDNC(orgId, phone)` | Check if phone is on DNC list (returns boolean) |
| `getDNCEntry(orgId, phone)` | Get full DNC entry with metadata |
| `getDNCList(orgId, options)` | Paginated list of DNC entries with search |
| `removeFromDNC(orgId, phone, removedBy)` | Remove phone from DNC (opt back in) |
| `bulkImport(orgId, phoneNumbers[], source, addedBy)` | Import DNC list with deduplication |
| `getDNCStats(orgId)` | Statistics by source type |

**STOP/HELP Keyword Handling:**

When recipients reply with STOP or HELP keywords, the system automatically responds:

```
STOP Reply Flow:
1. Recipient sends "STOP" or similar keyword
2. DNCService.handleStopReply() triggered
3. Phone added to DNC list with source='stop_reply'
4. AI-generated confirmation sent: "You have been unsubscribed from [Brand]. Reply START to opt back in."
5. Conversation marked as DNC status
6. Event logged for compliance audit

HELP Reply Flow:
1. Recipient sends "HELP"
2. DNCService.handleHelpReply() triggered
3. AI-generated help response with support contact info
4. No DNC action taken
```

**STOP Keywords Detected:**
- STOP, UNSUBSCRIBE, CANCEL, END, QUIT
- Case-insensitive matching

**Phone Number Normalization:**
```javascript
// All formats normalized to E.164
"(555) 123-4567" → "+15551234567"
"555-123-4567"   → "+15551234567"
"15551234567"    → "+15551234567"
```

---

**A2P 10DLC Registration (A2PRegistrationService)**

A2P (Application-to-Person) 10DLC is the industry standard for business SMS in the US. All organizations sending SMS must complete A2P registration through Twilio Trust Hub.

**Registration Workflow:**

```
┌──────────────────────────────────────────────────────────────────────────┐
│                    A2P 10DLC REGISTRATION PIPELINE                         │
├──────────────────────────────────────────────────────────────────────────┤
│                                                                            │
│  Step 1: Business Registration                                             │
│  ┌────────────────────────────────────────────────────────────────────┐   │
│  │ registerBusiness()                                                   │   │
│  │ • Create Customer Profile (Secondary Business)                       │   │
│  │ • Create End User (Authorized Representative)                        │   │
│  │ • Create Business Address                                            │   │
│  │ • Submit to Twilio Trust Hub                                         │   │
│  │ → Status: customer_profile_pending (2-3 business days)               │   │
│  └────────────────────────────────────────────────────────────────────┘   │
│                              ↓                                             │
│  Step 2: A2P Trust Product                                                 │
│  ┌────────────────────────────────────────────────────────────────────┐   │
│  │ createA2pTrustProductFromExistingProfile()                          │   │
│  │ • Create A2P Messaging Trust Product                                 │   │
│  │ • Attach Customer Profile                                            │   │
│  │ • Create A2P Messaging Profile EndUser                               │   │
│  │ • Run compliance evaluation                                          │   │
│  │ → Status: brand_submitted (2-3 business days)                        │   │
│  └────────────────────────────────────────────────────────────────────┘   │
│                              ↓                                             │
│  Step 3: Brand & Campaign Registration                                     │
│  ┌────────────────────────────────────────────────────────────────────┐   │
│  │ submitCampaign()                                                     │   │
│  │ • Create Brand Registration (via Messaging API)                      │   │
│  │ • Create Messaging Service                                           │   │
│  │ • Register A2P Campaign with use case                                │   │
│  │ • Configure opt-in/opt-out messages                                  │   │
│  │ → Status: campaign_submitted (3-7 business days for carrier review)  │   │
│  └────────────────────────────────────────────────────────────────────┘   │
│                              ↓                                             │
│  Step 4: Phone Number Assignment                                           │
│  ┌────────────────────────────────────────────────────────────────────┐   │
│  │ TwilioMessagingService.assignPhoneToMessagingService()              │   │
│  │ • Add phone numbers to Messaging Service                             │   │
│  │ • Numbers now send via registered campaign                           │   │
│  │ → Status: active                                                     │   │
│  └────────────────────────────────────────────────────────────────────┘   │
│                                                                            │
└──────────────────────────────────────────────────────────────────────────┘
```

**Required Business Information:**

| Field | Description |
|-------|-------------|
| `businessName` | Legal business name |
| `ein` | Federal EIN (Tax ID) |
| `address`, `city`, `state`, `postalCode` | Business address |
| `website` | Company website URL |
| `vertical` | Business industry category |
| `representativeFirstName/LastName` | Authorized representative name |
| `representativeEmail/Phone` | Representative contact info |
| `representativeJobTitle` | Representative's role |

**Campaign Use Cases:**
| Use Case | Twilio Code | Description |
|----------|-------------|-------------|
| `marketing` | MARKETING | Promotional messages |
| `account_notifications` | ACCOUNT_NOTIFICATION | Account alerts |
| `customer_care` | CUSTOMER_CARE | Support messages |
| `delivery_notifications` | DELIVERY_NOTIFICATION | Shipping updates |
| `2fa` | 2FA | Two-factor authentication |
| `mixed` | MIXED | Multiple message types |
| `low_volume` | LOW_VOLUME_MIXED | <1000 messages/day |

**Required Campaign Information:**
```javascript
{
    useCase: 'marketing',
    description: 'Promotional messages for product launches and sales',
    sampleMessages: [
        '🎉 Flash Sale! 30% off all products today only. Shop now: example.com/sale',
        'New arrivals just dropped! Check out our latest collection: example.com/new'
    ],
    optInMethod: 'Customers opt in via website signup form and text confirmation',
    optInMessage: 'You are now subscribed to [Brand] alerts. Reply STOP to unsubscribe.',
    optOutMessage: 'You have been unsubscribed. Reply START to opt back in.',
    helpMessage: 'Reply HELP for support or call 555-123-4567.'
}
```

**Registration Status Tracking:**

| Status | Meaning |
|--------|---------|
| `not_started` | No registration initiated |
| `business_info_submitted` | Business info collected, awaiting Trust Hub creation |
| `customer_profile_pending` | Customer Profile submitted, awaiting Twilio review |
| `brand_submitted` | A2P Trust Product submitted, awaiting approval |
| `campaign_submitted` | Campaign submitted, awaiting carrier review |
| `active` | Fully approved and ready for messaging |
| `rejected` | Registration rejected (requires remediation) |

**Profile Detection:**

The system can detect existing Twilio Trust Hub profiles to skip redundant registration:

```javascript
const detection = await a2pRegistrationService.detectExistingProfile(organizationId);
// Returns:
{
    success: true,
    hasExistingCustomerProfile: true,
    hasExistingA2pTrustProduct: false,
    customerProfile: { sid: 'BUxxxxxxx', status: 'twilio-approved' },
    canSkipBusinessInfo: true
}
```

---

**Compliance Checks in Call/SMS Flows**

**Pre-Call Compliance Check (Autodialer):**
```
1. Lead fetched from queue
2. TCPAComplianceService.canCallNumber(leadPhone)
   ├── If blocked → Schedule for next callable time
   └── If allowed → Proceed
3. Check organization quiet hours (if configured)
4. Initiate call
```

**Pre-SMS Compliance Check:**
```
1. Message queued for sending
2. DNCService.isOnDNC(orgId, recipientPhone)
   ├── If on DNC → Skip message, log blocked
   └── If not on DNC → Proceed
3. A2PRegistrationService.getRegistrationStatus(orgId)
   ├── If not active → Block all SMS for org
   └── If active → Send via registered Messaging Service
4. Send message through TwilioMessagingService
```

---

**Quiet Hours (Organization-Level)**

Organizations can configure additional quiet hours beyond TCPA requirements:

```javascript
// Organization settings
{
    quiet_hours_enabled: true,
    quiet_hours_start: "20:00",  // 8 PM
    quiet_hours_end: "09:00",    // 9 AM
    quiet_hours_timezone: "America/New_York"
}
```

This allows businesses to further restrict outreach hours based on their preferences.

---

**Consent Management**

**Opt-In Tracking:**
| Field | Purpose |
|-------|---------|
| `opt_in_method` | How consent was obtained (web form, SMS keyword, verbal) |
| `opt_in_timestamp` | When consent was recorded |
| `opt_in_ip_address` | IP address if web-based opt-in |
| `double_opt_in` | Whether confirmation was required |

**Opt-Out Handling:**
- Immediate processing of STOP keywords
- Automatic DNC list addition
- Confirmation message sent
- All scheduled messages cancelled
- Compliance event logged

---

**Audit Logging**

All compliance events are logged to `texting_events` table for regulatory audit:

| Event Type | Description |
|------------|-------------|
| `DNC_ADDED` | Phone added to DNC list |
| `DNC_REMOVED` | Phone removed from DNC list |
| `STOP_RECEIVED` | STOP keyword processed |
| `HELP_RECEIVED` | HELP keyword processed |
| `TCPA_BLOCKED` | Call blocked due to TCPA hours |
| `A2P_STATUS_CHANGE` | A2P registration status updated |

**Event Log Structure:**
```sql
texting_events: id, organization_id, conversation_id, event_type,
                metadata (JSONB), created_at
```

**Metadata Examples:**
```javascript
// DNC_ADDED event
{
    phone: "+15551234567",
    source: "stop_reply",
    reason: "User replied: STOP"
}

// TCPA_BLOCKED event
{
    phone: "+15551234567",
    recipientTimezone: "America/Los_Angeles",
    localTime: "9:15 PM",
    nextCallableTime: "8:00 AM PST"
}
```

---

**Database Schema:**

```sql
-- DNC List
texting_dnc: id, organization_id, phone_number, source, conversation_id,
             reason, added_by, created_at
             UNIQUE(organization_id, phone_number)

-- A2P Registration
texting_a2p_registrations: id, organization_id,
             customer_profile_sid, a2p_trust_product_sid, brand_registration_sid,
             campaign_sid, messaging_service_sid,
             overall_status, campaign_status, campaign_use_case,
             trust_hub_business_name, trust_hub_ein, trust_hub_website,
             trust_hub_rep_first_name, trust_hub_rep_last_name,
             trust_hub_rep_email, trust_hub_rep_phone,
             created_at, updated_at

-- Compliance Audit Trail
texting_events: id, organization_id, conversation_id, event_type,
                metadata, created_at
```

**Best Practices:**

1. **TCPA Compliance:**
   - Always check calling hours before initiating outbound calls
   - Use batch checking for campaign pre-filtering
   - Monitor block rate statistics for timezone distribution insights

2. **DNC Management:**
   - Process STOP requests immediately (no delay)
   - Send confirmation within same message thread
   - Maintain audit trail for regulatory inquiries
   - Regularly import external DNC lists (Federal, State)

3. **A2P Registration:**
   - Complete registration before sending any campaign SMS
   - Use accurate business information (verification required)
   - Provide realistic sample messages matching actual usage
   - Monitor registration status and address rejections promptly

4. **Audit Readiness:**
   - Retain compliance logs for minimum 4 years
   - Document consent collection methods
   - Track opt-in/opt-out with timestamps
   - Enable log export for regulatory requests

---

#### 1.4.12 Voicemail System

**Purpose:** Enterprise voicemail infrastructure enabling missed call capture, AI-powered transcription, multi-channel notification delivery, and customizable greeting management for AI receptionists.

**Core Components:**
| Component | File | Responsibility |
|-----------|------|----------------|
| VoicemailService | `telephony/services/VoicemailService.js` | Core voicemail CRUD, recording handling, transcription management |
| VoicemailNotificationService | `notifications/services/VoicemailNotificationService.js` | Multi-channel notification delivery with cooldown management |
| voicemail-routes | `telephony/routes/voicemail-routes.js` | REST API endpoints for voicemail management |
| voicemail-twiml-routes | `telephony/routes/voicemail-twiml-routes.js` | TwiML generation for Twilio voicemail flow |

**System Architecture:**

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                         VOICEMAIL SYSTEM                                      │
├─────────────────────────────────────────────────────────────────────────────┤
│                                                                               │
│  ┌─────────────────────────────────────────────────────────────────────────┐ │
│  │                      INBOUND CALL FLOW                                   │ │
│  │  Caller → AI Receptionist → Transfer Fail/After-Hours → Voicemail       │ │
│  └─────────────────────────────────────────────────────────────────────────┘ │
│                                    │                                          │
│         ┌──────────────────────────┼──────────────────────────┐              │
│         ▼                          ▼                          ▼              │
│  ┌─────────────────┐   ┌─────────────────────┐   ┌─────────────────────┐    │
│  │ TwiML Generator │   │   VoicemailService  │   │ Notification Service│    │
│  │ • Greeting play │   │ • Record creation   │   │ • Email alerts      │    │
│  │ • Recording init│   │ • Status tracking   │   │ • In-app notify     │    │
│  │ • Beep tone     │   │ • Audio storage     │   │ • High priority     │    │
│  │ • Confirmation  │   │ • Metadata capture  │   │ • Daily summary     │    │
│  └─────────────────┘   └─────────────────────┘   └─────────────────────┘    │
│                                    │                                          │
│                                    ▼                                          │
│                    ┌─────────────────────────────────┐                       │
│                    │     Deepgram Transcription      │                       │
│                    │ • Speech-to-text conversion     │                       │
│                    │ • Confidence scoring            │                       │
│                    │ • Async processing              │                       │
│                    └─────────────────────────────────┘                       │
└─────────────────────────────────────────────────────────────────────────────┘
```

---

**Voicemail Recording Flow**

The voicemail recording process is orchestrated through Twilio TwiML webhooks:

```
1. Call Arrives → AI Receptionist handles
2. Transfer Attempt (if configured)
   ├── Success → Call continues with human
   └── Failure/Timeout → Redirect to Voicemail
3. TwiML Greeting Endpoint Called
   ├── Create voicemail record (status: 'recording')
   ├── Play custom or default greeting
   └── Start recording with beep
4. Caller Leaves Message
   ├── Max duration: configurable (default 180s)
   ├── Finish on key: # (pound)
   └── Silence trim enabled
5. Recording Complete Webhook
   ├── Update voicemail with recording URL
   ├── Set status to 'new'
   └── Trigger transcription + notifications
6. Recording Status Webhook
   ├── Handle recording failures
   └── Update metadata
```

**TwiML Endpoints:**

| Endpoint | Method | Purpose |
|----------|--------|---------|
| `/api/v1/twiml/voicemail/greeting/:voicemailNumber` | POST | Play greeting, initialize recording |
| `/api/v1/twiml/voicemail/recording-complete` | POST | Handle recording completion |
| `/api/v1/twiml/voicemail/recording-status` | POST | Recording status updates |
| `/api/v1/twiml/voicemail/health` | GET | Health check endpoint |

**Recording Configuration:**

```javascript
twiml.record({
    action: `${baseUrl}/api/v1/twiml/voicemail/recording-complete`,
    maxLength: voicemailSettings.voicemail_max_duration || 180,  // 3 min default
    transcribe: false,  // Use Deepgram instead
    playBeep: true,
    finishOnKey: '#',
    timeout: 5,         // 5 second silence timeout
    trim: 'trim-silence'
});
```

---

**Voicemail Storage and Retrieval**

**Status Lifecycle:**

| Status | Description | Transitions To |
|--------|-------------|----------------|
| `recording` | Initial state during caller recording | `new` |
| `new` | Recording complete, unlistened | `listened` |
| `listened` | User has played voicemail | `archived` |
| `archived` | Soft deleted, hidden from main view | (permanent) |
| `deleted` | Permanently removed | - |

**Priority Levels:**

| Priority | Use Case |
|----------|----------|
| `low` | Standard voicemails, informational |
| `normal` | Default for all new voicemails |
| `high` | Important callers, urgent context detected |
| `urgent` | VIP callers, emergency keywords detected |

**REST API Endpoints:**

| Endpoint | Method | Purpose |
|----------|--------|---------|
| `/api/v1/voicemails` | GET | List with filtering, pagination, search |
| `/api/v1/voicemails/:id` | GET | Get specific voicemail details |
| `/api/v1/voicemails/:id/listened` | PATCH | Mark as listened |
| `/api/v1/voicemails/:id` | DELETE | Archive voicemail |
| `/api/v1/voicemails/:id/transcribe` | POST | Trigger manual transcription |
| `/api/v1/voicemails/:id/audio` | GET | Stream audio playback |
| `/api/v1/voicemails/settings` | GET | Get organization settings |
| `/api/v1/voicemails/settings` | PATCH | Update organization settings |
| `/api/v1/voicemails/summary` | GET | Dashboard summary stats |
| `/api/v1/voicemails/transfer` | POST | AI tool transfer to voicemail |

**Filtering Options:**

```javascript
// GET /api/v1/voicemails
{
    status: 'new' | 'listened' | 'archived',
    priority: 'low' | 'normal' | 'high' | 'urgent',
    startDate: ISO8601,
    endDate: ISO8601,
    callerNumber: string,
    searchTerm: string,  // Searches transcription, name, phone
    agentId: UUID,       // Filter by receptionist agent
    page: number,
    limit: 1-100,
    sortBy: 'created_at' | 'updated_at' | 'priority' | 'caller_name',
    sortOrder: 'asc' | 'desc'
}
```

---

**Transcription Integration**

Voicemail transcription uses Deepgram for high-accuracy speech-to-text conversion.

**Transcription Status Flow:**

```
pending → processing → completed | failed
```

| Status | Description |
|--------|-------------|
| `pending` | Recording complete, awaiting transcription |
| `processing` | Transcription in progress |
| `completed` | Transcription successful, text available |
| `failed` | Transcription error, retry available |

**Transcription Data Fields:**

| Field | Type | Description |
|-------|------|-------------|
| `transcription` | text | Full transcription text |
| `transcription_confidence` | decimal | 0.0-1.0 confidence score |
| `transcription_status` | enum | Current transcription state |
| `transcription_error` | text | Error details if failed |
| `deepgram_request_id` | string | External request tracking |

**Manual Transcription Retry:**

```
POST /api/v1/voicemails/:id/transcribe
→ Sets transcription_status = 'processing'
→ Triggers Deepgram API call
→ Updates record on completion
```

---

**Notification Delivery**

**VoicemailNotificationService** handles multi-channel notification delivery with intelligent cooldown management to prevent notification spam.

**Notification Types:**

| Type | Cooldown | Description |
|------|----------|-------------|
| `new_voicemail_received` | None | Each voicemail triggers notification |
| `high_priority_voicemail` | None | Urgent voicemails always notify |
| `voicemail_transcription_completed` | None | Transcription ready notification |
| `voicemail_transcription_failed` | 15 min | Per-voicemail cooldown |
| `voicemail_recording_failed` | 5 min | Per-call cooldown |
| `daily_voicemail_summary` | 22 hours | Once per day summary |
| `voicemail_system_error` | 30 min | System-wide error alerts |

**Notification Payload (new_voicemail_received):**

```javascript
{
    organization_name: 'Acme Corp',
    caller_name: 'John Smith',
    caller_phone_number: '+15551234567',
    duration_minutes: '1.5',
    transcription_preview: 'Transcription: "Hi, I wanted to follow up on..."',
    voicemail_id: 'uuid',
    priority: 'normal',
    actionUrl: '/voicemails/uuid',
    actionLabel: 'Listen to Voicemail'
}
```

**Notification Triggers:**

1. **Recording Completion:**
   - Voicemail saved with recording URL
   - Status set to 'new'
   - `sendNewVoicemailNotification()` called

2. **Transcription Completion:**
   - Transcription successful
   - `sendTranscriptionCompletedNotification()` called

3. **High Priority Detection:**
   - Priority set to 'high' or 'urgent'
   - `sendHighPriorityVoicemailAlert()` called

4. **Daily Summary (Scheduled):**
   - Aggregates day's voicemails per organization
   - `sendDailyVoicemailSummary()` with counts

---

**Voicemail Greeting Customization**

Organizations can configure custom voicemail greetings via the `receptionist_configs` table.

**Settings Fields:**

| Field | Type | Default | Description |
|-------|------|---------|-------------|
| `voicemail_enabled` | boolean | true | Enable/disable voicemail |
| `voicemail_number` | string | null | Dedicated voicemail DID |
| `voicemail_greeting` | text | (default message) | Custom greeting text |
| `voicemail_max_duration` | integer | 180 | Max recording seconds (30-600) |

**Default Greeting:**
```
"Please leave your message after the tone, and we will get back to you as soon as possible."
```

**Custom Greeting Example:**
```
"Thank you for calling Acme Corp. We're sorry we missed your call. Please leave your name, number, and a brief message, and our team will return your call within 24 hours."
```

**Greeting Validation:**
- Minimum length: 10 characters
- Maximum length: 500 characters
- Voice: Twilio 'alice' (natural-sounding female)

---

**After-Hours Voicemail Routing**

When AI receptionists are configured with business hours, after-hours calls can automatically route to voicemail.

**Routing Flow:**

```
Inbound Call
    │
    ├── Within Business Hours?
    │   ├── YES → AI Receptionist handles
    │   │           ├── Transfer attempted → Success/Voicemail
    │   │           └── Conversation continues
    │   │
    │   └── NO → After-Hours Routing
    │               ├── After-hours message played
    │               └── Redirect to Voicemail
```

**Transfer to Voicemail (from AI Tool):**

The Ultravox AI agent can initiate voicemail transfer via tool call:

```javascript
// POST /api/v1/voicemails/transfer
{
    callId: 'ultravox-call-id-or-twilio-sid',
    reason: 'caller requested voicemail',
    caller_context: {
        name: 'John Smith',
        intent: 'schedule appointment'
    }
}
```

**Transfer Processing:**

1. Validate call ID and extract organization
2. Map Ultravox call ID to Twilio Call SID if needed
3. Get organization voicemail settings
4. Generate TwiML redirect to voicemail greeting
5. Update Twilio call with new TwiML
6. Log transfer in call metadata

---

**Database Schema**

**voicemails Table:**

```sql
CREATE TABLE voicemails (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    organization_id UUID NOT NULL REFERENCES organizations(id),
    
    -- Caller Information
    caller_phone_number VARCHAR(20) NOT NULL,
    caller_name VARCHAR(255),
    caller_id VARCHAR(50),
    
    -- Voicemail Routing
    voicemail_number VARCHAR(20),
    receptionist_agent_id UUID REFERENCES ai_agents(id),
    
    -- Twilio Integration
    twilio_call_sid VARCHAR(50),
    twilio_recording_sid VARCHAR(50),
    
    -- Recording Data
    recording_url TEXT,
    recording_duration INTEGER,  -- seconds
    audio_file_path TEXT,
    audio_file_size INTEGER,
    audio_format VARCHAR(20),
    
    -- Transcription
    transcription TEXT,
    transcription_confidence DECIMAL(3,2),
    transcription_status VARCHAR(20) DEFAULT 'pending',
    transcription_error TEXT,
    deepgram_request_id VARCHAR(100),
    
    -- Status
    status VARCHAR(20) DEFAULT 'new',
    priority VARCHAR(20) DEFAULT 'normal',
    
    -- Metadata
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

-- Indexes for common queries
CREATE INDEX idx_voicemails_org_status ON voicemails(organization_id, status);
CREATE INDEX idx_voicemails_org_created ON voicemails(organization_id, created_at DESC);
CREATE INDEX idx_voicemails_call_sid ON voicemails(twilio_call_sid);
CREATE INDEX idx_voicemails_caller_phone ON voicemails(organization_id, caller_phone_number);
```

**receptionist_configs (Voicemail Settings):**

```sql
-- Voicemail-related columns in receptionist_configs
voicemail_enabled BOOLEAN DEFAULT true,
voicemail_number VARCHAR(20),
voicemail_greeting TEXT,
voicemail_max_duration INTEGER DEFAULT 180
```

**Security:**

- Row-Level Security (RLS) enabled on voicemails table
- Organization-scoped access via `organization_id` filter
- Twilio webhook signature validation for all TwiML endpoints
- Audio URLs proxied through authenticated API endpoint

---

**Best Practices:**

1. **Recording Quality:**
   - Configure appropriate max duration (180s for general, 300s for detailed messages)
   - Enable silence trimming to remove dead air
   - Use # key as escape for callers who finish early

2. **Transcription:**
   - Monitor transcription confidence scores
   - Retry failed transcriptions with manual trigger
   - Consider low-confidence transcriptions for manual review

3. **Notifications:**
   - Enable high-priority alerts for VIP callers
   - Configure daily summaries for busy organizations
   - Set appropriate cooldowns to prevent notification fatigue

4. **Greeting Management:**
   - Keep greetings concise (under 30 seconds when spoken)
   - Include business name and callback timeframe
   - Update greetings for holidays/closures

5. **Data Retention:**
   - Archive listened voicemails after 30 days
   - Permanently delete archived voicemails per retention policy
   - Export voicemails before deletion for compliance

---

## 2. Architecture Diagram

### 2.1 High-Level System Architecture

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                              CLIENT LAYER                                    │
├─────────────────────────────────────────────────────────────────────────────┤
│  ┌──────────────────────┐  ┌──────────────────────┐  ┌────────────────────┐ │
│  │   React SPA (Vite)   │  │   Twilio Voice SDK   │  │  Socket.IO Client  │ │
│  │   - Dashboard Pages  │  │   - Softphone        │  │  - Real-time       │ │
│  │   - Campaign Mgmt    │  │   - Agent Extension  │  │    Updates         │ │
│  │   - Analytics        │  │   - Call Controls    │  │  - Notifications   │ │
│  └──────────┬───────────┘  └──────────┬───────────┘  └─────────┬──────────┘ │
└─────────────┼──────────────────────────┼─────────────────────────┼───────────┘
              │ HTTPS (REST API)         │ WebRTC                  │ WSS
              ▼                          ▼                         ▼
┌─────────────────────────────────────────────────────────────────────────────┐
│                             API GATEWAY LAYER                                │
├─────────────────────────────────────────────────────────────────────────────┤
│  ┌──────────────────────────────────────────────────────────────────────┐   │
│  │                    Express.js Application Server                      │   │
│  │  ┌────────────┐  ┌────────────┐  ┌────────────┐  ┌────────────────┐  │   │
│  │  │ Auth       │  │ Rate       │  │ Org        │  │ Request        │  │   │
│  │  │ Middleware │─▶│ Limiting   │─▶│ Resolution │─▶│ Validation     │  │   │
│  │  └────────────┘  └────────────┘  └────────────┘  └────────────────┘  │   │
│  │                                                                       │   │
│  │  API Versioning: /api/v1/*                                           │   │
│  │  Socket.IO Server: Real-time event distribution                       │   │
│  └──────────────────────────────────────────────────────────────────────┘   │
└─────────────────────────────────────────────────────────────────────────────┘
              │
              ▼
┌─────────────────────────────────────────────────────────────────────────────┐
│                          DOMAIN SERVICES LAYER                               │
├─────────────────────────────────────────────────────────────────────────────┤
│  ┌─────────────┐ ┌─────────────┐ ┌─────────────┐ ┌─────────────────────────┐│
│  │  Telephony  │ │  Campaigns  │ │  Billing    │ │    AI Agents            ││
│  │  Domain     │ │  Domain     │ │  Domain     │ │    Domain               ││
│  │ ─────────── │ │ ─────────── │ │ ─────────── │ │ ───────────────────────  ││
│  │ • Calls     │ │ • Voice     │ │ • Stripe    │ │ • Ultravox Integration  ││
│  │ • SMS       │ │ • SMS Drip  │ │ • Usage     │ │ • Prompt Management     ││
│  │ • DIDs      │ │ • Leads     │ │ • Invoices  │ │ • Context Memory        ││
│  │ • Phone Book│ │ • Analytics │ │ • CPS       │ │ • Tool Execution        ││
│  └─────────────┘ └─────────────┘ └─────────────┘ └─────────────────────────┘│
│  ┌─────────────┐ ┌─────────────┐ ┌─────────────┐ ┌─────────────────────────┐│
│  │Organizations│ │   Auth      │ │Notifications│ │      Integrations       ││
│  │  Domain     │ │  Domain     │ │   Domain    │ │       Domain            ││
│  │ ─────────── │ │ ─────────── │ │ ─────────── │ │ ───────────────────────  ││
│  │ • Tenants   │ │ • JWT       │ │ • SMS Alerts│ │ • Salesforce            ││
│  │ • Users     │ │ • Sessions  │ │ • Email     │ │ • GoHighLevel           ││
│  │ • Roles     │ │ • RBAC      │ │ • Real-time │ │ • Calendars             ││
│  └─────────────┘ └─────────────┘ └─────────────┘ └─────────────────────────┘│
└─────────────────────────────────────────────────────────────────────────────┘
              │
              ▼
┌─────────────────────────────────────────────────────────────────────────────┐
│                           DATA PERSISTENCE LAYER                             │
├─────────────────────────────────────────────────────────────────────────────┤
│  ┌──────────────────────────────────────────────────────────────────────┐   │
│  │                    Supabase (PostgreSQL)                              │   │
│  │  ┌─────────────────────────────────────────────────────────────────┐ │   │
│  │  │  Row-Level Security (RLS) - Multi-tenant Data Isolation         │ │   │
│  │  │  ─────────────────────────────────────────────────────────────  │ │   │
│  │  │  organizations ◄─┬─► users           ◄─► user_roles             │ │   │
│  │  │       │          │                                               │ │   │
│  │  │       ├──────────┼─► campaigns       ◄─► campaign_leads         │ │   │
│  │  │       │          │                                               │ │   │
│  │  │       ├──────────┼─► ai_agents       ◄─► receptionist_configs   │ │   │
│  │  │       │          │                                               │ │   │
│  │  │       ├──────────┼─► phone_numbers   ◄─► call_logs              │ │   │
│  │  │       │          │                                               │ │   │
│  │  │       └──────────┴─► balance_transactions ◄─► subscriptions     │ │   │
│  │  └─────────────────────────────────────────────────────────────────┘ │   │
│  └──────────────────────────────────────────────────────────────────────┘   │
└─────────────────────────────────────────────────────────────────────────────┘
              │
              ▼
┌─────────────────────────────────────────────────────────────────────────────┐
│                        EXTERNAL SERVICES LAYER                               │
├─────────────────────────────────────────────────────────────────────────────┤
│  ┌────────────┐ ┌────────────┐ ┌────────────┐ ┌────────────┐ ┌────────────┐ │
│  │  Ultravox  │ │   Twilio   │ │   Telnyx   │ │  Stripe    │ │ OpenRouter │ │
│  │ ────────── │ │ ────────── │ │ ────────── │ │ ────────── │ │ ────────── │ │
│  │ AI Voice   │ │ Voice/SMS  │ │ SMS        │ │ Payments   │ │ LLM API    │ │
│  │ Agents     │ │ Primary    │ │ Failover   │ │ Billing    │ │ Gateway    │ │
│  └────────────┘ └────────────┘ └────────────┘ └────────────┘ └────────────┘ │
│  ┌────────────┐ ┌────────────┐ ┌────────────┐                               │
│  │ Salesforce │ │ SendGrid   │ │  Calendars │                               │
│  │ ────────── │ │ ────────── │ │ ────────── │                               │
│  │ CRM Sync   │ │ Email      │ │ Google/MS  │                               │
│  └────────────┘ └────────────┘ └────────────┘                               │
└─────────────────────────────────────────────────────────────────────────────┘
```

### 2.2 Data Flow Architecture

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                         INBOUND CALL FLOW                                    │
└─────────────────────────────────────────────────────────────────────────────┘

  Caller                Twilio              Backend           Ultravox
    │                     │                    │                  │
    │  Dials DID          │                    │                  │
    │ ──────────────────▶ │                    │                  │
    │                     │  Webhook POST      │                  │
    │                     │ ─────────────────▶ │                  │
    │                     │                    │  Lookup Agent    │
    │                     │                    │  & Config        │
    │                     │                    │ ────────────────▶│
    │                     │                    │                  │
    │                     │                    │  Create Call     │
    │                     │                    │◀────────────────│
    │                     │  TwiML: <Connect>  │                  │
    │                     │◀──────────────────│                  │
    │◀──────────────────▶│◀──────────────────────────────────────│
    │   Voice Stream      │              WebSocket                │
    │                     │                    │                  │
    │                     │                    │  Tool Calls      │
    │                     │                    │◀────────────────│
    │                     │                    │  (Transfer, etc) │
    │                     │                    │ ────────────────▶│
    │                     │                    │                  │

┌─────────────────────────────────────────────────────────────────────────────┐
│                        OUTBOUND CAMPAIGN FLOW                                │
└─────────────────────────────────────────────────────────────────────────────┘

  Dashboard            Backend              Queue              Twilio
     │                    │                   │                   │
     │  Start Campaign    │                   │                   │
     │ ─────────────────▶ │                   │                   │
     │                    │  Queue Leads      │                   │
     │                    │ ────────────────▶ │                   │
     │                    │                   │                   │
     │                    │  Process Batch    │                   │
     │                    │ ◀───────────────  │                   │
     │                    │                   │                   │
     │                    │  Initiate Call    │                   │
     │                    │ ──────────────────────────────────── ▶│
     │                    │                   │                   │
     │  Real-time Update  │                   │                   │
     │ ◀──────────────── │  (Socket.IO)      │                   │
     │                    │                   │                   │
```

### 2.3 SMS Campaign Flow Diagram

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                         SMS CAMPAIGN FLOW                                    │
└─────────────────────────────────────────────────────────────────────────────┘

  Dashboard          Backend            Compliance         Provider           Recipient
     │                  │                   │                 │                   │
     │  Create Campaign │                   │                 │                   │
     │ ────────────────▶│                   │                 │                   │
     │                  │                   │                 │                   │
     │                  │  Queue Messages   │                 │                   │
     │                  │──────────┐        │                 │                   │
     │                  │          ▼        │                 │                   │
     │                  │  ┌─────────────┐  │                 │                   │
     │                  │  │  Message    │  │                 │                   │
     │                  │  │   Queue     │  │                 │                   │
     │                  │  └──────┬──────┘  │                 │                   │
     │                  │         │         │                 │                   │
     │                  │         ▼         │                 │                   │
     │                  │  DNC List Check   │                 │                   │
     │                  │ ─────────────────▶│                 │                   │
     │                  │                   │                 │                   │
     │                  │   ┌───────────────┴─────────────┐   │                   │
     │                  │   │ TCPA Compliance Checks:     │   │                   │
     │                  │   │ • DNC Registry Lookup       │   │                   │
     │                  │   │ • Opt-out Status            │   │                   │
     │                  │   │ • Time Zone Validation      │   │                   │
     │                  │   │ • Quiet Hours Check         │   │                   │
     │                  │   └───────────────┬─────────────┘   │                   │
     │                  │                   │                 │                   │
     │                  │  Pass/Fail        │                 │                   │
     │                  │ ◀─────────────────│                 │                   │
     │                  │                   │                 │                   │
     │                  │  Resolve Provider │                 │                   │
     │                  │──────────┐        │                 │                   │
     │                  │          ▼        │                 │                   │
     │                  │  ┌─────────────────────────────────────────┐            │
     │                  │  │ MessagingProviderResolver               │            │
     │                  │  │  ┌──────────┐    ┌──────────┐          │            │
     │                  │  │  │  Telnyx  │ or │  Twilio  │          │            │
     │                  │  │  │ (Primary)│    │(Failover)│          │            │
     │                  │  │  └────┬─────┘    └────┬─────┘          │            │
     │                  │  └───────┼───────────────┼────────────────┘            │
     │                  │          │               │                 │            │
     │                  │          └───────┬───────┘                 │            │
     │                  │                  │                         │            │
     │                  │  Send SMS        ▼                         │            │
     │                  │ ──────────────────────────────────────────▶│            │
     │                  │                                            │            │
     │                  │                                            │  Deliver   │
     │                  │                                            │ ──────────▶│
     │                  │                                            │            │
     │                  │  Webhook: Delivery Status                  │            │
     │                  │ ◀──────────────────────────────────────────│            │
     │                  │                                            │            │
     │  Campaign Stats  │                                            │            │
     │ ◀────────────────│  (Socket.IO)                               │            │
     │                  │                                            │            │

┌─────────────────────────────────────────────────────────────────────────────┐
│  Delivery Status Webhooks:                                                   │
│  • queued → sent → delivered                                                 │
│  • queued → sent → failed (retry with failover provider)                     │
│  • queued → undelivered (DNC or carrier block)                              │
└─────────────────────────────────────────────────────────────────────────────┘
```

### 2.4 Warm Transfer V2 Flow Diagram

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                      WARM TRANSFER V2 FLOW                                   │
└─────────────────────────────────────────────────────────────────────────────┘

  Caller           AI Agent          Orchestrator        Rep Phone         Conference
    │                 │                   │                  │                  │
    │  Active Call    │                   │                  │                  │
    │◀───────────────▶│                   │                  │                  │
    │                 │                   │                  │                  │
    │                 │  Transfer Request │                  │                  │
    │                 │  (Ultravox Tool)  │                  │                  │
    │                 │ ─────────────────▶│                  │                  │
    │                 │                   │                  │                  │
    │                 │                   │  Generate Whisper Prompt            │
    │                 │                   │───────────┐      │                  │
    │                 │                   │           ▼      │                  │
    │                 │                   │  ┌─────────────────────────────────┐│
    │                 │                   │  │ WhisperPromptBuilder:           ││
    │                 │                   │  │ • Caller name & phone           ││
    │                 │                   │  │ • Conversation summary          ││
    │                 │                   │  │ • Transfer reason               ││
    │                 │                   │  │ • Collected data                ││
    │                 │                   │  │ • Detected intent               ││
    │                 │                   │  └─────────────────────────────────┘│
    │                 │                   │                  │                  │
    │  Hold Music     │                   │  Create Conference                 │
    │◀────────────────┼───────────────────│─────────────────────────────────▶ │
    │                 │                   │                  │                  │
    │                 │                   │  Dial Rep        │                  │
    │                 │                   │ ─────────────────▶│                  │
    │                 │                   │                  │                  │
    │                 │                   │   ┌──────────────┴──────────────┐   │
    │                 │                   │   │ Rep Answers                 │   │
    │                 │                   │   │                             │   │
    │                 │                   │   │   ┌─────────────────────┐   │   │
    │                 │                   │   │   │ Whisper AI Agent    │   │   │
    │                 │                   │   │   │ (Plays to Rep only) │   │   │
    │                 │                   │   │   │                     │   │   │
    │                 │                   │   │   │ "Incoming transfer  │   │   │
    │                 │                   │   │   │  from John Smith,   │   │   │
    │                 │                   │   │   │  interested in...   │   │   │
    │                 │                   │   │   │  Press 1 to accept" │   │   │
    │                 │                   │   │   └─────────────────────┘   │   │
    │                 │                   │   └──────────────┬──────────────┘   │
    │                 │                   │                  │                  │
    │                 │                   │  Rep Accepts (DTMF 1)              │
    │                 │                   │ ◀─────────────────│                  │
    │                 │                   │                  │                  │
    │                 │                   │  Join 3-Way Conference             │
    │◀────────────────┼───────────────────┼─────────────────────────────────▶ │
    │                 │                   │                  │                  │
    │                 │  AI Drops         │                  │                  │
    │                 │◀──────────────────│                  │                  │
    │                 │                   │                  │                  │
    │  Direct Call with Rep              │                  │                  │
    │◀────────────────────────────────────┼──────────────────│                  │
    │                 │                   │                  │                  │

┌─────────────────────────────────────────────────────────────────────────────┐
│  FALLBACK HANDLING:                                                          │
│  ┌──────────────┐     ┌──────────────┐     ┌──────────────┐                 │
│  │   Primary    │────▶│  Secondary   │────▶│ After-Hours  │────▶ Voicemail  │
│  │  Rep Phone   │     │  Rep Phone   │     │   Number     │                 │
│  │  (45s timeout)     │  (45s timeout)     │  (45s timeout)                 │
│  └──────────────┘     └──────────────┘     └──────────────┘                 │
│                                                                              │
│  On Voicemail: AI leaves message + creates callback task                     │
└─────────────────────────────────────────────────────────────────────────────┘
```

### 2.5 Context Memory Flow Diagram

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                       CONTEXT MEMORY FLOW                                    │
└─────────────────────────────────────────────────────────────────────────────┘

                                  CALL START
                                      │
                                      ▼
  ┌─────────────────────────────────────────────────────────────────────────┐
  │                     MEMORY LOOKUP PHASE                                  │
  │  ┌─────────────┐    ┌─────────────────────────┐    ┌──────────────────┐ │
  │  │ Inbound     │    │ ConversationMemory      │    │  Caller Memory   │ │
  │  │ Call        │───▶│ Service                 │───▶│  Database        │ │
  │  │ (Caller ID) │    │                         │    │                  │ │
  │  └─────────────┘    │ • Lookup by phone       │    │  caller_memories │ │
  │                     │ • Get interaction count │    │  contact_profiles│ │
  │                     │ • Fetch recent context  │    │                  │ │
  │                     └─────────────────────────┘    └──────────────────┘ │
  └─────────────────────────────────────────────────────────────────────────┘
                                      │
                                      ▼
  ┌─────────────────────────────────────────────────────────────────────────┐
  │                     PROMPT INJECTION PHASE                               │
  │                                                                          │
  │   ┌─────────────────────────────────────────────────────────────────┐   │
  │   │ AI Agent System Prompt + Injected Memory Context                │   │
  │   │ ───────────────────────────────────────────────────────────────  │   │
  │   │                                                                  │   │
  │   │ [Base Prompt: "You are Sarah, an AI receptionist..."]           │   │
  │   │                                                                  │   │
  │   │ [Injected Context]:                                              │   │
  │   │ "Returning caller (3rd call). Name: John Smith, Company: Acme.  │   │
  │   │  Previous interactions: Discussed pricing on Jan 15, requested  │   │
  │   │  callback on Jan 20. Prefers direct communication. Last call    │   │
  │   │  sentiment: positive."                                           │   │
  │   │                                                                  │   │
  │   │ [Familiarity Adjustment]:                                        │   │
  │   │ "Greet warmly as a returning customer."                          │   │
  │   └─────────────────────────────────────────────────────────────────┘   │
  └─────────────────────────────────────────────────────────────────────────┘
                                      │
                                      ▼
  ┌─────────────────────────────────────────────────────────────────────────┐
  │                     AI CONVERSATION PHASE                                │
  │                                                                          │
  │   Caller ◀─────────────────────────────────────▶ AI Agent (Ultravox)    │
  │                                                                          │
  │   AI: "Welcome back, John! Great to hear from you again.                │
  │        I see you were interested in our pricing. How can I help today?"│
  │                                                                          │
  │   [Conversation continues with personalized context...]                  │
  │                                                                          │
  └─────────────────────────────────────────────────────────────────────────┘
                                      │
                                      ▼
                                  CALL END
                                      │
                                      ▼
  ┌─────────────────────────────────────────────────────────────────────────┐
  │                     MEMORY EXTRACTION PHASE                              │
  │                                                                          │
  │  ┌────────────────┐    ┌─────────────────────────────────────────────┐  │
  │  │ Full Call      │    │ ConversationMemoryExtractor (OpenRouter)    │  │
  │  │ Transcript     │───▶│                                             │  │
  │  │                │    │ Extracts:                                    │  │
  │  └────────────────┘    │ • Personal facts (name, role, company)      │  │
  │                        │ • Communication preferences                  │  │
  │                        │ • Emotional tone & sentiment                 │  │
  │                        │ • Topics discussed                           │  │
  │                        │ • Commitments made                           │  │
  │                        │ • Questions asked                            │  │
  │                        │ • Recommended next action                    │  │
  │                        └────────────────────┬────────────────────────┘  │
  │                                             │                           │
  │                                             ▼                           │
  │  ┌────────────────────────────────────────────────────────────────────┐ │
  │  │ MemoryWriteBackService (Async)                                     │ │
  │  │ • Deduplicate against existing memories                            │ │
  │  │ • Confidence scoring for new facts                                 │ │
  │  │ • Update interaction count                                         │ │
  │  │ • Store to agent_conversation_memory table                         │ │
  │  │ • Refresh contact_memory_profiles materialized view                │ │
  │  └────────────────────────────────────────────────────────────────────┘ │
  └─────────────────────────────────────────────────────────────────────────┘
                                      │
                                      ▼
  ┌─────────────────────────────────────────────────────────────────────────┐
  │                     AVAILABLE FOR NEXT CALL                              │
  │                                                                          │
  │   Familiarity Levels:                                                    │
  │   ┌─────────────┐    ┌─────────────┐    ┌─────────────┐                 │
  │   │   NEW       │    │  RETURNING  │    │   REGULAR   │                 │
  │   │ (1-2 calls) │───▶│  (3-5 calls)│───▶│  (6+ calls) │                 │
  │   │             │    │             │    │             │                 │
  │   │ Standard    │    │ Personalized│    │ VIP         │                 │
  │   │ greeting    │    │ greeting    │    │ treatment   │                 │
  │   └─────────────┘    └─────────────┘    └─────────────┘                 │
  └─────────────────────────────────────────────────────────────────────────┘
```

### 2.6 Webhook Processing Flow Diagram

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                      WEBHOOK PROCESSING FLOW                                 │
└─────────────────────────────────────────────────────────────────────────────┘

  External           Express            Validation         Handler           Database
  Service            Server             Middleware         Service              │
     │                  │                   │                 │                  │
     │                  │                   │                 │                  │
 ┌───┴───┐              │                   │                 │                  │
 │TWILIO │ POST /webhooks/twilio/voice      │                 │                  │
 │       │─────────────▶│                   │                 │                  │
 │Voice/ │              │ Signature Check   │                 │                  │
 │SMS    │              │──────────────────▶│                 │                  │
 └───────┘              │                   │                 │                  │
                        │   ┌───────────────┴───────────────┐ │                  │
                        │   │ validateTwilioRequest()       │ │                  │
                        │   │ • X-Twilio-Signature header   │ │                  │
                        │   │ • HMAC-SHA1 verification      │ │                  │
                        │   │ • Request URL + body hash     │ │                  │
                        │   └───────────────┬───────────────┘ │                  │
                        │                   │ Valid?          │                  │
                        │                   │────────────────▶│                  │
                        │                   │                 │  Update call_logs│
                        │                   │                 │─────────────────▶│
                        │                   │                 │                  │
                        │◀─ TwiML Response ─┼─────────────────│                  │
     │                  │                   │                 │                  │
     │                  │                   │                 │                  │
 ┌───┴───┐              │                   │                 │                  │
 │TELNYX │ POST /webhooks/telnyx/messaging  │                 │                  │
 │       │─────────────▶│                   │                 │                  │
 │SMS    │              │ Signature Check   │                 │                  │
 └───────┘              │──────────────────▶│                 │                  │
                        │   ┌───────────────┴───────────────┐ │                  │
                        │   │ validateTelnyxWebhook()       │ │                  │
                        │   │ • telnyx-signature-ed25519    │ │                  │
                        │   │ • telnyx-timestamp header     │ │                  │
                        │   │ • ED25519 verification        │ │                  │
                        │   └───────────────┬───────────────┘ │                  │
                        │                   │ Valid?          │                  │
                        │                   │────────────────▶│                  │
                        │                   │                 │  Update messages │
                        │                   │                 │─────────────────▶│
                        │◀─── 200 OK ───────┼─────────────────│                  │
     │                  │                   │                 │                  │
     │                  │                   │                 │                  │
 ┌───┴───┐              │                   │                 │                  │
 │ULTRAVOX POST /webhooks/ultravox          │                 │                  │
 │       │─────────────▶│                   │                 │                  │
 │AI Call│              │ Auth Header Check │                 │                  │
 │Events │              │──────────────────▶│                 │                  │
 └───────┘              │   ┌───────────────┴───────────────┐ │                  │
                        │   │ validateUltravoxWebhook()     │ │                  │
                        │   │ • Bearer token verification   │ │                  │
                        │   │ • Webhook secret match        │ │                  │
                        │   └───────────────┬───────────────┘ │                  │
                        │                   │ Valid?          │                  │
                        │                   │────────────────▶│                  │
                        │                   │                 │                  │
                        │                   │  ┌─────────────────────────────┐   │
                        │                   │  │ Event Types:                │   │
                        │                   │  │ • call.started              │   │
                        │                   │  │ • call.ended                │   │
                        │                   │  │ • transcript.ready          │   │
                        │                   │  │ • tool.called               │   │
                        │                   │  └─────────────────────────────┘   │
                        │                   │                 │  Process event  │
                        │                   │                 │─────────────────▶│
                        │◀─── 200 OK ───────┼─────────────────│                  │
     │                  │                   │                 │                  │
     │                  │                   │                 │                  │
 ┌───┴───┐              │                   │                 │                  │
 │STRIPE │ POST /webhooks/stripe            │                 │                  │
 │       │─────────────▶│                   │                 │                  │
 │Billing│              │ Signature Check   │                 │                  │
 │Events │              │──────────────────▶│                 │                  │
 └───────┘              │   ┌───────────────┴───────────────┐ │                  │
                        │   │ stripe.webhooks.construct()   │ │                  │
                        │   │ • Stripe-Signature header     │ │                  │
                        │   │ • HMAC-SHA256 verification    │ │                  │
                        │   │ • Timestamp tolerance check   │ │                  │
                        │   └───────────────┬───────────────┘ │                  │
                        │                   │ Valid?          │                  │
                        │                   │────────────────▶│                  │
                        │                   │                 │                  │
                        │                   │  ┌─────────────────────────────┐   │
                        │                   │  │ Event Types:                │   │
                        │                   │  │ • invoice.paid              │   │
                        │                   │  │ • invoice.payment_failed    │   │
                        │                   │  │ • customer.subscription.*   │   │
                        │                   │  │ • checkout.session.completed│   │
                        │                   │  └─────────────────────────────┘   │
                        │                   │                 │  Update billing │
                        │                   │                 │─────────────────▶│
                        │◀─── 200 OK ───────┼─────────────────│                  │
                        │                   │                 │                  │

┌─────────────────────────────────────────────────────────────────────────────┐
│  WEBHOOK SECURITY SUMMARY:                                                   │
│  ┌────────────┬────────────────────────────┬─────────────────────────────┐  │
│  │  Provider  │  Signature Method          │  Header(s)                  │  │
│  ├────────────┼────────────────────────────┼─────────────────────────────┤  │
│  │  Twilio    │  HMAC-SHA1                 │  X-Twilio-Signature         │  │
│  │  Telnyx    │  ED25519                   │  telnyx-signature-ed25519   │  │
│  │  Ultravox  │  Bearer Token              │  Authorization              │  │
│  │  Stripe    │  HMAC-SHA256 + Timestamp   │  Stripe-Signature           │  │
│  └────────────┴────────────────────────────┴─────────────────────────────┘  │
│                                                                              │
│  All webhooks: Reject with 401 on signature failure, return 200 on success  │
└─────────────────────────────────────────────────────────────────────────────┘
```

---

## 3. Frontend Architecture

### 3.1 Technology Stack

| Component | Technology | Purpose |
|-----------|------------|---------|
| **Framework** | React 18.3 | Component-based UI |
| **Build Tool** | Vite 5.4 | Fast development & bundling |
| **Language** | TypeScript 5.5 | Type safety |
| **Styling** | Tailwind CSS 3.4 | Utility-first CSS |
| **State Management** | Zustand 5.0 | Lightweight global state |
| **Routing** | React Router 6.22 | Client-side navigation |
| **Animations** | Framer Motion 11 | Fluid UI transitions |
| **Forms** | Native React + Zod | Validation |
| **Real-time** | Socket.IO Client | Live updates |
| **Voice** | Twilio Voice SDK | Softphone capability |

### 3.2 Directory Structure

```
front-end/
├── src/
│   ├── assets/              # Static assets (images, icons)
│   ├── components/          # Reusable UI components (~200+ components)
│   │   ├── billing/         # Billing-related components
│   │   ├── campaigns/       # Campaign management UI
│   │   ├── common/          # Shared components (buttons, modals)
│   │   ├── dashboard/       # Dashboard widgets
│   │   └── ...
│   ├── config/              # App configuration
│   ├── contexts/            # React Context providers
│   │   ├── AuthContext.tsx
│   │   ├── OrganizationContext.tsx
│   │   ├── ThemeContext.tsx
│   │   └── SocketContext.tsx
│   ├── hooks/               # Custom React hooks
│   │   ├── useAuth.ts
│   │   ├── useCampaigns.ts
│   │   ├── useSocket.ts
│   │   └── ...
│   ├── lib/                 # Utility libraries
│   │   ├── axiosConfig.ts   # API client configuration
│   │   ├── supabase.ts      # Supabase client
│   │   └── ...
│   ├── pages/               # Route-level components
│   │   ├── Dashboard.tsx
│   │   ├── Campaigns.tsx
│   │   ├── Inbound.tsx
│   │   └── ...
│   ├── services/            # API service layers
│   │   ├── texting/
│   │   ├── planDetectionApi.ts
│   │   └── ...
│   ├── stores/              # Zustand stores
│   ├── types/               # TypeScript type definitions
│   ├── utils/               # Helper functions
│   ├── main.tsx             # Application entry point
│   └── index.css            # Global styles
├── public/                  # Static public assets
├── dist/                    # Production build output
└── package.json
```

### 3.3 Key Architectural Patterns

#### Component Organization
- **Feature-Based Structure**: Components grouped by business domain
- **Container/Presentational Split**: Smart containers vs. dumb presentational components
- **Compound Components**: Complex UI patterns (e.g., modals, wizards)

#### State Management Strategy
```
┌─────────────────────────────────────────────────────────┐
│                    State Architecture                    │
├─────────────────────────────────────────────────────────┤
│  Server State        │  Zustand stores + API calls      │
│  (campaigns, users)  │  with SWR-like caching           │
├─────────────────────────────────────────────────────────┤
│  UI State            │  useState / useReducer           │
│  (modals, forms)     │  Local component state           │
├─────────────────────────────────────────────────────────┤
│  Global App State    │  React Context                   │
│  (auth, theme, org)  │  OrganizationContext, etc.       │
├─────────────────────────────────────────────────────────┤
│  Real-time State     │  Socket.IO subscriptions         │
│  (live updates)      │  SocketContext provider          │
└─────────────────────────────────────────────────────────┘
```

#### API Communication
- **Axios Instance**: Centralized configuration with interceptors
- **JWT Bearer Tokens**: Automatic header injection
- **Organization Header**: `X-Organization-ID` for multi-tenancy
- **Error Handling**: Global error interceptor with toast notifications

### 3.4 Theme System

The platform supports dual themes (dark/light) with glassmorphism design:

```typescript
// Theme implementation
const ThemeContext = createContext<ThemeContextType>({
  theme: 'dark',
  toggleTheme: () => {},
});

// Glassmorphism utilities
const glassStyles = {
  dark: 'bg-white/5 backdrop-blur-lg border border-white/10',
  light: 'bg-black/5 backdrop-blur-lg border border-black/10',
};
```

### 3.5 Page Components

The application uses route-level page components located in `front-end/src/pages/`. Each page represents a major functional area of the platform.

| Page Component | Purpose | Key Features |
|----------------|---------|--------------|
| **Login.tsx** | Authentication entry point | Email/password login, password reset, new user signup, email verification flow |
| **OrganizationSelect.tsx** | Multi-tenant organization picker | Organization list with search, role-based access indicators, smooth transition animations |
| **UserDashboard.tsx** | Main dashboard hub | KPI tiles, queue status, recent leads, notifications, Twilio softphone integration, section navigation |
| **AdminPanel.tsx** | Organization administration | Tabbed interface for Call History, Billing, Phone Numbers, Users, Reports, Integrations, Notifications |
| **InboundCallingPage.tsx** | AI receptionist management | AI Receptionists tab, Custom Agents tab, voicemail access, first-time setup tutorial |
| **OutboundCallingPage.tsx** | Outbound campaign center | Campaign dashboard, active calls display, manual dialing, campaign creation, balance requirements check |
| **TextingPage.tsx** | SMS campaign management | Drip campaigns, AI journeys, conversations panel, analytics, A2P compliance wizard, DNC management |
| **Clients.tsx** | CRM client pipeline | Kanban pipeline view, client cards with AI insights, stage management, real-time Socket.IO updates |
| **PotentialDeals.tsx** | AI-detected deal management | Deal cards with confidence scores, transcript playback, claim system, stage transitions, export functionality |
| **Scheduler.tsx** | Appointment & callback scheduling | List/calendar views, scheduled calls, appointments from AI, calendar integrations |
| **InboundLeads.tsx** | Inbound lead tracking | Lead list with priority indicators (hot/warm/cold), stage filtering, contact details, notes parsing |
| **CRM.tsx** | Customer relationship management | Metrics dashboard, client table with filters, add client modal, detail panel |
| **AgentLibrary.tsx** | Reusable AI agent templates | Agent cards with performance metrics, KPI filtering, search, edit capabilities |
| **UserProfile.tsx** | User account settings | Account details, notification preferences, communication settings, integrations, security (password change) |
| **MasterAdminPanel.tsx** | System-wide administration (Master Admin only) | System overview, organization management, campaign/receptionist oversight, telephony controls, billing, user management |
| **PromptEngineerWorkspace.tsx** | Prompt engineer work queue | Organization cards with SLA indicators, work queue items, agent configuration, snooze controls |
| **StaffSupportPortal.tsx** | Support ticket management | Ticket list with filters, conversation view, internal notes, canned responses, ticket assignment |
| **DocumentCollection.tsx** | Business document management | Document upload, knowledge base for AI agents, document categorization |
| **EmployeesPage.tsx** | Employee directory management | Employee list with contact details, department organization |

### 3.6 Key UI Components

The platform contains 200+ reusable components. Below are the most significant components that power core functionality.

#### Modal & Configuration Components

| Component | Purpose | Key Features |
|-----------|---------|--------------|
| **ReceptionistConfigurationModal.tsx** | Configure AI receptionist settings | Tabbed interface (general, features, routing, hours, VIP, voicemail, email-intake), voice selection, phone book management, context memory toggle |
| **ReceptionistCreationWizard.tsx** | Multi-step receptionist setup | 5-step wizard (AI consultation, voice selection, personality, phone number, business hours), progress indicators, navigation guards |
| **CreateCampaignModal.tsx** | Multi-step campaign creation | AI intake chatbot or quick form mode, voice selection, agent library, transfer settings, weekly schedule configuration |
| **ConfigureAgentModal.tsx** | AI agent prompt configuration | Prompt editor with preview, voice selection, AI brief panel, voicemail settings, conflict analyzer integration |
| **CampaignSettingsModal.tsx** | Edit existing campaign settings | All campaign parameters, dial rate control, transfer mode, leads management |
| **PhoneBookModal.tsx** | Manage receptionist contact directory | Contact CRUD operations, categories, entry types (employee/AI agent), transfer circumstances, search filtering |
| **VoicemailModal.tsx** | Voicemail inbox management | Voicemail list with playback, transcription display, status tracking (new/listened/archived), bulk actions |
| **EditOrganizationModal.tsx** | Organization settings editor | Organization details, feature flags, industry configuration |

#### AI-Powered Components

| Component | Purpose | Key Features |
|-----------|---------|--------------|
| **CampaignIntakeChatbot.tsx** | Conversational campaign setup | AI-guided Q&A flow, ambient background animations, pulsing AI avatar, message bubbles, intake data extraction |
| **SupportChatWidget.tsx** | Live support chat with AI triage | Floating widget, AI-powered first response, ticket creation, human escalation, phone support modal integration |
| **PromptConflictAnalyzer.tsx** | Pre-publish prompt validation | Conflict detection with severity levels (critical/warning/info), expandable conflict details, recommendations |
| **AIConsultationStep.tsx** | AI consultation wizard step | Conversational business information gathering for receptionist setup |
| **AIBriefPanel.tsx** | AI-generated agent summary | Display extracted insights about agent configuration |

#### Dashboard & Analytics Components

| Component | Purpose | Key Features |
|-----------|---------|--------------|
| **CampaignDashboard.tsx** | Campaign overview and controls | Campaign cards with status, start/pause/stop controls, analytics, leads modal, draft manager, real-time updates |
| **ReportingDashboard.tsx** | Analytics visualization | Metric cards, pie charts, line charts, bar charts (Recharts), date range filtering, auto-refresh |
| **CallHistory.tsx** | Searchable call log | Filterable table, call details expansion, audio player, transcript view, export functionality |
| **ActiveCallsDisplay.tsx** | Live active calls monitor | Real-time call cards, call duration, lead info, expandable detailed view |

#### Management Components

| Component | Purpose | Key Features |
|-----------|---------|--------------|
| **BillingManagement.tsx** | Subscription and balance management | Billing overview, active subscriptions, balance display, add funds modal, auto-recharge settings |
| **UserManagement.tsx** | User and role administration | User list with CRUD, role management, permission composer, password reset, search/filter |
| **DIDManagement.tsx** | Phone number inventory | DID list with status, search numbers modal, purchase/release numbers, type filtering |
| **IntegrationsHub.tsx** | Third-party integration management | Integration cards (Salesforce, GoHighLevel, Vicidial), connection status, settings |

#### Specialized Components

| Component | Purpose | Key Features |
|-----------|---------|--------------|
| **TransferHistory.tsx** | Call transfer event log | Transfer records with status, recording links, timing details |
| **VIPNumbersManager.tsx** | VIP caller routing rules | VIP number list, bypass rules, priority routing configuration |
| **HoursScheduleTab.tsx** | Business hours configuration | Weekly grid selector, behavior modes (AI/voicemail/transfer), timezone selection |
| **EmailIntakeTab.tsx** | Email intake configuration | Email-to-ticket routing settings for receptionists |
| **DraftCampaignManager.tsx** | Pending campaign management | Draft campaign list with configuration status, resume/delete actions |

#### Common UI Patterns

| Component | Purpose | Key Features |
|-----------|---------|--------------|
| **DashboardLayout.tsx** | Page layout wrapper | Responsive sidebar, header, theme-aware styling |
| **DashboardNav.tsx** | Main navigation sidebar | Role-based menu items, section icons, active state indicators |
| **AudioPlayer.tsx** | Recording playback | Play/pause, seek bar, volume control, download option |
| **Portal.tsx** | React portal wrapper | Modal rendering outside DOM hierarchy |
| **ProtectedRoute.tsx** | Route authentication guard | Redirect unauthenticated users, role verification |
| **ThemeToggle.tsx** | Dark/light theme switcher | Animated toggle with icon transitions |

#### Skeleton Loading Components

The platform uses skeleton components for progressive loading:
- `DashboardSkeleton.tsx` - Dashboard loading state
- `CampaignSkeleton.tsx` - Campaign cards placeholder
- `CallHistorySkeleton.tsx` - Call history table placeholder
- `BillingSkeleton.tsx` - Billing section placeholder
- `UsersSkeleton.tsx` - User list placeholder
- `ReceptionistSkeleton.tsx` - Receptionist cards placeholder
- `ReportsSkeleton.tsx` - Analytics charts placeholder

---

## 4. Backend Architecture

### 4.1 Technology Stack

| Component | Technology | Purpose |
|-----------|------------|---------|
| **Runtime** | Node.js 20 | JavaScript runtime |
| **Framework** | Express.js 4.18 | HTTP server |
| **Real-time** | Socket.IO 4.7 | WebSocket communication |
| **Database Client** | Supabase JS SDK | PostgreSQL access |
| **ORM** | Drizzle ORM | Type-safe queries |
| **Validation** | express-validator | Request validation |
| **Authentication** | jsonwebtoken | JWT handling |
| **File Processing** | Multer, Sharp | Upload handling |
| **Queue Processing** | In-memory queues | Job processing |

### 4.2 Domain-Driven Design Structure

The backend follows Domain-Driven Design (DDD) principles with 26 distinct domains:

```
back-end/ClearVoice-Backend-Server/src/
├── domains/
│   ├── admin/               # Admin panel functionality
│   │   ├── routes/          # Express route handlers
│   │   └── services/        # Business logic
│   │
│   ├── agents/              # AI Agent management
│   │   ├── routes/
│   │   └── services/
│   │       ├── AgentService.js
│   │       └── PromptService.js
│   │
│   ├── analytics/           # Reporting & dashboards
│   │   ├── routes/
│   │   └── services/
│   │
│   ├── auth/                # Authentication
│   │   ├── routes/
│   │   └── services/
│   │
│   ├── billing/             # Stripe, usage tracking
│   │   ├── routes/
│   │   └── services/
│   │       ├── BillingService.js
│   │       ├── StripeWebhookService.js
│   │       └── CPSBillingService.js
│   │
│   ├── campaigns/           # Voice & SMS campaigns
│   │   ├── routes/
│   │   └── services/
│   │
│   ├── document-collection/ # Legal documents
│   ├── employees/           # Staff management
│   ├── integrations/        # Third-party connectors
│   ├── leads/               # Lead management
│   ├── legal/               # Compliance features
│   ├── master-admin/        # Super admin features
│   ├── notifications/       # Alert system
│   ├── onboarding/          # User onboarding
│   ├── orchestration/       # AI orchestration
│   ├── organizations/       # Tenant management
│   ├── portal/              # Client portal
│   ├── prompts/             # Prompt engineering
│   ├── receptionists/       # AI receptionist logic
│   ├── sales-agent/         # Public sales AI
│   ├── support/             # Support tickets
│   ├── telephony/           # Voice/SMS core
│   │   ├── routes/
│   │   └── services/
│   │       ├── TwilioService.js
│   │       ├── TelnyxService.js
│   │       ├── UltravoxService.js
│   │       └── PhoneBookService.js
│   │
│   ├── texting/             # SMS features
│   └── utilities/           # Shared utilities
│
├── middleware/              # Express middleware
│   ├── auth.js              # JWT validation
│   ├── organization.js      # Org resolution
│   ├── rbac.js              # Role-based access
│   └── rateLimiter.js       # Rate limiting
│
├── utils/                   # Shared utilities
│   └── logger.js            # Logging utility
│
├── index.js                 # Application entry
└── logger.js                # Winston logger config
```

### 4.3 Complete Domain Responsibilities (All 26 Domains)

| Domain | Responsibility | Key Services |
|--------|----------------|--------------|
| **admin** | Admin panel functionality, master controls, system settings | AdminService, SystemConfigService |
| **agents** | AI agent lifecycle, prompt management, configuration, publishing workflow | AgentService, PromptService, AgentLibraryService |
| **analytics** | Reporting, dashboard data, performance metrics, call statistics | AnalyticsService, ReportingService |
| **auth** | User authentication, session management, password reset | AuthService, SessionService |
| **billing** | Stripe integration, usage metering, balance management, invoicing, CPS billing | BillingService, StripeWebhookService, CPSBillingService, UsageService |
| **campaigns** | Outbound voice campaign orchestration, scheduling, lead processing | CampaignService, CampaignLeadService, DialerService |
| **document-collection** | Legal document collection, compliance forms, signature capture | DocumentService, SignatureService |
| **employees** | Staff management, employee directory, internal user profiles | EmployeeService |
| **integrations** | CRM connectors (Salesforce, GoHighLevel), calendar sync, webhook delivery | SalesforceService, GoHighLevelService, CalendarSyncService |
| **leads** | Lead management, lead scoring, pipeline tracking, deal detection | LeadService, DealDetectionService, PipelineService |
| **legal** | Compliance management, terms of service, privacy policy, consent tracking | LegalService, ConsentService |
| **master-admin** | Super admin features, cross-org management, platform-wide controls | MasterAdminService, PlatformControlService |
| **notifications** | SMS/email alerts, real-time notifications, broadcast messaging, SLA alerts | NotificationService, OrgAlertService, SMSBroadcastService |
| **onboarding** | User onboarding flows, organization setup, guided configuration | OnboardingService, SetupWizardService |
| **orchestration** | AI agent orchestration, multi-agent coordination, conversation flow management | OrchestrationService, ConversationFlowService |
| **organizations** | Multi-tenant management, user administration, RBAC, organization settings | OrganizationService, UserService, RoleService |
| **portal** | Client-facing portal, customer dashboard, self-service features | PortalService, ClientDashboardService |
| **prompts** | Prompt engineering workspace, prompt versioning, conflict analysis | PromptEngineerService, PromptConflictAnalyzer |
| **receptionists** | AI receptionist configuration, routing rules, voicemail, business hours | ReceptionistService, VoicemailService, RoutingService |
| **sales-agent** | Public-facing lojiq sales AI, lead capture, support ticket creation | SalesAgentService, LeadCaptureService |
| **support** | Support ticket management, customer service, issue tracking | SupportTicketService, TicketRoutingService |
| **telephony** | Core voice/SMS operations, Twilio/Telnyx integration, phone book, DIDs | TwilioService, TelnyxService, UltravoxService, PhoneBookService, DIDService |
| **texting** | SMS drip campaigns, AI journeys, bulk SMS, message templates, A2P 10DLC | TextingService, DripCampaignService, AIJourneyService, A2PRegistrationService |
| **utilities** | Shared utilities, helper functions, common operations | UtilityService, ValidationHelpers |

### 4.4 Middleware Pipeline

```
Request Flow:
┌──────────────────────────────────────────────────────────────────┐
│  1. CORS Middleware                                              │
│     └── Allow configured origins                                 │
├──────────────────────────────────────────────────────────────────┤
│  2. Body Parser                                                  │
│     └── JSON/URL-encoded parsing                                 │
├──────────────────────────────────────────────────────────────────┤
│  3. Rate Limiter                                                 │
│     └── IP-based request throttling                              │
├──────────────────────────────────────────────────────────────────┤
│  4. Authentication Middleware                                    │
│     └── JWT validation via Supabase                              │
├──────────────────────────────────────────────────────────────────┤
│  5. Organization Resolution                                      │
│     └── Resolve org from header/params/user                      │
├──────────────────────────────────────────────────────────────────┤
│  6. RBAC Middleware                                              │
│     └── Check user permissions for route                         │
├──────────────────────────────────────────────────────────────────┤
│  7. Request Validation                                           │
│     └── express-validator checks                                 │
├──────────────────────────────────────────────────────────────────┤
│  8. Route Handler                                                │
│     └── Domain service execution                                 │
└──────────────────────────────────────────────────────────────────┘
```

### 4.5 Background Job System

The platform runs several scheduled background jobs:

| Job | Schedule | Purpose |
|-----|----------|---------|
| **SLA Monitor** | Every 10 min | Check prompt engineering deadlines, send alerts |
| **A2P Status Polling** | Every 5 min | Poll Twilio for A2P registration updates |
| **Low Balance Alerts** | Every 5 min | Notify organizations with low balances |
| **CPS Billing** | 1st of month, 3 AM | Monthly CPS usage billing |
| **Twilio Sync** | Continuous | Sync call status updates |

---

## 5. Database Structure

### 5.1 Database Technology

- **Provider**: Supabase (managed PostgreSQL)
- **Security**: Row-Level Security (RLS) for multi-tenant isolation
- **Access Pattern**: Direct via Supabase SDK, never raw SQL in application code
- **Migrations**: Manual execution in Supabase SQL Editor only

### 5.2 Core Entity Relationships

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                          CORE DATA MODEL                                     │
└─────────────────────────────────────────────────────────────────────────────┘

organizations (Tenant Root)
├── id (PK)
├── name
├── status
├── subscription_plan
└── created_at

    │
    ├──────────────────────────────────────────────────────────────────┐
    │                                                                   │
    ▼                                                                   ▼
users                                                             ai_agents
├── id (PK)                                                       ├── id (PK)
├── organization_id (FK)                                          ├── organization_id (FK)
├── email                                                         ├── agent_name
├── role                                                          ├── agent_type (receptionist/custom)
└── full_name                                                     ├── voice_persona (Ultravox voice ID)
                                                                  ├── system_prompt
    │                                                             └── configuration_status
    ▼
user_roles                                                            │
├── user_id (FK)                                                      ▼
├── role_id (FK)                                                receptionist_configs
└── permissions                                                  ├── id (PK)
                                                                 ├── agent_id (FK)
                                                                 ├── phone_number
    │                                                            ├── business_hours
    │                                                            ├── voicemail_enabled
    ▼                                                            └── transfer_settings
campaigns
├── id (PK)
├── organization_id (FK)                                              │
├── name                                                              ▼
├── type (voice/sms)                                            phone_book_entries
├── status                                                       ├── id (PK)
└── ai_agent_id (FK)                                            ├── receptionist_id (FK)
                                                                 ├── name
    │                                                            ├── phone_number
    ▼                                                            └── category_id (FK)
campaign_leads
├── id (PK)
├── campaign_id (FK)
├── phone_number                                                phone_numbers (DIDs)
├── status                                                       ├── id (PK)
└── last_call_at                                                ├── organization_id (FK)
                                                                 ├── phone_number
                                                                 ├── provider (twilio/telnyx)
    │                                                            └── assigned_agent_id (FK)
    ▼
call_logs
├── id (PK)                                                     balance_transactions
├── campaign_id (FK)                                            ├── id (PK)
├── lead_id (FK)                                                ├── organization_id (FK)
├── duration_seconds                                            ├── amount (dollars)
├── status                                                      ├── type (charge/credit/refund)
├── transcript                                                  ├── description
└── recording_url                                               └── created_at
```

### 5.3 Complete Table Reference by Domain

#### Organizations & Users
| Table | Purpose | Key Columns |
|-------|---------|-------------|
| `organizations` | Tenant entities with billing info | id, name, status, subscription_plan, billing_email |
| `users` | User accounts linked to organizations | id, email, organization_id, full_name, is_master_admin |
| `roles` | Custom role definitions | id, organization_id, name, permissions |
| `user_roles` | User-role assignments | user_id, role_id, organization_id |
| `permissions` | Granular permission flags | id, name, description, category |
| `organization_settings` | Org-specific configuration | organization_id, setting_key, setting_value |
| `audit_logs` | Activity tracking for compliance | id, organization_id, user_id, action, details, created_at |

#### AI Agents
| Table | Purpose | Key Columns |
|-------|---------|-------------|
| `ai_agents` | Agent configurations | id, organization_id, agent_name, voice_persona, system_prompt, agent_type |
| `receptionist_configs` | Inbound agent settings | id, agent_id, phone_number, business_hours, voicemail_enabled |
| `agent_prompts` | System prompts and versions | id, agent_id, prompt_content, version, status |
| `phone_book_entries` | Transfer contact directory | id, organization_id, name, phone_number, category_id |
| `phone_book_categories` | Contact categorization | id, organization_id, name, color, priority |
| `caller_context_memory` | AI memory persistence | id, caller_phone, agent_id, memory_data, last_interaction |
| `agent_library` | Reusable agent templates | id, name, description, base_prompt, industry |
| `prompt_engineer_assignments` | Work queue for prompt engineers | id, agent_id, engineer_id, status, deadline |
| `intake_sessions` | AI campaign intake chatbot sessions | id, organization_id, user_id, session_data, status, created_at |
| `sla_alert_history` | SLA alert tracking for prompt engineers | id, organization_id, agent_id, alert_type, breach_hours, sent_at |

#### Campaigns & Leads
| Table | Purpose | Key Columns |
|-------|---------|-------------|
| `campaigns` | Campaign definitions | id, organization_id, name, type, status, ai_agent_id |
| `campaign_leads` | Leads assigned to campaigns | id, campaign_id, phone_number, status, last_call_at |
| `call_logs` | Call history and transcripts | id, campaign_id, lead_id, duration_seconds, transcript, recording_url |
| `sms_messages` | SMS message history | id, organization_id, from_number, to_number, body, status |
| `drip_campaigns` | SMS automation sequences | id, organization_id, name, steps, trigger_conditions |
| `ai_journeys` | AI-powered conversation flows | id, organization_id, name, journey_config, status |
| `ai_journey_messages` | AI Journey conversation history | id, journey_id, lead_id, message_type, content, sent_at |
| `deals` | AI-detected sales opportunities | id, organization_id, lead_id, confidence_score, detected_at |
| `deal_action_items` | Action items from deals | id, deal_id, action_description, due_date, completed, assigned_to |

#### Billing
| Table | Purpose | Key Columns |
|-------|---------|-------------|
| `subscriptions` | Stripe subscription data | id, organization_id, stripe_subscription_id, plan_type, status |
| `balance_transactions` | Usage charges and credits (amount in DOLLARS) | id, organization_id, amount, type, description, metadata |
| `payment_methods` | Stored payment methods | id, organization_id, stripe_payment_method_id, is_default |
| `invoices` | Invoice records | id, organization_id, stripe_invoice_id, amount, status |
| `usage_records` | Detailed usage tracking | id, organization_id, usage_type, quantity, recorded_at |
| `cps_allocations` | CPS (calls per second) limits | id, organization_id, cps_limit, monthly_fee |

#### Telephony
| Table | Purpose | Key Columns |
|-------|---------|-------------|
| `phone_numbers` | Provisioned DIDs | id, organization_id, phone_number, provider, assigned_agent_id |
| `twilio_subaccounts` | Per-org Twilio accounts | id, organization_id, account_sid, auth_token |
| `a2p_registrations` | 10DLC registration status | id, organization_id, brand_sid, campaign_sid, status |
| `dnc_entries` | Do-not-call list | id, organization_id, phone_number, reason, added_at |
| `voicemail_messages` | Voicemail recordings | id, receptionist_id, caller_number, recording_url, transcription |
| `call_transfers` | Transfer attempt tracking | id, call_id, target_number, status, transfer_type |
| `extension_registrations` | Softphone extensions | id, organization_id, user_email, extension, client_name |
| `warm_transfer_logs` | Warm transfer attempt tracking | id, call_id, transfer_type, whisper_content, target_number, status, duration_seconds |
| `calendar_integrations` | External calendar OAuth connections | id, organization_id, platform, access_token_encrypted, refresh_token_encrypted, sync_enabled |
| `calendar_events` | Synced calendar events | id, integration_id, external_event_id, title, start_time, end_time, synced_at |
| `oauth_nonces` | OAuth security nonces | id, nonce, organization_id, user_id, expires_at, consumed_at |
| `zoom_credentials` | Encrypted Zoom API credentials | id, organization_id, client_id, client_secret_encrypted, access_token_encrypted |
| `zoom_channels` | Zoom team chat channels | id, organization_id, channel_id, channel_name, created_at |
| `call_recordings` | Recording metadata and URLs | id, call_id, recording_url, duration_seconds, storage_path, created_at |

#### Notifications & Compliance
| Table | Purpose | Key Columns |
|-------|---------|-------------|
| `notification_preferences` | User notification settings | user_id, notification_type, delivery_method, enabled |
| `legal_documents` | Terms, privacy policies | id, organization_id, document_type, content, version |
| `consent_records` | User consent tracking | id, organization_id, user_id, consent_type, granted_at |
| `sms_broadcast_logs` | Master admin SMS broadcast history | id, admin_user_id, recipient_count, message_body, sent_at |
| `daily_digest_logs` | End of day summary logs | id, organization_id, digest_type, summary_data, generated_at |

#### Support
| Table | Purpose | Key Columns |
|-------|---------|-------------|
| `support_tickets` | Live chat support tickets | id, organization_id, user_id, subject, category, priority, status, created_at |
| `support_chat_messages` | Chat message history | id, ticket_id, sender_type, message_content, created_at |
| `ticket_platform_knowledge` | Knowledge base articles | id, topic, keywords, content, last_updated |

#### Integrations
| Table | Purpose | Key Columns |
|-------|---------|-------------|
| `salesforce_connections` | Salesforce OAuth tokens | id, organization_id, access_token, refresh_token, instance_url |
| `gohighlevel_connections` | GHL webhook configs | id, organization_id, api_key, location_id |
| `calendar_sync_configs` | External calendar links | id, organization_id, provider, calendar_id, sync_enabled |
| `appointments` | Scheduled appointments | id, organization_id, agent_id, start_time, attendee_info |
| `inbound_leads` | Captured sales leads | id, organization_id, source, contact_info, status |

### 5.4 Schema Management

**Migration Files Location:** `database_migrations/`

**Important Rules:**
- All database modifications are FORBIDDEN via code
- Migrations must be provided as SQL scripts for manual execution in Supabase SQL Editor
- Only read operations are permitted via application code
- The `supabase-quick-query.sh` script can be used for database queries during development

### 5.5 Row-Level Security (RLS)

All tables enforce RLS policies for tenant isolation:

```sql
-- Example RLS policy pattern
CREATE POLICY "Users can only access their organization's data"
ON campaigns
FOR ALL
USING (organization_id = auth.jwt() ->> 'organization_id');
```

---

## 6. Third-Party Integrations

### 6.1 Voice & SMS Providers

#### Ultravox (AI Voice Agents)
| Aspect | Details |
|--------|---------|
| **Purpose** | Conversational AI for voice calls |
| **Integration** | REST API + WebSocket streams |
| **Features Used** | Voice synthesis, speech recognition, tool calling |
| **Critical Note** | ALL voice agents use Ultravox, never Twilio ConversationRelay |

```javascript
// Ultravox call creation
const call = await ultravox.calls.create({
  systemPrompt: agentPrompt,
  voice: voicePersonaId,
  model: 'fixie-ai/ultravox-70B',
  tools: configuredTools,
});
```

#### Twilio (Primary Telephony)
| Aspect | Details |
|--------|---------|
| **Purpose** | Voice calls, SMS, phone numbers |
| **Features** | Call routing, recording, transcription, WebRTC |
| **Account Model** | Master account with per-org subaccounts |
| **Webhooks** | Inbound calls, SMS, status callbacks |

#### Telnyx (SMS Failover)
| Aspect | Details |
|--------|---------|
| **Purpose** | Alternative SMS provider |
| **Features** | 10DLC messaging, failover support |
| **Selection** | Automatic based on use case and availability |

### 6.2 AI/LLM Providers

#### OpenRouter
| Aspect | Details |
|--------|---------|
| **Purpose** | LLM API gateway |
| **Models Used** | Gemini 2.0 Flash, Gemini 3 Pro, Claude Sonnet 4.5 |
| **Use Cases** | Intent detection, SMS generation, deal detection, prompt conflict analysis |

### 6.3 Payments

#### Stripe
| Aspect | Details |
|--------|---------|
| **Purpose** | Payment processing, subscriptions |
| **Features** | Metered billing, automatic invoicing, payment methods |
| **Webhook Events** | invoice.paid, subscription.updated, payment_intent.succeeded |

### 6.4 Calendar Integrations

The platform supports integration with external calendar systems for scheduling AI calls and avoiding conflicts with existing appointments. Calendar integrations enhance the AI Scheduler by providing bidirectional sync capabilities.

#### Core Components

| Component | File | Responsibility |
|-----------|------|----------------|
| CalendarIntegrationService | `telephony/services/CalendarIntegrationService.js` | Main orchestration, conflict detection, alternative slot suggestion |
| GoogleCalendarService | `telephony/services/calendar-platforms/GoogleCalendarService.js` | Google Calendar OAuth and API integration |
| MicrosoftGraphCalendarService | `telephony/services/calendar-platforms/MicrosoftGraphCalendarService.js` | Microsoft 365/Outlook integration |
| CalendlyService | `telephony/services/calendar-platforms/CalendlyService.js` | Calendly webhook handling |
| OAuthTokenUtils | `telephony/services/calendar-platforms/OAuthTokenUtils.js` | Secure token storage and refresh |

#### Supported Platforms

| Platform | OAuth Type | Features |
|----------|-----------|----------|
| **Google Calendar** | OAuth 2.0 with PKCE | Event sync, conflict detection, bidirectional sync |
| **Microsoft Outlook** | OAuth 2.0 (Microsoft Graph) | Calendar events, availability lookup |
| **Calendly** | Webhook-based | Inbound appointment notifications |

#### OAuth Security Implementation

The calendar integration implements production-grade OAuth security:

1. **CSRF Protection:**
   - Cryptographically secure state parameter with HMAC-SHA256 signature
   - Database-backed nonce storage with 10-minute expiration
   - Atomic nonce consumption prevents replay attacks

2. **Token Management:**
   - OAuth tokens encrypted using AES-256 before database storage
   - Automatic token refresh before expiration
   - Per-organization credential isolation

```javascript
// Secure OAuth state generation (GoogleCalendarService.js)
const statePayload = { organizationId, userId, nonce, timestamp };
const signature = crypto.createHmac('sha256', this.stateSecret)
    .update(JSON.stringify(statePayload))
    .digest('hex');
// Store nonce in oauth_nonces table with expiration
```

#### Appointment Booking Flow

```
AI Scheduler Request → CalendarIntegrationService.checkSchedulingConflicts()
                       │
                       ├── Query all active calendar_integrations for org
                       ├── Check calendar_events for time overlap
                       │
                       ├── NO CONFLICT → Proceed with AI scheduling
                       │                 │
                       │                 └── Optionally sync to external calendars
                       │
                       └── CONFLICT FOUND → findAlternativeSlots()
                                           │
                                           └── Return 3 suggested times (business hours, 7-day window)
```

#### Database Tables

| Table | Purpose |
|-------|---------|
| `calendar_integrations` | OAuth connections per organization (platform, tokens, sync settings) |
| `calendar_events` | Cached external events for conflict checking |
| `oauth_nonces` | CSRF protection nonces with expiration |

#### Environment Variables

| Variable | Purpose |
|----------|---------|
| `OAUTH_STATE_SECRET` | HMAC signing key for OAuth state (min 32 chars, required) |
| `GOOGLE_CALENDAR_CLIENT_ID` | Google OAuth app client ID |
| `GOOGLE_CALENDAR_CLIENT_SECRET` | Google OAuth app client secret |
| `GOOGLE_CALENDAR_REDIRECT_URI` | OAuth callback URL |
| `MICROSOFT_GRAPH_CLIENT_ID` | Microsoft app registration client ID |
| `MICROSOFT_GRAPH_CLIENT_SECRET` | Microsoft app secret |

---

### 6.5 Zoom Integration

The platform integrates with Zoom for team chat messaging and meeting coordination during call transfers. This enables context-rich handoffs when AI agents transfer calls to human representatives.

#### Core Components

| Component | File | Responsibility |
|-----------|------|----------------|
| ZoomIntegrationService | `telephony/services/ZoomIntegrationService.js` | API operations, team chat, rate limiting |
| ZoomCredentialsService | `telephony/services/ZoomCredentialsService.js` | Server-to-Server OAuth, credential encryption |
| zoom-routes.js | `telephony/routes/zoom-routes.js` | REST API endpoints for credential management |

#### Authentication Model

Zoom integration uses **Server-to-Server OAuth** (Account Credentials Grant), not user-based OAuth:

```
Organization Admin → Configure Zoom Credentials → ZoomCredentialsService
                     (Account ID, Client ID, Client Secret)
                                 │
                                 ├── Credentials encrypted with AES-256-GCM
                                 ├── Stored in zoom_credentials table
                                 └── Access tokens auto-refreshed (1-hour expiry)
```

#### Features

| Feature | Description |
|---------|-------------|
| **Team Chat Messaging** | Send call context to Zoom channels/users during transfers |
| **Phone Call Logging** | Log AI call records in Zoom Phone system |
| **Channel Availability** | Check if Zoom channels are available before routing |
| **Rate Limiting** | Built-in rate limit tracking (100 chat messages/hour default) |
| **API Analytics** | All API calls logged to `zoom_api_analytics` table |

#### API Endpoints

| Endpoint | Method | Purpose |
|----------|--------|---------|
| `/:organizationId/credentials` | POST | Set Zoom API credentials |
| `/:organizationId/credentials/status` | GET | Check credential validity |
| `/:organizationId/credentials/test` | POST | Verify API connection |
| `/:organizationId/credentials` | DELETE | Remove Zoom integration |
| `/:organizationId/channels` | GET | List configured Zoom channels |
| `/:organizationId/channels` | POST | Create channel configuration |
| `/:organizationId/channels/:channelId` | PUT | Update channel settings |

#### Transfer Context Message Flow

```
Warm Transfer Initiated → Generate Call Summary (AI)
                          │
                          └── ZoomIntegrationService.sendTeamChatMessage()
                              │
                              ├── Check rate limits (zoom_rate_limits table)
                              ├── Get valid access token (auto-refresh if needed)
                              ├── Send to Zoom Team Chat API
                              └── Log to zoom_api_analytics
```

#### Database Tables

| Table | Purpose |
|-------|---------|
| `zoom_credentials` | Encrypted OAuth credentials per organization |
| `zoom_channels` | Channel configurations with routing rules |
| `zoom_rate_limits` | Per-endpoint rate limit tracking |
| `zoom_api_analytics` | API call logging for monitoring |

#### Environment Variables

| Variable | Purpose |
|----------|---------|
| `ZOOM_ENCRYPTION_KEY` | AES encryption key for credential storage |
| `ZOOM_DEFAULT_TIMEOUT` | API request timeout (default: 30000ms) |
| `ZOOM_MAX_RETRIES` | Maximum retry attempts (default: 3) |

---

### 6.6 CRM Integrations

The platform supports multiple CRM integrations for lead delivery, opportunity tracking, and bidirectional data sync. All CRM integrations are organization-scoped with complete audit logging.

#### Salesforce Integration

**Components:**
| Component | File | Responsibility |
|-----------|------|----------------|
| SalesforceApiService | `integrations/services/SalesforceApiService.js` | REST API operations (Lead, Contact, Case, Opportunity) |
| SalesforceCredentialsService | `integrations/services/SalesforceCredentialsService.js` | OAuth token management, encryption |
| salesforce-admin-routes.js | `integrations/routes/salesforce-admin-routes.js` | Admin configuration endpoints |
| salesforce-intake-routes.js | `integrations/routes/salesforce-intake-routes.js` | Call intake to Salesforce |

**Authentication:**
- Uses Salesforce OAuth 2.0 (Web Server Flow)
- Tokens encrypted with AES-256-GCM using `SALESFORCE_ENCRYPTION_KEY`
- Automatic token refresh when approaching expiration
- Instance URL stored per organization

**API Capabilities:**
| Operation | Endpoint | Description |
|-----------|----------|-------------|
| Create Lead | `POST /sobjects/Lead` | New lead from AI call |
| Create Case | `POST /sobjects/Case` | Support ticket creation |
| Create Contact | `POST /sobjects/Contact` | Contact record creation |
| Create Opportunity | `POST /sobjects/Opportunity` | Deal from detected opportunity |
| Update Record | `PATCH /sobjects/{type}/{id}` | Update any Salesforce object |
| Query Records | `GET /query?q={SOQL}` | SOQL queries |

**AI Tool Integration:**
- `submitIntakeToSalesforce` Ultravox tool creates Salesforce records mid-call
- Supports custom field mapping per organization
- Includes call recording URL and transcript in notes

---

#### GoHighLevel Integration

**Components:**
| Component | File | Responsibility |
|-----------|------|----------------|
| GoHighLevelWebhookService | `integrations/services/GoHighLevelWebhookService.js` | Outbound webhook delivery |
| gohighlevel-routes.js | `integrations/routes/gohighlevel-routes.js` | Configuration endpoints |

**Integration Pattern:** Outbound webhook (push-based)

**Configuration:**
```javascript
// Organization configures their GHL webhook endpoint
POST /api/v1/integrations/gohighlevel/configure
{
  "organization_id": "uuid",
  "endpoint_url": "https://services.leadconnectorhq.com/hooks/..."
}
```

**Webhook Payload (Standard 11 Fields):**
| Field | Source | Description |
|-------|--------|-------------|
| `first_name` | leads.first_name | Lead first name |
| `last_name` | leads.last_name | Lead last name |
| `phone_number` | leads.phone_number | Phone number (E.164 format) |
| `email` | leads.email_address | Email address |
| `property_address` | leads.property_address | Property/business address |
| `city` | leads.city | City |
| `state` | leads.state | State/province |
| `postal_code` | leads.postal_code | ZIP/postal code |
| `credit_score` | leads.credit_score | Credit score (if collected) |
| `ssn` | leads.ssn | SSN last 4 (encrypted, if collected) |
| `ai_summary` | call analysis | AI-generated call summary |

**Trigger Events:**
- Warm transfer completed
- Call marked as "interested"
- Manual lead push from dashboard

**Delivery Tracking:**
- All deliveries logged to `gohighlevel_webhook_log`
- HTTP status codes tracked
- Retry logic with exponential backoff

---

#### Vicidial Integration

**Components:**
| Component | File | Responsibility |
|-----------|------|----------------|
| VicidialWebhookService | `integrations/services/VicidialWebhookService.js` | Outbound webhook delivery |
| vicidial-routes.js | `integrations/routes/vicidial-routes.js` | Configuration endpoints |

**Integration Pattern:** Identical to GoHighLevel (outbound webhook)

**Use Case:** Legacy call center systems using Vicidial platform

**Payload:** Same 11-field standard format as GoHighLevel

**Features:**
- Independent enable/disable from GHL (organizations can use both)
- Separate webhook logs (`vicidial_webhook_log`)
- Test webhook endpoint for verification

---

#### CRM Integration API Endpoints

| Endpoint | Method | Integration | Purpose |
|----------|--------|-------------|---------|
| `/api/v1/integrations/gohighlevel/status` | GET | GHL | Check integration status |
| `/api/v1/integrations/gohighlevel/configure` | POST | GHL | Enable/configure integration |
| `/api/v1/integrations/gohighlevel/disable` | DELETE | GHL | Disable integration |
| `/api/v1/integrations/gohighlevel/test` | POST | GHL | Send test webhook |
| `/api/v1/integrations/gohighlevel/webhook-logs` | GET | GHL | View delivery history |
| `/api/v1/integrations/vicidial/status` | GET | Vicidial | Check integration status |
| `/api/v1/integrations/vicidial/configure` | POST | Vicidial | Enable/configure integration |
| `/api/v1/integrations/vicidial/disable` | DELETE | Vicidial | Disable integration |
| `/api/v1/integrations/vicidial/test` | POST | Vicidial | Send test webhook |

---

### 6.7 Communication Services

| Service | Purpose |
|---------|---------|
| **SendGrid** | Transactional email (notifications, reports, password reset) |

---

### 6.8 Webhook Endpoints Reference

The platform exposes webhook endpoints for receiving events from third-party services. All webhooks implement signature validation appropriate to their provider.

#### Twilio Webhooks

| Endpoint | Purpose | Signature |
|----------|---------|-----------|
| `/api/v1/voice/*` | Inbound call handling, TwiML responses | HMAC-SHA1 (X-Twilio-Signature) |
| `/api/v1/warm-transfer/conference-status` | Conference status events | HMAC-SHA1 |
| `/api/v1/warm-transfer/rep-status` | Representative call status | HMAC-SHA1 |
| `/api/v1/warm-transfer/whisper-complete` | Whisper briefing completion | HMAC-SHA1 |
| `/api/v1/warm-transfer/rep-answer-twiml` | TwiML for rep answer | HMAC-SHA1 |
| `/api/v1/warm-transfer/whisper-twiml` | TwiML for whisper call | HMAC-SHA1 |
| `/api/v1/warm-transfer/confirmHandoff` | Ultravox handoff confirmation | HMAC-SHA1 |
| `/api/v1/warm-transfer/declineTransfer` | Rep declines transfer | HMAC-SHA1 |
| `/api/v1/voicemail/twiml/*` | Voicemail recording TwiML | HMAC-SHA1 |

#### Telnyx Webhooks

| Endpoint | Purpose | Signature |
|----------|---------|-----------|
| `/api/v1/telnyx-webhooks/inbound` | Inbound SMS received | ED25519 (telnyx-signature-ed25519) |
| `/api/v1/telnyx-webhooks/status` | Message delivery status updates | ED25519 |

#### Ultravox Webhooks

| Endpoint | Purpose | Signature |
|----------|---------|-----------|
| `/api/v1/ultravox/webhooks/call-completion` | Call ended, transcript ready | Bearer Token (Authorization) |
| `/api/v1/ultravox/webhooks/call-status` | Call status changes during call | Bearer Token |
| `/api/v1/ultravox/webhooks/health` | Health check endpoint | None |

#### Stripe Webhooks

| Endpoint | Purpose | Signature |
|----------|---------|-----------|
| `/api/v1/payments/webhook` | Payment events (all types) | HMAC-SHA256 + Timestamp (Stripe-Signature) |

**Handled Stripe Events:**
| Event | Action |
|-------|--------|
| `payment_intent.succeeded` | Add credit to organization balance |
| `payment_intent.payment_failed` | Mark payment as failed |
| `customer.subscription.created` | Sync subscription status |
| `customer.subscription.updated` | Sync period dates, cancel status |
| `customer.subscription.deleted` | Mark subscription canceled |
| `invoice.paid` | Reset usage, update billing period |
| `invoice.payment_failed` | Mark subscription past_due |

#### Receptionist Webhooks

| Endpoint | Purpose | Signature |
|----------|---------|-----------|
| `/api/v1/receptionist-webhooks/smart-transfer-response` | Transfer screening results | HMAC-SHA256 (custom) |
| `/api/v1/receptionist-webhooks/call-event` | Real-time call events | HMAC-SHA256 (custom) |
| `/api/v1/receptionist-webhooks/health` | Health check | None |

#### Webhook Security Summary

```
┌────────────┬────────────────────────────┬─────────────────────────────┐
│  Provider  │  Signature Method          │  Header(s)                  │
├────────────┼────────────────────────────┼─────────────────────────────┤
│  Twilio    │  HMAC-SHA1                 │  X-Twilio-Signature         │
│  Telnyx    │  ED25519                   │  telnyx-signature-ed25519   │
│  Ultravox  │  Bearer Token              │  Authorization              │
│  Stripe    │  HMAC-SHA256 + Timestamp   │  Stripe-Signature           │
│  Internal  │  HMAC-SHA256 + Timestamp   │  X-Webhook-Signature        │
└────────────┴────────────────────────────┴─────────────────────────────┘

All webhooks: Reject with 401 on signature failure, return 200 on success
```

---

## 7. Authentication & Security

### 7.1 Authentication Flow

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                        AUTHENTICATION FLOW                                   │
└─────────────────────────────────────────────────────────────────────────────┘

  User                   Frontend              Backend              Supabase
   │                        │                     │                     │
   │  Login (email/pass)    │                     │                     │
   │ ─────────────────────▶ │                     │                     │
   │                        │  signInWithPassword │                     │
   │                        │ ───────────────────────────────────────▶  │
   │                        │                     │                     │
   │                        │  JWT + Refresh Token│                     │
   │                        │ ◀─────────────────────────────────────── │
   │                        │                     │                     │
   │  Session Established   │                     │                     │
   │ ◀───────────────────── │                     │                     │
   │                        │                     │                     │
   │  API Request           │                     │                     │
   │ ─────────────────────▶ │                     │                     │
   │                        │  Bearer JWT         │                     │
   │                        │ ──────────────────▶ │                     │
   │                        │                     │  Verify JWT         │
   │                        │                     │ ──────────────────▶ │
   │                        │                     │                     │
   │                        │                     │  User Claims        │
   │                        │                     │ ◀────────────────── │
   │                        │                     │                     │
   │                        │  Response           │                     │
   │                        │ ◀────────────────── │                     │
   │ ◀───────────────────── │                     │                     │
```

### 7.2 Authorization Model (RBAC)

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                         ROLE HIERARCHY                                       │
└─────────────────────────────────────────────────────────────────────────────┘

  Master Admin (lojiq internal)
      │
      ├── Full platform access
      ├── Cross-organization management
      └── System configuration

  Organization Admin
      │
      ├── Full org access
      ├── User management
      ├── Billing management
      └── Agent configuration

  Manager
      │
      ├── Campaign management
      ├── Lead management
      └── Analytics access

  Agent
      │
      ├── Call handling
      ├── Lead viewing
      └── Limited analytics

  Prompt Engineer
      │
      ├── Agent prompt editing
      ├── Work queue access
      └── Cross-org agent access
```

### 7.3 Security Measures

| Layer | Implementation |
|-------|----------------|
| **Transport** | HTTPS/TLS 1.3 enforced |
| **Authentication** | JWT tokens with 1-hour expiry |
| **Authorization** | RBAC with granular permissions |
| **Data Isolation** | PostgreSQL RLS per organization |
| **API Security** | Rate limiting, request validation |
| **Webhook Security** | Signature validation for all webhooks |
| **Secrets** | Environment variables, never in code |
| **Audit Trail** | Activity logging for sensitive operations |

### 7.4 Compliance Features

| Regulation | Implementation |
|------------|----------------|
| **TCPA** | Timezone-aware calling hours, consent tracking |
| **A2P 10DLC** | Brand registration, campaign verification |
| **DNC** | Do-not-call list management and enforcement |
| **GDPR** | Data deletion capabilities, consent management |

---

## 8. Environment Variables & Configuration Management

### 8.1 Configuration Sources & Loading Behavior

The backend uses a layered configuration approach with explicit loading logic in `index.js`:

```javascript
// Actual loading behavior from index.js
const envPath = join(__dirname, '.env');
if (existsSync(envPath)) {
    // .env file exists - load it first
    dotenv.config({ path: envPath });
} else {
    // No .env file - use runtime environment variables
    // (Replit Secrets or Cloud Run environment)
}
```

**Priority Order (current behavior):**
```
┌─────────────────────────────────────────────────────────────────┐
│  1. .env file (if exists)                                        │
│     Location: back-end/ClearVoice-Backend-Server/.env           │
│     Loaded via: dotenv.config()                                 │
│     Used in: Development (Replit workspace)                     │
├─────────────────────────────────────────────────────────────────┤
│  2. Runtime Environment Variables (fallback)                    │
│     Source: Replit Secrets or Cloud Run environment             │
│     Used when: .env file doesn't exist                          │
│     Used in: Production deployments                             │
├─────────────────────────────────────────────────────────────────┤
│  3. Default Values in Code                                       │
│     Used when: Variable not set in either source                │
└─────────────────────────────────────────────────────────────────┘
```

**Important Notes:**
- Currently, the `.env` file EXISTS in the repo, so it takes precedence over Replit Secrets
- For production (Cloud Run), the `.env` file should NOT be deployed; runtime env vars are used
- Replit Secrets are available as environment variables and supplement missing .env values

### 8.2 Environment Variable Categories

#### Core Application
| Variable | Purpose |
|----------|---------|
| `NODE_ENV` | Environment mode (development/production) |
| `APP_BASE_URL` | Public URL for webhooks |
| `SESSION_SECRET` | Session encryption key |
| `APP_ENVIRONMENT` | Custom environment identifier |

#### Supabase
| Variable | Purpose |
|----------|---------|
| `SUPABASE_URL` | Database endpoint |
| `SUPABASE_ANON_KEY` | Public API key |
| `DATABASE_URL` | Direct PostgreSQL connection |

#### Twilio
| Variable | Purpose |
|----------|---------|
| `TWILIO_MASTER_ACCOUNT_SID` | Master account identifier |
| `TWILIO_MASTER_AUTH_TOKEN` | Master auth token |
| `TWILIO_MASTER_API_KEY` | API key for tokens |
| `TWILIO_MASTER_API_SECRET` | API key secret |
| `TWILIO_TWIML_APP_SID` | TwiML app for voice |

#### Ultravox
| Variable | Purpose |
|----------|---------|
| `ULTRAVOX_API_KEY` | API authentication |
| `ULTRAVOX_WEBHOOK_SECRET` | Webhook validation |

#### Stripe
| Variable | Purpose |
|----------|---------|
| `VITE_STRIPE_PUBLIC_KEY` | Frontend publishable key |
| `STRIPE_WEBHOOK_SECRET` | Webhook signature validation |

#### Other Services
| Variable | Purpose |
|----------|---------|
| `SENDGRID_API_KEY` | Email service |
| `PERPLEXITY_API_KEY` | AI search (if used) |
| `SALESFORCE_ENCRYPTION_KEY` | OAuth token encryption |

### 8.3 Frontend Configuration

Frontend uses Vite environment variables:

```typescript
// Loaded from import.meta.env
const config = {
  apiUrl: import.meta.env.VITE_API_URL,
  supabaseUrl: import.meta.env.VITE_SUPABASE_URL,
  supabaseKey: import.meta.env.VITE_SUPABASE_ANON_KEY,
  stripeKey: import.meta.env.VITE_STRIPE_PUBLIC_KEY,
};
```

---

## 9. Deployment Process

### 9.1 Development Environment

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                     REPLIT DEVELOPMENT ENVIRONMENT                           │
└─────────────────────────────────────────────────────────────────────────────┘

  ┌─────────────────────────────────────────────────────────────────────────┐
  │                          Replit Workspace                                │
  │  ┌─────────────────────────┐  ┌─────────────────────────────────────┐   │
  │  │     Frontend Workflow   │  │       Backend Workflow              │   │
  │  │     (Port 5000)         │  │       (Port 6000)                   │   │
  │  │                         │  │                                     │   │
  │  │  npm run dev            │  │  npm start                          │   │
  │  │  Vite dev server        │  │  Express + Socket.IO                │   │
  │  └─────────────────────────┘  └─────────────────────────────────────┘   │
  │                                                                          │
  │  ┌─────────────────────────────────────────────────────────────────────┐│
  │  │                     Replit Secrets                                  ││
  │  │  (Environment variables injected at runtime)                        ││
  │  └─────────────────────────────────────────────────────────────────────┘│
  └─────────────────────────────────────────────────────────────────────────┘
                                    │
                                    ▼
  ┌─────────────────────────────────────────────────────────────────────────┐
  │                     External Services (Shared)                          │
  │                                                                         │
  │  Supabase (Dev DB)  │  Twilio  │  Ultravox  │  Stripe (Test Mode)      │
  └─────────────────────────────────────────────────────────────────────────┘
```

### 9.2 Production Build

```bash
# Frontend build
cd front-end
npm run build
# Output: front-end/dist/

# Backend (no build step - runs directly)
cd back-end/ClearVoice-Backend-Server
npm start
```

### 9.3 Deployment Targets

| Component | Target | Notes |
|-----------|--------|-------|
| **Frontend** | Static hosting | Serve from `dist/` folder |
| **Backend** | Node.js hosting | Express server on port 6000 |
| **Database** | Supabase | Managed PostgreSQL |

### 9.4 Deployment Checklist

1. **Environment Variables**: Ensure all production secrets are configured
2. **Database Migrations**: Apply any pending SQL scripts manually
3. **Build Frontend**: Run `npm run build` in front-end
4. **Verify Webhooks**: Update webhook URLs for Twilio, Stripe, Ultravox
5. **Test Critical Paths**: Inbound calls, outbound campaigns, billing

---

## 10. Scaling Considerations

### 10.1 Current Architecture Constraints

| Component | Current State | Scaling Path |
|-----------|---------------|--------------|
| **Backend** | Single Node.js process | Horizontal scaling with load balancer |
| **Database** | Supabase managed | Supabase handles scaling automatically |
| **Real-time** | Single Socket.IO server | Redis adapter for multi-node |
| **Background Jobs** | In-memory queues | Redis-backed job queue (BullMQ) |
| **File Storage** | Local/Supabase Storage | CDN for static assets |

### 10.2 Recommended Scaling Improvements

#### Phase 1: Immediate Improvements
- Add Redis for Socket.IO adapter (multi-node support)
- Implement Redis-based rate limiting
- Add caching layer for frequently accessed data

#### Phase 2: Medium-Term
- Migrate background jobs to BullMQ with Redis
- Implement database read replicas
- Add CDN for static assets and recordings

#### Phase 3: Long-Term
- Kubernetes deployment for auto-scaling
- Event-driven architecture with message queues
- Microservices decomposition for high-traffic domains

### 10.3 Performance Optimizations In Place

| Optimization | Description |
|--------------|-------------|
| **PostgreSQL RPC Functions** | Complex aggregations done in database |
| **Parallel API Fetching** | Frontend fetches data concurrently |
| **Socket.IO Rooms** | Efficient event distribution per organization |
| **Database Indexes** | Critical query paths indexed |
| **Batch Processing** | Twilio Sync updates batched |

---

## 11. Future Architecture Goals

### 11.1 Short-Term (3-6 months)

| Goal | Benefit |
|------|---------|
| **Redis Integration** | Session storage, caching, Socket.IO scaling |
| **Observability Stack** | Prometheus metrics, structured logging |
| **API Rate Limiting V2** | Per-organization, tiered limits |
| **Webhook Retry Queue** | Reliable webhook delivery with retries |

### 11.2 Medium-Term (6-12 months)

| Goal | Benefit |
|------|---------|
| **Event-Driven Architecture** | Decouple domains with message bus |
| **GraphQL API Layer** | Efficient data fetching for complex UIs |
| **Multi-Region Deployment** | Reduced latency, improved reliability |
| **Advanced Analytics Pipeline** | Data warehouse for business intelligence |

### 11.3 Long-Term (12+ months)

| Goal | Benefit |
|------|---------|
| **Microservices Migration** | Independent scaling and deployment |
| **AI Model Fine-Tuning** | Custom voice models per organization |
| **Edge Computing** | Reduced latency for voice processing |
| **White-Label Platform** | Partner deployment capabilities |

---

## 12. Real-time Architecture (Socket.IO)

### 12.1 Overview

The platform uses Socket.IO for real-time bidirectional communication between the backend and frontend clients. This enables instant updates for campaign monitoring, active calls, SMS conversations, and support tickets without requiring polling.

### 12.2 Socket Namespaces and Rooms Structure

| Namespace | Purpose | Room Pattern |
|-----------|---------|--------------|
| **Default (/)** | General application events | `org:{organizationId}` |
| **/support** | Support ticket chat | `ticket:{ticketId}`, `org:{organizationId}` |

**Room Naming Conventions:**
```
org:{uuid}              - Organization-scoped events (all users in org)
campaign:{uuid}         - Campaign-specific updates
ticket:{uuid}           - Support ticket messages
master-admin:live-monitor - Master admin live campaign monitoring
```

### 12.3 Key Event Emitters

| Component | File | Responsibility |
|-----------|------|----------------|
| CampaignMonitorSocket | `telephony/services/campaign-monitor-socket.js` | Master admin live call monitoring |
| TextingSocketService | `texting/services/TextingSocketService.js` | SMS conversations and campaign progress |
| ActiveCallsSocketEmitter | `telephony/services/ActiveCallsSocketEmitter.js` | Active calls updates per organization |
| SupportSocketHandler | `support/services/support-socket-handler.js` | Support ticket real-time chat |
| CampaignSocketEmitter | `campaigns/services/CampaignSocketEmitter.js` | Campaign progress and stats |

### 12.4 Event Types

#### Campaign Updates
| Event | Payload | Description |
|-------|---------|-------------|
| `campaign:progress` | `{ campaignId, organizationId, progress, timestamp }` | Progress update for a campaign |
| `campaign:stats` | `{ campaignId, organizationId, stats, timestamp }` | Stats update for a campaign |
| `campaign:update` | `{ campaignId, organizationId, ...data, timestamp }` | Combined progress and stats update |
| `campaign:status-change` | `{ campaignId, organizationId, status, metadata, timestamp }` | Campaign state change (launched/paused/completed) |
| `campaign:call:started` | `{ event_type, call_sid, organization_id, call_data, timestamp }` | Call started (master admin monitor) |
| `campaign:call:updated` | `{ event_type, call_sid, organization_id, call_data, timestamp }` | Call status updated |
| `campaign:call:ended` | `{ event_type, call_sid, organization_id, call_data, timestamp }` | Call ended with final data |

#### Active Calls
| Event | Payload | Description |
|-------|---------|-------------|
| `active-calls:update` | `{ organizationId, activeCalls[], count, timestamp }` | Active calls list update |

#### SMS Conversations
| Event | Payload | Description |
|-------|---------|-------------|
| `sms:new-message` | `{ conversationId, message }` | New message in conversation |
| `sms:message-status` | `{ messageId, status }` | Delivery status update |
| `sms:conversation-updated` | `{ conversation }` | Conversation metadata change |
| `sms:new-conversation` | `{ conversation }` | New conversation created |
| `sms:campaign-progress` | `{ campaignId, progress }` | SMS campaign sending progress |

#### Support Tickets
| Event | Payload | Description |
|-------|---------|-------------|
| `support:new_message` | `{ ticketId, message }` | New support message |
| `support:ticket_is_closed` | `{ ticketId, message }` | Ticket closed notification |
| `support:typing` | `{ ticketId, userId }` | User typing indicator |

#### Provisioning
| Event | Payload | Description |
|-------|---------|-------------|
| `provisioning:progress` | `{ jobId, organizationId, status, progress, lastUpdate }` | Phone number provisioning progress |
| `provisioning:complete` | `{ jobId, organizationId, status, summary, successfulNumbers[], failedAreaCodes[] }` | Provisioning job completed |

### 12.5 Client Subscription Patterns

**Frontend Connection (React):**
```typescript
// Connect to organization room on mount
socket.emit('join_organization', organizationId);

// Subscribe to campaign-specific updates
socket.emit('join_campaign', campaignId);

// Listen for events
socket.on('campaign:update', (data) => {
  updateCampaignState(data);
});
```

**Room Management:**
- Clients join `org:{organizationId}` on authentication
- Campaign-specific rooms joined on demand when viewing campaigns
- Support ticket rooms joined when opening ticket chat
- Master admin joins `master-admin:live-monitor` for platform-wide monitoring

### 12.6 Real-time Update Flows

**Campaign Progress Flow:**
```
Autodialer Calls Lead → Call Status Change → CampaignSocketEmitter.emitCampaignProgress()
                                           → Socket.IO emits to campaign:{id} room
                                           → Frontend receives & updates UI
```

**Active Calls Flow:**
```
Call Started/Updated → ActiveCallsSocketEmitter.emitActiveCallsUpdate()
                     → Batched (400ms window to prevent flooding)
                     → Socket.IO emits to org:{id} room
                     → Frontend updates active calls dashboard
```

**SMS Conversation Flow:**
```
Inbound SMS Received → Message Stored → TextingSocketService.emitNewMessage()
                                      → Socket.IO emits to org:{id} room
                                      → Frontend adds message to conversation
```

### 12.7 Batching and Rate Limiting

To prevent socket flooding from rapid updates:

| Emitter | Batch Delay | Strategy |
|---------|-------------|----------|
| CampaignSocketEmitter | 500ms | Batches progress/stats updates |
| ActiveCallsSocketEmitter | 400ms | Batches active calls updates |
| Status changes | Immediate | Critical state changes bypass batching |

---

## 13. Background Jobs & Workers

### 13.1 Overview

The platform uses a custom background job scheduler (`BackgroundJobScheduler.js`) to manage recurring tasks, data synchronization, and SLA monitoring. Jobs run on configurable intervals with overlap prevention and health monitoring.

### 13.2 Main Scheduler

**File:** `src/shared/workers/BackgroundJobScheduler.js`

| Configuration | Value | Description |
|---------------|-------|-------------|
| TWILIO_SYNC_INTERVAL | 60s | Phone number sync interval |
| HEALTH_CHECK_INTERVAL | 30s | Scheduler health check |
| DEAL_ARCHIVE_INTERVAL | 1 hour | Auto-archive unclaimed deals |
| A2P_STATUS_POLL_INTERVAL | 5 minutes | A2P registration status polling |
| END_OF_DAY_DEALS_CHECK_INTERVAL | 15 minutes | End-of-day deal summary |
| SLA_MONITOR_INTERVAL | 10 minutes | SLA breach monitoring |

**Scheduler Features:**
- Overlap prevention (jobs won't run if previous instance still running)
- Development mode detection (disables certain jobs)
- Health monitoring with event emissions
- Graceful shutdown with interval cleanup
- Job statistics tracking (scheduled, completed, failed, skipped)

### 13.3 Worker Components

#### TwilioSyncWorker
**File:** `src/shared/workers/TwilioSyncWorker.js`

Synchronizes phone number data from Twilio API to local database.

| Feature | Implementation |
|---------|----------------|
| **Timeout Protection** | 15s Twilio API timeout, 60s max sync duration |
| **Batching** | 3 orgs processed in parallel, 25 DB records per batch |
| **Circuit Breaker** | Opens after 3 failures, 2-minute reset time |
| **Blacklisting** | Organizations with auth failures blacklisted for 5 minutes |

**Sync Process:**
1. Fetch organizations with Twilio credentials
2. Filter out blacklisted organizations
3. For each org: fetch Twilio numbers, compare with local DB
4. Update/insert changed records in batches
5. Report sync statistics

#### WorkerQueue
**File:** `src/shared/workers/WorkerQueue.js`

Generic job queue implementation with concurrency control.

| Configuration | Default | Description |
|---------------|---------|-------------|
| concurrency | 1 | Max parallel jobs |
| jobTimeout | 60s | Per-job timeout |
| retryAttempts | 3 | Retry count on failure |
| retryDelay | 5s | Delay between retries |

**Queue Features:**
- Priority-based job ordering
- Delayed job scheduling
- Timeout handling with error reporting
- Retry logic with exponential backoff
- Event emissions (completed, failed, timedOut)

### 13.4 Texting Workers

#### DripCampaignSchedulerService
**File:** `src/domains/texting/services/DripCampaignSchedulerService.js`

Manages scheduled SMS drip campaign message delivery.

| Configuration | Value | Description |
|---------------|-------|-------------|
| pollInterval | 60s | Check for ready messages |
| Batch limit | 100 | Max enrollments per poll |

**Drip Flow:**
1. Poll for enrollments where `next_fire_at <= now`
2. Validate campaign is active
3. Check DNC list compliance
4. Generate message (AI or template)
5. Send via Twilio
6. Advance to next step or complete enrollment

**Stop Conditions:**
- Campaign paused/stopped
- Phone added to DNC
- User replied (if `send_only_if_no_reply` enabled)
- All steps completed

#### MessageQueueWorkerService
**File:** `src/domains/texting/services/MessageQueueWorkerService.js`

Processes queued SMS messages across organizations.

| Configuration | Value | Description |
|---------------|-------|-------------|
| pollInterval | 30s | Queue check interval |
| batchSize | 20 | Messages per org per cycle |

**Processing Flow:**
1. Query `texting_message_queue` for pending messages
2. Group by organization
3. Process each org's queue with rate limiting
4. Update message status on success/failure

#### InterestedReplyScheduler
**File:** `src/domains/texting/services/InterestedReplyScheduler.js`

Automatically schedules callback calls when leads reply with interest.

**Trigger Conditions:**
- SMS classified as `INTERESTED`
- Campaign is active
- Phone not on DNC
- No existing pending call request

**Callback Configuration:**
- Delay: 3 minutes after classification
- Priority: 9 (high priority)
- Includes conversation context for warm transfer

### 13.5 Telephony Workers

#### ProvisioningJobManager
**File:** `src/domains/telephony/services/ProvisioningJobManager.js`

Manages background phone number provisioning with real-time progress.

**Features:**
- In-memory job tracking (5-minute retention)
- Real-time progress via Socket.IO
- Estimated completion time calculation
- Success/failure tracking per area code

**Socket Events:**
- `provisioning:progress` - Emitted after each area code processed
- `provisioning:complete` - Emitted when job finishes

### 13.6 Billing Workers

#### CPSBillingService
**File:** `src/domains/billing/services/CPSBillingService.js`

Monthly billing for CPS (Calls Per Second) capacity.

**Schedule:** 1st of each month

**Billing Process:**
1. Fetch organizations with `cps_billing_enabled = true`
2. Lookup pricing tier based on `twilio_cps_limit`
3. Check for existing charge this billing period (duplicate prevention)
4. Debit organization balance
5. Record in `cps_billing_records` for history

### 13.7 SLA Monitoring Job

**Integrated in:** `BackgroundJobScheduler.js`

Monitors work queue items for SLA compliance with 2-hour target.

**SLA Thresholds:**
| Age | Status | Action |
|-----|--------|--------|
| 0-30 min | Normal | Standard queue |
| 30-60 min | High | Dashboard highlight |
| 60-120 min | Urgent | SMS alert to engineer |
| 120+ min | Breach | Escalation alert |
| 240+ min | Critical Breach | Executive notification |

**Monitored Items:**
- Campaigns without prompts
- Receptionist configs pending setup
- Unread support chat messages

**Features:**
- Working hours detection (skip alerts outside business hours)
- Alert deduplication (30-minute cooldown)
- Snooze capability (up to 4 hours)

---

## 14. AI Tool System (Ultravox)

### 14.1 Overview

The platform uses Ultravox for AI-powered voice conversations. AI agents can invoke "tools" during calls - these are webhook endpoints that perform actions like scheduling appointments, capturing lead info, or initiating transfers.

### 14.2 Tool Registry

**File:** `src/domains/telephony/services/ToolRegistry.js`

Centralized repository of all Ultravox tools with standardized definitions.

**Tool Structure:**
```javascript
{
  id: 'toolName',
  name: 'Human Readable Name',
  category: 'call_control|lead_tracking|call_routing|compliance|integrations|appointments|sales|support|utilities',
  description: 'What the tool does',
  ultravoxDefinition: {
    temporaryTool: {
      modelToolName: 'toolName',
      description: 'Detailed description for AI to decide when to invoke',
      automaticParameters: [...],  // System-injected (callId, etc.)
      dynamicParameters: [...],     // AI-provided during conversation
      http: {
        baseUrlPattern: 'https://api.example.com/endpoint',
        httpMethod: 'POST'
      }
    }
  }
}
```

### 14.3 Available Tools

#### Call Control
| Tool | Description |
|------|-------------|
| `hangUp` | End the call (built-in Ultravox tool) |
| `voicemailDetectionHangup` | End call when voicemail/answering machine detected |

#### Call Routing
| Tool | Description |
|------|-------------|
| `initiateTransfer` | Warm transfer to human agent with context briefing |
| `transferToVoicemail` | Transfer caller to organization voicemail |

#### Lead Tracking
| Tool | Description |
|------|-------------|
| `updateInterestLevel` | Track lead interest (high/medium/low/not_interested) with notes |
| `captureSalesLead` | Capture full lead qualification for lojiq AI sales calls |

#### Appointments
| Tool | Description |
|------|-------------|
| `checkAppointmentAvailability` | Check available appointment slots for a date |
| `bookAppointment` | Create appointment with contact details and calendar integration |
| `scheduleCallback` | Schedule AI or human callback at specified time |

#### Compliance
| Tool | Description |
|------|-------------|
| `doNotCallListAdd` | Add caller to DNC list upon explicit request |

#### Integrations
| Tool | Description |
|------|-------------|
| `submitIntakeToSalesforce` | Submit full intake form to Salesforce CRM |
| `submitIntakeViaEmail` | Send intake data to configured email recipient |

#### Support
| Tool | Description |
|------|-------------|
| `createSupportTicketFromCall` | Create support ticket during call for human follow-up |

#### Sales
| Tool | Description |
|------|-------------|
| `sendSMSFollowUp` | Send SMS with signup link or information (with consent) |

#### Utilities
| Tool | Description |
|------|-------------|
| `getCurrentDateTime` | Get current date/time for scheduling conversations |

### 14.4 Tool Execution Flow

```
┌─────────────────┐    ┌─────────────────┐    ┌─────────────────┐
│   AI Decision   │───▶│  Ultravox API   │───▶│ Webhook Request │
│ (invoke tool)   │    │ (routes to URL) │    │ (backend)       │
└─────────────────┘    └─────────────────┘    └────────┬────────┘
                                                       │
                       ┌─────────────────┐    ┌────────▼────────┐
                       │   AI Continues  │◀───│ Tool Handler    │
                       │   Conversation  │    │ (processes,     │
                       └─────────────────┘    │  returns result)│
                                              └─────────────────┘
```

**Execution Steps:**
1. AI agent decides to invoke a tool based on conversation context
2. Ultravox sends HTTP request to configured webhook URL
3. Backend endpoint (ActionExecutionService or tool-specific route) processes request
4. Tool performs action (database update, API call, TwiML generation)
5. Response returned to Ultravox
6. AI receives tool result and continues conversation naturally

### 14.5 ActionExecutionService

**File:** `src/domains/telephony/services/ActionExecutionService.js`

Converts routing decisions into TwiML responses for Twilio.

**Supported Action Types:**
| Action Type | Handler | Description |
|-------------|---------|-------------|
| `ai_receptionist` | `generateAIReceptionistTwiML()` | Route to AI agent with Ultravox stream |
| `direct_transfer` | `generateDirectTransferTwiML()` | Cold/warm/screened transfer to number |
| `voicemail` | `generateVoicemailTwiML()` | Route to organization voicemail |
| `message_hangup` | `generateMessageHangupTwiML()` | Play message and end call |
| `message_transfer` | `generateMessageTransferTwiML()` | Play message then transfer |
| `ring_forward` | `generateRingForwardTwiML()` | Ring multiple numbers (sequential/simultaneous) |
| `queue_hold` | `generateQueueHoldTwiML()` | Place caller in hold queue |
| `conditional` | `generateConditionalTwiML()` | Conditional routing based on rules |

**Error Handling:**
- Validates organization context and action configuration
- Logs execution time and results for analytics
- Generates fallback TwiML on error (graceful degradation)

### 14.6 Webhook Endpoints

Tool webhooks are registered at:
```
/api/v1/update-interest          - Update lead interest level
/api/v1/voicemail-detection      - Voicemail detection hangup
/api/v1/initiate-transfer        - Warm transfer initiation
/api/v1/do-not-call              - DNC list addition
/api/v1/voicemail/transfer       - Transfer to voicemail
/api/v1/salesforce/tools/submit_intake - Salesforce intake submission
/api/v1/email-intake/tools/submit - Email intake submission
/api/v1/appointments/ultravox/availability - Check availability
/api/v1/appointments/ultravox/book - Book appointment
/api/v1/sales-agent/tools/capture-lead - Capture sales lead
/api/v1/sales-agent/tools/create-support-ticket - Create ticket
/api/v1/sales-agent/tools/send-sms-followup - Send SMS follow-up
/api/v1/utilities/tools/get-current-datetime - Get current time
```

### 14.7 Tool Configuration

Tools can be selectively enabled per agent/campaign via the `tools` JSONB column:

```javascript
// Build selected tools for an agent
import { buildSelectedTools } from './ToolRegistry.js';

const agentTools = buildSelectedTools([
  'hangUp',
  'initiateTransfer',
  'bookAppointment',
  'updateInterestLevel'
]);

// Default tools used when no custom selection
const DEFAULT_TOOL_IDS = [
  'hangUp',
  'updateInterestLevel',
  'voicemailDetectionHangup',
  'initiateTransfer',
  'doNotCallListAdd',
  'transferToVoicemail',
  'submitIntakeToSalesforce',
  'checkAvailability',
  'bookAppointment'
];
```

---

## Appendix A: API Endpoint Structure

```
/api/v1/
├── auth/
│   ├── login
│   ├── logout
│   └── refresh
│
├── organizations/
│   ├── GET /
│   ├── POST /
│   └── /:orgId/
│       ├── users/
│       ├── settings/
│       └── billing/
│
├── ai-agents/
│   ├── GET /
│   ├── POST /
│   └── /:agentId/
│       ├── publish
│       ├── configure
│       └── analytics
│
├── campaigns/
│   ├── GET /
│   ├── POST /
│   └── /:campaignId/
│       ├── leads/
│       ├── start
│       ├── pause
│       └── analytics
│
├── telephony/
│   ├── phone-numbers/
│   ├── call-logs/
│   └── receptionists/:id/
│       ├── phone-book/
│       └── voicemail/
│
├── billing/
│   ├── balance/
│   ├── transactions/
│   ├── subscriptions/
│   └── payment-methods/
│
└── webhooks/
    ├── twilio/
    ├── ultravox/
    └── stripe/
```

---

## Appendix B: Key File Locations

| File | Purpose |
|------|---------|
| `replit.md` | Project overview and user preferences |
| `back-end/ClearVoice-Backend-Server/index.js` | Backend entry point |
| `front-end/src/main.tsx` | Frontend entry point |
| `front-end/src/lib/axiosConfig.ts` | API client configuration |
| `back-end/ClearVoice-Backend-Server/src/middleware/auth.js` | JWT validation |
| `database_migrations/` | SQL migration scripts (manual execution) |
| `documentation/` | Additional documentation |

---

**Document Maintained By:** Engineering Team  
**Review Cycle:** Quarterly or after major architectural changes
