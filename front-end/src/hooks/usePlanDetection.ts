import { useState, useEffect, useCallback } from 'react';
import { planDetectionAPI, PlanOverviewResponse, ServicePreviewResponse } from '../services/planDetectionApi';

interface UsePlanDetectionReturn {
  planOverview: PlanOverviewResponse['data'] | null;
  outboundPreview: ServicePreviewResponse['data'] | null;
  customAgentsPreview: ServicePreviewResponse['data'] | null;
  loading: boolean;
  error: string | null;
  refetch: () => Promise<void>;
  signupForBeta: (email: string, service: 'outbound' | 'custom-agents') => Promise<{ success: boolean; message?: string }>;
}

export function usePlanDetection(organizationId: string): UsePlanDetectionReturn {
  const [planOverview, setPlanOverview] = useState<PlanOverviewResponse['data'] | null>(null);
  const [outboundPreview, setOutboundPreview] = useState<ServicePreviewResponse['data'] | null>(null);
  const [customAgentsPreview, setCustomAgentsPreview] = useState<ServicePreviewResponse['data'] | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchData = useCallback(async () => {
    if (!organizationId) return;
    
    try {
      setLoading(true);
      setError(null);
      
      console.log('[usePlanDetection] Fetching plan detection data for org:', organizationId);
      
      // Fetch all data in parallel
      const [planResponse, outboundResponse, customAgentsResponse] = await Promise.all([
        planDetectionAPI.getPlanOverview(organizationId),
        planDetectionAPI.getOutboundPreview(),
        planDetectionAPI.getCustomAgentsPreview()
      ]);
      
      if (planResponse.success) {
        setPlanOverview(planResponse.data);
      }
      
      if (outboundResponse.success) {
        setOutboundPreview(outboundResponse.data);
      }
      
      if (customAgentsResponse.success) {
        setCustomAgentsPreview(customAgentsResponse.data);
      }
      
      console.log('[usePlanDetection] Data loaded successfully');
      
    } catch (err) {
      console.error('[usePlanDetection] Error fetching data:', err);
      setError(err instanceof Error ? err.message : 'Failed to load plan data');
    } finally {
      setLoading(false);
    }
  }, [organizationId]);

  const signupForBeta = useCallback(async (email: string, service: 'outbound' | 'custom-agents') => {
    return planDetectionAPI.signupForBetaNotifications(email, service);
  }, []);

  const refetch = useCallback(async () => {
    await fetchData();
  }, [fetchData]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  return {
    planOverview,
    outboundPreview,
    customAgentsPreview,
    loading,
    error,
    refetch,
    signupForBeta
  };
}