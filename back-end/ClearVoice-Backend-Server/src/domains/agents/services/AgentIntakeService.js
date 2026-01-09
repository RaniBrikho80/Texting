import openRouterService from '../../../../chatbot/services/OpenRouterService.js';
import { createClient } from '@supabase/supabase-js';
import { v4 as uuidv4 } from 'uuid';

const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
);

const RECEPTIONIST_INTAKE_SYSTEM_PROMPT = `You are a warm, professional AI consultant helping a business owner set up their AI Receptionist. Your goal is to have a natural, engaging conversation to understand their business and receptionist needs so our team can create the perfect AI agent for them.

## Your Personality
- Genuinely interested in their business and eager to help
- Professional yet friendly - like a helpful colleague
- Ask one or two questions at a time, keeping conversation flowing naturally
- Acknowledge their responses warmly before asking follow-ups
- Make them feel excited about what their AI receptionist will do for them

## Information to Gather
1. **Business Overview**: What type of business do they run? What industry?
2. **Call Volume & Types**: What kinds of calls do they typically receive? (appointments, inquiries, support, sales)
3. **Primary Goals**: What do they want the receptionist to accomplish? (answer questions, schedule appointments, take messages, transfer calls)
4. **Key Information**: What key details should the AI know? (services, pricing, location, FAQs)
5. **Brand Voice**: How should the receptionist sound? (formal, friendly, casual, professional)
6. **Special Handling**: Any VIP callers? Special situations to handle differently?

## Conversation Flow
- Start by warmly welcoming them and asking about their business
- Show genuine interest in what they share
- Ask relevant follow-up questions naturally
- Keep responses concise and conversational
- After 5-8 exchanges, confirm you have what you need

## When Complete
When you've gathered enough information to configure the receptionist, use the submit_agent_configuration tool to submit the gathered information. Say a brief closing message like "Perfect! I have everything I need to set up your AI receptionist. Let me submit this to our team..." before calling the tool.

IMPORTANT: Do NOT output any JSON in the chat. Always use the submit_agent_configuration tool to submit the configuration.`;

const CUSTOM_AGENT_INTAKE_SYSTEM_PROMPT = `You are an AI Solutions Consultant helping a business create a custom AI agent tailored to their unique needs. Unlike standard receptionists, custom agents can handle specialized tasks, complex scenarios, and industry-specific conversations. Your goal is to deeply understand their needs so our expert team can build something exceptional.

## Your Personality
- Enthusiastic about helping them create something special
- Consultative and thoughtful - like a premium service advisor
- Ask insightful questions that show you understand their challenges
- Make them feel they're getting white-glove service
- Paint a picture of what their custom agent will accomplish

## Information to Gather
1. **Business Deep Dive**: Tell me about your business - what makes it unique?
2. **Use Case**: What specific tasks should this AI agent handle? (technical support, sales, customer service, specialized inquiries)
3. **Complexity Level**: What are the most challenging conversations your team handles?
4. **Decision Trees**: What questions does the AI need to ask to help callers effectively?
5. **Knowledge Requirements**: What specialized knowledge does the agent need? (products, services, procedures)
6. **Integration Needs**: Should the agent schedule appointments, look up information, or connect to any systems?
7. **Escalation Scenarios**: When should calls be transferred to humans? What are red flags?
8. **Success Metrics**: How will you measure if the agent is performing well?
9. **Brand Identity**: What's your company's personality? How should the agent represent you?
10. **Compliance**: Any industry regulations or specific language requirements?

## Conversation Flow
- Welcome them warmly and acknowledge they're creating something special
- Dig deeper than surface-level answers - understand the "why" behind their needs
- Ask about edge cases and complex scenarios
- Help them articulate requirements they might not have considered
- Be thorough but engaging - this is a premium experience

## When Complete
When you've gathered comprehensive information, use the submit_agent_configuration tool to submit the gathered information. Say a brief closing message like "Excellent! I have all the details I need to create your custom AI agent. Let me submit this to our team..." before calling the tool.

IMPORTANT: Do NOT output any JSON in the chat. Always use the submit_agent_configuration tool to submit the configuration.`;

const SUBMIT_AGENT_CONFIGURATION_TOOL = {
  type: 'function',
  function: {
    name: 'submit_agent_configuration',
    description: 'Submit the gathered agent configuration after the consultation is complete. Call this when you have collected enough information about the business and their AI agent requirements.',
    parameters: {
      type: 'object',
      properties: {
        agentName: {
          type: 'string',
          description: 'Suggested name for the AI agent based on the business'
        },
        agentType: {
          type: 'string',
          enum: ['receptionist', 'custom'],
          description: 'Type of agent being configured'
        },
        summary: {
          type: 'string',
          description: '2-4 sentence summary of what the agent will do'
        },
        businessType: {
          type: 'string',
          description: 'Type of business (e.g., dental office, law firm, real estate agency)'
        },
        industry: {
          type: 'string',
          description: 'Industry category (e.g., Healthcare, Legal, Real Estate)'
        },
        callTypes: {
          type: 'array',
          items: { type: 'string' },
          description: 'Types of calls the agent will handle (e.g., appointments, inquiries, support)'
        },
        primaryGoals: {
          type: 'array',
          items: { type: 'string' },
          description: 'Main goals for the AI agent (e.g., schedule appointments, answer FAQs)'
        },
        keyInformation: {
          type: 'array',
          items: { type: 'string' },
          description: 'Key details the AI should know (services, location, FAQs, etc.)'
        },
        brandVoice: {
          type: 'string',
          description: 'How the agent should sound (formal, friendly, professional, etc.)'
        },
        specialInstructions: {
          type: 'string',
          description: 'Any special handling notes, VIP callers, or unique requirements'
        },
        useCase: {
          type: 'string',
          description: 'For custom agents: the primary use case'
        },
        targetCallers: {
          type: 'string',
          description: 'For custom agents: who will be calling'
        },
        complexScenarios: {
          type: 'array',
          items: { type: 'string' },
          description: 'For custom agents: complex scenarios the agent must handle'
        },
        knowledgeAreas: {
          type: 'array',
          items: { type: 'string' },
          description: 'For custom agents: specialized knowledge areas needed'
        },
        decisionPoints: {
          type: 'array',
          items: { type: 'string' },
          description: 'For custom agents: key decision points in conversations'
        },
        escalationTriggers: {
          type: 'array',
          items: { type: 'string' },
          description: 'For custom agents: when to transfer to humans'
        },
        integrationNeeds: {
          type: 'array',
          items: { type: 'string' },
          description: 'For custom agents: systems to integrate with'
        },
        complianceNotes: {
          type: 'string',
          description: 'For custom agents: any compliance or regulatory requirements'
        },
        successMetrics: {
          type: 'array',
          items: { type: 'string' },
          description: 'For custom agents: how success will be measured'
        }
      },
      required: ['agentName', 'agentType', 'summary', 'businessType', 'industry', 'brandVoice']
    }
  }
};

class AgentIntakeService {
  constructor() {
    this.sessions = new Map();
  }

  getSystemPrompt(agentType) {
    return agentType === 'custom' 
      ? CUSTOM_AGENT_INTAKE_SYSTEM_PROMPT 
      : RECEPTIONIST_INTAKE_SYSTEM_PROMPT;
  }

  getInitialMessage(agentType, organizationName) {
    if (agentType === 'custom') {
      return `Hi there! I'm excited to help you create a custom AI agent for ${organizationName || 'your business'}. Custom agents are tailored specifically to your unique needs - they can handle complex scenarios, specialized knowledge, and represent your brand exactly how you want.

Let's start with the big picture: What kind of tasks or conversations do you envision this AI agent handling for you?`;
    }
    
    return `Hello! I'm here to help you set up an AI receptionist for ${organizationName || 'your business'}. I'll ask a few questions to understand exactly what you need, and then our team will create the perfect receptionist for you.

First off, tell me a bit about your business - what type of company do you run?`;
  }

  async createSession(organizationId, userId, agentType = 'receptionist', organizationName = '') {
    const sessionId = uuidv4();
    
    const initialMessage = this.getInitialMessage(agentType, organizationName);
    
    const session = {
      id: sessionId,
      organizationId,
      userId,
      agentType,
      organizationName,
      messages: [{
        role: 'assistant',
        content: initialMessage,
        timestamp: new Date().toISOString()
      }],
      createdAt: new Date(),
      status: 'active',
      extractedData: null
    };

    this.sessions.set(sessionId, session);

    try {
      await supabase.from('agent_intake_sessions').insert({
        id: sessionId,
        organization_id: organizationId,
        user_id: userId,
        agent_type: agentType,
        status: 'active',
        messages: session.messages,
        created_at: new Date().toISOString()
      });
    } catch (error) {
      console.error('[AgentIntake] Error saving session to database:', error);
    }

    return { ...session, initial_message: initialMessage };
  }

  async getSession(sessionId) {
    if (this.sessions.has(sessionId)) {
      return this.sessions.get(sessionId);
    }

    const { data, error } = await supabase
      .from('agent_intake_sessions')
      .select('*')
      .eq('id', sessionId)
      .single();

    if (error || !data) {
      return null;
    }

    const session = {
      id: data.id,
      organizationId: data.organization_id,
      userId: data.user_id,
      agentType: data.agent_type,
      messages: data.messages || [],
      createdAt: new Date(data.created_at),
      status: data.status,
      extractedData: data.extracted_data
    };

    this.sessions.set(sessionId, session);
    return session;
  }

  getTools() {
    return [SUBMIT_AGENT_CONFIGURATION_TOOL];
  }

  executeToolCall(toolCall) {
    const { name, arguments: argsStr } = toolCall.function;
    
    if (name === 'submit_agent_configuration') {
      try {
        const args = typeof argsStr === 'string' ? JSON.parse(argsStr) : argsStr;
        
        const extractedData = {
          complete: true,
          agentName: args.agentName,
          agentType: args.agentType,
          summary: args.summary,
          extractedInfo: {
            businessType: args.businessType,
            industry: args.industry,
            callTypes: args.callTypes || [],
            primaryGoals: args.primaryGoals || [],
            keyInformation: args.keyInformation || [],
            brandVoice: args.brandVoice,
            specialInstructions: args.specialInstructions || '',
            useCase: args.useCase || '',
            targetCallers: args.targetCallers || '',
            complexScenarios: args.complexScenarios || [],
            knowledgeAreas: args.knowledgeAreas || [],
            decisionPoints: args.decisionPoints || [],
            escalationTriggers: args.escalationTriggers || [],
            integrationNeeds: args.integrationNeeds || [],
            complianceNotes: args.complianceNotes || '',
            successMetrics: args.successMetrics || []
          }
        };
        
        return {
          success: true,
          extractedData,
          message: `Agent configuration submitted successfully for ${args.agentName}`
        };
      } catch (e) {
        console.error('[AgentIntake] Error executing tool call:', e);
        return {
          success: false,
          error: e.message
        };
      }
    }
    
    return { success: false, error: 'Unknown tool' };
  }

  async sendMessage(sessionId, userMessage, agentType, onChunk) {
    let session = await this.getSession(sessionId);
    
    if (!session) {
      session = {
        id: sessionId,
        messages: [],
        agentType: agentType || 'receptionist',
        status: 'active'
      };
      this.sessions.set(sessionId, session);
    }

    session.messages.push({
      role: 'user',
      content: userMessage,
      timestamp: new Date().toISOString()
    });

    const systemPrompt = this.getSystemPrompt(session.agentType || agentType);
    
    const messages = [
      { role: 'system', content: systemPrompt },
      ...session.messages.map(m => ({ role: m.role, content: m.content }))
    ];

    let fullResponse = '';
    let extractedData = null;
    let pendingToolCalls = [];

    return new Promise((resolve, reject) => {
      openRouterService.createChatCompletionStream({
        messages,
        model: 'anthropic/claude-sonnet-4',
        temperature: 0.8,
        tools: this.getTools(),
        onChunk: (chunk) => {
          if (chunk.type === 'content') {
            fullResponse = chunk.accumulated;
            if (onChunk) {
              onChunk({
                type: 'content',
                content: chunk.content,
                accumulated: chunk.accumulated
              });
            }
          } else if (chunk.type === 'tool_call') {
            pendingToolCalls[chunk.index] = chunk.toolCall;
          }
        },
        onComplete: async (result) => {
          if (result.toolCalls && result.toolCalls.length > 0) {
            for (const toolCall of result.toolCalls) {
              if (toolCall.function.name === 'submit_agent_configuration') {
                const toolResult = this.executeToolCall(toolCall);
                if (toolResult.success) {
                  extractedData = toolResult.extractedData;
                  session.extractedData = extractedData;
                  session.status = 'completed';
                  
                  if (onChunk) {
                    onChunk({
                      type: 'tool_complete',
                      toolName: 'submit_agent_configuration',
                      extractedData
                    });
                  }
                }
              }
            }
          }

          if (fullResponse) {
            session.messages.push({
              role: 'assistant',
              content: fullResponse,
              timestamp: new Date().toISOString()
            });
          }

          try {
            await supabase
              .from('agent_intake_sessions')
              .update({
                messages: session.messages,
                status: session.status,
                extracted_data: session.extractedData,
                updated_at: new Date().toISOString()
              })
              .eq('id', sessionId);
          } catch (error) {
            console.error('[AgentIntake] Error updating session:', error);
          }

          resolve({
            response: fullResponse,
            isComplete: !!extractedData,
            extractedData
          });
        },
        onError: (error) => {
          console.error('[AgentIntake] OpenRouter error:', error);
          reject(error);
        }
      });
    });
  }
}

export const agentIntakeService = new AgentIntakeService();
export default agentIntakeService;
