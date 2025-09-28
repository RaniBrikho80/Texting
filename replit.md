# ClearVoice AI Backend System

## Overview

ClearVoice is a comprehensive AI-powered voice communication platform designed for businesses requiring automated receptionist services, outbound campaigns, and intelligent call management. The system serves as a multi-tenant backend supporting organizations with AI voice agents, subscription-based billing, and comprehensive analytics.

The platform enables businesses to deploy AI receptionists that handle inbound calls with natural conversation capabilities, manage call routing and transfers, process leads automatically, and provide detailed analytics on communication performance. It supports various industries including law firms, mortgage companies, real estate, healthcare, and general business operations.

## Recent Changes

### September 28, 2025 - Production-Ready Google Calendar OAuth Integration
- **GOOGLE CALENDAR OAUTH: Complete enterprise-ready implementation** with bank-level security for external calendar platform integration
- **CSRF protection fixed** - OAuth state generation properly awaited, preventing "[object Promise]" vulnerability that would break security
- **Anti-replay protection fixed** - Atomic nonce consumption eliminates race condition vulnerabilities during concurrent OAuth callbacks  
- **Cryptographically secure implementation** - HMAC-SHA256 signatures, database-backed nonce storage with automatic expiration
- **Encrypted token storage** - AES-256-GCM with PBKDF2 key derivation for OAuth token security in production environments
- **Multi-instance deployment ready** - Database synchronization ensures OAuth security across multiple server instances
- **⚠️ PENDING SETUP** - Requires OAuth environment variables before activation (see TODO below)

### September 28, 2025 - Enhanced Scheduler Tab with Calendar View Integration
- **SCHEDULER CALENDAR INTEGRATION: Complete implementation** of enhanced Scheduler tab with react-big-calendar integration for AI-booked appointments
- **Professional calendar UI** - Added view toggle between List and Calendar modes with dark theme styling that matches app design system 
- **Authentication and API integration** - Fixed API calls to use fetchWithAuth utility with proper Bearer token authentication and organization_id parameters
- **TypeScript compatibility** - Resolved interface mismatches between frontend and backend, fixed React.CSSProperties imports for build stability
- **Event mapping and interaction** - Calendar events properly display scheduled calls with click interactions connected to existing expandedCall state
- **Production dependencies** - Added date-fns@2.30.0 and react-big-calendar@1.19.4 to front-end package.json for compatibility and deployment
- **Known issue: RBAC permissions** - API calls currently fail due to missing ai_scheduler:view/create permissions; requires backend role configuration for production use

### September 28, 2025 - Universal Phone Book System Implementation 
- **UNIVERSAL PHONE BOOK SUPPORT: Complete AI agent integration** with phone book capabilities for receptionists, campaign agents, and all AI agent types
- **Enhanced PhoneBookService.createPhoneBookForAgent method** - Universal method supporting all agent types with proper organization validation and mutual exclusivity constraints
- **Comprehensive input validation** - Added validation for phone_book_data with limits (500 entries max, 50 categories max) and proper array type checking
- **Fixed validation logic** - Corrected gating condition to allow category-only phone book creation without requiring entries
- **Secure organization validation** - AI agent ownership verified against organization membership before phone book creation to prevent cross-org data leakage
- **Database schema enhancement** - Added ai_agent_id columns to phone_book_categories and phone_book_entries with proper constraints and indexes (requires manual SQL execution)
- **Integration with AI agent creation** - Phone book creation seamlessly integrated into agent setup workflow with detailed result reporting

### September 28, 2025 - Critical Security Enhancement (Phone Book System)
- **SECURITY ENHANCEMENT: Complete overhaul of PhoneBookService** with comprehensive organization-bound validation for user-specific transfer capabilities
- **Cross-organization data linkage prevention** - All user references validated against organization membership through user_roles table with is_active verification
- **Transfer mode security enforcement** - User ID specification rejected for phone/softphone transfer modes with explicit validation and error handling
- **Secure transfer mode switching** - When switching from user to non-user modes, user_id field forced to null to prevent residual linkages
- **Complete organization validation** - All references (categoryId, receptionistConfigId, userId) validated for proper organization membership
- **Enhanced phone book entry system** - Added user_id and associated_actions fields with proper security constraints and validation
- **Multi-industry phone book routing** - Universal phone book system now supports secure user transfers across law firms, mortgage companies, and dispensaries

### September 19, 2025 - Critical Security Vulnerability Fix (User Management)
- **SECURITY FIX: Prevented privilege escalation vulnerability** in UserManagementModal.tsx where frontend could attempt to set system roles
- **Forced system_role to 'user' in frontend submission** - Only backend with isMasterAdmin middleware can set system roles 
- **Removed system role dropdown completely** from frontend UI to prevent any client-side manipulation attempts
- **Confirmed backend protection working** - /api/v1/users/create-with-organization endpoint properly protected by isMasterAdmin middleware
- **Fixed role templates API call** - Added missing X-Organization-ID header that was causing backend errors
- **Enhanced law firm role detection** - Updated to include Mike Morse organization by name and industry keywords

### September 19, 2025 - Critical Data Integrity Fix
- **Fixed organization scoping issue** where users from onboarding were incorrectly routed to Mike Morse organization
- **Resolved phone number routing bug** by removing hardcoded fallbacks in ai-agents.js service that forced certain numbers to route to wrong organization
- **Preserved legitimate routing** for actual Mike Morse master account while ensuring all other numbers use proper database lookup
- **Enhanced multi-tenant isolation** by ensuring phone calls route to correct organizations based on actual ownership

## User Preferences

Preferred communication style: Simple, everyday language.

### Database Update Policy
**CRITICAL**: 
- **Code Changes**: Fix application code directly using the editing tools
- **Database Changes**: Never execute database updates directly. Always provide SQL statements for the user to run manually in the Supabase SQL Editor. This ensures proper oversight and control over all database modifications.

This separation ensures code improvements happen immediately while database changes maintain proper oversight.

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

### Database Schema Updates
**Important**: All database schema changes must be provided as SQL scripts for the user to run directly in Supabase SQL Editor. Never attempt to update schemas through code or migration tools. Always provide complete SQL scripts with clear instructions.

## System Architecture

### Core Design Patterns
The backend follows a domain-driven monolithic architecture with clear separation of concerns across six primary business domains. Each domain contains its own services, routes, and controllers while sharing common infrastructure for authentication, database access, and external integrations.

### Authentication & Authorization
The system implements a sophisticated multi-layered authentication system using Supabase Auth with JWT tokens. Role-Based Access Control (RBAC) operates at both system and organization levels, supporting roles from master admin to organization-specific permissions. Organization scoping ensures complete tenant isolation across all operations.

### Frontend Architecture
The frontend is built using React with TypeScript, utilizing Vite for development tooling. The component architecture emphasizes reusability and maintainability with Tailwind CSS for styling, Framer Motion for animations, and Zustand for state management. The UI follows modern SaaS design patterns with responsive layouts and accessibility considerations.

### AI Integration Architecture
AI voice agents are powered by multiple providers including Ultravox for voice processing, Twilio for telephony infrastructure, and OpenAI for natural language understanding. The system supports voice selection, industry-specific prompt generation, and real-time conversation handling with transcript analysis for billing and quality assurance.

### Data Management Strategy
The system uses Supabase (PostgreSQL) as the primary database with comprehensive row-level security policies. Data architecture supports complex relationships across organizations, users, AI agents, calls, and billing records. Migration system handles schema evolution while maintaining data integrity across all tenant organizations.

### Business Domain Structure
Six primary domains handle distinct business functionality: Organizations (multi-tenant management), Telephony (call handling and routing), AI Agents (voice assistant management), Billing (subscription and usage tracking), Analytics (reporting and insights), and Campaigns (outbound communications). Each domain maintains clear boundaries while enabling necessary cross-domain integration.

## External Dependencies

### Core Infrastructure
- **Supabase**: Primary database (PostgreSQL) with authentication, real-time subscriptions, and storage buckets for call recordings
- **Twilio**: Telephony infrastructure providing phone numbers, call routing, TwiML generation, and webhook handling
- **Ultravox**: AI voice processing service for natural conversation capabilities and real-time voice synthesis

### Payment & Billing
- **Stripe**: Subscription billing platform handling recurring payments, webhook processing, and customer management at the organization level
- **Stripe Elements**: Frontend payment component integration for secure payment processing

### AI & Language Processing
- **OpenAI API**: Natural language processing for transcript analysis, prompt generation, and conversation intelligence
- **Perplexity Sonar**: Business intelligence gathering for organization-specific information extraction

### Communication Services
- **Socket.io**: Real-time communication for live chat, notifications, and dashboard updates
- **Twilio Voice SDK**: Client-side voice capabilities for softphone integration

### Frontend Dependencies
- **React Router**: Client-side routing with protected route management
- **Axios**: HTTP client for API communication with interceptors for auth token handling
- **React DnD**: Drag-and-drop interface components for workflow management
- **Recharts**: Data visualization components for analytics dashboards
- **Headless UI**: Unstyled, accessible UI components for complex interactions

## TODO - Setup Required for Production

### 🔧 Google Calendar OAuth Configuration (PENDING)
**Status**: Code complete, needs environment setup
**Priority**: High for calendar integration features

**Required Environment Variables:**
```
OAUTH_STATE_SECRET=<32+ character random string>
GOOGLE_CALENDAR_CLIENT_ID=<from Google Cloud Console>
GOOGLE_CALENDAR_CLIENT_SECRET=<from Google Cloud Console>
OAUTH_ENCRYPTION_KEY=<32+ character random string>
```

**Setup Steps:**
1. Go to Google Cloud Console (console.cloud.google.com)
2. Create/select project → Enable Google Calendar API
3. Create OAuth 2.0 Client ID (Web application)
4. Set redirect URI: `https://your-domain.com/api/v1/calendar-integration/callback/google`
5. Generate random 32+ character strings for state/encryption secrets
6. Add all variables to environment configuration

**What it enables:**
- Secure Google Calendar OAuth flow with enterprise-grade security
- Calendar conflict detection for AI Scheduler
- Automatic appointment sync between ClearVoice and Google Calendar
- Multi-instance deployment compatibility with database-backed nonce storage