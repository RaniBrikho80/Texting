import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { BarChart3, TrendingUp, Users, ArrowRight } from 'lucide-react';
import { QualityMetricData, DateRange } from '../../types';
import { CardWrapper } from './CardWrapper';
import dashboardMockApi from '../../services/dashboardMockApi';
import { useNavigate } from 'react-router-dom';

interface QualityMetricsCardProps {
  dateRange: DateRange;
}

export function QualityMetricsCard({ dateRange }: QualityMetricsCardProps) {
  const [data, setData] = useState<QualityMetricData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedMetric, setSelectedMetric] = useState<'csat' | 'firstCallResolution' | 'transfersPerCall'>('csat');
  const navigate = useNavigate();

  const fetchData = async () => {
    try {
      setLoading(true);
      setError(null);
      const qualityData = await dashboardMockApi.qualityMetrics(dateRange);
      setData(qualityData);
    } catch (err) {
      setError('Failed to load quality metrics');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, [dateRange]);

  const metrics = [
    {
      key: 'csat' as const,
      label: 'CSAT',
      color: 'from-emerald-400 to-emerald-500',
      format: (value: number) => `${value.toFixed(1)}%`
    },
    {
      key: 'firstCallResolution' as const,
      label: 'FCR',
      color: 'from-blue-400 to-blue-500',
      format: (value: number) => `${value.toFixed(1)}%`
    },
    {
      key: 'transfersPerCall' as const,
      label: 'Transfers',
      color: 'from-purple-400 to-purple-500',
      format: (value: number) => value.toFixed(2)
    }
  ];

  const SimpleLineChart = ({ data, color }: { data: Array<{ date: string; value: number }>, color: string }) => {
    const maxValue = Math.max(...data.map(d => d.value));
    const minValue = Math.min(...data.map(d => d.value));
    const range = maxValue - minValue || 1;
    
    const points = data.map((point, index) => {
      const x = (index / (data.length - 1)) * 100;
      const y = 100 - ((point.value - minValue) / range) * 100;
      return `${x},${y}`;
    }).join(' ');

    return (
      <div className="relative h-16 w-full">
        <svg className="w-full h-full" viewBox="0 0 100 100" preserveAspectRatio="none">
          {/* Grid lines */}
          <defs>
            <pattern id="grid" width="20" height="20" patternUnits="userSpaceOnUse">
              <path d="M 20 0 L 0 0 0 20" fill="none" stroke="rgb(71 85 105 / 0.2)" strokeWidth="0.5"/>
            </pattern>
          </defs>
          <rect width="100" height="100" fill="url(#grid)" />
          
          {/* Area under curve */}
          <motion.path
            d={`M 0,100 L ${points} L 100,100 Z`}
            fill={`url(#gradient-${selectedMetric})`}
            initial={{ opacity: 0 }}
            animate={{ opacity: 0.3 }}
            transition={{ duration: 0.8, ease: "easeOut" }}
          />
          
          {/* Line */}
          <motion.polyline
            points={points}
            fill="none"
            stroke={`url(#gradient-${selectedMetric})`}
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            initial={{ pathLength: 0 }}
            animate={{ pathLength: 1 }}
            transition={{ duration: 1.2, ease: "easeOut" }}
          />
          
          {/* Gradient definition */}
          <defs>
            <linearGradient id={`gradient-${selectedMetric}`} x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor={color.includes('emerald') ? '#10B981' : 
                                          color.includes('blue') ? '#3B82F6' : '#8B5CF6'} />
              <stop offset="100%" stopColor={color.includes('emerald') ? '#059669' : 
                                            color.includes('blue') ? '#1D4ED8' : '#7C3AED'} />
            </linearGradient>
          </defs>
        </svg>
        
        {/* Data points */}
        {data.map((point, index) => (
          <motion.div
            key={index}
            className="absolute w-2 h-2 bg-white rounded-full shadow-lg cursor-pointer
                     hover:scale-150 transition-transform duration-200"
            style={{
              left: `${(index / (data.length - 1)) * 100}%`,
              top: `${100 - ((point.value - minValue) / range) * 100}%`,
              transform: 'translate(-50%, -50%)'
            }}
            initial={{ scale: 0 }}
            animate={{ scale: 1 }}
            transition={{ delay: 0.5 + index * 0.1, duration: 0.3 }}
            title={`${point.date}: ${metrics.find(m => m.key === selectedMetric)?.format(point.value)}`}
          />
        ))}
      </div>
    );
  };

  return (
    <CardWrapper
      title="Quality Metrics"
      subtitle="Performance indicators and trends"
      loading={loading}
      error={error}
      onRefresh={fetchData}
      onViewDetails={() => navigate('/admin')}
    >
      {data ? (
        <div className="space-y-6">
          {/* Metric Selector */}
          <div className="flex items-center gap-2">
            {metrics.map((metric) => {
              const isSelected = selectedMetric === metric.key;
              const currentData = data[metric.key];
              const latestValue = currentData[currentData.length - 1]?.value || 0;
              
              return (
                <motion.button
                  key={metric.key}
                  onClick={() => setSelectedMetric(metric.key)}
                  whileHover={{ scale: 1.02 }}
                  whileTap={{ scale: 0.98 }}
                  className={`flex-1 p-3 rounded-lg border transition-all duration-200 text-center
                           ${isSelected 
                             ? 'bg-slate-700/50 border-slate-500/50 text-white' 
                             : 'bg-slate-800/30 border-slate-700/30 text-slate-400 hover:text-white hover:bg-slate-700/30'
                           }`}
                >
                  <div className="text-xs font-medium uppercase tracking-wide mb-1">
                    {metric.label}
                  </div>
                  <div className="text-lg font-bold">
                    {metric.format(latestValue)}
                  </div>
                </motion.button>
              );
            })}
          </div>
          
          {/* Chart */}
          <div className="relative">
            <AnimatePresence mode="wait">
              <motion.div
                key={selectedMetric}
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -20 }}
                transition={{ duration: 0.3 }}
              >
                <SimpleLineChart 
                  data={data[selectedMetric]} 
                  color={metrics.find(m => m.key === selectedMetric)?.color || 'from-blue-400 to-blue-500'} 
                />
              </motion.div>
            </AnimatePresence>
          </div>
          
          {/* Summary Stats */}
          <div className="grid grid-cols-3 gap-4 pt-2 border-t border-slate-600/30">
            {(() => {
              const currentData = data[selectedMetric];
              const currentMetric = metrics.find(m => m.key === selectedMetric);
              const values = currentData.map(d => d.value);
              const avg = values.reduce((a, b) => a + b, 0) / values.length;
              const max = Math.max(...values);
              const min = Math.min(...values);
              
              return [
                { label: 'Average', value: currentMetric?.format(avg) || '0' },
                { label: 'Best', value: currentMetric?.format(max) || '0' },
                { label: 'Lowest', value: currentMetric?.format(min) || '0' }
              ].map((stat, i) => (
                <motion.div
                  key={stat.label}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.2 + i * 0.1 }}
                  className="text-center"
                >
                  <div className="text-xs text-slate-400 mb-1">{stat.label}</div>
                  <div className="text-sm font-semibold text-white">{stat.value}</div>
                </motion.div>
              ));
            })()}
          </div>
        </div>
      ) : (
        <div className="text-center py-8">
          <BarChart3 className="w-12 h-12 text-slate-400 mx-auto mb-4" />
          <p className="text-slate-400">No quality data available</p>
        </div>
      )}
    </CardWrapper>
  );
}