import { Lead, Task, SMSMessage, SMSTemplate } from '../types/portal';
import { OrganizationMetrics } from '../types';

const API_BASE_URL = `${import.meta.env.VITE_API_BASE_URL}/api/v1/portal`;

// Get auth headers for API requests
const getAuthHeaders = () => {
  const token = localStorage.getItem('jwt_token');
  
  if (!token) {
    throw new Error('Missing authentication token');
  }

  const headers: Record<string, string> = {
    'Authorization': `Bearer ${token}`,
    'Content-Type': 'application/json'
  };

  // Organization ID is optional for internal staff portal access
  const organizationId = localStorage.getItem('current_organization_id');
  if (organizationId) {
    headers['X-Organization-ID'] = organizationId;
  }

  return headers;
};

// Generic API error handler
const handleApiResponse = async (response: Response) => {
  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    throw new Error(errorData.message || errorData.error || `HTTP ${response.status}: ${response.statusText}`);
  }
  return response.json();
};

// LEADS API
export const leadsApi = {
  // Get all leads with optional filtering
  getLeads: async (params?: {
    search?: string;
    stage?: string;
  }): Promise<{ data: Lead[]; count: number; message: string }> => {
    const searchParams = new URLSearchParams();
    if (params?.search) searchParams.append('search', params.search);
    if (params?.stage) searchParams.append('stage', params.stage);
    
    const response = await fetch(`${API_BASE_URL}/leads?${searchParams}`, {
      headers: getAuthHeaders()
    });
    
    return handleApiResponse(response);
  },

  // Get specific lead by ID
  getLead: async (leadId: string): Promise<Lead> => {
    const response = await fetch(`${API_BASE_URL}/leads/${leadId}`, {
      headers: getAuthHeaders()
    });
    
    const result = await handleApiResponse(response);
    return result.data;
  },

  // Create new lead
  createLead: async (leadData: {
    organizationId: string;
    organizationName: string;
    contactName: string;
    email?: string;
    phone?: string;
    stage?: string;
    priority?: 'low' | 'medium' | 'high' | 'urgent';
    value?: number;
    source?: string;
    notes?: string;
    assignedTo?: string;
  }): Promise<Lead> => {
    const response = await fetch(`${API_BASE_URL}/leads`, {
      method: 'POST',
      headers: getAuthHeaders(),
      body: JSON.stringify(leadData)
    });
    
    const result = await handleApiResponse(response);
    return result.data;
  },

  // Update lead stage
  updateLeadStage: async (leadId: string, stage: string): Promise<Lead> => {
    const response = await fetch(`${API_BASE_URL}/leads/${leadId}/stage`, {
      method: 'PUT',
      headers: getAuthHeaders(),
      body: JSON.stringify({ stage })
    });
    
    const result = await handleApiResponse(response);
    return result.data;
  },

  // Update lead notes
  updateLeadNotes: async (leadId: string, notes: string): Promise<Lead> => {
    const response = await fetch(`${API_BASE_URL}/leads/${leadId}/notes`, {
      method: 'PUT',
      headers: getAuthHeaders(),
      body: JSON.stringify({ notes })
    });
    
    const result = await handleApiResponse(response);
    return result.data;
  }
};

// SMS API
export const smsApi = {
  // Get SMS messages for a lead
  getMessages: async (leadId: string): Promise<{ data: SMSMessage[]; count: number }> => {
    const response = await fetch(`${API_BASE_URL}/leads/${leadId}/sms`, {
      headers: getAuthHeaders()
    });
    
    return handleApiResponse(response);
  },

  // Send SMS message
  sendMessage: async (leadId: string, message: string): Promise<SMSMessage> => {
    const response = await fetch(`${API_BASE_URL}/leads/${leadId}/sms`, {
      method: 'POST',
      headers: getAuthHeaders(),
      body: JSON.stringify({ message })
    });
    
    const result = await handleApiResponse(response);
    return result.data;
  }
};

// TASKS API
export const tasksApi = {
  // Get all tasks with optional filtering
  getTasks: async (params?: {
    status?: 'all' | 'pending' | 'completed';
    dueDateStart?: string;
    dueDateEnd?: string;
    assigneeId?: string;
    leadId?: string;
  }): Promise<{ data: Task[]; message: string }> => {
    const searchParams = new URLSearchParams();
    if (params?.status && params.status !== 'all') searchParams.append('status', params.status);
    if (params?.dueDateStart) searchParams.append('dueDateStart', params.dueDateStart);
    if (params?.dueDateEnd) searchParams.append('dueDateEnd', params.dueDateEnd);
    if (params?.assigneeId) searchParams.append('assigneeId', params.assigneeId);
    if (params?.leadId) searchParams.append('leadId', params.leadId);
    
    const response = await fetch(`${API_BASE_URL}/tasks?${searchParams}`, {
      headers: getAuthHeaders()
    });
    
    return handleApiResponse(response);
  },

  // Create new task
  createTask: async (taskData: {
    title: string;
    description?: string;
    dueDate: string;
    priority: 'low' | 'medium' | 'high';
    type: 'call' | 'email' | 'meeting' | 'follow-up' | 'other';
    leadId?: string;
  }): Promise<Task> => {
    const response = await fetch(`${API_BASE_URL}/tasks`, {
      method: 'POST',
      headers: getAuthHeaders(),
      body: JSON.stringify(taskData)
    });
    
    const result = await handleApiResponse(response);
    return result.data;
  },

  // Update task
  updateTask: async (taskId: string, updates: Partial<Task>): Promise<Task> => {
    const response = await fetch(`${API_BASE_URL}/tasks/${taskId}`, {
      method: 'PUT',
      headers: getAuthHeaders(),
      body: JSON.stringify(updates)
    });
    
    const result = await handleApiResponse(response);
    return result.data;
  },

  // Get specific task by ID
  getTask: async (taskId: string): Promise<Task> => {
    const response = await fetch(`${API_BASE_URL}/tasks/${taskId}`, {
      headers: getAuthHeaders()
    });
    
    const result = await handleApiResponse(response);
    return result.data;
  }
};

// ANALYTICS API
export const analyticsApi = {
  // Get sales funnel data
  getSalesFunnel: async (): Promise<any[]> => {
    const response = await fetch(`${API_BASE_URL}/analytics/sales-funnel`, {
      headers: getAuthHeaders()
    });
    
    const result = await handleApiResponse(response);
    return result.data;
  },

  // Get MRR trend data
  getMrrTrend: async (): Promise<any[]> => {
    const response = await fetch(`${API_BASE_URL}/analytics/mrr-trend`, {
      headers: getAuthHeaders()
    });
    
    const result = await handleApiResponse(response);
    return result.data;
  },

  // Get customer acquisition data
  getCustomerAcquisition: async (): Promise<any[]> => {
    const response = await fetch(`${API_BASE_URL}/analytics/customer-acquisition`, {
      headers: getAuthHeaders()
    });
    
    const result = await handleApiResponse(response);
    return result.data;
  },

  // Get KPIs
  getKpis: async (): Promise<any> => {
    const response = await fetch(`${API_BASE_URL}/analytics/kpis`, {
      headers: getAuthHeaders()
    });
    
    const result = await handleApiResponse(response);
    return result.data;
  }
};

// ORGANIZATIONS API
export const organizationsApi = {
  // Get all organizations for admin view
  getOrganizations: async (): Promise<{ data: OrganizationMetrics[]; count: number }> => {
    const response = await fetch(`${API_BASE_URL}/organizations`, {
      headers: getAuthHeaders()
    });
    
    return handleApiResponse(response);
  },

  // Get detailed metrics for a specific organization
  getOrganizationMetrics: async (orgId: string): Promise<OrganizationMetrics> => {
    const response = await fetch(`${API_BASE_URL}/organizations/${orgId}/metrics`, {
      headers: getAuthHeaders()
    });
    
    const result = await handleApiResponse(response);
    return result.data;
  },

  // Get organization activity timeline
  getOrganizationActivity: async (orgId: string): Promise<{ data: any[]; count: number }> => {
    const response = await fetch(`${API_BASE_URL}/organizations/${orgId}/activity`, {
      headers: getAuthHeaders()
    });
    
    return handleApiResponse(response);
  }
};

// SMS TEMPLATES API
export const smsTemplatesApi = {
  // Get all SMS templates
  getTemplates: async (): Promise<{ data: SMSTemplate[]; count: number }> => {
    const response = await fetch(`${API_BASE_URL}/sms-templates`, {
      headers: getAuthHeaders()
    });
    
    return handleApiResponse(response);
  }
};

// SALESFORCE INTEGRATION API
export const salesforceApi = {
  // Get Salesforce connection status
  getStatus: async (organizationId: string): Promise<{ connected: boolean; instanceUrl?: string; lastSync?: string }> => {
    const token = localStorage.getItem('jwt_token');
    
    const response = await fetch(`/api/v1/salesforce/admin/status?organizationId=${organizationId}`, {
      headers: {
        'Content-Type': 'application/json',
        'Authorization': token ? `Bearer ${token}` : '',
        'X-Organization-ID': organizationId
      }
    });
    
    return handleApiResponse(response);
  },

  // Initiate Salesforce OAuth connection
  connect: async (organizationId: string, config: { clientId: string; clientSecret: string; instanceUrl: string }) => {
    const token = localStorage.getItem('jwt_token');
    
    const response = await fetch('/api/v1/salesforce/admin/connect', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': token ? `Bearer ${token}` : '',
        'X-Organization-ID': organizationId
      },
      body: JSON.stringify({
        organizationId,
        ...config
      })
    });
    
    return handleApiResponse(response);
  },

  // Disconnect Salesforce integration
  disconnect: async (organizationId: string) => {
    const token = localStorage.getItem('jwt_token');
    
    const response = await fetch(`/api/v1/salesforce/admin/disconnect?organizationId=${organizationId}`, {
      method: 'DELETE',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': token ? `Bearer ${token}` : '',
        'X-Organization-ID': organizationId
      }
    });
    
    return handleApiResponse(response);
  },

  // Get per-receptionist Salesforce integrations
  getIntegrations: async (organizationId: string) => {
    const token = localStorage.getItem('jwt_token');
    
    const response = await fetch(`/api/v1/salesforce/admin/integrations?organizationId=${organizationId}`, {
      headers: {
        'Content-Type': 'application/json',
        'Authorization': token ? `Bearer ${token}` : '',
        'X-Organization-ID': organizationId
      }
    });
    
    return handleApiResponse(response);
  },

  // Create or update per-receptionist Salesforce integration
  saveIntegration: async (data: {
    organizationId: string;
    receptionistId: string;
    salesforceObject: string;
    fieldMappings: Record<string, string>;
    isEnabled: boolean;
  }) => {
    const token = localStorage.getItem('jwt_token');
    
    const response = await fetch('/api/v1/salesforce/admin/integrations', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': token ? `Bearer ${token}` : '',
        'X-Organization-ID': data.organizationId
      },
      body: JSON.stringify(data)
    });
    
    return handleApiResponse(response);
  },

  // Delete per-receptionist integration
  deleteIntegration: async (integrationId: string, organizationId: string) => {
    const token = localStorage.getItem('jwt_token');
    
    const response = await fetch(`/api/v1/salesforce/admin/integrations/${integrationId}`, {
      method: 'DELETE',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': token ? `Bearer ${token}` : '',
        'X-Organization-ID': organizationId
      }
    });
    
    return handleApiResponse(response);
  },

  // Get available Salesforce objects
  getObjects: async (organizationId: string) => {
    const token = localStorage.getItem('jwt_token');
    
    const response = await fetch(`/api/v1/salesforce/admin/objects?organizationId=${organizationId}`, {
      headers: {
        'Content-Type': 'application/json',
        'Authorization': token ? `Bearer ${token}` : '',
        'X-Organization-ID': organizationId
      }
    });
    
    return handleApiResponse(response);
  }
};

// VICIDIAL INTEGRATION API
export const vicidialApi = {
  // Get Vicidial integration status
  getStatus: async (organizationId: string): Promise<{
    connected: boolean;
    endpointUrl?: string;
    isActive?: boolean;
    lastWebhookSent?: string;
    lastWebhookStatus?: string;
    lastWebhookError?: string;
  }> => {
    const token = localStorage.getItem('jwt_token');
    
    const response = await fetch(`/api/v1/integrations/vicidial/status?organization_id=${organizationId}`, {
      headers: {
        'Content-Type': 'application/json',
        'Authorization': token ? `Bearer ${token}` : '',
        'X-Organization-ID': organizationId
      }
    });
    
    return handleApiResponse(response);
  },

  // Configure Vicidial integration
  configure: async (organizationId: string, endpointUrl: string) => {
    const token = localStorage.getItem('jwt_token');
    
    const response = await fetch('/api/v1/integrations/vicidial/configure', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': token ? `Bearer ${token}` : '',
        'X-Organization-ID': organizationId
      },
      body: JSON.stringify({
        organization_id: organizationId,
        endpoint_url: endpointUrl
      })
    });
    
    return handleApiResponse(response);
  },

  // Disable Vicidial integration
  disable: async (organizationId: string) => {
    const token = localStorage.getItem('jwt_token');
    
    const response = await fetch(`/api/v1/integrations/vicidial/disable?organization_id=${organizationId}`, {
      method: 'DELETE',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': token ? `Bearer ${token}` : '',
        'X-Organization-ID': organizationId
      }
    });
    
    return handleApiResponse(response);
  },

  // Get webhook delivery logs (for debugging)
  getWebhookLogs: async (organizationId: string, limit = 50) => {
    const token = localStorage.getItem('jwt_token');
    
    const response = await fetch(`/api/v1/integrations/vicidial/webhook-logs?organization_id=${organizationId}&limit=${limit}`, {
      headers: {
        'Content-Type': 'application/json',
        'Authorization': token ? `Bearer ${token}` : '',
        'X-Organization-ID': organizationId
      }
    });
    
    return handleApiResponse(response);
  }
};

// GOHIGHLEVEL INTEGRATION API
export const gohighlevelApi = {
  // Get GoHighLevel integration status
  getStatus: async (organizationId: string): Promise<{
    connected: boolean;
    endpointUrl?: string;
    isActive?: boolean;
    lastWebhookSent?: string;
    lastWebhookStatus?: string;
    lastWebhookError?: string;
  }> => {
    const token = localStorage.getItem('jwt_token');
    
    const response = await fetch(`/api/v1/integrations/gohighlevel/status?organization_id=${organizationId}`, {
      headers: {
        'Content-Type': 'application/json',
        'Authorization': token ? `Bearer ${token}` : '',
        'X-Organization-ID': organizationId
      }
    });
    
    return handleApiResponse(response);
  },

  // Configure GoHighLevel integration
  configure: async (organizationId: string, endpointUrl: string) => {
    const token = localStorage.getItem('jwt_token');
    
    const response = await fetch('/api/v1/integrations/gohighlevel/configure', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': token ? `Bearer ${token}` : '',
        'X-Organization-ID': organizationId
      },
      body: JSON.stringify({
        organization_id: organizationId,
        endpoint_url: endpointUrl
      })
    });
    
    return handleApiResponse(response);
  },

  // Disable GoHighLevel integration
  disable: async (organizationId: string) => {
    const token = localStorage.getItem('jwt_token');
    
    const response = await fetch(`/api/v1/integrations/gohighlevel/disable?organization_id=${organizationId}`, {
      method: 'DELETE',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': token ? `Bearer ${token}` : '',
        'X-Organization-ID': organizationId
      }
    });
    
    return handleApiResponse(response);
  },

  // Get webhook delivery logs (for debugging)
  getWebhookLogs: async (organizationId: string, limit = 50) => {
    const token = localStorage.getItem('jwt_token');
    
    const response = await fetch(`/api/v1/integrations/gohighlevel/webhook-logs?organization_id=${organizationId}&limit=${limit}`, {
      headers: {
        'Content-Type': 'application/json',
        'Authorization': token ? `Bearer ${token}` : '',
        'X-Organization-ID': organizationId
      }
    });
    
    return handleApiResponse(response);
  }
};

// SALESFORCE FIELD MAPPING EXTENSIONS (moved from vicidialApi)
export const salesforceFieldApi = {
  // Get fields for a specific Salesforce object
  getObjectFields: async (organizationId: string, objectType: string) => {
    const token = localStorage.getItem('jwt_token');
    
    const response = await fetch(`/api/v1/salesforce/admin/objects/${objectType}/fields?organizationId=${organizationId}`, {
      headers: {
        'Content-Type': 'application/json',
        'Authorization': token ? `Bearer ${token}` : '',
        'X-Organization-ID': organizationId
      }
    });
    
    return handleApiResponse(response);
  },

  // Get submission history
  getSubmissions: async (organizationId: string, params?: { limit?: number; offset?: number }) => {
    const searchParams = new URLSearchParams({ organizationId });
    if (params?.limit) searchParams.append('limit', params.limit.toString());
    if (params?.offset) searchParams.append('offset', params.offset.toString());
    
    const token = localStorage.getItem('jwt_token');
    
    const response = await fetch(`/api/v1/salesforce/admin/submissions?${searchParams}`, {
      headers: {
        'Content-Type': 'application/json',
        'Authorization': token ? `Bearer ${token}` : '',
        'X-Organization-ID': organizationId
      }
    });
    
    return handleApiResponse(response);
  },

  // Get integration statistics
  getStats: async (organizationId: string) => {
    const token = localStorage.getItem('jwt_token');
    
    const response = await fetch(`/api/v1/salesforce/admin/stats?organizationId=${organizationId}`, {
      headers: {
        'Content-Type': 'application/json',
        'Authorization': token ? `Bearer ${token}` : '',
        'X-Organization-ID': organizationId
      }
    });
    
    return handleApiResponse(response);
  }
};

// CRM Clients API
export const crmClientsApi = {
  // Update a client
  updateClient: async (clientId: string, updates: Record<string, any>): Promise<any> => {
    const response = await fetch(`${API_BASE_URL}/crm/clients/${clientId}`, {
      method: 'PATCH',
      headers: getAuthHeaders(),
      body: JSON.stringify(updates)
    });
    
    const result = await handleApiResponse(response);
    return result.data;
  },

  // Get audit log for a client
  getAuditLog: async (clientId: string): Promise<any[]> => {
    const response = await fetch(`${API_BASE_URL}/crm/clients/${clientId}/audit`, {
      headers: getAuthHeaders()
    });
    
    const result = await handleApiResponse(response);
    return result.data;
  },

  // Get all organizations (for linking dropdown)
  getAllOrganizations: async (search?: string): Promise<any[]> => {
    const searchParams = search ? `?search=${encodeURIComponent(search)}` : '';
    const response = await fetch(`${API_BASE_URL}/crm/organizations${searchParams}`, {
      headers: getAuthHeaders()
    });
    
    const result = await handleApiResponse(response);
    return result.data;
  },

  // Get organization details
  getOrganizationDetails: async (organizationId: string): Promise<any> => {
    const response = await fetch(`${API_BASE_URL}/crm/organizations/${organizationId}`, {
      headers: getAuthHeaders()
    });
    
    const result = await handleApiResponse(response);
    return result.data;
  }
};
