# Lojiq Chatbot Lead Submission Integration

## Overview

The Lojiq chatbot is fully integrated with the Client Success Portal to automatically submit leads collected during the sign-up conversation flow. This creates a seamless experience where users can have a natural conversation with the AI and have their information automatically submitted to the sales team.

## Key Updates

- **Model**: Now using `openai/gpt-4o` from OpenRouter for enhanced performance
- **Lead Submission**: Automatically creates leads in the `portal_leads` table
- **Natural Conversation**: No forms or technical jargon - just a friendly chat

## How It Works

### 1. Conversation Flow

The chatbot follows a structured but natural conversation flow to collect:
- **Email** (validated using `validate_email` tool)
- **Phone number**
- **Full name**
- **Company name**
- **Industry/business type**
- **Call handling needs** (inbound/outbound/both)
- **Communication challenges and desired outcomes**

### 2. Tool Integration

The chatbot uses two main tools:

#### `validate_email`
- Validates email format
- Checks if email already exists in the system
- Provides immediate feedback if email is invalid

#### `create_account`
- Submits collected lead data to the Client Success Portal
- Creates a new lead in the `portal_leads` table
- Returns confirmation message to the user

### 3. Lead Data Structure

When the chatbot calls `create_account`, it sends:

```javascript
{
    email: "user@example.com",
    name: "John Doe",
    company: "TechCorp",
    phone: "555-123-4567",
    industry: "SaaS",
    callType: "both",
    challenges: "Missing calls during peak hours...",
    notes: "Additional context"
}
```

This is transformed into a portal lead with:

```javascript
{
    organizationName: "TechCorp",
    contactName: "John Doe",
    email: "user@example.com",
    phone: "555-123-4567",
    stage: "new",
    priority: "high",
    source: "Lojiq Chatbot Sign-up",
    assignedTo: "sales-team",
    notes: "Comprehensive notes including all conversation details",
    tags: ["chatbot-lead", "sign-up-flow", "saas"]
}
```

### 4. Error Handling

The system gracefully handles errors:
- If email validation fails, the chatbot asks for correction
- If lead submission fails, the chatbot assures the user their information was received
- Technical errors are logged but not shown to the user

## System Components

### 1. LeadCollectionPrompt.js
Enhanced prompt that guides the conversation flow and ensures all required data is collected naturally.

### 2. ToolExecutor.js
- `validateEmailHandler`: Validates email addresses
- `createAccountHandler`: Submits leads to the portal

### 3. PortalLeadService.js
- `createLead`: Creates new leads in the `portal_leads` table
- Handles data validation and transformation

### 4. WebSocket Handler
- Uses the enhanced prompt for consistent conversation flow
- Configured to use `openai/gpt-4o` model
- Manages real-time communication with the chatbot

## Configuration

### Environment Variables
```bash
SUPABASE_URL=your-supabase-url
SUPABASE_SERVICE_ROLE_KEY=your-service-role-key
BACKEND_URL=http://localhost:3000
OPENROUTER_API_KEY=your-openrouter-api-key
```

### Database Schema
The integration uses the `portal_leads` table with columns:
- `organization_name`
- `contact_name`
- `email`
- `phone`
- `stage`
- `priority`
- `source`
- `assigned_to`
- `notes`
- `tags`

## Usage

1. User visits the chatbot and clicks "Sign Up"
2. Lojiq greets them and starts the conversation
3. Through natural dialogue, Lojiq collects all required information
4. Email is validated in real-time
5. Once all data is collected, it's automatically submitted to the portal
6. User receives confirmation and next steps

## Best Practices

1. **Natural Conversation**: The chatbot never mentions "collecting data" or "forms"
2. **One Question at a Time**: Builds rapport and feels conversational
3. **Immediate Validation**: Email is validated as soon as provided
4. **Comprehensive Notes**: All conversation details are stored for context
5. **High Priority**: Chatbot leads are marked as high priority
6. **Clear Source**: Leads are clearly marked as coming from the chatbot

## Monitoring

### Success Metrics
- Lead submission success rate
- Average conversation completion time
- Field completion rates
- Email validation success rate

### Error Tracking
- Failed email validations
- Failed lead submissions
- Incomplete conversations
- Technical errors

## Example Conversation

```
Lojiq: Hi and welcome! I see you just hit Sign Up—smart move exploring AI Voice Agents. 
       I'm Lojiq. Let's get your account started. First, which email should I link to your workspace?

User: john@techcorp.com

Lojiq: Perfect! ✓ And which phone number is best for quick verifications?

User: 555-123-4567

Lojiq: Got it! ✓ What industry do you operate in?

User: We're a SaaS company

Lojiq: Ah, SaaS—we see great results there. Are you looking to handle inbound calls, 
       make outbound calls, or both?

[... conversation continues ...]

Lojiq: Perfect! I've received your application and our team will reach out shortly 
       with your sandbox credentials. You're all set to explore how Lojiq can 
       transform TechCorp's communication!
```

## Troubleshooting

If leads aren't being submitted:

1. Check that all database migrations have been run
2. Verify environment variables are set correctly
3. Check the browser console for WebSocket connection errors
4. Review server logs for any API errors
5. Ensure the `portal_leads` table exists and has proper permissions