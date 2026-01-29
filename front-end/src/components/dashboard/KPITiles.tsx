import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Phone, TrendingUp, Clock, Target, Info } from 'lucide-react';
import { DateRange } from '../../types';
import { useAuth } from '../../lib/auth';
import { useOrganization } from '../../lib/context';
import { useTheme } from '../../contexts/ThemeContext';
import { CampaignTransferHistoryModal } from '../CampaignTransferHistoryModal';
import axios from 'axios';

interface KPITilesProps {
  dateRange: DateRange;
  campaignId?: string | null;
  campaignName?: string | null;
}

// Updated interface to match new metrics
interface DashboardMetrics {
  todayCalls: number;
  potentialDeals: number;
  avgHandleTime: number;
  transfersCompleted: number;
  subscriptionPlan?: string;
  intentIdentified?: number;
  minutesUsed?: number;
}

const isToday = (dateString: string): boolean => {
  const date = new Date(dateString);
  const today = new Date();
  return date.toDateString() === today.toDateString();
};

// Move formatTime function outside component to make it accessible
const formatTime = (seconds: number) => {
  const minutes = Math.floor(seconds / 60);
  const remainingSeconds = seconds % 60;
  return `${minutes}:${remainingSeconds.toString().padStart(2, '0')}`;
};

interface KPITileProps {
  icon: React.ComponentType<any>;
  title: string;
  value: number | string;
  color: string;
  index: number;
  showInfo?: boolean;
  infoTooltip?: string;
  isTime?: boolean;
  isText?: boolean;
  isLoading?: boolean;
  onClick?: () => void;
}

function KPITile({ icon: Icon, title, value, color, index, showInfo, infoTooltip, isTime, isText, isLoading, onClick }: KPITileProps) {
  const [showTooltip, setShowTooltip] = useState(false);

  return (
    <motion.div
      initial={{ opacity: 0, y: 20, scale: 0.9 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ 
        delay: index * 0.05, // Faster initial appearance 
        duration: 0.4, 
        ease: [0.22, 1, 0.36, 1] 
      }}
      whileHover={{ 
        scale: 1.02, 
        y: -4,
        transition: { duration: 0.2, ease: "easeOut" }
      }}
      onClick={onClick}
      className={`group relative bg-slate-800/50 backdrop-blur-xl rounded-lg sm:rounded-xl border border-slate-700/50 
               p-3 sm:p-4 shadow-[inset_0_1px_0_rgba(255,255,255,0.1),_0_4px_16px_rgba(0,0,0,0.3)]
               hover:shadow-[inset_0_1px_0_rgba(255,255,255,0.15),_0_8px_24px_rgba(0,0,0,0.4)]
               hover:border-slate-600/50 transition-all duration-300 overflow-hidden ${onClick ? 'cursor-pointer' : 'cursor-default'}`}
    >
      {/* Ambient glow */}
      <div className={`absolute inset-0 bg-gradient-to-br ${color}/10 
                     opacity-0 group-hover:opacity-100 transition-opacity duration-300 rounded-xl`} />
      
      {/* Content */}
      <div className="relative z-10 flex items-center justify-between">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2 sm:gap-3 mb-1 sm:mb-2">
            <motion.div 
              className={`w-7 h-7 sm:w-8 sm:h-8 rounded-md sm:rounded-lg bg-gradient-to-br ${color} 
                        flex items-center justify-center shadow-lg`}
              whileHover={{ scale: 1.1, rotate: 5 }}
              transition={{ type: "spring", stiffness: 300 }}
            >
              <Icon className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-white" />
            </motion.div>
            <div className="flex items-center gap-1 sm:gap-2">
              <span className="text-[10px] sm:text-xs font-medium text-slate-400 tracking-wide uppercase">
                {title}
              </span>
              {showInfo && (
                <div className="relative">
                  <motion.button
                    onMouseEnter={() => setShowTooltip(true)}
                    onMouseLeave={() => setShowTooltip(false)}
                    whileHover={{ scale: 1.1 }}
                    whileTap={{ scale: 0.9 }}
                    className="w-4 h-4 rounded-full bg-slate-600/50 hover:bg-slate-500/50 
                             flex items-center justify-center transition-all duration-200
                             border border-slate-500/30 hover:border-slate-400/50"
                  >
                    <Info className="w-2.5 h-2.5 text-slate-400 hover:text-slate-300" />
                  </motion.button>
                  
                  <AnimatePresence>
                    {showTooltip && infoTooltip && (
                      <motion.div
                        initial={{ opacity: 0, y: 10, scale: 0.95 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        exit={{ opacity: 0, y: 10, scale: 0.95 }}
                        transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                        className="absolute bottom-full left-0 sm:left-1/2 sm:-translate-x-1/2 mb-2 z-[9999]"
                      >
                        <div className="bg-slate-900/98 backdrop-blur-xl border border-slate-600/80 
                                     rounded-lg sm:rounded-xl p-3 sm:p-4 shadow-[0_25px_50px_-12px_rgba(0,0,0,0.8)] max-w-[250px] sm:max-w-xs w-64 sm:w-80">
                          <div className="flex items-start gap-3">
                            <div className="w-8 h-8 bg-gradient-to-br from-cyan-500 to-blue-600 
                                         rounded-lg flex items-center justify-center shadow-lg flex-shrink-0">
                              <Target className="w-4 h-4 text-white" />
                            </div>
                            <div>
                              <h4 className="font-semibold text-white mb-1 sm:mb-2 text-sm sm:text-base">Potential Deals</h4>
                              <p className="text-slate-300 text-xs sm:text-sm leading-relaxed">
                                {infoTooltip}
                              </p>
                            </div>
                          </div>
                          
                          {/* Tooltip arrow */}
                          <div className="absolute top-full left-8 sm:left-1/2 sm:-translate-x-1/2">
                            <div className="w-3 h-3 bg-slate-900/98 border-r border-b border-slate-600/80 
                                         transform rotate-45 -mt-1.5"></div>
                          </div>
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              )}
            </div>
          </div>
          
          <div className="flex items-baseline gap-1 sm:gap-2">
            {isLoading ? (
              <motion.div
                className="h-7 sm:h-8 w-16 sm:w-20 bg-slate-700/50 rounded"
                animate={{ opacity: [0.3, 0.7, 0.3] }}
                transition={{ duration: 1.5, repeat: Infinity, ease: "easeInOut" }}
              />
            ) : (
              <motion.span 
                className="text-xl sm:text-2xl font-bold text-white tabular-nums"
                key={value} // Trigger animation on value change
                initial={{ scale: 1.1, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                transition={{ duration: 0.15, ease: "easeOut" }} // 150ms fade-in
              >
                {isTime && typeof value === 'number' ? formatTime(value) : 
                 isText ? value :
                 typeof value === 'number' ? value.toLocaleString() : value}
              </motion.span>
            )}
          </div>
        </div>
      </div>

      {/* Shimmer effect */}
      <motion.div
        className="absolute inset-0 bg-gradient-to-r from-transparent via-white/8 to-transparent 
                 rounded-xl opacity-0 pointer-events-none"
        animate={{
          x: ['-100%', '100%'],
          opacity: [0, 0.6, 0]
        }}
        transition={{
          duration: 2,
          repeat: Infinity,
          repeatDelay: 6,
          ease: "easeInOut"
        }}
      />
    </motion.div>
  );
}

export function KPITiles({ dateRange, campaignId, campaignName }: KPITilesProps) {
  const { user } = useAuth();
  const { organization } = useOrganization();
  const { theme } = useTheme();
  const [data, setData] = useState<DashboardMetrics | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  
  // Transfer modal state
  const [showTransferModal, setShowTransferModal] = useState(false);
  const [activeCampaignForTransfers, setActiveCampaignForTransfers] = useState<string | null>(null);
  
  // Individual tile loading states for progressive loading
  const [tileLoadingStates, setTileLoadingStates] = useState({
    todayCalls: true,
    avgHandleTime: true,
    transfers: true,
    subscriptionPlan: true
  });

  const getDateRangeStartDate = (range: DateRange): string => {
    const today = new Date();
    
    switch (range) {
      case 'today':
        return today.toISOString().split('T')[0];
      case '7days': {
        const sevenDaysAgo = new Date();
        sevenDaysAgo.setDate(today.getDate() - 7);
        return sevenDaysAgo.toISOString().split('T')[0];
      }
      case '30days': {
        const thirtyDaysAgo = new Date();
        thirtyDaysAgo.setDate(today.getDate() - 30);
        return thirtyDaysAgo.toISOString().split('T')[0];
      }
      case 'ytd': {
        const startOfYear = new Date(today.getFullYear(), 0, 1);
        return startOfYear.toISOString().split('T')[0];
      }
      case 'last_campaign': {
        const thirtyDaysAgo = new Date();
        thirtyDaysAgo.setDate(today.getDate() - 30);
        return thirtyDaysAgo.toISOString().split('T')[0];
      }
      default:
        return today.toISOString().split('T')[0];
    }
  };

  const fetchData = async () => {
    if (!user || !organization?.id) {
      console.log('[KPITiles] Missing user or organization, skipping fetch');
      return;
    }

    try {
      // Show skeletons immediately
      setLoading(false);
      setError(null);
      
      // Reset tile loading states (but keep existing data visible)
      setTileLoadingStates({
        todayCalls: true,
        avgHandleTime: true,
        transfers: true,
        subscriptionPlan: true
      });
      
      const token = localStorage.getItem('jwt_token');
      if (!token) {
        throw new Error('No authentication token found');
      }

      const headers = {
        'Authorization': `Bearer ${token}`,
        'X-Organization-ID': organization.id,
        'Accept': 'application/json'
      };

      const apiBase = import.meta.env.VITE_API_BASE_URL || '';
      
      // If a specific campaignId is provided, fetch metrics for that campaign
      if (campaignId) {
        const campaignRequest = axios.get(
          `${apiBase}/api/v1/reporting/campaign/${campaignId}`, 
          { headers }
        ).catch(err => {
          console.warn('[KPITiles] Campaign specific failed:', err);
          return { data: { success: false, data: null } };
        });

        const reportingRequest = axios.get(
          `${apiBase}/api/v1/reporting/summary?range=ytd`, 
          { headers }
        ).catch(err => {
          console.warn('[KPITiles] Reporting summary failed:', err);
          return { data: null };
        });

        const [campaignResponse, reportingResponse] = await Promise.all([
          campaignRequest,
          reportingRequest
        ]);

        const campaignData = campaignResponse.data?.data;
        const reportingData = reportingResponse.data?.summary || {};
        const subscriptionPlan = reportingData.billing_metrics?.subscription_plan || 'Standard';
        
        if (campaignData && campaignData.metrics) {
          const metrics = campaignData.metrics;
          
          // Update data and mark tiles as loaded progressively
          setData({
            todayCalls: metrics.total_calls || 0,
            potentialDeals: 0,
            avgHandleTime: metrics.avg_duration_sec || 0,
            transfersCompleted: metrics.transfers_completed || 0,
            subscriptionPlan: subscriptionPlan,
            intentIdentified: metrics.intent_identified || 0,
            minutesUsed: 0
          });
          
          // Mark all tiles as loaded
          setTileLoadingStates({
            todayCalls: false,
            avgHandleTime: false,
            transfers: false,
            subscriptionPlan: false
          });
          
          console.log('[KPITiles] Campaign-specific metrics loaded for campaign', campaignId, metrics);
        } else {
          // If campaign data failed but we have a subscription plan, preserve existing data
          console.warn('[KPITiles] Campaign data not available, preserving existing values');
          
          // Only update subscription plan if we got it from reporting
          setData(prev => ({
            todayCalls: prev?.todayCalls || 0,
            potentialDeals: prev?.potentialDeals || 0,
            avgHandleTime: prev?.avgHandleTime || 0,
            transfersCompleted: prev?.transfersCompleted || 0,
            intentIdentified: prev?.intentIdentified || 0,
            minutesUsed: prev?.minutesUsed || 0,
            subscriptionPlan: subscriptionPlan
          }));
          
          // Mark tiles as loaded to stop skeleton
          setTileLoadingStates({
            todayCalls: false,
            avgHandleTime: false,
            transfers: false,
            subscriptionPlan: false
          });
        }
      } else if (dateRange === 'last_campaign') {
        // For 'last_campaign' (no specific ID), fetch latest campaign metrics
        const campaignRequest = axios.get(
          `${apiBase}/api/v1/reporting/campaign/latest`, 
          { headers }
        ).catch(err => {
          console.warn('[KPITiles] Campaign latest failed:', err);
          return { data: { success: false, data: null } };
        });

        const reportingRequest = axios.get(
          `${apiBase}/api/v1/reporting/summary?range=ytd`, 
          { headers }
        ).catch(err => {
          console.warn('[KPITiles] Reporting summary failed:', err);
          return { data: null };
        });

        const [campaignResponse, reportingResponse] = await Promise.all([
          campaignRequest,
          reportingRequest
        ]);

        const campaignData = campaignResponse.data?.data;
        const reportingData = reportingResponse.data?.summary || {};
        const subscriptionPlan = reportingData.billing_metrics?.subscription_plan || 'Standard';
        
        if (campaignData && campaignData.metrics) {
          const metrics = campaignData.metrics;
          
          // Update data and mark tiles as loaded progressively
          setData({
            todayCalls: metrics.total_calls || 0,
            potentialDeals: 0,
            avgHandleTime: metrics.avg_duration_sec || 0,
            transfersCompleted: metrics.transfers_completed || 0,
            subscriptionPlan: subscriptionPlan,
            intentIdentified: metrics.intent_identified || 0,
            minutesUsed: 0
          });
          
          // Mark all tiles as loaded
          setTileLoadingStates({
            todayCalls: false,
            avgHandleTime: false,
            transfers: false,
            subscriptionPlan: false
          });
          
          console.log('[KPITiles] Latest campaign metrics loaded:', metrics);
        } else {
          // If campaign data failed but we have a subscription plan, preserve existing data
          console.warn('[KPITiles] Latest campaign data not available, preserving existing values');
          
          // Only update subscription plan if we got it from reporting
          setData(prev => ({
            todayCalls: prev?.todayCalls || 0,
            potentialDeals: prev?.potentialDeals || 0,
            avgHandleTime: prev?.avgHandleTime || 0,
            transfersCompleted: prev?.transfersCompleted || 0,
            intentIdentified: prev?.intentIdentified || 0,
            minutesUsed: prev?.minutesUsed || 0,
            subscriptionPlan: subscriptionPlan
          }));
          
          // Mark tiles as loaded to stop skeleton
          setTileLoadingStates({
            todayCalls: false,
            avgHandleTime: false,
            transfers: false,
            subscriptionPlan: false
          });
        }
      } else {
        // For other date ranges, use the standard reporting summary
        const startDate = getDateRangeStartDate(dateRange);
        
        const reportingSummaryRequest = axios.get(`${apiBase}/api/v1/reporting/summary?range=${dateRange}`, { headers });
        const potentialDealsRequest = axios.get(`${apiBase}/api/v1/potential_deals?start_date=${startDate}&limit=100`, { headers });

        // Execute requests concurrently
        const [reportingResponse, dealsResponse] = await Promise.all([
          reportingSummaryRequest.catch(err => {
            console.warn('[KPITiles] Reporting summary failed:', err);
            return { data: null };
          }),
          potentialDealsRequest.catch(err => {
            console.warn('[KPITiles] Potential deals failed:', err);
            return { data: { data: [] } };
          })
        ]);

        // The API response contains the data under 'summary'
        const reportingData = reportingResponse.data?.summary || {};
        const dealsData = dealsResponse.data?.data || [];

        console.log('[KPITiles] Reporting data structure:', reportingData);
        console.log('[KPITiles] Billing metrics:', reportingData.billing_metrics);

        // Use billing_metrics data if available, fallback to old logic
        let todayCalls = 0;
        let avgHandleTime = 0;
        let minutesUsed = 0;
        let subscriptionPlan = 'Standard';
        let transfersCompleted = 0;
        let intentIdentified = 0;
        
        if (reportingData.billing_metrics) {
          // New enhanced data from backend
          todayCalls = reportingData.billing_metrics.total_calls || 0;
          avgHandleTime = reportingData.billing_metrics.avg_duration_sec || 0;
          minutesUsed = reportingData.billing_metrics.minutes_used || 0;
          subscriptionPlan = reportingData.billing_metrics.subscription_plan || 'Standard';
        } else {
          // Fallback to old calculation method
          todayCalls = reportingData.talk_time?.total_calls ||
                        reportingData.autodialer?.total_calls || 
                        reportingData.leads?.total_leads || 0;
          
          // Parse avg handle time from formatted string or use raw seconds
          if (reportingData.talk_time?.average_duration_formatted) {
            const formatted = reportingData.talk_time.average_duration_formatted;
            const [minutes, seconds] = formatted.split(':').map(Number);
            avgHandleTime = (minutes * 60) + (seconds || 0);
          } else if (reportingData.talk_time?.avg_call_sec) {
            avgHandleTime = reportingData.talk_time.avg_call_sec;
          }
          
          // Calculate minutes used from total seconds
          if (reportingData.talk_time?.total_today_sec) {
            minutesUsed = Math.round(reportingData.talk_time.total_today_sec / 60);
          }
        }
        
        // For non-campaign views, get transfers and intent from reporting data
        transfersCompleted = reportingData.transfers?.successful || 0;
        
        // Count intent from calls in this date range (aggregate, not campaign-specific)
        intentIdentified = 0; // Will show 0 for aggregated views, only campaign view shows intent

        const potentialDeals = dealsData.filter((deal: any) => 
          deal.ai_confidence > 70 && 
          isToday(deal.call_datetime)
        ).length;

        console.log('[KPITiles] Metrics extracted:', { 
          todayCalls, 
          avgHandleTime,
          minutesUsed,
          subscriptionPlan,
          transfersCompleted,
          intentIdentified
        });

        setData({
          todayCalls,
          potentialDeals,
          avgHandleTime,
          transfersCompleted,
          subscriptionPlan,
          intentIdentified,
          minutesUsed
        });
        
        // Mark all tiles as loaded
        setTileLoadingStates({
          todayCalls: false,
          avgHandleTime: false,
          transfers: false,
          subscriptionPlan: false
        });
      }

    } catch (err) {
      console.error('[KPITiles] Error fetching metrics:', err);
      setError('Failed to load dashboard metrics');
      // Even on error, mark tiles as loaded (will show zero values)
      setTileLoadingStates({
        todayCalls: false,
        avgHandleTime: false,
        transfers: false,
        subscriptionPlan: false
      });
    }
  };

  useEffect(() => {
    fetchData();
  }, [user, organization?.id, dateRange, campaignId]);


  // Industry types that show "Intent Identified" instead of "Transfers"
  const intentIndustries = ['marijuana_dispensary', 'retail'];
  const showIntentIdentified = intentIndustries.includes(organization?.organization_type || '');

  // Handler for opening transfer modal (only works when viewing a specific campaign)
  const handleTransfersClick = () => {
    if (!showIntentIdentified && campaignId) {
      setActiveCampaignForTransfers(campaignId);
      setShowTransferModal(true);
    }
  };

  // Show skeleton when data hasn't loaded yet (data is null means first load)
  const isInitialLoading = data === null;
  
  // Always build tiles array (even when data is loading/null)
  const kpiTiles = [
    {
      icon: Phone,
      title: 'Total Calls',
      value: data?.todayCalls || 0,
      color: theme === 'dark' ? 'from-emerald-500 to-emerald-600' : 'from-emerald-400 to-green-500',
      showInfo: false,
      infoTooltip: undefined,
      isTime: false,
      isText: false,
      isLoading: isInitialLoading || tileLoadingStates.todayCalls,
      onClick: undefined
    },
    {
      icon: Clock,
      title: 'Average Duration',
      value: data?.avgHandleTime || 0,
      color: theme === 'dark' ? 'from-blue-500 to-blue-600' : 'from-blue-400 to-cyan-500',
      isTime: true,
      showInfo: false,
      infoTooltip: undefined,
      isText: false,
      isLoading: isInitialLoading || tileLoadingStates.avgHandleTime,
      onClick: undefined
    },
    {
      icon: TrendingUp,
      title: showIntentIdentified ? 'Intent Identified' : 'Transfers',
      value: showIntentIdentified ? (data?.intentIdentified || 0) : (data?.transfersCompleted || 0),
      color: theme === 'dark' ? 'from-purple-500 to-purple-600' : 'from-purple-400 to-pink-500',
      showInfo: false,
      infoTooltip: undefined,
      isTime: false,
      isText: false,
      isLoading: isInitialLoading || tileLoadingStates.transfers,
      onClick: !showIntentIdentified && campaignId ? handleTransfersClick : undefined
    },
    {
      icon: Target,
      title: 'Current Plan',
      value: data?.subscriptionPlan || 'Standard',
      color: theme === 'dark' ? 'from-amber-500 to-amber-600' : 'from-amber-400 to-orange-500',
      isText: true,
      showInfo: false,
      infoTooltip: undefined,
      isTime: false,
      isLoading: isInitialLoading || tileLoadingStates.subscriptionPlan,
      onClick: undefined
    }
  ];

  if (error) {
    return (
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="bg-slate-800/30 backdrop-blur-xl rounded-lg sm:rounded-xl border border-red-500/50 
                                p-3 sm:p-4 h-20 sm:h-24 flex flex-col items-center justify-center">
            <span className="text-red-300 text-xs mb-1">API Error</span>
            <button 
              onClick={fetchData}
              className="text-xs text-red-400 hover:text-red-300 underline"
            >
              Retry
            </button>
          </div>
        ))}
      </div>
    );
  }

  return (
    <>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        {kpiTiles.map((tile, index) => (
          <KPITile
            key={tile.title}
            icon={tile.icon}
            title={tile.title}
            value={tile.value}
            color={tile.color}
            index={index}
            showInfo={tile.showInfo}
            infoTooltip={tile.infoTooltip}
            isTime={tile.isTime}
            isText={tile.isText}
            isLoading={tile.isLoading}
            onClick={tile.onClick}
          />
        ))}
      </div>

      {/* Transfer History Modal */}
      {showTransferModal && activeCampaignForTransfers && organization && (
        <CampaignTransferHistoryModal
          isOpen={showTransferModal}
          onClose={() => {
            setShowTransferModal(false);
            setActiveCampaignForTransfers(null);
          }}
          campaignId={activeCampaignForTransfers}
          campaignName={campaignName || 'Campaign Transfers'}
        />
      )}
    </>
  );
}