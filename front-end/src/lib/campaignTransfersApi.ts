import axios from './axiosConfig';

export interface CampaignTransferRecord {
  id: string;
  call_sid: string;
  call_id: string | null;
  from_phone: string;
  to_phone: string;
  agent_id: string | null;
  transfer_timestamp: string;
  transfer_status: 'initiated' | 'completed' | 'failed';
  transfer_notes: string | null;
  transfer_mode: 'agent' | 'phone';
  transfer_number: string | null;
  disposition: string | null;
  organization_id: string;
  lead_id: string | null;
  transfer_duration: number | null;
  transfer_ended_at: string | null;
  created_at: string;
  // Enriched fields from call
  call_duration: number | null;
  call_status: string | null;
  call_summary: string | null;
  call_transcript: string | null;
  call_recording_url: string | null;
  ultravox_call_id: string | null;
  campaign_name: string | null;
  lead_name: string | null;
  lead_phone: string | null;
}

export interface TransferDetails extends CampaignTransferRecord {
  call_details: {
    summary: string | null;
    transcript: string | null;
    recording_url: string | null;
    [key: string]: any;
  } | null;
}

export interface CampaignTransfersResponse {
  success: boolean;
  data: {
    transfers: CampaignTransferRecord[];
    pagination: {
      page: number;
      pageSize: number;
      total: number;
      totalPages: number;
    };
  };
}

export interface TransferDetailsResponse {
  success: boolean;
  data: TransferDetails;
}

export interface TransferStatsResponse {
  success: boolean;
  data: {
    total: number;
    completed: number;
    failed: number;
    initiated: number;
  };
}

export interface CampaignTransfersFilters {
  page?: number;
  pageSize?: number;
  startDate?: string;
  endDate?: string;
  transferStatus?: 'initiated' | 'completed' | 'failed';
  transferMode?: 'agent' | 'phone';
  sortBy?: 'transfer_timestamp' | 'transfer_status' | 'transfer_duration';
  sortOrder?: 'asc' | 'desc';
}

class CampaignTransfersApi {
  /**
   * Get all transfers for a specific campaign
   */
  async getCampaignTransfers(
    organizationId: string,
    campaignId: string,
    filters: CampaignTransfersFilters = {}
  ): Promise<CampaignTransfersResponse> {
    const params = new URLSearchParams();
    Object.entries(filters).forEach(([key, value]) => {
      if (value !== undefined && value !== null) {
        params.append(key, String(value));
      }
    });

    const response = await axios.get<CampaignTransfersResponse>(
      `/api/v1/campaigns/${campaignId}/transfers`,
      {
        params,
        headers: {
          'X-Organization-ID': organizationId,
        },
      }
    );

    return response.data;
  }

  /**
   * Get details for a specific transfer
   */
  async getTransferDetails(
    organizationId: string,
    campaignId: string,
    transferId: string
  ): Promise<TransferDetailsResponse> {
    const response = await axios.get<TransferDetailsResponse>(
      `/api/v1/campaigns/${campaignId}/transfers/${transferId}`,
      {
        headers: {
          'X-Organization-ID': organizationId,
        },
      }
    );

    return response.data;
  }

  /**
   * Get signed recording URL for a transfer's call
   */
  async getRecordingUrl(
    organizationId: string,
    campaignId: string,
    transferId: string
  ): Promise<{ success: boolean; recording_url: string; expires_at: string }> {
    const response = await axios.get(
      `/api/v1/campaigns/${campaignId}/transfers/${transferId}/recording`,
      {
        headers: {
          'X-Organization-ID': organizationId,
        },
      }
    );

    return response.data;
  }

  /**
   * Get transfer statistics for a campaign
   */
  async getTransferStats(
    organizationId: string,
    campaignId: string
  ): Promise<TransferStatsResponse> {
    const response = await axios.get<TransferStatsResponse>(
      `/api/v1/campaigns/${campaignId}/transfers/stats`,
      {
        headers: {
          'X-Organization-ID': organizationId,
        },
      }
    );

    return response.data;
  }
}

export const campaignTransfersApi = new CampaignTransfersApi();
