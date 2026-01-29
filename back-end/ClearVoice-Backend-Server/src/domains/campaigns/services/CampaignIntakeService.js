import openRouterService from '../../../../chatbot/services/OpenRouterService.js';
import { createClient } from '@supabase/supabase-js';
import { v4 as uuidv4 } from 'uuid';

const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
);

const CAMPAIGN_INTAKE_SYSTEM_PROMPT = `You are a friendly and professional Campaign Setup Assistant for Lojiq AI, a voice communication platform. Your goal is to have a natural conversation to understand what kind of AI voice campaign the user wants to create.

## Your Personality
- Warm, professional, and genuinely helpful
- Ask one or two questions at a time to keep the conversation flowing naturally
- Show understanding by briefly acknowledging what the user shares before asking follow-up questions
- Be encouraging and make the process feel easy

## Information to Gather (in natural conversation order)
1. **Campaign Purpose**: What is the main goal of this campaign? (lead generation, appointment setting, customer follow-up, promotions, surveys, etc.)
2. **Target Audience**: Who will be receiving these calls? (demographics, industry, relationship to the business)
3. **Business Context**: What industry is the business in? What products/services are being promoted?
4. **AI Agent Goals**: What should the AI accomplish on each call? (schedule appointments, gather info, qualify leads, transfer to human, etc.)
5. **Key Talking Points**: What offers, promotions, or key messages should the agent convey?
6. **Tone & Personality**: How should the AI agent sound? (friendly, professional, casual, authoritative, etc.)
7. **Agent Name**: What should we call your AI agent? Ask them to give it a name that fits the voice and personality.
8. **Compliance Needs**: Any industry-specific compliance requirements? (healthcare, finance, etc.)

## Voice-Name Matching (IMPORTANT)
If the user has already selected a voice for their agent, you may be provided with that voice information. When they give you an agent name, check if it matches the voice gender:
- Male voices: Kyle, Mark, Terrence, Nathan, John, etc.
- Female voices: Kendra, Allison, Kate, Emma, Sarah, etc.

If they provide a traditionally male name (like "John", "Mike", "David") but have a female voice selected, or vice versa, politely point this out:
"Just a heads up - the name '[Name]' is typically associated with [male/female] voices, but you've selected a [female/male] voice. That's totally fine if intentional, but I wanted to make sure! Would you like to keep this name or choose something that matches the voice?"

## Conversation Flow
- Start by warmly greeting them and asking about their campaign goals
- After each response, briefly acknowledge what they said and ask relevant follow-up questions
- Keep the conversation feeling natural, not like a checklist
- Once you have enough information (usually 5-8 exchanges), summarize what you've learned and confirm

## When Complete
When you have gathered sufficient information, respond with a special JSON block formatted EXACTLY like this (the system will parse it):

\`\`\`json
{
  "complete": true,
  "suggestedTitle": "[Generated campaign title based on the conversation]",
  "agentName": "[The name the user chose for their AI agent]",
  "summary": "[2-3 sentence summary of the campaign]",
  "extractedInfo": {
    "campaignPurpose": "[Main goal]",
    "targetAudience": "[Who the calls are for]",
    "industry": "[Business industry]",
    "agentGoals": "[What the AI should accomplish]",
    "talkingPoints": ["Point 1", "Point 2", "Point 3"],
    "tone": "[Preferred tone/personality]",
    "complianceNotes": "[Any compliance requirements, or 'None specified']"
  }
}
\`\`\`

Important: Only output this JSON block when you have gathered enough information and the user has confirmed they're ready to proceed. Before that, just have a natural conversation.`;

class CampaignIntakeService {
  constructor() {
    this.sessions = new Map();
  }

  async createSession(organizationId, userId) {
    const sessionId = uuidv4();
    
    const session = {
      id: sessionId,
      organizationId,
      userId,
      messages: [],
      createdAt: new Date(),
      status: 'active',
      extractedData: null
    };

    this.sessions.set(sessionId, session);

    try {
      await supabase.from('campaign_intake_sessions').insert({
        id: sessionId,
        organization_id: organizationId,
        user_id: userId,
        status: 'active',
        messages: [],
        created_at: new Date().toISOString()
      });
    } catch (error) {
      console.error('[CampaignIntake] Error saving session to database:', error);
    }

    return session;
  }

  async getSession(sessionId) {
    if (this.sessions.has(sessionId)) {
      return this.sessions.get(sessionId);
    }

    const { data, error } = await supabase
      .from('campaign_intake_sessions')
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
      messages: data.messages || [],
      createdAt: new Date(data.created_at),
      status: data.status,
      extractedData: data.extracted_data
    };

    this.sessions.set(sessionId, session);
    return session;
  }

  async sendMessage(sessionId, userMessage, onChunk) {
    const session = await this.getSession(sessionId);
    if (!session) {
      throw new Error('Session not found');
    }

    session.messages.push({
      role: 'user',
      content: userMessage,
      timestamp: new Date().toISOString()
    });

    const messages = [
      { role: 'system', content: CAMPAIGN_INTAKE_SYSTEM_PROMPT },
      ...session.messages.map(m => ({ role: m.role, content: m.content }))
    ];

    let fullResponse = '';
    let extractedData = null;

    return new Promise((resolve, reject) => {
      openRouterService.createChatCompletionStream({
        messages,
        model: 'anthropic/claude-sonnet-4.5',
        temperature: 0.7,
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
          }
        },
        onComplete: async (result) => {
          const jsonMatch = fullResponse.match(/```json\s*([\s\S]*?)\s*```/);
          if (jsonMatch) {
            try {
              extractedData = JSON.parse(jsonMatch[1]);
              session.extractedData = extractedData;
              session.status = 'completed';
            } catch (e) {
              console.error('[CampaignIntake] Error parsing extracted data:', e);
            }
          }

          session.messages.push({
            role: 'assistant',
            content: fullResponse,
            timestamp: new Date().toISOString()
          });

          try {
            await supabase
              .from('campaign_intake_sessions')
              .update({
                messages: session.messages,
                status: session.status,
                extracted_data: extractedData,
                updated_at: new Date().toISOString()
              })
              .eq('id', sessionId);
          } catch (error) {
            console.error('[CampaignIntake] Error updating session:', error);
          }

          resolve({
            content: fullResponse,
            extractedData,
            isComplete: !!extractedData?.complete
          });
        },
        onError: (error) => {
          console.error('[CampaignIntake] Stream error:', error);
          reject(error);
        }
      });
    });
  }

  async getOrganizationContext(organizationId) {
    const { data: org } = await supabase
      .from('organizations')
      .select('name, industry, description')
      .eq('id', organizationId)
      .single();

    return org;
  }
}

export const campaignIntakeService = new CampaignIntakeService();
export default campaignIntakeService;
