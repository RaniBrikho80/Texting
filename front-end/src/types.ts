export interface BillingManagementProps {
  organization?: Organization;
}

export interface CallParameters {
  To?: string;
  From?: string;
  callerNumber?: string;
  original_caller?: string;
  original_call_sid?: string;
  lead_data?: Lead;
  CallSid?: string;
}

export interface Lead {
  id: number;
  full_name: string;
  phone_number: string;
  created_at: string;
}

export interface Organization {
  id: string;
  name: string;
  industry: string;
  description: string | null;
  organization_type: 'law' | 'mortgage' | 'general' | 'marijuana_dispensary' | 'hiring';
  logo_url?: string;
  video_logo_url?: string;
  status: 'pending_approval' | 'active' | 'rejected' | 'inactive' | 'suspended';
  created_at: string;
  updated_at: string;
  approval_submitted_at?: string;
  approved_at?: string;
  approved_by?: string;
  rejection_reason?: string;
  is_development_org?: boolean;
  is_lojiq_internal?: boolean;
  bypass_payment?: boolean;
  billing_model?: 'subscription' | 'enterprise';
}

export interface User {
  id: string;
  username: string;
  email: string;
  full_name: string;
  system_role: 'agent' | 'org_admin' | 'master_admin' | 'user' | 'admin' | 'developer' | 'beta_tester';
  created_at: string;
  last_login: string | null;
  status: 'active' | 'inactive';
  adminError: string | null;
  role?: {
    id: string;
    name: string;
    display_name?: string;
  } | null;
}

export interface Role {
  id: string;
  name: string;
  display_name?: string;
  description?: string;
  is_template?: boolean;
  is_system_template?: boolean;
  is_default?: boolean;
  organization_id?: string | null;
  permissions?: string[];
  template_slug?: string;
  status?: 'active' | 'inactive' | 'default';
  is_active?: boolean;
  created_at?: string;
  updated_at?: string;
  user_count?: number;
}

interface Permission {
  id: string;
  name: string;
  description: string;
  category: string;
}

interface PermissionCategory {
  id: string;
  name: string;
  description: string;
  permissions?: Permission[];
}

interface OrganizationFeature {
  feature_key: string;
  feature_name: string;
  description: string | null;
}

export interface OrganizationPrompt {
  id: string;
  organization_id: string | null;
  prompt_name: string;
  prompt_content: string;
  agent_type: string | null;
  created_at: string;
  updated_at: string;
}

export interface DID {
  id: string;
  phone_number: string;
  area_code: string;
  type: 'local' | 'toll_free';
  monthly_cost: number;
  status: 'active' | 'inactive';
  created_at: string;
  organization_id: string;
}

export interface BillingBalance {
  current_balance: number;
  currency: string;
  credit_limit?: number;
  last_updated: string;
  low_balance_threshold?: number;
  is_low_balance?: boolean;
}

export interface BillingTransaction {
  id: string;
  type: 'subscription' | 'account_balance' | 'overage' | 'refund';
  amount: number;
  description: string;
  created_at: string;
  balance_after?: number;
  status: 'completed' | 'pending' | 'failed';
  invoice_url?: string;
}

export interface AvailableNumber {
  phoneNumber: string;
  areaCode: string;
  numberType: 'local' | 'toll_free';
  friendlyName: string;
  city?: string;
  region?: string;
  country?: string;
  pricing?: {
    currency: string;
    setupCost: number;
    monthlyCost: number;
  };
  capabilities?: {
    voice: boolean;
    sms: boolean;
    mms: boolean;
  };
  metadata?: {
    lata?: string;
    latitude?: string;
    longitude?: string;
    rateCenter?: string;
  };
}

export interface CoverageAnalysis {
  total_area_codes: number;
  covered_area_codes: number;
  coverage_percentage: number;
  missing_area_codes: string[];
  suggested_purchases: AvailableNumber[];
}

interface BillingPeriod {
  id: string;
  start_date: string;
  end_date: string;
  is_current?: boolean;
  name?: string;
  description?: string;
}

interface BillingPeriod {
  id: string;
  start_date: string;
  end_date: string;
  is_current?: boolean;
}
interface CallBasedCosts {
  currentPeriod: string;
  totalCostCents: number;
  totalCostDollars: number;
  totalMinutes: number;
  totalCalls: number;
  callTypes: {
    connectedCalls: {
      count: number;
      totalMinutes: number;
      totalCostCents: number;
      totalCostDollars: number;
    };
    voicemailCalls: {
      count: number;
      totalMinutes: number;
      totalCostCents: number;
      totalCostDollars: number;
    };
    otherCalls: {
      count: number;
      totalMinutes: number;
      totalCostCents: number;
      totalCostDollars: number;
    };
  };
  pricing: {
    connectedCalls: {
      pricePerMinute: number;
      pricePerMinuteCents: number;
      description: string;
      minimumBilling: string;
    };
    voicemailCalls: {
      pricePerMinute: number;
      pricePerMinuteCents: number;
      description: string;
      minimumBilling: string;
    };
    currency: string;
  };
  lastUpdated: string;
}

interface CallBasedPricing {
  connectedCalls: {
    pricePerMinute: number;
    pricePerMinuteCents: number;
    description: string;
    minimumBilling: string;
  };
  voicemailCalls: {
    pricePerMinute: number;
    pricePerMinuteCents: number;
    description: string;
    minimumBilling: string;
  };
  currency: string;
}

export interface ScheduledCall {
  scheduler_id: string;
  lead_name: string;
  lead_phone: string;
  lead_email?: string;
  notes?: string;
  scheduled_utc: string;
  timezone?: string;
  purpose_of_call: string;
  refined_purpose_of_call?: string;
  ai_success_prediction?: number;
  ai_conversation_insights?: any;
  status: ScheduledCallStatus;
  organization_id: string;
  created_at?: string;
  updated_at?: string;
}

type ScheduledCallPurpose = 
  | 'MORTGAGE_APPLICATION'
  | 'RATE_UPDATE'
  | 'DOCUMENT_COLLECTION'
  | 'LOAN_STATUS'
  | 'CUSTOM_FOLLOWUP';

type ScheduledCallStatus =
  | 'scheduled'
  | 'completed'
  | 'failed'
  | 'cancelled'
  | 'in_progress';

export type AppointmentStatus =
  | 'pending'
  | 'confirmed'
  | 'completed'
  | 'cancelled'
  | 'no_show'
  | 'rescheduled';

export type AppointmentSource =
  | 'inbound_receptionist'
  | 'outbound_ai_callback'
  | 'manual';

export type AppointmentFulfillmentMode =
  | 'ai_auto_call'
  | 'human_manual'
  | 'human_live_transfer';

export interface Appointment {
  id: string;
  organization_id: string;
  source: AppointmentSource;
  fulfillment_mode: AppointmentFulfillmentMode;
  ai_scheduler_id?: string;
  receptionist_config_id?: string;
  campaign_id?: string;
  source_call_id?: string;
  appointment_datetime: string;
  duration_minutes: number;
  timezone?: string;
  contact_name: string;
  contact_phone?: string;
  contact_email?: string;
  purpose?: string;
  notes?: string;
  transfer_to_name?: string;
  transfer_to_phone?: string;
  status: AppointmentStatus;
  calendar_sync_status?: string;
  external_calendar_event_id?: string;
  created_by?: string;
  created_at?: string;
  updated_at?: string;
}

const callPurposeLabels: Record<ScheduledCallPurpose, string> = {
  MORTGAGE_APPLICATION: 'Mortgage Application Follow-Up',
  RATE_UPDATE: 'Rate Updates',
  DOCUMENT_COLLECTION: 'Document Collection',
  LOAN_STATUS: 'Loan Status Check',
  CUSTOM_FOLLOWUP: 'Custom Follow-Up'
};

const callStatusColors: Record<ScheduledCallStatus, string> = {
  scheduled: 'bg-blue-100 text-blue-800',
  completed: 'bg-green-100 text-green-800',
  failed: 'bg-red-100 text-red-800',
  cancelled: 'bg-gray-100 text-gray-800',
  in_progress: 'bg-amber-100 text-amber-800'
};

// Add the missing DIALING_RATE constant
const DIALING_RATE = {
  MIN: 0.016666666666666666, // 1 call per minute
  MAX: 3 // 3 calls per second
};

// Add the DialingRate type
type DialingRate = {
  value: number;
  formatted: string;
};

export type DateRange = 'today' | '7days' | '30days' | 'ytd' | 'last_campaign';

export interface Campaign {
  id: string;
  name: string;
  status: 'active' | 'paused' | 'completed' | 'draft';
  created_at: string;
}

// Add missing types used in AutodialerPanel
interface AutodialerStatus {
  isActive: boolean;
  activeCalls: number;
  queueLength: number;
  successRate: number;
  estimatedCompletion: string;
  currentRate: number;
}

export interface ActiveCall {
  callSid: string;
  phoneNumber: string;
  leadName: string;
  status: CallStatus;
  startTime: string;
  duration: number;
  durationSeconds?: number; // Optional: for backward compatibility, same as duration
  animationClass?: string;
}

export type CallStatus = 'queued' | 'ringing' | 'in-progress' | 'completed' | 'failed' | 'unknown';

export const statusDisplayMap: Record<CallStatus, string> = {
  'queued': 'Queued',
  'ringing': 'Ringing',
  'in-progress': 'In Progress',
  'completed': 'Completed',
  'failed': 'Failed',
  'unknown': 'Unknown'
};

export const statusColorMap: Record<CallStatus, string> = {
  'queued': 'bg-blue-100 text-blue-800',
  'ringing': 'bg-yellow-100 text-yellow-800',
  'in-progress': 'bg-green-100 text-green-800',
  'completed': 'bg-purple-100 text-purple-800',
  'failed': 'bg-red-100 text-red-800',
  'unknown': 'bg-gray-100 text-gray-800'
};

// Dashboard-specific types
export interface KpiData {
  todayCalls: number;
  todayCallsTrend: number;
  answerRate: number;
  answerRateTrend: number;
  avgHandleTime: number; // in seconds
  avgHandleTimeTrend: number;
  missedCalls: number;
  missedCallsTrend: number;
}

export interface QueueStatusData {
  waiting: number;
  longestWait: number; // in seconds
  agentsAvailable: number;
  totalAgents: number;
}

export interface ScheduleItem {
  id: string;
  type: 'callback' | 'meeting';
  title: string;
  leadName: string;
  time: string;
  priority: 'high' | 'medium' | 'low';
}

export interface LeadSummary {
  id: string;
  name: string;
  source: string;
  status: 'new' | 'contacted' | 'qualified' | 'converted' | 'lost';
  addedAt: string;
}

export interface NotificationItem {
  id: string;
  type: 'system' | 'qa' | 'alert';
  severity: 'info' | 'warning' | 'error' | 'success';
  title: string;
  message: string;
  timestamp: string;
  read: boolean;
  dismissible: boolean;
}

export interface QualityMetricData {
  csat: Array<{ date: string; value: number }>;
  firstCallResolution: Array<{ date: string; value: number }>;
  transfersPerCall: Array<{ date: string; value: number }>;
}


export interface DashboardCardProps {
  title: string;
  subtitle?: string;
  className?: string;
  loading?: boolean;
  error?: string | null;
  onRefresh?: () => void;
  onViewDetails?: () => void;
  onConfigure?: () => void;
  children: React.ReactNode;
}

interface CampaignStats {
  aiVerifiedSuccess: number;
  aiVerifiedFailed: number;
  total_calls: number;
  leads_contacted: number;
  success_rate: number;
  active_calls: number;
  completion_percentage: number;
  leads_remaining: number;
}

type DocumentRequestStatus = 'active' | 'completed' | 'pending' | 'failed';

interface DocumentRequest {
  id: string;
  borrowerName: string;
  phoneNumber: string;
  email: string;
  loanNumber?: string;
  documents: RequestedDocument[];
  status: DocumentRequestStatus;
  aiIntensity: 'gentle' | 'persistent' | 'highly_persistent';
  createdAt: string;
  updatedAt: string;
  timeline: DocumentRequestEvent[];
  uploadUrl?: string;
}

interface RequestedDocument {
  id: string;
  name: string;
  description: string;
  status: 'pending' | 'received' | 'rejected';
  receivedAt?: string;
  fileUrl?: string;
}

interface DocumentRequestEvent {
  id: string;
  type: 'call' | 'sms' | 'email' | 'upload' | 'status_change';
  timestamp: string;
  description: string;
  details?: {
    duration?: number;
    transcript?: string;
    documentId?: string;
    status?: string;
  };
}

interface PotentialDeal {
  id: string;
  timestamp: string;
  leadName: string;
  phoneNumber: string;
  duration: number;
  aiConfidence: number;
  transcript: string[];
  ultravox_call_id?: string;
  status: 'pending' | 'contacted' | 'not_interested' | 'assigned';
  snaggedBy?: string;
}

// Reporting Types
export interface ReportingSummary {
  transfers: {
    total: number;
    successful: number;
    failed: number;
    queue_length: number;
    avg_time_sec: number;
  };
  potential_deals: {
    total_created: number;
    total_converted: number;
    conversion_rate: number;
  };
  talk_time: {
    total_today_sec: number;
    avg_call_sec: number;
  };
  document_collection: {
    total_requests: number;
    successful_requests: number;
    failed_requests: number;
  };
  ai_agents: {
    total_agents: number;
    active_agents: number;
    available_agents: number;
  };
  autodialer: {
    isActive: boolean;
    total_leads_in_queue: number;
    active_calls_count: number;
  };
  leads: {
    total_leads: number;
    pending_leads: number;
    completed_leads: number;
  };
  errors: {
    total_errors: number;
    critical_errors: number;
  };
  missing_area_codes: string[];
}

export interface CampaignPerformance {
  id: string;
  name: string;
  status: string;
  created_at: string;
  leads_count: number;
  calls_made: number;
  successful_calls: number;
  cost_per_call: number;
  conversion_rate: number;
}

export interface OrganizationMetrics {
  id: string;
  name: string;
  organization_type: string;
  status: 'active' | 'suspended' | 'pending_setup';
  created_at: string;
  
  // Key Performance Metrics
  monthly_recurring_revenue: number;
  active_users: number;
  total_calls_this_month: number;
  success_rate: number;
  
  // Growth Metrics
  revenue_growth_rate: number;
  user_growth_rate: number;
  aiVerifiedSuccess: number;
  aiVerifiedFailed: number;
  call_volume_growth: number;
  
  // Engagement Metrics
  avg_session_duration: number;
  feature_adoption_rate: number;
  support_ticket_count: number;
  nps_score?: number;
  
  // Technical Metrics
  system_uptime: number;
  api_response_time: number;
  error_rate: number;
  
  // Recent Activity
  last_activity: string;
  recent_features_used: string[];
  
  // Financial Health
  payment_status: 'current' | 'overdue' | 'suspended';
  subscription_tier: string;
  contract_value: number;
  
  // Visualization Properties
  position?: { x: number; y: number; z: number };
  color?: string;
  size?: number;
}

interface OrganizationGalaxyView {
  organizations: OrganizationMetrics[];
  selectedOrganization: OrganizationMetrics | null;
  viewMode: 'galaxy' | 'detail';
  cameraPosition: { x: number; y: number; z: number };
}

interface CampaignDataResponse {
  success: boolean;
  campaigns: CampaignPerformance[];
}

interface BillingServiceUsage {
  service_type: string;
  quantity: number;
  unit_cost: number;
  total_cost: number;
}

export interface BillingSummaryResponse {
  success: boolean;
  summary: {
    total_cost: number;
    by_service_type: {
      ultravox_calls: number;
      twilio_calls: number;
      did_costs: number;
    };
    usage_breakdown: BillingServiceUsage[];
    billing_period: {
      start_date: string;
      end_date: string;
      status: string;
    };
  };
}

export interface MeteringStatsResponse {
  total_calls: number;
  active_calls: number;
  total_minutes: number;
  error_rate: number;
  system_load: number;
  api_latency_ms: number;
}

export interface HealthStatusResponse {
  status: 'healthy' | 'degraded' | 'critical';
  components: {
    api: {
      status: 'healthy' | 'degraded' | 'critical';
      latency_ms: number;
    };
    database: {
      status: 'healthy' | 'degraded' | 'critical';
      connection_pool: number;
    };
    voice_service: {
      status: 'healthy' | 'degraded' | 'critical';
      failure_rate: number;
    };
  };
  incidents: {
    id: string;
    title: string;
    severity: 'low' | 'medium' | 'high' | 'critical';
    created_at: string;
    resolved: boolean;
  }[];
}

export interface DailyCallData {
  date: string;
  calls: number;
  successful_calls: number;
}

export interface AreaCodeCoverage {
  area_code: string;
  state: string;
  covered: boolean;
  call_volume: number;
}

interface CreateReceptionistData {
  name: string;
  voiceId: string;
  prompt: string;
  greetingVariations: string[];
  transferSettings: {
    transferTimeout: number;
    voicemailEnabled: boolean;
  };
  businessHours: {
    [key: string]: {
      open?: string;
      close?: string;
      closed: boolean;
    };
  };
  useIndustryDefaults: boolean;
  phoneBookSummary?: { totalEntries: number; categories: number } | null;
  phoneBookData?: { totalEntries: number; categories: number; entries: any[] } | null;
}