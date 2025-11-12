export interface DripCampaign {
  id: string;
  organization_id: string;
  name: string;
  description?: string;
  industry_persona: string;
  persona_config: Record<string, any>;
  entry_point: 'standalone' | 'voice_followup';
  linked_campaign_id?: string;
  status: 'draft' | 'pending_approval' | 'approved' | 'active' | 'paused' | 'completed' | 'rejected';
  approval_status_reason?: string;
  approved_by?: string;
  approved_at?: string;
  rejected_by?: string;
  rejected_at?: string;
  rejection_reason?: string;
  messaging_service_sid?: string;
  estimated_monthly_volume?: number;
  created_by?: string;
  created_at: string;
  updated_at: string;
}

export interface DripStep {
  id: string;
  drip_campaign_id: string;
  step_order: number;
  message_template: string;
  delay_minutes: number;
  send_only_if_no_reply: boolean;
  created_at: string;
}

export interface DripEnrollment {
  id: string;
  drip_campaign_id: string;
  conversation_id: string;
  current_step_id?: string;
  next_step_id?: string;
  next_fire_at?: string;
  status: 'scheduled' | 'active' | 'completed' | 'stopped' | 'failed';
  stop_reason?: 'user_replied' | 'dnc_added' | 'campaign_paused' | 'completed_sequence' | 'error';
  enrolled_at: string;
  completed_at?: string;
}

export interface CreateDripCampaignRequest {
  name: string;
  description?: string;
  industry_persona: string;
  persona_config?: Record<string, any>;
  entry_point: 'standalone' | 'voice_followup';
  linked_campaign_id?: string;
  estimated_monthly_volume?: number;
  steps: Array<{
    message_template: string;
    delay_minutes: number;
    send_only_if_no_reply: boolean;
  }>;
}

export interface DripCampaignWithSteps extends DripCampaign {
  steps: DripStep[];
  enrollment_count?: number;
  active_enrollment_count?: number;
}
