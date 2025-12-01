import { create } from 'zustand';
import { 
  IntakeMessage, 
  IntakeData, 
  IntakeSession, 
  StreamingState, 
  ConnectionStatus 
} from '../types/campaign-intake.types';

interface CampaignIntakeStore {
  messages: IntakeMessage[];
  streamingState: StreamingState;
  connectionStatus: ConnectionStatus;
  currentSession: IntakeSession | null;
  intakeData: IntakeData | null;
  isComplete: boolean;
  editedTitle: string;
  simulatedStreamingActive: boolean;
  simulatedStreamingTimer: number | null;

  addMessage: (message: Omit<IntakeMessage, 'id' | 'timestamp'>) => void;
  updateStreamingContent: (content: string) => void;
  setIsStreaming: (isStreaming: boolean) => void;
  finalizeStreamingMessage: () => void;
  startSimulatedStreaming: (fullContent: string, onComplete?: () => void) => void;
  stopSimulatedStreaming: () => void;
  setCurrentSession: (session: IntakeSession | null) => void;
  setIntakeData: (data: IntakeData | null) => void;
  setIsComplete: (complete: boolean) => void;
  setEditedTitle: (title: string) => void;
  setConnectionStatus: (status: Partial<ConnectionStatus>) => void;
  resetStore: () => void;
}

const initialState = {
  messages: [],
  streamingState: { isStreaming: false, content: '', messageId: null },
  connectionStatus: { isConnected: false, isConnecting: false, error: null },
  currentSession: null,
  intakeData: null,
  isComplete: false,
  editedTitle: '',
  simulatedStreamingActive: false,
  simulatedStreamingTimer: null as number | null,
};

export const useCampaignIntakeStore = create<CampaignIntakeStore>((set, get) => ({
  ...initialState,

  addMessage: (message) => {
    const newMessage: IntakeMessage = {
      ...message,
      id: `msg_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
      timestamp: new Date()
    };
    set(state => ({ messages: [...state.messages, newMessage] }));
  },

  updateStreamingContent: (content) => {
    set(state => ({
      streamingState: { ...state.streamingState, content, isStreaming: true }
    }));
  },

  setIsStreaming: (isStreaming) => {
    set(state => ({
      streamingState: { ...state.streamingState, isStreaming }
    }));
  },

  finalizeStreamingMessage: () => {
    const { streamingState, messages, simulatedStreamingTimer } = get();
    
    if (simulatedStreamingTimer) {
      clearInterval(simulatedStreamingTimer);
    }
    
    if (streamingState.content) {
      const cleanContent = streamingState.content.replace(/```json[\s\S]*?```/g, '').trim();
      
      const newMessage: IntakeMessage = {
        id: `msg_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
        role: 'assistant',
        content: cleanContent || streamingState.content,
        timestamp: new Date(),
        animated: false
      };
      set({
        messages: [...messages, newMessage],
        streamingState: { isStreaming: false, content: '', messageId: null },
        simulatedStreamingActive: false,
        simulatedStreamingTimer: null
      });
    }
  },

  startSimulatedStreaming: (fullContent: string, onComplete?: () => void) => {
    const { simulatedStreamingTimer } = get();
    
    if (simulatedStreamingTimer) {
      clearInterval(simulatedStreamingTimer);
    }
    
    const cleanContent = fullContent.replace(/```json[\s\S]*?```/g, '').trim();
    let currentIndex = 0;
    const charsPerTick = 3;
    const tickInterval = 15;
    
    set({ 
      simulatedStreamingActive: true,
      streamingState: { isStreaming: true, content: '', messageId: null }
    });
    
    const timer = window.setInterval(() => {
      const { simulatedStreamingActive } = get();
      
      if (!simulatedStreamingActive) {
        clearInterval(timer);
        return;
      }
      
      currentIndex += charsPerTick;
      const displayContent = cleanContent.slice(0, currentIndex);
      
      set(state => ({
        streamingState: { ...state.streamingState, content: displayContent, isStreaming: true }
      }));
      
      if (currentIndex >= cleanContent.length) {
        clearInterval(timer);
        set({ 
          simulatedStreamingActive: false, 
          simulatedStreamingTimer: null 
        });
        
        const { messages } = get();
        const newMessage: IntakeMessage = {
          id: `msg_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
          role: 'assistant',
          content: cleanContent,
          timestamp: new Date(),
          animated: false
        };
        set({
          messages: [...messages, newMessage],
          streamingState: { isStreaming: false, content: '', messageId: null }
        });
        
        onComplete?.();
      }
    }, tickInterval);
    
    set({ simulatedStreamingTimer: timer });
  },
  
  stopSimulatedStreaming: () => {
    const { simulatedStreamingTimer } = get();
    if (simulatedStreamingTimer) {
      clearInterval(simulatedStreamingTimer);
    }
    set({ 
      simulatedStreamingActive: false, 
      simulatedStreamingTimer: null,
      streamingState: { isStreaming: false, content: '', messageId: null }
    });
  },

  setCurrentSession: (session) => set({ currentSession: session }),
  
  setIntakeData: (data) => set({ 
    intakeData: data,
    editedTitle: data?.suggestedTitle || ''
  }),
  
  setIsComplete: (complete) => set({ isComplete: complete }),
  
  setEditedTitle: (title) => set({ editedTitle: title }),
  
  setConnectionStatus: (status) => {
    set(state => ({
      connectionStatus: { ...state.connectionStatus, ...status }
    }));
  },

  resetStore: () => set(initialState)
}));
