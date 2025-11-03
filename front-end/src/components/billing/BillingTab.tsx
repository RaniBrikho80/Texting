import React from 'react';
import EnterpriseBillingDashboard from './EnterpriseBillingDashboard';
import { MultiServiceDashboard } from './MultiServiceDashboard';

interface BillingTabProps {
  billingData: any;
  loading: boolean;
}

export function BillingTab({ billingData, loading }: BillingTabProps) {
  // Check if this is an enterprise account based on the billing data
  // Look for enterprise indicators in the API response
  const isEnterprise = billingData?.billing_model === 'enterprise' || 
                      billingData?.is_enterprise === true ||
                      billingData?.enterprise_info?.per_minute_rate_cents > 0;
  
  console.log('[BillingTab] Enterprise detection:', {
    billingModel: billingData?.billing_model,
    isEnterprise: billingData?.is_enterprise,
    enterpriseInfo: billingData?.enterprise_info,
    finalDecision: isEnterprise
  });
  
  // Pass loading state down to child components for progressive rendering
  if (isEnterprise) {
    return <EnterpriseBillingDashboard billingData={billingData} loading={loading} />;
  }
  
  return <MultiServiceDashboard loading={loading} />;
}