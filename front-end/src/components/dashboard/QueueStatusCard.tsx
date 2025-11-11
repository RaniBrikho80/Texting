import React, { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { Users, Clock, UserCheck, Activity } from 'lucide-react';
import { OnlineUsersData } from '../../types';
import { CardWrapper } from './CardWrapper';
import axios from 'axios';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../lib/auth';
import { useOrganization } from '../../lib/context';

export function QueueStatusCard() {
  const [data, setData] = useState<OnlineUsersData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const { user } = useAuth();
  const { organization } = useOrganization();
  const navigate = useNavigate();

  const fetchData = async () => {
    if (!user || !organization?.id) {
      console.log('[OnlineUsers] Missing user or organization, skipping fetch');
      return;
    }

    try {
      setLoading(true);
      setError(null);
      
      const token = localStorage.getItem('jwt_token');
      if (!token) {
        throw new Error('No authentication token found');
      }

      const headers = {
        'Authorization': `Bearer ${token}`,
        'X-Organization-ID': organization.id,
        'Accept': 'application/json'
      };

      const response = await axios.get(`${import.meta.env.VITE_API_BASE_URL}/api/v1/reporting/summary`, { headers });
      
      // Handle missing online_users data gracefully
      const onlineUsersData = response.data.summary.online_users || {
        total_online: 0,
        available_agents: 0,
        busy_agents: 0,
        total_users: 0,
        online_percentage: 0
      };
      
      setData(onlineUsersData);
    } catch (err) {
      console.error('[OnlineUsers] Error fetching metrics:', err);
      setError('Failed to load online users');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
    
    // Refresh every 30 seconds
    const interval = setInterval(fetchData, 30000);
    return () => clearInterval(interval);
  }, [user, organization?.id]);

  const getStatusColor = (percentage: number) => {
    if (percentage >= 70) return 'text-emerald-400';
    if (percentage >= 40) return 'text-amber-400';
    return 'text-red-400';
  };

  const onlinePercentage = data ? data.online_percentage : 0;

  const DonutChart = ({ data }: { data: OnlineUsersData }) => {
    const radius = 40;
    const circumference = 2 * Math.PI * radius;
    const strokeDasharray = circumference;
    const strokeDashoffset = circumference * (1 - onlinePercentage / 100);

    return (
      <div className="relative w-24 h-24 mx-auto">
        <svg className="w-24 h-24 transform -rotate-90" viewBox="0 0 100 100">
          {/* Background circle */}
          <circle
            cx="50"
            cy="50"
            r={radius}
            stroke="currentColor"
            strokeWidth="8"
            fill="none"
            className="text-theme-tertiary opacity-30"
          />
          {/* Progress circle */}
          <motion.circle
            cx="50"
            cy="50"
            r={radius}
            stroke="currentColor"
            strokeWidth="8"
            fill="none"
            className={getStatusColor(onlinePercentage)}
            strokeDasharray={strokeDasharray}
            initial={{ strokeDashoffset: circumference }}
            animate={{ strokeDashoffset }}
            transition={{ duration: 1, ease: "easeOut" }}
            strokeLinecap="round"
          />
        </svg>
        
        {/* Center text */}
        <div className="absolute inset-0 flex items-center justify-center">
          <div className="text-center">
            <div className="text-lg font-bold text-theme-primary">{data.total_online}</div>
            <div className="text-xs text-theme-tertiary">Online</div>
          </div>
        </div>
      </div>
    );
  };

  return (
    <CardWrapper
      title="User Activity"
      subtitle="Online users and agent availability"
      loading={loading}
      error={error}
      onRefresh={fetchData}
      onViewDetails={() => navigate('/agentic-calling/outbound')}
      onConfigure={() => navigate('/admin')}
    >
      {data ? (
        <div className="space-y-6">
          {/* Donut Chart */}
          <div className="flex justify-center">
            <DonutChart data={data} />
          </div>
          
          {/* Metrics Grid */}
          <div className="grid grid-cols-3 gap-4">
            <motion.div 
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.2, duration: 0.4 }}
              className="text-center"
            >
              <div className="flex items-center justify-center gap-2 mb-2">
                <UserCheck className="w-4 h-4 text-emerald-400" />
                <span className="text-xs font-medium text-theme-tertiary uppercase tracking-wide">
                  Available
                </span>
              </div>
              <div className="text-xl font-bold text-theme-primary">{data.available_agents}</div>
            </motion.div>
            
            <motion.div 
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.3, duration: 0.4 }}
              className="text-center"
            >
              <div className="flex items-center justify-center gap-2 mb-2">
                <Activity className="w-4 h-4 text-amber-400" />
                <span className="text-xs font-medium text-theme-tertiary uppercase tracking-wide">
                  Busy
                </span>
              </div>
              <div className="text-xl font-bold text-theme-primary">{data.busy_agents}</div>
            </motion.div>
            
            <motion.div 
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.4, duration: 0.4 }}
              className="text-center"
            >
              <div className="flex items-center justify-center gap-2 mb-2">
                <Users className="w-4 h-4 text-blue-400" />
                <span className="text-xs font-medium text-theme-tertiary uppercase tracking-wide">
                  Total Users
                </span>
              </div>
              <div className="text-xl font-bold text-theme-primary">
                {data.total_users}
              </div>
            </motion.div>
          </div>
        </div>
      ) : (
        <div className="text-center py-8">
          <Users className="w-12 h-12 text-theme-tertiary mx-auto mb-4" />
          <p className="text-theme-secondary">No queue data available</p>
          <Activity className="w-12 h-12 text-theme-tertiary mx-auto mb-4" />
          <h4 className="text-theme-primary font-medium mb-2">No user activity data</h4>
          <p className="text-theme-secondary text-sm">No online users found</p>
        </div>
      )}
    </CardWrapper>
  );
}