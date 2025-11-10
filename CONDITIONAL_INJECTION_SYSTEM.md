# Conditional Prompt Injection System

## Overview
The Conditional Prompt Injection System automatically injects proven prompt patterns from high-performing receptionists (like Mike Morse Law Firm's Kyle) into all receptionist agents based on enabled features and industry type. This eliminates manual copy-paste prompt engineering and ensures consistent, best-practice prompt sections across all receptionists.

## Architecture

### Core Components

1. **ConditionalPromptInjections.js** (`back-end/ClearVoice-Backend-Server/src/domains/agents/services/ConditionalPromptInjections.js`)
   - Service that generates feature-conditional and universal prompt sections
   - Methods for each injectable section type
   - Feature-gated logic based on receptionist configuration

2. **PromptInjectionService.js** (`back-end/ClearVoice-Backend-Server/src/shared/services/PromptInjectionService.js`)
   - Central orchestrator for all prompt injections
   - Manages injection handler registry with priority ordering
   - Executes injection chain in priority order

3. **prompt-preview-routes.js** (`back-end/ClearVoice-Backend-Server/src/domains/prompts/routes/prompt-preview-routes.js`)
   - API endpoint that fetches organization context
   - Passes context to PromptInjectionService for industry-specific injections

## Injection Types

### Universal Injections (Always Injected)
- **Conversation Principles**: Core conversation guidelines (natural language, conciseness, empathy)
- **Identity Check Responses**: How to respond when asked about AI nature
- **Tools Documentation**: Documentation for enabled tools (transfer, calendar, etc.)

### Feature-Conditional Injections
- **Transfer Protocols** (when `transfers_enabled = true`): Guidelines for when and how to transfer calls
- **Human Escalation** (when human escalation contact exists): How to escalate complex issues
- **Calendar Integration** (when `calendar_enabled = true`): Scheduling best practices

### Industry-Specific Injections
- **Language Rules** (varies by industry): Industry-appropriate terminology and tone
  - Law firms: Professional, empathetic, confidential
  - Healthcare: HIPAA-aware, compassionate, clear
  - General: Neutral, professional

## Injection Priority

Handlers are executed in priority order (highest to lowest):

1. **Conditional Sections** (Priority 10): Universal and feature-conditional sections
2. **Phone Book Directory** (Priority 1): Contact directory entries

This ensures best practices are injected before contact-specific information.

## How It Works

### 1. Feature Detection
```javascript
const config = {
    transfers_enabled: receptionistConfig.transfers_enabled !== false, // Default true
    calendar_enabled: receptionistConfig.calendar_enabled === true,
    has_human_escalation: phoneBookEntries?.some(e => e.is_human_escalation_contact) || false,
    industry: organization?.industry || 'general'
};
```

### 2. Section Generation
```javascript
const injections = this.conditionalInjections.generateAllInjections(config);
```

### 3. Wrapping & Injection
Each section is wrapped with metadata markers for UI parsing:
```
<!-- INJECTION_START {"name": "conversation_principles", ...} -->
[Section content]
<!-- INJECTION_END -->
```

### 4. Insertion Point
Conditional sections are inserted right after the SYSTEM ROLE definition, before the phone book directory.

## Critical Design Decisions

### Left Join Pattern for Phone Book Entries
**Problem**: Original implementation used `phone_book_entries!inner` join, which dropped receptionist configs with zero phone book entries, causing all conditional injections to fail for new/minimally configured receptionists.

**Solution**: Separate query for phone book entries to emulate a left join:
```javascript
// Fetch receptionist config
const { data: receptionistConfig } = await supabase
    .from('receptionist_configs')
    .select('*')
    .eq('id', receptionistConfigId)
    .single();

// Check for human escalation entries separately (left join pattern)
const { data: phoneBookEntries } = await supabase
    .from('phone_book_entries')
    .select('id, is_human_escalation_contact')
    .eq('receptionist_config_id', receptionistConfigId)
    .eq('is_active', true);
```

This ensures conditional injections work for **all** receptionists, regardless of phone book entry count.

### Organization Context Passing
The API endpoint fetches organization data and passes it in the injection context to enable industry-specific injections:
```javascript
const { data: organization } = await supabase
    .from('organizations')
    .select('id, name, industry')
    .eq('id', receptionistConfig.organization_id)
    .single();

const injectionResult = await PromptInjectionService.injectPrompt(
    rawPrompt,
    'receptionist',
    {
        receptionistConfigId: receptionistConfig.id,
        organizationId: receptionistConfig.organization_id,
        organization: organization || { industry: 'general' }
    }
);
```

## Benefits

1. **Consistency**: All receptionists get proven best practices automatically
2. **Maintainability**: Update best practices in one place, propagates to all receptionists
3. **Feature-Awareness**: Injections adapt based on enabled features (transfers, calendar, etc.)
4. **Industry-Specific**: Language and tone adapt to industry context
5. **No Manual Work**: Eliminates copy-paste prompt engineering

## Testing

To test the injection system:

1. **Preview API**: Use the `/api/v1/prompts/:agentId/preview` endpoint
   - Fetches receptionist config and organization context
   - Returns both raw and injected prompt
   - Shows metadata about all injections

2. **Verify Conditional Logic**:
   - Test with receptionist that has transfers enabled/disabled
   - Test with/without calendar integration
   - Test with/without human escalation contact
   - Test with different industry types

3. **Verify Left Join Fix**:
   - Test with receptionist that has zero phone book entries
   - Ensure conditional injections still appear

## Future Enhancements

- Add campaign-specific conditional injections
- Add document collection conditional injections
- Add A/B testing for different injection variations
- Add analytics to measure injection effectiveness
- Add prompt engineering UI to customize injections per organization
