# lojiq AI - Voice & SMS Communication Platform

## Overview
lojiq AI is a comprehensive multi-tenant AI-powered communication platform designed for sales automation, lead engagement, and customer service. It integrates both AI-driven voice calls and SMS texting capabilities. The platform's core purpose is to streamline communication workflows, leverage AI for intelligent interactions, and enhance customer outreach and support. Key capabilities include AI-powered outbound calling campaigns, intelligent SMS drip campaigns, AI receptionist services, and comprehensive analytics for performance tracking and conversation insights.

## User Preferences
I prefer simple language and clear, concise explanations. I want iterative development with frequent, small updates rather than large, infrequent ones. Please ask for my approval before making any major architectural changes or introducing new external dependencies. I also prefer detailed explanations for complex features or decisions. Do not make changes to the `database_migrations` folder directly via code; all database migrations must be executed manually in the Supabase SQL Editor.

## System Architecture

### Technology Stack
**Backend:** Node.js with Express, Supabase (PostgreSQL), Twilio, Ultravox, OpenRouter (Gemini 2.0 Flash), Socket.io.
**Frontend:** React with Vite, Tailwind CSS, React Router, Framer Motion, Recharts, Lucide React.

### Core Architectural Patterns
- **Multi-tenant Architecture:** Data and features are isolated per organization using `organization_id` and Row-Level Security (RLS) in Supabase.
- **Internal Platform Features:** Certain features (like the Client Success Portal CRM) are internal-only for Lojiq staff and do NOT use organization scoping. These use RLS policies based on user roles (super_admin, master_admin, lojiq_internal) instead of organization_id.
- **Domain-Driven Design (Backend):** Codebase organized into logical domains (`campaigns`, `texting`, `telephony`, `analytics`).
- **Feature-Based Organization (Frontend):** Components and services grouped by feature.
- **API Versioning:** All API routes are versioned under `/api/v1/*`.
- **Real-time Communication:** Socket.io for instant updates.
- **AI Integration:** AI models are central to voice agents, text generation, message classification, and conversation analysis.

### UI/UX Design
- **Consistent Dark Glassmorphism Theme:** Uses `bg-slate-900/60 backdrop-blur-xl` for components, `border border-slate-700/40`, and `text-slate-100`/`text-slate-400`.
- **Responsive Design:** Mobile-first approach with various breakpoints and touch-friendly elements.
- **Animations:** Framer Motion for interactive UI elements.

### Technical Implementations
- **Security:** JWT authentication, RBAC, webhook signature validation (Twilio, Ultravox), A2P 10DLC enforcement, automatic STOP/START/HELP handling, DNC management, full audit trails.
- **Database Schema:** Core tables for organizations, users, campaigns, calls, DIDs, leads. Specific tables for texting conversations, messages, DNC, A2P registrations, drip campaigns, call follow-ups, receptionist configurations, voicemails, and analytics.
- **API Endpoints:** Versioned `/api/v1/*` endpoints for campaigns, texting conversations, DNC management, A2P 10DLC, drip campaigns, and webhooks (Ultravox, Twilio, SMS).


### Data Management Strategy
Supabase (PostgreSQL) is the primary database, utilizing Row-Level Security (RLS) and managing complex relationships. Webhook database operations bypass RLS using `supabaseServiceRole`.

### System Design Choices
- **UI/UX**: Features full viewport modals and user-friendly empty states for analytics.
- **Routing Architecture**: Main user dashboard is located at `/dashboard` route. The root path `/` automatically redirects to `/dashboard`. Route persistence logic maintains user's last visited page across sessions.
- **Theme Toggle System**: Toggleable light/dark theme with animated sun/moon icon positioned next to Lojiq logo in sidebar. Uses CSS variables for theme-aware styling, preserves the exact original dark theme (#0f172a), and offers a beautiful light theme with proper contrast. Theme preference persists via localStorage. All primary CTA buttons (Create a Campaign, Create a Receptionist) dynamically adapt their gradient colors, shadows, and borders based on the active theme for consistent premium aesthetics.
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
- **Partner Integration System**: Organization-scoped integrations for Salesforce (real-time intake, OAuth, retry queue) and Vicidial (enhanced campaign call transfer integration - automatically sends complete lead data with all 11 required fields immediately during transfer, before human agent picks up. Supports both legacy 6-field format and new 11-field format with backward compatibility. Non-blocking webhook delivery with comprehensive logging and error handling).
- **Real-Time Campaign Dashboard**: Utilizes Socket.IO for real-time updates, significantly reducing HTTP polling.
- **Twilio Sync Job Optimization**: Implements job locking with `isSyncing` flag and batch processing to prevent concurrent syncs and manage API load.
- **Organization Failure Tracking**: Automatic blacklisting of organizations after consecutive Twilio authentication failures to reduce unnecessary API calls.
- **WebSocket Performance**: Native binary packages (`bufferutil`, `utf-8-validate`) for improved WebSocket compression and validation performance.
- **SuperCharged Voice Campaigns**: AI-powered SMS on voicemail feature - automatically sends personalized, unique SMS messages using AI when calls go to voicemail. Uses template variables ({{Random_Name}}, {{campaign_topic}}) and AI instructions to generate natural-sounding follow-up messages that increase conversion rates.

- **Client Success Portal CRM**: **INTERNAL-ONLY** CRM system for Lojiq staff to track client organizations. Redesigned with modern compact interface featuring:
  - **Compact Table View**: Shows only essential columns (Client Name, Status, MRR, Contact Person, Next Action) with premium hover effects and inline quick-action buttons
  - **Slide-out Detail Panel**: Comprehensive client view with 4 tabs:
    - **Overview**: Complete client information with all 18 tracked fields
    - **Communications**: Full bidirectional call/SMS history timeline with filtering, recording playback, and transcript viewing
    - **Financial**: Billing, revenue, and contract details
    - **Activity**: Timeline of all client interactions
  - **Communication Hub**: Integrated Ultravox AI calling (one-click calls with pre-configured scripts: onboarding, support, demo, renewal, followup) and SMS composer with quick templates
  - **Advanced Filtering/Sorting**: Filter by Status and Priority; Sort by Name, Status, MRR, Last Contact, Date Added with ascending/descending toggle
  - **Role-Based Access Control**: Strict frontend and backend enforcement for super_admin, master_admin, and lojiq_internal roles with RLS policies
  - **Backend Services**: PortalCommunicationsService handles AI calling, SMS messaging, and retrieves complete bidirectional communication history
  - NOT organization-scoped - no organization_id column. Accessible without selecting an organization context.

- **User Profile Settings**: Comprehensive personal account settings page accessible via icon-only section in the sidebar (profile icon + theme toggle). Six-tab interface covering Account Information (profile picture, name, email, phone, timezone, password change), Notification Preferences (campaign, lead, call, voicemail, SMS, system notifications with granular delivery and frequency controls), Communication Preferences (language, date/time format, default caller ID), Integration Settings (calendar and CRM connection management), Security & Privacy (2FA, active sessions, login history), and Accessibility options. Backend API at `/api/v1/user/*` with server-side validation and proper Supabase Admin API usage for password changes. Database tables: `user_preferences`, `user_notification_preferences`, `user_communication_preferences`.

- **Custom Role Management System**: Multi-step Role Composer wizard for creating organization-scoped custom roles with granular permissions. Four-stage workflow: (1) Template Selection - choose from system templates, clone existing organization roles, or start from scratch; (2) Role Details - define role name and description with AI-powered description suggestions via OpenRouter (Gemini 2.0 Flash); (3) Permissions Management - select from categorized permissions with search, filtering, and bulk operations; (4) Review & Create - visual summary showing permission breakdown by category, stats dashboard, and role creation with automatic permission assignment. Features draft auto-save to localStorage, context-based state management via RoleComposerContext, real-time validation, and automatic roles list refresh on completion. Integrates seamlessly into UserManagement component with gradient-styled CTA button.

- **AI Tool Call Reliability System**: Comprehensive database fallback mechanism for Ultravox AI tool calls (`initiateTransfer` and `DoNotCallListAdd`) to handle server restarts and missing in-memory mappings. When the in-memory `callTracker.activeCalls` map doesn't contain the Ultravox call ID (due to server restart or tracking failures), both endpoints query the database using `ultravox_call_id` + `organization_id` to reconstruct complete call objects. Transfer endpoint uses 3-attempt exponential backoff retry (100ms→200ms→400ms) and auto-repairs the in-memory cache. DNC endpoint joins calls→leads tables to create fully-populated pseudo-call objects with all required fields (callSid, phoneNumber, leadData, organization_id, campaign_id, timestamps) for downstream CRM sync and logging. AMD webhook includes comprehensive diagnostic logging to verify `ultravox_call_id` database persistence.


### Feature Specifications
- **Voice Campaigns:** AI-powered outbound calling, campaign management, call transcription, intent detection, warm transfers, voice-to-text integration.
- **SMS Texting:** AI text generation and classification, conversation management, DNC enforcement, A2P 10DLC compliance, drip campaign system with admin approval, auto-call triggers for interested replies.
- **AI Receptionist:** Inbound call handling, time-based routing, voicemail management.
- **Analytics:** Call transcripts, campaign performance tracking, deal detection, conversation memory extraction.
- **Organizations:** Role-based access control, user management, industry templates.
- **CRM System:** **Internal-only** client relationship management for Lojiq staff in the Client Success Portal. Uses `lojiq_clients` table with spreadsheet-style data grid, inline editing, color-coded statuses, summary metrics, advanced filtering/sorting, and auto-calculated "Days Since Contact" field (backend-calculated). RLS restricts access to Lojiq internal staff only (super_admin/master_admin/lojiq_internal roles). No organization context required.


## External Dependencies

**Backend:**
- **Supabase:** PostgreSQL database and authentication.
- **Twilio:** Voice and SMS communication.
- **Ultravox:** AI voice agent integration.
- **OpenRouter:** Access to AI models (Gemini 2.0 Flash) for AI text generation.
- **Socket.io:** Real-time communication.

**Frontend:**
- **React with Vite:** Frontend framework.
- **Tailwind CSS:** Styling.
- **Framer Motion:** Animations.

**Integrations (Optional):**
- **Stripe:** Payment processing.
- **Salesforce:** CRM integration.
- **Zoom:** Meeting scheduling.