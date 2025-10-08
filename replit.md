# ClearVoice AI Backend System

## Overview
ClearVoice is an AI-powered voice communication platform providing automated receptionist services, outbound campaigns, and intelligent call management for businesses. It supports multi-tenant operations with AI voice agents, subscription billing, and comprehensive analytics. The platform enables AI receptionists to handle inbound calls, manage routing, process leads, and provide communication performance analytics across various industries like law firms, real estate, healthcare, and general business.

## User Preferences
Preferred communication style: Simple, everyday language.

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

### Notification System Architecture & Limitations

#### Current Implementation (Local Notifications)
The system includes a comprehensive notification framework with:
- **NotificationProvider**: React context for managing notification state
- **createCampaignNotification**: Helper functions for campaign-specific notifications  
- **Toast Notifications**: User-triggered toasts for assignment success and progress updates
- **Visual Integration**: NotificationProvider properly wrapped at app root level

#### Current Limitations & Future Enhancements Needed
**Real-time Notifications**: Current system only shows local toasts triggered by user actions. Multi-user real-time notifications require:
1. **Server-driven Updates**: Implement WebSocket/SSE or Supabase Realtime subscriptions
2. **Campaign Event Broadcasting**: Broadcast assignment/progress changes to all relevant users
3. **Cross-session Synchronization**: Ensure all users see updates without manual refresh
4. **Notification Center UI**: Build persistent notification center for viewing message history

**Implementation Strategy for Real-time**:
- Subscribe clients to campaign/notification table changes via Supabase Realtime
- On campaign assignment/progress events, dispatch to NotificationProvider and refresh affected records
- Build notification center component with unread counts and message persistence

### Security Architecture
**Role-Based Access Control (RBAC)**: The system implements secure role-based access control with server-side validation. Frontend role checking is for UX only - all security enforcement happens server-side with fresh database lookups to prevent role spoofing attacks. The `requirePromptEngineer` middleware validates both `prompt_engineer` and `master_admin` roles, ensuring unauthorized users cannot access prompt engineer endpoints even if they modify frontend localStorage.

**Authorization Pattern for Cross-Organization Access**: Users do not have `organization_id` in the users table. User-to-organization relationships are managed through the `user_roles` table. Campaign authorization follows this pattern:
1. **Check assigned_prompt_engineer_id**: Prompt engineers can work across organizations via campaign assignment
2. **Check system_role**: Master admins and prompt engineers have system-wide access
3. **Check organization membership**: Query the `user_roles` table (not `users.organization_id`) for organization-specific access

This pattern is implemented in:
- Campaign routes (approve, request-changes, voice-config endpoints)
- CampaignMessagingService.sendMessage
- All campaign-related authorization checks

**Critical**: Never use `users.organization_id` for authorization - it doesn't exist. Always use the three-tier check pattern above.

### Database Schema Updates
**Important**: All database schema changes must be provided as SQL scripts for the user to run directly in Supabase SQL Editor. Never attempt to update schemas through code or migration tools. Always provide complete SQL scripts with clear instructions.

## System Architecture

### Core Design Patterns
The backend employs a domain-driven monolithic architecture with six primary business domains (Organizations, Telephony, AI Agents, Billing, Analytics, Campaigns). It uses shared infrastructure for authentication, database access, and external integrations.

### Authentication & Authorization
The system uses Supabase Auth with JWT tokens for multi-layered authentication. Role-Based Access Control (RBAC) operates at system and organization levels, ensuring tenant isolation and supporting various roles from master admin to organization-specific permissions.

### Frontend Architecture
The frontend is a React-based application using TypeScript and Vite. It emphasizes reusability with Tailwind CSS for styling, Framer Motion for animations, and Zustand for state management. The UI adheres to modern SaaS design principles, offering responsive layouts and accessibility.

### AI Integration Architecture
AI voice agents integrate with Ultravox for voice processing, Twilio for telephony, and OpenAI for natural language understanding. The system supports voice selection, industry-specific prompt generation, and real-time conversation handling with transcript analysis. Key features include AI-powered scheduling with Google Calendar and Microsoft Outlook integration, and a universal phone book system for AI agents.

### Data Management Strategy
Supabase (PostgreSQL) serves as the primary database, implementing comprehensive row-level security. The data architecture manages complex relationships across organizations, users, AI agents, calls, and billing records, with a migration system for schema evolution.

### System Design Choices
- **Full Viewport Modal Pattern**: Modals use portal-based rendering with `createPortal(content, document.body)` for proper z-index stacking and full viewport coverage. Responsive classes `lg:ml-80` on both overlay and modal ensure full screen on mobile (< 1024px) and sidebar accommodation on desktop (>= 1024px). Pattern implemented in CampaignLeadsModal and ReceptionistCallHistoryModal. Key pattern: wrap modal content with `createPortal`, use `fixed inset-0 z-[100] lg:ml-80` on overlay, and `fixed left-4 right-4 top-8 bottom-8 z-[110] lg:ml-80` on modal container.
- **useEffect Dependency Best Practice**: When effects need to call callback functions, avoid including the callbacks themselves in dependency arrays. Instead, include the actual primitive dependencies that the callback uses. Example: Use `[isOpen, campaign?.id, organization?.id]` instead of `[isOpen, fetchLeads]` to prevent unstable reference issues and ensure proper execution on state changes.
- **Calendar Integration System**: Enterprise-grade implementation with Google Calendar and Microsoft Outlook integrations (OAuth, event sync, conflict detection). Features a Universal Calendar Manager with lazy loading and dynamic imports. Includes robust security (CSRF, HMAC-SHA256, AES-256-GCM).
- **Scheduler Tab**: Enhanced UI with react-big-calendar, providing List and Calendar views with dark theme support. Integrates with API using `fetchWithAuth`.
- **Universal Phone Book System**: Supports all AI agent types, including receptionists and campaign agents. Features enhanced `PhoneBookService.createPhoneBookForAgent` with validation for entries and categories, and secure organization validation to prevent data leakage. Includes comprehensive security enhancements for user-specific transfer capabilities, preventing cross-organization data linkage and ensuring secure transfer mode switching.
- **Per-Campaign AMD (Answering Machine Detection)**: Campaign-level voicemail screening configuration with enable_amd boolean flag (defaults true). Each campaign can independently control AMD settings via CampaignSettingsModal toggle. Backend autodialer uses `campaign.enable_amd !== false` guard to preserve historical default behavior. AMD flag flows: campaign → lead (_campaign_enable_amd) → call details → webhooks. Replaces deprecated SKIP_AMD environment variable with granular per-campaign control for cost optimization.
- **AI Receptionist Call History**: Complete per-receptionist call history viewing system. Users can view detailed call records directly from each receptionist card in the ReceptionistManager. Features include:
  - Per-receptionist call filtering with date range, status filters, and phone number search
  - Sortable table with pagination for large call volumes
  - Detailed call drawer with recording playback, call summaries, and transcript placeholders
  - Audio player with full controls (play/pause, seek, volume, speed adjustment)
  - State management that properly resets between calls to prevent audio playback bugs
  - Integration with existing CallHistoryService backend infrastructure
  - **Database ID Type Handling**: CallHistoryService.getCallDetails() and CallTranscriptService.getCallTranscript() implement smart ID type detection to avoid PostgREST type casting errors. When callId is numeric (bigint database ID), queries only the `id` field. When callId is UUID format (ultravox_call_id or call_sid), queries only string/UUID fields. This prevents "invalid input syntax for type bigint" errors when mixing ID types in OR clauses.
  - **Transcript/Summary Separation (2025-09-30)**: Implemented proper separation of AI-generated summaries and full conversation transcripts:
    - **calls.summary**: Stores short AI-generated call summary from Ultravox webhook (`shortSummary` field)
    - **calls.transcript**: Stores complete conversation text in "User: [text]\nAgent: [text]" format
    - **Ultravox Integration**: `getUltravoxCallTranscript()` fetches all messages via paginated Ultravox API (max 100 pages) and assembles complete conversation
    - **Webhook Processing**: ultravox-call-completion webhook stores summary immediately and only updates transcript when non-empty fetch succeeds, preserving existing data on transient failures
    - **Data Resilience**: Prevents overwriting good transcript data with null/empty values from failed API calls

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