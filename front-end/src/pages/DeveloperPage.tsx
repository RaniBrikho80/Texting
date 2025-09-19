import React from 'react';
import { DashboardLayout } from '../components/DashboardLayout';
import DeveloperPanel from '../components/dev/DeveloperPanel';

export function DeveloperPage() {
  return (
    <DashboardLayout>
      <DeveloperPanel />
    </DashboardLayout>
  );
}