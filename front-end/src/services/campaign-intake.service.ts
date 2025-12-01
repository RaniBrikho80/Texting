import { useCampaignIntakeStore } from '../stores/campaign-intake.store';
import { IntakeData, IntakeSession } from '../types/campaign-intake.types';

const API_BASE = import.meta.env.VITE_API_BASE_URL;

class CampaignIntakeService {
  private currentEventSource: EventSource | null = null;

  async createSession(organizationId: string): Promise<IntakeSession | null> {
    try {
      const token = localStorage.getItem('jwt_token');
      const response = await fetch(`${API_BASE}/api/v1/campaign-intake/sessions`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json',
          'X-Organization-ID': organizationId
        }
      });

      if (!response.ok) {
        throw new Error('Failed to create intake session');
      }

      const data = await response.json();
      
      const session: IntakeSession = {
        id: data.session.id,
        status: data.session.status,
        messages: [],
        extractedData: null
      };

      useCampaignIntakeStore.getState().setCurrentSession(session);
      useCampaignIntakeStore.getState().setConnectionStatus({ isConnected: true, error: null });
      
      return session;
    } catch (error) {
      console.error('[CampaignIntake] Error creating session:', error);
      useCampaignIntakeStore.getState().setConnectionStatus({ 
        isConnected: false, 
        error: error instanceof Error ? error.message : 'Connection failed' 
      });
      return null;
    }
  }

  async sendMessage(sessionId: string, message: string, organizationId: string): Promise<void> {
    const store = useCampaignIntakeStore.getState();
    
    store.setIsStreaming(true);
    store.updateStreamingContent('');

    try {
      const token = localStorage.getItem('jwt_token');
      
      const response = await fetch(
        `${API_BASE}/api/v1/campaign-intake/sessions/${sessionId}/message`,
        {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${token}`,
            'Content-Type': 'application/json',
            'X-Organization-ID': organizationId
          },
          body: JSON.stringify({ message })
        }
      );

      if (!response.ok) {
        const errorText = await response.text();
        console.error('[CampaignIntake] API error:', errorText);
        throw new Error('Failed to send message');
      }

      const reader = response.body?.getReader();
      if (!reader) {
        throw new Error('No response stream');
      }

      const decoder = new TextDecoder();
      let fullContent = '';
      let extractedData: IntakeData | null = null;
      let isComplete = false;
      let buffer = '';
      
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        const chunk = decoder.decode(value, { stream: true });
        buffer += chunk;
        
        const lines = buffer.split('\n');
        buffer = lines.pop() || '';

        for (const line of lines) {
          if (line.startsWith('data: ')) {
            const data = line.slice(6).trim();
            if (data === '[DONE]' || !data) continue;

            try {
              const parsed = JSON.parse(data);
              
              if (parsed.type === 'connected') {
                continue;
              } else if (parsed.type === 'chunk') {
                fullContent = parsed.accumulated || fullContent + (parsed.content || '');
              } else if (parsed.type === 'complete') {
                fullContent = parsed.content || fullContent;
                if (parsed.extractedData && parsed.isComplete) {
                  extractedData = parsed.extractedData;
                  isComplete = true;
                }
              } else if (parsed.type === 'error') {
                throw new Error(parsed.error);
              }
            } catch (e) {
              console.debug('[CampaignIntake] Parse warning:', e);
            }
          }
        }
      }
      
      if (fullContent) {
        store.startSimulatedStreaming(fullContent, () => {
          if (extractedData && isComplete) {
            store.setIntakeData(extractedData);
            store.setIsComplete(true);
          }
        });
      } else {
        store.setIsStreaming(false);
      }
    } catch (error) {
      console.error('[CampaignIntake] Error sending message:', error);
      store.setIsStreaming(false);
      store.stopSimulatedStreaming();
      store.addMessage({ 
        role: 'assistant', 
        content: "I apologize, but I encountered an issue. Could you please try again?" 
      });
    }
  }

  async completeSession(sessionId: string, editedTitle: string): Promise<IntakeData | null> {
    try {
      const token = localStorage.getItem('jwt_token');
      const response = await fetch(
        `${API_BASE}/api/v1/campaign-intake/sessions/${sessionId}/complete`,
        {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${token}`,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({ editedTitle })
        }
      );

      if (!response.ok) {
        throw new Error('Failed to complete session');
      }

      const data = await response.json();
      return data.intakeData;
    } catch (error) {
      console.error('[CampaignIntake] Error completing session:', error);
      return null;
    }
  }

  disconnect() {
    if (this.currentEventSource) {
      this.currentEventSource.close();
      this.currentEventSource = null;
    }
  }
}

export const campaignIntakeService = new CampaignIntakeService();
