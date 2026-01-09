# lojiq AI - Voice & SMS Communication Platform

## Overview
lojiq AI is a multi-tenant, AI-powered communication platform for sales automation, lead engagement, and customer service. It integrates AI-driven voice calls and SMS texting to streamline communication workflows, enhance customer outreach, and provide intelligent interactions. The platform offers AI-powered outbound calling, intelligent SMS drip campaigns, AI receptionist services, and comprehensive analytics. Its purpose is to leverage AI to drive sales, improve customer support, and offer a competitive edge in automated communication.

## User Preferences
I prefer simple language and clear, concise explanations. I want iterative development with frequent, small updates rather than large, infrequent ones. Please ask for my approval before making any major architectural changes or introducing new external dependencies. I also prefer detailed explanations for complex features or decisions. Do not make changes to the `database_migrations` folder directly via code; all database migrations must be executed manually in the Supabase SQL Editor.

## System Architecture

### UI/UX Decisions
- **Dark Glassmorphism Theme:** Consistent dark theme with responsive design and Framer Motion animations.
- **Theme Toggle System:** Toggleable light/dark theme.
- **Client Success Portal CRM:** Internal CRM with compact table view, slide-out detail panel, communication hub, filtering/sorting, and role-based access.
- **User Profile Settings:** Comprehensive account management interface.
- **Custom Role Management:** Multi-step wizard with AI suggestions for creating organization-scoped roles.
- **AI Campaign Intake Chatbot UI:** Premium orange-themed UI with pulsing AI avatar, particle background, glass-morphism message bubbles, and ChatGPT-like "thinking" animation.

### Technical Implementations
- **Core Architecture:** Multi-tenancy using Supabase RLS, Domain-Driven Design (backend), Feature-Based Organization (frontend), API Versioning, Real-time Communication (Socket.io), and central AI integration.
- **Security:** JWT authentication, RBAC, webhook validation, A2P 10DLC, DNC management, and audit trails.
- **Database:** Supabase (PostgreSQL) with RLS for data isolation.
- **Billing:** Itemized billing with per-second accuracy, negative balance support, auto-recharge system, and email notifications for failed payments. All metered charges allow negative balances to ensure recording.
- **Organization Subscriptions Architecture:** Organizations are subscription holders with various plans (Receptionist, Outbound, Custom Agents) and tiers (starter, basic, pro). Enterprise billing is usage-based.
- **Campaign Management:** Simplified 2-step workflow, reusable agent library, KPI tracking, flexible scheduling.
- **Prompt Engineering:** Unified messaging system for AI prompts.
- **Receptionist Workflow:** Four-stage lifecycle for managing AI receptionist configurations, including self-service and prompt engineer review.
- **After-Hours Routing Configuration:** Customizable behavior for calls outside business hours (voicemail, custom message, transfer, 24/7 AI).
- **Isolated Dev Environment:** Organization-aware webhook routing and development mode for disabling outbound services.
- **Potential Deals Meta-AI:** Campaign-specific deal detection with AI confidence scores, automated email notifications, and action request detection (text, email, callback).
- **CRM Pipeline Integration:** Seamless flow from AI-detected deals to an active CRM pipeline.
- **Call Transfer Reliability:** Fallback systems, AMD webhook integration, and robust error handling.
- **AI Tool Call Reliability:** Database fallback and retry mechanisms for Ultravox tool calls.
- **Enhanced Lead Collection:** Gemini 2.0 Flash chatbot for consultative lead gathering.
- **AI Campaign Intake Chatbot:** Conversational setup wizard using OpenRouter/Gemini 3 Pro for campaign creation.
- **Premium Phone Number Provisioning:** Multi-step bulk purchasing.
- **Call Protection:** Safeguards against stale/unwanted calls and infinite transfer loops.
- **Master Admin DID Management:** Comprehensive phone number management for administrators.
- **Partner Integration:** Real-time intake and lead delivery with Salesforce, Vicidial, and GoHighLevel.
- **Real-Time Dashboard:** Socket.IO for live campaign updates, parallel API fetching, and enhanced progress bar calculations.
- **Twilio Sync Optimization:** Job locking and batch processing for efficient synchronization.
- **Organization Failure Tracking:** Automatic blacklisting for authentication failures.
- **WebSocket Performance:** Utilizes native binary packages for compression and validation.
- **SuperCharged Voice Campaigns:** AI-powered SMS on voicemail for personalized follow-ups.
- **Lojiq Internal Organization:** Dedicated internal organization with billing bypass for operations.
- **TCPA Compliance:** Timezone-based calling hour restrictions and API for compliance checks.
- **Twilio Sub-Account CPS Throttling:** Default 1 CPS dialing rate to match Twilio sub-account limits.
- **CPS Management:** Master Admin interface for setting organization-specific CPS limits with audit history.
- **Campaign-Level Dial Rate Control:** Granular dial rate control per campaign, respecting organization-wide CPS limits.
- **Campaign Progress Calculation:** Accurate progress bar showing truly completed leads based on specific criteria.
- **Legal Documents & Compliance System:** Database-driven, versioned legal documents with user acceptance tracking and admin interface.
- **Email Intake Configuration System:** Customizable AI Receptionist email intake questions with prompt engineer approval workflow.
- **Prompt Engineer Shift Management:** Master admins control which prompt engineers receive new job assignments and notifications.
- **SMS Notification System:** Real-time SMS notifications for critical events (deal detection, auto-recharge, low balance, payment failures) with user preferences and a Master Admin Broadcast Panel.
- **Master Admin Billing Overview:** Real-time financial KPIs dashboard for master admins, including weekly top-up revenue, monthly recurring revenue (MRR), and growth rate comparisons.
- **AI Phone Support Agent:** 24/7 AI-powered phone support with callback functionality, campaign pause/resume tools, prompt engineer notification for technical issues, support ticket creation, and RAG-based platform knowledge base lookup. Secured with database-backed session tokens and Twilio webhook validation.
- **Staff Support Portal Overhaul:** Redesigned internal support ticket management with stats dashboard, search, filters, bulk actions, staff assignment, internal notes, canned responses, and real-time updates via Socket.IO.
- **Enhanced Staff Notification Bell:** Animated shake effect when pending notifications exist (bell continuously shakes and glows amber). Opens full-screen `StaffNotificationManager` modal with stats bar, filter dropdown, staff nudge functionality (select staff from dropdown, click notification, send nudge via SMS/email). Nudge endpoint: POST `/staff-notifications/nudge` secured with requireMasterAdmin.

### Feature Specifications
- **Voice Campaigns:** AI-powered outbound, transcription, intent detection, warm transfers.
- **SMS Texting:** AI text generation/classification, DNC, A2P 10DLC, drip campaigns, auto-call triggers.
- **AI Receptionist:** Inbound handling, time-based routing, voicemail.
- **Analytics:** Call transcripts, campaign performance, deal detection.
- **Organizations:** RBAC, user management, industry templates.

## External Dependencies

**Backend:**
- **Supabase:** Database, Authentication.
- **Twilio:** Voice, SMS communication.
- **Ultravox:** AI voice agent integration.
- **OpenRouter:** AI models (Gemini 2.0 Flash).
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