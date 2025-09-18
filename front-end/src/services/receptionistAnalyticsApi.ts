import { useAuth } from '../lib/auth';
import { useOrganization } from '../lib/context';

// Enhanced response interfaces based on API specification
export interface ReceptionistDashboardResponse {
  success: boolean;
  data: {
    agent_details: {
      agent_id: string;
      agent_name: string;
      agent_type: string;
      phone_number: string;
      receptionist_config: {
        id: string;
        business_name: string;
        business_hours: Record<string, any>;
        voice_id: string;
        formality_level: number;
        emergency_keywords: string[];
      };
    };
    overview: {
      total_calls: number;
      success_rate: number;
      avg_duration: string;
      transfer_rate: number;
      efficiency_score: number;
      utilization_percentage: number;
      calls_per_day: number;
      total_talk_time: string;
    };
    call_analytics: {
      summary: {
        total_calls: number;
        answered_calls: number;
        successful_calls: number;
        transferred_calls: number;
        answer_rate: number;
        success_rate: number;
        transfer_rate: number;
      };
      timing: {
        avg_duration_seconds: number;
        median_duration_seconds: number;
        calls_by_hour: Array<{ hour: number; calls: number; success_rate: number }>;
        calls_by_day: Array<{ date: string; total_calls: number; successful_calls: number }>;
        peak_hours: number[];
      };
      quality: {
        dispositions: Record<string, number>;
        avg_campaign_confidence: number;
        quality_score: number;
      };
      trends: {
        daily_trend: number;
        success_rate_trend: number;
        duration_trend: number;
      };
    };
    performance_metrics: {
      agent_id: string;
      agent_name: string;
      performance: {
        total_calls: number;
        successful_calls: number;
        transferred_calls: number;
        success_rate: number;
        transfer_rate: number;
        avg_duration: number;
        calls_per_day: number;
      };
      efficiency_score: number;
      utilization: number;
      quality_indicators: {
        disposition_breakdown: Record<string, number>;
        peak_performance_hours: number[];
        call_duration_distribution: {
          short_calls: number;
          medium_calls: number;
          long_calls: number;
          short_percentage: number;
          medium_percentage: number;
          long_percentage: number;
        };
      };
      trends: {
        daily_call_trend: number;
        success_rate_trend: number;
        efficiency_trend: number;
      };
    };
    utilization_data: {
      total_call_minutes: number;
      business_days_in_period: number;
      utilization_percentage: number;
      avg_minutes_per_day: number;
      busiest_day: {
        date: string;
        total_calls: number;
        day_of_week: string;
      };
      call_distribution: {
        morning: { calls: number; percentage: number };
        afternoon: { calls: number; percentage: number };
        evening: { calls: number; percentage: number };
        night: { calls: number; percentage: number };
      };
      availability_score: number;
    };
    phone_number_analytics: {
      phone_number: string;
      performance: {
        total_calls: number;
        successful_calls: number;
        success_rate: number;
        total_duration_minutes: number;
        avg_call_duration: number;
        calls_per_day: number;
      };
      cost_analysis: {
        monthly_cost: number;
        cost_per_call: number;
        cost_per_minute: number;
        efficiency_rating: string;
        total_minutes_used: number;
      };
      usage_patterns: {
        hourly_distribution: Array<{ hour: number; calls: number }>;
        daily_distribution: Array<{ date: string; calls: number }>;
        peak_usage_times: number[];
      };
    };
    receptionist_metrics: {
      voicemail_handling: {
        total_voicemails: number;
        processed_voicemails: number;
        processing_rate: number;
        avg_response_time: number;
      };
      transfer_performance: {
        total_transfers: number;
        successful_transfers: number;
        transfer_success_rate: number;
        avg_transfer_time: number;
      };
      receptionist_specific_score: number;
    };
    phone_book_analytics: {
      total_entries: number;
      total_usage: number;
      transfer_success_rate: number;
      most_used_entries: Array<{
        name: string;
        phone_number: string;
        usage_count: number;
        success_rate: number;
      }>;
      usage_frequency: number;
      phone_book_health_score: number;
    };
    configuration_health: {
      score: number;
      issues: string[];
      configuration_completeness: number;
      recommendations: string[];
    };
    business_integration: {
      business_alignment: {
        has_business_hours: boolean;
        has_after_hours_handling: boolean;
        emergency_handling_configured: boolean;
      };
      operational_efficiency: {
        calls_within_business_hours: number;
        after_hours_call_handling: number;
        emergency_response_readiness: boolean;
      };
      integration_score: number;
    };
    recommendations: Array<{
      type: string;
      priority: 'low' | 'medium' | 'high';
      title: string;
      description: string;
      action_items: string[];
      potential_impact: string;
    }>;
    generated_at: string;
    range: string;
  };
  error?: string;
  debug?: string;
}

// Additional interfaces for comprehensive analytics
export interface AgentAnalyticsResponse {
  success: boolean;
  data: {
    agent_id: string;
    agent_name: string;
    performance: {
      total_calls: number;
      successful_calls: number;
      avg_duration: number;
      success_rate: number;
    };
    trends: {
      daily_call_trend: number;
      success_rate_trend: number;
    };
  };
  error?: string;
}

export interface CallAnalyticsResponse {
  success: boolean;
  data: {
    summary: {
      total_calls: number;
      answered_calls: number;
      successful_calls: number;
      transferred_calls: number;
      answer_rate: number;
      success_rate: number;
      transfer_rate: number;
    };
    timing: {
      avg_duration_seconds: number;
      median_duration_seconds: number;
      calls_by_hour: Array<{ hour: number; calls: number; success_rate: number }>;
      calls_by_day: Array<{ date: string; total_calls: number; successful_calls: number }>;
      peak_hours: number[];
    };
    quality: {
      dispositions: Record<string, number>;
      avg_campaign_confidence: number;
      quality_score: number;
    };
    trends: {
      daily_trend: number;
      success_rate_trend: number;
      duration_trend: number;
    };
  };
  error?: string;
}

class ReceptionistAnalyticsAPI {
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

  async getReceptionistDashboard(agentId: string, range: string = '7days'): Promise<ReceptionistDashboardResponse> {
    try {
      const organizationId = localStorage.getItem('current_organization_id');
      if (!organizationId) {
        throw new Error('No organization ID found');
      }

      console.log('[ReceptionistAnalyticsAPI] Fetching dashboard for agent:', agentId, 'range:', range);
      
      const response = await fetch(
        `${this.baseURL}/api/v1/reporting/receptionist/${agentId}/dashboard?range=${range}&organizationId=${organizationId}`,
        {
          headers: this.getAuthHeaders()
        }
      );
      
      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        throw new Error(errorData.error || `API Error: ${response.status} - ${response.statusText}`);
      }
      
      const result = await response.json();
      console.log('[ReceptionistAnalyticsAPI] Dashboard data received:', result);
      
      return result;
    } catch (error) {
      console.error('Receptionist Dashboard API Error:', error);
      throw error;
    }
  }

  async getAgentAnalytics(agentId: string, range: string = '7days'): Promise<AgentAnalyticsResponse> {
    try {
      const organizationId = localStorage.getItem('current_organization_id');
      if (!organizationId) {
        throw new Error('No organization ID found');
      }

      const response = await fetch(
        `${this.baseURL}/api/v1/reporting/agent/${agentId}/analytics?range=${range}&organizationId=${organizationId}`,
        {
          headers: this.getAuthHeaders()
        }
      );
      
      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        throw new Error(errorData.error || `API Error: ${response.status}`);
      }
      
      return response.json();
    } catch (error) {
      console.error('Agent Analytics API Error:', error);
      throw error;
    }
  }

  async getCallAnalytics(agentId: string, range: string = '7days') {
    try {
      const organizationId = localStorage.getItem('current_organization_id');
      if (!organizationId) {
        throw new Error('No organization ID found');
      }

      const response = await fetch(
        `${this.baseURL}/api/v1/reporting/agent/${agentId}/call-analytics?range=${range}&organizationId=${organizationId}`,
        {
          headers: this.getAuthHeaders()
        }
      );
      
      if (!response.ok) {
        throw new Error(`Call Analytics API Error: ${response.status}`);
      }
      
      return response.json();
    } catch (error) {
      console.error('Call Analytics API Error:', error);
      throw error;
    }
  }

  async getCallAnalytics(agentId: string, range: string = '7days'): Promise<CallAnalyticsResponse> {
    try {
      const organizationId = localStorage.getItem('current_organization_id');
      if (!organizationId) {
        throw new Error('No organization ID found');
      }

      const response = await fetch(
        `${this.baseURL}/api/v1/reporting/agent/${agentId}/call-analytics?range=${range}&organizationId=${organizationId}`,
        {
          headers: this.getAuthHeaders()
        }
      );
      
      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        throw new Error(errorData.error || `Call Analytics API Error: ${response.status}`);
      }
      
      return response.json();
    } catch (error) {
      console.error('Call Analytics API Error:', error);
      throw error;
    }
  }

  async getPerformanceMetrics(agentId: string, range: string = '7days') {
    try {
      const organizationId = localStorage.getItem('current_organization_id');
      if (!organizationId) {
        throw new Error('No organization ID found');
      }

      const response = await fetch(
        `${this.baseURL}/api/v1/reporting/agent/${agentId}/performance?range=${range}&organizationId=${organizationId}`,
        {
          headers: this.getAuthHeaders()
        }
      );
      
      if (!response.ok) {
        throw new Error(`Performance API Error: ${response.status}`);
      }
      
      return response.json();
    } catch (error) {
      console.error('Performance API Error:', error);
      throw error;
    }
  }

  async getUtilizationData(agentId: string, range: string = '7days') {
    try {
      const organizationId = localStorage.getItem('current_organization_id');
      if (!organizationId) {
        throw new Error('No organization ID found');
      }

      const response = await fetch(
        `${this.baseURL}/api/v1/reporting/agent/${agentId}/utilization?range=${range}&organizationId=${organizationId}`,
        {
          headers: this.getAuthHeaders()
        }
      );
      
      if (!response.ok) {
        throw new Error(`Utilization API Error: ${response.status}`);
      }
      
      return response.json();
    } catch (error) {
      console.error('Utilization API Error:', error);
      throw error;
    }
  }

  async getPhoneAnalytics(agentId: string, range: string = '7days') {
    try {
      const organizationId = localStorage.getItem('current_organization_id');
      if (!organizationId) {
        throw new Error('No organization ID found');
      }

      const response = await fetch(
        `${this.baseURL}/api/v1/reporting/agent/${agentId}/phone-analytics?range=${range}&organizationId=${organizationId}`,
        {
          headers: this.getAuthHeaders()
        }
      );
      
      if (!response.ok) {
        throw new Error(`Phone Analytics API Error: ${response.status}`);
      }
      
      return response.json();
    } catch (error) {
      console.error('Phone Analytics API Error:', error);
      throw error;
    }
  }
}

// Data transformation utilities
export const transformReceptionistData = (apiData: ReceptionistDashboardResponse['data']) => {
  if (!apiData) return null;

  return {
    // Primary metrics for cards
    primaryMetrics: {
      totalCalls: {
        value: apiData.overview.total_calls,
        label: 'Total Calls',
        trend: apiData.call_analytics.trends.daily_trend,
        icon: 'Phone',
        color: 'from-blue-500 to-blue-600'
      },
      answerRate: {
        value: apiData.call_analytics.summary.answer_rate,
        label: 'Answer Rate',
        trend: apiData.call_analytics.trends.success_rate_trend,
        icon: 'CheckCircle2',
        color: 'from-emerald-500 to-emerald-600',
        suffix: '%'
      },
      avgResponseTime: {
        value: apiData.call_analytics.timing.avg_duration_seconds,
        label: 'Avg Duration',
        trend: apiData.call_analytics.trends.duration_trend,
        icon: 'Timer',
        color: 'from-purple-500 to-purple-600',
        suffix: 's'
      },
      efficiencyScore: {
        value: apiData.overview.efficiency_score,
        label: 'Efficiency Score',
        trend: apiData.performance_metrics.trends.efficiency_trend,
        icon: 'Star',
        color: 'from-amber-500 to-amber-600',
        suffix: '/100'
      }
    },

    // Chart data
    callOutcomes: [
      { 
        name: 'Resolved', 
        value: apiData.call_analytics.summary.successful_calls,
        percentage: (apiData.call_analytics.summary.successful_calls / apiData.overview.total_calls * 100),
        color: '#10B981',
        icon: 'CheckCircle2'
      },
      { 
        name: 'Transferred', 
        value: apiData.call_analytics.summary.transferred_calls,
        percentage: (apiData.call_analytics.summary.transferred_calls / apiData.overview.total_calls * 100),
        color: '#3B82F6',
        icon: 'PhoneCall'
      },
      { 
        name: 'Voicemail', 
        value: apiData.receptionist_metrics.voicemail_handling.total_voicemails,
        percentage: (apiData.receptionist_metrics.voicemail_handling.total_voicemails / apiData.overview.total_calls * 100),
        color: '#F59E0B',
        icon: 'Voicemail'
      },
      { 
        name: 'Missed', 
        value: apiData.overview.total_calls - apiData.call_analytics.summary.answered_calls,
        percentage: ((apiData.overview.total_calls - apiData.call_analytics.summary.answered_calls) / apiData.overview.total_calls * 100),
        color: '#EF4444',
        icon: 'PhoneOff'
      }
    ],

    // Daily activity for line chart
    dailyActivity: apiData.call_analytics.timing.calls_by_day.map(day => ({
      date: day.date,
      calls: day.total_calls,
      answered: day.successful_calls,
      missed: day.total_calls - day.successful_calls,
      displayDate: new Date(day.date).toLocaleDateString('en-US', { 
        month: 'short', 
        day: 'numeric' 
      })
    })),

    // Hourly performance for bar chart
    hourlyPerformance: apiData.call_analytics.timing.calls_by_hour.map(hour => ({
      hour: hour.hour,
      calls: hour.calls,
      successRate: hour.success_rate,
      displayHour: `${hour.hour.toString().padStart(2, '0')}:00`
    })),

    // Performance trends
    performanceTrends: [
      {
        metric: 'Daily Calls',
        current: apiData.overview.calls_per_day,
        change: apiData.call_analytics.trends.daily_trend,
        trend: apiData.call_analytics.trends.daily_trend > 0 ? 'up' : 
               apiData.call_analytics.trends.daily_trend < 0 ? 'down' : 'stable'
      },
      {
        metric: 'Success Rate',
        current: apiData.call_analytics.summary.success_rate,
        change: apiData.call_analytics.trends.success_rate_trend,
        trend: apiData.call_analytics.trends.success_rate_trend > 0 ? 'up' : 
               apiData.call_analytics.trends.success_rate_trend < 0 ? 'down' : 'stable'
      },
      {
        metric: 'Efficiency Score',
        current: apiData.overview.efficiency_score,
        change: apiData.performance_metrics.trends.efficiency_trend,
        trend: apiData.performance_metrics.trends.efficiency_trend > 0 ? 'up' : 
               apiData.performance_metrics.trends.efficiency_trend < 0 ? 'down' : 'stable'
      },
      {
        metric: 'Transfer Rate',
        current: apiData.call_analytics.summary.transfer_rate,
        change: -apiData.call_analytics.trends.success_rate_trend, // Lower transfer rate is better
        trend: apiData.call_analytics.trends.success_rate_trend < 0 ? 'up' : 
               apiData.call_analytics.trends.success_rate_trend > 0 ? 'down' : 'stable'
      }
    ],

    // Receptionist-specific metrics
    receptionistMetrics: {
      voicemailHandling: apiData.receptionist_metrics.voicemail_handling,
      transferPerformance: apiData.receptionist_metrics.transfer_performance,
      phoneBookAnalytics: apiData.phone_book_analytics,
      configurationHealth: apiData.configuration_health,
      businessIntegration: apiData.business_integration
    },

    // Utilization data
    utilizationData: apiData.utilization_data,

    // Phone number analytics
    phoneAnalytics: apiData.phone_number_analytics,

    // Recent activities (synthesized from available data)
    recentActivities: [
      {
        id: '1',
        type: 'call_answered' as const,
        description: `Handled ${apiData.utilization_data.call_distribution.morning.calls} calls this morning`,
        timestamp: new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString(), // 2 hours ago
        duration: apiData.call_analytics.timing.avg_duration_seconds,
        outcome: 'success' as const
      },
      {
        id: '2',
        type: 'call_transferred' as const,
        description: `Successfully transferred ${apiData.call_analytics.summary.transferred_calls} calls to team members`,
        timestamp: new Date(Date.now() - 4 * 60 * 60 * 1000).toISOString(), // 4 hours ago
        duration: apiData.receptionist_metrics.transfer_performance.avg_transfer_time,
        outcome: 'success' as const
      },
      {
        id: '3',
        type: 'message_taken' as const,
        description: `Processed ${apiData.receptionist_metrics.voicemail_handling.processed_voicemails} voicemails with ${apiData.receptionist_metrics.voicemail_handling.processing_rate}% success rate`,
        timestamp: new Date(Date.now() - 6 * 60 * 60 * 1000).toISOString(), // 6 hours ago
        outcome: 'success' as const
      }
    ],

    // Recommendations
    recommendations: apiData.recommendations || [],

    // Metadata
    lastUpdated: new Date(apiData.generated_at),
    timeRange: apiData.range,
    agentDetails: apiData.agent_details
  };
};

// Generate fallback mock data that matches API structure
export const generateFallbackData = (agentName: string, range: string = '7days') => {
  const baseCallCount = range === '7days' ? 45 : range === '30days' ? 180 : range === '3months' ? 540 : 1800;
  const successRate = 78.5 + (Math.random() * 8 - 4); // 74.5-82.5%
  const successfulCalls = Math.floor(baseCallCount * (successRate / 100));
  
  return {
    agent_details: {
      agent_id: 'fallback-agent-id',
      agent_name: agentName,
      agent_type: 'receptionist',
      phone_number: '+15551234567',
      receptionist_config: {
        id: 'config-id',
        business_name: 'Demo Business',
        business_hours: {},
        voice_id: 'voice-id',
        formality_level: 7,
        emergency_keywords: ['emergency', 'urgent']
      }
    },
    overview: {
      total_calls: baseCallCount,
      success_rate: successRate,
      avg_duration: '2:34',
      transfer_rate: 18.2 + (Math.random() * 10 - 5), // 13.2-23.2%
      efficiency_score: 82 + (Math.random() * 16 - 8), // 74-90
      utilization_percentage: 65.2 + (Math.random() * 20 - 10), // 55.2-75.2%
      calls_per_day: baseCallCount / (range === '7days' ? 7 : range === '30days' ? 30 : 90),
      total_talk_time: '3:42:15'
    },
    call_analytics: {
      summary: {
        total_calls: baseCallCount,
        answered_calls: Math.floor(baseCallCount * 0.93),
        successful_calls: successfulCalls,
        transferred_calls: Math.floor(baseCallCount * 0.18),
        answer_rate: 93.3,
        success_rate: successRate,
        transfer_rate: 18.2
      },
      timing: {
        avg_duration_seconds: 154,
        median_duration_seconds: 142,
        calls_by_hour: Array.from({ length: 24 }, (_, hour) => ({
          hour,
          calls: Math.floor(Math.random() * 8) + 1,
          success_rate: 70 + Math.random() * 25,
          displayHour: `${hour.toString().padStart(2, '0')}:00`
        })),
        calls_by_day: Array.from({ length: range === '7days' ? 7 : 30 }, (_, i) => {
          const date = new Date();
          date.setDate(date.getDate() - i);
          return {
            date: date.toISOString().split('T')[0],
            total_calls: Math.floor(Math.random() * 12) + 3,
            successful_calls: Math.floor(Math.random() * 10) + 2,
            displayDate: date.toLocaleDateString('en-US', { 
              month: 'short', 
              day: 'numeric' 
            })
          };
        }).reverse(),
        peak_hours: [10, 14, 16]
      },
      quality: {
        dispositions: {
          'resolved': 65,
          'transferred': 20,
          'voicemail': 15
        },
        avg_campaign_confidence: 0.85,
        quality_score: 82
      },
      trends: {
        daily_trend: 12.5,
        success_rate_trend: -3.2,
        duration_trend: 8.1,
        efficiency_trend: 5.8
      }
    },
    performance_metrics: {
      agent_id: 'fallback-agent-id',
      agent_name: agentName,
      performance: {
        total_calls: baseCallCount,
        successful_calls: successfulCalls,
        transferred_calls: Math.floor(baseCallCount * 0.18),
        success_rate: successRate,
        transfer_rate: 18.2,
        avg_duration: 154,
        calls_per_day: baseCallCount / 7
      },
      efficiency_score: 82,
      utilization: 65.2,
      quality_indicators: {
        disposition_breakdown: {
          'resolved': 65,
          'transferred': 20,
          'voicemail': 10,
          'missed': 5
        },
        peak_performance_hours: [10, 14, 16],
        call_duration_distribution: {
          short_calls: 12,
          medium_calls: 28,
          long_calls: 5,
          short_percentage: 27,
          medium_percentage: 62,
          long_percentage: 11
        }
      },
      trends: {
        daily_call_trend: 12.5,
        success_rate_trend: -3.2,
        efficiency_trend: 5.8
      }
    },
    utilization_data: {
      total_call_minutes: 115,
      business_days_in_period: 7,
      utilization_percentage: 65.2,
      avg_minutes_per_day: 16.4,
      busiest_day: {
        date: '2025-01-08',
        total_calls: 12,
        day_of_week: 'Wednesday'
      },
      call_distribution: {
        morning: { calls: 18, percentage: 40 },
        afternoon: { calls: 20, percentage: 44 },
        evening: { calls: 6, percentage: 13 },
        night: { calls: 1, percentage: 2 }
      },
      availability_score: 85
    },
    phone_number_analytics: {
      phone_number: '+15551234567',
      performance: {
        total_calls: baseCallCount,
        successful_calls: successfulCalls,
        success_rate: 73.3,
        total_duration_minutes: 115,
        avg_call_duration: 154,
        calls_per_day: 6.4
      },
      cost_analysis: {
        monthly_cost: 5.00,
        cost_per_call: 0.11,
        cost_per_minute: 0.043,
        efficiency_rating: 'fair',
        total_minutes_used: 115
      },
      usage_patterns: {
        hourly_distribution: Array.from({ length: 24 }, (_, hour) => ({
          hour,
          calls: Math.floor(Math.random() * 5) + 1
        })),
        daily_distribution: Array.from({ length: 7 }, (_, i) => {
          const date = new Date();
          date.setDate(date.getDate() - i);
          return {
            date: date.toISOString().split('T')[0],
            calls: Math.floor(Math.random() * 8) + 2
          };
        }),
        peak_usage_times: [10, 14, 16]
      }
    },
    receptionist_metrics: {
      voicemail_handling: {
        total_voicemails: 8,
        processed_voicemails: 7,
        processing_rate: 87,
        avg_response_time: 15
      },
      transfer_performance: {
        total_transfers: Math.floor(baseCallCount * 0.18),
        successful_transfers: Math.floor(baseCallCount * 0.15),
        transfer_success_rate: 87,
        avg_transfer_time: 45
      },
      receptionist_specific_score: 84
    },
    phone_book_analytics: {
      total_entries: 12,
      total_usage: 8,
      transfer_success_rate: 87,
      most_used_entries: [
        { name: 'John Smith', phone_number: '+15551234567', usage_count: 3, success_rate: 100 },
        { name: 'Sarah Johnson', phone_number: '+15551234568', usage_count: 2, success_rate: 100 },
        { name: 'Mike Wilson', phone_number: '+15551234569', usage_count: 2, success_rate: 50 }
      ],
      usage_frequency: 0.67,
      phone_book_health_score: 85
    },
    configuration_health: {
      score: 88 + Math.floor(Math.random() * 10), // 88-97
      issues: [],
      configuration_completeness: 85 + Math.floor(Math.random() * 12), // 85-96
      recommendations: [
        'Consider updating business hours for better coverage',
        'Add more phone book entries for improved routing'
      ]
    },
    business_integration: {
      business_alignment: {
        has_business_hours: true,
        has_after_hours_handling: true,
        emergency_handling_configured: true
      },
      operational_efficiency: {
        calls_within_business_hours: Math.floor(baseCallCount * 0.85),
        after_hours_call_handling: Math.floor(baseCallCount * 0.15),
        emergency_response_readiness: true
      },
      integration_score: 95
    },
    recommendations: [
      {
        type: 'performance_improvement',
        priority: 'medium' as const,
        title: 'Optimize Transfer Timing',
        description: 'Consider improving transfer response time to enhance customer experience.',
        action_items: [
          'Review phone book entries for accuracy',
          'Update transfer criteria timing'
        ],
        potential_impact: '10-15% improvement in customer satisfaction'
      },
      {
        type: 'cost_optimization',
        priority: 'low' as const,
        title: 'Phone Number Efficiency',
        description: 'Your cost per call is within acceptable range but could be optimized.',
        action_items: [
          'Consider call volume patterns',
          'Review peak usage times'
        ],
        potential_impact: '5-8% cost reduction'
      }
    ],
    generated_at: new Date(Date.now() - Math.random() * 300000).toISOString(), // Random time within last 5 minutes
    range: range
  };
};

// Create singleton instance
export const receptionistAnalyticsAPI = new ReceptionistAnalyticsAPI();

// Export utility functions
export const formatDuration = (seconds: number): string => {
  if (!seconds || isNaN(seconds)) return '0:00';
  const minutes = Math.floor(seconds / 60);
  const remainingSeconds = seconds % 60;
  return `${minutes}:${remainingSeconds.toString().padStart(2, '0')}`;
};

export const formatCurrency = (amount: number): string => {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount || 0);
};

export const formatPercentage = (value: number): string => {
  return `${(value || 0).toFixed(1)}%`;
};

export const getEfficiencyRatingColor = (rating: string): string => {
  switch (rating.toLowerCase()) {
    case 'excellent': return 'text-emerald-600 bg-emerald-50';
    case 'good': return 'text-blue-600 bg-blue-50';
    case 'fair': return 'text-amber-600 bg-amber-50';
    case 'poor': return 'text-red-600 bg-red-50';
    default: return 'text-gray-600 bg-gray-50';
  }
};

export const getPriorityColor = (priority: 'low' | 'medium' | 'high'): string => {
  switch (priority) {
    case 'high': return 'text-red-600 bg-red-50 border-red-200';
    case 'medium': return 'text-amber-600 bg-amber-50 border-amber-200';
    case 'low': return 'text-blue-600 bg-blue-50 border-blue-200';
    default: return 'text-gray-600 bg-gray-50 border-gray-200';
  }
};