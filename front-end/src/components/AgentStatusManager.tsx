import React, { useEffect, useState, useRef, useCallback } from 'react';
import { Phone } from 'lucide-react';
import { useAuth } from '../lib/auth';
import { useOrganization } from '../lib/context';
import { AgentHeartbeat } from './AgentHeartbeat'; 

interface AgentStatusManagerProps {
  isDeviceReady?: boolean;
  deviceRegistered?: boolean;
  hasActiveCall?: boolean;
  initializeDevice?: () => void;
  onHeartbeatStatus?: (isActive: boolean) => void;
  onExtensionInitialized?: (extension: string) => void;
}

export function AgentStatusManager({ 
  isDeviceReady, 
  deviceRegistered, 
  hasActiveCall,
  initializeDevice,
  onHeartbeatStatus,
  onExtensionInitialized 
}: AgentStatusManagerProps) {
  const { user } = useAuth();
  const { organization } = useOrganization();
  const [deviceState, setDeviceState] = useState<boolean>(false);
  const [statusError, setStatusError] = useState<string | null>(null);
  const [lastStatusUpdate, setLastStatusUpdate] = useState<Date | null>(null);
  const [registrationComplete, setRegistrationComplete] = useState<boolean>(false);
  const [isHeartbeatActive, setIsHeartbeatActive] = useState<boolean>(false);
  const [heartbeatError, setHeartbeatError] = useState<string | null>(null);
  const [lastHeartbeatTime, setLastHeartbeatTime] = useState<Date | null>(null);

  // Constants for timeouts and retries
  const FETCH_TIMEOUT = 10000; // 10 seconds
  const MAX_RETRIES = 3;
  const BASE_DELAY = 1000; // 1 second

  // Utility function for fetch with timeout
  const fetchWithTimeout = async (url: string, options: RequestInit = {}) => {
    const controller = new AbortController();
    const token = localStorage.getItem('jwt_token');
    const id = setTimeout(() => controller.abort(), FETCH_TIMEOUT);

    try {
      const mergedOptions = {
        ...options,
        headers: {
          'Authorization': `Bearer ${token}`,
          'Accept': 'application/json',
          'Content-Type': 'application/json',
          'X-Organization-ID': organization?.id || '',
          ...options.headers
        },
        signal: controller.signal
      };

      const response = await fetch(url, {
        ...mergedOptions
      });

      if (!response.ok) {
        const errorText = await response.text();
        throw new Error(`HTTP ${response.status}: ${errorText}`);
      }

      clearTimeout(id);
      return response;
    } catch (error) {
      clearTimeout(id);
      if (error.name === 'AbortError') {
        throw new Error('Request timed out');
      }
      throw error;
    }
  };

  // Utility function for exponential backoff retry
  const fetchWithRetry = async (url: string, options: RequestInit = {}, retries = MAX_RETRIES) => {
    for (let i = 0; i < retries; i++) {
      try {
        const response = await fetchWithTimeout(url, options);
        
        // Log successful response
        console.log(`[Fetch] Attempt ${i + 1} successful:`, {
          url,
          status: response.status,
          ok: response.ok
        });
        
        return response;
      } catch (error) {
        // Log detailed error information
        console.error(`[Fetch] Attempt ${i + 1} failed:`, {
          url,
          error: error.message,
          type: error.name,
          isTimeout: error.name === 'AbortError'
        });

        if (i === retries - 1) throw error;
        
        const delay = BASE_DELAY * Math.pow(2, i);
        console.log(`[Fetch] Will retry in ${delay}ms (attempt ${i + 2} of ${retries})`);
        
        await new Promise(resolve => setTimeout(resolve, delay));
      }
    }
    throw new Error('All retry attempts failed');
  };

  // Track registration attempts
  const registrationAttemptRef = useRef<number>(0);
  const MAX_REGISTRATION_ATTEMPTS = 3;
  const RETRY_DELAY = 3000;

  // Handle initial registration sequence
  useEffect(() => {
    if (!user?.email || !organization?.id) {
      console.log('[Status] Missing user email or organization ID, skipping initialization');
      return;
    }

    const initializeAgent = async () => {
      if (!user?.email) {
        console.log('[Status] No user email, skipping initialization');
        return;
      }

      if (!organization?.id) {
        console.log('[Status] No organization ID, skipping initialization');
        return;
      }

      registrationAttemptRef.current++;
      console.log('[Status] Starting registration attempt:', {
        attempt: registrationAttemptRef.current,
        maxAttempts: MAX_REGISTRATION_ATTEMPTS,
        userEmail: user.email,
        organizationId: organization.id
      });

      try {
        console.log('[Status] Starting registration sequence');
        
        let extensionData = null;
        
        try {
          const extensionResponse = await fetchWithRetry(`${import.meta.env.VITE_API_BASE_URL}/api/v1/extensions/my-extension`, {
            method: 'GET'
          });
          
          if (!extensionResponse.ok) {
            if (extensionResponse.status === 404) {
              console.log('[Status] No extension found for user:', user.email);
              throw new Error('No extension found for this user');
            }
            throw new Error('Failed to fetch extension data');
          }
          
          const result = await extensionResponse.json();
          extensionData = result.data || null;
        } catch (error) {
          console.error('[Status] Extension API query failed:', error);
          throw new Error('Failed to query extension data');
        }

        if (!extensionData?.extension) {
          console.log('[Status] No extension found for user:', user.email);
          throw new Error('No extension found for this user');
        }

        console.log('[Status] Found extension:', extensionData.extension);
        onExtensionInitialized?.(extensionData.extension);

        // Register with manage-extension
        const registerResponse = await fetchWithRetry(`${import.meta.env.VITE_API_BASE_URL}/api/v1/manage-extension`, {
          method: 'POST',
          body: JSON.stringify({
            email: user.email,
            extension: extensionData.extension
          })
        });

        if (!registerResponse.ok) {
          const errorText = await registerResponse.text();
          console.error('[Status] Registration failed:', {
            status: registerResponse.status,
            statusText: registerResponse.statusText,
            error: errorText
          });
          throw new Error(`Failed to register agent (${registerResponse.status}): ${errorText}`);
        }

        console.log('[Status] Agent registered successfully');

        // Update device status
        const deviceStatusResponse = await fetchWithRetry(`${import.meta.env.VITE_API_BASE_URL}/api/v1/device-status`, {
          method: 'POST',
          body: JSON.stringify({
            agentId: user.email,
            deviceStatus: 'offline'
          })
        });

        if (!deviceStatusResponse.ok) {
          throw new Error('Failed to update device status');
        }

        console.log('[Status] Device status updated');

        // Get Twilio token
        console.log('[Token] Fetching from server...');
        if (!user?.email) {
          throw new Error('User email is required for token generation');
        }

        if (!organization?.id) {
          throw new Error('Organization ID is required for token generation');
        }

        // Ensure we have the email and it's properly formatted
        const agentEmail = user.email.toLowerCase();
        console.log('[Token] Requesting token for:', agentEmail);

        // Get the token using query parameters and fetchWithRetry to include headers
        const params = new URLSearchParams({
          agentEmail,
          clientName: extensionData.client_name || '',
          extension: extensionData.extension
        });
        
        const tokenResponse = await fetchWithRetry(
          `${import.meta.env.VITE_API_BASE_URL}/api/v1/twilio-token?${params.toString()}`,
          {
            method: 'GET',
            headers: {
              'X-Organization-ID': organization.id
            }
          }
        );
        
        const data = await tokenResponse.json();
        
        // Validate token structure
        if (!data.token || typeof data.token !== 'string') {
          console.error('[Token] Invalid token format:', data);
          throw new Error('Invalid token format received');
        }

        // Log token details for debugging
        try {
          const [header, payload] = data.token.split('.');
          const decodedPayload = JSON.parse(atob(payload));
          console.log('[Token] Token details:', {
            identity: decodedPayload.identity,
            grants: decodedPayload.grants,
            exp: new Date(decodedPayload.exp * 1000).toISOString()
          });
        } catch (e) {
          console.warn('[Token] Could not decode token payload:', e);
        }

        console.log('[Status] Got Twilio token');
        setRegistrationComplete(true);

      } catch (error) {
        console.error('[Status] Initialization error:', error);
        
        // Retry logic
        if (registrationAttemptRef.current < MAX_REGISTRATION_ATTEMPTS) {
          console.log('[Status] Scheduling retry...');
          setTimeout(initializeAgent, RETRY_DELAY);
          return;
        }
        
        setStatusError(error instanceof Error ? error.message : 'Unknown error');
        setRegistrationComplete(false);
        registrationAttemptRef.current = 0;
      }
    };

    if (!registrationComplete && user?.email) {
      console.log('[Status] Starting initialization');
      initializeAgent();
    }
  }, [user?.email, organization?.id, registrationComplete]);

  // Handle device state changes
  useEffect(() => {
    if (!registrationComplete) return;

    const now = new Date();
    console.log('[Status] Device state effect triggered:', {
      isDeviceReady,
      deviceRegistered,
      userEmail: user?.email,
      deviceState,
      registrationComplete,
      timestamp: now.toISOString()
    });

    if (isDeviceReady && deviceRegistered && user?.email) {
      console.log('[Status] All conditions met - setting online');
      updateAgentStatus('online');
    } else if (deviceState) {
      console.log('[Status] Conditions not met - setting offline');
      updateAgentStatus('offline');
    }
  }, [isDeviceReady, deviceRegistered, user?.email, registrationComplete, deviceState, isHeartbeatActive]);

  // Handle heartbeat status changes
  const handleHeartbeatStatus = useCallback((isActive: boolean) => {
    console.log('[Status] Heartbeat status changed:', { isActive });

    setIsHeartbeatActive(isActive);
    setLastHeartbeatTime(isActive ? new Date() : null);
    onHeartbeatStatus?.(isActive);

    if (!isActive && deviceRegistered) {
      setHeartbeatError('Heartbeat failed - device may be offline');
    } else {
      setHeartbeatError(null);
    }
  }, [deviceRegistered, onHeartbeatStatus]);

  const updateAgentStatus = useCallback(async (status: string) => {
    if (!user?.email || !registrationComplete) {
      console.log('[Status] Skipping status update - not ready');
      return;
    }

    const now = new Date();
    const token = localStorage.getItem('jwt_token');
    try {
      // Update extension status via backend API (secure)
      const extensionStatusResponse = await fetch(`${import.meta.env.VITE_API_BASE_URL}/api/v1/extensions/status`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          'X-Organization-ID': organization?.id || '',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({
          status: status === 'online' ? 'available' : 'offline'
        })
      });

      if (!extensionStatusResponse.ok) {
        const errorData = await extensionStatusResponse.json().catch(() => ({}));
        throw new Error(errorData.message || 'Failed to update extension status');
      }
      
      // Update backend device status
      const response = await fetch(`${import.meta.env.VITE_API_BASE_URL}/api/v1/device-status`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Organization-ID': organization?.id || '',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({
          agentId: user.email,
          deviceStatus: status === 'online' ? 'registered' : 'unregistered'
        })
      });

      if (!response.ok) {
        // Don't throw error for device status update failures, just log them
        const errorText = await response.text();
        console.warn(`[Status] Device status update failed: ${response.status} - ${errorText}`);
        // Continue execution instead of throwing
      }

      setStatusError(null);
      setLastStatusUpdate(now);
      setDeviceState(status === 'online');
      
    } catch (error) {
      console.error('[Status] Error updating status:', error);
      setStatusError(error instanceof Error ? error.message : 'Unknown error');
    }
  }, [user?.email, registrationComplete, organization?.id]);

  // Handle cleanup
  useEffect(() => {
    const handleBeforeUnload = () => {
      if (user?.email && organization?.id) {
        const token = localStorage.getItem('jwt_token');
        navigator.sendBeacon(`${import.meta.env.VITE_API_BASE_URL}/api/v1/device-status`, 
          new Blob([JSON.stringify({ 
            agentId: user.email,
            deviceStatus: 'offline'
          })], { 
            type: 'application/json',
            headers: {
              'Authorization': `Bearer ${token}`,
              'Content-Type': 'application/json',
              'X-Organization-ID': organization.id
            }
          })
        ); 
      }
    };

    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => {
      window.removeEventListener('beforeunload', handleBeforeUnload);
      if (user?.email && organization?.id) {
        updateAgentStatus('offline');
      }
    };
  }, [user?.email, organization?.id]);

  return (
    <>
      {registrationComplete && (
        <AgentHeartbeat
          isDeviceReady={isDeviceReady}
          deviceRegistered={deviceRegistered}
          hasActiveCall={hasActiveCall}
          onHeartbeatStatus={handleHeartbeatStatus}
          agentId={user?.email}
        />
      )}
      {heartbeatError && !hasActiveCall && (
        <div className="fixed bottom-4 right-4 bg-red-50 text-red-600 px-4 py-2 rounded-lg shadow-lg">
          {heartbeatError}
        </div>
      )}
      {!deviceRegistered && isDeviceReady && initializeDevice && (
        <div className="relative inline-block group">
          <button
            disabled
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium
                     bg-gradient-to-r from-gray-500 to-gray-600
                     text-gray-300 rounded-lg shadow-[0_2px_8px_rgba(0,0,0,0.15)]
                     cursor-not-allowed opacity-50
                     transition-all duration-200
                     focus:outline-none"
          >
            <Phone className="w-5 h-5" />
            <span className="font-medium">Register Device</span>
          </button>
          <div className="absolute bottom-full left-1/2 transform -translate-x-1/2 mb-2 px-3 py-1 
                        bg-gray-800 text-white text-xs rounded-md whitespace-nowrap
                        opacity-0 group-hover:opacity-100 transition-opacity duration-200
                        pointer-events-none">
            *DISABLED*
            <div className="absolute top-full left-1/2 transform -translate-x-1/2 -mt-1 w-0 h-0 
                          border-l-4 border-l-transparent border-r-4 border-r-transparent 
                          border-t-4 border-t-gray-800"></div>
          </div>
        </div>
      )}
    </>
  );
}