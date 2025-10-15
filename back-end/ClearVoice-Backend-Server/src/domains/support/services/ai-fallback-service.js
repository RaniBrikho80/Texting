import { createClient } from '@supabase/supabase-js';
import OpenAI from 'openai';

const supabaseServiceRole = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
);

// Initialize OpenAI - use OPENROUTER_API_KEY as fallback with correct base URL
const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY,
  ...(process.env.OPENROUTER_API_KEY && !process.env.OPENAI_API_KEY ? {
    baseURL: 'https://openrouter.ai/api/v1',
    apiKey: process.env.OPENROUTER_API_KEY
  } : {})
});

/**
 * Check if current time is within business hours
 */
function isWithinBusinessHours(settings) {
  if (!settings?.business_hours) {
    return true; // Default to always available if not configured
  }

  const now = new Date();
  const timezone = settings.timezone || 'America/New_York';
  
  // Convert to organization's timezone
  const orgTime = new Date(now.toLocaleString('en-US', { timeZone: timezone }));
  const dayOfWeek = orgTime.toLocaleDateString('en-US', { weekday: 'long' }).toLowerCase();
  const currentTime = orgTime.toLocaleTimeString('en-US', { hour12: false, hour: '2-digit', minute: '2-digit' });

  const daySettings = settings.business_hours[dayOfWeek];
  
  if (!daySettings?.enabled) {
    return false;
  }

  const isWithin = currentTime >= daySettings.start && currentTime <= daySettings.end;
  console.log('[AIFallback] Business hours check:', {
    timezone,
    dayOfWeek,
    currentTime,
    businessHours: `${daySettings.start} - ${daySettings.end}`,
    isWithin
  });

  return isWithin;
}

/**
 * Check if ticket has exceeded response timeout
 */
function hasExceededTimeout(ticket, settings) {
  if (!settings?.ai_fallback_timeout_minutes) {
    return false;
  }

  const createdAt = new Date(ticket.created_at);
  const now = new Date();
  const minutesSinceCreation = (now - createdAt) / 1000 / 60;

  const exceeded = minutesSinceCreation > settings.ai_fallback_timeout_minutes;
  console.log('[AIFallback] Timeout check:', {
    ticketId: ticket.id,
    minutesSinceCreation: minutesSinceCreation.toFixed(2),
    timeoutThreshold: settings.ai_fallback_timeout_minutes,
    exceeded
  });

  return exceeded;
}

/**
 * Generate AI response using OpenAI
 */
async function generateAIResponse(ticket, messages, organizationName) {
  try {
    const conversationHistory = messages.map(msg => ({
      role: msg.sender_type === 'user' ? 'user' : 'assistant',
      content: msg.message_text
    }));

    const systemPrompt = `You are a helpful AI customer support assistant for ${organizationName}. 
You are responding because human staff are currently unavailable. Be professional, empathetic, and helpful.
If you cannot fully resolve the issue, let the customer know that a staff member will follow up soon.
Keep responses concise but helpful.`;

    const response = await openai.chat.completions.create({
      model: 'gpt-4o-mini',
      messages: [
        { role: 'system', content: systemPrompt },
        ...conversationHistory
      ],
      temperature: 0.7,
      max_tokens: 500
    });

    return response.choices[0].message.content;
  } catch (error) {
    console.error('[AIFallback] Error generating AI response:', error);
    return "Thank you for your message. Our team is currently unavailable, but we'll respond to you as soon as possible. Your ticket has been logged and will be reviewed by our support team.";
  }
}

/**
 * Process tickets and trigger AI fallback when needed
 */
export async function processAIFallback() {
  try {
    // Get all open tickets that haven't been handled by AI
    const { data: tickets, error: ticketsError } = await supabaseServiceRole
      .from('support_tickets')
      .select('*, messages:support_messages(*)')
      .in('status', ['open', 'assigned'])
      .eq('ai_handled', false)
      .order('created_at', { ascending: true });

    if (ticketsError) {
      console.error('[AIFallback] Error fetching tickets:', ticketsError);
      return;
    }

    if (!tickets || tickets.length === 0) {
      return;
    }

    console.log('[AIFallback] Processing', tickets.length, 'tickets');

    for (const ticket of tickets) {
      try {
        // Get organization settings
        const { data: settings } = await supabaseServiceRole
          .from('support_settings')
          .select('*')
          .eq('organization_id', ticket.organization_id)
          .single();

        if (!settings) {
          continue;
        }

        // Get organization name
        const { data: org } = await supabaseServiceRole
          .from('organizations')
          .select('name')
          .eq('id', ticket.organization_id)
          .single();

        const organizationName = org?.name || 'our organization';

        // Check if AI fallback should trigger
        const isAfterHours = !isWithinBusinessHours(settings);
        const hasTimedOut = hasExceededTimeout(ticket, settings);
        
        const shouldTriggerAI = 
          (settings.ai_fallback_enabled && hasTimedOut) ||
          (settings.after_hours_ai_enabled && isAfterHours);

        if (!shouldTriggerAI) {
          continue;
        }

        // Check if staff has already responded
        const staffMessages = ticket.messages?.filter(m => m.sender_type === 'staff') || [];
        if (staffMessages.length > 0) {
          continue;
        }

        console.log('[AIFallback] Triggering AI for ticket:', {
          id: ticket.id,
          reason: isAfterHours ? 'after_hours' : 'timeout',
          isAfterHours,
          hasTimedOut
        });

        // Generate AI response
        const messages = ticket.messages || [];
        const aiResponse = await generateAIResponse(ticket, messages, organizationName);

        // Create AI message (use null for sender_id since AI doesn't have a user ID)
        const { error: messageError } = await supabaseServiceRole
          .from('support_messages')
          .insert({
            ticket_id: ticket.id,
            sender_type: 'ai',
            sender_id: null,
            sender_name: 'AI Assistant',
            sender_email: 'ai@clearvoice.ai',
            message_text: aiResponse
          });

        if (messageError) {
          console.error('[AIFallback] Error creating AI message:', messageError);
          continue;
        }

        // Update ticket status
        await supabaseServiceRole
          .from('support_tickets')
          .update({
            ai_handled: true,
            ai_takeover_at: new Date().toISOString(),
            status: 'ai_handled'
          })
          .eq('id', ticket.id);

        // Emit socket event
        if (global.io) {
          global.io.to(`ticket:${ticket.id}`).emit('support:ai_response', {
            ticketId: ticket.id,
            message: aiResponse,
            reason: isAfterHours ? 'after_hours' : 'timeout'
          });
        }

        console.log('[AIFallback] AI response sent for ticket:', ticket.id);

      } catch (error) {
        console.error('[AIFallback] Error processing ticket:', ticket.id, error);
      }
    }

  } catch (error) {
    console.error('[AIFallback] Error in processAIFallback:', error);
  }
}

/**
 * Start AI fallback monitoring (runs every minute)
 */
export function startAIFallbackMonitoring() {
  console.log('[AIFallback] Starting AI fallback monitoring');
  
  // Run immediately
  processAIFallback();
  
  // Then run every minute
  const interval = setInterval(processAIFallback, 60000);
  
  return () => {
    console.log('[AIFallback] Stopping AI fallback monitoring');
    clearInterval(interval);
  };
}

export default {
  processAIFallback,
  startAIFallbackMonitoring,
  isWithinBusinessHours,
  hasExceededTimeout
};
