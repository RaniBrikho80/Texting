# Modular Chatbot Architecture Documentation

## Overview

The ClearVoice modular chatbot architecture enables infinite chatbot types within a single system, each with dedicated prompts, tools, and capabilities. This system ensures complete separation between different chatbot purposes while sharing common infrastructure.

## Architecture Components

### 1. ChatbotFactory (`chatbot/services/ChatbotFactory.js`)
The central factory that manages chatbot types and their configurations.

**Key Features:**
- Registers chatbot types with dedicated configurations
- Provides session creation with type-specific contexts
- Validates access permissions per chatbot type
- Ensures complete isolation between chatbot types

**Registered Chatbot Types:**
- `lead_collection` - Website lead generation chatbot
- `escalation_phrase_generator` - Escalation rule creation specialist

### 2. Modular Tool Executors
Each chatbot type has its own dedicated tool executor:

**ToolExecutor** (`chatbot/services/ToolExecutor.js`)
- Handles lead collection chatbot tools
- Tools: `create_account`, `collect_lead_data`, etc.

**EscalationToolExecutor** (`chatbot/services/EscalationToolExecutor.js`)
- Handles escalation phrase generation tools
- Tools: `generate_escalation_rules`, `validate_escalation_rules`, `save_escalation_rules`, `get_existing_rules`
- Features comprehensive validation with industry-specific analysis
- OpenAI GPT-4 integration for intelligent rule generation

### 3. Specialized Prompts
Each chatbot type has its own conversation prompt:

**LeadCollectionPrompt** (`chatbot/services/LeadCollectionPrompt.js`)
- Conversational flow for lead generation
- Industry-specific lead collection strategies

**EscalationPhrasePrompt** (`chatbot/services/EscalationPhrasePrompt.js`)
- Conversational flow for escalation rule generation
- Industry-specific escalation scenarios

### 4. Modular Routes (`chatbot/routes/modular-chat-routes.js`)
REST API endpoints that support multiple chatbot types:
- `POST /api/v1/modular-chat/session` - Create type-specific sessions
- `POST /api/v1/modular-chat/message` - Send messages to specific chatbot types
- `POST /api/v1/modular-chat/tool-execution` - Execute type-specific tools

## Adding New Chatbot Types

### Step 1: Create Conversation Prompt
```javascript
// chatbot/services/YourChatbotPrompt.js
export const YOUR_CHATBOT_PROMPT = `
# Your chatbot personality and instructions
# Define conversation states and flow
# Include industry-specific guidance
`;

export function formatYourOutput(data) {
    // Helper function to format outputs
}

export function validateYourData(data) {
    // Helper function to validate data
}
```

### Step 2: Create Tool Executor
```javascript
// chatbot/services/YourToolExecutor.js
import { logInfo, logError } from '../../logger.js';

class YourToolExecutor {
    constructor() {
        this.tools = new Map();
        this.registerYourTools();
    }

    registerYourTools() {
        this.registerTool({
            name: 'your_tool_name',
            description: 'Tool description',
            parameters: {
                type: 'object',
                properties: {
                    // Define parameters
                },
                required: ['param1']
            },
            handler: this.yourToolHandler.bind(this)
        });
    }

    async yourToolHandler(args, context) {
        // Implement tool logic
        return {
            success: true,
            data: result,
            message: "Tool executed successfully"
        };
    }

    getAvailableTools(context = {}) {
        // Return tools available for this context
    }

    async execute(toolCall, context = {}) {
        // Execute tool calls
    }
}

export default YourToolExecutor;
```

### Step 3: Register in ChatbotFactory
```javascript
// In chatbot/services/ChatbotFactory.js
import YourToolExecutor from './YourToolExecutor.js';
import { YOUR_CHATBOT_PROMPT } from './YourChatbotPrompt.js';

// Add to constructor
this.registerChatbotType({
    type: 'your_chatbot_type',
    name: 'Your Chatbot Name',
    description: 'Description of what this chatbot does',
    systemPrompt: YOUR_CHATBOT_PROMPT,
    toolExecutor: new YourToolExecutor(),
    model: 'gpt-4-turbo',
    allowAnonymous: false, // or true
    requiredPermissions: ['permission1'], // optional
    tools: ['your_tool_name']
});
```

## Chatbot Type Isolation

### Complete Separation
Each chatbot type operates independently:
- **Dedicated Prompts**: No prompt contamination between types
- **Isolated Tools**: Tools are scoped to specific chatbot types
- **Separate Sessions**: Each type maintains its own session context
- **Independent Access Control**: Different permission requirements per type

### Shared Infrastructure
Common components shared across all chatbot types:
- OpenRouter API integration
- Session management database tables
- Message logging and storage
- Base route handlers

## API Usage Examples

### 1. Create Escalation Chatbot Session
```bash
POST /api/v1/modular-chat/session
Content-Type: application/json

{
  "chatbot_type": "escalation_phrase_generator",
  "title": "Create Escalation Rules",
  "user_id": "user123",
  "organization_id": "org456"
}
```

### 2. Send Message to Escalation Chatbot
```bash
POST /api/v1/modular-chat/message
Content-Type: application/json

{
  "session_id": "session789",
  "message": "I need to create escalation rules for angry customers",
  "chatbot_type": "escalation_phrase_generator"
}
```

### 3. Execute Escalation Tool
```bash
POST /api/v1/modular-chat/tool-execution
Content-Type: application/json

{
  "session_id": "session789",
  "chatbot_type": "escalation_phrase_generator",
  "tool_calls": [{
    "id": "call_123",
    "function": {
      "name": "generate_escalation_rules",
      "arguments": {
        "scenario_description": "Customer using profanity or threatening language",
        "industry_context": "healthcare",
        "urgency_level": 9,
        "desired_outcome": "Immediate transfer to supervisor"
      }
    }
  }]
}
```

## Enhanced Validation System

### Comprehensive Rule Validation
The escalation chatbot includes advanced validation:

**Core Validation** (`validateEscalationRules`)
- Required field completeness
- Data type validation
- Quality scoring (0-100)
- Professional tone checking

**Industry-Specific Validation** (`validateIndustrySpecificRules`)
- Healthcare: Emergency keywords, high priority requirements
- Legal: Deadline and court-related keywords
- Financial: Security and fraud detection terms

**Pattern Analysis** (`validateRulePatterns`)
- Emotional state detection
- Urgency indicator analysis
- Empathy tone checking

### Validation Output Example
```json
{
  "isValid": true,
  "completeness": 100,
  "quality_score": 85,
  "warnings": ["Consider adding more trigger keywords"],
  "validation_summary": {
    "overall_quality": "good",
    "has_errors": false,
    "has_warnings": true
  },
  "industry_recommendations": [
    "Consider adding healthcare-specific keywords like 'emergency', 'urgent'"
  ],
  "pattern_insights": [
    {
      "type": "positive",
      "message": "Good: Escalation message shows empathy"
    }
  ]
}
```

## Performance Considerations

### OpenAI Integration Optimization
- GPT-4 Turbo model for high-quality escalation rule generation
- Structured JSON output format for consistent parsing
- Temperature control (0.3) for reliable, deterministic results
- Token limits optimized for escalation rule complexity

### Validation Performance
- Multi-layer validation runs efficiently in-memory
- Industry-specific validation adds minimal overhead
- Pattern analysis provides comprehensive quality assessment
- Real-time feedback without external API dependencies

### Intentional Design Decisions
- **No Caching**: Per requirements, caching was intentionally omitted for real-time processing
- **Direct Processing**: Each escalation rule generation is processed fresh for accuracy
- **Stateless Tools**: Tool executors maintain no persistent state between calls

## Database Schema

### Chat Sessions
```sql
-- Existing chat_sessions table supports chatbot types
CREATE TABLE chat_sessions (
  id UUID PRIMARY KEY,
  user_id UUID,
  organization_id UUID,
  title VARCHAR(255),
  chatbot_type VARCHAR(50), -- 'lead_collection', 'escalation_phrase_generator'
  metadata JSONB,
  created_at TIMESTAMP,
  updated_at TIMESTAMP
);
```

### Escalation Rules Storage
```sql
-- Generated escalation rules are stored here
CREATE TABLE escalation_phrases (
  id UUID PRIMARY KEY,
  organization_id UUID NOT NULL,
  rule_name VARCHAR(255) NOT NULL,
  trigger_keywords TEXT[],
  trigger_phrases TEXT[],
  priority_level INTEGER CHECK (priority_level >= 1 AND priority_level <= 10),
  escalation_message TEXT,
  transfer_reason TEXT,
  is_active BOOLEAN DEFAULT false,
  metadata JSONB,
  created_at TIMESTAMP DEFAULT NOW()
);
```

## Configuration Options

### Chatbot Type Configuration
```javascript
{
  type: 'chatbot_type_slug',           // Unique identifier
  name: 'Human Readable Name',         // Display name
  description: 'Purpose description',   // What this chatbot does
  systemPrompt: 'AI instructions...',  // Conversation prompt
  toolExecutor: ExecutorClass,         // Tool executor instance
  model: 'gpt-4-turbo',               // AI model to use
  allowAnonymous: boolean,             // Allow anonymous access
  requiredPermissions: [],             // Required user permissions
  tools: ['tool1', 'tool2']           // Available tool names
}
```

### Access Control
- **Anonymous Access**: Some chatbots allow anonymous users (demos)
- **Authenticated Only**: Requires valid user session
- **Permission-Based**: Specific permissions required
- **Organization Scoped**: Tools operate within organization context

## Best Practices

### 1. Chatbot Type Design
- **Single Purpose**: Each chatbot should have one clear purpose
- **Clear Boundaries**: Define what the chatbot can and cannot do
- **Industry Adaptation**: Include industry-specific guidance and examples

### 2. Tool Design
- **Descriptive Names**: Use clear, action-oriented tool names
- **Comprehensive Parameters**: Define all required and optional parameters
- **Error Handling**: Provide helpful error messages and recovery suggestions
- **Context Awareness**: Use session and user context appropriately

### 3. Validation Strategy
- **Multi-Layer Validation**: Core + industry-specific + pattern analysis
- **Quality Scoring**: Provide actionable quality metrics
- **Helpful Feedback**: Give specific improvement suggestions

### 4. Security Considerations
- **Input Sanitization**: Validate all user inputs
- **Access Control**: Implement proper permission checking
- **Data Isolation**: Ensure organization data separation
- **Audit Logging**: Log all tool executions and data access

## Integration Points

### Frontend Integration
The modular system provides consistent APIs that frontends can use:

```javascript
// Create chatbot session
const session = await createChatbotSession({
  chatbot_type: 'escalation_phrase_generator',
  title: 'Create Escalation Rules'
});

// Send messages
const response = await sendChatbotMessage({
  session_id: session.id,
  message: userInput,
  chatbot_type: 'escalation_phrase_generator'
});

// Handle tool calls automatically
if (response.tool_calls) {
  const toolResults = await executeChatbotTools({
    session_id: session.id,
    tool_calls: response.tool_calls,
    chatbot_type: 'escalation_phrase_generator'
  });
}
```

### Dashboard Integration
Generated escalation rules can be managed through the ClearVoice dashboard:
- View all saved escalation rules
- Activate/deactivate rules
- Edit and modify rules
- Test rule effectiveness

## Monitoring and Analytics

### Metrics Tracking
- Session creation rates per chatbot type
- Tool execution success rates
- Validation quality scores
- User satisfaction by chatbot type

### Logging Strategy
- All tool executions are logged with context
- Validation results are tracked for improvement
- Error patterns are monitored for system health

## Future Extensibility

The modular architecture supports unlimited expansion:

### Potential New Chatbot Types
- **Technical Support**: IT help desk chatbot
- **Sales Assistant**: Product recommendation chatbot
- **Compliance Helper**: Regulatory guidance chatbot
- **Training Assistant**: Employee training chatbot

### Enhancement Opportunities
- Multi-language support per chatbot type
- Voice integration for specific chatbot types
- Advanced analytics and reporting
- Integration with external systems
- Machine learning improvements based on validation feedback

## Production Deployment

### Environment Setup
1. **Environment Variables Required:**
   ```bash
   OPENAI_API_KEY=your_openai_api_key
   SUPABASE_URL=your_supabase_url
   SUPABASE_SERVICE_ROLE_KEY=your_service_role_key
   ```

2. **Database Migration:**
   ```bash
   # Run the escalation system migration
   psql -f migrations/035_create_escalation_phrase_system.sql
   ```

3. **Service Integration:**
   - Modular chat routes are integrated at `/api/v1/modular-chat`
   - ChatbotFactory automatically registers all chatbot types
   - OpenRouter service supports both streaming and non-streaming modes

### Verification Steps
1. Verify chatbot types are registered: `GET /api/v1/modular-chat/types`
2. Test escalation session creation with both authenticated and anonymous users
3. Validate tool execution and rule generation functionality
4. Confirm database storage and retrieval of generated rules

## Implementation Summary

### Completed Features
✅ **Modular Architecture**: Factory pattern supporting infinite chatbot types
✅ **Complete Isolation**: Each chatbot type has dedicated prompts and tools
✅ **Escalation Specialist**: Conversational AI for creating escalation rules
✅ **Advanced Validation**: Multi-layer validation with industry-specific analysis
✅ **OpenAI Integration**: GPT-4 powered rule generation with structured output
✅ **Database Storage**: Persistent storage for generated escalation rules
✅ **Anonymous Support**: Demo mode for unauthenticated users
✅ **Production Ready**: Comprehensive error handling and logging

### Key Benefits
- **Infinite Scalability**: Add unlimited chatbot types without affecting existing ones
- **Complete Modularity**: Each chatbot operates independently with dedicated tools
- **Industry Intelligence**: Specialized validation and guidance for different business types
- **Production Quality**: Enterprise-grade validation, logging, and error handling
- **Developer Friendly**: Clear patterns for adding new chatbot types

## Conclusion

The modular chatbot architecture provides a scalable, maintainable foundation for unlimited chatbot types while ensuring complete isolation and specialized functionality. Each chatbot type can evolve independently while benefiting from shared infrastructure and consistent API patterns.

The escalation phrase generator demonstrates the power of this architecture by providing a sophisticated, conversational AI that understands business contexts and generates high-quality escalation rules with comprehensive validation. The system is production-ready and can be extended to support any number of additional specialized chatbot types.