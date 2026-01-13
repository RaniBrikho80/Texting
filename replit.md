# lojiq AI - Voice & SMS Communication Platform

## Overview
lojiq AI is a multi-tenant, AI-powered communication platform for sales automation, lead engagement, and customer service. It integrates AI-driven voice calls and SMS texting to streamline communication, enhance outreach, and provide intelligent interactions. The platform offers AI outbound calling, intelligent SMS drip campaigns, AI receptionist services, and comprehensive analytics, aiming to leverage AI for sales growth and improved customer support.

## User Preferences
I prefer simple language and clear, concise explanations. I want iterative development with frequent, small updates rather than large, infrequent ones. Please ask for my approval before making any major architectural changes or introducing new external dependencies. I also prefer detailed explanations for complex features or decisions. Do not make changes to the `database_migrations` folder directly via code; all database migrations must be executed manually in the Supabase SQL Editor.

## System Architecture

### UI/UX Decisions
- **Consistent Theming:** Dark Glassmorphism theme with responsive design and Framer Motion animations. Includes a toggleable light/dark theme system.
- **Client Success Portal CRM:** Internal CRM with compact table view, slide-out detail panel, communication hub, filtering/sorting, and role-based access.
- **User & Role Management:** Six-tab user profile settings and a multi-step wizard for custom role creation with AI suggestions.
- **AI Campaign Intake Chatbot UI:** Premium orange-themed UI with pulsing AI avatar, particle background, and glass-morphism message bubbles.

### Technical Implementations
- **Core Architecture:** Multi-tenancy using Supabase RLS, Domain-Driven Design (backend), Feature-Based Organization (frontend), API Versioning, Real-time Communication (Socket.io), and central AI integration.
- **Security:** JWT authentication, RBAC, webhook validation, A2P 10DLC, DNC management, and audit trails.
- **Database:** Supabase (PostgreSQL) with RLS for data isolation.
- **Billing:** Itemized, per-second accurate billing with negative balance support. Features auto-recharge system with configurable thresholds and debouncing, and robust negative balance enforcement with email notifications and grace periods for payment failures.
- **Organization Subscriptions:** Organizations are subscription holders, managed via `organization_subscriptions` table with various plan tiers and Stripe webhook synchronization.
- **Campaign Management:** Simplified 2-step workflow, reusable agent library, KPI tracking, and flexible weekly scheduling.
- **AI Receptionist Workflow:** Four-stage lifecycle for configurations, including self-service options (VIP transfers, phone book, voicemail, business hours, after-hours routing) and prompt engineer review notifications. After-hours routing is customizable. Now features separate **Business Hours** (company operating hours displayed to callers) and **Receptionist Operation Hours** (when AI actually answers calls), with an interactive click-and-drag TimeGridSelector UI for configuring both. **Enhanced with Multi-Behavior Scheduling**: The Hours & Schedule tab now supports per-slot behavior configuration using a color-coded legend. Users can "paint" specific behaviors (AI Active, After-Hours, Voicemail, Custom Message, Transfer) onto individual 30-minute time blocks. The `behavior_schedule` JSONB column stores this 7x32 grid of behavior modes. **Contextual Notification Settings**: The "Notification Settings" panel dynamically shows configuration options only for behaviors that are painted on the schedule grid (Voicemail, Custom Message, Transfer). When no configurable behaviors are painted, the default is "AI Available 24/7". This replaced the previous dropdown selector with a contextual, grid-aware UI. Pending migration: `database_migrations/20260112_add_behavior_schedule.sql` must be executed manually in Supabase.
- **Isolated Dev Environment:** Organization-aware webhook routing and development mode to disable outbound services.
- **AI-Driven Deal Detection:** Campaign-specific deal detection with AI confidence scores, action request detection (text, email, callback) from transcripts, and CRM pipeline integration.
- **Call & AI Tool Reliability:** Fallback systems, AMD webhook integration, and retry mechanisms for Ultravox tool calls.
- **Enhanced Lead Collection:** Gemini 2.0 Flash chatbot for consultative lead gathering and an AI Campaign Intake Chatbot using conversational setup.
- **Phone Number Provisioning:** Multi-step bulk purchasing for premium numbers and master admin DID management.
- **Real-Time Dashboard:** Socket.IO for live campaign updates and progress bar calculations.
- **Compliance:** TCPA compliance with timezone-based calling hour restrictions, DNC management, and legal document system with versioning and user acceptance tracking.
- **SMS Notification System:** Real-time SMS notifications for critical events like deal detection, auto-recharge status, low balance, and payment failures. Includes a Master Admin SMS Broadcast Panel.
- **Master Admin Dashboards:** Real-time financial KPIs (Weekly Top-Up Revenue, Monthly Recurring Revenue) and a Master Admin interface for setting organization-specific CPS limits with audit history.
- **Inbound Agents Interface:** Redesigned inbound page with two tabs: AI Receptionists and Custom Agents. Custom Agents now have full feature parity with AI Receptionists, including Agent Config (admin-only), Configure, Call History, Voicemail, and Analytics buttons. Both agent types share the same underlying `ai_agents` table and voicemail system via `receptionist_agent_id` FK. Custom Agents also feature enhanced prompt engineering and an AI-powered intake chat for requirements gathering.
- **Unified Appointment Booking System:** Comprehensive appointment management for AI agents and manual scheduling with various source types and fulfillment modes. Includes external calendar sync capabilities. The Scheduler page now displays a unified view of both scheduled calls and appointments with tab-based filtering (All/Scheduled Calls/Appointments), type-specific styling (emerald for appointments, indigo for scheduled calls), and source indicators (e.g., "AI Receptionist" for inbound bookings).
- **AI Brief System:** Links AI Consultant sessions to agents and campaigns via `intake_session_id`. Displays formatted consultation summaries in the Configure Agent modal "AI Brief" tab. IntakeSummaryService normalizes extracted data into structured sections (Business Profile, Call Handling, Brand Voice, etc.) for prompt engineers to review. Pending migration: `database_migrations/20260109_intake_session_linking.sql` must be executed manually in Supabase.

### Feature Specifications
- **Voice Campaigns:** AI-powered outbound, transcription, intent detection, warm transfers.
- **SMS Texting:** AI text generation/classification, DNC, A2P 10DLC, drip campaigns, auto-call triggers.
- **AI Receptionist:** Inbound handling, time-based routing, voicemail with comprehensive management (settings panel, notification email customization, bulk operations, CSV/ZIP export with audio).
- **Analytics:** Call transcripts, campaign performance, deal detection.
- **Organizations:** RBAC, user management, industry templates.

## External Dependencies

**Backend:**
- **Supabase:** Database, Authentication.
- **Twilio:** Voice, SMS communication.
- **Ultravox:** AI voice agent integration.
- **OpenRouter:** AI models (Gemini 2.0 Flash, Claude Sonnet 4.5).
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