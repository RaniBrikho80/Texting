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
  DNCListResponse,
} from '../../types/texting/dnc';

const TEXTING_BASE_URL = '/api/v1/texting';

export const textingApi = {
  dripCampaigns: {
    list: async (): Promise<DripCampaignWithSteps[]> => {
      const response = await axios.get(`${TEXTING_BASE_URL}/drip-campaigns`);
      return response.data.campaigns || response.data;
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
        await axios.post(`${TEXTING_BASE_URL}/drip-campaigns/enrollments/${enrollmentId}/stop`);
      },
    },
  },

  conversations: {
    list: async (params?: { status?: string; campaign_id?: string; limit?: number; offset?: number }): Promise<TextingConversation[]> => {
      const response = await axios.get(`${TEXTING_BASE_URL}/conversations`, { params });
      return response.data.conversations || response.data;
    },
    
    listAll: async (params?: { status?: string; campaign_id?: string }): Promise<TextingConversation[]> => {
      const batchSize = 100;
      let offset = 0;
      let allConversations: TextingConversation[] = [];
      let hasMore = true;

      while (hasMore) {
        const response = await axios.get(`${TEXTING_BASE_URL}/conversations`, {
          params: { ...params, limit: batchSize, offset }
        });
        const batch = response.data.conversations || response.data;
        
        if (batch.length > 0) {
          allConversations = allConversations.concat(batch);
          offset += batchSize;
          
          // If we got fewer than batchSize, we've reached the end
          if (batch.length < batchSize) {
            hasMore = false;
          }
        } else {
          hasMore = false;
        }
      }

      return allConversations;
    },

    get: async (id: string): Promise<TextingConversation> => {
      const response = await axios.get(`${TEXTING_BASE_URL}/conversations/${id}`);
      return response.data.conversation || response.data;
    },

    messages: {
      list: async (conversationId: string): Promise<TextingMessage[]> => {
        const response = await axios.get(`${TEXTING_BASE_URL}/conversations/${conversationId}/messages`);
        return response.data.messages || response.data;
      },

      send: async (data: SendMessageRequest): Promise<TextingMessage> => {
        const response = await axios.post(`${TEXTING_BASE_URL}/messages/send`, data);
        return response.data;
      },
    },
  },

  a2p: {
    registerBusiness: async (data: {
      businessName: string;
      ein: string;
      address: string;
      city: string;
      state: string;
      postalCode: string;
      country: string;
      website: string;
      vertical: string;
      brandType?: string;
      email?: string;
      phoneNumber?: string;
      representativeFirstName: string;
      representativeLastName: string;
      representativeEmail: string;
      representativePhone: string;
      representativeJobTitle: string;
    }): Promise<any> => {
      const response = await axios.post(`${TEXTING_BASE_URL}/a2p/register`, data);
      return response.data;
    },

    submitCampaign: async (data: {
      useCase: string;
      description: string;
      sampleMessages: string[];
      optInMethod?: string;
      optInKeywords?: string[];
      optOutKeywords?: string[];
      helpKeywords?: string[];
      helpMessage?: string;
      stopMessage?: string;
    }): Promise<any> => {
      const response = await axios.post(`${TEXTING_BASE_URL}/a2p/campaign`, data);
      return response.data;
    },

    getStatus: async (): Promise<any> => {
      const response = await axios.get(`${TEXTING_BASE_URL}/a2p/status`);
      return response.data;
    },

    poll: async (): Promise<any> => {
      const response = await axios.post(`${TEXTING_BASE_URL}/a2p/poll`);
      return response.data;
    },

    getTimeline: async (): Promise<any> => {
      const response = await axios.get(`${TEXTING_BASE_URL}/a2p/timeline`);
      return response.data;
    },

    resubmit: async (): Promise<any> => {
      const response = await axios.post(`${TEXTING_BASE_URL}/a2p/resubmit`);
      return response.data;
    },

    detectExistingProfile: async (): Promise<{
      success: boolean;
      hasExistingCustomerProfile: boolean;
      hasExistingA2pTrustProduct: boolean;
      customerProfile: { sid: string; status: string; friendlyName: string } | null;
      a2pTrustProduct: { sid: string; status: string; friendlyName: string } | null;
      canSkipBusinessInfo: boolean;
      error?: string;
    }> => {
      const response = await axios.get(`${TEXTING_BASE_URL}/a2p/detect-existing-profile`);
      return response.data;
    },

    createA2pTrustProduct: async (): Promise<{
      success: boolean;
      a2pTrustProductSid?: string;
      status?: string;
      message?: string;
      error?: string;
    }> => {
      const response = await axios.post(`${TEXTING_BASE_URL}/a2p/create-trust-product`);
      return response.data;
    },
  },

  dnc: {
    list: async (params?: { limit?: number; offset?: number; search?: string }): Promise<DNCListResponse> => {
      const response = await axios.get(`${TEXTING_BASE_URL}/dnc`, { params });
      return response.data;
    },

    add: async (conversationId: string, data: { reason?: string }): Promise<void> => {
      await axios.post(`${TEXTING_BASE_URL}/conversations/${conversationId}/dnc`, data);
    },

    remove: async (phoneNumber: string): Promise<void> => {
      await axios.delete(`${TEXTING_BASE_URL}/dnc/${encodeURIComponent(phoneNumber)}`);
    },
  },

  scheduledCampaigns: {
    list: async (): Promise<any[]> => {
      const response = await axios.get(`${TEXTING_BASE_URL}/scheduled-campaigns`);
      return response.data.campaigns || response.data || [];
    },

    get: async (id: string): Promise<any> => {
      const response = await axios.get(`${TEXTING_BASE_URL}/scheduled-campaigns/${id}`);
      return response.data;
    },

    create: async (data: {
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
        source_lead_id?: string;
      }>;
    }): Promise<any> => {
      const response = await axios.post(`${TEXTING_BASE_URL}/scheduled-campaigns`, data);
      return response.data;
    },

    update: async (id: string, data: any): Promise<any> => {
      const response = await axios.put(`${TEXTING_BASE_URL}/scheduled-campaigns/${id}`, data);
      return response.data;
    },

    delete: async (id: string): Promise<void> => {
      await axios.delete(`${TEXTING_BASE_URL}/scheduled-campaigns/${id}`);
    },

    start: async (id: string): Promise<any> => {
      const response = await axios.post(`${TEXTING_BASE_URL}/scheduled-campaigns/${id}/start`);
      return response.data;
    },

    pause: async (id: string): Promise<any> => {
      const response = await axios.post(`${TEXTING_BASE_URL}/scheduled-campaigns/${id}/pause`);
      return response.data;
    },

    getStats: async (id: string): Promise<any> => {
      const response = await axios.get(`${TEXTING_BASE_URL}/scheduled-campaigns/${id}/stats`);
      return response.data;
    },

    listVoiceCampaigns: async (): Promise<Array<{
      id: string;
      name: string;
      status: string;
      created_at: string;
      lead_count: number;
    }>> => {
      const response = await axios.get(`${TEXTING_BASE_URL}/scheduled-campaigns/import/voice-campaigns`);
      return response.data.campaigns || [];
    },

    getVoiceCampaignLeads: async (voiceCampaignId: string): Promise<{
      campaign: { id: string; name: string };
      leads: Array<{
        source_lead_id: string;
        phone_number: string;
        first_name?: string;
        last_name?: string;
        email?: string;
      }>;
    }> => {
      const response = await axios.get(`${TEXTING_BASE_URL}/scheduled-campaigns/import/voice-campaigns/${voiceCampaignId}/leads`);
      return response.data;
    },
  },

  analytics: {
    get: async (params?: { start_date?: string; end_date?: string; campaign_id?: string; campaign_type?: string }): Promise<any> => {
      const response = await axios.get(`${TEXTING_BASE_URL}/analytics`, { params });
      return response.data;
    },

    getSummary: async (params?: { start_date?: string; end_date?: string }): Promise<any> => {
      const response = await axios.get(`${TEXTING_BASE_URL}/analytics/summary`, { params });
      return response.data;
    },

    getTrends: async (params?: { start_date?: string; end_date?: string; days?: number }): Promise<any> => {
      const response = await axios.get(`${TEXTING_BASE_URL}/analytics/trends`, { params });
      return response.data;
    },

    getConversationStats: async (): Promise<any> => {
      const response = await axios.get(`${TEXTING_BASE_URL}/analytics/conversations`);
      return response.data;
    },
  },

  dispatch: {
    getDashboard: async (): Promise<any> => {
      const response = await axios.get(`${TEXTING_BASE_URL}/dispatch/dashboard`);
      return response.data;
    },

    getConfigs: async (): Promise<any[]> => {
      const response = await axios.get(`${TEXTING_BASE_URL}/dispatch/configs`);
      return response.data;
    },

    getConfig: async (id: string): Promise<any> => {
      const response = await axios.get(`${TEXTING_BASE_URL}/dispatch/configs/${id}`);
      return response.data;
    },

    createConfig: async (data: any): Promise<any> => {
      const response = await axios.post(`${TEXTING_BASE_URL}/dispatch/configs`, data);
      return response.data;
    },

    updateConfig: async (id: string, data: any): Promise<any> => {
      const response = await axios.patch(`${TEXTING_BASE_URL}/dispatch/configs/${id}`, data);
      return response.data;
    },

    pauseConfig: async (id: string, reason?: string): Promise<any> => {
      const response = await axios.post(`${TEXTING_BASE_URL}/dispatch/configs/${id}/pause`, { reason });
      return response.data;
    },

    resumeConfig: async (id: string): Promise<any> => {
      const response = await axios.post(`${TEXTING_BASE_URL}/dispatch/configs/${id}/resume`);
      return response.data;
    },

    getQueueStats: async (configId?: string): Promise<any> => {
      const response = await axios.get(`${TEXTING_BASE_URL}/dispatch/queue/stats`, {
        params: configId ? { configId } : undefined
      });
      return response.data;
    },

    getQueueMessages: async (configId?: string, limit?: number): Promise<any[]> => {
      const response = await axios.get(`${TEXTING_BASE_URL}/dispatch/queue/messages`, {
        params: { configId, limit }
      });
      return response.data;
    },

    getDIDUtilization: async (): Promise<any[]> => {
      const response = await axios.get(`${TEXTING_BASE_URL}/dispatch/dids/utilization`);
      return response.data;
    },

    calculateDIDRequirements: async (messagesPerHour: number, providerLimits?: any): Promise<any> => {
      const response = await axios.post(`${TEXTING_BASE_URL}/dispatch/dids/calculate`, {
        messagesPerHour,
        providerLimits
      });
      return response.data;
    },

    getActivityHeatmap: async (days?: number): Promise<any[]> => {
      const response = await axios.get(`${TEXTING_BASE_URL}/dispatch/activity/heatmap`, {
        params: { days }
      });
      return response.data;
    },
  },
};
