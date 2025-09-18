import React from 'react';
import { DashboardLayout } from '../components/DashboardLayout';
import { LoyaltyEnrollments } from '../components/LoyaltyEnrollments';
import { FeatureNotEnabled } from '../components/FeatureNotEnabled';
import { useOrganization } from '../lib/context';
import { Users } from 'lucide-react';

export function LoyaltyEnrollmentsPage() {
  const { features, organization } = useOrganization();
  const isLoyaltyEnabled = features.includes('loyalty_enrollments_marijuana_dispensary');

  return (
    <DashboardLayout>
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-2">
        {isLoyaltyEnabled ? (
          <LoyaltyEnrollments />
        ) : (
          <FeatureNotEnabled 
            featureName="Loyalty Enrollments" 
            organizationType={organization?.organization_type || 'current'} 
            icon={<Users className="w-8 h-8 text-gray-400" />}
          />
        )}
      </div>
    </DashboardLayout>
  );
}