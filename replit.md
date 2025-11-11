# lojiq AI Backend System

## Overview
lojiq is an AI-powered voice communication platform designed for businesses, offering automated receptionist services, outbound campaigns, and intelligent call management. The platform supports multi-tenant operations, AI voice agents, subscription billing, and comprehensive analytics. Its primary purpose is to provide a scalable and intelligent communication solution, enabling AI receptionists to handle inbound calls, manage routing, process leads, and deliver performance analytics across various industries.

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
Supabase Auth with JWT tokens provides multi-layered authentication and Role-Based Access Control (RBAC). The system uses two distinct role types:
- **System Roles**: Platform-wide permissions (`master_admin`, `prompt_engineer`).
- **Organization-Scoped Roles**: Permissions specific to an organization (e.g., `organization_admin`). Authorization checks within organizations should primarily use the `PermissionService`.

### Frontend Architecture
The frontend is a React-based application using TypeScript, Vite, Tailwind CSS, Framer Motion, and Zustand for state management.

### AI Integration Architecture
AI voice agents integrate Ultravox for voice processing, Twilio for telephony, and OpenRouter (Gemini 2.0 Flash) for natural language understanding and intent analysis. It supports voice selection, industry-specific prompt generation, real-time conversation handling, and AI-powered scheduling with Google Calendar and Microsoft Outlook.

### Data Management Strategy
Supabase (PostgreSQL) is the primary database, utilizing Row-Level Security (RLS) and managing complex relationships. Webhook database operations bypass RLS using `supabaseServiceRole`.

### System Design Choices
- **UI/UX**: Features full viewport modals and user-friendly empty states for analytics.
- **Theme Toggle System**: Toggleable light/dark theme with animated sun/moon icon positioned next to Lojiq logo in sidebar. Uses CSS variables for theme-aware styling, preserves the exact original dark theme (#0f172a), and offers a beautiful light theme with proper contrast. Theme preference persists via localStorage.
- **Calendar Integration**: Universal Calendar Manager for Google Calendar and Microsoft Outlook.
- **Universal Phone Book System**: Supports all AI agent types.
- **AI Receptionist Call History**: Detailed history with filtering, sorting, pagination, recording playback, summaries, and transcripts.
- **Deployment**: Backend deployed as a Reserved VM for continuous background jobs.
- **Dual Billing System**: Comprehensive billing integrating Twilio and Ultravox charges.
- **Campaign Management**: Includes a 3-step draft workflow, organization-scoped reusable agent library, and agent-level KPI tracking.
- **Prompt Engineering**: Messaging system via `prompt_engineering_messages` table and a unified tab-based interface.
- **Receptionist Workflow**: Four-stage lifecycle management: 'draft', 'pending_review', 'published', 'approved'.
- **Isolated Development Environment**: Organization-aware webhook routing to Replit dev backends for testing.
- **Potential Deals Meta-AI System**: Campaign-specific deal detection using Meta-AI prompt generation, creating `potential_deals` records with confidence scores and recommended next steps for sales team follow-up.
- **Campaign UX Enhancements**: Mandatory voice selection, caller ID control, scheduling tooltips, automatic timezone detection, and flicker-free animations.
- **Call Transfer Reliability**: Fallback system for campaign transfer settings, AMD webhook for transfer propagation, and explicit error handling for failed phone transfers.
- **AI Receptionist Payment Validation**: Enforces payment method and minimum balance, with a `bypass_payment` flag for enterprise trials.
- **Intent Tracking**: Campaign dashboard displays "Intent Identified" and "Transfers" KPIs.
- **Enhanced Lead Collection Chatbot**: Uses Gemini 2.0 Flash for consultative conversations and objection handling.
- **Premium Phone Number Provisioning System**: Multi-step modal flow for bulk phone number purchasing.
- **Call Protection Systems**: Safeguards against stale calls, unwanted calls for paused campaigns, and infinite transfer reconnection loops.
- **Master Admin DID Management**: Comprehensive phone number management (DID) system for master admins, including viewing, moving, releasing DIDs across Twilio accounts, bulk operations, and audit logging.
- **Partner Integration System**: Organization-scoped integrations for Salesforce (real-time intake, OAuth, retry queue) and Vicidial (automatic summary sending to webhooks).
- **Real-Time Campaign Dashboard**: Utilizes Socket.IO for real-time updates, significantly reducing HTTP polling.
- **Twilio Sync Job Optimization**: Implements job locking with `isSyncing` flag and batch processing to prevent concurrent syncs and manage API load.
- **Organization Failure Tracking**: Automatic blacklisting of organizations after consecutive Twilio authentication failures to reduce unnecessary API calls.
- **WebSocket Performance**: Native binary packages (`bufferutil`, `utf-8-validate`) for improved WebSocket compression and validation performance.

## External Dependencies

### Core Infrastructure
- **Supabase**: PostgreSQL database, authentication, real-time subscriptions, storage.
- **Twilio**: Telephony services, phone numbers, call routing, TwiML, webhooks.
- **Ultravox**: AI voice processing, natural conversation, real-time voice synthesis.

### Payment & Billing
- **Stripe**: Subscription billing, recurring payments, webhooks, customer management.
- **Stripe Elements**: Frontend payment component integration.

### AI & Language Processing
- **OpenRouter API**: Natural language processing, transcript analysis, intent detection, chatbot conversations (Gemini 2.0 Flash).
- **Perplexity Sonar**: Business intelligence, information extraction.

### Communication Services
- **Socket.io**: Real-time communication for dashboard updates.
- **Twilio Voice SDK**: Client-side voice capabilities.