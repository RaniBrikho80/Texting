// Enhanced Billing API Service for AI Receptionist
import { DateRange } from '../types';

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || '${import.meta.env.VITE_API_BASE_URL}';

// Get auth headers for API requests
const getAuthHeaders = () => {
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

// Response Type Definitions
export interface UsageDashboardResponse {
  success: boolean;
  data: {
    organization: {
      id: string;
      name: string;
      plan_tier: 'starter' | 'basic' | 'professional' | 'enterprise';
    };
    current_period: {
      start: string;
      end: string;
      days_remaining: number;
    };
    quota: {
      calls_included: number | 'unlimited';
      calls_used: number;
      calls_remaining: number | 'unlimited';
      overage_calls: number;
      usage_percentage: number;
      status: 'normal' | 'warning' | 'exceeded' | 'unlimited';
    };
    costs: {
      base_monthly_cost: number;
      overage_cost: number;
      total_cost: number;
    };
    call_breakdown: {
      legitimate_calls: number;
      illegitimate_calls: number;
      legitimacy_rate: number;
    };
    validation_stats: {
      ai_success_rate: number;
      avg_confidence: number;
    };
  };
}

export interface QuotaStatusResponse {
  success: boolean;
  data: {
    can_accept_calls: boolean;
    quota_status: 'normal' | 'warning' | 'exceeded' | 'unlimited';
    calls_remaining: number | 'unlimited';
    usage_percentage: number;
    estimated_overage_cost: number;
    next_reset_date: string;
    warning_threshold_reached: boolean;
  };
  cached: boolean;
}

export interface PlanInfoResponse {
  success: boolean;
  data: {
    plan: {
      plan_id: string;
      plan_name: string;
      plan_tier: string;
      service_type: 'receptionist';
      status: 'active' | 'trial' | 'cancelled';
      monthly_price: number;
      calls_included: number | 'unlimited';
      overage_rate: number;
      is_unlimited: boolean;
      features: string[];
      billing_period: {
        start: string;
        end: string;
      };
      next_billing_date: string;
      description: string;
    };
    usage_metrics: {
      current_usage: number;
      usage_efficiency: number;
      spam_filter_rate: number;
    };
    quota_info: {
      calls_included: number | 'unlimited';
      calls_used: number;
      calls_remaining: number | 'unlimited';
    };
  };
}

export interface CallHistoryResponse {
  success: boolean;
  data: {
    events: Array<{
      id: string;
      timestamp: string;
      duration: number;
      caller: string;
      called: string;
      is_legitimate: boolean;
      confidence: number;
      category: string;
      reasoning: string;
      flags: string[];
      billing_status: 'counted' | 'overage' | 'free';
      quota_impact: number;
      overage_cost: number;
    }>;
    pagination: {
      current_page: number;
      per_page: number;
      total_count: number;
      total_pages: number;
      has_more: boolean;
    };
  };
}

export interface UsageAnalyticsResponse {
  success: boolean;
  data: {
    summary: {
      periods_analyzed: number;
      total_calls_processed: number;
      total_legitimate_calls: number;
      total_cost: number;
      average_usage_percentage: number;
      spam_filter_effectiveness: number;
      ai_validation_accuracy: number;
    };
    trends: {
      daily_call_volume: Array<{
        date: string;
        total_calls: number;
        legitimate_calls: number;
        illegitimate_calls: number;
        billable_calls: number;
      }>;
      call_volume_growth: number;
      peak_usage_hours: Array<{
        hour: number;
        calls: number;
      }>;
    };
    historical_periods: Array<{
      period: string;
      plan_tier: string;
      calls_used: number;
      calls_included: number | 'unlimited';
      usage_percentage: number;
      cost: number;
      spam_filtered: number;
      efficiency: number;
    }>;
    efficiency_metrics: {
      legitimate_call_rate: number;
      cost_per_legitimate_call: number;
      spam_prevention_savings: number;
    };
  };
}

export interface ValidationStatsResponse {
  success: boolean;
  data: {
    summary: {
      total_calls_analyzed: number;
      ai_accuracy_rate: number;
      average_confidence: number;
      average_processing_time: number;
    };
    category_breakdown: Record<string, {
      count: number;
      legitimate: number;
      average_confidence: number;
      legitimacy_rate: number;
    }>;
    confidence_distribution: {
      very_high: number;
      high: number;
      medium: number;
      low: number;
      very_low: number;
    };
    performance_metrics: {
      high_confidence_rate: number;
      low_confidence_rate: number;
      spam_detection_rate: number;
    };
    validation_flags: Record<string, {
      count: number;
      legitimate_rate: number;
    }>;
  };
}

export interface AvailablePlansResponse {
  success: boolean;
  data: {
    plans: Array<{
      id: string;
      name: string;
      plan_tier: string;
      monthly_price: number;
      calls_included: number | 'unlimited';
      overage_rate: number;
      is_unlimited: boolean;
      features: string[];
      benefits: string[];
      cost_per_call_estimate: number;
      recommended: boolean;
    }>;
    currency: 'USD';
    overage_policy: string;
    billing_frequency: 'monthly';
  };
}

class BillingAPIClient {
  async getUsageDashboard(organizationId: string): Promise<UsageDashboardResponse> {
    try {
      const response = await fetch(`${API_BASE_URL}/api/v1/billing/receptionist/usage/${organizationId}`, {
        headers: getAuthHeaders()
      });
      
      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        throw new Error(errorData.error || `HTTP ${response.status}: ${response.statusText}`);
      }
      
      return await response.json();
    } catch (error) {
      console.error('Failed to fetch usage dashboard:', error);
      throw error;
    }
  }

  async getQuotaStatus(organizationId: string): Promise<QuotaStatusResponse> {
    try {
      const response = await fetch(`${API_BASE_URL}/api/v1/billing/receptionist/quota-status/${organizationId}`, {
        headers: getAuthHeaders()
      });
      
      if (!response.ok) {
        throw new Error(`Failed to fetch quota status: ${response.status}`);
      }
      
      return await response.json();
    } catch (error) {
      console.error('Failed to fetch quota status:', error);
      throw error;
    }
  }

  async getPlanInfo(organizationId: string): Promise<PlanInfoResponse> {
    try {
      const response = await fetch(`${API_BASE_URL}/api/v1/billing/receptionist/plan-info/${organizationId}`, {
        headers: getAuthHeaders()
      });
      
      if (!response.ok) {
        throw new Error(`Failed to fetch plan info: ${response.status}`);
      }
      
      return await response.json();
    } catch (error) {
      console.error('Failed to fetch plan info:', error);
      throw error;
    }
  }

  async getCallHistory(organizationId: string, page: number = 1, limit: number = 50): Promise<CallHistoryResponse> {
    try {
      const response = await fetch(`${API_BASE_URL}/api/v1/billing/receptionist/call-history/${organizationId}?page=${page}&limit=${limit}`, {
        headers: getAuthHeaders()
      });
      
      if (!response.ok) {
        throw new Error(`Failed to fetch call history: ${response.status}`);
      }
      
      return await response.json();
    } catch (error) {
      console.error('Failed to fetch call history:', error);
      throw error;
    }
  }

  async getUsageAnalytics(organizationId: string, months: number = 3): Promise<UsageAnalyticsResponse> {
    try {
      const response = await fetch(`${API_BASE_URL}/api/v1/billing/receptionist/usage-analytics/${organizationId}?months=${months}`, {
        headers: getAuthHeaders()
      });
      
      if (!response.ok) {
        throw new Error(`Failed to fetch usage analytics: ${response.status}`);
      }
      
      return await response.json();
    } catch (error) {
      console.error('Failed to fetch usage analytics:', error);
      throw error;
    }
  }

  async getValidationStats(organizationId: string, days: number = 30): Promise<ValidationStatsResponse> {
    try {
      const response = await fetch(`${API_BASE_URL}/api/v1/billing/receptionist/validation-stats/${organizationId}?days=${days}`, {
        headers: getAuthHeaders()
      });
      
      if (!response.ok) {
        throw new Error(`Failed to fetch validation stats: ${response.status}`);
      }
      
      return await response.json();
    } catch (error) {
      console.error('Failed to fetch validation stats:', error);
      throw error;
    }
  }

  async getAvailablePlans(): Promise<AvailablePlansResponse> {
    try {
      const response = await fetch(`${API_BASE_URL}/api/v1/billing/receptionist/available-plans`, {
        headers: getAuthHeaders()
      });
      
      if (!response.ok) {
        throw new Error(`Failed to fetch available plans: ${response.status}`);
      }
      
      return await response.json();
    } catch (error) {
      console.error('Failed to fetch available plans:', error);
      throw error;
    }
  }
}

// Create singleton instance
export const billingAPIClient = new BillingAPIClient();

// Mock data generators for fallback
export const generateMockUsageData = (organizationId: string): UsageDashboardResponse => ({
  success: true,
  data: {
    organization: {
      id: organizationId,
      name: 'Demo Organization',
      plan_tier: 'professional'
    },
    current_period: {
      start: new Date(Date.now() - 20 * 24 * 60 * 60 * 1000).toISOString(),
      end: new Date(Date.now() + 10 * 24 * 60 * 60 * 1000).toISOString(),
      days_remaining: 10
    },
    quota: {
      calls_included: 500,
      calls_used: 347,
      calls_remaining: 153,
      overage_calls: 0,
      usage_percentage: 69.4,
      status: 'normal'
    },
    costs: {
      base_monthly_cost: 99.00,
      overage_cost: 0.00,
      total_cost: 99.00
    },
    call_breakdown: {
      legitimate_calls: 325,
      illegitimate_calls: 22,
      legitimacy_rate: 93.7
    },
    validation_stats: {
      ai_success_rate: 94.2,
      avg_confidence: 0.87
    }
  }
});

export const generateMockPlanInfo = (organizationId: string): PlanInfoResponse => ({
  success: true,
  data: {
    plan: {
      plan_id: 'professional-monthly',
      plan_name: 'Professional Plan',
      plan_tier: 'professional',
      service_type: 'receptionist',
      status: 'active',
      monthly_price: 99.00,
      calls_included: 500,
      overage_rate: 0.25,
      is_unlimited: false,
      features: [
        'AI Call Validation',
        'Spam Protection',
        'Real-time Analytics',
        'Call Recording',
        'Transfer Capabilities',
        'Business Hours Management'
      ],
      billing_period: {
        start: new Date(Date.now() - 20 * 24 * 60 * 60 * 1000).toISOString(),
        end: new Date(Date.now() + 10 * 24 * 60 * 60 * 1000).toISOString()
      },
      next_billing_date: new Date(Date.now() + 10 * 24 * 60 * 60 * 1000).toISOString(),
      description: 'Perfect for growing businesses with moderate call volumes'
    },
    usage_metrics: {
      current_usage: 69.4,
      usage_efficiency: 93.7,
      spam_filter_rate: 6.3
    },
    quota_info: {
      calls_included: 500,
      calls_used: 347,
      calls_remaining: 153
    }
  }
});

// Category Breakdown Types
export interface CategoryBreakdownCategory {
  label: string;
  description: string;
  total_dollars: number;
  total_display: string;
  total_minutes?: number;
  call_count?: number;
  monthly_rate_display?: string;
  cps_limit?: number;
  message_count?: number;
  phone_count?: number;
}

export interface CategoryBreakdownResponse {
  organization_id: string;
  organization_name: string;
  period: {
    start: string;
    end: string;
  };
  categories: {
    outbound_calling: CategoryBreakdownCategory;
    inbound_calling: CategoryBreakdownCategory;
    cps_capacity: CategoryBreakdownCategory;
    sms: CategoryBreakdownCategory;
    did_rental: CategoryBreakdownCategory;
  };
  totals: {
    total_cents: number;
    total_dollars: number;
    total_display: string;
  };
}

// Fetch category breakdown from API
export const fetchCategoryBreakdown = async (
  startDate?: string,
  endDate?: string,
  month?: number,
  year?: number
): Promise<CategoryBreakdownResponse> => {
  const headers = getAuthHeaders();
  
  const params = new URLSearchParams();
  if (startDate) params.append('startDate', startDate);
  if (endDate) params.append('endDate', endDate);
  if (month !== undefined) params.append('month', month.toString());
  if (year !== undefined) params.append('year', year.toString());
  
  const queryString = params.toString() ? `?${params.toString()}` : '';
  
  const response = await fetch(
    `/api/v1/billing/enterprise/usage/category-breakdown${queryString}`,
    { headers }
  );
  
  if (!response.ok) {
    const error = await response.json().catch(() => ({ error: 'Failed to fetch category breakdown' }));
    throw new Error(error.error || 'Failed to fetch category breakdown');
  }
  
  return response.json();
};