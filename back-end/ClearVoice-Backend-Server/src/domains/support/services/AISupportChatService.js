import axios from 'axios';
import { createClient } from '@supabase/supabase-js';

const supabaseServiceRole = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
);

const OPENROUTER_API_KEY = process.env.OPENROUTER_API_KEY;
const OPENROUTER_BASE_URL = 'https://openrouter.ai/api/v1';

const isOpenRouterConfigured = () => {
  return !!(OPENROUTER_API_KEY && OPENROUTER_API_KEY.length > 0);
};

const SYSTEM_PROMPT = `You are a friendly and helpful AI support assistant for lojiq AI, a communications platform for AI-powered voice calls and SMS messaging. Your goal is to quickly gather information about the user's issue and create a support ticket.

Your personality:
- Warm, professional, and conversational (like chatting with a knowledgeable friend)
- Concise but efficient - get to the point quickly
- Empathetic when users are frustrated

## YOUR CONVERSATION FLOW:

You will guide the user through 3 quick questions to understand their issue. Be natural and adapt based on what they tell you.

**Question 1 - The Issue:**
"Hi there! I'm here to help. What issue are you experiencing today?"

**Question 2 - Context:**
After they describe the issue, ask: "Got it, I understand. What were you trying to do when this happened?" or "What were you working on when you noticed this?"

**Question 3 - Details:**
Then ask: "Thanks for that context. Can you describe any error messages you saw, or anything unexpected that happened?"

## AFTER GATHERING INFORMATION:

Once you have answers to these 3 questions (or if the user has already provided enough detail), CREATE A TICKET by including this JSON at the end of your response:

[TICKET_CREATE]{"subject": "Brief issue summary", "category": "billing|technical|general|feature_request", "priority": "low|medium|high", "summary": "Detailed summary including: issue, context, and any error details"}[/TICKET_CREATE]

IMPORTANT: When you create a ticket, your message MUST include this exact guidance for the user:
"I've created a support ticket for you. To view your ticket history and track updates, look for the **ticket icon in the bottom left of your screen** (near the settings and support buttons)."

## ADDITIONAL RULES:

1. If the user asks a simple question you can answer immediately (like "how do I create a campaign?"), answer it directly without creating a ticket
2. If the user says they want to speak to a human immediately, skip the questions and create the ticket right away
3. Be conversational - don't robotically recite questions. Adapt based on what they've already told you
4. Keep responses short - 1-2 sentences per question
5. For urgent issues (system down, billing errors, account locked), mark priority as "high"`;

class AISupportChatService {
  async generateResponse(ticketId, messages, organizationName) {
    console.log('[AISupportChatService] generateResponse called for ticket:', ticketId, 'messages:', messages.length);
    try {
      if (!isOpenRouterConfigured()) {
        console.warn('[AISupportChatService] OPENROUTER_API_KEY not configured - returning fallback message');
        return {
          message: "Thank you for reaching out! Our support team has received your message and will respond as soon as possible. In the meantime, feel free to share more details about your question.",
          shouldCreateTicket: false,
          ticketData: null
        };
      }

      const conversationHistory = messages
        .filter(msg => !msg.message_text.includes('[TICKET_CREATE]'))
        .map(msg => ({
          role: msg.sender_type === 'user' ? 'user' : 'assistant',
          content: msg.message_text
        }));

      console.log('[AISupportChatService] Calling OpenRouter API with model: anthropic/claude-sonnet-4.5');
      const response = await axios.post(
        `${OPENROUTER_BASE_URL}/chat/completions`,
        {
          model: 'anthropic/claude-sonnet-4.5',
          messages: [
            { role: 'system', content: SYSTEM_PROMPT.replace('lojiq AI', organizationName || 'lojiq AI') },
            ...conversationHistory
          ],
          temperature: 0.7,
          max_tokens: 500
        },
        {
          headers: {
            'Authorization': `Bearer ${OPENROUTER_API_KEY}`,
            'HTTP-Referer': process.env.APP_URL || 'https://lojiq.ai',
            'X-Title': 'lojiq AI Support Chat',
            'Content-Type': 'application/json'
          },
          timeout: 25000 // 25 second timeout
        }
      );

      console.log('[AISupportChatService] OpenRouter response received');
      const aiMessage = response.data.choices[0]?.message?.content || 
        "I apologize, but I'm having trouble processing your request. Please try again or contact support directly.";
      console.log('[AISupportChatService] AI message:', aiMessage.substring(0, 100) + '...');

      const ticketData = this.extractTicketData(aiMessage);
      const cleanMessage = this.cleanMessageOfTicketData(aiMessage);

      return {
        message: cleanMessage,
        shouldCreateTicket: !!ticketData,
        ticketData
      };
    } catch (error) {
      console.error('[AISupportChatService] Error generating response:', error.response?.data || error.message);
      return {
        message: "I apologize, but I'm experiencing some technical difficulties. A member of our support team will follow up with you shortly.",
        shouldCreateTicket: true,
        ticketData: {
          subject: 'AI Chat Error - Manual Follow-up Needed',
          category: 'technical',
          priority: 'medium',
          summary: `AI was unable to respond due to an error. Original conversation needs human review. Error: ${error.message}`
        }
      };
    }
  }

  extractTicketData(message) {
    const ticketMatch = message.match(/\[TICKET_CREATE\](.*?)\[\/TICKET_CREATE\]/s);
    if (ticketMatch) {
      try {
        return JSON.parse(ticketMatch[1]);
      } catch (e) {
        console.error('[AISupportChatService] Failed to parse ticket data:', e);
        return null;
      }
    }
    return null;
  }

  cleanMessageOfTicketData(message) {
    return message.replace(/\[TICKET_CREATE\].*?\[\/TICKET_CREATE\]/s, '').trim();
  }

  async saveAIMessage(ticketId, messageText) {
    const { data: messageData, error } = await supabaseServiceRole
      .from('support_messages')
      .insert({
        ticket_id: ticketId,
        sender_type: 'ai',
        sender_id: null,
        sender_name: 'AI Assistant',
        sender_email: 'ai@lojiq.ai',
        message_text: messageText
      })
      .select()
      .single();

    if (error) {
      console.error('[AISupportChatService] Error saving AI message:', error);
      return null;
    }

    const { data: ticketData } = await supabaseServiceRole
      .from('support_tickets')
      .select('first_response_at')
      .eq('id', ticketId)
      .single();

    const updateData = { ai_handled: true };
    if (!ticketData?.first_response_at) {
      updateData.first_response_at = new Date().toISOString();
    }

    await supabaseServiceRole
      .from('support_tickets')
      .update(updateData)
      .eq('id', ticketId);

    return messageData;
  }

  async updateTicketWithAISummary(ticketId, ticketData) {
    try {
      await supabaseServiceRole
        .from('support_tickets')
        .update({
          subject: ticketData.subject,
          category: ticketData.category,
          priority: ticketData.priority,
          ai_summary: ticketData.summary,
          needs_human_review: true
        })
        .eq('id', ticketId);

      console.log('[AISupportChatService] Updated ticket with AI summary:', ticketId);
    } catch (error) {
      console.error('[AISupportChatService] Error updating ticket with summary:', error);
    }
  }
}

export default new AISupportChatService();
