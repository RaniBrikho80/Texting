import React, { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import axios from '../../lib/axiosConfig';
import { Building2, TrendingUp, Clock, DollarSign, Calendar, Phone, Activity, ChevronRight } from 'lucide-react';

interface EnterpriseBillingStatus {
  organization_id: string;
  organization_name: string;
  is_enterprise: boolean;
  billing_model: string;
  per_minute_rate_cents: number;
  per_minute_rate_display: string;
  current_month: {
    usage_minutes: number;
    charges_dollars: number;
    charges_display: string;
  };
  services_available: string[];
  includes_all_services: boolean;
  no_call_limits: boolean;
}

interface UsageDetails {
  summary: {
    total_calls: number;
    total_seconds: number;
    total_billed_minutes: number;
    total_charges_dollars: string;
    average_call_duration_seconds: number;
  };
  by_service: Array<{
    service_type: string;
    total_calls: number;
    total_minutes: number;
    total_charges_dollars: string;
  }>;
  recent_calls: Array<{
    call_id: string;
    service_type: string;
    start_time: string;
    duration_seconds: number;
    billed_minutes: number;
    charge_dollars: string;
  }>;
}

const EnterpriseBillingDashboard: React.FC = () => {
  const [status, setStatus] = useState<EnterpriseBillingStatus | null>(null);
  const [usage, setUsage] = useState<UsageDetails | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const organizationId = localStorage.getItem('current_organization_id');

  useEffect(() => {
    if (organizationId) {
      fetchBillingData();
    }
  }, [organizationId]);

  const fetchBillingData = async () => {
    try {
      setLoading(true);
      setError(null);

      // Fetch enterprise status
      const statusResponse = await axios.get('/api/v1/billing/enterprise/status', {
        headers: {
          'X-Organization-ID': organizationId
        }
      });

      // Only fetch usage if enterprise
      if (statusResponse.data.is_enterprise) {
        const usageResponse = await axios.get('/api/v1/billing/enterprise/usage', {
          headers: {
            'X-Organization-ID': organizationId
          }
        });
        setUsage(usageResponse.data);
      }

      setStatus(statusResponse.data);
    } catch (err: any) {
      console.error('[EnterpriseBilling] Error fetching data:', err);
      setError(err.response?.data?.error || 'Failed to load billing data');
    } finally {
      setLoading(false);
    }
  };

  const formatDuration = (seconds: number): string => {
    const minutes = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${minutes}:${String(secs).padStart(2, '0')}`;
  };

  const formatDate = (dateString: string): string => {
    return new Date(dateString).toLocaleString('en-US', {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  };

  const getServiceIcon = (service: string) => {
    switch (service.toLowerCase()) {
      case 'receptionist':
        return <Phone className="w-4 h-4" />;
      case 'outbound':
        return <TrendingUp className="w-4 h-4" />;
      case 'inbound':
        return <Phone className="w-4 h-4" />;
      default:
        return <Activity className="w-4 h-4" />;
    }
  };

  if (!status?.is_enterprise) {
    return null;
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center py-12">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600"></div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-lg">
        {error}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Enterprise Header */}
      <motion.div
        initial={{ opacity: 0, y: -10 }}
        animate={{ opacity: 1, y: 0 }}
        className="bg-gradient-to-r from-indigo-600 to-blue-600 text-white p-6 rounded-xl shadow-lg"
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center space-x-3">
            <Building2 className="w-8 h-8" />
            <div>
              <h2 className="text-2xl font-bold">Enterprise Billing</h2>
              <p className="text-blue-100">Unlimited access to all Lojiq services</p>
            </div>
          </div>
          <div className="text-right">
            <p className="text-sm text-blue-100">Per-minute rate</p>
            <p className="text-3xl font-bold">{status.per_minute_rate_display}</p>
          </div>
        </div>
      </motion.div>

      {/* Current Month Summary */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <motion.div
          initial={{ opacity: 0, x: -20 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ delay: 0.1 }}
          className="bg-white p-6 rounded-lg shadow-md border border-gray-100"
        >
          <div className="flex items-center justify-between mb-2">
            <Clock className="w-5 h-5 text-gray-400" />
            <span className="text-xs text-gray-500">This Month</span>
          </div>
          <p className="text-2xl font-bold text-gray-900">
            {status.current_month.usage_minutes.toLocaleString()}
          </p>
          <p className="text-sm text-gray-600">Minutes Used</p>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, x: -20 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ delay: 0.2 }}
          className="bg-white p-6 rounded-lg shadow-md border border-gray-100"
        >
          <div className="flex items-center justify-between mb-2">
            <DollarSign className="w-5 h-5 text-gray-400" />
            <span className="text-xs text-gray-500">Current Charges</span>
          </div>
          <p className="text-2xl font-bold text-gray-900">
            {status.current_month.charges_display}
          </p>
          <p className="text-sm text-gray-600">Total This Month</p>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, x: -20 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ delay: 0.3 }}
          className="bg-white p-6 rounded-lg shadow-md border border-gray-100"
        >
          <div className="flex items-center justify-between mb-2">
            <Activity className="w-5 h-5 text-gray-400" />
            <span className="text-xs text-gray-500">Status</span>
          </div>
          <p className="text-lg font-semibold text-green-600">Active</p>
          <p className="text-sm text-gray-600">All Services Available</p>
        </motion.div>
      </div>

      {/* Usage by Service */}
      {usage && usage.by_service.length > 0 && (
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.4 }}
          className="bg-white p-6 rounded-lg shadow-md border border-gray-100"
        >
          <h3 className="text-lg font-semibold mb-4">Usage by Service</h3>
          <div className="space-y-3">
            {usage.by_service.map((service, index) => (
              <div key={index} className="flex items-center justify-between py-3 border-b border-gray-100 last:border-0">
                <div className="flex items-center space-x-3">
                  {getServiceIcon(service.service_type)}
                  <div>
                    <p className="font-medium capitalize">{service.service_type}</p>
                    <p className="text-sm text-gray-500">
                      {service.total_calls} calls · {service.total_minutes} minutes
                    </p>
                  </div>
                </div>
                <p className="font-semibold text-lg">${service.total_charges_dollars}</p>
              </div>
            ))}
          </div>
        </motion.div>
      )}

      {/* Recent Calls */}
      {usage && usage.recent_calls.length > 0 && (
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.5 }}
          className="bg-white p-6 rounded-lg shadow-md border border-gray-100"
        >
          <h3 className="text-lg font-semibold mb-4">Recent Calls</h3>
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  <th className="pb-3">Service</th>
                  <th className="pb-3">Time</th>
                  <th className="pb-3">Duration</th>
                  <th className="pb-3">Billed</th>
                  <th className="pb-3 text-right">Cost</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {usage.recent_calls.map((call, index) => (
                  <tr key={index} className="hover:bg-gray-50">
                    <td className="py-3">
                      <span className="capitalize text-sm">{call.service_type}</span>
                    </td>
                    <td className="py-3 text-sm text-gray-600">
                      {formatDate(call.start_time)}
                    </td>
                    <td className="py-3 text-sm">
                      {formatDuration(call.duration_seconds)}
                    </td>
                    <td className="py-3 text-sm">
                      {call.billed_minutes} min
                    </td>
                    <td className="py-3 text-sm font-medium text-right">
                      ${call.charge_dollars}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </motion.div>
      )}

      {/* Enterprise Benefits */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.6 }}
        className="bg-gradient-to-br from-gray-50 to-white p-6 rounded-lg border border-gray-200"
      >
        <h3 className="text-lg font-semibold mb-4">Enterprise Benefits</h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="flex items-start space-x-3">
            <ChevronRight className="w-5 h-5 text-green-500 mt-0.5" />
            <div>
              <p className="font-medium">No Call Limits</p>
              <p className="text-sm text-gray-600">Unlimited calls across all services</p>
            </div>
          </div>
          <div className="flex items-start space-x-3">
            <ChevronRight className="w-5 h-5 text-green-500 mt-0.5" />
            <div>
              <p className="font-medium">All Services Included</p>
              <p className="text-sm text-gray-600">AI Receptionist, Outbound, Custom Agents</p>
            </div>
          </div>
          <div className="flex items-start space-x-3">
            <ChevronRight className="w-5 h-5 text-green-500 mt-0.5" />
            <div>
              <p className="font-medium">Per-Minute Billing</p>
              <p className="text-sm text-gray-600">Pay only for what you use at $0.22/min</p>
            </div>
          </div>
          <div className="flex items-start space-x-3">
            <ChevronRight className="w-5 h-5 text-green-500 mt-0.5" />
            <div>
              <p className="font-medium">Priority Support</p>
              <p className="text-sm text-gray-600">24/7 dedicated enterprise support</p>
            </div>
          </div>
        </div>
      </motion.div>
    </div>
  );
};

export default EnterpriseBillingDashboard;