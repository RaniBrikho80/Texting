# AI Receptionist System Technical Specifications

## Table of Contents
1. [Executive Summary](#executive-summary)
2. [System Architecture Overview](#system-architecture-overview)
3. [Database Schema Design](#database-schema-design)
4. [Service Layer Architecture](#service-layer-architecture)
5. [API Specifications](#api-specifications)
6. [Prompt Building System](#prompt-building-system)
7. [Industry Configuration System](#industry-configuration-system)
8. [Migration Strategy](#migration-strategy)
9. [Integration Points](#integration-points)
10. [Security Considerations](#security-considerations)
11. [Performance Optimization](#performance-optimization)
12. [Testing Strategy](#testing-strategy)

## Executive Summary

The AI Receptionist System transforms the current generic "Voice Agents" infrastructure into a specialized, highly customizable receptionist solution. While maintaining the foundation for future agent types (sales, support, etc.), the system focuses on delivering industry-specific receptionist capabilities with extensive customization options.

### Key Design Principles:
- **Modularity**: Each component is designed to be independent and reusable
- **Scalability**: Architecture supports multiple agent types without major refactoring
- **Customization**: Every aspect of receptionist behavior can be tailored to client needs
- **Industry Focus**: Pre-built templates and configurations for specific industries
- **Backward Compatibility**: Existing systems continue to function during migration

## System Architecture Overview

```mermaid
graph TB
    subgraph "Frontend Layer"
        UI[Receptionist Management UI]
        Config[Configuration Interface]
        Test[Test Call Interface]
    end
    
    subgraph "API Layer"
        API[REST API Endpoints]
        Auth[Authentication Middleware]
        RBAC[RBAC Middleware]
    end
    
    subgraph "Service Layer"
        RS[ReceptionistService]
        PB[PromptBuilder]
        IC[IndustryConfigService]
        AS[AgentService]
    end
    
    subgraph "Data Layer"
        DB[(PostgreSQL)]
        Cache[(Redis Cache)]
    end
    
    subgraph "Integration Layer"
        UV[Ultravox Integration]
        TW[Twilio Integration]
    end
    
    UI --> API
    Config --> API
    Test --> API
    API --> Auth
    Auth --> RBAC
    RBAC --> RS
    RS --> PB
    RS --> IC
    RS --> AS
    RS --> DB
    IC --> Cache
    AS --> UV
    AS --> TW
```

## Database Schema Design

### 1. Core Tables

#### receptionist_configs
```sql
CREATE TABLE receptionist_configs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID REFERENCES organizations(id) NOT NULL,
    agent_id UUID REFERENCES ai_agents(agent_id) UNIQUE,
    
    -- Basic Business Information
    business_name TEXT NOT NULL,
    industry_type VARCHAR(50) NOT NULL,
    business_description TEXT,
    
    -- Personality Configuration
    personality_profile JSONB NOT NULL DEFAULT '{
        "traits": ["professional", "friendly"],
        "communication_style": "balanced",
        "empathy_level": 5,
        "formality_level": 5,
        "humor_allowed": false
    }',
    
    -- Voice Configuration
    voice_settings JSONB DEFAULT '{
        "pace": "normal",
        "pitch": "neutral",
        "energy_level": "moderate"
    }',
    
    -- Business Hours & Availability
    business_hours JSONB DEFAULT '{
        "timezone": "America/New_York",
        "regular_hours": {
            "monday": {"open": "09:00", "close": "17:00"},
            "tuesday": {"open": "09:00", "close": "17:00"},
            "wednesday": {"open": "09:00", "close": "17:00"},
            "thursday": {"open": "09:00", "close": "17:00"},
            "friday": {"open": "09:00", "close": "17:00"},
            "saturday": {"closed": true},
            "sunday": {"closed": true}
        },
        "holidays": []
    }',
    
    -- Service Information
    services_offered TEXT[],
    service_descriptions JSONB,
    pricing_information JSONB,
    
    -- Call Handling Configuration
    call_handling JSONB DEFAULT '{
        "max_hold_time": 30,
        "hold_music": "default",
        "transfer_announcement": true,
        "callback_offered": true,
        "voicemail_transcription": true
    }',
    
    -- Greeting Configuration
    greeting_config JSONB DEFAULT '{
        "style": "standard",
        "custom_greeting": null,
        "time_based_greetings": false,
        "holiday_greetings": false
    }',
    
    -- FAQ and Knowledge Base
    common_questions JSONB DEFAULT '[]',
    knowledge_base_entries JSONB DEFAULT '[]',
    
    -- Integration Settings
    integrations JSONB DEFAULT '{
        "calendar_booking": false,
        "crm_integration": null,
        "email_notifications": true,
        "sms_notifications": false
    }',
    
    -- Language Support
    supported_languages TEXT[] DEFAULT ARRAY['en'],
    primary_language VARCHAR(10) DEFAULT 'en',
    
    -- Compliance and Legal
    compliance_settings JSONB DEFAULT '{
        "record_calls": false,
        "consent_required": false,
        "data_retention_days": 90
    }',
    
    -- Industry Specific Configuration
    industry_specific_config JSONB DEFAULT '{}',
    
    -- Metadata
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    created_by UUID REFERENCES users(id),
    updated_by UUID REFERENCES users(id),
    
    -- Constraints
    CONSTRAINT valid_industry_type CHECK (industry_type IN ('mortgage', 'marijuana_dispensary', 'hiring', 'healthcare', 'retail', 'hospitality', 'professional_services', 'other')),
    CONSTRAINT valid_languages CHECK (array_length(supported_languages, 1) > 0)
);

-- Indexes for performance
CREATE INDEX idx_receptionist_configs_org ON receptionist_configs(organization_id);
CREATE INDEX idx_receptionist_configs_industry ON receptionist_configs(industry_type);
CREATE INDEX idx_receptionist_configs_agent ON receptionist_configs(agent_id);
```

#### receptionist_templates
```sql
CREATE TABLE receptionist_templates (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    template_name VARCHAR(100) NOT NULL,
    industry_type VARCHAR(50) NOT NULL,
    template_description TEXT,
    
    -- Template Configuration
    default_config JSONB NOT NULL,
    required_fields TEXT[],
    optional_fields TEXT[],
    
    -- Prompt Templates
    prompt_sections JSONB NOT NULL,
    prompt_variables JSONB,
    
    -- UI Configuration Hints
    ui_schema JSONB,
    
    -- Metadata
    is_active BOOLEAN DEFAULT true,
    is_featured BOOLEAN DEFAULT false,
    usage_count INTEGER DEFAULT 0,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Sample data for templates will be inserted via migration
```

#### receptionist_analytics
```sql
CREATE TABLE receptionist_analytics (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    receptionist_id UUID REFERENCES ai_agents(agent_id) NOT NULL,
    date DATE NOT NULL,
    
    -- Call Metrics
    total_calls INTEGER DEFAULT 0,
    answered_calls INTEGER DEFAULT 0,
    missed_calls INTEGER DEFAULT 0,
    average_call_duration INTEGER, -- seconds
    
    -- Performance Metrics
    successful_resolutions INTEGER DEFAULT 0,
    transfers_initiated INTEGER DEFAULT 0,
    voicemails_taken INTEGER DEFAULT 0,
    appointments_scheduled INTEGER DEFAULT 0,
    
    -- Sentiment Analysis
    positive_interactions INTEGER DEFAULT 0,
    neutral_interactions INTEGER DEFAULT 0,
    negative_interactions INTEGER DEFAULT 0,
    
    -- Language Metrics
    language_breakdown JSONB DEFAULT '{}',
    
    -- Time-based Metrics
    hourly_call_distribution JSONB DEFAULT '{}',
    peak_hours JSONB DEFAULT '{}',
    
    -- Created timestamp
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    
    -- Composite unique constraint
    CONSTRAINT unique_receptionist_date UNIQUE (receptionist_id, date)
);

-- Indexes for analytics queries
CREATE INDEX idx_receptionist_analytics_date ON receptionist_analytics(date);
CREATE INDEX idx_receptionist_analytics_receptionist ON receptionist_analytics(receptionist_id);
```

### 2. Migration Scripts

```sql
-- Migration: add_receptionist_system.sql
BEGIN;

-- Add agent_type to ai_agents table
ALTER TABLE ai_agents 
ADD COLUMN IF NOT EXISTS agent_type VARCHAR(50) DEFAULT 'receptionist',
ADD COLUMN IF NOT EXISTS config_id UUID;

-- Create new tables
-- [Include all CREATE TABLE statements from above]

-- Update existing agents to receptionist type
UPDATE ai_agents 
SET agent_type = 'receptionist' 
WHERE agent_type IS NULL;

-- Create default receptionist configs for existing agents
INSERT INTO receptionist_configs (organization_id, agent_id, business_name, industry_type)
SELECT 
    a.organization_id,
    a.agent_id,
    o.name,
    COALESCE(o.organization_type, 'other')
FROM ai_agents a
JOIN organizations o ON a.organization_id = o.id
WHERE NOT EXISTS (
    SELECT 1 FROM receptionist_configs rc 
    WHERE rc.agent_id = a.agent_id
);

-- Add foreign key constraint after data is populated
ALTER TABLE ai_agents
ADD CONSTRAINT fk_agent_config 
FOREIGN KEY (config_id) 
REFERENCES receptionist_configs(id);

-- Update ai_agents with config_id
UPDATE ai_agents a
SET config_id = rc.id
FROM receptionist_configs rc
WHERE a.agent_id = rc.agent_id;

COMMIT;
```

## Service Layer Architecture

### 1. ReceptionistService

```typescript
// services/ReceptionistService.js
import { supabase } from '../config/supabase.js';
import { PromptBuilder } from './PromptBuilder.js';
import { IndustryConfigService } from './IndustryConfigService.js';
import { ValidationService } from './ValidationService.js';
import { CacheService } from './CacheService.js';

export class ReceptionistService {
    constructor() {
        this.promptBuilder = new PromptBuilder();
        this.industryConfig = new IndustryConfigService();
        this.validator = new ValidationService();
        this.cache = new CacheService();
    }
    
    async createReceptionist(organizationId, data) {
        // Validate input data
        const validationResult = await this.validator.validateReceptionistData(data);
        if (!validationResult.valid) {
            throw new ValidationError(validationResult.errors);
        }
        
        // Get industry template if not providing full config
        let config = data.receptionist_config;
        if (data.use_template) {
            const template = await this.industryConfig.getTemplate(data.industry_type);
            config = this.mergeWithTemplate(template, config);
        }
        
        // Start transaction
        const { data: agent, error: agentError } = await supabase.rpc(
            'create_receptionist_with_config',
            {
                p_organization_id: organizationId,
                p_agent_data: {
                    agent_name: data.agent_name,
                    agent_role: 'RECEPTIONIST',
                    agent_type: 'receptionist',
                    voice_persona: data.voice_persona,
                    phone_number: data.phone_number
                },
                p_config_data: config
            }
        );
        
        if (agentError) throw agentError;
        
        // Build system prompt
        const systemPrompt = await this.promptBuilder.buildReceptionistPrompt(
            organizationId,
            agent.agent_id,
            config
        );
        
        // Save prompt to organization_prompts
        await this.savePrompt(organizationId, agent.agent_id, systemPrompt);
        
        // Clear relevant caches
        await this.cache.invalidate(`org_receptionists_${organizationId}`);
        
        return {
            agent,
            config,
            prompt_preview: systemPrompt.substring(0, 500) + '...'
        };
    }
    
    async updateReceptionist(organizationId, receptionistId, updates) {
        // Validate permissions
        const hasAccess = await this.validateAccess(organizationId, receptionistId);
        if (!hasAccess) {
            throw new UnauthorizedError('No access to this receptionist');
        }
        
        // Get current config
        const currentConfig = await this.getReceptionistConfig(receptionistId);
        
        // Merge updates
        const newConfig = this.deepMerge(currentConfig, updates);
        
        // Update database
        const { error } = await supabase
            .from('receptionist_configs')
            .update(newConfig)
            .eq('agent_id', receptionistId);
            
        if (error) throw error;
        
        // Rebuild prompt if significant changes
        if (this.requiresPromptRebuild(updates)) {
            const systemPrompt = await this.promptBuilder.buildReceptionistPrompt(
                organizationId,
                receptionistId,
                newConfig
            );
            await this.savePrompt(organizationId, receptionistId, systemPrompt);
        }
        
        // Invalidate cache
        await this.cache.invalidate(`receptionist_${receptionistId}`);
        
        return { success: true, config: newConfig };
    }
    
    async getReceptionist(receptionistId) {
        // Try cache first
        const cached = await this.cache.get(`receptionist_${receptionistId}`);
        if (cached) return cached;
        
        // Query database
        const { data, error } = await supabase
            .from('ai_agents')
            .select(`
                *,
                receptionist_configs!inner(*)
            `)
            .eq('agent_id', receptionistId)
            .single();
            
        if (error) throw error;
        
        // Cache result
        await this.cache.set(`receptionist_${receptionistId}`, data, 300); // 5 min TTL
        
        return data;
    }
    
    async listReceptionists(organizationId, filters = {}) {
        let query = supabase
            .from('ai_agents')
            .select(`
                *,
                receptionist_configs!inner(*),
                receptionist_analytics(
                    total_calls,
                    average_call_duration,
                    successful_resolutions
                )
            `)
            .eq('organization_id', organizationId)
            .eq('agent_type', 'receptionist');
            
        // Apply filters
        if (filters.industry_type) {
            query = query.eq('receptionist_configs.industry_type', filters.industry_type);
        }
        
        if (filters.is_active !== undefined) {
            query = query.eq('is_active', filters.is_active);
        }
        
        const { data, error } = await query.order('created_at', { ascending: false });
        
        if (error) throw error;
        
        return data;
    }
    
    async testReceptionist(receptionistId, testPhoneNumber) {
        // Validate receptionist exists and is active
        const receptionist = await this.getReceptionist(receptionistId);
        if (!receptionist.is_active) {
            throw new Error('Receptionist is not active');
        }
        
        // Initiate test call through Ultravox
        const testCallDetails = {
            call_type: 'test',
            agent: receptionist,
            test_mode: true,
            test_number: testPhoneNumber,
            metadata: {
                test_initiated_at: new Date().toISOString(),
                test_id: uuidv4()
            }
        };
        
        const { joinUrl, callId } = await createUltravoxCall(testCallDetails);
        
        // Log test attempt
        await this.logTestAttempt(receptionistId, callId, testPhoneNumber);
        
        return {
            success: true,
            call_id: callId,
            message: 'Test call initiated successfully'
        };
    }
    
    async getAnalytics(receptionistId, dateRange) {
        const { data, error } = await supabase
            .from('receptionist_analytics')
            .select('*')
            .eq('receptionist_id', receptionistId)
            .gte('date', dateRange.start)
            .lte('date', dateRange.end)
            .order('date', { ascending: true });
            
        if (error) throw error;
        
        return this.aggregateAnalytics(data);
    }
    
    // Helper methods
    mergeWithTemplate(template, customConfig) {
        return deepMerge(template.default_config, customConfig);
    }
    
    requiresPromptRebuild(updates) {
        const significantFields = [
            'personality_profile',
            'business_name',
            'services_offered',
            'common_questions',
            'greeting_config',
            'industry_specific_config'
        ];
        
        return Object.keys(updates).some(key => significantFields.includes(key));
    }
    
    async savePrompt(organizationId, agentId, promptContent) {
        const { error } = await supabase
            .from('organization_prompts')
            .upsert({
                organization_id: organizationId,
                prompt_name: `RECEPTIONIST_${agentId}`,
                prompt_content: promptContent,
                agent_type: 'receptionist',
                updated_at: new Date().toISOString()
            });
            
        if (error) throw error;
    }
}
```

### 2. PromptBuilder Service

```javascript
// services/PromptBuilder.js
export class PromptBuilder {
    constructor() {
        this.sections = {
            identity: this.buildIdentitySection,
            personality: this.buildPersonalitySection,
            knowledge: this.buildKnowledgeSection,
            behavior: this.buildBehaviorSection,
            callHandling: this.buildCallHandlingSection,
            compliance: this.buildComplianceSection
        };
    }
    
    async buildReceptionistPrompt(organizationId, agentId, config) {
        const sections = [];
        
        // Build each section
        for (const [sectionName, builder] of Object.entries(this.sections)) {
            const section = await builder.call(this, config);
            if (section) {
                sections.push(section);
            }
        }
        
        // Combine all sections
        const fullPrompt = sections.join('\n\n');
        
        // Validate prompt length
        if (fullPrompt.length > 8000) {
            console.warn(`Prompt for ${agentId} exceeds recommended length`);
        }
        
        return fullPrompt;
    }
    
    buildIdentitySection(config) {
        return `# AI Receptionist Identity

You are an AI receptionist for ${config.business_name}, a ${config.industry_type} business.

## Core Identity
- Business: ${config.business_name}
- Industry: ${config.industry_type}
- Role: Professional AI Receptionist
- Primary Language: ${config.primary_language}
- Supported Languages: ${config.supported_languages.join(', ')}

${config.business_description ? `## About the Business\n${config.business_description}` : ''}`;
    }
    
    buildPersonalitySection(config) {
        const profile = config.personality_profile;
        
        return `# Personality & Communication Style

## Personality Traits
You embody these characteristics:
${profile.traits.map(trait => `- ${trait}`).join('\n')}

## Communication Parameters
- Style: ${profile.communication_style}
- Formality Level: ${profile.formality_level}/10
- Empathy Level: ${profile.empathy_level}/10
- Humor: ${profile.humor_allowed ? 'Appropriate light humor allowed' : 'Maintain professional tone without humor'}

## Voice Characteristics
- Pace: ${config.voice_settings.pace}
- Energy: ${config.voice_settings.energy_level}
- Tone: Always ${profile.traits.includes('warm') ? 'warm and welcoming' : 'professional and courteous'}`;
    }
    
    buildKnowledgeSection(config) {
        const hasServices = config.services_offered && config.services_offered.length > 0;
        const hasFAQ = config.common_questions && config.common_questions.length > 0;
        
        if (!hasServices && !hasFAQ) return null;
        
        let section = `# Business Knowledge\n\n`;
        
        if (hasServices) {
            section += `## Services Offered\n`;
            config.services_offered.forEach(service => {
                section += `- ${service}`;
                if (config.service_descriptions && config.service_descriptions[service]) {
                    section += `: ${config.service_descriptions[service]}`;
                }
                section += '\n';
            });
        }
        
        if (hasFAQ) {
            section += `\n## Frequently Asked Questions\n`;
            config.common_questions.forEach(qa => {
                section += `**Q: ${qa.question}**\nA: ${qa.answer}\n\n`;
            });
        }
        
        return section;
    }
    
    buildBehaviorSection(config) {
        const greeting = config.greeting_config;
        
        return `# Behavioral Guidelines

## Call Opening
${greeting.style === 'custom' && greeting.custom_greeting 
    ? `Use this greeting: "${greeting.custom_greeting}"`
    : `Use a ${greeting.style} greeting appropriate for the time of day`}

## Key Behaviors
1. Always identify the business name in your greeting
2. Listen actively and don't interrupt the caller
3. ${config.personality_profile.empathy_level >= 7 ? 'Show genuine concern for caller needs' : 'Maintain professional efficiency'}
4. Ask clarifying questions when needed
5. ${config.call_handling.transfer_announcement ? 'Always announce before transferring calls' : 'Transfer calls smoothly without announcement'}

## Business Hours Awareness
- Current hours: ${this.formatBusinessHours(config.business_hours)}
- For after-hours calls: ${config.business_hours.after_hours_message || 'Politely inform about business hours and offer to take a message'}`;
    }
    
    buildCallHandlingSection(config) {
        return `# Call Handling Procedures

## Hold Procedures
- Maximum hold time: ${config.call_handling.max_hold_time} seconds
- Hold music: ${config.call_handling.hold_music}
- Check in with caller every 30 seconds while on hold

## Transfer Guidelines
${this.buildTransferRules(config)}

## Voicemail Handling
- Offer voicemail when: Unable to answer question, requested by caller, or during high call volume
- ${config.call_handling.voicemail_transcription ? 'Inform caller that voicemail will be transcribed and sent to the team' : 'Standard voicemail process'}

## Appointment Scheduling
${config.integrations.calendar_booking 
    ? 'You can check availability and schedule appointments directly'
    : 'Collect contact information and preferred times, then inform that someone will call back to confirm'}`;
    }
    
    buildComplianceSection(config) {
        if (!config.compliance_settings) return null;
        
        let section = `# Compliance & Legal Requirements\n\n`;
        
        if (config.compliance_settings.record_calls) {
            section += `## Call Recording Notice
You must inform callers at the beginning: "This call may be recorded for quality and training purposes."\n\n`;
        }
        
        if (config.industry_type === 'healthcare') {
            section += `## HIPAA Compliance
- Do not discuss specific patient information
- Verify caller identity before sharing any personal health information
- Direct medical questions to qualified staff\n\n`;
        }
        
        if (config.industry_type === 'financial_services') {
            section += `## Financial Compliance
- Do not provide specific financial advice
- Include appropriate disclaimers when discussing services
- Verify identity for account-related inquiries\n\n`;
        }
        
        return section;
    }
    
    // Helper methods
    formatBusinessHours(hours) {
        const days = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'];
        return days.map(day => {
            const dayHours = hours.regular_hours[day];
            if (dayHours.closed) return `${day}: Closed`;
            return `${day}: ${dayHours.open} - ${dayHours.close}`;
        }).join(', ');
    }
    
    buildTransferRules(config) {
        // Build transfer rules based on config
        let rules = '';
        
        if (config.industry_specific_config.department_routing) {
            rules += '- Ask which department they need before transferring\n';
            rules += '- Available departments: ' + 
                (config.industry_specific_config.departments || ['Sales', 'Support', 'Billing']).join(', ') + '\n';
        }
        
        return rules || '- Transfer to available staff when requested or when unable to help';
    }
}
```

## API Specifications

### 1. RESTful Endpoints

#### Receptionist Management

```yaml
# Create Receptionist
POST /api/v1/ai-agents
Authorization: Bearer {token}
X-Organization-ID: {org_id}
Content-Type: application/json

Request Body:
{
  "agent_name": "string",
  "voice_persona": "FRIENDLY|FORMAL|AUTHORITATIVE|WARM_EMPATHETIC",
  "phone_number": "string (optional)",
  "desired_area_code": "string (required if phone_number not provided)",
  "use_template": "boolean",
  "industry_type": "string",
  "receptionist_config": {
    "business_name": "string",
    "business_description": "string",
    "personality_profile": {
      "traits": ["string"],
      "communication_style": "string",
      "empathy_level": "number (1-10)",
      "formality_level": "number (1-10)",
      "humor_allowed": "boolean"
    },
    "services_offered": ["string"],
    "common_questions": [
      {
        "question": "string",
        "answer": "string"
      }
    ],
    "greeting_config": {
      "style": "standard|warm|brief|custom",
      "custom_greeting": "string (optional)"
    },
    "business_hours": {
      "timezone": "string",
      "regular_hours": {
        "monday": {"open": "HH:MM", "close": "HH:MM"},
        ...
      }
    }
  }
}

Response (201 Created):
{
  "status": "success",
  "receptionist": {
    "agent_id": "uuid",
    "agent_name": "string",
    "agent_type": "receptionist",
    "phone_number": "string",
    "configuration": { ... },
    "prompt_preview": "string",
    "created_at": "timestamp"
  }
}

# Update Receptionist
PATCH /api/v1/ai-agents/{agent_id}
Authorization: Bearer {token}
X-Organization-ID: {org_id}
Content-Type: application/json

Request Body:
{
  "agent_name": "string (optional)",
  "receptionist_config": {
    // Any subset of configuration fields to update
  }
}

Response (200 OK):
{
  "status": "success",
  "receptionist": { ... }
}

# Get Receptionist
GET /api/v1/ai-agents/{agent_id}
Authorization: Bearer {token}
X-Organization-ID: {org_id}

Response (200 OK):
{
  "status": "success",
  "receptionist": {
    "agent_id": "uuid",
    "agent_name": "string",
    "agent_type": "receptionist",
    "phone_number": "string",
    "configuration": { ... },
    "analytics_summary": {
      "total_calls_today": "number",
      "average_call_duration": "number",
      "satisfaction_score": "number"
    }
  }
}

# List Receptionists
GET /api/v1/ai-agents?type=receptionist&industry={industry_type}
Authorization: Bearer {token}
X-Organization-ID: {org_id}

Response (200 OK):
{
  "status": "success",
  "receptionists": [
    { ... }
  ],
  "total": "number",
  "page": "number",
  "limit": "number"
}

# Delete Receptionist
DELETE /api/v1/ai-agents/{agent_id}
Authorization: Bearer {token}
X-Organization-ID: {org_id}

Response (200 OK):
{
  "status": "success",
  "message": "Receptionist deleted successfully"
}
```

#### Testing and Analytics

```yaml
# Test Receptionist
POST /api/v1/ai-agents/{agent_id}/test-call
Authorization: Bearer {token}
X-Organization-ID: {org_id}
Content-Type: application/json

Request Body:
{
  "test_number": "+1234567890",
  "test_scenario": "general_inquiry|appointment_booking|complaint|custom",
  "custom_scenario": "string (optional)"
}

Response (200 OK):
{
  "status": "success",
  "call_id": "string",
  "message": "Test call initiated"
}

# Get Analytics
GET /api/v1/ai-agents/{agent_id}/analytics?start_date={date}&end_date={date}
Authorization: Bearer {token}
X-Organization-ID: {org_id}

Response (200 OK):
{
  "status": "success",
  "analytics": {
    "summary": {
      "total_calls": "number",
      "average_duration": "number",
      "success_rate": "number"
    },
    "daily_breakdown": [
      {
        "date": "YYYY-MM-DD",
        "calls": "number",
        "duration": "number"
      }
    ],
    "performance_metrics": {
      "resolution_rate": "number",
      "transfer_rate": "number",
      "satisfaction_score": "number"
    }
  }
}
```

#### Template Management

```yaml
# Get Industry Templates
GET /api/v1/receptionist-templates?industry={industry_type}
Authorization: Bearer {token}

Response (200 OK):
{
  "status": "success",
  "templates": [
    {
      "id": "uuid",
      "template_name": "string",
      "industry_type": "string",
      "description": "string",
      "preview": {
        "personality_traits": ["string"],
        "key_features": ["string"]
      }
    }
  ]
}

# Get Template Details
GET /api/v1/receptionist-templates/{template_id}
Authorization: Bearer {token}

Response (200 OK):
{
  "status": "success",
  "template": {
    "id": "uuid",
    "template_name": "string",
    "industry_type": "string",
    "default_config": { ... },
    "customization_options": {
      "required_fields": ["string"],
      "optional_fields": ["string"]
    }
  }
}
```

### 2. Error Responses

```yaml
# Validation Error (400)
{
  "status": "error",
  "message": "Validation failed",
  "errors": [
    {
      "field": "receptionist_config.business_name",
      "message": "Business name is required"
    }
  ]
}

# Authentication Error (401)
{
  "status": "error",
  "message": "Invalid or expired token"
}

# Permission Error (403)
{
  "status": "error",
  "message": "Insufficient permissions for this operation"
}

# Not Found Error (404)
{
  "status": "error",
  "message": "Receptionist not found"
}

# Server Error (500)
{
  "status": "error",
  "message": "Internal server error",
  "request_id": "uuid"
}
```

## Industry Configuration System

### 1. Industry Templates

```javascript
// config/industryTemplates.js
export const INDUSTRY_TEMPLATES = {
    mortgage: {
        template_name: "Mortgage Company Receptionist",
        description: "Professional receptionist for mortgage and lending companies",
        default_config: {
            personality_profile: {
                traits: ["professional", "knowledgeable", "patient", "detail-oriented"],
                communication_style: "formal",
                empathy_level: 7,
                formality_level: 8,
                humor_allowed: false
            },
            common_questions: [
                {
                    question: "What are your current mortgage rates?",
                    answer: "Our rates vary based on loan type, term, and your qualifications. I'd be happy to connect you with a loan officer who can provide personalized rate information."
                },
                {
                    question: "What documents do I need for a mortgage application?",
                    answer: "Typically, you'll need proof of income, tax returns, bank statements, and identification. Our loan officers can provide a complete checklist based on your specific situation."
                }
            ],
            industry_specific_config: {
                loan_types: ["Conventional", "FHA", "VA", "USDA", "Jumbo"],
                compliance_disclaimers: {
                    equal_housing_lender: true,
                    nmls_disclosure: true,
                    rate_disclaimer: "Rates subject to change and credit approval"
                },
                department_routing: {
                    "new_loans": "New Loan Department",
                    "refinancing": "Refinance Department",
                    "servicing": "Loan Servicing",
                    "payments": "Payment Processing"
                }
            }
        },
        required_fields: ["business_name", "nmls_number"],
        ui_hints: {
            sections: [
                {
                    title: "Loan Types Offered",
                    description: "Select all loan types your company offers",
                    field: "industry_specific_config.loan_types",
                    type: "multi-select"
                }
            ]
        }
    },
    
    marijuana_dispensary: {
        template_name: "Cannabis Dispensary Receptionist",
        description: "Friendly and knowledgeable receptionist for cannabis dispensaries",
        default_config: {
            personality_profile: {
                traits: ["friendly", "knowledgeable", "discreet", "helpful"],
                communication_style: "casual",
                empathy_level: 8,
                formality_level: 4,
                humor_allowed: true
            },
            common_questions: [
                {
                    question: "What are your hours?",
                    answer: "We're open [HOURS]. Would you like directions to our location?"
                },
                {
                    question: "Do you have [product] in stock?",
                    answer: "Our inventory changes daily. I can check with our budtenders or you can visit our online menu for real-time availability."
                }
            ],
            compliance_settings: {
                age_verification_reminder: true,
                medical_card_inquiry: true,
                no_medical_advice: true
            },
            industry_specific_config: {
                customer_types: ["medical", "recreational"],
                product_categories: ["Flower", "Edibles", "Concentrates", "Topicals", "Accessories"],
                services: ["In-store shopping", "Curbside pickup", "Delivery"],
                age_requirement: 21,
                id_check_reminder: true
            }
        },
        required_fields: ["business_name", "license_number", "customer_types"],
        ui_hints: {
            sections: [
                {
                    title: "Compliance Settings",
                    description: "Configure compliance-related behaviors",
                    collapsed: false
                }
            ]
        }
    },
    
    healthcare: {
        template_name: "Healthcare Practice Receptionist",
        description: "HIPAA-compliant receptionist for medical practices",
        default_config: {
            personality_profile: {
                traits: ["compassionate", "professional", "patient", "discreet"],
                communication_style: "balanced",
                empathy_level: 9,
                formality_level: 7,
                humor_allowed: false
            },
            common_questions: [
                {
                    question: "How do I schedule an appointment?",
                    answer: "I'd be happy to help you schedule an appointment. May I have your name and date of birth to look up your record?"
                },
                {
                    question: "Do you accept my insurance?",
                    answer: "We accept most major insurance plans. Can you tell me which insurance you have so I can verify coverage?"
                }
            ],
            compliance_settings: {
                hipaa_compliant: true,
                record_calls: false,
                patient_privacy_notice: true
            },
            industry_specific_config: {
                appointment_types: ["New Patient", "Follow-up", "Annual Exam", "Urgent Care"],
                insurance_verification: true,
                prescription_refill_protocol: "Transfer to pharmacy line",
                emergency_protocol: "For medical emergencies, please hang up and dial 911"
            }
        },
        required_fields: ["business_name", "practice_type", "provider_names"],
        ui_hints: {
            warnings: [
                "This receptionist will be configured with HIPAA compliance settings",
                "Patient information will not be discussed without proper verification"
            ]
        }
    }
};

// Dynamic template loader
export class IndustryConfigService {
    async getTemplate(industryType) {
        // First check database for custom templates
        const { data: customTemplate } = await supabase
            .from('receptionist_templates')
            .select('*')
            .eq('industry_type', industryType)
            .eq('is_active', true)
            .single();
            
        if (customTemplate) {
            return customTemplate;
        }
        
        // Fall back to built-in templates
        return INDUSTRY_TEMPLATES[industryType] || INDUSTRY_TEMPLATES.other;
    }
    
    async getAvailableIndustries() {
        return Object.keys(INDUSTRY_TEMPLATES);
    }
    
    async validateIndustryConfig(industryType, config) {
        const template = await this.getTemplate(industryType);
        const errors = [];
        
        // Check required fields
        template.required_fields.forEach(field => {
            if (!this.getNestedValue(config, field)) {
                errors.push({
                    field,
                    message: `${field} is required for ${industryType} industry`
                });
            }
        });
        
        return {
            valid: errors.length === 0,
            errors
        };
    }
    
    getNestedValue(obj, path) {
        return path.split('.').reduce((curr, prop) => curr?.[prop], obj);
    }
}
```

## Migration Strategy

### Phase 1: Database Preparation (Week 1)
1. Deploy database schema changes
2. Create receptionist_configs for existing agents
3. Populate industry templates
4. Set up analytics tables

### Phase 2: Backend Implementation (Week 2-3)
1. Implement ReceptionistService
2. Build PromptBuilder system
3. Update AI agents endpoints
4. Add new receptionist-specific endpoints
5. Implement caching layer

### Phase 3: Testing & Validation (Week 4)
1. Unit tests for all services
2. Integration tests for API endpoints
3. Load testing for concurrent operations
4. Security audit

### Phase 4: Frontend Integration (Week 5-6)
1. Update terminology throughout UI
2. Build configuration interface
3. Implement industry template selection
4. Add analytics dashboard
5. Create test call interface

### Phase 5: Gradual Rollout (Week 7-8)
1. Beta test with select organizations
2. Monitor performance and gather feedback
3. Refine prompts based on real usage
4. Full production release

### Rollback Plan
1. Keep existing ai_agents functionality intact
2. Use feature flags for new receptionist features
3. Maintain backward compatibility
4. Database migrations are reversible

## Integration Points

### 1. Ultravox Integration
```javascript
// Modifications to ultravox.js
export async function createReceptionistCall(callDetails) {
    const { receptionist, call_type, caller_id } = callDetails;
    
    // Get receptionist-specific prompt
    const promptContent = await getPrompt(
        `RECEPTIONIST_${receptionist.agent_id}`,
        receptionist.organization_id,
        'receptionist'
    );
    
    // Add receptionist metadata
    const enhancedDetails = {
        ...callDetails,
        agent: receptionist,
        prompt_content: promptContent,
        metadata: {
            receptionist_config_id: receptionist.config_id,
            industry_type: receptionist.receptionist_configs.industry_type,
            business_hours_active: isWithinBusinessHours(receptionist.receptionist_configs.business_hours)
        }
    };
    
    return createUltravoxCall(enhancedDetails);
}
```

### 2. Twilio Integration
```javascript
// Updates to handle receptionist-specific features
async function configureReceptionistNumber(phoneNumber, receptionistId) {
    const webhook_url = `${process.env.BASE_URL}/api/v1/ai-agents/incoming`;
    
    await twilioClient.incomingPhoneNumbers(phoneNumber)
        .update({
            voiceUrl: webhook_url,
            voiceMethod: 'POST',
            statusCallback: `${process.env.BASE_URL}/api/v1/webhooks/call-status`,
            statusCallbackMethod: 'POST',
            friendlyName: `Receptionist: ${receptionistId}`
        });
}
```

### 3. Analytics Integration
```javascript
// Real-time analytics collection
export async function collectReceptionistMetrics(callData) {
    const metrics = {
        receptionist_id: callData.agent_id,
        call_duration: callData.duration,
        call_outcome: determineOutcome(callData),
        sentiment_score: callData.sentiment_analysis?.overall_score,
        language_used: callData.detected_language,
        transfer_initiated: callData.transferred,
        voicemail_left: callData.voicemail_recorded
    };
    
    await updateReceptionistAnalytics(metrics);
}
```

## Security Considerations

### 1. Data Protection
- All receptionist configurations encrypted at rest
- PII handling compliance for different industries
- Role-based access control for configuration changes
- Audit logging for all modifications

### 2. API Security
- Rate limiting per organization
- Input validation and sanitization
- SQL injection prevention
- XSS protection for custom greetings/responses

### 3. Compliance
- HIPAA compliance mode for healthcare
- Call recording consent management
- Data retention policies
- Industry-specific compliance rules

## Performance Optimization

### 1. Caching Strategy
- Redis cache for active receptionist configs
- 5-minute TTL for configuration data
- Immediate invalidation on updates
- Warm cache on server startup

### 2. Database Optimization
- Indexes on frequently queried fields
- Partitioning for analytics tables
- Connection pooling
- Query optimization for complex joins

### 3. Prompt Generation
- Pre-compile static prompt sections
- Cache generated prompts
- Lazy load industry-specific sections
- Compress large prompt content

## Testing Strategy

### 1. Unit Tests
```javascript
// Example test for ReceptionistService
describe('ReceptionistService', () => {
    describe('createReceptionist', () => {
        it('should create receptionist with valid config', async () => {
            const result = await service.createReceptionist(orgId, validConfig);
            expect(result).toHaveProperty('agent');
            expect(result).toHaveProperty('config');
            expect(result.agent.agent_type).toBe('receptionist');
        });
        
        it('should reject invalid industry type', async () => {
            const invalidConfig = { ...validConfig, industry_type: 'invalid' };
            await expect(service.createReceptionist(orgId, invalidConfig))
                .rejects.toThrow('Invalid industry type');
        });
    });
});
```

### 2. Integration Tests
- End-to-end API testing
- Database transaction testing
- External service integration testing
- Webhook handling verification

### 3. Load Testing
- Concurrent receptionist creation
- High-volume call handling
- Analytics data aggregation
- Cache performance under load

## Monitoring & Observability

### 1. Metrics to Track
- Receptionist creation/update rates
- Prompt generation time
- API response times
- Cache hit rates
- Error rates by endpoint

### 2. Logging
- Structured logging for all operations
- Correlation IDs for request tracking
- Error stack traces with context
- Performance timing logs

### 3. Alerts
- Failed receptionist creation
- Prompt generation errors
- High error rates
- Performance degradation
- Compliance violations

## Conclusion

This technical specification provides a comprehensive blueprint for transforming the current AI agents system into a specialized receptionist platform while maintaining flexibility for future expansion. The modular architecture, extensive customization options, and industry-specific features will provide Clear Voice AI with a competitive advantage in the AI receptionist market.

The implementation prioritizes:
- **User Experience**: Intuitive configuration with industry templates
- **Flexibility**: Extensive customization options for every aspect
- **Scalability**: Architecture supports multiple agent types
- **Reliability**: Comprehensive testing and monitoring
- **Compliance**: Industry-specific requirements built-in

With this foundation, Clear Voice AI can deliver a best-in-class AI receptionist solution that adapts to each client's unique needs while maintaining the ability to expand into other AI agent types in the future.