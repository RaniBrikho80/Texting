import React from 'react';
import { DashboardLayout } from '../components/DashboardLayout';
import { ReviewBooster } from '../components/ReviewBooster';
import { FeatureNotEnabled } from '../components/FeatureNotEnabled';
import { useOrganization } from '../lib/context';
import { Star } from 'lucide-react';

export function ReviewBoosterPage() {
  const { features, organization } = useOrganization();
  const isReviewBoosterEnabled = features.includes('review_booster_marijuana_dispensary');

  return (
    <DashboardLayout>
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
        {isReviewBoosterEnabled ? (
          <ReviewBooster />
        ) : (
          <FeatureNotEnabled 
            featureName="Review Booster" 
            organizationType={organization?.organization_type || 'current'} 
            icon={<Star className="w-8 h-8 text-gray-400" />}
          />
        )}
      </div>
    </DashboardLayout>
  );
}