import { DateRange } from '../types';

// Enhanced response interfaces based on API specification
export interface CallHistoryParams {
  // Pagination
  page?: number;
  pageSize?: number;
  
  // Date Filtering
  startDate?: string;
  endDate?: string;
  dateRange?: DateRange; // For backwards compatibility
  
  // Enhanced Filtering
  agentId?: string;
  campaignId?: string;
  phoneNumber?: string;
  status?: 'completed' | 'failed' | 'busy' | 'no-answer' | 'in-progress' | 'transferred_to_voicemail';
  disposition?: string;
  
  // Data Availability Filters
  hasRecording?: boolean;
  hasTranscript?: boolean;
  
  // Duration Filters
  minDuration?: number;
  maxDuration?: number;
  
  // Search
  searchQuery?: string;
  
  // Sorting
  sortBy?: 'created_at' | 'duration' | 'status' | 'answered_by' | 'to_number';
  sortOrder?: 'asc' | 'desc';
}

export interface CallRecord {
  // Core Call Data
  id: string;
  call_sid: string;
  ultravox_call_id?: string;
  to_number: string;
  duration: number;
  created_at: string;
  ended_at?: string;
  status: string;
  answered_by?: string;
  disposition?: string;
  
  // Enhanced Information
  transfer_info?: {
    status: string;
    transferred_at?: string;
    transferred_to?: string;
    transfer_mode?: string;
    transfer_number?: string;
    transfer_notes?: string;
  };
  
  // Campaign Information
  campaign_info?: {
    id: string;
    name: string;
    status: string;
    attempt_number: number;
    success: boolean;
    confidence: number;
    reasoning: string;
  };
  
  // Lead Information
  lead_info?: {
    id: string;
    name: string;
    phone_number: string;
    email?: string;
  };
  
  // Phone Book Information
  phone_book_info?: {
    name: string;
    phone_number: string;
    department: string;
    search_query: string;
  };
  
  // Data Availability Flags
  data_availability: {
    has_recording: boolean;
    has_transcript: boolean;
    has_phone_book_usage: boolean;
    has_campaign_data: boolean;
    has_lead_data: boolean;
    has_transfer_data: boolean;
  };
  
  // Formatted Data
  formatted_duration: string;
  call_type: 'campaign' | 'ai_agent' | 'transferred' | 'standard';
  call_outcome: 'transferred' | 'campaign_success' | 'conversation' | 'completed' | 'failed' | 'busy' | 'no_answer';
  
  // Raw metadata
  metadata?: any;
}

export interface CallHistoryResponse {
  success: boolean;
  data: {
    calls: CallRecord[];
    pagination: {
      page: number;
      pageSize: number;
      total: number;
      totalPages: number;
    };
    filters_applied?: {
      startDate?: string;
      endDate?: string;
      status?: string;
      disposition?: string;
      hasRecording?: boolean;
      hasTranscript?: boolean;
      searchQuery?: string;
    };
  };
  error?: string;
}

export interface CallStatsResponse {
  success: boolean;
  data: {
    // Current KPI metrics
    total_calls: number;
    total_duration_seconds: number;
    average_duration_seconds: number;
    success_rate_percentage: number;
    
    // Enhanced metrics
    calls_by_status: {
      completed: number;
      failed: number;
      busy: number;
      no_answer: number;
      in_progress: number;
    };
    
    calls_by_outcome: {
      transferred: number;
      campaign_success: number;
      conversation: number;
      voicemail: number;
    };
    
    // Formatted display values
    formatted_total_duration: string;
    formatted_average_duration: string;
    
    // Time period info
    date_range: {
      start: string;
      end: string;
      days: number;
    };
  };
  error?: string;
}

export interface DetailedCallRecord extends CallRecord {
  // Recording Access
  recording_access?: {
    recording_url: string;
    expires_at: string;
  };
  
  // Full Transcript
  full_transcript?: {
    content: string;
    summary?: string;
    source: 'database' | 'ultravox_api';
    length: number;
  };
  
  // Call Timeline/Events
  timeline?: CallEvent[];
}

export interface CallEvent {
  timestamp: string;
  event_type: string;
  description: string;
  metadata?: any;
}

export interface SearchCallsResponse {
  success: boolean;
  data: {
    calls: CallRecord[];
    pagination: {
      page: number;
      pageSize: number;
      total: number;
      totalPages: number;
    };
    search_metadata: {
      query: string;
      total_matches: number;
      search_time_ms: number;
    };
  };
  error?: string;
}

export interface RecordingUrlResponse {
  success: boolean;
  data: {
    recording_url: string;
    expires_at: string;
    call_sid: string;
  };
  error?: string;
}

export interface TranscriptResponse {
  success: boolean;
  data: {
    content: string;
    summary?: string;
    source: 'database' | 'ultravox_api';
    length: number;
    call_sid: string;
  };
  error?: string;
}

class CallHistoryAPI {
  private baseURL: string;
  private getAuthHeaders: () => Record<string, string>;

  constructor() {
    this.baseURL = import.meta.env.VITE_API_BASE_URL || 'https://clearaivoice.com';
    this.getAuthHeaders = () => {
      const token = localStorage.getItem('jwt_token');
      const organizationId = localStorage.getItem('current_organization_id');
      
      if (!token || !organizationId) {
        throw new Error('Missing authentication token or organization ID');
      }

      return {
        'Authorization': `Bearer ${token}`,
        'X-Organization-ID': organizationId,
        'Content-Type': 'application/json',
        'Accept': 'application/json'
      };
    };
  }

  private cleanFilters(filters: Record<string, any>): Record<string, string> {
    const cleaned: Record<string, string> = {};
    Object.keys(filters).forEach(key => {
      if (filters[key] !== undefined && filters[key] !== null && filters[key] !== '') {
        cleaned[key] = filters[key].toString();
      }
    });
    return cleaned;
  }

  async getCallHistory(params: CallHistoryParams = {}): Promise<CallHistoryResponse> {
    try {
      console.log('[CallHistoryAPI] Fetching call history with params:', params);
      
      const queryParams = new URLSearchParams({
        page: (params.page || 1).toString(),
        pageSize: (params.pageSize || 50).toString(),
        sortBy: params.sortBy || 'created_at',
        sortOrder: params.sortOrder || 'desc',
        ...this.cleanFilters(params)
      });
      
      const response = await fetch(
        `${this.baseURL}/api/v1/telephony/call-history?${queryParams}`,
        {
          headers: this.getAuthHeaders()
        }
      );
      
      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        throw new Error(errorData.error || `API Error: ${response.status} - ${response.statusText}`);
      }
      
      const result = await response.json();
      console.log('[CallHistoryAPI] Call history loaded:', result.data?.calls?.length, 'calls');
      
      return result;
    } catch (error) {
      console.error('Call History API Error:', error);
      throw error;
    }
  }

  async getCallStats(params: Partial<CallHistoryParams> = {}): Promise<CallStatsResponse> {
    try {
      const queryParams = new URLSearchParams();
      
      if (params.startDate) queryParams.append('startDate', params.startDate);
      if (params.endDate) queryParams.append('endDate', params.endDate);
      if (params.dateRange) queryParams.append('range', convertDateRangeToApi(params.dateRange));
      
      console.log('[CallHistoryAPI] Fetching call stats with params:', queryParams.toString());
      
      const response = await fetch(
        `${this.baseURL}/api/v1/telephony/call-history/stats?${queryParams}`,
        {
          headers: this.getAuthHeaders()
        }
      );
      
      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        throw new Error(errorData.error || `Stats API Error: ${response.status}`);
      }
      
      const result = await response.json();
      console.log('[CallHistoryAPI] Stats loaded:', result);
      
      return result;
    } catch (error) {
      console.error('Call Stats API Error:', error);
      throw error;
    }
  }

  async getCallDetails(callId: string): Promise<{ success: boolean; data: DetailedCallRecord; error?: string }> {
    try {
      const response = await fetch(
        `${this.baseURL}/api/v1/telephony/call-history/${callId}`,
        {
          headers: this.getAuthHeaders()
        }
      );
      
      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        throw new Error(errorData.error || `Call Details API Error: ${response.status}`);
      }
      
      return response.json();
    } catch (error) {
      console.error('Call Details API Error:', error);
      throw error;
    }
  }

  async searchCalls(query: string, options: Partial<CallHistoryParams> = {}): Promise<SearchCallsResponse> {
    try {
      const queryParams = new URLSearchParams({
        q: query,
        page: (options.page || 1).toString(),
        pageSize: (options.pageSize || 25).toString(),
        exactMatch: (options.exactMatch || false).toString(),
        ...this.cleanFilters(options)
      });
      
      console.log('[CallHistoryAPI] Searching calls:', query, options);
      
      const response = await fetch(
        `${this.baseURL}/api/v1/telephony/call-history/search?${queryParams}`,
        {
          headers: this.getAuthHeaders()
        }
      );
      
      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        throw new Error(errorData.error || `Search API Error: ${response.status}`);
      }
      
      const result = await response.json();
      console.log('[CallHistoryAPI] Search results:', result.data?.calls?.length, 'calls');
      
      return result;
    } catch (error) {
      console.error('Search API Error:', error);
      throw error;
    }
  }

  async getRecordingUrl(callId: string): Promise<RecordingUrlResponse> {
    try {
      const response = await fetch(
        `${this.baseURL}/api/v1/telephony/call-history/${callId}/recording`,
        {
          headers: this.getAuthHeaders()
        }
      );
      
      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        throw new Error(errorData.error || `Recording API Error: ${response.status}`);
      }
      
      return response.json();
    } catch (error) {
      console.error('Recording API Error:', error);
      throw error;
    }
  }

  async getTranscript(callId: string): Promise<TranscriptResponse> {
    try {
      const response = await fetch(
        `${this.baseURL}/api/v1/telephony/call-history/${callId}/transcript`,
        {
          headers: this.getAuthHeaders()
        }
      );
      
      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        throw new Error(errorData.error || `Transcript API Error: ${response.status}`);
      }
      
      return response.json();
    } catch (error) {
      console.error('Transcript API Error:', error);
      throw error;
    }
  }

  async exportCallHistory(options: {
    format?: 'csv' | 'json';
    includeTranscripts?: boolean;
    includeRecordings?: boolean;
    startDate?: string;
    endDate?: string;
  } = {}): Promise<Blob> {
    try {
      const queryParams = new URLSearchParams({
        format: options.format || 'csv',
        includeTranscripts: (options.includeTranscripts || false).toString(),
        includeRecordings: (options.includeRecordings || false).toString(),
        ...this.cleanFilters(options)
      });

      const response = await fetch(
        `${this.baseURL}/api/v1/telephony/call-history/export?${queryParams}`,
        {
          headers: this.getAuthHeaders()
        }
      );

      if (!response.ok) {
        throw new Error(`Export API Error: ${response.status}`);
      }

      return response.blob();
    } catch (error) {
      console.error('Export API Error:', error);
      throw error;
    }
  }

  async getFilterOptions(): Promise<{
    status_options: string[];
    agent_options: Array<{ agent_id: string; agent_name: string }>;
    campaign_options: Array<{ id: string; name: string }>;
  }> {
    try {
      const response = await fetch(
        `${this.baseURL}/api/v1/telephony/call-history/filters/options`,
        {
          headers: this.getAuthHeaders()
        }
      );

      if (!response.ok) {
        throw new Error(`Filter Options API Error: ${response.status}`);
      }

      const result = await response.json();
      return result.data;
    } catch (error) {
      console.error('Filter Options API Error:', error);
      throw error;
    }
  }

  async getAnalyticsSummary(range: string = '30days'): Promise<{
    success: boolean;
    data: {
      summary: any;
      trends: any;
      performance: any;
    };
  }> {
    try {
      const response = await fetch(
        `${this.baseURL}/api/v1/telephony/call-history/analytics/summary?range=${range}`,
        {
          headers: this.getAuthHeaders()
        }
      );

      if (!response.ok) {
        throw new Error(`Analytics API Error: ${response.status}`);
      }

      return response.json();
    } catch (error) {
      console.error('Analytics API Error:', error);
      throw error;
    }
  }
}

// Utility functions
export const convertDateRangeToApi = (dateRange: DateRange | string): { startDate?: string; endDate?: string } => {
  const now = new Date();
  let startDate: Date | undefined;
  let endDate: Date | undefined = now;

  const rangeString = typeof dateRange === 'string' ? dateRange : dateRange;

  switch (rangeString) {
    case 'today':
      startDate = new Date(now);
      startDate.setHours(0, 0, 0, 0);
      break;
    case '7days':
    case '7d':
      startDate = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
      break;
    case '30days':
    case '30d':
      startDate = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
      break;
    case 'ytd':
      startDate = new Date(now.getFullYear(), 0, 1);
      break;
    case '3months':
      startDate = new Date(now.getTime() - 90 * 24 * 60 * 60 * 1000);
      break;
    case '1year':
      startDate = new Date(now.getTime() - 365 * 24 * 60 * 60 * 1000);
      break;
    default:
      // If no valid range, don't set dates (return all data)
      return {};
  }

  return {
    startDate: startDate?.toISOString(),
    endDate: endDate?.toISOString()
  };
};

export const handleApiError = (error: any, fallbackMessage: string = 'An error occurred'): string => {
  console.error('API Error Details:', error);
  
  if (error.response?.status === 401) {
    // Handle unauthorized - redirect to login
    window.location.href = '/login';
    return 'Authentication required';
  }
  
  if (error.response?.status === 403) {
    return 'You do not have permission to access this data';
  }
  
  if (error.response?.status === 404) {
    return 'Requested data not found';
  }

  if (error.response?.status === 429) {
    return 'Too many requests. Please wait a moment and try again.';
  }

  if (error.response?.status >= 500) {
    return 'Server error. Please try again later.';
  }
  
  return error.response?.data?.error || error.message || fallbackMessage;
};

export const formatDuration = (seconds: number): string => {
  if (!seconds || isNaN(seconds)) return '0:00';
  const minutes = Math.floor(seconds / 60);
  const remainingSeconds = seconds % 60;
  return `${minutes}:${remainingSeconds.toString().padStart(2, '0')}`;
};

export const formatPhoneNumber = (phone: string): string => {
  if (!phone) return 'N/A';
  
  // Remove all non-digits
  const cleaned = phone.replace(/\D/g, '');
  
  // Handle different formats
  if (cleaned.length === 11 && cleaned.startsWith('1')) {
    // Remove leading 1 for US numbers
    const number = cleaned.substring(1);
    return `(${number.slice(0, 3)}) ${number.slice(3, 6)}-${number.slice(6)}`;
  } else if (cleaned.length === 10) {
    return `(${cleaned.slice(0, 3)}) ${cleaned.slice(3, 6)}-${cleaned.slice(6)}`;
  }
  
  return phone;
};

export const downloadFile = (blob: Blob, filename: string) => {
  const url = window.URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  window.URL.revokeObjectURL(url);
  document.body.removeChild(link);
};

// Create singleton instance
export const callHistoryAPI = new CallHistoryAPI();

export default callHistoryAPI;