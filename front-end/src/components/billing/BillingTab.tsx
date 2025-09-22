import React from 'react';
import { usePlanDetection } from '../../hooks/usePlanDetection';
import EnterpriseBillingDashboard from './EnterpriseBillingDashboard';
import { MultiServiceDashboard } from './MultiServiceDashboard';

export function BillingTab() {
  const { planOverview } = usePlanDetection();
  
  // Check if this is an enterprise account
  const isEnterprise = planOverview?.is_enterprise === true;
  
  // Render the appropriate dashboard based on billing model
  if (isEnterprise) {
    return <EnterpriseBillingDashboard />;
  }
  
  return <MultiServiceDashboard />;
}