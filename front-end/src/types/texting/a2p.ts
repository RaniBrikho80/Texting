export interface A2PRegistration {
  id: string;
  organization_id: string;
  
  // Trust Hub
  trust_hub_business_name?: string;
  customer_profile_sid?: string;
  a2p_trust_product_sid?: string;
  trust_hub_brand_status?: 'pending' | 'in-review' | 'twilio-approved' | 'twilio-rejected' | 'failed';
  trust_hub_brand_failure_reason?: string;
  trust_hub_ein?: string;
  trust_hub_website?: string;
  trust_hub_vertical?: string;
  trust_hub_brand_type?: 'standard' | 'low_volume' | 'sole_proprietor';
  
  // Brand Registration
  brand_registration_sid?: string;
  
  // Campaign
  campaign_sid?: string;
  campaign_status?: 'pending' | 'verified' | 'failed' | 'suspended';
  campaign_use_case?: string;
  campaign_description?: string;
  campaign_sample_messages?: string[];
  campaign_opt_in_method?: string;
  campaign_help_message?: string;
  campaign_stop_message?: string;
  campaign_failure_reason?: string;
  
  // Messaging Service
  messaging_service_sid?: string;
  messaging_service_name?: string;
  
  // Limits
  throughput_messages_per_second?: number;
  throughput_daily_limit?: number;
  
  // Status
  overall_status: 'not_started' | 'brand_submitted' | 'brand_approved' | 'campaign_submitted' | 'campaign_approved' | 'active' | 'needs_changes' | 'suspended' | 'failed';
  texting_enabled: boolean;
  last_polled_at?: string;
  submitted_at?: string;
  approved_at?: string;
  
  created_at: string;
  updated_at: string;
}

export interface A2PRegistrationRequest {
  business_name: string;
  ein: string;
  website: string;
  vertical: string;
  brand_type: 'standard' | 'low_volume' | 'sole_proprietor';
  
  use_case: string;
  description: string;
  sample_messages: string[];
  opt_in_method: string;
  help_message?: string;
  stop_message?: string;
}
