import axios from 'axios';
import { CRMClient, CRMMetrics, CRMFilterOptions, CRMFilters } from '../types/crm';

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'https://lojiq-backend.clearvoice.workers.dev';

// Create axios instance with auth interceptor
const apiClient = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    'Content-Type': 'application/json',
  },
});

// Add auth token to requests
apiClient.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem('authToken');
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => {
    return Promise.reject(error);
  }
);

export const crmApi = {
  /**
   * Get all clients with optional filters
   */
  async getClients(filters?: CRMFilters): Promise<CRMClient[]> {
    const params = new URLSearchParams();
    
    if (filters) {
      if (filters.status) params.append('status', filters.status);
      if (filters.priority) params.append('priority', filters.priority);
      if (filters.action_owner) params.append('action_owner', filters.action_owner);
      if (filters.revenue_status) params.append('revenue_status', filters.revenue_status);
      if (filters.search) params.append('search', filters.search);
      if (filters.sort_by) params.append('sort_by', filters.sort_by);
      if (filters.sort_order) params.append('sort_order', filters.sort_order);
    }

    const response = await apiClient.get(`/api/v1/portal/crm/clients?${params.toString()}`);
    return response.data.data;
  },

  /**
   * Get a single client by ID
   */
  async getClientById(id: string): Promise<CRMClient> {
    const response = await apiClient.get(`/api/v1/portal/crm/clients/${id}`);
    return response.data.data;
  },

  /**
   * Create a new client
   */
  async createClient(clientData: Partial<CRMClient>): Promise<CRMClient> {
    const response = await apiClient.post('/api/v1/portal/crm/clients', clientData);
    return response.data.data;
  },

  /**
   * Update a client
   */
  async updateClient(id: string, updates: Partial<CRMClient>): Promise<CRMClient> {
    const response = await apiClient.patch(`/api/v1/portal/crm/clients/${id}`, updates);
    return response.data.data;
  },

  /**
   * Delete a client
   */
  async deleteClient(id: string): Promise<void> {
    await apiClient.delete(`/api/v1/portal/crm/clients/${id}`);
  },

  /**
   * Get CRM metrics
   */
  async getMetrics(): Promise<CRMMetrics> {
    const response = await apiClient.get('/api/v1/portal/crm/metrics');
    return response.data.data;
  },

  /**
   * Get filter options
   */
  async getFilterOptions(): Promise<CRMFilterOptions> {
    const response = await apiClient.get('/api/v1/portal/crm/filter-options');
    return response.data.data;
  },
};
