export interface Message {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: Date;
  animated?: boolean;
}

export interface StreamingState {
  isStreaming: boolean;
  content: string;
  messageId: string | null;
}

export interface ConnectionStatus {
  isConnected: boolean;
  isConnecting: boolean;
  error?: string;
  retryCount: number;
}

export interface EscalationScenario {
  scenario: string;
  trigger_indicators: string[];
  urgency_level: number;
  reasoning: string;
}

export interface EscalationSummary {
  business_context: string;
  total_scenarios: number;
  scenarios: EscalationScenario[];
  overall_guidance: string;
  receptionist_guidance: string;
  generated_at: string;
}

export interface ChatSession {
  id: string;
  title: string;
  created_at: string;
  updated_at: string;
}

export interface ApiResponse<T = any> {
  success: boolean;
  data?: T;
  error?: string;
  message?: string;
}