import { useState, useEffect, useCallback } from 'react';
import { Lead, LeadStage, SMSMessage, Task, SMSTemplate } from '../types/portal';
import { leadsApi, smsApi, tasksApi, analyticsApi, smsTemplatesApi, organizationsApi } from '../lib/portalApi';
import { OrganizationMetrics } from '../types';

interface PortalData {
  leads: Lead[];
  tasks: Task[];
  smsTemplates: SMSTemplate[];
  organizations: OrganizationMetrics[];
  loading: {
    leads: boolean;
    tasks: boolean;
    templates: boolean;
    organizations: boolean;
  };
  error: {
    leads: string | null;
    tasks: string | null;
    templates: string | null;
    organizations: string | null;
  };
}

interface SMSData {
  [leadId: string]: {
    messages: SMSMessage[];
    loading: boolean;
    error: string | null;
  };
}

export function usePortalData() {
  const [data, setData] = useState<PortalData>({
    leads: [],
    tasks: [],
    smsTemplates: [],
    organizations: [],
    loading: {
      leads: true,
      tasks: true,
      templates: true,
      organizations: true,
    },
    error: {
      leads: null,
      tasks: null,
      templates: null,
      organizations: null,
    }
  });

  const [smsData, setSmsData] = useState<SMSData>({});
  const [selectedOrgMetrics, setSelectedOrgMetrics] = useState<OrganizationMetrics | null>(null);
  const [orgMetricsLoading, setOrgMetricsLoading] = useState(false);

  // Fetch leads
  const fetchLeads = useCallback(async (params?: { search?: string; stage?: string }) => {
    try {
      setData(prev => ({ ...prev, loading: { ...prev.loading, leads: true }, error: { ...prev.error, leads: null } }));
      const result = await leadsApi.getLeads(params);
      setData(prev => ({ ...prev, leads: result.data, loading: { ...prev.loading, leads: false } }));
    } catch (error) {
      console.error('Error fetching leads:', error);
      setData(prev => ({ 
        ...prev, 
        loading: { ...prev.loading, leads: false },
        error: { ...prev.error, leads: error instanceof Error ? error.message : 'Failed to fetch leads' }
      }));
    }
  }, []);

  // Fetch tasks
  const fetchTasks = useCallback(async (params?: {
    status?: 'all' | 'pending' | 'completed';
    dueDateStart?: string;
    dueDateEnd?: string;
    assigneeId?: string;
    leadId?: string;
  }) => {
    try {
      setData(prev => ({ ...prev, loading: { ...prev.loading, tasks: true }, error: { ...prev.error, tasks: null } }));
      const result = await tasksApi.getTasks(params);
      setData(prev => ({ ...prev, tasks: result.data, loading: { ...prev.loading, tasks: false } }));
    } catch (error) {
      console.error('Error fetching tasks:', error);
      setData(prev => ({ 
        ...prev, 
        loading: { ...prev.loading, tasks: false },
        error: { ...prev.error, tasks: error instanceof Error ? error.message : 'Failed to fetch tasks' }
      }));
    }
  }, []);

  // Fetch SMS templates
  const fetchSmsTemplates = useCallback(async () => {
    try {
      setData(prev => ({ ...prev, loading: { ...prev.loading, templates: true }, error: { ...prev.error, templates: null } }));
      const result = await smsTemplatesApi.getTemplates();
      setData(prev => ({ ...prev, smsTemplates: result.data, loading: { ...prev.loading, templates: false } }));
    } catch (error) {
      console.error('Error fetching SMS templates:', error);
      setData(prev => ({ 
        ...prev, 
        loading: { ...prev.loading, templates: false },
        error: { ...prev.error, templates: error instanceof Error ? error.message : 'Failed to fetch SMS templates' }
      }));
    }
  }, []);

  // Fetch organizations
  const fetchOrganizations = useCallback(async () => {
    try {
      setData(prev => ({ 
        ...prev, 
        loading: { ...prev.loading, organizations: true }, 
        error: { ...prev.error, organizations: null } 
      }));
      
      // Mock data for now - replace with actual API call when ready
      const mockOrganizations: OrganizationMetrics[] = [
        {
          id: '1',
          name: 'Zoom Mortgage',
          organization_type: 'mortgage',
          status: 'active',
          created_at: '2024-01-15T10:00:00Z',
          monthly_recurring_revenue: 15000,
          active_users: 45,
          total_calls_this_month: 1250,
          success_rate: 89.5,
          revenue_growth_rate: 15.3,
          user_growth_rate: 8.7,
          call_volume_growth: 22.1,
          avg_session_duration: 1800,
          feature_adoption_rate: 76.2,
          support_ticket_count: 3,
          nps_score: 8.4,
          system_uptime: 99.8,
          api_response_time: 45,
          error_rate: 0.2,
          last_activity: '2 hours ago',
          recent_features_used: ['Autodialer', 'Call Analytics', 'Lead Management'],
          payment_status: 'current',
          subscription_tier: 'Enterprise',
          contract_value: 180000,
          color: '#6366F1'
        },
        {
          id: '2',
          name: 'Green Valley Dispensary',
          organization_type: 'marijuana_dispensary',
          status: 'active',
          created_at: '2024-02-20T14:30:00Z',
          monthly_recurring_revenue: 8500,
          active_users: 28,
          total_calls_this_month: 780,
          success_rate: 92.1,
          revenue_growth_rate: 28.4,
          user_growth_rate: 12.3,
          call_volume_growth: 18.9,
          avg_session_duration: 1420,
          feature_adoption_rate: 82.6,
          support_ticket_count: 1,
          nps_score: 9.1,
          system_uptime: 99.9,
          api_response_time: 38,
          error_rate: 0.1,
          last_activity: '1 hour ago',
          recent_features_used: ['Loyalty Programs', 'Review Booster', 'Inventory Sync'],
          payment_status: 'current',
          subscription_tier: 'Professional',
          contract_value: 102000,
          color: '#10B981'
        },
        {
          id: '3',
          name: 'TalentFlow Recruiting',
          organization_type: 'hiring',
          status: 'active',
          created_at: '2024-03-10T09:15:00Z',
          monthly_recurring_revenue: 12000,
          active_users: 35,
          total_calls_this_month: 950,
          success_rate: 85.7,
          revenue_growth_rate: 19.8,
          user_growth_rate: 15.2,
          call_volume_growth: 31.4,
          avg_session_duration: 2100,
          feature_adoption_rate: 68.9,
          support_ticket_count: 5,
          nps_score: 7.8,
          system_uptime: 99.7,
          api_response_time: 52,
          error_rate: 0.3,
          last_activity: '30 minutes ago',
          recent_features_used: ['Candidate Screening', 'Interview Scheduling', 'AI Assessment'],
          payment_status: 'current',
          subscription_tier: 'Growth',
          contract_value: 144000,
          color: '#F59E0B'
        },
        {
          id: '4',
          name: 'Prime Lending Solutions',
          organization_type: 'mortgage',
          status: 'active',
          created_at: '2023-11-05T16:45:00Z',
          monthly_recurring_revenue: 22000,
          active_users: 62,
          total_calls_this_month: 1580,
          success_rate: 94.2,
          revenue_growth_rate: 12.1,
          user_growth_rate: 6.8,
          call_volume_growth: 15.7,
          avg_session_duration: 2250,
          feature_adoption_rate: 89.4,
          support_ticket_count: 2,
          nps_score: 9.3,
          system_uptime: 99.9,
          api_response_time: 41,
          error_rate: 0.1,
          last_activity: '15 minutes ago',
          recent_features_used: ['Document Collection', 'Rate Calculator', 'Compliance Checks'],
          payment_status: 'current',
          subscription_tier: 'Enterprise Plus',
          contract_value: 264000,
          color: '#8B5CF6'
        },
        {
          id: '5',
          name: 'Cannabis Connect',
          organization_type: 'marijuana_dispensary',
          status: 'suspended',
          created_at: '2024-01-08T11:20:00Z',
          monthly_recurring_revenue: 0,
          active_users: 0,
          total_calls_this_month: 0,
          success_rate: 87.3,
          revenue_growth_rate: -100,
          user_growth_rate: -100,
          call_volume_growth: -100,
          avg_session_duration: 0,
          feature_adoption_rate: 0,
          support_ticket_count: 8,
          system_uptime: 0,
          api_response_time: 0,
          error_rate: 0,
          last_activity: '2 weeks ago',
          recent_features_used: [],
          payment_status: 'overdue',
          subscription_tier: 'Professional',
          contract_value: 78000,
          color: '#EF4444'
        }
      ];
      
      // Simulate API delay
      await new Promise(resolve => setTimeout(resolve, 800));
      
      setData(prev => ({ 
        ...prev, 
        organizations: mockOrganizations, 
        loading: { ...prev.loading, organizations: false } 
      }));
    } catch (error) {
      console.error('Error fetching organizations:', error);
      setData(prev => ({ 
        ...prev, 
        loading: { ...prev.loading, organizations: false },
        error: { 
          ...prev.error, 
          organizations: error instanceof Error ? error.message : 'Failed to fetch organizations' 
        }
      }));
    }
  }, []);

  // Fetch detailed metrics for a specific organization
  const fetchOrganizationMetrics = useCallback(async (orgId: string) => {
    try {
      setOrgMetricsLoading(true);
      
      // Find organization in the current list
      const org = data.organizations.find(o => o.id === orgId);
      if (org) {
        setSelectedOrgMetrics(org);
      }
      
      // In future, make actual API call:
      // const metrics = await organizationsApi.getOrganizationMetrics(orgId);
      // setSelectedOrgMetrics(metrics);
      
    } catch (error) {
      console.error('Error fetching organization metrics:', error);
    } finally {
      setOrgMetricsLoading(false);
    }
  }, [data.organizations]);

  // Move lead to new stage
  const moveLeadToStage = useCallback(async (leadId: string, newStage: LeadStage) => {
    try {
      const updatedLead = await leadsApi.updateLeadStage(leadId, newStage);
      setData(prev => ({
        ...prev,
        leads: prev.leads.map(lead => 
          lead.id === leadId ? { ...lead, stage: newStage, updatedAt: new Date().toISOString() } : lead
        )
      }));
      return updatedLead;
    } catch (error) {
      console.error('Error updating lead stage:', error);
      throw error;
    }
  }, []);

  // Update lead notes
  const updateLeadNotes = useCallback(async (leadId: string, notes: string) => {
    try {
      const updatedLead = await leadsApi.updateLeadNotes(leadId, notes);
      setData(prev => ({
        ...prev,
        leads: prev.leads.map(lead => 
          lead.id === leadId ? { ...lead, notes, updatedAt: new Date().toISOString() } : lead
        )
      }));
      return updatedLead;
    } catch (error) {
      console.error('Error updating lead notes:', error);
      throw error;
    }
  }, []);

  // Get SMS messages for a lead
  const getSmsMessages = useCallback(async (leadId: string) => {
    try {
      setSmsData(prev => ({ 
        ...prev, 
        [leadId]: { ...prev[leadId], loading: true, error: null, messages: prev[leadId]?.messages || [] }
      }));
      
      const result = await smsApi.getMessages(leadId);
      
      setSmsData(prev => ({ 
        ...prev, 
        [leadId]: { messages: result.data, loading: false, error: null }
      }));
      
      return result.data;
    } catch (error) {
      console.error('Error fetching SMS messages:', error);
      setSmsData(prev => ({ 
        ...prev, 
        [leadId]: { 
          ...prev[leadId], 
          loading: false, 
          error: error instanceof Error ? error.message : 'Failed to fetch messages',
          messages: prev[leadId]?.messages || []
        }
      }));
      throw error;
    }
  }, []);

  // Send SMS message
  const sendSMS = useCallback(async (leadId: string, message: string): Promise<SMSMessage> => {
    try {
      const newMessage = await smsApi.sendMessage(leadId, message);
      
      // Optimistically update local state
      setSmsData(prev => ({
        ...prev,
        [leadId]: {
          ...prev[leadId],
          messages: [...(prev[leadId]?.messages || []), newMessage]
        }
      }));
      
      return newMessage;
    } catch (error) {
      console.error('Error sending SMS:', error);
      throw error;
    }
  }, []);

  // Mark messages as read (handled automatically by backend on fetch)
  const markMessagesAsRead = useCallback((leadId: string) => {
    // This is handled automatically by the backend when fetching messages
    // We just need to reset any unread indicators in the UI
    setSmsData(prev => ({
      ...prev,
      [leadId]: {
        ...prev[leadId],
        // In a real implementation, this would update unread counts
      }
    }));
  }, []);

  // Create new task
  const addTask = useCallback(async (taskData: Omit<Task, 'id' | 'completed'>) => {
    try {
      const newTask = await tasksApi.createTask({
        title: taskData.title,
        description: taskData.description,
        dueDate: taskData.dueDate,
        priority: taskData.priority,
        type: taskData.type,
        leadId: taskData.leadId
      });
      
      setData(prev => ({
        ...prev,
        tasks: [...prev.tasks, newTask]
      }));
      
      return newTask;
    } catch (error) {
      console.error('Error creating task:', error);
      throw error;
    }
  }, []);

  // Complete task
  const completeTask = useCallback(async (taskId: string) => {
    try {
      const updatedTask = await tasksApi.updateTask(taskId, { 
        completed: true,
        status: 'completed'
      });
      
      setData(prev => ({
        ...prev,
        tasks: prev.tasks.map(task =>
          task.id === taskId ? { ...task, completed: true, status: 'completed' } : task
        )
      }));
      
      return updatedTask;
    } catch (error) {
      console.error('Error completing task:', error);
      throw error;
    }
  }, []);

  // Snooze task (move due date to tomorrow)
  const snoozeTask = useCallback(async (taskId: string) => {
    try {
      const tomorrow = new Date();
      tomorrow.setDate(tomorrow.getDate() + 1);
      
      const updatedTask = await tasksApi.updateTask(taskId, { 
        dueDate: tomorrow.toISOString()
      });
      
      setData(prev => ({
        ...prev,
        tasks: prev.tasks.map(task =>
          task.id === taskId ? { ...task, dueDate: tomorrow.toISOString() } : task
        )
      }));
      
      return updatedTask;
    } catch (error) {
      console.error('Error snoozing task:', error);
      throw error;
    }
  }, []);

  // Create new lead
  const createLead = useCallback(async (leadData: Omit<Lead, 'id' | 'createdAt' | 'updatedAt'>) => {
    try {
      const newLead = await leadsApi.createLead(leadData);
      
      // Optimistically update local state
      setData(prev => ({
        ...prev,
        leads: [...prev.leads, newLead]
      }));
      
      return newLead;
    } catch (error) {
      console.error('Error creating lead:', error);
      throw error;
    }
  }, []);

  // Initial data fetch
  useEffect(() => {
    fetchLeads();
    fetchTasks();
    fetchSmsTemplates();
    fetchOrganizations();
  }, [fetchLeads, fetchTasks, fetchSmsTemplates, fetchOrganizations]);

  return {
    // Data
    leads: data.leads,
    tasks: data.tasks,
    smsTemplates: data.smsTemplates,
    organizations: data.organizations,
    smsData,
    selectedOrgMetrics,
    orgMetricsLoading,
    
    // Loading states
    loading: data.loading,
    
    // Error states
    error: data.error,
    
    // Actions
    fetchLeads,
    fetchTasks,
    fetchOrganizations,
    fetchOrganizationMetrics,
    moveLeadToStage,
    updateLeadNotes,
    getSmsMessages,
    sendSMS,
    markMessagesAsRead,
    addTask,
    completeTask,
    snoozeTask,
    createLead
  };
}

// Analytics hook
export function usePortalAnalytics() {
  const [analyticsData, setAnalyticsData] = useState({
    salesFunnel: [],
    mrrTrend: [],
    customerAcquisition: [],
    kpis: null,
    loading: true,
    error: null as string | null
  });

  const fetchAnalytics = useCallback(async () => {
    try {
      setAnalyticsData(prev => ({ ...prev, loading: true, error: null }));
      
      const [salesFunnel, mrrTrend, customerAcquisition, kpis] = await Promise.all([
        analyticsApi.getSalesFunnel(),
        analyticsApi.getMrrTrend(),
        analyticsApi.getCustomerAcquisition(),
        analyticsApi.getKpis()
      ]);
      
      setAnalyticsData({
        salesFunnel,
        mrrTrend,
        customerAcquisition,
        kpis,
        loading: false,
        error: null
      });
    } catch (error) {
      console.error('Error fetching analytics:', error);
      setAnalyticsData(prev => ({
        ...prev,
        loading: false,
        error: error instanceof Error ? error.message : 'Failed to fetch analytics'
      }));
    }
  }, []);

  useEffect(() => {
    fetchAnalytics();
  }, [fetchAnalytics]);

  return {
    ...analyticsData,
    refetch: fetchAnalytics
  };
}