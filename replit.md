# ClearVoice AI Backend System

## Overview
ClearVoice is an AI-powered voice communication platform designed for businesses, offering automated receptionist services, outbound campaigns, and intelligent call management. It supports multi-tenant operations, AI voice agents, subscription billing, and comprehensive analytics. The platform aims to deliver a scalable and intelligent communication solution, enabling AI receptionists to handle inbound calls, manage routing, process leads, and provide performance analytics across various industries.

## User Preferences
### Database Update Policy
**CRITICAL - AGENT NEVER TOUCHES DATABASE**:
- **Code Changes**: Fix application code directly using the editing tools
- **Database Changes**: **NEVER execute any database updates, migrations, or `npm run db:push` commands**. Always provide SQL statements for the user to run manually in the Supabase SQL Editor. This ensures proper oversight and control over all database modifications.
- **Read-Only Operations**: Use the query-supabase.js script ONLY for reading/checking data
- **Architecture Note**: This project uses direct Supabase client calls (`supabase.from('table')`) rather than Drizzle ORM, so schema.ts is not critical for application functionality.
- **Strict Policy**: The agent must NEVER push, sync, or modify the database in any way

### 🚨 CRITICAL DATABASE ACCESS RULES - READ THIS FIRST 🚨
#### THIS PROJECT USES SUPABASE (POSTGRESQL) - NOT ANY LOCAL DATABASE
**⚠️ NEVER USE `execute_sql_tool`** - This tool connects to a LOCAL Neon database that contains NO DATA and WRONG SCHEMA. It will always fail or show empty/non-existent tables.

**✅ ALWAYS USE THE SUPABASE QUERY SCRIPT** located at:
```
back-end/ClearVoice-Backend-Server/scripts/query-supabase.js
```

#### How to Query the Database (THE ONLY CORRECT WAY):
```bash
# Check if a table exists:
node back-end/ClearVoice-Backend-Server/scripts/query-supabase.js "SELECT * FROM calls LIMIT 5"

# Get table schema:
node back-end/ClearVoice-Backend-Server/scripts/query-supabase.js "SELECT COUNT(*) FROM organizations"
```

#### Database Facts:
- **Database Type**: Supabase (PostgreSQL in the cloud)
- **Location**: External Supabase service (NOT local)
- **Access Method**: ONLY through the query-supabase.js script or backend API endpoints
- **execute_sql_tool**: NEVER use this - it's the WRONG database

### Database Development Practices
**Critical**: Always verify schema and information directly from the actual Supabase database using the query-supabase.js script. When writing code that interacts with the database, first run the query script to confirm table structures, column names, data types, and relationships. The real data is in Supabase, accessed via the backend's Supabase client configuration.

## System Architecture

### Core Design Patterns
The backend employs a domain-driven monolithic architecture structured around six primary business domains: Organizations, Telephony, AI Agents, Billing, Analytics, and Campaigns. It leverages shared infrastructure for authentication, database access, and external integrations.

### Authentication & Authorization
Supabase Auth with JWT tokens provides multi-layered authentication and Role-Based Access Control (RBAC) to ensure tenant isolation and server-side security.

### Frontend Architecture
The frontend is a React-based application utilizing TypeScript and Vite, styled with Tailwind CSS, animated with Framer Motion, and managed with Zustand for state.

### AI Integration Architecture
AI voice agents integrate Ultravox for voice processing, Twilio for telephony, and OpenRouter (Gemini 2.0 Flash) for natural language understanding, intent analysis, and chatbot conversations. It supports voice selection, industry-specific prompt generation, real-time conversation handling, and AI-powered scheduling with Google Calendar and Microsoft Outlook. The TranscriptAnalysisService uses OpenRouter's Gemini 2.0 Flash to analyze call transcripts and detect actionable customer intent. The website chatbot uses Gemini 2.0 Flash for consultative conversations, answering product questions, handling objections, and collecting qualified leads.

### Data Management Strategy
Supabase (PostgreSQL) serves as the primary database, implementing comprehensive row-level security and managing complex relationships across various entities.

### System Design Choices
- **UI/UX Patterns**: Uses full viewport modals and user-friendly empty states for analytics.
- **Calendar Integration**: Enterprise-grade Google Calendar and Microsoft Outlook integrations with a Universal Calendar Manager.
- **Universal Phone Book System**: Supports all AI agent types with validation.
- **Per-Campaign AMD**: Campaign-level Answering Machine Detection configuration.
- **Webhook Race Condition Prevention**: Uses `temp_call_details` records created before Twilio calls.
- **AI Receptionist Call History**: Detailed per-receptionist call history with filtering, sorting, pagination, recording playback, summaries, and transcripts.
- **Deployment**: Backend deployed as a Reserved VM for continuous background jobs.
- **RLS Bypass**: Webhook database operations use `supabaseServiceRole` to bypass Row Level Security.
- **Dual Billing System**: Comprehensive billing for all call types, integrating Twilio and Ultravox charges.
- **Campaign Draft Progressive Workflow**: A 3-step workflow for campaign setup (Prompt Engineer Approval, Agent Configuration, Test Calls).
- **Campaign Agent Library System**: Organization-scoped reusable campaign agents, supporting instant campaign launches with agent-level success metrics.
- **Agent-Level KPI Tracking**: Each agent has a single success metric (transfers_completed, interest_expressed, appointments_set, information_captured, positive_sentiment) defined by prompt engineers during approval. Campaigns inherit their agent's KPI automatically, ensuring consistent performance measurement across all uses of each agent. Success rates calculated as (kpi_achieved_calls / connected_calls) × 100, excluding voicemail/no-answer attempts.
- **Prompt Engineering Messaging System**: `prompt_engineering_messages` table handles messaging for prompt engineering workflows across campaigns and receptionists, using `entity_id` and `entity_type`.
- **Campaign Deletion**: Deletes dependent `temp_call_details` records.
- **Voice Configuration System**: Comprehensive AI voice selection with database persistence.
- **Unified Prompt Engineer Interface**: Integrates receptionist and campaign prompt engineering into a single tab-based workspace.
- **Receptionist Workflow Status System**: Four-stage workflow for receptionist lifecycle management: 'draft', 'pending_review', 'published', 'approved'.
- **Isolated Development Environment**: Organization-aware webhook routing system forwards development traffic to a Replit dev backend for isolated testing.
- **Potential Deals Meta-AI System**: Campaign-specific deal detection using Meta-AI prompt generation, with a claimable deals system, timeout, and comprehensive management fields.
- **Campaign Creation UX Enhancements**: Includes mandatory voice selection, direct cell transfer caller ID control, scheduling field tooltips, automatic timezone detection, and a flicker-free campaign animation system.
- **Campaign Transfer Settings Fallback System**: The `/api/v1/initiate-transfer` endpoint intelligently retrieves campaign transfer settings (transfer_mode, transfer_phone_number, caller_id_mode) from the database when Ultravox initiates transfers without these parameters. This ensures campaign calls properly use phone transfer mode instead of defaulting to softphone, preventing calls from getting stuck on hold. The system queries both Twilio SID and Ultravox ID for maximum compatibility and updates call records with retrieved settings.
- **AMD Transfer Settings Propagation**: The AMD webhook (`/api/v1/amd-result`) automatically copies transfer settings (transfer_mode, transfer_phone_number) from temp_call_details to the calls table when a human answers. This ensures campaign calls created by the autodialer retain their phone transfer configuration throughout the call lifecycle, preventing stuck-on-hold issues when the AI agent attempts transfers. The fix applies to both primary and race-condition update paths.
- **Phone Transfer Error Handling**: Phone transfers now fail explicitly with clear error messages instead of silently falling back to softphone "waiting" status. When a phone transfer fails (e.g., invalid number, Twilio API error), the call is marked with `transfer_status: 'failed'` and the error is logged with full details. A critical safeguard prevents phone transfer requests from accidentally reaching softphone logic, ensuring transfers either succeed or fail cleanly without getting stuck in limbo.
- **AI Receptionist Payment Requirements Validation**: AI Receptionist creation page now enforces payment requirements validation identical to Outbound Campaigns. Users must have a payment method on file and maintain a minimum $20 balance before creating receptionists. When requirements are not met, a Requirements Not Met modal displays specific missing items (payment method/balance) with a "Go to Billing" button. The validation checks `/api/v1/payments/balance-requirements` endpoint after organization load and includes proper loading state handling to prevent false blocking errors during API calls.
- **Payment Method Bypass for Enterprise Trials**: Master admins can enable the `bypass_payment` flag on organizations to allow campaign and receptionist creation without requiring a payment method on file. This feature is designed for enterprise trial scenarios where credits are manually added to accounts. The system still enforces the minimum $20 balance requirement even when payment method validation is bypassed. The bypass can be toggled in the Master Admin Panel's Organization Management interface.
- **Intent Tracking System**: Campaign dashboard displays "Intent Identified" and "Transfers" KPIs instead of generic metrics. The TranscriptAnalysisService uses OpenRouter's Gemini 2.0 Flash model to analyze call transcripts and detect genuine customer intent (visit commitments, appointment requests, purchase intent). Strict criteria require explicit action verbs or concrete requests to avoid false positives from generic positivity. System includes fallback pattern matching if AI analysis fails.
- **Enhanced Lead Collection Chatbot**: The website chatbot uses Gemini 2.0 Flash via OpenRouter for consultative, intelligent conversations. It handles pricing inquiries, feature questions, technical setup, industry use cases, competitive comparisons, and objection handling before naturally transitioning to lead collection. Includes a comprehensive built-in knowledge base covering all ClearVoice products, features, pricing, ROI, integrations, security, and industry-specific solutions.
- **Premium Phone Number Provisioning System**: Fortune 500-quality bulk phone number purchasing with a multi-step modal flow (Search → Review → Processing → Success). Features include: bulk area code search, multi-select checkboxes with select-all, animated cart widget, detailed cost breakdown review screen, real-time processing status per number, partial success handling with per-number error messages, and smooth Framer Motion state transitions. Backend supports bulk purchases via `/api/v1/dids/purchase-bulk` endpoint (up to 50 numbers). Modal controls its own lifecycle while parent component handles data refresh via callbacks, ensuring processing and success screens display correctly.
- **Stale Call Protection System**: Comprehensive four-layer safeguard system preventing transfers on dead/orphaned calls from server crashes. (1) Enhanced `cleanupOrphanedCalls()` resets `transfer_status` to 'failed' when marking orphaned calls as failed, preventing stale 'in-progress' transfer status from persisting. (2) AMD webhook (`/api/v1/amd-result`) rejects `temp_call_details` records older than 2 minutes (AMD normally completes in 5-10 seconds) to prevent zombie call creation from crashed server sessions. (3) Transfer endpoint (`/api/v1/initiate-transfer`) validates call status and rejects transfer requests if call is in terminal state (completed/failed/no-answer/busy/canceled), preventing late Ultravox tool invocations from transferring ended calls. (4) Connect-action webhook validates call status before executing Twilio `<Dial>` for phone transfers, double-checking call is still active before generating transfer TwiML. All safeguards include clear error logging and proper status code responses, supporting long-duration calls that legitimately transfer after 6+ minutes while catching stale operations from crashed sessions.

## External Dependencies

### Core Infrastructure
- **Supabase**: PostgreSQL database, authentication, real-time subscriptions, storage.
- **Twilio**: Telephony services, phone numbers, call routing, TwiML, webhooks.
- **Ultravox**: AI voice processing, natural conversation, real-time voice synthesis.

### Payment & Billing
- **Stripe**: Subscription billing, recurring payments, webhooks, customer management.
- **Stripe Elements**: Frontend payment component integration.

### AI & Language Processing
- **OpenRouter API**: Natural language processing, transcript analysis, intent detection, and chatbot conversations (using Gemini 2.0 Flash model).
- **Perplexity Sonar**: Business intelligence, information extraction.

### Communication Services
- **Socket.io**: Real-time communication for chat, notifications, dashboard updates.
- **Twilio Voice SDK**: Client-side voice capabilities for softphone integration.