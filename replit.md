# lojiq AI - Voice & SMS Communication Platform

## Overview
lojiq AI is a multi-tenant, AI-powered communication platform for sales automation, lead engagement, and customer service. It integrates AI-driven voice calls and SMS texting to streamline communication, enhance customer outreach, and provide intelligent interactions. Key capabilities include AI-powered outbound calling, intelligent SMS drip campaigns, AI receptionist services, and comprehensive analytics. The platform’s purpose is to leverage AI to drive sales growth, improve customer support, and provide a competitive edge in automated communication.

## User Preferences
I prefer simple language and clear, concise explanations. I want iterative development with frequent, small updates rather than large, infrequent ones. Please ask for my approval before making any major architectural changes or introducing new external dependencies. I also prefer detailed explanations for complex features or decisions. Do not make changes to the `database_migrations` folder directly via code; all database migrations must be executed manually in the Supabase SQL Editor.

## System Architecture

### UI/UX Decisions
- **Dark Glassmorphism Theme:** Consistent dark glassmorphism theme with responsive design and Framer Motion animations.
- **Theme Toggle System:** Toggleable light/dark theme.
- **Client Success Portal CRM:** Internal CRM / Client Success Portal with compact views, compact table view, slide-out detail panel, communication hub, filtering/sorting, and role-based access.
- **User Profile Settings:** Managed via a comprehensive six-tab account/profile settings interface.
- **Custom Role Management:** Multi-step wizard with AI suggestions for creating organization-scoped roles.
- **AI Campaign Intake Chatbot UI:** Premium orange-themed UI with pulsing AI avatar, particle background, glass-morphism message bubbles, and ChatGPT-like “thinking” animation.

### Technical Implementations
- **Core Architecture:** Multi-tenancy via Supabase RLS; Domain-Driven Design (backend); Feature-Based Organization (frontend); API versioning; real-time communication (Socket.io); central AI integration.
- **Security:** JWT authentication; RBAC; webhook validation; A2P 10DLC; DNC management; audit trails.
- **Database:** Supabase (PostgreSQL) with RLS for data isolation. Use the quick query script or inline Node.js scripts with Supabase client to **READ ONLY** from the database. Do not rely on migration files alone to understand database state. The Replit SQL tool connects to a different database - always use Supabase client for accurate queries.
  - **Quick Query Script:** Use `back-end/ClearVoice-Backend-Server/supabase-quick-query.sh <table_name> [columns] [limit]` for simple table queries (e.g., `./supabase-quick-query.sh users "id, email, full_name" 10`).
  - **CRITICAL: Database modifications are FORBIDDEN via code.** The agent must NEVER execute INSERT, UPDATE, DELETE, or any other data-modifying operations via Node.js scripts or any other method.
  - **For any database modifications:** Provide SQL scripts to the user so they can paste and execute them manually in the Supabase SQL Editor dashboard.

- **Billing & Subscriptions:**
  - Itemized billing with **per-second accuracy**, **negative balance support**, and **auto-recharge** for continuous campaign operation.
  - Auto-recharge supports configurable thresholds and debouncing; includes robust negative balance enforcement.
  - Email notifications and grace-period handling for failed payments; metered charges allow negative balances to ensure usage is recorded.
  - Subscriptions are **organization-based**, managed via the `organization_subscriptions` table with Stripe integration and webhook synchronization.
  - **Service Types:** 4 service types (AI Receptionist, Custom Agents, Outbound Campaigns, Enterprise). Enterprise is a separate service with a "Contact Sales" flow rather than self-service checkout.
  - **Plan Tiers:** Each service (except Enterprise) has 3 plan tiers: Starter, Basic, and Professional.
  - **Billing Cycles:** Monthly and Annual options with live Stripe price IDs.
  - **Enterprise Flow:** Users selecting Enterprise service are shown an interest form (organization name, contact info, company size, expected call volume, use case). Submissions are stored in `enterprise_interest` table for sales follow-up.
  - **Billing Category Breakdown:** Usage and transactions are categorized into 5 types: `outbound_calling` (campaign calls), `inbound_calling` (receptionist/AI agent calls), `cps_capacity` (tiered monthly CPS fee), `sms` (text messaging), and `did_rental` (phone number rentals). API endpoint: `GET /api/v1/billing/enterprise/usage/category-breakdown`.
  - **Promotional Codes:** Trial-based promo codes support first-month-free offers. Active codes include `FREEMONTH` (30-day trial for receptionist plans).
  - Pending migrations (manual, execute in Supabase SQL Editor):
    - `database_migrations/20260114_add_billing_category.sql`
    - `database_migrations/20260115_enterprise_interest.sql`
    - `database_migrations/20260115_freemonth_promo_code.sql`

- **Campaign Management & Prompting:**
  - Simplified 2-step workflow, reusable agent library, KPI tracking, and flexible scheduling (including weekly scheduling where applicable).
  - Unified messaging system for prompt engineering.

- **AI Receptionist Workflow & Scheduling:**
  - Four-stage lifecycle with self-service configuration and (where applicable) prompt engineer review + review notifications.
  - Supports VIP transfers, phone books, voicemail, business hours, and after-hours routing.
  - **After-hours routing** options include voicemail, custom messages, number transfers, or 24/7 AI availability.
  - **Business Hours vs Receptionist Operation Hours:** Separate configurations for (1) company operating hours displayed to callers and (2) hours when the AI actually answers calls, using a click-and-drag `TimeGridSelector` UI.
  - **Multi-Behavior Scheduling (“Paint” Grid):** Hours & Schedule supports per-slot behavior configuration via a color-coded legend. Users can paint behaviors (AI Active, After-Hours, Voicemail, Custom Message, Transfer) onto individual 30-minute blocks. Stored in `behavior_schedule` JSONB (7x32 grid).
  - **Contextual Notification Settings:** Notification Settings panel dynamically shows only options relevant to behaviors painted on the grid (Voicemail, Custom Message, Transfer). When no configurable behaviors are painted, default is “AI Available 24/7”.
  - Pending migration (manual): `database_migrations/20260112_add_behavior_schedule.sql` must be executed in Supabase SQL Editor.
  - Email intake for AI Receptionist is configurable with prompt engineer approval.

- **Isolated Dev Environment:**
  - Organization-aware webhook routing and a development mode for disabling outbound services.

- **Deal Detection & CRM:**
  - AI-detected potential deals with campaign-specific detection, AI confidence scores, and action request detection (text, email, callback) from transcripts.
  - CRM pipeline integration from AI-detected deals into an active pipeline; automated email notifications as applicable.

- **Call Handling, Transfers, and Reliability:**
  - Robust call transfer reliability with fallback systems, AMD webhook integration, and error handling.
  - AI tool call reliability via database fallback and retry mechanisms for Ultravox tool calls.
  - Call protection safeguards against stale/unwanted calls and infinite transfer loops.

- **AI Intake & Lead Collection:**
  - Enhanced lead collection via Gemini 2.0 Flash chatbot for consultative lead gathering.
  - AI Campaign Intake Chatbot uses OpenRouter/Gemini 3 Pro for conversational campaign setup / campaign creation.

- **Phone Number Provisioning & Admin Controls:**
  - Premium phone number provisioning supports multi-step bulk purchasing.
  - Master Admin DID Management for comprehensive phone number administration.

- **Multi-Provider Messaging & Delivery Control:**
  - Scheduled SMS campaigns with lead uploads, AI personalization, and DNC filtering.
  - AI Journeys for intent-based messaging using OpenRouter/Gemini 2.0 Flash across **8 intent types** and **5 brand voice modifiers**.
  - Multi-provider SMS architecture supports Twilio and Telnyx, with `MessagingProviderResolver` for routing (capabilities matrix, automatic failover with sliding window failure tracking, and use-case based provider selection).
  - **Campaign Delivery Control Center (Schedule tab):** Unified dispatch management across all campaign types with:
    - Live activity heatmap
    - Queue visualization columns (Pending/Queued/Sending/Delivered/Failed)
    - DID capacity “fuel gauge”
    - Sparkline performance charts
    - Progress rings for campaign completion
    - Pause/resume controls
    - `ThrottleControlPanel` modal for per-campaign rate limiting (messages/min, messages/hour, daily max), send window configuration (HH:MM:SS normalization), timezone selection, and active day toggles
  - Frontend sends camelCase payloads; `CampaignDispatchService` converts to snake_case before Supabase writes.
  - Client-side validation prevents inverted time windows and requires at least one active day.
  - A2P compliance status is displayed in real time with resilient response parsing.

- **Compliance & Throttling:**
  - TCPA compliance enforced with timezone-based calling hour restrictions and an API for compliance checks.
  - DNC management and a legal document system with versioning and user acceptance tracking.
  - Twilio sub-account CPS throttling at the sub-account level (default 1 CPS), with master admin controls for organization-specific CPS limits, campaign-level dial rate control, and audit history.

- **Dashboards, Performance, and Sync:**
  - Real-time dashboard using Socket.IO for live campaign updates, parallel API fetching, and enhanced progress bar calculations.
  - Accurate campaign progress calculation showing truly completed leads based on specific criteria.
  - Twilio Sync optimization via job locking and batch processing.
  - WebSocket performance improvements via native binary packages for compression and validation.
  - Organization failure tracking with automatic blacklisting for authentication failures.
  - Lojiq internal organization with billing bypass for internal operations.
  - Master Admin dashboards for real-time financial KPIs (Weekly Top-Up Revenue, MRR, and growth comparisons).

- **Partner Integrations:**
  - Real-time intake and lead delivery integrations with Salesforce, Vicidial, and GoHighLevel.

- **Prompt Engineer Ops:**
  - Prompt engineer shift management ensures only on-shift engineers receive new assignments and notifications.

- **Notifications:**
  - Real-time SMS notification system (Twilio) for critical event alerts (deal detection, auto-recharge, low balance, payment failures), user preferences for delivery method/frequency, and a Master Admin SMS Broadcast Panel.

- **Inbound Agents Interface:**
  - Redesigned inbound page with two tabs: AI Receptionists and Custom Agents.
  - Custom Agents have feature parity with AI Receptionists, including Agent Config (admin-only), Configure, Call History, Voicemail, and Analytics.
  - Both agent types share the underlying `ai_agents` table and voicemail system via `receptionist_agent_id` FK.
  - Custom Agents include enhanced prompt engineering and an AI-powered intake chat for requirements gathering.

- **Unified Appointment Booking System:**
  - Comprehensive appointment management for AI agents and manual scheduling with various source types and fulfillment modes.
  - Supports external calendar sync capabilities.
  - Scheduler page shows a unified view of scheduled calls and appointments with tab filtering (All/Scheduled Calls/Appointments), type styling (emerald for appointments, indigo for scheduled calls), and source indicators (e.g., “AI Receptionist” for inbound bookings).

- **AI Brief System:**
  - Links AI Consultant sessions to agents and campaigns via `intake_session_id`.
  - Displays formatted consultation summaries in the Configure Agent modal “AI Brief” tab.
  - `IntakeSummaryService` normalizes extracted data into structured sections (Business Profile, Call Handling, Brand Voice, etc.) for prompt engineers to review.
  - Pending migration (manual): `database_migrations/20260109_intake_session_linking.sql` must be executed in Supabase SQL Editor.

### Feature Specifications
- **Voice Campaigns:** AI-powered outbound, transcription, intent detection, warm transfers.
- **SMS Texting:** AI text generation/classification, DNC, A2P 10DLC, drip campaigns, AI Journeys (intent-based AI-powered messaging), scheduled bulk SMS campaigns with lead file uploads, auto-call triggers.
- **AI Receptionist:** Inbound handling, time-based routing, voicemail with comprehensive management (settings panel, notification email customization, bulk operations, CSV/ZIP export with audio).
- **Analytics:** Call transcripts, campaign performance, deal detection.
- **Organizations:** RBAC, user management, industry templates.

## External Dependencies

**Backend:**
- **Supabase:** Database, Authentication.
- **Twilio:** Voice, SMS communication.
- **Telnyx:** Alternative SMS provider (configurable per organization).
- **Ultravox:** AI voice agent integration.
- **OpenRouter:** AI models (Gemini 2.0 Flash, Gemini 3 Pro, Claude Sonnet 4.5).
- **Socket.io:** Real-time communication.

**Frontend:**
- **React with Vite:** Frontend framework.
- **Tailwind CSS:** Styling.
- **Framer Motion:** Animations.

**Integrations:**
- **Stripe:** Payment processing.
- **Salesforce:** CRM integration.
- **Vicidial:** Lead data transfer.
- **GoHighLevel:** Lead delivery.
- **Google Calendar:** External calendar sync.
- **Microsoft Outlook/365:** External calendar sync.
- **Calendly:** External calendar sync.