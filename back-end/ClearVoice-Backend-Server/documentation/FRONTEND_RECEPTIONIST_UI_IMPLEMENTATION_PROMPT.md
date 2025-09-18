# Frontend Receptionist UI Implementation Prompt

## Context
You need to transform the current "Inbound" section of the admin panel from a generic "Voice Agents" interface into a specialized "Receptionists" interface. The backend is being updated to support highly customizable AI receptionists with extensive configuration options.

## Current State
The admin panel currently shows:
- "Voice Agents" as the main heading
- Basic ability to create and deploy agents
- Simple agent configuration

## Required Changes

### 1. Terminology Updates
- Change "Voice Agents" to "Receptionists" throughout the inbound section
- Update "Create New Voice Agent" to "Create New Receptionist"
- Change "agent" references to "receptionist" in UI text
- Update the icon to something more receptionist-appropriate (like a headset or reception desk icon)

### 2. Main Receptionists List View
Display each receptionist with:
- Receptionist name (how the AI introduces itself)
- Business name
- Phone number
- Industry type badge
- Status indicator (active/inactive)
- Quick stats (calls today, avg duration)
- Actions: Edit, Test Call, View Analytics, Delete

### 3. Create/Edit Receptionist Interface

The configuration interface should be organized into collapsible sections:

#### Basic Information Section
- **Receptionist Name** (required): How the AI introduces itself to callers
  - Placeholder: "Sarah"
  - Help text: "This is how your receptionist will introduce themselves"
  
- **Business Name** (required): Your company name
  - Placeholder: "Acme Corporation"
  
- **Industry Type** (required): Dropdown with options:
  - Professional Services
  - Healthcare
  - Retail
  - Hospitality
  - Mortgage
  - Cannabis Dispensary
  - Hiring/Recruitment
  - Other

#### Voice & Language Section
- **Voice Persona**: Dropdown with options:
  - Friendly (default)
  - Professional
  - Warm & Empathetic
  - Authoritative
  
- **Primary Language**: Dropdown (default: English)
- **Bilingual Mode**: Toggle switch
- **Additional Languages**: Multi-select (shown if bilingual mode is on)

#### Greeting Configuration Section
- **Primary Greeting** (required): Large text area
  - Placeholder: "Good morning! Thank you for calling [Business Name]. This is [Receptionist Name], how may I assist you today?"
  - Help text: "This greeting will be automatically varied for different times of day"
  - Character counter
  
- **Greeting Preview**: Show real-time preview of how the greeting will sound at different times:
  - Morning variation
  - Afternoon variation
  - Evening variation
  - Current time variation (highlighted)

#### Business Hours Section
- **Timezone**: Dropdown with common timezones
- **Regular Hours**: Grid showing each day of the week
  - For each day: Toggle "Closed" or set Open/Close times
  - Quick actions: "Copy Monday's hours to all weekdays"
  
- **Holiday Management**: 
  - Button: "Add Holiday"
  - List of holidays with date, name, and optional custom greeting
  - Ability to import common holidays

#### After-Hours Behavior Section
- **After-Hours Action**: Radio buttons
  - Send to voicemail (default)
  - Forward to another number
  - Take a message and email/text it
  
- **Forward Number**: Phone input (shown if "Forward" selected)

#### Call Routing & Transfers Section
- **Enable Call Transfers**: Toggle switch (default: on)

If transfers enabled, show:
- **Transfer Destinations**: Sortable list
  - Add button: "Add Destination"
  - For each destination:
    - Name/Department
    - Phone number
    - Drag handle for priority ordering
    - Delete button
    
- **Smart Transfer**: Toggle switch
  - Help text: "Receptionist will call the destination first to verify availability"
  
- **Transfer Screening Message**: Text input (shown if Smart Transfer enabled)
  - Default: "I have a customer who needs to speak with you. Are you available?"
  
- **Maximum Hold Time**: Slider (15-120 seconds, default: 30)
- **If Transfer Fails**: Dropdown
  - Take voicemail
  - Take message
  - Return to receptionist

- **Backup Number**: Phone input
  - Help text: "Fallback number if all transfers fail"

#### Knowledge Base / FAQ Section
- **Common Questions**: Expandable list
  - Button: "Add Question"
  - For each Q&A:
    - Question input
    - Answer textarea
    - Keywords tags input
    - Delete button
  - Pre-populate with industry-specific suggestions

#### Personality Tuning Section
- **Formality Level**: Slider (1-10, default: 5)
  - Labels: "Casual" (1) to "Very Formal" (10)
  
- **Small Talk**: Radio buttons
  - None - Strictly business
  - Minimal - Brief pleasantries only (default)
  - Friendly - Engage in appropriate small talk
  
- **Brand Phrases**: Tag input
  - Help text: "Add taglines or phrases to naturally incorporate"
  - Examples: "Your success is our priority", "Serving you since 1985"

#### Compliance & Recording Section
- **Call Recording**: Toggle switch
- **Recording Disclosure**: Text input (shown if recording enabled)
  - Default: "This call may be recorded for quality and training purposes"
  
- **HIPAA-Safe Mode**: Toggle switch
  - Help text: "Restricts collection of personal health information"
  - Warning banner if healthcare industry selected but HIPAA not enabled

#### Notifications Section
- **Email Settings**:
  - Notification Email: Email input (required)
  - Send Call Transcripts: Toggle (default: on)
  - Daily Summary Reports: Toggle
  
- **SMS Alerts**:
  - Enable SMS Notifications: Toggle
  - SMS Number: Phone input (shown if enabled)
  - Alert triggers: Checkboxes
    - Missed calls
    - Negative sentiment detected
    - Emergency keywords

#### Emergency Handling Section
- **Emergency Keywords**: Tag input
  - Default: ["emergency", "urgent", "911", "help", "fire", "medical"]
  - Help text: "Calls containing these words trigger immediate alerts"
  
- **Emergency Transfer Number**: Phone input
  - Help text: "Calls with emergency keywords transfer here immediately"

#### Advanced Settings Section (Collapsed by default)
- **System Prompt Template**: Code editor with syntax highlighting
  - Show available placeholders in a sidebar:
    - {{RECEPTIONIST_NAME}}
    - {{BUSINESS_NAME}}
    - {{CURRENT_GREETING}}
    - {{CURRENT_TIME}}
    - {{CURRENT_DATE}}
    - {{IS_BUSINESS_HOURS}}
    - {{FAQ_SECTION}}
    - etc.
  - "Reset to Default" button

### 4. Test Call Interface
- Button: "Test Your Receptionist"
- Modal with:
  - Phone number input
  - "Place Test Call" button
  - Real-time status updates
  - Option to end call early

### 5. Analytics Dashboard
- Accessible from receptionist list or detail view
- Show:
  - Call volume chart (daily/weekly/monthly)
  - Average call duration
  - Resolution types (transferred, voicemail, resolved)
  - Peak hours heatmap
  - Common topics/questions
  - Sentiment analysis

### 6. Quick Actions
- Emergency Override: Temporarily forward all calls
- Pause Receptionist: Disable without deleting
- Download Transcripts: Export call logs

## API Endpoints

### Create Receptionist
```
POST /api/v1/ai-agents
Headers: 
  Authorization: Bearer {token}
  X-Organization-ID: {org_id}
Body: {
  agent_name: string,
  receptionist_name: string,
  voice_persona: string,
  desired_area_code: string,
  receptionist_config: {
    // All configuration options
  }
}
```

### Update Receptionist
```
PATCH /api/v1/ai-agents/{agent_id}
Headers: Same as above
Body: {
  // Only fields being updated
}
```

### Get Receptionist
```
GET /api/v1/ai-agents/{agent_id}
Headers: Same as above
```

### List Receptionists
```
GET /api/v1/ai-agents?type=receptionist
Headers: Same as above
```

### Test Call
```
POST /api/v1/ai-agents/{agent_id}/test-call
Headers: Same as above
Body: {
  test_number: string
}
```

### Get Analytics
```
GET /api/v1/ai-agents/{agent_id}/analytics?start_date={date}&end_date={date}
Headers: Same as above
```

### Delete Receptionist
```
DELETE /api/v1/ai-agents/{agent_id}
Headers: Same as above
```

## UI/UX Considerations

### Form Validation
- Validate phone numbers in E.164 format
- Ensure business hours make sense (open time before close time)
- Limit greeting length to 500 characters
- Require at least one transfer destination if transfers enabled
- Validate email formats
- Show inline validation errors

### Progressive Disclosure
- Start with collapsed sections showing only Basic Information
- Expand sections as user fills them out
- Show configuration completeness indicator
- Use tooltips to explain complex features

### Smart Defaults
- Pre-fill industry-specific FAQ based on industry selection
- Suggest greeting templates based on industry
- Auto-set HIPAA mode for healthcare
- Default business hours based on industry norms

### Visual Feedback
- Show "Saved" indicator after each section change
- Preview how settings affect receptionist behavior
- Use color coding for different industries
- Highlight required fields

### Mobile Responsiveness
- Ensure all forms work on mobile devices
- Use appropriate input types (tel for phone, email for email)
- Make drag-and-drop work with touch

### Loading States
- Show skeleton loaders while fetching data
- Disable form during save operations
- Show progress for test calls

### Error Handling
- Clear error messages for API failures
- Retry mechanisms for network issues
- Graceful degradation if features unavailable

## Industry-Specific Templates

When user selects an industry, offer to pre-populate with industry defaults:

### Healthcare Template
- HIPAA mode enabled
- Formal personality
- Common healthcare FAQs
- Appointment scheduling questions
- Insurance verification prompts

### Retail Template
- Friendly personality
- Store hours prominence
- Product availability FAQs
- Return policy questions
- Sales/promotions handling

### Professional Services Template
- Professional personality
- Consultation booking
- Service offerings FAQs
- Pricing inquiry handling
- Credential questions

## Success Metrics
- Time to create first receptionist
- Configuration completion rate
- Test call success rate
- User satisfaction with configuration options

## Additional Features to Consider
- Configuration templates/presets
- A/B testing different greetings
- Seasonal greeting variations
- Multi-location support
- Configuration change history
- Team collaboration on FAQ management

Remember: The goal is to make it incredibly easy for users to create a professional, capable AI receptionist that perfectly represents their business, while hiding the complexity of the underlying AI system.