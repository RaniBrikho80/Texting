# Frontend Investigation Prompt for AI Programmer

## Purpose
We need to understand the current implementation of the "Inbound" section in the admin panel to plan a major upgrade. This section will be transformed from generic "Voice Agents" to specialized "Receptionists" with extensive customization options.

## Information Needed

### 1. Current Inbound Section Structure
Please provide details about:

**Component Architecture:**
- What is the file structure for the Inbound section?
- Which React components make up the Voice Agents interface?
- What are the main parent and child components?
- Are there any shared components used elsewhere?

**UI Elements:**
- How is the current Voice Agents list displayed?
- What information is shown for each agent?
- What actions are available (create, edit, delete, etc.)?
- How is the "Create New Voice Agent" flow implemented?

**State Management:**
- How is the agent data stored in the frontend state?
- Are you using Redux, Context API, or local state?
- How is data fetched and cached?
- How are updates handled?

### 2. Current API Endpoints Used

Please list ALL endpoints the Inbound section currently uses:

**Agent Management:**
- Endpoint for listing agents
- Endpoint for creating new agents
- Endpoint for updating agents
- Endpoint for deleting agents
- Any other agent-related endpoints

**For each endpoint, please provide:**
```
Method: GET/POST/PUT/DELETE
Path: /api/v1/...
Headers required: 
Request body structure (if applicable):
Response structure:
Error handling:
```

**Related Endpoints:**
- Phone number provisioning/selection
- Voice persona options
- Any configuration endpoints
- Any analytics or stats endpoints
- Webhook or real-time update endpoints

### 3. Current Agent Configuration

**What fields can currently be configured for an agent?**
- List all configurable properties
- Which are required vs optional?
- What are the validation rules?
- Are there any dependent fields?

**How is the configuration UI structured?**
- Single form or multi-step?
- How are different sections organized?
- Any conditional fields based on selections?

### 4. Phone Number Management

**How does phone number selection/provisioning work?**
- Can users bring their own numbers?
- How is area code selection handled?
- What's the flow for getting a new number?
- How are numbers displayed and managed?

### 5. Real-time Features

**Are there any real-time updates?**
- WebSocket connections?
- Polling mechanisms?
- Live status updates?
- Real-time analytics?

### 6. Testing and Actions

**Current testing capabilities:**
- Can users test their agents?
- How is this implemented?
- What feedback is provided?

**Other actions:**
- Can agents be paused/activated?
- Any bulk actions?
- Export/import capabilities?

### 7. Integration Points

**How does the Inbound section interact with:**
- Authentication/permissions system
- Organization context
- Billing system
- Other sections of the admin panel

### 8. Styling and Theming

**Current styling approach:**
- CSS framework used (Tailwind, Material-UI, etc.)
- Custom styles location
- Theme variables
- Responsive design approach

### 9. Code Examples

Please provide code snippets for:

1. **The main Voice Agents list component**
2. **The create/edit agent form component**
3. **The API service file for agent operations**
4. **Any custom hooks used for agent data**

### 10. Known Issues or Limitations

**Current pain points:**
- Any performance issues?
- UX problems users have reported?
- Technical debt to be aware of?
- Features that were requested but not implemented?

### 11. Dependencies

**External libraries used in this section:**
- Form libraries (React Hook Form, Formik, etc.)
- UI component libraries
- Validation libraries
- API client libraries

### 12. Data Flow Diagram

Please describe or diagram:
- How data flows from user action to API call
- How responses update the UI
- Error handling flow
- Loading states

## Additional Context Needed

### Current Agent Prompt System
- How are prompts currently managed?
- Can users customize prompts?
- Where are prompts stored?
- How are they applied to agents?

### Transfer Functionality
- Is call transfer currently supported?
- How is it configured?
- Any existing transfer UI?

### Analytics/Reporting
- What analytics are currently shown?
- How is call history displayed?
- Any existing dashboard components?

### Business Hours
- Is there any business hours configuration?
- How is timezone handled?
- Any after-hours settings?

## Output Format

Please provide your response in a structured format:

```markdown
## 1. Component Architecture
[Details here]

## 2. API Endpoints
### List Agents
- Method: GET
- Path: /api/v1/...
- Headers: ...
[etc.]

## 3. Code Snippets
### Main List Component
```javascript
// Code here
```

[Continue for each section]
```

## Why This Information Is Needed

We're planning to implement:
1. Extensive receptionist customization options
2. Industry-specific templates
3. Smart call transfer with screening
4. Time-aware greetings and behavior
5. Emergency handling
6. Comprehensive notification system
7. Advanced FAQ/knowledge base
8. Real-time analytics

Understanding the current implementation will help us:
- Reuse existing components where possible
- Plan the migration path
- Identify what needs to be refactored vs replaced
- Ensure backward compatibility where needed
- Estimate the implementation effort accurately

Please be as detailed as possible, as this information will be used to create a comprehensive implementation plan for the new Receptionist system.