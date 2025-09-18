import { useEscalationChatStore } from '../stores/escalation-chat.store';
import { ApiResponse, ChatSession, EscalationSummary } from '../types/escalation-chat.types';

class EscalationChatService {
  private baseUrl: string;
  
  constructor() {
    this.baseUrl = import.meta.env.VITE_API_BASE_URL || 'http://localhost:3000';
  }

  private getAuthHeaders(): HeadersInit {
    const token = localStorage.getItem('jwt_token');
    return {
      'Content-Type': 'application/json'
    };

    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }
    
    if (organizationId) {
      headers['X-Organization-ID'] = organizationId;
    };
  }

  async createSession(userId: string, organizationId: string): Promise<ApiResponse<{ session: ChatSession }>> {
    try {
      const token = localStorage.getItem('jwt_token');
      if (!token) {
        throw new Error('No authentication token found');
      }

      const response = await fetch(`${this.baseUrl}/api/v1/modular-chat/sessions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`,
          'X-Organization-ID': organizationId
        },
        body: JSON.stringify({
          chatbot_type: 'escalation_phrase_generator',
          title: 'Receptionist Escalation Setup',
          user_id: userId,
          organization_id: organizationId
        })
      });

      if (!response.ok) {
        throw new Error(`Failed to create session: ${response.statusText}`);
      }

      const result = await response.json();
      useEscalationChatStore.getState().setCurrentSession(result.session);
      useEscalationChatStore.getState().setConnectionStatus({ isConnected: true, error: undefined });
      
      return result;
    } catch (error) {
      console.error('Error creating chat session:', error);
      useEscalationChatStore.getState().setConnectionStatus({ 
        isConnected: false, 
        error: error instanceof Error ? error.message : 'Unknown error'
      });
      throw error;
    }
  }

  async sendMessage(sessionId: string, message: string, organizationId?: string): Promise<ApiResponse> {
    const store = useEscalationChatStore.getState();
    
    // Add user message immediately
    store.addMessage({
      role: 'user',
      content: message
    });

    // Start streaming state
    store.updateStreamingState({
      isStreaming: true,
      content: '',
      messageId: `stream_${Date.now()}`
    });

    try {
      const token = localStorage.getItem('jwt_token');
      const headers: Record<string, string> = {
        'Content-Type': 'application/json'
      };

      if (token) {
        headers['Authorization'] = `Bearer ${token}`;
      }
      
      if (organizationId) {
        headers['X-Organization-ID'] = organizationId;
      }

      const response = await fetch(`${this.baseUrl}/api/v1/modular-chat/sessions/${sessionId}/messages`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          content: message,
          metadata: {
            chatbot_type: 'escalation_phrase_generator'
          }
        })
      });

      if (!response.ok) {
        throw new Error(`Failed to send message: ${response.statusText}`);
      }

      const result = await response.json();

      // Add AI response
      store.addMessage({
        role: 'assistant',
        content: result.message?.content || result.response || 'Sorry, I had trouble processing that.',
        animated: true
      });

      // Check for finalization
      if (result.tool_calls) {
        const finalizeCall = result.tool_calls.find(
          (call: any) => call.function.name === 'finalize_escalation_summary'
        );
        
        if (finalizeCall && finalizeCall.result) {
          const toolResult = JSON.parse(finalizeCall.result);
          if (toolResult.success && toolResult.session_completed) {
            // Delay to allow final message to be read
            setTimeout(() => {
              store.setEscalationSummary(toolResult.escalation_summary);
              store.setIsFinalized(true);
            }, 2500);
          }
        }
      }

      // Stop streaming
      store.updateStreamingState({
        isStreaming: false,
        content: '',
        messageId: null
      });

      return result;
    } catch (error) {
      console.error('Error sending message:', error);
      store.updateStreamingState({
        isStreaming: false,
        content: '',
        messageId: null
      });
      
      // Add error message to chat
      store.addMessage({
        role: 'assistant',
        content: 'I apologize, but I encountered a technical issue. Please try again or contact support if the problem persists.',
        animated: true
      });
      
      throw error;
    }
  }

  // Simulate AI responses for demo purposes
  async simulateAIResponse(userMessage: string): Promise<void> {
    const store = useEscalationChatStore.getState();
    
    // Simulate thinking time
    await new Promise(resolve => setTimeout(resolve, 1500));
    
    // Generate contextual response based on user input
    let aiResponse = '';
    const lowerMessage = userMessage.toLowerCase();
    
    if (lowerMessage.includes('mortgage') || lowerMessage.includes('loan') || lowerMessage.includes('lending')) {
      aiResponse = "Perfect! I see you're in the mortgage/lending industry. Let me help you create escalation rules for common scenarios in your field.\n\nWhat are the main situations where your customers typically need to speak with a human loan officer? For example, when discussing rates, application status, or complex financial questions?";
    } else if (lowerMessage.includes('medical') || lowerMessage.includes('healthcare') || lowerMessage.includes('clinic')) {
      aiResponse = "Great! For medical practices, escalation scenarios often involve urgent medical concerns or appointment scheduling conflicts.\n\nWhat types of calls should immediately be transferred to medical staff? And what about billing or insurance questions - how do you currently handle those?";
    } else if (lowerMessage.includes('real estate') || lowerMessage.includes('property') || lowerMessage.includes('realtor')) {
      aiResponse = "Excellent! Real estate has unique escalation needs around property inquiries and time-sensitive opportunities.\n\nWhen clients call about specific properties or want to schedule showings, should those be immediately transferred to agents? What about general market questions?";
    } else if (store.messages.length <= 2) {
      aiResponse = "Thanks for that information! To create the most effective escalation rules, I'd like to understand more about your business.\n\nCould you tell me:\n1. What industry or type of business is this?\n2. What are your biggest pain points with current call handling?\n3. When do customers most often ask to speak to someone else?";
    } else {
      // Generate a summary after several exchanges
      const mockSummary: EscalationSummary = {
        business_context: `${userMessage.includes('mortgage') ? 'Mortgage and lending services' : 'Professional services'} business with focus on customer service excellence`,
        total_scenarios: 5,
        scenarios: [
          {
            scenario: "Rate and pricing inquiries",
            trigger_indicators: ["rates", "pricing", "cost", "how much"],
            urgency_level: 4,
            reasoning: "Financial questions require specialized knowledge"
          },
          {
            scenario: "Application status requests",
            trigger_indicators: ["application", "status", "where is my", "when will"],
            urgency_level: 3,
            reasoning: "Status updates need access to internal systems"
          },
          {
            scenario: "Complex financial questions",
            trigger_indicators: ["complicated", "complex", "don't understand", "confused"],
            urgency_level: 4,
            reasoning: "Complex questions need human expertise"
          },
          {
            scenario: "Escalation requests",
            trigger_indicators: ["manager", "supervisor", "speak to someone", "transfer me"],
            urgency_level: 5,
            reasoning: "Direct escalation requests should be honored immediately"
          },
          {
            scenario: "Urgent or time-sensitive matters",
            trigger_indicators: ["urgent", "emergency", "deadline", "time sensitive"],
            urgency_level: 5,
            reasoning: "Time-sensitive matters require immediate attention"
          }
        ],
        overall_guidance: "The receptionist should handle routine inquiries confidently while quickly identifying when human expertise is needed. Always prioritize customer satisfaction and err on the side of escalation when in doubt.",
        receptionist_guidance: "Listen for emotional cues and complexity indicators. When customers express frustration, confusion, or specific requests for human contact, transfer immediately while providing a warm handoff explanation.",
        generated_at: new Date().toISOString()
      };
      
      aiResponse = "Perfect! Based on our conversation, I've created a comprehensive escalation framework for your receptionist. This covers the key scenarios where human intervention adds the most value while allowing AI to handle routine inquiries efficiently.";
      
      // Trigger finalization after response
      setTimeout(() => {
        store.setEscalationSummary(mockSummary);
        store.setIsFinalized(true);
      }, 3000);
    }
    
    // Add the AI response
    store.addMessage({
      role: 'assistant',
      content: aiResponse,
      animated: true
    });
    
    store.updateStreamingState({
      isStreaming: false,
      content: '',
      messageId: null
    });
  }
}

export const escalationChatService = new EscalationChatService();