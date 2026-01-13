export interface SMSScheduledCampaign {
  id: string;
  organization_id: string;
  name: string;
  description?: string;
  status: 'draft' | 'scheduled' | 'running' | 'paused' | 'completed' | 'cancelled';
  message_template: string;
  use_ai_personalization: boolean;
  ai_context?: string;
  scheduled_start_time?: string;
  timezone: string;
  messaging_service_sid?: string;
  organization_phone?: string;
  total_leads: number;
  leads_sent: number;
  leads_failed: number;
  leads_pending: number;
  send_rate_per_minute: number;
  created_at: string;
  updated_at: string;
  completed_at?: string;
}

export interface SMSScheduledLead {
  id: string;
  campaign_id: string;
  phone_number: string;
  first_name?: string;
  last_name?: string;
  email?: string;
  custom_fields?: Record<string, string>;
  status: 'pending' | 'sent' | 'delivered' | 'failed' | 'undelivered';
  message_sid?: string;
  error_message?: string;
  sent_at?: string;
  created_at: string;
}

export interface CreateSMSScheduledCampaignPayload {
  name: string;
  description?: string;
  message_template: string;
  use_ai_personalization: boolean;
  ai_context?: string;
  scheduled_start_time?: string;
  timezone: string;
  send_rate_per_minute?: number;
  leads: Array<{
    phone_number: string;
    first_name?: string;
    last_name?: string;
    email?: string;
    custom_fields?: Record<string, string>;
  }>;
}

export interface SMSScheduledCampaignStats {
  total_leads: number;
  leads_sent: number;
  leads_pending: number;
  leads_failed: number;
  delivery_rate: number;
  estimated_completion_time?: string;
}
