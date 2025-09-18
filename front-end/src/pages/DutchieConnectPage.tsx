import React from 'react';
import { DashboardLayout } from '../components/DashboardLayout';
import { DutchieConnect } from '../components/DutchieConnect';
import { FeatureNotEnabled } from '../components/FeatureNotEnabled';
import { useOrganization } from '../lib/context';
import { Cable as Cannabis } from 'lucide-react';

export function DutchieConnectPage() {
  const { features, organization } = useOrganization();
  const isDutchieEnabled = features.includes('dutchie_connect_marijuana_dispensary');

  return (
    <DashboardLayout>
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
        {isDutchieEnabled ? (
          <DutchieConnect />
        ) : (
          <FeatureNotEnabled 
            featureName="Dutchie Connect" 
            organizationType={organization?.organization_type || 'current'} 
            icon={<Cannabis className="w-8 h-8 text-gray-400" />}
          />
        )}
      </div>
    </DashboardLayout>
  );
}