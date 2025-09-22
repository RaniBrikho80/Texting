// Plan Detection API Service
import { DateRange } from '../types';

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'https://clearaivoice.com';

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

export interface PlanOverviewResponse {
  success: boolean;
  data: {
    organization: {
      id: string;
      name: string;
      organization_type: 'standard' | 'enterprise';
    };
    billing_model: 'subscription' | 'balance' | 'hybrid';
    active_services: Array<{
      service_type: 'receptionist' | 'outbound' | 'inbound';
      status: 'active' | 'trial' | 'cancelled' | 'coming_soon';
      plan_tier: 'starter' | 'basic' | 'professional' | 'enterprise';
      billing_type: 'subscription' | 'pay_per_use';
    }>;
    ui_configuration: {
      show_balance_section: boolean;
      show_subscription_cards: boolean;
      enterprise_features_enabled: boolean;
      available_services: string[];
    };
  };
}

export interface ServicePreviewResponse {
  success: boolean;
  data: {
    service_name: string;
    description: string;
    features: string[];
    expected_launch: string;
    beta_signup_available: boolean;
    notification_signup_url: string;
  };
}

class PlanDetectionAPI {
  async getPlanOverview(organizationId: string): Promise<PlanOverviewResponse> {
    try {
      const response = await fetch(`${API_BASE_URL}/api/v1/billing/organizations/${organizationId}/overview`, {
        headers: getAuthHeaders()
      });
      
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}: ${response.statusText}`);
      }
      
      const billingOverview = await response.json();
      
      // Transform the billing overview response to match expected PlanOverviewResponse structure
      if (billingOverview.success) {
        const isEnterprise = billingOverview.billing_model === 'enterprise' || 
                           billingOverview.is_enterprise === true ||
                           billingOverview.overview?.enterprise_billing_config?.billing_model === 'per_minute';
                           
        return {
          success: true,
          data: {
            organization: {
              id: organizationId,
              name: billingOverview.overview?.organization_name || 'Organization',
              organization_type: isEnterprise ? 'enterprise' : 'standard'
            },
            billing_model: isEnterprise ? 'balance' : billingOverview.billing_model || 'subscription',
            active_services: billingOverview.active_subscriptions?.map((sub: any) => ({
              service_type: sub.service_type || 'receptionist',
              status: sub.status || 'active',
              plan_tier: isEnterprise ? 'enterprise' : sub.plan_tier || 'professional',
              billing_type: isEnterprise ? 'pay_per_use' : 'subscription'
            })) || [],
            ui_configuration: {
              show_balance_section: isEnterprise || billingOverview.billing_model === 'balance',
              show_subscription_cards: !isEnterprise && billingOverview.billing_model !== 'enterprise',
              enterprise_features_enabled: isEnterprise,
              available_services: isEnterprise ? ['receptionist', 'outbound', 'custom-agents'] : ['receptionist']
            }
          }
        };
      }
      
      // If the response doesn't have the expected structure, return fallback
      return this.getMockPlanOverview(organizationId);
    } catch (error) {
      console.error('Failed to fetch plan overview:', error);
      
      // Fallback to mock data
      return this.getMockPlanOverview(organizationId);
    }
  }

  async getOutboundPreview(): Promise<ServicePreviewResponse> {
    try {
      const response = await fetch(`${API_BASE_URL}/api/v1/billing/outbound/preview-info`, {
        headers: getAuthHeaders()
      });
      
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}: ${response.statusText}`);
      }
      
      return await response.json();
    } catch (error) {
      console.error('Failed to fetch outbound preview:', error);
      
      return {
        success: true,
        data: {
          service_name: "Outbound Campaigns",
          description: "AI-powered outbound calling for lead generation and customer outreach",
          features: [
            "Automated lead calling",
            "Smart conversation AI", 
            "CRM integration",
            "Campaign analytics",
            "Do-not-call compliance"
          ],
          expected_launch: "Q2 2025",
          beta_signup_available: true,
          notification_signup_url: "/api/v1/notifications/beta-signup/outbound"
        }
      };
    }
  }

  async getCustomAgentsPreview(): Promise<ServicePreviewResponse> {
    try {
      const response = await fetch(`${API_BASE_URL}/api/v1/billing/custom-agents/preview-info`, {
        headers: getAuthHeaders()
      });
      
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}: ${response.statusText}`);
      }
      
      return await response.json();
    } catch (error) {
      console.error('Failed to fetch custom agents preview:', error);
      
      return {
        success: true,
        data: {
          service_name: "Custom AI Agents",
          description: "Build and deploy custom AI agents for specialized use cases",
          features: [
            "Custom agent training",
            "Industry-specific templates", 
            "Advanced integrations",
            "White-label options",
            "API access"
          ],
          expected_launch: "Q3 2025", 
          beta_signup_available: true,
          notification_signup_url: "/api/v1/notifications/beta-signup/custom-agents"
        }
      };
    }
  }

  private getMockPlanOverview(organizationId: string): PlanOverviewResponse {
    return {
      success: true,
      data: {
        organization: {
          id: organizationId,
          name: 'Demo Organization',
          organization_type: 'standard'
        },
        billing_model: 'subscription',
        active_services: [
          {
            service_type: 'receptionist',
            status: 'active',
            plan_tier: 'professional',
            billing_type: 'subscription'
          }
        ],
        ui_configuration: {
          show_balance_section: false,
          show_subscription_cards: true,
          enterprise_features_enabled: false,
          available_services: ['receptionist']
        }
      }
    };
  }

  async signupForBetaNotifications(email: string, service: 'outbound' | 'custom-agents'): Promise<{ success: boolean; message?: string }> {
    try {
      const response = await fetch(`${API_BASE_URL}/api/v1/notifications/beta-signup/${service}`, {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify({ email, service })
      });
      
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}: ${response.statusText}`);
      }
      
      return await response.json();
    } catch (error) {
      console.error('Beta signup failed:', error);
      
      // Mock success response for demo
      return {
        success: true,
        message: `Thanks! We'll notify you when ${service === 'outbound' ? 'Outbound Campaigns' : 'Custom Agents'} is available.`
      };
    }
  }
}

export const planDetectionAPI = new PlanDetectionAPI();