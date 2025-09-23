import React, { useEffect, useRef } from 'react';
import { useAuth } from '../lib/auth';
import { supabase } from '../lib/supabase';

interface AgentHeartbeatProps {
  isDeviceReady?: boolean;
  deviceRegistered?: boolean;
  hasActiveCall?: boolean;
  agentId?: string;
  onHeartbeatStatus?: (isActive: boolean) => void;
}

export function AgentHeartbeat({ isDeviceReady, deviceRegistered, hasActiveCall, agentId, onHeartbeatStatus }: AgentHeartbeatProps) {
  const { user } = useAuth();
  const intervalRef = useRef<ReturnType<typeof setInterval>>();
  const lastHeartbeatRef = useRef<Date | null>(null);
  const isActiveRef = useRef<boolean>(false);
  const retryCountRef = useRef<number>(0);
  const retryTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const MAX_RETRIES = 3;
  const RETRY_DELAY = 3000;
  const HEARTBEAT_INTERVAL = 10000; // Increased to 10 seconds for better stability
  const HEARTBEAT_TIMEOUT = 45000;

  // Debug logging for prop changes
  useEffect(() => {
    console.log('[Heartbeat Debug] Props changed:', {
      isDeviceReady,
      deviceRegistered,
      hasActiveCall,
      agentId,
      hasCallback: !!onHeartbeatStatus
    });
  }, [isDeviceReady, deviceRegistered, hasActiveCall, agentId, onHeartbeatStatus]);

  // Function to send heartbeat
  const sendHeartbeat = async (isRetry = false) => {
    if (!isActiveRef.current || !user?.email || !isDeviceReady || !deviceRegistered || hasActiveCall) {
      console.log('[Heartbeat] Skipping - conditions not met:', {
        isActive: isActiveRef.current,
        hasUser: !!user?.email,
        isDeviceReady,
        deviceRegistered,
        hasActiveCall
      });
      onHeartbeatStatus?.(false);
      return;
    }

    try {
      console.log('[Heartbeat] Sending heartbeat:', {
        agentId: user.email,
        lastHeartbeat: lastHeartbeatRef.current,
        timeSinceLastHeartbeat: lastHeartbeatRef.current ? new Date().getTime() - lastHeartbeatRef.current.getTime() : 'N/A',
        isRetry,
        retryCount: retryCountRef.current
      });

      // First update Supabase
      const { error: supabaseError } = await supabase
        .from('softphone_extensions')
        .update({
          last_seen: new Date().toISOString(),
          status: 'available'
        })
        .eq('user_email', user.email);

      if (supabaseError) {
        throw supabaseError;
      }

      // Then send heartbeat to backend
      const response = await fetch('${import.meta.env.VITE_API_BASE_URL}/ai5/agent-heartbeat', {
        method: 'POST',
        keepalive: true,
        headers: {
          'Content-Type': 'application/json',
          'Cache-Control': 'no-cache',
          'Pragma': 'no-cache'
        },
        body: JSON.stringify({
          agentId: user.email,
          timestamp: new Date().toISOString(),
          deviceStatus: 'available'
        })
      });

      if (response.ok) {
        console.log('[Heartbeat] Heartbeat successful');
        onHeartbeatStatus?.(true);
        const now = new Date();
        lastHeartbeatRef.current = now;
        retryCountRef.current = 0; // Reset retry count on success
        
        // Log successful heartbeat with timestamp
        console.log('[Heartbeat] Updated at:', now.toISOString());
      } else {
        throw new Error('Heartbeat response indicated failure');
      }
    } catch (error) {
      console.error('[Heartbeat] Failed:', error);
      onHeartbeatStatus?.(false);
      
      if (!isRetry && retryCountRef.current < MAX_RETRIES) {
        retryCountRef.current++;
        console.log(`[Heartbeat] Scheduling retry ${retryCountRef.current}/${MAX_RETRIES}`);
        
        if (retryTimeoutRef.current) {
          clearTimeout(retryTimeoutRef.current);
        }
        
        retryTimeoutRef.current = setTimeout(() => {
          sendHeartbeat(true);
        }, RETRY_DELAY);
      } else if (retryCountRef.current >= MAX_RETRIES) {
        console.error('[Heartbeat] Max retries reached');
        retryCountRef.current = 0;
      }
    }
  };

  // Set up heartbeat interval
  useEffect(() => {
    const shouldBeActive = isDeviceReady && deviceRegistered && !!user?.email && !hasActiveCall;
    console.log('[Heartbeat Debug] Evaluating activation:', {
      isDeviceReady,
      deviceRegistered,
      hasUser: !!user?.email,
      hasActiveCall,
      shouldBeActive
    });

    isActiveRef.current = shouldBeActive;
    
    // Notify parent of heartbeat status change
    onHeartbeatStatus?.(shouldBeActive);

    if (shouldBeActive) {
      console.log('[Heartbeat] Starting heartbeat');
      
      // Send immediate heartbeat
      sendHeartbeat();
      
      // Set up interval
      if (!intervalRef.current) {
        intervalRef.current = setInterval(() => {
        if (lastHeartbeatRef.current) {
          const timeSinceLastHeartbeat = new Date().getTime() - lastHeartbeatRef.current.getTime();
          if (timeSinceLastHeartbeat > HEARTBEAT_INTERVAL * 1.5) {
            console.warn('[Heartbeat] Missed heartbeat detected:', {
              timeSinceLastHeartbeat,
              lastHeartbeat: lastHeartbeatRef.current
            });
          }
        }
        sendHeartbeat();
        }, HEARTBEAT_INTERVAL);
      }

    } else {
      console.log('[Heartbeat] Stopping - conditions not met:', {
        isDeviceReady,
        deviceRegistered,
        hasUser: !!user?.email,
        hasActiveCall
      });
      
      if (intervalRef.current) {
        clearInterval(intervalRef.current);
        intervalRef.current = undefined;
      }
      if (retryTimeoutRef.current) {
        clearTimeout(retryTimeoutRef.current);
        retryTimeoutRef.current = null;
        onHeartbeatStatus?.(false);
      }
    }

    return () => {
      // Only clean up if component is actually unmounting
      if (!shouldBeActive) {
        console.log('[Heartbeat] Cleaning up');
        isActiveRef.current = false;
        if (intervalRef.current) {
          clearInterval(intervalRef.current);
          intervalRef.current = undefined;
        }
        if (retryTimeoutRef.current) {
          clearTimeout(retryTimeoutRef.current);
          retryTimeoutRef.current = null;
          onHeartbeatStatus?.(false);
        }
      }
    };
  }, [isDeviceReady, deviceRegistered, hasActiveCall, user?.email]);

  return null;
}