# ClearVoice AI Backend System

## Overview
ClearVoice is an AI-powered voice communication platform offering automated receptionist services, outbound campaigns, and intelligent call management for businesses. It supports multi-tenant operations, AI voice agents, subscription billing, and comprehensive analytics. The platform aims to provide a robust, scalable, and intelligent communication solution for various industries, enabling AI receptionists to handle inbound calls, manage routing, process leads, and deliver performance analytics.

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
The backend uses a domain-driven monolithic architecture with six primary business domains (Organizations, Telephony, AI Agents, Billing, Analytics, Campaigns). It shares infrastructure for authentication, database access, and external integrations.

### Authentication & Authorization
Supabase Auth with JWT tokens provides multi-layered authentication and Role-Based Access Control (RBAC) at both system and organization levels, ensuring tenant isolation and server-side security enforcement.

### Frontend Architecture
The frontend is a React-based application using TypeScript and Vite, featuring Tailwind CSS for styling, Framer Motion for animations, and Zustand for state management.

### AI Integration Architecture
AI voice agents integrate Ultravox for voice processing, Twilio for telephony, and OpenAI for natural language understanding. It supports voice selection, industry-specific prompt generation, real-time conversation handling, and AI-powered scheduling with Google Calendar and Microsoft Outlook.

### Data Management Strategy
Supabase (PostgreSQL) is the primary database, implementing comprehensive row-level security and managing complex relationships across various entities.

### System Design Choices
- **UI/UX Patterns**: Employs full viewport modals and user-friendly empty states for analytics.
- **Calendar Integration**: Enterprise-grade Google Calendar and Microsoft Outlook integrations with a Universal Calendar Manager.
- **Universal Phone Book System**: Supports all AI agent types with validation and secure organization validation.
- **Per-Campaign AMD**: Campaign-level Answering Machine Detection configuration.
- **Webhook Race Condition Prevention**: Uses `temp_call_details` records with individual columns created before Twilio calls to prevent webhook errors and ensure accurate billing/tracking.
- **AI Receptionist Call History**: A per-receptionist call history system with detailed records, filtering, sorting, pagination, recording playback, call summaries, and transcript integration.
- **Transcript/Summary Separation**: AI-generated summaries and full transcripts are stored separately, with robust Ultravox integration.
- **Deployment Configuration**: Backend deployed as a Reserved VM for continuous background jobs, with optimized server startup.
- **RLS Bypass for Webhooks**: All webhook database operations use `supabaseServiceRole` to bypass Row Level Security.
- **Dual Billing System**: Comprehensive billing for all call types integrating both Twilio and Ultravox charges.
- **Campaign Draft Progressive Workflow**: A 3-step workflow for campaign setup (Prompt Engineer Approval, Agent Configuration, Test Calls).
- **Campaign Agent Library System**: Organization-scoped reusable campaign agents, allowing instant campaign launches for approved agents. Users have explicit control over saving agents to the library. Note: The `campaign_agent_library` table includes a `created_by` column (UUID foreign key to auth.users) added Oct 14, 2025 to track agent creators. Authorization fixed Oct 14, 2025 to allow master_admin and prompt_engineer system roles to access the library without requiring user_roles table entries. Reuse mode workflow fixed Oct 14, 2025 to include campaign name, target audience, transfer settings, call schedule (dialing window), and retry configuration on Step 2, ensuring all required campaign settings are captured before creation. Campaign creation from library agents (Oct 14, 2025) now properly sets workflow state to skip configuration stages and go directly to testing by: (1) backend detecting library_agent_id and setting agent_configured=true, configuration_status='published', (2) copying agent configuration to organization_prompts table as campaign_{id}, and (3) frontend passing library_agent_id instead of manually setting flags.
- **Prompt Engineering Messaging System** (renamed Oct 15, 2025): The `prompt_engineering_messages` table (formerly `campaign_messages`) handles all messaging for prompt engineering workflows across both campaigns and receptionists. Uses `entity_id` and `entity_type` columns for flexible entity association, with strict `sender_interface` validation for security and audit trails.
- **Campaign Deletion with Cleanup**: Deletes dependent `temp_call_details` records before deleting the campaign.
- **Voice Configuration System**: Comprehensive AI voice selection with database persistence. Available voices: Kyle, Sophia, Ashley, Deborah.
- **Unified Prompt Engineer Interface** (Oct 15, 2025): Integrated receptionist and campaign prompt engineering into a single workspace accessible via the green button on organization selection page. Features tab-based navigation to switch between "Campaigns" and "Receptionists", centralizing all prompt engineering work in one dedicated interface.
- **Receptionist Workflow Status System** (Oct 15, 2025): Four-stage workflow for receptionist lifecycle management with configuration_status field: (1) 'draft' - Initial creation, (2) 'pending_review' - Prompt engineer working on configuration, (3) 'published' - Ready for customer testing (shows "Ready to Test" badge), (4) 'approved' - Customer approved after testing, receptionist is live (shows "Live & Ready" badge). Workflow steps UI only displays for in-progress receptionists (draft/pending_review/published), hiding completely for approved/live receptionists to provide clean production view.
- **Isolated Development Environment** (Oct 16, 2025): Organization-aware webhook routing system enables isolated telephony testing without affecting production. Production server receives ALL webhooks (Twilio + Ultravox) but detects "lojiq Development Team" organization (2285e5ba-7b4a-4c2b-8661-a4336924eec6) and forwards traffic to Replit dev backend via DEV_BACKEND_URL. Routing occurs in two critical webhooks: (1) Twilio voice webhook (`/api/v1/ai-agents/incoming`) resolves org from `To` field → `phone_numbers` table, (2) Ultravox call completion webhook resolves org from `ultravox_call_id` → `calls` table. Dev backend validates forwarded requests using DEV_WEBHOOK_SECRET (`x-dev-webhook-secret` and `x-forwarded-from: production` headers) at the start of each webhook handler, returning 401 for invalid authentication. URL construction fixed to remove trailing slash from DEV_BACKEND_URL preventing double-slash routing errors. Fallback to production processing if dev backend is unavailable. TwiML App `/api/v1/voice` endpoint uses request's own host (`${req.protocol}://${req.get('host')}`) for redirects when BASE_URL not set, enabling direct Replit routing. This architecture allows developers to test real calls, view console logs on Replit Agent, and debug without impacting production traffic.
- **Potential Deals Meta-AI System** (Oct 16, 2025): Revolutionary campaign-specific deal detection using Meta-AI prompt generation. System analyzes each campaign's AI agent script to generate custom potential deal detection prompts optimized for that specific campaign's objectives, language, and success indicators. Cached in `campaign_deal_prompts` table for reuse. Enhanced `potential_deals` table with first-come-first-serve claiming system (15-min timeout with auto-release via `release_expired_deal_claims()` function), comprehensive deal management fields (deal_value, urgency, pain_points, next_steps, custom_fields), and deal progression workflow (new → contacted → qualified → closed). API endpoints: POST /claim (locks deal to user), POST /release (returns to pool), POST /save (converts to permanent lead/opportunity), POST /discard (removes from pool). GET endpoint supports view filtering ('available', 'my_deals', 'all' for admins). Ultravox webhook enhanced to populate all Meta-AI fields including campaign_id, campaign_name, and meta_ai_used flag. Race condition prevention through database-level claim locking and real-time expiration checks. Automatic timeout mechanism ensures deals don't get stuck with inactive users. Backend services: `meta-ai-prompt-generator.js` (Meta-AI system), enhanced `analyzeTranscriptWithAI()` with campaign-specific analysis. Complete implementation guide in `POTENTIAL_DEALS_IMPLEMENTATION_GUIDE.md`.
- **Campaign Creation UX Enhancements** (Oct 17, 2025): 
  - **Mandatory Voice Selection Step**: NEW mode campaign creation now includes dedicated Voice Selection as Step 2 (5 total steps: Agent Setup → Voice Selection → Campaign Details → Scheduling → Call Config). Voice selection is mandatory and prevents progression without selection. Voice cards displayed directly on Step 2 without modal click for faster workflow.
  - **Direct Cell Transfer Caller ID Control**: Added `caller_id_mode` field to campaigns table with two options: (1) 'lojiq_number' - shows Lojiq's DID on recipient's caller ID, (2) 'customer_number' - shows the customer being called on recipient's caller ID. Implemented as toggle in TransferModeSettings component. Backend transfer logic applies correct "From" number based on campaign.caller_id_mode setting.
  - **Scheduling Field Tooltips**: All scheduling fields now include explanatory tooltips for new users: Call Schedule (dialing window explanation), Max Attempts (retry limit), Minutes Between Attempts (cooling period), and Timezone (campaign timezone usage).
  - **Automatic Timezone Detection**: Campaign modal auto-detects timezone from IP address using ipapi.co API on mount, pre-populating the timezone dropdown. Users can manually override the detected timezone. Fallback to America/New_York if detection fails.
  - **Seamless Campaign Pause Animation**: CampaignIconAnimator refactored to prevent frame jumping when pausing campaigns. Uses single video element for both 'active' and 'powering-down' states, preserving playback position during transition. When user presses pause, video continues playing seamlessly from current position until natural end, then pauses campaign. Eliminates jarring visual jump caused by video element remounting.

## External Dependencies

### Core Infrastructure
- **Supabase**: PostgreSQL database, authentication, real-time subscriptions, storage.
- **Twilio**: Telephony services, phone numbers, call routing, TwiML, webhooks.
- **Ultravox**: AI voice processing, natural conversation, real-time voice synthesis.

### Payment & Billing
- **Stripe**: Subscription billing, recurring payments, webhooks, customer management.
- **Stripe Elements**: Frontend payment component integration.

### AI & Language Processing
- **OpenAI API**: Natural language processing, transcript analysis, prompt generation.
- **Perplexity Sonar**: Business intelligence, information extraction.

### Communication Services
- **Socket.io**: Real-time communication for chat, notifications, dashboard updates.
- **Twilio Voice SDK**: Client-side voice capabilities for softphone integration.

### Frontend Dependencies
- **React Router**: Client-side routing.
- **Axios**: HTTP client for API communication.
- **React DnD**: Drag-and-drop interface components.
- **Recharts**: Data visualization.
- **Headless UI**: Unstyled, accessible UI components.