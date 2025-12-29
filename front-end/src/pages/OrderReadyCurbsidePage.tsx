import React from 'react';
import { DashboardLayout } from '../components/DashboardLayout';
import { FeatureNotEnabled } from '../components/FeatureNotEnabled';
import { Car } from 'lucide-react';

export function OrderReadyCurbsidePage() {
  return (
    <DashboardLayout>
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
        <FeatureNotEnabled 
          featureName="Order Ready Curbside" 
          organizationType="current"
          icon={<Car className="w-8 h-8 text-gray-400" />}
          videoUrl="https://tlknuakuqrqktrjrfogv.supabase.co/storage/v1/object/public/videos/Dutchie_Connect_Video.mp4"
          customMessage="Curbside Pickup features become available after connecting with Dutchie. This integration enables automated order-ready notifications and curbside management through your Dutchie inventory system."
        />
      </div>
    </DashboardLayout>
  );
}