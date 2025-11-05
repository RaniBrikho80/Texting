# Prompt Injection System Architecture

## Overview

The Prompt Injection System is a centralized service that automatically injects dynamic content (like phone book directories, campaign data, document requirements) into AI agent prompts. This ensures that AI agents always have access to the latest information without requiring manual prompt updates.

## Key Features

- **Registry-Based Architecture**: Agent types map to specific injection handlers
- **Visual UI Integration**: Prompt engineers can toggle between raw and injected views
- **Metadata Tracking**: Every injection includes source, timestamp, and entry counts
- **Injection Markers**: Special HTML comments allow parsing and visualization
- **Extensible Design**: Easy to add new injection types for different agent types

## Architecture Components

### 1. PromptInjectionService (Backend)

**Location**: `back-end/ClearVoice-Backend-Server/src/shared/services/PromptInjectionService.js`

**Core Responsibilities**:
- Maintains registry of injection handlers by agent type
- Orchestrates injection execution in priority order
- Wraps injected content with parseable markers
- Provides parsing utilities for UI consumption

**Injection Registry Example**:
```javascript
{
  'receptionist': [
    {
      name: 'phone_book_directory',
      handler: this.injectPhoneBookDirectory.bind(this),
      priority: 1,
      description: 'Injects company directory, department teams, and human escalation paths'
    }
  ],
  'campaign': [],
  'document_collection': []
}
```

### 2. Injection Handlers

Each agent type can have multiple injection handlers. Handlers are executed in priority order (highest first).

**Handler Signature**:
```javascript
async function handler(basePrompt, context) {
  return {
    injectedContent: string,      // Content with injection markers
    modifiedPrompt: string,        // Full prompt with injection inserted
    entriesCount: number,          // Number of items injected
    hasContent: boolean,           // Whether injection has meaningful content
    injectedAt: string,            // Where injection was placed
    metadata: object               // Additional injection metadata
  };
}
```

**Built-in Handlers**:

#### Phone Book Directory Handler (Receptionist)
- **Context Required**: `{ receptionistConfigId, organizationId }`
- **Injects**: Employee directory, department teams, AI agent transfers, human handoff instructions
- **Placement**: After FLOW MILESTONES section
- **Source**: `PhoneBookPromptFormatter.js`

### 3. Injection Markers

Injections are wrapped with HTML-style comments for UI parsing:

```html
<!-- INJECTION_START:{"name":"phone_book_directory","timestamp":"2025-11-05T14:38:00.000Z","entriesCount":25,"hasHumanEscalation":true,"source":"PhoneBookPromptFormatter"} -->

FULL FIRM DIRECTORY (25 People - All Transferrable)

John Smith, Jane Doe, Mike Johnson...

---

DEPARTMENT TEAMS (Always Available):
- "Intake Team" (for new cases, first-time callers)
- "Billing" (for payment issues)

<!-- INJECTION_END -->
```

### 4. API Endpoint

**Endpoint**: `GET /api/v1/prompts/:agentId/preview`

**Query Parameters**:
- `agent_type` (optional): 'receptionist' | 'campaign' | 'document_collection'

**Response**:
```json
{
  "rawPrompt": "Original prompt without injections",
  "injectedPrompt": "Prompt with all injections applied",
  "metadata": {
    "agentType": "receptionist",
    "totalInjections": 1,
    "totalEntriesInjected": 25,
    "timestamp": "2025-11-05T14:38:00.000Z",
    "handlers": ["phone_book_directory"]
  },
  "injections": [
    {
      "name": "phone_book_directory",
      "description": "Injects company directory...",
      "entriesCount": 25,
      "hasContent": true,
      "injectedAt": "after_flow_milestones",
      "timestamp": "2025-11-05T14:38:00.000Z"
    }
  ],
  "agent": {
    "agent_id": "...",
    "agent_name": "...",
    "agent_type": "receptionist",
    "organization_id": "..."
  }
}
```

### 5. Frontend Components

#### PromptPreviewPanel (React Component)

**Location**: `front-end/src/components/PromptPreviewPanel.tsx`

**Features**:
- Toggle between "Raw Prompt" and "Final Prompt (with injections)"
- Color-coded injection sections (purple background)
- Collapsible injection content with metadata badges
- Real-time preview fetching from API
- Entry count and timestamp display

**Usage**:
```tsx
<PromptPreviewPanel
  agentId={agent.id}
  agentType="receptionist"
  rawPrompt={customPrompt}
  className="mb-4"
/>
```

**Visual Features**:
- Purple highlight for injected sections
- Animated pulse indicators
- Metadata badges showing entry counts and dates
- Expandable/collapsible sections
- Source attribution

## Runtime Injection Flow

### For Receptionist Calls

1. **ultravox.js** retrieves `custom_prompt` from `receptionist_configs` table
2. **PromptInjectionService.injectPrompt()** is called with:
   - `basePrompt`: The custom_prompt
   - `agentType`: 'receptionist'
   - `context`: { receptionistConfigId, organizationId }
3. **Phone Book Handler** executes:
   - Fetches phone book entries from database
   - Formats entries using `PhoneBookPromptFormatter`
   - Wraps formatted content with injection markers
   - Inserts after FLOW MILESTONES section
4. **Injected prompt** is sent to Ultravox API
5. **Call logs** show injection statistics:
   ```
   📋 Phone book injection complete: 25 entries injected
     - phone_book_directory: 25 entries
   ```

### For Campaign Calls

Future implementation will inject campaign-specific data (goals, lead fields, success metrics).

## Adding New Injection Types

### Step 1: Create Injection Handler

```javascript
// In PromptInjectionService.js or separate file
async function injectCampaignGoals(basePrompt, context) {
  const { campaignId, organizationId } = context;
  
  // Fetch campaign data
  const campaignGoals = await getCampaignGoals(campaignId);
  
  // Format injection content
  const content = `
CAMPAIGN GOALS:
Primary Objective: ${campaignGoals.primary_objective}
Target Outcome: ${campaignGoals.target_outcome}
Success Criteria: ${campaignGoals.success_criteria}
  `.trim();
  
  // Wrap with markers
  const injectionContent = this.wrapInjection(
    'campaign_goals',
    content,
    {
      campaignId,
      goalCount: 3,
      source: 'CampaignGoalsService'
    }
  );
  
  // Insert into prompt
  const modifiedPrompt = this.insertInjection(basePrompt, injectionContent);
  
  return {
    injectedContent,
    modifiedPrompt,
    entriesCount: 3,
    hasContent: true,
    injectedAt: this.getInjectionPlacement(basePrompt),
    metadata: { campaignId }
  };
}
```

### Step 2: Register Handler

```javascript
// In PromptInjectionService constructor
this.injectionRegistry = {
  'receptionist': [...],
  'campaign': [
    {
      name: 'campaign_goals',
      handler: this.injectCampaignGoals.bind(this),
      priority: 1,
      description: 'Injects campaign objectives, success criteria, and KPIs'
    }
  ]
};
```

### Step 3: Update API Routes

The `prompt-preview-routes.js` already handles campaign agents. No changes needed.

### Step 4: Test

```javascript
// In ultravox.js or campaign service
const injectionResult = await PromptInjectionService.injectPrompt(
  systemPrompt,
  'campaign',
  {
    campaignId: campaign.id,
    organizationId: campaign.organization_id
  }
);

systemPrompt = injectionResult.injectedPrompt;
```

## Injection Placement Strategy

Injections are inserted at optimal locations based on prompt structure:

1. **Primary**: After `--- FLOW MILESTONES ---` section
2. **Fallback**: Before `--- VOICEMAIL HANDLING ---` section
3. **Final Fallback**: Append to end of prompt

This ensures injections appear where AI can most effectively use them.

## Benefits

### For Developers
- Single source of truth for dynamic content
- No need to regenerate entire prompts when data changes
- Easy to extend with new injection types
- Clear separation of concerns

### For Prompt Engineers
- See exactly what gets injected before deployment
- Toggle between raw and final views
- Understand injection metadata (source, counts, timestamps)
- Identify missing or outdated injections quickly

### For AI Agents
- Always have latest directory information
- Consistent prompt structure across all calls
- No stale data causing routing errors
- Clear instructions from multiple sources

## Preview API Endpoint

### Real-Time Preview with Current Editor Content

**Endpoint:** `POST /api/v1/prompts/:agentId/preview`

**Critical Feature:** Accepts current editor content in request body for real-time preview.

**Request:**
```javascript
POST /api/v1/prompts/:agentId/preview
Content-Type: application/json

{
  "prompt_content": "Current editor content...",  // Live state from editor
  "agent_type": "receptionist"  // Agent type for injection context
}
```

**Response:**
```javascript
{
  "rawPrompt": "Current editor content...",
  "injectedPrompt": "Current content with all injections...",
  "metadata": {
    "agentType": "receptionist",
    "totalInjections": 1,
    "totalEntriesInjected": 25,
    "generatedAt": "2025-11-05T10:00:00.000Z"
  },
  "injections": [
    {
      "name": "Phone Book Directory",
      "description": "Organization contact directory",
      "entriesCount": 25,
      "source": "phone_book_entries table",
      "lastUpdated": "2025-11-05T09:00:00.000Z"
    }
  ],
  "agent": {
    "agent_id": "uuid",
    "agent_name": "Main Receptionist",
    "agent_type": "receptionist",
    "organization_id": "uuid"
  },
  "config": {
    "receptionist_config_id": 123
  }
}
```

**Design Decision:** 
The endpoint accepts `prompt_content` in the request body instead of fetching from the database. This enables:
- **Real-time preview** as prompt engineers type/edit
- **No stale data** - preview always reflects current editor state
- **Pre-save validation** - see injections before committing changes
- **Interactive editing** - immediate feedback on how injections will appear

**Frontend Integration:**
```typescript
// PromptPreviewPanel POSTs current editor content
const response = await fetch(`/api/v1/prompts/${agentId}/preview`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({
    prompt_content: rawPrompt,  // Current textarea value
    agent_type: agentType
  })
});
```

**Auto-refresh Triggers:**
- Toggle switched to "Final Prompt" view
- `rawPrompt` value changes (editor content updated)
- Agent ID or type changes

## Best Practices

1. **Handler Design**:
   - Keep handlers focused on single responsibility
   - Return null if no content to inject
   - Include meaningful metadata for debugging
   - Handle errors gracefully (don't crash entire injection)

2. **Injection Content**:
   - Use clear section headers (e.g., "FULL FIRM DIRECTORY")
   - Format for AI readability (comma-separated lists, bullet points)
   - Include context (e.g., "Always Available", "When caller requests...")
   - Keep content concise but complete

3. **Testing**:
   - Test with empty phone books / datasets
   - Verify injection markers are properly closed
   - Check placement in different prompt structures
   - Validate UI parsing of injected content

4. **Performance**:
   - Cache formatted injections when possible
   - Use database indexes for frequent queries
   - Lazy-load injection preview on UI toggle
   - Batch multiple injections efficiently

## Troubleshooting

### Injection Not Appearing in Prompt

**Check**:
1. Handler registered in `injectionRegistry`?
2. Context parameters correct (IDs valid)?
3. Handler returning non-null result?
4. Injection markers properly formatted?

**Debug**:
```javascript
// In ultravox.js
console.log('Injection result:', JSON.stringify(injectionResult, null, 2));
```

### UI Preview Not Loading

**Check**:
1. API endpoint receiving correct `agentId`?
2. Agent type correctly detected?
3. Authentication token valid?
4. Network request successful (check browser console)?

**Debug**:
```javascript
// In PromptPreviewPanel.tsx
console.log('Fetching preview:', agentId, agentType);
console.log('Preview data:', previewData);
```

### Injection Markers Visible to AI

**Issue**: Injection markers should be HTML comments and invisible to AI.

**Solution**: Verify markers use `<!--` and `-->` syntax, not custom delimiters.

## Future Enhancements

### Planned Injection Types

1. **Campaign Injections**:
   - Campaign goals and KPIs
   - Lead qualification criteria
   - Competitor talking points
   - Product/service details

2. **Document Collection Injections**:
   - Required fields list
   - Upload instructions
   - Validation rules
   - Document types accepted

3. **Scheduled Call Injections**:
   - Calendar availability
   - Meeting context
   - Participant information
   - Pre-call briefing

### Planned Features

- **Conditional Injections**: Only inject when certain conditions are met
- **Version Control**: Track injection content changes over time
- **A/B Testing**: Compare prompts with/without specific injections
- **Analytics**: Track injection usage and effectiveness
- **Caching**: Redis cache for frequently accessed injections

## Related Files

- `back-end/ClearVoice-Backend-Server/src/shared/services/PromptInjectionService.js`
- `back-end/ClearVoice-Backend-Server/src/domains/prompts/routes/prompt-preview-routes.js`
- `back-end/ClearVoice-Backend-Server/src/domains/telephony/services/ultravox.js` (lines 775-796)
- `back-end/ClearVoice-Backend-Server/src/domains/telephony/services/PhoneBookPromptFormatter.js`
- `front-end/src/components/PromptPreviewPanel.tsx`
- `front-end/src/components/ConfigureAgentModal.tsx` (integration point)
