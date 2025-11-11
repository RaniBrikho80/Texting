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

### Feature Specifications
- **Voice Campaigns:** AI-powered outbound calling, campaign management, call transcription, intent detection, warm transfers, voice-to-text integration.
- **SMS Texting:** AI text generation and classification, conversation management, DNC enforcement, A2P 10DLC compliance, drip campaign system with admin approval, auto-call triggers for interested replies.
- **AI Receptionist:** Inbound call handling, time-based routing, voicemail management.
- **Analytics:** Call transcripts, campaign performance tracking, deal detection, conversation memory extraction.
- **Organizations:** Role-based access control, user management, industry templates.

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