# lojiq AI - Voice & SMS Communication Platform

## Overview
lojiq AI is a multi-tenant, AI-powered communication platform for sales automation, lead engagement, and customer service. It integrates AI-driven voice calls and SMS texting to streamline communication, enhance customer outreach, and provide intelligent interactions. Key capabilities include AI-powered outbound calling, intelligent SMS drip campaigns, AI receptionist services, and comprehensive analytics. The platform's purpose is to leverage AI to drive sales, improve customer support, and offer a competitive edge in automated communication.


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
- **Database:** Supabase (PostgreSQL) with RLS for data isolation.

- **Billing & Subscriptions:**
  - Itemized billing with **per-second accuracy**, **negative balance support**, and **auto-recharge** for continuous campaign operation.
  - Email notifications for failed payments; all metered charges allow negative balances to ensure usage is recorded.
  - Subscriptions are **organization-based**, with various plans (Receptionist, Outbound, Custom Agents) and tiers (starter, basic, pro); enterprise billing is usage-based.
  - Stripe integration.

- **Campaign Management & Prompting:**
  - Campaign management includes a simplified 2-step workflow, reusable agent library, KPI tracking, flexible scheduling, and unified prompt engineering via a centralized messaging system.

- **AI Receptionist Workflow:**
  - Four-stage lifecycle with self-service configuration and (where applicable) prompt engineer review.
  - Supports VIP transfers, phone books, voicemail, business hours, and after-hours routing.
  - **After-hours routing** options include voicemail, custom messages, number transfers, or 24/7 AI availability.
  - Email intake for AI Receptionist is configurable with prompt engineer approval.

- **Isolated Dev Environment:**
  - Organization-aware webhook routing and a development mode for disabling outbound services.

- **Deal Detection & CRM:**
  - AI-detected potential deals with campaign-specific detection, AI confidence scores, automated email notifications, and action request detection (text, email, callback).
  - CRM pipeline integration from AI-detected deals into an active pipeline.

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
  - Multi-provider SMS architecture supports Twilio and Telnyx, with `MessagingProviderResolver` for routing (capabilities matrix, automatic failover using sliding window failure tracking, and use-case based provider selection).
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
  - Twilio sub-account CPS throttling implemented at the Twilio sub-account level (default 1 CPS), with master admin controls for organization-specific CPS limits, campaign-level dial rate control, and audit history.

- **Dashboards, Performance, and Sync:**
  - Real-time dashboard using Socket.IO for live campaign updates, parallel API fetching, and enhanced progress bar calculations.
  - Accurate campaign progress calculation showing truly completed leads based on specific criteria.
  - Twilio Sync optimization via job locking and batch processing.
  - WebSocket performance improvements via native binary packages for compression and validation.
  - Organization failure tracking with automatic blacklisting for authentication failures.
  - Lojiq internal organization with billing bypass for internal operations.

- **Partner Integrations:**
  - Real-time intake and lead delivery integrations with Salesforce, Vicidial, and GoHighLevel.

- **Legal & Compliance Docs:**
  - Database-driven, versioned legal documents with user acceptance tracking and an admin interface.

- **Prompt Engineer Ops:**
  - Prompt engineer shift management ensures only on-shift engineers receive new assignments and notifications.

- **Notifications:**
  - Real-time SMS notification system (Twilio) for critical event alerts (deal detection, auto-recharge, low balance, payment failures), user preferences for delivery method/frequency, and a Master Admin SMS Broadcast Panel.

- **Master Admin Billing Overview:**
  - Real-time financial KPI dashboard for master admins, including weekly top-up revenue, MRR, and growth rate comparisons.

- **AI Phone Support Agent:**
  - 24/7 AI-powered phone support with callback functionality, campaign pause/resume tools, prompt engineer notification for technical issues, support ticket creation, and RAG-based platform knowledge base lookup.
  - Secured with database-backed session tokens and Twilio webhook validation.

- **Staff Support Portal Overhaul:**
  - Redesigned internal support ticket management with stats dashboard, search, filters, bulk actions, staff assignment, internal notes, canned responses, and real-time updates via Socket.IO.

- **Enhanced Staff Notification Bell:**
  - Animated shake effect when pending notifications exist (bell continuously shakes and glows amber).
  - Opens full-screen `StaffNotificationManager` modal with stats bar, filter dropdown, and staff nudge functionality (select staff from dropdown, click notification, send nudge via SMS/email).
  - Nudge endpoint: POST `/staff-notifications/nudge` secured with `requireMasterAdmin`.

- **SuperCharged Voice Campaigns:**
  - AI-powered SMS on voicemail for personalized follow-ups.


### Feature Specifications
- **Voice Campaigns:** AI-powered outbound, transcription, intent detection, warm transfers.
- **SMS Texting:** AI text generation/classification, DNC, A2P 10DLC, drip campaigns, AI Journeys (intent-based AI-powered messaging), scheduled bulk SMS campaigns with lead file uploads, auto-call triggers.
- **AI Receptionist:** Inbound handling, time-based routing, voicemail.
- **Analytics:** Call transcripts, campaign performance, deal detection.
- **Organizations:** RBAC, user management, industry templates.

## External Dependencies

**Backend:**
- **Supabase:** Database, Authentication.
- **Twilio:** Voice, SMS communication.
- **Telnyx:** Alternative SMS provider (configurable per organization).
- **Ultravox:** AI voice agent integration.
- **OpenRouter:** AI models (Gemini 2.0 Flash, Gemini 3 Pro).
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