import { useState, useEffect } from 'react';

interface UseApprovalPollingReturn {
  setShouldPoll: (shouldPoll: boolean) => void;
  isPolling: boolean;
  lastChecked: Date | null;
}

export function useApprovalPolling(isApprovalPending: boolean): UseApprovalPollingReturn {
  const [shouldPoll, setShouldPoll] = useState(isApprovalPending);
  const [lastChecked, setLastChecked] = useState<Date | null>(null);

  useEffect(() => {
    if (!shouldPoll) return;
    
    console.log('[ApprovalPolling] Starting polling for approval status...');
    
    const pollForApprovalStatus = async () => {
      try {
        const token = localStorage.getItem('jwt_token');
        if (!token) {
          console.warn('[ApprovalPolling] No auth token, stopping polling');
          setShouldPoll(false);
          return;
        }

        const response = await fetch(`${import.meta.env.VITE_API_BASE_URL}/api/v1/subscriptions/status`, {
          headers: {
            'Authorization': `Bearer ${token}`,
            'Accept': 'application/json'
          }
        });
        
        if (!response.ok) {
          console.error('[ApprovalPolling] API error:', response.status);
          return;
        }

        const result = await response.json();
        setLastChecked(new Date());
        
        console.log('[ApprovalPolling] Status check result:', result.data?.status);
        
        // If status changed from pending approval, reload the page
        if (result.success && result.data?.status !== 'requires_org_approval') {
          console.log('[ApprovalPolling] Approval status changed, reloading page...');
          setShouldPoll(false);
          
          // Small delay before reload to ensure smooth UX
          setTimeout(() => {
            window.location.reload();
          }, 1000);
        }
      } catch (error) {
        console.error('[ApprovalPolling] Error checking approval status:', error);
      }
    };
    
    // Initial check
    pollForApprovalStatus();
    
    // Set up polling interval (every 30 seconds)
    const pollInterval = setInterval(pollForApprovalStatus, 30000);
    
    return () => {
      console.log('[ApprovalPolling] Cleaning up polling interval');
      clearInterval(pollInterval);
    };
  }, [shouldPoll]);

  return { 
    setShouldPoll, 
    isPolling: shouldPoll,
    lastChecked 
  };
}