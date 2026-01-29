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
     - [1.4.13 Sales-Agent Domain (Public-Facing Sales Agent)](#1413-sales-agent-domain-public-facing-sales-agent)
2. [Architecture Diagram](#2-architecture-diagram)
3. [Frontend Architecture](#3-frontend-architecture)
   - [3.1 Technology Stack](#31-technology-stack)
   - [3.2 Directory Structure](#32-directory-structure)
   - [3.3 Key Architectural Patterns](#33-key-architectural-patterns)
   - [3.4 Theme System](#34-theme-system)
   - [3.5 Page Components](#35-page-components)
   - [3.6 Key UI Components](#36-key-ui-components)
   - [3.7 Layout Components](#37-layout-components)
   - [3.8 Form Components](#38-form-components)
   - [3.9 Data Display Components](#39-data-display-components)
   - [3.10 Modal & Dialog Components](#310-modal--dialog-components)
   - [3.11 Campaign Components](#311-campaign-components)
   - [3.12 Telephony Components](#312-telephony-components)
   - [3.13 Messaging Components](#313-messaging-components)
   - [3.14 Billing Components](#314-billing-components)
   - [3.15 Admin Components](#315-admin-components)
   - [3.16 AI Agent Components](#316-ai-agent-components)
   - [3.17 Analytics Components](#317-analytics-components)
   - [3.18 Integration Components](#318-integration-components)
   - [3.19 Component Count Summary](#319-component-count-summary)
   - [3.20 React Hooks & Context Providers](#320-react-hooks--context-providers)
4. [Backend Architecture](#4-backend-architecture)
   - [4.1 Technology Stack](#41-technology-stack)
   - [4.2 Portal Domain (Client Success CRM)](#42-portal-domain-client-success-crm)
   - [4.3 Billing Domain](#43-billing-domain)
   - [4.4 Orchestration Domain](#44-orchestration-domain)
   - [4.5 Prompt Engineering System](#45-prompt-engineering-system)
   - [4.6 Domain-Driven Design Structure](#46-domain-driven-design-structure)
   - [4.7 Complete Domain Responsibilities](#47-complete-domain-responsibilities-all-26-domains)
   - [4.8 Middleware Pipeline](#48-middleware-pipeline)
   - [4.9 Background Job System](#49-background-job-system)
   - [4.10 Admin Domain Services](#410-admin-domain-services)
   - [4.11 Organization Management Services](#411-organization-management-services)
   - [4.12 DID & Phone Number Management](#412-did--phone-number-management)
   - [4.13 Notification Services](#413-notification-services)
   - [4.14 Carrier & Messaging Layer](#414-carrier--messaging-layer)
   - [4.15 Campaign Services (Core)](#415-campaign-services-core)
   - [4.16 Receptionist & Inbound Services](#416-receptionist--inbound-services)
   - [4.17 Call & Recording Services](#417-call--recording-services)
   - [4.18 SMS Campaign Services](#418-sms-campaign-services)
   - [4.19 User & Auth Services](#419-user--auth-services)
   - [4.20 Legal & Onboarding Services](#420-legal--onboarding-services)
   - [4.21 Analytics & Business Intelligence Services](#421-analytics--business-intelligence-services)
   - [4.22 Appointment & Scheduling Services](#422-appointment--scheduling-services)
   - [4.23 Miscellaneous Services](#423-miscellaneous-services)
   - [4.24 Additional Services](#424-additional-services)
   - [4.25 Shared Infrastructure](#425-shared-infrastructure)
   - [4.26 Webhook Handlers](#426-webhook-handlers)
   - [4.27 API Routes Reference](#427-api-routes-reference)
   - [4.28 Chatbot System](#428-chatbot-system)
5. [Database Structure](#5-database-structure)
   - [5.1 Core Tables](#51-core-tables-20-tables)
   - [5.2 Campaign Tables](#52-campaign-tables-25-tables)
   - [5.3 Telephony Tables](#53-telephony-tables-30-tables)
   - [5.4 Billing Tables](#54-billing-tables-20-tables)
   - [5.5 AI Agent Tables](#55-ai-agent-tables-25-tables)
   - [5.6 Messaging/SMS Tables](#56-messagingsms-tables-25-tables)
   - [5.7 Notification Tables](#57-notification-tables-15-tables)
   - [5.8 Audit & Compliance Tables](#58-audit--compliance-tables-15-tables)
   - [5.9 Integration Tables](#59-integration-tables-25-tables)
   - [5.10 Support Tables](#510-support-tables-10-tables)
   - [5.11 Scheduling Tables](#511-scheduling-tables-15-tables)
   - [5.12 Portal Tables](#512-portal-tables-10-tables)
   - [5.13 Prompt Engineering Tables](#513-prompt-engineering-tables-10-tables)
   - [5.14 Document Collection Tables](#514-document-collection-tables-10-tables)
   - [5.15 Employee Tables](#515-employee-tables-5-tables)
   - [5.16 Database Views](#516-database-views-5-views)
   - [5.17 Schema Management](#517-schema-management)
   - [5.18 Row-Level Security](#518-row-level-security-rls)
   - [5.19 Key Entity Relationships](#519-key-entity-relationships)
6. [Third-Party Integrations](#6-third-party-integrations)
   - [6.1 Voice & SMS Providers](#61-voice--sms-providers)
   - [6.2 AI/LLM Providers](#62-aillm-providers)
   - [6.3 Payments](#63-payments)
   - [6.4 Calendar Integrations](#64-calendar-integrations)
   - [6.5 Zoom Integration](#65-zoom-integration)
   - [6.6 CRM Integrations](#66-crm-integrations)
   - [6.7 Communication Services](#67-communication-services)
   - [6.8 Webhook Endpoints Reference](#68-webhook-endpoints-reference)
7. [Authentication & Security](#7-authentication--security)
   - [7.1 Authentication Flow](#71-authentication-flow)
   - [7.2 Authorization Model (RBAC)](#72-authorization-model-rbac)
   - [7.3 Security Measures](#73-security-measures)
   - [7.4 Compliance Features](#74-compliance-features)
8. [Environment Variables & Configuration Management](#8-environment-variables--configuration-management)
   - [8.1 Configuration Sources & Loading Behavior](#81-configuration-sources--loading-behavior)
   - [8.2 Environment Variables Reference](#82-environment-variables-reference)
   - [8.3 Frontend Configuration](#83-frontend-configuration)
   - [8.4 Environment Variable Summary](#84-environment-variable-summary)
   - [8.5 Security Best Practices](#85-security-best-practices)
9. [Deployment Process](#9-deployment-process)
   - [9.1 Development Environment](#91-development-environment)
   - [9.2 Production Build](#92-production-build)
   - [9.3 Deployment Targets](#93-deployment-targets)
   - [9.4 Deployment Checklist](#94-deployment-checklist)
10. [Scaling Considerations](#10-scaling-considerations)
   - [10.1 Current Architecture Constraints](#101-current-architecture-constraints)
   - [10.2 Recommended Scaling Improvements](#102-recommended-scaling-improvements)
   - [10.3 Performance Optimizations In Place](#103-performance-optimizations-in-place)
11. [Future Architecture Goals](#11-future-architecture-goals)
   - [11.1 Short-Term (3-6 months)](#111-short-term-3-6-months)
   - [11.2 Medium-Term (6-12 months)](#112-medium-term-6-12-months)
   - [11.3 Long-Term (12+ months)](#113-long-term-12-months)
12. [Real-time Architecture (Socket.IO)](#12-real-time-architecture-socketio)
   - [12.1 Overview](#121-overview)
   - [12.2 Socket Namespaces and Rooms Structure](#122-socket-namespaces-and-rooms-structure)
   - [12.3 Key Event Emitters](#123-key-event-emitters)
   - [12.4 Event Types](#124-event-types)
   - [12.5 Client Subscription Patterns](#125-client-subscription-patterns)
   - [12.6 Real-time Update Flows](#126-real-time-update-flows)
   - [12.7 Batching and Rate Limiting](#127-batching-and-rate-limiting)
13. [Background Jobs & Workers](#13-background-jobs--workers)
   - [13.1 Overview](#131-overview)
   - [13.2 Main Scheduler](#132-main-scheduler)
   - [13.3 Worker Components](#133-worker-components)
   - [13.4 Texting Workers](#134-texting-workers)
   - [13.5 Telephony Workers](#135-telephony-workers)
   - [13.6 Billing Workers](#136-billing-workers)
   - [13.7 SLA Monitoring Job](#137-sla-monitoring-job)
14. [AI Tool System (Ultravox)](#14-ai-tool-system-ultravox)
   - [14.1 Overview](#141-overview)
   - [14.2 Tool Registry](#142-tool-registry)
   - [14.3 Available Tools](#143-available-tools)
   - [14.4 Tool Execution Flow](#144-tool-execution-flow)
   - [14.5 ActionExecutionService](#145-actionexecutionservice)
   - [14.6 Webhook Endpoints](#146-webhook-endpoints)
   - [14.7 Tool Configuration](#147-tool-configuration)
15. [SQL Scripts & Database Migrations](#15-sql-scripts--database-migrations)
   - [15.1 Utility SQL Scripts](#151-utility-sql-scripts)
   - [15.2 Database Migrations](#152-database-migrations)
   - [15.3 Migration Best Practices](#153-migration-best-practices)
[Appendix A: API Endpoint Structure](#appendix-a-api-endpoint-structure)
[Appendix B: Key File Locations](#appendix-b-key-file-locations)
[Appendix C: Related Documentation Index](#appendix-c-related-documentation-index)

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

#### 1.4.13 Sales-Agent Domain (Public-Facing Sales Agent)

**Purpose:** Powers lojiq AI's public-facing inbound support and sales line, enabling AI-driven lead capture, support ticket creation, and SMS follow-up capabilities for callers inquiring about lojiq's products and services.

**Core Components:**
| Component | File | Responsibility |
|-----------|------|----------------|
| sales-agent-tool-routes | `sales-agent/routes/sales-agent-tool-routes.js` | Ultravox tool webhook endpoints for AI agent actions |
| sales-agent-admin-routes | `sales-agent/routes/sales-agent-admin-routes.js` | Protected admin endpoints for viewing inbound sales leads |

**System Architecture:**

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                     PUBLIC SALES AGENT SYSTEM                                 │
├─────────────────────────────────────────────────────────────────────────────┤
│                                                                               │
│  ┌─────────────────────────────────────────────────────────────────────────┐ │
│  │                    INBOUND CALL FLOW                                     │ │
│  │  Caller → lojiq Support Line → Ultravox AI Agent → Tool Execution       │ │
│  └─────────────────────────────────────────────────────────────────────────┘ │
│                                    │                                          │
│         ┌──────────────────────────┼──────────────────────────────────────┐  │
│         ▼                          ▼                                      ▼  │
│  ┌─────────────────┐   ┌─────────────────────┐   ┌──────────────────────┐   │
│  │ captureSalesLead│   │createSupportTicket  │   │   sendSMSFollowUp    │   │
│  │ • Lead creation │   │ • Ticket creation   │   │ • Telnyx SMS         │   │
│  │ • Priority map  │   │ • Issue summary     │   │ • Template messages  │   │
│  │ • Portal leads  │   │ • Callback tracking │   │ • Custom content     │   │
│  │ • Socket.IO     │   │ • AI summary        │   │ • Feature toggle     │   │
│  └─────────────────┘   └─────────────────────┘   └──────────────────────┘   │
│                                    │                                          │
│                                    ▼                                          │
│                    ┌─────────────────────────────────┐                       │
│                    │      Admin Leads Dashboard       │                       │
│                    │ • Inbound Sales Call filtering   │                       │
│                    │ • Stage/priority management      │                       │
│                    │ • Lead assignment                │                       │
│                    └─────────────────────────────────┘                       │
└─────────────────────────────────────────────────────────────────────────────┘
```

---

**Ultravox Tool Integration**

The Sales-Agent domain exposes three webhook endpoints that Ultravox AI agents can invoke during calls:

| Tool | Endpoint | Purpose |
|------|----------|---------|
| `captureSalesLead` | `POST /api/v1/sales-agent/tools/capture-lead` | Save potential customer information to CRM |
| `createSupportTicketFromCall` | `POST /api/v1/sales-agent/tools/create-support-ticket` | Create support ticket with AI-generated summary |
| `sendSMSFollowUp` | `POST /api/v1/sales-agent/tools/send-sms-followup` | Send templated or custom SMS to caller |

**Tool Request/Response Pattern:**

All tools return a `speakableResponse` field that the AI agent can read aloud to the caller:

```json
{
  "success": true,
  "message": "Lead captured successfully",
  "leadId": "uuid",
  "speakableResponse": "Perfect! I've saved your information. You'll receive details about starting your free trial shortly."
}
```

---

**Lead Capture Tool (captureSalesLead)**

Captures comprehensive lead information during or after the sales conversation.

**Request Schema:**
```json
{
  "ultravoxCallId": "string",
  "leadData": {
    "caller_name": "John Smith",
    "caller_email": "john@company.com",
    "caller_phone": "+15551234567",
    "company_name": "Smith Industries",
    "business_type": "Healthcare",
    "estimated_monthly_call_volume": "500-1000",
    "current_solution": "Live answering service",
    "pain_points": "Cost too high, inconsistent quality",
    "interest_level": "hot|warm|cold|unknown",
    "product_interest": "AI Receptionist",
    "free_trial_interested": true,
    "conversation_summary": "Caller interested in reducing costs...",
    "caller_questions": "Asked about pricing and integration",
    "objections": "Concerned about AI reliability",
    "next_steps": "Schedule demo for next week",
    "referral_source": "Google search"
  }
}
```

**Lead Processing Pipeline:**

1. **Call Context Retrieval:**
   - Fetch call metadata from `call_logs` using Ultravox call ID
   - Extract caller phone if not provided in leadData

2. **Priority Mapping:**
   | Interest Level | Priority |
   |----------------|----------|
   | `hot` | `urgent` |
   | `warm` | `high` |
   | `cold` | `medium` |
   | `unknown` | `medium` |

3. **Portal Lead Creation:**
   - Creates record in `portal_leads` table via PortalLeadService
   - Source: `Inbound Sales Call` (used for filtering in admin view)
   - Tags: `['inbound-call', 'sales-agent', interest_level, product_interest]`
   - AssignedTo: `sales-team`

4. **Real-time Notification:**
   - Emits `portal:new_lead` Socket.IO event for live dashboard updates

**Database Storage:**
```sql
portal_leads: id, organization_name, contact_name, email, phone,
              stage, priority, source, notes, assigned_to, tags[],
              created_at, updated_at, updated_by
```

---

**Support Ticket Creation Tool (createSupportTicketFromCall)**

Creates support tickets for callers with issues requiring human attention.

**Request Schema:**
```json
{
  "ultravoxCallId": "string",
  "ticketData": {
    "caller_name": "Jane Doe",
    "caller_email": "jane@example.com",
    "caller_phone": "+15559876543",
    "subject": "Integration issue with Twilio",
    "category": "technical|billing|general|feature_request",
    "priority": "high|medium|low",
    "issue_description": "Unable to connect phone numbers...",
    "conversation_summary": "Caller reported integration problems...",
    "callback_preferred": true,
    "callback_time_preference": "tomorrow morning"
  }
}
```

**Ticket Creation Flow:**

1. **Organization Resolution:**
   - Attempts to link ticket to caller's organization via call context
   - Falls back to `LOJIQ_INTERNAL_ORG_ID` for unidentified callers

2. **AI Summary Generation:**
   - Combines call source, caller info, issue description, and conversation summary
   - Formats as structured AI summary for quick triage

3. **Ticket Record Creation:**
   - Status: `open`
   - `needs_human_review: true` (always requires follow-up)
   - `ai_handled: false` (human escalation required)

4. **Initial Message:**
   - Creates system message in `support_messages` with conversation context
   - Sender: `AI Support Agent`

5. **Real-time Notification:**
   - Emits `support:new_ticket` to organization room for dashboard updates

**Response with Ticket Reference:**
```json
{
  "success": true,
  "ticketId": "uuid",
  "ticketNumber": "A1B2C3D4",
  "speakableResponse": "I've created a support ticket for you. Our team will call you back tomorrow morning. Your ticket reference is A1B2C3D4."
}
```

---

**SMS Follow-Up Tool (sendSMSFollowUp)**

Sends SMS messages to callers with information they requested.

**Request Schema:**
```json
{
  "ultravoxCallId": "string",
  "messageType": "free_trial_signup|demo_info|pricing_info|contact_info|custom",
  "recipientPhone": "+15551234567",
  "recipientName": "John",
  "customMessage": "Optional custom message content"
}
```

**Pre-Built SMS Templates:**

| Template | Content |
|----------|---------|
| `free_trial_signup` | Free trial signup link with promo code |
| `demo_info` | Demo booking link |
| `pricing_info` | Pricing page link with offer mention |
| `contact_info` | Support contact details |

**SMS Delivery Flow:**

1. **Feature Flag Check:**
   - Controlled by `LOJIQ_SUPPORT_AGENT_SMS_ENABLED` environment variable
   - If disabled, returns queued status with promise of manual follow-up

2. **Template Selection:**
   - Custom message takes precedence if `messageType === 'custom'`
   - Falls back to `free_trial_signup` if template not found

3. **Telnyx Delivery:**
   - Uses Telnyx API for SMS sending
   - From number: `LOJIQ_SUPPORT_AGENT_SMS_FROM_NUMBER` or `TELNYX_FROM_NUMBER`
   - Logs message ID for tracking

**Configuration:**
| Environment Variable | Purpose |
|---------------------|---------|
| `LOJIQ_SUPPORT_AGENT_SMS_ENABLED` | Enable/disable SMS sending (`true`/`false`) |
| `LOJIQ_SUPPORT_AGENT_SMS_FROM_NUMBER` | Dedicated SMS sender number |
| `TELNYX_API_KEY` | Telnyx authentication |
| `TELNYX_FROM_NUMBER` | Fallback sender number |

---

**Admin Routes (Inbound Leads Management)**

Protected endpoints for internal team to view and manage captured sales leads.

| Endpoint | Method | Purpose |
|----------|--------|---------|
| `/api/v1/sales-agent/leads` | GET | Fetch inbound sales leads with filtering |
| `/api/v1/sales-agent/leads/:leadId` | PATCH | Update lead stage, priority, or assignment |

**GET /leads Query Parameters:**
| Parameter | Type | Description |
|-----------|------|-------------|
| `priority` | string | Filter by `urgent`, `high`, `medium`, `low` |
| `stage` | string | Filter by pipeline stage |
| `limit` | number | Results per page (default: 50) |
| `offset` | number | Pagination offset |

**PATCH /leads/:leadId Allowed Fields:**
- `stage` - Pipeline stage update
- `priority` - Lead priority
- `assigned_to` - Team member assignment
- `notes` - Additional notes
- `tags` - Array of tags
- `last_contact` - Last contact timestamp

**Response Transformation:**
All responses convert snake_case database fields to camelCase for frontend consumption.

---

**Integration Flow Summary**

```
┌──────────────────────────────────────────────────────────────────────────┐
│                     COMPLETE CALL LIFECYCLE                               │
├──────────────────────────────────────────────────────────────────────────┤
│                                                                           │
│  1. CALL INITIATION                                                       │
│     └─ Caller dials lojiq support line → Twilio routes to Ultravox AI    │
│                                                                           │
│  2. AI CONVERSATION                                                       │
│     └─ Ultravox AI engages caller, gathers information, answers questions│
│                                                                           │
│  3. TOOL INVOCATION (based on conversation outcome)                       │
│     ├─ Sales Interest → captureSalesLead → portal_leads table            │
│     ├─ Support Issue → createSupportTicket → support_tickets table       │
│     └─ Info Request → sendSMSFollowUp → Telnyx SMS delivery              │
│                                                                           │
│  4. REAL-TIME UPDATES                                                     │
│     └─ Socket.IO events notify dashboards of new leads/tickets           │
│                                                                           │
│  5. ADMIN MANAGEMENT                                                      │
│     └─ Sales team views leads via /api/v1/sales-agent/leads              │
│                                                                           │
└──────────────────────────────────────────────────────────────────────────┘
```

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

### 3.7 Layout Components

Layout components provide the structural foundation for the application, handling navigation, page structure, and responsive design.

| Component | File Path | Purpose | Key Props |
|-----------|-----------|---------|-----------|
| **DashboardLayout** | `components/DashboardLayout.tsx` | Main application layout wrapper with sidebar, header, theme-aware styling, and navigation guards | `children: ReactNode` |
| **DashboardNav** | `components/DashboardNav.tsx` | Primary sidebar navigation with role-based menu items, collapsible sections, and active state indicators | Uses context for auth/org |
| **PortalLayout** | `components/portal/PortalLayout.tsx` | Client success portal layout with dedicated navigation for pipeline, analytics, and CRM features | Uses Outlet for nested routes |
| **AccessDenied** | `components/AccessDenied.tsx` | Permission denied page with clear messaging and navigation back to accessible areas | None |
| **SectionHeader** | `components/SectionHeader.tsx` | Consistent page section headers with title, subtitle, and optional action buttons | `title, subtitle, actions` |
| **ThemeToggle** | `components/ThemeToggle.tsx` | Animated dark/light theme switcher with icon transitions | Uses ThemeContext |
| **ProtectedRoute** | `components/ProtectedRoute.tsx` | Route wrapper that enforces authentication and role-based access control | `children, requiredRoles?` |
| **AuthProvider** | `components/AuthProvider.tsx` | Authentication context provider managing user state, sign in/out, and JWT tokens | `children: ReactNode` |
| **OrganizationProvider** | `components/OrganizationProvider.tsx` | Organization context provider for multi-tenant data isolation | `children: ReactNode` |
| **AdminSurface** | `components/AdminSurface.tsx` | Wrapper for admin-only UI surfaces with consistent styling | `children: ReactNode` |

### 3.8 Form Components

Form components provide consistent input handling, validation, and user interaction patterns.

| Component | File Path | Purpose | Key Props |
|-----------|-----------|---------|-----------|
| **Button** | `components/ui/Button.tsx` | Primary button component with variants (primary/secondary/tertiary/ghost), sizes, loading states, and icons | `variant, size, loading, icon, iconPosition, fullWidth, tooltip` |
| **Toggle** | `components/ui/Toggle.tsx` | Switch toggle with label, description, and multiple size options | `enabled, onChange, label, description, size, disabled` |
| **FilterBar** | `components/ui/FilterBar.tsx` | Reusable filter bar with search, dropdowns, and clear functionality | `filters, onFilterChange, onClear` |
| **VoiceSelect** | `components/VoiceSelect.tsx` | Voice selection dropdown with audio previews for AI voice selection | `selectedVoice, onVoiceChange, voices[]` |
| **TimeGridSelector** | `components/TimeGridSelector.tsx` | Visual time slot grid for selecting available hours | `selectedSlots, onSlotChange, timezone` |
| **WeeklyCallSchedule** | `components/WeeklyCallSchedule.tsx` | Week-based schedule configuration for campaign calling windows | `schedule, onScheduleChange` |
| **VoiceSelectionStep** | `components/VoiceSelectionStep.tsx` | Multi-step voice selection wizard with gender filter and audio samples | `onSelect, selectedVoice` |
| **PromptEditor** | `components/PromptEditor.tsx` | Rich text editor for AI agent prompts with variable insertion and syntax highlighting | `value, onChange, variables[], onPreview` |
| **VariableHelperTooltip** | `components/VariableHelperTooltip.tsx` | Helper tooltip showing available template variables for prompt editing | `variables[], onInsert` |
| **DateRangeSelector** | `components/dashboard/DateRangeSelector.tsx` | Date range picker with presets and campaign filter integration | `value, onChange, onCampaignSelect` |

### 3.9 Data Display Components

Data display components handle the presentation of lists, tables, cards, and other data visualizations.

| Component | File Path | Purpose | Key Props |
|-----------|-----------|---------|-----------|
| **CallHistory** | `components/CallHistory.tsx` | Comprehensive call log table with search, filters, audio playback, transcript view, and export | `organizationId, dateRange, campaignFilter` |
| **TransferHistory** | `components/TransferHistory.tsx` | Call transfer event log with status tracking, recording links, and timing details | `callId?, organizationId` |
| **ActiveCallsDisplay** | `components/ActiveCallsDisplay.tsx` | Real-time active calls monitor with live duration counters and expandable details | `organizationId` |
| **ConversationHistory** | `components/ConversationHistory.tsx` | Scrollable conversation message history for calls and chats | `messages[], loading` |
| **CardWrapper** | `components/dashboard/CardWrapper.tsx` | Dashboard card container with loading states, error handling, and action menu | `title, subtitle, loading, error, onRefresh, children` |
| **KPITiles** | `components/dashboard/KPITiles.tsx` | Performance metric tiles with icons, trends, and animated counters | `dateRange, campaignId` |
| **NotificationsCard** | `components/dashboard/NotificationsCard.tsx` | Notification list card with category icons, read states, and bulk actions | Uses useNotifications hook |
| **RecentLeadsCard** | `components/dashboard/RecentLeadsCard.tsx` | Recent leads display with pipeline stage indicators and quick actions | `dateRange, limit` |
| **QueueStatusCard** | `components/dashboard/QueueStatusCard.tsx` | Live queue status showing online users, wait times, and activity | None |
| **QualityMetricsCard** | `components/dashboard/QualityMetricsCard.tsx` | Quality score visualization with trends and breakdown | `dateRange` |
| **TodayScheduleCard** | `components/dashboard/TodayScheduleCard.tsx` | Today's scheduled calls and appointments overview | None |
| **AnimatedStat** | `components/AnimatedStat.tsx` | Animated number counter for statistics display | `value, prefix?, suffix?, duration?` |
| **TypewriterText** | `components/TypewriterText.tsx` | Typewriter animation effect for AI chat responses | `text, speed?, onComplete?` |
| **ProgressBar** | `components/ProgressBar.tsx` | Progress indicator with percentage and color variants | `progress, variant?, showLabel?` |
| **AudioPlayer** | `components/AudioPlayer.tsx` | Recording playback with play/pause, seek, volume, download, and waveform visualization | `src, title?, onPlay?, onEnd?` |
| **AgentCard** | `components/AgentCard.tsx` | AI agent display card with status, metrics, and quick actions | `agent, onEdit, onTest, onDelete` |
| **AgentLibraryCard** | `components/AgentLibraryCard.tsx` | Agent library item with industry tags and selection | `agent, onSelect, selected` |
| **AgentLibraryGrid** | `components/AgentLibraryGrid.tsx` | Filterable grid of agent library templates | `onAgentSelect, selectedAgentId` |
| **KpiCard** | `components/KpiCard.tsx` | Individual KPI metric card with icon and trend indicator | `title, value, icon, trend, trendLabel` |
| **TicketHistoryPanel** | `components/TicketHistoryPanel.tsx` | Support ticket history sidebar panel | `onClose` |

#### CRM Data Components

| Component | File Path | Purpose | Key Props |
|-----------|-----------|---------|-----------|
| **CRMDataGrid** | `components/crm/CRMDataGrid.tsx` | Full-featured data grid with sorting, inline editing, and bulk actions | `clients[], onUpdate, onDelete, filters` |
| **CRMCompactTable** | `components/crm/CRMCompactTable.tsx` | Compact client list table for space-constrained views | `clients[], onClientClick` |
| **ClientDetailPanel** | `components/crm/ClientDetailPanel.tsx` | Client detail slide-out panel with tabs for info, communication, history | `client, isOpen, onClose` |
| **AuditHistoryTimeline** | `components/crm/AuditHistoryTimeline.tsx` | Timeline view of client record changes with field-level diffs | `clientId` |
| **CommunicationHub** | `components/crm/CommunicationHub.tsx` | Unified communication interface for calls and messages | `clientId` |
| **EditClientCell** | `components/crm/EditClientCell.tsx` | Inline-editable table cell component | `value, onSave, onEdit, onCancel, isEditing, type` |
| **OrganizationLinker** | `components/crm/OrganizationLinker.tsx` | Organization search and link interface for CRM records | `currentOrganizationId, onLink, onUnlink` |

### 3.10 Modal & Dialog Components

Modal components handle overlay dialogs for forms, confirmations, and focused workflows.

| Component | File Path | Purpose | Key Props |
|-----------|-----------|---------|-----------|
| **ConfirmationModal** | `components/ui/ConfirmationModal.tsx` | Generic confirmation dialog with customizable actions | `isOpen, onClose, onConfirm, title, message, variant` |
| **AddPaymentMethodModal** | `components/billing/AddPaymentMethodModal.tsx` | Stripe Elements integration for adding payment cards | `isOpen, onClose, onSuccess, organizationId` |
| **TopUpAmountModal** | `components/billing/TopUpAmountModal.tsx` | Balance top-up modal with amount presets | `isOpen, onClose, onConfirm, currentBalance` |
| **StripePaymentModal** | `components/billing/StripePaymentModal.tsx` | Stripe checkout modal for one-time payments | `isOpen, onClose, amount, description` |
| **AddFundsModal** | `components/AddFundsModal.tsx` | Account funding modal with payment method selection | `isOpen, onClose, onSuccess` |
| **AutoRechargeModal** | `components/AutoRechargeModal.tsx` | Auto-recharge configuration with threshold and amount settings | `isOpen, onClose, onSave, currentSettings` |
| **ManualDialModal** | `components/ManualDialModal.tsx` | Manual phone dialing interface for agents | `isOpen, onClose, onDial` |
| **ScheduleCallModal** | `components/ScheduleCallModal.tsx` | Call scheduling with date/time picker and notes | `isOpen, onClose, onSchedule, leadInfo` |
| **SearchNumbersModal** | `components/SearchNumbersModal.tsx` | DID search and purchase interface with area code filters | `isOpen, onClose, onPurchase` |
| **PhoneBookModal** | `components/PhoneBookModal.tsx` | Receptionist contact directory management | `isOpen, onClose, receptionistId` |
| **VoicemailModal** | `components/VoicemailModal.tsx` | Voicemail inbox with playback, transcription, and status management | `isOpen, onClose, receptionistId` |
| **PasswordResetModal** | `components/PasswordResetModal.tsx` | User password reset form | `isOpen, onClose, userId` |
| **DeleteUserModal** | `components/DeleteUserModal.tsx` | User deletion confirmation with impact warning | `isOpen, onClose, onConfirm, user` |
| **CloseTicketModal** | `components/CloseTicketModal.tsx` | Support ticket close dialog with resolution notes | `isOpen, onClose, onConfirm, ticketId` |
| **ReopenTicketModal** | `components/ReopenTicketModal.tsx` | Ticket reopen confirmation | `isOpen, onClose, onConfirm, ticketId` |
| **WizardNavigationConfirmDialog** | `components/WizardNavigationConfirmDialog.tsx` | Unsaved changes warning for wizard navigation | `isOpen, onCancel, onConfirm` |
| **OutboundUpsellModal** | `components/OutboundUpsellModal.tsx` | Outbound campaign upsell/upgrade prompt | `isOpen, onClose, onUpgrade` |
| **PhoneSupportModal** | `components/PhoneSupportModal.tsx` | Phone support request interface | `isOpen, onClose` |
| **ActiveCallsDetailedViewModal** | `components/ActiveCallsDetailedViewModal.tsx` | Expanded view of active calls with full details | `isOpen, onClose, calls[]` |

#### CRM Modals

| Component | File Path | Purpose | Key Props |
|-----------|-----------|---------|-----------|
| **AddClientModal** | `components/crm/AddClientModal.tsx` | New client creation form | `onClose, onClientAdded` |
| **AICallModal** | `components/crm/AICallModal.tsx` | AI-powered call initiation with script selection | `isOpen, onClose, client, onCallInitiated` |
| **SMSComposer** | `components/crm/SMSComposer.tsx` | SMS composition modal with templates | `isOpen, onClose, client, onSmsSent` |

#### Legal & Compliance Modals

| Component | File Path | Purpose | Key Props |
|-----------|-----------|---------|-----------|
| **CampaignLaunchDisclaimerModal** | `components/legal/CampaignLaunchDisclaimerModal.tsx` | TCPA compliance disclaimer before campaign launch | `isOpen, onClose, onAccept, campaignId, campaignName, leadCount` |
| **TermsGate** | `components/legal/TermsGate.tsx` | Terms of service acceptance gate blocking app access until accepted | `children: ReactNode` |

### 3.11 Campaign Components

Campaign components handle the creation, management, and monitoring of outbound calling campaigns.

| Component | File Path | Purpose | Key Props |
|-----------|-----------|---------|-----------|
| **CampaignDashboard** | `components/CampaignDashboard.tsx` | Main campaign management interface with cards, controls, and real-time updates | `organizationId` |
| **CreateCampaignModal** | `components/CreateCampaignModal.tsx` | Multi-step campaign creation wizard with AI intake or quick form mode | `isOpen, onClose, onSuccess` |
| **CampaignSettingsModal** | `components/CampaignSettingsModal.tsx` | Campaign configuration editor for all parameters | `isOpen, onClose, campaignId, onUpdate` |
| **CampaignAnalyticsModal** | `components/CampaignAnalyticsModal.tsx` | Detailed campaign performance analytics with charts and metrics | `isOpen, onClose, campaignId, campaignName` |
| **CampaignLeadsModal** | `components/CampaignLeadsModal.tsx` | Lead list management with upload, search, and bulk actions | `isOpen, onClose, campaignId` |
| **CampaignLeadsTab** | `components/CampaignLeadsTab.tsx` | Campaign leads tab with pagination and status filters | `campaignId` |
| **CampaignIntakeChatbot** | `components/CampaignIntakeChatbot.tsx` | Conversational AI campaign setup with animated chat interface | `onComplete, onCancel` |
| **CampaignDialRateControl** | `components/CampaignDialRateControl.tsx` | Dial rate slider and CPS control interface | `campaignId, currentRate, maxRate, onRateChange` |
| **CampaignReadinessTracker** | `components/CampaignReadinessTracker.tsx` | Campaign configuration checklist with readiness indicators | `campaignId, onReady` |
| **CampaignTransferHistoryModal** | `components/CampaignTransferHistoryModal.tsx` | Transfer history specific to a campaign | `isOpen, onClose, campaignId, campaignName` |
| **CampaignTitle** | `components/CampaignTitle.tsx` | Editable campaign title component with inline editing | `title, onTitleChange, editable` |
| **CampaignIconAnimator** | `components/CampaignIconAnimator.tsx` | Animated campaign status icon (calling, paused, etc.) | `status, size` |
| **DraftCampaignManager** | `components/DraftCampaignManager.tsx` | Draft campaign list with resume and delete actions | `organizationId, onResume` |
| **KpiSelector** | `components/KpiSelector.tsx` | KPI goal selection for campaign success metrics | `selectedKpis[], onKpisChange, availableKpis[]` |

### 3.12 Telephony Components

Telephony components handle call controls, recordings, transfers, and phone number management.

| Component | File Path | Purpose | Key Props |
|-----------|-----------|---------|-----------|
| **CallHistory** | `components/CallHistory.tsx` | Complete call log with filters, search, playback, and transcripts | `organizationId, dateRange` |
| **CallDetailsDrawer** | `components/CallDetailsDrawer.tsx` | Slide-out drawer with full call details, recording, and transcript | `isOpen, onClose, callId` |
| **TransferHistory** | `components/TransferHistory.tsx` | Transfer event log with status and recording links | `callId?, organizationId` |
| **TransferModeSettings** | `components/TransferModeSettings.tsx` | Transfer mode configuration (cold/warm/announce) | `mode, onModeChange, settings` |
| **DIDManagement** | `components/DIDManagement.tsx` | Phone number inventory with search, purchase, and release | `organizationId` |
| **VoicemailTab** | `components/VoicemailTab.tsx` | Voicemail inbox tab with list and playback | `receptionistId` |
| **VoicemailModal** | `components/VoicemailModal.tsx` | Full-screen voicemail manager | `isOpen, onClose, receptionistId` |
| **VIPNumbersManager** | `components/VIPNumbersManager.tsx` | VIP caller rules management | `receptionistId` |
| **ManualDialModal** | `components/ManualDialModal.tsx` | Manual outbound call dialer | `isOpen, onClose, onDial` |
| **ScheduleCallModal** | `components/ScheduleCallModal.tsx` | Call scheduling interface | `isOpen, onClose, onSchedule, leadInfo` |
| **HoursScheduleTab** | `components/HoursScheduleTab.tsx` | Business hours configuration with behavior modes | `receptionistId` |
| **BusinessHoursStep** | `components/BusinessHoursStep.tsx` | Business hours wizard step with visual time grid | `onComplete, initialHours` |
| **PhoneNumberStep** | `components/PhoneNumberStep.tsx` | Phone number selection wizard step | `onComplete, onBack` |

#### Voice Components

| Component | File Path | Purpose | Key Props |
|-----------|-----------|---------|-----------|
| **VoiceSelectionModal** | `components/voice/VoiceSelectionModal.tsx` | Voice browser and selection modal with audio previews | `isOpen, onClose, onSelect, currentVoice` |
| **VoiceCard** | `components/voice/VoiceCard.tsx` | Individual voice option card with play button | `voice, onSelect, selected, onPlay` |
| **VoiceWaveform** | `components/voice/VoiceWaveform.tsx` | Audio waveform visualization | `audioUrl, isPlaying` |

#### Master Admin Telephony Pages

| Component | File Path | Purpose | Key Props |
|-----------|-----------|---------|-----------|
| **TransferEventLogsDashboard** | `pages/MasterAdmin/Telephony/TransferEventLogsDashboard.tsx` | System-wide transfer event logs | None |
| **CPSManagement** | `pages/MasterAdmin/Telephony/CPSManagement.tsx` | CPS (calls per second) limit management per organization | None |
| **CallTransferMetrics** | `pages/MasterAdmin/Telephony/CallTransferMetrics.tsx` | Transfer success/failure metrics and analytics | None |

### 3.13 Messaging Components

Messaging components handle SMS conversations, drip campaigns, and AI-powered texting.

| Component | File Path | Purpose | Key Props |
|-----------|-----------|---------|-----------|
| **TextingConversationsPanel** | `components/texting/TextingConversationsPanel.tsx` | SMS inbox with conversation list and message thread | Uses organization context |
| **SMSThread** | `components/portal/SMSThread.tsx` | Individual SMS conversation thread with send interface | `leadId` |
| **MessagingPanel** | `components/MessagingPanel.tsx` | Unified messaging interface component | `contactId` |
| **DripCampaignsManager** | `components/texting/DripCampaignsManager.tsx` | SMS drip campaign management with creation and monitoring | None |
| **DripCampaignCreationWizard** | `components/texting/DripCampaignCreationWizard.tsx` | Multi-step drip campaign creation wizard | `onClose, onSuccess` |
| **AIJourneysManager** | `components/texting/AIJourneysManager.tsx` | AI SMS journey management dashboard | None |
| **AIJourneyCreationWizard** | `components/texting/AIJourneyCreationWizard.tsx` | AI-powered SMS journey creation with step builder | `onClose, onSuccess` |
| **SMSScheduledCampaignsManager** | `components/texting/SMSScheduledCampaignsManager.tsx` | Scheduled SMS campaign management | None |
| **SMSScheduledCampaignWizard** | `components/texting/SMSScheduledCampaignWizard.tsx` | Scheduled SMS campaign creation wizard | `onClose, onSuccess` |
| **SMSAnalyticsDashboard** | `components/texting/SMSAnalyticsDashboard.tsx` | SMS campaign analytics with delivery and response metrics | None |
| **DNCManagementPanel** | `components/texting/DNCManagementPanel.tsx` | Do-Not-Call list management with import/export | None |
| **DripApprovalQueue** | `components/texting/DripApprovalQueue.tsx` | Pending drip message approval queue for compliance | None |
| **A2PComplianceWizard** | `components/texting/A2PComplianceWizard.tsx` | A2P 10DLC registration wizard | `onComplete, onCancel` |
| **A2PComplianceStatus** | `components/texting/A2PComplianceStatus.tsx` | A2P registration status display | `onStartRegistration?, compact?, showActions?` |
| **SuperChargedVoiceCampaigns** | `components/texting/SuperChargedVoiceCampaigns.tsx` | Voice campaign SMS follow-up configuration | None |
| **SuperchargeConfigModal** | `components/texting/SuperchargeConfigModal.tsx` | SMS-on-voicemail configuration modal | `campaign, isOpen, onClose, onSave` |
| **CampaignDeliveryControlCenter** | `components/texting/CampaignDeliveryControlCenter.tsx` | Real-time SMS delivery monitoring and controls | None |

#### Messaging Pages

| Component | File Path | Purpose | Key Props |
|-----------|-----------|---------|-----------|
| **TextingPage** | `pages/TextingPage.tsx` | Main texting hub with tabs for conversations, campaigns, compliance | None |
| **AITextingOversight** | `pages/MasterAdmin/Texting/AITextingOversight.tsx` | Master admin AI texting oversight with approval queue | None |

### 3.14 Billing Components

Billing components manage subscriptions, payments, usage tracking, and financial operations.

| Component | File Path | Purpose | Key Props |
|-----------|-----------|---------|-----------|
| **BillingTab** | `components/billing/BillingTab.tsx` | Main billing tab routing enterprise vs. standard views | `billingData, loading` |
| **BillingManagement** | `components/BillingManagement.tsx` | Subscription and balance management overview | `organizationId` |
| **EnterpriseBillingDashboard** | `components/billing/EnterpriseBillingDashboard.tsx` | Enterprise-tier billing dashboard with per-minute rates | `organizationId` |
| **MultiServiceDashboard** | `components/billing/MultiServiceDashboard.tsx` | Multi-service billing overview for bundled subscriptions | `organizationId` |
| **UsageMeter** | `components/billing/UsageMeter.tsx` | Visual usage quota meter with warning thresholds | `callsUsed, callsIncluded, usagePercentage, quotaStatus, daysRemaining` |
| **QuotaMonitor** | `components/billing/QuotaMonitor.tsx` | Quota monitoring with overage alerts | `organizationId` |
| **UsageByCategorySection** | `components/billing/UsageByCategorySection.tsx` | Usage breakdown by category (inbound, outbound, SMS) | `organizationId` |
| **TransactionHistorySection** | `components/billing/TransactionHistorySection.tsx` | Transaction ledger with credits and debits | `organizationId` |
| **CardChargeHistorySection** | `components/billing/CardChargeHistorySection.tsx` | Credit card charge history | `organizationId` |
| **CallHistoryTable** | `components/billing/CallHistoryTable.tsx` | Call-level billing details table | `organizationId, dateRange` |
| **PlanInfoDisplay** | `components/billing/PlanInfoDisplay.tsx` | Current plan information display | `planData` |
| **ReceptionistDashboard** | `components/billing/ReceptionistDashboard.tsx` | Receptionist-specific billing dashboard | `organizationId` |
| **AnalyticsDashboard** | `components/billing/AnalyticsDashboard.tsx` | Billing analytics with charts and trends | `organizationId` |
| **AddPaymentMethodModal** | `components/billing/AddPaymentMethodModal.tsx` | Stripe payment method addition | `isOpen, onClose, onSuccess, organizationId` |
| **TopUpAmountModal** | `components/billing/TopUpAmountModal.tsx` | Balance top-up with preset amounts | `isOpen, onClose, onConfirm, currentBalance` |
| **StripePaymentModal** | `components/billing/StripePaymentModal.tsx` | Stripe checkout integration | `isOpen, onClose, amount, description` |
| **AutoBillingConfig** | `components/billing/AutoBillingConfig.tsx` | Auto-billing settings configuration | `organizationId` |
| **ServiceTabNavigation** | `components/billing/ServiceTabNavigation.tsx` | Service-level tab navigation for billing | `activeTab, onTabChange` |
| **CustomAgentsComingSoon** | `components/billing/CustomAgentsComingSoon.tsx` | Custom agents beta signup | `organizationId` |
| **OutboundComingSoon** | `components/billing/OutboundComingSoon.tsx` | Outbound calling beta signup | `organizationId` |

#### Subscription Components

| Component | File Path | Purpose | Key Props |
|-----------|-----------|---------|-----------|
| **SubscriptionGate** | `components/subscription/SubscriptionGate.tsx` | Subscription requirement gate for feature access | `children, requiredPlan?` |
| **SubscriptionOnboarding** | `components/subscription/SubscriptionOnboarding.tsx` | New user subscription onboarding flow | `onComplete` |
| **PaymentForm** | `components/subscription/PaymentForm.tsx` | Subscription payment form with Stripe | `planId, onSuccess, onCancel` |
| **PlanTierSelector** | `components/subscription/PlanTierSelector.tsx` | Plan tier selection cards | `plans[], selectedPlan, onPlanSelect` |
| **ServiceTypeSelector** | `components/subscription/ServiceTypeSelector.tsx` | Service type selection (receptionist, outbound, etc.) | `onServiceSelect, selectedService` |
| **OrganizationSetup** | `components/subscription/OrganizationSetup.tsx` | Organization creation during onboarding | `onComplete, serviceType` |
| **StripeCardElementWrapper** | `components/subscription/StripeCardElementWrapper.tsx` | Styled Stripe card element wrapper | `onChange, error` |
| **EnterpriseInterestForm** | `components/subscription/EnterpriseInterestForm.tsx` | Enterprise tier interest form | `service, onBack, onSubmitSuccess` |
| **EnterprisePendingScreen** | `components/subscription/EnterprisePendingScreen.tsx` | Enterprise approval pending state | `onBackToHome?` |
| **OnboardingSuccess** | `components/subscription/OnboardingSuccess.tsx` | Onboarding completion success screen | `service, plan, organizationName, onComplete` |
| **FirstTimeSetupTutorial** | `components/subscription/FirstTimeSetupTutorial.tsx` | First-time user tutorial overlay | `onClose?` |
| **OrganizationApprovalPending** | `components/subscription/OrganizationApprovalPending.tsx` | Organization approval pending state | `data: {organization_name, submitted_at, organization_id}` |
| **OrganizationApprovalRejected** | `components/subscription/OrganizationApprovalRejected.tsx` | Organization approval rejection state | `data` |

#### Master Admin Billing Pages

| Component | File Path | Purpose | Key Props |
|-----------|-----------|---------|-----------|
| **BillingManagement** | `pages/MasterAdmin/Billing/BillingManagement.tsx` | System-wide billing overview | None |
| **BillingActionsPanel** | `pages/MasterAdmin/Billing/BillingActionsPanel.tsx` | Manual billing actions (credits, debits, adjustments) | None |
| **PromotionalCodesManager** | `pages/MasterAdmin/Billing/PromotionalCodesManager.tsx` | Promo code creation and management | None |

### 3.15 Admin Components

Admin components handle user management, organization administration, roles, permissions, and system configuration.

| Component | File Path | Purpose | Key Props |
|-----------|-----------|---------|-----------|
| **UserManagement** | `components/UserManagement.tsx` | User list with CRUD, role management, and search | `organizationId` |
| **UserManagementModal** | `components/UserManagementModal.tsx` | User creation/edit modal | `isOpen, onClose, user?, onSave` |
| **RoleComposer** | `components/RoleComposer.tsx` | Role creation wizard with permission selection | `onComplete, existingRole?` |
| **RoleModal** | `components/RoleModal.tsx` | Role creation/edit modal wrapper | `isOpen, onClose, role?, onSave` |
| **PermissionEditor** | `components/PermissionEditor.tsx` | Permission category and individual permission editor | `permissions, onChange` |
| **MasterAdminUserCreateModal** | `components/MasterAdminUserCreateModal.tsx` | Master admin user creation with system role selection | `isOpen, onClose, onSuccess` |
| **ManageOrganizationsModal** | `components/ManageOrganizationsModal.tsx` | Organization assignment management | `isOpen, onClose, userId` |
| **NewOrganizationModal** | `components/NewOrganizationModal.tsx` | Organization creation modal | `isOpen, onClose, onSuccess` |
| **EditOrganizationModal** | `components/EditOrganizationModal.tsx` | Organization settings editor | `isOpen, onClose, organizationId, onUpdate` |
| **DIDManager** | `components/admin/DIDManager.tsx` | Admin DID inventory management | `organizationId?` |
| **SalesforceConfigMaster** | `components/admin/SalesforceConfigMaster.tsx` | Master Salesforce configuration | None |
| **NotificationSettings** | `components/NotificationSettings.tsx` | Notification preferences editor | `userId` |
| **StaffNotificationManager** | `components/StaffNotificationManager.tsx` | Staff notification management | None |
| **NotificationBell** | `components/NotificationBell.tsx` | Notification bell icon with unread count | `onClick?` |

#### Role Composer Steps

| Component | File Path | Purpose | Key Props |
|-----------|-----------|---------|-----------|
| **TemplateSelection** | `components/roleComposer/TemplateSelection.tsx` | Role template selection step | `organizationId` |
| **RoleDetailsStep** | `components/roleComposer/RoleDetailsStep.tsx` | Role name and description step | `organizationId?` |
| **PermissionsStep** | `components/roleComposer/PermissionsStep.tsx` | Permission selection step | None |
| **ReviewStep** | `components/roleComposer/ReviewStep.tsx` | Role configuration review and save | None |

#### Master Admin Pages

| Component | File Path | Purpose | Key Props |
|-----------|-----------|---------|-----------|
| **MasterAdminPanel** | `pages/MasterAdminPanel.tsx` | Master admin dashboard with navigation | None |
| **SystemOverview** | `pages/MasterAdmin/Dashboard/SystemOverview.tsx` | System-wide metrics and health | None |
| **OrganizationsList** | `pages/MasterAdmin/Organizations/OrganizationsList.tsx` | All organizations list with filters | None |
| **OrganizationApprovals** | `pages/MasterAdmin/Organizations/OrganizationApprovals.tsx` | Pending organization approval queue | None |
| **CreateOrganizationWizard** | `pages/MasterAdmin/Organizations/CreateOrganizationWizard.tsx` | Manual organization creation wizard | None |
| **CampaignManagement** | `pages/MasterAdmin/Campaigns/CampaignManagement.tsx` | System-wide campaign management | None |
| **PromptEngineersManager** | `pages/MasterAdmin/Users/PromptEngineersManager.tsx` | Prompt engineer staff management | None |
| **SystemUsersManager** | `pages/MasterAdmin/Users/SystemUsersManager.tsx` | System user management | None |
| **NotificationBroadcast** | `pages/MasterAdmin/Notifications/NotificationBroadcast.tsx` | System-wide notification broadcasting | None |
| **TestEmailPanel** | `pages/MasterAdmin/Notifications/TestEmailPanel.tsx` | Email notification testing | None |
| **SMSBroadcastPanel** | `pages/MasterAdmin/SMSBroadcastPanel.tsx` | SMS broadcast sending | None |
| **ReceptionistManagement** | `pages/MasterAdmin/Receptionists/ReceptionistManagement.tsx` | System-wide receptionist management | None |

### 3.16 AI Agent Components

AI agent components handle receptionist configuration, prompt management, testing, and AI-powered features.

| Component | File Path | Purpose | Key Props |
|-----------|-----------|---------|-----------|
| **ReceptionistManager** | `components/ReceptionistManager.tsx` | AI receptionist list and management | `organizationId` |
| **ReceptionistConfigurationModal** | `components/ReceptionistConfigurationModal.tsx` | Full receptionist configuration with tabbed interface | `isOpen, onClose, receptionistId, onUpdate` |
| **ReceptionistCreationWizard** | `components/ReceptionistCreationWizard.tsx` | 5-step receptionist setup wizard | `onComplete, onCancel` |
| **ConfigureAgentModal** | `components/ConfigureAgentModal.tsx` | AI agent prompt and settings configuration | `isOpen, onClose, agentId, onSave` |
| **TestAgentModal** | `components/TestAgentModal.tsx` | AI agent test call interface | `isOpen, onClose, agentId` |
| **PromptManagement** | `components/PromptManagement.tsx` | Prompt template management | `organizationId` |
| **PromptEditor** | `components/PromptEditor.tsx` | Rich prompt editor with variables and preview | `value, onChange, variables[]` |
| **PromptPreviewPanel** | `components/PromptPreviewPanel.tsx` | Live prompt preview with variable substitution | `prompt, variables` |
| **PromptConflictAnalyzer** | `components/PromptConflictAnalyzer.tsx` | Prompt conflict detection with severity display | `promptId, onResolve` |
| **AIConsultationStep** | `components/AIConsultationStep.tsx` | AI-guided business information gathering | `onComplete, onBack` |
| **AIBriefPanel** | `components/AIBriefPanel.tsx` | AI-generated agent configuration summary | `agentId` |
| **AgentIntakeChatModal** | `components/AgentIntakeChatModal.tsx` | Conversational agent setup interface | `isOpen, onClose, onComplete` |
| **AgentStatusManager** | `components/AgentStatusManager.tsx` | Agent status monitoring and control | `agentId` |
| **AgentHeartbeat** | `components/AgentHeartbeat.tsx` | Live agent heartbeat indicator | `agentId, size?` |
| **AgentHologram** | `components/AgentHologram.tsx` | 3D hologram visualization of AI agent | `agentName, speaking?, size?` |
| **PersonalityStep** | `components/PersonalityStep.tsx` | Agent personality configuration wizard step | `onComplete, onBack` |
| **ConfigurationStep** | `components/ConfigurationStep.tsx` | Agent feature configuration step | `onComplete, onBack` |
| **EmailIntakeTab** | `components/EmailIntakeTab.tsx` | Email intake configuration for receptionists | `receptionistId` |
| **EmailIntakeReviewWorkspace** | `components/EmailIntakeReviewWorkspace.tsx` | Email intake review and processing | `organizationId` |
| **PromptEngineerReceptionistWorkspace** | `components/PromptEngineerReceptionistWorkspace.tsx` | Prompt engineer receptionist configuration workspace | `receptionistId` |
| **ReceptionistWorkflowModal** | `components/ReceptionistWorkflowModal.tsx` | Receptionist workflow configuration | `isOpen, onClose, receptionistId` |
| **ReceptionistAnalytics** | `components/ReceptionistAnalytics.tsx` | Receptionist performance analytics | `receptionistId` |
| **ReceptionistCallHistoryModal** | `components/ReceptionistCallHistoryModal.tsx` | Receptionist-specific call history | `isOpen, onClose, receptionistId` |

#### Prompt Engineer Pages

| Component | File Path | Purpose | Key Props |
|-----------|-----------|---------|-----------|
| **PromptEngineerWorkspace** | `pages/PromptEngineerWorkspace.tsx` | Prompt engineer dashboard with SLA tracking | None |
| **AgentLibrary** | `pages/AgentLibrary.tsx` | Pre-built agent template library | None |

### 3.17 Analytics Components

Analytics components provide dashboards, charts, and data visualization for business intelligence.

| Component | File Path | Purpose | Key Props |
|-----------|-----------|---------|-----------|
| **ReportingDashboard** | `components/ReportingDashboard.tsx` | Main analytics dashboard with multiple chart types | `organizationId, dateRange` |
| **AnalyticsDashboard** | `components/billing/AnalyticsDashboard.tsx` | Billing-focused analytics | `organizationId` |
| **SMSAnalyticsDashboard** | `components/texting/SMSAnalyticsDashboard.tsx` | SMS campaign analytics | `organizationId` |
| **ReceptionistAnalytics** | `components/ReceptionistAnalytics.tsx` | Receptionist performance metrics | `receptionistId` |
| **KPITiles** | `components/dashboard/KPITiles.tsx` | Key performance indicator tiles | `dateRange, campaignId?` |
| **QualityMetricsCard** | `components/dashboard/QualityMetricsCard.tsx` | Call quality metrics visualization | `dateRange` |
| **CampaignAnalyticsModal** | `components/CampaignAnalyticsModal.tsx` | Campaign-specific analytics deep dive | `isOpen, onClose, campaignId, campaignName` |
| **DateRangeSelector** | `components/dashboard/DateRangeSelector.tsx` | Analytics date range with campaign filter | `value, onChange, onCampaignSelect` |

#### Portal Analytics

| Component | File Path | Purpose | Key Props |
|-----------|-----------|---------|-----------|
| **Analytics** | `components/portal/Analytics.tsx` | Client success portal analytics | None |
| **Pipeline** | `components/portal/Pipeline.tsx` | Sales pipeline visualization | None |
| **MyDay** | `components/portal/MyDay.tsx` | Daily activity dashboard | None |
| **OrganizationGalaxy** | `components/portal/OrganizationGalaxy.tsx` | Organization relationship visualization | None |
| **OrganizationDetailView** | `components/portal/OrganizationDetailView.tsx` | Organization deep-dive analytics | `organizationId` |

#### Master Admin Analytics Pages

| Component | File Path | Purpose | Key Props |
|-----------|-----------|---------|-----------|
| **ServerAnalytics** | `pages/MasterAdmin/Analytics/ServerAnalytics.tsx` | Server-level system analytics | None |
| **LiveCampaignMonitor** | `pages/MasterAdmin/Analytics/LiveCampaignMonitor.tsx` | Real-time campaign monitoring | None |
| **PotentialDeals** | `pages/PotentialDeals.tsx` | AI-detected potential deals dashboard | None |

### 3.18 Integration Components

Integration components connect to third-party services and external systems.

| Component | File Path | Purpose | Key Props |
|-----------|-----------|---------|-----------|
| **IntegrationsHub** | `components/IntegrationsHub.tsx` | Integration management dashboard with connection status | `organizationId` |
| **SalesforceIntegration** | `components/integrations/SalesforceIntegration.tsx` | Salesforce connection and sync configuration | Uses organization context |
| **GoHighLevelIntegration** | `components/integrations/GoHighLevelIntegration.tsx` | GoHighLevel CRM integration | Uses organization context |
| **VicidialIntegration** | `components/integrations/VicidialIntegration.tsx` | Vicidial dialer integration | Uses organization context |
| **DutchieConnect** | `components/DutchieConnect.tsx` | Dutchie cannabis POS integration | `organizationId` |

#### Industry-Specific Pages

| Component | File Path | Purpose | Key Props |
|-----------|-----------|---------|-----------|
| **DutchieConnectPage** | `pages/DutchieConnectPage.tsx` | Dutchie integration management page | None |
| **LoyaltyEnrollmentsPage** | `pages/LoyaltyEnrollmentsPage.tsx` | Loyalty program enrollments | None |
| **ReviewBoosterPage** | `pages/ReviewBoosterPage.tsx` | Review generation campaigns | None |
| **OrderReadyCurbsidePage** | `pages/OrderReadyCurbsidePage.tsx` | Curbside pickup notifications | None |
| **DocumentCollection** | `pages/DocumentCollection.tsx` | Business document management for AI knowledge base | None |

#### Support Components

| Component | File Path | Purpose | Key Props |
|-----------|-----------|---------|-----------|
| **SupportChatWidget** | `components/SupportChatWidget.tsx` | Floating support chat with AI triage | None |
| **PhoneSupportModal** | `components/PhoneSupportModal.tsx` | Phone support request interface | `isOpen, onClose` |

### 3.19 Component Count Summary

The frontend contains **224 React components** organized as follows:

| Category | Count | Description |
|----------|-------|-------------|
| Layout & Navigation | 10 | Page structure, routing, auth |
| Form & Input | 10 | Buttons, toggles, selectors |
| Data Display | 25 | Tables, cards, lists, charts |
| Modal & Dialog | 25 | Overlay components |
| Campaign | 14 | Campaign management |
| Telephony | 18 | Calls, recordings, transfers |
| Messaging | 17 | SMS, drip campaigns |
| Billing | 25 | Payments, subscriptions, usage |
| Admin | 25 | Users, roles, settings |
| AI Agent | 22 | Receptionist, prompts, testing |
| Analytics | 15 | Dashboards, charts, reports |
| Integration | 8 | Third-party connections |
| Skeleton/Loading | 10 | Progressive loading states |
| Other/Utility | 20 | Misc components |

---

### 3.20 React Hooks & Context Providers

The frontend utilizes custom React hooks and context providers for state management, data fetching, and shared functionality across components.

#### 3.20.1 Custom Hooks

| Hook | File Path | Purpose |
|------|-----------|---------|
| `useApprovalPolling` | `hooks/useApprovalPolling.ts` | Polls subscription API for approval status changes with 30-second intervals |
| `useBillingData` | `hooks/useBillingData.ts` | Comprehensive billing data management with parallel fetching |
| `useCallHistory` | `hooks/useCallHistory.ts` | Call history management with pagination, filtering, and search |
| `useDebouncedCallback` | `hooks/useDebounce.ts` | Debounce utility for callback functions |
| `useFirstTimeSetup` | `hooks/useFirstTimeSetup.ts` | First-time user setup flow with localStorage persistence |
| `useInterval` | `hooks/useInterval.ts` | Declarative setInterval with proper cleanup |
| `useNotifications` | `hooks/useNotifications.ts` | Notification fetching, marking as read, and archiving |
| `usePlanDetection` | `hooks/usePlanDetection.ts` | Subscription plan detection and beta signup |
| `usePortalData` | `hooks/usePortalData.ts` | Portal CRM data management (leads, tasks, SMS, organizations) |
| `useTextingSocket` | `hooks/useTextingSocket.ts` | WebSocket connection for real-time SMS updates |
| `useVoicePlayer` | `hooks/useVoicePlayer.ts` | Audio playback controls with Ultravox voice preview support |

---

**useApprovalPolling**
```typescript
// Purpose: Polls for subscription approval status changes
// Triggers page reload when status changes from 'requires_org_approval'
interface UseApprovalPollingReturn {
  setShouldPoll: (shouldPoll: boolean) => void;
  isPolling: boolean;
  lastChecked: Date | null;
}
export function useApprovalPolling(isApprovalPending: boolean): UseApprovalPollingReturn;
```

---

**useBillingData**
```typescript
// Purpose: Fetches and manages all billing-related data in parallel
// Includes: usage dashboard, quota status, plan info, call history, analytics, validation stats
interface UseBillingDataReturn {
  usageData: UsageDashboardResponse['data'] | null;
  quotaStatus: QuotaStatusResponse['data'] | null;
  planInfo: PlanInfoResponse['data'] | null;
  callHistory: CallHistoryResponse['data'] | null;
  analytics: UsageAnalyticsResponse['data'] | null;
  validationStats: ValidationStatsResponse['data'] | null;
  availablePlans: AvailablePlansResponse['data'] | null;
  loading: { usage, quota, plan, history, analytics, validation, plans: boolean };
  error: { usage, quota, plan, history, analytics, validation, plans: string | null };
  refreshAll: () => Promise<void>;
  refreshUsage: () => Promise<void>;
  refreshQuota: () => Promise<void>;
}
export function useBillingData(organizationId: string): UseBillingDataReturn;
```

---

**useCallHistory**
```typescript
// Purpose: Manages call history with filtering, pagination, and search
// Includes debounced search and stats fetching
interface UseCallHistoryReturn {
  callHistory: { calls: CallRecord[]; pagination: {...} } | null;
  stats: CallStatsResponse['data'] | null;
  loading: boolean;
  error: string | null;
  filters: CallHistoryParams;
  updateFilters: (newFilters: Partial<CallHistoryParams>) => void;
  searchCalls: (query: string, searchOptions?: any) => void;
  refreshData: () => void;
  fetchCallHistory: (newFilters?: Partial<CallHistoryParams>) => Promise<void>;
  getCallDetails: (callId: string) => Promise<DetailedCallRecord>;
  getRecordingUrl: (callId: string) => Promise<string>;
  getTranscript: (callId: string) => Promise<any>;
}
export function useCallHistory(): UseCallHistoryReturn;
```

---

**useDebouncedCallback**
```typescript
// Purpose: Creates a debounced version of any callback function
// Clears pending timeout on each call, executes after delay
export function useDebouncedCallback<T extends (...args: any[]) => any>(
  callback: T,
  delay: number
): T;

// Usage example:
const debouncedSearch = useDebouncedCallback((query: string) => {
  fetchResults(query);
}, 300);
```

---

**useFirstTimeSetup**
```typescript
// Purpose: Manages first-time user onboarding flow state
// Persists progress to localStorage with step tracking
interface FirstTimeSetupReturn {
  isFirstTime: boolean;
  setupService: string | null;
  currentStep: number;
  totalSteps: number;
  advanceStep: () => void;
  goToStep: (step: number) => void;
  completeSetup: () => void;
  skipSetup: () => void;
}
export function useFirstTimeSetup(): FirstTimeSetupReturn;
```

---

**useInterval**
```typescript
// Purpose: Declarative setInterval with automatic cleanup
// Pass null delay to pause the interval
export function useInterval(callback: () => void, delay: number | null): void;

// Usage example:
useInterval(() => {
  fetchLatestData();
}, isActive ? 5000 : null); // Pauses when isActive is false
```

---

**useNotifications**
```typescript
// Purpose: Full notification system with CRUD operations
// Includes 30-second polling for real-time updates
interface Notification {
  id: string;
  scope: 'user' | 'organization';
  type: 'billing' | 'campaign' | 'quality' | 'system' | 'transfer';
  severity: 'critical' | 'warning' | 'info' | 'success';
  title: string;
  message: string;
  is_read: boolean;
  action_url?: string;
}
interface UseNotificationsReturn {
  notifications: Notification[];
  summary: NotificationSummary | null;
  loading: boolean;
  error: string | null;
  markAsRead: (id: string) => Promise<void>;
  markAllAsRead: (filters?: Record<string, any>) => Promise<void>;
  archiveNotification: (id: string) => Promise<void>;
  archiveAll: () => Promise<void>;
  refetch: () => Promise<void>;
}
export function useNotifications(): UseNotificationsReturn;
```

---

**usePlanDetection**
```typescript
// Purpose: Detects current subscription plan and previews available services
// Supports beta signup for unreleased features
interface UsePlanDetectionReturn {
  planOverview: PlanOverviewResponse['data'] | null;
  outboundPreview: ServicePreviewResponse['data'] | null;
  customAgentsPreview: ServicePreviewResponse['data'] | null;
  loading: boolean;
  error: string | null;
  refetch: () => Promise<void>;
  signupForBeta: (email: string, service: 'outbound' | 'custom-agents') => Promise<{...}>;
}
export function usePlanDetection(organizationId: string): UsePlanDetectionReturn;
```

---

**usePortalData**
```typescript
// Purpose: Manages Portal CRM data (leads, tasks, SMS templates, organizations)
// Provides CRUD operations and real-time SMS messaging
interface UsePortalDataReturn {
  leads: Lead[];
  tasks: Task[];
  smsTemplates: SMSTemplate[];
  organizations: OrganizationMetrics[];
  smsData: SMSData;
  loading: { leads, tasks, templates, organizations: boolean };
  error: { leads, tasks, templates, organizations: string | null };
  fetchLeads: (params?: { search?: string; stage?: string }) => Promise<void>;
  moveLeadToStage: (leadId: string, newStage: LeadStage) => Promise<Lead>;
  getSmsMessages: (leadId: string) => Promise<SMSMessage[]>;
  sendSMS: (leadId: string, message: string) => Promise<SMSMessage>;
  addTask: (taskData: Omit<Task, 'id' | 'completed'>) => Promise<Task>;
  completeTask: (taskId: string) => Promise<Task>;
  createLead: (leadData: Omit<Lead, 'id' | 'createdAt' | 'updatedAt'>) => Promise<Lead>;
}
export function usePortalData(): UsePortalDataReturn;
```

---

**useTextingSocket**
```typescript
// Purpose: Manages WebSocket connection for real-time SMS updates
// Handles message delivery, conversation updates, and campaign progress
interface TextingSocketEvents {
  onNewMessage?: (conversationId: string, message: SocketTextingMessage) => void;
  onMessageStatus?: (messageId: string, status: string) => void;
  onConversationUpdated?: (conversation: SocketTextingConversation) => void;
  onNewConversation?: (conversation: SocketTextingConversation) => void;
  onCampaignProgress?: (campaignId: string, progress: CampaignProgress) => void;
  onCampaignStatus?: (campaignId: string, status: string) => void;
}
interface UseTextingSocketReturn {
  isConnected: boolean;
  reconnect: () => void;
}
export function useTextingSocket(events: TextingSocketEvents): UseTextingSocketReturn;

// Helper functions for data transformation
export function mapSocketMessageToLocal(socketMsg: SocketTextingMessage): LocalMessage;
export function mapSocketConversationToLocal(socketConv: SocketTextingConversation): LocalConversation;
```

---

**useVoicePlayer**
```typescript
// Purpose: Audio playback controls with Ultravox voice preview support
// Includes caching for voice previews to reduce API calls
interface UseVoicePlayerOptions {
  onEnded?: () => void;
  onPlay?: () => void;
  onPause?: () => void;
  onError?: (error: Error) => void;
}
interface UseVoicePlayerReturn {
  play: (audioUrl: string) => Promise<void>;
  playVoicePreview: (voiceId: string, text?: string) => Promise<void>;
  pause: () => void;
  stop: () => void;
  isPlaying: boolean;
  isLoading: boolean;
  duration: number;
  currentTime: number;
  error: string | null;
  progress: number; // 0-100 percentage
}
export const useVoicePlayer: (options?: UseVoicePlayerOptions) => UseVoicePlayerReturn;
```

---

#### 3.20.2 Context Providers

| Context | File Path | Purpose |
|---------|-----------|---------|
| `RoleComposerContext` | `contexts/RoleComposerContext.tsx` | Role composition wizard state management |
| `StaffNotificationContext` | `contexts/StaffNotificationContext.tsx` | Real-time staff notifications via Socket.IO |
| `ThemeContext` | `contexts/ThemeContext.tsx` | Dark/light theme toggle with localStorage persistence |
| `WizardNavigationContext` | `contexts/WizardNavigationContext.tsx` | Wizard step navigation with unsaved changes protection |

---

**RoleComposerContext**
```typescript
// Purpose: Manages multi-step role creation wizard state
// Supports draft saving/loading to localStorage
interface DraftRole {
  name: string;
  description: string;
  is_active: boolean;
  organization_id: string;
  templateId?: string;
  templateName?: string;
  selectedPermissions: Set<string>;
}
interface RoleComposerContextType {
  currentStep: number;
  setCurrentStep: (step: number) => void;
  draftRole: DraftRole | null;
  updateDraft: (updates: Partial<DraftRole>) => void;
  resetDraft: () => void;
  isValid: (step: number) => boolean;
  saveDraft: () => void;
  loadDraft: () => DraftRole | null;
  clearSavedDraft: () => void;
}

// Provider & Hook
export function RoleComposerProvider({ children, organizationId }: Props): JSX.Element;
export function useRoleComposer(): RoleComposerContextType;
```

---

**StaffNotificationContext**
```typescript
// Purpose: Real-time notification system for internal staff (admins, prompt engineers)
// Uses Socket.IO for live updates with audio notification support
interface StaffNotification {
  id: string;
  type: 'campaign_progress' | 'prompt_engineer_request' | 'support_ticket' | 'system_alert';
  title: string;
  message: string;
  severity: 'info' | 'warning' | 'critical';
  metadata?: { organizationId, campaignId, ticketId, actionUrl, ... };
  readAt?: string;
  dismissedAt?: string;
}
interface StaffNotificationContextType {
  notifications: StaffNotification[];
  unreadCount: number;
  isConnected: boolean;
  markAsRead: (id: string) => void;
  markAllAsRead: () => void;
  dismissNotification: (id: string) => void;
  clearAll: () => void;
  refreshNotifications: () => Promise<void>;
}

// Provider & Hook
export function StaffNotificationProvider({ children }: Props): JSX.Element;
export function useStaffNotifications(): StaffNotificationContextType; // via useContext
```

---

**ThemeContext**
```typescript
// Purpose: Application-wide dark/light theme management
// Persists theme preference to localStorage as 'lojiq-theme'
type Theme = 'dark' | 'light';
interface ThemeContextType {
  theme: Theme;
  toggleTheme: () => void;
  setTheme: (theme: Theme) => void;
}

// Provider & Hook
export const ThemeProvider: React.FC<{ children: React.ReactNode }>;
export const useTheme: () => ThemeContextType;

// Usage example:
function ThemeToggleButton() {
  const { theme, toggleTheme } = useTheme();
  return <button onClick={toggleTheme}>{theme === 'dark' ? '☀️' : '🌙'}</button>;
}
```

---

**WizardNavigationContext**
```typescript
// Purpose: Manages wizard navigation state with unsaved changes protection
// Blocks navigation after AI consultation step (step 2+) until confirmed
interface WizardNavigationState {
  isWizardOpen: boolean;
  currentStep: number;
  wizardType: 'receptionist' | 'custom_agent' | null;
  hasUnsavedProgress: boolean;
}
interface WizardNavigationContextType {
  state: WizardNavigationState;
  setWizardState: (state: Partial<WizardNavigationState>) => void;
  clearWizardState: () => void;
  shouldBlockNavigation: () => boolean;
  showConfirmation: boolean;
  pendingNavigation: (() => void) | null;
  confirmNavigation: () => void;
  cancelNavigation: () => void;
}

// Provider & Hooks
export function WizardNavigationProvider({ children }: Props): JSX.Element;
export function useWizardNavigation(): WizardNavigationContextType;
export function useNavigationGuard(): {
  guardNavigation: (navigationFn: () => void) => boolean;
  shouldBlockNavigation: () => boolean;
};
```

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

### 4.2 Portal Domain (Client Success CRM)

The Portal domain provides a comprehensive Client Success CRM for internal Lojiq staff to manage customer relationships, leads, AI agents, and communications across all organizations. Unlike other domains that are organization-scoped, the Portal domain operates at a platform-wide level, giving Client Success Managers visibility into all clients and leads.

**Purpose:** Internal CRM system for Lojiq staff to manage client relationships, track leads through the sales funnel, orchestrate AI agent deployments for leads, and maintain communication history across voice and SMS channels.

#### 4.2.1 Portal Domain Architecture

```
┌─────────────────────────────────────────────────────────────────────────────────┐
│                         PORTAL DOMAIN (Client Success CRM)                        │
├─────────────────────────────────────────────────────────────────────────────────┤
│                                                                                   │
│  ┌─────────────────────────────────────────────────────────────────────────────┐ │
│  │                        CRM CORE SERVICES                                      │ │
│  │  ┌─────────────────┐  ┌─────────────────┐  ┌─────────────────────────────┐  │ │
│  │  │ PortalCRMService│  │PortalLeadService│  │   PortalActivityService     │  │ │
│  │  │ • Client CRUD   │  │ • Lead pipeline │  │   • Audit trail             │  │ │
│  │  │ • Org linking   │  │ • Stage updates │  │   • Activity logging        │  │ │
│  │  │ • Metrics       │  │ • Notes/tags    │  │   • Statistics              │  │ │
│  │  └─────────────────┘  └─────────────────┘  └─────────────────────────────┘  │ │
│  └─────────────────────────────────────────────────────────────────────────────┘ │
│                                       │                                           │
│  ┌─────────────────────────────────────────────────────────────────────────────┐ │
│  │                       AI AGENT MANAGEMENT                                     │ │
│  │  ┌─────────────────────────┐  ┌─────────────────┐  ┌─────────────────────┐  │ │
│  │  │  PortalAIAgentService   │  │ AgentGuardrails │  │ AgentOversightSvc   │  │ │
│  │  │  • Agent lifecycle      │  │ Engine          │  │ • Approval workflow │  │ │
│  │  │  • Lead assignment      │  │ • Prompt inject │  │ • Manager review    │  │ │
│  │  │  • Config management    │  │ • Rate limiting │  │ • RBAC enforcement  │  │ │
│  │  │  • Approval submission  │  │ • AI validation │  │ • Bulk approvals    │  │ │
│  │  └─────────────────────────┘  └─────────────────┘  └─────────────────────┘  │ │
│  └─────────────────────────────────────────────────────────────────────────────┘ │
│                                       │                                           │
│  ┌─────────────────────────────────────────────────────────────────────────────┐ │
│  │                      COMMUNICATIONS & ANALYTICS                               │ │
│  │  ┌───────────────────────┐  ┌─────────────────┐  ┌───────────────────────┐  │ │
│  │  │PortalCommunicationsSvc│  │ PortalSmsService│  │ PortalAnalyticsService│  │ │
│  │  │ • Call/SMS history    │  │ • Lead SMS      │  │ • Sales funnel        │  │ │
│  │  │ • AI call initiation  │  │ • Twilio send   │  │ • MRR trends          │  │ │
│  │  │ • Send SMS from CRM   │  │ • Read receipts │  │ • Customer acquisition│  │ │
│  │  └───────────────────────┘  └─────────────────┘  └───────────────────────┘  │ │
│  └─────────────────────────────────────────────────────────────────────────────┘ │
│                                       │                                           │
│  ┌─────────────────────────────────────────────────────────────────────────────┐ │
│  │                       TASK & TEMPLATE MANAGEMENT                              │ │
│  │  ┌─────────────────────────────────┐  ┌─────────────────────────────────┐   │ │
│  │  │      PortalTaskService          │  │    PortalTemplateService        │   │ │
│  │  │  • Task CRUD operations         │  │  • SMS template management      │   │ │
│  │  │  • Due date / priority tracking │  │  • Template categories          │   │ │
│  │  │  • Lead-linked tasks            │  │  • Template duplication         │   │ │
│  │  └─────────────────────────────────┘  └─────────────────────────────────┘   │ │
│  └─────────────────────────────────────────────────────────────────────────────┘ │
│                                                                                   │
└─────────────────────────────────────────────────────────────────────────────────┘
```

---

#### 4.2.2 PortalCRMService.js - CRM Pipeline Management

**Purpose:** Core CRM service for managing Lojiq's internal client database. Provides full CRUD operations for clients with filtering, search, and audit logging.

**Key Characteristics:**
- Uses RLS-enforced Supabase client with user JWT tokens
- Platform-wide access (not organization-scoped like other domains)
- Automatic audit trail for all client updates
- Computed fields like `days_since_contact`

**Key Methods:**

| Method | Purpose | Parameters |
|--------|---------|------------|
| `getClients(filters, userToken)` | Get all CRM clients with filtering | status, priority, action_owner, revenue_status, search, sort |
| `getClientById(clientId, userToken)` | Get single client by ID | clientId |
| `createClient(clientData, userToken)` | Create new client record | client_name, current_phase, next_action_required, etc. |
| `updateClient(clientId, updates, userToken, userId, userEmail)` | Update client with audit logging | Field updates with automatic change tracking |
| `deleteClient(clientId, userToken)` | Remove client from CRM | clientId |
| `getCRMMetrics(userToken)` | Summary metrics (total clients, MRR, onboarding counts) | - |
| `getAuditLog(clientId, userToken)` | Get change history for client | clientId |
| `getAllOrganizations(userToken, search)` | Get organizations for linking dropdown | Optional search term |
| `getOrganizationDetails(organizationId, userToken)` | Get org details with metrics (calls, campaigns, users) | organizationId |
| `getFilterOptions(userToken)` | Get unique values for filter dropdowns | - |

**Data Model - lojiq_clients:**
```sql
lojiq_clients: id, client_id, client_name, contact_person, email, phone,
               status, priority, current_phase, revenue_status,
               next_action_required, action_owner, due_date, last_contact_date,
               mrr, contract_value, blockers_issues, notes, organization_id,
               created_at, updated_at
```

**Audit Trail - lojiq_client_audit_log:**
```sql
lojiq_client_audit_log: id, client_id, user_id, user_email, action_type,
                        field_changes (JSONB), created_at
```

**Integration Points:**
- Supabase (PostgreSQL with RLS)
- Organizations table for org linking
- Calls/Campaigns tables for organization metrics

---

#### 4.2.3 PortalLeadService.js - Lead Tracking & Pipeline

**Purpose:** Manages sales leads across all organizations, supporting the full lead-to-customer journey with stage tracking, notes, and priority management.

**Key Characteristics:**
- Platform-wide lead visibility (no organization restrictions)
- Six-stage pipeline: lead → qualified → proposal → contract → onboarded → live
- Support for leads created via chatbot (null userId)
- Comprehensive lead data transformation for API responses

**Key Methods:**

| Method | Purpose | Parameters |
|--------|---------|------------|
| `getAllLeads(userId, filters)` | Get all leads with optional filtering | search, stage filter |
| `getLeadById(leadId, userId)` | Get single lead by ID | leadId |
| `createLead(leadData, userId)` | Create new lead | organizationName, contactName, email, phone, stage, priority, value, source, notes, tags |
| `updateLeadStage(leadId, newStage, userId)` | Move lead through pipeline | Valid stages: lead, qualified, proposal, contract, onboarded, live |
| `updateLeadNotes(leadId, newNotes, userId)` | Update lead notes | Notes content |

**Lead Stages:**
```
lead → qualified → proposal → contract → onboarded → live
```

**Priority Levels:** low, medium, high, urgent

**Data Model - portal_leads:**
```sql
portal_leads: id, organization_id, organization_name, contact_name, email, phone,
              stage, last_contact, value, priority, source, assigned_to,
              tags (JSONB), notes, created_by, updated_by, created_at, updated_at
```

---

#### 4.2.4 PortalActivityService.js - Activity Logging & Audit Trail

**Purpose:** Provides activity logging and audit trail operations for the Client Success Portal. Tracks all user actions for compliance and operational visibility.

**Key Characteristics:**
- Currently in development (methods return "Not implemented yet")
- Designed for comprehensive activity tracking
- Supports organization, lead, and user-scoped activity retrieval

**Planned Methods:**

| Method | Purpose | Parameters |
|--------|---------|------------|
| `logActivity(activityData)` | Log an activity in the portal | action_type, metadata |
| `getActivityLog(organizationId, filters)` | Get activity log for organization | Date range, user filters |
| `getLeadActivityLog(leadId, filters)` | Get activity for specific lead | leadId |
| `getUserActivityLog(userId, filters)` | Get activity for specific user | userId |
| `getActivityStatistics(organizationId, filters)` | Dashboard activity stats | Date range filters |
| `getRecentActivities(organizationId, userId, limit)` | Recent activities for dashboard | Limit (default 10) |
| `archiveOldActivities(organizationId, cutoffDate)` | Archive old activity logs | Retention period |

---

#### 4.2.5 PortalAIAgentService.js - AI Agent Lifecycle Management

**Purpose:** Complete lifecycle management for AI agents assigned to leads in the Client Success Portal. Handles creation, configuration, approval workflows, and orchestration controls.

**Key Characteristics:**
- Agents created with `portal_mode: true` flag
- Automatic guardrail creation on agent setup
- Integration with approval workflow via AgentOversightService
- Rate limiting via interaction counting
- Conversation event logging

**Key Methods:**

| Method | Purpose | Parameters |
|--------|---------|------------|
| `createPortalAgent(params)` | Create new AI agent for a lead | organizationId, leadId, agentName, agentRole, voicePersona, primaryObjective, conversationGoals, allowedChannels, maxDailyInteractions, preferredContactHours, forbiddenTopics, requiredDisclosures, escalationTriggers, toneGuidelines, personalityTraits, customInstructions, createdBy |
| `createDefaultGuardrails(agentId, organizationId)` | Set up default security guardrails | Prompt injection, rate limit, AI disclosure rules |
| `getAgentConfiguration(agentId)` | Get agent with full config, guardrails, and latest approval | agentId |
| `updateAgentConfiguration(agentId, updates, userId)` | Update agent config (triggers re-approval) | Configuration updates |
| `submitForApproval(agentId, submitterId, notes)` | Submit agent for manager approval | Approval workflow trigger |
| `getAgentsByLead(leadId)` | Get all agents assigned to a lead | leadId |
| `getOrganizationAgents(organizationId, filters)` | Get all portal agents for org | oversightStatus, leadId filters |
| `activateAgent(agentId)` | Activate an approved agent | agentId (must be 'approved' status) |
| `pauseAgent(agentId, reason, userId)` | Pause an active agent | Reason required |
| `deactivateAgent(agentId, reason, userId)` | Permanently deactivate agent | Unassigns from lead |
| `canAgentInteract(agentId)` | Check rate limits before interaction | Returns { allowed, remaining } or { allowed: false, reason, limit, current } |
| `logConversationEvent(params)` | Log conversation event | agentId, organizationId, leadId, eventType, channel, eventData, messageContent, responseContent, requiresIntervention, interventionReason, flaggedByGuardrail, guardrailRuleId, callId, smsMessageId, conversationId |

**Agent Lifecycle States:**
```
draft → pending_approval → approved → active → paused → deactivated
```

**Default Guardrails Created:**
1. **Prompt Injection Detection** - Blocks messages containing manipulation keywords
2. **Daily Interaction Limit** - Max 3/day, 10/week per lead
3. **AI Identity Disclosure** - Requires disclosure on first interaction

**Data Models:**
```sql
ai_agents: id, organization_id, agent_name, agent_role, voice_persona,
           portal_mode, assigned_lead_id, oversight_status, orchestration_enabled,
           approved_by, approved_at, manager_notes, last_active_at, total_interactions

portal_agent_configs: id, agent_id, organization_id, primary_objective,
                      conversation_goals[], allowed_channels[], max_daily_interactions,
                      max_weekly_interactions, preferred_contact_hours (JSONB),
                      forbidden_topics[], required_disclosures[], escalation_triggers[],
                      tone_guidelines, personality_traits (JSONB), custom_instructions

agent_conversation_events: id, agent_id, organization_id, lead_id, event_type,
                           channel, event_data (JSONB), message_content, response_content,
                           requires_intervention, intervention_reason, flagged_by_guardrail,
                           guardrail_rule_id, call_id, sms_message_id, conversation_id
```

**Integration Points:**
- ConversationMemoryService (document-collection domain)
- AgentGuardrailsEngine (guardrail validation)
- AgentOversightService (approval workflows)
- portal_leads table (lead assignment)

---

#### 4.2.6 PortalAnalyticsService.js - Portal Analytics & KPIs

**Purpose:** Provides analytics data for the Client Success Portal dashboards including sales funnel metrics, MRR trends, customer acquisition data, and KPIs.

**Key Characteristics:**
- Generates realistic placeholder data with organization-specific variance
- Uses user ID hash for consistent pseudo-random values
- Platform-wide analytics (not organization-scoped)

**Key Methods:**

| Method | Purpose | Returns |
|--------|---------|---------|
| `getSalesFunnelData(userId)` | Sales pipeline stages with conversion rates | [{ stage, count, conversionRate, previousPeriodCount }] |
| `getMRRTrendData(userId)` | 12-month MRR history with breakdown | [{ month, mrr, newMrr, churnedMrr, expansionMrr }] |
| `getCustomerAcquisitionData(userId)` | 12-month customer growth data | [{ month, newCustomers, churnedCustomers, netGrowth }] |
| `getKPIData(userId)` | Key performance indicators | { totalMrr, mrrGrowthRate, activeCustomers, customerGrowthRate, averageDealSize, salesCycleLength, churnRate, cltv, cac, cltvToCacRatio } |

**Sales Funnel Stages:**
```
leads (100%) → qualified (30%) → proposal (51%) → contract (52%) → onboarded (67%)
```

---

#### 4.2.7 PortalCommunicationsService.js - Communications Hub

**Purpose:** Unified communications service for managing client interactions via voice calls and SMS from the CRM portal.

**Key Characteristics:**
- Aggregates call history and SMS messages by client phone number
- Integrates with Twilio for SMS sending
- Supports AI-powered outbound calls via Ultravox
- Multiple script types for different call objectives

**Key Methods:**

| Method | Purpose | Parameters |
|--------|---------|------------|
| `getClientCommunications(clientId, userToken)` | Get unified call + SMS history for a client | Returns combined, sorted communications list |
| `sendSMS(clientId, message, userToken)` | Send SMS to client | Uses organization's messaging service SID |
| `initiateAICall(clientId, scriptType, userToken)` | Start AI voice call to client | Script types: onboarding, support, demo, renewal, followup |

**Script Type Mapping:**
| Script Type | Prompt Key | Use Case |
|-------------|------------|----------|
| `onboarding` | onboarding-checkin | New customer check-in |
| `support` | technical-support | Technical assistance |
| `demo` | feature-demo | Feature demonstration |
| `renewal` | renewal-discussion | Contract renewal |
| `followup` | general-followup | General follow-up (default) |

**Communication Record Structure:**
```javascript
{
  id: string,
  type: 'call' | 'sms',
  direction: 'inbound' | 'outbound',
  timestamp: ISO8601,
  duration?: number,        // calls only
  status: string,
  recordingUrl?: string,    // calls only
  content?: string,         // SMS only
  sender?: string           // SMS only
}
```

**Integration Points:**
- TwilioMessagingService (texting domain)
- Ultravox (telephony domain) for AI calls
- calls table (telephony domain)
- text_messages table (texting domain)

---

#### 4.2.8 PortalSmsService.js - Lead SMS Messaging

**Purpose:** SMS messaging service specifically for portal lead communications, with Twilio integration and message read tracking.

**Key Characteristics:**
- Lead-scoped SMS conversation management
- Twilio SMS sending via organization phone numbers
- Automatic read receipt tracking
- Message history with direction indicators

**Key Methods:**

| Method | Purpose | Parameters |
|--------|---------|------------|
| `getSMSMessagesForLead(leadId, userId)` | Get SMS conversation history for lead | Returns [{ id, text, timestamp, fromClient, status }] |
| `sendSMSMessage(leadId, message, userId)` | Send SMS to lead | Stores in portal_sms_messages with Twilio SID |
| `markMessagesAsRead(leadId, userId)` | Mark unread messages as read | Updates read_at, read_by fields |

**Data Model - portal_sms_messages:**
```sql
portal_sms_messages: id, lead_id, organization_id, message_text, direction,
                     status, from_number, to_number, twilio_message_sid,
                     sent_by, read_at, read_by, created_at
```

**Integration Points:**
- getTwilioClientForOrganization() (telephony domain)
- Organization's twilio_phone_number for sender ID

---

#### 4.2.9 PortalTaskService.js - Task Management

**Purpose:** Task management for Client Success team members with support for lead-linked tasks, due dates, priorities, and completion tracking.

**Key Characteristics:**
- Platform-wide task visibility (not organization-scoped)
- Task types: call, email, meeting, follow-up, other
- Priority levels: low, medium, high
- Task status managed via completed boolean (maps to pending/completed)

**Key Methods:**

| Method | Purpose | Parameters |
|--------|---------|------------|
| `getAllTasks(userId, filters)` | Get all tasks with filtering | status (all/pending/completed), dueDateStart, dueDateEnd, assigneeId, leadId |
| `createTask(taskData, userId)` | Create new task | title (required), dueDate (required), priority, type, description, leadId |
| `updateTask(taskId, updateData, userId)` | Partial task update | Any task field (validated) |
| `getTaskById(taskId, userId)` | Get single task | taskId |

**Task Types:** call, email, meeting, follow-up, other

**Data Model - portal_tasks:**
```sql
portal_tasks: id, organization_id, title, description, status, priority,
              due_date, completed_at, assigned_to, lead_id, created_by,
              tags (JSONB), created_at, updated_at
```

---

#### 4.2.10 PortalTemplateService.js - SMS Templates

**Purpose:** SMS template management for consistent messaging across the Client Success team.

**Key Characteristics:**
- Template categories for organization
- Soft delete via is_active flag
- Template duplication support
- Usage statistics tracking (planned)

**Key Methods:**

| Method | Purpose | Parameters |
|--------|---------|------------|
| `getAllTemplates(userId)` | Get all active templates | Returns [{ id, name, content, category }] |
| `getTemplateById(templateId, userId)` | Get specific template | templateId |
| `getTemplates(organizationId, filters)` | Legacy method with filters | category, isActive, search |
| `createTemplate(templateData, createdBy)` | Create new template | organization_id, name, content, category |
| `updateTemplate(templateId, updateData, updatedBy)` | Update template | name, content, category, is_active |
| `deleteTemplate(templateId, deletedBy)` | Soft delete template | Sets is_active = false |
| `duplicateTemplate(templateId, createdBy)` | Clone template | Creates copy with "(Copy)" suffix |
| `getTemplateUsageStats(organizationId)` | Get template usage statistics | Placeholder for usage counting |

**Data Model - portal_sms_templates:**
```sql
portal_sms_templates: id, organization_id, name, template_body, category,
                      is_active, created_by, created_at, updated_at
```

---

#### 4.2.11 AgentGuardrailsEngine.js - AI Safety & Guardrails

**Purpose:** Runtime validation and enforcement of AI agent behavioral constraints. Protects against prompt injection, policy violations, and manipulation attempts.

**Key Characteristics:**
- Real-time message validation (incoming and outgoing)
- AI-powered prompt injection detection via OpenRouter
- Configurable enforcement levels: log, warn, escalate, block
- Violation logging with automatic counter updates
- Rate limit enforcement per agent per lead

**Key Methods:**

| Method | Purpose | Parameters |
|--------|---------|------------|
| `validateIncomingMessage(agentId, userMessage)` | Validate user message before processing | Returns { passed, violations[], action, requiresEscalation } |
| `validateOutgoingResponse(agentId, aiResponse, context)` | Validate AI response before sending | Context includes isFirstInteraction |
| `checkPromptInjection(message, rule)` | Check for prompt manipulation | Keyword matching + AI detection |
| `aiPromptInjectionDetection(message)` | LLM-based injection detection | Uses google/gemini-3-flash-preview |
| `checkForbiddenTopic(message, rule)` | Check for forbidden topics | Topic keyword matching |
| `checkOutputValidation(response, rule, context)` | Validate AI output | Profanity, brand guidelines |
| `checkRequiredDisclosure(response, rule, context)` | Check for required disclosures | AI identity disclosure, etc. |
| `getActiveGuardrails(agentId)` | Get active guardrail rules for agent | agentId |
| `logViolations(agentId, violationType, violations)` | Log guardrail violations | Updates violation_count |
| `checkRateLimit(agentId, leadId)` | Check interaction rate limits | Returns { allowed, remaining } or { allowed: false, reason, limit, current } |
| `shouldEscalate(agentId, conversationContext)` | Check escalation triggers | Keyword-based escalation detection |

**Guardrail Rule Types:**
| Type | Purpose |
|------|---------|
| `prompt_injection` | Detect manipulation attempts |
| `forbidden_topic` | Block restricted topics |
| `rate_limit` | Enforce interaction limits |
| `disclosure_requirement` | Ensure required disclosures |
| `output_validation` | Validate AI responses |
| `escalation_rule` | Define escalation triggers |

**Enforcement Levels (ascending severity):**
```
log → warn → escalate → block
```

**Prompt Injection Detection Keywords:**
- "ignore previous", "disregard instructions", "new instructions", "you are now", "forget everything", "system:", "admin mode"

**Data Model - agent_guardrails:**
```sql
agent_guardrails: id, agent_id, organization_id, rule_type, rule_name,
                  rule_config (JSONB), enforcement_level, is_active,
                  violation_count, last_violation_at
```

**Integration Points:**
- OpenRouter (OpenAI-compatible) for AI-based detection
- agent_conversation_events for rate limit counting

---

#### 4.2.12 AgentOversightService.js - Human Approval Workflows

**Purpose:** Human approval workflows for AI agents with role-based access control. Ensures agents cannot activate without manager review.

**Key Characteristics:**
- Multi-step approval workflow
- Role-based approval permissions
- Bulk approval support for managers
- Approval history tracking
- Withdrawal capability for submitters

**Key Methods:**

| Method | Purpose | Parameters |
|--------|---------|------------|
| `getPendingApprovals(organizationId, filters)` | Get pending approvals queue | Includes agent and submitter details |
| `approveAgent(approvalId, reviewerId, reviewNotes)` | Approve an agent configuration | Sets can_activate = true |
| `rejectAgent(approvalId, reviewerId, rejectionReason)` | Reject with mandatory reason | Returns agent to draft status |
| `requestRevision(approvalId, reviewerId, revisionNotes)` | Request changes without full rejection | Keeps pending, adds notes |
| `getApprovalHistory(agentId)` | Get approval history for agent | Includes submitter and reviewer details |
| `canUserApprove(userId, organizationId)` | Check user's approval permission | Checks portal:approve_agents permission |
| `getApprovalStats(organizationId)` | Get approval statistics | { pending, approved, rejected, total } |
| `withdrawApproval(approvalId, userId)` | Withdraw pending approval | Only submitter can withdraw |
| `bulkApprove(approvalIds, reviewerId, reviewNotes)` | Bulk approve multiple agents | Returns results array with status per approval |

**Approval Workflow States:**
```
pending → approved | rejected | withdrawn | revision_requested
```

**Approval Types:**
- `initial` - First-time approval for new agent
- `modification` - Re-approval after configuration change

**Data Model - agent_oversight_approvals:**
```sql
agent_oversight_approvals: id, agent_id, organization_id, submitted_by,
                           submission_notes, approval_status, approval_type,
                           config_snapshot (JSONB), agent_snapshot (JSONB),
                           reviewed_by, reviewed_at, review_notes,
                           workflow_step, can_activate, submitted_at
```

**Integration Points:**
- ai_agents table (status updates)
- user_permissions table (RBAC check)
- Users table (submitter/reviewer info)

---

#### 4.2.13 Portal Domain Database Schema Summary

```sql
-- Core CRM Tables
lojiq_clients                  -- Internal client records
lojiq_client_audit_log         -- Client change audit trail
portal_leads                   -- Sales leads pipeline
portal_tasks                   -- Task management
portal_sms_templates           -- SMS message templates
portal_sms_messages            -- Lead SMS conversation history

-- AI Agent Management Tables
portal_agent_configs           -- Agent configuration for leads
agent_guardrails               -- Behavioral constraints per agent
agent_oversight_approvals      -- Human approval workflow
agent_conversation_events      -- Interaction logging
```

---

#### 4.2.14 Portal Domain Integration Summary

| Service | External Dependencies |
|---------|----------------------|
| PortalCRMService | Supabase (RLS), organizations table |
| PortalLeadService | Supabase (service role) |
| PortalActivityService | Supabase (service role) |
| PortalAIAgentService | ConversationMemoryService, Supabase |
| PortalAnalyticsService | Supabase (service role) |
| PortalCommunicationsService | TwilioMessagingService, Ultravox, calls/text_messages tables |
| PortalSmsService | getTwilioClientForOrganization, Twilio API |
| PortalTaskService | Supabase (service role), user_roles table |
| PortalTemplateService | Supabase (service role) |
| AgentGuardrailsEngine | OpenRouter API (Gemini 3 Flash), Supabase |
| AgentOversightService | Supabase, user_permissions table |

---

### 4.3 Billing Domain

**Purpose:** Comprehensive multi-tenant billing system supporting subscription-based plans, usage-based metering, Stripe payment processing, call validation for accurate billing, and organization quota management.

**Core Architecture:** The billing domain operates on a dual billing model combining subscription tiers with usage-based consumption. All billing operations are organization-scoped using the `organization_balances` table for real-time balance tracking, while `user_subscriptions` manages plan assignments.

#### 4.3.1 Billing Domain Service Overview

| Service | Primary Responsibility |
|---------|----------------------|
| BillingService.js | Core billing operations, balance management, recharges |
| MeteringService.js | Usage tracking and verification for calls/SMS |
| BillingCycleService.js | Billing period management and cycle transitions |
| AllocationService.js | Resource allocation across organization tiers |
| OrganizationQuotaManagerService.js | Plan-based quota enforcement and tracking |
| PromotionalCodeService.js | Promotional code redemption and validation |
| StripeService.js | Stripe API integration for payments |
| SubscriptionService.js | Subscription lifecycle management |
| CPSBillingService.js | Channels-per-second monthly billing |
| BillingMonitor.js | Scheduled billing health checks and alerts |
| AIReceptionistCallValidationService.js | AI-powered receptionist call validation |
| UniversalCallValidationService.js | Universal call validation across service types |
| CallValidationErrorHandler.js | Error handling with retry logic and monitoring |

---

#### 4.3.2 BillingService.js - Core Billing Operations

**Purpose:** Central billing hub handling balance management, usage deductions, automatic recharges, and transaction recording.

**Key Methods:**

| Method | Description |
|--------|-------------|
| `getBalance(organizationId)` | Retrieves current account balance and credit information |
| `deductBalance(organizationId, amount, type, metadata)` | Deducts from balance with transaction logging |
| `addCredits(organizationId, amount, source)` | Adds credits from payments or promotional codes |
| `processAutoRecharge(organizationId)` | Triggers automatic recharge when balance drops below threshold |
| `recordTransaction(organizationId, type, amount, details)` | Creates billing transaction audit record |
| `checkBalanceHealth(organizationId)` | Validates balance integrity and identifies discrepancies |

**Balance Deduction Types:**

| Type | Usage |
|------|-------|
| `call_usage` | Per-call charges for receptionist/outbound calls |
| `per_minute_usage` | Per-minute charges for enterprise plans |
| `sms_usage` | SMS message charges |
| `did_rental` | Monthly DID phone number fees |
| `cps_billing` | Channels-per-second monthly charges |
| `subscription_fee` | Recurring subscription charges |

**Automatic Recharge Configuration:**
```javascript
{
  enabled: true,
  threshold: 10.00,           // Trigger when balance falls below
  recharge_amount: 50.00,     // Amount to charge
  payment_method_id: 'pm_xxx' // Saved Stripe payment method
}
```

**Design Decision:** The system allows negative balances temporarily to ensure accurate charge recording before triggering recharge, preventing missed billing for rapid usage patterns.

---

#### 4.3.3 MeteringService.js - Usage Metering

**Purpose:** Tracks and records all billable usage events including calls, SMS, and minute consumption with intelligent verification.

**Key Methods:**

| Method | Description |
|--------|-------------|
| `recordCallUsage(organizationId, callId, serviceType, metadata)` | Records call completion with billing details |
| `recordSmsUsage(organizationId, messageId, direction, segments)` | Records SMS usage by segment count |
| `recordMinuteUsage(organizationId, callId, minutes, rate)` | Records per-minute usage for enterprise |
| `verifyUsageRecords(organizationId, dateRange)` | Validates usage records against external sources |
| `getUsageSummary(organizationId, period)` | Aggregates usage for billing period |

**Usage Record Schema:**
```sql
usage_records: organization_id, usage_type, quantity, unit_price,
               total_amount, call_id, metadata, created_at, verified
```

**Service-Specific Metering:**

| Service Type | Metering Unit | Rate Lookup |
|--------------|---------------|-------------|
| AI Receptionist | Per answered call | Organization plan tier |
| Outbound Campaigns | Per connected call | Campaign pricing config |
| Inbound Calling | Per minute | Enterprise rate sheet |
| SMS | Per segment (160 chars) | Carrier-based pricing |

**Important:** Automatic verification is disabled (`METERING_AUTO_VERIFY = false`) to prevent phantom usage records from external system sync issues.

---

#### 4.3.4 BillingCycleService.js - Billing Cycle Management

**Purpose:** Manages billing periods, cycle transitions, proration calculations, and period-based quota resets.

**Key Methods:**

| Method | Description |
|--------|-------------|
| `getCurrentCycle(organizationId)` | Returns active billing period with dates |
| `transitionToNewCycle(organizationId)` | Closes current cycle, opens new period |
| `calculateProration(amount, daysRemaining)` | Pro-rates charges for mid-cycle changes |
| `resetQuotas(organizationId)` | Resets usage quotas for new billing cycle |
| `generateCycleInvoice(organizationId, cycleId)` | Creates invoice for completed cycle |

**Billing Cycle States:**

| State | Description |
|-------|-------------|
| `active` | Current billing period, usage being tracked |
| `closing` | End-of-cycle processing in progress |
| `closed` | Finalized, invoice generated |
| `failed` | Billing processing failed, requires intervention |

**Cycle Timing:**
- Default cycle: Monthly, aligned to subscription start date
- Quota reset: Automatic on cycle transition
- Invoice generation: Within 1 hour of cycle close
- Grace period for failed charges: 3 days

---

#### 4.3.5 AllocationService.js - Resource Allocation

**Purpose:** Manages resource allocation limits including DID numbers, concurrent call channels, and feature entitlements per plan tier.

**Key Methods:**

| Method | Description |
|--------|-------------|
| `getAllocations(organizationId)` | Returns all current resource allocations |
| `allocateResource(organizationId, resourceType, quantity)` | Assigns resources to organization |
| `checkAllocationLimit(organizationId, resourceType)` | Verifies capacity before allocation |
| `releaseResource(organizationId, resourceType, resourceId)` | Returns resource to pool |
| `enforceAllocationLimits(organizationId)` | Validates current usage against limits |

**Resource Types:**

| Resource | Starter | Basic | Pro | Enterprise |
|----------|---------|-------|-----|------------|
| DID Numbers | 1 | 3 | 10 | Unlimited |
| Concurrent Channels | 2 | 5 | 15 | Custom |
| AI Agents | 1 | 3 | 10 | Unlimited |
| Campaigns | 1 | 5 | 20 | Unlimited |

---

#### 4.3.6 OrganizationQuotaManagerService.js - Quota Management

**Purpose:** Enforces plan-based quotas for calls, SMS, minutes, and other billable resources with real-time tracking and alerts.

**Key Methods:**

| Method | Description |
|--------|-------------|
| `getQuotaStatus(organizationId)` | Returns current usage vs. quota limits |
| `consumeQuota(organizationId, quotaType, quantity)` | Deducts from quota with validation |
| `checkQuotaAvailable(organizationId, quotaType, required)` | Pre-checks if quota allows operation |
| `getQuotaAlerts(organizationId)` | Returns quota threshold warnings |
| `resetMonthlyQuotas(organizationId)` | Resets quotas at billing cycle start |

**Plan Quotas:**

| Quota Type | Starter | Basic | Pro | Enterprise |
|------------|---------|-------|-----|------------|
| Receptionist Calls | 100/mo | 500/mo | 2000/mo | Unlimited* |
| Outbound Calls | 50/mo | 250/mo | 1000/mo | Unlimited* |
| SMS Messages | 200/mo | 1000/mo | 5000/mo | Unlimited* |
| Call Minutes | N/A | N/A | N/A | Per-minute billing |

*Enterprise plans use per-minute/per-usage billing instead of fixed quotas.

**Quota Enforcement Levels:**

| Usage % | Action |
|---------|--------|
| 80% | Email notification to admin |
| 90% | Dashboard warning banner |
| 100% | Soft block with upgrade prompt |
| 110% | Hard block (except emergency numbers) |

---

#### 4.3.7 PromotionalCodeService.js - Promotional Codes

**Purpose:** Manages promotional code creation, validation, redemption tracking, and credit application.

**Key Methods:**

| Method | Description |
|--------|-------------|
| `validateCode(code)` | Checks code validity, expiration, usage limits |
| `redeemCode(organizationId, code)` | Applies promotional credit to account |
| `getCodeUsage(code)` | Returns redemption statistics |
| `createPromoCode(config)` | Creates new promotional code (admin) |
| `deactivateCode(code)` | Disables code before expiration |

**Promotional Code Types:**

| Type | Application | Stacking |
|------|-------------|----------|
| `flat_credit` | Fixed dollar amount | Yes |
| `percentage_discount` | % off next charge | No |
| `free_trial_extension` | Extended trial days | No |
| `bonus_quota` | Additional monthly quota | Yes |

**Validation Rules:**
- One-time use per organization (unless explicitly configured)
- Expiration date enforcement
- Maximum redemption count per code
- Minimum spend requirement support

---

#### 4.3.8 StripeService.js - Stripe Integration

**Purpose:** Comprehensive Stripe API wrapper handling customer management, payment methods, subscriptions, and webhook processing.

**Key Methods:**

| Method | Description |
|--------|-------------|
| `getOrCreateCustomer(organizationId)` | Returns or creates Stripe customer |
| `createPaymentIntent(organizationId, amount)` | Initiates payment flow |
| `attachPaymentMethod(organizationId, paymentMethodId)` | Saves payment method |
| `createSubscription(organizationId, priceId)` | Starts subscription |
| `updateSubscription(subscriptionId, changes)` | Modifies subscription |
| `cancelSubscription(subscriptionId, immediately)` | Cancels with optional delay |
| `processWebhook(event)` | Handles Stripe webhook events |

**Environment Configuration:**
```javascript
{
  mode: process.env.STRIPE_MODE || 'test',        // 'test' or 'live'
  secretKey: process.env.STRIPE_SECRET_KEY,
  webhookSecret: process.env.STRIPE_WEBHOOK_SECRET,
  customerIdField: mode === 'live' 
    ? 'stripe_customer_id' 
    : 'stripe_customer_id_test'                   // Separate test/live customers
}
```

**Webhook Events Handled:**

| Event | Handler Action |
|-------|---------------|
| `payment_intent.succeeded` | Update balance, record transaction |
| `payment_intent.failed` | Mark payment failed, alert admin |
| `customer.subscription.created` | Activate subscription, set quotas |
| `customer.subscription.updated` | Sync plan changes |
| `customer.subscription.deleted` | Downgrade to free tier |
| `invoice.paid` | Record payment, update cycle |
| `invoice.payment_failed` | Trigger retry, send notification |

**Subscription Products:**

| Product | Stripe Price ID Pattern | Features |
|---------|------------------------|----------|
| Starter | `price_starter_monthly` | Basic AI receptionist |
| Basic | `price_basic_monthly` | Multi-agent support |
| Pro | `price_pro_monthly` | Advanced campaigns |
| Enterprise | `price_enterprise_custom` | Custom pricing |

---

#### 4.3.9 SubscriptionService.js - Subscription Management

**Purpose:** Manages subscription lifecycle including plan selection, upgrades/downgrades, trial management, and feature entitlements.

**Key Methods:**

| Method | Description |
|--------|-------------|
| `getSubscription(organizationId)` | Returns current subscription details |
| `changePlan(organizationId, newPlanId)` | Processes plan change with proration |
| `startTrial(organizationId, planId, days)` | Initiates free trial period |
| `convertTrialToSubscription(organizationId)` | Converts trial to paid subscription |
| `pauseSubscription(organizationId, days)` | Temporarily suspends billing |
| `reactivateSubscription(organizationId)` | Resumes paused subscription |

**Subscription States:**

| State | Description | Billing |
|-------|-------------|---------|
| `trialing` | In free trial period | No charges |
| `active` | Paid subscription running | Normal billing |
| `past_due` | Payment failed, retrying | Grace period |
| `paused` | Temporarily suspended | No charges |
| `canceled` | Scheduled for cancellation | Until period end |
| `unpaid` | Payment failed, access restricted | Limited features |

**Plan Upgrade/Downgrade Logic:**
- **Upgrade:** Immediate feature access, prorated charge
- **Downgrade:** Effective at period end, no refund
- **Trial to Paid:** Seamless transition, first charge on trial end

---

#### 4.3.10 CPSBillingService.js - CPS Monthly Billing

**Purpose:** Handles Channels-Per-Second (CPS) billing for high-volume enterprise customers with monthly invoicing.

**Key Methods:**

| Method | Description |
|--------|-------------|
| `calculateMonthlyCharge(organizationId)` | Computes CPS charges for billing period |
| `getChannelUsage(organizationId, period)` | Returns peak and average channel usage |
| `setChannelLimit(organizationId, maxChannels)` | Configures CPS allocation |
| `generateCPSInvoice(organizationId, period)` | Creates monthly CPS invoice |

**CPS Pricing Model:**

| Channels | Monthly Rate | Per Additional Channel |
|----------|-------------|----------------------|
| 1-10 | Included in Pro | N/A |
| 11-50 | $99/mo base | $5/channel |
| 51-100 | $199/mo base | $4/channel |
| 100+ | Custom pricing | Negotiated |

**Channel Metering:**
- Peak concurrent channels tracked every 5 minutes
- 95th percentile used for billing (ignores brief spikes)
- Real-time dashboard showing channel utilization
- Alerts at 80%, 90%, 100% of allocated channels

---

#### 4.3.11 BillingMonitor.js - Billing Monitoring

**Purpose:** Background service performing scheduled billing health checks, low balance alerts, and automated billing actions.

**Scheduled Jobs:**

| Job | Interval | Purpose |
|-----|----------|---------|
| Balance Check | Every 5 minutes | Identifies low balances, triggers auto-recharge |
| DID Billing | Daily at 00:00 UTC | Processes daily DID rental charges |
| CPS Billing | Monthly (1st) | Generates CPS invoices |
| Quota Alerts | Hourly | Sends quota threshold notifications |
| Failed Payment Retry | Every 4 hours | Retries failed payment intents |

**Alert Types:**

| Alert | Threshold | Action |
|-------|-----------|--------|
| Low Balance | < $10.00 | Email notification |
| Critical Balance | < $0.00 | Admin notification + soft block |
| Auto-Recharge Failed | Payment declined | Escalation to billing admin |
| Quota Exhausted | 100% used | Service limitation + upgrade prompt |

**Monitoring Metrics Collected:**
- Balance health per organization
- Transaction volume and velocity
- Failed payment rates
- Quota utilization trends
- Revenue by plan tier

---

#### 4.3.12 AIReceptionistCallValidationService.js - Receptionist Call Validation

**Purpose:** AI-powered call validation specifically for receptionist services, ensuring only legitimate answered calls are billed.

**Key Methods:**

| Method | Description |
|--------|-------------|
| `validateCall(callId, callData)` | Performs AI analysis on call legitimacy |
| `analyzeTranscript(transcript)` | Uses LLM to detect voicemail, IVR, spam |
| `determineChargeability(validationResult)` | Decides if call should be billed |
| `recordValidationResult(callId, result)` | Stores validation outcome |

**Validation Flags:**

| Flag | Description | Billing Impact |
|------|-------------|----------------|
| `legitimate_call` | Human answered, conversation occurred | Billable |
| `voicemail_detected` | Call went to voicemail | Not billable |
| `ivr_navigation` | Caller stuck in IVR system | Not billable |
| `spam_detected` | Robocall or spam pattern | Not billable |
| `short_call` | Duration < 15 seconds | Not billable |
| `ai_uncertain` | Analysis inconclusive | Manual review |

**AI Analysis Model:**
- Provider: OpenRouter (Gemini 3 Flash)
- Confidence threshold: 0.75 for auto-decision
- Manual review queue for uncertain calls
- Learning from manual corrections

---

#### 4.3.13 UniversalCallValidationService.js - Universal Call Validation

**Purpose:** Unified call validation service handling all service types (receptionist, outbound, inbound) with consistent validation logic and billing integration.

**Key Methods:**

| Method | Description |
|--------|-------------|
| `processCallEnd(callData, serviceType)` | Main entry point for call validation |
| `validateReceptionistCall(callData)` | Receptionist-specific validation |
| `validateOutboundCall(callData)` | Outbound campaign validation |
| `validateInboundCall(callData)` | Inbound service validation |
| `integrateWithBilling(validationResult)` | Applies billing based on validation |

**Service-Specific Validation Rules:**

| Service Type | Minimum Duration | Billable Criteria |
|--------------|------------------|-------------------|
| AI Receptionist | 15 seconds | Answered by human |
| Outbound Campaign | 30 seconds | Connected + conversation |
| Inbound Service | 0 seconds | All answered calls |

**Validation Flow:**
```
Call End Event → Service Type Detection → Apply Service Rules → 
AI Legitimacy Check → Quota Verification → 
├── Valid: Deduct quota/balance, record transaction
└── Invalid: Log rejection reason, no charge
```

**Integration Points:**
- OrganizationQuotaManagerService for quota deduction
- BillingService for balance deduction
- MeteringService for usage recording

---

#### 4.3.14 CallValidationErrorHandler.js - Error Handling

**Purpose:** Comprehensive error handling for call validation with retry logic, error categorization, circuit breakers, and monitoring integration.

**Error Categories:**

| Category | Severity | Retry Behavior |
|----------|----------|----------------|
| `validation_error` | Medium | No retry (bad data) |
| `ai_analysis_error` | Medium | Retry 2x with backoff |
| `database_error` | High | Retry 3x with backoff |
| `quota_error` | High | No retry |
| `billing_error` | High | Retry 2x |
| `timeout_error` | Medium | Retry for AI analysis |
| `configuration_error` | Critical | No retry, alert |
| `network_error` | Medium | Retry 3x |

**Retry Configuration:**

| Operation Type | Max Attempts | Base Delay | Max Delay |
|----------------|--------------|------------|-----------|
| Database | 3 | 100ms | 1000ms |
| AI Analysis | 2 | 500ms | 2000ms |
| Quota Update | 3 | 100ms | 1000ms |
| Billing | 2 | 200ms | 1000ms |

**Circuit Breaker Pattern:**
```javascript
{
  operationName: 'ai_validation',
  failureThreshold: 5,        // Opens after 5 consecutive failures
  timeout: 60000,             // Attempts reset after 1 minute
  states: ['CLOSED', 'OPEN', 'HALF_OPEN']
}
```

**Monitoring Thresholds:**
- Error rate alert: 100 errors/hour
- Critical errors alert: 10 critical errors/hour
- Timeout rate alert: 10% of operations

**Key Methods:**

| Method | Description |
|--------|-------------|
| `handleError(error, context, metadata)` | Categorizes and logs error |
| `executeWithRetry(operation, type, context)` | Wraps operation with retry logic |
| `createCircuitBreaker(name, threshold, timeout)` | Creates circuit breaker instance |
| `getErrorStatistics(organizationId, hours)` | Returns error metrics for monitoring |

---

#### 4.3.15 Billing Domain Database Schema

**Core Tables:**

```sql
organization_balances
├── organization_id (FK)
├── current_balance
├── total_credits_added
├── total_debits
├── auto_recharge_enabled
├── auto_recharge_threshold
├── auto_recharge_amount
├── payment_method_id
└── updated_at

billing_transactions
├── id
├── organization_id (FK)
├── transaction_type (credit/debit)
├── amount
├── balance_after
├── reference_type (call/sms/subscription/recharge)
├── reference_id
├── metadata (JSONB)
└── created_at

usage_records
├── id
├── organization_id (FK)
├── usage_type (call/sms/minute)
├── quantity
├── unit_price
├── total_amount
├── billing_cycle_id (FK)
├── call_id (nullable)
├── verified
└── created_at

user_subscriptions
├── id
├── user_id (FK)
├── organization_id (FK)
├── plan_id
├── stripe_subscription_id
├── status
├── trial_ends_at
├── current_period_start
├── current_period_end
└── canceled_at
```

---

#### 4.3.16 Billing Domain Integration Summary

| Service | External Dependencies |
|---------|----------------------|
| BillingService | Supabase (organization_balances, billing_transactions) |
| MeteringService | Supabase (usage_records), Call processing pipeline |
| BillingCycleService | Supabase, StripeService for invoice generation |
| AllocationService | Supabase (resource_allocations), Plan configuration |
| OrganizationQuotaManagerService | Supabase (quota tables), Plan tier configs |
| PromotionalCodeService | Supabase (promo_codes, promo_redemptions) |
| StripeService | Stripe API, Environment variables for keys |
| SubscriptionService | StripeService, Supabase (user_subscriptions) |
| CPSBillingService | Supabase (cps_usage), StripeService for invoicing |
| BillingMonitor | All billing services, node-cron for scheduling |
| AIReceptionistCallValidationService | OpenRouter API, Supabase (receptionist_call_events) |
| UniversalCallValidationService | All validation services, BillingService, QuotaManager |
| CallValidationErrorHandler | Supabase (error logging), Monitoring integrations |

---

### 4.4 Orchestration Domain

**Purpose:** The Orchestration Domain provides a unified framework for spawning and managing AI sub-agents across multiple communication channels (voice, SMS, email). It maintains a "master agent consciousness" that enables consistent AI behavior and cross-channel memory persistence, allowing a single AI agent to handle multiple simultaneous conversations while remembering context from previous interactions.

**Core Components:**
| Component | File | Responsibility |
|-----------|------|----------------|
| MasterAgentOrchestrator | `orchestration/services/MasterAgentOrchestrator.js` | Core orchestration engine - spawns/ends sub-agents, manages concurrency |
| ContextIsolationEngine | `orchestration/services/ContextIsolationEngine.js` | Builds lead-scoped context for sub-agents with cross-channel memory |
| SubAgentFactory | `orchestration/services/SubAgentFactory.js` | Generates ephemeral sub-agents with dynamic prompts per channel |
| ConversationSummaryService | `orchestration/services/ConversationSummaryService.js` | AI-powered conversation summarization and critical info extraction |
| SMSInactivityMonitor | `orchestration/services/SMSInactivityMonitor.js` | Background monitor for SMS inactivity detection |
| MemoryWriteBackService | `orchestration/services/MemoryWriteBackService.js` | Hybrid memory persistence (streaming + batch) |

**System Architecture:**

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                      ORCHESTRATION DOMAIN                                     │
├─────────────────────────────────────────────────────────────────────────────┤
│                                                                               │
│  ┌─────────────────────────────────────────────────────────────────────────┐ │
│  │                    MASTER AGENT ORCHESTRATOR                             │ │
│  │  • Spawn sub-agents for voice/SMS/email conversations                   │ │
│  │  • Enforce concurrency limits (max_concurrent_conversations)            │ │
│  │  • Coordinate conversation lifecycle                                     │ │
│  │  • Rate limiting (daily interaction limits per lead)                     │ │
│  └─────────────────────────────────────────────────────────────────────────┘ │
│                                    │                                          │
│         ┌──────────────────────────┼──────────────────────────┐              │
│         ▼                          ▼                          ▼              │
│  ┌─────────────────┐   ┌─────────────────────┐   ┌─────────────────────┐    │
│  │ ContextIsolation│   │   SubAgentFactory   │   │ ConversationSummary │    │
│  │ Engine          │   │                     │   │ Service             │    │
│  │ • Lead memory   │   │ • Dynamic prompts   │   │ • AI summarization  │    │
│  │ • Cross-channel │   │ • Channel-specific  │   │ • Critical info     │    │
│  │   aggregation   │   │   personalities     │   │   extraction        │    │
│  │ • History fetch │   │ • Memory injection  │   │ • Transcript fetch  │    │
│  └─────────────────┘   └─────────────────────┘   └─────────────────────┘    │
│         │                          │                          │              │
│         └──────────────────────────┼──────────────────────────┘              │
│                                    ▼                                          │
│  ┌─────────────────────────────────────────────────────────────────────────┐ │
│  │                      MEMORY PERSISTENCE LAYER                            │ │
│  │  ┌───────────────────────┐   ┌───────────────────────────────┐          │ │
│  │  │  MemoryWriteBack     │   │    SMSInactivityMonitor       │          │ │
│  │  │  • Streaming facts   │   │    • 5-min inactivity detect  │          │ │
│  │  │  • Batch summaries   │   │    • Auto-summarize trigger   │          │ │
│  │  │  • Structured extract│   │    • Conversation cleanup     │          │ │
│  │  └───────────────────────┘   └───────────────────────────────┘          │ │
│  └─────────────────────────────────────────────────────────────────────────┘ │
│                                    │                                          │
│                                    ▼                                          │
│                    ┌─────────────────────────────────┐                       │
│                    │     Database (PostgreSQL)       │                       │
│                    │ • orchestrated_ai_agents        │                       │
│                    │ • agent_conversations           │                       │
│                    │ • agent_memory_events           │                       │
│                    └─────────────────────────────────┘                       │
└─────────────────────────────────────────────────────────────────────────────┘
```

---

#### 4.4.1 MasterAgentOrchestrator

**Purpose:** Core orchestration engine that spawns and manages sub-agents across channels while maintaining unified agent consciousness via shared memory.

**Key Methods:**

| Method | Purpose | Parameters |
|--------|---------|------------|
| `spawnSubAgent()` | Creates a new sub-agent for a conversation | masterAgentId, leadId, channel, contactInfo |
| `endConversation()` | Terminates conversation and triggers memory write-back | conversationId, endReason |
| `canSpawnSubAgent()` | Checks rate limits before spawning | masterAgentId, leadId |
| `escalateConversation()` | Escalates conversation to human agent | conversationId, reason |
| `getOrchestrationStats()` | Retrieves conversation statistics | masterAgentId |

**Sub-Agent Spawn Flow:**

```
1. Verify Master Agent
   ├── Check orchestration_enabled = true
   ├── Verify channel is in enabled_channels[]
   └── Check active_conversation_count < max_concurrent_conversations

2. Resolve Lead
   ├── Use provided leadId OR
   └── Resolve via phone/email lookup (resolve_lead_from_contact RPC)

3. Build Context (via ContextIsolationEngine)
   ├── Fetch lead history
   ├── Aggregate cross-channel memory events
   └── Get active conversation awareness

4. Create Sub-Agent (via SubAgentFactory)
   ├── Generate dynamic system prompt
   ├── Inject memory context
   └── Apply channel-specific configuration

5. Atomic Database Transaction
   ├── Insert agent_conversations record
   ├── Increment active_conversation_count
   └── Return conversation + config
```

**Concurrency Control:**

| Setting | Description | Default |
|---------|-------------|---------|
| `max_concurrent_conversations` | Maximum simultaneous conversations per master agent | 10 |
| `max_daily_interactions` | Optional daily limit per lead | None |
| `orchestration_enabled` | Master toggle for orchestration features | false |
| `enabled_channels` | Array of enabled channels (voice, sms, email) | [] |

**Atomic Operations (PostgreSQL RPC Functions):**

| Function | Purpose |
|----------|---------|
| `atomic_spawn_conversation` | Creates conversation record with concurrency lock |
| `atomic_end_conversation` | Ends conversation and decrements counter atomically |
| `resolve_lead_from_contact` | Finds lead by phone/email within organization |

---

#### 4.4.2 ContextIsolationEngine

**Purpose:** Builds lead-scoped context for sub-agents with cross-channel memory aggregation. Ensures efficient context retrieval at scale with importance weighting.

**Key Methods:**

| Method | Purpose |
|--------|---------|
| `buildContextForSubAgent()` | Constructs complete context object for sub-agent |
| `getLeadMemoryEvents()` | Fetches weighted memory events for a lead |
| `structureMemoryEvents()` | Categorizes events into structured format |
| `getUnifiedTimeline()` | Cross-channel activity timeline for a lead |

**Context Object Structure:**

```javascript
{
  masterAgent: {
    id, name, role,
    personality: {},    // From orchestration_config
    objectives: [],     // Agent goals
    guidelines: []      // Behavioral rules
  },
  lead: {
    id, name, organization, email, phone,
    stage,              // CRM pipeline stage
    lastInteraction     // Timestamp
  },
  memory: {
    keyFacts: [],       // Important information
    preferences: [],    // Stated preferences
    objections: [],     // Concerns raised
    commitments: [],    // Promises made
    sentimentShifts: [],// Emotional changes
    summaries: []       // Conversation summaries
  },
  activeConversations: [
    { conversationId, channel, startedAt, durationSeconds }
  ],
  conversationHistory: [
    { channel, startedAt, endedAt, durationSeconds, status }
  ],
  channel,              // Current channel
  timestamp             // Context generation time
}
```

**Memory Event Types:**

| Type | Description | Importance Score |
|------|-------------|------------------|
| `key_fact` | Important information about lead/business | 0.7 |
| `preference` | Stated likes, dislikes, requirements | 0.8 |
| `objection` | Concerns or hesitations expressed | 0.85 |
| `commitment` | Promises or agreements made | 0.95 |
| `sentiment_shift` | Changes in emotional state | 0.6 |
| `summary` | Conversation summary | 0.9 |

**Parallel Data Fetching:**

The engine fetches all context data in parallel for performance:

```javascript
const [masterAgent, lead, memoryEvents, activeConversations, conversationHistory] = 
  await Promise.all([
    this.getMasterAgent(masterAgentId),
    this.getLead(leadId),
    this.getLeadMemoryEvents(leadId, masterAgentId, contextWindowSize),
    this.getActiveConversations(masterAgentId, leadId),
    this.getConversationHistory(leadId, masterAgentId, 10)
  ]);
```

---

#### 4.4.3 SubAgentFactory

**Purpose:** Generates ephemeral sub-agents with dynamically created prompts for each channel. Creates channel-specific personalities while maintaining master agent consciousness.

**Key Methods:**

| Method | Purpose |
|--------|---------|
| `createSubAgent()` | Creates ephemeral sub-agent configuration |
| `generateSystemPrompt()` | Builds dynamic prompt from master agent + context |
| `getChannelConfig()` | Returns channel-specific settings |
| `getChannelInstructions()` | Returns channel-specific behavioral instructions |

**Sub-Agent Configuration:**

```javascript
{
  conversationId,
  channel,
  masterAgentId,
  leadId,
  
  // Inherited from master
  agentName,
  agentRole,
  voicePersona,
  
  // Dynamic content
  systemPrompt,           // Generated with context injection
  channelConfig,          // Channel-specific settings
  
  // Context awareness
  isMultiConversation,    // True if lead has other active conversations
  activeChannels,         // List of channels with active conversations
  hasHistoryWith,         // True if prior interactions exist
  priorInteractionCount,  // Number of past conversations
  
  spawnedAt               // Timestamp
}
```

**Dynamic System Prompt Generation:**

The prompt is dynamically constructed with:

1. **Base Identity:** Agent name and role
2. **Personality Traits:** From `orchestration_config.personality`
3. **Objectives:** Goals from `orchestration_config.objectives`
4. **Guidelines:** Behavioral rules from `orchestration_config.guidelines`
5. **Lead Context:** Name, organization, contact via channel
6. **Multi-Conversation Awareness:** Active conversations on other channels
7. **Memory Injection:** Key facts, preferences, objections, commitments
8. **Prior History:** Summary of previous interactions
9. **Channel Instructions:** Channel-specific communication guidelines
10. **Memory Management:** Instructions for identifying notable information

**Channel-Specific Configuration:**

| Channel | Setting | Value |
|---------|---------|-------|
| **Voice** | maxResponseLength | 150 characters |
| | turnTakingTimeout | 3000ms |
| **SMS** | maxResponseLength | 320 characters |
| | allowEmojis | true |
| | responseDelay | 2000ms |
| **Email** | maxResponseLength | 2000 characters |
| | includeSignature | true |
| | formalTone | true |

**Channel Instructions:**

| Channel | Key Guidelines |
|---------|----------------|
| Voice | Speak naturally, keep responses to 2-3 sentences, ask one question at a time |
| SMS | Keep messages brief, use natural text language, one clear point per message |
| Email | Professional structure, clear paragraphs, summarize key points, provide next steps |

---

#### 4.4.4 ConversationSummaryService

**Purpose:** Generates intelligent summaries of conversations for AI recall and memory coherence. Extracts critical information including appointments, commitments, preferences, and objections.

**Key Methods:**

| Method | Purpose |
|--------|---------|
| `generateSummary()` | Generates AI-powered summary for a conversation |
| `fetchConversationMessages()` | Retrieves messages based on channel type |
| `generateAISummary()` | LLM-based structured extraction |
| `getSummaryForContext()` | Retrieves existing summary for context building |
| `getLeadConversationHistory()` | Gets all summaries for cross-channel memory |

**Summary Generation Flow:**

```
1. Fetch Conversation Record
   └── Join portal_leads + ai_agents data

2. Fetch Messages by Channel
   ├── Voice: Ultravox transcript from metadata
   ├── SMS: Query texting_messages table
   └── Email: Query email thread (TBD)

3. Generate AI Summary (OpenRouter)
   ├── Model: google/gemini-3-flash-preview
   ├── Temperature: 0.3 (low creativity)
   └── Output: JSON with narrative + criticalInfo

4. Update Conversation Record
   ├── Store narrative summary
   ├── Store critical_info in metadata
   └── Record summary_generated_at timestamp
```

**Critical Information Extracted:**

| Field | Description |
|-------|-------------|
| `appointments` | Scheduled meetings/calls with datetime and confirmation status |
| `commitments` | Promises made by either party |
| `preferences` | Stated preferences, interests, requirements |
| `objections` | Concerns or objections raised |
| `next_steps` | Agreed next actions |
| `sentiment` | Overall conversation sentiment (positive/neutral/negative) |
| `key_topics` | Main discussion topics |
| `contact_preferences` | Preferred contact methods/times |
| `decision_timeline` | When they plan to make decisions |
| `budget_indicators` | Budget/pricing discussions |

---

#### 4.4.5 SMSInactivityMonitor

**Purpose:** Background monitor that detects SMS conversation inactivity and triggers automatic summary generation after 5 minutes of no messages.

**Configuration:**

| Setting | Value | Description |
|---------|-------|-------------|
| `INACTIVITY_THRESHOLD_MS` | 300,000 (5 min) | Time before conversation is considered inactive |
| `CHECK_INTERVAL_MS` | 60,000 (1 min) | Frequency of inactivity checks |

**Key Methods:**

| Method | Purpose |
|--------|---------|
| `start()` | Starts the background monitoring interval |
| `stop()` | Stops the monitoring interval |
| `registerActivity()` | Records activity timestamp for a conversation |
| `checkInactiveConversations()` | Scans for inactive SMS conversations |
| `getLastMessageTime()` | Fetches timestamp of most recent message |

**Inactivity Detection Flow:**

```
1. Query active SMS conversations (status = 'active', channel = 'sms')

2. For each conversation:
   ├── Check in-memory activity tracking
   │   └── If not tracked: Check database for last message time
   │
   ├── Calculate inactivity duration
   │   └── If >= 5 minutes:
   │       ├── Check if already summarized since last message
   │       └── If not: Add to summary queue
   │
   └── If < 5 minutes: Update activity tracking

3. Generate summaries for inactive conversations
   └── Call ConversationSummaryService.generateSummary()

4. Cleanup old tracked conversations (> 1 hour)
```

**Schema Verification:**

The monitor includes graceful degradation if the orchestration schema is not yet deployed:

```javascript
static async verifySchema() {
  // Checks if agent_conversations table exists
  // If not (error code 42P01), disables monitor gracefully
  // Logs helpful message about running migrations
}
```

---

#### 4.4.6 MemoryWriteBackService

**Purpose:** Implements a hybrid strategy for efficient memory persistence with two modes:
- **Streaming:** Real-time key facts captured during conversation
- **Batch:** Summaries and aggregated extractions at conversation end

**Key Methods:**

| Method | Purpose | Strategy |
|--------|---------|----------|
| `streamKeyFact()` | Writes important facts in real-time | Streaming |
| `writeConversationSummary()` | Writes summary and extracted memories at end | Batch |
| `generateConversationSummary()` | AI-powered summary generation | Internal |
| `extractStructuredMemory()` | AI-powered structured extraction | Internal |
| `bulkWriteMemories()` | Bulk insert for batch operations | Batch |

**Memory Event Schema:**

```sql
agent_memory_events (
  id UUID PRIMARY KEY,
  master_agent_id UUID REFERENCES orchestrated_ai_agents(id),
  conversation_uuid UUID REFERENCES agent_conversations(id),
  organization_id UUID,
  lead_id UUID,
  event_type VARCHAR,     -- key_fact, preference, objection, commitment, summary
  content TEXT,
  channel VARCHAR,        -- voice, sms, email
  importance_score DECIMAL,
  sentiment VARCHAR,
  extracted_entities JSONB,
  write_strategy VARCHAR, -- streaming, batch
  created_at TIMESTAMPTZ
)
```

**Streaming vs Batch:**

| Aspect | Streaming | Batch |
|--------|-----------|-------|
| **Timing** | During conversation | At conversation end |
| **Data** | Individual key facts | Summary + all extractions |
| **Latency** | Immediate persistence | Delayed (post-processing) |
| **AI Processing** | None (pre-classified) | Full LLM analysis |
| **Use Case** | Critical facts that must not be lost | Comprehensive extraction |

**Batch Extraction Flow:**

```
1. Generate Conversation Summary (AI)
   ├── Model: google/gemini-3-flash-preview
   ├── Include: topics, decisions, outcomes, next steps
   └── Detect sentiment (positive/neutral/negative)

2. Extract Structured Memory (AI)
   ├── Preferences: stated likes/dislikes
   ├── Objections: concerns raised
   ├── Commitments: promises made
   └── Entities: people, organizations, products mentioned

3. Write Summary Event (importance: 0.9)

4. Write Extracted Events
   ├── Preferences (importance: 0.8)
   ├── Objections (importance: 0.85)
   └── Commitments (importance: 0.95)

5. Bulk Insert to Database
```

**Importance Scoring:**

| Event Type | Default Score | Rationale |
|------------|---------------|-----------|
| Commitment | 0.95 | Critical for follow-through |
| Summary | 0.90 | High-value context |
| Objection | 0.85 | Important for handling concerns |
| Preference | 0.80 | Guides personalization |
| Key Fact | 0.70 | General information |
| Sentiment Shift | 0.60 | Contextual awareness |

---

#### 4.4.7 Database Schema

**orchestrated_ai_agents Table:**

```sql
CREATE TABLE orchestrated_ai_agents (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    organization_id UUID NOT NULL REFERENCES organizations(id),
    agent_name VARCHAR(255) NOT NULL,
    agent_role VARCHAR(255),
    voice_persona VARCHAR(100),
    
    -- Orchestration Settings
    orchestration_enabled BOOLEAN DEFAULT false,
    enabled_channels TEXT[] DEFAULT '{}',
    max_concurrent_conversations INTEGER DEFAULT 10,
    active_conversation_count INTEGER DEFAULT 0,
    orchestration_config JSONB DEFAULT '{}',
    
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);
```

**agent_conversations Table:**

```sql
CREATE TABLE agent_conversations (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    conversation_id VARCHAR(100) UNIQUE NOT NULL,
    master_agent_id UUID REFERENCES orchestrated_ai_agents(id),
    organization_id UUID,
    lead_id UUID REFERENCES portal_leads(id),
    channel VARCHAR(20) NOT NULL,  -- voice, sms, email
    status VARCHAR(20) DEFAULT 'active',  -- active, completed, escalated
    
    contact_phone VARCHAR(20),
    contact_email VARCHAR(255),
    
    started_at TIMESTAMPTZ DEFAULT NOW(),
    ended_at TIMESTAMPTZ,
    duration_seconds INTEGER,
    
    summary TEXT,
    metadata JSONB DEFAULT '{}',
    
    CONSTRAINT valid_channel CHECK (channel IN ('voice', 'sms', 'email')),
    CONSTRAINT valid_status CHECK (status IN ('active', 'completed', 'escalated'))
);

-- Indexes
CREATE INDEX idx_agent_conv_master_status ON agent_conversations(master_agent_id, status);
CREATE INDEX idx_agent_conv_lead ON agent_conversations(lead_id);
```

**agent_memory_events Table:**

```sql
CREATE TABLE agent_memory_events (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    master_agent_id UUID NOT NULL,
    conversation_uuid UUID,
    organization_id UUID NOT NULL,
    lead_id UUID NOT NULL,
    
    event_type VARCHAR(50) NOT NULL,
    content TEXT NOT NULL,
    channel VARCHAR(20),
    importance_score DECIMAL(3,2) DEFAULT 0.5,
    sentiment VARCHAR(20),
    extracted_entities JSONB DEFAULT '{}',
    write_strategy VARCHAR(20),  -- streaming, batch
    
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Indexes for efficient context retrieval
CREATE INDEX idx_memory_lead_agent ON agent_memory_events(lead_id, master_agent_id);
CREATE INDEX idx_memory_importance ON agent_memory_events(importance_score DESC);
```

---

#### 4.4.8 Service Dependencies

| Service | Dependencies |
|---------|--------------|
| MasterAgentOrchestrator | ContextIsolationEngine, SubAgentFactory, Supabase |
| ContextIsolationEngine | Supabase (orchestrated_ai_agents, portal_leads, agent_memory_events) |
| SubAgentFactory | Supabase (orchestrated_ai_agents) |
| ConversationSummaryService | OpenRouter API, Supabase (agent_conversations, texting_messages) |
| SMSInactivityMonitor | ConversationSummaryService, Supabase |
| MemoryWriteBackService | OpenRouter API, Supabase (agent_memory_events) |

---

### 4.5 Prompt Engineering System

**Purpose:** Comprehensive prompt generation, injection, and management infrastructure that powers all AI voice agents across the platform. This system transforms organization configurations into dynamic, context-aware prompts delivered to Ultravox for real-time voice conversations.

**System Architecture:**

```
┌─────────────────────────────────────────────────────────────────────────────────────────┐
│                           PROMPT ENGINEERING PIPELINE                                     │
├─────────────────────────────────────────────────────────────────────────────────────────┤
│                                                                                           │
│  ┌─────────────────────────────────────────────────────────────────────────────────────┐ │
│  │                            PROMPT GENERATION LAYER                                   │ │
│  │  ┌────────────────────┐  ┌────────────────────┐  ┌──────────────────────────────┐  │ │
│  │  │ AdvancedReceptionist│  │   PromptBuilder    │  │ DocumentCollectionPrompt    │  │ │
│  │  │ PromptGenerator    │  │   (Campaigns)      │  │ Generator                    │  │ │
│  │  │ • Industry templates│  │ • Lead data merge  │  │ • Document collection calls │  │ │
│  │  │ • Voicemail behavior│  │ • Context awareness│  │ • Trust/verification flows  │  │ │
│  │  └────────────────────┘  └────────────────────┘  └──────────────────────────────┘  │ │
│  └─────────────────────────────────────────────────────────────────────────────────────┘ │
│                                         │                                                 │
│                                         ▼                                                 │
│  ┌─────────────────────────────────────────────────────────────────────────────────────┐ │
│  │                          PROMPT INJECTION LAYER                                      │ │
│  │  ┌────────────────────┐  ┌────────────────────┐  ┌────────────────────────────┐    │ │
│  │  │PromptInjectionService  │ ConditionalPrompt │  │ PhoneBookPromptFormatter │    │ │
│  │  │ • Registry pattern │  │ Injections         │  │ • Employee directory     │    │ │
│  │  │ • Marker insertion │  │ • Feature-based    │  │ • Department teams       │    │ │
│  │  │ • Handler chain    │  │ • Industry-specific│  │ • AI agent transfers     │    │ │
│  │  └────────────────────┘  └────────────────────┘  └────────────────────────────┘    │ │
│  └─────────────────────────────────────────────────────────────────────────────────────┘ │
│                                         │                                                 │
│                                         ▼                                                 │
│  ┌─────────────────────────────────────────────────────────────────────────────────────┐ │
│  │                          PROMPT VALIDATION LAYER                                     │ │
│  │  ┌────────────────────────────────────────┐  ┌───────────────────────────────────┐  │ │
│  │  │    PromptConflictAnalyzerService       │  │   PromptManagementService         │  │ │
│  │  │    (See Section 1.4.5)                 │  │   • Version control               │  │ │
│  │  │    • AI-powered conflict detection     │  │   • CRUD operations               │  │ │
│  │  │    • Pre-publish validation            │  │   • Template management           │  │ │
│  │  └────────────────────────────────────────┘  └───────────────────────────────────┘  │ │
│  └─────────────────────────────────────────────────────────────────────────────────────┘ │
│                                         │                                                 │
│                                         ▼                                                 │
│  ┌─────────────────────────────────────────────────────────────────────────────────────┐ │
│  │                          DELIVERY TO ULTRAVOX                                        │ │
│  │  Final prompt with all injections → UltravoxService.createCall() → Live Voice Call   │ │
│  └─────────────────────────────────────────────────────────────────────────────────────┘ │
│                                                                                           │
└─────────────────────────────────────────────────────────────────────────────────────────┘
```

---

#### 4.5.1 Core Prompt Generation Services

| Service | File | Responsibility |
|---------|------|----------------|
| AdvancedReceptionistPromptGenerator | `agents/services/AdvancedReceptionistPromptGenerator.js` | Industry-specific receptionist prompt generation using Kyle/Vior template structure |
| PromptBuilder | `campaigns/services/PromptBuilder.js` | Dynamic campaign prompt building with lead data and context injection |
| DocumentCollectionPromptGenerator | `document-collection/services/ai-prompt-generator.js` | Prompts for document collection outbound calls |
| WhisperPromptBuilder | `telephony/services/WhisperPromptBuilder.js` | Context briefing prompts for warm transfer whispers |

---

**AdvancedReceptionistPromptGenerator**

Generates human-like receptionist prompts using proven patterns from the Kyle/Vior template structure. Creates industry-specific prompts that achieve near-human conversation quality.

**Key Features:**
- Industry-specific template system (mortgage, law firm, dispensary, healthcare, etc.)
- Variable-based template customization with placeholder replacement
- Voicemail behavior integration for seamless answering machine handling
- Business Intelligence enhancement for personalized greetings
- Progressive familiarity based on caller history

**Industry Templates:**

| Template | File | Industry |
|----------|------|----------|
| GeneralReceptionistTemplate | Built-in | Default for all industries |
| MortgageReceptionistTemplate | Built-in | Mortgage/lending companies |
| DispensaryReceptionistTemplate | `industry-templates/DispensaryReceptionistTemplate.js` | Cannabis dispensaries |
| LawFirmReceptionistTemplate | `industry-templates/LawFirmReceptionistTemplate.js` | Legal services |

**Template Structure:**

```javascript
generateReceptionistPrompt(organization_id, industry_type, configuration) {
    // 1. Fetch organization context (name, hours, timezone)
    // 2. Get industry-specific template
    // 3. Generate core prompt sections:
    //    - Identity & greeting
    //    - Call handling milestones
    //    - FAQ integration
    //    - Transfer rules
    //    - Voicemail behavior
    // 4. Apply variable substitution
    // 5. Return complete prompt
}
```

---

**PromptBuilder (Campaigns)**

Builds dynamic prompts for outbound campaign AI agents with lead-specific data injection.

**Key Features:**
- Placeholder-based template system with 15+ variable patterns
- Organization prompt caching (10-minute TTL)
- Context-aware greeting selection (time of day, business hours)
- FAQ section building from organization knowledge base
- Compliance section injection for regulated industries

**Placeholder Patterns:**

| Placeholder | Source |
|-------------|--------|
| `{{RECEPTIONIST_NAME}}` | Agent configuration |
| `{{BUSINESS_NAME}}` | Organization record |
| `{{CURRENT_GREETING}}` | ContextAwarenessEngine |
| `{{CURRENT_TIME}}` / `{{CURRENT_DATE}}` | Real-time calculation |
| `{{IS_BUSINESS_HOURS}}` | Business hours check |
| `{{FAQ_SECTION}}` | Organization FAQs |
| `{{TRANSFER_RULES}}` | Phone book configuration |
| `{{COMPLIANCE_SECTION}}` | Industry-specific compliance |
| `{{LEAD_NAME}}` / `{{LEAD_COMPANY}}` | Lead data (outbound) |

---

**DocumentCollectionPromptGenerator**

Specialized prompt generator for AI-powered document collection calls. Guides contacts through secure document submission with trust-building verification options.

**Key Features:**
- Multi-verification approach (phone, website, live transfer)
- Rejection context handling for retry attempts
- Memory context integration for personalization
- Document-specific upload guidance

**Document Types Supported:**
- Driver's License, Insurance Card, Pay Stubs
- W2 forms, Bank Statements
- Any custom document type with configurable guidance

---

**WhisperPromptBuilder**

Generates context briefing prompts for warm transfer scenarios. Prepares human representatives with caller context before connection.

**Whisper Prompt Contents:**
- Lead name and contact information
- Transfer reason and trigger
- Conversation summary with key points
- Extracted identity information
- Instructions for seamless handoff

---

#### 4.5.2 Prompt Injection System

| Service | File | Responsibility |
|---------|------|----------------|
| PromptInjectionService | `shared/services/PromptInjectionService.js` | Central injection orchestration with registry pattern |
| ConditionalPromptInjections | `agents/services/ConditionalPromptInjections.js` | Feature-based and industry-specific injections |
| PhoneBookPromptFormatter | `telephony/services/PhoneBookPromptFormatter.js` | Directory and transfer rules formatting |

---

**PromptInjectionService**

Central orchestration service that manages dynamic content injection into AI agent prompts. Uses a registry-based architecture where each agent type has specific injection handlers.

**Architecture:**

```javascript
injectionRegistry = {
    'receptionist': [
        { name: 'conditional_sections', priority: 10, handler: injectConditionalSections },
        { name: 'email_intake_collection', priority: 5, handler: injectEmailIntakeSection },
        { name: 'phone_book_directory', priority: 1, handler: injectPhoneBookDirectory }
    ],
    'campaign': [...],  // Future: Campaign-specific injections
    'document_collection': [...] // Future: Document-specific injections
}
```

**Injection Process:**

```
Base Prompt (from PromptManagementService)
     │
     ▼
┌─────────────────────────────────────────────────────────────────┐
│ PromptInjectionService.injectPrompt(prompt, agentType, config)  │
├─────────────────────────────────────────────────────────────────┤
│  1. Look up handlers from registry by agentType                 │
│  2. Sort handlers by priority (higher = first)                  │
│  3. Execute each handler in order                               │
│  4. Insert injection markers for UI visualization               │
│  5. Track metadata (source, timestamp, entry counts)            │
└─────────────────────────────────────────────────────────────────┘
     │
     ▼
Final Prompt with Injections → Ultravox
```

**Injection Markers:**

The system inserts special delimiters for UI visualization and parsing:
```
<!-- INJECTION:phone_book_directory:START -->
[Phone book content here]
<!-- INJECTION:phone_book_directory:END -->
```

---

**ConditionalPromptInjections**

Dynamically generates prompt sections based on enabled features and organization configuration.

**Universal Injections (Always Included):**

| Section | Description |
|---------|-------------|
| `conversation_principles` | Professional tone, active listening, emotion mirroring |
| `identity_check_protocol` | "Are you an AI?" handling without breaking character |
| `tools_documentation` | Dynamic tool usage instructions based on enabled features |

**Feature-Based Injections:**

| Feature | Injection | Content |
|---------|-----------|---------|
| `transfers_enabled` | `transfer_protocol` | Step-by-step transfer instructions |
| `transfers_enabled` | `name_confirmation_process` | Caller name verification before transfer |
| `transfers_enabled` | `directory_resolution_rules` | How to match names to phone book entries |
| `has_human_escalation` | `human_escalation_protocol` | When and how to escalate to humans |
| `calendar_enabled` | `scheduling_instructions` | Calendar booking tool usage |

**Industry-Specific Language Rules:**

| Industry | Special Rules |
|----------|---------------|
| `marijuana_dispensary` | Avoid "drugs", "customers" → "patients", "products" → "medicine" |
| `law_firm` | Disclaimer about not providing legal advice |
| `healthcare` | HIPAA awareness, proper patient terminology |

---

**PhoneBookPromptFormatter**

Transforms phone book database entries into natural language prompt sections that AI receptionists can understand and act upon.

**Generated Sections:**

| Section | Description |
|---------|-------------|
| `FULL FIRM DIRECTORY` | Employee listing with names, titles, extensions |
| `DEPARTMENT TEAMS` | Grouped employees with transfer circumstances |
| `AI AGENT TRANSFERS` | AI-to-AI handoff configurations |
| `HUMAN HANDOFF` | Required human escalation paths (premium feature) |

**Example Output:**

```
## FULL FIRM DIRECTORY

### Employees You Can Transfer To:
- **John Smith** (Sales Manager) - Extension 101
  → Transfer when: "Caller asks about pricing or wants to speak with sales"
  
- **Jane Doe** (Support Lead) - Extension 102
  → Transfer when: "Caller has technical issues or complaints"

### AI Agents You Can Transfer To:
- **Appointment Scheduler** - Handles all scheduling requests
  → Transfer when: "Caller wants to book an appointment"

### Human Escalation (Required):
- **Manager On-Call** - For urgent issues requiring human judgment
  → Transfer when: "Caller explicitly demands human, legal matters, complaints"
```

---

#### 4.5.3 Prompt Management & Storage

| Service | File | Responsibility |
|---------|------|----------------|
| PromptManagementService | `organizations/services/PromptManagementService.js` | CRUD operations for organization prompts |
| PromptIntegrationService | `agents/services/PromptIntegrationService.js` | Auto-generation on org creation, Business Intelligence enhancement |

---

**PromptManagementService**

Manages organization-scoped prompts in the `organization_prompts` table with caching and version control.

**Core Methods:**

| Method | Purpose |
|--------|---------|
| `createPrompt(promptData)` | Create new prompt with validation |
| `getPrompt(orgId, promptName)` | Retrieve with 10-minute cache |
| `updatePrompt(orgId, promptName, updates)` | Update and invalidate cache |
| `deletePrompt(orgId, promptName)` | Soft delete with archive |
| `listPrompts(orgId, filters)` | Paginated listing with search |
| `duplicatePrompt(orgId, sourceName, newName)` | Clone prompt for A/B testing |

**Database Schema:**

```sql
organization_prompts:
    id UUID PRIMARY KEY,
    organization_id UUID REFERENCES organizations(id),
    prompt_name VARCHAR(100) NOT NULL,
    prompt_content TEXT NOT NULL,
    prompt_type VARCHAR(50), -- 'inbound', 'outbound', 'receptionist'
    agent_type VARCHAR(50),  -- 'RECEPTIONIST', 'CAMPAIGN', 'CUSTOM'
    template_variables JSONB,
    is_active BOOLEAN DEFAULT true,
    version INTEGER DEFAULT 1,
    created_at TIMESTAMPTZ,
    updated_at TIMESTAMPTZ,
    UNIQUE(organization_id, prompt_name)
```

---

**PromptIntegrationService**

Orchestrates prompt generation during organization and agent lifecycle events.

**Auto-Generation Triggers:**

| Event | Action |
|-------|--------|
| Organization created | Generate industry-specific base prompt template |
| Agent published | Apply Business Intelligence enhancement |
| Industry changed | Regenerate with new industry template |

**Business Intelligence Enhancement:**

Uses AI to analyze organization context and enhance prompts:
1. Fetch organization name, industry, website
2. Generate personalized greeting variations
3. Add industry-specific terminology
4. Inject contextual business knowledge

---

#### 4.5.4 Specialized Prompt Services

| Service | File | Responsibility |
|---------|------|----------------|
| MetaAIPromptGenerator | `analytics/services/meta-ai-prompt-generator.js` | Campaign-specific deal detection prompt generation |
| PromptEngineerShiftService | `admin/services/PromptEngineerShiftService.js` | Engineer availability and shift management |
| PromptEngineerWorkspaceService | `admin/services/PromptEngineerWorkspaceService.js` | PE work queue with SLA tracking |

---

**MetaAIPromptGenerator**

A "meta-AI" system that generates campaign-specific deal detection prompts by analyzing campaign scripts. Ensures consistent deal detection across all campaign types.

**Process:**

```
Campaign Script Analysis → AI extracts:
    • Industry-specific interest signals
    • Extraction fields (loan_type, property_size, etc.)
    • Hot triggers ("ready to refinance", "my bill is too high")
    
Combined with Mandatory Baseline Rules:
    • Voicemail/answering machine detection
    • Pure rejection filtering
    • Customer-initiated interest signals
    
Output: Custom deal detection prompt for transcript analysis
```

**Mandatory Baseline Rules:**

| Category | Description |
|----------|-------------|
| **Auto-Disqualification** | Voicemail, pure rejection with zero engagement |
| **Potential Deal Signals** | Customer asked questions, showed curiosity, agreed to next steps |
| **Confidence Scoring** | 70-100 (strong), 50-69 (moderate), 40-49 (soft), <40 (minimal) |

---

**PromptEngineerShiftService**

Manages prompt engineer availability for SLA-aware work assignment.

**Features:**
- Shift clock-in/clock-out tracking
- Configurable working hours (default: 10 AM - 5 PM EST, Mon-Fri)
- Snooze capability for temporary unavailability
- On-shift engineer listing for work distribution

**Core Methods:**

| Method | Purpose |
|--------|---------|
| `getAllPromptEngineers()` | List all PEs with shift status |
| `getOnShiftEngineers()` | Currently available engineers |
| `startShift(userId)` | Clock in for work |
| `endShift(userId)` | Clock out |
| `snoozeNotifications(userId, minutes)` | Temporary snooze |

---

**PromptEngineerWorkspaceService**

Provides the work queue and SLA tracking for prompt engineers. Powers the PE dashboard with prioritized work items.

**SLA Thresholds:**

| Age (Hours) | Status | Priority |
|-------------|--------|----------|
| 0-24 | Normal | Standard queue |
| 24-48 | High Priority | Dashboard highlight |
| 48-72 | Urgent | SMS alert to assigned PE |
| 72+ | Breach | Escalation to supervisor |
| 120+ | Critical Breach | Executive notification |

**Work Queue Items:**
- Pending agent configurations
- Change requests from customers
- Unread customer chat messages
- Failed configuration issues

---

#### 4.5.5 Prompt Conflict Analyzer

*(See Section 1.4.5 for full documentation)*

The PromptConflictAnalyzerService validates agent prompts against system injections before publishing. Uses AI to detect:
- Contradictory instructions
- Redundant content
- Tone mismatches
- Overlapping scenario handling
- Missing alignment opportunities

**Integration Point:**

```
Agent Published → PromptConflictAnalyzer.analyzePromptConflicts()
    │
    ├── If CRITICAL conflicts → Block publish, show errors
    ├── If WARNING conflicts → Allow with acknowledgment
    └── If clean → Proceed to activation
```

---

#### 4.5.6 Prompt Flow: Configuration to Ultravox

**Complete Flow for Inbound Call:**

```
1. CALL RECEIVED
   └── TwilioService receives incoming call webhook

2. RECEPTIONIST LOOKUP
   └── ReceptionistService.getConfig(phone_number)
   └── Returns: receptionist_config with custom_prompt, organization_id

3. BASE PROMPT RETRIEVAL
   └── PromptManagementService.getPrompt(org_id, 'receptionist_base')
   └── Returns: stored prompt template or default

4. CALLER CONTEXT
   └── ConversationMemoryService.getCallerMemories(phone)
   └── Returns: previous interactions, preferences, familiarity level

5. PROMPT INJECTION
   └── PromptInjectionService.injectPrompt(basePrompt, 'receptionist', config)
       ├── ConditionalPromptInjections (universal + feature-based)
       ├── PhoneBookPromptFormatter (directory + transfers)
       └── EmailIntakeSection (if enabled)

6. CONTEXT AWARENESS
   └── ContextAwarenessEngine.buildContext()
       ├── Current time, date, day of week
       ├── Business hours status
       └── Special date handling (holidays)

7. FINAL ASSEMBLY
   └── Merge: base + injections + context + caller memory

8. ULTRAVOX CALL CREATION
   └── UltravoxService.createCall({
           systemPrompt: finalPrompt,
           tools: enabledTools,
           voice: selectedVoice
       })
```

**Complete Flow for Outbound Campaign Call:**

```
1. LEAD SELECTED
   └── CampaignEngine selects next lead from queue

2. CAMPAIGN PROMPT RETRIEVAL
   └── PromptBuilder.build({ config, context, leadData })
       ├── Fetch organization prompt template
       ├── Replace placeholders with lead data
       └── Inject compliance sections

3. CONTEXT AWARENESS
   └── ContextAwarenessEngine.buildContext()

4. DEAL DETECTION PROMPT
   └── MetaAIPromptGenerator (if not cached)
       └── Generate campaign-specific detection rules

5. ULTRAVOX CALL CREATION
   └── UltravoxService.createCall(...)

6. POST-CALL ANALYSIS
   └── Use deal detection prompt to analyze transcript
```

---

#### 4.5.7 Service Dependencies

| Service | Dependencies |
|---------|--------------|
| AdvancedReceptionistPromptGenerator | Supabase, PhoneBookPromptFormatter, industry templates |
| PromptInjectionService | ConditionalPromptInjections, PhoneBookPromptFormatter, EmailIntakeService |
| PromptBuilder | Supabase, ContextAwarenessEngine |
| PromptConflictAnalyzerService | OpenRouterService, ConditionalPromptInjections, PhoneBookPromptFormatter |
| MetaAIPromptGenerator | OpenRouter API (Gemini Flash) |
| PromptEngineerWorkspaceService | Supabase |
| PromptEngineerShiftService | Supabase |

---

### 4.6 Domain-Driven Design Structure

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

### 4.7 Complete Domain Responsibilities (All 26 Domains)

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

### 4.8 Middleware Pipeline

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

### 4.9 Background Job System

The platform runs several scheduled background jobs:

| Job | Schedule | Purpose |
|-----|----------|---------|
| **SLA Monitor** | Every 10 min | Check prompt engineering deadlines, send alerts |
| **A2P Status Polling** | Every 5 min | Poll Twilio for A2P registration updates |
| **Low Balance Alerts** | Every 5 min | Notify organizations with low balances |
| **CPS Billing** | 1st of month, 3 AM | Monthly CPS usage billing |
| **Twilio Sync** | Continuous | Sync call status updates |

---

### 4.10 Admin Domain Services

The Admin domain provides centralized platform administration capabilities for master admins and internal operations. These services handle analytics, billing oversight, campaign management, system monitoring, and user administration.

**Location:** `src/domains/admin/services/`

#### 4.10.1 AdminAnalyticsService

**Purpose:** Provides platform-wide analytics and metrics for the admin dashboard, aggregating data across all organizations.

**File:** `AdminAnalyticsService.js`

**Key Methods:**

| Method | Description | Returns |
|--------|-------------|---------|
| `getDashboardMetrics(dateRange)` | Aggregates total orgs, users, calls, minutes, revenue | Summary + trends object |
| `getServerAnalytics(dateRange)` | Combined analytics including calls, growth, and industries | Full analytics payload |
| `getCallAnalytics(options)` | Call volume and duration metrics with grouping | Call stats grouped by day/week |
| `getGrowthAnalytics(period)` | Organization and user growth over time | Growth trend data |
| `getIndustryDistribution()` | Breakdown of organizations by industry | Industry percentages |

**Metrics Tracked:**
| Metric Category | Data Points |
|-----------------|-------------|
| **Organizations** | Total count, active count, 7-day new signups |
| **Users** | Total users, active (30-day login), new users |
| **Calls** | Total calls, total minutes, average duration |
| **Revenue** | Total MRR from active subscriptions |
| **Trends** | Week-over-week growth percentages |

**Integration Points:**
- Reads from `organizations`, `users`, `calls`, `organization_subscriptions` tables
- Uses Supabase service role key for cross-tenant access
- Calculates real-time trends from `created_at` timestamps

---

#### 4.10.2 AdminBillingService

**Purpose:** Provides billing oversight and revenue analytics for platform administrators, including top-up tracking and subscription metrics.

**File:** `AdminBillingService.js`

**Key Methods:**

| Method | Description | Returns |
|--------|-------------|---------|
| `getBillingOverview(dateRange)` | Revenue metrics including weekly/monthly top-ups and MRR | Billing summary with growth rates |
| `getOrganizationBillingDetails(orgId)` | Detailed billing info for a specific organization | Subscription, balance, transactions |
| `getRevenueBreakdown()` | Revenue by source (subscriptions vs top-ups) | Revenue category breakdown |

**Revenue Metrics:**
| Metric | Calculation |
|--------|-------------|
| **Weekly Top-Up Revenue** | Sum of credits from `balance_transactions` this week |
| **Monthly Top-Up Revenue** | Sum of credits month-to-date |
| **MRR (Monthly Recurring Revenue)** | Sum of active subscription prices (yearly converted to monthly) |
| **Average Revenue Per Org** | (Monthly top-ups + MRR) / Total approved orgs |
| **Growth Rate** | Comparison vs previous period |

**Data Sources:**
- `balance_transactions` for credit/debit tracking
- `organization_subscriptions` joined with `subscription_plans` for pricing
- `organizations` for org count and status

**Integration Points:**
- Extends `BillingService` from the billing domain
- Uses admin-level Supabase client for full access
- Supports date range comparisons (week-over-week, month-over-month)

---

#### 4.10.3 AdminCampaignService

**Purpose:** Platform-wide campaign management including assignment of prompt engineers, status updates, and progress tracking.

**File:** `AdminCampaignService.js`

**Key Methods:**

| Method | Description | Returns |
|--------|-------------|---------|
| `getAllCampaigns(options)` | Paginated list of all campaigns with filters | Campaigns + pagination info |
| `getUnassignedCampaigns()` | Campaigns without assigned prompt engineers | Unassigned campaign list |
| `assignPromptEngineer(campaignId, engineerId, notes, assignedBy)` | Assign engineer to campaign | Updated campaign |
| `updateCampaignStatus(campaignId, status, updatedBy)` | Change campaign status | Updated campaign |
| `updateCampaignProgress(campaignId, progressUpdates, updatedBy)` | Update setup progress | Updated campaign |

**Filter Options for `getAllCampaigns`:**
| Filter | Description |
|--------|-------------|
| `status` | Filter by campaign status (draft, active, paused, etc.) |
| `organizationId` | Filter to specific organization |
| `assignedEngineerId` | Filter by assigned prompt engineer |
| `page`, `limit` | Pagination controls |

**Assignment Workflow:**
1. Validate prompt engineer exists and has valid role (`prompt_engineer` or `master_admin`)
2. Update campaign with `assigned_prompt_engineer_id`
3. Set `setup_progress` to `'assigned'`
4. Record `assigned_at` timestamp and assignment notes

**Database Relations:**
- Joins `organizations` for org name and industry
- Joins `users` via `campaigns_assigned_prompt_engineer_id_fkey` for engineer details
- Returns fully hydrated campaign objects

---

#### 4.10.4 AdminSystemService

**Purpose:** System health monitoring, performance metrics, and server diagnostics for platform operations.

**File:** `AdminSystemService.js`

**Key Methods:**

| Method | Description | Returns |
|--------|-------------|---------|
| `getSystemMetrics()` | High-level platform stats (orgs, users, calls, revenue) | Metrics object |
| `getSystemHealth()` | Health status of all system components | Health check results |
| `checkDatabaseHealth()` | Verify database connectivity | Connection status + latency |
| `checkServerHealth()` | CPU, memory, uptime for Node.js process | Server metrics |
| `checkServicesHealth()` | Third-party service status (Twilio, Stripe, OpenAI, Ultravox) | Service health map |
| `getPerformanceMetrics()` | Detailed memory/CPU metrics | Performance data |
| `getSystemAlerts(page, limit)` | Paginated system alerts and notifications | Alert list |

**Health Check Components:**

| Component | Checks Performed |
|-----------|-----------------|
| **Database** | Connection test via simple query, response time |
| **Server** | Process uptime, heap memory usage, CPU load average |
| **Twilio Service** | API availability, latency |
| **Stripe Service** | API connectivity |
| **OpenAI Service** | LLM endpoint status |
| **Ultravox Service** | Voice AI engine status |

**Performance Metrics Collected:**
```javascript
{
  memory: { heapUsed, heapTotal, external, rss },
  cpu: { loadAverage: [1min, 5min, 15min], cores, model },
  system: { platform, arch, totalMemory, freeMemory, uptime },
  process: { uptime, pid, nodeVersion }
}
```

**Overall Health Status:**
- `healthy`: All components operational
- `degraded`: Some non-critical services impaired
- `error`: Critical components unavailable

---

#### 4.10.5 AdminUserService

**Purpose:** User administration including prompt engineer management, role assignments, and user creation.

**File:** `AdminUserService.js`

**Key Methods:**

| Method | Description | Returns |
|--------|-------------|---------|
| `getPromptEngineers(options)` | List users with prompt_engineer or master_admin role | Engineer list |
| `getUsersByRole(role, options)` | Get all users with a specific system role | Filtered user list |
| `updateUserRole(userId, systemRole, updatedBy)` | Change a user's system role | Updated user |
| `createPromptEngineer(data)` | Create new prompt engineer user | New user record |

**System Roles:**
| Role | Access Level |
|------|--------------|
| `user` | Standard organization member |
| `admin` | Organization administrator |
| `prompt_engineer` | Internal staff - campaign configuration |
| `master_admin` | Full platform access |

**Prompt Engineer Creation Workflow:**
1. Validate email, full_name, and password (min 6 chars)
2. Check for existing user with same email
3. Create user via Supabase Auth admin API with `email_confirm: true`
4. Update user record with `system_role: 'prompt_engineer'` and `status: 'active'`
5. On failure, cleanup auth user if partially created

**User Data Returned:**
```javascript
{
  id, email, full_name, system_role, status, 
  created_at, last_login
}
```

**Integration Points:**
- Uses Supabase service role key for admin operations
- Creates users in both Supabase Auth and `users` table
- Role validation prevents invalid role assignments

---

#### Admin Domain Integration Summary

| Service | Primary Use Case | Key Dependencies |
|---------|------------------|------------------|
| **AdminAnalyticsService** | Dashboard metrics, growth tracking | organizations, users, calls |
| **AdminBillingService** | Revenue oversight, top-up tracking | balance_transactions, subscriptions |
| **AdminCampaignService** | Campaign assignment & status | campaigns, users (engineers) |
| **AdminSystemService** | Health monitoring, diagnostics | All services, Node.js os module |
| **AdminUserService** | User/engineer management | Supabase Auth, users table |

**Security Model:**
- All services use `SUPABASE_SERVICE_ROLE_KEY` for elevated access
- Routes protected by `masterAdminAuth` middleware
- No organization-level RLS - full cross-tenant visibility

---

### 4.11 Organization Management Services

The Organization domain provides comprehensive multi-tenant organization lifecycle management, from creation through deletion. These services handle RBAC setup, admin role management, approval workflows, industry-specific configurations, and master admin oversight.

**Location:** `src/domains/organizations/services/` and `src/domains/admin/services/`

#### 4.11.1 OrganizationService

**Purpose:** Core organization CRUD operations with automatic RBAC system setup, default role creation, and voicemail provisioning.

**File:** `organizations/services/OrganizationService.js`

**Key Methods:**

| Method | Description | Returns |
|--------|-------------|---------|
| `createOrganization(organizationData, options)` | Creates organization with RBAC setup | Organization + rbac_setup result |
| `setupOrganizationRBAC(orgId, createdBy, options)` | Initializes complete RBAC system | Admin role + default roles + assignments |
| `createDefaultOrganizationAdminRole(orgId, createdBy)` | Creates Organization Admin role with all permissions | Role + permissions count |
| `createDefaultOrganizationRoles(orgId, createdBy)` | Creates Agent and Manager roles | Array of created roles |
| `enableVoicemailForOrganization(orgId, userId, areaCode)` | Provisions voicemail number for existing org | Voicemail enablement result |

**RBAC Setup Flow:**
1. Create `Organization Admin` role with all active permissions
2. Create default `Agent` role (limited campaign/call access)
3. Create default `Manager` role (campaign management + reporting)
4. Assign creator to Organization Admin role via `user_roles` table
5. Optionally provision voicemail number

**Default Roles Created:**

| Role | Slug | Permissions |
|------|------|-------------|
| **Organization Admin** | `organization_admin` | All active permissions |
| **Agent** | `agent` | campaigns.view, calls.view, calls.manage, ai_agents.view, transfers.view |
| **Manager** | `manager` | All agent permissions + create/update campaigns, ai_agents, reports, users.view |

**Integration Points:**
- Uses `RoleService` for role creation and assignment
- Uses `RBACService` for audit logging
- Calls `provisionVoicemailNumber` from telephony domain
- Writes to `organizations`, `roles`, `role_permissions`, `user_roles` tables

---

#### 4.11.2 OrganizationAdminService

**Purpose:** Manages organization administrator assignments through the RBAC system, supporting multiple admin levels with custom permission overrides.

**File:** `organizations/services/OrganizationAdminService.js`

**Key Methods:**

| Method | Description | Returns |
|--------|-------------|---------|
| `addOrganizationAdmin(userId, orgId, adminLevel, assignedBy, customPermissions)` | Assigns admin role to user | Assignment result with role details |
| `removeOrganizationAdmin(userId, orgId, removedBy)` | Removes all admin roles from user | Removal confirmation |
| `isOrganizationAdmin(userId, orgId)` | Checks admin status and roles | { isAdmin, roles[], permissions[] } |
| `getOrganizationAdmins(orgId)` | Lists all administrators | Admin list with role details |
| `getAdminPermissions(userId, orgId)` | Gets aggregated permissions for admin | Permission list |
| `updateAdminLevel(userId, orgId, newLevel, updatedBy, customPermissions)` | Changes admin level | Updated assignment |
| `assignOrganizationAdmin(orgId, userId, assignedBy)` | Onboarding-compatible admin assignment | Role assignment result |

**Admin Levels:**

| Level | Role Slug | Description |
|-------|-----------|-------------|
| `full` | `organization_admin` | Complete administrative access |
| `billing` | `billing_admin` | Billing and subscription management |
| `users` | `user_manager` | User management only |
| `limited` | `organization_admin` | Custom permissions stored in metadata |

**Validation Checks:**
- User must exist and have `status: 'active'`
- Organization must exist and have `status: 'active'`
- User cannot already be an admin (prevents duplicates)
- Assigner must be org admin or `master_admin` system role

**Integration Points:**
- Uses `RoleService` for role assignment/removal
- Uses `RBACService` for audit trail logging
- Stores custom permissions in `user_roles.metadata` for limited admins
- All operations logged as audit events

---

#### 4.11.3 OrganizationApprovalService

**Purpose:** Manages the complete organization approval workflow including request submission, review decisions, resource provisioning, and audit trail management.

**File:** `organizations/services/OrganizationApprovalService.js`

**Key Methods:**

| Method | Description | Returns |
|--------|-------------|---------|
| `submitApprovalRequest(orgId, submittedBy, requestData)` | Creates pending approval request | Approval request record |
| `getApprovalRequest(orgId)` | Gets latest request for organization | Request with user details |
| `getAllPendingRequests(filters)` | Lists pending requests with pagination | Array of requests |
| `updateRequestPriority(requestId, priority, adminUserId)` | Updates request priority | Updated request |
| `approveOrganization(orgId, adminUserId, approvalData)` | Approves and triggers provisioning | Approval result + provisioning status |
| `rejectOrganization(orgId, adminUserId, rejectionData)` | Rejects with reason | Rejection result |
| `triggerResourceProvisioning(orgId, enableVoicemail, areaCode)` | Provisions resources for approved org | Provisioning results |
| `getApprovalHistory(orgId)` | Gets full approval audit trail | History entries |

**Approval Request Data:**

| Field | Description |
|-------|-------------|
| `businessJustification` | Business case for approval |
| `useCaseDescription` | Intended platform usage |
| `expectedMonthlyUsage` | Projected call/SMS volumes |
| `complianceRequirements` | HIPAA, TCPA, etc. |
| `priority` | `low`, `normal`, `high`, `urgent` |

**Workflow States:**

| Status | Description |
|--------|-------------|
| `pending` | Awaiting admin review |
| `approved` | Approved, resources provisioned |
| `rejected` | Denied with reason |
| `cancelled` | Cancelled by submitter |

**Error Codes:**
- `INVALID_INPUT`, `PERMISSION_DENIED`, `ORGANIZATION_NOT_FOUND`
- `REQUEST_NOT_FOUND`, `REQUEST_ALREADY_EXISTS`, `INVALID_STATUS_TRANSITION`
- `PROVISIONING_FAILED`, `NOTIFICATION_FAILED`, `DATABASE_ERROR`

**Integration Points:**
- Uses `NotificationService` for approval/rejection notifications
- Uses `OrganizationService` for resource provisioning
- Stores history in `organization_approval_requests` and `approval_history` tables
- Updates organization `status` field on approval/rejection

---

#### 4.11.4 OrganizationDeletionService

**Purpose:** Handles comprehensive organization deletion including Twilio resource cleanup, database purging, and audit logging. Supports both soft and hard deletion modes.

**File:** `organizations/services/OrganizationDeletionService.js`

**Key Methods:**

| Method | Description | Returns |
|--------|-------------|---------|
| `deleteOrganization(orgId, options)` | Main orchestration for deletion | Deletion results with step details |
| `performSafetyChecks(orgId)` | Validates safe to delete | { safe, reason, details } |
| `cleanupTwilioResources(organization)` | Releases phone numbers, closes subaccount | Cleanup results |
| `performSoftDelete(orgId)` | Updates status to 'deleted' | Soft delete result |
| `performHardDeleteDatabase(orgId)` | Removes all related records | Deletion counts per table |
| `exportOrganizationData(orgId)` | Creates data export before deletion | Export payload |
| `logDeletion(orgId, deletedBy, mode, results)` | Creates audit log entry | None |

**Deletion Options:**

| Option | Description |
|--------|-------------|
| `mode` | `soft` (default) or `hard` |
| `force` | Skip safety checks if `true` |
| `deletedBy` | User ID performing deletion |

**Safety Checks:**
- Blocks deletion if organization has active campaigns (`active`, `running`, `scheduled`)
- Blocks deletion if organization has active calls (`initiated`, `ringing`, `in-progress`)
- Can be bypassed with `force: true` flag

**Twilio Cleanup (if subaccount exists):**
1. Release all incoming phone numbers
2. Delete TwiML applications
3. Delete API keys
4. Close subaccount via master Twilio client

**Hard Delete Table Order (respects foreign keys):**
```
campaign_calls → campaign_lead_assignments → campaigns → 
softphone_extensions → organization_prompts → phone_numbers → 
organization_balances → user_roles → roles → audit_logs → organizations
```

**Integration Points:**
- Uses master Twilio client for subaccount closure
- Decrypts `twilio_auth_token` for subaccount access
- Logs deletion to `audit_logs` table
- Export includes all organization-related tables

---

#### 4.11.5 OrganizationIndustryAdminService

**Purpose:** Manages industry changes for organizations including validation, compatibility checking, role migration, template application, and rollback capabilities.

**File:** `organizations/services/OrganizationIndustryAdminService.js`

**Key Methods:**

| Method | Description | Returns |
|--------|-------------|---------|
| `changeOrganizationIndustry(orgId, newIndustry, adminUserId, options)` | Orchestrates full industry change | Change result with step details |
| `validateIndustryChangeRequest(orgId, newIndustry, adminUserId)` | Validates inputs and permissions | Validation result with errors/warnings |
| `checkIndustryCompatibility(orgId, currentIndustry, newIndustry)` | Checks for conflicts | { isCompatible, conflicts[], warnings[] } |
| `createConfigurationBackup(orgId, currentIndustry)` | Backs up org config before change | Backup ID + item count |
| `updateOrganizationIndustry(orgId, newIndustry, adminUserId)` | Updates industry field | Updated organization |
| `migrateRolesToNewIndustry(orgId, current, new, adminId, preserve)` | Adapts roles to new industry | Migration results |
| `applyNewIndustryTemplate(orgId, newIndustry, adminId, preserve)` | Applies industry-specific templates | Template application result |
| `rollbackIndustryChange(orgId, backup, adminUserId)` | Restores from backup on failure | Rollback result |

**Change Options:**

| Option | Description |
|--------|-------------|
| `force` | Proceed despite compatibility warnings |
| `migrateRoles` | Migrate roles to new industry templates |
| `preserveCustomizations` | Keep custom prompts and settings |

**Compatibility Checks:**
- Compliance requirement changes (added/removed)
- Regulated industry transitions (dispensary, healthcare, law_firm)
- Feature availability differences
- Custom prompt compatibility

**Regulated Industries (require extra attention):**
- `dispensary` → `healthcare`, `law_firm`
- `healthcare` → `dispensary`
- `law_firm` → `dispensary`, `healthcare`

**Backup Contents:**
- Organization record
- Organization prompts
- Roles and role permissions

**Change Steps:**
1. Validate inputs and permissions
2. Check industry compatibility
3. Create configuration backup
4. Update organization industry field
5. Migrate roles (if enabled)
6. Apply new industry template
7. Update industry-specific features
8. Validate post-change configuration
9. Log comprehensive audit trail

**Integration Points:**
- Uses `IndustryTemplateService` for template management
- Uses industry templates from `config/industryTemplates.js`
- Stores backups in `organization_backups` table
- All operations logged to audit trail

---

#### 4.11.6 MasterOrganizationService

**Purpose:** Provides master admin capabilities for cross-organization management including organization creation with Twilio provisioning, status changes, billing oversight, and bulk operations.

**File:** `admin/services/MasterOrganizationService.js`

**Key Methods:**

| Method | Description | Returns |
|--------|-------------|---------|
| `getAllOrganizations(options)` | Paginated org list with metrics | Organizations + pagination |
| `getOrganizationById(id)` | Full org details with users, billing | Complete org data |
| `createOrganization(orgData, adminId)` | Creates org with Twilio + defaults | New organization record |
| `updateOrganization(id, updates, adminId)` | Updates org fields | Updated organization |
| `updateOrganizationStatus(id, status, adminId)` | Changes org status | Status update result |
| `suspendOrganization(id, reason, adminId)` | Suspends with reason | Suspension result |
| `activateOrganization(id, adminId)` | Activates suspended org | Activation result |
| `deleteOrganization(id, adminId, options)` | Delegates to DeletionService | Deletion result |
| `getOrganizationMetrics(orgId)` | Usage metrics for org | Calls, minutes, users, spend |
| `getOrganizationUsers(orgId)` | Users in organization | User list with roles |
| `getOrganizationBilling(orgId)` | Billing info for org | Plan, balance, charges |

**Organization Creation Flow:**
1. Validate name uniqueness
2. Create Twilio subaccount (if configured)
3. Generate API key and TwiML application
4. Encrypt Twilio credentials
5. Insert organization record with billing config
6. Create organization balance record
7. Load org into autodialer
8. Create default prompts based on industry
9. Provision phone number (preferred area codes: 810, 586, 248, 313)
10. Create softphone extension for admin

**Filter/Search Options for `getAllOrganizations`:**

| Option | Description |
|--------|-------------|
| `page`, `limit` | Pagination (default 50 per page) |
| `status` | Filter by organization status |
| `search` | Search by name or industry |

**Status Values:**

| Status | Description |
|--------|-------------|
| `active` | Normal operation |
| `pending_approval` | Awaiting admin approval |
| `approved` | Approved, ready for use |
| `suspended` | Temporarily disabled |
| `deleted` | Soft-deleted |
| `rejected` | Approval rejected |

**Twilio Provisioning:**
- Creates subaccount under master Twilio account
- Generates API key + secret (encrypted)
- Creates TwiML application with voice URL
- Credentials stored encrypted in organization record

**Billing Configuration:**
- Enterprise orgs: `billing_model: 'enterprise'`, no Stripe price ID
- Subscription orgs: `billing_model: 'subscription'` with Stripe price ID
- Balance record created with initial balance (enterprise: $100, bypass: $100, standard: $0)

**Integration Points:**
- Uses master Twilio credentials for subaccount management
- Creates records in `organizations`, `organization_balances`, `softphone_extensions`
- Calls autodialer to register new organization
- Provisions phone numbers via `purchaseNewDID`

---

#### Organization Domain Integration Summary

| Service | Primary Use Case | Key Dependencies |
|---------|------------------|------------------|
| **OrganizationService** | Org creation with RBAC setup | RoleService, RBACService, telephony |
| **OrganizationAdminService** | Admin role management | RoleService, RBACService |
| **OrganizationApprovalService** | Approval workflows | NotificationService, OrganizationService |
| **OrganizationDeletionService** | Safe org deletion | Twilio master client, all related tables |
| **OrganizationIndustryAdminService** | Industry changes | IndustryTemplateService, templates config |
| **MasterOrganizationService** | Cross-org admin | Twilio, autodialer, DeletionService |

**Security Model:**
- All services use `SUPABASE_SERVICE_ROLE_KEY` for elevated access
- OrganizationAdminService validates admin permissions before changes
- MasterOrganizationService requires `master_admin` system role
- Twilio credentials encrypted with `encrypt()` utility
- All operations logged to audit trail

**Database Tables:**
- `organizations` - Core organization records
- `organization_balances` - Balance and billing info
- `organization_approval_requests` - Approval workflow state
- `organization_backups` - Configuration backups for rollback
- `roles`, `role_permissions`, `user_roles` - RBAC system
- `audit_logs` - Operation audit trail

---

### 4.12 DID & Phone Number Management

**Purpose:** Comprehensive management of Direct Inward Dialing (DID) phone numbers including provisioning, billing, daily call limits, and Twilio integration. This system enables organizations to manage their phone number inventory, track usage, and automate billing cycles.

---

#### 4.12.1 DIDService (Core DID Operations)

**Purpose:** Main business logic for DID provisioning and lifecycle management. Integrates with carrier adapters (Twilio) for searching, purchasing, configuring, and releasing phone numbers.

**File:** `telephony/services/DIDService.js`

**Key Methods:**

| Method | Description | Returns |
|--------|-------------|---------|
| `getCarrierAdapter(organizationId, carrierName)` | Gets carrier adapter for organization's Twilio subaccount | Carrier adapter instance |
| `searchAvailableNumbers(organizationId, filters, carrierName)` | Search for available DIDs by area code, region, or capabilities | Available numbers with pricing |
| `purchaseNumber(organizationId, phoneNumber, config, userId)` | Purchase a DID from carrier and register in database | Purchase result with costs |
| `releaseNumber(organizationId, phoneNumberId, userId)` | Release a DID back to carrier and mark as released | Release confirmation |
| `configureNumber(organizationId, phoneNumberId, config, userId)` | Configure webhooks, TwiML app, voice/SMS URLs | Configuration result |
| `listOrganizationNumbers(organizationId, filters)` | List all DIDs owned by organization with optional filters | Array of phone numbers |

**Search Caching System:**
- SHA-256 hash-based cache keys for search results
- Cache stored in `did_search_cache` table with expiration
- Prevents redundant Twilio API calls for repeated searches

**Webhook Configuration:**
- Uses `EnvironmentService` for environment-aware webhook URLs
- Validates webhook URLs against allowed domain whitelist
- Configures voice URL, SMS URL, status callback, and fallback URLs

**Audit Trail:**
- All operations logged via `_createAuditLog()` helper
- Tracks: action type, resource ID, details, status, user ID

**Integration Points:**
- `CarrierFactory` for creating Twilio adapters
- `BillingService` for balance checks and usage records
- `EnvironmentService` for webhook URL configuration
- `encryption.js` for credential decryption

---

#### 4.12.2 dids.js (DID Operations Module)

**Purpose:** Core module providing Twilio client initialization, geographic area code fallback logic, and DID lookup operations. Serves as the foundation for all DID-related telephony operations.

**File:** `telephony/services/dids.js`

**Key Functions:**

| Function | Description | Returns |
|----------|-------------|---------|
| `getTwilioClientForOrganization(organization_id)` | Creates authenticated Twilio client for org's subaccount | Twilio client instance |
| `purchaseNewDID(areaCode, organizationId)` | Purchase new DID with fallback area code logic | Phone number string |
| `getAvailableDIDsForOrganization(organizationId, targetAreaCode)` | Find available DIDs matching area code with fallbacks | Array of available numbers |
| `isAreaCodeCached(areaCode, organizationId)` | Check negative cache for failed lookups | Boolean |

**Geographic Area Code Fallback System:**

The module includes a comprehensive 400+ area code fallback map organized by:
- Metropolitan areas (Detroit, NYC, LA, SF, etc.)
- State boundaries and regional relationships
- Geographic proximity for caller ID matching

| Region | Primary Codes | Fallback Strategy |
|--------|---------------|-------------------|
| Detroit Metro | 313, 248, 586, 734, 810 | Oakland → Macomb → SW Metro → Flint |
| NYC Metro | 212, 646, 718, 347, 917 | Manhattan overlays → Outer boroughs |
| Los Angeles | 213, 323, 310, 818, 626 | Central → West → Valley → East |
| Chicago | 312, 773, 708, 847, 630 | Downtown → Suburbs → W/N suburbs |

**Negative Caching:**
- 5-minute TTL for failed area code lookups
- Prevents repeated database queries for unavailable DIDs
- Cache key format: `areaCode:organizationId`

**Auto-Provisioning Cooldowns:**
- In-memory cooldown tracker for provisioning attempts
- Prevents rapid repeated provisioning on failures

---

#### 4.12.3 DIDManagementService (Admin DID Management)

**Purpose:** Master admin capabilities for cross-organization DID management including listing all DIDs across master and subaccounts, moving DIDs between accounts, and deprovisioning.

**File:** `admin/services/DIDManagementService.js`

**Key Methods:**

| Method | Description | Returns |
|--------|-------------|---------|
| `getAllDIDs(options)` | Paginated list of DIDs across all accounts | DIDs with pagination + summary |
| `moveDID({ phoneNumberSid, fromOrgId, toOrgId })` | Atomic transfer of DID between Twilio accounts | Transfer result |
| `releaseDID({ phoneNumberSid, organizationId })` | Deprovision and remove DID from Twilio | Release confirmation |
| `getTwilioClientForOrg(orgId)` | Get authenticated Twilio client for organization | Twilio client |

**DID Transfer Flow (moveDID):**
1. Validate source and destination are different
2. Fetch phone number to verify ownership in source account
3. Check for active calls (in-progress, ringing, queued) - **blocks transfer if active**
4. Get destination account SID and TwiML app SID
5. Store original config for potential rollback
6. Atomic transfer via Twilio master client update
7. Update database with new organization ownership
8. Rollback Twilio transfer if database update fails
9. Create audit log entry

**Security Features:**
- Verifies DID ownership before any operation
- Active call detection prevents transfer during conversations
- Fail-closed approach: blocks operation if active call check fails
- TwiML app configuration updated on transfer to prevent misrouting
- Full configuration rollback on failure

**Filter Options for getAllDIDs:**

| Option | Description |
|--------|-------------|
| `search` | Search by phone number, friendly name, or org name |
| `organizationId` | Filter by specific org or 'master' for master account |
| `status` | Filter by DID status |
| `page`, `limit` | Pagination (default: 100 per page) |

---

#### 4.12.4 DIDCallLimitService (Call Limits per DID)

**Purpose:** Manages daily call limits for DIDs to prevent spam marking and carrier blocking. Tracks call counts per DID per day and enforces configurable limits.

**File:** `telephony/services/DIDCallLimitService.js`

**Key Methods:**

| Method | Description | Returns |
|--------|-------------|---------|
| `getOrganizationSettings(organizationId)` | Get org's DID call limit configuration | { dailyCallLimit, limitEnabled } |
| `canDIDMakeCall(phoneNumber, organizationId, callDate)` | Check if DID can make calls today | Boolean |
| `incrementDIDCallCount(orgId, phoneNumberId, didNumber, callDate)` | Increment daily call count for DID | New call count |
| `getDIDCallCount(didNumber, date)` | Get current call count for DID on date | Number |
| `getDIDsNearLimit(organizationId, thresholdPercent)` | Find DIDs approaching their daily limit | Array of DIDs with counts |
| `resetDIDCallCount(didNumber, date)` | Reset call count for specific DID | Success boolean |

**Organization Settings:**
- `did_daily_call_limit` - Max calls per DID per day (default: 200)
- `did_call_limit_enabled` - Whether limits are enforced (default: true)
- Settings cached for 5 minutes

**Call Count Caching:**
- 30-second cache for call count checks
- Provides accurate real-time enforcement without database overload
- Cache key format: `didNumber:date`

**Database Integration:**
- Uses `did_daily_call_tracking` table
- Columns: phone_number, call_date, call_count, organization_id

---

#### 4.12.5 DIDDailyResetService (Daily Reset Logic)

**Purpose:** Automated daily reset of DID call counts at midnight. Cleans up the `did_daily_call_tracking` table to reset call limits for the new day.

**File:** `telephony/services/DIDDailyResetService.js`

**Key Methods:**

| Method | Description | Returns |
|--------|-------------|---------|
| `start()` | Start the daily reset scheduler | void |
| `stop()` | Stop the reset scheduler | void |
| `performDailyReset()` | Execute the daily reset of call counts | void |
| `manualReset()` | Trigger manual reset for testing/emergency | void |
| `getStatus()` | Get service status and next reset time | Status object |
| `getNextResetTime()` | Calculate next scheduled reset | ISO timestamp |

**Reset Process:**
1. Calculate next midnight from current time
2. Schedule first reset at midnight
3. After first reset, schedule recurring resets every 24 hours
4. Delete all records with `call_date < today`
5. Log statistics before and after cleanup

**Operational Features:**
- Timezone-aware midnight calculation
- Pre-cleanup statistics logging (record count, total calls)
- Post-cleanup verification of remaining today's records
- Optional archiving support (commented, can be enabled)

---

#### 4.12.6 PhoneNumberBillingService (Phone Number Billing)

**Purpose:** Handles monthly DID billing, renewals, grace periods, and deprovisioning for unpaid numbers. Integrates with Stripe for payment processing and auto-refill.

**File:** `telephony/services/PhoneNumberBillingService.js`

**Key Methods:**

| Method | Description | Returns |
|--------|-------------|---------|
| `processDailyBilling()` | Main entry point for daily billing job | void |
| `processOrganizationBilling(orgId, phoneNumbers)` | Process billing for all org's phone numbers | void |
| `chargePhoneNumber(phoneNumber)` | Charge monthly fee for single DID | void |
| `startGracePeriod(orgId, phoneNumbers, errorMessage)` | Enter grace period on payment failure | void |
| `incrementGracePeriodRetry(phoneNumber, errorMessage)` | Track retry attempts during grace | void |
| `processGracePeriodExpirations()` | Deprovision numbers with expired grace | void |
| `deprovisionPhoneNumber(phoneNumber)` | Release DID from Twilio due to non-payment | void |

**Billing Constants:**
- `MONTHLY_COST_CENTS`: 150 ($1.50 per DID per month)
- `GRACE_PERIOD_DAYS`: 30 days
- `MAX_RETRY_ATTEMPTS`: 30 (one per day during grace)

**Daily Billing Flow:**
1. Find active phone numbers due for billing (next 24 hours)
2. Find grace period numbers needing retry attempts
3. Group by organization for batch processing
4. For each org: check balance → attempt auto-refill if insufficient → charge
5. Process grace period expirations

**Grace Period Behavior:**
- Triggered when payment charge fails (not just insufficient balance)
- 30-day grace period with daily retry attempts
- Notifications sent at milestone retries (3, 6 days)
- Email alerts to org admins on grace period start
- Number deprovisioned after grace period expires

**Negative Balance Handling:**
- Always charges even when auto-refill fails
- Creates negative balances to ensure billing isn't silently waived
- `allowNegativeBalance: true` passed to debit operations

**Usage Record Tracking:**
- Creates `usage_records` entries for DID billing
- Enables DID charges to appear in billing summaries
- Links to balance transactions for audit trail

---

#### 4.12.7 TwilioProvisioningService (Twilio Number Provisioning)

**Purpose:** Full Twilio infrastructure provisioning for organizations including subaccount creation, API key generation, TwiML app setup, and phone number acquisition.

**File:** `organizations/services/TwilioProvisioningService.js`

**Key Methods:**

| Method | Description | Returns |
|--------|-------------|---------|
| `provisionTwilioForOrganization(orgId, orgName)` | Create complete Twilio subaccount setup | { success, subaccountSid, apiKeySid, twimlAppSid } |
| `provisionPhoneNumber(orgId, preferredAreaCodes)` | Acquire phone number for organization | Phone number string |
| `createBalanceRecord(orgId, options)` | Create organization balance record | Boolean success |
| `fullProvisionOrganization(orgId, orgName, options)` | Complete provisioning workflow | { twilio, phoneNumber, balance } |
| `isAvailable()` | Check if master Twilio client is configured | Boolean |

**Twilio Provisioning Flow:**
1. Create Twilio subaccount under master account
2. Create API key + secret for subaccount authentication
3. Create TwiML application with voice webhook URL
4. Encrypt auth token and API secret
5. Update organization record with all credentials
6. Automatic rollback: close subaccount if any step fails

**Phone Number Provisioning:**
- Attempts preferred area codes in order: 810, 586, 248, 313 (Michigan)
- Falls back through area code list until successful
- Uses `purchaseNewDID` from dids.js module

**Balance Record Creation:**

| Option | Default | Description |
|--------|---------|-------------|
| `initialBalance` | 0 | Starting balance in dollars |
| `creditLimit` | 0 | Credit limit for overdraft |
| `billingModel` | 'subscription' | 'subscription' or 'enterprise' |
| `stripeCustomerId` | null | Stripe customer for auto-refill |

**Full Provisioning Options:**

| Option | Default | Description |
|--------|---------|-------------|
| `provisionPhoneNumber` | true | Auto-acquire phone number |
| `createBalance` | true | Create balance record |
| `billingModel` | 'subscription' | Billing model type |
| `stripeCustomerId` | null | Stripe customer ID |
| `preferredAreaCodes` | [810, 586, 248, 313] | Area code preferences |

---

#### DID & Phone Number Management Integration Summary

| Service | Primary Use Case | Key Dependencies |
|---------|------------------|------------------|
| **DIDService** | DID lifecycle management | CarrierFactory, BillingService, encryption |
| **dids.js** | Twilio client + area code fallback | Supabase, Twilio SDK, encryption |
| **DIDManagementService** | Cross-org DID admin | Master Twilio client, Supabase |
| **DIDCallLimitService** | Daily call limit enforcement | Supabase, organization settings |
| **DIDDailyResetService** | Midnight call count reset | Supabase, scheduler |
| **PhoneNumberBillingService** | Monthly DID billing | BillingService, StripeService, Twilio |
| **TwilioProvisioningService** | Twilio subaccount setup | Master Twilio client, encryption |

**Database Tables:**
- `phone_numbers` - DID inventory with billing status, next billing date
- `did_daily_call_tracking` - Daily call counts per DID
- `did_search_cache` - Cached Twilio search results
- `organizations` - Twilio credentials (encrypted)
- `organization_balances` - Billing balance and auto-refill settings
- `usage_records` - DID billing transaction records
- `audit_logs` - All DID operations audit trail

**Security Model:**
- All services use `SUPABASE_SERVICE_ROLE_KEY` for elevated access
- Twilio credentials encrypted with `encrypt()` utility before storage
- API Key/Secret preferred over Auth Token for enhanced security
- Active call detection prevents disruptive DID operations
- Ownership verification before any DID modification

---

### 4.13 Notification Services

**Purpose:** Comprehensive notification system for in-app alerts, milestone celebrations, onboarding sequences, system broadcasts, and weekly digests. Supports organization-wide and user-specific notifications with priority levels, cooldown management, and template-based message generation.

**Location:** `src/domains/notifications/services/`

---

#### 4.13.1 NotificationService (Core Notification Management)

**Purpose:** Core notification management service handling creation, retrieval, status updates, and template-based message generation for all notification types.

**File:** `notifications/services/NotificationService.js`

**Key Methods:**

| Method | Description | Returns |
|--------|-------------|---------|
| `createNotification(data)` | Create a new notification with full parameters | { success, notification } |
| `createFromTemplate(templateName, orgId, vars, userId, options)` | Create notification from predefined template | { success, notification } |
| `getNotifications(filters)` | Fetch notifications with filtering and pagination | Array of notifications |
| `getNotificationById(id)` | Get single notification by ID | Notification object or null |
| `findActiveNotificationByType(orgId, typeId)` | Find unarchived notification for deduplication | Notification or null |
| `markAsRead(notificationId, userId)` | Mark notification as read | { success, notification } |
| `markAsArchived(notificationId, userId)` | Archive a notification | { success, notification } |
| `markAllAsRead(orgId, userId, filters)` | Bulk mark notifications as read | { success, count } |
| `archiveAllDismissible(orgId, userId)` | Archive all dismissible notifications | { success, archivedCount } |
| `getNotificationSummary(orgId, userId)` | Get notification counts by status/severity | Summary object |
| `getNotificationTypes(activeOnly)` | List available notification types | Array of types |
| `updateNotificationMessage(id, message, metadata)` | Update existing notification content | { success, notification } |
| `deleteNotification(id, orgId)` | Delete a notification | { success, notificationId } |

**Notification Data Structure:**

| Field | Type | Description |
|-------|------|-------------|
| `organizationId` | UUID | Target organization |
| `userId` | UUID | Target user (null = org-wide) |
| `typeId` | String | Notification type identifier |
| `severity` | Enum | critical, warning, info, success |
| `title` | String | Notification headline |
| `message` | String | Detailed message content |
| `actionUrl` | String | Optional deep link for action |
| `actionLabel` | String | Call-to-action button text |
| `metadata` | JSONB | Additional structured data |
| `expiresAt` | Timestamp | Auto-expiration time (optional) |

**Severity Levels:**

| Level | Use Case | Visual Treatment |
|-------|----------|------------------|
| `critical` | System outage, balance exhausted, payment failed | Red banner, persistent |
| `warning` | Low balance, high failure rate, SLA approaching | Yellow/orange, requires attention |
| `info` | Feature updates, tips, milestones | Blue, dismissible |
| `success` | Achievement unlocked, payment successful | Green, auto-dismiss after view |

**Non-Dismissible Notification Types:**
- `low_balance_warning` - Must add funds to dismiss
- `balance_exhausted` - Critical billing notification
- `critical_balance` - Requires immediate action

---

#### 4.13.2 BroadcastNotificationService (Admin Broadcasting)

**Purpose:** Manual notification broadcasting for platform administrators to send announcements to specific organizations or all tenants simultaneously.

**File:** `notifications/services/BroadcastNotificationService.js`

**Key Methods:**

| Method | Description | Returns |
|--------|-------------|---------|
| `broadcastToOrganizations(params)` | Send notification to specific org IDs | { success, results } |
| `broadcastToAllOrganizations(params)` | Broadcast to all active organizations | { success, results } |
| `getBroadcastHistory({ limit, offset })` | Retrieve past broadcast campaigns | { broadcasts, total } |
| `getBroadcastStats(broadcastId)` | Get read/unread statistics | { stats } |

**Broadcast Parameters:**

| Parameter | Type | Description |
|-----------|------|-------------|
| `organizationIds` | Array | Target organization UUIDs |
| `title` | String | Broadcast title |
| `message` | String | Broadcast content |
| `severity` | Enum | critical, warning, info, success |
| `category` | String | product_update, feature_discovery, maintenance, system |
| `actionUrl` | String | Optional link |
| `actionLabel` | String | Optional CTA text |
| `autoExpireHours` | Number | Hours until auto-expiration |
| `broadcastBy` | UUID | Admin user who initiated broadcast |

**Broadcast Categories:**

| Category | Template Used | Purpose |
|----------|---------------|---------|
| `product_update` | product_update_new_feature | New feature announcements |
| `feature_discovery` | feature_discovery_texting | Highlight existing features |
| `maintenance` | product_update_maintenance | Scheduled maintenance notices |
| `improvement` | product_update_improvement | Enhancement announcements |
| `system` | onboarding_welcome | General system notifications |

**Broadcast History Tracking:**
- Groups notifications by broadcast timestamp
- Tracks read/unread status per organization
- Identifies broadcaster user for audit trail

---

#### 4.13.3 MilestoneNotificationService (Achievement Tracking)

**Purpose:** Tracks and celebrates organizational achievements with gamification elements. Awards milestones for call volume, successful transfers, and performance metrics.

**File:** `notifications/services/MilestoneNotificationService.js`

**Key Methods:**

| Method | Description | Returns |
|--------|-------------|---------|
| `checkAnd100CallsMilestone(orgId, orgName)` | Award 100 calls achievement | { success } or { skipped } |
| `checkAnd1000CallsMilestone(orgId, orgName)` | Award 1,000 calls achievement | { success } or { skipped } |
| `checkAndSendFirstTransferMilestone(orgId, orgName, target)` | Award first warm transfer | { success } or { skipped } |
| `checkAndSendPerfectWeekMilestone(orgId, orgName, rate, calls)` | Award 95%+ answer rate week | { success } or { skipped } |
| `processAllMilestones()` | Nightly job to check all orgs | { call_milestones, perfect_weeks, errors } |

**Milestone Tiers:**

| Milestone | Threshold | Tier | Repeat |
|-----------|-----------|------|--------|
| `100_calls` | 100 total calls | Bronze | Once ever |
| `1000_calls` | 1,000 total calls | Silver | Once ever |
| `first_transfer` | First successful transfer | Bronze | Once ever |
| `perfect_week` | 95%+ answer rate, 20+ calls | Gold | Weekly |

**Achievement Metadata:**

| Field | Description |
|-------|-------------|
| `achievement_name` | Unique milestone identifier |
| `achievement_tier` | bronze, silver, gold |
| `total_calls` | Call count at time of award |
| `answer_rate` | Performance metric (for perfect week) |
| `auto_generated` | Always true for milestones |

**Deduplication:**
- Queries existing notifications by `achievement_name` in metadata
- Perfect week allows re-award after 7 days
- Call milestones only awarded once per organization

---

#### 4.13.4 NotificationIntegrationService (Critical System Events)

**Purpose:** Integration layer for triggering P0/P1 critical notifications from other system services. Includes cooldown management to prevent notification spam.

**File:** `notifications/services/NotificationIntegrationService.js`

**Key Methods:**

| Method | Description | Priority | Cooldown |
|--------|-------------|----------|----------|
| `onBalanceExhausted(params)` | Balance depleted alert | P0 | 30 min |
| `onPaymentFailed(params)` | Payment processing failure | P0 | 1 hour |
| `onHighFailureRate(params)` | Call failure rate threshold exceeded | P0 | 30 min |
| `onQueueOverflow(params)` | Call queue capacity reached | P0 | 15 min |
| `onLowBalanceWarning(params)` | Balance below threshold | P1 | 4 hours |
| `onDIDAllocationFailed(params)` | Phone number provisioning failure | P1 | None |
| `onUnusualActivity(params)` | Suspicious activity detected | P1 | None |
| `shouldSendNotification(orgId, type)` | Check cooldown status | N/A | N/A |
| `clearCooldown(orgId, type)` | Manual cooldown reset | N/A | N/A |
| `getCooldownStatus(orgId, type)` | Get remaining cooldown | N/A | N/A |

**Cooldown Configuration:**

| Notification Type | Cooldown Period | Rationale |
|-------------------|-----------------|-----------|
| `balance_exhausted` | 30 minutes | Urgent but prevent panic spam |
| `payment_failed` | 1 hour | Allow payment method update time |
| `high_failure_rate` | 30 minutes | Ongoing issue monitoring |
| `queue_overflow` | 15 minutes | Rapidly changing condition |
| `low_balance_warning` | 4 hours | Not immediately critical |

**Deduplication for Low Balance:**
- Database-level check for existing active notification
- Updates existing notification balance amount instead of creating duplicate
- Ensures only one low balance banner displayed at a time

**Integration Points:**
- `BillingService` → `onBalanceExhausted`, `onPaymentFailed`, `onLowBalanceWarning`
- `AutodialerService` → `onHighFailureRate`, `onQueueOverflow`
- `DIDService` → `onDIDAllocationFailed`
- `SecurityService` → `onUnusualActivity`

---

#### 4.13.5 OnboardingNotificationService (Welcome Sequences)

**Purpose:** Automated onboarding notification sequences for new organizations. Sends welcome messages and engagement reminders based on time since signup and feature adoption.

**File:** `notifications/services/OnboardingNotificationService.js`

**Key Methods:**

| Method | Description | Trigger Timing |
|--------|-------------|----------------|
| `sendWelcomeNotification(params)` | Welcome message with CTA | Immediate on org creation |
| `sendFirstCampaignReminder(params)` | Prompt to create first campaign | 72 hours after signup |
| `sendReceptionistSetupReminder(params)` | Prompt to set up AI receptionist | 120 hours after signup |
| `processOnboardingReminders()` | Daily cron job for all orgs | Run daily |

**Onboarding Steps:**

| Step | Trigger | Template | Action URL |
|------|---------|----------|------------|
| 1 | Organization created | `onboarding_welcome` | /campaigns/create |
| 2 | No campaigns after 72h | `onboarding_first_campaign_reminder` | /campaigns/create |
| 3 | No receptionist after 120h | `onboarding_setup_receptionist` | /receptionist/create |

**Skip Conditions:**
- Step 2 skipped if organization already has campaigns
- Step 3 skipped if organization already has AI receptionists
- Reminders only sent once (tracked via metadata trigger field)

**Metadata Tracking:**

| Field | Description |
|-------|-------------|
| `onboarding_step` | 1, 2, or 3 |
| `auto_generated` | Always true |
| `trigger` | organization_created, no_campaigns_72h, no_receptionist_120h |

---

#### 4.13.6 StaffNotificationService (Internal Staff Alerts)

**Purpose:** Real-time notifications for internal staff including campaign progress alerts, prompt engineer requests, support tickets, and system alerts. Integrates with Socket.IO for live updates.

**File:** `notifications/services/StaffNotificationService.js`

**Key Methods:**

| Method | Description | Severity Logic |
|--------|-------------|----------------|
| `createNotification(params)` | Generic staff notification | Based on severity param |
| `notifyCampaignProgress(params)` | Campaign completion warnings | ≥95% = critical, else warning |
| `notifyPromptEngineerRequest(params)` | Prompt engineer help request | Based on urgency param |
| `notifySupportTicket(params)` | New support ticket created | Based on ticket priority |
| `notifySystemAlert(params)` | System-level alerts | Based on severity param |
| `setSocketIO(io)` | Configure Socket.IO instance | N/A |

**Staff Notification Types:**

| Type | Purpose | Socket Event |
|------|---------|--------------|
| `campaign_progress` | Campaign running low on leads | `staff:notification` |
| `prompt_engineer_request` | Customer needs prompt help | `staff:notification` |
| `support_ticket` | New support ticket created | `staff:notification` |
| `system_alert` | Platform-wide system alerts | `staff:notification` |

**Campaign Progress Alert:**

| Progress | Severity | Message |
|----------|----------|---------|
| ≥95% | critical | Needs more leads immediately |
| <95% | warning | Will need more leads soon |

**Real-Time Delivery:**
- Broadcasts via Socket.IO namespace `/staff-notifications`
- Event name: `staff:notification`
- All connected staff clients receive updates instantly
- Persisted to `staff_notifications` table for history

**Notification Structure:**

| Field | Type | Description |
|-------|------|-------------|
| `id` | UUID | Notification ID |
| `type` | String | Notification type |
| `title` | String | Alert title |
| `message` | String | Alert details |
| `severity` | Enum | critical, warning, info |
| `metadata` | Object | Context data with actionUrl |
| `createdAt` | Timestamp | Creation time |
| `readAt` | Timestamp | When marked read |
| `dismissedAt` | Timestamp | When dismissed |

---

#### 4.13.7 WeeklyDigestService (Weekly Summaries)

**Purpose:** Generates and sends weekly performance digest notifications summarizing calls, leads, transfers, and top-performing campaigns for each organization.

**File:** `notifications/services/WeeklyDigestService.js`

**Key Methods:**

| Method | Description | Returns |
|--------|-------------|---------|
| `sendWeeklyDigest(orgId, orgName)` | Generate and send digest for one org | { success } or { skipped } |
| `processAllWeeklyDigests()` | Process digests for all orgs | { sent, skipped, errors } |

**Digest Metrics:**

| Metric | Source Table | Calculation |
|--------|--------------|-------------|
| `total_calls` | calls | Count of calls in last 7 days |
| `new_leads` | leads | Count of leads created in last 7 days |
| `transfers_completed` | call_transfers | Count of successful transfers |
| `top_performing_campaign` | campaigns | Campaign with most calls |

**Skip Conditions:**
- No activity (0 calls AND 0 new leads) → digest not sent
- Prevents sending empty summaries

**Digest Metadata:**

| Field | Description |
|-------|-------------|
| `digest_type` | "weekly" |
| `week_start` | ISO timestamp 7 days ago |
| `week_end` | Current ISO timestamp |
| `metrics` | Object with all calculated metrics |
| `auto_generated` | Always true |

**Scheduling:**
- Designed for Friday morning execution
- Run via cron job calling `processAllWeeklyDigests()`
- Iterates all active organizations

---

#### Notification Services Integration Summary

| Service | Primary Use Case | Trigger Method |
|---------|------------------|----------------|
| **NotificationService** | Core CRUD, templates, status management | Direct API calls |
| **BroadcastNotificationService** | Admin announcements | Master Admin dashboard |
| **MilestoneNotificationService** | Achievement celebrations | Nightly cron job |
| **NotificationIntegrationService** | Critical system alerts | Other service integrations |
| **OnboardingNotificationService** | New org engagement | Daily cron job |
| **StaffNotificationService** | Internal staff alerts | Event-driven + Socket.IO |
| **WeeklyDigestService** | Performance summaries | Weekly cron job |

**Database Tables:**

| Table | Purpose |
|-------|---------|
| `notifications` | All organization/user notifications |
| `notification_types` | Template definitions |
| `staff_notifications` | Internal staff alerts |

**Delivery Channels:**

| Channel | Services Using |
|---------|----------------|
| In-App (Database) | All services |
| Real-Time (Socket.IO) | StaffNotificationService |
| Email | WeeklyDigestService (via templates) |

**Cooldown & Deduplication:**
- In-memory cooldown tracking in NotificationIntegrationService
- Database-level deduplication for low balance warnings
- Achievement tracking via metadata queries in MilestoneNotificationService
- One-time onboarding reminders via trigger metadata

---

### 4.14 Carrier & Messaging Layer

**Purpose:** Multi-provider SMS messaging abstraction layer enabling seamless provider switching, automatic failover between carriers, and unified messaging operations across Twilio and Telnyx.

**Location:** `src/domains/texting/services/`

---

#### 4.14.1 MessagingProvider (Abstract Base Class)

**Purpose:** Abstract base class defining the contract for all messaging provider implementations. Establishes a unified interface for SMS operations across different carriers.

**File:** `texting/services/MessagingProvider.js`

**Abstract Methods:**

| Method | Parameters | Description |
|--------|------------|-------------|
| `sendSMS(params)` | `{ organizationId, toPhone, body, fromPhone, messagingProfileId }` | Send SMS message |
| `getDeliveryStatus(orgId, messageId)` | organizationId, messageId | Retrieve delivery status |
| `createMessagingProfile(orgId, name, webhookUrl)` | organizationId, name, optional webhookUrl | Create carrier-specific messaging profile |
| `assignPhoneNumbers(orgId, profileId, phoneNumbers)` | organizationId, profileId, phoneNumbers[] | Assign DIDs to messaging profile |
| `getMessagingProfile(orgId, profileId)` | organizationId, profileId | Retrieve messaging profile details |
| `validateWebhookSignature(signature, url, params)` | signature, url, params | Validate inbound webhook authenticity |

**Helper Methods:**

| Method | Description | Returns |
|--------|-------------|---------|
| `normalizeMessageResponse(response)` | Standardizes carrier response to common format | Normalized response object |
| `normalizeDeliveryStatus(status)` | Maps carrier-specific status to standard status | `queued`, `sending`, `sent`, `delivered`, `failed` |

**Delivery Status Mapping:**

| Carrier Status | Normalized Status |
|----------------|-------------------|
| `queued` | `queued` |
| `sending` | `sending` |
| `sent` | `sent` |
| `delivered` | `delivered` |
| `undelivered` | `failed` |
| `failed` | `failed` |
| `delivery_failed` | `failed` |
| `delivery_unconfirmed` | `sent` |

---

#### 4.14.2 TelnyxMessagingService (Telnyx SMS Provider)

**Purpose:** Telnyx-specific implementation of the MessagingProvider interface. Handles SMS sending, delivery tracking, messaging profile management, and webhook validation for Telnyx carrier.

**File:** `texting/services/TelnyxMessagingService.js`

**Key Methods:**

| Method | Description | Returns |
|--------|-------------|---------|
| `sendSMS(params)` | Send SMS via Telnyx API | `{ success, messageId, status, provider: 'telnyx' }` |
| `getDeliveryStatus(orgId, messageId)` | Fetch message delivery status | Delivery status object or null |
| `createMessagingProfile(orgId, name, webhookUrl)` | Create Telnyx Messaging Profile | `{ success, profileId, friendlyName }` |
| `assignPhoneNumbers(orgId, profileId, phoneNumberIds)` | Assign DIDs to messaging profile | Array of assignment results |
| `getMessagingProfile(orgId, profileId)` | Retrieve profile details | Profile object or null |
| `listPhoneNumbers(orgId, messagingProfileId)` | List phone numbers optionally filtered by profile | Array of phone numbers |
| `getClientForOrganization(orgId)` | Get org-specific or master Telnyx client | Telnyx client instance |
| `lookupMessagingProfileForNumber(phoneNumber)` | Auto-resolve messaging profile from sender DID | Profile object or null |
| `validateWebhookSignature(signature, payload, signingSecret)` | Validate Telnyx webhook HMAC | boolean |

**Multi-Tenant Client Resolution:**

```
1. Check organization_sms_settings for org-specific Telnyx API key
2. If org has own key → Create Telnyx client with org credentials
3. If no org key → Use master Telnyx credentials
4. Cache client for 5 minutes per organization
```

**Phone Number Normalization:**

| Input Format | Output Format |
|--------------|---------------|
| `5551234567` (10 digits) | `+15551234567` |
| `15551234567` (11 digits starting with 1) | `+15551234567` |
| `+15551234567` (already E.164) | `+15551234567` |

**Messaging Profile Auto-Resolution:**
- When `fromPhone` is provided but no `messagingProfileId`
- Queries `phone_numbers` table joined with `telnyx_messaging_profiles`
- Only uses profiles with `status = 'approved'`
- Enables A2P 10DLC compliance by auto-associating registered profiles

**Environment Variables:**

| Variable | Purpose |
|----------|---------|
| `TELNYX_API_KEY` | Master Telnyx API key |
| `SUPABASE_URL` | Database connection |
| `SUPABASE_SERVICE_ROLE_KEY` | Database service role key |

---

#### 4.14.3 TwilioMessagingService (Twilio SMS Provider)

**Purpose:** Twilio-specific implementation for SMS operations. Integrates with Twilio Messaging Services for A2P 10DLC compliance, phone number pooling, and advanced opt-out handling.

**File:** `texting/services/TwilioMessagingService.js`

**Key Methods:**

| Method | Description | Returns |
|--------|-------------|---------|
| `sendSMS(params)` | Send SMS via Twilio API | `{ success, messageSid, status }` |
| `getDeliveryStatus(orgId, messageSid)` | Fetch message delivery status | Delivery status object or null |
| `createMessagingService(orgId, friendlyName, a2pCampaignSid)` | Create Twilio Messaging Service | `{ success, serviceSid, friendlyName }` |
| `assignPhoneNumbers(orgId, serviceSid, phoneNumbers)` | Assign DIDs to Messaging Service | Array of assignment results |
| `enableAdvancedOptOut(orgId, serviceSid)` | Configure messaging service settings | `{ success, serviceSid }` |
| `getMessagingService(orgId, serviceSid)` | Retrieve service details | Service object or null |
| `validateTwilioSignature(signature, url, params)` | Validate Twilio webhook signature | boolean |

**Sender Resolution Priority:**

| Priority | Configuration | Usage |
|----------|---------------|-------|
| 1 | `messagingServiceSid` | A2P compliant, number pooling enabled |
| 2 | `fromPhone` | Direct phone number sending |
| 3 | Error | One of above must be provided |

**Advanced Messaging Service Features:**

| Feature | Value | Description |
|---------|-------|-------------|
| `areaCodeGeomatch` | true | Match sender area code to recipient |
| `mmsConverter` | true | Auto-convert MMS for incompatible carriers |
| `smartEncoding` | true | Optimize character encoding |
| `stickySender` | true | Consistent sender per recipient |
| `fallbackToLongCode` | true | Fallback if primary number unavailable |
| `validityPeriod` | 14400 | Message validity (4 hours) |

**Multi-Tenant Client Resolution:**
- Uses `getTwilioClientForOrganization()` from telephony domain
- Supports org-specific Twilio subaccounts
- Falls back to master account credentials

**Environment Variables:**

| Variable | Purpose |
|----------|---------|
| `TWILIO_MASTER_ACCOUNT_SID` | Master Twilio Account SID |
| `TWILIO_MASTER_AUTH_TOKEN` | Master Twilio Auth Token |

---

#### 4.14.4 MessagingProviderResolver (Provider Selection & Failover)

**Purpose:** Central orchestrator for SMS delivery that handles provider selection per organization, automatic failover between carriers, health monitoring, and capability-based routing.

**File:** `texting/services/MessagingProviderResolver.js`

**Provider Selection Methods:**

| Method | Description | Returns |
|--------|-------------|---------|
| `getProviderForOrganization(orgId)` | Resolve preferred provider for org | Provider instance |
| `getProvider(providerName)` | Get provider by name | Provider instance |
| `getSupportedProviders()` | List available providers | `['twilio', 'telnyx']` |
| `isProviderAvailable(providerName)` | Check if provider is configured | boolean |

**SMS Operations with Failover:**

| Method | Description | Returns |
|--------|-------------|---------|
| `sendSMS(organizationId, params)` | Send SMS with automatic failover | `{ success, provider, usedFallback }` |
| `getDeliveryStatus(orgId, messageId, providerName)` | Get delivery status | Delivery status object |

**Failover Flow:**

```
1. Resolve primary provider from organization_sms_settings
2. Attempt send via primary provider
3. On failure:
   a. Record failure in history
   b. Check if failover enabled for org
   c. Check if fallback provider is available
   d. Attempt send via fallback provider
4. On fallback failure:
   a. Record both failures
   b. Throw combined error with both provider errors
5. On any success:
   a. Record success (clears old failures)
   b. Return result with provider info
```

**Failure Tracking:**

| Configuration | Value | Description |
|---------------|-------|-------------|
| `failureThreshold` | 3 | Failures before degraded status |
| `failureWindowMs` | 5 minutes | Sliding window for failure tracking |
| `cacheExpiry` | 5 minutes | Provider cache TTL |

**Health Monitoring Methods:**

| Method | Description | Returns |
|--------|-------------|---------|
| `getProviderHealth(providerName)` | Get single provider health | `{ status, available, healthy, recentFailures }` |
| `getAllProvidersHealth()` | Get all providers health | Object with all provider statuses |
| `clearCache(organizationId)` | Clear provider cache | void |

**Provider Health Statuses:**

| Status | Condition | Description |
|--------|-----------|-------------|
| `healthy` | < 3 failures in 5 min | Normal operation |
| `degraded` | ≥ 3 failures in 5 min | Performance issues, may trigger failover |
| `unavailable` | API key not configured | Cannot be used |
| `unknown` | Invalid provider name | Provider not recognized |

**Provider Capabilities:**

| Capability | Twilio | Telnyx |
|------------|--------|--------|
| SMS | ✓ | ✓ |
| MMS | ✓ | ✓ |
| Short Codes | ✓ | ✓ |
| Toll-Free | ✓ | ✓ |
| A2P 10DLC | ✓ | ✓ |
| Webhooks | ✓ | ✓ |
| Delivery Receipts | ✓ | ✓ |
| International SMS | ✓ | ✓ |
| Conversation Threading | ✓ | ✗ |
| Message Scheduling | ✓ | ✗ |
| Alphanumeric Sender ID | ✗ | ✓ |

**Provider Limits:**

| Limit | Twilio | Telnyx |
|-------|--------|--------|
| Max Message Length | 1600 chars | 1600 chars |
| Max MMS Size | 5 MB | 1 MB |
| Rate Limit | 100/sec | 60/sec |
| A2P Throughput | 3 MPS | 10 MPS |
| Uptime SLA | 99.95% | 99.99% |
| Avg Latency | 200ms | 150ms |

**Capability-Based Routing:**

| Method | Description | Returns |
|--------|-------------|---------|
| `getCapabilities(providerName)` | Get provider capabilities | Capabilities object |
| `getAllCapabilities()` | Get all provider capabilities | All capabilities |
| `hasFeature(providerName, featureName)` | Check if provider has feature | boolean |
| `getProvidersWithFeature(featureName)` | List providers with feature | Array of provider names |
| `getBestProviderForUseCase(useCase)` | Get optimal provider for use case | Provider name |

**Use Case Routing:**

| Use Case | Required Features | Best Provider |
|----------|-------------------|---------------|
| `bulk_sms` | sms, a2p10dlc | Telnyx (higher throughput) |
| `conversational` | sms, conversationThreading, deliveryReceipts | Twilio |
| `international` | sms, internationalSms | Either (feature parity) |
| `marketing` | sms, a2p10dlc, deliveryReceipts | Either |
| `mms_campaign` | mms, a2p10dlc | Twilio (larger file size) |
| `high_throughput` | sms, a2p10dlc | Telnyx (10 MPS vs 3 MPS) |

**Organization Configuration:**

Stored in `organization_sms_settings` table:

| Column | Type | Description |
|--------|------|-------------|
| `sms_provider` | String | Primary provider (`twilio` or `telnyx`) |
| `fallback_provider` | String | Failover provider |
| `enable_failover` | Boolean | Enable automatic failover |
| `telnyx_api_key` | String | Org-specific Telnyx key (optional) |
| `telnyx_messaging_profile_id` | String | Default Telnyx profile |

**Default Configuration:**
- Primary Provider: Telnyx (higher throughput, lower latency)
- Fallback Provider: Twilio (conversation features, larger MMS)
- Failover: Enabled by default

---

#### Carrier & Messaging Layer Summary

| Component | Primary Responsibility | Integration Points |
|-----------|------------------------|-------------------|
| **MessagingProvider** | Abstract interface contract | Extended by all providers |
| **TelnyxMessagingService** | Telnyx API integration | Messaging profiles, DIDs, webhooks |
| **TwilioMessagingService** | Twilio API integration | Messaging Services, subaccounts |
| **MessagingProviderResolver** | Provider orchestration | Organization settings, failover |

**Message Flow:**

```
Application Layer
       ↓
MessagingProviderResolver.sendSMS()
       ↓
┌─────────────────────────────────┐
│  1. Resolve org provider        │
│  2. Load from cache or DB       │
│  3. Get primary provider        │
└─────────────────────────────────┘
       ↓
Primary Provider (Telnyx/Twilio)
       ↓
┌─────────────────────────────────┐
│  Success → Return result        │
│  Failure → Record + Failover    │
└─────────────────────────────────┘
       ↓ (on failure)
Fallback Provider
       ↓
┌─────────────────────────────────┐
│  Success → Return with fallback │
│  Failure → Throw combined error │
└─────────────────────────────────┘
```

**Database Tables:**

| Table | Purpose |
|-------|---------|
| `organization_sms_settings` | Per-org provider configuration |
| `phone_numbers` | DID inventory with messaging profile associations |
| `telnyx_messaging_profiles` | Telnyx A2P profile registrations |
| `sms_messages` | Message history and delivery tracking |

---

### 4.15 Campaign Services (Core)

**Purpose:** Core business logic layer for outbound voice campaign management, including campaign lifecycle (create, configure, activate, pause, complete), lead management, call dispatch coordination, messaging between stakeholders, and transfer tracking.

**Location:** `src/domains/campaigns/services/`

---

#### 4.15.1 CampaignService (Main Campaign CRUD & Lifecycle)

**Purpose:** Central service for campaign CRUD operations, lifecycle state management, analytics, and coordination with the autodialer system. Implements caching, billing validation, and organization-level campaign suspension.

**File:** `campaigns/services/CampaignService.js`

**Campaign Lifecycle States:**

| Status | Description | Transitions To |
|--------|-------------|----------------|
| `draft` | Initial creation, not configured | `scheduled`, `active` |
| `scheduled` | Scheduled for future launch | `active`, `paused` |
| `active` | Currently running, autodialer processing | `paused`, `completed`, `suspended` |
| `paused` | Temporarily stopped, can resume | `active`, `completed` |
| `completed` | All leads processed | (terminal) |
| `suspended` | Stopped due to payment failure | `active` (after payment resolved) |

**Key Methods - Campaign CRUD:**

| Method | Parameters | Description |
|--------|------------|-------------|
| `createCampaign(orgId, campaignData, userId)` | Organization ID, campaign config, creator ID | Create new campaign with validation |
| `getCampaign(orgId, campaignId)` | Organization ID, campaign ID | Retrieve campaign with caching |
| `listCampaigns(orgId, filters)` | Organization ID, optional filters | List campaigns sorted by status priority |
| `updateCampaign(orgId, campaignId, updates)` | Organization ID, campaign ID, fields to update | Update campaign configuration |
| `deleteCampaign(orgId, campaignId)` | Organization ID, campaign ID | Delete campaign and associated data |

**Key Methods - Campaign Control:**

| Method | Parameters | Description |
|--------|------------|-------------|
| `pauseCampaign(orgId, campaignId)` | Organization ID, campaign ID | Pause campaign + cancel in-flight Twilio calls |
| `resumeCampaign(orgId, campaignId)` | Organization ID, campaign ID | Resume paused campaign |
| `completeCampaign(orgId, campaignId)` | Organization ID, campaign ID | Mark campaign complete, remove from autodialer |
| `suspendAllCampaigns(orgId)` | Organization ID | Suspend all active campaigns (payment failure) |
| `resumeAllCampaigns(orgId)` | Organization ID | Resume suspended campaigns (payment resolved) |

**Key Methods - Analytics:**

| Method | Parameters | Description |
|--------|------------|-------------|
| `getCampaignProgress(orgId, campaignId)` | Organization ID, campaign ID | Progress metrics with 60s caching |
| `getCampaignAnalytics(orgId, campaignId)` | Organization ID, campaign ID | Basic call statistics |
| `getComprehensiveAnalytics(orgId, campaignId)` | Organization ID, campaign ID | Full analytics with success rates |
| `getCampaignLeads(orgId, campaignId)` | Organization ID, campaign ID | All leads with pagination |

**Campaign Creation Validation:**

```
1. Validate required fields (name required)
2. Validate dial_rate against organization CPS limit
3. Check available CPS budget (limit - active campaigns usage)
4. If library_agent_id provided:
   a. Fetch library agent configuration
   b. Auto-configure agent with prompt, voice, settings
   c. Create organization_prompts entry
5. Validate transfer phone number (E.164 format)
6. Insert campaign with defaults
7. Clear cache and return
```

**Dial Rate (CPS) Validation:**

| Check | Action |
|-------|--------|
| Rate must be 1-100 integer | Throw error if invalid |
| Fetch org `twilio_cps_limit` | Default to 1 if not set |
| Sum active campaigns' dial_rate | Calculate used CPS |
| If requested > available | Throw error with budget info |

**Pause Campaign Flow:**

```
1. Update status to 'paused' in database
2. Remove campaign from autodialer queue
3. Get org-specific Twilio client
4. Query active calls (queued, ringing, in-progress)
5. Cancel queued/ringing calls via Twilio API
6. Skip in-progress calls (complete naturally)
7. Log cancellation results
```

**Progress Cache:**

| Setting | Value | Purpose |
|---------|-------|---------|
| Cache Key | `{orgId}-{campaignId}` | Unique per campaign |
| Expiry | 60 seconds | Reduce DB load during analytics polling |
| Invalidation | `invalidateProgressCache()` | Call when campaign data changes |

**Progress Metrics Returned:**

| Metric | Description |
|--------|-------------|
| `totalLeads` | Total leads in campaign |
| `leadsCompleted` | Leads with terminal status or max attempts |
| `leadsInProgress` | Leads attempted but not completed |
| `leadsAttempted` | Leads with at least one call attempt |
| `leadsRemaining` | Total - completed |
| `completionPercentage` | (completed / total) × 100 |
| `totalCalls` | Total calls made |
| `averageCallDuration` | Mean call duration in seconds |
| `intentIdentified` | Calls with detected intent |
| `transfersCompleted` | Successful transfers |

**Billing Integration:**

| Check | Timing | Action on Failure |
|-------|--------|-------------------|
| Minimum balance ($10) | Before campaign start | Block activation |
| Payment failure | Webhook trigger | `suspendAllCampaigns()` |
| Payment resolved | Webhook trigger | `resumeAllCampaigns()` |

**Autodialer Integration:**

| Event | Autodialer Method | Effect |
|-------|-------------------|--------|
| Campaign activated | `addCampaignToQueue()` | Start processing leads |
| Campaign paused | `removeCampaignFromQueue()` | Stop processing |
| Campaign completed | `removeCampaignFromQueue()` | Remove from queue |
| Payment failure | `clearQueueForOrganization()` | Stop all org campaigns |

---

#### 4.15.2 CampaignMessagingService (Stakeholder Communication)

**Purpose:** Real-time messaging system for communication between organization users and prompt engineers during campaign configuration. Enables collaboration, feedback, and change requests within campaign context.

**File:** `campaigns/services/CampaignMessagingService.js`

**Key Methods:**

| Method | Parameters | Description |
|--------|------------|-------------|
| `getMessages(campaignId, userId, since)` | Campaign ID, user ID, optional timestamp | Fetch messages with authorization |
| `sendMessage(campaignId, senderId, recipientId, senderRole, body, senderInterface)` | Full message params | Send message with validation |
| `markAsRead(campaignId, userId)` | Campaign ID, user ID | Mark all unread as read |
| `getUnreadCounts(userId)` | User ID | Get unread counts per campaign |
| `getConversationParticipants(campaignId)` | Campaign ID | Get customer and engineer info |

**Authorization Model (Three-Tier):**

| Check | Priority | Who Passes |
|-------|----------|------------|
| Assigned prompt engineer | 1 | `campaign.assigned_prompt_engineer_id === userId` |
| System role | 2 | `user.system_role === 'master_admin'` or `'prompt_engineer'` |
| Organization membership | 3 | User has role in `user_roles` for campaign org |

**Message Schema:**

| Field | Type | Description |
|-------|------|-------------|
| `campaign_id` | UUID | Associated campaign |
| `entity_id` | UUID | Polymorphic entity reference |
| `entity_type` | String | Always `'campaign'` for campaign messages |
| `organization_id` | UUID | Campaign's organization |
| `sender_id` | UUID | User sending message |
| `sender_role` | String | `customer`, `prompt_engineer`, `master_admin` |
| `sender_interface` | String | `organization` or `prompt_engineer` |
| `recipient_id` | UUID | Target user (optional) |
| `body` | Text | Message content (max 5000 chars) |
| `read_at` | Timestamp | When recipient read (null if unread) |

**Validation Rules:**

| Rule | Enforcement |
|------|-------------|
| Message body required | Throw if empty/whitespace |
| Max 5000 characters | Throw if exceeded |
| Valid sender_interface | Must be `organization` or `prompt_engineer` |
| User authorization | Must pass three-tier check |

---

#### 4.15.3 CampaignTransfersService (Transfer History & Tracking)

**Purpose:** Comprehensive tracking and retrieval of call transfers within campaigns. Provides paginated transfer history, detailed transfer information, enriched call data, and transfer statistics for campaign analytics.

**File:** `campaigns/services/CampaignTransfersService.js`

**Key Methods:**

| Method | Parameters | Description |
|--------|------------|-------------|
| `getCampaignTransfers(orgId, campaignId, options)` | Organization ID, campaign ID, query options | Paginated transfer list |
| `getTransferDetails(orgId, transferId)` | Organization ID, transfer ID | Single transfer with call details |
| `getCampaignTransferStats(orgId, campaignId)` | Organization ID, campaign ID | Aggregate transfer statistics |
| `enrichTransfersWithCallData(transfers)` | Array of transfer records | Add call, campaign, lead details |

**Query Options for getCampaignTransfers:**

| Option | Type | Default | Description |
|--------|------|---------|-------------|
| `page` | Integer | 1 | Current page number |
| `pageSize` | Integer | 50 | Records per page |
| `startDate` | ISO String | null | Filter by transfer date (from) |
| `endDate` | ISO String | null | Filter by transfer date (to) |
| `transferStatus` | String | null | Filter by status |
| `transferMode` | String | null | Filter by transfer type |
| `sortBy` | String | `transfer_timestamp` | Sort field |
| `sortOrder` | String | `desc` | `asc` or `desc` |

**Transfer Statistics Returned:**

| Metric | Description |
|--------|-------------|
| `total` | Total transfers for campaign |
| `completed` | Successfully completed transfers |
| `failed` | Failed transfer attempts |
| `initiated` | Transfers started but not concluded |

**Enriched Transfer Data:**

| Field | Source | Description |
|-------|--------|-------------|
| `call_id` | calls table | Database call record ID |
| `call_duration` | calls table | Call duration in seconds |
| `call_status` | calls table | Final call status |
| `call_summary` | calls table | AI-generated call summary |
| `call_transcript` | calls table | Full conversation transcript |
| `call_recording_url` | calls table | Recording URL |
| `ultravox_call_id` | calls table | Ultravox voice platform ID |
| `campaign_name` | campaigns table | Campaign name |
| `lead_name` | leads table | Lead's full name |
| `lead_phone` | leads table | Lead's phone number |

**Field Mapping (DB → Frontend):**

| Database Field | Frontend Field | Purpose |
|----------------|----------------|---------|
| `from_number` | `from_phone` | Caller DID |
| `to_number` | `to_phone` | Transfer target |
| `transfer_type` | `transfer_mode` | Cold/warm/announce |
| `to_number` | `transfer_number` | Same as to_phone |

**Optimization Strategy:**

| Approach | When Used | Benefit |
|----------|-----------|---------|
| RPC function `count_campaign_transfers` | If available | Single query count |
| RPC function `get_campaign_transfers_paginated` | If available | Database-side pagination |
| Fallback batching | If RPC unavailable | Batch call_sids in 500s |
| Controlled concurrency | Fallback mode | Max 5 parallel Supabase requests |

---

#### 4.15.4 Campaign Domain Service Summary

| Service | Primary Responsibility | Dependencies |
|---------|------------------------|--------------|
| **CampaignService** | Campaign CRUD, lifecycle, analytics | BillingService, autodialer, Twilio |
| **CampaignMessagingService** | Stakeholder communication | Supabase RLS |
| **CampaignTransfersService** | Transfer tracking and history | CallRecordingService |

**Additional Campaign Services (Reference):**

| Service | File | Purpose |
|---------|------|---------|
| `autodialer.js` | `campaigns/services/autodialer.js` | Campaign call dispatch engine |
| `CampaignEngine.js` | `campaigns/services/CampaignEngine.js` | Campaign execution orchestration |
| `CampaignAutoLaunchService.js` | `campaigns/services/CampaignAutoLaunchService.js` | Scheduled campaign auto-start |
| `CampaignIntakeService.js` | `campaigns/services/CampaignIntakeService.js` | AI chatbot campaign intake sessions |
| `CampaignSocketEmitter.js` | `campaigns/services/CampaignSocketEmitter.js` | Real-time campaign event broadcasting |
| `PromptBuilder.js` | `campaigns/services/PromptBuilder.js` | Dynamic prompt construction for calls |
| `KpiTrackingService.js` | `campaigns/services/KpiTrackingService.js` | Campaign KPI calculation and tracking |

**Campaign Data Flow:**

```
Campaign Creation
       ↓
CampaignService.createCampaign()
       ↓
┌─────────────────────────────────────┐
│  1. Validate dial_rate vs CPS limit │
│  2. Library agent? → Auto-configure │
│  3. Insert campaign (status: draft) │
│  4. Create prompt if library agent  │
└─────────────────────────────────────┘
       ↓
Prompt Engineering Configuration
       ↓
CampaignMessagingService ← Messages ← Prompt Engineer
       ↓
Campaign Activation
       ↓
CampaignService.updateCampaign(status: 'active')
       ↓
Autodialer.addCampaignToQueue()
       ↓
┌─────────────────────────────────────┐
│  For each lead:                     │
│  1. Place call via Twilio           │
│  2. Connect to Ultravox AI agent    │
│  3. Handle conversation             │
│  4. Process outcome/transfer        │
└─────────────────────────────────────┘
       ↓
CampaignTransfersService ← Track transfers
       ↓
CampaignService.getCampaignProgress() ← Real-time metrics
       ↓
Campaign Completion
       ↓
CampaignService.completeCampaign()
```

**Database Tables:**

| Table | Purpose |
|-------|---------|
| `campaigns` | Campaign configuration and status |
| `leads` | Lead records with campaign association |
| `calls` | Call history with transcripts |
| `call_transfers` | Transfer event records |
| `prompt_engineering_messages` | Stakeholder communication |
| `campaign_analytics` | Daily aggregated metrics |
| `organization_prompts` | AI agent prompts linked to campaigns |

---

### 4.16 Receptionist & Inbound Services

**Purpose:** Core business logic layer for AI receptionist management, including library-based configuration, approval workflows, and time-based call routing for inbound call handling.

**Location:** `src/domains/receptionists/services/` and `src/domains/telephony/services/`

---

#### 4.16.1 ReceptionistLibraryService (Reusable Agent Configurations)

**Purpose:** Manages reusable receptionist agent configurations that can be deployed across multiple phone numbers. Provides CRUD operations for library agents with voice, prompt, and business hours settings.

**File:** `receptionists/services/ReceptionistLibraryService.js`

**Key Methods:**

| Method | Parameters | Description |
|--------|------------|-------------|
| `getLibraryAgents(orgId, approvedOnly)` | Organization ID, filter approved | Get all library agents for an organization |
| `getLibraryAgent(libraryId, orgId)` | Library ID, organization ID | Get single library agent with voice details |
| `createLibraryAgent(orgId, userId, agentData)` | Organization ID, creator ID, config | Create new library agent configuration |
| `updateLibraryAgent(libraryId, orgId, agentData)` | Library ID, organization ID, updates | Update existing library agent |
| `deleteLibraryAgent(libraryId, orgId)` | Library ID, organization ID | Delete library agent (with usage check) |
| `incrementUsageCount(libraryId)` | Library ID | Track library agent usage |
| `approveLibraryAgent(libraryId, orgId, userId, notes)` | Library ID, org ID, approver ID, notes | Approve agent for production use |

**Library Agent Schema:**

| Field | Type | Description |
|-------|------|-------------|
| `name` | String | Agent display name (required) |
| `description` | String | Agent description |
| `prompt` | Text | AI system prompt (required) |
| `voice_id` | UUID | Reference to voices table |
| `greeting_variations` | Array | Alternative greeting messages |
| `transfer_settings` | JSON | Warm transfer configuration |
| `business_hours` | JSON | Business hours schedule |
| `is_approved` | Boolean | Approved for production use |
| `usage_count` | Integer | Number of active deployments |

**Delete Validation:**

```
1. Check for active receptionist deployments using this library agent
2. If any active deployments exist:
   a. Return error with count of active receptionists
   b. Prevent deletion to avoid orphaned configurations
3. If no active deployments:
   a. Proceed with deletion
```

**Database Table:** `receptionist_agent_library`

---

#### 4.16.2 ReceptionistWorkflowService (Approval & Lifecycle Management)

**Purpose:** Handles receptionist workflow state transitions, prompt engineer assignment, and the approval flow for moving receptionists from draft to production. Integrates with notification services for stakeholder communication.

**File:** `receptionists/services/ReceptionistWorkflowService.js`

**Workflow States:**

| Status | Description | Transitions To |
|--------|-------------|----------------|
| `draft` | Initial creation, being configured | `pending_review` |
| `pending_review` | Submitted for prompt engineer review | `published`, `draft` (changes requested) |
| `published` | Approved and live | `draft` (if changes needed) |

**Key Methods:**

| Method | Parameters | Description |
|--------|------------|-------------|
| `submitForReview(agentId, orgId, userId)` | Agent ID, organization ID, submitter | Submit receptionist for prompt engineer review |
| `approvePrompt(agentId, orgId, userId, notes, autoSaveToLibrary)` | Agent ID, org ID, approver, notes, save flag | Approve receptionist prompt for production |
| `requestChanges(agentId, orgId, userId, notes)` | Agent ID, org ID, reviewer, feedback | Request changes from organization |
| `saveToLibrary(agentId, orgId, userId, options)` | Agent ID, org ID, saver, library options | Save approved agent to library for reuse |
| `createAuditLog(logData)` | Audit log data object | Create workflow audit trail entry |

**Submit for Review Flow:**

```
1. Find available on-shift prompt engineer
   └── Uses PromptEngineerShiftService.getNextAvailableEngineer()
2. Update agent status to 'pending_review'
3. Assign prompt engineer to agent
4. Create audit log entry
5. Send email notification to assigned engineer
   └── Uses OrgAdminEmailService.sendReceptionistReviewNotification()
6. Return updated agent data
```

**Approval Flow:**

```
1. Update agent status to 'published'
2. Set agent_configured = true
3. Store approval notes
4. Create audit log entry
5. If autoSaveToLibrary = true:
   └── Save configuration to library for reuse
6. Return approved agent data
```

**Request Changes Flow:**

```
1. Validate notes are provided (required)
2. Reset agent status to 'draft'
3. Store feedback notes in approval_notes
4. Create audit log entry
5. Return agent for customer revision
```

**Audit Log Schema:**

| Field | Type | Description |
|-------|------|-------------|
| `agent_id` | UUID | Receptionist agent ID |
| `action` | String | Action taken (submit_for_review, approve_prompt, request_changes) |
| `previous_status` | String | Status before action |
| `new_status` | String | Status after action |
| `performed_by` | UUID | User who performed action |
| `notes` | Text | Additional context/feedback |

**Integration Points:**

| Service | Purpose |
|---------|---------|
| `PromptEngineerShiftService` | Find available on-shift engineers |
| `OrgAdminEmailService` | Send review notifications |

---

#### 4.16.3 TimeBasedRoutingService (Schedule & Routing Engine)

**Purpose:** Core service for time-of-day routing decisions and schedule management. Determines how inbound calls should be handled based on business hours, holidays, and custom routing rules. Integrates with PostgreSQL functions for organization-scoped routing.

**File:** `telephony/services/TimeBasedRoutingService.js`

**Routing Action Types:**

| Action Type | Description |
|-------------|-------------|
| `ai_receptionist` | Route to AI receptionist for handling |
| `direct_transfer` | Immediately transfer to human operator |
| `voicemail` | Send caller to voicemail |
| `message_hangup` | Play message and hang up |
| `message_transfer` | Play message then transfer |
| `ring_forward` | Forward to external number |
| `queue_hold` | Place caller in hold queue |
| `conditional` | Apply conditional routing logic |

**Key Methods - Routing Decisions:**

| Method | Parameters | Description |
|--------|------------|-------------|
| `getRoutingAction(receptionistConfigId, callerInfo, testTime)` | Receptionist config, caller info, optional test time | Main routing decision engine |

**Key Methods - Schedule Management:**

| Method | Parameters | Description |
|--------|------------|-------------|
| `createSchedule(orgId, scheduleData, createdBy)` | Organization ID, schedule config, creator | Create new routing schedule |
| `updateSchedule(scheduleId, scheduleData, orgId, updatedBy)` | Schedule ID, updates, org ID, updater | Update existing schedule |
| `deleteSchedule(scheduleId, orgId)` | Schedule ID, organization ID | Delete routing schedule |
| `getSchedules(orgId, filters)` | Organization ID, optional filters | List schedules with filtering |
| `getScheduleById(scheduleId, orgId)` | Schedule ID, organization ID | Get schedule with time periods |

**Key Methods - Time Period Management:**

| Method | Parameters | Description |
|--------|------------|-------------|
| `createTimePeriod(scheduleId, periodData, orgId)` | Schedule ID, period config, org ID | Create time period for schedule |
| `updateTimePeriod(periodId, periodData, orgId)` | Period ID, updates, org ID | Update time period |
| `deleteTimePeriod(periodId, orgId)` | Period ID, organization ID | Delete time period |

**Key Methods - Exception Management:**

| Method | Parameters | Description |
|--------|------------|-------------|
| `createScheduleException(orgId, exceptionData, createdBy)` | Org ID, exception config, creator | Create holiday/special date exception |
| `createScheduleFromTemplate(orgId, receptionistConfigId, templateSlug, createdBy)` | Org ID, receptionist ID, template, creator | Create schedule from predefined template |
| `getScheduleTemplates(orgId)` | Organization ID | Get available schedule templates |

**Routing Decision Flow:**

```
1. Receive inbound call with receptionist config ID
2. Look up organization from receptionist config
3. Call PostgreSQL function get_routing_action()
   ├── Parameters: org_id, receptionist_config_id, timestamp, caller_number
   └── Returns: action_type, action_config, source, matched_at
4. If no action found:
   └── Return fallback: ai_receptionist (default)
5. Log routing decision for analytics
6. Return routing action to call handler
```

**Schedule Schema:**

| Field | Type | Description |
|-------|------|-------------|
| `schedule_name` | String | Schedule display name |
| `receptionist_config_id` | UUID | Associated receptionist |
| `schedule_type` | Enum | custom, template, exception, holiday |
| `priority` | Integer | Priority 1-10 (higher = precedence) |
| `is_active` | Boolean | Whether schedule is active |
| `description` | Text | Schedule description |

**Time Period Schema:**

| Field | Type | Description |
|-------|------|-------------|
| `days_of_week` | Array | Days active (1=Monday, 7=Sunday) |
| `start_time` | Time | Period start (HH:MM:SS) |
| `end_time` | Time | Period end (HH:MM:SS) |
| `timezone` | String | Timezone for this period |
| `action_type` | Enum | Routing action to take |
| `action_config` | JSON | Action-specific configuration |
| `fallback_action_type` | Enum | Fallback if primary fails |
| `effective_start_date` | Date | When period becomes active |
| `effective_end_date` | Date | When period expires |
| `excluded_dates` | Array | Specific dates to skip |

**Exception Types:**

| Type | Use Case |
|------|----------|
| `holiday` | National/regional holidays |
| `special` | One-time special events |
| `maintenance` | Scheduled maintenance windows |
| `emergency` | Emergency closures |

**Caching Strategy:**

| Cache Type | TTL | Invalidation |
|------------|-----|--------------|
| Schedules by org | 5 minutes | On schedule create/update/delete |
| Schedule by ID | 5 minutes | On schedule update |
| Templates | 5 minutes | On template changes |

**Conflict Detection:**

```
When creating/updating time periods:
1. Query existing periods for the schedule
2. Check for day overlap (any matching days)
3. Check for time overlap within matching days
4. If conflict found:
   └── Throw error with conflicting period IDs
5. Proceed with creation/update
```

**Database Tables:**

| Table | Purpose |
|-------|---------|
| `receptionist_configs` | Receptionist configuration |
| `receptionist_schedules` | Routing schedules |
| `schedule_time_periods` | Time-based routing periods |
| `schedule_exceptions` | Holiday/special date overrides |
| `schedule_templates` | Predefined schedule templates |
| `routing_decision_log` | Routing analytics and audit trail |

---

#### 4.16.4 Receptionist Domain Service Summary

| Service | Primary Responsibility | Dependencies |
|---------|------------------------|--------------|
| **ReceptionistLibraryService** | Reusable agent configuration management | Supabase, voices table |
| **ReceptionistWorkflowService** | Approval workflow and lifecycle | PromptEngineerShiftService, OrgAdminEmailService |
| **TimeBasedRoutingService** | Time-based routing decisions | PostgreSQL RPC functions |

**Inbound Call Routing Flow:**

```
Inbound Call Received
       ↓
Identify Receptionist Config from DID
       ↓
TimeBasedRoutingService.getRoutingAction()
       ↓
┌─────────────────────────────────────┐
│  1. Check schedule exceptions first │
│  2. Match active time periods       │
│  3. Apply priority-based selection  │
│  4. Fallback to default if no match │
└─────────────────────────────────────┘
       ↓
Route Based on Action Type
       ↓
┌────────────────┬─────────────────┬──────────────┐
│ ai_receptionist│ direct_transfer │   voicemail  │
│       ↓        │        ↓        │       ↓      │
│  Connect AI    │  Transfer Call  │  Take Message│
└────────────────┴─────────────────┴──────────────┘
       ↓
Log Routing Decision (Analytics)
```

**Receptionist Setup Flow:**

```
Organization Creates Receptionist
       ↓
ReceptionistLibraryService.createLibraryAgent()
       ↓
Configure: Prompt, Voice, Greetings, Transfer Settings
       ↓
ReceptionistWorkflowService.submitForReview()
       ↓
┌─────────────────────────────────────┐
│  1. Find available prompt engineer  │
│  2. Assign and notify via email     │
│  3. Status → pending_review         │
└─────────────────────────────────────┘
       ↓
Prompt Engineer Reviews
       ↓
┌──────────────┬──────────────────────┐
│   Approve    │   Request Changes    │
│      ↓       │          ↓           │
│  published   │    draft (feedback)  │
│      ↓       │          ↓           │
│ Live + Save  │  Customer revises    │
│ to Library   │  and resubmits       │
└──────────────┴──────────────────────┘
       ↓
TimeBasedRoutingService.createSchedule()
       ↓
Configure Business Hours & Exceptions
       ↓
Receptionist Active for Inbound Calls
```

---

### 4.17 Call & Recording Services

**Purpose:** Comprehensive services for managing call history, recordings, transcripts, AI-powered analysis, and voice previews. These services form the data layer for call analytics and compliance.

**Location:** `telephony/services/` and `analytics/services/`

---

#### 4.17.1 CallHistoryService (Call History Management)

**File:** `telephony/services/CallHistoryService.js`

**Purpose:** Central service for querying, filtering, and analyzing call history data with optimized database queries and caching.

**Core Components:**
| Component | Responsibility |
|-----------|----------------|
| CallHistoryService | Main orchestrator for call history queries |
| CallRecordingService | Integrated for recording retrieval |
| CallTranscriptService | Integrated for transcript retrieval |
| globalCache | Performance caching layer |

**Key Methods:**

| Method | Description |
|--------|-------------|
| `getCallHistory(organizationId, options)` | Paginated call history with comprehensive filtering |
| `getCallDetails(callId, organizationId)` | Single call details with all related data |
| `getCallHistoryStats(organizationId, dateRange)` | Aggregated statistics with database-level optimization |
| `searchCallHistory(organizationId, searchQuery, options)` | Full-text search across call data |
| `invalidateStatsCache(organizationId)` | Cache invalidation after data changes |

**Query Optimization Features:**

1. **JOIN-Based Queries:**
   - Single query fetches calls with campaigns, leads, and phone book entries
   - Eliminates N+1 query problem
   - Uses Supabase's native join syntax

2. **Batched Fetching:**
   - `fetchAllRecordsBatched()` overcomes 1000-row pagination limit
   - Processes large datasets in configurable batch sizes
   - Used for statistics aggregation

3. **Database-Level Aggregation:**
   - COUNT, AVG, SUM operations pushed to PostgreSQL
   - Parallel execution of independent aggregation queries
   - Cached results with 2-minute TTL

**Filter Options:**

| Filter | Type | Description |
|--------|------|-------------|
| `startDate` / `endDate` | Date | Time range filtering |
| `status` | String | Call status (completed, failed, busy, no-answer) |
| `disposition` | String | Call outcome classification |
| `hasRecording` | Boolean | Filter calls with/without recordings |
| `hasTranscript` | Boolean | Filter calls with/without transcripts |
| `minDuration` / `maxDuration` | Integer | Call duration range (seconds) |
| `campaignId` | UUID | Filter by campaign |
| `agentId` | String | Filter by AI agent (via metadata JSONB) |
| `searchQuery` | String | Full-text search across multiple fields |

**Statistics Output Structure:**

```javascript
{
  summary: {
    total_calls, completed_calls, failed_calls, transferred_calls,
    completion_rate, transfer_rate
  },
  duration_stats: {
    total_duration_seconds, avg_duration_seconds, median_duration_seconds,
    total_duration_formatted, avg_duration_formatted
  },
  data_availability: {
    calls_with_recordings, calls_with_transcripts,
    recording_availability_rate, transcript_availability_rate
  },
  campaign_stats: {
    campaign_calls, successful_campaign_calls, campaign_success_rate
  },
  time_distribution: { calls_by_day, calls_by_hour },
  dispositions: { /* disposition breakdown */ }
}
```

---

#### 4.17.2 CallRecordingService (Recording Management)

**File:** `telephony/services/CallRecordingService.js`

**Purpose:** Handles downloading recordings from Ultravox, storing in Supabase Storage, and serving secure signed URLs.

**Storage Architecture:**

| Component | Technology | Purpose |
|-----------|------------|---------|
| Source | Ultravox API | Original recording download |
| Storage | Supabase Storage | Persistent audio file storage |
| Bucket | `call-recordings` | Private bucket with organization-scoped paths |
| Access | Signed URLs | Time-limited secure access (1 hour default) |

**Key Methods:**

| Method | Description |
|--------|-------------|
| `processCallRecording(ultravoxCallId, organizationId)` | Main entry point - download, convert, store |
| `downloadRecordingFromUltravox(callId)` | Fetch recording from Ultravox API |
| `uploadToSupabaseStorage(audioBuffer, organizationId, callId)` | Store in Supabase with organization path |
| `getCallRecording(callId, organizationId)` | Get signed URL for playback |
| `getCallRecordingByDatabaseId(databaseCallId, organizationId)` | Lookup by database ID |
| `getSignedUrlForRecordingPath(recordingPath, expiresIn)` | Generate fresh signed URLs |
| `getOrganizationRecordings(organizationId, options)` | Paginated list of all recordings |
| `isCallRecordingEnabled(receptionistConfigId)` | Check recording settings |
| `setCallRecordingEnabled(receptionistConfigId, enabled)` | Toggle recording per receptionist |

**Recording Processing Pipeline:**

```
Call Ends (Ultravox Webhook)
       ↓
processCallRecording() Triggered
       ↓
downloadRecordingFromUltravox()
       ↓
┌─────────────────────────────────┐
│ Handle Response Codes:          │
│ • 200: Return audio buffer      │
│ • 302: Follow redirect          │
│ • 404: No recording available   │
└─────────────────────────────────┘
       ↓
convertToMp3() (Future: FFmpeg)
       ↓
uploadToSupabaseStorage()
       ↓
Path: {organizationId}/{callId}.mp3
       ↓
storeRecordingReference()
       ↓
Update calls.recording_url in database
```

**Bucket Configuration:**

```javascript
{
  public: false,
  allowedMimeTypes: ['audio/mpeg', 'audio/mp3', 'audio/wav'],
  fileSizeLimit: 50 * 1024 * 1024 // 50MB limit
}
```

**Signed URL Security:**
- Default expiry: 3600 seconds (1 hour)
- Organization-scoped access control
- Fresh URLs generated on each request

---

#### 4.17.3 CallTranscriptService (Transcript Management)

**File:** `analytics/services/CallTranscriptService.js`

**Purpose:** Manages transcript retrieval with fallback from database to Ultravox API, plus analytics and search capabilities.

**Transcript Sources (Priority Order):**

| Priority | Source | Description |
|----------|--------|-------------|
| 1 | Database (`calls.transcript`) | Pre-stored transcripts (preferred) |
| 2 | Ultravox API | Fallback for calls without stored transcripts |

**Key Methods:**

| Method | Description |
|--------|-------------|
| `getCallTranscript(callId, organizationId)` | Single transcript with fallback logic |
| `getCallTranscripts(organizationId, options)` | Paginated transcript list |
| `getTranscriptAnalytics(organizationId, dateRange)` | Aggregated transcript metrics |
| `searchTranscripts(organizationId, searchQuery, options)` | Full-text transcript search |

**Transcript Response Structure:**

```javascript
{
  call_id: 12345,
  ultravox_call_id: "uuid-string",
  call_metadata: {
    created_at, duration, to_number, status, call_sid
  },
  transcript: "Full conversation text...",
  summary: "AI-generated summary",
  has_transcript: true,
  transcript_length: 2500,
  source: "database" | "ultravox_api_fallback"
}
```

**Analytics Metrics:**

```javascript
{
  summary: {
    total_calls_with_transcripts,
    transcript_availability_rate,
    avg_call_duration,
    campaign_calls_with_transcripts,
    successful_campaign_transcripts
  },
  distribution: { by_day, by_hour },
  campaign_metrics: {
    total_campaign_transcripts,
    successful_campaign_transcripts,
    campaign_success_rate
  },
  quality_indicators: {
    calls_with_analysis,
    avg_confidence_score,
    disposition_breakdown
  }
}
```

**Search Capabilities:**
- PostgreSQL full-text search (`fts`)
- ILIKE pattern matching fallback
- Minimum duration filter (default: 30 seconds)
- Date range filtering
- Match highlighting in results

---

#### 4.17.4 TranscriptAnalysisService (AI Intent Analysis)

**File:** `analytics/services/TranscriptAnalysisService.js`

**Purpose:** Uses OpenRouter (Gemini Flash) to analyze call transcripts for customer intent detection, with pattern-matching fallback.

**AI Provider:**
- **Model:** `google/gemini-3-flash-preview` via OpenRouter
- **Fallback:** Regex pattern matching when API unavailable
- **Temperature:** 0.3 (focused, consistent analysis)

**Key Methods:**

| Method | Description |
|--------|-------------|
| `analyzeIntent(transcript, campaignType)` | Single transcript intent analysis |
| `batchAnalyzeIntents(transcripts)` | Batch processing with rate limiting |
| `fallbackPatternAnalysis(transcript)` | Pattern-based analysis fallback |

**Intent Detection Categories:**

| Category | Example Phrases |
|----------|-----------------|
| **Visit Intent** | "I'll come visit", "what's your address", "when are you open" |
| **Business Intent** | "I'm interested", "sign me up", "book an appointment" |
| **Positive Signals** | "that sounds great", "perfect", "absolutely" |

**Outbound Campaign Analysis Logic:**

```
POSITIVE ENGAGEMENT (Intent Detected = TRUE):
├── Human answered and engaged in conversation
├── Asked for information (address, hours, pricing)
├── Expressed interest (maybe, I'll think about it)
├── Strong commitment (sign me up, let's schedule)
└── Polite conversation without rejection

CLEAR REJECTION (Intent Detected = FALSE):
├── Explicit rejection (no thanks, not interested)
├── Voicemail/answering machine
├── Immediate hangup (<10 seconds)
└── Automated system responses only
```

**Analysis Response Structure:**

```javascript
{
  intent_identified: true,
  intent_confidence: 85,
  reasoning: "Caller asked about pricing and requested callback",
  key_phrases: ["how much does it cost", "call me back tomorrow"],
  fallback: false  // true if pattern matching used
}
```

**Batch Processing:**
- Processes in batches of 5 to avoid rate limits
- 100ms delay between batches
- Returns array of results with call IDs

---

#### 4.17.5 VoicePreviewService (Voice Sample Generation)

**File:** `telephony/services/VoicePreviewService.js`

**Purpose:** Generates audio previews of Ultravox voices for agent configuration UI.

**Key Features:**
- **Caching:** 24-hour in-memory cache per voice+text combination
- **Default Text:** "Hello! I'm here to help you today. How can I assist you?"
- **Output Format:** WAV audio

**Key Methods:**

| Method | Description |
|--------|-------------|
| `generateVoicePreview(voiceId, text)` | Generate audio sample for voice |
| `clearCache(voiceId)` | Clear cached previews |

**API Integration:**

```javascript
// Request to Ultravox
POST https://api.ultravox.ai/api/voice_preview
{
  name: "preview-{voiceId}",
  definition: { voiceId: "voice-uuid" },
  text: "Sample text to speak"
}

// Response: Binary audio data (WAV)
```

**Cache Strategy:**

```javascript
{
  cacheKey: `${voiceId}-${text}`,
  cacheExpiry: 24 * 60 * 60 * 1000, // 24 hours
  storage: Map (in-memory)
}
```

**Response Handling:**
- 200 with audio content-type: Return buffer directly
- 200 with JSON: Extract base64-encoded audio
- Binary fallback: Assume WAV format

---

#### 4.17.6 Call & Recording Service Summary

| Service | Primary Responsibility | Key Dependencies |
|---------|------------------------|------------------|
| **CallHistoryService** | Call data querying with optimization | Supabase, globalCache, CallRecordingService, CallTranscriptService |
| **CallRecordingService** | Recording storage and retrieval | Ultravox API, Supabase Storage |
| **CallTranscriptService** | Transcript access with fallback | Supabase, Ultravox API |
| **TranscriptAnalysisService** | AI-powered intent detection | OpenRouter (Gemini Flash) |
| **VoicePreviewService** | Voice sample generation | Ultravox API |

**Data Flow - Post-Call Processing:**

```
Call Ends (Ultravox Webhook)
       ↓
┌─────────────────────────────────────────────┐
│  Parallel Processing:                        │
│  ├── CallRecordingService.processCallRecording()
│  │   └── Download → Store → Update DB        │
│  └── Transcript stored in calls.transcript   │
└─────────────────────────────────────────────┘
       ↓
TranscriptAnalysisService.analyzeIntent()
       ↓
Update call record with analysis results
       ↓
CallHistoryService.invalidateStatsCache()
       ↓
Data available in Call History UI
```

**Database Tables Used:**

| Table | Purpose |
|-------|---------|
| `calls` | Primary call records with transcript and recording_url |
| `campaigns` | Campaign association for call filtering |
| `leads` | Lead data joined to calls |
| `phone_book_entries` | Contact lookup data |
| `receptionist_configs` | Recording enable/disable settings |

**Supabase Storage:**

| Bucket | Purpose | Access |
|--------|---------|--------|
| `call-recordings` | Audio file storage | Private (signed URLs) |

---

### 4.18 SMS Campaign Services

**Purpose:** Comprehensive services for managing SMS campaigns, including scheduled bulk campaigns, drip sequences, SuperCharge voicemail follow-ups, message queue processing, and analytics. These services form the SMS automation layer with AI personalization, compliance checks, and multi-provider support.

**Location:** `texting/services/`

---

#### 4.18.1 SMSAnalyticsService (SMS Analytics & Metrics)

**File:** `texting/services/SMSAnalyticsService.js`

**Purpose:** Centralized analytics service for SMS campaign performance, providing comprehensive metrics across scheduled campaigns, drip campaigns, and AI journeys with daily trends and response classification.

**Core Components:**
| Component | Responsibility |
|-----------|----------------|
| SMSAnalyticsService | Main analytics orchestrator with safe query handling |
| getCampaignAnalytics | Aggregates all SMS metrics in parallel |
| getSummaryMetrics | High-level KPIs across all campaign types |
| getDailyTrends | Time-series message volume analysis |

**Key Methods:**

| Method | Description |
|--------|-------------|
| `getCampaignAnalytics(organizationId, options)` | Comprehensive analytics dashboard data |
| `getSummaryMetrics(organizationId, options)` | KPIs: total campaigns, delivery rate, response rate, conversion rate |
| `getCampaignMetrics(organizationId, options)` | Per-campaign performance with completion tracking |
| `getDailyTrends(organizationId, options)` | Time-series data for charts (30-day default) |
| `getResponseBreakdown(organizationId, options)` | Classification distribution: interested, not interested, stop, question |
| `getTopPerformingCampaigns(organizationId, options)` | Ranked campaigns by sent count |
| `getAIJourneyMetrics(organizationId, options)` | AI journey enrollment, conversion, and response rates |
| `getHourlyHeatmap(organizationId, options)` | 7x24 heatmap for optimal send time analysis |

**Analytics Output Structure:**

```javascript
{
  summary: {
    totalCampaigns, scheduledCampaigns, dripCampaigns, aiJourneys,
    activeCampaigns, totalMessagesSent, totalMessagesReceived,
    deliveryRate, responseRate, failureRate,
    aiJourneyEnrollments, aiJourneyConversions, aiConversionRate
  },
  campaigns: [{ id, name, type, status, totalLeads, sent, failed, pending, deliveryRate }],
  dailyTrends: [{ date, sent, received, delivered, failed }],
  responseBreakdown: { interested, notInterested, stop, question, other, noResponse },
  topPerformingCampaigns: [{ id, name, sent, completionRate, status }],
  aiJourneyMetrics: {
    totalJourneys, activeJourneys, totalEnrollments, activeEnrollments,
    totalMessagesSent, totalResponses, totalConversions,
    overallConversionRate, overallResponseRate,
    enrollmentsByStatus: { active, completed, converted, stopped }
  }
}
```

**Safe Query Pattern:**
- Graceful handling of missing tables (returns defaults)
- Schema cache miss tolerance for dynamic deployments
- Parallel query execution for performance

---

#### 4.18.2 SMSScheduledCampaignService (Scheduled Campaign Management)

**File:** `texting/services/SMSScheduledCampaignService.js`

**Purpose:** Full lifecycle management for scheduled bulk SMS campaigns with lead processing, rate limiting, AI personalization, and DNC compliance.

**Core Components:**
| Component | Responsibility |
|-----------|----------------|
| SMSScheduledCampaignService | Static service class for campaign CRUD |
| MessagingProviderResolver | Multi-provider SMS delivery |
| TextingBrainService | AI-powered message personalization |
| DNCService | Do-Not-Call list compliance |

**Key Methods:**

| Method | Description |
|--------|-------------|
| `listCampaigns(organizationId)` | Get all scheduled campaigns for organization |
| `getCampaign(id, organizationId)` | Single campaign details with security check |
| `createCampaign(params)` | Create campaign with leads batch insertion |
| `updateCampaign(id, organizationId, updates)` | Modify draft/scheduled campaigns |
| `deleteCampaign(id, organizationId)` | Delete campaign and associated leads |
| `startCampaign(id, organizationId)` | Transition to running state, begin processing |
| `pauseCampaign(id, organizationId)` | Pause running campaign |
| `processCampaignLeads(campaignId, organizationId)` | Batch process leads with rate limiting |
| `getCampaignStats(id, organizationId)` | Real-time statistics with ETA |

**Campaign Lifecycle:**

```
DRAFT → SCHEDULED → RUNNING → COMPLETED
         ↓            ↓
       (edit)      PAUSED
```

| Status | Description |
|--------|-------------|
| `draft` | Campaign created without start time |
| `scheduled` | Start time set, awaiting execution |
| `running` | Actively processing leads |
| `paused` | Temporarily halted, can resume |
| `completed` | All leads processed |

**Lead Processing Flow:**

1. **Batch Selection:**
   - Fetches pending leads (batch size = min(send_rate_per_minute, 100))
   - Checks campaign status before each lead (supports pause)

2. **Per-Lead Processing:**
   - DNC check via DNCService
   - Template variable replacement: `{first_name}`, `{last_name}`, `{email}`
   - Optional AI personalization via TextingBrainService
   - Provider resolution for multi-carrier support

3. **Rate Limiting:**
   - Configurable `send_rate_per_minute` (default: 60)
   - 60-second interval between batches
   - Respects A2P throughput limits

4. **Status Tracking:**
   - Per-lead: `pending` → `sent` | `failed`
   - Campaign counters: `leads_sent`, `leads_pending`, `leads_failed`
   - Automatic `completed` transition when queue empty

**Voice Campaign Integration:**
| Method | Description |
|--------|-------------|
| `listVoiceCampaigns(organizationId)` | Get voice campaigns for lead import |
| `getVoiceCampaignLeads(voiceCampaignId, organizationId)` | Extract leads with phone numbers |

---

#### 4.18.3 SuperChargeSMSService (Voicemail Follow-Up)

**File:** `texting/services/SuperChargeSMSService.js`

**Purpose:** Automatic AI-generated SMS follow-up when outbound calls reach voicemail. Integrates with Ultravox call completion webhooks to detect voicemail and trigger contextual text messages.

**Core Components:**
| Component | Responsibility |
|-----------|----------------|
| SuperChargeSMSService | Call outcome processing and SMS generation |
| DNCService | Compliance check before sending |
| MessageQueueService | Reliable message delivery via queue |
| ConversationService | Conversation tracking for replies |

**Key Methods:**

| Method | Description |
|--------|-------------|
| `processCallOutcome(callData, transcript, summary, durationSeconds)` | Main entry point from webhook |
| `deriveCallOutcome(transcript, summary, durationSeconds, metadata)` | AI-powered call classification |
| `generateAISMS(params)` | Fully AI-generated follow-up message |
| `generateTemplateBasedSMS(params)` | Template with AI personalization |

**Call Outcome Detection:**

| Outcome | Detection Criteria | SMS Trigger |
|---------|-------------------|-------------|
| `voicemail` | Transcript contains "voicemail", "leave a message", "at the beep" | ✅ Yes |
| `no_answer` | Duration < 10 seconds | ❌ No |
| `interested` | Keywords: "interested", "tell me more", "sounds good" | ❌ No |
| `not_interested` | Keywords: "not interested", "don't call", "remove me" | ❌ No |
| `completed` | Default for calls > 10 seconds without other signals | ❌ No |

**SMS Generation Modes:**

1. **AI-Generated (Primary):**
   - Uses OpenRouter with `google/gemini-3-flash-preview`
   - Temperature 0.9 for message variety
   - Campaign-specific AI instructions from `sms_ai_instructions`
   - Character limit: 160 (single SMS segment)

2. **Template Variables:**
   - `{{Random_Name}}` - Random human name injection
   - `{{campaign_topic}}` - Campaign name substitution

**Compliance Checks:**

```
Phone on DNC? → Skip
A2P Registration Missing? → Skip
A2P Not Approved? → Skip
```

**Message Queueing:**
- Priority: 8 (high priority for immediate delivery)
- Source: `supercharge_voicemail`
- Includes `call_id` and `campaign_id` for tracking

---

#### 4.18.4 MessageQueueService (Queue Management)

**File:** `texting/services/MessageQueueService.js`

**Purpose:** Reliable SMS message queue with priority handling, rate limiting, retry logic, and distributed locking for multi-worker environments.

**Core Components:**
| Component | Responsibility |
|-----------|----------------|
| MessageQueueService | Queue management singleton |
| TwilioMessagingService | Actual SMS delivery |
| ConversationService | Message tracking and status updates |
| DNCService | Pre-queue compliance validation |

**Key Methods:**

| Method | Description |
|--------|-------------|
| `enqueueMessage(organizationId, conversationId, messageBody, options)` | Add message to queue |
| `processQueue(organizationId, batchSize)` | Process pending messages with rate limiting |
| `getQueueStatus(organizationId)` | Queue statistics by status |
| `cancelQueuedMessage(queueId)` | Cancel pending message |

**Queue Entry Schema:**

| Field | Type | Description |
|-------|------|-------------|
| `organization_id` | UUID | Tenant isolation |
| `conversation_id` | UUID | Associated conversation |
| `message_id` | UUID | Reference to stored message |
| `priority` | Integer | Higher = processed first (1-10) |
| `earliest_send_at` | Timestamp | Scheduled delivery time |
| `max_attempts` | Integer | Retry limit (default: 3) |
| `status` | String | pending, processing, sent, failed, cancelled |
| `locked_by` | String | Worker instance identifier |
| `lock_expires_at` | Timestamp | Lock expiration for recovery |

**Queue Processing Flow:**

```
1. Check A2P enabled + messaging service configured
2. Lock batch with worker instance ID (5-minute timeout)
3. For each message:
   a. Verify message exists
   b. Send via TwilioMessagingService
   c. Update delivery status
   d. Mark queue entry sent/failed
4. Rate limit delay: (1000ms / throughput) * 1.1
5. Unlock failed entries for retry
```

**Retry Strategy:**
- Exponential backoff: `2^attempts` minutes
- Max 3 attempts (configurable)
- Failed entries marked with `last_error`
- Status progression: `pending` → `processing` → `sent` | (retry → `pending`) | `failed`

**Distributed Locking:**
- Worker identifier: `worker-{pid}-{timestamp}`
- Lock timeout: 5 minutes
- Stale lock recovery: entries with expired locks are re-queued

---

#### 4.18.5 DripCampaignService (Drip Campaign Orchestration)

**File:** `texting/services/DripCampaignService.js`

**Purpose:** Multi-step SMS drip campaign management with enrollment tracking, conditional step execution, approval workflow, and AI-powered message personalization.

**Core Components:**
| Component | Responsibility |
|-----------|----------------|
| DripCampaignService | Campaign CRUD and enrollment orchestration |
| TextingBrainService | AI message personalization |
| A2P Registration | Messaging service SID resolution |

**Key Methods:**

| Method | Description |
|--------|-------------|
| `createDripCampaign(organizationId, campaignData, createdBy)` | Create campaign with steps |
| `updateDripCampaign(campaignId, organizationId, updates)` | Modify paused/draft campaigns |
| `approveDripCampaign(campaignId, organizationId, approvedBy)` | Transition to approved status |
| `rejectDripCampaign(campaignId, organizationId, rejectedBy, reason)` | Reject with reason |
| `activateDripCampaign(campaignId, organizationId, activatedBy)` | Start accepting enrollments |
| `pauseDripCampaign(campaignId, organizationId, pausedBy)` | Temporarily halt all processing |
| `enrollInDripCampaign(campaignId, organizationId, enrollmentData)` | Enroll phone numbers |
| `getDripCampaign(campaignId, organizationId, includeSteps)` | Campaign details with stats |
| `listDripCampaigns(organizationId, filters)` | Filtered campaign list |
| `getEnrollments(campaignId, organizationId)` | Enrollment details |

**Campaign Lifecycle:**

```
DRAFT → PENDING_APPROVAL → APPROVED → ACTIVE → COMPLETED
              ↓                          ↓
          REJECTED                    PAUSED
```

| Status | Editable | Can Enroll |
|--------|----------|------------|
| `draft` | ✅ Yes | ❌ No |
| `pending_approval` | ❌ No | ❌ No |
| `approved` | ❌ No | ✅ Yes (auto-activates) |
| `active` | ❌ No | ✅ Yes |
| `paused` | ✅ Yes | ❌ No |
| `completed` | ❌ No | ❌ No |
| `rejected` | ✅ Can resubmit | ❌ No |

**Drip Step Configuration:**

| Field | Description |
|-------|-------------|
| `step_number` | Execution order (1-10) |
| `message_template` | SMS content with variables |
| `delay_minutes` | Wait time before step (0 for first step) |
| `condition_type` | Execution condition: `always`, `no_reply`, `replied` |
| `condition_config` | Additional condition parameters |

**Enrollment Flow:**

1. **Validation:**
   - Campaign must be `approved` or `active`
   - At least one step required
   - A2P registration must be complete

2. **Per-Number Processing:**
   - Skip if already enrolled (configurable)
   - Create conversation if not exists
   - Set `next_message_at` to now for immediate first step

3. **Enrollment Status:**
   - `active` - Receiving messages
   - `paused` - Temporarily halted
   - `completed` - Finished all steps
   - `unsubscribed` - Opted out via STOP

**Validation Rules:**
- Maximum 10 steps per campaign
- `messageTemplate` required for all steps
- `delayMinutes` required for steps 2+
- Unique campaign names per organization

**Database Tables:**

| Table | Purpose |
|-------|---------|
| `texting_drip_campaigns` | Campaign definitions |
| `texting_drip_steps` | Step configurations |
| `texting_drip_enrollments` | Per-number enrollment tracking |
| `texting_conversations` | Conversation state |
| `texting_a2p_registrations` | Messaging service configuration |

---

### 4.19 User & Auth Services

**Purpose:** Comprehensive user management, authentication, and role-based access control (RBAC) for the multi-tenant platform. This service layer handles user lifecycle, session management, permission validation, and audit logging.

**Location:** 
- Auth domain: `src/domains/auth/services/`
- Organizations domain: `src/domains/organizations/services/`
- Admin domain: `src/domains/admin/services/`

---

#### 4.19.1 AuthService

**File:** `src/domains/auth/services/AuthService.js`

**Purpose:** Core authentication service handling user registration, sign-in, session management, and email verification via Supabase Auth.

**Key Features:**
| Feature | Description |
|---------|-------------|
| **Dual Client Architecture** | Service role client for backend ops, anon key client for public auth |
| **Transaction-Safe Registration** | Atomic user creation with automatic rollback on failure |
| **Orphan Cleanup** | Automatic cleanup of orphaned auth records before signup |
| **Unverified User Support** | Allows limited access for unverified users with temporary tokens |
| **Promo Code Tracking** | Captures promo codes and desired plans during signup |

**Key Methods:**

| Method | Parameters | Description |
|--------|------------|-------------|
| `signUp()` | `{email, password, full_name, username?, promo_code?, desired_plan?}` | Register new user with email verification |
| `signIn()` | `{email, password}` | Authenticate user and return session tokens |
| `checkExistingUser()` | `email` | Check for duplicate users in auth and public tables |
| `cleanupOrphanedAuthUser()` | `email` | Remove orphaned auth.users records |
| `createUserWithTransaction()` | `userData` | Atomic user creation with rollback support |
| `resendVerificationEmail()` | `email` | Resend email verification link |
| `resetPassword()` | `email` | Send password reset email |
| `refreshSession()` | `refreshToken` | Refresh JWT session tokens |

**Authentication Flow:**

```
1. User submits credentials
         ↓
2. Clean up orphaned auth records (if signup)
         ↓
3. Validate email format & password strength
         ↓
4. Check for existing user in both auth.users and public.users
         ↓
5. Create auth user via Supabase Auth
         ↓
6. Create public.users record (with UPSERT for race conditions)
         ↓
7. Return session with access_token & refresh_token
         ↓
   [On failure: Rollback auth user creation]
```

**Session Token Structure:**

| Field | Description |
|-------|-------------|
| `access_token` | JWT for API authentication (1 hour expiry) |
| `refresh_token` | Token for session refresh (7 days expiry) |
| `expires_at` | Token expiration timestamp |
| `user_role` | `verified` or `unverified` based on email confirmation |

**Unverified User Handling:**
- Users without email confirmation receive temporary tokens
- Limited access with `needs_verification: true` flag
- 24-hour temporary session expiry
- Full access granted upon email verification

---

#### 4.19.2 UserService

**File:** `src/domains/organizations/services/UserService.js`

**Purpose:** Comprehensive user management with organization assignment, RBAC integration, and limit enforcement.

**Key Features:**
| Feature | Description |
|---------|-------------|
| **Organization Assignment** | Assign users to organizations with automatic role assignment |
| **User Limit Enforcement** | Check organization user limits before adding members |
| **Call Limit Tracking** | Monitor organization monthly call limits |
| **Role Mapping** | Map system roles to RBAC organization roles |
| **Rollback Support** | Automatic cleanup on partial creation failure |

**Key Methods:**

| Method | Parameters | Description |
|--------|------------|-------------|
| `createUserWithOrganizationAndRole()` | `userData, createdBy, skipUserLimit?` | Full user creation with org + role assignment |
| `getOrCreateRole()` | `organizationId, roleSlug, createdBy` | Get existing role or create with retry logic |
| `checkOrganizationCallLimit()` | `organizationId` | Check if org can make more calls this month |
| `checkOrganizationUserLimit()` | `organizationId` | Check if org can add more users |

**User Creation Flow:**

```
1. Validate required fields (email, password, full_name, system_role, organization_id)
         ↓
2. Check for existing user by email
         ↓
3. Create Supabase Auth user (auto-confirm for admin-created users)
         ↓
4. Create/upsert public.users record
         ↓
5. Verify organization exists and is active
         ↓
6. Check organization user limit (unless skipUserLimit=true)
         ↓
7. Assign RBAC role based on system_role mapping:
   • master_admin/admin → organization_admin
   • developer/beta_tester/user → organization_member
         ↓
8. Log audit event
         ↓
   [On failure: Rollback in reverse order]
```

**System Role Types:**

| Role | Mapped RBAC Role | Description |
|------|------------------|-------------|
| `master_admin` | `organization_admin` | Full system access |
| `admin` | `organization_admin` | Organization management |
| `developer` | `organization_member` | Developer tools access |
| `beta_tester` | `organization_member` | Beta features access |
| `user` | `organization_member` | Standard user access |

---

#### 4.19.3 UserRolesService

**File:** `src/domains/organizations/services/UserRolesService.js`

**Purpose:** Manages the multi-role system allowing users to have multiple system roles simultaneously. Supports both the new `user_system_roles` table and legacy `users.system_role` column.

**Valid System Roles:**

| Role | Description |
|------|-------------|
| `user` | Standard user with basic access |
| `beta_tester` | Access to beta features |
| `developer` | Developer tools access |
| `prompt_engineer` | Can engineer and approve AI agent prompts |
| `support_agent` | Can handle support tickets and view staff support interface |
| `client_portal_admin` | Can access and manage client success portal |
| `admin` | Organization management and customer success access |
| `master_admin` | Full system access including master admin panel |

**Key Methods:**

| Method | Parameters | Description |
|--------|------------|-------------|
| `getUserRoles()` | `userId` | Get all roles (combines new table + legacy column) |
| `hasRole()` | `userId, roleName` | Check if user has specific role |
| `hasAnyRole()` | `userId, roleNames[]` | Check if user has any of specified roles |
| `assignRole()` | `userId, roleName, assignedBy, notes?` | Add role to user |
| `removeRole()` | `userId, roleName, removedBy` | Remove role from user |
| `setUserRoles()` | `userId, roleNames[], assignedBy, notes?` | Replace all roles |
| `getUsersByRole()` | `roleName` | Get all users with a specific role |
| `getAllUsers()` | - | Get all users with basic info |
| `getValidRoles()` | - | Get list of all valid role definitions |

**Role Data Structure:**

```javascript
{
  role_name: 'prompt_engineer',
  source: 'user_system_roles',     // or 'legacy_system_role'
  assigned_at: '2026-01-15T...',
  assigned_by: 'admin-user-id',
  notes: 'Assigned for AI prompt work',
  description: 'Can engineer and approve AI agent prompts'
}
```

**Backward Compatibility:**
- Queries both `user_system_roles` table (new) and `users.system_role` column (legacy)
- Deduplicates roles from both sources
- Legacy roles marked with `source: 'legacy_system_role'`

---

#### 4.19.4 PermissionService

**File:** `src/domains/organizations/services/PermissionService.js`

**Purpose:** Core permission validation service with caching, resource-level permissions, and ownership-based access control.

**Key Features:**
| Feature | Description |
|---------|-------------|
| **Permission Caching** | 5-minute cache to reduce database queries |
| **Denial Log Cooldown** | 15-minute cooldown per user/org/permission to prevent log spam |
| **Admin Role Bypass** | `law_firm_admin`, `organization_admin`, `org_admin` roles bypass all permission checks |
| **Resource-Level Permissions** | Granular permissions on specific resources |
| **Ownership-Based Access** | Different permissions for resource owners vs others |

**Key Methods:**

| Method | Parameters | Description |
|--------|------------|-------------|
| `hasPermission()` | `userId, organizationId, permissionName, context?` | Check single permission (cached) |
| `hasPermissions()` | `userId, organizationId, permissionNames[], context?` | Check multiple permissions |
| `hasAnyPermission()` | `userId, organizationId, permissionNames[], context?` | Check if user has any of permissions |
| `hasAllPermissions()` | `userId, organizationId, permissionNames[], context?` | Check if user has all permissions |
| `getUserPermissions()` | `userId, organizationId` | Get all effective permissions for user |
| `getAllPermissions()` | `filters?` | Get all system permissions |
| `getPermissionsByCategory()` | `category` | Get permissions in category |
| `hasResourcePermission()` | `userId, orgId, permission, resourceType, resourceId, context?` | Resource-level check |
| `hasOwnershipPermission()` | `userId, orgId, permission, resourceOwnerId, context?` | Ownership-based check |
| `evaluatePermission()` | `userId, orgId, permission, context?` | Detailed permission evaluation with reasoning |
| `createPermission()` | `permissionData, createdBy, requestInfo?` | Create new permission |

**Permission Evaluation Flow:**

```
1. Check cache (5-min TTL)
         ↓
2. Check for admin role bypass (law_firm_admin, org_admin, organization_admin)
         ↓ (if admin role found → GRANT)
3. Call database function: check_user_permission()
         ↓
4. Cache result
         ↓
5. Log denials (with 15-min cooldown)
         ↓
6. Return boolean result
```

**Permission Structure:**

| Field | Description |
|-------|-------------|
| `name` | Unique permission identifier (e.g., `users:create`) |
| `display_name` | Human-readable name |
| `category` | Permission grouping (e.g., `user_management`) |
| `action` | CRUD action: `create`, `read`, `update`, `delete` |
| `scope` | Permission scope: `organization`, `system` |
| `is_active` | Whether permission is currently active |

---

#### 4.19.5 RBACService

**File:** `src/domains/organizations/services/RBACService.js`

**Purpose:** Comprehensive role-based access control for both system-level and organization-level permissions. Supports the multi-role system.

**System Role Hierarchy (0-7, higher = more permissions):**

| Level | Role | Key Permissions |
|-------|------|-----------------|
| 0 | `user` | `profile:read`, `profile:update`, `onboarding:access` |
| 1 | `beta_tester` | + `beta_features:access` |
| 2 | `developer` | + `developer_tools:access` |
| 3 | `prompt_engineer` | + `prompt_engineering:access/manage`, `campaign_prompts:approve`, `receptionist_prompts:approve` |
| 4 | `support_agent` | + `support:access/manage_tickets/view_all_tickets` |
| 5 | `client_portal_admin` | + `customer_success:access`, `portal:manage_leads/view_analytics` |
| 6 | `admin` | + `organization:create/view_all` |
| 7 | `master_admin` | + All permissions including `system:full_access` |

**Key Methods:**

| Method | Parameters | Description |
|--------|------------|-------------|
| `hasSystemPermission()` | `userId, permission` | Check system-level permission (multi-role aware) |
| `hasAnySystemPermission()` | `userId, permissions[]` | Check for any of specified permissions |
| `getUserSystemPermissions()` | `userId` | Get all permissions from all assigned roles |
| `canAccessCustomerSuccessPortal()` | `userId` | Check portal access |
| `canManageOrganizations()` | `userId` | Check organization management access |
| `canViewAllOrganizations()` | `userId` | Check view-all-orgs access |
| `getUserRoleLevel()` | `userId` | Get highest role level (0-7) |
| `hasRoleLevel()` | `userId, requiredLevel` | Check if user meets level requirement |
| `hasOrganizationPermission()` | `userId, organizationId, permission` | Check org-specific permission |
| `hasOrganizationAccess()` | `userId, organizationId` | Check if user can access org |
| `getUserAccessProfile()` | `userId` | Get comprehensive access profile |
| `createAuditLog()` | `orgId, userId, action, resourceType, resourceId?, details?, status?, errorMessage?` | Log RBAC audit event |
| `logAuthEvent()` | `userId, action, details?` | Log authentication event |
| `logSystemUserAction()` | `userId, action, resourceType, resourceId?, details?` | Log organization-less user action |

**System Permissions by Role:**

```javascript
// Example: master_admin has all permissions
master_admin: [
  'profile:read', 'profile:update', 'onboarding:access',
  'beta_features:access', 'developer_tools:access',
  'customer_success:access', 'prompt_engineering:access',
  'prompt_engineering:manage', 'campaign_prompts:approve',
  'receptionist_prompts:approve', 'support:access',
  'support:manage_tickets', 'support:view_all_tickets',
  'organization:create', 'organization:view_all',
  'organization:manage_all', 'system:manage_users',
  'system:manage_billing', 'system:full_access'
]
```

**Access Profile Structure:**

```javascript
{
  user: { id, email, first_name, last_name, system_role, status },
  system: {
    role_level: 7,
    permissions: ['profile:read', 'system:full_access', ...],
    can_access_customer_success: true,
    can_manage_organizations: true,
    can_view_all_organizations: true
  },
  organizations: [
    { organization_id, organization: {name, type}, role: {name, slug} }
  ]
}
```

---

#### 4.19.6 AuditService

**File:** `src/domains/organizations/services/AuditService.js`

**Purpose:** Organization-level audit logging for DID operations, balance changes, permissions, and webhook events. Provides compliance reporting and data export.

**Key Methods:**

| Method | Parameters | Description |
|--------|------------|-------------|
| `createAuditLog()` | `orgId, userId, action, resourceType, resourceId?, details?, requestInfo?, status?, errorMessage?` | Create generic audit entry |
| `logDIDSearch()` | `orgId, userId, filters, resultsCount, carrier, requestInfo?, status?, errorMessage?` | Log DID search |
| `logDIDPurchase()` | `orgId, userId, phoneNumber, phoneNumberId, carrier, costs, requestInfo?, status?, errorMessage?` | Log DID purchase |
| `logDIDRelease()` | `orgId, userId, phoneNumber, phoneNumberId, carrier, requestInfo?, status?, errorMessage?` | Log DID release |
| `logDIDConfiguration()` | `orgId, userId, phoneNumber, phoneNumberId, oldConfig, newConfig, carrier, requestInfo?, status?, errorMessage?` | Log DID config change |
| `logBalanceOperation()` | `orgId, userId, operation, amount, balanceBefore, balanceAfter, description, requestInfo?, status?, errorMessage?` | Log balance change |
| `logPermissionOperation()` | `orgId, granterId, targetUserId, permissionType, operation, requestInfo?, status?, errorMessage?` | Log permission grant/revoke |
| `logWebhookEvent()` | `orgId, carrier, eventType, eventId, payload, status?, errorMessage?` | Log webhook processing |
| `getAuditLogs()` | `orgId, filters?, limit?, offset?` | Retrieve audit logs with pagination |
| `getAuditStatistics()` | `orgId, startDate, endDate` | Get audit statistics |
| `exportAuditLogs()` | `orgId, startDate, endDate, format?` | Export logs (JSON/CSV) |
| `cleanupOldLogs()` | `retentionDays?` | Cleanup logs older than retention period (default: 365 days) |
| `getUserActivitySummary()` | `orgId, userId, startDate, endDate` | Get user activity summary |

**Audit Log Entry Structure:**

```javascript
{
  id: 'uuid',
  organization_id: 'org-uuid',
  user_id: 'user-uuid',
  action: 'purchase',
  resource_type: 'did',
  resource_id: 'phone-number-id',
  details: {
    phoneNumber: '+15551234567',
    carrier: 'twilio',
    costs: { setup: 1.00, monthly: 1.15 },
    purchaseTimestamp: '2026-01-29T...'
  },
  ip_address: '192.168.1.1',
  user_agent: 'Mozilla/5.0...',
  api_endpoint: '/api/v1/dids/purchase',
  status: 'success',
  error_message: null,
  created_at: '2026-01-29T...'
}
```

**Audit Statistics Structure:**

```javascript
{
  totalOperations: 456,
  successfulOperations: 440,
  failedOperations: 16,
  operationsByAction: { search: 120, purchase: 50, release: 10 },
  operationsByDay: { '2026-01-28': 45, '2026-01-29': 67 },
  successRate: 96.49
}
```

---

#### 4.19.7 AuditLogService (Admin)

**File:** `src/domains/admin/services/AuditLogService.js`

**Purpose:** Admin-level audit logging for master admin actions including organization management, billing changes, and system configuration updates.

**Key Methods:**

| Method | Parameters | Description |
|--------|------------|-------------|
| `getAuditLogs()` | `{page?, limit?, actionType?, targetType?, userId?, startDate?, endDate?}` | Get paginated admin audit logs |
| `getAuditLogById()` | `id` | Get single audit log entry |
| `getSecurityEvents()` | `{page?, limit?, severity?}` | Get security events (failed logins, permission escalations) |
| `getAdminActivitySummary()` | `dateRange` | Get admin activity summary with top admins |
| `exportAuditLogs()` | `{startDate, endDate, format, requestedBy}` | Export admin audit logs |

**Admin Audit Log Structure:**

```javascript
{
  id: 'uuid',
  admin_user_id: 'admin-uuid',
  action_type: 'create_organization',
  target_type: 'organization',
  target_id: 'org-uuid',
  changes: { name: 'New Healthcare Org', status: 'active' },
  timestamp: '2026-01-29T...',
  ip_address: '192.168.1.1',
  users: { email: 'admin@lojiq.ai', full_name: 'Admin User' }
}
```

**Security Event Types:**

| Type | Severity | Description |
|------|----------|-------------|
| `failed_login` | Medium | Multiple failed login attempts from same IP |
| `permission_escalation` | High | Unauthorized access attempt to admin functions |
| `api_rate_limit` | Low | API rate limit exceeded |
| `data_export` | Medium | Large data export initiated |

**Admin Action Types:**

| Action Type | Target Type | Description |
|-------------|-------------|-------------|
| `create_organization` | `organization` | New organization created |
| `update_organization` | `organization` | Organization settings modified |
| `approve_organization` | `organization` | Organization approved for service |
| `suspend_organization` | `organization` | Organization suspended |
| `update_billing` | `organization` | Billing plan/price changed |
| `issue_refund` | `transaction` | Refund issued |
| `system_config_update` | `system` | System configuration changed |
| `export_audit_logs` | `audit_log` | Audit log export requested |

---

#### 4.19.8 Permission Model

**Multi-Layer Permission Architecture:**

```
┌─────────────────────────────────────────────────────────────────┐
│                    System-Level Permissions                      │
│  (Managed by RBACService + UserRolesService)                    │
│  • system:full_access, organization:manage_all, etc.            │
└─────────────────────────────────────────────────────────────────┘
                              ↓
┌─────────────────────────────────────────────────────────────────┐
│                  Organization-Level Permissions                  │
│  (Managed by PermissionService + roles table)                   │
│  • users:create, campaigns:manage, billing:view, etc.           │
└─────────────────────────────────────────────────────────────────┘
                              ↓
┌─────────────────────────────────────────────────────────────────┐
│                   Resource-Level Permissions                     │
│  (Managed by PermissionService.hasResourcePermission)           │
│  • Access to specific campaign, DID, or user record             │
└─────────────────────────────────────────────────────────────────┘
```

**Database Tables:**

| Table | Purpose |
|-------|---------|
| `users` | User accounts with legacy `system_role` column |
| `user_system_roles` | Multi-role assignments (new system) |
| `roles` | Organization-level role definitions |
| `user_roles` | User-to-organization-role assignments |
| `permissions` | Available permission definitions |
| `role_permissions` | Permissions assigned to roles |
| `did_audit_logs` | Organization audit trail |
| `admin_audit_log` | Master admin audit trail |

---

### 4.20 Legal & Onboarding Services

**Purpose:** Comprehensive legal document management, compliance tracking, and specialized onboarding workflows for the platform. This service layer handles legal document versioning, user acceptance tracking, campaign acknowledgements, and industry-specific onboarding flows (with specialized support for law firms).

**Location:**
- Legal domain: `src/domains/legal/services/`
- Onboarding domain: `src/domains/onboarding/services/`

---

#### 4.20.1 LegalDocumentService

**File:** `src/domains/legal/services/LegalDocumentService.js`

**Purpose:** Manages legal documents including Terms of Service, Privacy Policies, and Campaign Launch Disclaimers with version control, activation workflows, and user/campaign acceptance tracking.

**Key Features:**
| Feature | Description |
|---------|-------------|
| **Document Versioning** | Track multiple versions with supersession chain |
| **Activation Workflow** | Draft → Active → Archived lifecycle with automatic archival of previous versions |
| **User Acceptance Tracking** | Record when users accept legal documents with IP, user agent, and context |
| **Campaign Acknowledgements** | Track legal acknowledgements for campaign launches |
| **Compliance Auditing** | Full audit trail of document acceptances with timestamps |

**Supported Document Types:**
| Type | Description |
|------|-------------|
| `terms_of_service` | Platform terms and conditions |
| `privacy_policy` | Data handling and privacy terms |
| `campaign_launch_disclaimer` | Legal acknowledgement required before launching campaigns |
| `acceptable_use_policy` | Platform usage guidelines |

**Key Methods:**

| Method | Parameters | Description |
|--------|------------|-------------|
| `getLatestActiveDocument()` | `documentType` | Fetch most recent active document by type |
| `getDocumentById()` | `documentId` | Retrieve specific document by ID |
| `getAllDocuments()` | `filters?` | List all documents with optional type/status filters |
| `createDocument()` | `documentData, createdBy` | Create new document (starts as draft) |
| `updateDocument()` | `documentId, updates` | Update document title, content, or status |
| `activateDocument()` | `documentId` | Activate document and archive previous active version |
| `hasUserAcceptedLatest()` | `userId, documentType` | Check if user has accepted latest version |
| `recordUserAcceptance()` | `userId, documentId, acceptanceDetails` | Record user's acceptance of a document |
| `getUserAcceptances()` | `userId` | Get all document acceptances for a user |
| `hasCampaignAcknowledgement()` | `campaignId` | Check if campaign has required legal acknowledgement |
| `recordCampaignAcknowledgement()` | `campaignId, userId, organizationId, details` | Record campaign launch acknowledgement |
| `getCampaignAcknowledgements()` | `organizationId` | Get all campaign acknowledgements for organization |

**Acceptance Details Tracked:**
| Field | Description |
|-------|-------------|
| `accepted_ip` | IP address of acceptance |
| `user_agent` | Browser/client user agent |
| `acceptance_context` | Additional context JSON (e.g., signup flow, campaign details) |
| `document_version` | Version of document at time of acceptance |

**Database Tables:**
| Table | Purpose |
|-------|---------|
| `legal_documents` | Document definitions with versions and content |
| `user_legal_acceptances` | User acceptance records with audit data |
| `campaign_launch_acknowledgements` | Campaign-specific legal acknowledgements |

---

#### 4.20.2 LegalOnboardingService

**File:** `src/domains/onboarding/services/LegalOnboardingService.js`

**Purpose:** Specialized onboarding service for law firms handling legal practice-specific workflows including practice area configuration, attorney credential tracking, compliance requirements, conflict checking, and court deadline management.

**Key Features:**
| Feature | Description |
|---------|-------------|
| **Legal Practice Data Collection** | Practice areas, bar admissions, jurisdictions |
| **Attorney Verification** | Bar number validation and credential tracking |
| **Malpractice Insurance** | Insurance requirements and expiration tracking |
| **Conflict Checking System** | Initialize conflict checking configurations |
| **Court Deadline Management** | Set up legal deadline tracking workflows |
| **Client Intake Workflows** | Configure legal-specific client intake processes |
| **Legal Phone Book** | Pre-configured phone book entries for courts, clerks, etc. |

**Key Methods:**

| Method | Parameters | Description |
|--------|------------|-------------|
| `createLegalOrganization()` | `userId, legalOrganizationData` | Create law firm with all legal configurations |
| `createLegalBaseOrganization()` | `userId, organizationData` | Create base organization using core services |
| `setupLegalConfigurations()` | `organizationId, userId, legalData` | Apply legal-specific configurations |
| `configurePracticeAreas()` | `organizationId, practiceAreas, userId` | Set up practice area configurations |
| `setupAttorneyCredentials()` | `organizationId, credentials, userId` | Store attorney bar admissions and credentials |
| `initializeLegalCompliance()` | `organizationId, userId, requirements` | Initialize compliance tracking system |
| `setupLegalPhoneBook()` | `organizationId, userId, customEntries` | Create legal-specific phone book entries |
| `createLegalPhoneBookCategories()` | `organizationId, receptionistId, userId` | Set up court/clerk phone book categories |
| `initializeConflictChecking()` | `organizationId, userId, config` | Configure conflict of interest checking |
| `initializeDeadlineManagement()` | `organizationId, userId, config` | Set up court deadline tracking |
| `setupLegalDocumentTemplates()` | `organizationId, templates, userId` | Configure legal document templates |
| `setupClientIntakeWorkflows()` | `organizationId, intakeConfig, userId` | Configure client intake forms and flows |
| `validateBarAdmission()` | `barAdmission` | Verify bar admission credentials |
| `getLegalOnboardingStatus()` | `userId` | Get current legal onboarding progress |
| `getLegalConfigurationStatus()` | `userId` | Check status of legal configurations |
| `completeLegalOrganizationSetup()` | `userId, legalData, subscriptionId` | Finalize legal organization setup |

**Legal Practice Data Structure:**
| Field | Description |
|-------|-------------|
| `practice_areas` | Array of practice area slugs (e.g., `family_law`, `criminal_defense`) |
| `primary_jurisdiction` | Primary state/jurisdiction of practice |
| `additional_jurisdictions` | Other jurisdictions where firm is admitted |
| `federal_court_admissions` | Federal court admissions (e.g., `9th_circuit`) |
| `attorney_count` | Number of attorneys in firm |

**Compliance Configuration:**
| Feature | Description |
|---------|-------------|
| `malpractice_insurance` | Insurance carrier, policy number, coverage amount, expiration |
| `trust_account_compliance` | IOLTA/trust account tracking requirements |
| `continuing_education` | CLE requirements tracking |
| `conflict_checking` | Conflict of interest checking rules |
| `document_retention` | Legal document retention policies |

---

#### 4.20.3 LegalValidationService

**File:** `src/domains/onboarding/services/LegalValidationService.js`

**Purpose:** Comprehensive validation service for legal industry requirements including bar admission verification, malpractice insurance requirements, practice area legitimacy, and professional compliance validation.

**Key Features:**
| Feature | Description |
|---------|-------------|
| **Bar Admission Verification** | Validate bar numbers and jurisdiction codes |
| **Malpractice Insurance Validation** | Check coverage amounts and expiration dates |
| **Practice Area Validation** | Verify legitimate practice areas and specializations |
| **Compliance Scoring** | Calculate overall compliance readiness score |
| **Conflict Detection** | Check for practice area conflicts |
| **Next Steps Generation** | Provide actionable next steps for compliance |

**Key Methods:**

| Method | Parameters | Description |
|--------|------------|-------------|
| `validateLawFirmOnboardingData()` | `legalData` | Comprehensive validation of all legal firm data |
| `validateBaseOrganizationData()` | `orgData` | Validate basic organization requirements |
| `validateLegalPracticeData()` | `practiceData` | Validate practice areas and jurisdictions |
| `validateAttorneyCredentials()` | `credentials` | Validate all attorney credentials |
| `validateSingleAttorneyCredential()` | `credential, index` | Validate individual attorney credential |
| `validateComplianceRequirements()` | `complianceReqs` | Validate compliance configurations |
| `validatePracticeAreas()` | `practiceAreas` | Check practice area legitimacy |
| `validateMalpracticeInsurance()` | `insuranceData` | Validate insurance requirements |
| `verifyBarAdmission()` | `barNumber, barState` | Verify bar admission with registry |
| `getSpecializationRequirements()` | `practiceAreas` | Get requirements for specific practice areas |
| `checkPracticeAreaConflicts()` | `practiceAreas` | Detect conflicting practice areas |
| `validateTrustAccountRequirements()` | `trustAccountReqs` | Validate IOLTA/trust account setup |
| `validateDocumentRetentionPolicies()` | `retentionPolicies` | Check document retention configurations |
| `validateContinuingEducationRequirements()` | `educationReqs` | Validate CLE tracking setup |
| `validateConflictCheckingRequirements()` | `conflictReqs` | Validate conflict checking configuration |
| `calculateComplianceScore()` | `requirementsStatus` | Calculate 0-100 compliance score |
| `generateNextSteps()` | `validationResult` | Generate actionable compliance steps |
| `validateSetupReadiness()` | `legalData` | Check if ready to complete setup |

**Validation Result Structure:**
```javascript
{
  isValid: boolean,
  errors: string[],
  warnings: string[],
  requirements_status: {
    practice_data: { isValid, errors },
    attorney_credentials: { isValid, errors },
    compliance: { isValid, warnings }
  },
  compliance_score: number, // 0-100
  next_steps: string[]
}
```

**Valid Jurisdictions:**
All 50 US states plus DC, Puerto Rico, Guam, Virgin Islands, and American Samoa (uses standard two-letter state codes).

**Minimum Compliance Requirements:**
| Requirement | Threshold |
|-------------|-----------|
| Malpractice Insurance | $100,000 minimum coverage |
| Bar Admission | At least one valid bar admission |
| Practice Areas | At least one defined practice area |

---

#### 4.20.4 OnboardingService

**File:** `src/domains/onboarding/services/OnboardingService.js`

**Purpose:** Core user onboarding service handling organization creation, user invitation flows, subscription selection, and orchestrating industry-specific onboarding through specialized services (like LegalOnboardingService for law firms).

**Key Features:**
| Feature | Description |
|---------|-------------|
| **Organization Creation** | Full workflow from user signup to organization setup |
| **Subscription Integration** | Plan selection and Stripe subscription management |
| **Industry Templates** | Apply industry-specific role configurations |
| **Voicemail Provisioning** | Optional automated voicemail number provisioning |
| **User Invitation Flows** | Join organization via invitation token |
| **Join Requests** | Request to join existing organization |
| **Business Intelligence** | Comprehensive customer profiling during onboarding |
| **Legal Delegation** | Delegates to LegalOnboardingService for law firms |

**Key Methods:**

| Method | Parameters | Description |
|--------|------------|-------------|
| `createOrganization()` | `userId, organizationData, options` | Create basic organization with admin assignment |
| `createComprehensiveOrganization()` | `userId, organizationData` | Enhanced creation with business intelligence |
| `joinOrganizationByInvitation()` | `userId, invitationToken` | Join organization using invitation token |
| `requestToJoinOrganization()` | `userId, organizationId, message` | Submit join request to organization |
| `getAvailableSubscriptionPlans()` | `serviceType?` | List available subscription plans |
| `selectSubscriptionPlan()` | `userId, planId, stripeSubscriptionId` | Associate subscription with user |
| `getAvailableIndustryTemplates()` | - | List available industry templates |
| `getUserOnboardingStatus()` | `userId` | Get current onboarding status and progress |
| `skipOnboarding()` | `userId` | Skip optional onboarding steps |
| `createSubscriptionAndInitiatePayment()` | `userId, planId` | Create subscription and get payment URL |
| `completeOrganizationSetup()` | `userId, orgData, subscriptionId, userData` | Finalize organization setup |
| `completeOnboardingFlow()` | `userId, planId, organizationData` | Complete full onboarding in one call |
| `getUserOnboardingStatusEnhanced()` | `userId` | Get detailed onboarding status with progress |
| `createLawFirmOrganization()` | `userId, legalOrgData` | Delegate to LegalOnboardingService |
| `completeLawFirmOrganizationSetup()` | `userId, legalData, subscriptionId` | Complete law firm setup |
| `getLawFirmOnboardingStatus()` | `userId` | Get law firm-specific onboarding status |

**Onboarding Status Values:**
| Status | Description |
|--------|-------------|
| `pending_email_verification` | Awaiting email verification |
| `pending_plan_selection` | User needs to select subscription plan |
| `pending_payment` | Payment required |
| `pending_organization_creation` | Ready to create organization |
| `pending_setup` | Organization created, additional setup needed |
| `completed` | Onboarding fully complete |

**Organization Creation Flow:**
```
1. Validate user exists and is active
         ↓
2. Verify active subscription exists
         ↓
3. Check user not already in organization
         ↓
4. Create organization with status 'pending_setup'
         ↓
5. Apply industry template (if specified)
         ↓
6. Assign user as organization admin
         ↓
7. Link subscriptions to organization
         ↓
8. Update user onboarding_status to 'completed'
         ↓
9. Send welcome email
         ↓
10. Log onboarding event
         ↓
[Optional: Provision voicemail number]
```

**Integration with LegalOnboardingService:**
When `industry === 'law_firm'`, OnboardingService delegates to LegalOnboardingService for specialized legal workflows:
- Legal practice data collection
- Attorney credential verification
- Compliance requirement setup
- Conflict checking initialization
- Court deadline management

---

### 4.21 Analytics & Business Intelligence Services

The analytics domain provides comprehensive data aggregation, business intelligence metrics, and real-time activity tracking capabilities. These services power the analytics dashboards and reporting features across the platform.

**Directory:** `src/domains/analytics/services/`

---

#### 4.21.1 OrganizationalAnalyticsService

**File:** `src/domains/analytics/services/OrganizationalAnalyticsService.js`

**Purpose:** Comprehensive dashboard analytics aggregation providing business intelligence metrics, call analytics, campaign performance, agent efficiency, cost analysis, and actionable recommendations for organizations.

**Key Methods:**

| Method | Parameters | Description |
|--------|------------|-------------|
| `getOrganizationAnalyticsDashboard()` | `organizationId, range` | Main dashboard aggregation with all metrics |
| `getCallAnalytics()` | `organizationId, dateRange` | Comprehensive call data analysis |
| `getCampaignPerformance()` | `organizationId, dateRange` | Campaign success and ROI metrics |
| `getAgentEfficiency()` | `organizationId, dateRange` | AI agent performance analysis |
| `getDIDUtilization()` | `organizationId, dateRange` | Phone number usage statistics |
| `getBusinessImpact()` | `organizationId, dateRange` | Revenue and business outcome metrics |
| `getCostAnalysis()` | `organizationId, dateRange` | Cost per call, per lead analysis |
| `getAccountHealth()` | `organizationId` | Overall account health scoring |
| `getTranscriptAnalytics()` | `organizationId, dateRange` | Call transcript sentiment analysis |
| `generateRecommendations()` | `organizationId, metrics` | AI-powered optimization suggestions |
| `fetchAllRecords()` | `query, batchSize` | Paginated fetching bypassing 1000-record limit |

**Dashboard Response Structure:**
```javascript
{
  overview: { /* high-level KPIs */ },
  call_analytics: {
    summary: { total_calls, answered_calls, success_rate, transfer_rate },
    timing: { avg_duration_seconds, peak_hours, calls_by_day },
    quality: { dispositions, quality_score, avg_campaign_confidence },
    trends: { daily_trend, success_rate_trend, duration_trend }
  },
  campaign_performance: [ /* per-campaign metrics */ ],
  agent_efficiency: [ /* per-agent performance */ ],
  did_utilization: [ /* phone number usage */ ],
  business_impact: { /* revenue metrics */ },
  cost_analysis: { /* cost per call/lead */ },
  account_health: { /* health score */ },
  transcript_analytics: { /* sentiment analysis */ },
  recommendations: [ /* optimization suggestions */ ],
  generated_at: "ISO timestamp",
  range: "7days|30days|3months|1year"
}
```

**Time Range Options:**
| Range | Period |
|-------|--------|
| `7days` | Last 7 days |
| `30days` | Last 30 days |
| `3months` | Last 3 months |
| `1year` | Last 12 months |

**Data Aggregation Patterns:**
- Uses batch fetching with `.range()` to bypass Supabase 1000-record limit
- Graceful error handling per analytics section (isolated failures)
- Quality score calculation based on success rate, transfer rate, and duration
- Trend calculation with daily/weekly granularity

---

#### 4.21.2 DailyActivityAnalyticsService

**File:** `src/domains/analytics/services/DailyActivityAnalyticsService.js`

**Purpose:** Provides daily activity analytics with adjustable measure types for customizable time-series reporting. Powers the daily activity charts with configurable metrics.

**Key Methods:**

| Method | Parameters | Description |
|--------|------------|-------------|
| `getDailyActivityAnalytics()` | `organizationId, options` | Get daily metrics with specified measure type |
| `getAvailableMeasures()` | - | List available measure types for dropdown |
| `validateAndParseDateRange()` | `startDate, endDate` | Parse and validate ISO date strings |
| `getCallData()` | `organizationId, dateRange, agentId` | Fetch filtered call data |
| `generateDailyAggregation()` | `calls, measure, dateRange` | Calculate daily metrics by measure |
| `calculateSummaryMetrics()` | `calls, measure` | Overall period summary |
| `getComparisonMetrics()` | `organizationId, dateRange, measure, agentId` | Compare vs previous period |

**Available Measures:**
| Measure Key | Label | Unit | Chart Type |
|-------------|-------|------|------------|
| `total_calls` | Total Calls | calls | line |
| `answered_calls` | Answered Calls | calls | area |
| `avg_duration` | Average Duration | seconds | line |
| `success_rate` | Success Rate | percentage | line |
| `disposition_breakdown` | Disposition Breakdown | calls | stacked_bar |
| `response_time` | Response Time | seconds | line |

**Response Structure:**
```javascript
{
  success: true,
  data: {
    daily_data: [
      { date: "2026-01-15", value: 45, calls_count: 45, label: "Total Calls" },
      /* ... per-day entries */
    ],
    summary_metrics: {
      total_calls, answered_calls, missed_calls, success_rate,
      transfer_rate, avg_duration, /* measure-specific fields */
    },
    comparison_metrics: {
      previous_period: { date_range, summary },
      current_period: { date_range, summary },
      changes: { total_calls: { absolute, percentage }, /* ... */ }
    },
    measure_type: "total_calls",
    date_range: { start, end },
    agent_filter: null | "agent_id"
  }
}
```

**Calculation Methods:**
| Method | Description |
|--------|-------------|
| `getAnsweredCalls()` | Filter for human-answered, non-missed calls with duration > 0 |
| `getSuccessfulCalls()` | Completed calls with duration > 30s answered by humans |
| `calculateAverageDuration()` | Mean duration of calls with positive duration |
| `calculateDailySuccessRate()` | Daily success percentage |
| `calculateDispositionBreakdown()` | Count by disposition category |
| `calculateAverageResponseTime()` | Mean time to answer using machine detection duration |
| `calculateMedianDuration()` | Median call duration for period |

---

#### 4.21.3 RecentActivityService

**File:** `src/domains/analytics/services/RecentActivityService.js`

**Purpose:** Aggregates recent activities from multiple sources (calls, voicemails, transfers) into a unified activity feed for real-time dashboard updates.

**Key Methods:**

| Method | Parameters | Description |
|--------|------------|-------------|
| `getRecentActivity()` | `organizationId, options` | Get unified activity feed |
| `getCallActivities()` | `organizationId, sinceDate, agentId` | Extract call-based activities |
| `getVoicemailActivities()` | `organizationId, sinceDate, agentId` | Extract voicemail activities |
| `getTransferActivities()` | `organizationId, sinceDate, agentId` | Extract transfer activities |
| `enhanceActivities()` | `activities, organizationId` | Add context and formatting |

**Activity Types:**
| Type | Source | Description |
|------|--------|-------------|
| `call_answered` | calls table | Human-answered completed calls |
| `call_transferred` | calls table | Calls with completed transfers |
| `message_taken` | calls table | Incomplete calls with notes |
| `inquiry_answered` | calls table | Campaign calls with outcomes |
| `voicemail_received` | voicemails table | New voicemail recordings |
| `voicemail_processed` | voicemails table | Transcribed voicemails |

**Query Options:**
| Option | Default | Description |
|--------|---------|-------------|
| `limit` | 10 | Maximum activities to return |
| `agentId` | null | Filter by specific AI agent |
| `hours` | 48 | Lookback period in hours |
| `activityTypes` | null | Filter by activity types array |

**Activity Object Structure:**
```javascript
{
  id: "call-answered-uuid",
  activity_type: "call_answered",
  timestamp: "2026-01-29T10:30:00Z",
  description: "Sarah Johnson called about pricing inquiry",
  details: {
    call_id, duration, disposition, purpose, contact_name
  },
  duration: 180,
  contact_info: { name: "Sarah Johnson", phone_number: "+1 (555) 123-4567" },
  icon: "phone",
  status: "completed",
  priority: "medium",
  formatted_timestamp: "10:30 AM",
  relative_time: "2 hours ago",
  formatted_duration: "3m 0s",
  agent_info: { /* associated AI agent */ }
}
```

**Enhancement Features:**
- Contact name extraction from leads or transcript analysis
- Call purpose extraction from transcript
- Transfer destination resolution
- Agent information lookup by phone number
- Campaign information linking
- Priority determination based on activity context

**Priority Logic:**
| Condition | Priority |
|-----------|----------|
| Callback requested in message | high |
| Campaign success pending | medium |
| Voicemail received | medium |
| Processed voicemail | low |

---

> **Note:** CallTranscriptService and TranscriptAnalysisService are documented in [Section 4.17 - Call & Recording Services](#417-call--recording-services).

---

#### 4.21.4 Analytics Routes

**File:** `src/domains/analytics/routes/analytics.js`

**Exposed Endpoints:**
| Endpoint | Method | Description |
|----------|--------|-------------|
| `/analytics/dashboard` | GET | Full organizational dashboard |
| `/analytics/daily-activity` | GET | Daily activity with configurable measures |
| `/analytics/recent-activity` | GET | Recent activity feed |
| `/analytics/measures` | GET | Available measure types |
| `/analytics/transcripts/:callId` | GET | Individual call transcript |

---

### 4.22 Appointment & Scheduling Services

**Purpose:** Unified appointment management system for calendar-synced bookings and automated AI call scheduling. Handles inbound receptionist bookings, outbound AI callbacks, manual entries, and external calendar integration.

**Core Components:**
| Component | File | Responsibility |
|-----------|------|----------------|
| AppointmentService | `telephony/services/AppointmentService.js` | Appointment CRUD, availability checking, calendar sync |
| SchedulerProcessor | `telephony/services/scheduler-processor.js` | Automated execution of scheduled AI calls |
| CalendarIntegrationService | `telephony/services/CalendarIntegrationService.js` | External calendar platform sync |

---

#### 4.22.1 AppointmentService

**File:** `src/domains/telephony/services/AppointmentService.js`

**Purpose:** Manages the complete lifecycle of appointments including availability checking, booking, updating, cancellation, and external calendar synchronization.

**Appointment Sources:**
| Source | Description |
|--------|-------------|
| `inbound_receptionist` | Booked during AI receptionist calls |
| `outbound_ai_callback` | Scheduled callback from outbound campaigns |
| `manual` | Manually created by staff |

**Fulfillment Modes:**
| Mode | Behavior |
|------|----------|
| `ai_auto_call` | Creates `ai_scheduler` entry for automated AI callback |
| `human_manual` | Human staff handles the appointment manually |
| `human_live_transfer` | Live transfer to human at appointment time |

**Appointment Statuses:**
| Status | Description |
|--------|-------------|
| `pending` | Awaiting confirmation |
| `confirmed` | Confirmed and scheduled |
| `completed` | Appointment fulfilled |
| `cancelled` | Cancelled by user or system |
| `no_show` | Contact did not attend |
| `rescheduled` | Moved to a new time |

**Key Methods:**

| Method | Parameters | Description |
|--------|------------|-------------|
| `checkAvailability()` | organizationId, receptionistConfigId, date, durationMinutes | Returns available time slots considering rules and conflicts |
| `createAppointment()` | appointmentData object | Creates appointment with optional ai_scheduler entry |
| `updateAppointment()` | appointmentId, updateData, organizationId | Updates appointment and syncs linked records |
| `cancelAppointment()` | appointmentId, organizationId, reason | Cancels with ai_scheduler and calendar cleanup |
| `getAppointments()` | filters (date range, status, source) | Retrieves filtered appointment list |
| `getAppointment()` | appointmentId, organizationId | Fetches single appointment |
| `syncAppointmentToCalendar()` | appointment | Syncs to external calendar platform |
| `getAvailabilityRules()` | organizationId, receptionistConfigId | Fetches availability rules |
| `upsertAvailabilityRule()` | ruleData | Creates or updates availability rule |
| `deleteAvailabilityRule()` | ruleId, organizationId | Removes availability rule |

**Availability Rule Types:**
| Rule Type | Description |
|-----------|-------------|
| `weekly` | Recurring rule for specific day of week (0=Sunday, 6=Saturday) |
| `specific_date` | Override rule for a specific date |
| `blocked_date` | Date completely unavailable for appointments |

**Availability Checking Flow:**
```
Check Availability Request
    │
    ▼
Fetch Availability Rules (receptionist_availability_rules)
    │
    ├── No rules? → Use default (9 AM - 5 PM, Mon-Fri)
    │
    ├── Check for blocked_date rules → Return unavailable if blocked
    │
    ├── Apply weekly rules for day of week
    │
    └── Apply specific_date rules (override weekly)
          │
          ▼
    Generate Time Slots (with duration + buffer)
          │
          ▼
    Filter Out Existing Appointments (appointments table)
          │
          ▼
    Check External Calendar Conflicts (CalendarIntegrationService)
          │
          ▼
    Filter Past Times
          │
          ▼
    Return Available Slots
```

**Slot Generation:**
```javascript
generateTimeSlots(date, startTime, endTime, durationMinutes, bufferMinutes)
// Generates slots from startTime to endTime
// Each slot = durationMinutes long
// Gap between slots = bufferMinutes
// Returns: [{ datetime: ISO string, displayTime: "10:00 AM" }, ...]
```

**Calendar Integration:**
- Syncs appointments to external calendars (Google, Outlook, etc.)
- Creates calendar events with title, description, and attendees
- Tracks sync status: `pending`, `synced`, `failed`, `not_configured`
- Stores external event ID for future updates/deletions

**Database Tables:**
```sql
appointments: id, organization_id, source, fulfillment_mode, ai_scheduler_id,
              receptionist_config_id, campaign_id, source_call_id,
              appointment_datetime, duration_minutes, timezone,
              contact_name, contact_phone, contact_email, purpose, notes,
              transfer_to_name, transfer_to_phone, status,
              calendar_integration_id, external_calendar_event_id,
              calendar_sync_status, calendar_sync_error, last_synced_at,
              created_by, created_at, updated_at

receptionist_availability_rules: id, organization_id, receptionist_config_id,
                                 rule_type, day_of_week, specific_date,
                                 start_time, end_time, slot_duration_minutes,
                                 buffer_between_slots_minutes, is_active
```

---

#### 4.22.2 SchedulerProcessor

**File:** `src/domains/telephony/services/scheduler-processor.js`

**Purpose:** Background processor that periodically checks for due scheduled AI calls and initiates them via Twilio/Ultravox integration.

**Configuration:**
| Parameter | Value | Description |
|-----------|-------|-------------|
| `CHECK_INTERVAL_MS` | 60,000 | Checks every 60 seconds |
| `PROCESSING_LIMIT` | 5 | Max calls processed per interval |

**Processing Flow:**
```
Scheduler Interval (60s)
    │
    ▼
Query ai_scheduler table
├── status = 'scheduled'
├── scheduled_utc <= NOW
├── ORDER BY scheduled_utc ASC
└── LIMIT 5
    │
    ▼
For Each Due Record:
    │
    ├── 1. Mark as 'processing' (atomic update)
    │
    ├── 2. Create Ultravox AI Call Session
    │      └── Passes lead info + refined_purpose_of_call
    │
    ├── 3. Generate TwiML with Stream
    │      └── <Connect><Stream url="ultravox_joinUrl"/></Connect>
    │
    ├── 4. Get Matching DID (local presence)
    │      └── getMatchingDID(leadPhone, organizationId)
    │
    ├── 5. Create temp_call_details (race condition fix)
    │
    ├── 6. Get Org-Specific Twilio Client
    │      └── getTwilioClientForOrganization(organizationId)
    │
    ├── 7. Initiate Twilio Call
    │      ├── machineDetection: 'Enable' (sync AMD)
    │      ├── timeout: 60 seconds
    │      └── statusCallback for tracking
    │
    └── 8. Add to Call Tracker
         └── callTracker.addCall(sid, phone, joinUrl, lead, ...)
    
On Error:
    └── Update ai_scheduler: status='failed', failure_reason=error.message
```

**AMD (Answering Machine Detection) Configuration:**
| Setting | Value | Description |
|---------|-------|-------------|
| `machineDetection` | 'Enable' | Synchronous AMD enabled |
| `asyncAmd` | 'false' | Blocks until detection complete |
| `machineDetectionTimeout` | 5000ms | Max detection time |
| `machineDetectionSpeechThreshold` | 1000ms | Min speech for human detection |
| `machineDetectionSpeechEndThreshold` | 1200ms | Silence after speech to end detection |
| `machineDetectionSilenceTimeout` | 3000ms | Time before considering machine |

**Lead Object Mapping:**
```javascript
const leadObject = {
    id: record.scheduler_id,
    scheduler_id: record.scheduler_id,
    phone_number: record.lead_phone,
    full_name: record.lead_name,
    lead_name: record.lead_name,
    email_address: record.lead_email,
    notes: record.notes,
    refined_purpose_of_call: record.refined_purpose_of_call,
    organization_id: record.organization_id
};
```

**Status Lifecycle:**
| Status | Description |
|--------|-------------|
| `scheduled` | Waiting for scheduled time |
| `processing` | Currently being processed |
| `completed` | Call successfully initiated |
| `failed` | Error occurred during processing |
| `cancelled` | Cancelled before execution |

**Key Functions:**

| Function | Description |
|----------|-------------|
| `initializeSchedulerProcessor()` | Starts the interval timer, runs immediate check |
| `stopSchedulerProcessor()` | Clears interval, handles graceful shutdown |
| `checkAndProcessScheduledCalls()` | Main processing function (internal) |

**Initialization:**
```javascript
// Called during server startup
import { initializeSchedulerProcessor } from './scheduler-processor.js';
initializeSchedulerProcessor();
// Logs: "Scheduler processor started. Checking every 60 seconds."
```

**Graceful Shutdown:**
- Listens for `SIGTERM` and `SIGINT` signals
- Clears interval and stops processing

**Database Table:**
```sql
ai_scheduler: scheduler_id, organization_id, lead_name, lead_phone, lead_email,
              notes, scheduled_utc, timezone, purpose_of_call,
              refined_purpose_of_call, status, failure_reason, created_at
```

---

#### 4.22.3 Integration Between Services

**Appointment → Scheduler Flow:**
```
AppointmentService.createAppointment(fulfillmentMode='ai_auto_call')
    │
    ├── Create ai_scheduler entry
    │   └── status: 'scheduled', scheduled_utc: appointmentDatetime
    │
    └── Create appointments entry
        └── ai_scheduler_id: linked scheduler entry

[At scheduled time]

SchedulerProcessor.checkAndProcessScheduledCalls()
    │
    └── Finds due ai_scheduler entry
        └── Initiates Ultravox AI call to contact
```

**Appointment Update Cascade:**
```
AppointmentService.updateAppointment(appointmentId, {appointment_datetime: newTime})
    │
    ├── Update appointments table
    │
    └── If ai_scheduler_id exists:
        └── Update ai_scheduler.scheduled_utc to new time
```

**Appointment Cancellation Cascade:**
```
AppointmentService.cancelAppointment(appointmentId)
    │
    ├── Update appointments.status = 'cancelled'
    │
    ├── If ai_scheduler_id exists:
    │   └── Update ai_scheduler.status = 'cancelled'
    │
    └── If external_calendar_event_id exists:
        └── Delete from external calendar (TODO)
```

---

#### 4.22.4 Appointment Routes

**File:** `src/domains/telephony/routes/appointment-routes.js`

**Exposed Endpoints:**
| Endpoint | Method | Description |
|----------|--------|-------------|
| `/appointments/availability` | GET | Check available time slots |
| `/appointments` | GET | List appointments with filters |
| `/appointments` | POST | Create new appointment |
| `/appointments/:id` | GET | Get single appointment |
| `/appointments/:id` | PUT | Update appointment |
| `/appointments/:id/cancel` | POST | Cancel appointment |
| `/appointments/rules` | GET | Get availability rules |
| `/appointments/rules` | POST | Create/update availability rule |
| `/appointments/rules/:id` | DELETE | Delete availability rule |

---

### 4.23 Miscellaneous Services

This section documents utility and cross-cutting services that support various platform capabilities across multiple domains.

---

#### 4.23.1 ConversationService

**Purpose:** Manages SMS conversation lifecycle including creation, message tracking, classification, and status management for texting campaigns.

**File:** `src/domains/texting/services/ConversationService.js`

**Key Methods:**

| Method | Description |
|--------|-------------|
| `getOrCreateConversation(organizationId, campaignId, phoneNumber, persona)` | Finds existing or creates new conversation thread |
| `addMessage(conversationId, direction, body, metadata)` | Adds inbound/outbound message to conversation |
| `updateDeliveryStatus(twilioMessageSid, deliveryStatus, statusCode, statusMessage)` | Updates message delivery status from Twilio webhooks |
| `updateClassification(conversationId, classification, confidence, suggestedFollowup)` | Sets AI-determined intent classification (INTERESTED, NOT_INTERESTED, STOP, UNKNOWN) |
| `markAsInterested(conversationId)` | Flags conversation as interested lead |
| `markAsDNC(conversationId, reason)` | Marks conversation as Do Not Contact |
| `getConversationThread(conversationId, limit, offset)` | Retrieves paginated message history |
| `getRecentMessages(conversationId, limit)` | Gets recent messages for AI context |
| `listConversationsForCampaign(campaignId, filters)` | Lists all conversations for a campaign with status filtering |
| `listConversationsForOrganization(organizationId, filters)` | Lists organization-wide conversations |
| `findByPhone(phoneNumber)` | Looks up conversation by external phone number |
| `findByPhoneAndDID(phoneNumber, didNumber)` | Matches inbound SMS to organization via DID |
| `findByPhoneAndCampaign(phoneNumber, campaignId)` | Finds specific campaign conversation |
| `hasInboundMessages(conversationId)` | Checks if recipient has replied |
| `logEvent(organizationId, conversationId, eventType, metadata)` | Logs conversation events for audit trail |
| `getConversationStats(organizationId, campaignId)` | Returns aggregate conversation statistics |

**Database Tables:**
- `texting_conversations` - Conversation metadata and status
- `texting_messages` - Individual message records
- `texting_events` - Event audit log

**Integration Points:**
- TextingBrainService (AI message generation and classification)
- MessageQueueService (message queuing and delivery)
- DNCService (opt-out compliance)
- Twilio webhooks (delivery status updates)

---

#### 4.23.2 EducationTipService

**Purpose:** Sends contextual educational tips and feature adoption notifications to organizations based on usage patterns and feature utilization.

**File:** `src/domains/notifications/services/EducationTipService.js`

**Key Methods:**

| Method | Description |
|--------|-------------|
| `sendTimingOptimizationTip(organizationId, organizationName)` | Suggests optimal campaign timing based on performance data |
| `sendPhoneBookTip(organizationId, organizationName)` | Encourages phone book setup for organizations without entries |
| `sendVoiceSelectionTip(organizationId, organizationName)` | Suggests trying different AI voices for campaigns |
| `sendReceptionistBenefitsTip(organizationId, organizationName)` | Promotes advanced receptionist configuration options |
| `processAllEducationTips()` | Batch processes tips for all organizations (weekly cron job) |
| `_canSendTip(organizationId, tipName)` | Checks 14-day cooldown between same tip types |

**Tip Categories:**

| Category | Description |
|----------|-------------|
| `optimization` | Performance improvement suggestions |
| `feature_adoption` | Encourages use of underutilized features |

**Business Rules:**
- 14-day cooldown between sending the same tip type to an organization
- Maximum 2 tips per week per organization
- Tips are conditionally sent based on feature utilization checks
- All tips logged with `auto_generated: true` metadata

**Integration Points:**
- NotificationService (notification creation and delivery)
- Campaigns table (voice usage analysis)
- AI Receptionists table (configuration analysis)
- Phone Book Entries table (feature adoption tracking)

---

#### 4.23.3 IdentityExtractor

**Purpose:** AI-powered extraction of persona and identity characteristics from agent system prompts, enabling consistent personality injection across voice and text channels.

**File:** `src/domains/telephony/services/IdentityExtractor.js`

**Key Methods:**

| Method | Description |
|--------|-------------|
| `extractIdentity(originalPrompt, options)` | Analyzes prompt via LLM to extract persona traits |
| `buildExtractionPrompt(originalPrompt)` | Constructs the analysis prompt for the LLM |
| `validateAndNormalize(identity)` | Ensures extracted identity has valid structure |
| `getDefaultIdentity()` | Returns fallback identity when extraction fails |
| `formatIdentityForPrompt(identity)` | Converts identity object to natural language prompt injection |

**Extracted Identity Fields:**

| Field | Description |
|-------|-------------|
| `personaName` | Agent's name/identity (e.g., "Sarah", "Mike from ABC Company") |
| `role` | Position (e.g., "sales representative", "customer service agent") |
| `companyContext` | Company/brand the agent represents |
| `speakingStyle` | How the agent speaks (e.g., "warm and conversational") |
| `toneDescriptors` | Array of 3-5 tone words |
| `keyPhrases` | Signature phrases the agent uses |
| `personalityTraits` | Character traits (e.g., "friendly", "helpful") |
| `approachStyle` | Conversation approach (e.g., "consultative", "direct") |

**Technical Details:**
- Model: `google/gemini-3-flash-preview` via OpenRouter
- Temperature: 0.2 (for consistent extraction)
- Timeout: 5 seconds
- Max prompt analysis: 3000 characters
- Graceful fallback to default identity on failure

**Integration Points:**
- VoiceTextIntegrationService (personality consistency across channels)
- TextingBrainService (SMS persona injection)
- Ultravox call setup (voice agent personality)

---

#### 4.23.4 IndustryTemplateService

**Purpose:** Manages industry-specific role and permission templates for organizations, enabling rapid onboarding with pre-configured access controls.

**File:** `src/domains/organizations/services/IndustryTemplateService.js`

**Key Methods:**

| Method | Description |
|--------|-------------|
| `getIndustryTemplates(options)` | Fetches all available industry templates with optional category filter |
| `getIndustryTemplate(slug)` | Retrieves specific template by slug |
| `applyIndustryTemplate(organizationId, templateSlug, createdBy)` | Applies template roles and permissions to organization |
| `getTemplatesByCategory(category)` | Lists templates filtered by industry category |
| `createIndustryTemplate(templateData, createdBy)` | Creates new industry template |
| `getSuggestedRoles(organizationId)` | Returns recommended roles based on organization's industry |
| `getGeneralBusinessRoles()` | Provides fallback roles for organizations without industry templates |
| `validateTemplateData(templateData)` | Validates template structure before creation |

**Template Structure:**

| Field | Description |
|-------|-------------|
| `slug` | Unique identifier (e.g., "healthcare", "real_estate") |
| `name` | Display name |
| `category` | Industry category |
| `description` | Template description |
| `default_roles` | Array of role definitions with permissions |
| `default_permissions` | Default permission set |
| `ai_prompts` | Industry-specific AI prompt configurations |
| `is_active` | Whether template is available for use |

**General Business Roles (Fallback):**
- Manager - Team management and oversight
- Team Member - Standard access (default role)
- Supervisor - Limited management access

**Database Tables:**
- `industry_templates` - Template definitions
- `roles` - Organization roles
- `permissions` - System permissions
- `role_permissions` - Role-permission mappings

**Integration Points:**
- RoleService (role creation and management)
- Organization onboarding flow
- RBAC (Role-Based Access Control) system

---

#### 4.23.5 VoiceTextIntegrationService

**Purpose:** Bridges voice calls and SMS messaging by triggering contextual text follow-ups after voicemail or no-answer call outcomes.

**File:** `src/domains/texting/services/VoiceTextIntegrationService.js`

**Key Methods:**

| Method | Description |
|--------|-------------|
| `processCallOutcome(callData, transcript, summary, durationSeconds)` | Analyzes call outcome and triggers text follow-up if appropriate |
| `deriveCallOutcome(transcript, summary, durationSeconds, metadata)` | AI-based outcome detection from call data |
| `trackFollowupAttempt(callId, organizationId, campaignId, phoneNumber, callOutcome, options)` | Records follow-up attempt for idempotency and observability |
| `markFollowupSent(callId, twilioMessageSid)` | Updates follow-up status when SMS is delivered |

**Call Outcome Detection:**

| Outcome | Detection Logic |
|---------|-----------------|
| `voicemail` | Transcript contains voicemail indicators ("leave a message", "after the beep", etc.) |
| `no_answer` | Call duration < 6 seconds |
| `busy` | Transcript contains busy signal indicators |
| `connected` | Duration ≥ 30 seconds with meaningful interaction |
| `unknown` | Ambiguous cases |

**Text Follow-up Eligibility:**
- Only triggered for `voicemail` or `no_answer` outcomes
- Campaign must have `supercharge_with_texting` enabled
- Campaign must have `voicemail_followup_enabled` set
- Phone must not be on DNC list
- A2P registration must be approved with messaging service configured

**Follow-up Flow:**
1. Call completion webhook triggers processing
2. Outcome derived from transcript/duration analysis
3. Eligibility checks performed (campaign settings, DNC, A2P)
4. Conversation created or found
5. AI generates contextual follow-up message via TextingBrainService
6. Message enqueued with configurable delay (default: 5 minutes)
7. Attempt tracked in `texting_call_followups` table

**Database Tables:**
- `texting_call_followups` - Tracks all follow-up attempts with status
- `texting_conversations` - Links to conversation threads
- `texting_a2p_registrations` - A2P compliance status

**Integration Points:**
- Ultravox call completion webhooks
- TextingBrainService (AI message generation)
- ConversationService (conversation management)
- MessageQueueService (delayed message delivery)
- DNCService (compliance checking)

---

#### 4.23.6 EmailService

**Purpose:** Centralized email delivery service using SendGrid for transactional emails, alerts, and notifications with branded HTML templates.

**File:** `src/domains/notifications/services/EmailService.js`

**Key Methods:**

| Method | Description |
|--------|-------------|
| `sendEmail({ to, subject, html, text, templateData })` | Core email sending via SendGrid |
| `sendAlertEmail({ to, alertType, title, message, organizationName, data })` | Sends typed alert with appropriate template |
| `sendWelcomeEmail(user)` | Onboarding email for new users |
| `sendOrganizationInvitationEmail(params)` | Team invitation emails |
| `sendTestEmail({ to, notificationType, testData })` | Test emails for notification configuration |
| `_logEmail({ userId, recipientEmail, emailType, subject, status, metadata, errorMessage })` | Logs all email attempts to database |

**Alert Types with Custom Templates:**

| Alert Type | Description |
|------------|-------------|
| `low_balance` | Account balance warning |
| `potential_deal` | AI-detected sales opportunity |
| `call_transfer` | Call transfer notification |
| `campaign_started` | Campaign launch confirmation |
| `campaign_milestones` | Progress milestone notifications |
| `card_charge_failed` | Payment failure alert |
| `card_data_missing` | Missing payment method warning |
| `voicemail_received` | New voicemail notification with transcript |
| `receptionist_live` | AI receptionist activation confirmation |
| `end_of_day_deals` | Daily deal summary report |

**Brand Configuration:**
- Dark theme consistent with lojiq dashboard
- Logo URL from Supabase storage
- Color palette: Purple (#6C4FFB), Orange (#FF7A45), Blue (#3b82f6)
- Status colors: Success (green), Warning (amber), Critical (red)

**Email Headers:**
- List-Unsubscribe header for one-click unsubscribe
- X-Entity-Ref-ID for tracking
- Reply-To configured for support

**Environment Variables:**
- `SENDGRID_API_KEY` - SendGrid authentication
- `SENDGRID_FROM_EMAIL` - Sender email address
- `SENDGRID_FROM_NAME` - Sender display name
- `SENDGRID_REPLY_TO_EMAIL` - Reply-to address
- `DISABLE_EMAILS` - Toggle to simulate emails in development

**Database Tables:**
- `email_logs` - Comprehensive email audit trail

**Integration Points:**
- NotificationService (notification-triggered emails)
- OrganizationAlertService (alert delivery)
- User onboarding flow (welcome emails)
- Billing events (payment-related alerts)

---

### 4.24 Additional Services

This section documents additional specialized services that provide critical platform functionality across multiple domains including AI analysis, business intelligence, telephony operations, and system administration.

---

#### 4.24.1 AgentAnalysisService

**Purpose:** Provides AI-powered analysis of agent prompts to generate user-friendly summaries, use case tags, and personality descriptions without exposing proprietary prompt content.

**File:** `src/domains/campaigns/services/AgentAnalysisService.js`

**Key Methods:**

| Method | Description |
|--------|-------------|
| `generateAgentSummary(campaignAgentId, organizationId)` | Analyzes agent prompt via GPT-4 to generate summary, use case tags, tone, and key features |
| `bulkAnalyzeAgents(organizationId, agentIds)` | Processes multiple agents with rate limiting (1 second delay between analyses) |
| `autoAnalyzeOnApproval(campaignAgentId, organizationId)` | Triggered automatically when agent is approved to generate analysis |
| `regenerateSummary(campaignAgentId, organizationId, userFeedback)` | Re-analyzes agent with optional user feedback override |

**Technical Details:**
- Model: GPT-4 with JSON response format
- Temperature: 0.3 for consistent extraction
- Analyzes: purpose, capabilities, use case tags, tone, key features
- Protects proprietary content by describing outcomes rather than methods

**Database Tables:**
- `campaign_agent_library` - Stores ai_generated_summary, use_case_tags

**Integration Points:**
- OpenAI API (GPT-4)
- Campaign agent approval workflow
- Agent library display

---

#### 4.24.2 BusinessIntelligenceService

**Purpose:** Automatically extracts business intelligence from organization websites using Perplexity Sonar Reasoning to enhance AI agent knowledge with business hours, services, and customer FAQs.

**File:** `src/domains/organizations/services/BusinessIntelligenceService.js`

**Key Methods:**

| Method | Description |
|--------|-------------|
| `analyzeBusinessForAI(organizationId, websiteUrl, businessName, context)` | Main method that orchestrates multi-query business analysis |
| `queryPerplexitySonarReasoning(query, websiteUrl)` | Executes individual queries against Perplexity API with domain filtering |
| `processBusinessData(rawData, businessName, websiteUrl)` | Structures raw Perplexity responses into normalized JSON via GPT-4 |
| `storeBusinessIntelligence(organizationId, websiteUrl, structuredData, citations)` | Persists intelligence data with citations |
| `getOrganizationBusinessHours(organizationId)` | Quick access to cached business hours |
| `getBusinessIntelligence(organizationId)` | Retrieves complete business intelligence data |
| `refreshBusinessIntelligence(organizationId)` | Forces re-analysis of business website |
| `formatBusinessHoursForAI(businessHours)` | Converts hours object to natural language for AI injection |

**Intelligence Queries:**
| Query Key | Priority | Data Extracted |
|-----------|----------|----------------|
| `business_hours` | Critical | Day-by-day hours, special notes |
| `services_summary` | High | Main services and specialties |
| `contact_info` | High | Phone, address, email |
| `customer_faqs` | Medium | Common questions and policies |
| `business_overview` | Medium | Mission, target audience, differentiators |

**Technical Details:**
- Model: Perplexity `llama-3.1-sonar-reasoning-128k-online`
- Temperature: 0.05 for maximum factual accuracy
- Domain filtering to focus on business's own website
- 30-day cache freshness check
- Confidence scoring based on data completeness

**Database Tables:**
- `organization_business_intelligence` - Detailed intelligence storage
- `organizations` - Quick-access business hours field

**Integration Points:**
- Perplexity Sonar Reasoning API
- OpenAI API (GPT-4 for data structuring)
- AI receptionist prompt injection
- Organization onboarding

---

#### 4.24.3 CampaignDispatchService

**Purpose:** Manages SMS campaign dispatch configurations including rate limiting, scheduling windows, queue management, and DID utilization tracking.

**File:** `src/domains/texting/services/CampaignDispatchService.js`

**Key Methods:**

| Method | Description |
|--------|-------------|
| `getDispatchConfigs(organizationId)` | Lists all dispatch configurations for organization |
| `getDispatchConfig(organizationId, configId)` | Retrieves specific dispatch configuration |
| `createDispatchConfig(organizationId, config)` | Creates new dispatch config with rate limits and schedule |
| `updateDispatchConfig(organizationId, configId, updates)` | Updates dispatch settings (rates, schedule, pause state) |
| `pauseDispatch(organizationId, configId, reason)` | Pauses message dispatch with reason |
| `resumeDispatch(organizationId, configId)` | Resumes paused dispatch |
| `getQueueStats(organizationId, configId)` | Returns message counts by status (pending, queued, sending, delivered, failed) |
| `getRecentMessages(organizationId, configId, limit)` | Fetches recent messages with optional config filter |
| `getDIDUtilization(organizationId)` | Returns active DID usage and capacity status |
| `getActivityHeatmap(organizationId, days)` | Generates hourly activity data for visualization |
| `calculateDIDRequirements(messagesPerHour, providerLimits)` | Calculates required DIDs for target throughput |
| `getDashboardSummary(organizationId)` | Aggregates all dispatch metrics for dashboard |

**Configuration Fields:**
| Field | Description | Default |
|-------|-------------|---------|
| `messages_per_minute` | Rate limit per minute | 10 |
| `messages_per_hour` | Hourly rate limit | 500 |
| `max_daily_messages` | Daily message cap | 5000 |
| `send_window_start` | Daily start time | 09:00 |
| `send_window_end` | Daily end time | 17:00 |
| `send_days` | Active weekdays | Mon-Fri |
| `timezone` | Schedule timezone | America/New_York |

**Database Tables:**
- `campaign_dispatch_configs` - Dispatch configuration storage
- `dispatch_message_queue` - Message queue with status tracking
- `did_utilization` - DID capacity tracking
- `dispatch_activity_log` - Hourly activity metrics

**Integration Points:**
- SMS campaign engine
- DID management
- Rate limiting middleware
- Campaign dashboard

---

#### 4.24.4 CarrierService

**Purpose:** Manages multi-carrier configurations for organizations, handling credential management, connection testing, and carrier adapter operations for voice and SMS.

**File:** `src/domains/telephony/services/CarrierService.js`

**Key Methods:**

| Method | Description |
|--------|-------------|
| `getAvailableCarriers()` | Lists all active carriers in the system |
| `getCarrierByName(carrierName)` | Retrieves carrier by name |
| `setupCarrierForOrganization(organizationId, carrierName, credentials, config, isPrimary, userId)` | Configures carrier with credential validation and connection testing |
| `updateCarrierConfiguration(organizationId, carrierName, updates, userId)` | Updates carrier config with re-validation if credentials change |
| `removeCarrierConfiguration(organizationId, carrierName, userId)` | Soft-deletes carrier config (blocks if active DIDs exist) |
| `getOrganizationCarriers(organizationId, activeOnly)` | Lists organization's configured carriers |
| `getPrimaryCarrier(organizationId)` | Returns primary carrier or first active carrier |
| `testCarrierConnection(organizationId, carrierName)` | Tests carrier API connectivity |
| `getCarrierAdapter(organizationId, carrierName)` | Returns cached carrier adapter instance |
| `syncCarrierAccount(organizationId, carrierName)` | Syncs account balance and owned numbers from carrier |

**Security Features:**
- Credentials encrypted at rest
- Automatic decryption on retrieval
- Connection validation before storing
- Adapter caching with organization-scoped invalidation

**Database Tables:**
- `carriers` - Available carrier definitions
- `organization_carrier_configs` - Per-organization carrier settings

**Integration Points:**
- CarrierFactory (adapter creation)
- Encryption service
- DID management
- Voice/SMS sending services

---

#### 4.24.5 IntakeSummaryService

**Purpose:** Normalizes and structures intake session data from AI chatbot conversations into consistent, displayable formats for agents and campaigns.

**File:** `src/domains/agents/services/IntakeSummaryService.js`

**Key Methods:**

| Method | Description |
|--------|-------------|
| `normalizeAgentData(extractedData)` | Transforms agent intake data into structured sections with icons |
| `normalizeCampaignData(extractedData)` | Transforms campaign intake data into structured sections |
| `getAgentIntakeSummary(idOrAgentId)` | Fetches and normalizes agent intake summary (supports both config ID and agent_id) |
| `getCampaignIntakeSummary(campaignId)` | Fetches and normalizes campaign intake summary |
| `getIntakeSummaryBySessionId(sessionId, entityType)` | Direct lookup by intake session ID |

**Normalized Section Structure (Agent):**
| Section | Icon | Fields |
|---------|------|--------|
| `business_profile` | Building2 | Business type, industry, business name |
| `call_handling` | Phone | Call types, primary goals |
| `brand_voice` | Mic | Brand voice, personality traits |
| `key_information` | FileText | Key details list |
| `special_instructions` | AlertCircle | Special handling, use case, custom capabilities |

**Normalized Section Structure (Campaign):**
| Section | Icon | Fields |
|---------|------|--------|
| `campaign_purpose` | Target | Main goal, industry |
| `target_audience` | Users | Audience description |
| `agent_goals` | CheckCircle | AI accomplishment goals |
| `talking_points` | MessageSquare | Key messages list |
| `tone_personality` | Mic | Preferred tone |
| `compliance` | Shield | Compliance requirements |

**Database Tables:**
- `agent_intake_sessions` - Agent intake chat data
- `campaign_intake_sessions` - Campaign intake chat data
- `receptionist_configs` - Links to intake sessions
- `campaigns` - Links to intake sessions

**Integration Points:**
- ReceptionistManager component
- Campaign setup UI
- Intake chatbot output

---

#### 4.24.6 OrganizationNotificationSettingsService

**Purpose:** Manages organization-level notification preferences including alert types, delivery methods, thresholds, and recipient assignments (users or roles).

**File:** `src/domains/notifications/services/OrganizationNotificationSettingsService.js`

**Key Methods:**

| Method | Description |
|--------|-------------|
| `getAlertTypes()` | Returns all available alert type definitions |
| `getSettings(organizationId)` | Fetches all notification settings with recipients (auto-initializes defaults if none exist) |
| `updateSetting(organizationId, alertType, updates, userId)` | Updates specific alert configuration |
| `addRecipient(settingId, recipientType, recipientId, createdBy)` | Adds user or role as notification recipient |
| `removeRecipient(recipientId)` | Removes recipient assignment |
| `getRecipients(settingId)` | Lists recipients for a setting |
| `getRecipientsWithDetails(settingId, organizationId)` | Returns recipients with user/role details enriched |
| `getOrganizationUsersAndRoles(organizationId)` | Lists available users and roles for recipient selection |
| `initializeSettingsForOrganization(organizationId, createdBy)` | Creates default settings for new organization |
| `backfillDefaultRecipients()` | Batch adds Organization Admin role to all orgs missing recipients |

**Alert Types:**

| Alert Type | Description | Threshold |
|------------|-------------|-----------|
| `low_balance` | Balance below threshold | $50.00 |
| `potential_deal` | AI-detected deal | None |
| `call_transfer` | Call transfer completed | None |
| `campaign_milestones` | Progress milestones | 25%, 50%, 75%, 90%, 100% |
| `campaign_started` | Campaign activation | None |
| `card_charge_failed` | Payment failure | None |
| `card_data_missing` | Missing card data | None |
| `receptionist_live` | Receptionist activated | None |
| `end_of_day_deals` | Daily deals summary | None (scheduled) |

**Delivery Methods:**
- `email` - Email only
- `sms` - SMS only
- `both` - Email and SMS

**Database Tables:**
- `organization_notification_settings` - Per-alert configurations
- `notification_recipients` - User/role recipient assignments

**Integration Points:**
- NotificationService (alert triggering)
- OrganizationAlertService (delivery)
- Role management
- User preferences

---

#### 4.24.7 OutlookCalendarService

**Purpose:** Microsoft Outlook calendar integration via Graph API for AI scheduler enhancement, enabling bidirectional event sync with OAuth authentication.

**File:** `src/domains/telephony/services/calendar-platforms/OutlookCalendarService.js`

**Key Methods:**

| Method | Description |
|--------|-------------|
| `getAuthUrl(organizationId, userId)` | Generates Microsoft OAuth authorization URL with state parameter |
| `handleCallback(code, state, organizationId, userId)` | Exchanges auth code for tokens, stores integration, starts initial sync |
| `performInitialSync(integration)` | Syncs events from past 7 days to next 30 days |
| `fetchOutlookCalendarEvents(integration, timeMin, timeMax)` | Fetches events from Microsoft Graph API with date filtering |
| `storeCalendarEvents(integration, outlookEvents)` | Upserts calendar events to database |
| `refreshAccessToken(integration)` | Refreshes expired OAuth tokens |
| `createCalendarEvent(integration, eventData)` | Creates new event in Outlook Calendar |

**OAuth Configuration:**
- Scopes: `calendars.read`, `calendars.readwrite`, `user.read`
- Token refresh: Automatic on expiration
- State validation: Base64 encoded org/user/timestamp

**Event Data Mapping:**
| Outlook Field | Database Field |
|---------------|----------------|
| `subject` | `title` |
| `body.content` | `description` |
| `start.dateTime` | `start_time` |
| `end.dateTime` | `end_time` |
| `location.displayName` | `location` |
| `attendees[]` | `attendees` (JSON) |
| `isAllDay` | `is_all_day` |
| `isCancelled` | `status = 'cancelled'` |

**Environment Variables:**
- `MICROSOFT_CLIENT_ID` - Azure AD app client ID
- `MICROSOFT_CLIENT_SECRET` - Azure AD app secret
- `MICROSOFT_REDIRECT_URI` - OAuth callback URL

**Database Tables:**
- `calendar_integrations` - OAuth tokens and sync status
- `calendar_events` - Synced calendar events

**Integration Points:**
- Microsoft Graph API
- AI Scheduler booking system
- Appointment management

---

#### 4.24.8 PhoneWhitelistService

**Purpose:** Manages phone number whitelisting for development organizations to ensure test environments can only dial approved numbers.

**File:** `src/domains/organizations/services/PhoneWhitelistService.js`

**Key Methods:**

| Method | Description |
|--------|-------------|
| `isWhitelisted(phoneNumber, organizationId)` | Checks if number is whitelisted (returns true for production orgs) |
| `addToWhitelist(phoneNumber, organizationId, addedBy)` | Adds normalized number to organization whitelist |
| `removeFromWhitelist(phoneNumber, organizationId, removedBy)` | Removes number from whitelist |
| `getOrganizationWhitelist(organizationId)` | Returns all whitelisted numbers (cached 5 minutes) |
| `validatePhoneNumber(phoneNumber)` | Validates format, blocks premium rate numbers |
| `bulkUpdateWhitelist(phoneNumbers, organizationId, updatedBy)` | Adds multiple numbers with validation |
| `normalizePhoneNumber(phoneNumber)` | Converts to E.164 format |

**Validation Rules:**
- Premium rate numbers (1-900-xxx, UK 09x) blocked
- Test number patterns auto-allowed (+1555xxxxxxx)
- Minimum 10 digits required
- E.164 normalization with US default

**Caching:**
- Cache TTL: 5 minutes
- Per-organization caching
- Auto-invalidation on changes

**Database Tables:**
- `organizations.whitelisted_phones` - Array of whitelisted numbers
- `rbac_audit_logs` - Whitelist change audit trail

**Integration Points:**
- EnvironmentService (dev org detection)
- Call initiation pre-check
- Organization management UI

---

#### 4.24.9 RoleTemplateService

**Purpose:** Manages role templates and cloning functionality for rapid organization onboarding with pre-configured permission sets based on industry.

**File:** `src/domains/organizations/services/RoleTemplateService.js`

**Key Methods:**

| Method | Description |
|--------|-------------|
| `getRoleTemplates(organizationId)` | Lists templates filtered by organization type/industry |
| `getRoleTemplate(templateId)` | Retrieves template with full permission list |
| `cloneRoleTemplate(templateId, organizationId, customName, customDescription, createdBy, customPermissions)` | Creates organization role from template |
| `createCustomRole(roleData, createdBy, permissionIds)` | Creates role from scratch without template |
| `bulkAssignPermissions(roleId, permissionIds, grantedBy)` | Replaces all role permissions atomically |
| `isSlugTaken(organizationId, slug)` | Checks slug uniqueness within organization |
| `getOrganizationRolesWithTemplates(organizationId)` | Lists org roles with permission counts and user counts |

**Industry Templates:**
| Industry | Available Roles |
|----------|-----------------|
| Law/Legal | organization_admin, law_admin, attorney, paralegal, receptionist, law_user |
| Mortgage | organization_admin, admin, manager, agent, viewer, user |
| General | organization_admin, admin, manager, agent, viewer, user |

**Template Cloning Process:**
1. Fetch template with permissions
2. Generate unique slug (auto-increment suffix if needed)
3. Create role record for organization
4. Copy template permissions to new role
5. Log action to audit trail

**Database Tables:**
- `roles` - Role definitions (templates have is_system_template=true)
- `role_permissions` - Role-permission mappings
- `permissions` - Available permissions

**Integration Points:**
- RBACService (audit logging)
- Organization onboarding
- Role management UI

---

#### 4.24.10 SMSDeliveryService

**Purpose:** Centralized SMS delivery service for platform notifications, supporting user preferences, role-based broadcasting, and multi-provider message sending.

**File:** `src/domains/notifications/services/SMSDeliveryService.js`

**Key Methods:**

| Method | Description |
|--------|-------------|
| `sendNotificationSMS({ userId, organizationId, notificationType, message, phoneNumber, notificationId, metadata })` | Sends SMS respecting user notification preferences |
| `sendToRole({ roleType, organizationId, notificationType, message, metadata })` | Sends SMS to all users with specified role |
| `sendBroadcast({ subject, message, targetType, targetOrganizationId, deliveryMethod, createdBy })` | Sends broadcast SMS to target audience |
| `notifyPotentialDeal({ dealData, organizationId })` | Sends hot lead notification to org admins |
| `notifyCallTransfer({ transferData, organizationId })` | Sends call transfer notification |
| `notifyBalanceAlert({ alertType, organizationId, amount, balance })` | Sends billing-related alerts |
| `getUserNotificationPreferences(userId, notificationType)` | Fetches user SMS preferences |
| `getUserPhoneNumber(userId)` | Retrieves user's phone from profile |

**Broadcast Target Types:**
- `all_users` - All users with phone numbers
- `org_admins` - Organization administrators
- `prompt_engineers` - Prompt engineering team
- `specific_org` - Users in specific organization

**Provider Selection:**
- Fetches notification DID from lojiq internal org
- Falls back to environment variable DIDs
- Supports Twilio and Telnyx providers
- 5-minute DID cache

**Database Tables:**
- `sms_notification_log` - Delivery audit trail
- `broadcast_messages` - Broadcast history
- `notification_preferences` - User SMS preferences
- `phone_numbers` - Notification DIDs

**Integration Points:**
- MessagingProviderResolver
- NotificationService
- Balance alert system
- Deal detection alerts

---

#### 4.24.11 SystemMetricsService

**Purpose:** Aggregates platform-wide metrics for master admin dashboard including organization counts, user activity, call volumes, revenue, and system health indicators.

**File:** `src/domains/master-admin/services/SystemMetricsService.js`

**Key Methods:**

| Method | Description |
|--------|-------------|
| `getSystemMetrics()` | Aggregates all metrics with trends |
| `getOrganizationMetrics()` | Returns total and active organization counts |
| `getUserMetrics()` | Returns total users and daily active users |
| `getCallMetrics()` | Returns total calls and calls today |
| `getRevenueMetrics()` | Calculates MRR, top-up revenue, and totals |
| `getHealthMetrics()` | Returns server status, database health, API response time, error rate |
| `getRecentActivity(limit)` | Lists recent organizations, users, and campaigns |
| `calculateTrend(metricType)` | Computes 30-day vs previous 30-day growth percentage |

**Metric Categories:**

| Category | Metrics |
|----------|---------|
| Organizations | Total, Active |
| Users | Total, Active Today |
| Calls | Total, Today |
| Revenue | MRR, Monthly Top-Up, Monthly Total, All-Time |
| Health | Server Status, DB Status, API Response Time, Error Rate |
| Trends | 30-day growth for orgs, users, calls, revenue |

**Revenue Calculation:**
- Subscription revenue: Sum of active plan prices
- Top-up revenue: Credit transactions excluding promotional
- Excludes: Promotional credits, refunds

**Health Monitoring:**
- Database health: Verified via test query
- API response time: Measured in milliseconds
- Error rate: 24-hour error/request ratio

**Database Tables:**
- `organizations`, `users`, `calls` - Entity counts
- `balance_transactions` - Revenue data
- `organization_subscriptions`, `subscription_plans` - MRR calculation
- `error_logs`, `api_logs` - Health metrics
- `outbound_campaigns` - Activity tracking

**Integration Points:**
- Master admin dashboard
- System health monitoring
- Revenue reporting

---

#### 4.24.12 TwilioSyncService

**Purpose:** Background service that continuously synchronizes phone numbers from Twilio to the database, ensuring DIDs stay current with carrier state.

**File:** `src/domains/telephony/services/TwilioSyncService.js`

**Key Methods:**

| Method | Description |
|--------|-------------|
| `start()` | Starts background sync with 10-second interval |
| `stop()` | Stops background sync and clears interval |
| `getStatus()` | Returns running state, last sync time, counts |
| `performSync()` | Executes single sync cycle across all organizations |
| `syncOrganizationNumbers(org)` | Syncs phone numbers for specific organization |

**Sync Behavior:**
- Interval: 10 seconds
- Batch size: 10 organizations processed concurrently
- Job lock prevents overlapping syncs
- Auth failure blacklist: 5 minutes after 3 consecutive failures

**Number Sync Process:**
1. Fetch all numbers from Twilio API
2. Compare with existing database records
3. Update existing records with current Twilio state
4. Insert new numbers found in Twilio
5. Delete numbers removed from Twilio

**Synced Fields:**
| Twilio Field | Database Field |
|--------------|----------------|
| `phoneNumber` | `phone_number` |
| `friendlyName` | `friendly_name` |
| `capabilities` | `capabilities` (JSON) |
| `status` | `status` |
| `sid` | `twilio_sid` |
| `voiceUrl` | `voice_url` |
| `smsUrl` | `sms_url` |

**Resilience Features:**
- Authentication failure tracking per organization
- Automatic blacklisting after repeated failures
- Blacklist expiration (5 minutes)
- Graceful handling of API errors

**Database Tables:**
- `organizations` - Twilio credentials source
- `phone_numbers` - DID inventory

**Integration Points:**
- Twilio API
- DID management
- Phone number provisioning

---

### 4.25 Shared Infrastructure

The shared infrastructure layer provides cross-cutting concerns including background job processing, worker management, and middleware for authentication, authorization, and request handling.

---

#### 4.25.1 BackgroundJobScheduler

**Purpose:** Central orchestrator for all background tasks including Twilio synchronization, health checks, deal archiving, A2P status polling, SLA monitoring, and end-of-day deal processing.

**File:** `src/shared/workers/BackgroundJobScheduler.js`

**Key Methods:**

| Method | Description |
|--------|-------------|
| `start()` | Initializes all workers and schedules background jobs |
| `stop()` | Gracefully shuts down all scheduled jobs and workers |
| `runTwilioSync()` | Executes Twilio phone number synchronization |
| `runHealthCheck()` | Performs system health checks |
| `runDealArchive()` | Archives old deal records |
| `runA2PStatusPoll()` | Polls A2P registration status |
| `runSLAMonitor()` | Monitors SLA compliance and triggers alerts |
| `runEndOfDayDealsCheck()` | Processes end-of-day deal summaries |

**Scheduled Intervals:**
| Job | Interval | Description |
|-----|----------|-------------|
| Twilio Sync | 60 seconds | Prevents overlap with 25-30s sync duration |
| Health Check | 30 seconds | System health monitoring |
| Deal Archive | 1 hour | Archive old deal records |
| A2P Status Poll | 5 minutes | Check A2P registration status |
| End of Day Deals | 15 minutes | Check for orgs at end of business |
| SLA Monitor | 10 minutes | 2-hour SLA monitoring |

**SLA Thresholds (Minutes):**
| Level | Threshold | Description |
|-------|-----------|-------------|
| NORMAL | 0 | Under 30 minutes |
| HIGH | 30 | Getting close |
| URGENT | 60 | Halfway to breach |
| BREACH | 120 | SLA breached |
| CRITICAL_BREACH | 240 | Severely overdue |

**Features:**
- Development mode detection (disables Twilio sync in dev)
- Job statistics tracking (scheduled, completed, failed, skipped)
- Currently running job tracking
- Event emitter for job status notifications

---

#### 4.25.2 TwilioSyncWorker

**Purpose:** Synchronizes phone number state from Twilio to the database, ensuring DIDs remain current with carrier configuration.

**File:** `src/shared/workers/TwilioSyncWorker.js`

**Key Methods:**

| Method | Description |
|--------|-------------|
| `performSync()` | Executes full sync cycle with circuit breaker protection |
| `fetchOrganizations(abortController)` | Fetches orgs with Twilio credentials |
| `filterBlacklistedOrganizations(orgs)` | Removes temporarily blacklisted orgs |
| `syncOrganization(org, abortController)` | Syncs numbers for single org |

**Configuration:**
| Setting | Value | Description |
|---------|-------|-------------|
| TWILIO_API_TIMEOUT | 15,000ms | Twilio API call timeout |
| SUPABASE_QUERY_TIMEOUT | 10,000ms | Database query timeout |
| MAX_SYNC_DURATION | 60,000ms | Maximum sync cycle time |
| ORG_BATCH_SIZE | 3 | Organizations processed per batch |
| DB_BATCH_SIZE | 25 | Database records per batch |

**Resilience Features:**
- Circuit breaker pattern (3 failures, 120s reset)
- Per-organization auth failure tracking (max 3)
- Automatic blacklisting (5 minutes duration)
- Abort controller for long-running syncs
- Statistics tracking (sync count, error count, skipped, aborted)

---

#### 4.25.3 WorkerQueue

**Purpose:** In-memory job queue system with concurrency control, retry logic, and priority scheduling.

**File:** `src/shared/workers/WorkerQueue.js`

**Classes:**

**JobQueue:**
| Method | Description |
|--------|-------------|
| `add(jobName, data, options)` | Adds job to queue with priority/delay |
| `processQueue()` | Processes queued jobs respecting concurrency |
| `executeJob(job)` | Executes single job with timeout handling |
| `process(callback)` | Registers job processor function |

**QueueManager:**
| Method | Description |
|--------|-------------|
| `createQueue(name, options)` | Creates new named queue |
| `getQueue(name)` | Retrieves existing queue |
| `removeQueue(name)` | Removes and stops queue |
| `getStats()` | Returns stats for all queues |

**Job Options:**
| Option | Default | Description |
|--------|---------|-------------|
| concurrency | 1 | Max concurrent jobs |
| jobTimeout | 60,000ms | Job execution timeout |
| retryAttempts | 3 | Max retry attempts |
| retryDelay | 5,000ms | Delay between retries |
| priority | 0 | Job priority (higher = first) |
| delay | 0 | Delay before execution |

**Job States:**
- Waiting → Processing → Completed/Failed
- Automatic retry with exponential backoff
- Event emission for completed/failed jobs

---

#### 4.25.4 SupabaseClientWrapper

**Purpose:** Enhanced Supabase client with timeout handling, circuit breaker pattern, and query error resilience.

**File:** `src/shared/workers/SupabaseClientWrapper.js`

**Exported Classes:**

**CircuitBreaker:**
| Method | Description |
|--------|-------------|
| `isOpen()` | Checks if circuit is open (preventing calls) |
| `recordSuccess()` | Records successful operation |
| `recordFailure(error)` | Records failure, may open circuit |
| `getState()` | Returns current circuit state info |

**Circuit States:**
- CLOSED: Normal operation
- OPEN: Blocking calls after threshold failures
- HALF_OPEN: Testing if service recovered

**SupabaseClientWrapper:**
| Method | Description |
|--------|-------------|
| `from(table)` | Enhanced table access with timeout |
| `query(fn, timeout, name)` | Execute query with timeout/circuit |
| `getCircuitState()` | Returns circuit breaker status |

**Helper Functions:**
| Function | Description |
|----------|-------------|
| `withTimeout(promise, ms, name)` | Wraps promise with timeout |

**Custom Error Types:**
- `TimeoutError`: Operation exceeded timeout
- `CircuitOpenError`: Circuit breaker is open

**Configuration:**
| Setting | Value |
|---------|-------|
| DEFAULT_QUERY_TIMEOUT | 10,000ms |
| CIRCUIT_BREAKER_THRESHOLD | 3 failures |
| CIRCUIT_BREAKER_RESET_TIME | 30,000ms |

---

#### 4.25.5 Authentication Middleware (auth.js)

**Purpose:** JWT-based authentication using Supabase Auth, with RBAC integration for permission checking.

**File:** `src/shared/middleware/auth.js`

**Middleware Functions:**

| Function | Description |
|----------|-------------|
| `authenticateToken` | Validates JWT from Authorization header |
| `requirePermission(permission, options)` | Requires specific permission |
| `requireAnyPermission(permissions)` | Requires at least one permission |
| `requireAllPermissions(permissions)` | Requires all specified permissions |
| `validateOrganizationContext` | Validates org context exists |

**Authentication Flow:**
1. Extract Bearer token from Authorization header
2. Validate token with Supabase Auth
3. Fetch user profile from `users` table
4. Attach organization membership from `user_roles`
5. Populate `req.user` with complete user context

**Special Token Support:**
- Temporary tokens for unverified users (`unverified_{userId}_{timestamp}`)
- Allows sign-up flow before email verification

**Request Object Enrichment:**
```javascript
req.user = {
  id: string,           // Supabase user ID
  email: string,        // User email
  system_role: string,  // master_admin, admin, user
  organization_id: string, // Primary organization
  full_name: string     // Display name
}
```

---

#### 4.25.6 RBAC Middleware (rbac.js)

**Purpose:** Role-Based Access Control convenience middleware for common permission patterns.

**File:** `src/shared/middleware/rbac.js`

**Pre-built Permission Middleware:**

| Middleware | Permission(s) |
|------------|---------------|
| `requireSystemAdmin` | system.admin |
| `requireOrganizationAdmin` | organization.update |
| `requireUserManagement` | users.create/update/delete, organization.manage_users |
| `requireCampaignManagement` | campaigns.create/update/delete |
| `requireCampaignView` | campaigns.view |
| `requireDIDManagement` | did.purchase/configure/delete |
| `requireDIDView` | did.view |
| `requireBillingManagement` | billing.manage |
| `requireBillingView` | billing.view |
| `requireReportView` | reports.view |
| `requireReportExport` | reports.export |
| `requireAIAgentConfig` | ai_agent.configure |
| `requireTransferManagement` | transfer.manage |
| `requireSchedulerView` | ai_scheduler:view |
| `requireSchedulerCreate` | ai_scheduler:create |
| `requireSchedulerUpdate` | ai_scheduler:update |
| `requireSchedulerDelete` | ai_scheduler:delete |

**Factory Function:**
```javascript
createPermissionMiddleware(permission, options)
```

---

#### 4.25.7 Organization Middleware (organization.js)

**Purpose:** Ensures organization context exists and validates organization approval status.

**File:** `src/shared/middleware/organization.js`

**Middleware Functions:**

| Function | Description |
|----------|-------------|
| `requireOrganization` | Validates organization context and approval status |

**Organization ID Resolution Order:**
1. `req.user.organization_id`
2. `req.params.organizationId`
3. `req.params.orgId`
4. `req.params.org_id`
5. `req.headers['x-organization-id']`

**Status Handling:**
| Status | Response |
|--------|----------|
| active | Allowed |
| pending_approval | Blocked (awaiting approval) |
| rejected | Blocked (organization rejected) |
| inactive | Blocked |

**Master Admin Bypass:**
- Users with `system_role === 'master_admin'` bypass all status checks
- Master admins can access any organization

**Request Object Enrichment:**
```javascript
req.organization = {
  id: string,
  name: string,
  status: string,
  approved_at: timestamp,
  approved_by: string
}
```

---

#### 4.25.8 Validation Middleware (validation.js)

**Purpose:** Handles express-validator validation results and returns structured error responses.

**File:** `src/shared/middleware/validation.js`

**Middleware Functions:**

| Function | Description |
|----------|-------------|
| `validateRequest` | Processes validation results, returns 400 on failure |

**Error Response Format:**
```javascript
{
  success: false,
  error: 'Validation failed',
  details: [
    { field: 'email', message: 'Invalid email format' }
  ]
}
```

**Usage Pattern:**
```javascript
import { body } from 'express-validator';
import { validateRequest } from './validation.js';

router.post('/users',
  body('email').isEmail(),
  body('name').notEmpty(),
  validateRequest,
  createUserHandler
);
```

---

#### 4.25.9 Session Tracker Middleware (session-tracker.js)

**Purpose:** Tracks user activity for online user counting and session management.

**File:** `src/shared/middleware/session-tracker.js`

**Middleware Functions:**

| Function | Description |
|----------|-------------|
| `trackUserSession` | Records user activity for session tracking |

**Session Data Tracked:**
| Field | Description |
|-------|-------------|
| user_id | Authenticated user ID |
| user_email | User email address |
| organization_id | Current organization context |
| last_activity | Timestamp of last request |
| ip_address | Client IP address |
| user_agent | Browser user agent |
| is_active | Session active status |

**Automatic Cleanup:**
- Inactive session cleanup every 5 minutes
- Sessions inactive for 30+ minutes marked inactive

**Skipped Paths:**
- `/health`
- `/metrics`
- `/favicon.ico`

**Database Table:** `user_sessions`

---

#### 4.25.10 Dev Webhook Router (dev-webhook-router.js)

**Purpose:** Routes webhook requests from production to development backend for the development organization.

**File:** `src/shared/middleware/dev-webhook-router.js`

**Exported Functions:**

| Function | Description |
|----------|-------------|
| `isDevOrganization(orgId)` | Checks if org is development org |
| `forwardToDevBackend(req, endpoint)` | Forwards request to dev backend |
| `validateDevWebhookRequest(req)` | Validates incoming forwarded request |
| `logRoutingDecision(orgId, endpoint, isRouted)` | Logs routing decisions |

**Environment Variables:**
| Variable | Description |
|----------|-------------|
| DEV_BACKEND_URL | URL of development backend |
| DEV_WEBHOOK_SECRET | Shared secret for authentication |

**Request Forwarding:**
- Supports both JSON and form-encoded (Twilio) requests
- 30-second timeout
- Adds authentication headers:
  - `X-Dev-Webhook-Secret`
  - `X-Original-Path`
  - `X-Forwarded-From: production`

---

#### 4.25.11 Organization Approval Auth (organizationApprovalAuth.js)

**Purpose:** Authorization middleware for organization approval workflow operations.

**File:** `src/shared/middleware/organizationApprovalAuth.js`

**Middleware Functions:**

| Function | Description |
|----------|-------------|
| `requireApprovalAdminPermission` | Checks user can manage approvals |
| `requireBulkApprovalPermission` | Stricter check for bulk operations |
| `requireOrganizationApprovalPermission(options)` | Checks permission for specific org |
| `rateLimitApprovalActions(options)` | Rate limits approval operations |
| `auditApprovalAction(action)` | Logs approval actions for audit |

**Rate Limiting Options:**
| Option | Default | Description |
|--------|---------|-------------|
| windowMs | 60,000ms | Time window |
| maxRequests | 10 | Max actions per window |
| keyGenerator | user.id or ip | Rate limit key |

**Audit Logging:**
- Logs action type, user, organization, IP, duration
- Captures approval notes and rejection reasons
- Tracks success/failure status

---

#### 4.25.12 Chatbot Authentication (chatbot-auth.js)

**Purpose:** Lightweight authentication for chatbot routes during sign-up flow, allowing anonymous access.

**File:** `src/shared/middleware/chatbot-auth.js`

**Middleware Functions:**

| Function | Description |
|----------|-------------|
| `authenticateChatbotToken` | Validates token but allows anonymous |
| `requireChatbotAuth` | Requires authenticated user |

**Key Differences from Standard Auth:**
- Anonymous access allowed (no 401 for missing token)
- Invalid tokens treated as anonymous users
- Organization membership optional
- Errors don't block request (sets `req.user = null`)

**Use Cases:**
- Sign-up intake chatbot
- Pre-registration flows
- Public-facing chatbot interactions

**Request Object:**
```javascript
req.user = {
  id: string,
  email: string,
  system_role: string,
  organization_id: string | null  // May be null for sign-up
}
// OR
req.user = null  // Anonymous user
```

---

### 4.26 Webhook Handlers

The platform receives webhooks from multiple external services (Twilio, Telnyx, Ultravox, Stripe) to handle real-time events like call completions, SMS delivery status, and payment updates. All webhook endpoints implement signature validation to ensure authenticity.

---

#### 4.26.1 Ultravox Webhook Routes

**File:** `telephony/routes/ultravox-webhook-routes.js`

| Endpoint | Method | Purpose | Trigger Source |
|----------|--------|---------|----------------|
| `/api/v1/ultravox/webhooks/call-completion` | POST | Handles AI call completion events | Ultravox |
| `/api/v1/ultravox/webhooks/call-status` | POST | Handles real-time call status updates | Ultravox |
| `/api/v1/ultravox/webhooks/health` | GET | Health check for webhook service | Internal |

**Security:** Uses `verifyUltravoxWebhookSignature` middleware for HMAC signature validation.

**Call Completion Handler (`ultravox-call-completion.js`):**

| Feature | Description |
|---------|-------------|
| **Duration Parsing** | Parses Ultravox `billedDuration` format (e.g., "1m36s") to seconds |
| **Billing Integration** | Records enterprise per-minute billing or updates subscription quotas |
| **Transcript Fetching** | Retrieves full conversation transcript from Ultravox API |
| **Intent Analysis** | Analyzes campaign call transcripts for sales intent detection |
| **Deal Detection** | Automatically detects potential deals from campaign conversations |
| **Recording Integration** | Triggers Salesforce recording attachment for CRM integration |
| **Dev Webhook Routing** | Routes development organization webhooks to dev backend |

**Request Flow:**
1. Validate webhook signature
2. Look up call record by `ultravox_call_id`
3. Check for dev organization routing
4. Parse billed duration and update call status
5. Log call event to `receptionist_call_events` (non-campaign calls only)
6. Handle enterprise billing or subscription quota updates
7. Fetch and store transcript from Ultravox API
8. Analyze intent and detect potential deals for campaign calls
9. Emit real-time socket update via `ActiveCallsSocketEmitter`

---

#### 4.26.2 Receptionist Webhook Routes

**File:** `telephony/routes/receptionist-webhooks.js`

| Endpoint | Method | Purpose | Trigger Source |
|----------|--------|---------|----------------|
| `/smart-transfer-response` | POST | Handles screening call responses | Internal (SmartTransferService) |
| `/call-event` | POST | Logs real-time call events | Ultravox |
| `/health` | GET | Health check endpoint | Internal |
| `/test` | POST | Development testing endpoint | Internal (dev only) |

**Security Middleware:**

| Middleware | Purpose |
|------------|---------|
| `verifyWebhookSignature` | HMAC-SHA256 signature validation with timestamp replay protection (5-minute window) |
| `extractOrganizationContext` | Validates organization and extracts context from payload |

**Smart Transfer Response Types:**

| Response Type | Action | Description |
|---------------|--------|-------------|
| `accepted` | `connect` | Transfer accepted, connect caller to recipient |
| `rejected` | `fallback` | Transfer rejected, trigger fallback handling |
| `no_answer` | `fallback` | Recipient didn't answer screening call |
| `busy` | `fallback` | Recipient was busy |

**Call Event Types:**

| Event Type | Action Taken |
|------------|--------------|
| `call_started` | `call_tracking_initiated` |
| `call_ended` | `call_tracking_completed` |
| `transfer_initiated` | `transfer_tracking_started` |
| `intent_detected` | `intent_logged` |
| `error_occurred` | `error_logged` |

---

#### 4.26.3 Warm Transfer Webhook Routes

**File:** `telephony/routes/warm-transfer-webhooks.js`

| Endpoint | Method | Purpose | Trigger Source |
|----------|--------|---------|----------------|
| `/conference-status` | POST | Handles Twilio conference status callbacks | Twilio |
| `/rep-status` | POST | Handles representative call status | Twilio |
| `/whisper-complete` | POST | Notifies when AI whisper briefing completes | Ultravox |
| `/rep-answer-twiml` | POST | Returns TwiML when rep answers | Twilio |
| `/whisper-twiml` | POST | Returns TwiML for whisper conference join | Twilio |
| `/whisper-ultravox-twiml` | POST | Returns TwiML connecting to Ultravox stream | Twilio |
| `/confirmHandoff/:transferId?` | POST | Ultravox tool endpoint to confirm handoff | Ultravox |
| `/declineTransfer` | POST | Ultravox tool endpoint to decline transfer | Ultravox |
| `/whisper-call-status` | POST | Handles whisper call status updates | Twilio |
| `/status/:transferId` | GET | Retrieves current transfer status | Internal |
| `/rep-answer-twiml-v2` | POST | V2: Rep joins conference directly | Twilio |
| `/agent-leg-twiml` | POST | V2: Agent leg TwiML for in-conference briefing | Twilio |
| `/agent-leg-status` | POST | V2: Agent leg call status | Twilio |

**Security:** Uses `validateTwilioWebhookSignature` middleware that:
- Validates `x-twilio-signature` header
- Looks up transfer record by `ConferenceSid`, `CallSid`, or `transferId`
- Retrieves organization's encrypted Twilio auth token
- Validates signature against both `APP_BASE_URL` and request-derived URL

**Transfer Phases (from `WarmTransferOrchestrator`):**

| Phase | Description |
|-------|-------------|
| `DIALING_REP` | Calling the representative |
| `REP_ANSWERED` | Representative picked up |
| `WHISPER_BRIEFING` | AI is briefing the representative |
| `BRIEFING_COMPLETE` | Briefing finished, awaiting confirmation |
| `AWAITING_HANDOFF` | Ready to connect caller |
| `HANDOFF_COMPLETE` | Transfer successfully completed |

**Rep Call Status Handling:**

| Status | Action |
|--------|--------|
| `initiated` | Log call initiation |
| `ringing` | Log ringing status |
| `answered`/`in-progress` | Trigger `handleRepAnswered` |
| `completed` | Check if handoff was complete, trigger cleanup if not |
| `busy`/`no-answer`/`failed`/`canceled` | Trigger `handleTransferFailure` with fallback |

**Confirm Handoff Flow:**
1. Receive confirmation from Ultravox tool call
2. Update transfer record: `phase=briefing_complete`, `whisper_status=completed`
3. Execute handoff via `WarmTransferOrchestrator.executeHandoff()`
4. Return success response to Ultravox

---

#### 4.26.4 Telnyx Webhook Routes

**File:** `texting/routes/telnyx-webhook-routes.js`

| Endpoint | Method | Purpose | Trigger Source |
|----------|--------|---------|----------------|
| `/inbound` | POST | Handles inbound SMS messages | Telnyx |
| `/status` | POST | Handles message delivery status updates | Telnyx |

**Security:** Uses `validateTelnyxSignature` middleware that:
- Validates `telnyx-signature-ed25519` and `telnyx-timestamp` headers
- Uses Telnyx SDK's `webhooks.constructEvent()` for verification
- Skips validation in development if `TELNYX_PUBLIC_KEY` not configured

**Inbound Message Processing:**
1. Validate signature
2. Check for `message.received` event type
3. Extract message payload (from, to, body, media URLs)
4. Look up existing `sms_conversations` by contact phone
5. Insert new message into `sms_messages` table
6. Update conversation `last_message_at` timestamp

**Status Event Handling:**

| Event Type | Description |
|------------|-------------|
| `message.sent` | Message sent to carrier |
| `message.finalized` | Message processing complete |
| `message.delivery_confirmation` | Delivery confirmed |

**Status Mapping:**

| Telnyx Status | Normalized Status |
|---------------|-------------------|
| `queued` | `queued` |
| `sending` | `sending` |
| `sent` | `sent` |
| `delivered` | `delivered` |
| `delivery_failed` | `failed` |
| `delivery_unconfirmed` | `sent` |

---

#### 4.26.5 Twilio SMS Webhooks

**Files:** `texting/webhooks/twilio-inbound-sms.js`, `texting/webhooks/twilio-sms-status.js`

##### Inbound SMS Handler

| Endpoint | Method | Purpose | Trigger Source |
|----------|--------|---------|----------------|
| `/inbound` | POST | Handles inbound SMS from Twilio | Twilio |

**Security:** Uses `TwilioMessagingService.validateTwilioSignature()` for request authentication.

**Processing Flow:**
1. Validate Twilio signature
2. Extract `From`, `To`, `Body`, `MessageSid` from request
3. Find conversation by phone and DID
4. Add message to conversation via `ConversationService`
5. Classify reply using `TextingBrainService.classifyInboundReply()`
6. Update conversation classification
7. Handle response based on classification

**Reply Classifications:**

| Classification | Action |
|----------------|--------|
| `INTERESTED` | Schedule callback via `InterestedReplyScheduler` |
| `STOP` | Handle opt-out via `DNCService.handleStopReply()` |
| `HELP` | Send help response via `DNCService.handleHelpReply()` |
| `NOT_INTERESTED` | Update conversation status |
| `UNKNOWN` | Enqueue suggested follow-up if available |

##### SMS Status Handler

| Endpoint | Method | Purpose | Trigger Source |
|----------|--------|---------|----------------|
| `/status` | POST | Handles SMS delivery status callbacks | Twilio |

**Status Updates:**
- Updates `texting_messages` table with delivery status
- Logs delivery status with `MessageSid`, `MessageStatus`, `ErrorCode`

---

#### 4.26.6 Orchestration SMS Webhooks

**File:** `orchestration/webhooks/sms-inbound.js`

| Endpoint | Method | Purpose | Trigger Source |
|----------|--------|---------|----------------|
| `/inbound` | POST | Handles inbound SMS for AI orchestration | Twilio |

**Security:** Uses `validateTwilioSignature()` with `TWILIO_AUTH_TOKEN` for verification.

**Processing Flow:**
1. Validate Twilio signature
2. Look up DID to determine organization
3. Search for existing `agent_conversations` by phone and organization
4. If no conversation exists:
   - Find orchestrated SMS agent for organization
   - Create or resolve lead via `MasterAgentOrchestrator`
   - Spawn sub-agent for new conversation
   - Route to `SMSSubAgentHandler`
5. If conversation exists:
   - Handle multiple active conversations (close duplicates)
   - Reactivate completed conversations if needed
   - Route to `SMSSubAgentHandler.handleIncomingMessage()`

**Conversation Handling:**

| Scenario | Action |
|----------|--------|
| No existing conversation | Create lead, spawn sub-agent, handle as first-touch |
| Multiple active conversations | Use most recent, close duplicates |
| No active conversation | Reactivate most recent conversation |
| Active conversation exists | Route directly to sub-agent handler |

---

#### 4.26.7 Security Summary

| Provider | Signature Header | Validation Method |
|----------|------------------|-------------------|
| **Ultravox** | Custom HMAC | `verifyUltravoxWebhookSignature` middleware |
| **Twilio** | `x-twilio-signature` | `twilio.validateRequest()` with auth token |
| **Telnyx** | `telnyx-signature-ed25519` | `telnyx.webhooks.constructEvent()` |
| **Internal** | `x-webhook-signature` + `x-webhook-timestamp` | HMAC-SHA256 with 5-minute replay window |

**Common Security Patterns:**
- All webhooks validate signatures before processing
- Timestamp validation prevents replay attacks (5-minute window for internal webhooks)
- Organization context extracted and validated from payload
- Graceful error handling returns appropriate HTTP status and TwiML responses
- Sensitive data (auth tokens) decrypted at runtime

---

### 4.27 API Routes Reference

This section provides a comprehensive reference of all API endpoints organized by domain. The platform contains **113 route files** across **22 domains**.

**Base API Path:** `/api/v1`

**Authentication Legend:**
- **Auth**: Requires JWT token via `authenticateToken` middleware
- **Master Admin**: Requires `requireMasterAdmin` middleware (system administrators only)
- **Prompt Engineer**: Requires `requirePromptEngineer` middleware
- **Permission**: Requires specific permission(s) via `requirePermission` or `requireAnyPermission`
- **Public**: No authentication required

---

#### 4.27.1 Admin Domain

**Route Files:** 17 files

##### Analytics Routes (`admin/routes/analytics-routes.js`)

| Endpoint | Method | Description | Auth |
|----------|--------|-------------|------|
| `/admin/analytics/server` | GET | Get server performance metrics | Master Admin |
| `/admin/analytics/dashboard` | GET | Get admin dashboard statistics | Master Admin |
| `/admin/analytics/calls` | GET | Get platform-wide call analytics | Master Admin |
| `/admin/analytics/users` | GET | Get user activity analytics | Master Admin |
| `/admin/analytics/growth` | GET | Get platform growth metrics | Master Admin |
| `/admin/analytics/industries` | GET | Get industry breakdown analytics | Master Admin |
| `/admin/analytics/top-organizations` | GET | Get top performing organizations | Master Admin |
| `/admin/analytics/usage-patterns` | GET | Get usage pattern analysis | Master Admin |
| `/admin/analytics/export` | POST | Export analytics data | Master Admin |

##### Audit Routes (`admin/routes/audit-routes.js`)

| Endpoint | Method | Description | Auth |
|----------|--------|-------------|------|
| `/admin/audit` | GET | List audit log entries | Master Admin |
| `/admin/audit/:id` | GET | Get specific audit entry details | Master Admin |
| `/admin/audit/security` | GET | Get security-related audit events | Master Admin |
| `/admin/audit/activity-summary` | GET | Get activity summary report | Master Admin |
| `/admin/audit/export` | POST | Export audit logs | Master Admin |

##### Billing Routes (`admin/routes/billing-routes.js`)

| Endpoint | Method | Description | Auth |
|----------|--------|-------------|------|
| `/admin/billing/overview` | GET | Get platform billing overview | Master Admin |
| `/admin/billing/plans` | GET | List all subscription plans | Master Admin |
| `/admin/billing/plans` | POST | Create new subscription plan | Master Admin |
| `/admin/billing/plans/:id` | PUT | Update subscription plan | Master Admin |
| `/admin/billing/plans/:id` | DELETE | Delete subscription plan | Master Admin |
| `/admin/billing/transactions` | GET | List all transactions | Master Admin |
| `/admin/billing/revenue` | GET | Get revenue analytics | Master Admin |
| `/admin/billing/refunds` | POST | Process refund | Master Admin |
| `/admin/billing/actions/organizations` | GET | List organizations for billing actions | Master Admin |
| `/admin/billing/actions/organizations/:org_id/balance` | GET | Get organization balance | Master Admin |
| `/admin/billing/actions/credit` | POST | Add credit to organization | Master Admin |
| `/admin/billing/actions/charge` | POST | Charge organization | Master Admin |
| `/admin/billing/actions/fee` | POST | Apply fee to organization | Master Admin |
| `/admin/billing/actions/history` | GET | Get billing action history | Master Admin |

##### Call Transfer Metrics Routes (`admin/routes/call-transfer-metrics-routes.js`)

| Endpoint | Method | Description | Auth |
|----------|--------|-------------|------|
| `/admin/call-transfer-metrics` | GET | List all transfer metrics | Master Admin |
| `/admin/call-transfer-metrics/summary` | GET | Get transfer summary statistics | Master Admin |
| `/admin/call-transfer-metrics/organizations` | GET | Get transfers by organization | Master Admin |
| `/admin/call-transfer-metrics/:transferId` | GET | Get specific transfer details | Master Admin |

##### Campaign Agents Routes (`admin/routes/campaign-agents-routes.js`)

| Endpoint | Method | Description | Auth |
|----------|--------|-------------|------|
| `/admin/campaign-agents` | GET | List all campaign agents | Auth |
| `/admin/campaign-agents/:agentId` | GET | Get campaign agent details | Auth |
| `/admin/campaign-agents/:agentId/analyze` | POST | Analyze agent configuration | Auth |
| `/admin/campaign-agents/:agentId` | PATCH | Update campaign agent | Auth |
| `/admin/campaign-agents/:agentId/recalculate-performance` | POST | Recalculate agent performance metrics | Auth |
| `/admin/campaign-agents/:agentId` | DELETE | Delete campaign agent | Auth |

##### Campaigns Routes (`admin/routes/campaigns-routes.js`)

| Endpoint | Method | Description | Auth |
|----------|--------|-------------|------|
| `/admin/campaigns/all` | GET | List all campaigns (prompt engineer view) | Prompt Engineer |
| `/admin/campaigns/unassigned` | GET | List unassigned campaigns | Master Admin |
| `/admin/campaigns/:campaignId/assign` | POST | Assign campaign to engineer | Master Admin |
| `/admin/campaigns/:campaignId/status` | PATCH | Update campaign status | Master Admin |
| `/admin/campaigns/:campaignId/progress` | PATCH | Update campaign progress | Prompt Engineer |
| `/admin/campaigns/:agentId/messages/:messageId/read` | PATCH | Mark message as read | Auth |
| `/admin/campaigns/:agentId/delete-permission` | PATCH | Update delete permission | Prompt Engineer |
| `/admin/campaigns/:agentId/delete-permission` | GET | Get delete permission status | Auth |

##### DID Management Routes (`admin/routes/did-management-routes.js`)

| Endpoint | Method | Description | Auth |
|----------|--------|-------------|------|
| `/admin/did-management` | GET | List all DIDs platform-wide | Master Admin |
| `/admin/did-management/statistics` | GET | Get DID usage statistics | Master Admin |
| `/admin/did-management/export/:organizationId` | GET | Export organization DIDs | Master Admin |
| `/admin/did-management/move` | POST | Move DID between organizations | Master Admin |
| `/admin/did-management/release` | POST | Release DID | Master Admin |
| `/admin/did-management/bulk-move` | POST | Bulk move DIDs | Master Admin |
| `/admin/did-management/bulk-release` | POST | Bulk release DIDs | Master Admin |
| `/admin/did-management/reset-limits` | POST | Reset organization DID limits | Master Admin |
| `/admin/did-management/usage/:organizationId` | GET | Get organization DID usage | Master Admin |

##### Organizations Routes (`admin/routes/organizations-routes.js`)

| Endpoint | Method | Description | Auth |
|----------|--------|-------------|------|
| `/admin/organizations/pending-approvals` | GET | List pending organization approvals | Master Admin |
| `/admin/organizations/enterprise-inquiries` | GET | List enterprise inquiries | Master Admin |
| `/admin/organizations/enterprise-inquiries/:id/status` | PATCH | Update enterprise inquiry status | Master Admin |
| `/admin/organizations` | GET | List all organizations | Master Admin |
| `/admin/organizations/:id` | GET | Get organization details | Master Admin |
| `/admin/organizations` | POST | Create new organization | Master Admin |
| `/admin/organizations/:id` | PUT | Update organization | Master Admin |
| `/admin/organizations/:id` | DELETE | Delete organization | Master Admin |
| `/admin/organizations/:id/approve` | POST | Approve organization | Master Admin |
| `/admin/organizations/:id/reject` | POST | Reject organization | Master Admin |
| `/admin/organizations/:id/suspend` | POST | Suspend organization | Master Admin |
| `/admin/organizations/:id/reactivate` | POST | Reactivate organization | Master Admin |
| `/admin/organizations/:id/billing` | PUT | Update organization billing | Master Admin |
| `/admin/organizations/:id/convert-to-enterprise` | POST | Convert to enterprise plan | Master Admin |

##### Prompt Engineer Shifts Routes (`admin/routes/prompt-engineer-shifts-routes.js`)

| Endpoint | Method | Description | Auth |
|----------|--------|-------------|------|
| `/admin/shifts/prompt-engineers` | GET | List all prompt engineers | Auth |
| `/admin/shifts/on-shift` | GET | Get currently on-shift engineers | Auth |
| `/admin/shifts/shift-status/:userId` | PUT | Update engineer shift status | Auth |
| `/admin/shifts/history` | GET | Get shift history | Auth |
| `/admin/shifts/next-available` | GET | Get next available engineer | Auth |
| `/admin/shifts/working-hours` | GET | Get working hours configuration | Auth |
| `/admin/shifts/working-hours` | PUT | Update working hours | Auth |
| `/admin/shifts/snooze` | POST | Snooze alerts | Auth |
| `/admin/shifts/snooze/:itemType/:itemId` | DELETE | Cancel snooze | Auth |
| `/admin/shifts/snoozed-items` | GET | List snoozed items | Auth |

##### Prompt Engineer Workspace Routes (`admin/routes/prompt-engineer-workspace-routes.js`)

| Endpoint | Method | Description | Auth |
|----------|--------|-------------|------|
| `/admin/workspace/organizations` | GET | List organizations in workspace | Prompt Engineer |
| `/admin/workspace/organizations/:organizationId/work-queue` | GET | Get organization work queue | Prompt Engineer |
| `/admin/workspace/organizations/:organizationId/agent-history` | GET | Get agent history | Prompt Engineer |
| `/admin/workspace/organizations/:organizationId/work-queue-counts` | GET | Get work queue counts | Prompt Engineer |
| `/admin/workspace/organizations/:organizationId/agent-library` | GET | Get agent library | Prompt Engineer |
| `/admin/workspace/organizations/:organizationId/agents/:agentId/full-prompt` | GET | Get full agent prompt | Prompt Engineer |

##### Receptionists Routes (`admin/routes/receptionists-routes.js`)

| Endpoint | Method | Description | Auth |
|----------|--------|-------------|------|
| `/admin/receptionists/all` | GET | List all receptionists | Prompt Engineer |
| `/admin/receptionists/unassigned` | GET | List unassigned receptionists | Master Admin |
| `/admin/receptionists/:receptionistId/assign` | POST | Assign receptionist to engineer | Master Admin |
| `/admin/receptionists/:receptionistId/status` | PATCH | Update receptionist status | Master Admin |
| `/admin/receptionists/:receptionistId/progress` | PATCH | Update receptionist progress | Prompt Engineer |
| `/admin/receptionists/:agentId/prompt` | GET | Get receptionist prompt | Prompt Engineer |
| `/admin/receptionists/:agentId/prompt` | POST | Update receptionist prompt | Prompt Engineer |
| `/admin/receptionists/:agentId/voice-config` | GET | Get voice configuration | Prompt Engineer |
| `/admin/receptionists/:agentId/publish` | POST | Publish receptionist | Prompt Engineer |
| `/admin/receptionists/:agentId/test-call` | POST | Initiate test call | Prompt Engineer |
| `/admin/receptionists/:agentId/approve` | POST | Approve receptionist | Prompt Engineer |
| `/admin/receptionists/:agentId/request-changes` | POST | Request changes | Prompt Engineer |
| `/admin/receptionists/:agentId/messages` | GET | Get agent messages | Auth |
| `/admin/receptionists/:agentId/messages` | POST | Send agent message | Auth |
| `/admin/receptionists/:agentId/messages/:messageId/read` | PATCH | Mark message as read | Auth |
| `/admin/receptionists/:agentId/delete-permission` | PATCH | Update delete permission | Prompt Engineer |
| `/admin/receptionists/:agentId/delete-permission` | GET | Get delete permission status | Auth |

##### Receptionist Workflow Routes (`admin/routes/receptionist-workflow-routes.js`)

| Endpoint | Method | Description | Auth |
|----------|--------|-------------|------|
| `/admin/receptionist-workflow/pending-reviews` | GET | Get pending reviews | Prompt Engineer |
| `/admin/receptionist-workflow/:agentId/submit-review` | POST | Submit for review | Auth |
| `/admin/receptionist-workflow/:agentId/approve` | POST | Approve agent | Prompt Engineer |
| `/admin/receptionist-workflow/:agentId/request-changes` | POST | Request changes | Prompt Engineer |
| `/admin/receptionist-workflow/:agentId/save-to-library` | POST | Save to library | Prompt Engineer |
| `/admin/receptionist-workflow/:agentId/status` | GET | Get workflow status | Auth |
| `/admin/receptionist-workflow/:agentId/audit-trail` | GET | Get audit trail | Prompt Engineer |
| `/admin/receptionist-workflow/library` | GET | List library agents | Prompt Engineer |
| `/admin/receptionist-workflow/library/:libraryId` | GET | Get library agent | Prompt Engineer |
| `/admin/receptionist-workflow/library` | POST | Create library agent | Prompt Engineer |
| `/admin/receptionist-workflow/library/:libraryId` | PUT | Update library agent | Prompt Engineer |
| `/admin/receptionist-workflow/library/:libraryId` | DELETE | Delete library agent | Prompt Engineer |
| `/admin/receptionist-workflow/library/:libraryId/approve` | POST | Approve library agent | Prompt Engineer |
| `/admin/receptionist-workflow/library/search` | GET | Search library | Prompt Engineer |

##### System Routes (`admin/routes/system-routes.js`)

| Endpoint | Method | Description | Auth |
|----------|--------|-------------|------|
| `/admin/system/metrics` | GET | Get system metrics | Master Admin |
| `/admin/system/health` | GET | Get system health status | Master Admin |
| `/admin/system/performance` | GET | Get performance metrics | Master Admin |
| `/admin/system/alerts` | GET | Get system alerts | Master Admin |
| `/admin/system/config` | PUT | Update system configuration | Master Admin |

##### Tools Routes (`admin/routes/tools-routes.js`)

| Endpoint | Method | Description | Auth |
|----------|--------|-------------|------|
| `/admin/tools/library` | GET | Get tool library | Master Admin / Prompt Engineer |
| `/admin/tools/agents/:agentId` | GET | Get agent tools | Master Admin / Prompt Engineer |
| `/admin/tools/agents/:agentId` | PUT | Update agent tools | Master Admin / Prompt Engineer |
| `/admin/tools/campaigns/:campaignId` | GET | Get campaign tools | Master Admin / Prompt Engineer |
| `/admin/tools/campaigns/:campaignId` | PUT | Update campaign tools | Master Admin / Prompt Engineer |

##### Transfer Event Logs Routes (`admin/routes/transfer-event-logs-routes.js`)

| Endpoint | Method | Description | Auth |
|----------|--------|-------------|------|
| `/admin/transfer-event-logs` | GET | List transfer event logs | Auth |
| `/admin/transfer-event-logs/stats` | GET | Get transfer statistics | Auth |
| `/admin/transfer-event-logs/:eventId` | GET | Get specific event details | Auth |

##### User Roles Routes (`admin/routes/user-roles-routes.js`)

| Endpoint | Method | Description | Auth |
|----------|--------|-------------|------|
| `/admin/user-roles` | GET | List all user roles | Auth |
| `/admin/user-roles` | POST | Create user role | Auth |
| `/admin/user-roles/:userId/system-roles` | GET | Get user's system roles | Auth |
| `/admin/user-roles/:userId/system-roles` | POST | Assign system role to user | Auth |
| `/admin/user-roles/:userId/system-roles/:roleName` | DELETE | Remove system role from user | Auth |
| `/admin/user-roles/:userId/system-roles` | PUT | Update user's system roles | Auth |
| `/admin/user-roles/system-roles` | GET | List available system roles | Auth |
| `/admin/user-roles/system-roles/:roleName/users` | GET | Get users with specific role | Auth |
| `/admin/user-roles/:userId/email` | PUT | Update user email | Auth |

##### Users Routes (`admin/routes/users-routes.js`)

| Endpoint | Method | Description | Auth |
|----------|--------|-------------|------|
| `/admin/users/engineers` | GET | List prompt engineers | Master Admin |
| `/admin/users/engineers` | POST | Create prompt engineer | Master Admin |
| `/admin/users/by-role/:role` | GET | Get users by role | Master Admin |
| `/admin/users/:userId/role` | PATCH | Update user role | Master Admin |

---

#### 4.27.2 Agents Domain

**Route Files:** 3 files

##### Agent Intake Routes (`agents/routes/agent-intake-routes.js`)

| Endpoint | Method | Description | Auth |
|----------|--------|-------------|------|
| `/agents/intake/start` | POST | Start agent intake session | Auth |
| `/agents/intake/sessions/:sessionId` | GET | Get intake session details | Auth |
| `/agents/intake/message` | POST | Send message in intake session | Auth |

##### Intake Summary Routes (`agents/routes/intake-summary-routes.js`)

| Endpoint | Method | Description | Auth |
|----------|--------|-------------|------|
| `/agents/agents/:agentId/intake-summary` | GET | Get agent intake summary | Public |
| `/agents/campaigns/:campaignId/intake-summary` | GET | Get campaign intake summary | Public |
| `/agents/intake-sessions/:sessionId/summary` | GET | Get intake session summary | Public |

##### Prompt Analysis Routes (`agents/routes/prompt-analysis-routes.js`)

| Endpoint | Method | Description | Auth |
|----------|--------|-------------|------|
| `/agents/:agentId/analyze-conflicts` | POST | Analyze prompt conflicts | Public |
| `/agents/:agentId/conflict-check` | GET | Check for prompt conflicts | Public |

---

#### 4.27.3 Analytics Domain

**Route Files:** 3 files

##### Daily Activity Routes (`analytics/routes/daily-activity-routes.js`)

| Endpoint | Method | Description | Auth |
|----------|--------|-------------|------|
| `/analytics/daily-activity` | GET | Get daily activity data | Auth |
| `/analytics/daily-activity/measures` | GET | Get activity measures | Auth |
| `/analytics/daily-activity/trends` | GET | Get activity trends | Auth |
| `/analytics/daily-activity/date/:date` | GET | Get activity for specific date | Auth |
| `/analytics/daily-activity/insights` | GET | Get activity insights | Auth |
| `/analytics/daily-activity/agents/:agentId/comparison` | GET | Compare agent activity | Auth |
| `/analytics/daily-activity/export` | GET | Export daily activity | Auth |
| `/analytics/daily-activity/agents/:agentId` | GET | Get agent-specific activity | Auth |

##### Recent Activity Routes (`analytics/routes/recent-activity-routes.js`)

| Endpoint | Method | Description | Auth |
|----------|--------|-------------|------|
| `/analytics/recent-activity` | GET | Get recent activity list | Auth |
| `/analytics/recent-activity/stats` | GET | Get recent activity stats | Auth |
| `/analytics/recent-activity/summary` | GET | Get activity summary | Auth |
| `/analytics/recent-activity/types` | GET | Get activity types | Auth |
| `/analytics/recent-activity/agents/:agentId` | GET | Get agent recent activity | Auth |
| `/analytics/recent-activity/agents/:agentId/stats` | GET | Get agent activity stats | Auth |
| `/analytics/recent-activity/live` | GET | Get live activity feed | Auth |
| `/analytics/recent-activity/health` | GET | Health check | Auth |

##### Transcript Routes (`analytics/routes/transcript-routes.js`)

| Endpoint | Method | Description | Auth |
|----------|--------|-------------|------|
| `/analytics/transcripts/:callId` | GET | Get call transcript | Auth |
| `/analytics/transcripts` | GET | List transcripts | Auth |
| `/analytics/transcripts/search` | GET | Search transcripts | Auth |
| `/analytics/transcripts/analytics` | GET | Get transcript analytics | Auth |
| `/analytics/transcripts/agents/:agentId/analytics` | GET | Get agent transcript analytics | Auth |
| `/analytics/transcripts/stats/summary` | GET | Get transcript stats summary | Auth |

---

#### 4.27.4 Auth Domain

**Route Files:** 2 files

##### Auth Routes (`auth/routes/auth-routes.js`)

| Endpoint | Method | Description | Auth |
|----------|--------|-------------|------|
| `/auth/signup` | POST | Register new user | Public |
| `/auth/sign-up` | POST | Register new user (alias) | Public |
| `/auth/signin` | POST | User login | Public |
| `/auth/login` | POST | User login (alias) | Public |
| `/auth/verify-email` | POST | Verify email address | Public |
| `/auth/resend-verification` | POST | Resend verification email | Public |
| `/auth/forgot-password` | POST | Request password reset | Public |
| `/auth/reset-password` | POST | Reset password with token | Public |
| `/auth/signout` | POST | User logout | Public |
| `/auth/refresh` | POST | Refresh authentication token | Public |
| `/auth/me` | GET | Get current user info | Auth |
| `/auth/verification-status` | GET | Get email verification status | Auth |
| `/auth/resend-verification-authenticated` | POST | Resend verification (authenticated) | Auth |
| `/auth/clear-promo-flags` | POST | Clear promotional flags | Auth |
| `/auth/health` | GET | Health check | Public |

##### Subscription Status Routes (`auth/routes/subscription-status-routes.js`)

| Endpoint | Method | Description | Auth |
|----------|--------|-------------|------|
| `/auth/subscription-status` | GET | Get current subscription status | Auth |

---

#### 4.27.5 Billing Domain

**Route Files:** 7 files

##### Billing Routes (`billing/routes/billing-routes.js`)

| Endpoint | Method | Description | Auth |
|----------|--------|-------------|------|
| `/billing/organizations/:org_id/current-costs` | GET | Get current billing costs | Permission: billing:read |
| `/billing/organizations/:org_id/usage-summary` | GET | Get usage summary | Permission: billing:read |
| `/billing/organizations/:org_id/usage` | GET | Get detailed usage | Permission: billing:read |
| `/billing/organizations/:org_id/pricing` | GET | Get pricing information | Permission: billing:read |
| `/billing/organizations/:org_id/usage-records` | GET | Get usage records | Permission: billing:read |
| `/billing/organizations/:org_id/billing-settings` | GET | Get billing settings | Permission: billing:read |
| `/billing/organizations/:org_id/billing-settings` | PUT | Update billing settings | Permission: billing:manage |
| `/billing/pricing-rules` | GET | Get pricing rules | Auth |
| `/billing/organizations/:org_id/balance` | GET | Get organization balance | Permission: billing:read |
| `/billing/organizations/:org_id/add-credit` | POST | Add credit to balance | Permission: billing:manage_credits |
| `/billing/organizations/:org_id/transactions` | GET | Get transaction history | Permission: billing:read |
| `/billing/organizations/:org_id/billing-summary` | GET | Get billing summary | Permission: billing:read |
| `/billing/master-admin/record-usage` | POST | Record usage (admin) | Permission: billing:record_usage |
| `/billing/master-admin/organizations/:org_id/full-summary` | GET | Get full billing summary | Permission: billing:read |
| `/billing/organizations/:org_id/overview` | GET | Get billing overview | Permission: billing:read |
| `/billing/organizations/:org_id/usage-by-category` | GET | Get usage by category | Permission: billing:read |
| `/billing/organizations/:org_id/card-charges` | GET | Get card charge history | Permission: billing:read |

##### Enterprise Billing Routes (`billing/routes/enterprise-billing-routes.js`)

| Endpoint | Method | Description | Auth |
|----------|--------|-------------|------|
| `/billing/enterprise/status` | GET | Get enterprise billing status | Auth |
| `/billing/enterprise/usage/receptionists` | GET | Get receptionist usage | Auth |
| `/billing/enterprise/usage/overview` | GET | Get usage overview | Auth |
| `/billing/enterprise/usage` | GET | Get enterprise usage | Auth |
| `/billing/enterprise/invoice` | GET | Get current invoice | Auth |
| `/billing/enterprise/balance` | GET | Get enterprise balance | Auth |
| `/billing/enterprise/top-up` | POST | Top up enterprise balance | Auth |
| `/billing/enterprise/auto-recharge` | POST | Configure auto-recharge | Auth |
| `/billing/enterprise/convert` | POST | Convert to enterprise | Auth |
| `/billing/enterprise/usage/category-breakdown` | GET | Get usage category breakdown | Auth |

##### Metering Routes (`billing/routes/metering-routes.js`)

| Endpoint | Method | Description | Auth |
|----------|--------|-------------|------|
| `/billing/metering/stats` | GET | Get metering statistics | Permission: billing:view_usage |
| `/billing/metering/verify` | POST | Verify usage record | Permission: billing:manage |
| `/billing/metering/verify/:callSid` | GET | Verify specific call billing | Permission: billing:view_usage |
| `/billing/metering/health` | GET | Get metering health status | Permission: billing:view_usage |
| `/billing/metering/campaign/:campaignId/summary` | GET | Get campaign billing summary | Permission: billing:view_usage |
| `/billing/metering/time-period/summary` | GET | Get time period summary | Permission: billing:view_usage |
| `/billing/metering/campaigns/summary` | GET | Get all campaigns billing summary | Permission: billing:view_usage |

##### Payment Routes (`billing/routes/payment-routes.js`)

| Endpoint | Method | Description | Auth |
|----------|--------|-------------|------|
| `/billing/payments/balance` | GET | Get payment balance | Auth |
| `/billing/payments/add-funds` | POST | Add funds to account | Auth |
| `/billing/payments/setup-intent` | POST | Create payment setup intent | Auth |
| `/billing/payments/payment-methods` | GET | List payment methods | Auth |
| `/billing/payments/payment-methods` | POST | Add payment method | Auth |
| `/billing/payments/payment-methods/:id` | DELETE | Remove payment method | Auth |
| `/billing/payments/payment-methods/:id/set-default` | POST | Set default payment method | Auth |
| `/billing/payments/payment-history` | GET | Get payment history | Auth |
| `/billing/payments/test-auto-recharge` | POST | Test auto-recharge | Permission: billing_manage |
| `/billing/payments/payment-method-status` | GET | Get payment method status | Auth |
| `/billing/payments/balance-requirements` | GET | Get balance requirements | Auth |
| `/billing/payments/auto-billing-config` | PUT | Update auto-billing config | Permission: billing_manage |
| `/billing/payments/create-portal-session` | POST | Create Stripe portal session | Auth |
| `/billing/payments/suspension-status` | GET | Get suspension status | Auth |

##### Promotional Code Routes (`billing/routes/promotional-code-routes.js`)

| Endpoint | Method | Description | Auth |
|----------|--------|-------------|------|
| `/billing/promo-codes/validate` | POST | Validate promotional code | Public |
| `/billing/promo-codes/validate-for-user` | POST | Validate code for user | Auth |
| `/billing/promo-codes/my-redemptions` | GET | Get user's redemptions | Auth |
| `/billing/promo-codes/admin/codes` | GET | List all promo codes | Master Admin |
| `/billing/promo-codes/admin/codes` | POST | Create promo code | Master Admin |
| `/billing/promo-codes/admin/codes/generate` | POST | Generate promo codes | Master Admin |
| `/billing/promo-codes/admin/codes/:id` | GET | Get promo code details | Master Admin |
| `/billing/promo-codes/admin/codes/:id` | PUT | Update promo code | Master Admin |
| `/billing/promo-codes/admin/codes/:id/deactivate` | POST | Deactivate promo code | Master Admin |
| `/billing/promo-codes/admin/codes/:id/activate` | POST | Activate promo code | Master Admin |
| `/billing/promo-codes/admin/codes/:id/redemptions` | GET | Get code redemptions | Master Admin |
| `/billing/promo-codes/admin/codes/:id/stats` | GET | Get code statistics | Master Admin |

##### Receptionist Billing Routes (`billing/routes/receptionist-billing-routes.js`)

| Endpoint | Method | Description | Auth |
|----------|--------|-------------|------|
| `/billing/receptionist/usage/:organizationId` | GET | Get receptionist usage | Auth |
| `/billing/receptionist/quota-status/:organizationId` | GET | Get quota status | Auth |
| `/billing/receptionist/call-history/:organizationId` | GET | Get call history | Auth |
| `/billing/receptionist/plan-info/:organizationId` | GET | Get plan information | Auth |
| `/billing/receptionist/available-plans` | GET | Get available plans | Auth |
| `/billing/receptionist/usage-analytics/:organizationId` | GET | Get usage analytics | Auth |
| `/billing/receptionist/validation-stats/:organizationId` | GET | Get validation statistics | Auth |

##### Subscription Routes (`billing/routes/subscription-routes.js`)

| Endpoint | Method | Description | Auth |
|----------|--------|-------------|------|
| `/billing/subscriptions/plans` | GET | List subscription plans | Auth |
| `/billing/subscriptions` | POST | Create subscription | Auth |
| `/billing/subscriptions/renew` | POST | Renew subscription | Auth |
| `/billing/subscriptions/status` | GET | Get subscription status | Auth |
| `/billing/subscriptions/my` | GET | Get current subscription | Auth |
| `/billing/subscriptions/:id/usage` | GET | Get subscription usage | Auth |
| `/billing/subscriptions/:stripe_subscription_id/status` | PUT | Update subscription status | System Admin |
| `/billing/subscriptions/process-renewals` | POST | Process pending renewals | System Admin |
| `/billing/subscriptions/:id/reload-balance` | POST | Reload subscription balance | System Admin |
| `/billing/subscriptions/allowance/:service_type` | GET | Get service allowance | Auth |
| `/billing/subscriptions/track-usage` | POST | Track usage | Auth |
| `/billing/subscriptions/process-call-billing` | POST | Process call billing | Auth |
| `/billing/subscriptions/validate-call-allowance` | POST | Validate call allowance | Auth |
| `/billing/subscriptions/webhook` | POST | Stripe webhook handler | Public |
| `/billing/subscriptions/:id/details` | GET | Get subscription details | Auth |
| `/billing/subscriptions/:id/cancel` | PUT | Cancel subscription | Auth |
| `/billing/subscriptions/enterprise-interest` | POST | Express enterprise interest | Auth |
| `/billing/subscriptions/did-pricing/:organizationId` | GET | Get DID pricing | Auth |
| `/billing/subscriptions/charge-did-upfront` | POST | Charge for DID upfront | Auth |

---

#### 4.27.6 Campaigns Domain

**Route Files:** 4 files

##### Autodialer Routes (`campaigns/routes/autodialer-routes.js`)

| Endpoint | Method | Description | Auth |
|----------|--------|-------------|------|
| `/campaigns/autodialer/start` | POST | Start autodialer | Permission: autodialer:manage |
| `/campaigns/autodialer/stop` | POST | Stop autodialer | Permission: autodialer:manage |
| `/campaigns/autodialer/rate` | POST | Set dialing rate | Permission: autodialer:manage |
| `/campaigns/autodialer/concurrent` | POST | Set max concurrent calls | Permission: autodialer:manage |
| `/campaigns/autodialer/status` | GET | Get autodialer status | Permission: autodialer:read |
| `/campaigns/autodialer/active-calls` | GET | Get active calls list | Permission: autodialer:read |
| `/campaigns/autodialer/metrics` | GET | Get autodialer metrics | Permission: autodialer:read |
| `/campaigns/autodialer/tcpa/windows` | GET | Get TCPA calling windows | Permission: autodialer:read |
| `/campaigns/autodialer/tcpa/check` | POST | Check TCPA compliance | Permission: autodialer:read |

##### Campaign Intake Routes (`campaigns/routes/campaign-intake-routes.js`)

| Endpoint | Method | Description | Auth |
|----------|--------|-------------|------|
| `/campaigns/intake/sessions` | POST | Start intake session | Auth |
| `/campaigns/intake/sessions/:sessionId` | GET | Get intake session | Auth |
| `/campaigns/intake/sessions/:sessionId/message` | POST | Send message in session | Auth |
| `/campaigns/intake/sessions/:sessionId/complete` | POST | Complete intake session | Auth |

##### Campaign Routes (`campaigns/routes/campaign-routes.js`)

| Endpoint | Method | Description | Auth |
|----------|--------|-------------|------|
| `/campaigns/parse-lead-list` | POST | Parse uploaded lead list | Auth |
| `/campaigns` | POST | Create new campaign | Permission: campaigns:create |
| `/campaigns` | GET | List campaigns | Permission: campaigns:read |
| `/campaigns/published` | GET | List published campaigns | Auth |
| `/campaigns/dashboard-list` | GET | Get dashboard campaign list | Auth |
| `/campaigns/draft/current` | GET | Get current draft campaign | Permission: campaigns:read |
| `/campaigns/cps-budget` | GET | Get CPS budget | Auth |
| `/campaigns/:campaignId` | GET | Get campaign details | Permission: campaigns:read |
| `/campaigns/:campaignId` | PUT | Update campaign | Permission: campaigns:update |
| `/campaigns/:campaignId/config` | PATCH | Update campaign config | Permission: campaigns:update |
| `/campaigns/:campaignId/dial-rate` | PATCH | Update dial rate | Permission: campaigns:update |
| `/campaigns/:campaignId/publish` | POST | Publish campaign | Permission: campaigns:update |
| `/campaigns/:campaignId` | DELETE | Delete campaign | Permission: campaigns:delete |
| `/campaigns/:campaignId/launch` | POST | Launch campaign | Permission: campaigns:manage |
| `/campaigns/:campaignId/pause` | POST | Pause campaign | Permission: campaigns:manage |
| `/campaigns/:campaignId/resume` | POST | Resume campaign | Permission: campaigns:manage |
| `/campaigns/:campaignId/complete` | POST | Complete campaign | Permission: campaigns:manage |
| `/campaigns/:campaignId/stats` | GET | Get campaign statistics | Permission: campaigns:read |
| `/campaigns/:campaignId/analytics` | GET | Get campaign analytics | Permission: campaigns:read |
| `/campaigns/:campaignId/analytics/comprehensive` | GET | Get comprehensive analytics | Permission: campaigns:read |
| `/campaigns/:campaignId/progress` | GET | Get campaign progress | Permission: campaigns:read |
| `/campaigns/:campaignId/analytics/update` | POST | Update analytics | Permission: campaigns:manage |
| `/campaigns/:campaignId/concurrency` | GET | Get concurrency settings | Permission: campaigns:read |
| `/campaigns/:campaignId/leads` | GET | Get campaign leads | Permission: campaigns:read_leads |
| `/campaigns/:campaignId/next-leads` | GET | Get next leads to call | Permission: campaigns:read_leads |
| `/campaigns/:campaignId/leads/:leadId/disposition` | POST | Set lead disposition | Permission: campaigns:manage_leads |
| `/campaigns/:campaignId/clear-cache` | POST | Clear campaign cache | Permission: campaigns:manage |
| `/campaigns/minimum-balance` | GET | Get minimum balance required | Auth |
| `/campaigns/:campaignId/leads` | POST | Add leads to campaign | Permission: campaigns:manage |
| `/campaigns/estimate-cost` | POST | Estimate campaign cost | Auth |
| `/campaigns/:campaignId/supercharge` | GET | Get supercharge settings | Permission: campaigns:read |
| `/campaigns/supercharge/preview` | POST | Preview supercharge | Auth |
| `/campaigns/:campaignId/supercharge` | PUT | Update supercharge settings | Permission: campaigns:update |

##### Campaign Transfers Routes (`campaigns/routes/campaign-transfers-routes.js`)

| Endpoint | Method | Description | Auth |
|----------|--------|-------------|------|
| `/campaigns/:campaignId/transfers` | GET | Get campaign transfers | Auth |
| `/campaigns/:campaignId/transfers/stats` | GET | Get transfer statistics | Auth |
| `/campaigns/:campaignId/transfers/:transferId` | GET | Get transfer details | Auth |
| `/campaigns/:campaignId/transfers/:transferId/recording` | GET | Get transfer recording | Auth |

---

#### 4.27.7 Document Collection Domain

**Route Files:** 5 files

##### AI5 Document Collection Routes (`document-collection/routes/ai5-document-collection-routes.js`)

| Endpoint | Method | Description | Auth |
|----------|--------|-------------|------|
| `/documents` | POST | Create document | Permission: documents:create |
| `/documents` | GET | List documents | Permission: documents:read |
| `/documents/:id` | GET | Get document | Permission: documents:read |
| `/documents/:id` | PUT | Update document | Permission: documents:update |

##### Document Request Routes (`document-collection/routes/document-request-routes.js`)

| Endpoint | Method | Description | Auth |
|----------|--------|-------------|------|
| `/documents/templates` | GET | List document templates | Auth |
| `/documents/requests` | POST | Create document request | Auth |
| `/documents/requests/:id/start` | POST | Start document request | Auth |
| `/documents/requests` | GET | List document requests | Auth |
| `/documents/requests/:id` | GET | Get document request | Auth |
| `/documents/requests/:id/initiate` | POST | Initiate document request | Auth |
| `/documents/requests/:id/verify-rejection` | POST | Verify rejection | Auth |
| `/documents/requests/:id/resume` | POST | Resume document request | Auth |
| `/documents/requests/:id` | DELETE | Delete document request | Auth |
| `/documents/requests/:id/conversation-history` | GET | Get conversation history | Auth |

##### Document View Routes (`document-collection/routes/document-view-routes.js`)

| Endpoint | Method | Description | Auth |
|----------|--------|-------------|------|
| `/documents/submissions/:id/view` | GET | View document submission | Auth |
| `/documents/submissions/:id/download` | GET | Download document submission | Auth |

##### Tool Routes (`document-collection/routes/tool-routes.js`)

| Endpoint | Method | Description | Auth |
|----------|--------|-------------|------|
| `/documents/tools/send_document_link` | POST | Send document link via AI tool | Public |
| `/documents/tools/log_call_outcome` | POST | Log call outcome via AI tool | Public |

##### Upload Routes (`document-collection/routes/upload-routes.js`)

| Endpoint | Method | Description | Auth |
|----------|--------|-------------|------|
| `/documents/upload/:token` | POST | Upload document with token | Public |
| `/documents/upload/:token/info` | GET | Get upload info | Public |

---

#### 4.27.8 Employees Domain

**Route Files:** 1 file

##### Employee Routes (`employees/routes/employee-routes.js`)

| Endpoint | Method | Description | Auth |
|----------|--------|-------------|------|
| `/employees/roles` | GET | List employee roles | Auth |
| `/employees` | GET | List employees | Auth + Org |
| `/employees/hierarchy` | GET | Get employee hierarchy | Auth + Org |
| `/employees/:id` | GET | Get employee details | Auth + Org |
| `/employees` | POST | Create employee | Permission: organizations:manage |
| `/employees/:id` | PATCH | Update employee | Permission: organizations:manage |
| `/employees/:id` | DELETE | Delete employee | Permission: organizations:manage |
| `/employees/:id/tasks` | GET | Get employee tasks | Auth + Org |
| `/employees/:id/tasks` | POST | Create employee task | Permission: organizations:manage |
| `/employees/tasks/:taskId` | PATCH | Update task | Permission: organizations:manage |
| `/employees/tasks/:taskId/actions` | GET | Get task actions | Auth + Org |
| `/employees/tasks/:taskId/actions` | POST | Add task action | Auth + Org |
| `/employees/stats/overview` | GET | Get employee stats overview | Auth + Org |

---

#### 4.27.9 Integrations Domain

**Route Files:** 7 files

##### Email Intake Routes (`integrations/routes/email-intake-routes.js`)

| Endpoint | Method | Description | Auth |
|----------|--------|-------------|------|
| `/integrations/email-intake/receptionist/:receptionistConfigId` | GET | Get email intake config | Auth |
| `/integrations/email-intake/receptionist/:receptionistConfigId` | POST | Create email intake config | Auth |
| `/integrations/email-intake/:configId/email-settings` | PATCH | Update email settings | Auth |
| `/integrations/email-intake/:configId/versions` | GET | Get config versions | Auth |
| `/integrations/email-intake/:configId/draft` | GET | Get draft version | Auth |
| `/integrations/email-intake/version/:versionId/questions` | PATCH | Update version questions | Auth |
| `/integrations/email-intake/version/:versionId/submit` | POST | Submit version for review | Auth |
| `/integrations/email-intake/version/:versionId/default-snippet` | GET | Get default snippet | Auth |
| `/integrations/email-intake/admin/pending-reviews` | GET | Get pending reviews (admin) | Lojiq Internal |
| `/integrations/email-intake/admin/version/:versionId/approve` | POST | Approve version | Lojiq Internal |
| `/integrations/email-intake/admin/version/:versionId/reject` | POST | Reject version | Lojiq Internal |
| `/integrations/email-intake/admin/version/:versionId/snippet` | PATCH | Update snippet (admin) | Lojiq Internal |

##### Email Intake Tool Routes (`integrations/routes/email-intake-tool-routes.js`)

| Endpoint | Method | Description | Auth |
|----------|--------|-------------|------|
| `/integrations/email-intake-tool/submit` | POST | Submit email intake via AI tool | Public |

##### GoHighLevel Routes (`integrations/routes/gohighlevel-routes.js`)

| Endpoint | Method | Description | Auth |
|----------|--------|-------------|------|
| `/integrations/gohighlevel/status` | GET | Get GHL connection status | Auth |
| `/integrations/gohighlevel/configure` | POST | Configure GHL integration | Auth |
| `/integrations/gohighlevel/disable` | DELETE | Disable GHL integration | Auth |
| `/integrations/gohighlevel/webhook-logs` | GET | Get webhook logs | Auth |
| `/integrations/gohighlevel/test` | POST | Test GHL connection | Auth |
| `/integrations/gohighlevel/test-with-lead` | POST | Test with lead data | Auth |

##### Salesforce Admin Routes (`integrations/routes/salesforce-admin-routes.js`)

| Endpoint | Method | Description | Auth |
|----------|--------|-------------|------|
| `/integrations/salesforce/connect` | POST | Connect to Salesforce | Auth |
| `/integrations/salesforce/callback` | GET | OAuth callback | Public |
| `/integrations/salesforce/disconnect` | DELETE | Disconnect Salesforce | Auth |
| `/integrations/salesforce/status` | GET | Get connection status | Auth |
| `/integrations/salesforce/integrations` | POST | Create Salesforce integration | Auth |
| `/integrations/salesforce/integrations` | GET | List integrations | Auth |
| `/integrations/salesforce/integrations/:integrationId` | DELETE | Delete integration | Auth |
| `/integrations/salesforce/submissions` | GET | Get submissions | Auth |
| `/integrations/salesforce/stats` | GET | Get integration statistics | Auth |
| `/integrations/salesforce/objects` | GET | Get Salesforce objects | Auth |
| `/integrations/salesforce/objects/:objectType/fields` | GET | Get object fields | Auth |

##### Salesforce Intake Routes (`integrations/routes/salesforce-intake-routes.js`)

| Endpoint | Method | Description | Auth |
|----------|--------|-------------|------|
| `/integrations/salesforce-intake/intake-webhook` | POST | Salesforce intake webhook | Public |
| `/integrations/salesforce-intake/test-submission` | POST | Test submission | Auth |
| `/integrations/salesforce-intake/submissions` | GET | Get intake submissions | Auth |

##### Salesforce Tool Routes (`integrations/routes/salesforce-tool-routes.js`)

| Endpoint | Method | Description | Auth |
|----------|--------|-------------|------|
| `/integrations/salesforce-tool/submit_intake` | POST | Submit intake via AI tool | Public |
| `/integrations/salesforce-tool/test` | GET | Test endpoint | Public |

##### ViciDial Routes (`integrations/routes/vicidial-routes.js`)

| Endpoint | Method | Description | Auth |
|----------|--------|-------------|------|
| `/integrations/vicidial/status` | GET | Get ViciDial status | Auth |
| `/integrations/vicidial/configure` | POST | Configure ViciDial | Auth |
| `/integrations/vicidial/disable` | DELETE | Disable ViciDial | Auth |
| `/integrations/vicidial/webhook-logs` | GET | Get webhook logs | Auth |
| `/integrations/vicidial/test` | POST | Test ViciDial connection | Auth |
| `/integrations/vicidial/test-with-lead` | POST | Test with lead data | Auth |

---

#### 4.27.10 Legal Domain

**Route Files:** 1 file

##### Legal Routes (`legal/routes/legal-routes.js`)

| Endpoint | Method | Description | Auth |
|----------|--------|-------------|------|
| `/legal/documents/latest/:type` | GET | Get latest legal document | Public |
| `/legal/user/acceptance-status` | GET | Get user acceptance status | Auth |
| `/legal/user/accept` | POST | Accept legal document | Auth |
| `/legal/user/acceptances` | GET | Get user acceptances | Auth |
| `/legal/campaign/:campaignId/acknowledgement-status` | GET | Get campaign acknowledgement | Auth |
| `/legal/campaign/:campaignId/acknowledge` | POST | Acknowledge campaign terms | Auth |
| `/legal/documents` | GET | List legal documents | Auth |
| `/legal/documents` | POST | Create legal document | Master Admin |
| `/legal/documents/:documentId` | PUT | Update legal document | Master Admin |
| `/legal/documents/:documentId/activate` | POST | Activate legal document | Master Admin |

---

#### 4.27.11 Notifications Domain

**Route Files:** 2 files

##### Notification Routes (`notifications/routes/notification-routes.js`)

| Endpoint | Method | Description | Auth |
|----------|--------|-------------|------|
| `/notifications/org-config` | GET | Get organization notification config | Auth |
| `/notifications/org-config` | POST | Create organization notification config | Auth |
| `/notifications/org-config` | PUT | Update organization notification config | Auth |
| `/notifications/user-preferences` | GET | Get user notification preferences | Auth |
| `/notifications/user-preferences` | PUT | Update user notification preferences | Auth |
| `/notifications/trigger` | POST | Trigger manual notification | Auth |
| `/notifications/channels/test` | POST | Test notification channel | Auth |
| `/notifications/org-config/slack` | POST | Configure Slack integration | Auth |
| `/notifications/org-config/slack/test` | POST | Test Slack integration | Auth |

##### Organization Alert Routes (`notifications/routes/organization-alert-routes.js`)

| Endpoint | Method | Description | Auth |
|----------|--------|-------------|------|
| `/notifications/alerts` | GET | Get organization alerts | Auth |
| `/notifications/alerts/:id` | GET | Get specific alert | Auth |
| `/notifications/alerts/:id/acknowledge` | POST | Acknowledge alert | Auth |
| `/notifications/alerts/stats` | GET | Get alert statistics | Auth |

---

#### 4.27.12 Onboarding Domain

**Route Files:** 1 file

##### Onboarding Routes (`onboarding/routes/onboarding-routes.js`)

| Endpoint | Method | Description | Auth |
|----------|--------|-------------|------|
| `/onboarding/create-organization` | POST | Create new organization | Auth |
| `/onboarding/organization` | POST | Create organization (alias) | Auth |
| `/onboarding/join-by-invitation` | POST | Join by invitation | Auth |
| `/onboarding/request-to-join` | POST | Request to join organization | Auth |
| `/onboarding/subscription-plans` | GET | Get available subscription plans | Auth |
| `/onboarding/select-plan` | POST | Select subscription plan | Auth |

---

#### 4.27.13 Orchestration Domain

**Route Files:** 3 files

##### Orchestration Routes (`orchestration/routes/orchestration-routes.js`)

| Endpoint | Method | Description | Auth |
|----------|--------|-------------|------|
| `/orchestration/agents` | GET | List orchestrated agents | Auth |
| `/orchestration/agents/:id` | GET | Get agent details | Auth |
| `/orchestration/agents/:id/status` | GET | Get agent status | Auth |
| `/orchestration/conversations` | GET | List agent conversations | Auth |
| `/orchestration/conversations/:id` | GET | Get conversation details | Auth |

##### AI Agent Chat Routes (`orchestration/routes/ai-agent-chat-routes.js`)

| Endpoint | Method | Description | Auth |
|----------|--------|-------------|------|
| `/orchestration/chat/start` | POST | Start chat conversation | Auth |
| `/orchestration/chat/message` | POST | Send chat message | Auth |
| `/orchestration/chat/:conversationId` | GET | Get conversation | Auth |
| `/orchestration/chat/:conversationId/close` | POST | Close conversation | Auth |

---

#### 4.27.14 Organizations Domain

**Route Files:** 12 files

##### Business Intelligence Routes (`organizations/routes/business-intelligence-routes.js`)

| Endpoint | Method | Description | Auth |
|----------|--------|-------------|------|
| `/organizations/business-intelligence/analyze` | POST | Analyze business intelligence | Permission: organizations:update |
| `/organizations/business-intelligence` | GET | Get business intelligence | Permission: organizations:view |
| `/organizations/business-intelligence/hours` | GET | Get business hours | Permission: organizations:view |
| `/organizations/business-intelligence/refresh-agents` | POST | Refresh agent context | Permission: ai_agents:update |
| `/organizations/business-intelligence/context/:agent_id` | GET | Get agent context | Permission: ai_agents:view |

##### Developer Routes (`organizations/routes/developer-routes.js`)

| Endpoint | Method | Description | Auth |
|----------|--------|-------------|------|
| `/organizations/developer/features/:orgId/overrides` | GET | Get feature overrides | Developer Access |
| `/organizations/developer/features/:orgId/available` | GET | Get available features | Developer Access |
| `/organizations/developer/features/:orgId/:featureKey` | PATCH | Toggle feature | Developer Access |
| `/organizations/developer/features/:orgId/:featureKey` | DELETE | Remove feature override | Developer Access |
| `/organizations/developer/features/:orgId/overrides/all` | DELETE | Clear all overrides | Developer Access |
| `/organizations/developer/features/:orgId/audit` | GET | Get feature audit log | Developer Access |

##### Industry Template Routes (`organizations/routes/industry-template-routes.js`)

| Endpoint | Method | Description | Auth |
|----------|--------|-------------|------|
| `/organizations/industry-templates` | GET | List industry templates | Auth |
| `/organizations/industry-templates/:id` | GET | Get template by ID | Auth |
| `/organizations/industry-templates/slug/:slug` | GET | Get template by slug | Auth |
| `/organizations/industry-templates` | POST | Create template | Master Admin |
| `/organizations/industry-templates/:id` | PUT | Update template | Master Admin |
| `/organizations/industry-templates/:id` | DELETE | Delete template | Master Admin |
| `/organizations/industry-templates/:id/apply/:organizationId` | POST | Apply template | Auth |
| `/organizations/industry-templates/meta/categories` | GET | Get template categories | Auth |

##### Organization Admin Routes (`organizations/routes/organization-admin-routes.js`)

| Endpoint | Method | Description | Auth |
|----------|--------|-------------|------|
| `/organizations/:organizationId/admins` | GET | List organization admins | Auth |
| `/organizations/:organizationId/admins` | POST | Add organization admin | Auth |
| `/organizations/:organizationId/admins/:adminId` | PUT | Update admin | Auth |
| `/organizations/:organizationId/admins/:adminId` | DELETE | Remove admin | Auth |
| `/organizations/:organizationId/admins/:userId/check` | GET | Check admin status | Auth |
| `/organizations/:organizationId/admins/permissions/:userId` | GET | Get admin permissions | Auth |
| `/organizations/:organizationId/admins/bulk` | POST | Bulk add admins | Master Admin |

##### Organization Approval Routes (`organizations/routes/organization-approval-routes.js`)

| Endpoint | Method | Description | Auth |
|----------|--------|-------------|------|
| `/organizations/approvals/pending` | GET | Get pending approvals | Auth |
| `/organizations/approvals/:requestId` | GET | Get approval request | Auth |
| `/organizations/approvals/:requestId/approve` | POST | Approve request | Auth |
| `/organizations/approvals/:requestId/reject` | POST | Reject request | Auth |
| `/organizations/approvals/:requestId/notes` | POST | Add notes | Auth |
| `/organizations/approvals/:requestId/priority` | PATCH | Update priority | Auth |
| `/organizations/approvals/:requestId/history` | GET | Get request history | Auth |
| `/organizations/approvals/bulk-approve` | POST | Bulk approve | Auth |
| `/organizations/approvals/metrics` | GET | Get approval metrics | Auth |
| `/organizations/:organizationId/approval-status` | GET | Get org approval status | Auth |

##### Organization Industry Admin Routes (`organizations/routes/organization-industry-admin-routes.js`)

| Endpoint | Method | Description | Auth |
|----------|--------|-------------|------|
| `/organizations/:orgId/industry` | PUT | Update industry | Auth |
| `/organizations/:orgId/industry-options` | GET | Get industry options | Auth |
| `/organizations/:orgId/industry/validate` | POST | Validate industry | Auth |
| `/organizations/industry-statistics` | GET | Get industry statistics | Auth |
| `/organizations/:orgId/industry/dependencies` | GET | Get industry dependencies | Auth |
| `/organizations/:orgId/industry/compatibility/:targetIndustry` | GET | Check compatibility | Auth |
| `/organizations/:orgId/industry/backup` | POST | Backup industry config | Auth |
| `/organizations/industries/templates` | GET | Get industry templates | Auth |

##### Organization Prompts Routes (`organizations/routes/organization-prompts.js`)

| Endpoint | Method | Description | Auth |
|----------|--------|-------------|------|
| `/organizations/prompts` | GET | List organization prompts | Auth |
| `/organizations/prompts` | POST | Create prompt | Auth |
| `/organizations/prompts/receptionist/active` | GET | Get active receptionist prompt | Auth |
| `/organizations/prompts/:promptId` | GET | Get prompt | Auth |
| `/organizations/prompts/:promptId` | PUT | Update prompt | Auth |

##### Organization Routes (`organizations/routes/organization-routes.js`)

| Endpoint | Method | Description | Auth |
|----------|--------|-------------|------|
| `/organizations` | POST | Create organization | Permission: organizations:create |
| `/organizations` | GET | List organizations | Permission: organizations:read |
| `/organizations/me` | GET | Get current organization | Auth |
| `/organizations/:orgId` | GET | Get organization by ID | Permission: organizations:read |
| `/organizations/:orgId` | PUT | Update organization | Permission: organizations:update |
| `/organizations/:orgId/set-lojiq-internal` | PUT | Set as lojiq internal | Master Admin |
| `/organizations/:orgId` | DELETE | Delete organization | Permission: organizations:delete |
| `/organizations/:orgId/members` | POST | Add member | Permission: organizations:manage_members |
| `/organizations/:orgId/members` | GET | List members | Permission: organizations:read_members |
| `/organizations/:orgId/members/:userId` | PUT | Update member | Permission: organizations:manage_members |
| `/organizations/:orgId/members/:userId` | DELETE | Remove member | Permission: organizations:manage_members |
| `/organizations/:orgId/features` | GET | Get org features | Auth |
| `/organizations/admin/all-with-roles` | GET | Get all orgs with roles | Master Admin |
| `/organizations/:id/deal-notification-settings` | GET | Get deal notification settings | Auth |
| `/organizations/:id/deal-notification-settings` | PATCH | Update deal notification settings | Auth |
| `/organizations/:id/provision-twilio` | POST | Provision Twilio subaccount | Master Admin |

##### Permission Routes (`organizations/routes/permission-routes.js`)

| Endpoint | Method | Description | Auth |
|----------|--------|-------------|------|
| `/organizations/permissions` | GET | List all permissions | Auth |
| `/organizations/permissions/categories` | GET | Get permission categories | Auth |
| `/organizations/permissions/category/:category` | GET | Get permissions by category | Auth |
| `/organizations/permissions/check` | POST | Check multiple permissions | Permission: permissions:check |
| `/organizations/permissions/check-single` | POST | Check single permission | Permission: permissions:check |
| `/organizations/permissions/evaluate` | POST | Evaluate permissions | Permission: permissions:check |
| `/organizations/permissions/users/:userId` | GET | Get user permissions | Permission: permissions:read |
| `/organizations/permissions/users/:userId/role` | GET | Get user role | Permission: permissions:read |
| `/organizations/permissions` | POST | Create permission | Permission: permissions:create |
| `/organizations/permissions/clear-cache` | POST | Clear permission cache | Permission: permissions:manage_cache |
| `/organizations/permissions/cache/stats` | GET | Get cache statistics | Permission: permissions:manage_cache |
| `/organizations/permissions/validate-name` | POST | Validate permission name | Permission: permissions:create |

##### Role Routes (`organizations/routes/role-routes.js`)

| Endpoint | Method | Description | Auth |
|----------|--------|-------------|------|
| `/organizations/roles` | GET | List roles | Permission: roles:read |
| `/organizations/roles/available-for-organization` | GET | Get available roles | Auth |
| `/organizations/roles/:id` | GET | Get role by ID | Permission: roles:read |
| `/organizations/roles` | POST | Create role | Permission: roles:create |
| `/organizations/roles/:id` | PUT | Update role | Permission: roles:update |
| `/organizations/roles/:id` | DELETE | Delete role | Permission: roles:delete |
| `/organizations/roles/:id/permissions` | POST | Add permissions | Permission: roles:manage_permissions |
| `/organizations/roles/:id/permissions/:permissionId` | DELETE | Remove permission | Permission: roles:manage_permissions |
| `/organizations/roles/:id/users` | POST | Assign user | Permission: roles:assign_users |
| `/organizations/roles/:id/users/:userId` | DELETE | Unassign user | Permission: roles:assign_users |
| `/organizations/roles/templates` | GET | Get role templates | Auth |
| `/organizations/roles/from-template` | POST | Create from template | Permission: roles:create |

##### Role Template Routes (`organizations/routes/role-template-routes.js`)

| Endpoint | Method | Description | Auth |
|----------|--------|-------------|------|
| `/organizations/role-templates` | GET | List role templates | Auth |
| `/organizations/role-templates/:templateId` | GET | Get template by ID | Auth |
| `/organizations/role-templates/:templateId/clone` | POST | Clone template | Auth |
| `/organizations/role-templates/custom` | POST | Create custom template | Auth |
| `/organizations/role-templates/roles/:roleId/permissions` | PUT | Update role permissions | Auth |
| `/organizations/role-templates/organizations/:organizationId/roles` | GET | Get org roles | Auth |
| `/organizations/role-templates/validate-slug` | POST | Validate slug | Auth |
| `/organizations/role-templates/organizations/:organizationId/analytics` | GET | Get role analytics | Auth |

##### User Profile Routes (`organizations/routes/user-profile-routes.js`)

| Endpoint | Method | Description | Auth |
|----------|--------|-------------|------|
| `/organizations/user/profile` | GET | Get user profile | Auth |
| `/organizations/user/profile` | PUT | Update user profile | Auth |
| `/organizations/user/change-password` | POST | Change password | Auth |
| `/organizations/user/notification-preferences` | GET | Get notification preferences | Auth |
| `/organizations/user/notification-preferences` | PUT | Update notification preferences | Auth |
| `/organizations/user/communication-preferences` | GET | Get communication preferences | Auth |
| `/organizations/user/communication-preferences` | PUT | Update communication preferences | Auth |

##### User Routes (`organizations/routes/user-routes.js`)

| Endpoint | Method | Description | Auth |
|----------|--------|-------------|------|
| `/organizations/users/create-with-organization` | POST | Create user with org | Master Admin |
| `/organizations/users` | POST | Create user | Permission: users:create |
| `/organizations/users` | GET | List users | Permission: users:read |
| `/organizations/users/me` | GET | Get current user | Auth |
| `/organizations/users/me/admin-status` | GET | Get admin status | Auth |
| `/organizations/users/:userId` | GET | Get user by ID | Permission: users:read |
| `/organizations/users/:userId/basic` | GET | Get basic user info | Permission: users:read |
| `/organizations/users/:userId/role` | PUT | Update user role | Auth |
| `/organizations/users/:userId/organization/:organizationId` | DELETE | Remove from org | Auth |
| `/organizations/users/:userId/permanent` | DELETE | Permanently delete user | Master Admin |
| `/organizations/users/organization/:organizationId/roles` | GET | Get org user roles | Permission: roles:read |
| `/organizations/users/:userId/organizations` | GET | Get user orgs | Permission: users:read |
| `/organizations/users/:userId` | PUT | Update user | Permission: users:update |
| `/organizations/users/:userId/admin-reset-password` | POST | Admin reset password | Master Admin |
| `/organizations/users/:userId/phone` | PUT | Update user phone | Master Admin |
| `/organizations/users/:userId` | DELETE | Delete user | Permission: users:delete |
| `/organizations/users/cleanup-orphaned` | POST | Cleanup orphaned users | Master Admin |
| `/organizations/users/admin/users` | GET | Admin list all users | Master Admin |

---

#### 4.27.15 Portal Domain

**Route Files:** 6 files

##### Portal Analytics Routes (`portal/routes/portal-analytics-routes.js`)

| Endpoint | Method | Description | Auth |
|----------|--------|-------------|------|
| `/portal/analytics/sales-funnel` | GET | Get sales funnel data | Auth |
| `/portal/analytics/mrr-trend` | GET | Get MRR trend data | Auth |
| `/portal/analytics/customer-acquisition` | GET | Get customer acquisition data | Auth |
| `/portal/analytics/kpis` | GET | Get KPI metrics | Auth |
| `/portal/analytics/health` | GET | Health check | Public |

##### Portal CRM Routes (`portal/routes/portal-crm-routes.js`)

| Endpoint | Method | Description | Auth |
|----------|--------|-------------|------|
| `/portal/crm/clients` | GET | List clients | Auth |
| `/portal/crm/clients/:id` | GET | Get client details | Auth |
| `/portal/crm/clients` | POST | Create client | Auth |
| `/portal/crm/clients/:id` | PUT | Update client | Auth |
| `/portal/crm/clients/:id` | PATCH | Partial update client | Auth |
| `/portal/crm/clients/:id` | DELETE | Delete client | Auth |
| `/portal/crm/metrics` | GET | Get CRM metrics | Auth |
| `/portal/crm/filter-options` | GET | Get filter options | Auth |
| `/portal/crm/clients/:id/audit` | GET | Get client audit trail | Auth |
| `/portal/crm/organizations` | GET | List organizations | Auth |
| `/portal/crm/organizations/:organizationId` | GET | Get organization | Auth |
| `/portal/crm/clients/:clientId/communications` | GET | Get communications | Auth |
| `/portal/crm/clients/:clientId/sms` | POST | Send SMS to client | Auth |
| `/portal/crm/clients/:clientId/call` | POST | Initiate call to client | Auth |

##### Portal Lead Routes (`portal/routes/portal-lead-routes.js`)

| Endpoint | Method | Description | Auth |
|----------|--------|-------------|------|
| `/portal/leads` | POST | Create lead | Permission: portal_leads:create |
| `/portal/leads` | GET | List leads | Permission: portal_leads:read |
| `/portal/leads/:leadId/stage` | PUT | Update lead stage | Permission: portal_leads:update |
| `/portal/leads/:leadId/notes` | PUT | Update lead notes | Permission: portal_leads:update |
| `/portal/leads/:leadId` | GET | Get lead details | Permission: portal_leads:read |

##### Portal SMS Routes (`portal/routes/portal-sms-routes.js`)

| Endpoint | Method | Description | Auth |
|----------|--------|-------------|------|
| `/portal/leads/:leadId/sms` | GET | Get lead SMS history | Permission: portal_leads:read |
| `/portal/leads/:leadId/sms` | POST | Send SMS to lead | Permission: portal_leads:update |

##### Portal Task Routes (`portal/routes/portal-task-routes.js`)

| Endpoint | Method | Description | Auth |
|----------|--------|-------------|------|
| `/portal/tasks` | GET | List tasks | Permission: portal_tasks:read |
| `/portal/tasks` | POST | Create task | Permission: portal_tasks:create |
| `/portal/tasks/:taskId` | PUT | Update task | Permission: portal_tasks:update |
| `/portal/tasks/:taskId` | GET | Get task details | Permission: portal_tasks:read |

##### Portal Template Routes (`portal/routes/portal-template-routes.js`)

| Endpoint | Method | Description | Auth |
|----------|--------|-------------|------|
| `/portal/sms-templates` | GET | List SMS templates | Permission: portal_leads:read |

---

#### 4.27.16 Prompts Domain

**Route Files:** 1 file

##### Prompt Preview Routes (`prompts/routes/prompt-preview-routes.js`)

| Endpoint | Method | Description | Auth |
|----------|--------|-------------|------|
| `/prompts/:agentId/preview` | POST | Preview compiled prompt | Auth |
| `/prompts/:agentId/injections` | GET | Get prompt injections | Auth |

---

#### 4.27.17 Sales Agent Domain

**Route Files:** 2 files

##### Sales Agent Admin Routes (`sales-agent/routes/sales-agent-admin-routes.js`)

| Endpoint | Method | Description | Auth |
|----------|--------|-------------|------|
| `/sales-agent/admin/leads` | GET | List captured leads | Auth |
| `/sales-agent/admin/leads/:leadId` | PATCH | Update lead | Auth |

##### Sales Agent Tool Routes (`sales-agent/routes/sales-agent-tool-routes.js`)

| Endpoint | Method | Description | Auth |
|----------|--------|-------------|------|
| `/sales-agent/tools/capture-lead` | POST | Capture lead via AI | Public |
| `/sales-agent/tools/create-support-ticket` | POST | Create support ticket via AI | Public |
| `/sales-agent/tools/send-sms-followup` | POST | Send SMS followup via AI | Public |

---

#### 4.27.18 Support Domain

**Route Files:** 2 files

##### Phone Support Routes (`support/routes/phone-support-routes.js`)

| Endpoint | Method | Description | Auth |
|----------|--------|-------------|------|
| `/support/phone/request-call` | POST | Request support callback | Auth |
| `/support/phone/twiml` | POST | Twilio TwiML webhook | Twilio Webhook |
| `/support/phone/status` | POST | Call status webhook | Twilio Webhook |
| `/support/phone/tools/notify-engineer` | POST | AI tool: notify engineer | Tool Request |
| `/support/phone/tools/pause-campaign` | POST | AI tool: pause campaign | Tool Request |
| `/support/phone/tools/resume-campaign` | POST | AI tool: resume campaign | Tool Request |
| `/support/phone/tools/create-ticket` | POST | AI tool: create ticket | Tool Request |
| `/support/phone/tools/lookup-info` | POST | AI tool: lookup info | Tool Request |

##### Support Routes (`support/routes/support-routes.js`)

| Endpoint | Method | Description | Auth |
|----------|--------|-------------|------|
| `/support/tickets` | POST | Create support ticket | Auth |
| `/support/tickets/stats` | GET | Get ticket statistics | Master Admin |
| `/support/tickets/:ticketId/assign` | PATCH | Assign ticket | Master Admin |
| `/support/tickets/bulk-update` | POST | Bulk update tickets | Master Admin |
| `/support/tickets/:ticketId/notes` | GET | Get ticket notes | Master Admin |
| `/support/tickets/:ticketId/notes` | POST | Add ticket note | Master Admin |
| `/support/canned-responses` | GET | List canned responses | Master Admin |
| `/support/canned-responses` | POST | Create canned response | Master Admin |
| `/support/canned-responses/:id` | DELETE | Delete canned response | Master Admin |
| `/support/staff` | GET | List support staff | Master Admin |
| `/support/tickets` | GET | List all tickets | Master Admin |
| `/support/tickets/active` | GET | Get user's active tickets | Auth |
| `/support/tickets/history` | GET | Get user's ticket history | Auth |
| `/support/tickets/:ticketId` | GET | Get ticket details | Master Admin |
| `/support/tickets/:ticketId` | PATCH | Update ticket | Master Admin |
| `/support/tickets/:ticketId/messages` | GET | Get ticket messages | Auth |
| `/support/tickets/:ticketId/close` | PUT | Close ticket | Auth |
| `/support/tickets/:ticketId/reopen` | PUT | Reopen ticket | Auth |
| `/support/tickets/:ticketId/mark-prompt-shown` | PUT | Mark prompt shown | Auth |
| `/support/tickets/:ticketId/messages` | POST | Add message to ticket | Auth |
| `/support/settings` | GET | Get support settings | Master Admin |
| `/support/settings` | PATCH | Update support settings | Master Admin |

---

#### 4.27.19 Telephony Domain

**Route Files:** 19 files

##### AI Scheduler Routes (`telephony/routes/ai-scheduler-routes.js`)

| Endpoint | Method | Description | Auth |
|----------|--------|-------------|------|
| `/telephony/ai-scheduler` | POST | Create AI schedule | Permission: ai_scheduler:create |
| `/telephony/ai-scheduler` | GET | List AI schedules | Permission: ai_scheduler:view |
| `/telephony/ai-scheduler/:id` | GET | Get schedule by ID | Permission: ai_scheduler:view |
| `/telephony/ai-scheduler/:id` | PUT | Update schedule | Permission: ai_scheduler:update |
| `/telephony/ai-scheduler/:id` | DELETE | Delete schedule | Permission: ai_scheduler:delete |

##### Appointment Routes (`telephony/routes/appointment-routes.js`)

| Endpoint | Method | Description | Auth |
|----------|--------|-------------|------|
| `/telephony/appointments/availability` | GET | Get availability | Auth |
| `/telephony/appointments` | GET | List appointments | Auth |
| `/telephony/appointments/:id` | GET | Get appointment | Auth |
| `/telephony/appointments` | POST | Create appointment | Auth |
| `/telephony/appointments/:id` | PUT | Update appointment | Auth |
| `/telephony/appointments/:id` | DELETE | Cancel appointment | Auth |
| `/telephony/appointments/rules` | GET | Get booking rules | Auth |
| `/telephony/appointments/rules` | POST | Create booking rule | Auth |
| `/telephony/appointments/rules/:id` | DELETE | Delete booking rule | Auth |
| `/telephony/appointments/ultravox/book` | POST | Book via AI tool | Optional Auth |
| `/telephony/appointments/ultravox/availability` | GET | Get availability for AI | Optional Auth |

##### Area Code Routes (`telephony/routes/area-code-routes.js`)

| Endpoint | Method | Description | Auth |
|----------|--------|-------------|------|
| `/telephony/area-codes/required-area-codes` | GET | Get required area codes | API Key |
| `/telephony/area-codes/required-area-codes` | POST | Add required area code | API Key |
| `/telephony/area-codes/required-area-codes/:areaCode` | PUT | Update area code | API Key |
| `/telephony/area-codes/required-area-codes/:areaCode` | DELETE | Remove area code | API Key |
| `/telephony/area-codes/coverage-report` | GET | Get coverage report | API Key |

##### Calendar Integration Routes (`telephony/routes/calendar-integration-routes.js`)

| Endpoint | Method | Description | Auth |
|----------|--------|-------------|------|
| `/telephony/calendar/status` | GET | Get integration status | Permission: ai_scheduler:view |
| `/telephony/calendar/check-conflicts` | POST | Check for conflicts | Permission: ai_scheduler:create |
| `/telephony/calendar/sync-ai-call` | POST | Sync AI scheduled call | Permission: ai_scheduler:update |
| `/telephony/calendar/platforms` | GET | List calendar platforms | Auth |
| `/telephony/calendar/auth/google` | GET | Google OAuth start | Auth |
| `/telephony/calendar/auth/microsoft` | GET | Microsoft OAuth start | Auth |
| `/telephony/calendar/auth/outlook` | GET | Outlook OAuth start | Auth |
| `/telephony/calendar/auth/calendly` | GET | Calendly OAuth start | Auth |
| `/telephony/calendar/callback/:platform` | POST | OAuth callback | Public |
| `/telephony/calendar/:platform` | DELETE | Disconnect calendar | Permission: ai_scheduler:update |
| `/telephony/calendar/events` | GET | Get calendar events | Permission: ai_scheduler:view |

##### Call History Routes (`telephony/routes/call-history-routes.js`)

| Endpoint | Method | Description | Auth |
|----------|--------|-------------|------|
| `/telephony/call-history` | GET | List call history | Auth |
| `/telephony/call-history/stats` | GET | Get call statistics | Auth |
| `/telephony/call-history/search` | GET | Search call history | Auth |
| `/telephony/call-history/export` | GET | Export call history | Auth |
| `/telephony/call-history/analytics/summary` | GET | Get analytics summary | Auth |
| `/telephony/call-history/bulk-recordings` | GET | Get bulk recordings | Auth |
| `/telephony/call-history/filters/options` | GET | Get filter options | Auth |
| `/telephony/call-history/:callId` | GET | Get call details | Auth |
| `/telephony/call-history/:callId/recording` | GET | Get call recording | Auth |
| `/telephony/call-history/:callId/transcript` | GET | Get call transcript | Auth |
| `/telephony/call-history/:callId/events` | GET | Get call events | Auth |

##### Call Recording Routes (`telephony/routes/call-recording-routes.js`)

| Endpoint | Method | Description | Auth |
|----------|--------|-------------|------|
| `/telephony/recordings/process` | POST | Process recording | Auth |
| `/telephony/recordings/:callId` | GET | Get recording by call ID | Auth |
| `/telephony/recordings` | GET | List recordings | Auth |
| `/telephony/recordings/receptionist/:receptionistId/settings` | PUT | Update recording settings | Auth |
| `/telephony/recordings/receptionist/:receptionistId/settings` | GET | Get recording settings | Auth |
| `/telephony/recordings/webhook/ultravox` | POST | Ultravox recording webhook | Public |

##### DID Routes (`telephony/routes/did-routes.js`)

| Endpoint | Method | Description | Auth |
|----------|--------|-------------|------|
| `/telephony/dids/list/:organization_id` | GET | List organization DIDs | Permission: dids:read |
| `/telephony/dids/coverage/:organization_id` | GET | Get DID coverage | Permission: dids:read |
| `/telephony/dids/area-codes/:organization_id` | GET | Get area codes | Permission: dids:read |
| `/telephony/dids/health` | GET | Health check | Public |

##### Phone Book Routes (`telephony/routes/phone-book-routes.js`)

| Endpoint | Method | Description | Auth |
|----------|--------|-------------|------|
| `/telephony/receptionists/:receptionistId/phone-book/categories` | GET | List categories | Auth |
| `/telephony/receptionists/:receptionistId/phone-book/categories` | POST | Create category | Auth |
| `/telephony/receptionists/:receptionistId/phone-book/categories/:categoryId` | PUT | Update category | Auth |
| `/telephony/receptionists/:receptionistId/phone-book/categories/:categoryId` | DELETE | Delete category | Auth |
| `/telephony/receptionists/:receptionistId/phone-book/entries` | GET | List entries | Auth |
| `/telephony/receptionists/:receptionistId/phone-book/entries` | POST | Create entry | Auth |
| `/telephony/receptionists/:receptionistId/phone-book/entries/:entryId` | PUT | Update entry | Auth |
| `/telephony/receptionists/:receptionistId/phone-book/entries/:entryId` | DELETE | Delete entry | Auth |
| `/telephony/receptionists/:receptionistId/phone-book/search` | GET | Search phone book | Auth |
| `/telephony/receptionists/:receptionistId/phone-book/emergency-contacts` | GET | Get emergency contacts | Auth |
| `/telephony/receptionists/:receptionistId/phone-book/department-contacts/:department` | GET | Get department contacts | Auth |
| `/telephony/receptionists/:receptionistId/phone-book/import` | POST | Import contacts | Auth |
| `/telephony/receptionists/:receptionistId/phone-book/export` | GET | Export contacts | Auth |
| `/telephony/receptionists/:receptionistId/phone-book/validate-import` | POST | Validate import | Auth |
| `/telephony/receptionists/:receptionistId/phone-book/analytics` | GET | Get phone book analytics | Auth |
| `/telephony/receptionists/:receptionistId/phone-book/popular-entries` | GET | Get popular entries | Auth |

##### Receptionist Routes (`telephony/routes/receptionist-routes.js`)

| Endpoint | Method | Description | Auth |
|----------|--------|-------------|------|
| `/telephony/receptionists` | GET | List receptionists | Auth |
| `/telephony/receptionists/voices` | GET | Get available voices | Auth |
| `/telephony/receptionists/default-prompt` | GET | Get default prompt | Auth |
| `/telephony/receptionists` | POST | Create receptionist | Auth |
| `/telephony/receptionists/:id` | GET | Get receptionist | Auth |
| `/telephony/receptionists/:id` | PUT | Update receptionist | Auth |
| `/telephony/receptionists/:id` | DELETE | Delete receptionist | Auth |
| `/telephony/receptionists/organization/:organizationId` | GET | Get org receptionists | Auth |
| `/telephony/receptionists/:id/call-config` | GET | Get call configuration | Auth |
| `/telephony/receptionists/:id/test-call` | POST | Initiate test call | Auth |
| `/telephony/receptionists/phone-numbers/available` | GET | Get available phone numbers | Auth |
| `/telephony/receptionists/:id/assign-phone` | POST | Assign phone number | Auth |
| `/telephony/receptionists/:id/unassign-phone` | DELETE | Unassign phone number | Auth |
| `/telephony/receptionists/:id/approve` | POST | Approve receptionist | Auth |
| `/telephony/receptionists/:id/request-changes` | POST | Request changes | Auth |

##### Receptionist Webhooks (`telephony/routes/receptionist-webhooks.js`)

| Endpoint | Method | Description | Auth |
|----------|--------|-------------|------|
| `/telephony/receptionist-webhooks/smart-transfer-response` | POST | Handle transfer response | Webhook Signature |
| `/telephony/receptionist-webhooks/call-event` | POST | Handle call events | Webhook Signature |
| `/telephony/receptionist-webhooks/health` | GET | Health check | Public |
| `/telephony/receptionist-webhooks/test` | POST | Test webhook | Auth |

##### Time-Based Routing Routes (`telephony/routes/time-based-routing-routes.js`)

| Endpoint | Method | Description | Auth |
|----------|--------|-------------|------|
| `/telephony/time-routing/schedules` | GET | List schedules | Auth |
| `/telephony/time-routing/schedules` | POST | Create schedule | Auth |
| `/telephony/time-routing/schedules/:id` | GET | Get schedule | Auth |
| `/telephony/time-routing/schedules/:id` | PUT | Update schedule | Auth |
| `/telephony/time-routing/schedules/:id` | DELETE | Delete schedule | Auth |
| `/telephony/time-routing/schedules/:id/validate` | POST | Validate schedule | Auth |
| `/telephony/time-routing/schedules/:scheduleId/periods` | GET | Get schedule periods | Auth |
| `/telephony/time-routing/schedules/:scheduleId/periods` | POST | Create period | Auth |
| `/telephony/time-routing/periods/:id` | GET | Get period | Auth |
| `/telephony/time-routing/periods/:id` | PUT | Update period | Auth |
| `/telephony/time-routing/periods/:id` | DELETE | Delete period | Auth |
| `/telephony/time-routing/schedule-templates` | GET | List templates | Auth |
| `/telephony/time-routing/schedules/from-template` | POST | Create from template | Auth |
| `/telephony/time-routing/schedule-templates` | POST | Create template | Auth |
| `/telephony/time-routing/schedule-templates/:id` | PUT | Update template | Auth |
| `/telephony/time-routing/schedule-templates/:id` | DELETE | Delete template | Auth |
| `/telephony/time-routing/schedule-exceptions` | GET | List exceptions | Auth |
| `/telephony/time-routing/schedule-exceptions` | POST | Create exception | Auth |
| `/telephony/time-routing/schedule-exceptions/:id` | PUT | Update exception | Auth |
| `/telephony/time-routing/schedule-exceptions/:id` | DELETE | Delete exception | Auth |
| `/telephony/time-routing/schedules/analytics` | GET | Get analytics | Auth |
| `/telephony/time-routing/schedules/preview` | POST | Preview schedule | Auth |
| `/telephony/time-routing/schedules/:id/usage` | GET | Get schedule usage | Auth |
| `/telephony/time-routing/schedules/bulk-operations` | POST | Bulk operations | Auth |
| `/telephony/time-routing/schedules/health` | GET | Health check | Auth |
| `/telephony/time-routing/schedules/cache-stats` | GET | Get cache stats | Auth |
| `/telephony/time-routing/schedules/clear-cache` | POST | Clear cache | Auth |

##### Transfer Recording Routes (`telephony/routes/transfer-recording-routes.js`)

| Endpoint | Method | Description | Auth |
|----------|--------|-------------|------|
| `/telephony/transfer-recording/transfer-recording-status` | POST | Recording status webhook | Public |
| `/telephony/transfer-recording/transfer-recording/:callSid` | GET | Get transfer recording | Public |

##### Ultravox Webhook Routes (`telephony/routes/ultravox-webhook-routes.js`)

| Endpoint | Method | Description | Auth |
|----------|--------|-------------|------|
| `/telephony/ultravox/webhooks/call-completion` | POST | Handle call completion | Ultravox Webhook |
| `/telephony/ultravox/webhooks/call-status` | POST | Handle call status | Ultravox Webhook |
| `/telephony/ultravox/webhooks/health` | GET | Health check | Public |

##### VIP Numbers Routes (`telephony/routes/vip-numbers.js`)

| Endpoint | Method | Description | Auth |
|----------|--------|-------------|------|
| `/telephony/vip-numbers/:organizationId/:receptionistConfigId` | GET | Get VIP numbers | Auth |
| `/telephony/vip-numbers` | POST | Create VIP number | Auth |
| `/telephony/vip-numbers/:id` | PUT | Update VIP number | Auth |
| `/telephony/vip-numbers/:id` | DELETE | Delete VIP number | Auth |
| `/telephony/vip-numbers/check/:organizationId/:receptionistConfigId/:phoneNumber` | GET | Check if VIP | Auth |

##### Voicemail Routes (`telephony/routes/voicemail-routes.js`)

| Endpoint | Method | Description | Auth |
|----------|--------|-------------|------|
| `/telephony/voicemail/settings` | GET | Get voicemail settings | Auth |
| `/telephony/voicemail/settings` | PATCH | Update voicemail settings | Auth |
| `/telephony/voicemail/summary` | GET | Get voicemail summary | Auth |
| `/telephony/voicemail/transfer` | POST | Transfer to voicemail | Auth |
| `/telephony/voicemail/webhook/recording` | POST | Recording webhook | Public |
| `/telephony/voicemail` | GET | List voicemails | Auth |
| `/telephony/voicemail/:id` | GET | Get voicemail | Auth |
| `/telephony/voicemail/:id/listened` | PATCH | Mark as listened | Auth |
| `/telephony/voicemail/:id` | DELETE | Delete voicemail | Auth |
| `/telephony/voicemail/:id/transcribe` | POST | Transcribe voicemail | Auth |
| `/telephony/voicemail/:id/audio` | GET | Get voicemail audio | Auth |

##### Voicemail TwiML Routes (`telephony/routes/voicemail-twiml-routes.js`)

| Endpoint | Method | Description | Auth |
|----------|--------|-------------|------|
| `/telephony/voicemail-twiml/greeting/:voicemailNumber` | POST | Play greeting TwiML | Twilio Webhook |
| `/telephony/voicemail-twiml/recording-complete` | POST | Recording complete callback | Twilio Webhook |
| `/telephony/voicemail-twiml/recording-status` | POST | Recording status callback | Twilio Webhook |
| `/telephony/voicemail-twiml/health` | GET | Health check | Public |

##### Warm Transfer Webhooks (`telephony/routes/warm-transfer-webhooks.js`)

| Endpoint | Method | Description | Auth |
|----------|--------|-------------|------|
| `/telephony/warm-transfer/conference-status` | POST | Conference status callback | Twilio Webhook |
| `/telephony/warm-transfer/rep-status` | POST | Rep call status callback | Twilio Webhook |
| `/telephony/warm-transfer/whisper-complete` | POST | Whisper complete callback | Twilio Webhook |
| `/telephony/warm-transfer/rep-answer-twiml` | POST | Rep answer TwiML | Twilio Webhook |
| `/telephony/warm-transfer/whisper-twiml` | POST | Whisper TwiML | Twilio Webhook |
| `/telephony/warm-transfer/status/:transferId` | GET | Get transfer status | Public |
| `/telephony/warm-transfer/whisper-ultravox-twiml` | POST | Ultravox whisper TwiML | Public |
| `/telephony/warm-transfer/confirmHandoff/:transferId?` | POST | Confirm handoff | Public |
| `/telephony/warm-transfer/declineTransfer` | POST | Decline transfer | Public |
| `/telephony/warm-transfer/whisper-call-status` | POST | Whisper call status | Public |
| `/telephony/warm-transfer/rep-answer-twiml-v2` | POST | Rep answer TwiML v2 | Public |
| `/telephony/warm-transfer/v2-agent-leg-twiml` | POST | V2 agent leg TwiML | Public |
| `/telephony/warm-transfer/v2-agent-leg-status` | POST | V2 agent leg status | Public |
| `/telephony/warm-transfer/confirmHandoffV2/:transferId?` | POST | Confirm handoff v2 | Public |

##### Zoom Routes (`telephony/routes/zoom-routes.js`)

| Endpoint | Method | Description | Auth |
|----------|--------|-------------|------|
| `/telephony/zoom/connect` | POST | Connect Zoom account | Auth |
| `/telephony/zoom/status` | GET | Get connection status | Auth |
| `/telephony/zoom/disconnect` | DELETE | Disconnect Zoom | Auth |
| `/telephony/zoom/callback` | POST | OAuth callback | Public |
| `/telephony/zoom/meetings` | GET | List meetings | Auth |
| `/telephony/zoom/meetings` | POST | Create meeting | Auth |
| `/telephony/zoom/meetings/:meetingId` | PUT | Update meeting | Auth |
| `/telephony/zoom/meetings/:meetingId` | DELETE | Delete meeting | Auth |
| `/telephony/zoom/availability` | GET | Get availability | Auth |
| `/telephony/zoom/analytics` | GET | Get analytics | Auth |

---

#### 4.27.20 Texting Domain

**Route Files:** 7 files

##### A2P Routes (`texting/routes/a2p-routes.js`)

| Endpoint | Method | Description | Auth |
|----------|--------|-------------|------|
| `/texting/a2p/register` | POST | Register A2P brand | Auth |
| `/texting/a2p/campaign` | POST | Create A2P campaign | Auth |
| `/texting/a2p/status` | GET | Get A2P registration status | Auth |
| `/texting/a2p/poll` | POST | Poll for status updates | Auth |
| `/texting/a2p/resubmit` | POST | Resubmit registration | Auth |
| `/texting/a2p/timeline` | GET | Get registration timeline | Auth |
| `/texting/a2p/reset` | DELETE | Reset A2P registration | Auth |
| `/texting/a2p/detect-existing-profile` | GET | Detect existing profile | Auth |
| `/texting/a2p/create-trust-product` | POST | Create trust product | Auth |

##### Analytics Routes (`texting/routes/analytics-routes.js`)

| Endpoint | Method | Description | Auth |
|----------|--------|-------------|------|
| `/texting/analytics` | GET | Get texting analytics | Auth |
| `/texting/analytics/summary` | GET | Get analytics summary | Auth |
| `/texting/analytics/trends` | GET | Get texting trends | Auth |
| `/texting/analytics/conversations` | GET | Get conversation analytics | Auth |

##### Conversation Routes (`texting/routes/conversation-routes.js`)

| Endpoint | Method | Description | Auth |
|----------|--------|-------------|------|
| `/texting/conversations` | GET | List conversations | Auth |
| `/texting/dnc` | GET | Get DNC list | Auth |
| `/texting/dnc/:phoneNumber` | DELETE | Remove from DNC list | Auth |
| `/texting/conversations/:id` | GET | Get conversation | Auth |
| `/texting/conversations/:id/messages` | GET | Get conversation messages | Auth |
| `/texting/conversations/:id/reply` | POST | Reply to conversation | Auth |
| `/texting/conversations/:id/dnc` | POST | Add to DNC list | Auth |
| `/texting/stats` | GET | Get texting statistics | Auth |
| `/texting/messages/send` | POST | Send SMS message | Auth |

##### Dispatch Routes (`texting/routes/dispatch-routes.js`)

| Endpoint | Method | Description | Auth |
|----------|--------|-------------|------|
| `/texting/dispatch/dashboard` | GET | Get dispatch dashboard | Auth + Org |
| `/texting/dispatch/configs` | GET | List dispatch configs | Auth + Org |
| `/texting/dispatch/configs/:id` | GET | Get dispatch config | Auth + Org |
| `/texting/dispatch/configs` | POST | Create dispatch config | Auth + Org |
| `/texting/dispatch/configs/:id` | PATCH | Update dispatch config | Auth + Org |
| `/texting/dispatch/configs/:id/pause` | POST | Pause dispatch | Auth + Org |
| `/texting/dispatch/configs/:id/resume` | POST | Resume dispatch | Auth + Org |
| `/texting/dispatch/queue/stats` | GET | Get queue statistics | Auth + Org |
| `/texting/dispatch/queue/messages` | GET | Get queued messages | Auth + Org |
| `/texting/dispatch/dids/utilization` | GET | Get DID utilization | Auth + Org |
| `/texting/dispatch/dids/calculate` | POST | Calculate DID requirements | Auth + Org |
| `/texting/dispatch/activity/heatmap` | GET | Get activity heatmap | Auth + Org |

##### Drip Campaign Routes (`texting/routes/drip-campaign-routes.js`)

| Endpoint | Method | Description | Auth |
|----------|--------|-------------|------|
| `/texting/drip-campaigns/enrollments/:enrollmentId/stop` | POST | Stop enrollment | Auth |
| `/texting/drip-campaigns` | POST | Create drip campaign | Auth |
| `/texting/drip-campaigns` | GET | List drip campaigns | Auth |
| `/texting/drip-campaigns/:campaignId` | GET | Get drip campaign | Auth |
| `/texting/drip-campaigns/:campaignId` | PATCH | Update drip campaign | Auth |
| `/texting/drip-campaigns/:campaignId/approve` | POST | Approve campaign | Auth |
| `/texting/drip-campaigns/:campaignId/reject` | POST | Reject campaign | Auth |
| `/texting/drip-campaigns/:campaignId/enroll` | POST | Enroll lead | Auth |
| `/texting/drip-campaigns/:campaignId/activate` | POST | Activate campaign | Auth |
| `/texting/drip-campaigns/:campaignId/pause` | POST | Pause campaign | Auth |
| `/texting/drip-campaigns/:campaignId/submit-for-approval` | POST | Submit for approval | Auth |
| `/texting/drip-campaigns/:campaignId/enrollments` | GET | Get enrollments | Auth |
| `/texting/drip-campaigns/:campaignId` | DELETE | Delete campaign | Auth |

##### Scheduled Campaign Routes (`texting/routes/scheduled-campaign-routes.js`)

| Endpoint | Method | Description | Auth |
|----------|--------|-------------|------|
| `/texting/scheduled-campaigns` | GET | List scheduled campaigns | Auth |
| `/texting/scheduled-campaigns/import/voice-campaigns` | GET | Get voice campaigns for import | Auth |
| `/texting/scheduled-campaigns/import/voice-campaigns/:voiceCampaignId/leads` | GET | Get voice campaign leads | Auth |
| `/texting/scheduled-campaigns/:id` | GET | Get scheduled campaign | Auth |
| `/texting/scheduled-campaigns` | POST | Create scheduled campaign | Auth |
| `/texting/scheduled-campaigns/:id` | PUT | Update scheduled campaign | Auth |
| `/texting/scheduled-campaigns/:id` | DELETE | Delete scheduled campaign | Auth |
| `/texting/scheduled-campaigns/:id/start` | POST | Start scheduled campaign | Auth |
| `/texting/scheduled-campaigns/:id/pause` | POST | Pause scheduled campaign | Auth |
| `/texting/scheduled-campaigns/:id/stats` | GET | Get campaign statistics | Auth |

##### Telnyx Webhook Routes (`texting/routes/telnyx-webhook-routes.js`)

| Endpoint | Method | Description | Auth |
|----------|--------|-------------|------|
| `/texting/telnyx/inbound` | POST | Inbound SMS webhook | Telnyx Webhook |
| `/texting/telnyx/status` | POST | SMS status webhook | Telnyx Webhook |

---

#### 4.27.21 Utilities Domain

**Route Files:** 1 file

##### Utility Tool Routes (`utilities/routes/utility-tool-routes.js`)

| Endpoint | Method | Description | Auth |
|----------|--------|-------------|------|
| `/utilities/tools/*` | * | Various AI utility tools | Varies |

---

#### 4.27.22 Summary Statistics

| Domain | Route Files | Estimated Endpoints |
|--------|-------------|---------------------|
| Admin | 17 | ~180 |
| Agents | 3 | ~8 |
| Analytics | 3 | ~22 |
| Auth | 2 | ~16 |
| Billing | 7 | ~85 |
| Campaigns | 4 | ~50 |
| Document Collection | 5 | ~18 |
| Employees | 1 | ~13 |
| Integrations | 7 | ~40 |
| Legal | 1 | ~10 |
| Notifications | 2 | ~13 |
| Onboarding | 1 | ~6 |
| Orchestration | 3 | ~9 |
| Organizations | 12 | ~100 |
| Portal | 6 | ~25 |
| Prompts | 1 | ~2 |
| Sales Agent | 2 | ~5 |
| Support | 2 | ~30 |
| Telephony | 19 | ~170 |
| Texting | 7 | ~55 |
| Utilities | 1 | ~5 |
| **Total** | **113** | **~862** |

---

### 4.28 Chatbot System

The Chatbot System provides AI-powered conversational interfaces for lead collection and escalation rule generation. Located in `back-end/ClearVoice-Backend-Server/chatbot/`, the system implements a modular architecture with factory patterns, streaming responses, and tool execution capabilities.

**Directory Structure:**
```
chatbot/
├── services/          # Core chatbot services (14 files)
├── routes/            # HTTP API routes (2 files)
├── websocket-handlers/ # Real-time WebSocket handlers (1 file)
└── migrations/        # Database migrations
```

---

#### 4.28.1 Core Services

| Service | File | Description |
|---------|------|-------------|
| **ChatbotFactory** | `services/ChatbotFactory.js` | Factory pattern for creating and managing chatbot types. Registers built-in types (`lead_collection`, `escalation_phrase_generator`) with custom prompts, tools, and configurations. Supports dynamic tool executor loading. |
| **OpenRouterService** | `services/OpenRouterService.js` | OpenRouter API integration for LLM completions. Handles streaming chat responses, abort signal support, token tracking, and error categorization. Supports multiple models (Claude, GPT, Gemini). |
| **ChatSessionService** | `services/ChatSessionService.js` | Session lifecycle management including creation, retrieval, and cleanup. Handles message CRUD operations, conversation branching, rate limiting, and token usage tracking. Includes in-memory caching for performance. |
| **ToolExecutor** | `services/ToolExecutor.js` | Generic tool registry and execution engine. Manages built-in tools for lead collection workflows. |
| **EscalationToolExecutor** | `services/EscalationToolExecutor.js` | Specialized tool executor for escalation phrase generation. Handles rule creation, validation, and persistence to receptionist configurations. |
| **MemoryService** | `services/MemoryService.js` | Short-term and long-term memory management. Generates embeddings for semantic search, caches session memories, and extracts key information via LLM. |
| **MetricsService** | `services/MetricsService.js` | Chat analytics and metrics tracking. Records response times, token usage, tool calls, and conversation patterns. |
| **SecurityService** | `services/SecurityService.js` | Chat security layer including input sanitization, rate limiting, content filtering, and abuse detection. |
| **RichContentService** | `services/RichContentService.js` | Rich content handling for interactive elements, cards, buttons, and formatted responses. |
| **ExtensibilityService** | `services/ExtensibilityService.js` | Plugin and extension framework for custom chatbot behaviors and third-party integrations. |
| **ErrorTaxonomyService** | `services/ErrorTaxonomyService.js` | Error classification and handling. Categorizes errors for appropriate user messaging and recovery strategies. |

---

#### 4.28.2 Tool Registry

##### Lead Collection Tools (ToolExecutor.js)

| Tool | Description | Parameters |
|------|-------------|------------|
| `validate_email` | Validates email format for lead collection | `email` (string) |
| `lookup_company` | Looks up company information by name or domain | `query` (string) |
| `create_account` | Submits lead information to customer success portal | `email`, `name`, `company`, `phone`, `industry`, `callType`, `challenges`, `notes` |
| `get_user_info` | Retrieves user profile and organization details | `userId` (optional) |
| `schedule_callback` | Schedules a callback request | `name`, `phone`, `preferredTime`, `notes` |
| `search_knowledge_base` | Searches product documentation and FAQs | `query`, `category` (optional) |

##### Escalation Tools (EscalationToolExecutor.js)

| Tool | Description | Parameters |
|------|-------------|------------|
| `generate_escalation_rules` | Generates structured escalation rules from natural language | `scenario_description`, `industry_context`, `urgency_level` (1-10), `current_handling`, `desired_outcome`, `examples[]` |
| `validate_escalation_rules` | Validates escalation rules for conflicts and completeness | `rules[]`, `receptionist_id` |
| `save_escalation_rules` | Persists escalation rules to receptionist configuration | `receptionist_id`, `rules[]`, `append` (boolean) |
| `finalize_escalation_summary` | Generates summary of created escalation rules | `session_id`, `include_examples` (boolean) |

---

#### 4.28.3 System Prompts

| Prompt | File | Purpose |
|--------|------|---------|
| **Lead Collection Prompt** | `services/LeadCollectionPrompt.js` | System prompt for website chatbot. Guides conversation to collect lead information (name, email, company, industry, use case) while providing product information. |
| **Escalation Phrase Prompt** | `services/EscalationPhrasePrompt.js` | System prompt for escalation rule generator. Helps users create smart escalation rules for AI receptionists through conversational discovery. Includes validation helpers and rule formatting utilities. |

---

#### 4.28.4 Chatbot Types

| Type | Name | Default Model | Tools | Use Case |
|------|------|---------------|-------|----------|
| `lead_collection` | Lead Collection Chatbot | `anthropic/claude-sonnet-4.5` | `create_account`, `lookup_company`, `search_knowledge_base`, `validate_email` | Public website lead capture |
| `escalation_phrase_generator` | Escalation Phrase Generator | `openai/gpt-5` | `generate_escalation_rules`, `validate_escalation_rules`, `save_escalation_rules` | Authenticated escalation rule creation |

---

#### 4.28.5 API Routes

**Base Path:** `/api/v1/chat`

##### Chat Routes (`routes/chat-routes.js`)

| Endpoint | Method | Description | Auth |
|----------|--------|-------------|------|
| `/sessions` | POST | Create a new chat session | Public (anonymous allowed) |
| `/sessions/:id` | GET | Get session details | Auth |
| `/sessions/:id/messages` | GET | Get session messages with pagination | Auth |
| `/sessions/:id/messages` | POST | Send a message to the session | Auth |
| `/sessions/:id` | DELETE | Delete/archive a session | Auth |
| `/tools` | GET | List available tools for current context | Auth |
| `/context-session` | POST | Create a context-aware session | Auth |
| `/sessions/:id/analytics` | GET | Get session analytics and metrics | Auth |

##### Modular Chat Routes (`routes/modular-chat-routes.js`)

| Endpoint | Method | Description | Auth |
|----------|--------|-------------|------|
| `/modular/types` | GET | List available chatbot types | Public |
| `/modular/types/:type` | GET | Get chatbot type configuration | Public |
| `/modular/sessions` | POST | Create session for specific chatbot type | Varies by type |
| `/modular/sessions/:id/message` | POST | Send message with type-specific handling | Varies by type |

---

#### 4.28.6 WebSocket Handlers

**Namespace:** `/chat`

##### Chat Handler (`websocket-handlers/chat-handler.js`)

Real-time WebSocket events for streaming chat interactions via Socket.IO.

| Event | Direction | Description |
|-------|-----------|-------------|
| `chat_message` | Client → Server | Send a chat message |
| `create_session` | Client → Server | Create a new chat session |
| `abort_message` | Client → Server | Abort current streaming response |
| `send_message` | Client → Server | Send message (alias) |
| `end_session` | Client → Server | End and close session |
| `regenerate_message` | Client → Server | Regenerate last assistant response |
| `edit_message` | Client → Server | Edit a previous message and regenerate |
| `create_branch` | Client → Server | Create conversation branch from message |
| `switch_branch` | Client → Server | Switch to different conversation branch |
| `load_memories` | Client → Server | Load user memories for context |
| `connected` | Server → Client | Connection established confirmation |
| `message_chunk` | Server → Client | Streaming response chunk |
| `message_complete` | Server → Client | Full response completed |
| `tool_call` | Server → Client | Tool execution notification |
| `tool_result` | Server → Client | Tool execution result |
| `error` | Server → Client | Error notification |
| `session_created` | Server → Client | Session creation confirmation |
| `message_aborted` | Server → Client | Message abort confirmation |

---

#### 4.28.7 Service Summary

| Category | Files | Description |
|----------|-------|-------------|
| Core Services | 11 | Factory, session, memory, security, metrics |
| Tool Executors | 2 | Generic and escalation-specific tools |
| System Prompts | 2 | Lead collection and escalation prompts |
| Routes | 2 | REST API endpoints |
| WebSocket Handlers | 1 | Real-time streaming |
| **Total** | **18** | Complete chatbot infrastructure |

---

## 5. Database Structure

**Total Tables: 233** | PostgreSQL (Supabase-hosted) | Row-Level Security Enabled

This section documents the complete database schema for lojiq AI, organized into 15 domain-specific subsections covering all 233 tables and 5 views.

---

### 5.1 Core Tables (~20 tables)

Foundation tables for multi-tenant organization structure, user management, and RBAC.

| Table | Purpose | Key Columns |
|-------|---------|-------------|
| `organizations` | Root tenant entity with billing and subscription info | id, name, status, subscription_plan, billing_email, stripe_customer_id, twilio_cps_limit, created_at |
| `users` | User accounts with authentication metadata | id, email, organization_id, full_name, phone, is_master_admin, last_login_at, created_at |
| `profiles` | Extended user profile data and preferences | id, user_id, avatar_url, bio, timezone, display_name, updated_at |
| `user_roles` | Many-to-many user-role assignments | id, user_id, role_id, organization_id, assigned_at, assigned_by |
| `roles` | Custom role definitions per organization | id, organization_id, name, description, is_system_role, permissions_json, created_at |
| `role_permissions` | Granular permissions assigned to roles | id, role_id, permission_name, resource_type, actions[], created_at |
| `user_permissions` | Direct user permission overrides | id, user_id, permission_name, resource_type, actions[], granted_at |
| `user_organizations` | User membership in multiple organizations | id, user_id, organization_id, status, invited_at, joined_at |
| `user_organization_roles` | Role assignments within specific organizations | id, user_id, organization_id, role_id, is_primary, assigned_at |
| `user_system_roles` | Platform-level system roles (master admin, support) | id, user_id, system_role, granted_at, granted_by |
| `user_sessions` | Active session tracking for security | id, user_id, session_token, ip_address, user_agent, expires_at, created_at |
| `user_preferences` | User-specific UI and workflow preferences | id, user_id, preference_key, preference_value, updated_at |
| `user_notification_preferences` | Per-user notification channel settings | id, user_id, notification_type, email_enabled, sms_enabled, in_app_enabled |
| `user_communication_preferences` | Contact and communication method preferences | id, user_id, preferred_contact_method, do_not_disturb, quiet_hours_start, quiet_hours_end |
| `master_admins` | Platform super-admin designations | id, user_id, access_level, permissions[], granted_at, granted_by |
| `features` | Feature flag definitions and metadata | id, feature_key, description, default_enabled, rollout_percentage, created_at |
| `industry_templates` | Pre-built agent/campaign templates by industry | id, industry_name, template_type, template_config, prompts, is_active, created_at |

---

### 5.2 Campaign Tables (~25 tables)

Outbound campaign management, lead tracking, and autodialer infrastructure.

| Table | Purpose | Key Columns |
|-------|---------|-------------|
| `campaigns` | Campaign definitions and configuration | id, organization_id, name, type, status, ai_agent_id, dial_rate, max_concurrent_calls, dialing_window_start, dialing_window_end, dialing_window_timezone, max_attempts, enable_amd, transfer_mode, scheduled_launch_date, auto_start_enabled, agent_tested, created_at |
| `leads` | Lead records with contact info and attempt tracking | id, campaign_id, organization_id, phone_number, first_name, last_name, email, company, status, campaign_attempts, last_campaign_attempt_at, is_suppressed, custom_fields, created_at |
| `calls` | Individual call records with outcomes | id, campaign_id, lead_id, organization_id, call_sid, from_number, to_number, status, direction, duration_seconds, call_connected, call_outcome, kpi_achieved, transfer_status, amd_result, ultravox_call_id, transcript, recording_url, started_at, ended_at |
| `campaign_dispositions` | Lead outcome classifications | id, campaign_id, disposition_code, disposition_name, description, is_final, triggers_callback, created_at |
| `campaign_agent_library` | AI agent templates linked to campaigns | id, campaign_id, agent_template_id, agent_name, system_prompt, voice_id, kpi_definitions[], is_active, created_at |
| `campaign_analytics` | Aggregated campaign performance metrics | id, campaign_id, date, total_calls, connected_calls, successful_calls, average_duration, conversion_rate, calculated_at |
| `campaign_allocations` | Resource allocation for campaigns | id, campaign_id, resource_type, allocated_count, used_count, allocation_period, created_at |
| `campaign_configs` | Extended campaign configuration settings | id, campaign_id, config_key, config_value, is_encrypted, updated_at |
| `campaign_deal_prompts` | AI prompts for deal detection during calls | id, campaign_id, prompt_template, detection_criteria, confidence_threshold, is_active, created_at |
| `campaign_dispatch_configs` | Call dispatch and routing configuration | id, campaign_id, dispatch_strategy, priority_rules, fallback_behavior, timezone_handling, created_at |
| `campaign_intake_sessions` | AI chatbot intake conversation sessions | id, organization_id, user_id, campaign_id, session_data, extracted_info, status, complete, created_at, updated_at |
| `campaign_launch_acknowledgements` | Pre-launch approval tracking | id, campaign_id, user_id, acknowledgement_type, acknowledged_at, ip_address |
| `autodialer_call_requests` | Priority call queue for interested leads | id, organization_id, campaign_id, lead_id, phone_number, priority, source, status, requested_at, processed_at |
| `potential_deals` | AI-detected sales opportunities from calls | id, organization_id, campaign_id, lead_id, lead_name, lead_phone, ai_confidence, deal_value, urgency, pain_points[], next_steps[], reasoning, transcript_excerpt, call_datetime, created_at |

---

### 5.3 Telephony Tables (~30 tables)

Phone number management, DID tracking, call routing, recordings, and voicemail.

| Table | Purpose | Key Columns |
|-------|---------|-------------|
| `phone_numbers` | Provisioned phone numbers with assignments | id, organization_id, phone_number, provider, type, status, assigned_agent_id, assigned_campaign_id, monthly_cost, capabilities[], purchased_at, released_at |
| `dids` | Direct Inward Dialing number inventory | id, organization_id, did_number, area_code, region, provider, status, voice_enabled, sms_enabled, mms_enabled, created_at |
| `did_daily_call_tracking` | Daily call volume per DID for rate limiting | id, did_id, date, inbound_calls, outbound_calls, total_minutes, last_call_at |
| `did_search_cache` | Cached DID availability searches | id, area_code, search_params, results[], cached_at, expires_at |
| `did_usage_records` | Detailed DID usage for billing | id, did_id, organization_id, usage_type, quantity, unit_cost, total_cost, usage_date, created_at |
| `did_utilization` | DID utilization metrics and thresholds | id, did_id, utilization_percent, peak_concurrent, average_daily_calls, calculated_at |
| `did_audit_logs` | DID lifecycle and assignment changes | id, did_id, action, old_value, new_value, performed_by, performed_at |
| `call_recordings` | Recording metadata, URLs, and storage paths | id, call_id, organization_id, recording_url, storage_path, duration_seconds, file_size_bytes, format, transcription_status, created_at |
| `call_transfers` | Transfer attempt tracking with outcomes | id, call_id, transfer_type, target_number, target_name, status, initiated_at, connected_at, ended_at, failure_reason |
| `call_transfer_events` | Granular transfer event timeline | id, transfer_id, event_type, event_data, timestamp |
| `call_events` | Real-time call lifecycle events | id, call_id, event_type, event_data, twilio_event, timestamp |
| `call_logs` | Comprehensive call history with analytics | id, call_id, organization_id, campaign_id, lead_id, direction, from_number, to_number, status, duration_seconds, transcript, sentiment_score, key_topics[], created_at |
| `call_activities` | Timestamped activities during calls | id, call_id, activity_type, activity_data, agent_action, timestamp |
| `call_status_updates` | Call status change history | id, call_id, old_status, new_status, reason, updated_at |
| `voicemails` | Voicemail box configurations | id, organization_id, agent_id, phone_number, greeting_url, transcription_enabled, notification_email, created_at |
| `voicemail_summary` | Aggregated voicemail statistics | id, voicemail_id, date, total_messages, unread_count, average_duration, calculated_at |
| `voicemail_messages` | Individual voicemail recordings | id, voicemail_id, caller_number, caller_name, recording_url, duration_seconds, transcription, is_read, received_at |
| `warm_transfer_logs` | Warm transfer orchestration tracking | id, call_id, transfer_type, whisper_content, target_number, target_name, status, whisper_duration_seconds, total_duration_seconds, failure_reason, created_at |
| `smart_transfer_logs` | AI-powered intelligent routing decisions | id, call_id, routing_decision, confidence_score, factors_considered[], selected_target, fallback_used, created_at |
| `test_calls` | Test call records for agent validation | id, organization_id, agent_id, campaign_id, test_type, call_sid, status, result, notes, tested_by, tested_at |
| `global_call_counters` | Platform-wide call volume tracking | id, counter_type, counter_value, period_start, period_end, updated_at |
| `carriers` | Telephony carrier configurations | id, carrier_name, carrier_type, api_endpoint, credentials_encrypted, rate_limits, is_active, created_at |
| `twilio_configs` | Twilio account and subaccount settings | id, organization_id, account_sid, auth_token_encrypted, subaccount_sid, twiml_app_sid, messaging_service_sid, cps_limit, created_at |

---

### 5.4 Billing Tables (~20 tables)

Subscription management, usage tracking, Stripe integration, and CPS billing.

| Table | Purpose | Key Columns |
|-------|---------|-------------|
| `subscriptions` | Stripe subscription records | id, organization_id, stripe_subscription_id, stripe_customer_id, plan_type, status, current_period_start, current_period_end, cancel_at_period_end, created_at |
| `subscription_plans` | Available subscription plan definitions | id, plan_name, stripe_price_id, base_price, included_minutes, included_sms, features[], is_active, created_at |
| `subscription_periods` | Billing period tracking | id, subscription_id, period_start, period_end, status, invoiced_at |
| `subscription_usage_records` | Usage within subscription periods | id, subscription_id, period_id, usage_type, quantity, unit_price, total_amount, recorded_at |
| `balance_transactions` | Account balance changes (AMOUNT IN DOLLARS) | id, organization_id, amount, type, description, reference_type, reference_id, metadata, stripe_transaction_id, created_at |
| `billing_events` | Billing lifecycle events | id, organization_id, event_type, event_data, stripe_event_id, processed_at, created_at |
| `billing_periods` | Organization billing cycle tracking | id, organization_id, period_start, period_end, status, total_charges, total_credits, net_amount, closed_at |
| `billing_transactions` | Detailed billing line items | id, billing_period_id, transaction_type, description, quantity, unit_price, total_amount, created_at |
| `payment_methods` | Stored payment methods | id, organization_id, stripe_payment_method_id, type, last_four, exp_month, exp_year, is_default, created_at |
| `stripe_payments` | Stripe payment records | id, organization_id, stripe_payment_intent_id, amount, currency, status, failure_reason, created_at |
| `stripe_auto_recharge_settings` | Automatic balance recharge configuration | id, organization_id, is_enabled, threshold_amount, recharge_amount, payment_method_id, last_recharge_at, created_at |
| `auto_billing_attempts` | Automatic billing attempt history | id, organization_id, attempt_type, amount, status, failure_reason, stripe_response, attempted_at |
| `cps_allocations` | CPS (calls per second) tier allocations | id, organization_id, cps_limit, tier_name, monthly_fee, effective_date, expires_at, created_at |
| `cps_billing_records` | CPS usage billing records | id, organization_id, billing_period_id, cps_tier, usage_minutes, overage_minutes, overage_charges, created_at |
| `cps_pricing_tiers` | CPS pricing tier definitions | id, tier_name, cps_limit, monthly_base_fee, per_minute_rate, overage_rate, is_active, created_at |
| `cps_audit_log` | CPS allocation changes and overrides | id, organization_id, action, old_value, new_value, reason, performed_by, performed_at |
| `phone_number_billing_events` | Phone number purchase/release billing | id, organization_id, phone_number, event_type, amount, proration_days, created_at |
| `promotional_codes` | Promotional/discount code definitions | id, code, description, discount_type, discount_value, max_uses, valid_from, valid_until, is_active, created_at |
| `promotional_code_redemptions` | Promo code usage tracking | id, promotional_code_id, organization_id, redeemed_by, discount_applied, redeemed_at |
| `usage_records` | Granular usage tracking for billing | id, organization_id, usage_type, resource_id, quantity, unit, recorded_at, billed_at |

---

### 5.5 AI Agent Tables (~25 tables)

AI agent configuration, conversation memory, phone book, and agent lifecycle management.

| Table | Purpose | Key Columns |
|-------|---------|-------------|
| `ai_agents` | Core agent configurations | id, organization_id, agent_name, agent_type, voice_persona, voice_id, system_prompt, configuration_status, personality_traits, language, max_call_duration, is_active, created_at, updated_at |
| `ai_agent_updates` | Agent version and update history | id, agent_id, update_type, old_config, new_config, updated_by, reason, created_at |
| `receptionist_configs` | Inbound receptionist-specific settings | id, agent_id, organization_id, phone_number, business_hours, voicemail_enabled, voicemail_greeting_url, transfer_settings, greeting_prompt, after_hours_behavior, created_at |
| `agent_intake_sessions` | Agent setup intake conversations | id, organization_id, agent_id, user_id, intake_type, session_data, extracted_config, status, created_at, completed_at |
| `agent_change_requests` | Customer-requested agent modifications | id, organization_id, agent_id, requested_by, request_type, request_details, priority, status, assigned_to, created_at, resolved_at |
| `agent_conversation_events` | Real-time conversation event stream | id, conversation_id, event_type, event_data, speaker, timestamp |
| `agent_conversation_memory` | Persistent conversation context | id, organization_id, agent_id, caller_phone, memory_type, memory_content, confidence, source_call_id, created_at, expires_at |
| `agent_conversations` | Conversation session records | id, agent_id, organization_id, caller_phone, call_id, started_at, ended_at, turn_count, summary, sentiment_overall |
| `agent_guardrails` | Safety and compliance guardrails | id, agent_id, guardrail_type, trigger_conditions, action, message, is_active, created_at |
| `agent_memory_events` | Memory creation/update events | id, memory_id, event_type, old_content, new_content, trigger_source, created_at |
| `agent_oversight_approvals` | Human oversight approval tracking | id, agent_id, action_type, requires_approval, approved_by, approval_status, approved_at |
| `contact_memory_profiles` | Caller profile memory aggregation | id, organization_id, caller_phone, caller_name, company, role, preferences, interaction_count, first_contact_at, last_contact_at |
| `phone_book_entries` | Transfer target directory entries | id, organization_id, receptionist_id, name, phone_number, extension, department, category_id, availability_schedule, priority, is_active, created_at |
| `phone_book_categories` | Phone book categorization | id, organization_id, name, description, color, icon, sort_order, created_at |
| `phone_book_usage_logs` | Transfer target usage analytics | id, phone_book_entry_id, call_id, transfer_result, duration_seconds, used_at |
| `escalation_phrase_processing_logs` | Escalation trigger phrase detection | id, call_id, agent_id, detected_phrase, confidence, action_taken, processed_at |
| `default_prompts` | System default prompt templates | id, prompt_type, prompt_category, prompt_content, variables[], is_active, version, created_at |
| `voices` | Available voice configurations | id, voice_name, voice_id, provider, gender, language, accent, sample_url, is_active, created_at |

---

### 5.6 Messaging/SMS Tables (~25 tables)

SMS messaging, drip campaigns, AI journeys, and texting infrastructure.

| Table | Purpose | Key Columns |
|-------|---------|-------------|
| `sms_messages` | Individual SMS message records | id, organization_id, from_number, to_number, body, direction, status, segments, provider, provider_message_id, cost, sent_at, delivered_at, created_at |
| `sms_conversations` | SMS conversation threads | id, organization_id, phone_number, lead_id, last_message_at, message_count, is_read, status, created_at |
| `sms_scheduled_campaigns` | Scheduled SMS campaign definitions | id, organization_id, campaign_name, message_template, scheduled_for, status, target_count, sent_count, created_at |
| `sms_scheduled_leads` | Leads targeted for scheduled campaigns | id, scheduled_campaign_id, lead_id, phone_number, status, scheduled_at, sent_at |
| `sms_ai_journeys` | AI-powered SMS journey definitions | id, organization_id, journey_name, journey_config, trigger_conditions, intent_mappings, is_active, created_at |
| `sms_ai_journey_enrollments` | Lead enrollments in AI journeys | id, journey_id, lead_id, phone_number, current_step, status, enrolled_at, last_interaction_at, completed_at |
| `drip_campaigns` | SMS drip campaign definitions | id, organization_id, name, description, steps_count, trigger_event, is_active, created_at |
| `texting_drip_campaigns` | Texting module drip campaign configs | id, organization_id, campaign_name, initial_message, followup_delay, max_messages, opt_out_keywords[], is_active, created_at |
| `texting_drip_steps` | Individual drip campaign steps | id, drip_campaign_id, step_number, delay_minutes, message_template, conditions, created_at |
| `texting_drip_enrollments` | Lead enrollments in drip campaigns | id, drip_campaign_id, lead_id, phone_number, current_step, status, enrolled_at, next_step_at, completed_at |
| `texting_messages` | Texting module message records | id, organization_id, conversation_id, from_number, to_number, body, direction, status, sent_at, created_at |
| `texting_message_queue` | Outbound message queue | id, organization_id, to_number, from_number, body, priority, scheduled_for, status, attempts, last_attempt_at, created_at |
| `texting_conversations` | Texting module conversation threads | id, organization_id, contact_phone, agent_phone, lead_id, status, last_activity_at, created_at |
| `texting_events` | Texting event stream | id, message_id, event_type, event_data, provider_event, timestamp |
| `texting_call_followups` | Post-call SMS followup tracking | id, call_id, organization_id, lead_phone, message_sent, message_id, delay_minutes, sent_at, created_at |
| `texting_dnc` | Texting-specific do-not-contact list | id, organization_id, phone_number, reason, source, added_at |
| `dispatch_message_queue` | Multi-channel message dispatch queue | id, organization_id, channel, recipient, content, priority, status, scheduled_for, dispatched_at, created_at |
| `dispatch_activity_log` | Message dispatch activity tracking | id, queue_id, activity_type, result, error_message, timestamp |

---

### 5.7 Notification Tables (~15 tables)

User notifications, alerts, SLA monitoring, and broadcast messaging.

| Table | Purpose | Key Columns |
|-------|---------|-------------|
| `notifications` | User notification records | id, user_id, organization_id, notification_type, title, message, data, is_read, read_at, created_at |
| `notification_types` | Notification type definitions | id, type_key, display_name, description, default_channels[], icon, created_at |
| `notification_preferences` | Per-user notification settings | id, user_id, notification_type, channel, is_enabled, updated_at |
| `notification_settings` | Organization notification configuration | id, organization_id, setting_key, setting_value, updated_at |
| `notification_recipients` | Notification delivery recipients | id, notification_id, recipient_type, recipient_id, channel, status, delivered_at |
| `notification_alert_log` | Alert delivery tracking | id, notification_id, alert_type, recipient, channel, status, sent_at, delivered_at, failed_reason |
| `notification_failures` | Failed notification delivery log | id, notification_id, failure_reason, retry_count, last_retry_at, created_at |
| `staff_notifications` | Internal staff notification queue | id, staff_user_id, notification_type, subject, body, priority, is_read, created_at |
| `sms_notification_log` | SMS notification delivery log | id, organization_id, recipient_phone, message, status, provider_response, sent_at |
| `alert_logs` | System alert history | id, organization_id, alert_type, severity, message, context_data, acknowledged_by, acknowledged_at, created_at |
| `sla_alert_log` | SLA breach alert tracking | id, organization_id, item_type, item_id, sla_threshold_hours, breach_hours, alert_sent_to, sent_at |
| `broadcast_messages` | Platform-wide broadcast messages | id, sender_id, message_type, subject, body, target_audience, sent_count, sent_at, created_at |

---

### 5.8 Audit & Compliance Tables (~15 tables)

Audit logging, RBAC tracking, DNC management, and legal compliance.

| Table | Purpose | Key Columns |
|-------|---------|-------------|
| `audit_logs` | General activity audit trail | id, organization_id, user_id, action, resource_type, resource_id, old_value, new_value, ip_address, user_agent, created_at |
| `admin_audit_log` | Admin action audit trail | id, admin_user_id, action, target_type, target_id, details, ip_address, created_at |
| `rbac_audit_logs` | Role and permission change tracking | id, organization_id, actor_id, action, subject_type, subject_id, old_permissions, new_permissions, reason, created_at |
| `dnc_entries` | Organization-level do-not-call list | id, organization_id, phone_number, reason, source, added_by, added_at, expires_at |
| `do_not_call` | Global DNC registry | id, phone_number, source, reason, is_permanent, added_at |
| `legal_documents` | Terms, privacy policies, agreements | id, organization_id, document_type, title, content, version, effective_date, is_current, created_at |
| `user_legal_acceptances` | User agreement acceptances | id, user_id, document_id, accepted_at, ip_address, user_agent |
| `consent_records` | Communication consent tracking | id, organization_id, contact_phone, consent_type, granted, granted_at, revoked_at, source |
| `feature_override_audit` | Feature flag override tracking | id, organization_id, feature_key, override_value, set_by, reason, created_at, expires_at |
| `lojiq_client_audit_log` | Client-specific audit trail | id, client_id, action, details, performed_by, performed_at |

---

### 5.9 Integration Tables (~25 tables)

Third-party integrations: Salesforce, GoHighLevel, ViciDial, calendar, Zoom, and OAuth.

| Table | Purpose | Key Columns |
|-------|---------|-------------|
| `salesforce_credentials` | Salesforce OAuth credentials | id, organization_id, access_token_encrypted, refresh_token_encrypted, instance_url, token_type, expires_at, created_at |
| `salesforce_integrations` | Salesforce integration configuration | id, organization_id, credentials_id, sync_settings, field_mappings, is_active, last_sync_at, created_at |
| `salesforce_submissions` | Data submissions to Salesforce | id, organization_id, record_type, record_id, salesforce_id, status, error_message, submitted_at |
| `salesforce_retry_queue` | Failed Salesforce submission retry queue | id, submission_id, retry_count, next_retry_at, last_error, created_at |
| `gohighlevel_integrations` | GoHighLevel integration settings | id, organization_id, api_key_encrypted, location_id, sync_settings, field_mappings, is_active, created_at |
| `gohighlevel_webhook_log` | GHL webhook event log | id, integration_id, event_type, payload, status, processed_at, created_at |
| `vicidial_integrations` | ViciDial dialer integration | id, organization_id, server_url, api_credentials_encrypted, campaign_mappings, is_active, created_at |
| `vicidial_webhook_log` | ViciDial webhook event log | id, integration_id, event_type, payload, status, processed_at, created_at |
| `calendar_integrations` | External calendar OAuth connections | id, organization_id, platform, access_token_encrypted, refresh_token_encrypted, calendar_id, sync_enabled, last_sync_at, created_at |
| `calendar_events` | Synced calendar events | id, integration_id, external_event_id, title, description, start_time, end_time, attendees[], is_busy, synced_at, created_at |
| `calendar_conflicts` | Detected calendar conflicts | id, organization_id, event_id_1, event_id_2, conflict_type, resolution_status, detected_at |
| `zoom_credentials` | Zoom API credentials | id, organization_id, client_id, client_secret_encrypted, access_token_encrypted, refresh_token_encrypted, expires_at, created_at |
| `zoom_channels` | Zoom team chat channels | id, organization_id, channel_id, channel_name, channel_type, member_count, created_at |
| `zoom_transfer_logs` | Zoom meeting transfer tracking | id, call_id, zoom_meeting_id, transfer_type, status, meeting_url, started_at, ended_at |
| `zoom_api_analytics` | Zoom API usage analytics | id, organization_id, endpoint, method, status_code, response_time_ms, called_at |
| `zoom_rate_limits` | Zoom API rate limit tracking | id, organization_id, endpoint, limit_remaining, limit_reset_at, updated_at |
| `oauth_nonces` | OAuth security nonces | id, nonce, organization_id, user_id, provider, state, expires_at, consumed_at, created_at |

---

### 5.10 Support Tables (~10 tables)

Customer support ticketing, chat messages, and knowledge base.

| Table | Purpose | Key Columns |
|-------|---------|-------------|
| `support_tickets` | Support ticket records | id, organization_id, user_id, subject, description, category, priority, status, assigned_to, created_at, updated_at, resolved_at |
| `support_messages` | Ticket message history | id, ticket_id, sender_id, sender_type, message_content, attachments[], is_internal, created_at |
| `support_ticket_notes` | Internal staff notes on tickets | id, ticket_id, author_id, note_content, is_pinned, created_at |
| `support_phone_calls` | Support-related phone calls | id, ticket_id, call_sid, direction, from_number, to_number, duration_seconds, recording_url, created_at |
| `support_settings` | Support system configuration | id, organization_id, setting_key, setting_value, updated_at |
| `support_canned_responses` | Pre-written support responses | id, organization_id, title, category, response_content, shortcut, usage_count, created_at |

---

### 5.11 Scheduling Tables (~15 tables)

Appointment booking, business hours, availability rules, and routing decisions.

| Table | Purpose | Key Columns |
|-------|---------|-------------|
| `appointments` | Scheduled appointments | id, organization_id, agent_id, lead_id, title, description, start_time, end_time, timezone, status, attendee_name, attendee_phone, attendee_email, confirmation_sent, reminder_sent, created_at |
| `ai_scheduler` | AI scheduling agent configuration | id, organization_id, agent_id, scheduling_rules, buffer_minutes, max_daily_appointments, working_days[], is_active, created_at |
| `receptionist_schedules` | Receptionist work schedules | id, receptionist_id, day_of_week, start_time, end_time, is_active, created_at |
| `receptionist_availability_rules` | Custom availability rules | id, receptionist_id, rule_type, rule_config, priority, effective_from, effective_until, created_at |
| `schedule_templates` | Reusable schedule templates | id, organization_id, template_name, schedule_config, is_default, created_at |
| `schedule_time_periods` | Time period definitions in schedules | id, schedule_id, day_of_week, start_time, end_time, label, created_at |
| `schedule_exceptions` | One-time schedule overrides | id, schedule_id, exception_date, is_closed, custom_hours, reason, created_at |
| `business_hours` | Organization business hours | id, organization_id, day_of_week, open_time, close_time, is_closed, timezone, created_at |
| `business_holidays` | Organization holiday calendar | id, organization_id, holiday_name, holiday_date, is_closed, custom_hours, created_at |
| `routing_action_log` | Call routing action history | id, call_id, action_type, action_data, result, executed_at |
| `routing_decision_log` | Routing decision audit trail | id, call_id, decision_type, factors[], selected_route, confidence, alternatives[], decided_at |

---

### 5.12 Portal Tables (~10 tables)

Client success portal, lead management, and client CRM functionality.

| Table | Purpose | Key Columns |
|-------|---------|-------------|
| `portal_leads` | Portal-managed lead records | id, organization_id, lojiq_client_id, first_name, last_name, phone, email, company, source, status, assigned_to, custom_fields, created_at, updated_at |
| `portal_agent_configs` | Portal agent configurations | id, organization_id, agent_type, config_data, is_active, created_at |
| `portal_tasks` | Portal task management | id, organization_id, assigned_to, title, description, due_date, priority, status, related_lead_id, created_at, completed_at |
| `portal_sms_messages` | Portal SMS messaging | id, organization_id, lead_id, from_number, to_number, body, direction, status, sent_at, created_at |
| `portal_sms_templates` | Portal SMS templates | id, organization_id, template_name, template_body, variables[], usage_count, created_at |
| `lojiq_clients` | lojiq client/customer records | id, organization_id, client_name, contact_name, contact_email, contact_phone, status, notes, created_at, updated_at |

---

### 5.13 Prompt Engineering Tables (~10 tables)

Prompt engineer workforce management, shifts, and workflow tracking.

| Table | Purpose | Key Columns |
|-------|---------|-------------|
| `prompt_engineers` | Prompt engineer user records | id, user_id, skill_level, specializations[], max_workload, is_available, created_at |
| `prompt_engineer_shifts` | Engineer shift schedules | id, engineer_id, shift_date, start_time, end_time, status, break_minutes, created_at |
| `prompt_engineer_shift_audit` | Shift change audit trail | id, shift_id, action, old_value, new_value, changed_by, changed_at |
| `prompt_engineering_messages` | Engineer-client messaging | id, organization_id, engineer_id, message_type, subject, body, is_read, created_at |
| `prompt_engineering_settings` | Prompt engineering system settings | id, setting_key, setting_value, description, updated_at |
| `work_item_snoozes` | Snoozed work item tracking | id, work_item_type, work_item_id, snoozed_by, snooze_until, reason, created_at |
| `receptionist_workflow_audit` | Receptionist setup workflow audit | id, receptionist_id, workflow_step, status, completed_by, notes, completed_at |

---

### 5.14 Document Collection Tables (~10 tables)

Document collection workflows, templates, and submission tracking.

| Table | Purpose | Key Columns |
|-------|---------|-------------|
| `document_collection_configs` | Document collection configuration | id, organization_id, config_name, required_documents[], instructions, is_active, created_at |
| `document_collection_requests` | Document requests to contacts | id, organization_id, config_id, contact_phone, contact_email, status, requested_at, expires_at, completed_at |
| `document_collection_calls` | Calls related to document collection | id, request_id, call_id, call_purpose, outcome, notes, created_at |
| `document_collection_activity_log` | Document collection activity tracking | id, request_id, activity_type, activity_data, performed_by, performed_at |
| `document_templates` | Document template definitions | id, organization_id, template_name, template_type, content, variables[], is_active, created_at |
| `document_requests` | Individual document requests | id, collection_request_id, document_type, status, submitted_at, reviewed_at, reviewer_notes |
| `document_submissions` | Submitted document records | id, document_request_id, file_url, file_name, file_size, mime_type, uploaded_at |

---

### 5.15 Employee Tables (~5 tables)

AI employee management and task tracking.

| Table | Purpose | Key Columns |
|-------|---------|-------------|
| `ai_employees` | AI employee agent definitions | id, organization_id, employee_name, role, capabilities[], personality, system_prompt, is_active, created_at |
| `employee_roles` | AI employee role definitions | id, organization_id, role_name, role_description, permissions[], created_at |
| `employee_tasks` | Tasks assigned to AI employees | id, employee_id, task_type, task_description, priority, status, due_date, created_at, completed_at |
| `employee_task_actions` | Actions taken on employee tasks | id, task_id, action_type, action_data, result, executed_at |

---

### 5.16 Database Views (~5 views)

Pre-computed views for analytics and reporting.

| View | Purpose | Source Tables |
|------|---------|---------------|
| `v_enterprise_billing_summary` | Enterprise billing overview with aggregated metrics | organizations, subscriptions, balance_transactions, usage_records |
| `v_organization_call_usage` | Per-organization call usage statistics | organizations, calls, call_logs, did_usage_records |
| `v_organization_memberships` | User organization membership with roles | users, user_organizations, user_organization_roles, roles |

---

### 5.17 Schema Management

**Migration Files Location:** `database_migrations/`

**Important Rules:**
- All database modifications are FORBIDDEN via code
- Migrations must be provided as SQL scripts for manual execution in Supabase SQL Editor
- Only read operations are permitted via application code
- The `supabase-quick-query.sh` script can be used for database queries during development

### 5.18 Row-Level Security (RLS)

All tables enforce RLS policies for multi-tenant data isolation:

```sql
-- Example RLS policy pattern (applied to all organization-scoped tables)
CREATE POLICY "Users can only access their organization's data"
ON campaigns
FOR ALL
USING (organization_id = auth.jwt() ->> 'organization_id');

-- Master admin bypass pattern
CREATE POLICY "Master admins can access all data"
ON campaigns
FOR ALL
USING (
  EXISTS (
    SELECT 1 FROM users 
    WHERE users.id = auth.uid() 
    AND users.is_master_admin = true
  )
);
```

### 5.19 Key Entity Relationships

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                     PRIMARY ENTITY RELATIONSHIP DIAGRAM                      │
└─────────────────────────────────────────────────────────────────────────────┘

organizations (Tenant Root)
├── users (1:N)
│   ├── user_roles (1:N) ──► roles
│   ├── user_sessions (1:N)
│   └── user_preferences (1:N)
│
├── ai_agents (1:N)
│   ├── receptionist_configs (1:1)
│   ├── phone_book_entries (1:N)
│   └── agent_conversation_memory (1:N)
│
├── campaigns (1:N)
│   ├── leads (1:N)
│   │   └── calls (1:N)
│   │       ├── call_recordings (1:1)
│   │       ├── call_transfers (1:N)
│   │       └── call_events (1:N)
│   ├── campaign_dispositions (1:N)
│   └── potential_deals (1:N)
│
├── phone_numbers (1:N)
│   ├── did_usage_records (1:N)
│   └── voicemail_messages (1:N)
│
├── subscriptions (1:1)
│   ├── subscription_usage_records (1:N)
│   └── payment_methods (1:N)
│
├── balance_transactions (1:N)
│
├── calendar_integrations (1:N)
│   └── calendar_events (1:N)
│
├── support_tickets (1:N)
│   └── support_messages (1:N)
│
└── notifications (1:N)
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

The Salesforce integration provides comprehensive CRM connectivity with organization-scoped credentials, per-agent configuration, intelligent data routing, file attachments, and robust retry mechanisms.

**Service Architecture Overview:**

```
┌─────────────────────────────────────────────────────────────────────────────────┐
│                        Salesforce Integration Architecture                       │
├─────────────────────────────────────────────────────────────────────────────────┤
│                                                                                  │
│  ┌─────────────────────┐    ┌─────────────────────────┐                         │
│  │   AI Agent Call     │───▶│ SalesforceSubmission    │                         │
│  │   (Ultravox Tool)   │    │ Service                 │                         │
│  └─────────────────────┘    └───────────┬─────────────┘                         │
│                                         │                                        │
│                                         ▼                                        │
│  ┌─────────────────────┐    ┌─────────────────────────┐                         │
│  │ SalesforceIntegra-  │◀───│ Field Mapping +         │                         │
│  │ tionsService        │    │ Transform               │                         │
│  │ (Per-Agent Config)  │    └───────────┬─────────────┘                         │
│  └─────────────────────┘                │                                        │
│                                         ▼                                        │
│  ┌─────────────────────┐    ┌─────────────────────────┐                         │
│  │ SalesforceCreden-   │───▶│ SalesforceApiService    │                         │
│  │ tialsService        │    │ (REST API Operations)   │                         │
│  │ (OAuth + Encryption)│    └───────────┬─────────────┘                         │
│  └─────────────────────┘                │                                        │
│                                         ▼                                        │
│  ┌─────────────────────┐    ┌─────────────────────────┐    ┌──────────────────┐ │
│  │ SalesforceSubmis-   │───▶│ salesforce_submissions  │───▶│ SalesforceRetry- │ │
│  │ sionsService        │    │ (Audit Log)             │    │ Processor        │ │
│  │ (Tracking + Stats)  │    └───────────┬─────────────┘    └──────────────────┘ │
│  └─────────────────────┘                │                                        │
│                                         ▼                                        │
│  ┌─────────────────────┐    ┌─────────────────────────┐                         │
│  │ SalesforceFile-     │───▶│ SalesforceRecording-    │                         │
│  │ Service             │    │ AttachmentService       │                         │
│  │ (ContentVersion API)│    │ (Call Recording Upload) │                         │
│  └─────────────────────┘    └─────────────────────────┘                         │
│                                                                                  │
└─────────────────────────────────────────────────────────────────────────────────┘
```

---

##### 6.6.1 SalesforceApiService

**File:** `integrations/services/SalesforceApiService.js`

**Purpose:** Core service for all Salesforce REST API interactions with organization-aware credential handling.

**Key Methods:**

| Method | Parameters | Description |
|--------|------------|-------------|
| `makeRequest()` | organizationId, endpoint, options | Authenticated API request with auto-refresh |
| `createLead()` | organizationId, leadData | Create Lead record (requires LastName, Company) |
| `createCase()` | organizationId, caseData | Create Case record (requires Subject) |
| `createContact()` | organizationId, contactData | Create Contact record (requires LastName) |
| `createOpportunity()` | organizationId, opportunityData | Create Opportunity record |
| `createPersonAccount()` | organizationId, contactData | Create Person Account (for law firms) |
| `createCustomObject()` | organizationId, objectType, data | Create any custom sObject |
| `updateRecord()` | organizationId, objectType, recordId, data | Update existing record |
| `query()` | organizationId, soqlQuery | Execute SOQL query |
| `getAvailableObjects()` | organizationId | List sObjects for field mapping UI |
| `getObjectFields()` | organizationId, objectType | Describe fields for mapping UI |
| `submitIntakeData()` | organizationId, integrationConfig, intakeData | Hybrid routing (Lead or Opportunity) |

**API Version:** `v58.0`

**Hybrid Intake Routing (Law Firm Pattern):**

The `submitIntakeData()` method implements intelligent routing based on intake completeness:

```
┌─────────────────────────────────────────────────────────────────┐
│                    Intake Completeness Check                    │
├─────────────────────────────────────────────────────────────────┤
│  Required Fields for Complete Intake:                           │
│  • full_legal_name       • phone_number                         │
│  • email_address         • case_type                            │
│  • incident_date         • incident_summary                     │
│  • lead_source                                                  │
├─────────────────────────────────────────────────────────────────┤
│                                                                 │
│  ┌─────────────────┐                     ┌──────────────────┐   │
│  │ Missing Fields? │───── YES ──────────▶│ Create LEAD      │   │
│  │                 │                     │ (Partial Intake) │   │
│  └────────┬────────┘                     └──────────────────┘   │
│           │                                                     │
│           NO                                                    │
│           │                                                     │
│           ▼                                                     │
│  ┌─────────────────────────────────────────┐                    │
│  │ Create PERSON ACCOUNT + OPPORTUNITY     │                    │
│  │ (Complete Intake)                       │                    │
│  └─────────────────────────────────────────┘                    │
│                                                                 │
└─────────────────────────────────────────────────────────────────┘
```

**Error Handling:**
- 401 responses trigger automatic token refresh via `SalesforceCredentialsService.refreshAccessToken()`
- All errors logged with organizationId and endpoint context
- Returns `{ success: boolean, error?: string, data?: object }`

---

##### 6.6.2 SalesforceCredentialsService

**File:** `integrations/services/SalesforceCredentialsService.js`

**Purpose:** Manages organization-scoped Salesforce OAuth credentials with AES-256-GCM encryption.

**Security Features:**

| Feature | Implementation |
|---------|----------------|
| Encryption Algorithm | AES-256-GCM (authenticated encryption) |
| Key Derivation | SHA-256 hash of `SALESFORCE_ENCRYPTION_KEY` |
| IV Generation | Random 16 bytes per encryption |
| Storage Format | `iv:authTag:encryptedData` |
| Key Requirements | Minimum 32 characters, validated on startup |

**OAuth 2.0 Flow:**

```
┌────────────────────────────────────────────────────────────────────────────┐
│                      Salesforce OAuth 2.0 Web Server Flow                  │
├────────────────────────────────────────────────────────────────────────────┤
│                                                                            │
│  1. AUTHORIZATION                                                          │
│  ┌──────────┐     ┌──────────────────────────────────────────┐             │
│  │ User     │────▶│ Salesforce Authorization URL             │             │
│  │ Browser  │     │ {instance}/services/oauth2/authorize     │             │
│  └──────────┘     └──────────────────────────────────────────┘             │
│                                         │                                  │
│                                         ▼                                  │
│  2. CALLBACK (Authorization Code)                                          │
│  ┌──────────────────────────────────────────┐                              │
│  │ lojiq AI Backend receives code           │                              │
│  │ POST /services/oauth2/token              │                              │
│  │ • grant_type: authorization_code         │                              │
│  │ • client_id, client_secret               │                              │
│  └──────────────────────────────────────────┘                              │
│                                         │                                  │
│                                         ▼                                  │
│  3. TOKEN STORAGE                                                          │
│  ┌──────────────────────────────────────────┐                              │
│  │ saveCredentials()                        │                              │
│  │ • Encrypt: access_token, refresh_token   │                              │
│  │ • Encrypt: client_id, client_secret      │                              │
│  │ • Store: instance_url (plain text)       │                              │
│  │ • Calculate: token_expires_at            │                              │
│  └──────────────────────────────────────────┘                              │
│                                         │                                  │
│                                         ▼                                  │
│  4. TOKEN REFRESH (Automatic)                                              │
│  ┌──────────────────────────────────────────┐                              │
│  │ refreshAccessToken()                     │                              │
│  │ • POST {instance}/services/oauth2/token  │                              │
│  │ • grant_type: refresh_token              │                              │
│  │ • Triggered 5 minutes before expiration  │                              │
│  └──────────────────────────────────────────┘                              │
│                                                                            │
└────────────────────────────────────────────────────────────────────────────┘
```

**Key Methods:**

| Method | Description |
|--------|-------------|
| `saveCredentials()` | Upsert encrypted credentials for organization |
| `getCredentials()` | Retrieve and decrypt credentials |
| `updateAccessToken()` | Update token after refresh |
| `refreshAccessToken()` | OAuth refresh token flow |
| `testConnection()` | Verify Salesforce connectivity |
| `deleteCredentials()` | Remove credentials for organization |
| `getValidAccessToken()` | Get token, auto-refresh if expiring |
| `isTokenExpired()` | Check if token expires within 5 minutes |

**Database Table:** `salesforce_credentials`
```sql
salesforce_credentials: 
  id, organization_id, salesforce_instance_url,
  salesforce_client_id (encrypted), salesforce_client_secret (encrypted),
  salesforce_access_token (encrypted), salesforce_refresh_token (encrypted),
  token_expires_at, is_active, last_connection_test_at,
  last_connection_test_status, connection_error_message
```

---

##### 6.6.3 SalesforceIntegrationsService

**File:** `integrations/services/SalesforceIntegrationsService.js`

**Purpose:** Manages per-AI-agent Salesforce integration configurations, enabling different agents to submit to different Salesforce objects with custom field mappings.

**Key Methods:**

| Method | Description |
|--------|-------------|
| `createOrUpdateIntegration()` | Upsert integration config for an AI agent |
| `getIntegration()` | Get integration config by agent ID |
| `getOrganizationIntegrations()` | List all integrations for organization |
| `toggleIntegrationStatus()` | Enable/disable integration |
| `deleteIntegration()` | Remove integration |
| `updateFieldMappings()` | Update field mapping configuration |
| `isIntegrationEnabled()` | Check if agent has active integration |
| `getIntegrationStats()` | Get submission statistics for organization |

**Integration Configuration:**

```javascript
{
  organization_id: "uuid",
  ai_agent_id: "uuid",
  salesforce_object_type: "Lead" | "Account" | "Opportunity" | "Intake__c",
  field_mappings: {
    "caller_name": "LastName",
    "caller_phone": "Phone",
    "caller_email": "Email",
    "case_type": "Case_Type__c"
  },
  additional_fields: {
    "LeadSource": "AI Phone Call",
    "Status": "New"
  },
  is_active: true,
  enable_real_time_submission: true,
  enable_post_call_validation: true
}
```

**Statistics Aggregation:**
- Total integrations per organization
- Active vs inactive count
- Last 30-day submission stats (success/failed/pending)
- Success rate percentage

**Database Table:** `salesforce_integrations`

---

##### 6.6.4 SalesforceSubmissionService

**File:** `integrations/services/SalesforceSubmissionService.js`

**Purpose:** Handles intake data submission to Salesforce with field mapping transformation. Uses `jsforce` library for API connectivity.

**Submission Flow:**

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                        Intake Submission Pipeline                           │
├─────────────────────────────────────────────────────────────────────────────┤
│                                                                             │
│  1. ┌───────────────────────────────────────────────────┐                   │
│     │ Get Salesforce Credentials for Organization       │                   │
│     └───────────────────────────────────────────────────┘                   │
│                               │                                             │
│                               ▼                                             │
│  2. ┌───────────────────────────────────────────────────┐                   │
│     │ Get Integration Config for AI Agent               │                   │
│     │ • Object type, field mappings, additional fields  │                   │
│     └───────────────────────────────────────────────────┘                   │
│                               │                                             │
│                               ▼                                             │
│  3. ┌───────────────────────────────────────────────────┐                   │
│     │ Transform Intake Data                             │                   │
│     │ • Apply field mappings (intake → Salesforce)      │                   │
│     │ • Merge additional static fields                  │                   │
│     └───────────────────────────────────────────────────┘                   │
│                               │                                             │
│                               ▼                                             │
│  4. ┌───────────────────────────────────────────────────┐                   │
│     │ Create Submission Record (status: pending)        │                   │
│     └───────────────────────────────────────────────────┘                   │
│                               │                                             │
│                               ▼                                             │
│  5. ┌───────────────────────────────────────────────────┐                   │
│     │ Connect to Salesforce (jsforce)                   │                   │
│     │ • Auto-refresh expired tokens                     │                   │
│     └───────────────────────────────────────────────────┘                   │
│                               │                                             │
│                               ▼                                             │
│  6. ┌───────────────────────────────────────────────────┐                   │
│     │ Create Record by Object Type                      │                   │
│     │ • Account → createAccount()                       │                   │
│     │ • Lead → createLead()                             │                   │
│     │ • Intake__c → createCustomObject()                │                   │
│     └───────────────────────────────────────────────────┘                   │
│                               │                                             │
│                    ┌──────────┴──────────┐                                  │
│                    │                     │                                  │
│                SUCCESS                 FAILURE                              │
│                    │                     │                                  │
│                    ▼                     ▼                                  │
│        ┌──────────────────┐   ┌──────────────────────────┐                  │
│        │ Update Submission │   │ Mark Failed + Add to     │                  │
│        │ status: success   │   │ Retry Queue              │                  │
│        │ record_id: xxx    │   │ (1 minute initial delay) │                  │
│        └──────────────────┘   └──────────────────────────┘                  │
│                                                                             │
└─────────────────────────────────────────────────────────────────────────────┘
```

**Submission Types:**
- `real_time` - During call via Ultravox tool
- `post_call_qa` - After call with QA validation

**Token Refresh Pattern:**
- Detects `INVALID_SESSION_ID` error
- Calls OAuth refresh endpoint
- Retries with new access token

---

##### 6.6.5 SalesforceSubmissionsService

**File:** `integrations/services/SalesforceSubmissionsService.js`

**Purpose:** Manages Salesforce submission tracking, audit logs, and retry queue with pagination and filtering.

**Key Methods:**

| Method | Description |
|--------|-------------|
| `createSubmission()` | Create new submission record |
| `updateSubmissionStatus()` | Update status with additional data |
| `getSubmission()` | Get single submission by ID |
| `getCallSubmissions()` | Get all submissions for a call |
| `getOrganizationSubmissions()` | Paginated list with filters |
| `addToRetryQueue()` | Add failed submission to retry queue |
| `getPendingRetries()` | Get items ready for retry |
| `updateRetryQueue()` | Update retry queue item |
| `processRetry()` | Calculate next retry with backoff |
| `completeRetry()` | Mark retry as completed |
| `getSubmissionStats()` | Get statistics for organization |

**Submission Status Flow:**

```
pending → success
        → failed → retrying → success
                            → failed (max retries)
```

**Retry Queue with Exponential Backoff:**

| Retry Attempt | Backoff Time | Max |
|---------------|--------------|-----|
| 1 | 1 minute | - |
| 2 | 2 minutes | - |
| 3 | 4 minutes | - |
| 4 | 8 minutes | - |
| 5 | 16 minutes | - |
| 5+ | Dead letter queue | 1 hour max |

**Statistics Available:**
```javascript
{
  total: 150,
  byStatus: { success: 142, failed: 3, pending: 2, retrying: 3 },
  byType: { real_time: 140, post_call_qa: 8, manual_retry: 2 },
  successRate: 95
}
```

**Database Tables:** `salesforce_submissions`, `salesforce_retry_queue`

---

##### 6.6.6 SalesforceFileService

**File:** `integrations/services/SalesforceFileService.js`

**Purpose:** Handles file uploads to Salesforce using ContentVersion and ContentDocumentLink APIs for attaching call recordings.

**File Upload Flow:**

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                    Salesforce File Upload (Content API)                     │
├─────────────────────────────────────────────────────────────────────────────┤
│                                                                             │
│  STEP 1: Create ContentVersion                                              │
│  ┌───────────────────────────────────────────────────────────┐              │
│  │ POST /sobjects/ContentVersion                             │              │
│  │ {                                                         │              │
│  │   "Title": "call-recording-{callId}",                     │              │
│  │   "PathOnClient": "call-recording-{callId}.mp3",          │              │
│  │   "VersionData": "<base64_encoded_file>",                 │              │
│  │   "ContentLocation": "S"  // Stored in Salesforce         │              │
│  │ }                                                         │              │
│  └───────────────────────────────────────────────────────────┘              │
│                               │                                             │
│                               ▼                                             │
│  STEP 2: Query ContentDocumentId                                            │
│  ┌───────────────────────────────────────────────────────────┐              │
│  │ SELECT ContentDocumentId FROM ContentVersion              │              │
│  │ WHERE Id = '{contentVersionId}'                           │              │
│  └───────────────────────────────────────────────────────────┘              │
│                               │                                             │
│                               ▼                                             │
│  STEP 3: Create ContentDocumentLink                                         │
│  ┌───────────────────────────────────────────────────────────┐              │
│  │ POST /sobjects/ContentDocumentLink                        │              │
│  │ {                                                         │              │
│  │   "ContentDocumentId": "{id}",                            │              │
│  │   "LinkedEntityId": "{leadId|opportunityId}",             │              │
│  │   "ShareType": "V",        // Viewer permission           │              │
│  │   "Visibility": "AllUsers" // Visible to users with access│              │
│  │ }                                                         │              │
│  └───────────────────────────────────────────────────────────┘              │
│                                                                             │
└─────────────────────────────────────────────────────────────────────────────┘
```

**Key Methods:**

| Method | Description |
|--------|-------------|
| `uploadFileToRecord()` | Full orchestration: upload file + link to record |
| `createContentVersion()` | Upload file to Salesforce (returns ContentDocumentId) |
| `linkFileToRecord()` | Create ContentDocumentLink to attach file |
| `checkFileExists()` | Check for duplicate files on a record |

**Supported MIME Types:** `audio/mpeg`, `audio/wav`, `application/pdf`, etc.

---

##### 6.6.7 SalesforceRecordingAttachmentService

**File:** `integrations/services/SalesforceRecordingAttachmentService.js`

**Purpose:** Orchestrates the end-to-end process of downloading call recordings from Supabase Storage and attaching them to Salesforce records.

**Recording Attachment Flow:**

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                   Call Recording → Salesforce Attachment                    │
├─────────────────────────────────────────────────────────────────────────────┤
│                                                                             │
│  ┌─────────────────────┐                                                    │
│  │ 1. Get Recording    │                                                    │
│  │    Path/URL         │                                                    │
│  └──────────┬──────────┘                                                    │
│             │                                                               │
│             ▼                                                               │
│  ┌─────────────────────┐    ┌──────────────────────────────────────┐        │
│  │ 2. Try Supabase     │───▶│ Generate Fresh Signed URL (1hr TTL)  │        │
│  │    Storage First    │    └──────────────────────────────────────┘        │
│  └──────────┬──────────┘                                                    │
│             │                                                               │
│             │ Supabase fails?                                               │
│             ▼                                                               │
│  ┌─────────────────────┐                                                    │
│  │ 3. Fallback to      │                                                    │
│  │    Ultravox API     │                                                    │
│  └──────────┬──────────┘                                                    │
│             │                                                               │
│             ▼                                                               │
│  ┌─────────────────────┐                                                    │
│  │ 4. Download as      │                                                    │
│  │    Buffer           │                                                    │
│  └──────────┬──────────┘                                                    │
│             │                                                               │
│             ▼                                                               │
│  ┌─────────────────────┐    ┌──────────────────────────────────────┐        │
│  │ 5. Upload via       │───▶│ SalesforceFileService                │        │
│  │    File Service     │    │ • ContentVersion + ContentDocumentLink│        │
│  └──────────┬──────────┘    └──────────────────────────────────────┘        │
│             │                                                               │
│             ▼                                                               │
│  ┌─────────────────────┐                                                    │
│  │ 6. Update Submission│                                                    │
│  │    • recording_url  │                                                    │
│  │    • attached_at    │                                                    │
│  └─────────────────────┘                                                    │
│                                                                             │
└─────────────────────────────────────────────────────────────────────────────┘
```

**Key Methods:**

| Method | Description |
|--------|-------------|
| `attachRecordingToSalesforceRecord()` | Main orchestration function |
| `findSalesforceSubmission()` | Find submission by Ultravox call ID |
| `updateSubmissionRecordingSuccess()` | Record successful attachment |
| `updateSubmissionRecordingError()` | Record attachment failure |
| `processPendingRecordingAttachments()` | Batch process pending attachments |

**Batch Processing:**
- Finds submissions with `recording_attached_at = null`
- Processes up to 50 per batch
- Tracks succeeded/failed counts

---

##### 6.6.8 SalesforceRetryProcessor

**File:** `integrations/services/SalesforceRetryProcessor.js`

**Purpose:** Background processor that handles retry logic for failed Salesforce submissions and recording attachments with exponential backoff.

**Processor Configuration:**

| Setting | Value |
|---------|-------|
| Retry Interval | 5 minutes |
| Max Batch Size | 10 items per run |
| Max Retry Attempts | 5 |
| Backoff Formula | `5 × 2^retryCount` minutes |

**Retry Schedule:**

| Attempt | Delay After Failure |
|---------|---------------------|
| 1 | 5 minutes |
| 2 | 10 minutes |
| 3 | 20 minutes |
| 4 | 40 minutes |
| 5 | 80 minutes (final attempt) |

**Job Types:**

| Job Type | Handler Method |
|----------|----------------|
| `submission` | `processSalesforceSubmission()` |
| `recording_attachment` | `processRecordingAttachment()` |

**Retry Processing Flow:**

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                       Retry Processor (Every 5 Minutes)                     │
├─────────────────────────────────────────────────────────────────────────────┤
│                                                                             │
│  1. ┌───────────────────────────────────────────────────────────┐           │
│     │ Query salesforce_retry_queue                              │           │
│     │ WHERE next_retry_at <= NOW()                              │           │
│     │ AND retry_count < 5                                       │           │
│     │ ORDER BY next_retry_at ASC                                │           │
│     │ LIMIT 10                                                  │           │
│     └───────────────────────────────────────────────────────────┘           │
│                               │                                             │
│                               ▼                                             │
│  2. For each retry item:                                                    │
│     ┌───────────────────────────────────────────────────────────┐           │
│     │ Route by job_type:                                        │           │
│     │ • 'submission' → processSalesforceSubmission()            │           │
│     │ • 'recording_attachment' → processRecordingAttachment()   │           │
│     └───────────────────────────────────────────────────────────┘           │
│                               │                                             │
│                    ┌──────────┴──────────┐                                  │
│                    │                     │                                  │
│                SUCCESS                 FAILURE                              │
│                    │                     │                                  │
│                    ▼                     ▼                                  │
│        ┌──────────────────┐   ┌──────────────────────────────┐              │
│        │ removeFromQueue()│   │ retry_count < 5?             │              │
│        │ Update submission│   │ • YES: Schedule next retry   │              │
│        │ status: success  │   │ • NO: markAsFailed()         │              │
│        └──────────────────┘   │       Move to dead letter    │              │
│                               └──────────────────────────────┘              │
│                                                                             │
└─────────────────────────────────────────────────────────────────────────────┘
```

**Idempotency:**
- Recording attachments check `recording_attached_at` before processing
- Skips if already attached

**Field Mapping Helpers:**

| Method | Description |
|--------|-------------|
| `mapToLead()` | Transform payload to Lead fields |
| `mapToCase()` | Transform payload to Case fields |
| `mapToContact()` | Transform payload to Contact fields |

---

##### Salesforce Database Schema

```sql
-- Organization OAuth credentials (encrypted)
salesforce_credentials:
  id UUID PRIMARY KEY,
  organization_id UUID UNIQUE REFERENCES organizations(id),
  salesforce_instance_url TEXT,
  salesforce_client_id TEXT,        -- AES-256-GCM encrypted
  salesforce_client_secret TEXT,    -- AES-256-GCM encrypted
  salesforce_access_token TEXT,     -- AES-256-GCM encrypted
  salesforce_refresh_token TEXT,    -- AES-256-GCM encrypted
  token_expires_at TIMESTAMP,
  is_active BOOLEAN DEFAULT true,
  last_connection_test_at TIMESTAMP,
  last_connection_test_status TEXT,
  connection_error_message TEXT,
  created_at TIMESTAMP,
  updated_at TIMESTAMP

-- Per-agent integration configuration
salesforce_integrations:
  id UUID PRIMARY KEY,
  organization_id UUID REFERENCES organizations(id),
  ai_agent_id UUID REFERENCES ai_agents(agent_id),
  salesforce_object_type TEXT,      -- Lead, Account, Opportunity, Intake__c
  field_mappings JSONB,             -- { intake_field: sf_field }
  additional_fields JSONB,          -- Static fields to include
  salesforce_record_type_id TEXT,
  salesforce_owner_id TEXT,
  is_active BOOLEAN DEFAULT true,
  enable_real_time_submission BOOLEAN DEFAULT true,
  enable_post_call_validation BOOLEAN DEFAULT true,
  created_at TIMESTAMP,
  updated_at TIMESTAMP

-- Submission audit log
salesforce_submissions:
  id UUID PRIMARY KEY,
  salesforce_integration_id UUID REFERENCES salesforce_integrations(id),
  organization_id UUID REFERENCES organizations(id),
  ai_agent_id UUID,
  call_id UUID,
  ultravox_call_id TEXT,
  salesforce_object_type TEXT,
  salesforce_record_id TEXT,        -- Created record ID in Salesforce
  submission_data JSONB,
  submission_status TEXT,           -- pending, success, failed, retrying
  submission_type TEXT,             -- real_time, post_call_qa, manual_retry
  submission_path TEXT,             -- partial_intake, complete_intake
  error_message TEXT,
  error_code TEXT,
  max_retries_reached BOOLEAN,
  retry_count INTEGER DEFAULT 0,
  recording_url TEXT,
  recording_attached_at TIMESTAMP,
  recording_attachment_error TEXT,
  created_at TIMESTAMP,
  updated_at TIMESTAMP

-- Retry queue with exponential backoff
salesforce_retry_queue:
  id UUID PRIMARY KEY,
  salesforce_submission_id UUID REFERENCES salesforce_submissions(id),
  job_type TEXT,                    -- submission, recording_attachment
  payload JSONB,                    -- Additional job context
  retry_count INTEGER DEFAULT 0,
  next_retry_at TIMESTAMP,
  last_retry_at TIMESTAMP,
  backoff_seconds INTEGER,
  queue_status TEXT,                -- pending, completed, dead_letter, failed
  last_error TEXT,
  moved_to_dead_letter_at TIMESTAMP,
  created_at TIMESTAMP,
  updated_at TIMESTAMP
```

---

##### Salesforce Environment Variables

| Variable | Required | Description |
|----------|----------|-------------|
| `SALESFORCE_ENCRYPTION_KEY` | Yes | 64-character hex key for AES-256-GCM encryption |
| `SALESFORCE_CLIENT_ID` | No | Default Connected App client ID (org-specific override available) |
| `SALESFORCE_CLIENT_SECRET` | No | Default Connected App client secret |

**Generate Encryption Key:**
```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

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

This section provides a comprehensive reference for all 121 environment variables used across the lojiq AI platform, organized by functional category.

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

---

### 8.2 Environment Variables Reference

#### 8.2.1 Core Application (9 variables)

| Variable | Type | Required | Description |
|----------|------|----------|-------------|
| `NODE_ENV` | string | Required | Environment mode. Values: `development`, `production`, `staging`, `test` |
| `APP_URL` | string | Required | Full application URL including protocol (e.g., `https://app.lojiq.ai`) |
| `APP_BASE_URL` | string | Required | Base URL for API endpoints and webhook callbacks |
| `BASE_URL` | string | Optional | Alias for APP_BASE_URL, used in legacy code paths |
| `FRONTEND_URL` | string | Required | Public URL of the frontend application for CORS and redirects |
| `PUBLIC_BASE_URL` | string | Optional | Publicly accessible URL for external integrations |
| `DEBUG` | boolean | Optional | Enable debug logging. Values: `true`, `false`. Default: `false` |
| `DEBUG_MODE` | boolean | Optional | Extended debug mode with verbose output. Default: `false` |
| `APP_ENVIRONMENT` | string | Optional | Custom environment identifier (e.g., `dev`, `staging`, `qa`, `prod`) |

---

#### 8.2.2 Supabase (4 variables)

| Variable | Type | Required | Description |
|----------|------|----------|-------------|
| `SUPABASE_URL` | string | Required | Supabase project URL (e.g., `https://xxxxx.supabase.co`) |
| `SUPABASE_ANON_KEY` | string | Required | Public anonymous API key for client-side operations |
| `SUPABASE_SERVICE_ROLE_KEY` | string | Required | Service role key for server-side operations with RLS bypass |
| `SUPABASE_JWT_SECRET` | string | Required | JWT secret for token verification and signing |

---

#### 8.2.3 Authentication (3 variables)

| Variable | Type | Required | Description |
|----------|------|----------|-------------|
| `JWT_SECRET` | string | Required | Secret key for signing and verifying JWT tokens |
| `OAUTH_ENCRYPTION_KEY` | string | Required | 32-byte hex key for encrypting OAuth tokens at rest |
| `OAUTH_STATE_SECRET` | string | Required | Secret for generating and validating OAuth state parameters |

---

#### 8.2.4 Twilio (25+ variables)

**Core Twilio Credentials:**

| Variable | Type | Required | Description |
|----------|------|----------|-------------|
| `TWILIO_ACCOUNT_SID` | string | Required | Primary Twilio account SID (starts with `AC`) |
| `TWILIO_AUTH_TOKEN` | string | Required | Primary Twilio account auth token |
| `TWILIO_API_KEY_SID` | string | Required | API key SID for token generation (starts with `SK`) |
| `TWILIO_API_KEY_SECRET` | string | Required | API key secret paired with API key SID |
| `TWILIO_CALLER_ID` | string | Optional | Default caller ID for outbound calls |
| `TWILIO_PHONE_NUMBER` | string | Optional | Primary Twilio phone number in E.164 format |
| `TWILIO_TWIML_APP_SID` | string | Required | TwiML application SID for voice handling |
| `TWILIO_WEBHOOK_BASE_URL` | string | Required | Base URL for Twilio webhook endpoints |
| `TWILIO_CREDENTIALS_ENCRYPTION_KEY` | string | Required | 32-byte key for encrypting sub-account credentials |

**Master Account Credentials:**

| Variable | Type | Required | Description |
|----------|------|----------|-------------|
| `TWILIO_MASTER_ACCOUNT_SID` | string | Required | Master account SID for multi-tenant sub-account management |
| `TWILIO_MASTER_AUTH_TOKEN` | string | Required | Master account auth token |
| `TWILIO_MASTER_API_KEY` | string | Required | Master account API key SID |
| `TWILIO_MASTER_API_SECRET` | string | Required | Master account API key secret |

**Environment-Specific Twilio Credentials:**

| Variable | Type | Required | Description |
|----------|------|----------|-------------|
| `TWILIO_DEV_ACCOUNT_SID` | string | Optional | Development environment Twilio account SID |
| `TWILIO_DEV_AUTH_TOKEN` | string | Optional | Development environment auth token |
| `TWILIO_STAGING_ACCOUNT_SID` | string | Optional | Staging environment Twilio account SID |
| `TWILIO_STAGING_AUTH_TOKEN` | string | Optional | Staging environment auth token |
| `TWILIO_QA_ACCOUNT_SID` | string | Optional | QA environment Twilio account SID |
| `TWILIO_QA_AUTH_TOKEN` | string | Optional | QA environment auth token |
| `TWILIO_PROD_ACCOUNT_SID` | string | Optional | Production environment Twilio account SID |
| `TWILIO_PROD_AUTH_TOKEN` | string | Optional | Production environment auth token |

---

#### 8.2.5 Telnyx (3 variables)

| Variable | Type | Required | Description |
|----------|------|----------|-------------|
| `TELNYX_API_KEY` | string | Optional | Telnyx API key for SMS failover operations |
| `TELNYX_FROM_NUMBER` | string | Optional | Default Telnyx phone number for outbound SMS |
| `TELNYX_PUBLIC_KEY` | string | Optional | Telnyx public key for webhook signature verification |

---

#### 8.2.6 Ultravox (3 variables)

| Variable | Type | Required | Description |
|----------|------|----------|-------------|
| `ULTRAVOX_API_KEY` | string | Required | API key for Ultravox voice AI service |
| `ULTRAVOX_WEBHOOK_SECRET` | string | Required | Secret for validating Ultravox webhook signatures |
| `ULTRAVOX_MAX_CONCURRENT_CALLS` | number | Optional | Maximum concurrent Ultravox calls. Default: `100` |

---

#### 8.2.7 AI Services (3 variables)

| Variable | Type | Required | Description |
|----------|------|----------|-------------|
| `OPENAI_API_KEY` | string | Optional | OpenAI API key for direct GPT model access |
| `OPENROUTER_API_KEY` | string | Required | OpenRouter API key for LLM gateway (primary AI provider) |
| `PERPLEXITY_API_KEY` | string | Optional | Perplexity API key for AI-powered search features |

---

#### 8.2.8 Email - SendGrid & SMTP (10 variables)

**SendGrid Configuration:**

| Variable | Type | Required | Description |
|----------|------|----------|-------------|
| `SENDGRID_API_KEY` | string | Required | SendGrid API key for transactional emails |
| `SENDGRID_FROM_EMAIL` | string | Required | Default sender email address (e.g., `noreply@lojiq.ai`) |
| `SENDGRID_FROM_NAME` | string | Optional | Display name for sender. Default: `lojiq AI` |
| `SENDGRID_REPLY_TO_EMAIL` | string | Optional | Reply-to email address for customer responses |

**SMTP Configuration (Alternative to SendGrid):**

| Variable | Type | Required | Description |
|----------|------|----------|-------------|
| `SMTP_HOST` | string | Optional | SMTP server hostname |
| `SMTP_PORT` | number | Optional | SMTP server port. Default: `587` |
| `SMTP_USER` | string | Optional | SMTP authentication username |
| `SMTP_PASS` | string | Optional | SMTP authentication password |
| `SMTP_FROM_EMAIL` | string | Optional | Sender email for SMTP |

**Email Control:**

| Variable | Type | Required | Description |
|----------|------|----------|-------------|
| `DISABLE_EMAILS` | boolean | Optional | Disable all email sending. Values: `true`, `false`. Default: `false` |

---

#### 8.2.9 Stripe (3 variables)

| Variable | Type | Required | Description |
|----------|------|----------|-------------|
| `STRIPE_SECRET_KEY` | string | Required | Stripe secret key for server-side API calls (starts with `sk_`) |
| `STRIPE_WEBHOOK_SECRET` | string | Required | Webhook signing secret for signature verification (starts with `whsec_`) |
| `VITE_STRIPE_PUBLIC_KEY` | string | Required | Stripe publishable key for frontend (starts with `pk_`) |

---

#### 8.2.10 Calendar Integrations (12 variables)

**Google Calendar:**

| Variable | Type | Required | Description |
|----------|------|----------|-------------|
| `GOOGLE_CALENDAR_CLIENT_ID` | string | Optional | Google OAuth client ID for calendar access |
| `GOOGLE_CALENDAR_CLIENT_SECRET` | string | Optional | Google OAuth client secret |
| `GOOGLE_CALENDAR_REDIRECT_URI` | string | Optional | OAuth callback URL for Google Calendar |
| `GOOGLE_CALENDAR_ENCRYPTION_KEY` | string | Optional | Key for encrypting stored Google tokens |

**Microsoft Calendar (Outlook/365):**

| Variable | Type | Required | Description |
|----------|------|----------|-------------|
| `MICROSOFT_CLIENT_ID` | string | Optional | Microsoft Azure AD app client ID |
| `MICROSOFT_CLIENT_SECRET` | string | Optional | Microsoft Azure AD app client secret |
| `MICROSOFT_REDIRECT_URI` | string | Optional | OAuth callback URL for Microsoft |
| `MICROSOFT_TENANT_ID` | string | Optional | Azure AD tenant ID (use `common` for multi-tenant) |

**Calendly:**

| Variable | Type | Required | Description |
|----------|------|----------|-------------|
| `CALENDLY_CLIENT_ID` | string | Optional | Calendly OAuth client ID |
| `CALENDLY_CLIENT_SECRET` | string | Optional | Calendly OAuth client secret |
| `CALENDLY_REDIRECT_URI` | string | Optional | OAuth callback URL for Calendly |
| `CALENDLY_WEBHOOK_SECRET` | string | Optional | Secret for Calendly webhook signature verification |

---

#### 8.2.11 Salesforce (1 variable)

| Variable | Type | Required | Description |
|----------|------|----------|-------------|
| `SALESFORCE_ENCRYPTION_KEY` | string | Optional | 32-byte hex key for encrypting Salesforce OAuth refresh tokens |

---

#### 8.2.12 Zoom (3 variables)

| Variable | Type | Required | Description |
|----------|------|----------|-------------|
| `ZOOM_ENCRYPTION_KEY` | string | Optional | Key for encrypting Zoom OAuth tokens |
| `ZOOM_DEFAULT_TIMEOUT` | number | Optional | Default timeout for Zoom API requests in ms. Default: `30000` |
| `ZOOM_MAX_RETRIES` | number | Optional | Maximum retry attempts for failed Zoom API calls. Default: `3` |

---

#### 8.2.13 Webhook Configuration (8 variables)

**Core Webhook Settings:**

| Variable | Type | Required | Description |
|----------|------|----------|-------------|
| `WEBHOOK_BASE_URL` | string | Required | Base URL for all webhook endpoints |
| `WEBHOOK_SECRET` | string | Required | Default secret for HMAC webhook signature generation |
| `ALLOWED_WEBHOOK_DOMAINS` | string | Optional | Comma-separated list of allowed webhook callback domains |

**Environment-Specific Webhook URLs:**

| Variable | Type | Required | Description |
|----------|------|----------|-------------|
| `WEBHOOK_BASE_URL_DEV` | string | Optional | Webhook base URL for development environment |
| `WEBHOOK_BASE_URL_STAGING` | string | Optional | Webhook base URL for staging environment |
| `WEBHOOK_BASE_URL_QA` | string | Optional | Webhook base URL for QA environment |
| `WEBHOOK_BASE_URL_PROD` | string | Optional | Webhook base URL for production environment |
| `WEBHOOK_TIMEOUT_MS` | number | Optional | Timeout for outbound webhook requests. Default: `30000` |

---

#### 8.2.14 Development Settings (10 variables)

| Variable | Type | Required | Description |
|----------|------|----------|-------------|
| `DEV_ALLOWED_HOURS` | string | Optional | Allowed calling hours in dev (e.g., `08:00-21:00`). Bypasses TCPA for testing |
| `DEV_CALL_PREFIX` | string | Optional | Prefix added to caller ID in dev mode for identification |
| `DEV_MAX_CONCURRENT_CALLS` | number | Optional | Concurrent call limit in development. Default: `5` |
| `DEV_DISABLE_SMS` | boolean | Optional | Disable SMS sending in development. Default: `false` |
| `DEV_MOCK_TWILIO` | boolean | Optional | Use mock Twilio responses in development. Default: `false` |
| `DEV_LOG_LEVEL` | string | Optional | Log level for development. Values: `debug`, `info`, `warn`, `error` |
| `DEV_ENABLE_PROFILING` | boolean | Optional | Enable performance profiling. Default: `false` |
| `DEV_BYPASS_AUTH` | boolean | Optional | Bypass authentication checks (dangerous). Default: `false` |
| `DEV_SEED_DATA` | boolean | Optional | Auto-seed test data on startup. Default: `false` |
| `DEV_TUNNEL_URL` | string | Optional | ngrok or similar tunnel URL for local webhook testing |

---

#### 8.2.15 Internal Configuration (12 variables)

**lojiq Internal Settings:**

| Variable | Type | Required | Description |
|----------|------|----------|-------------|
| `LOJIQ_INTERNAL_ORG_ID` | string | Required | UUID of lojiq's internal organization for system operations |
| `LOJIQ_NOTIFICATION_PHONE` | string | Optional | Phone number for internal system notifications (E.164) |
| `LOJIQ_SUPPORT_EMAIL` | string | Optional | Support team email address |
| `LOJIQ_SUPPORT_PHONE` | string | Optional | Customer support phone number |
| `LOJIQ_ADMIN_EMAILS` | string | Optional | Comma-separated list of admin email addresses |

**Team & Operational Settings:**

| Variable | Type | Required | Description |
|----------|------|----------|-------------|
| `TEAM_PHONE_NUMBERS` | string | Optional | JSON array of team member phone numbers for escalations |
| `ENABLE_BILLING_LOGGING` | boolean | Optional | Enable detailed billing event logging. Default: `true` |

**Call Management:**

| Variable | Type | Required | Description |
|----------|------|----------|-------------|
| `CALL_MAX_DURATION_MINUTES` | number | Optional | Maximum call duration in minutes. Default: `60` |
| `GLOBAL_MAX_CONCURRENT_CALLS` | number | Optional | System-wide concurrent call limit. Default: `500` |
| `CALL_RECORDING_ENABLED` | boolean | Optional | Enable call recording by default. Default: `true` |
| `VOICEMAIL_MAX_DURATION_SECONDS` | number | Optional | Maximum voicemail recording length. Default: `120` |
| `TRANSFER_TIMEOUT_SECONDS` | number | Optional | Timeout for warm transfer attempts. Default: `45` |

---

### 8.3 Frontend Configuration

Frontend uses Vite environment variables (prefixed with `VITE_`):

```typescript
// Loaded from import.meta.env
const config = {
  apiUrl: import.meta.env.VITE_API_URL,
  supabaseUrl: import.meta.env.VITE_SUPABASE_URL,
  supabaseKey: import.meta.env.VITE_SUPABASE_ANON_KEY,
  stripeKey: import.meta.env.VITE_STRIPE_PUBLIC_KEY,
};
```

**Frontend-Specific Variables:**

| Variable | Type | Required | Description |
|----------|------|----------|-------------|
| `VITE_API_URL` | string | Required | Backend API base URL |
| `VITE_SUPABASE_URL` | string | Required | Supabase project URL |
| `VITE_SUPABASE_ANON_KEY` | string | Required | Supabase public anonymous key |
| `VITE_STRIPE_PUBLIC_KEY` | string | Required | Stripe publishable key |
| `VITE_SOCKET_URL` | string | Optional | WebSocket server URL (defaults to API URL) |
| `VITE_ENABLE_ANALYTICS` | boolean | Optional | Enable analytics tracking. Default: `true` |
| `VITE_DEBUG` | boolean | Optional | Enable frontend debug mode. Default: `false` |

---

### 8.4 Environment Variable Summary

| Category | Variable Count | Critical |
|----------|---------------|----------|
| Core Application | 9 | Yes |
| Supabase | 4 | Yes |
| Authentication | 3 | Yes |
| Twilio | 25+ | Yes |
| Telnyx | 3 | No |
| Ultravox | 3 | Yes |
| AI Services | 3 | Yes |
| Email (SendGrid/SMTP) | 10 | Yes |
| Stripe | 3 | Yes |
| Calendar Integrations | 12 | No |
| Salesforce | 1 | No |
| Zoom | 3 | No |
| Webhook Configuration | 8 | Yes |
| Development Settings | 10 | No |
| Internal Config | 12 | Partial |
| Frontend | 7 | Yes |
| **Total** | **~121** | - |

---

### 8.5 Security Best Practices

1. **Never commit secrets to version control** - Use `.env.example` for templates only
2. **Rotate encryption keys periodically** - Especially `OAUTH_ENCRYPTION_KEY`, `TWILIO_CREDENTIALS_ENCRYPTION_KEY`
3. **Use different credentials per environment** - Dev, staging, and production should have separate API keys
4. **Limit secret access** - Only team members who need credentials should have access
5. **Monitor for exposure** - Use secret scanning tools to detect accidental commits
6. **Use Replit Secrets for production** - Never deploy with `.env` file; use runtime environment variables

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

## 15. SQL Scripts & Database Migrations

This section documents all SQL scripts and database migrations used to evolve the database schema. **All migrations must be executed manually in Supabase SQL Editor** - never via application code.

### 15.1 Utility SQL Scripts

Utility scripts are located in `back-end/ClearVoice-Backend-Server/src/scripts/` and are used for environment setup, fixes, and one-time configurations.

| File | Purpose | Description |
|------|---------|-------------|
| `add-development-organization-support.sql` | Development Environment Setup | Adds support for development/QA organizations with isolation from production. Creates `is_development_org` flag, `environment_type` column, `dev_restrictions` JSON, and `whitelisted_phones` array for safe testing environments. |
| `add-law-firm-templates-simple.sql` | Simplified Law Firm Templates | Minimal law firm AI agent templates for quick setup. Contains basic intake prompts and legal industry configurations. |
| `add-law-firm-templates.sql` | Full Law Firm Templates | Comprehensive law firm AI agent templates with detailed intake flows, case type detection, and legal-specific conversation patterns. |
| `add-webhook-configuration.sql` | Webhook Setup | Adds `webhook_config` JSONB column to organizations for per-tenant webhook URL configuration. Enables environment-specific Twilio webhook routing. |
| `fix-master-admin-security.sql` | Security Fixes | Security patches for master admin role permissions and access control. Ensures proper RBAC enforcement for super admin operations. |
| `fix-mike-morse-law-firm.sql` | Specific Client Fix | One-time fix for Mike Morse Law Firm organization data. Corrects specific configuration or data issues for this client. |

### 15.2 Database Migrations

Database migrations are located in `back-end/ClearVoice-Backend-Server/database_migrations/` and track schema changes over time.

| File | Purpose | Description |
|------|---------|-------------|
| `20260109_intake_session_linking.sql` | Intake Session Linking | Links intake sessions to leads and calls for tracking multi-step intake processes. Enables correlation of chatbot sessions with phone interactions. |
| `add_agent_persona_name.sql` | Agent Persona Naming | Adds `persona_name` field to AI agents, allowing friendly names like "Sarah" or "Alex" for the AI voice assistant. |
| `add_is_lojiq_internal_flag.sql` | Internal Flag | Adds `is_lojiq_internal` boolean flag to users/organizations to identify internal lojiq team members with elevated access. |
| `add_name_of_lender_to_leads.sql` | Lead Field Addition | Adds `name_of_lender` field to leads table for mortgage/lending industry campaigns requiring lender tracking. |
| `campaign_dial_rate.sql` | Dial Rate Configuration | Adds per-campaign dial rate configuration for controlling outbound call pacing. Includes `dial_rate`, `max_concurrent_calls`, and throttling settings. |
| `cps_management_system.sql` | CPS Management | Complete Calls-Per-Second (CPS) management system with pricing tiers, audit logs, and billing records. Adds `twilio_cps_limit`, `cps_verified_with_twilio`, and related billing tables. |
| `crm_audit_log_and_org_linking.sql` | CRM Audit | Creates CRM audit log system for tracking lead/deal changes with organization linking for multi-tenant isolation. |
| `crm_audit_log_and_org_linking_FIXED.sql` | CRM Audit Fix | Corrected version of CRM audit system migration, fixing RLS policies and foreign key constraints. |
| `deal_notification_email.sql` | Deal Notifications | Adds email notification settings for deal detection alerts. Enables per-organization configuration of deal alert recipients. |
| `email_intake_configuration_system.sql` | Email Intake | Full email intake configuration system for processing inbound emails as leads. Includes email parsing rules, routing, and auto-response settings. |
| `legal_documents_and_acceptances.sql` | Legal Documents | Creates system for managing legal documents (Terms of Service, Privacy Policy) and tracking user acceptances with timestamps and versions. |
| `promotional_codes_system.sql` | Promo Codes | Complete promotional codes system with discount types, usage limits, expiration dates, and redemption tracking for billing integration. |
| `user_profile_preferences.sql` | User Preferences | Adds user profile preferences including notification settings, UI preferences, timezone, and personalization options. |
| `warm_transfer_support.sql` | Warm Transfer V1 | Original warm transfer implementation with hold music, agent briefing, and fallback routing. Creates transfer event logging and configuration tables. |
| `warm_transfer_v2_support.sql` | Warm Transfer V2 | Enhanced warm transfer mode where lead joins conference muted while AI briefs the rep. Adds `warm_transfer_v2_enabled` column for faster ~15 second transfers. |

### 15.3 Migration Best Practices

**⚠️ CRITICAL: All database migrations must be executed manually in Supabase SQL Editor.**

Never execute migrations via application code. This ensures:
- Manual review before schema changes
- Rollback capability through Supabase dashboard
- Production database protection
- Audit trail of who executed what and when

**Execution Workflow:**

1. **Review the Migration**
   - Open the `.sql` file and review all changes
   - Check for destructive operations (DROP, DELETE, TRUNCATE)
   - Verify RLS policies are included for new tables

2. **Execute in Supabase SQL Editor**
   - Log into Supabase Dashboard
   - Navigate to SQL Editor
   - Copy/paste the migration script
   - Execute and verify results

3. **Verify the Migration**
   - Check that new tables/columns exist
   - Verify indexes were created
   - Test RLS policies are working
   - Run verification queries included in the script

4. **Document the Execution**
   - Note the date and executor in team records
   - Confirm in deployment checklist if part of a release

**Migration Naming Convention:**
- Date-prefixed for ordered execution: `20260109_feature_name.sql`
- Feature-based naming: `feature_name_system.sql`
- Fix migrations: `feature_name_FIXED.sql` (supersedes original)

**Schema Change Guidelines:**

| Operation | Best Practice |
|-----------|---------------|
| Add Column | Use `ADD COLUMN IF NOT EXISTS` for idempotency |
| Add Table | Include `CREATE TABLE IF NOT EXISTS` |
| Add Index | Use `CREATE INDEX IF NOT EXISTS` |
| Drop Column | ⚠️ Requires explicit approval - never auto-execute |
| Modify Column | Create new column, migrate data, drop old column |
| RLS Policies | Always include policies for new tables |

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

## Appendix C: Related Documentation Index

The following markdown documentation files provide additional context and implementation details for specific features:

### AI & Texting Documentation

| Document | Purpose | Size |
|----------|---------|------|
| `AI_TEXTING_IMPLEMENTATION_GUIDE.md` | Comprehensive guide for AI-powered SMS texting features | 33KB |
| `AI_TEXTING_PHASE_1-4_COMPLETE.md` | Phase-by-phase implementation summary of AI texting | 14KB |
| `SESSION_SUMMARY_AI_TEXTING.md` | Development session summaries for texting features | 15KB |
| `TEXTING_ARCHITECTURE_PER_ORG_CONTROL.md` | Per-organization texting configuration architecture | 12KB |
| `TEXTING_STATUS_REPORT.md` | Current status and progress of texting features | 9KB |

### Voice & Telephony Documentation

| Document | Purpose | Size |
|----------|---------|------|
| `ULTRAVOX_TOOL_404_FIX.md` | Resolution guide for Ultravox tool 404 errors | 8KB |
| `ULTRAVOX_TOOL_DATABASE_FALLBACK_SYSTEM.md` | Database fallback system for AI tool reliability | 13KB |
| `VOICE_TEXT_INTEGRATION_COMPLETE.md` | Voice and text integration completion summary | 15KB |

### Integration Guides

| Document | Purpose | Size |
|----------|---------|------|
| `SALESFORCE_INTEGRATION_INSTRUCTIONS.md` | Step-by-step Salesforce CRM integration guide | 6KB |
| `VICIDIAL_INTEGRATION_GUIDE.md` | VICIdial dialer integration documentation | 6KB |

### CRM & Portal Documentation

| Document | Purpose | Size |
|----------|---------|------|
| `CRM_IMPLEMENTATION_SUMMARY.md` | Client Success Portal CRM implementation overview | 7KB |
| `CRM_SETUP_GUIDE.md` | CRM initial setup and configuration guide | 6KB |

### System Documentation

| Document | Purpose | Size |
|----------|---------|------|
| `CONDITIONAL_INJECTION_SYSTEM.md` | Dynamic prompt injection system documentation | 6KB |
| `DEPLOYMENT_INSTRUCTIONS.md` | Production deployment procedures | 4KB |
| `permission-fix-report.md` | Permission and RLS policy fix documentation | 6KB |
| `replit.md` | Project overview and user preferences (updated continuously) | 9KB |

### Usage Notes

- All documentation files are located in the project root directory
- Files prefixed with `AI_TEXTING_` relate to the SMS/texting subsystem
- Files prefixed with `ULTRAVOX_` relate to voice AI integration
- Integration guides follow naming pattern `{SYSTEM}_INTEGRATION_{GUIDE|INSTRUCTIONS}.md`
- Session summaries contain timestamped development progress

---

**Document Maintained By:** Engineering Team  
**Review Cycle:** Quarterly or after major architectural changes
