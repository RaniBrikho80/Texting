import { create } from 'zustand';
import { Message, StreamingState, ConnectionStatus, EscalationSummary, ChatSession } from '../types/escalation-chat.types';

interface EscalationChatStore {
  // Core State
  messages: Message[];
  streamingState: StreamingState;
  connectionStatus: ConnectionStatus;
  currentSession: ChatSession | null;
  escalationSummary: EscalationSummary | null;
  
  // UI State
  isInitialized: boolean;
  isFinalized: boolean;
  showChat: boolean;
  
  // Actions
  addMessage: (message: Omit<Message, 'id' | 'timestamp'>) => void;
  updateStreamingState: (state: Partial<StreamingState>) => void;
  setConnectionStatus: (status: Partial<ConnectionStatus>) => void;
  setCurrentSession: (session: ChatSession | null) => void;
  setEscalationSummary: (summary: EscalationSummary | null) => void;
  setIsInitialized: (initialized: boolean) => void;
  setIsFinalized: (finalized: boolean) => void;
  setShowChat: (show: boolean) => void;
  resetStore: () => void;
}

const initialState = {
  messages: [],
  streamingState: { isStreaming: false, content: '', messageId: null },
  connectionStatus: { isConnected: false, isConnecting: false, retryCount: 0 },
  currentSession: null,
  escalationSummary: null,
  isInitialized: false,
  isFinalized: false,
  showChat: false,
};

export const useEscalationChatStore = create<EscalationChatStore>((set, get) => ({
  ...initialState,

  addMessage: (message) => {
    const newMessage: Message = {
      ...message,
      id: `msg_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
      timestamp: new Date()
    };
    set(state => ({ messages: [...state.messages, newMessage] }));
  },

  updateStreamingState: (newState) => {
    set(state => ({
      streamingState: { ...state.streamingState, ...newState }
    }));
  },

  setConnectionStatus: (status) => {
    set(state => ({
      connectionStatus: { ...state.connectionStatus, ...status }
    }));
  },

  setCurrentSession: (session) => set({ currentSession: session }),
  setEscalationSummary: (summary) => set({ escalationSummary: summary }),
  setIsInitialized: (initialized) => set({ isInitialized: initialized }),
  setIsFinalized: (finalized) => set({ isFinalized: finalized }),
  setShowChat: (show) => set({ showChat: show }),

  resetStore: () => set(initialState)
}));