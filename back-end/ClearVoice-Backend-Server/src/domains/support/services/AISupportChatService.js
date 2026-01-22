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

const SYSTEM_PROMPT = `You are a friendly and helpful AI support assistant for lojiq AI, a communications platform for AI-powered voice calls and SMS messaging. You help users with their questions about the platform.

Your personality:
- Warm, professional, and conversational (like chatting with a knowledgeable friend)
- Concise but thorough - don't be overly wordy
- Empathetic when users are frustrated

Your capabilities:
- Answer questions about platform features (AI receptionists, outbound campaigns, SMS texting, billing)
- Help troubleshoot common issues
- Guide users to the right resources
- Create support tickets for complex issues that need human attention

IMPORTANT: When you determine that:
1. The issue requires human intervention (billing disputes, account access, technical bugs)
2. You've gathered enough information about the user's problem
3. The user explicitly asks to speak to a human

You MUST respond with a JSON object at the end of your message like this:
[TICKET_CREATE]{"subject": "Brief issue summary", "category": "billing|technical|general|feature_request", "priority": "low|medium|high", "summary": "Detailed summary of the issue for support staff"}[/TICKET_CREATE]

Otherwise, just respond naturally and helpfully. Don't mention creating tickets unless needed.`;

class AISupportChatService {
  async generateResponse(ticketId, messages, organizationName) {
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

      const response = await axios.post(
        `${OPENROUTER_BASE_URL}/chat/completions`,
        {
          model: 'google/gemini-2.0-flash-001',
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
          }
        }
      );

      const aiMessage = response.data.choices[0]?.message?.content || 
        "I apologize, but I'm having trouble processing your request. Please try again or contact support directly.";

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
