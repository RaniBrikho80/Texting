import axios from '../../lib/axiosConfig';
import type {
  DripCampaign,
  DripCampaignWithSteps,
  CreateDripCampaignRequest,
  DripEnrollment,
} from '../../types/texting/drip-campaigns';
import type {
  TextingConversation,
  TextingMessage,
  SendMessageRequest,
} from '../../types/texting/conversations';
import type {
  A2PRegistration,
  A2PRegistrationRequest,
} from '../../types/texting/a2p';

const TEXTING_BASE_URL = '/api/texting';

export const textingApi = {
  dripCampaigns: {
    list: async (): Promise<DripCampaignWithSteps[]> => {
      const response = await axios.get(`${TEXTING_BASE_URL}/drip-campaigns`);
      return response.data;
    },

    get: async (id: string): Promise<DripCampaignWithSteps> => {
      const response = await axios.get(`${TEXTING_BASE_URL}/drip-campaigns/${id}`);
      return response.data;
    },

    create: async (data: CreateDripCampaignRequest): Promise<DripCampaign> => {
      const response = await axios.post(`${TEXTING_BASE_URL}/drip-campaigns`, data);
      return response.data;
    },

    update: async (id: string, data: Partial<CreateDripCampaignRequest>): Promise<DripCampaign> => {
      const response = await axios.put(`${TEXTING_BASE_URL}/drip-campaigns/${id}`, data);
      return response.data;
    },

    delete: async (id: string): Promise<void> => {
      await axios.delete(`${TEXTING_BASE_URL}/drip-campaigns/${id}`);
    },

    activate: async (id: string): Promise<DripCampaign> => {
      const response = await axios.post(`${TEXTING_BASE_URL}/drip-campaigns/${id}/activate`);
      return response.data;
    },

    pause: async (id: string): Promise<DripCampaign> => {
      const response = await axios.post(`${TEXTING_BASE_URL}/drip-campaigns/${id}/pause`);
      return response.data;
    },

    submitForApproval: async (id: string): Promise<DripCampaign> => {
      const response = await axios.post(`${TEXTING_BASE_URL}/drip-campaigns/${id}/submit-for-approval`);
      return response.data;
    },

    enrollments: {
      list: async (campaignId: string): Promise<DripEnrollment[]> => {
        const response = await axios.get(`${TEXTING_BASE_URL}/drip-campaigns/${campaignId}/enrollments`);
        return response.data;
      },

      create: async (campaignId: string, conversationId: string): Promise<DripEnrollment> => {
        const response = await axios.post(`${TEXTING_BASE_URL}/drip-campaigns/${campaignId}/enroll`, {
          conversation_id: conversationId,
        });
        return response.data;
      },

      stop: async (enrollmentId: string): Promise<void> => {
        await axios.post(`${TEXTING_BASE_URL}/drip-enrollments/${enrollmentId}/stop`);
      },
    },
  },

  conversations: {
    list: async (params?: { status?: string; campaign_id?: string }): Promise<TextingConversation[]> => {
      const response = await axios.get(`${TEXTING_BASE_URL}/conversations`, { params });
      return response.data;
    },

    get: async (id: string): Promise<TextingConversation> => {
      const response = await axios.get(`${TEXTING_BASE_URL}/conversations/${id}`);
      return response.data;
    },

    messages: {
      list: async (conversationId: string): Promise<TextingMessage[]> => {
        const response = await axios.get(`${TEXTING_BASE_URL}/conversations/${conversationId}/messages`);
        return response.data;
      },

      send: async (data: SendMessageRequest): Promise<TextingMessage> => {
        const response = await axios.post(`${TEXTING_BASE_URL}/messages/send`, data);
        return response.data;
      },
    },
  },

  a2p: {
    get: async (): Promise<A2PRegistration | null> => {
      try {
        const response = await axios.get(`${TEXTING_BASE_URL}/a2p/registration`);
        return response.data;
      } catch (error: any) {
        if (error.response?.status === 404) {
          return null;
        }
        throw error;
      }
    },

    register: async (data: A2PRegistrationRequest): Promise<A2PRegistration> => {
      const response = await axios.post(`${TEXTING_BASE_URL}/a2p/register`, data);
      return response.data;
    },

    pollStatus: async (): Promise<A2PRegistration> => {
      const response = await axios.post(`${TEXTING_BASE_URL}/a2p/poll-status`);
      return response.data;
    },
  },
};
