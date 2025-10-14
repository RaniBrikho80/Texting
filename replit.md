# ClearVoice AI Backend System

## Overview
ClearVoice is an AI-powered voice communication platform offering automated receptionist services, outbound campaigns, and intelligent call management for businesses. It supports multi-tenant operations, AI voice agents, subscription billing, and comprehensive analytics. The platform enables AI receptionists to handle inbound calls, manage routing, process leads, and deliver communication performance analytics across various industries. The project aims to provide a robust, scalable, and intelligent communication solution for businesses.

## User Preferences

### Database Update Policy
**CRITICAL - AGENT NEVER TOUCHES DATABASE**:
- **Code Changes**: Fix application code directly using the editing tools
- **Database Changes**: **NEVER execute any database updates, migrations, or `npm run db:push` commands**. Always provide SQL statements for the user to run manually in the Supabase SQL Editor. This ensures proper oversight and control over all database modifications.
- **Read-Only Operations**: Use the query-supabase.js script ONLY for reading/checking data
- **Architecture Note**: This project uses direct Supabase client calls (`supabase.from('table')`) rather than Drizzle ORM, so schema.ts is not critical for application functionality.
- **Strict Policy**: The agent must NEVER push, sync, or modify the database in any way

This separation ensures code improvements happen immediately while database changes maintain proper oversight and prevent accidental data loss.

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
The frontend is a React-based application using TypeScript and Vite, featuring Tailwind CSS for styling, Framer Motion for animations, and Zustand for state management, adhering to modern SaaS design principles.

### AI Integration Architecture
AI voice agents integrate Ultravox for voice processing, Twilio for telephony, and OpenAI for natural language understanding. It supports voice selection, industry-specific prompt generation, real-time conversation handling, and AI-powered scheduling with Google Calendar and Microsoft Outlook.

### Data Management Strategy
Supabase (PostgreSQL) is the primary database, implementing comprehensive row-level security and managing complex relationships across various entities.

### System Design Choices
- **UI/UX Patterns**: Employs full viewport modals using `createPortal` for consistent z-index and responsiveness, and displays user-friendly empty states for analytics charts.
- **Calendar Integration**: Enterprise-grade Google Calendar and Microsoft Outlook integrations with a Universal Calendar Manager featuring lazy loading, dynamic imports, and robust security.
- **Universal Phone Book System**: Supports all AI agent types with validation and secure organization validation.
- **Per-Campaign AMD**: Campaign-level Answering Machine Detection configuration using an `enable_amd` flag for granular control.
- **Webhook Race Condition Prevention (`temp_id` Pattern)**: Uses `temp_call_details` records with individual columns (e.g., `campaign_id`, `ultravox_call_id`) created before Twilio calls to prevent webhook errors and ensure accurate billing/tracking. All call initiation must use this pattern.
- **AI Receptionist Call History**: A per-receptionist call history system with detailed records, filtering, sorting, pagination, recording playback, call summaries, and transcript integration.
- **Transcript/Summary Separation**: AI-generated summaries and full transcripts are stored separately, with robust Ultravox integration.
- **Deployment Configuration**: Backend deployed as a Reserved VM for continuous background jobs (Twilio syncs, autodialer, schedulers). Server startup is optimized for immediate health checks, with expensive operations deferred.
- **RLS Bypass for Webhooks**: All webhook database operations use `supabaseServiceRole` to bypass Row Level Security for critical billing and tracking functions.
- **Dual Billing System**: Comprehensive billing for all call types (manual, campaign, AI receptionist) integrating both Twilio ($0.02/min) and Ultravox ($0.15/min) charges. Ultravox billing uses `billedDuration` with 6-second increments.
- **Campaign Draft Progressive Workflow**: Redesigned campaign setup UX with a 3-step workflow (Prompt Engineer Approval, Agent Configuration, Test Calls) for clear progression.
- **Campaign Agent Library System (Oct 2025)**: Organization-scoped reusable campaign agents that enable instant campaign launches. When campaigns are approved (`ready_for_launch: true`), agents are automatically saved to `campaign_agent_library` table with prompts and voice configurations. Users can choose "Configure New Agent" (standard PE workflow) or "Use Previous Agent" (instant launch-ready) when creating campaigns. Reused agents bypass PE workflow entirely, setting `agent_configured=true`, `agent_tested=true`, `ready_for_launch=true` automatically. One active campaign per organization enforced via frontend validation. Test call requirement clearly communicated via persistent warning under launch button when `agent_tested=false`.
- **Campaign Messaging System**: Uses strict `sender_interface` validation (`'organization'` or `'prompt_engineer'`) for security and audit trails.
- **Campaign Deletion with Cleanup**: Deletes dependent `temp_call_details` records before deleting the campaign to prevent foreign key constraint violations.
- **Voice Configuration System (Oct 2025)**: Comprehensive AI voice selection with database persistence across campaign creation and prompt engineer configuration. Available voices: Kyle, Sophia, Ashley, Deborah. Voice selection saved via `CampaignService.createCampaign()` (line 117) and `ConfigureAgentModal` PATCH endpoint. `resolveVoiceId()` converts various voice input formats to Ultravox voice_id for API calls.
- **Test Call Race Condition Fix (Oct 2025)**: Fixed intermittent "unable to connect" errors on first test call attempt. TwiML handler (`/api/v1/voice`) now falls back to `temp_call_details` lookup + Ultravox API when call not in callTracker, eliminating race condition where Twilio webhook fires before callTracker update (index.js lines 368-396).
- **TwiML Voice URL Fix (Oct 2025)**: Corrected organization creation to use `/api/v1/voice` instead of `/api/v1/ai-agents/incoming` for TwiML app voice URL. Fixed in both `MasterOrganizationService.js` and `organization-routes.js`. All new organizations now use the correct endpoint for inbound call handling.
- **Phone Book Category UUID Integration (Oct 10, 2025)**: PhoneBookModal now fetches real category UUIDs from backend in database mode (`/api/v1/telephony/receptionists/:id/phone-book/categories`), replacing hardcoded string IDs. All components (form dropdown, entry list, category filter) use `categories.length > 0 ? categories : localCategories` pattern for consistent dual-mode support. Optional fields (email, department, extension, notes) only sent when non-empty to prevent validation errors. Database mode uses real UUIDs; creation wizard mode uses local categories.
- **Voice Display Fix (Oct 12, 2025)**: Fixed critical voice display bug where receptionist voices were not showing correctly. Backend GET /api/v1/ai-agents now properly joins voices table with comprehensive voice data (id, voice_id, name, gender, age, description, personality_traits, language, is_active). Frontend ReceptionistConfigurationModal now includes robust fallback logic for missing voice data using optional chaining and explicit array length checks. Corrected personality traits rendering to properly handle empty arrays. All receptionists now display correct voice names (Kyle, Sophia, Ashley, Deborah) from database instead of showing incorrect or missing voice information.
- **Voice Library RLS Fix (Oct 12, 2025)**: Fixed voice selection modal showing no voices. The GET /api/v1/voices endpoint was using SUPABASE_ANON_KEY which was blocked by Row Level Security policies on the voices table. Changed to SUPABASE_SERVICE_ROLE_KEY in voice-routes.js to bypass RLS for public voice data. Premium voice selection library now properly displays all 4 available voices (Kyle, Sophia, Ashley, Deborah) with video backgrounds and audio samples.
- **Campaign Prompt & Voice Loading Fix (Oct 13, 2025)**: Fixed critical bug where launched campaigns were using hardcoded fallback prompts instead of approved campaign-specific prompts. Autodialer now correctly loads campaign prompts from `organization_prompts` table using naming pattern `campaign_{campaignId}` instead of looking for generic AUTODIALER_AGENT prompts. Voice configuration now properly flows from campaigns.voice_config → callDetails.voice_config → ultravox.js voice selection. Implemented comprehensive logging for debugging campaign prompt and voice loading. All campaign calls now use the exact prompt and voice that was approved during configuration and testing.
- **Voice Card Video Display Fix (Oct 13, 2025)**: Fixed voice selection modal video backgrounds not displaying in campaign creation. VoiceCard component was incorrectly using `voice.voice_id` (UUID) instead of `voice.name` to lookup video assets. Changed to use `voice.name` for consistent video display across all voice selection modals (both campaign creation and receptionist configuration).
- **Campaign Test Access Control Fix (Oct 13, 2025)**: Fixed overly restrictive test call authorization blocking customers. Updated both frontend and backend:
  - **Frontend**: Changed `canManageTestCalls` in DraftCampaignManager from `isAdmin` only to `isAdmin || isAgentTested` to enable "Test Agent" button once PE publishes
  - **Backend**: Removed `requirePromptEngineer` middleware from `/api/v1/admin/campaigns/:campaignId/test-call` endpoint and added custom authorization logic allowing admins, prompt engineers, or customers (only after agent_tested=true). Customers can now test, approve, and launch campaigns through the complete workflow as designed.
- **PhoneBook Keyword AI Matching Fix (Oct 14, 2025)**: Fixed critical bug where AI receptionist transfer logic couldn't see search_keywords despite them being in the database. The `findAIMatch()` method in PhoneBookService.js was preparing contact data for the LLM but excluded the `search_keywords` array. Fixed by: (1) Adding `keywords: contact.search_keywords || []` to the contactList mapping (line 1220), and (2) Including keywords in the AI prompt template as `[Keywords: ${c.keywords.join(', ')}]` so the LLM can match caller phrases like "new case" to entries with ["new", "case"] keywords. This enables proper routing (e.g., "new case" → Intake Team vs "existing client" → Home Office) for law firm receptionists.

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