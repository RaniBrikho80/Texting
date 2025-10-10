# ClearVoice AI Backend System

## Overview
ClearVoice is an AI-powered voice communication platform designed to provide automated receptionist services, run outbound campaigns, and manage intelligent calls for businesses. It supports multi-tenant operations with AI voice agents, subscription billing, and comprehensive analytics. The platform enables AI receptionists to handle inbound calls, manage routing, process leads, and deliver communication performance analytics across various industries such as law firms, real estate, healthcare, and general business.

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
The backend employs a domain-driven monolithic architecture with six primary business domains (Organizations, Telephony, AI Agents, Billing, Analytics, Campaigns). It uses shared infrastructure for authentication, database access, and external integrations.

### Authentication & Authorization
The system uses Supabase Auth with JWT tokens for multi-layered authentication. Role-Based Access Control (RBAC) operates at system and organization levels, ensuring tenant isolation and supporting various roles from master admin to organization-specific permissions. Frontend role checking is for UX only; all security enforcement is server-side with fresh database lookups.

### Frontend Architecture
The frontend is a React-based application using TypeScript and Vite. It emphasizes reusability with Tailwind CSS for styling, Framer Motion for animations, and Zustand for state management, adhering to modern SaaS design principles.

### AI Integration Architecture
AI voice agents integrate with Ultravox for voice processing, Twilio for telephony, and OpenAI for natural language understanding. The system supports voice selection, industry-specific prompt generation, and real-time conversation handling with transcript analysis, including AI-powered scheduling with Google Calendar and Microsoft Outlook integration.

### Data Management Strategy
Supabase (PostgreSQL) serves as the primary database, implementing comprehensive row-level security and managing complex relationships across organizations, users, AI agents, calls, and billing records.

### System Design Choices
- **Full Viewport Modal Pattern**: Modals use portal-based rendering with `createPortal(content, document.body)` for proper z-index stacking and full viewport coverage. This ensures consistent behavior regardless of where the modal is triggered from in the DOM hierarchy. They are responsive, accommodating sidebars on desktop and full screen on mobile. Multi-step modals use useEffect with scrollContainerRef to auto-scroll to top (smooth scrollTo behavior) when step changes for improved navigation UX.
- **Empty State Consistency**: Analytics charts display user-friendly empty state messages when no data is available (e.g., "No call completion data available", "No daily activity data available"), ensuring consistent UX across all visualization components.
- **`useEffect` Dependency Best Practice**: Effects calling callback functions should include only the primitive dependencies the callback uses, not the callback itself, to prevent unstable reference issues.
- **Calendar Integration System**: Enterprise-grade Google Calendar and Microsoft Outlook integrations (OAuth, event sync, conflict detection) with a Universal Calendar Manager featuring lazy loading, dynamic imports, and robust security.
- **Scheduler Tab**: Enhanced UI with `react-big-calendar`, offering List and Calendar views with dark theme support and API integration via `fetchWithAuth`.
- **Universal Phone Book System**: Supports all AI agent types with validation for entries/categories and secure organization validation to prevent data leakage. Includes security enhancements for user-specific transfer capabilities.
- **Per-Campaign AMD (Answering Machine Detection)**: Campaign-level voicemail screening configuration with an `enable_amd` boolean flag, allowing each campaign to independently control AMD settings. This replaces a deprecated environment variable with granular control.
- **Webhook Race Condition Prevention (temp_id Pattern)**: A system-wide pattern where a `temp_call_details` record is created before making a Twilio call. This `temp_id` is included in the `statusCallback` URL, allowing webhooks to look up `organization_id` via the `temp_id` to prevent "organization_id not found" errors and ensure proper billing/tracking.
  - **Schema Evolution (Oct 2025)**: Migrated from JSONB `call_details` column to individual columns (`campaign_id`, `ultravox_call_id`, `from_did`, `to_number`, `transfer_mode`, `transfer_number`) for improved query performance and webhook reliability. Both manual dialer and campaign autodialer now use the new schema format, with backwards compatibility maintained via optional `call_details` JSONB column.
  - **Critical Pattern**: ALL call initiation code (manual dialer, campaign autodialer, receptionist calls) MUST create temp_call_details records using individual columns, not just JSONB, to ensure billing webhooks can match calls to organizations.
- **AI Receptionist Call History**: A per-receptionist call history viewing system accessible from the ReceptionistManager, featuring detailed call records with filtering, sorting, pagination, recording playback, call summaries, and transcript integration. It includes smart ID type detection in `CallHistoryService.getCallDetails()` and `CallTranscriptService.getCallTranscript()` to avoid PostgREST type casting errors.
- **Transcript/Summary Separation**: AI-generated summaries (`calls.summary`) are stored separately from full conversation transcripts (`calls.transcript`), with robust Ultravox integration to fetch and assemble complete conversation texts, ensuring data resilience during webhook processing.
- **Deployment Configuration (Oct 2025)**: Backend deployed as **Reserved VM** (not Autoscale) to support continuous background jobs (Twilio syncs every 10s, autodialer loops, schedulers). Server startup optimized: `server.listen()` runs immediately for instant health checks, while expensive operations (cleanup, autodialer init, campaign auto-start) defer to `setImmediate()` post-listen. Lightweight `/` health endpoint returns simple JSON with no DB queries.
- **RLS Bypass for Webhooks (Oct 2025)**: All webhook database operations use `supabaseServiceRole` (service role key) instead of anon client to bypass Row Level Security policies. This ensures webhooks can read/update call records for billing without RLS blocking. Critical for campaign billing where webhooks need organization_id lookups. Twilio signature validation provides security layer.
- **Dual Billing System (Twilio + Ultravox)**: Comprehensive billing for all call types (manual dialer, campaign autodialer, AI receptionist) with dual webhook processing:
  - **Twilio Billing**: $0.02/minute with per-second accuracy and $0.01 minimum charge. Billed on call completion webhook.
  - **Ultravox Billing**: $0.15/minute with 1-minute minimum charge. Uses Ultravox's official `billedDuration` field (provided in 6-second increments) to ensure exact billing accuracy matching Ultravox's charges. Falls back to timestamp calculation if `billedDuration` is unavailable.
  - **Billing Flow**: Call completion triggers both Twilio and Ultravox billing via `ComprehensiveBilling` service, with auto-deduction from organization balance and detailed billing metadata tracking.
  - **Critical Implementation**: Ultravox completion webhook (`ultravox-call-completion.js`) parses `billedDuration` format (e.g., "24s", "1m36s") via `parseUltravoxBilledDuration()` utility function to match Ultravox's 6-second billing increments exactly.
- **Campaign Draft Progressive Workflow (Oct 2025)**: Redesigned campaign setup UX with clear step-by-step progression:
  - **Lead Management**: Moved to header button (between Delete and Launch Campaign) for quick access, showing lead count
  - **3-Step Workflow Cards**: Sequential setup steps with visual hierarchy:
    - Step 1: Prompt Engineer Approval (assigned/pending status)
    - Step 2: Agent Configuration (locked until Step 1 complete)
    - Step 3: Test Calls (locked until Step 2 complete, includes "Start Test" button)
  - **Visual Design**: Step numbers (1, 2, 3) always visible with checkmark badges overlaying numbers when complete, vertical connecting line centered between step circles, locked states display reduced opacity
  - **Brand Consistency**: Draft campaign icons use platform blue/indigo gradient (from-blue-500 to-indigo-600) instead of yellow/amber for brand alignment
  - **Spacing**: Text content has 80px left padding (pl-20) for comfortable spacing from step circles, connecting line positioned at left-[40px] to center on 48px circles
  - **Completion Flow**: Each step must be completed before the next unlocks, creating clear progression toward campaign launch
- **Campaign Messaging System (Oct 2025)**: Campaign messaging uses strict sender_interface validation for security and audit trails:
  - **Valid Sender Interfaces**: Only `'organization'` or `'prompt_engineer'` are permitted (validated in CampaignMessagingService.js line 160-162)
  - **sendMessage Function Signature**: Takes 6 parameters: (campaignId, senderId, recipientId, senderRole, body, senderInterface)
  - **Request Changes Flow**: When organizations request changes via Test Agent modal, passes senderRole='customer' (user's system role) and senderInterface='organization' (interface used) as 6th parameter (fixed Oct 2025 - was missing senderInterface parameter)
  - **Message API**: Frontend sends messages via POST /api/v1/admin/campaigns/:campaignId/messages with explicit sender_interface in request body, validated server-side
- **Campaign Deletion with Cleanup (Oct 2025)**: Campaign deletion now properly cleans up dependent records to prevent foreign key constraint violations:
  - **Cleanup Order**: Deletes all `temp_call_details` records (from test calls) before deleting the campaign itself
  - **Error Handling**: Logs cleanup failures but continues with deletion to surface any remaining constraint issues
  - **Data Integrity**: Prevents "violates foreign key constraint temp_call_details_campaign_id_fkey" errors during draft campaign deletion
  - **Implementation**: CampaignService.deleteCampaign() performs dependency cleanup before campaign removal (CampaignService.js lines 284-292)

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