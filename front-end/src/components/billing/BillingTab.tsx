import React, { useState, useEffect } from 'react';
import { useOrganization } from '../../lib/context';
import { MultiServiceDashboard } from './MultiServiceDashboard';

export function BillingTab() {
  const { organization } = useOrganization();
  const [activeTab, setActiveTab] = useState<'overview' | 'analytics' | 'history'>('overview');
  const [timeframe, setTimeframe] = useState<'week' | 'month' | 'quarter'>('month');
  const [isTransitioning, setIsTransitioning] = useState(false);
  return <MultiServiceDashboard />;
}