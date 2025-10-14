# ClearVoice AI Backend System

## Overview
ClearVoice is an AI-powered voice communication platform designed to provide automated receptionist services, outbound campaigns, and intelligent call management for businesses. It supports multi-tenant operations, AI voice agents, subscription billing, and comprehensive analytics. The platform aims to deliver a robust, scalable, and intelligent communication solution for various industries, enabling AI receptionists to handle inbound calls, manage routing, process leads, and provide performance analytics.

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
- **Campaign Agent Library System**: Organization-scoped reusable campaign agents, allowing instant campaign launches for approved agents. Users have explicit control over saving agents to the library.
- **Campaign Messaging System**: Uses strict `sender_interface` validation for security and audit trails.
- **Campaign Deletion with Cleanup**: Deletes dependent `temp_call_details` records before deleting the campaign.
- **Voice Configuration System**: Comprehensive AI voice selection with database persistence. Available voices: Kyle, Sophia, Ashley, Deborah.
- **Test Call Race Condition Fix**: TwiML handler now falls back to `temp_call_details` lookup + Ultravox API when call not in callTracker, eliminating race conditions.
- **TwiML Voice URL Fix**: Corrected organization creation to use `/api/v1/voice` for TwiML app voice URL.
- **Phone Book Category UUID Integration**: PhoneBookModal now fetches real category UUIDs from the backend, replacing hardcoded string IDs for database mode.
- **Voice Display Fix**: Backend GET `/api/v1/ai-agents` now properly joins voices table with comprehensive voice data for correct display in the frontend.
- **Voice Library RLS Fix**: The GET `/api/v1/voices` endpoint uses `SUPABASE_SERVICE_ROLE_KEY` to bypass RLS for public voice data, ensuring voices are displayed.
- **Campaign Prompt & Voice Loading Fix**: Autodialer now correctly loads campaign prompts from `organization_prompts` and voice configuration flows from `campaigns.voice_config`.
- **Voice Card Video Display Fix**: `VoiceCard` component now uses `voice.name` for consistent video display across all voice selection modals.
- **Campaign Test Access Control Fix**: Updated both frontend and backend to allow customers to test, approve, and launch campaigns after the agent is tested.
- **PhoneBook Keyword AI Matching Fix**: The `findAIMatch()` method in `PhoneBookService.js` now includes `search_keywords` in the contact data and AI prompt template for proper routing.
- **Campaign Workflow State Display Fix (Oct 14, 2025)**: Fixed UI bug where Step 2 (Agent Configuration) was incorrectly showing as "In Progress" before Step 1 (Prompt Engineer Assignment) was complete. Added `isPromptEngineerAssigned` requirement to `isConfigurationInProgress` logic in DraftCampaignManager.tsx to ensure proper workflow progression visibility.
- **Campaign Workflow UX Enhancement (Oct 14, 2025)**: Enhanced Step 1 (Prompt Engineer Approval) to show active amber/yellow styling with animated spinner when leads are uploaded and awaiting assignment. This replaces the passive gray state with an "In Progress" visual that communicates work is being done, improving user perception of system responsiveness during the PE assignment queue.
- **Prompt Engineer Test Access Fix (Oct 14, 2025)**: Updated test button enablement logic in PromptEngineerWorkspace to allow testing after saving a draft configuration. Both the progress step "Test" button and the main "Test Agent" button now enable when `configuration_status` is set (e.g., 'draft'), even if `agent_configured` is still false. This allows prompt engineers to test agents immediately after saving draft configurations, while customers must still wait until the agent is fully tested (`agent_tested=true`).
- **TestAgentModal Role-Based Visibility (Oct 14, 2025)**: Implemented role-based UI gating in TestAgentModal to hide customer-only controls from prompt engineers. When userRole is 'prompt_engineer', the modal hides the "Save to Library" checkbox and "Approve & Launch"/"Request Changes" buttons. Test call button and guard logic updated to allow testing when either `agent_configured` is true OR `configuration_status` exists, enabling prompt engineers to test immediately after saving draft configurations. Master admins see all controls for full workflow access.
- **Stop Campaign Modal Theme Update (Oct 14, 2025)**: Redesigned the Stop Campaign confirmation modal to match the app's dark theme. Changed from white background to dark slate gradient with subtle red accent overlay, updated text to white/slate colors, styled buttons with dark theme borders and proper hover states, maintaining the destructive action styling for the stop button.
- **Campaign Agent Library Save Fix (Oct 14, 2025)**: Fixed critical bug where agents were never saved to the library when customers approved campaigns. The approval endpoint was using regular `supabase` client (RLS-protected) for SELECT queries, which blocked customer access to organization_prompts table. Updated to use `supabaseServiceRole` for ALL library-related queries (SELECT and INSERT) to bypass RLS consistently. Added proper error tracking and updated response to include `library_saved` and `library_error` fields for transparent feedback. Message now accurately reports "approved and saved to library" vs "approved but could not save to library".
- **Lead Upload Timeout Fix (Oct 14, 2025)**: Fixed bug where lead list upload button would become permanently disabled after clicking if the API request hung or timed out. Added 30-second timeout with AbortController to the AI parsing fetch request in CreateCampaignModal. When timeout occurs, `isParsingAI` state is properly reset in the finally block, and user receives clear error message: "Upload timeout - please try again with a smaller file or check your connection". This prevents the need to refresh the page when network requests fail to complete.
- **Draft Campaign Button Alignment Fix (Oct 14, 2025)**: Fixed layout issue where the "Launch Campaign" button was misaligned with the "Manage Leads" button due to tooltip text causing formatting problems. Restructured the button container in DraftCampaignManager to use a flex column wrapper that contains a horizontal row of buttons (Delete, Manage Leads, Launch Campaign) with the tooltip message positioned underneath without affecting button alignment. Buttons are now properly aligned and closer together (gap-3), with the tooltip cleanly displayed below.
- **Campaign Approval Response Handling Fix (Oct 14, 2025)**: Fixed critical bug where the frontend showed misleading success messages when approving campaigns. TestAgentModal was displaying "approved and saved to your agent library" based on checkbox state rather than the actual backend response. Updated to read the backend's response JSON and use the `message`, `library_saved`, and `library_error` fields from the API response. Success message now accurately reflects whether the library save succeeded or failed, with warning notifications shown when library save fails but approval succeeds.
- **Campaign Agent Library Undefined Variable Fix (Oct 14, 2025)**: Fixed critical bug preventing agents from being saved to the campaign_agent_library table. The approval endpoint was referencing `supabaseServiceRole` which was undefined - the actual client in campaigns-routes.js is named `supabase` but already uses SERVICE_ROLE_KEY for full permissions. Updated all three database queries (organization_prompts SELECT, campaigns SELECT, campaign_agent_library INSERT) to use the correctly-named `supabase` client, enabling successful library saves when customers approve campaigns.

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