export interface IntakeMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: Date;
  animated?: boolean;
}

export interface ExtractedInfo {
  campaignPurpose: string;
  targetAudience: string;
  industry: string;
  agentGoals: string;
  talkingPoints: string[];
  tone: string;
  complianceNotes: string;
}

export interface IntakeData {
  complete: boolean;
  suggestedTitle: string;
  agentName?: string;
  summary: string;
  extractedInfo: ExtractedInfo;
}

export interface IntakeSession {
  id: string;
  status: 'active' | 'completed' | 'abandoned';
  messages: IntakeMessage[];
  extractedData: IntakeData | null;
}

export interface StreamingState {
  isStreaming: boolean;
  content: string;
  messageId: string | null;
}

export interface ConnectionStatus {
  isConnected: boolean;
  isConnecting: boolean;
  error: string | null;
}
