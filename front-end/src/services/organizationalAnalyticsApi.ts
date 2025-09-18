import { useAuth } from '../lib/auth';
import { useOrganization } from '../lib/context';

interface OrganizationAnalyticsDashboard {
  success: boolean;
  data: {
    overview: {
      total_calls: number;
      avg_duration: string;
      active_campaigns: number;
      total_campaigns: number;
      leads_generated: number;
      deals_identified: number;
      conversion_rate: number;
    };
    call_analytics: {
      summary: {
        total_calls: number;
        answered_calls: number;
        successful_calls: number;
        transferred_calls: number;
        success_rate: number;
        transfer_rate: number;
      };
      timing: {
        calls_by_day: Array<{
          date: string;
          total_calls: number;
          successful_calls: number;
        }>;
        calls_by_hour: Array<{
          hour: number;
          total_calls: number;
          successful_calls: number;
        }>;
      };
    };
    agent_efficiency: Array<{
      agent_id: string;
      agent_name: string;
      performance: {
        total_calls: number;
        successful_calls: number;
        avg_duration: number;
        efficiency_score: number;
      };
    }>;
    recommendations?: Array<{
      type: string;
      message: string;
      priority: 'low' | 'medium' | 'high';
    }>;
  };
}

interface CallAnalytics {
  success: boolean;
  data: {
    summary: {
      total_calls: number;
      answered_calls: number;
      successful_calls: number;
      transferred_calls: number;
      success_rate: number;
      transfer_rate: number;
    };
    timing: {
      calls_by_day: Array<{
        date: string;
        total_calls: number;
        successful_calls: number;
      }>;
    };
  };
}

interface AccountHealth {
  success: boolean;
  data: {
    status: 'healthy' | 'warning' | 'critical';
    message: string;
    metrics: {
      uptime_percentage: number;
      error_rate: number;
      response_time_ms: number;
    };
  };
}

class OrganizationalAnalyticsAPI {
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

  async getOrganizationAnalyticsDashboard(range: string = '7days'): Promise<OrganizationAnalyticsDashboard> {
    const organizationId = localStorage.getItem('current_organization_id');
    if (!organizationId) {
      throw new Error('No organization ID found');
    }

    const response = await fetch(
      `${this.baseURL}/api/v1/reporting/organization-analytics-dashboard?range=${range}&organizationId=${organizationId}`,
      {
        headers: this.getAuthHeaders()
      }
    );
    
    if (!response.ok) {
      throw new Error(`Analytics API error: ${response.status} - ${response.statusText}`);
    }
    
    return response.json();
  }

  async getCallAnalytics(range: string = '7days'): Promise<CallAnalytics> {
    const organizationId = localStorage.getItem('current_organization_id');
    if (!organizationId) {
      throw new Error('No organization ID found');
    }

    const response = await fetch(
      `${this.baseURL}/api/v1/reporting/call-analytics?range=${range}&organizationId=${organizationId}`,
      {
        headers: this.getAuthHeaders()
      }
    );
    
    if (!response.ok) {
      throw new Error(`Call Analytics API error: ${response.status}`);
    }
    
    return response.json();
  }

  async getAccountHealth(): Promise<AccountHealth> {
    const organizationId = localStorage.getItem('current_organization_id');
    if (!organizationId) {
      throw new Error('No organization ID found');
    }

    const response = await fetch(
      `${this.baseURL}/api/v1/reporting/account-health?organizationId=${organizationId}`,
      {
        headers: this.getAuthHeaders()
      }
    );
    
    if (!response.ok) {
      throw new Error(`Account Health API error: ${response.status}`);
    }
    
    return response.json();
  }
}

// Data transformation functions
export const mapOverviewToMetricCards = (analyticsData: OrganizationAnalyticsDashboard) => {
  const { overview, agent_efficiency } = analyticsData.data;
  
  return {
    totalCalls: {
      value: overview.total_calls,
      label: 'Total Calls',
      color: 'from-blue-500 to-blue-600',
      icon: 'Phone'
    },
    activeCampaigns: {
      value: overview.active_campaigns,
      label: 'Active Campaigns', 
      color: 'from-emerald-500 to-emerald-600',
      icon: 'Activity'
    },
    avgDuration: {
      value: overview.avg_duration, // Already formatted as "MM:SS"
      label: 'Avg. Duration',
      color: 'from-purple-500 to-purple-600',
      icon: 'Clock'
    },
    aiAgents: {
      value: `${agent_efficiency.filter(a => a.performance.total_calls > 0).length}/${agent_efficiency.length}`,
      label: 'AI Agents',
      color: 'from-amber-500 to-amber-600',
      icon: 'Bot'
    }
  };
};

export const mapCallCompletionChart = (analyticsData: OrganizationAnalyticsDashboard) => {
  const { call_analytics } = analyticsData.data;
  
  return {
    successful: call_analytics.summary.successful_calls,
    failed: call_analytics.summary.total_calls - call_analytics.summary.successful_calls,
    percentage: call_analytics.summary.success_rate,
    chartData: [
      {
        name: 'Successful',
        value: call_analytics.summary.successful_calls,
        color: '#10B981'
      },
      {
        name: 'Failed', 
        value: call_analytics.summary.total_calls - call_analytics.summary.successful_calls,
        color: '#EF4444'
      }
    ]
  };
};

export const mapDailyActivityChart = (analyticsData: OrganizationAnalyticsDashboard) => {
  const { call_analytics } = analyticsData.data;
  
  return call_analytics.timing.calls_by_day.map(day => ({
    date: day.date,
    total_calls: day.total_calls,
    successful_calls: day.successful_calls,
    displayDate: new Date(day.date).toLocaleDateString('en-US', { 
      month: 'short', 
      day: 'numeric' 
    })
  }));
};

// Create singleton instance
export const organizationalAnalyticsAPI = new OrganizationalAnalyticsAPI();