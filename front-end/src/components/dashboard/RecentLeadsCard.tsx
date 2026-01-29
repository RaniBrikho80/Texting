import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { User, TrendingUp, ExternalLink, Plus } from 'lucide-react';
import { LeadSummary } from '../../types';
import { CardWrapper } from './CardWrapper';
import dashboardMockApi from '../../services/dashboardMockApi';
import { useNavigate } from 'react-router-dom';

export function RecentLeadsCard() {
  const [data, setData] = useState<LeadSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const navigate = useNavigate();

  const fetchData = async () => {
    try {
      setLoading(true);
      setError(null);
      // Remove mock data - set empty array instead
      setData([]);
    } catch (err) {
      setError('Failed to load recent leads');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  const getStatusColor = (status: LeadSummary['status']) => {
    switch (status) {
      case 'new': return 'badge-info';
      case 'contacted': return 'badge-warning';
      case 'qualified': return 'badge-purple';
      case 'converted': return 'badge-success';
      case 'lost': return 'badge-error';
      default: return 'badge-neutral';
    }
  };

  const formatTimeAgo = (isoString: string) => {
    const now = new Date();
    const added = new Date(isoString);
    const diffInHours = Math.floor((now.getTime() - added.getTime()) / (1000 * 60 * 60));
    
    if (diffInHours < 1) return 'Just now';
    if (diffInHours < 24) return `${diffInHours}h ago`;
    return `${Math.floor(diffInHours / 24)}d ago`;
  };

  return (
    <CardWrapper
      title="Recent Leads"
      subtitle="Latest lead activity"
      loading={loading}
      error={error}
      onRefresh={fetchData}
      onViewDetails={() => navigate('/potential-deals')}
    >
      {data.length === 0 ? (
        <motion.div
          initial={{ opacity: 0, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
          className="text-center py-8"
        >
          <User className="w-12 h-12 text-theme-tertiary mx-auto mb-4" />
          <h4 className="text-theme-primary font-medium mb-2">No recent leads</h4>
          <p className="text-theme-secondary text-sm">Lead data will appear here when available</p>
        </motion.div>
      ) : (
        <div className="space-y-3">
          <AnimatePresence>
            {data.map((lead, index) => (
              <motion.div
                key={lead.id}
                initial={{ opacity: 0, x: -20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: 20 }}
                transition={{ delay: index * 0.1, duration: 0.4 }}
                whileHover={{ scale: 1.02, x: 4 }}
                onClick={() => navigate('/potential-deals')}
                className="group p-3 rounded-lg bg-slate-700/30 hover:bg-slate-700/50 
                         border border-slate-600/30 hover:border-slate-500/50
                         transition-all duration-200 cursor-pointer"
              >
                <div className="flex items-center justify-between">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-3">
                      <motion.div 
                        className="w-8 h-8 bg-blue-100 dark:bg-gradient-to-br dark:from-blue-500/20 dark:to-indigo-500/20 
                                 rounded-lg flex items-center justify-center border border-blue-300 dark:border-blue-400/30"
                        whileHover={{ scale: 1.1, rotate: 5 }}
                      >
                        <User className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                      </motion.div>
                      
                      <div className="min-w-0 flex-1">
                        <h4 className="text-sm font-medium text-theme-primary truncate">
                          {lead.name}
                        </h4>
                        <div className="flex items-center gap-2 mt-1">
                          <span className="text-xs text-theme-secondary">{lead.source}</span>
                          <span className="text-theme-tertiary">•</span>
                          <span className="text-xs text-theme-secondary">
                            {formatTimeAgo(lead.addedAt)}
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>
                  
                  <div className="flex items-center gap-2 ml-3">
                    <span className={`inline-flex items-center px-2 py-1 rounded-full text-xs 
                                   font-medium border ${getStatusColor(lead.status)}`}>
                      {lead.status.charAt(0).toUpperCase() + lead.status.slice(1)}
                    </span>
                    <motion.div
                      className="opacity-0 group-hover:opacity-100 transition-opacity"
                      whileHover={{ scale: 1.1 }}
                    >
                      <ExternalLink className="w-4 h-4 text-theme-tertiary" />
                    </motion.div>
                  </div>
                </div>
              </motion.div>
            ))}
          </AnimatePresence>
        </div>
      )}
    </CardWrapper>
  );
}