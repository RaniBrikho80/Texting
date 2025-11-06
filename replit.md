# lojiq AI Backend System

## Overview
lojiq is an AI-powered voice communication platform for businesses, offering automated receptionist services, outbound campaigns, and intelligent call management. It supports multi-tenant operations, AI voice agents, subscription billing, and comprehensive analytics. The platform aims to deliver a scalable and intelligent communication solution, enabling AI receptionists to handle inbound calls, manage routing, process leads, and provide performance analytics across various industries.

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
AI voice agents integrate Ultravox for voice processing, Twilio for telephony, and OpenRouter (Gemini 2.0 Flash) for natural language understanding, intent analysis, and chatbot conversations. It supports voice selection, industry-specific prompt generation, real-time conversation handling, and AI-powered scheduling with Google Calendar and Microsoft Outlook.

### Data Management Strategy
Supabase (PostgreSQL) serves as the primary database, implementing comprehensive row-level security and managing complex relationships across various entities.

### System Design Choices
- **UI/UX Patterns**: Uses full viewport modals and user-friendly empty states for analytics.
- **Calendar Integration**: Enterprise-grade Google Calendar and Microsoft Outlook integrations with a Universal Calendar Manager.
- **Universal Phone Book System**: Supports all AI agent types with validation.
- **AI Receptionist Call History**: Detailed per-receptionist call history with filtering, sorting, pagination, recording playback, summaries, and transcripts.
- **Deployment**: Backend deployed as a Reserved VM for continuous background jobs.
- **RLS Bypass**: Webhook database operations use `supabaseServiceRole` to bypass Row Level Security.
- **Dual Billing System**: Comprehensive billing for all call types, integrating Twilio and Ultravox charges.
- **Campaign Draft Progressive Workflow**: A 3-step workflow for campaign setup (Prompt Engineer Approval, Agent Configuration, Test Calls).
- **Campaign Agent Library System**: Organization-scoped reusable campaign agents, supporting instant campaign launches with agent-level success metrics.
- **Agent-Level KPI Tracking**: Each agent has a single success metric defined by prompt engineers.
- **Prompt Engineering Messaging System**: `prompt_engineering_messages` table handles messaging for prompt engineering workflows.
- **Voice Configuration System**: Comprehensive AI voice selection with database persistence.
- **Unified Prompt Engineer Interface**: Integrates receptionist and campaign prompt engineering into a single tab-based workspace.
- **Receptionist Workflow Status System**: Four-stage workflow for receptionist lifecycle management: 'draft', 'pending_review', 'published', 'approved'.
- **Isolated Development Environment**: Organization-aware webhook routing system forwards development traffic to a Replit dev backend for isolated testing.
- **Potential Deals Meta-AI System**: Campaign-specific deal detection using Meta-AI prompt generation, with a claimable deals system.
- **Automatic Potential Deal Detection**: Campaign calls with 30+ seconds duration are automatically analyzed by AI using campaign-specific Meta-AI prompts to detect sales opportunities. When the AI identifies a potential deal (engaged conversations, callback requests, competitive intel, or expressed interest), the system creates a `potential_deals` record with confidence score, deal value (high/medium/low), urgency level, pain points, and recommended next steps. Detection runs in the Ultravox call completion webhook (after transcript fetch) with comprehensive error handling to prevent webhook failures. All detections are logged with detailed reasoning for sales team follow-up.
- **Campaign Creation UX Enhancements**: Includes mandatory voice selection, direct cell transfer caller ID control, scheduling field tooltips, automatic timezone detection, and a flicker-free campaign animation system.
- **Campaign Transfer Settings Fallback System**: Ensures campaign calls properly use phone transfer mode and prevents calls from getting stuck on hold.
- **AMD Transfer Settings Propagation**: AMD webhook automatically copies transfer settings from `temp_call_details` to the `calls` table when a human answers.
- **Phone Transfer Error Handling**: Phone transfers fail explicitly with clear error messages instead of silently falling back to softphone.
- **AI Receptionist Payment Requirements Validation**: Enforces payment method and minimum balance requirements for AI Receptionist creation, similar to Outbound Campaigns.
- **Payment Method Bypass for Enterprise Trials**: Master admins can enable `bypass_payment` flag for organizations for enterprise trials.
- **Intent Tracking System**: Campaign dashboard displays "Intent Identified" and "Transfers" KPIs using AI analysis of transcripts.
- **Enhanced Lead Collection Chatbot**: Uses Gemini 2.0 Flash for consultative conversations, objection handling, and lead collection with a built-in knowledge base.
- **Premium Phone Number Provisioning System**: Fortune 500-quality bulk phone number purchasing with a multi-step modal flow and backend support.
- **Stale Call Protection System**: Four-layer safeguard system preventing transfers on dead/orphaned calls.
- **Paused Campaign Protection**: Multi-layer safeguard system prevents unwanted calls for paused campaigns. The master dial loop verifies campaign status is 'active' before initiating calls, and the AMD webhook intelligently rejects machine/voicemail AMD results for paused campaigns while allowing human conversations to continue (to avoid hanging up on real people).
- **Campaign Transfer Loop Protection**: Atomic state transition using optimistic locking prevents infinite reconnection loops when recipients hang up on campaign direct transfers. The connect-action webhook uses a conditional database update (`.is('transfer_status', null)`) to ensure only one request can initiate a phone transfer, preventing race conditions where multiple webhook invocations could re-dial the same number repeatedly.
- **Master Admin DID Management System**: Comprehensive phone number (DID) management system for master admins to view, move, and release phone numbers across all Twilio accounts (master + all sub-accounts). Features atomic Twilio account transfers using parent account API, server-side ownership verification, searchable/filterable interface, bulk operations (move/release multiple DIDs simultaneously), multi-select with checkboxes, and complete audit logging for all DID operations.
- **Partner Integration System (Salesforce & Vicidial)**: Organization-scoped integrations for sending AI call summaries to partner systems. Salesforce integration supports real-time intake data submission with field mapping, OAuth authentication, and retry queue. Vicidial integration automatically sends phone_number and ai_summary to configured webhook endpoints when calls are transferred, with complete delivery tracking and audit logging.
- **Real-Time Campaign Dashboard with Socket.IO**: Replaced aggressive 300ms HTTP polling (6.6 req/sec) with Socket.IO WebSocket real-time updates + 30-second fallback polling (~200x reduction in HTTP requests). Campaign progress and stats updates are pushed to connected clients in real-time through campaign-specific rooms. Frontend automatically joins campaign rooms when viewing active campaigns and receives instant updates for progress, stats, and status changes.
- **Twilio Sync Job Locking & Batch Processing**: Prevents concurrent sync job overlap with `isSyncing` flag. The 95-115 second sync was starting every 10 seconds, causing up to 11 concurrent executions. Job locking ensures only one sync runs at a time. Organizations are processed in batches of 10 with 2-second delays to prevent overwhelming the Twilio API and backend.
- **Organization Failure Tracking & Blacklisting**: Automatic blacklisting after 3 consecutive Twilio authentication failures prevents infinite retry spam. Blacklisted organizations are excluded from sync for 5 minutes, reducing unnecessary API calls and backend load for organizations with invalid credentials.
- **WebSocket Performance Optimization**: Native binary packages (`bufferutil` and `utf-8-validate`) installed for 2-3x WebSocket compression and validation performance improvement.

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