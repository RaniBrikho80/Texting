import axios from './axiosConfig';

export interface CallHistoryRecord {
  id: string;
  ultravox_call_id: string | null;
  call_sid: string | null;
  created_at: string;
  duration: number;
  to_number: string;
  from_number: string | null;
  status: string;
  answered_by: string | null;
  transfer_status: string | null;
  disposition: string | null;
  campaign_success: boolean | null;
  campaign_confidence: number | null;
  recording_url: string | null;
  recording_duration: number | null;
  has_transcript: boolean;
  agent_id: string | null;
  agent_name: string | null;
  campaign_id: string | null;
  campaign_name: string | null;
}

export interface CallDetails extends CallHistoryRecord {
  transcript: string | null;
  call_metadata: Record<string, any>;
}

export interface CallHistoryResponse {
  success: boolean;
  data: {
    calls: CallHistoryRecord[];
    pagination: {
      page: number;
      pageSize: number;
      total: number;
      totalPages: number;
    };
    filters: Record<string, any>;
  };
}

export interface CallDetailsResponse {
  success: boolean;
  data: CallDetails;
}

export interface CallHistoryFilters {
  page?: number;
  pageSize?: number;
  startDate?: string;
  endDate?: string;
  agentId?: string;
  campaignId?: string;
  phoneNumber?: string;
  status?: string;
  disposition?: string;
  hasRecording?: boolean;
  hasTranscript?: boolean;
  minDuration?: number;
  maxDuration?: number;
  searchQuery?: string;
  sortBy?: 'created_at' | 'duration' | 'status' | 'answered_by';
  sortOrder?: 'asc' | 'desc';
}

class CallHistoryApi {
  private baseUrl = '/api/telephony/call-history';

  async getCallHistory(
    organizationId: string,
    filters: CallHistoryFilters = {}
  ): Promise<CallHistoryResponse> {
    const token = localStorage.getItem('jwt_token');
    
    const params = new URLSearchParams();
    Object.entries(filters).forEach(([key, value]) => {
      if (value !== undefined && value !== null) {
        params.append(key, String(value));
      }
    });

    const response = await axios.get<CallHistoryResponse>(this.baseUrl, {
      params,
      headers: {
        Authorization: `Bearer ${token}`,
        'X-Organization-ID': organizationId,
      },
    });

    return response.data;
  }

  async getCallDetails(
    organizationId: string,
    callId: string
  ): Promise<CallDetailsResponse> {
    const token = localStorage.getItem('jwt_token');

    const response = await axios.get<CallDetailsResponse>(
      `${this.baseUrl}/${callId}`,
      {
        headers: {
          Authorization: `Bearer ${token}`,
          'X-Organization-ID': organizationId,
        },
      }
    );

    return response.data;
  }

  async getRecordingUrl(
    organizationId: string,
    callId: string
  ): Promise<{ success: boolean; data: { url: string; expiresIn: number } }> {
    const token = localStorage.getItem('jwt_token');

    const response = await axios.get(
      `${this.baseUrl}/${callId}/recording`,
      {
        headers: {
          Authorization: `Bearer ${token}`,
          'X-Organization-ID': organizationId,
        },
      }
    );

    return response.data;
  }

  formatPhoneNumber(phone: string | null): string {
    if (!phone) return 'N/A';

    if (phone.startsWith('+1')) {
      const number = phone.substring(2);
      return `(${number.slice(0, 3)}) ${number.slice(3, 6)}-${number.slice(6)}`;
    }

    const cleaned = phone.replace(/\D/g, '');
    if (cleaned.length === 10) {
      return `(${cleaned.slice(0, 3)}) ${cleaned.slice(3, 6)}-${cleaned.slice(6)}`;
    }

    return phone;
  }

  formatDuration(seconds: number | null): string {
    if (!seconds) return '0s';
    
    const minutes = Math.floor(seconds / 60);
    const remainingSeconds = seconds % 60;
    
    if (minutes > 0) {
      return `${minutes}m ${remainingSeconds}s`;
    }
    return `${remainingSeconds}s`;
  }

  formatDateTime(dateString: string): string {
    const date = new Date(dateString);
    return new Intl.DateTimeFormat('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
    }).format(date);
  }
}

export const callHistoryApi = new CallHistoryApi();
