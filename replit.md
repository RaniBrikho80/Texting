# lojiq AI - Voice & SMS Communication Platform

## Overview
lojiq AI is a multi-tenant, AI-powered communication platform for sales automation, lead engagement, and customer service. It uses AI-driven voice calls and SMS texting to enhance customer outreach, streamline communication, and provide intelligent interactions. The platform aims to drive sales growth, improve customer support, and offer a competitive edge through features like AI-powered outbound calling, intelligent SMS drip campaigns, AI receptionist services, and comprehensive analytics.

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
- **Billing & Subscriptions:** Itemized billing with per-second accuracy, negative balance support, auto-recharge, and robust notifications. Supports organization-based subscriptions, Stripe integration, and webhook synchronization. Offers four service types with three plan tiers for self-service options. Usage by Category dashboard aggregates charges from `balance_transactions` table using description patterns and metadata for DID and CPS charges. Monthly CPS billing runs on the 1st of each month at 3 AM via `CPSBillingService`.
- **Campaign Management & Prompting:** Simplified two-step workflow, reusable agent library, KPI tracking, and flexible scheduling. Unified messaging system for prompt engineering.
- **AI Receptionist Workflow & Scheduling:** Four-stage lifecycle with self-service configuration, supporting VIP transfers, phone books, voicemail, business hours, and after-hours routing. Features a multi-behavior scheduling "paint" grid. Context Memory feature allows receptionists to remember caller details across conversations via AI-powered memory extraction and injection. Enhanced with realistic memory behaviors: emotional tone tracking, communication preferences, memorable details capture, progressive familiarity (tone adjusts based on interaction count), imperfect recall language, and time-aware conversations via getCurrentDateTime tool.
- **Deal Detection & CRM:** AI-detected potential deals with campaign-specific detection, AI confidence scores, and action request detection from transcripts. Integrates with CRM pipelines and sends automated email notifications.
- **Call Handling, Transfers, and Reliability:** Robust call transfer reliability with fallback systems, AMD webhook integration, and error handling. AI tool call reliability via database fallback and retry mechanisms.
- **AI Intake & Lead Collection:** Enhanced lead collection via Gemini 2.0 Flash chatbot. AI Campaign Intake Chatbot uses OpenRouter/Gemini 3 Pro for conversational campaign setup.
- **Phone Number Provisioning & Admin Controls:** Premium phone number provisioning with multi-step bulk purchasing and Master Admin DID Management.
- **Multi-Provider Messaging & Delivery Control:** Scheduled SMS campaigns with lead uploads, AI personalization, and DNC filtering. AI Journeys use OpenRouter/Gemini 2.0 Flash for intent-based messaging. Multi-provider SMS architecture supports Twilio and Telnyx with automatic failover and use-case based provider selection. Features a Campaign Delivery Control Center with live activity heatmap, queue visualization, and `ThrottleControlPanel`.
- **Compliance & Throttling:** TCPA compliance with timezone-based calling hour restrictions. DNC management and a legal document system. Twilio sub-account CPS throttling with master admin controls. Organization admin panel includes 10DLC-compliant SMS consent capture following Telnyx regulations (optional checkbox, unchecked by default, with explicit opt-in language, STOP/HELP instructions, and privacy/terms links).
- **Dashboards, Performance, and Sync:** Real-time dashboards using Socket.IO for live campaign updates, parallel API fetching, and accurate campaign progress calculations. Twilio Sync optimization via job locking and batch processing. Performance optimizations include PostgreSQL RPC functions, a reporting cache layer, and optimized background jobs. Critical database indexes are required.
- **Prompt Engineer Agent Factory:** Organization-centered workspace for prompt engineers with search, SLA-based color-coded work queue badges, and detail views showing Work Queue, Agent Library, and Agent History tabs. Includes SLA-aware work queue with 2-hour deadline tracking and live countdown timers.
- **Prompt Conflict Analyzer:** AI-powered conflict detection tool that analyzes agent prompts against dynamic injections (conditional sections, phone book, email intake, context memory, time-awareness) before publishing. Detects contradictions, redundancies, tone mismatches, overlaps, and missing alignments with severity levels (critical, warning, info). Features on-demand "Run Analysis" button and automatic pre-publish checks with non-blocking warnings.
- **SLA Alert System:** Background job runs every 10 minutes to check work queue items, sends SMS alerts to prompt engineers with escalation tiers and deduplication cooldown. Business hours awareness and snooze functionality are included.
- **Notifications:** Real-time SMS notification system (Twilio) for critical event alerts. User preferences for delivery method/frequency, Master Admin SMS Broadcast Panel, and End of Day Deals Summary.
- **Inbound Agents Interface:** Redesigned inbound page with tabs for AI Receptionists and Custom Agents, offering feature parity including Agent Config, Configure, Call History, Voicemail, and Analytics.
- **Unified Appointment Booking System:** Comprehensive appointment management for AI agents and manual scheduling with various source types and fulfillment modes. Supports external calendar sync capabilities.
- **AI Brief System:** Links AI Consultant sessions to agents and campaigns via `intake_session_id`. Displays formatted consultation summaries in the Configure Agent modal “AI Brief” tab.

### Feature Specifications
- **Voice Campaigns:** AI-powered outbound, transcription, intent detection, warm transfers.
- **SMS Texting:** AI text generation/classification, DNC, A2P 10DLC, drip campaigns, AI Journeys, scheduled bulk SMS campaigns, auto-call triggers.
- **Public-Facing Sales Agent:** AI-powered inbound agent for lojiq's public support line (captureSalesLead, createSupportTicketFromCall, sendSMSFollowUp tools). Inbound Leads view at `/portal/inbound-leads`. SMS via Telnyx with feature flag. Docs at `documentation/lojiq-public-sales-agent-prompt.md`.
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