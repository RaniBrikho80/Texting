import React from 'react';
import { usePlanDetection } from '../../hooks/usePlanDetection';
import { useOrganization } from '../../lib/context';
import EnterpriseBillingDashboard from './EnterpriseBillingDashboard';
import { MultiServiceDashboard } from './MultiServiceDashboard';

export function BillingTab() {
  const { currentOrganizationId } = useOrganization();
  const { planOverview, loading } = usePlanDetection(currentOrganizationId || '');
  
  // Show loading state while data is being fetched
  if (loading || !planOverview) {
    return (
      <div className="flex items-center justify-center h-32">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-purple-600"></div>
      </div>
    );
  }
  
  // Check if this is an enterprise account based on the plan detection data
  const isEnterprise = planOverview.ui_configuration?.enterprise_features_enabled === true;
  
  // Render the appropriate dashboard based on billing model
  if (isEnterprise) {
    return <EnterpriseBillingDashboard />;
  }
  
  return <MultiServiceDashboard />;
}