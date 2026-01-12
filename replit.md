# lojiq AI - Voice & SMS Communication Platform

## Overview
lojiq AI is a multi-tenant, AI-powered communication platform for sales automation, lead engagement, and customer service. It integrates AI-driven voice calls and SMS texting to streamline communication, enhance customer outreach, and provide intelligent interactions. Key capabilities include AI-powered outbound calling, intelligent SMS drip campaigns, AI receptionist services, and comprehensive analytics. The platform's purpose is to leverage AI to drive sales, improve customer support, and offer a competitive edge in automated communication.

## User Preferences
I prefer simple language and clear, concise explanations. I want iterative development with frequent, small updates rather than large, infrequent ones. Please ask for my approval before making any major architectural changes or introducing new external dependencies. I also prefer detailed explanations for complex features or decisions. Do not make changes to the `database_migrations` folder directly via code; all database migrations must be executed manually in the Supabase SQL Editor.

## System Architecture

### UI/UX Decisions
The platform features a dark glassmorphism theme with responsive design and Framer Motion animations, a toggleable light/dark theme, and a Client Success Portal CRM with compact views and role-based access. User profile settings are managed via a six-tab interface, and a multi-step wizard with AI suggestions is used for custom role management. The AI Campaign Intake Chatbot uses a premium orange theme, pulsing AI avatar, particle background, and glass-morphism message bubbles.

### Technical Implementations
The core architecture supports multi-tenancy via Supabase RLS, Domain-Driven Design (backend), Feature-Based Organization (frontend), API Versioning, Real-time Communication (Socket.io), and central AI integration. Security is managed through JWT authentication, RBAC, webhook validation, A2P 10DLC, DNC management, and audit trails. The database uses Supabase (PostgreSQL) with RLS for data isolation.

Billing is itemized with per-second accuracy, supporting negative balances and an auto-recharge system for continuous campaign operation. Subscriptions are organization-based, with various plans and Stripe integration. Campaign management includes a 2-step workflow, reusable agent library, KPI tracking, and flexible scheduling. Prompt engineering uses a unified messaging system.

The AI receptionist workflow is a four-stage lifecycle with self-service configuration for VIP transfers, phone books, voicemail, business hours, and after-hours routing. After-hours routing is customizable with options for voicemail, custom messages, number transfers, or 24/7 AI availability.

Features include AI-detected potential deals with action request detection (text, email, callback), CRM pipeline integration, robust call transfer and AI tool call reliability, and enhanced lead collection via a Gemini 2.0 Flash chatbot. An AI Campaign Intake Chatbot uses OpenRouter/Gemini 3 Pro for conversational campaign setup. Premium phone number provisioning supports bulk purchasing, and call protection safeguards against unwanted calls.

SMS capabilities include scheduled campaigns with lead uploads, AI personalization, and DNC filtering, along with AI Journeys for intent-based messaging using OpenRouter/Gemini 2.0 Flash across 8 intent types and 5 brand voice modifiers. The Campaign Delivery Control Center (Schedule tab) provides unified dispatch management across all campaign types with live activity heatmap, queue visualization columns (Pending/Queued/Sending/Delivered/Failed), DID capacity fuel gauge, sparkline performance charts, progress rings for campaign completion, pause/resume controls, and a ThrottleControlPanel modal for per-campaign rate limiting (messages/min, messages/hour, daily max), send window configuration (with HH:MM:SS normalization), timezone selection, and active day toggles. Frontend sends camelCase payloads; CampaignDispatchService converts to snake_case before Supabase writes. Client-side validation prevents inverted time windows and requires at least one active day. A2P compliance status is displayed in real-time with resilient response parsing. A multi-provider SMS architecture supports Twilio and Telnyx, with `MessagingProviderResolver` for routing (includes capabilities matrix, automatic failover with sliding window failure tracking, and use-case based provider selection). TCPA compliance is enforced with timezone-based calling hour restrictions. Call Per Second (CPS) throttling is implemented at the Twilio sub-account level, with master admin controls for organization-specific CPS limits and campaign-level dial rate control.

Legal documents are database-driven and versioned, with user acceptance tracking. Email intake for AI Receptionist is configurable with prompt engineer approval. Prompt engineer shift management ensures only on-shift engineers receive new assignments. A real-time SMS notification system uses Twilio for critical event alerts, with user preferences for delivery method and frequency, and a Master Admin SMS Broadcast Panel.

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