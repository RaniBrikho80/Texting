import React, { useState } from 'react';
import { TrendingUp, DollarSign, Users, Calendar, Filter, Building2, Sparkles } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { usePortalAnalytics } from '../../hooks/usePortalData';
import { usePortalData } from '../../hooks/usePortalData';
import { OrganizationGalaxy } from './OrganizationGalaxy';
import { OrganizationDetailView } from './OrganizationDetailView';
import { OrganizationMetrics } from '../../types';

export function Analytics() {
  const { salesFunnel, mrrTrend, customerAcquisition, kpis, loading, error, refetch } = usePortalAnalytics();
  const { organizations, loading: organizationsLoading, fetchOrganizationMetrics, selectedOrgMetrics } = usePortalData();
  const [timeRange, setTimeRange] = useState('6m');
  const [selectedOrganization, setSelectedOrganization] = useState<OrganizationMetrics | null>(null);
  const [viewMode, setViewMode] = useState<'galaxy' | 'detail'>('galaxy');

  const formatCurrency = (value: number) => {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD',
      minimumFractionDigits: 0,
      maximumFractionDigits: 0,
    }).format(value);
  };

  const handleOrganizationSelect = async (org: OrganizationMetrics) => {
    setSelectedOrganization(org);
    setViewMode('detail');
    // Fetch detailed metrics for this organization
    await fetchOrganizationMetrics(org.id);
  };

  const handleBackToGalaxy = () => {
    setViewMode('galaxy');
    setSelectedOrganization(null);
  };

  const handleCloseDetail = () => {
    setViewMode('galaxy');
    setSelectedOrganization(null);
  };

  if (loading) {
    return (
      <div className="h-full flex items-center justify-center">
        <div className="text-center">
          <div className="w-8 h-8 border-4 border-purple-600 border-t-transparent rounded-full animate-spin mx-auto mb-4"></div>
          <p className="text-theme-secondary">Loading analytics...</p>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="h-full flex items-center justify-center">
        <div className="text-center">
          <p className="text-red-600 mb-4">{error}</p>
          <button
            onClick={refetch}
            className="px-4 py-2 bg-purple-600 text-white rounded-lg hover:bg-purple-700"
          >
            Retry
          </button>
        </div>
      </div>
    );
  }

  // Transform backend data to match chart format
  const transformedKpis = kpis ? [
    { title: 'Total MRR', value: formatCurrency(kpis.monthlyRecurringRevenue), change: `+${kpis.revenueGrowthRate}%`, trend: 'up', icon: DollarSign },
    { title: 'Active Customers', value: kpis.activeCustomers.toString(), change: '+5', trend: 'up', icon: Users },
    { title: 'Avg Deal Size', value: formatCurrency(kpis.averageDealSize), change: '+$2,100', trend: 'up', icon: TrendingUp },
    { title: 'Conversion Rate', value: `${kpis.conversionRate}%`, change: '+2.1%', trend: 'up', icon: Calendar }
  ] : [];

  return (
    <div className="min-h-full p-6 relative">
      <div className="max-w-7xl mx-auto space-y-8">
        <AnimatePresence mode="wait">
          {viewMode === 'galaxy' && (
            <motion.div
              key="galaxy-view"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              transition={{ duration: 0.5 }}
              className="space-y-8"
            >
              {/* Header */}
              <motion.div 
                initial={{ opacity: 0, y: -20 }}
                animate={{ opacity: 1, y: 0 }}
                className="flex items-center justify-between mb-8"
              >
                <div className="flex items-center gap-4">
                  <div className="w-12 h-12 bg-gradient-to-br from-purple-500 to-indigo-600 
                               rounded-2xl flex items-center justify-center shadow-lg">
                    <Building2 className="w-6 h-6 text-white" />
                  </div>
                  <div>
                    <h1 className="text-3xl font-bold text-theme-primary flex items-center gap-3">
                      Organization Universe
                      <motion.div
                        animate={{ rotate: 360 }}
                        transition={{ duration: 4, repeat: Infinity, ease: "linear" }}
                      >
                        <Sparkles className="w-8 h-8 text-purple-500" />
                      </motion.div>
                    </h1>
                    <p className="text-theme-secondary text-lg">
                      Explore the galaxy of organizations and their performance metrics
                    </p>
                  </div>
                </div>
                
                <div className="flex items-center gap-3">
                  <select
                    value={timeRange}
                    onChange={(e) => setTimeRange(e.target.value)}
                    className="px-4 py-3 border-2 border-theme rounded-xl focus:ring-2 focus:ring-purple-400 focus:border-purple-400
                             surface-card shadow-sm hover:border-gray-300 dark:hover:border-slate-600 transition-all duration-300"
                  >
                    <option value="1m">Last Month</option>
                    <option value="3m">Last 3 Months</option>
                    <option value="6m">Last 6 Months</option>
                    <option value="1y">Last Year</option>
                  </select>
                  
                  <button className="p-3 text-theme-secondary hover:text-theme-primary border-2 border-theme rounded-xl hover:bg-gray-50 dark:hover:bg-slate-700
                                   transition-all duration-300">
                    <Filter className="w-5 h-5" />
                  </button>
                </div>
              </motion.div>

              {/* KPI Cards */}
              <motion.div 
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.2 }}
                className="grid grid-cols-1 md:grid-cols-4 gap-6 mb-8"
              >
                {transformedKpis.map((kpi, index) => {
                  const Icon = kpi.icon;
                  const isPositive = kpi.trend === 'up';
                  
                  return (
                    <motion.div 
                      key={index} 
                      initial={{ opacity: 0, y: 20 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: index * 0.1 + 0.3 }}
                      className="surface-card rounded-2xl p-6 border-2 border-theme shadow-lg 
                               hover:shadow-xl hover:border-purple-200 dark:hover:border-purple-400/50 transition-all duration-300
                               transform hover:-translate-y-1"
                      whileHover={{ scale: 1.02 }}
                    >
                      <div className="flex items-center justify-between mb-4">
                        <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-purple-600 to-indigo-600 
                                     flex items-center justify-center shadow-lg">
                          <Icon className="w-6 h-6 text-white" />
                        </div>
                        <motion.span 
                          className={`text-sm font-medium px-3 py-1 rounded-full ${
                            isPositive ? 'text-emerald-600 bg-emerald-50' : 'text-red-600 bg-red-50'
                          }`}
                          animate={{ scale: [1, 1.05, 1] }}
                          transition={{ duration: 2, repeat: Infinity }}
                        >
                          {kpi.change}
                        </motion.span>
                      </div>
                      <div>
                        <h3 className="text-3xl font-bold text-theme-primary mb-1">{kpi.value}</h3>
                        <p className="text-theme-secondary font-medium">{kpi.title}</p>
                      </div>
                    </motion.div>
                  );
                })}
              </motion.div>

              {/* Organization Galaxy */}
              <motion.div
                initial={{ opacity: 0, scale: 0.95 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ delay: 0.6, duration: 0.8 }}
              >
                <OrganizationGalaxy
                  organizations={organizations}
                  onOrganizationSelect={handleOrganizationSelect}
                  selectedOrganization={selectedOrganization}
                  loading={organizationsLoading.organizations}
                />
              </motion.div>
            </motion.div>
          )}

          {viewMode === 'detail' && selectedOrganization && (
            <OrganizationDetailView
              key="detail-view"
              organization={selectedOrganization}
              onClose={handleCloseDetail}
              onBack={handleBackToGalaxy}
            />
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
            