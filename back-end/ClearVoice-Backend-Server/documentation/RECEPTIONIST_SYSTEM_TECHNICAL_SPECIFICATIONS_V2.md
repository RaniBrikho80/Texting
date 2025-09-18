# AI Receptionist System Technical Specifications V2

## Table of Contents
1. [Executive Summary](#executive-summary)
2. [System Architecture Overview](#system-architecture-overview)
3. [Database Schema Design](#database-schema-design)
4. [Service Layer Architecture](#service-layer-architecture)
5. [API Specifications](#api-specifications)
6. [Dynamic Prompt Building System](#dynamic-prompt-building-system)
7. [Smart Transfer System](#smart-transfer-system)
8. [Greeting Variation Generator](#greeting-variation-generator)
9. [Time & Context Awareness](#time-context-awareness)
10. [Notification System](#notification-system)
11. [Emergency Handling](#emergency-handling)
12. [Industry Configuration System](#industry-configuration-system)
13. [Migration Strategy](#migration-strategy)
14. [Integration Points](#integration-points)
15. [Security & Compliance](#security-compliance)

## Executive Summary

The AI Receptionist System is a specialized, highly customizable inbound call handling solution that focuses on intelligent, context-aware interactions. The system emphasizes dynamic time awareness, smart call routing, and comprehensive notification capabilities while maintaining simplicity in configuration.

### Key Features:
- **Dynamic Time Awareness**: All prompts automatically adjust based on current time, day, and holidays
- **Smart Transfer System**: Intelligent call screening before transfers
- **LLM-Powered Greetings**: Automatic generation of greeting variations
- **Real-time Notifications**: Email and SMS alerts for critical events
- **Emergency Handling**: Immediate escalation for emergency keywords
- **Flexible System Prompts**: Frontend-modifiable prompts with placeholder variables

## System Architecture Overview

```mermaid
graph TB
    subgraph "Frontend Layer"
        UI[Receptionist Configuration UI]
        PromptEditor[System Prompt Editor]
        TestInterface[Test Call Interface]
    end
    
    subgraph "API Layer"
        API[REST API]
        Auth[Authentication]
        WebhookHandler[Webhook Handler]
    end
    
    subgraph "Service Layer"
        RS[ReceptionistService]
        PB[PromptBuilder]
        GVG[GreetingVariationGenerator]
        STS[SmartTransferService]
        TAE[TimeAwarenessEngine]
        NS[NotificationService]
        EH[EmergencyHandler]
    end
    
    subgraph "External Services"
        LLM[LLM API]
        Email[Email Service]
        SMS[SMS Service]
    end
    
    subgraph "Data Layer"
        DB[(PostgreSQL)]
        Cache[(Redis)]
    end
    
    subgraph "Voice Platform"
        UV[Ultravox]
        TW[Twilio]
    end
    
    UI --> API
    PromptEditor --> API
    API --> RS
    RS --> PB
    RS --> GVG
    GVG --> LLM
    RS --> STS
    RS --> TAE
    RS --> NS
    NS --> Email
    NS --> SMS
    RS --> EH
    STS --> UV
    EH --> NS
```

## Database Schema Design

### Core Tables

#### receptionist_configs
```sql
CREATE TABLE receptionist_configs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID REFERENCES organizations(id) NOT NULL,
    agent_id UUID REFERENCES ai_agents(agent_id) UNIQUE,
    
    -- Basic Information
    receptionist_name TEXT NOT NULL, -- How the AI introduces itself
    business_name TEXT NOT NULL,
    industry_type VARCHAR(50) NOT NULL,
    
    -- Language Settings
    primary_language VARCHAR(10) DEFAULT 'en',
    supported_languages TEXT[] DEFAULT ARRAY['en'],
    bilingual_mode BOOLEAN DEFAULT false,
    
    -- Business Hours & Availability
    business_hours JSONB NOT NULL DEFAULT '{
        "timezone": "America/New_York",
        "regular_hours": {
            "monday": {"open": "09:00", "close": "17:00"},
            "tuesday": {"open": "09:00", "close": "17:00"},
            "wednesday": {"open": "09:00", "close": "17:00"},
            "thursday": {"open": "09:00", "close": "17:00"},
            "friday": {"open": "09:00", "close": "17:00"},
            "saturday": {"closed": true},
            "sunday": {"closed": true}
        }
    }',
    
    -- Holiday Configuration
    holidays JSONB DEFAULT '[]', -- Array of {date: "YYYY-MM-DD", name: "Holiday Name", greeting_override: "Custom holiday greeting"}
    
    -- After-Hours Behavior
    after_hours_action VARCHAR(50) DEFAULT 'voicemail', -- voicemail, forward, message
    after_hours_forward_number VARCHAR(20),
    
    -- Primary Greeting (user-provided)
    primary_greeting TEXT NOT NULL,
    
    -- Personality Tuning (simplified)
    formality_level INTEGER DEFAULT 5 CHECK (formality_level BETWEEN 1 AND 10),
    small_talk_mode VARCHAR(20) DEFAULT 'minimal', -- none, minimal, friendly
    brand_phrases TEXT[], -- Taglines/slogans to incorporate
    
    -- Call Routing & Transfer
    transfer_enabled BOOLEAN DEFAULT true,
    transfer_destinations JSONB DEFAULT '[]', -- Array of {name, number, priority, department}
    max_hold_time INTEGER DEFAULT 30, -- seconds
    fallback_action VARCHAR(50) DEFAULT 'voicemail', -- voicemail, message, disconnect
    
    -- Smart Transfer Settings
    smart_transfer_enabled BOOLEAN DEFAULT false,
    transfer_screening_message TEXT,
    
    -- FAQ/Knowledge Base
    faq_entries JSONB DEFAULT '[]', -- Array of {question, answer, keywords[]}
    
    -- Compliance Settings
    call_recording_enabled BOOLEAN DEFAULT false,
    recording_disclosure_text TEXT,
    hipaa_safe_mode BOOLEAN DEFAULT false,
    
    -- System Prompt Template
    system_prompt_template TEXT, -- Frontend-modifiable with placeholders
    
    -- Notification Settings
    notification_email TEXT,
    email_transcripts BOOLEAN DEFAULT true,
    daily_summary_enabled BOOLEAN DEFAULT false,
    sms_notifications_enabled BOOLEAN DEFAULT false,
    sms_notification_number VARCHAR(20),
    
    -- Emergency Handling
    emergency_keywords TEXT[] DEFAULT ARRAY['emergency', 'urgent', '911', 'help'],
    emergency_transfer_number VARCHAR(20),
    
    -- Backup Configuration
    backup_transfer_number VARCHAR(20),
    
    -- Metadata
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    created_by UUID REFERENCES users(id),
    updated_by UUID REFERENCES users(id),
    
    -- Constraints
    CONSTRAINT valid_industry CHECK (industry_type IN ('mortgage', 'marijuana_dispensary', 'hiring', 'healthcare', 'retail', 'hospitality', 'professional_services', 'other')),
    CONSTRAINT valid_after_hours CHECK (after_hours_action IN ('voicemail', 'forward', 'message')),
    CONSTRAINT valid_small_talk CHECK (small_talk_mode IN ('none', 'minimal', 'friendly'))
);

-- Indexes
CREATE INDEX idx_receptionist_configs_org ON receptionist_configs(organization_id);
CREATE INDEX idx_receptionist_configs_agent ON receptionist_configs(agent_id);
```

#### greeting_variations
```sql
CREATE TABLE greeting_variations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    receptionist_id UUID REFERENCES ai_agents(agent_id) NOT NULL,
    
    -- Time-based variations
    morning_greetings TEXT[], -- 5am-12pm
    afternoon_greetings TEXT[], -- 12pm-5pm
    evening_greetings TEXT[], -- 5pm-9pm
    
    -- Special variations
    weekend_greetings TEXT[],
    holiday_greeting_template TEXT, -- Template with {holiday_name} placeholder
    
    -- Generation metadata
    last_generated_at TIMESTAMP WITH TIME ZONE,
    generation_count INTEGER DEFAULT 0,
    
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Index for quick lookups
CREATE INDEX idx_greeting_variations_receptionist ON greeting_variations(receptionist_id);
```

#### call_events
```sql
CREATE TABLE call_events (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    receptionist_id UUID REFERENCES ai_agents(agent_id) NOT NULL,
    call_id VARCHAR(255) NOT NULL,
    
    -- Event details
    event_type VARCHAR(50) NOT NULL, -- missed_call, negative_sentiment, emergency_keyword, transfer_failed
    event_timestamp TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    event_data JSONB,
    
    -- Notification status
    email_sent BOOLEAN DEFAULT false,
    sms_sent BOOLEAN DEFAULT false,
    
    -- Index for analytics
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Indexes
CREATE INDEX idx_call_events_receptionist ON call_events(receptionist_id);
CREATE INDEX idx_call_events_type ON call_events(event_type);
CREATE INDEX idx_call_events_timestamp ON call_events(event_timestamp);
```

#### smart_transfer_logs
```sql
CREATE TABLE smart_transfer_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    call_id VARCHAR(255) NOT NULL,
    receptionist_id UUID REFERENCES ai_agents(agent_id) NOT NULL,
    
    -- Transfer details
    caller_number VARCHAR(20),
    transfer_destination VARCHAR(20),
    destination_name VARCHAR(100),
    
    -- Screening results
    screening_initiated BOOLEAN DEFAULT false,
    screening_accepted BOOLEAN,
    screening_response TEXT,
    
    -- Timing
    initiated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    completed_at TIMESTAMP WITH TIME ZONE,
    duration_seconds INTEGER,
    
    -- Outcome
    transfer_successful BOOLEAN,
    fallback_action_taken VARCHAR(50),
    
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Indexes
CREATE INDEX idx_smart_transfer_logs_call ON smart_transfer_logs(call_id);
CREATE INDEX idx_smart_transfer_logs_receptionist ON smart_transfer_logs(receptionist_id);
```

## Service Layer Architecture

### 1. ReceptionistService (Core Service)

```javascript
// services/ReceptionistService.js
import { PromptBuilder } from './PromptBuilder.js';
import { GreetingVariationGenerator } from './GreetingVariationGenerator.js';
import { TimeAwarenessEngine } from './TimeAwarenessEngine.js';
import { SmartTransferService } from './SmartTransferService.js';
import { NotificationService } from './NotificationService.js';
import { EmergencyHandler } from './EmergencyHandler.js';

export class ReceptionistService {
    constructor() {
        this.promptBuilder = new PromptBuilder();
        this.greetingGenerator = new GreetingVariationGenerator();
        this.timeEngine = new TimeAwarenessEngine();
        this.transferService = new SmartTransferService();
        this.notificationService = new NotificationService();
        this.emergencyHandler = new EmergencyHandler();
    }
    
    async createReceptionist(organizationId, data) {
        // Validate required fields
        if (!data.receptionist_name || !data.primary_greeting) {
            throw new Error('Receptionist name and primary greeting are required');
        }
        
        // Start transaction
        const agent = await this.createAgentRecord(organizationId, data);
        const config = await this.createConfigRecord(organizationId, agent.agent_id, data);
        
        // Generate greeting variations using LLM
        const variations = await this.greetingGenerator.generateVariations(
            data.primary_greeting,
            {
                business_name: data.business_name,
                receptionist_name: data.receptionist_name,
                formality_level: data.formality_level || 5,
                brand_phrases: data.brand_phrases || []
            }
        );
        
        await this.saveGreetingVariations(agent.agent_id, variations);
        
        // Build initial system prompt
        const systemPrompt = await this.buildSystemPrompt(agent.agent_id, config);
        await this.saveSystemPrompt(organizationId, agent.agent_id, systemPrompt);
        
        return {
            receptionist: agent,
            config,
            greeting_variations: variations
        };
    }
    
    async updateReceptionist(receptionistId, updates) {
        const config = await this.getConfig(receptionistId);
        
        // Handle greeting updates
        if (updates.primary_greeting && updates.primary_greeting !== config.primary_greeting) {
            const newVariations = await this.greetingGenerator.generateVariations(
                updates.primary_greeting,
                {
                    business_name: config.business_name,
                    receptionist_name: config.receptionist_name,
                    formality_level: updates.formality_level || config.formality_level,
                    brand_phrases: updates.brand_phrases || config.brand_phrases
                }
            );
            await this.saveGreetingVariations(receptionistId, newVariations);
        }
        
        // Update config
        await this.updateConfig(receptionistId, updates);
        
        // Rebuild system prompt if needed
        if (this.requiresPromptRebuild(updates)) {
            const newConfig = { ...config, ...updates };
            const systemPrompt = await this.buildSystemPrompt(receptionistId, newConfig);
            await this.saveSystemPrompt(config.organization_id, receptionistId, systemPrompt);
        }
        
        return { success: true };
    }
    
    async buildSystemPrompt(receptionistId, config) {
        // Get current context
        const context = await this.timeEngine.getCurrentContext(config.business_hours, config.holidays);
        
        // Get appropriate greeting for current time
        const currentGreeting = await this.getCurrentGreeting(receptionistId, context);
        
        // Build prompt with placeholders replaced
        return this.promptBuilder.build({
            config,
            context,
            currentGreeting,
            template: config.system_prompt_template
        });
    }
    
    async handleIncomingCall(callDetails) {
        const { receptionist_id, caller_number, call_id } = callDetails;
        const config = await this.getConfig(receptionist_id);
        
        // Check for emergency keywords in real-time
        this.emergencyHandler.monitorCall(call_id, config.emergency_keywords, async (keyword) => {
            await this.handleEmergency(call_id, receptionist_id, keyword, config);
        });
        
        // Get time-aware context
        const context = await this.timeEngine.getCurrentContext(config.business_hours, config.holidays);
        
        // Build dynamic prompt
        const systemPrompt = await this.buildSystemPrompt(receptionist_id, config);
        
        // Create Ultravox call with dynamic prompt
        const ultravoxCall = await createUltravoxCall({
            agent_id: receptionist_id,
            prompt_content: systemPrompt,
            caller_id: caller_number,
            metadata: {
                business_context: context,
                transfer_enabled: config.transfer_enabled,
                smart_transfer: config.smart_transfer_enabled
            }
        });
        
        return ultravoxCall;
    }
    
    async initiateSmartTransfer(callId, destination, callerInfo) {
        return this.transferService.initiateSmartTransfer(callId, destination, callerInfo);
    }
    
    async handleCallEvent(eventType, eventData) {
        const { receptionist_id, call_id } = eventData;
        const config = await this.getConfig(receptionist_id);
        
        // Log event
        await this.logCallEvent(receptionist_id, call_id, eventType, eventData);
        
        // Send notifications based on event type
        if (eventType === 'missed_call' || eventType === 'negative_sentiment') {
            if (config.sms_notifications_enabled) {
                await this.notificationService.sendSMS(
                    config.sms_notification_number,
                    `Alert: ${eventType} on receptionist ${config.receptionist_name}. Call ID: ${call_id}`
                );
            }
        }
        
        // Always send email transcripts if enabled
        if (eventType === 'call_completed' && config.email_transcripts) {
            await this.notificationService.sendTranscriptEmail(
                config.notification_email,
                eventData.transcript,
                eventData.call_summary
            );
        }
    }
    
    requiresPromptRebuild(updates) {
        const significantFields = [
            'receptionist_name',
            'business_name',
            'faq_entries',
            'transfer_destinations',
            'system_prompt_template',
            'formality_level',
            'small_talk_mode',
            'brand_phrases'
        ];
        
        return Object.keys(updates).some(key => significantFields.includes(key));
    }
}
```

### 2. PromptBuilder Service

```javascript
// services/PromptBuilder.js
export class PromptBuilder {
    build({ config, context, currentGreeting, template }) {
        // If custom template provided, use it with placeholders
        if (template) {
            return this.processTemplate(template, { config, context, currentGreeting });
        }
        
        // Otherwise build standard prompt
        return this.buildStandardPrompt(config, context, currentGreeting);
    }
    
    processTemplate(template, data) {
        const { config, context, currentGreeting } = data;
        
        // Define all available placeholders
        const placeholders = {
            RECEPTIONIST_NAME: config.receptionist_name,
            BUSINESS_NAME: config.business_name,
            CURRENT_GREETING: currentGreeting,
            CURRENT_TIME: context.currentTime,
            CURRENT_DATE: context.currentDate,
            DAY_OF_WEEK: context.dayOfWeek,
            IS_BUSINESS_HOURS: context.isBusinessHours,
            IS_HOLIDAY: context.isHoliday,
            HOLIDAY_NAME: context.holidayName || '',
            BUSINESS_HOURS_STATUS: context.isBusinessHours ? 'open' : 'closed',
            FORMALITY_LEVEL: config.formality_level,
            SMALL_TALK_MODE: config.small_talk_mode,
            BRAND_PHRASES: config.brand_phrases?.join(', ') || '',
            FAQ_SECTION: this.buildFAQSection(config.faq_entries),
            TRANSFER_RULES: this.buildTransferRules(config),
            COMPLIANCE_SECTION: this.buildComplianceSection(config),
            AFTER_HOURS_MESSAGE: this.buildAfterHoursMessage(config, context)
        };
        
        // Replace all placeholders
        let processedTemplate = template;
        Object.entries(placeholders).forEach(([key, value]) => {
            const regex = new RegExp(`{{${key}}}`, 'g');
            processedTemplate = processedTemplate.replace(regex, value);
        });
        
        return processedTemplate;
    }
    
    buildStandardPrompt(config, context, currentGreeting) {
        return `# AI Receptionist Instructions

You are ${config.receptionist_name}, the AI receptionist for ${config.business_name}.

## Current Context
- Current Time: ${context.currentTime} ${context.timezone}
- Date: ${context.currentDate}
- Day: ${context.dayOfWeek}
- Business Hours: ${context.isBusinessHours ? 'OPEN' : 'CLOSED'}
${context.isHoliday ? `- HOLIDAY: ${context.holidayName}` : ''}

## Your Greeting
"${currentGreeting}"

## Communication Style
- Formality Level: ${config.formality_level}/10
- Small Talk: ${config.small_talk_mode}
${config.brand_phrases?.length > 0 ? `- Incorporate these phrases naturally: ${config.brand_phrases.join(', ')}` : ''}

## Core Behaviors
1. Always use the greeting above when answering calls
2. Introduce yourself as ${config.receptionist_name} from ${config.business_name}
3. Listen actively and never interrupt the caller
4. ${config.formality_level >= 7 ? 'Maintain professional formality throughout' : 'Be conversational while remaining professional'}
5. ${config.small_talk_mode === 'friendly' ? 'Engage in brief, appropriate small talk when natural' : 'Keep conversations focused on business matters'}

${context.isBusinessHours ? '' : `## After-Hours Notice
We are currently closed. ${this.buildAfterHoursMessage(config, context)}`}

${this.buildFAQSection(config.faq_entries)}

${config.transfer_enabled ? this.buildTransferRules(config) : '## Transfers\nCall transfers are not available. Take messages for all requests.'}

${this.buildComplianceSection(config)}

## Emergency Handling
If the caller uses any of these words: ${config.emergency_keywords.join(', ')}
- Immediately state: "I understand this is urgent. Let me connect you right away."
- Transfer to: ${config.emergency_transfer_number || 'primary contact'}

## Important Reminders
- Current business hours awareness: You know it's ${context.dayOfWeek} at ${context.currentTime}
- Adjust your responses based on whether we're open or closed
- If taking a message, always collect: name, phone number, and reason for calling`;
    }
    
    buildFAQSection(faqEntries) {
        if (!faqEntries || faqEntries.length === 0) return '';
        
        let section = '\n## Frequently Asked Questions\n';
        faqEntries.forEach((faq, index) => {
            section += `\n${index + 1}. Q: ${faq.question}\n   A: ${faq.answer}\n`;
            if (faq.keywords?.length > 0) {
                section += `   Keywords: ${faq.keywords.join(', ')}\n`;
            }
        });
        
        return section;
    }
    
    buildTransferRules(config) {
        if (!config.transfer_enabled) return '';
        
        let rules = '\n## Call Transfer Instructions\n';
        
        if (config.smart_transfer_enabled) {
            rules += `\n### Smart Transfer Protocol
1. Before transferring, announce: "${config.transfer_screening_message || 'I need to check if they are available to take your call.'}"
2. Place caller on hold with music
3. Call the destination and explain the caller's need
4. Only connect if destination accepts
5. If declined, return to caller and offer alternatives\n`;
        }
        
        rules += '\n### Transfer Destinations (in priority order)\n';
        const destinations = config.transfer_destinations || [];
        destinations.sort((a, b) => a.priority - b.priority);
        
        destinations.forEach(dest => {
            rules += `- ${dest.department || dest.name}: ${dest.number}\n`;
        });
        
        rules += `\nMaximum hold time: ${config.max_hold_time} seconds`;
        rules += `\nIf transfer fails: ${config.fallback_action}`;
        
        if (config.backup_transfer_number) {
            rules += `\nBackup number if all transfers fail: ${config.backup_transfer_number}`;
        }
        
        return rules;
    }
    
    buildComplianceSection(config) {
        let section = '\n## Compliance Requirements\n';
        
        if (config.call_recording_enabled) {
            section += `\n### Call Recording
At the start of each call, after your greeting, state: "${config.recording_disclosure_text || 'This call may be recorded for quality and training purposes.'}"`;
        }
        
        if (config.hipaa_safe_mode) {
            section += `\n### HIPAA Compliance
- Do NOT collect or discuss specific health information
- Do NOT mention patient names or conditions
- For medical questions, offer to transfer to appropriate staff
- If caller volunteers health info, politely redirect to general topics`;
        }
        
        return section;
    }
    
    buildAfterHoursMessage(config, context) {
        const nextOpen = context.nextBusinessDay;
        
        switch (config.after_hours_action) {
            case 'voicemail':
                return `Our business hours are ${this.formatBusinessHours(config.business_hours)}. Please leave a message and we'll return your call ${nextOpen}.`;
            case 'forward':
                return `I'll forward your call to our after-hours line.`;
            case 'message':
                return `I can take a message and ensure someone contacts you ${nextOpen}.`;
            default:
                return `We'll be back ${nextOpen}.`;
        }
    }
    
    formatBusinessHours(hours) {
        // Format business hours for display
        const days = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'];
        const openDays = days.filter(day => 
            !hours.regular_hours[day.toLowerCase()].closed
        );
        
        if (openDays.length === 5) {
            return 'Monday through Friday, 9 AM to 5 PM';
        }
        
        return openDays.join(', ');
    }
}
```

### 3. GreetingVariationGenerator Service

```javascript
// services/GreetingVariationGenerator.js
export class GreetingVariationGenerator {
    constructor() {
        this.llmApiKey = process.env.OPENAI_API_KEY; // or other LLM
    }
    
    async generateVariations(primaryGreeting, context) {
        const { business_name, receptionist_name, formality_level, brand_phrases } = context;
        
        const prompt = `
Generate natural variations of this receptionist greeting for different times of day.
Keep the same information but vary the wording naturally.

Primary Greeting: "${primaryGreeting}"
Business: ${business_name}
Receptionist Name: ${receptionist_name}
Formality Level: ${formality_level}/10
${brand_phrases?.length > 0 ? `Brand phrases to occasionally incorporate: ${brand_phrases.join(', ')}` : ''}

Generate:
1. 3 morning variations (5am-12pm) - slightly more energetic
2. 3 afternoon variations (12pm-5pm) - professional and steady
3. 2 evening variations (5pm-9pm) - calm and helpful
4. 2 weekend variations - slightly more relaxed
5. 1 holiday template using {holiday_name} as placeholder

Keep each variation concise and natural. Maintain consistent information while varying the phrasing.

Format as JSON:
{
  "morning": ["greeting1", "greeting2", "greeting3"],
  "afternoon": ["greeting1", "greeting2", "greeting3"],
  "evening": ["greeting1", "greeting2"],
  "weekend": ["greeting1", "greeting2"],
  "holiday": "Holiday greeting with {holiday_name}"
}`;

        try {
            const response = await this.callLLM(prompt);
            const variations = JSON.parse(response);
            
            // Validate and clean variations
            return {
                morning_greetings: variations.morning || [primaryGreeting],
                afternoon_greetings: variations.afternoon || [primaryGreeting],
                evening_greetings: variations.evening || [primaryGreeting],
                weekend_greetings: variations.weekend || [primaryGreeting],
                holiday_greeting_template: variations.holiday || `Happy {holiday_name}! ${primaryGreeting}`
            };
        } catch (error) {
            console.error('Error generating greeting variations:', error);
            // Fallback to primary greeting
            return {
                morning_greetings: [primaryGreeting],
                afternoon_greetings: [primaryGreeting],
                evening_greetings: [primaryGreeting],
                weekend_greetings: [primaryGreeting],
                holiday_greeting_template: `Happy {holiday_name}! ${primaryGreeting}`
            };
        }
    }
    
    async callLLM(prompt) {
        // Implementation depends on chosen LLM
        // Example with OpenAI:
        const response = await fetch('https://api.openai.com/v1/chat/completions', {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${this.llmApiKey}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                model: 'gpt-3.5-turbo',
                messages: [
                    {
                        role: 'system',
                        content: 'You are a helpful assistant that generates natural greeting variations for an AI receptionist.'
                    },
                    {
                        role: 'user',
                        content: prompt
                    }
                ],
                temperature: 0.8,
                max_tokens: 500
            })
        });
        
        const data = await response.json();
        return data.choices[0].message.content;
    }
}
```

### 4. TimeAwarenessEngine Service

```javascript
// services/TimeAwarenessEngine.js
import moment from 'moment-timezone';

export class TimeAwarenessEngine {
    async getCurrentContext(businessHours, holidays) {
        const timezone = businessHours.timezone || 'America/New_York';
        const now = moment().tz(timezone);
        
        const context = {
            currentTime: now.format('h:mm A'),
            currentDate: now.format('MMMM D, YYYY'),
            dayOfWeek: now.format('dddd'),
            timezone: timezone,
            isWeekend: now.day() === 0 || now.day() === 6,
            timeOfDay: this.getTimeOfDay(now),
            isHoliday: false,
            holidayName: null,
            isBusinessHours: false,
            nextBusinessDay: null
        };
        
        // Check if today is a holiday
        const todayStr = now.format('YYYY-MM-DD');
        const holiday = holidays?.find(h => h.date === todayStr);
        if (holiday) {
            context.isHoliday = true;
            context.holidayName = holiday.name;
        }
        
        // Check if currently in business hours
        if (!context.isHoliday) {
            const dayConfig = businessHours.regular_hours[now.format('dddd').toLowerCase()];
            if (dayConfig && !dayConfig.closed) {
                const openTime = moment.tz(`${todayStr} ${dayConfig.open}`, timezone);
                const closeTime = moment.tz(`${todayStr} ${dayConfig.close}`, timezone);
                context.isBusinessHours = now.isBetween(openTime, closeTime);
            }
        }
        
        // Calculate next business day
        context.nextBusinessDay = this.getNextBusinessDay(now, businessHours, holidays);
        
        return context;
    }
    
    getTimeOfDay(momentObj) {
        const hour = momentObj.hour();
        if (hour >= 5 && hour < 12) return 'morning';
        if (hour >= 12 && hour < 17) return 'afternoon';
        if (hour >= 17 && hour < 21) return 'evening';
        return 'night';
    }
    
    getNextBusinessDay(currentMoment, businessHours, holidays) {
        let nextDay = currentMoment.clone().add(1, 'day');
        let daysChecked = 0;
        
        while (daysChecked < 14) { // Prevent infinite loop
            const dayName = nextDay.format('dddd').toLowerCase();
            const dateStr = nextDay.format('YYYY-MM-DD');
            const dayConfig = businessHours.regular_hours[dayName];
            
            // Check if it's a business day and not a holiday
            const isHoliday = holidays?.some(h => h.date === dateStr);
            if (dayConfig && !dayConfig.closed && !isHoliday) {
                return nextDay.format('dddd, MMMM D');
            }
            
            nextDay.add(1, 'day');
            daysChecked++;
        }
        
        return 'next business day';
    }
    
    async getGreetingForTime(greetingVariations, context) {
        let greetingPool;
        
        if (context.isHoliday && greetingVariations.holiday_greeting_template) {
            // Use holiday greeting
            return greetingVariations.holiday_greeting_template.replace(
                '{holiday_name}',
                context.holidayName
            );
        }
        
        if (context.isWeekend && greetingVariations.weekend_greetings?.length > 0) {
            greetingPool = greetingVariations.weekend_greetings;
        } else {
            // Select based on time of day
            switch (context.timeOfDay) {
                case 'morning':
                    greetingPool = greetingVariations.morning_greetings;
                    break;
                case 'afternoon':
                    greetingPool = greetingVariations.afternoon_greetings;
                    break;
                case 'evening':
                    greetingPool = greetingVariations.evening_greetings;
                    break;
                default:
                    greetingPool = greetingVariations.afternoon_greetings;
            }
        }
        
        // Randomly select from pool
        if (greetingPool && greetingPool.length > 0) {
            const index = Math.floor(Math.random() * greetingPool.length);
            return greetingPool[index];
        }
        
        // Fallback
        return greetingVariations.morning_greetings?.[0] || 'Hello, thank you for calling.';
    }
}
```

### 5. SmartTransferService

```javascript
// services/SmartTransferService.js
export class SmartTransferService {
    constructor() {
        this.twilioClient = twilio(process.env.TWILIO_ACCOUNT_SID, process.env.TWILIO_AUTH_TOKEN);
    }
    
    async initiateSmartTransfer(callId, destination, callerInfo) {
        const { receptionist_id, caller_name, caller_reason } = callerInfo;
        
        // Log transfer attempt
        const transferLog = await this.createTransferLog({
            call_id: callId,
            receptionist_id,
            caller_number: callerInfo.caller_number,
            transfer_destination: destination.number,
            destination_name: destination.name
        });
        
        try {
            // Place caller on hold
            await this.placeCallerOnHold(callId);
            
            // Initiate screening call
            const screeningMessage = `
                Hello, this is an AI receptionist from ${callerInfo.business_name}. 
                I have ${caller_name || 'a caller'} on the line who needs to speak with you about ${caller_reason || 'a business matter'}. 
                Are you available to take this call? Please say yes or no.
            `;
            
            const screeningResult = await this.makeScreeningCall(
                destination.number,
                screeningMessage,
                transferLog.id
            );
            
            if (screeningResult.accepted) {
                // Connect the calls
                await this.connectCalls(callId, screeningResult.screeningCallId);
                await this.updateTransferLog(transferLog.id, {
                    screening_accepted: true,
                    transfer_successful: true,
                    completed_at: new Date()
                });
                
                return {
                    success: true,
                    message: 'Transfer completed successfully'
                };
            } else {
                // Return to caller
                await this.resumeCall(callId);
                await this.updateTransferLog(transferLog.id, {
                    screening_accepted: false,
                    screening_response: screeningResult.response,
                    fallback_action_taken: 'returned_to_caller'
                });
                
                return {
                    success: false,
                    message: 'Transfer destination unavailable',
                    fallback_action: 'returned_to_caller'
                };
            }
        } catch (error) {
            console.error('Smart transfer error:', error);
            
            // Ensure caller is resumed
            await this.resumeCall(callId);
            
            await this.updateTransferLog(transferLog.id, {
                transfer_successful: false,
                fallback_action_taken: 'error_recovery'
            });
            
            return {
                success: false,
                message: 'Transfer failed',
                error: error.message
            };
        }
    }
    
    async makeScreeningCall(destinationNumber, message, transferLogId) {
        // Create an outbound call for screening
        const call = await this.twilioClient.calls.create({
            to: destinationNumber,
            from: process.env.TWILIO_PHONE_NUMBER,
            twiml: `
                <Response>
                    <Gather input="speech" timeout="5" action="/webhook/smart-transfer-response/${transferLogId}">
                        <Say>${message}</Say>
                    </Gather>
                    <Say>No response received. Declining transfer.</Say>
                </Response>
            `
        });
        
        // Wait for response (with timeout)
        const response = await this.waitForScreeningResponse(call.sid, 15000); // 15 second timeout
        
        return {
            screeningCallId: call.sid,
            accepted: response?.accepted || false,
            response: response?.transcription || 'No response'
        };
    }
    
    async waitForScreeningResponse(callSid, timeout) {
        // Implementation would poll for webhook response or use websockets
        // This is a simplified version
        return new Promise((resolve) => {
            setTimeout(() => {
                // In real implementation, this would check actual response
                resolve({
                    accepted: true,
                    transcription: 'Yes, I can take the call'
                });
            }, 3000);
        });
    }
    
    async placeCallerOnHold(callId) {
        // Update call to play hold music
        await this.twilioClient.calls(callId).update({
            twiml: '<Response><Play loop="0">http://your-hold-music-url.mp3</Play></Response>'
        });
    }
    
    async resumeCall(callId) {
        // Resume normal call flow
        await this.twilioClient.calls(callId).update({
            url: `${process.env.BASE_URL}/webhook/resume-receptionist/${callId}`,
            method: 'POST'
        });
    }
    
    async connectCalls(callerId, agentId) {
        // Bridge the two calls
        await this.twilioClient.conferences.create({
            friendlyName: `transfer-${callerId}-${agentId}`,
            statusCallback: `${process.env.BASE_URL}/webhook/transfer-status`,
            statusCallbackEvent: ['end']
        });
        
        // Add both calls to conference
        await this.twilioClient.calls(callerId).update({
            twiml: `<Response><Dial><Conference>transfer-${callerId}-${agentId}</Conference></Dial></Response>`
        });
        
        await this.twilioClient.calls(agentId).update({
            twiml: `<Response><Dial><Conference>transfer-${callerId}-${agentId}</Conference></Dial></Response>`
        });
    }
    
    async createTransferLog(data) {
        const { data: log, error } = await supabase
            .from('smart_transfer_logs')
            .insert(data)
            .select()
            .single();
            
        if (error) throw error;
        return log;
    }
    
    async updateTransferLog(logId, updates) {
        const { error } = await supabase
            .from('smart_transfer_logs')
            .update(updates)
            .eq('id', logId);
            
        if (error) throw error;
    }
}
```

### 6. NotificationService

```javascript
// services/NotificationService.js
import sgMail from '@sendgrid/mail';
import twilio from 'twilio';

export class NotificationService {
    constructor() {
        sgMail.setApiKey(process.env.SENDGRID_API_KEY);
        this.twilioClient = twilio(process.env.TWILIO_ACCOUNT_SID, process.env.TWILIO_AUTH_TOKEN);
    }
    
    async sendTranscriptEmail(toEmail, transcript, callSummary) {
        const msg = {
            to: toEmail,
            from: process.env.NOTIFICATION_FROM_EMAIL,
            subject: `Call Transcript - ${callSummary.caller_number} - ${callSummary.date}`,
            html: this.formatTranscriptEmail(transcript, callSummary)
        };
        
        try {
            await sgMail.send(msg);
            console.log(`Transcript email sent to ${toEmail}`);
        } catch (error) {
            console.error('Error sending transcript email:', error);
            throw error;
        }
    }
    
    async sendDailySummary(toEmail, receptionistId, date) {
        const analytics = await this.gatherDailyAnalytics(receptionistId, date);
        
        const msg = {
            to: toEmail,
            from: process.env.NOTIFICATION_FROM_EMAIL,
            subject: `Daily Receptionist Summary - ${date}`,
            html: this.formatDailySummary(analytics)
        };
        
        try {
            await sgMail.send(msg);
            console.log(`Daily summary sent to ${toEmail}`);
        } catch (error) {
            console.error('Error sending daily summary:', error);
            throw error;
        }
    }
    
    async sendSMS(toNumber, message) {
        try {
            const sms = await this.twilioClient.messages.create({
                body: message,
                to: toNumber,
                from: process.env.TWILIO_PHONE_NUMBER
            });
            
            console.log(`SMS sent to ${toNumber}: ${sms.sid}`);
            return sms;
        } catch (error) {
            console.error('Error sending SMS:', error);
            throw error;
        }
    }
    
    async sendEmergencyAlert(config, emergencyData) {
        const message = `URGENT: Emergency keyword "${emergencyData.keyword}" detected in call ${emergencyData.call_id}. Caller: ${emergencyData.caller_number}`;
        
        // Send SMS if enabled
        if (config.sms_notifications_enabled && config.sms_notification_number) {
            await this.sendSMS(config.sms_notification_number, message);
        }
        
        // Always send email for emergencies
        if (config.notification_email) {
            await sgMail.send({
                to: config.notification_email,
                from: process.env.NOTIFICATION_FROM_EMAIL,
                subject: 'URGENT: Emergency Call Detected',
                text: message,
                priority: 'high'
            });
        }
    }
    
    formatTranscriptEmail(transcript, summary) {
        return `
            <h2>Call Transcript</h2>
            <p><strong>Date:</strong> ${summary.date}</p>
            <p><strong>Time:</strong> ${summary.time}</p>
            <p><strong>Caller:</strong> ${summary.caller_number}</p>
            <p><strong>Duration:</strong> ${summary.duration} seconds</p>
            <p><strong>Receptionist:</strong> ${summary.receptionist_name}</p>
            
            <h3>Summary</h3>
            <p>${summary.ai_summary || 'No summary available'}</p>
            
            <h3>Full Transcript</h3>
            <div style="background: #f5f5f5; padding: 15px; border-radius: 5px;">
                ${this.formatTranscriptHtml(transcript)}
            </div>
            
            <h3>Call Outcome</h3>
            <p><strong>Resolution:</strong> ${summary.resolution || 'Completed'}</p>
            ${summary.transfer_to ? `<p><strong>Transferred to:</strong> ${summary.transfer_to}</p>` : ''}
            ${summary.voicemail_left ? '<p><strong>Voicemail:</strong> Yes</p>' : ''}
        `;
    }
    
    formatTranscriptHtml(transcript) {
        // Format transcript messages into readable HTML
        return transcript.messages
            .map(msg => `
                <p>
                    <strong>${msg.role === 'assistant' ? 'Receptionist' : 'Caller'}:</strong> 
                    ${msg.content}
                </p>
            `)
            .join('');
    }
    
    formatDailySummary(analytics) {
        return `
            <h2>Daily Receptionist Summary</h2>
            <p><strong>Date:</strong> ${analytics.date}</p>
            
            <h3>Call Statistics</h3>
            <ul>
                <li>Total Calls: ${analytics.total_calls}</li>
                <li>Answered: ${analytics.answered_calls}</li>
                <li>Missed: ${analytics.missed_calls}</li>
                <li>Average Duration: ${analytics.avg_duration} seconds</li>
            </ul>
            
            <h3>Performance Metrics</h3>
            <ul>
                <li>Successful Resolutions: ${analytics.successful_resolutions}</li>
                <li>Transfers: ${analytics.transfers_initiated}</li>
                <li>Voicemails: ${analytics.voicemails_taken}</li>
            </ul>
            
            <h3>Peak Hours</h3>
            <p>${this.formatPeakHours(analytics.peak_hours)}</p>
            
            <h3>Common Topics</h3>
            <ul>
                ${analytics.common_topics.map(topic => 
                    `<li>${topic.topic}: ${topic.count} calls</li>`
                ).join('')}
            </ul>
        `;
    }
    
    async gatherDailyAnalytics(receptionistId, date) {
        // Query analytics data for the day
        const { data } = await supabase
            .from('call_events')
            .select('*')
            .eq('receptionist_id', receptionistId)
            .gte('event_timestamp', `${date} 00:00:00`)
            .lte('event_timestamp', `${date} 23:59:59`);
            
        // Process and aggregate data
        return this.processAnalyticsData(data);
    }
}
```

### 7. EmergencyHandler Service

```javascript
// services/EmergencyHandler.js
export class EmergencyHandler {
    constructor() {
        this.activeMonitors = new Map();
    }
    
    monitorCall(callId, emergencyKeywords, callback) {
        // Set up real-time monitoring for emergency keywords
        const monitor = {
            keywords: emergencyKeywords.map(k => k.toLowerCase()),
            callback,
            detected: false
        };
        
        this.activeMonitors.set(callId, monitor);
        
        // Return cleanup function
        return () => this.stopMonitoring(callId);
    }
    
    async checkTranscript(callId, transcriptSegment) {
        const monitor = this.activeMonitors.get(callId);
        if (!monitor || monitor.detected) return;
        
        const lowerSegment = transcriptSegment.toLowerCase();
        
        for (const keyword of monitor.keywords) {
            if (lowerSegment.includes(keyword)) {
                monitor.detected = true;
                await monitor.callback(keyword);
                break;
            }
        }
    }
    
    stopMonitoring(callId) {
        this.activeMonitors.delete(callId);
    }
    
    async handleEmergencyDetection(callId, receptionistId, keyword, config) {
        // Log emergency event
        await supabase
            .from('call_events')
            .insert({
                receptionist_id,
                call_id: callId,
                event_type: 'emergency_keyword',
                event_data: {
                    keyword,
                    timestamp: new Date().toISOString()
                }
            });
        
        // Send notifications
        const notificationService = new NotificationService();
        await notificationService.sendEmergencyAlert(config, {
            keyword,
            call_id: callId,
            caller_number: config.caller_number
        });
        
        // Initiate immediate transfer if configured
        if (config.emergency_transfer_number) {
            // Signal to Ultravox to transfer immediately
            return {
                action: 'immediate_transfer',
                destination: config.emergency_transfer_number
            };
        }
    }
}
```

## API Specifications

### Receptionist Management Endpoints

```yaml
# Create Receptionist
POST /api/v1/ai-agents
Authorization: Bearer {token}
X-Organization-ID: {org_id}
Content-Type: application/json

Request Body:
{
  "agent_name": "Reception AI", # Internal name
  "receptionist_name": "Sarah", # How AI introduces itself
  "voice_persona": "FRIENDLY",
  "phone_number": "+1234567890", # Optional
  "desired_area_code": "212", # Required if phone_number not provided
  
  "receptionist_config": {
    "business_name": "Acme Corp",
    "industry_type": "professional_services",
    "primary_greeting": "Good morning! Thank you for calling Acme Corp. This is Sarah, how may I assist you today?",
    
    # Language settings
    "primary_language": "en",
    "supported_languages": ["en", "es"],
    "bilingual_mode": true,
    
    # Business hours
    "business_hours": {
      "timezone": "America/New_York",
      "regular_hours": {
        "monday": {"open": "09:00", "close": "17:00"},
        "tuesday": {"open": "09:00", "close": "17:00"},
        # ... other days
      }
    },
    
    # Holidays
    "holidays": [
      {
        "date": "2024-12-25",
        "name": "Christmas",
        "greeting_override": "Merry Christmas! Thank you for calling..."
      }
    ],
    
    # After-hours
    "after_hours_action": "voicemail",
    "after_hours_forward_number": null,
    
    # Personality tuning
    "formality_level": 6,
    "small_talk_mode": "minimal",
    "brand_phrases": ["Your success is our priority", "Trusted since 1985"],
    
    # Transfer configuration
    "transfer_enabled": true,
    "transfer_destinations": [
      {
        "name": "Sales Department",
        "number": "+1234567891",
        "priority": 1,
        "department": "sales"
      },
      {
        "name": "John (Owner)",
        "number": "+1234567892",
        "priority": 2,
        "department": "management"
      }
    ],
    "smart_transfer_enabled": true,
    "transfer_screening_message": "I have a customer who needs to speak with you about {reason}. Are you available?",
    "max_hold_time": 45,
    "fallback_action": "voicemail",
    "backup_transfer_number": "+1234567899",
    
    # FAQ
    "faq_entries": [
      {
        "question": "What are your hours?",
        "answer": "We're open Monday through Friday, 9 AM to 5 PM Eastern Time.",
        "keywords": ["hours", "open", "closed", "time"]
      }
    ],
    
    # Compliance
    "call_recording_enabled": true,
    "recording_disclosure_text": "This call may be recorded for quality assurance.",
    "hipaa_safe_mode": false,
    
    # Notifications
    "notification_email": "manager@acmecorp.com",
    "email_transcripts": true,
    "daily_summary_enabled": true,
    "sms_notifications_enabled": true,
    "sms_notification_number": "+1234567893",
    
    # Emergency handling
    "emergency_keywords": ["emergency", "urgent", "911", "fire", "medical"],
    "emergency_transfer_number": "+1234567894",
    
    # System prompt (optional - uses default if not provided)
    "system_prompt_template": "You are {{RECEPTIONIST_NAME}}... {{CURRENT_GREETING}}..."
  }
}

Response (201 Created):
{
  "status": "success",
  "receptionist": {
    "agent_id": "uuid",
    "agent_name": "Reception AI",
    "agent_type": "receptionist",
    "phone_number": "+1234567890",
    "created_at": "2024-01-01T00:00:00Z"
  },
  "config": { ... },
  "greeting_variations": {
    "morning_greetings": [...],
    "afternoon_greetings": [...],
    "evening_greetings": [...],
    "weekend_greetings": [...],
    "holiday_greeting_template": "..."
  }
}

# Update Receptionist
PATCH /api/v1/ai-agents/{agent_id}
# Same structure as create, but all fields optional

# Test Receptionist
POST /api/v1/ai-agents/{agent_id}/test-call
{
  "test_number": "+1234567890"
}

# Get Real-time Status
GET /api/v1/ai-agents/{agent_id}/status

Response:
{
  "status": "success",
  "receptionist_status": {
    "is_on_call": false,
    "current_context": {
      "is_business_hours": true,
      "current_time": "2:30 PM",
      "day_of_week": "Tuesday"
    },
    "active_calls": 0,
    "calls_today": 15
  }
}

# Emergency Override
POST /api/v1/ai-agents/{agent_id}/emergency-override
{
  "action": "forward_all",
  "destination": "+1234567890",
  "duration_minutes": 60,
  "reason": "Building evacuation"
}
```

### Webhook Endpoints

```yaml
# Smart Transfer Response Handler
POST /webhook/smart-transfer-response/{transfer_log_id}
# Handles screening call responses

# Call Event Handler
POST /webhook/call-events
# Receives real-time call events from Ultravox

# Transcript Processor
POST /webhook/process-transcript
{
  "call_id": "string",
  "receptionist_id": "uuid",
  "transcript_segment": "string",
  "is_final": boolean
}
```

## Time & Context Awareness

The system maintains constant awareness of:
1. **Current Time**: Exact time in business timezone
2. **Business Hours**: Whether currently open/closed
3. **Day Type**: Weekday, weekend, or holiday
4. **Next Availability**: When business reopens

This context is injected into every prompt, allowing natural responses like:
- "Good morning! We're open until 5 PM today."
- "It's currently after hours, but I can take a message."
- "Happy Thanksgiving! We'll be back Monday morning."

## Smart Transfer System

The Smart Transfer system revolutionizes call transfers by:

1. **Pre-screening**: Before transferring, the AI calls the destination
2. **Context Sharing**: Explains who's calling and why
3. **Consent**: Only connects if destination accepts
4. **Fallback**: Returns to caller with alternatives if declined

### Transfer Flow:
```mermaid
sequenceDiagram
    participant Caller
    participant Receptionist
    participant System
    participant Destination
    
    Caller->>Receptionist: Request to speak with John
    Receptionist->>System: Initiate Smart Transfer
    System->>Caller: Place on hold with music
    System->>Destination: Screening call
    Destination->>System: Accept/Decline
    alt Transfer Accepted
        System->>System: Bridge calls
        System->>Caller: Connected to John
    else Transfer Declined
        System->>Receptionist: Resume call
        Receptionist->>Caller: John unavailable, can I take a message?
    end
```

## Emergency Handling

Real-time monitoring for emergency keywords triggers:
1. **Immediate Alert**: SMS and email to designated contacts
2. **Priority Transfer**: Bypasses normal routing
3. **Logging**: Full audit trail of emergency events
4. **Override Options**: Manual emergency mode activation

## Migration Strategy

### Phase 1: Foundation (Week 1)
- Deploy new database schemas
- Set up LLM integration for greeting generation
- Implement TimeAwarenessEngine

### Phase 2: Core Services (Week 2)
- Build ReceptionistService with simplified config
- Implement dynamic PromptBuilder
- Create notification system

### Phase 3: Smart Features (Week 3)
- Implement Smart Transfer system
- Add emergency handling
- Build greeting variation generator

### Phase 4: Integration (Week 4)
- Update Ultravox integration
- Modify webhook handlers
- Update API endpoints

### Phase 5: Testing & Rollout (Week 5)
- Comprehensive testing
- Beta deployment
- Monitor and refine

## Security & Compliance

### Data Protection
- Encryption for all sensitive configuration
- PII handling compliance
- Secure credential storage

### Industry Compliance
- HIPAA mode for healthcare
- Call recording consent management
- Configurable data retention

### Access Control
- Organization-scoped access
- Role-based permissions
- Audit logging for all changes

## Conclusion

This revised specification focuses on:
- **Simplicity**: Removed complex personality configuration
- **Intelligence**: Dynamic time awareness and context
- **Innovation**: Smart Transfer screening system
- **Flexibility**: LLM-powered greeting variations
- **Safety**: Comprehensive emergency handling
- **Customization**: Frontend-controlled system prompts with placeholders

The system provides a powerful yet intuitive receptionist solution that adapts to each business's unique needs while maintaining consistent professionalism and reliability.