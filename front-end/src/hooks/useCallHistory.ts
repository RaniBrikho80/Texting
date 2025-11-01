import React, { useState, useEffect, useCallback } from 'react';
import { callHistoryAPI, CallHistoryParams, CallRecord, CallStatsResponse, DetailedCallRecord, handleApiError, convertDateRangeToApi } from '../services/callHistoryApi';
import { useDebouncedCallback } from './useDebounce';
import { useAuth } from '../lib/auth';
import { useOrganization } from '../lib/context';

interface UseCallHistoryReturn {
  callHistory: {
    calls: CallRecord[];
    pagination: {
      page: number;
      pageSize: number;
      total: number;
      totalPages: number;
    };
  } | null;
  stats: CallStatsResponse['data'] | null;
  loading: boolean;
  error: string | null;
  filters: CallHistoryParams; // This is the current state of filters, not just for initial fetch
  updateFilters: (newFilters: Partial<CallHistoryParams>) => void;
  searchCalls: (query: string, searchOptions?: any) => void;
  refreshData: () => void;
  fetchCallHistory: (newFilters?: Partial<CallHistoryParams>) => Promise<void>;
  getCallDetails: (callId: string) => Promise<DetailedCallRecord>;
  getRecordingUrl: (callId: string) => Promise<string>;
  getTranscript: (callId: string) => Promise<any>;
}

export function useCallHistory(): UseCallHistoryReturn {
  const { user } = useAuth();
  const { organization } = useOrganization();
  const [callHistory, setCallHistory] = useState<UseCallHistoryReturn['callHistory']>(null);
  const [stats, setStats] = useState<CallStatsResponse['data'] | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filters, setFilters] = useState<CallHistoryParams>({
    page: 1,
    pageSize: 50,
    sortBy: 'created_at',
    sortOrder: 'desc'
  });
  const hasInitiallyFetched = React.useRef(false);

  // Memoized fetch function that doesn't change unless organization changes
  const fetchCallHistory = useCallback(async (newFilters: Partial<CallHistoryParams> = {}) => {
    const organizationId = localStorage.getItem('current_organization_id');
    if (!organizationId) {
      console.log('[useCallHistory] No organization ID, skipping fetch');
      setCallHistory(null);
      setStats(null); // Clear stats when no organization
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);
    
    try {
      const mergedFilters = { ...filters, ...newFilters };

      console.log('[useCallHistory] Fetching with filters:', mergedFilters);
      
      // Convert legacy date range format if needed
      let apiFilters = { ...mergedFilters };
      if (mergedFilters.dateRange) {
        const dateRangeFilters = convertDateRangeToApi(mergedFilters.dateRange);
        apiFilters = { ...mergedFilters, ...dateRangeFilters };
        delete apiFilters.dateRange;
      }
      
      // Fetch both call history and stats in parallel for better performance
      const [historyResponse, statsResponse] = await Promise.all([
        callHistoryAPI.getCallHistory(apiFilters),
        callHistoryAPI.getCallStats(convertDateRangeToApi(mergedFilters.dateRange || '30d'))
      ]);

      // Check if component is still mounted and organization hasn't changed
      const currentOrgId = localStorage.getItem('current_organization_id');
      if (currentOrgId !== organizationId) {
        console.log('[useCallHistory] Organization changed during fetch, ignoring results');
        return;
      }

      if (historyResponse.success) {
        setCallHistory(historyResponse.data);
        console.log('[useCallHistory] Call history loaded:', historyResponse.data.calls.length, 'calls');
      } else {
        throw new Error('Failed to fetch call history');
      }
      
      if (statsResponse.success) {
        setStats(statsResponse.data);
        console.log('[useCallHistory] Stats loaded:', statsResponse.data);
      }
      
      // Update filters state only if they changed (prevents infinite loops)
      const hasFilterChanges = Object.keys(mergedFilters).some(key => 
        filters[key as keyof CallHistoryParams] !== mergedFilters[key as keyof CallHistoryParams]
      );
      if (hasFilterChanges) {
        setFilters(mergedFilters);
      }
      
      // Mark that initial fetch has completed successfully
      if (!hasInitiallyFetched.current) {
        hasInitiallyFetched.current = true;
        console.log('[useCallHistory] Initial fetch completed, marking hasInitiallyFetched = true');
      }
      
    } catch (err: any) {
      const errorMessage = handleApiError(err, 'Failed to load call history');
      setError(errorMessage);
      console.error('[useCallHistory] Error:', err);
      
      // Fallback to empty data instead of keeping old data
      setCallHistory({
        calls: [],
        pagination: { page: 1, pageSize: 50, total: 0, totalPages: 0 }
      }); // Always set to empty data on error
      setStats(null);
    } finally {
      setLoading(false);
    }
  }, [filters, organization?.id]); // Depend on filters to avoid stale closures

  // Debounced search to avoid too many API calls
  const debouncedSearch = useDebouncedCallback(async (query: string, searchOptions: any = {}) => {
    const organizationId = localStorage.getItem('current_organization_id');
    if (!organizationId) return;

    setLoading(true);
    setError(null);
    
    try {
      console.log('[useCallHistory] Searching for:', query);
      
      if (query.trim()) {
        // Use the enhanced search endpoint
        const searchResponse = await callHistoryAPI.searchCalls(query, {
          ...searchOptions,
          startDate: filters.startDate,
          endDate: filters.endDate
        });

        if (searchResponse.success) {
          setCallHistory(searchResponse.data);
          console.log('[useCallHistory] Search results:', searchResponse.data.calls.length, 'calls');
        }
      } else {
        // Return to normal filtering when search is cleared
        await fetchCallHistory({ searchQuery: undefined });
      }
    } catch (err: any) {
      const errorMessage = handleApiError(err, 'Search failed');
      setError(errorMessage);
      console.error('[useCallHistory] Search error:', err);
    } finally {
      setLoading(false);
    }
  }, 500);

  const searchCalls = useCallback((query: string, searchOptions: any = {}) => {
    // Prevent redundant fetches on mount - only trigger search if query is non-empty
    // or if initial fetch has already happened (meaning this is a user-initiated clear)
    if (!query.trim() && !hasInitiallyFetched.current) {
      console.log('[useCallHistory] Skipping search - empty query on initial mount');
      return;
    }
    debouncedSearch(query, searchOptions);
  }, [debouncedSearch]);

  const updateFilters = useCallback((newFilters: Partial<CallHistoryParams>, triggerFetch: boolean = true) => {
    console.log('[useCallHistory] Updating filters:', newFilters);
    
    // Prevent infinite loops by checking if filters actually changed
    const mergedFilters = { ...filters, ...newFilters };
    const hasChanges = Object.keys(newFilters).some(key => 
      filters[key as keyof CallHistoryParams] !== newFilters[key as keyof CallHistoryParams]
    );

    if (hasChanges || !triggerFetch) { // Always update filters state if no fetch is triggered
      setFilters(mergedFilters);
      if (triggerFetch) {
        fetchCallHistory(newFilters);
      }
    }
  }, [filters, fetchCallHistory]);

  const refreshData = useCallback(() => {
    console.log('[useCallHistory] Refreshing data');
    fetchCallHistory({});
  }, [fetchCallHistory]);

  // Get detailed call information
  const getCallDetails = useCallback(async (callId: string): Promise<DetailedCallRecord> => {
    try {
      const response = await callHistoryAPI.getCallDetails(callId);
      if (response.success) {
        return response.data;
      }
      throw new Error('Failed to fetch call details');
    } catch (err: any) {
      console.error('[useCallHistory] Error fetching call details:', err);
      throw new Error(handleApiError(err, 'Failed to load call details'));
    }
  }, []);

  // Get recording URL
  const getRecordingUrl = useCallback(async (callId: string): Promise<string> => {
    try {
      const response = await callHistoryAPI.getRecordingUrl(callId);
      if (response.success) {
        return response.data.recording_url;
      }
      throw new Error('Failed to fetch recording URL');
    } catch (err: any) {
      console.error('[useCallHistory] Error fetching recording:', err);
      throw new Error(handleApiError(err, 'Failed to load recording'));
    }
  }, []);

  // Get transcript
  const getTranscript = useCallback(async (callId: string) => {
    try {
      const response = await callHistoryAPI.getTranscript(callId);
      if (response.success) {
        return response.data;
      }
      throw new Error('Failed to fetch transcript');
    } catch (err: any) {
      console.error('[useCallHistory] Error fetching transcript:', err);
      throw new Error(handleApiError(err, 'Failed to load transcript'));
    }
  }, []);

  // Initial data fetch when user or organization changes
  useEffect(() => { 
    if (user && organization?.id) {
      console.log('[useCallHistory] Fetching call history for organization:', organization.id);
      fetchCallHistory({});
    } else if (!user || !organization?.id) {
      console.log('[useCallHistory] No user or organization, clearing data');
      setCallHistory(null);
      setStats(null);
      setError(null);
      hasInitiallyFetched.current = false;
    }
  }, [user, organization?.id, fetchCallHistory]);

  return {
    callHistory,
    stats,
    loading,
    error,
    filters,
    updateFilters,
    searchCalls,
    refreshData,
    fetchCallHistory,
    getCallDetails,
    getRecordingUrl,
    getTranscript
  };
}