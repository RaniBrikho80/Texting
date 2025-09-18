import React from 'react';
import { DashboardLayout } from '../components/DashboardLayout';
import { UserManagement } from '../components/UserManagement';

export function UserManagementPage() {
  return (
    <DashboardLayout>
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
        <UserManagement />
      </div>
    </DashboardLayout>
  );
}