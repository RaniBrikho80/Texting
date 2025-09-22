import React from 'react';
import EnterpriseBillingDashboard from './EnterpriseBillingDashboard';
import { MultiServiceDashboard } from './MultiServiceDashboard';

interface BillingTabProps {
  billingData: any;
  loading: boolean;
}

export function BillingTab({ billingData, loading }: BillingTabProps) {
  // Show loading state while data is being fetched
  if (loading || !billingData) {
    return (
      <div className="flex items-center justify-center h-32">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-purple-600"></div>
      </div>
    );
  }
  
  // Check if this is an enterprise account based on the billing data
  // Look for enterprise indicators in the API response
  const isEnterprise = billingData.billing_model === 'enterprise' || 
                      billingData.is_enterprise === true ||
                      billingData.enterprise_info?.per_minute_rate_cents > 0;
  
  console.log('[BillingTab] Enterprise detection:', {
    billingModel: billingData.billing_model,
    isEnterprise: billingData.is_enterprise,
    enterpriseInfo: billingData.enterprise_info,
    finalDecision: isEnterprise
  });
  
  // Render the appropriate dashboard based on billing model
  if (isEnterprise) {
    return <EnterpriseBillingDashboard billingData={billingData} />;
  }
  
  return <MultiServiceDashboard />;
}