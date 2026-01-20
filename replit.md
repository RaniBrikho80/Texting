# lojiq AI - Voice & SMS Communication Platform

## Overview
lojiq AI is a multi-tenant, AI-powered communication platform designed for sales automation, lead engagement, and customer service. It leverages AI-driven voice calls and SMS texting to enhance customer outreach, streamline communication, and provide intelligent interactions. The platform aims to drive sales growth, improve customer support, and offer a competitive edge in automated communication through features like AI-powered outbound calling, intelligent SMS drip campaigns, AI receptionist services, and comprehensive analytics.

## User Preferences
I prefer simple language and clear, concise explanations. I want iterative development with frequent, small updates rather than large, infrequent ones. Please ask for my approval before making any major architectural changes or introducing new external dependencies. I also prefer detailed explanations for complex features or decisions. Do not make changes to the `database_migrations` folder directly via code; all database migrations must be executed manually in the Supabase SQL Editor.

## System Architecture

### UI/UX Decisions
- **Theming:** Consistent dark glassmorphism theme with responsive design, Framer Motion animations, and a toggleable light/dark theme system.
- **Client Success Portal CRM:** Features compact views, a compact table, slide-out detail panel, communication hub, filtering/sorting, and role-based access.
- **User Management:** Comprehensive six-tab account/profile settings interface and a multi-step wizard for custom role creation with AI suggestions.
- **AI Campaign Intake Chatbot:** Premium orange-themed UI with a pulsing AI avatar, particle background, glass-morphism message bubbles, and ChatGPT-like thinking animation.

### Technical Implementations
- **Core Architecture:** Multi-tenancy via Supabase RLS, Domain-Driven Design (backend), Feature-Based Organization (frontend), API versioning, real-time communication (Socket.io), and central AI integration.
- **Security:** JWT authentication, RBAC, webhook validation, A2P 10DLC, DNC management, and audit trails.

- **Database:** Supabase (PostgreSQL) with RLS for data isolation. **CRITICAL: Database modifications are FORBIDDEN via code.** All database changes must be provided as SQL scripts for manual execution in the Supabase SQL Editor. Only read operations are permitted via Node.js scripts or `supabase-quick-query.sh`. **CRITICAL: NEVER use the Replit SQL tool (execute_sql_tool) to query the database. ALWAYS use `./back-end/ClearVoice-Backend-Server/supabase-quick-query.sh` for database queries.**
- **Billing & Subscriptions:** Itemized billing with per-second accuracy, negative balance support, auto-recharge, and robust notifications. Supports organization-based subscriptions, Stripe integration, and webhook synchronization. Offers four service types (AI Receptionist, Custom Agents, Outbound Campaigns, Enterprise) with three plan tiers (Starter, Basic, Professional) for self-service options. Enterprise has a "Contact Sales" flow. Billing categories include `outbound_calling`, `inbound_calling`, `cps_capacity`, `sms`, and `did_rental`. Supports trial-based promotional codes. **Subscription DID Billing:** For subscription orgs, DID provisioning costs are tracked in `did_usage_records` with `billed_at=NULL`, and auto-charged via Stripe when pending costs exceed $50 threshold. **Production Optimizations:** Stripe client singleton prevents repeated initialization, billing checks use 15-min per-org cooldowns, and permission denial logs are rate-limited to reduce spam. **Usage Category Breakdown:** Date range picker with presets (Last 7/30/90 days, This Month, Last Month, Custom range) for billing analytics. Parallel query approach for performance; production RPC function available at `database_scripts/get_usage_category_aggregates.sql` for high-volume orgs.

- **Campaign Management & Prompting:** Simplified two-step workflow, reusable agent library, KPI tracking, and flexible scheduling. Unified messaging system for prompt engineering.
- **AI Receptionist Workflow & Scheduling:** Four-stage lifecycle with self-service configuration. Supports VIP transfers, phone books, voicemail, business hours, and after-hours routing. Features a multi-behavior scheduling "paint" grid for configuring 30-minute blocks with behaviors like AI Active, After-Hours, Voicemail, Custom Message, or Transfer. Contextual notification settings adapt to configured behaviors.
- **Isolated Dev Environment:** Organization-aware webhook routing and a development mode to disable outbound services.
- **Deal Detection & CRM:** AI-detected potential deals with campaign-specific detection, AI confidence scores, and action request detection from transcripts. Integrates with CRM pipelines and sends automated email notifications.
- **Call Handling, Transfers, and Reliability:** Robust call transfer reliability with fallback systems, AMD webhook integration, and error handling. AI tool call reliability via database fallback and retry mechanisms. Call protection safeguards against stale/unwanted calls and infinite transfer loops.
- **AI Intake & Lead Collection:** Enhanced lead collection via Gemini 2.0 Flash chatbot for consultative lead gathering. AI Campaign Intake Chatbot uses OpenRouter/Gemini 3 Pro for conversational campaign setup.
- **Phone Number Provisioning & Admin Controls:** Premium phone number provisioning with multi-step bulk purchasing and Master Admin DID Management.
- **Multi-Provider Messaging & Delivery Control:** Scheduled SMS campaigns with lead uploads, AI personalization, and DNC filtering. AI Journeys use OpenRouter/Gemini 2.0 Flash for intent-based messaging across 8 intent types and 5 brand voice modifiers. Multi-provider SMS architecture supports Twilio and Telnyx with automatic failover and use-case based provider selection. Telnyx is the default provider for notifications and new SMS sends. Features a Campaign Delivery Control Center with live activity heatmap, queue visualization, DID capacity, sparkline performance charts, progress rings, and pause/resume controls. Includes a `ThrottleControlPanel` for per-campaign rate limiting, send window configuration, timezone selection, and active day toggles. **Telnyx Messaging Infrastructure:** Uses messaging profiles (not sub-accounts) for A2P brand/campaign registration. Each phone number links to a `telnyx_messaging_profile_id` for proper routing. The `telnyx_messaging_profiles` table stores profile IDs with associated A2P brand and campaign IDs.
- **Compliance & Throttling:** TCPA compliance with timezone-based calling hour restrictions. DNC management and a legal document system. Twilio sub-account CPS throttling with master admin controls for organization-specific limits and campaign-level dial rate control.
- **Dashboards, Performance, and Sync:** Real-time dashboards using Socket.IO for live campaign updates, parallel API fetching, and accurate campaign progress calculations. Twilio Sync optimization via job locking and batch processing. WebSocket performance improvements. Organization failure tracking with automatic blacklisting. Lojiq internal organization with billing bypass. Master Admin dashboards for financial KPIs. **Performance Optimizations:** PostgreSQL RPC functions replace in-memory aggregation for high-volume data: `get_usage_category_aggregates` for billing breakdown, `get_campaign_dashboard_metrics` for campaign stats, `get_campaign_progress_aggregates` for campaign progress (replaces 45+ sequential batch queries with single DB call). RPC-first approach with automatic fallback to parallel queries. Scripts at `database_scripts/`. **Reporting Cache Layer:** In-memory caching for reporting endpoints (15s TTL for campaign metrics, 20s TTL for org summary, 60s for campaign progress) with automatic cleanup (max 100 entries, TTL eviction). **Background Job Optimization:** Stale call cleanup limited to 48-hour window and 100 records max; talk time metrics queries run in parallel with 2000-row sample limit instead of 10,000. **Database Indexes Required:** Run `database_scripts/calls_table_indexes.sql` in Supabase SQL Editor to create critical indexes for the `calls` table (organization_id, created_at, status, campaign_id).
- **Partner Integrations:** Real-time intake and lead delivery integrations.

- **Prompt Engineer Agent Factory:** Organization-centered workspace for prompt engineers with search, SLA-based color-coded work queue badges, and detail views showing Work Queue, Agent Library (saved/reusable agents), and Agent History tabs. Shows ALL unconfigured campaigns/receptionists/custom agents without requiring assignment. Includes organization-scoped full prompt retrieval for security. Custom agents are gated from ConfigureAgentModal with redirect to Inbound Agents page. Features SLA-aware work queue with 2-hour deadline tracking (30min high, 60min urgent, 120min breach, 240min critical breach), live countdown timers (updates every minute), waiting time display, and color-coded status badges (normal/high/urgent/breach/critical_breach) with pulsing animations for overdue items. Organization cards show SLA urgency with color-coded borders (red for overdue, orange for urgent), overdue count badges, and oldest age indicators.
- **SLA Alert System:** Background job runs every 10 minutes to check work queue items, sends SMS alerts to prompt engineers with escalation tiers (standard/high/critical), includes 30-minute deduplication cooldown.
- **Business Hours Awareness:** Alerts only send during configured working hours (default 10am-5pm EST/America/New_York), with Master Admin UI to configure start/end hours.
- **Snooze Functionality:** Prompt engineers can snooze work items for 30min/1hr/2hr/4hr (4-hour max cap enforced), snoozed items are excluded from alerts until snooze expires, with snooze/resume buttons in work queue UI. **Auto-Save System:** Automatically saves agent configurations to the Agent Library when customers accept (not PE/admins), with idempotency checks via source IDs to prevent duplicates.
- **Notifications:** Real-time SMS notification system (Twilio) for critical event alerts. User preferences for delivery method/frequency, and a Master Admin SMS Broadcast Panel. End of Day Deals Summary sends a daily notification at end-of-business hours (or 5pm default) with metrics breakdown by campaign and AI-ranked top 10 deals based on confidence scores and deal values. Supports organization-specific timezones and weekend delivery based on active campaigns.
- **Inbound Agents Interface:** Redesigned inbound page with tabs for AI Receptionists and Custom Agents, offering feature parity including Agent Config, Configure, Call History, Voicemail, and Analytics. Custom Agents include enhanced prompt engineering and an AI-powered intake chat.
- **Unified Appointment Booking System:** Comprehensive appointment management for AI agents and manual scheduling with various source types and fulfillment modes. Supports external calendar sync capabilities. The scheduler page provides a unified view with filtering, type styling, and source indicators.
- **AI Brief System:** Links AI Consultant sessions to agents and campaigns via `intake_session_id`. Displays formatted consultation summaries in the Configure Agent modal “AI Brief” tab, normalized by `IntakeSummaryService`.

### Feature Specifications
- **Voice Campaigns:** AI-powered outbound, transcription, intent detection, warm transfers.
- **SMS Texting:** AI text generation/classification, DNC, A2P 10DLC, drip campaigns, AI Journeys (intent-based AI-powered messaging), scheduled bulk SMS campaigns with lead file uploads, auto-call triggers.
- **AI Receptionist:** Inbound handling, time-based routing, voicemail with comprehensive management.
- **Analytics:** Call transcripts, campaign performance, deal detection.
- **Organizations:** RBAC, user management, industry templates.

## External Dependencies

**Backend:**
- **Supabase:** Database, Authentication.
- **Twilio:** Voice, SMS communication.
- **Telnyx:** Alternative SMS provider.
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