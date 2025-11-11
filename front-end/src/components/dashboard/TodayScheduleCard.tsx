import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Calendar, Clock, Phone, Video, User } from 'lucide-react';
import { ScheduleItem } from '../../types';
import { CardWrapper } from './CardWrapper';
import dashboardMockApi from '../../services/dashboardMockApi';
import { useNavigate } from 'react-router-dom';

export function TodayScheduleCard() {
  const [data, setData] = useState<ScheduleItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const navigate = useNavigate();

  const fetchData = async () => {
    try {
      setLoading(true);
      setError(null);
      setData([]);
    } catch (err) {
      setError('Failed to load schedule');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  const formatTime = (isoString: string) => {
    return new Date(isoString).toLocaleTimeString([], {
      hour: 'numeric',
      minute: '2-digit',
      hour12: true
    });
  };

  const getPriorityColor = (priority: string) => {
    switch (priority) {
      case 'high': return 'border-l-red-500 bg-red-500/10';
      case 'medium': return 'border-l-amber-500 bg-amber-500/10';
      case 'low': return 'border-l-emerald-500 bg-emerald-500/10';
      default: return 'border-l-slate-500 bg-slate-500/10';
    }
  };

  const getTypeIcon = (type: string) => {
    return type === 'meeting' ? Video : Phone;
  };

  return (
    <CardWrapper
      title="Today's Schedule"
      subtitle="Upcoming callbacks and meetings"
      loading={loading}
      error={error}
      onRefresh={fetchData}
      onViewDetails={() => navigate('/scheduler')}
    >
      {data.length === 0 ? (
        <motion.div
          initial={{ opacity: 0, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
          className="text-center py-8"
        >
          <Calendar className="w-12 h-12 text-theme-tertiary mx-auto mb-4" />
          <h4 className="text-theme-primary font-medium mb-2">No upcoming callbacks</h4>
          <p className="text-theme-secondary text-sm">Add a follow-up in Scheduler</p>
        </motion.div>
      ) : (
        <div className="space-y-3 max-h-80 overflow-y-auto">
          <AnimatePresence>
            {data.slice(0, 5).map((item, index) => {
              const TypeIcon = getTypeIcon(item.type);
              
              return (
                <motion.div
                  key={item.id}
                  initial={{ opacity: 0, x: -20 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: 20 }}
                  transition={{ delay: index * 0.1, duration: 0.4 }}
                  whileHover={{ scale: 1.02, x: 4 }}
                  className={`relative p-4 rounded-lg border-l-4 cursor-pointer
                           transition-all duration-200 ${getPriorityColor(item.priority)}`}
                >
                  <div className="flex items-center gap-3">
                    <motion.div 
                      className="w-8 h-8 surface-muted rounded-lg flex items-center justify-center"
                      whileHover={{ scale: 1.1, rotate: 5 }}
                    >
                      <TypeIcon className="w-4 h-4 text-theme-secondary" />
                    </motion.div>
                    
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between">
                        <h4 className="text-sm font-medium text-theme-primary truncate">
                          {item.title}
                        </h4>
                        <span className="text-xs text-theme-tertiary ml-2">
                          {formatTime(item.time)}
                        </span>
                      </div>
                      <div className="flex items-center gap-2 mt-1">
                        <User className="w-3 h-3 text-theme-tertiary" />
                        <span className="text-xs text-theme-secondary truncate">
                          {item.leadName}
                        </span>
                      </div>
                    </div>
                  </div>
                </motion.div>
              );
            })}
          </AnimatePresence>
          
          {data.length > 5 && (
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              className="text-center pt-2"
            >
              <button 
                onClick={() => navigate('/scheduler')}
                className="text-theme-tertiary hover:text-theme-primary text-xs transition-colors"
              >
                +{data.length - 5} more items
              </button>
            </motion.div>
          )}
        </div>
      )}
    </CardWrapper>
  );
}