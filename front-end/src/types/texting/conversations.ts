export interface TextingConversation {
  id: string;
  organization_id: string;
  campaign_id?: string;
  lead_contact_id?: string;
  external_phone: string;
  persona?: string;
  status: 'active' | 'interested' | 'not_interested' | 'stopped' | 'dnc';
  classification?: 'INTERESTED' | 'NOT_INTERESTED' | 'STOP' | 'UNKNOWN';
  classification_confidence?: number;
  last_message_at?: string;
  first_message_sent_at?: string;
  metadata?: Record<string, any>;
  originating_call_id?: number;
  created_at: string;
  updated_at: string;
  campaign?: {
    name: string;
  };
  lead?: {
    full_name: string;
    phone_number: string;
  };
}

export interface TextingMessage {
  id: string;
  conversation_id: string;
  direction: 'outbound' | 'inbound' | 'system';
  body: string;
  from_phone?: string;
  to_phone?: string;
  twilio_message_sid?: string;
  delivery_status: 'queued' | 'sending' | 'sent' | 'delivered' | 'failed' | 'undelivered';
  delivery_status_code?: string;
  delivery_status_message?: string;
  delivery_status_updated_at?: string;
  classification?: 'INTERESTED' | 'NOT_INTERESTED' | 'STOP' | 'UNKNOWN' | 'HELP';
  classification_confidence?: number;
  llm_trace?: Record<string, any>;
  error_code?: string;
  error_message?: string;
  queued_at: string;
  sent_at?: string;
  delivered_at?: string;
  created_at: string;
}

export interface SendMessageRequest {
  conversation_id: string;
  body: string;
  priority?: number;
}
