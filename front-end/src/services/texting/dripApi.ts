import axios from '../../lib/axiosConfig';
import type { DripCampaign, DripCampaignWithSteps } from '../../types/texting/drip-campaigns';

const TEXTING_BASE_URL = '/api/v1/texting';

export const dripApi = {
  fetchPendingDripCampaigns: async (): Promise<DripCampaignWithSteps[]> => {
    const response = await axios.get(`${TEXTING_BASE_URL}/drip-campaigns`, {
      params: { status: 'pending_approval' }
    });
    return response.data.campaigns || response.data;
  },

  fetchDripCampaignDetails: async (id: string): Promise<DripCampaignWithSteps> => {
    const response = await axios.get(`${TEXTING_BASE_URL}/drip-campaigns/${id}`, {
      params: { includeSteps: true }
    });
    return response.data;
  },

  approveDripCampaign: async (id: string): Promise<DripCampaign> => {
    const response = await axios.post(`${TEXTING_BASE_URL}/drip-campaigns/${id}/approve`);
    return response.data;
  },

  rejectDripCampaign: async (id: string, reason: string): Promise<DripCampaign> => {
    const response = await axios.post(`${TEXTING_BASE_URL}/drip-campaigns/${id}/reject`, {
      reason
    });
    return response.data;
  }
};
