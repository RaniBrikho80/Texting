import { useState, useEffect, useCallback, useRef } from 'react';
import { 
  billingAPIClient, 
  UsageDashboardResponse, 
  QuotaStatusResponse, 
  PlanInfoResponse,
  CallHistoryResponse,
  UsageAnalyticsResponse,
  ValidationStatsResponse,
  AvailablePlansResponse
} from '../services/billingApi';

interface UseBillingDataReturn {
  usageData: UsageDashboardResponse['data'] | null;
  quotaStatus: QuotaStatusResponse['data'] | null;
  planInfo: PlanInfoResponse['data'] | null;
  callHistory: CallHistoryResponse['data'] | null;
  analytics: UsageAnalyticsResponse['data'] | null;
  validationStats: ValidationStatsResponse['data'] | null;
  availablePlans: AvailablePlansResponse['data'] | null;
  loading: {
    usage: boolean;
    quota: boolean;
    plan: boolean;
    history: boolean;
    analytics: boolean;
    validation: boolean;
    plans: boolean;
  };
  error: {
    usage: string | null;
    quota: string | null;
    plan: string | null;
    history: string | null;
    analytics: string | null;
    validation: string | null;
    plans: string | null;
  };
  lastUpdated: Date | null;
  refreshAll: () => Promise<void>;
  refreshUsage: () => Promise<void>;
  refreshQuota: () => Promise<void>;
}

export function useBillingData(organizationId: string): UseBillingDataReturn {
  // State management
  const [usageData, setUsageData] = useState<UsageDashboardResponse['data'] | null>(null);
  const [quotaStatus, setQuotaStatus] = useState<QuotaStatusResponse['data'] | null>(null);
  const [planInfo, setPlanInfo] = useState<PlanInfoResponse['data'] | null>(null);
  const [callHistory, setCallHistory] = useState<CallHistoryResponse['data'] | null>(null);
  const [analytics, setAnalytics] = useState<UsageAnalyticsResponse['data'] | null>(null);
  const [validationStats, setValidationStats] = useState<ValidationStatsResponse['data'] | null>(null);
  const [availablePlans, setAvailablePlans] = useState<AvailablePlansResponse['data'] | null>(null);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);

  const [loading, setLoading] = useState({
    usage: true,
    quota: true,
    plan: true,
    history: true,
    analytics: true,
    validation: true,
    plans: true,
  });

  const [error, setError] = useState({
    usage: null as string | null,
    quota: null as string | null,
    plan: null as string | null,
    history: null as string | null,
    analytics: null as string | null,
    validation: null as string | null,
    plans: null as string | null,
  });

  // Fetch usage dashboard
  const fetchUsageData = useCallback(async () => {
    if (!organizationId) return;
    
    try {
      setLoading(prev => ({ ...prev, usage: true }));
      setError(prev => ({ ...prev, usage: null }));
      
      const response = await billingAPIClient.getUsageDashboard(organizationId);
      setUsageData(response.data);
    } catch (err) {
      console.error('Error fetching usage data:', err);
      setError(prev => ({ ...prev, usage: 'Failed to load usage data. Click refresh to retry.' }));
    } finally {
      setLoading(prev => ({ ...prev, usage: false }));
    }
  }, [organizationId]);

  // Fetch quota status
  const fetchQuotaStatus = useCallback(async () => {
    if (!organizationId) return;
    
    try {
      setLoading(prev => ({ ...prev, quota: true }));
      setError(prev => ({ ...prev, quota: null }));
      
      const response = await billingAPIClient.getQuotaStatus(organizationId);
      setQuotaStatus(response.data);
    } catch (err) {
      console.error('Error fetching quota status:', err);
      setError(prev => ({ ...prev, quota: 'Failed to load quota status' }));
    } finally {
      setLoading(prev => ({ ...prev, quota: false }));
    }
  }, [organizationId]);

  // Fetch plan information
  const fetchPlanInfo = useCallback(async () => {
    if (!organizationId) return;
    
    try {
      setLoading(prev => ({ ...prev, plan: true }));
      setError(prev => ({ ...prev, plan: null }));
      
      const response = await billingAPIClient.getPlanInfo(organizationId);
      setPlanInfo(response.data);
    } catch (err) {
      console.error('Error fetching plan info:', err);
      setError(prev => ({ ...prev, plan: 'Failed to load plan information. Click refresh to retry.' }));
    } finally {
      setLoading(prev => ({ ...prev, plan: false }));
    }
  }, [organizationId]);

  // Fetch call history
  const fetchCallHistory = useCallback(async () => {
    if (!organizationId) return;
    
    try {
      setLoading(prev => ({ ...prev, history: true }));
      setError(prev => ({ ...prev, history: null }));
      
      const response = await billingAPIClient.getCallHistory(organizationId, 1, 50);
      setCallHistory(response.data);
    } catch (err) {
      console.error('Error fetching call history:', err);
      setError(prev => ({ ...prev, history: 'Failed to load call history' }));
    } finally {
      setLoading(prev => ({ ...prev, history: false }));
    }
  }, [organizationId]);

  // Fetch analytics
  const fetchAnalytics = useCallback(async () => {
    if (!organizationId) return;
    
    try {
      setLoading(prev => ({ ...prev, analytics: true }));
      setError(prev => ({ ...prev, analytics: null }));
      
      const response = await billingAPIClient.getUsageAnalytics(organizationId, 3);
      setAnalytics(response.data);
    } catch (err) {
      console.error('Error fetching analytics:', err);
      setError(prev => ({ ...prev, analytics: 'Failed to load analytics data' }));
    } finally {
      setLoading(prev => ({ ...prev, analytics: false }));
    }
  }, [organizationId]);

  // Fetch validation stats
  const fetchValidationStats = useCallback(async () => {
    if (!organizationId) return;
    
    try {
      setLoading(prev => ({ ...prev, validation: true }));
      setError(prev => ({ ...prev, validation: null }));
      
      const response = await billingAPIClient.getValidationStats(organizationId, 30);
      setValidationStats(response.data);
    } catch (err) {
      console.error('Error fetching validation stats:', err);
      setError(prev => ({ ...prev, validation: 'Failed to load validation statistics' }));
    } finally {
      setLoading(prev => ({ ...prev, validation: false }));
    }
  }, [organizationId]);

  // Fetch available plans
  const fetchAvailablePlans = useCallback(async () => {
    try {
      setLoading(prev => ({ ...prev, plans: true }));
      setError(prev => ({ ...prev, plans: null }));
      
      const response = await billingAPIClient.getAvailablePlans();
      setAvailablePlans(response.data);
    } catch (err) {
      console.error('Error fetching available plans:', err);
      setError(prev => ({ ...prev, plans: 'Failed to load available plans' }));
    } finally {
      setLoading(prev => ({ ...prev, plans: false }));
    }
  }, []);

  // Refresh all data
  const refreshAll = useCallback(async () => {
    await Promise.all([
      fetchUsageData(),
      fetchQuotaStatus(),
      fetchPlanInfo(),
      fetchCallHistory(),
      fetchAnalytics(),
      fetchValidationStats(),
      fetchAvailablePlans()
    ]);
    setLastUpdated(new Date());
  }, [fetchUsageData, fetchQuotaStatus, fetchPlanInfo, fetchCallHistory, fetchAnalytics, fetchValidationStats, fetchAvailablePlans]);

  // Refresh usage-specific data
  const refreshUsage = useCallback(async () => {
    await Promise.all([
      fetchUsageData(),
      fetchQuotaStatus()
    ]);
    setLastUpdated(new Date());
  }, [fetchUsageData, fetchQuotaStatus]);

  // Refresh quota data only
  const refreshQuota = useCallback(async () => {
    await fetchQuotaStatus();
  }, [fetchQuotaStatus]);

  // Refs for managing auto-retry state
  const retryCountRef = useRef(0);
  const isRefreshingRef = useRef(false);
  const retryTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  
  // Derived critical error state
  const hasCriticalError = !!(error.usage || error.plan || error.quota);

  // Initial data fetch
  useEffect(() => {
    if (!organizationId) return;
    
    // Reset retry count on new organization
    retryCountRef.current = 0;
    
    // Set in-flight flag during initial fetch to prevent premature retries
    const fetchData = async () => {
      isRefreshingRef.current = true;
      await refreshAll();
      isRefreshingRef.current = false;
    };
    fetchData();
    
    return () => {
      if (retryTimeoutRef.current) {
        clearTimeout(retryTimeoutRef.current);
        retryTimeoutRef.current = null;
      }
    };
  }, [organizationId]);
  
  // Auto-retry effect - triggers based on error state changes
  useEffect(() => {
    const maxRetries = 3;
    const retryDelay = 3000;
    
    // Only retry if there's a critical error and we haven't exceeded max retries
    if (!hasCriticalError || retryCountRef.current >= maxRetries || isRefreshingRef.current) {
      return;
    }
    
    // Schedule a retry
    retryTimeoutRef.current = setTimeout(async () => {
      if (isRefreshingRef.current) return; // Guard against concurrent refreshes
      
      retryCountRef.current++;
      console.log(`[useBillingData] Auto-retry ${retryCountRef.current}/${maxRetries}`);
      
      isRefreshingRef.current = true;
      await refreshAll();
      isRefreshingRef.current = false;
    }, retryDelay);
    
    return () => {
      if (retryTimeoutRef.current) {
        clearTimeout(retryTimeoutRef.current);
        retryTimeoutRef.current = null;
      }
    };
  }, [hasCriticalError, refreshAll]);

  return {
    usageData,
    quotaStatus,
    planInfo,
    callHistory,
    analytics,
    validationStats,
    availablePlans,
    loading,
    error,
    lastUpdated,
    refreshAll,
    refreshUsage,
    refreshQuota
  };
}

// Real-time quota monitoring hook
export function useQuotaMonitoring(organizationId: string, interval: number = 60000) {
  const [quotaStatus, setQuotaStatus] = useState<QuotaStatusResponse['data'] | null>(null);
  const [isPolling, setIsPolling] = useState(true);
  const [lastCheck, setLastCheck] = useState<Date | null>(null);

  const fetchQuotaStatus = useCallback(async () => {
    if (!organizationId || !isPolling) return;
    
    try {
      const response = await billingAPIClient.getQuotaStatus(organizationId);
      setQuotaStatus(response.data);
      setLastCheck(new Date());
      
      // Trigger notifications for quota warnings
      if (response.data.quota_status === 'warning' || response.data.quota_status === 'exceeded') {
        // You could trigger browser notifications here
        if (Notification.permission === 'granted') {
          new Notification('Quota Alert', {
            body: response.data.quota_status === 'exceeded' 
              ? 'Your call quota has been exceeded. Overage charges apply.'
              : 'You are approaching your monthly call limit.',
            icon: '/favicon.ico'
          });
        }
      }
    } catch (error) {
      console.error('Error fetching quota status:', error);
    }
  }, [organizationId, isPolling]);

  useEffect(() => {
    if (!organizationId || !isPolling) return;
    
    // Initial fetch
    fetchQuotaStatus();
    
    // Set up polling interval
    const intervalId = setInterval(fetchQuotaStatus, interval);
    
    return () => clearInterval(intervalId);
  }, [organizationId, isPolling, interval, fetchQuotaStatus]);

  return {
    quotaStatus,
    isPolling,
    lastCheck,
    startPolling: () => setIsPolling(true),
    stopPolling: () => setIsPolling(false),
    refresh: fetchQuotaStatus
  };
}